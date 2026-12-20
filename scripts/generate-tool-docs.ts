import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  getStudioToolCatalog,
  MATRIX_GROUP_LABELS,
  type MatrixGroupId,
  type StudioToolCatalogEntry,
} from '../src/core/catalog.js';
import { monitors } from '../src/monitors/registry.js';
import { buildOpenApiSpec } from '../src/shells/monid-connector.js';
import type { AppConfig } from '../src/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs', 'tools');

interface LiveTaskEntry {
  group: string;
  actor_slug: string;
  tool: string;
  title: string;
  url: string;
}

interface LiveTasksManifest {
  actors: Record<
    string,
    {
      actor_slug: string;
      actor_id: string;
      title: string;
      url: string;
      tool_count: number;
    }
  >;
  tasks: LiveTaskEntry[];
}

function escapePipe(val: string): string {
  return val.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function escapeBashSingleQuote(val: string): string {
  return val.replace(/'/g, "'\\''");
}

function summarizeSchemaType(prop: Record<string, unknown>): string {
  if (!prop || typeof prop !== 'object') return 'any';
  if (prop.const !== undefined) {
    return `const (\`${JSON.stringify(prop.const)}\`)`;
  }
  if (Array.isArray(prop.enum)) {
    const vals = prop.enum.slice(0, 6).map((v) => `\`${String(v)}\``).join(', ');
    return `enum (${vals}${prop.enum.length > 6 ? ', ...' : ''})`;
  }
  if (Array.isArray(prop.anyOf)) {
    const types = prop.anyOf
      .map((s) => summarizeSchemaType(s as Record<string, unknown>))
      .filter((v, i, arr) => arr.indexOf(v) === i);
    return types.join(' | ');
  }
  if (Array.isArray(prop.oneOf)) {
    const types = prop.oneOf
      .map((s) => summarizeSchemaType(s as Record<string, unknown>))
      .filter((v, i, arr) => arr.indexOf(v) === i);
    return types.join(' | ');
  }
  const t = prop.type;
  if (t === 'array') {
    if (Array.isArray(prop.items)) {
      const inner = prop.items
        .map((it) => summarizeSchemaType(it as Record<string, unknown>))
        .join(', ');
      return `tuple<${inner}>`;
    }
    const item = prop.items as Record<string, unknown> | undefined;
    const inner = item ? summarizeSchemaType(item) : 'any';
    return `array<${inner}>`;
  }
  if (t === 'object') {
    const props = prop.properties as Record<string, unknown> | undefined;
    if (props && Object.keys(props).length > 0) {
      const keys = Object.keys(props).slice(0, 5).join(', ');
      return `object ({ ${keys}${Object.keys(props).length > 5 ? ', ...' : ''} })`;
    }
    return 'object';
  }
  if (Array.isArray(t)) return t.join(' | ');
  return typeof t === 'string' ? t : 'any';
}

function summarizeConstraints(prop: Record<string, unknown>): string {
  const parts: string[] = [];
  if (prop.default !== undefined) parts.push(`default: \`${JSON.stringify(prop.default)}\``);
  if (prop.minimum !== undefined && Number(prop.minimum) > -1e12) parts.push(`min: \`${prop.minimum}\``);
  if (prop.exclusiveMinimum !== undefined) parts.push(`> \`${prop.exclusiveMinimum}\``);
  if (prop.maximum !== undefined && Number(prop.maximum) < 1e12) parts.push(`max: \`${prop.maximum}\``);
  if (prop.minLength !== undefined) parts.push(`minLen: \`${prop.minLength}\``);
  if (prop.maxLength !== undefined) parts.push(`maxLen: \`${prop.maxLength}\``);
  if (prop.minItems !== undefined) parts.push(`minItems: \`${prop.minItems}\``);
  if (prop.maxItems !== undefined) parts.push(`maxItems: \`${prop.maxItems}\``);
  if (prop.format) parts.push(`format: \`${String(prop.format)}\``);
  return parts.length > 0 ? parts.join(', ') : '—';
}

function renderSingleSchemaObjectTable(schema: Record<string, unknown>): string {
  const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
  const requiredSet = new Set<string>(Array.isArray(schema.required) ? (schema.required as string[]) : []);
  const keys = Object.keys(props);
  if (keys.length === 0) {
    return '_Flexible JSON object; see example payload below._';
  }
  const rows = [
    '| Parameter | Type | Required | Constraints / Default | Description |',
    '| :--- | :--- | :---: | :--- | :--- |',
  ];
  for (const key of keys) {
    const p = props[key] ?? {};
    const typeStr = escapePipe(summarizeSchemaType(p));
    const reqStr = requiredSet.has(key) ? '**Yes**' : 'No';
    const consStr = escapePipe(summarizeConstraints(p));
    let descStr = typeof p.description === 'string' && p.description.trim() ? p.description.trim() : '';
    if (!descStr && p.type === 'object' && p.properties) {
      const subKeys = Object.keys(p.properties as Record<string, unknown>);
      descStr = `Object with fields: ${subKeys.map((k) => `\`${k}\``).join(', ')}.`;
    } else if (!descStr && p.type === 'array' && p.items && typeof p.items === 'object' && !Array.isArray(p.items)) {
      const itemObj = p.items as Record<string, unknown>;
      if (itemObj.properties) {
        const subKeys = Object.keys(itemObj.properties as Record<string, unknown>).slice(0, 8);
        descStr = `List of items containing: ${subKeys.map((k) => `\`${k}\``).join(', ')}.`;
      }
    }
    rows.push(`| \`${key}\` | ${typeStr} | ${reqStr} | ${consStr} | ${escapePipe(descStr || '—')} |`);
  }
  return rows.join('\n');
}

