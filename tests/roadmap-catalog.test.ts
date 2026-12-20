import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { loadConfig } from '../src/config.js';
import { getStudioToolCatalog, MATRIX_GROUP_LABELS } from '../src/core/catalog.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../src/core/credits.js';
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
const actor = json<{ name: string; version: string; webServerSchema: string }>('.actor/actor.json');
const spec = json<Spec>('.actor/web_server_openapi.json');
const manifest = json<{
  base_actor: string; ppe_event: string; ppe_unit_usd: number; task_count: number; tasks: Task[];
}>('ops/apify-matrix/public-tasks.json');

test('catalog keeps 41 original presets, 87 numbered scenarios and 32 additional decisions separate', () => {
  assert.deepEqual(catalog.map(t => t.index), Array.from({ length: 38 }, (_, i) => i + 1));
  assert.equal(products.length, 18);
  for (const product of products) {
    const entry = catalog[product.index - 1]!;
    const numbered = entry.scenarios.filter(s => s.id);
    assert.deepEqual({ ...entry, scenarios: numbered }, product.catalog);
    assert.deepEqual(numbered.map(s => s.id), product.scenarios.map(s => s.id));
  }
  assert.deepEqual(getStudioToolCatalog(config), catalog);
  for (const key of ['slug', 'routePath', 'mcpName'] as const) {
    assert.equal(new Set(catalog.map(t => t[key])).size, 38, key);
  }
  const original = catalog.slice(0, 20);
  assert.deepEqual(original.map(t => t.scenarios.filter(s => !s.id).length), [3, ...Array(19).fill(2)]);
  assert.equal(original.flatMap(t => t.scenarios).filter(s => s.id).length, 32);
  assert.equal(products.flatMap(p => p.scenarios).length, 55);
  assert.equal(catalog.slice(20, 28).flatMap(t => t.scenarios).filter(s => !s.id).length, 16);
  assert.equal(catalog.slice(28).flatMap(t => t.scenarios).filter(s => !s.id).length, 16);
  const ids = catalog.flatMap(t => t.scenarios.flatMap(s => s.id ?? []));
  assert.equal(ids.length, 87);
  assert.equal(new Set(ids).size, 87);
});

test('Apify picker, per-event pricing and guide match all 38 tools while retaining flat input', () => {
  const input = json<{ properties: {
    tool: { default: string; enum: string[]; enumTitles: string[] }; payload: { editor: string };
  } }>('.actor/input_schema.json');
  const { tool: picker, payload, ...legacy } = input.properties;
  assert.equal(picker.default, 'calculate_cn_us_landed_cost');
  assert.equal(payload.editor, 'json');
  assert.deepEqual(Object.keys(legacy).sort(), Object.keys(CnUsLandedCostInputBaseSchema.shape).sort());
  assert.deepEqual(picker.enum, catalog.map(t => t.mcpName));
  assert.equal(picker.enumTitles.length, 38);
  const { events } = json<{ events: { eventName: string; eventPriceUsd: number; eventDescription: string }[] }>(
    '.actor/pay_per_event.json');
  assert.equal(events.length, 1);
  const event = events[0]!;
  assert.equal(event.eventName, APIFY_PPE_EVENT_NAME);
  assert.equal(event.eventPriceUsd, CREDIT_UNIT_USD);
  const guide = file('.actor/README.md');
  for (const [i, t] of catalog.entries()) {
    const price = '$' + t.priceUsd.toFixed(2);
    assert.equal(t.priceUsd, Number((t.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)), t.slug);
    assert.ok(picker.enumTitles[i]!.startsWith(`#${t.index} `), t.slug);
    assert.ok(picker.enumTitles[i]!.endsWith(`(${price} / ${t.creditsPerCall} units)`), t.slug);
    const label = t.shortLabel.replace(/^#\d+\s+/, '');
    assert.ok(event.eventDescription.includes(`${label}: ${t.creditsPerCall} units (${price})`), t.slug);
    assert.ok(guide.includes(`| \`${t.mcpName}\` | \`POST ${t.routePath}\` | ${t.creditsPerCall} (\`${price}\`)`), t.slug);
  }
});

test('all 160 Public Tasks retain their own input, price and matching Standby request schema', () => {
  assert.equal(manifest.base_actor, actor.name);
  assert.equal(manifest.ppe_event, APIFY_PPE_EVENT_NAME);
  assert.equal(manifest.ppe_unit_usd, CREDIT_UNIT_USD);
  assert.equal(manifest.task_count, 160);
  assert.equal(manifest.tasks.length, 160);
  const tasks = new Map(manifest.tasks.map(t => [t.task_slug, t]));
  assert.equal(tasks.size, 160);
  const validator = new AjvJsonSchemaValidator();
  for (const t of catalog) {
    const op = spec.paths[t.routePath]!.post!;
    const validate = validator.getValidator(op.requestBody.content['application/json'].schema);
    for (const scenario of t.scenarios) {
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
  assert.equal(actor.version, '1.6');
  assert.equal(actor.webServerSchema, './web_server_openapi.json');
  assert.equal(spec.info.version, '1.6.0');
  for (const path of ['server.json', 'package.json', 'package-lock.json']) {
    assert.equal(json<{ version: string }>(path).version, spec.info.version, path);
  }
  assert.deepEqual(spec.servers, [{ url: '/' }]);
  assert.deepEqual(Object.keys(spec.components.securitySchemes), ['apifyToken']);
  assert.doesNotMatch(JSON.stringify(spec), /PAYMENT-(SIGNATURE|REQUIRED)/i);
  assert.deepEqual(Object.keys(spec.paths).sort(), [...catalog.map(t => t.routePath), '/health'].sort());
  const full: Spec = JSON.parse(JSON.stringify(buildOpenApiSpec(config)));
  assert.deepEqual(spec.paths['/health'], full.paths['/health']);
  for (const t of catalog) {
    const op = spec.paths[t.routePath]!.post!;
    assert.equal(op.operationId, t.mcpName);
    assert.deepEqual(op.requestBody, full.paths[t.routePath]!.post!.requestBody, t.slug);
    assert.deepEqual(op.responses[200], full.paths[t.routePath]!.post!.responses[200], t.slug);
  }
  const places = spec.paths['/v1/place-dedupe-increment']!.post!.responses[200].content['application/json'].schema;
  assert.match(JSON.stringify(places.properties!.packed), /base64-3bit-msb/);
});

test('four thin shells partition the 38 synchronous tools and quote matching prices', () => {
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
