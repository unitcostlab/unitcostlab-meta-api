#!/usr/bin/env tsx
/**
 * UnitCostLab Matrix Apify Exporter
 *
 * Deterministically syncs:
 *   1. .actor/web_server_openapi.json  (100% locked to buildOpenApiSpec)
 *   2. .actor/pay_per_event.json       (unified unitcost-credit = $0.01)
 *   3. .actor/dataset_schema.json      (Apify Standard Run Dataset view)
 *   4. ops/apify-matrix/public-tasks.json (long-tail Apify Public Tasks catalog)
 *   5. ops/apify-matrix/thin-shells/<group>.actor.json (4 vertical thin-shell Actors)
 *
 * Zero network calls, zero external paid APIs.
 */

import fs from 'node:fs';
import path from 'node:path';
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

function writeJson(relPath: string, data: unknown): void {
  const absPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`wrote ${relPath}`);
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

function buildPublicTasksManifest(catalog: StudioToolCatalogEntry[]): Record<string, unknown> {
  const tasks = catalog.flatMap((tool) =>
    tool.scenarios.map((scenario) => ({
      task_slug: `ucl-${scenario.taskSlug}`,
      title: scenario.title,
      search_intent_query: scenario.searchIntentQuery,
      matrix_group: tool.matrixGroup,
      description: scenario.summary,
      actor_name: 'cn-us-landed-cost-tariff-mcp',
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
    base_actor: 'cn-us-landed-cost-tariff-mcp',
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
  const groups = Object.keys(MATRIX_GROUP_LABELS) as MatrixGroupId[];
  return groups.map((group) => {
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
      version: '1.4',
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

function buildApifyStandbyOpenApiSpec(config: ReturnType<typeof loadConfig>): Record<string, unknown> {
  const full = buildOpenApiSpec(config) as {
    openapi: string;
    info: Record<string, unknown>;
    servers?: unknown;
    paths: Record<string, unknown>;
    components?: Record<string, unknown>;
  };
  const apifyPaths: Record<string, unknown> = {};
  for (const [route, spec] of Object.entries(full.paths)) {
    if (route === '/v1/account/balance') continue;
    apifyPaths[route] = spec;
  }

  return {
    openapi: full.openapi,
    info: {
      ...full.info,
      description:
        'UnitCostLab Meta-API Studio on Apify: 12 deterministic Trade, Compliance, DevSecOps & E-Commerce REST + Streamable HTTP MCP (/mcp) endpoints billed strictly via Apify Pay-Per-Event (unitcost-credit, $0.01/unit) only after a valid result.',
    },
    servers: [{ url: '/' }],
    paths: apifyPaths,
    components: {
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

  writeJson('.actor/web_server_openapi.json', buildApifyStandbyOpenApiSpec(config));
  writeJson('.actor/pay_per_event.json', buildPayPerEventSpec(catalog));
  writeJson('.actor/dataset_schema.json', buildDatasetSchema());
  writeJson('ops/apify-matrix/public-tasks.json', buildPublicTasksManifest(catalog));

  for (const shell of buildThinShellManifests(catalog)) {
    writeJson(`ops/apify-matrix/thin-shells/${shell.group}.actor.json`, shell.actorJson);
    const mdPath = path.join(ROOT, `ops/apify-matrix/thin-shells/${shell.group}.README.md`);
    fs.writeFileSync(mdPath, shell.readmeMd, 'utf8');
    console.log(`wrote ops/apify-matrix/thin-shells/${shell.group}.README.md`);
  }
}

main();