function collectUnionVariants(schema: Record<string, unknown>): Record<string, unknown>[] {
  if (schema.properties) return [schema];
  const variants = Array.isArray(schema.anyOf)
    ? (schema.anyOf as Record<string, unknown>[])
    : Array.isArray(schema.oneOf)
      ? (schema.oneOf as Record<string, unknown>[])
      : null;
  if (!variants || variants.length === 0) return [schema];
  return variants.flatMap((v) => collectUnionVariants(v));
}

function renderSchemaTable(schema: Record<string, unknown> | undefined): string {
  if (!schema || typeof schema !== 'object') {
    return '_See OpenAPI specification at [`https://api.unitcostlab.com/openapi.json`](https://api.unitcostlab.com/openapi.json)._';
  }
  const flattened = collectUnionVariants(schema);
  if (flattened.length > 1) {
    return flattened
      .map((variant, i) => {
        const variantProps = (variant.properties ?? {}) as Record<string, Record<string, unknown>>;
        const modeProp = variantProps.mode;
        const modeLabel =
          modeProp?.const !== undefined
            ? `Mode \`${String(modeProp.const)}\``
            : Array.isArray(modeProp?.enum) && modeProp.enum.length === 1
              ? `Mode \`${String(modeProp.enum[0])}\``
              : `Variant ${i + 1}`;
        return `### ${modeLabel}\n\n${renderSingleSchemaObjectTable(variant)}`;
      })
      .join('\n\n');
  }

  return renderSingleSchemaObjectTable(flattened[0] ?? schema);
}

