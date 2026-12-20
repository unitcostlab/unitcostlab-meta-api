import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { loadConfig } from '../src/config.js';
import { getStudioToolCatalog, MATRIX_GROUP_LABELS } from '../src/core/catalog.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../src/core/credits.js';
import { RECIPES } from '../src/recipes/index.js';
import { products } from '../src/products/registry.js';
import { buildOpenApiSpec } from '../src/shells/monid-connector.js';
import { CnUsLandedCostInputBaseSchema } from '../src/tools/cn-us-landed-cost/schema.js';

type Task = {
  task_slug: string; scenario_id?: string; title: string; search_intent_query: string;
  description: string; matrix_group: string; actor_name: string; credits_per_run: number; price_usd: number;
  input: { tool: string; payload: Record<string, unknown> };
};
type Media = { content: { 'application/json': { schema: JsonSchemaType } } };
type Spec = {
  info: { version: string }; servers: { url: string }[]; components: { securitySchemes: object };
  paths: Record<string, { post?: { operationId: string; requestBody: Media; responses: Record<200, Media> } }>;
};
const file = (name: string) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const json = <T>(name: string): T => JSON.parse(file(name));
const config = loadConfig({ publicBaseUrl: 'https://api.unitcostlab.com' });
const catalog = getStudioToolCatalog(config);
const allTools = [...RECIPES, ...catalog];
const actor = json<{ name: string; version: string; webServerSchema: string }>('.actor/actor.json');
const spec = json<Spec>('.actor/web_server_openapi.json');
const manifest = json<{
  base_actor: string; ppe_event: string; ppe_unit_usd: number; task_count: number; tasks: Task[];
}>('ops/apify-matrix/public-tasks.json');

test('the 16 official tools keep their original IDs, with 34 numbered and 33 other decisions', () => {
  assert.deepEqual(catalog.map(t => t.index), [1, 3, 4, 5, 10, 11, 12, 13, 14, 17, 18, 23, 25, 26, 32, 38]);
  assert.deepEqual(RECIPES.map(r => [r.id, r.slug]), [
    ['R01', 'amazon-asin-profit-compliance'],
    ['R02', 'company-live-due-diligence'],
    ['R03', 'competitor-ad-and-landing-intel'],
    ['R04', 'geo-ai-search-visibility'],
    ['R05', 'collectible-live-market-bid'],
    ['R06', 'app-release-review-triage'],
    ['R07', 'saas-renewal-churn-intel'],
    ['R08', 'sec-insider-filings-audit'],
    ['R09', 'retail-channel-arbitrage'],
    ['R10', 'local-storefront-reputation'],
    ['R11', 'patent-prior-art-landscape'],
    ['R12', 'hiring-funding-velocity'],
    ['R13', 'us-str-vs-ltr-property-underwrite'],
    ['R14', 'us-equity-altdata-divergence'],
    ['R15', 'prediction-market-alpha-audit'],
    ['R16', 'cn-to-global-product-arbitrage'],
    ['R17', 'creator-sponsorship-roi-audit'],
    ['R18', 'b2b-account-attack-brief'],
    ['R19', 'domain-acquisition-risk-audit'],
    ['R20', 'used-car-true-value-recall-audit'],
    ['R21', 'cre-retail-site-selection-score'],
    ['R22', 'employer-offer-truth-audit'],
    ['R23', 'llm-model-cost-quality-router'],
    ['R24', 'hedge-fund-activist-13d-radar'],
    ['R25', 'defi-protocol-real-yield-audit'],
    ['R26', 'agency-vendor-credibility-audit'],
    ['R27', 'multi-model-brand-share-of-voice'],
    ['R28', 'startup-breakout-vc-diligence'],
    ['R29', 'ipo-s1-market-readiness-brief'],
    ['R30', 'us-neighborhood-relocation-cost-index'],
    ['R31', 'douyin-live-trend-to-tiktok-shop'],
    ['R32', 'youtube-sponsored-ad-saturation'],
    ['R33', 'brand-counterfeit-channel-leak'],
    ['R34', 'tiktok-viral-sound-product-velocity'],
    ['R35', 'xiaohongshu-seeding-roi-audit'],
    ['R36', 'shopify-dtc-brand-xray'],
    ['R37', 'saas-category-switching-matrix'],
    ['R38', 'china-factory-export-truth-deep'],
    ['R39', 'travel-hotel-pricing-parity-audit'],
    ['R40', 'seo-content-moat-keyword-gap'],
    ['R41', 'b2b-decision-maker-verify-pack'],
    ['R42', 'us-statute-industry-compliance-brief'],
    ['R43', 'us-address-business-fraud-shield'],
    ['R44', 'web3-talent-compensation-radar'],
    ['R45', 'vc-fund-dry-powder-thesis-radar'],
    ['R46', 'auto-fleet-lease-vs-buy-tco'],
    ['R47', 'crypto-narrative-mindshare-vs-tvl'],
    ['R48', 'enterprise-cyber-supplychain-exposure'],
    ['R49', 'podcast-newsletter-sponsor-fit'],
    ['R50', 'global-commodity-freight-weather-risk'],
  ]);
  assert.equal(products.length, 5);
  for (const product of products) {
    const entry = catalog.find(t => t.index === product.index)!;
    const numbered = entry.scenarios.filter(s => s.id);
    assert.deepEqual({ ...entry, scenarios: numbered }, product.catalog);
    assert.deepEqual(numbered.map(s => s.id), product.scenarios.map(s => s.id));
  }
  assert.deepEqual(getStudioToolCatalog(config), catalog);
  for (const key of ['slug', 'routePath', 'mcpName'] as const) {
    assert.equal(new Set(allTools.map(t => t[key])).size, 66, key);
  }
  const original = catalog.filter(t => t.index <= 20);
  assert.deepEqual(original.map(t => t.scenarios.filter(s => !s.id).length), [3, ...Array(10).fill(2)]);
  assert.equal(original.flatMap(t => t.scenarios).filter(s => s.id).length, 22);
  assert.equal(products.flatMap(p => p.scenarios).length, 12);
  assert.equal(catalog.filter(t => t.index > 20 && t.index <= 28).flatMap(t => t.scenarios).filter(s => !s.id).length, 6);
  assert.equal(catalog.filter(t => t.index > 28).flatMap(t => t.scenarios).filter(s => !s.id).length, 4);
  const ids = catalog.flatMap(t => t.scenarios.flatMap(s => s.id ?? []));
  assert.equal(ids.length, 34);
  assert.equal(new Set(ids).size, 34);
});

