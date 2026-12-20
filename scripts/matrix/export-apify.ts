#!/usr/bin/env tsx
/**
 * UnitCostLab Matrix Apify Exporter
 *
 * All Actor files, Public Tasks and four vertical thin shells are derived from
 * the synchronous catalog. Handwritten copy and legacy flat field editors live
 * under ops/apify-matrix/templates, separate from generated files.
 *
 * Zero network calls, zero external paid APIs.
 */

import fs from 'node:fs';
import path from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import landedCostFields from '../../ops/apify-matrix/templates/landed-cost-fields.json' with { type: 'json' };
import toolCopy from '../../ops/apify-matrix/templates/tool-copy.json' with { type: 'json' };
import { loadConfig } from '../../src/config.js';
import {
  getStudioToolCatalog,
  MATRIX_GROUP_LABELS,
  type MatrixGroupId,
  type StudioToolCatalogEntry,
} from '../../src/core/catalog.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../../src/core/credits.js';
import { buildOpenApiSpec } from '../../src/shells/monid-connector.js';

const ROOT = process.cwd();

const ACTOR_NAME = 'cn-us-landed-cost-tariff-mcp';
const ACTOR_VERSION = pkg.version.split('.').slice(0, 2).join('.');
const GROUPS = Object.keys(MATRIX_GROUP_LABELS) as MatrixGroupId[];
const copy: Record<string, { option: string; intent: string; latency: string; summary: string }> = toolCopy;

function buildActor(catalog: StudioToolCatalogEntry[]) {
  const prices = catalog.map(t => t.priceUsd);
  const range = `$${Math.min(...prices).toFixed(2)}–$${Math.max(...prices).toFixed(2)}`;
  return {
    actorSpecification: 1,
    name: ACTOR_NAME,
    title: `UnitCostLab — ${catalog.length} Trade, Compliance, Research & Market Intel MCP APIs`,
    description: `${catalog.length} REST, Streamable HTTP MCP (/mcp) and Dataset Run tools. Check tariffs, FOB and packaging costs, suppliers, product safety, software, citations, prices, reviews and event risks. Apify charges ${range} per successful result and zero on errors.`,
    version: ACTOR_VERSION,
    buildTag: 'latest',
    usesStandbyMode: true,
    webServerMcpPath: '/mcp',
    webServerSchema: './web_server_openapi.json',
    input: './input_schema.json',
    output: './output_schema.json',
    storages: { dataset: './dataset_schema.json' },
    dockerfile: '../Dockerfile',
    readme: './README.md',
  };
}

function buildInputSchema(catalog: StudioToolCatalogEntry[]) {
  return {
    title: 'UnitCostLab Meta-API Studio Input (Standby MCP/REST & Standard Dataset Run)',
    description: `Select any of the ${catalog.length} UnitCostLab MCP tools and pass its JSON payload for Standard Dataset Runs or Apify Public Tasks. In Standby mode (/mcp and /v1/*), all fields are optional. Omitting 'tool' and 'payload' falls back to the top-level CN-US Landed Cost fields for backward compatibility.`,
    type: 'object',
    schemaVersion: 1,
    properties: {
      tool: {
        title: 'MCP Tool (Standard Run / Public Task)',
        type: 'string',
        description: `Which of the ${catalog.length} UnitCostLab tools to run in Standard Dataset mode.`,
        editor: 'select',
        enum: catalog.map(t => t.mcpName),
        enumTitles: catalog.map(t =>
          `#${t.index} ${copy[t.mcpName]?.option ?? t.title} ($${t.priceUsd.toFixed(2)} / ${t.creditsPerCall} units)`),
        default: 'calculate_cn_us_landed_cost',
      },
      payload: {
        title: 'Tool JSON Payload',
        type: 'object',
        description: 'Request JSON object for the selected tool. When provided, overrides the legacy flat landed-cost fields below.',
        editor: 'json',
      },
      ...landedCostFields,
    },
    required: [],
  };
}