function formatPrice(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

function renderSyncToolPage(
  tool: StudioToolCatalogEntry,
  schema: Record<string, unknown> | undefined,
  siblings: StudioToolCatalogEntry[],
  liveManifest: LiveTasksManifest,
): string {
  const groupInfo = MATRIX_GROUP_LABELS[tool.matrixGroup];
  const groupLabel = groupInfo ? groupInfo.title : tool.matrixGroup;
  const verticalActor = liveManifest.actors[tool.matrixGroup];
  const mainActor = liveManifest.actors.all ?? {
    actor_slug: 'unitcostlab-meta-api',
    actor_id: 'E7MyeeBoCc8zsjpLL',
    title: 'UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs',
    url: 'https://apify.com/unitcostlab/unitcostlab-meta-api',
    tool_count: 38,
  };
  const matchingTasks = liveManifest.tasks.filter((t) => t.tool === tool.mcpName);

  const exampleJson = JSON.stringify(tool.inputExample ?? {}, null, 2);
  const mcpCallJson = JSON.stringify(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: tool.mcpName,
        arguments: tool.inputExample ?? {},
      },
    },
    null,
    2,
  );

  const scenariosSection =
    Array.isArray(tool.scenarios) && tool.scenarios.length > 0
      ? tool.scenarios
          .map((s) => {
            const label = s.title || s.taskSlug || 'Scenario';
            const detail = s.summary ? ` — ${s.summary}` : '';
            return `- **${label}**${detail}`;
          })
          .join('\n')
      : '- Deterministic API evaluation covering the primary use case described above.';

  const tasksSection =
    matchingTasks.length > 0
      ? matchingTasks.map((t) => `- [${t.title}](${t.url}) (\`${t.actor_slug}\`)`).join('\n')
      : `- Run directly via [${verticalActor?.title ?? mainActor.title}](${verticalActor?.url ?? mainActor.url}) with \`"tool": "${tool.mcpName}"\`.`;

  const relatedLinks = siblings
    .filter((s) => s.slug !== tool.slug)
    .map((s) => `- [#${s.index} ${s.title}](./${s.slug}.md) (\`${s.creditsPerCall} cr\` / \`${formatPrice(s.priceUsd)}\`)`)
    .join('\n');

  const registryName = `com.unitcostlab.api/${tool.slug}`;
  const registryUrl = `https://registry.modelcontextprotocol.io/v0.1/servers/${encodeURIComponent(registryName)}/versions/latest`;
  const singleMcpUrl = `https://api.unitcostlab.com/mcp/${tool.slug}`;
  const singleOpenApiUrl = `https://api.unitcostlab.com/openapi/${tool.slug}.json`;

  const lines = [
    `# #${tool.index} ${tool.title}`,
    '',
    `[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/${tool.slug}) · [Single-Tool OpenAPI 3.1](${singleOpenApiUrl}) · [Official MCP Registry](${registryUrl})`,
    '',
    `> **REST:** \`POST https://api.unitcostlab.com${tool.routePath}\`  `,
    `> **Dedicated Single-Tool MCP:** \`${singleMcpUrl}\` (\`${tool.mcpName}\`) · **Full 38-Tool Studio MCP:** \`https://api.unitcostlab.com/mcp\`  `,
    `> **Official MCP Registry:** \`${registryName}\` (\`v1.6.0\`, \`status: active\`)  `,
    `> **Price:** \`${tool.creditsPerCall} credits\` (\`${formatPrice(tool.priceUsd)}\` per valid result; \`$0.00\` on \`400/401/402/413/429/503\` errors)  `,
    `> **Vertical:** ${groupLabel} · **Domain:** ${tool.domain}  `,
    `> **Target Audience:** ${tool.audience}  `,
    `> **Latency Target:** ${tool.latencyTarget} · **Execution Mode:** ${tool.openWorldHint ? 'Deterministic rules + optional live zero-cost official APIs' : 'Pure deterministic local engine'}`,
    '',
    '## Overview',
    '',
    tool.description,
    '',
    ...(tool.tags.length > 0 ? [`**Tags:** ${tool.tags.map((t: string) => `\`${t}\``).join(' ')}`, ''] : []),
    `## Supported Scenarios (${tool.scenarios.length} Built-In Presets)`,
    '',
    scenariosSection,
    '',
    '## Input Parameters',
    '',
    renderSchemaTable(schema),
    '',
    '## Usage Examples',
    '',
    '### 1. REST API (`curl` + Prepaid Bearer Key)',
    '',
    '```bash',
    `curl -sS -X POST "https://api.unitcostlab.com${tool.routePath}" \\`,
    '  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '${escapeBashSingleQuote(exampleJson)}'`,
    '```',
    '',
    `### 2. Streamable HTTP MCP (Dedicated Single-Tool \`/mcp/${tool.slug}\` or Full \`/mcp\`)`,
    '',
    `Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server \`${singleMcpUrl}\` (or the full 38-tool gateway \`https://api.unitcostlab.com/mcp\`) and invoke \`${tool.mcpName}\`:`,
    '',
    '```json',
    mcpCallJson,
    '```',
    '',
    '### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)',
    '',
    `Send the same \`POST https://api.unitcostlab.com${tool.routePath}\` request without an API key to receive an \`HTTP 402\` quote for **${formatPrice(tool.priceUsd)} USDC** on Base Mainnet (\`eip155:8453\`), then retry with your signed \`PAYMENT-SIGNATURE\` header.`,
    '',
    '### 4. Run on Apify Store (Pay-Per-Event)',
    '',
    ...(verticalActor
      ? [
          `- **Dedicated Vertical Actor:** [${verticalActor.title}](${verticalActor.url})`,
          `- **Full 38-API Studio Actor:** [${mainActor.title}](${mainActor.url})`,
        ]
      : [`- **Apify Store Actor:** [${mainActor.title}](${mainActor.url})`]),
    '',
    '**Ready-to-Run Apify Public Tasks:**',
    '',
    tasksSection,
    '',
    '## Pricing & Zero-Charge Contract',
    '',
    `- **Unit Cost:** \`${tool.creditsPerCall} credits\` (\`${formatPrice(tool.priceUsd)}\`) under the unified \`cent_v2\` ledger (\`1 credit = $0.01\`).`,
    '- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.',
    '- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.',
    '',
    `## Related Tools in ${groupLabel}`,
    '',
    relatedLinks,
    '',
  ];

  return lines.join('\n');
}