test('the flagship lists 28 tools and the official Actor retains the flat landed-cost input', () => {
  type Input = { properties: {
    tool: { default: string; enum: string[]; enumTitles: string[] }; payload: { editor: string };
  } };
  const { tool: picker, payload, ...extra } = json<Input>('.actor/input_schema.json').properties;
  assert.equal(picker.default, 'analyze_amazon_asin_profit_compliance');
  assert.equal(payload.editor, 'json');
  assert.deepEqual(extra, {});
  assert.deepEqual(picker.enum, allTools.map(t => t.mcpName));
  assert.equal(picker.enumTitles.length, 66);
  const { tool: official, payload: editor, ...legacy } =
    json<Input>('ops/apify-matrix/official/.actor/input_schema.json').properties;
  assert.equal(official.default, 'calculate_cn_us_landed_cost');
  assert.equal(editor.editor, 'json');
  assert.deepEqual(official.enum, catalog.map(t => t.mcpName));
  assert.deepEqual(official.enumTitles, picker.enumTitles.slice(50));
  assert.deepEqual(Object.keys(legacy).sort(), Object.keys(CnUsLandedCostInputBaseSchema.shape).sort());
  const { events } = json<{ events: { eventName: string; eventPriceUsd: number; eventDescription: string }[] }>(
    '.actor/pay_per_event.json');
  assert.equal(events.length, 1);
  const event = events[0]!;
  assert.equal(event.eventName, APIFY_PPE_EVENT_NAME);
  assert.equal(event.eventPriceUsd, CREDIT_UNIT_USD);
  const guide = file('.actor/README.md');
  for (const [i, t] of allTools.entries()) {
    const price = '$' + t.priceUsd.toFixed(2);
    assert.equal(t.priceUsd, Number((t.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)), t.slug);
    const prefix = 'id' in t ? t.id : '#' + t.index;
    assert.ok(picker.enumTitles[i]!.startsWith(prefix + ' ' + t.title + ' '), t.slug);
    assert.ok(picker.enumTitles[i]!.endsWith(`(${price} / ${t.creditsPerCall} units)`), t.slug);
    const label = t.shortLabel.replace(/^#\d+\s+/, '');
    assert.ok(event.eventDescription.includes(`${label}: ${t.creditsPerCall} units (${price})`), t.slug);
    assert.ok(guide.includes(`| \`${t.mcpName}\` | \`POST ${t.routePath}\` | ${t.creditsPerCall} (\`${price}\`)`), t.slug);
  }
});

test('all 79 Public Tasks retain their own input, price and matching Standby request schema', () => {
  assert.equal(manifest.base_actor, actor.name);
  assert.equal(manifest.ppe_event, APIFY_PPE_EVENT_NAME);
  assert.equal(manifest.ppe_unit_usd, CREDIT_UNIT_USD);
  assert.equal(manifest.task_count, 117);
  assert.equal(manifest.tasks.length, 117);
  const tasks = new Map(manifest.tasks.map(t => [t.task_slug, t]));
  assert.equal(tasks.size, 117);
  const validator = new AjvJsonSchemaValidator();
  for (const t of allTools) {
    const op = spec.paths[t.routePath]!.post!;
    const validate = validator.getValidator(op.requestBody.content['application/json'].schema);
    const scenarios = 'scenarios' in t ? t.scenarios : [{
      id: t.id, taskSlug: t.slug, title: t.title, payload: t.inputExample, inputOverride: {},
      summary: t.discoverability.registryDescription, searchIntentQuery: t.discoverability.llmsRoutingTask,
    }];
    for (const scenario of scenarios) {
      const slug = 'ucl-' + scenario.taskSlug;
      const task = tasks.get(slug);
      assert.ok(task, slug);
      assert.equal(task.scenario_id, scenario.id, slug);
      assert.equal(task.actor_name, actor.name);
      assert.equal(task.matrix_group, t.matrixGroup);
      assert.equal(task.title, scenario.title);
      assert.equal(task.description, scenario.summary);
      assert.equal(task.search_intent_query, scenario.searchIntentQuery);
      assert.equal(task.credits_per_run, t.creditsPerCall);
      assert.equal(task.price_usd, t.priceUsd);
      assert.equal(task.input.tool, t.mcpName);
      const payload = scenario.payload ?? { ...t.inputExample, ...scenario.inputOverride };
      assert.deepEqual(task.input.payload, JSON.parse(JSON.stringify(payload)), slug);
      assert.ok(Buffer.byteLength(JSON.stringify(task.input.payload)) <= t.maxPayloadBytes, slug);
      const result = validate(task.input.payload);
      assert.ok(result.valid, slug + ' ' + result.errorMessage);
      tasks.delete(slug);
    }
  }
  assert.equal(tasks.size, 0);
});

test('versioned Standby spec contains exactly the synchronous operations and health check', () => {
  assert.equal(actor.name, 'unitcostlab-live-data-recipes');
  assert.equal(actor.version, '2.0');
  assert.equal(actor.webServerSchema, './web_server_openapi.json');
  assert.equal(spec.info.version, '2.0.0');
  for (const path of ['server.json', 'package.json', 'package-lock.json']) {
    assert.equal(json<{ version: string }>(path).version, spec.info.version, path);
  }
  assert.deepEqual(spec.servers, [{ url: '/' }]);
  assert.deepEqual(Object.keys(spec.components.securitySchemes), ['apifyToken']);
  assert.doesNotMatch(JSON.stringify(spec), /PAYMENT-(SIGNATURE|REQUIRED)/i);
  assert.deepEqual(Object.keys(spec.paths).sort(), [...allTools.map(t => t.routePath), '/health'].sort());
  const full: Spec = JSON.parse(JSON.stringify(buildOpenApiSpec(config)));
  assert.deepEqual(spec.paths['/health'], full.paths['/health']);
  for (const t of allTools) {
    const op = spec.paths[t.routePath]!.post!;
    assert.equal(op.operationId, t.mcpName);
    assert.deepEqual(op.requestBody, full.paths[t.routePath]!.post!.requestBody, t.slug);
    assert.deepEqual(op.responses[200], full.paths[t.routePath]!.post!.responses[200], t.slug);
  }
  const site = spec.paths['/v1/ai-site-readiness-audit']!.post!.responses[200].content['application/json'].schema;
  const access = site.properties!.root_access as { type: string; items: { properties: object } };
  assert.equal(access.type, 'array');
  assert.deepEqual(Object.keys(access.items.properties).sort(), ['bot', 'signal']);
});

test('four thin shells partition the 16 official tools and quote matching prices', () => {
  const base = 'ops/apify-matrix/thin-shells/';
  const groups = Object.keys(MATRIX_GROUP_LABELS);
  assert.equal(groups.length, 4);
  assert.deepEqual(readdirSync(new URL('../' + base, import.meta.url)).filter(f => f.endsWith('.actor.json')).sort(),
    groups.map(g => g + '.actor.json').sort());
  const enabled: string[] = [];
  for (const group of groups) {
    const shell = json<{ version: string; environmentVariables: Record<string, string> }>(base + group + '.actor.json');
    const readme = file(base + group + '.README.md');
    assert.equal(shell.version, actor.version);
    assert.equal(shell.environmentVariables.UNITCOSTLAB_MATRIX_GROUP, group);
    const names = shell.environmentVariables.UNITCOSTLAB_ENABLED_TOOLS!.split(',');
    const members = catalog.filter(t => t.matrixGroup === group);
    assert.deepEqual(names, members.map(t => t.mcpName));
    enabled.push(...names);
    for (const t of members) {
      assert.ok(readme.includes(`\`${t.mcpName}\` | \`POST ${t.routePath}\` | ${t.creditsPerCall} credits (\`$${t.priceUsd.toFixed(2)}\`)`), t.slug);
    }
  }
  assert.deepEqual(enabled.sort(), catalog.map(t => t.mcpName).sort());
});
