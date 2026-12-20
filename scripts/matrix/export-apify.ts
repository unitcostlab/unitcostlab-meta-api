#!/usr/bin/env tsx
/** Offline export for the flagship Actor and the five official-data listings. */
import fs from 'node:fs';
import path from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import landedCostFields from '../../ops/apify-matrix/templates/landed-cost-fields.json' with { type: 'json' };
import { loadConfig } from '../../src/config.js';
import {
  getStudioToolCatalog, MATRIX_GROUP_LABELS, type MatrixGroupId, type StudioToolCatalogEntry,
} from '../../src/core/catalog.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../../src/core/credits.js';
import { compileMcpDescription, getDiscoverabilitySpecByMcpName } from '../../src/core/discoverability.js';
import { compileRecipeMcpDescription, RECIPES, type RecipeDefinition } from '../../src/recipes/index.js';
import { applyApifyOpenApiBilling, buildOpenApiSpec } from '../../src/shells/monid-connector.js';

const ROOT = process.cwd();
const stage = process.env.UNITCOSTLAB_RELEASE_DIR || ROOT;
const ACTOR_NAME = 'unitcostlab-live-data-recipes';
const OFFICIAL_NAME = 'unitcostlab-meta-api';
const FLAGSHIP_LINK = '[UnitCostLab Live-Data Recipes](https://apify.com/unitcostlab/' + ACTOR_NAME + ')';
const ACTOR_VERSION = pkg.version.split('.').slice(0, 2).join('.');
const GROUPS = Object.keys(MATRIX_GROUP_LABELS) as MatrixGroupId[];
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
const usd = (price: number) => '$' + price.toFixed(2);
type Tool = RecipeDefinition | StudioToolCatalogEntry;

function selectRecipes() {
  const args = process.argv.slice(2);
  if (!args.length) return RECIPES;
  if (args.length !== 1 || !args[0]?.startsWith('--recipes=') || path.resolve(stage) === ROOT) {
    throw new Error('A scoped export requires UNITCOSTLAB_RELEASE_DIR outside the root and --recipes=R01,R02,...');
  }
  const ids = args[0].slice('--recipes='.length).split(',');
  const selected = RECIPES.filter(r => ids.includes(r.id));
  if (!selected.length || selected.length !== ids.length) throw new Error('Unknown, repeated or empty recipe ID');
  return selected;
}
const selected = selectRecipes();

function priceRange(tools: readonly Tool[]) {
  const prices = tools.map(t => t.priceUsd);
  const low = Math.min(...prices), high = Math.max(...prices);
  return low === high ? usd(low) : `${usd(low)}–${usd(high)}`;
}

function storeCopy(title: string, description: string, price: string) {
  // Keep the complete scenario intact in the manifest. The Store has tighter limits.
  const limit = (text: string, length: number) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= length) return clean;
    const segment = clean.slice(0, length + 1);
    const boundary = segment.lastIndexOf(' ');
    return segment.slice(0, boundary > 0 ? boundary : length).replace(/[ ,.:;&/–—-]+$/u, '');
  };
  const label = title.replace(/\s*\(\$\d+\.\d+\)$/, '');
  const headline = limit(label, 59 - price.length).replace(/\s*\([^)]*$/, '').replace(/\s+(and|or|the|for)$/i, '') + ' ' + price;
  return { title: headline, seoTitle: headline, seoDescription: `${price}/result. ${limit(description, 150 - price.length)}` };
}

function toolLabel(tool: Tool) {
  return 'id' in tool ? tool.id : '#' + tool.index;
}

function taskCopy(tool: Tool) {
  const spec = 'discoverability' in tool ? tool.discoverability : getDiscoverabilitySpecByMcpName(tool.mcpName);
  if (!spec) throw new Error('Missing discoverability record: ' + tool.mcpName);
  return spec;
}