function renderMonitorPage(
  mon: (typeof monitors)[number],
  idx: number,
  allMonitors: typeof monitors,
): string {
  const jsonSchema = zodToJsonSchema(mon.schema, { $refStrategy: 'none', target: 'jsonSchema7' }) as Record<
    string,
    unknown
  >;
  const priceUsd = mon.credits * 0.01;
  const firstScenario = mon.scenarios[0];
  const previewBody = JSON.stringify(
    {
      product: mon.slug,
      input: firstScenario?.input ?? {},
    },
    null,
    2,
  );
  const subBody = JSON.stringify(
    {
      product: mon.slug,
      input: firstScenario?.input ?? {},
      interval_hours: 24,
      retention_days: 14,
      report_mode: 'changes_only',
      max_credits: mon.credits * 10,
    },
    null,
    2,
  );

  const scenariosList = mon.scenarios
    .map((s) => `- **${s.id}** — ${s.title}`)
    .join('\n');

  const relatedMonitors = allMonitors
    .filter((m) => m.slug !== mon.slug)
    .map((m) => `- [${m.title}](./${m.slug}.md) (\`${m.credits} cr\` / \`${formatPrice(m.credits * 0.01)}\`)`)
    .join('\n');

  const lines = [
    `# Async Monitor #${idx + 1}: ${mon.title}`,
    '',
    `[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)`,
    '',
    `> **Product Slug:** \`${mon.slug}\`  `,
    `> **Endpoints:** \`POST https://api.unitcostlab.com/v1/monitors/preview\` · \`POST https://api.unitcostlab.com/v1/monitors/jobs\`  `,
    `> **Price:** \`${mon.credits} credits\` (\`${formatPrice(priceUsd)}\` per preview or first claim of each report version; repeat claims cost \`$0.00\`)  `,
    `> **Auth:** Prepaid Bearer API key only (\`Authorization: Bearer ama_live_...\`)  `,
    `> **Target Audience:** ${mon.audience}  `,
    `> **Input Policy:** Authorized, de-identified caller-supplied snapshots only`,
    '',
    '## Overview',
    '',
    mon.description,
    '',
    'Unlike synchronous single-shot endpoints (`#1–#38`), asynchronous monitors evaluate multi-day or multi-snapshot series over time, store versioned diff reports (`all_updates` or `changes_only`), accept incremental sample uploads (`POST /v1/monitors/jobs/:jobId/samples`), and let callers claim each report version on demand.',
    '',
    `## Supported Scenarios (${mon.scenarios.length} Built-In Presets)`,
    '',
    scenariosList,
    '',
    '## Snapshot Input Schema',
    '',
    renderSchemaTable(jsonSchema),
    '',
    '## Workflow & Usage Examples',
    '',
    '### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)',
    '',
    `Evaluates your snapshot series immediately and charges \`${mon.credits} credits\` (\`${formatPrice(priceUsd)}\`) on a valid report (supports \`Idempotency-Key\`):`,
    '',
    '```bash',
    'curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \\',
    '  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '${escapeBashSingleQuote(previewBody)}'`,
    '```',
    '',
    '### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)',
    '',
    'Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):',
    '',
    '```bash',
    'curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \\',
    '  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '${escapeBashSingleQuote(subBody)}'`,
    '```',
    '',
    '### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports',
    '',
    '- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`',
    '- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`',
    '- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`',
    '- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`',
    '- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)',
    '',
    '## Limits & Billing Contract',
    '',
    `- **Per Preview / First Report Claim:** \`${mon.credits} credits\` (\`${formatPrice(priceUsd)}\`).`,
    '- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.',
    '- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.',
    '',
    '## Other Asynchronous Monitors',
    '',
    relatedMonitors,
    '',
  ];

  return lines.join('\n');
}

