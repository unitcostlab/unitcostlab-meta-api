import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPES } from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { buildOpenApiSpec } from '../src/shells/monid-connector.js';

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const tools = getStudioToolCatalog();
const actor = 'unitcostlab-live-data-recipes';
const money = (usd: number) => '$' + usd.toFixed(2);
const listings = json('ops/apify-matrix/store-listings.json');
function checkStore(copy: { title: string; seoTitle: string; seoDescription: string }, price: string) {
  for (const [field, limit] of [['title', 63], ['seoTitle', 60], ['seoDescription', 160]] as const) {
    assert.ok(copy[field].length <= limit && copy[field].includes(price), copy[field]);
  }
}

test('v2 Actor Store copy, Dataset picker, PPE and REST preserve the same scope for each of six listings', () => {
  assert.equal(listings.length, 6);
  assert.equal(new Set(listings.map((s: { name: string }) => s.name)).size, 6);
  const canonical = JSON.parse(JSON.stringify(buildOpenApiSpec(loadConfig())));
  for (const listing of listings) {
    const dir = listing.actor_dir;
    const manifest = json(join(dir, 'actor.json'));
    const full = manifest.name === actor;
    const group = manifest.environmentVariables?.UNITCOSTLAB_MATRIX_GROUP;
    const mounted = full ? [...RECIPES, ...tools] : tools.filter(t => !group || t.matrixGroup === group);
    const names = mounted.map(t => t.mcpName);
    const rates = full ? RECIPES : mounted;
    checkStore(listing, money(Math.min(...rates.map(t => t.priceUsd))));
    assert.equal(listing.isSourceCodeHidden, true);
    assert.equal(listing.applyEnvVarsToBuild, false);
    assert.equal(manifest.title, listing.title);
    assert.equal(manifest.name, listing.name);
    assert.equal(manifest.version, '2.0');
    assert.equal(manifest.usesStandbyMode, true);
    assert.equal(manifest.webServerMcpPath, full ? '/mcp/recipes' : '/mcp');
    if (!full) {
      assert.deepEqual(manifest.environmentVariables.UNITCOSTLAB_ENABLED_TOOLS.split(','), names);
      assert.ok(readFileSync(join(dir, manifest.readme), 'utf8').split('\n')[0]!.includes('https://apify.com/unitcostlab/' + actor));
    }
    const input = json(join(dir, manifest.input));
    assert.deepEqual(input.properties.tool.enum, names);
    assert.equal(input.properties.tool.default, names[0]);
    if (full) assert.deepEqual(Object.keys(input.properties), ['tool', 'payload']);
    const spec = json(join(dir, manifest.webServerSchema));
    assert.deepEqual(Object.keys(spec.paths), [...mounted.map(t => t.routePath), '/health']);
    assert.deepEqual(spec.security, [{ apifyToken: [] }]);
    assert.deepEqual(Object.keys(spec.components.securitySchemes), ['apifyToken']);
    assert.doesNotMatch(JSON.stringify(spec), /PAYMENT-(REQUIRED|SIGNATURE)|bearerCreditKey|BearerApiKey|Idempotency-Key/i);
    const { events } = json(join(dir, 'pay_per_event.json'));
    assert.equal(events.length, 1);
    assert.equal(events[0].eventName, 'unitcost-credit');
    assert.equal(events[0].eventPriceUsd, 0.01);
    for (const tool of mounted) {
      const op = spec.paths[tool.routePath].post;
      assert.equal(op.operationId, tool.mcpName);
      assert.equal(op.security, undefined);
      const reference = canonical.paths[tool.routePath].post;
      assert.deepEqual(op.requestBody, reference.requestBody);
      assert.deepEqual(op.responses[200], reference.responses[200]);
      const rate = tool.shortLabel.replace(/^#\d+\s+/, '') + ': ' + tool.creditsPerCall + ' units (' + money(tool.priceUsd) + ')';
      assert.ok(events[0].eventDescription.includes(rate), rate);
    }
  }
});

test('the six exported contracts match their running Standby endpoints, including filtered discovery', async t => {
  const rt = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' } });
  const previous = process.env.UNITCOSTLAB_ENABLED_TOOLS;
  t.after(() => {
    if (previous === undefined) delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
    else process.env.UNITCOSTLAB_ENABLED_TOOLS = previous;
    rt.close();
  });
  for (const { actor_dir } of listings) {
    const actor = json(join(actor_dir, 'actor.json'));
    const expected = json(join(actor_dir, actor.webServerSchema));
    const permitted = actor.environmentVariables?.UNITCOSTLAB_ENABLED_TOOLS;
    if (permitted) process.env.UNITCOSTLAB_ENABLED_TOOLS = permitted;
    else delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
    const app = createHttpApp(rt, { apifyChargeFn: async () => assert.fail('Discovery must be free') });
    const document = await (await app.request('/openapi.json')).json() as typeof expected;
    assert.deepEqual(document.paths, expected.paths, actor.name);
    assert.deepEqual(document.security, expected.security);
    const list = await app.request(actor.webServerMcpPath, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/list', params: {} }),
    });
    assert.equal(list.status, 200);
    const { result } = await list.json() as { result: { tools: { name: string }[] } };
    assert.deepEqual(result.tools.map(t => t.name), permitted?.split(',') ?? RECIPES.map(r => r.mcpName));
    if (permitted) {
      assert.equal((await app.request('/v1/recipes')).status, 404);
      assert.equal((await app.request(RECIPES[0]!.routePath, { method: 'POST' })).status, 404);
    }
  }
});