function buildActor(tools: readonly Tool[], group?: MatrixGroupId | 'official') {
  const flagship = !group;
  const vertical = group && group !== 'official' ? group : undefined;
  const name = vertical ? `unitcostlab-${vertical}-mcp` : flagship ? ACTOR_NAME : OFFICIAL_NAME;
  const title = vertical ? 'UnitCostLab ' + MATRIX_GROUP_LABELS[vertical].title : flagship
    ? 'UnitCostLab Live-Data Recipes | Market Intel' : 'UnitCostLab Trade & Official Data Checks';
  const summary = vertical ? MATRIX_GROUP_LABELS[vertical].subtitle : flagship
    ? `Run ${selected.length} live-data checks including ${selected[0]!.shortLabel.replace(/^R\d+ /, '')}. Also includes ${tools.length - selected.length} data tools.`
    : 'Check tariffs, suppliers, product compliance, software packages, citations and public records.';
  const range = priceRange(flagship ? selected : tools);
  const copy = storeCopy(title, summary, range);
  const mcp = flagship ? '/mcp/recipes' : '/mcp';
  const actor = {
    actorSpecification: 1, name, title: copy.title,
    description: `${summary} Standby MCP (${mcp}), REST and Dataset Runs. ${flagship ? 'Recipes cost' : 'Pay'} ${range} per result. No charge on validation or upstream failure.`,
    version: ACTOR_VERSION, buildTag: 'latest', usesStandbyMode: true,
    webServerMcpPath: mcp,
    webServerSchema: './web_server_openapi.json',
    input: './input_schema.json', output: './output_schema.json',
    storages: { dataset: './dataset_schema.json' },
    dockerfile: '../Dockerfile', readme: './README.md',
    ...((group || selected.length !== RECIPES.length) && { environmentVariables: {
      ...(vertical && { UNITCOSTLAB_MATRIX_GROUP: vertical }),
      UNITCOSTLAB_ENABLED_TOOLS: tools.map(t => t.mcpName).join(','),
    } }),
  };
  return { actor, copy };
}