function renderIndexPage(
  tools: StudioToolCatalogEntry[],
  allMonitors: typeof monitors,
  liveManifest: LiveTasksManifest,
): string {
  const groups: MatrixGroupId[] = [
    'trade-sourcing',
    'compliance-legal',
    'devops-software',
    'ecommerce-intel',
  ];

  const sections: string[] = [
    '# UnitCostLab Tool Catalog — All 44 Standalone Tool Pages (v1.6.0)',
    '',
    '[← Back to Main README](../../README.md) · [Live Interactive Portal](https://api.unitcostlab.com/tools) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi.json) · [Glama MCP](https://glama.ai/mcp/connectors?query=namespace%3Acom.unitcostlab.api) · [Official MCP Registry (38 Servers)](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.unitcostlab.api)',
    '',
    'Every UnitCostLab Meta-API has a dedicated documentation page below with full OpenAPI / JSON Schema parameters, dedicated single-tool `/mcp/:slug` and `/openapi/:slug.json` URLs, Official MCP Registry listings, scenarios, REST `curl` examples, x402 Base Mainnet USDC pricing, and direct Apify Public Task links.',
    '',
    '- **38 Synchronous REST & MCP APIs** (`160` scenarios, `$0.03–$0.24` per valid result, `$0.00` on errors; **38/38** isolated `/mcp/:slug` endpoints, **38/38** Official MCP Registry servers, **38/38** Apify Public Task landing pages)',
    '- **6 Asynchronous Monitors** (`11` scenarios, `$0.06–$0.12` per preview or first report claim, prepaid Bearer key only)',
    '- **Total:** **44 products · 171 scenarios** · **38 Official MCP Registry Servers** · **5 Apify Store Actors · 50 live Apify Public Tasks (100% sync tool coverage)**',
    '',
  ];

  for (const g of groups) {
    const groupTools = tools.filter((t) => t.matrixGroup === g);
    const groupMeta = MATRIX_GROUP_LABELS[g];
    const actor = liveManifest.actors[g];
    sections.push(`## ${groupMeta.title} (${groupTools.length} APIs)`);
    sections.push('');
    sections.push(`_${groupMeta.subtitle}_`);
    sections.push('');
    if (actor) {
      sections.push(`> **Dedicated Apify Store Actor:** [${actor.title}](${actor.url}) (10 ready-to-run Public Tasks)`);
      sections.push('');
    }
    sections.push('| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |');
    sections.push('| :-: | :--- | :--- | :--- | :---: | :--- |');
    for (const t of groupTools) {
      sections.push(
        `| **#${t.index}** | [${escapePipe(t.title)}](./${t.slug}.md) | \`POST ${t.routePath}\` | \`${t.mcpName}\` | \`${t.creditsPerCall} cr\` (\`${formatPrice(t.priceUsd)}\`) | ${escapePipe(t.audience)} |`,
      );
    }
    sections.push('');
  }

  sections.push(`## Asynchronous Scheduled Monitors (${allMonitors.length} Products · 11 Scenarios)`);
  sections.push('');
  sections.push('> Mounted at [`GET https://api.unitcostlab.com/v1/monitors`](https://api.unitcostlab.com/v1/monitors) — prepaid Bearer API key only (`$0.00` on repeat claims and errors).');
  sections.push('');
  sections.push('| # | Standalone Doc Page | Product Slug | Scenarios | Price | Target Audience |');
  sections.push('| :-: | :--- | :--- | :---: | :---: | :--- |');
  allMonitors.forEach((m, i) => {
    sections.push(
      `| **M${i + 1}** | [${escapePipe(m.title)}](./${m.slug}.md) | \`${m.slug}\` | ${m.scenarios.length} | \`${m.credits} cr\` (\`${formatPrice(m.credits * 0.01)}\`) | ${escapePipe(m.audience)} |`,
    );
  });
  sections.push('');

  return sections.join('\n');
}