function buildOutputSchema(toolCount: number) {
  return {
    actorOutputSchemaVersion: 1,
    title: 'UnitCostLab Meta-API Studio Structured Output',
    description: `Structured JSON reports for all ${toolCount} UnitCostLab REST/MCP tools in Standby mode. Standard Actor Runs and Apify Public Tasks write tool, route, verdict, credits_charged, price_usd, latency_ms and output to the Dataset.`,
    properties: {
      results: {
        type: 'string',
        title: 'Verification Results Dataset',
        description: 'Default dataset items URL containing structured verification outputs for each tool run.',
        template: '{{links.apiDefaultDatasetUrl}}/items',
      },
      summary: {
        type: 'string',
        title: 'Run Summary (OUTPUT)',
        description: 'Key-value store OUTPUT record summarizing verdict, credits charged, and latency.',
        template: '{{links.apiDefaultKeyValueStoreUrl}}/records/OUTPUT',
      },
    },
  };
}

function buildActorReadme(catalog: StudioToolCatalogEntry[]): string {
  const intents = catalog.map(t =>
    `- **${copy[t.mcpName]?.intent ?? t.title}** → \`${t.mcpName}\` (\`$${t.priceUsd.toFixed(2)}\`)`).join('\n');
  const tables = GROUPS.map((group, i) => {
    const rows = catalog.filter(t => t.matrixGroup === group).map(t => {
      const detail = copy[t.mcpName];
      const latency = detail?.latency ?? `\`${t.latencyTarget}\``;
      const summary = detail?.summary ?? t.description.replaceAll('|', '\\|');
      return `| ${t.index} | \`${t.mcpName}\` | \`POST ${t.routePath}\` | ${t.creditsPerCall} (\`$${t.priceUsd.toFixed(2)}\`) | ${latency} | ${summary} |`;
    });
    return `### Group ${i + 1} — ${MATRIX_GROUP_LABELS[group].title}

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Latency Target | What It Does |
| --- | --- | --- | --- | --- | --- |
${rows.join('\n')}`;
  });
  const usage = fs.readFileSync(path.join(ROOT, 'ops/apify-matrix/templates/usage.md'), 'utf8');
  return `# UnitCostLab Meta-API Studio — ${catalog.length} synchronous REST and MCP tools

Use **Standby Mode** for real-time Streamable HTTP MCP (\`/mcp\`) and REST requests. Use **Standard Dataset Runs** or **Apify Public Tasks** for structured Dataset results.

Each tool returns structured JSON with a response limit. The four #9–12 samples fit within 3 KiB each. Invalid requests (400), oversized requests or reports (413) and required upstream outages (503) incur no usage charge.

---

## Which Tool Should My Agent Call? (Quick Intent Router)

${intents}

---

## Included Tools (${catalog.length} Endpoints)

All tools use **Apify Pay-Per-Event** at \`$${CREDIT_UNIT_USD.toFixed(2)}\` per \`${APIFY_PPE_EVENT_NAME}\` unit. Charges apply **only after a valid result is returned or pushed to the Dataset**.

${tables.join('\n\n')}

---

${usage}`;
}

function buildPayPerEventSpec(catalog: StudioToolCatalogEntry[]): Record<string, unknown> {
  const breakdown = catalog
    .map((t) => `${t.shortLabel.replace(/^#\d+\s+/, '')}: ${t.creditsPerCall} units ($${t.priceUsd.toFixed(2)})`)
    .join('; ');

  return {
    events: [
      {
        eventName: APIFY_PPE_EVENT_NAME,
        eventTitle: 'UnitCostLab Meta-API / MCP Credit (Success Only)',
        eventDescription: `Fine-grained $0.01 billing unit charged only after a successful HTTP 200, MCP tool call, or Actor Dataset item. Rates across all ${catalog.length} tools — ${breakdown}. Validation errors (400) and upstream outages (503) are never charged.`,
        eventPriceUsd: CREDIT_UNIT_USD,
      },
    ],
  };
}

function buildDatasetSchema(): Record<string, unknown> {
  return {
    actorSpecification: 1,
    fields: {
      type: 'object',
      properties: {
        tool: { type: 'string', title: 'Tool' },
        route: { type: 'string', title: 'Endpoint' },
        credits_charged: { type: 'integer', title: 'Credits Charged' },
        price_usd: { type: 'number', title: 'Price (USD)' },
        verdict: { type: 'string', title: 'Verdict / Mode' },
        latency_ms: { type: 'integer', title: 'Latency (ms)' },
        output: { type: 'object', title: 'Structured JSON Result' },
      },
    },
    views: {
      overview: {
        title: 'UnitCostLab Verification Overview',
        transformation: {
          fields: ['tool', 'route', 'verdict', 'credits_charged', 'price_usd', 'latency_ms'],
        },
        display: {
          component: 'table',
          properties: {
            tool: { label: 'MCP Tool', format: 'text' },
            route: { label: 'REST Route', format: 'text' },
            verdict: { label: 'Verdict / Mode', format: 'text' },
            credits_charged: { label: 'Credits ($0.01)', format: 'number' },
            price_usd: { label: 'USD', format: 'number' },
            latency_ms: { label: 'Latency (ms)', format: 'number' },
          },
        },
      },
    },
  };
}