test('every Public Task has a priced Store listing and exactly one matching Actor tool', () => {
  const { tasks, task_count } = json('ops/apify-matrix/public-tasks.json');
  const catalog = new Map([...RECIPES, ...tools].map(t => [t.mcpName, t]));
  assert.equal(catalog.size, 56);
  assert.equal(tasks.length, RECIPES.length + tools.flatMap(t => t.scenarios).length);
  assert.equal(tasks.length, task_count);
  const covered = new Set<string>();
  const titles = new Set<string>();
  for (const task of tasks) {
    const tool = catalog.get(task.input.tool)!;
    assert.ok(tool);
    assert.equal(task.actor_name, actor);
    assert.equal(task.credits_per_run, tool.creditsPerCall);
    assert.equal(task.price_usd, tool.priceUsd);
    checkStore(task.store, money(tool.priceUsd));
    if ('id' in tool) {
      assert.equal(task.scenario_id, tool.id);
      assert.equal(task.task_slug, 'ucl-' + tool.slug);
      assert.deepEqual(task.input.payload, tool.inputExample);
      assert.ok(tool.inputSchema.safeParse(task.input.payload).success);
    }
    covered.add(tool.mcpName);
    titles.add(task.store.title);
  }
  assert.equal(titles.size, task_count);
  assert.deepEqual(covered, new Set(catalog.keys()));
});

test('scoped exports restrict Standby and Dataset to the same approved recipes and reject unknown IDs', t => {
  const dir = mkdtempSync(join(tmpdir(), 'apify-scope-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (ids: string) => execFileSync(process.execPath, [
    '--import', 'tsx', 'scripts/matrix/export-apify.ts', '--recipes=' + ids,
  ], { env: { ...process.env, UNITCOSTLAB_RELEASE_DIR: dir }, stdio: 'pipe', timeout: 30_000 });
  run('R01,R12');
  const names = [RECIPES[0]!, RECIPES[11]!, ...tools].map(t => t.mcpName);
  const file = join(dir, '.actor/actor.json');
  const build = json(file);
  assert.deepEqual(build.environmentVariables.UNITCOSTLAB_ENABLED_TOOLS.split(','), names);
  assert.deepEqual(json(join(dir, '.actor/input_schema.json')).properties.tool.enum, names);
  assert.throws(() => run('R01,R99'), /Unknown, repeated or empty recipe ID/);
  assert.deepEqual(json(file), build);
});