function main() {
  const tools = getStudioToolCatalog();
  const liveManifest: LiveTasksManifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'ops', 'apify-matrix', 'live-public-tasks.json'), 'utf8'),
  );

  // Build OpenAPI spec directly from source without starting HTTP server
  const fakeConfig = {
    publicBaseUrl: 'https://api.unitcostlab.com',
    appVersion: '1.6.0',
    x402Enabled: true,
    x402Network: 'eip155:8453',
  } as unknown as AppConfig;
  const openApi = buildOpenApiSpec(fakeConfig) as {
    paths?: Record<
      string,
      {
        post?: {
          requestBody?: {
            content?: {
              'application/json'?: {
                schema?: Record<string, unknown>;
              };
            };
          };
        };
      }
    >;
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Clean stale .md files in docs/tools first
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.endsWith('.md')) fs.unlinkSync(path.join(OUT_DIR, f));
  }

  // Generate 38 sync tool pages
  for (const tool of tools) {
    const schema = openApi.paths?.[tool.routePath]?.post?.requestBody?.content?.['application/json']?.schema;
    const siblings = tools.filter((t) => t.matrixGroup === tool.matrixGroup);
    const md = renderSyncToolPage(tool, schema, siblings, liveManifest);
    fs.writeFileSync(path.join(OUT_DIR, `${tool.slug}.md`), md, 'utf8');
  }

  // Generate 6 async monitor pages
  monitors.forEach((mon, idx) => {
    const md = renderMonitorPage(mon, idx, monitors);
    fs.writeFileSync(path.join(OUT_DIR, `${mon.slug}.md`), md, 'utf8');
  });

  // Generate master index README.md
  const indexMd = renderIndexPage(tools, monitors, liveManifest);
  fs.writeFileSync(path.join(OUT_DIR, 'README.md'), indexMd, 'utf8');

  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.md')).sort();
  console.log(`Generated ${files.length} files in docs/tools/ (${tools.length} sync + ${monitors.length} monitors + 1 README index).`);
}

main();