function buildPublicTasksManifest(catalog: StudioToolCatalogEntry[]) {
  const tasks = catalog.flatMap((tool) =>
    tool.scenarios.map((scenario) => ({
      task_slug: `ucl-${scenario.taskSlug}`,
      scenario_id: scenario.id,
      title: scenario.title,
      search_intent_query: scenario.searchIntentQuery,
      matrix_group: tool.matrixGroup,
      description: scenario.summary,
      actor_name: ACTOR_NAME,
      credits_per_run: tool.creditsPerCall,
      price_usd: tool.priceUsd,
      input: {
        tool: tool.mcpName,
        payload: scenario.payload ?? {
          ...tool.inputExample,
          ...(scenario.inputOverride ?? {}),
        },
      },
    })),
  );

  return {
    schema_version: '1.0',
    generated_from: 'src/core/catalog.ts',
    base_actor: ACTOR_NAME,
    ppe_event: APIFY_PPE_EVENT_NAME,
    ppe_unit_usd: CREDIT_UNIT_USD,
    task_count: tasks.length,
    tasks,
  };
}

function buildThinShellManifests(catalog: StudioToolCatalogEntry[]): Array<{
  group: MatrixGroupId;
  actorJson: Record<string, unknown>;
  readmeMd: string;
}> {
  return GROUPS.map((group) => {
    const label = MATRIX_GROUP_LABELS[group];
    const groupTools = catalog.filter((t) => t.matrixGroup === group);
    const actorSlug = `unitcostlab-${group}-mcp`;
    const toolListText = groupTools
      .map((t) => `${t.mcpName} ($${t.priceUsd.toFixed(2)})`)
      .join(', ');

    const actorJson = {
      actorSpecification: 1,
      name: actorSlug,
      title: `UnitCostLab ${label.title} — ${groupTools.length} Deterministic MCP & API Tools`,
      description: `${label.subtitle}. Includes ${toolListText}. Runs in Apify Standby MCP (/mcp) and Standard Dataset Run modes with pay-per-event ($0.01/unit) billing and strict zero charge on invalid input or upstream outage.`,
      version: ACTOR_VERSION,
      buildTag: 'latest',
      usesStandbyMode: true,
      webServerMcpPath: '/mcp',
      dockerfile: '../../../Dockerfile',
      environmentVariables: {
        UNITCOSTLAB_MATRIX_GROUP: group,
        UNITCOSTLAB_ENABLED_TOOLS: groupTools.map((t) => t.mcpName).join(','),
      },
    };

    const rows = groupTools
      .map(
        (t) =>
          `| \`${t.mcpName}\` | \`POST ${t.routePath}\` | ${t.creditsPerCall} credits (\`$${t.priceUsd.toFixed(2)}\`) | ${t.latencyTarget} |`,
      )
      .join('\n');

    const readmeMd = `# UnitCostLab — ${label.title}

${label.subtitle}.

## Included Deterministic Tools (${groupTools.length})

| MCP Tool | REST Endpoint | Apify PPE Cost (\`unitcost-credit\`) | Typical Latency |
| --- | --- | --- | --- |
${rows}

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to \`/mcp\` or send JSON \`POST\` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass \`{ "tool": "<mcp_tool>", "payload": { ... } }\` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (\`${APIFY_PPE_EVENT_NAME}\` at \`$${CREDIT_UNIT_USD.toFixed(2)}\` per credit) **only after a successful result**.
- Validation errors (\`HTTP 400\`) and external upstream outages (\`HTTP 503\`) are **never charged**.
`;

    return { group, actorJson, readmeMd };
  });
}