function buildInputSchema(tools: readonly Tool[], legacy: boolean) {
  return {
    title: 'UnitCostLab Dataset Run',
    description: 'Select a tool and supply one request as payload. Standby reads request bodies directly.'
      + (legacy ? ' Only the landed-cost tool accepts the shipment form below.' : ''),
    type: 'object', schemaVersion: 1,
    properties: {
      tool: {
        title: 'MCP tool', type: 'string', editor: 'select',
        description: 'Run one check. Each option lists the price per delivered result.',
        enum: tools.map(t => t.mcpName),
        enumTitles: tools.map(t => `${toolLabel(t)} ${t.title} (${usd(t.priceUsd)} / ${t.creditsPerCall} units)`),
        default: tools[0]!.mcpName,
      },
      payload: {
        title: 'Tool input (JSON)', type: 'object', editor: 'json',
        description: 'Use the request fields for the selected tool. See the examples in the Actor README.',
      },
      ...(legacy && landedCostFields),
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

function actorGuide(tools: readonly Tool[], title: string, flagship: boolean, vertical: boolean) {
  const rows = tools.map(t => {
    const spec = taskCopy(t);
    const use = [spec.llmsRoutingTask, spec.minimumInput].join('. ').replaceAll('|', '\\|');
    const cost = `${t.creditsPerCall}${vertical ? ' credits' : ''} (\`${usd(t.priceUsd)}\`)`;
    return `| ${toolLabel(t)} | \`${t.mcpName}\` | \`POST ${t.routePath}\` | ${cost} | ${use} |`;
  });
  const first = tools[0]!;
  const sample = { tool: first.mcpName, payload: first.inputExample };
  return [
    ...(!flagship ? [`For multi-source checks, see ${FLAGSHIP_LINK}.`, ''] : []),
    '# ' + title, '',
    ...(flagship ? [
      `Connect to \`/mcp/recipes\` for ${selected.length} recipes (${priceRange(selected)} per result), or use \`/mcp/recipes/<slug>\` for one recipe. Each combines evidence about a specific product, company, market or query. Read the returned source receipts and coverage gaps before acting.`,
      '',
      'Source availability depends on operator configuration. Required sources must be available for a billable result. Some data tools use versioned official records or accept a prior snapshot for comparison.',
      '',
    ] : []),
    `Connect to \`/mcp\` for all ${tools.length} tools. In Standby, authenticate with an Apify token. Call \`tools/list\` to check required fields or read \`GET /openapi.json\`. For REST, send just the payload object to the chosen endpoint.`,
    '',
    '## Dataset Run example', '',
    'Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.', '',
    '```json', JSON.stringify(sample, null, 2), '```', '',
    'A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.', '',
    '## Choose a tool', '',
    '| ID | MCP tool | REST route | PPE units | Task and input |',
    '| --- | --- | --- | --- | --- |', ...rows, '',
    '## Billing', '',
    `One \`${APIFY_PPE_EVENT_NAME}\` costs ${usd(CREDIT_UNIT_USD)}. Each successful tool call costs ${priceRange(tools)}, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.`, '',
  ].join('\n');
}

function payPerEvent(tools: readonly Tool[]) {
  const rates = tools.map(t =>
    `${t.shortLabel.replace(/^#\d+\s+/, '')}: ${t.creditsPerCall} units (${usd(t.priceUsd)})`).join('; ');
  return { events: [{
    eventName: APIFY_PPE_EVENT_NAME, eventPriceUsd: CREDIT_UNIT_USD,
    eventTitle: 'UnitCostLab Credit (successful results only)',
    eventDescription: `Per validated result or delivered Dataset item. No charge for invalid input or required upstream failure. ${rates}.`,
  }] };
}

function buildPublicTasksManifest(tools: readonly Tool[]) {
  const tasks = tools.flatMap(tool => {
    const scenarios = 'scenarios' in tool ? tool.scenarios : [{
      id: tool.id, taskSlug: tool.slug, title: tool.title,
      searchIntentQuery: tool.discoverability.llmsRoutingTask,
      summary: tool.discoverability.registryDescription, payload: tool.inputExample,
    }];
    return scenarios.map(s => ({
      task_slug: 'ucl-' + s.taskSlug, scenario_id: s.id, title: s.title,
      search_intent_query: s.searchIntentQuery, matrix_group: tool.matrixGroup,
      description: s.summary,
      store: storeCopy('discoverability' in tool
        ? tool.discoverability.registryTitle.replace(/ \| UnitCostLab$/, '').replace(/ \([^)]*\)/, '')
        : s.title, s.summary, usd(tool.priceUsd)),
      actor_name: ACTOR_NAME, credits_per_run: tool.creditsPerCall, price_usd: tool.priceUsd,
      input: { tool: tool.mcpName, payload: s.payload ?? { ...tool.inputExample, ...s.inputOverride } },
    }));
  });
  if (new Set(tasks.map(t => t.task_slug)).size !== tasks.length) throw new Error('Duplicate Public Task slug');
  if (new Set(tasks.map(t => t.input.tool)).size !== tools.length) throw new Error('Incomplete Public Task coverage');
  return {
    schema_version: '2.0', generated_from: ['src/recipes/index.ts', 'src/core/catalog.ts'],
    base_actor: ACTOR_NAME, ppe_event: APIFY_PPE_EVENT_NAME, ppe_unit_usd: CREDIT_UNIT_USD,
    task_count: tasks.length, tasks,
  };
}

type ApiSpec = {
  openapi: string;
  info: { version: string };
  paths: Record<string, { get?: unknown; post?: { operationId: string } }>;
  components: Record<string, unknown>;
  security: unknown;
};

function buildStandbySpec(full: ApiSpec, tools: readonly Tool[], title: string, filtered: boolean) {
  const paths: Record<string, unknown> = {};
  const mounted = new Set(tools.map(t => t.mcpName));
  for (const tool of tools) {
    const post = full.paths[tool.routePath]?.post;
    if (post?.operationId !== tool.mcpName) throw new Error('Missing operation for ' + tool.routePath);
    // Only recompile sibling hints when this Actor exposes a subset.
    paths[tool.routePath] = !filtered ? { post } : { post: {
      ...post,
      description: 'id' in tool ? compileRecipeMcpDescription(tool, 'bundle', mounted)
        : compileMcpDescription(tool, 'studio', mounted),
    } };
  }
  paths['/health'] = full.paths['/health'];
  return {
    openapi: full.openapi,
    info: {
      title, version: full.info.version,
      description: `${tools.length} Standby REST and MCP tools. ${APIFY_PPE_EVENT_NAME} costs ${usd(CREDIT_UNIT_USD)} per unit. Results cost ${priceRange(tools)} each.`,
    },
    servers: [{ url: '/' }], paths, security: full.security, components: full.components,
  };
}

function main() {
  const config = loadConfig({ publicBaseUrl: 'https://api.unitcostlab.com' });
  const official = getStudioToolCatalog(config);
  const all = [...selected, ...official];
  const full = buildOpenApiSpec(config) as ApiSpec;
  applyApifyOpenApiBilling(full);
  if (full.info.version !== pkg.version || !full.paths['/health']?.get) {
    throw new Error(`Expected OpenAPI ${pkg.version} with /health`);
  }
  if (RECIPES.length < 12 || official.length !== 16 || new Set(all.map(t => t.mcpName)).size !== all.length) {
    throw new Error('Expected at least 12 recipes and 16 distinct official data tools');
  }
  for (const tool of all) {
    if (tool.priceUsd !== Number((tool.creditsPerCall * CREDIT_UNIT_USD).toFixed(2))) {
      throw new Error(`Inconsistent credit and USD rates for ${tool.mcpName}`);
    }
  }
  const manifest = buildPublicTasksManifest(all);
  const files: Record<string, string> = { 'ops/apify-matrix/public-tasks.json': json(manifest) };
  const store = [];
  for (const group of [undefined, 'official', ...GROUPS] as const) {
    const vertical = group && group !== 'official' ? group : undefined;
    const tools = vertical ? official.filter(t => t.matrixGroup === vertical) : group ? official : all;
    const { actor, copy } = buildActor(tools, group);
    const guide = actorGuide(tools, actor.title, !group, !!vertical);
    const dir = group ? `ops/apify-matrix/${vertical ? 'thin-shells/' : ''}${group}/.actor` : '.actor';
    store.push({ name: actor.name, ...copy, actor_dir: dir, isSourceCodeHidden: true, applyEnvVarsToBuild: false });
    files[dir + '/actor.json'] = json(actor);
    files[dir + '/README.md'] = guide;
    files[dir + '/input_schema.json'] = json(buildInputSchema(tools, !!group && tools[0]!.mcpName === 'calculate_cn_us_landed_cost'));
    files[dir + '/output_schema.json'] = json(buildOutputSchema(tools.length));
    files[dir + '/web_server_openapi.json'] = json(buildStandbySpec(full, tools, actor.title, !!actor.environmentVariables));
    files[dir + '/pay_per_event.json'] = json(payPerEvent(tools));
    files[dir + '/dataset_schema.json'] = json(buildDatasetSchema());
    if (vertical) {
      const base = `ops/apify-matrix/thin-shells/${vertical}`;
      files[base + '.actor.json'] = json({
        ...actor, dockerfile: '../../../Dockerfile', readme: './' + vertical + '.README.md',
        input: './' + vertical + '/.actor/input_schema.json',
        output: './' + vertical + '/.actor/output_schema.json',
        webServerSchema: './' + vertical + '/.actor/web_server_openapi.json',
        storages: { dataset: './' + vertical + '/.actor/dataset_schema.json' },
      });
      files[base + '.README.md'] = guide;
    }
  }
  files['ops/apify-matrix/store-listings.json'] = json(store);
  // Validate the entire export before touching any working files.
  for (const [file, content] of Object.entries(files)) {
    if (/\b(stripe|x402)\b|buy\.stripe\.com|checkout\/success|ama_live_|PAYMENT-(SIGNATURE|REQUIRED)|bearerCreditKey/i.test(content)) {
      throw new Error(`Off-platform payment reference in ${file}`);
    }
  }
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(stage, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  }
  console.log(`${all.length} tools, ${manifest.task_count} task presets, ${store.length} Actor listings`);
}

main();