function buildApifyStandbyOpenApiSpec(
  config: ReturnType<typeof loadConfig>,
  catalog: StudioToolCatalogEntry[],
): Record<string, unknown> {
  const full = buildOpenApiSpec(config) as {
    openapi: string;
    info: Record<string, unknown>;
    paths: Record<string, { get?: unknown; post?: {
      operationId: string;
      parameters?: Array<{ in: string; name: string }>;
      responses: Record<string, { headers?: Record<string, unknown> }>;
    } }>;
    components?: Record<string, unknown>;
  };
  if (full.info.version !== pkg.version || !full.paths['/health']?.get) {
    throw new Error(`Expected OpenAPI ${pkg.version} with a /health endpoint`);
  }
  // Only the synchronous routes and health check are exposed by this Actor.
  const apifyPaths: Record<string, unknown> = {};
  for (const tool of catalog) {
    const spec = full.paths[tool.routePath];
    if (spec?.post?.operationId !== tool.mcpName) {
      throw new Error(`Missing or inconsistent OpenAPI operation for ${tool.routePath}`);
    }
    // Standby uses Apify PPE. A caller must never be prompted for an additional
    // gateway payment proof. Keep the operation's payload and status schemas.
    const post = spec.post;
    delete (post as Record<string, unknown>)['x-payment-info'];
    if (post.parameters) {
      post.parameters = post.parameters.filter(p => p.in !== 'header' || p.name !== 'PAYMENT-SIGNATURE');
    }
    const payment = post.responses[402];
    if (payment?.headers?.['PAYMENT-REQUIRED']) {
      delete payment.headers['PAYMENT-REQUIRED'];
      if (!Object.keys(payment.headers).length) delete payment.headers;
    }
    apifyPaths[tool.routePath] = spec;
  }
  apifyPaths['/health'] = full.paths['/health'];

  const { ['x-guidance']: _offPlatformGuidance, ...cleanInfo } = full.info as Record<string, unknown>;

  return {
    openapi: full.openapi,
    info: {
      ...cleanInfo,
      description: `UnitCostLab offers ${catalog.length} synchronous REST and Streamable HTTP MCP (/mcp) tools on Apify. Pay-Per-Event (${APIFY_PPE_EVENT_NAME}, $${CREDIT_UNIT_USD.toFixed(2)}/unit) applies only after a valid result.`,
    },
    servers: [{ url: '/' }],
    paths: apifyPaths,
    components: {
      ...full.components,
      securitySchemes: {
        apifyToken: {
          type: 'http',
          scheme: 'bearer',
          description: 'Apify API token passed via Authorization: Bearer <APIFY_TOKEN> in Standby mode.',
        },
      },
    },
  };
}

function main() {
  const config = loadConfig({
    publicBaseUrl: 'https://api.unitcostlab.com',
  });
  const catalog = getStudioToolCatalog(config);
  const manifest = buildPublicTasksManifest(catalog);
  for (const tool of catalog) {
    if (tool.priceUsd !== Number((tool.creditsPerCall * CREDIT_UNIT_USD).toFixed(2))) {
      throw new Error(`Inconsistent credit and USD rates for ${tool.mcpName}`);
    }
  }
  if (new Set(manifest.tasks.map(t => t.task_slug)).size !== manifest.task_count) {
    throw new Error('Duplicate Apify Public Task slug');
  }

  // Build and validate the full set before touching any previously exported files.
  const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
  const files: Record<string, string> = {
    '.actor/actor.json': json(buildActor(catalog)),
    '.actor/README.md': buildActorReadme(catalog),
    '.actor/input_schema.json': json(buildInputSchema(catalog)),
    '.actor/output_schema.json': json(buildOutputSchema(catalog.length)),
    '.actor/web_server_openapi.json': json(buildApifyStandbyOpenApiSpec(config, catalog)),
    '.actor/pay_per_event.json': json(buildPayPerEventSpec(catalog)),
    '.actor/dataset_schema.json': json(buildDatasetSchema()),
    'ops/apify-matrix/public-tasks.json': json(manifest),
  };
  for (const shell of buildThinShellManifests(catalog)) {
    const base = `ops/apify-matrix/thin-shells/${shell.group}`;
    files[base + '.actor.json'] = json(shell.actorJson);
    files[base + '.README.md'] = shell.readmeMd;
  }
  for (const [file, content] of Object.entries(files)) {
    if (/\b(stripe|x402)\b|buy\.stripe\.com|checkout\/success|ama_live_/i.test(content)) {
      throw new Error(`Off-platform payment reference in ${file}`);
    }
  }
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(ROOT, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
    console.log(`wrote ${file}`);
  }
  console.log(`${catalog.length} synchronous tools, ${manifest.task_count} task presets, ${GROUPS.length} thin shells`);
}

main();
