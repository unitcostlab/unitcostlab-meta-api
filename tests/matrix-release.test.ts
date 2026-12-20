import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serve } from '@hono/node-server';
import { once } from 'node:events';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';

process.env.LOG_SILENT = '1';
delete process.env.RECIPE_MONID_SOURCES;
delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
delete process.env.INTEL_MONID_SOURCES;
const { getStudioToolCatalog } = await import('../src/core/catalog.js');
const { createAppRuntime } = await import('../src/core/runtime.js');
const { loadConfig } = await import('../src/config.js');
const { createHttpApp } = await import('../src/shells/http-server.js');
const { layerById, originalId, priorityIds, releaseIds } = await import('../src/core/matrix.js');
const { RECIPES } = await import('../src/recipes/index.js');
const { monitors } = await import('../src/monitors/registry.js');
const catalog = getStudioToolCatalog();
const config = loadConfig();
const network = 'eip155:8453' as const, payTo = '0x2222222222222222222222222222222222222222';
function runtime(enabled = false) {
  return createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', htsDbPath: ':memory:', publicBaseUrl: 'https://api.unitcostlab.com',
    auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
    llm: { ...config.llm, apiKey: '' },
    x402: { ...config.x402, network, payTo, enabled },
    rateLimit: { windowMs: 60000, maxHits: 600, maxBuckets: 100 },
  } });
}
const expected = {
  '/mcp/pack/data': '#4 #5 #14 #23 #25 #26 #38 #1 #3 #10 #11 #12 #13 #17 #18 #32',
  '/mcp/featured': '#1 #3 #4 #11 #13',
  '/mcp/pack/trade': '#1 #4 #5',
  '/mcp/pack/compliance': '#3 #14 #25 #38',
  '/mcp/pack/growth': '#10 #12 #13 #18',
  '/mcp/pack/devops': '#11 #17 #23 #26 #32',
};
const init = { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'release-test', version: '1' } };
const byId = new Map(catalog.map(t => [originalId(t.index), t]));
// The wire payload varies by tool and JSON-RPC method, including arrays.
async function read(response: Promise<Response> | Response) {
  return JSON.parse(await (await response).text());
}
function post(app: ReturnType<typeof createHttpApp>, url: string, payload: unknown, key?: string, idem?: string) {
  return app.request(url, { method: 'POST', headers: { 'content-type': 'application/json',
    accept: 'application/json, text/event-stream', ...(key && { authorization: 'Bearer ' + key }),
    ...(idem && { 'idempotency-key': idem }) }, body: JSON.stringify(payload) });
}
const rpc = (method: string, params: unknown = {}, id = 1) => ({ jsonrpc: '2.0', id, method, params });
const call = (id: string, index = 1) => {
  const t = byId.get(id)!;
  return rpc('tools/call', { name: t.mcpName, arguments: t.inputExample }, index);
};

test('release contains exactly the original 16 official IDs, R01–R50 and six separate monitors', () => {
  const expectedIds = new Set(expected['/mcp/pack/data'].split(' '));
  assert.deepEqual(new Set(layerById.keys()), expectedIds);
  assert.deepEqual(new Set(layerById.values()), new Set(['OFFICIAL_DATA_BASE']));
  assert.deepEqual(releaseIds, expectedIds);
  assert.deepEqual(priorityIds, expectedIds);
  assert.deepEqual(new Set(byId.keys()), expectedIds);
  for (let i = 1; i <= 106; i++) {
    if (!expectedIds.has('#' + i)) assert.throws(() => originalId(i));
  }
  assert.equal(catalog.length, 16);
  assert.equal(monitors.length, 6);
  assert.equal(catalog.flatMap(t => t.scenarios).length, 67);
  assert.equal(monitors.flatMap(m => m.scenarios).length, 11);
  assert.deepEqual(RECIPES.map(r => r.id), Array.from({ length: 50 }, (_, i) => 'R' + String(i + 1).padStart(2, '0')));
  assert.equal(RECIPES.at(-1)!.slug, 'global-commodity-freight-weather-risk');
  for (const key of ['slug', 'mcpName', 'routePath'] as const) assert.equal(new Set([...RECIPES, ...catalog].map(t => t[key])).size, 66);
});

test('the data directory gives valid lookup examples for every default member without a customer upload', async t => {
  const rt = runtime(true);
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const index = await read(app.request('/mcp-index.json'));
  const spec = await read(app.request('/openapi.json'));
  const ajv = new AjvJsonSchemaValidator();
  for (const id of expected['/mcp/pack/data'].split(' ')) {
    const entry = index.tools.find((x: {id: string}) => x.id === id);
    const example = entry.data.example;
    const schema = spec.paths[entry.rest].post.requestBody.content['application/json'].schema;
    const check = ajv.getValidator(schema)(example);
    assert.ok(check.valid, id + ' ' + check.errorMessage);
    const quote = await post(app, entry.rest, example);
    assert.equal(quote.status, 402, id + ' ' + JSON.stringify(await quote.json()).slice(0, 260));
  }
  assert.deepEqual(rt.metrics.chargedByChannel, {});
});

test('disabled market sources cannot spend credits or send data to Apple', async t => {
  const rt = runtime();
  t.after(() => rt.close());
  let requests = 0;
  const app = createHttpApp({ ...rt, iosVersionFetcher: async () => { requests++; throw Error('disabled'); },
    dataReader: async () => { requests++; throw Error('disabled'); } });
  const { rawKey } = rt.creditLedger.createAccount({ label: 'disabled data', initialCredits: 20 });
  for (const [id, body] of [
    ['#26', { app_id: '284882215', live_ios_reviews: ['US'], review_feed: 'monid' }],
  ] as const) {
    const response = await post(app, byId.get(id)!.routePath, body, rawKey);
    assert.equal(response.status, 503, id);
    assert.equal((await read(response)).charged, false);
  }
  assert.equal(requests, 0);
  assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 20);
});

test('collections isolate discovery, calls, batched calls, quote boundaries, OAuth, retries and debits', async t => {
  const rt = runtime();
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'scope tests', initialCredits: 500 });
  const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  const index = await read(app.request('/mcp-index.json'));
  assert.equal(index.collections.length, 6);
  assert.equal(index.recommended, '/mcp/recipes');
  assert.equal(index.data_collection, '/mcp/pack/data');
  assert.equal(index.tools.length, 16);
  assert.equal(index.recipes.length, 50);
  assert.deepEqual(index.studio_tools, [...RECIPES, ...catalog].map(t => t.mcpName));
  const picks = index.tools.filter((x: any) => x.priority);
  assert.deepEqual(new Set(picks.map((x: any) => x.id)), new Set(expected['/mcp/pack/data'].split(' ')));
  assert.ok(picks.every((x: any) => x.data.input && x.data.source && x.data.coverage));
  assert.deepEqual(index.recipes.map((x: { id: string }) => x.id), RECIPES.map(r => r.id));
  const llms = await (await app.request('/llms.txt')).text();
  const studio = await read(post(app, '/mcp', rpc('tools/list')));
  assert.deepEqual(studio.result.tools.map((x: any) => x.name), index.studio_tools);
  for (const path of ['/mcp/pack/internal', '/mcp/pack/no-such-pack', '/mcp/pack/toString',
    '/.well-known/oauth-protected-resource/mcp/pack/internal', '/mcp/renewal-seat-reduction']) {
    assert.equal((await post(app, path, rpc('tools/list'))).status, 404);
  }
  for (const [path, ids] of Object.entries(expected)) {
    assert.ok(llms.includes(path), path);
    const members = ids.split(' ');
    const names = members.map(id => byId.get(id)!.mcpName).sort();
    const instructions = (await read(post(app, path, rpc('initialize', init)))).result.instructions;
    const list = (await read(post(app, path, rpc('tools/list')))).result.tools;
    assert.deepEqual(list.map((x: any) => x.name).sort(), names);
    for (const name of names) assert.ok(instructions.includes(name));
    const copy = instructions + ' ' + list.map((x: any) => x.description).join(' ');
    for (const tool of catalog) if (!names.includes(tool.mcpName)) assert.ok(!copy.includes(tool.mcpName), path + ' references ' + tool.mcpName);
    const unauthorized = await post(app, path, call(members[0]!));
    assert.equal(unauthorized.status, 401);
    const meta = '/.well-known/oauth-protected-resource' + path;
    assert.ok(unauthorized.headers.get('www-authenticate')?.includes(meta));
    assert.equal((await read(app.request(meta))).resource, rt.config.publicBaseUrl + path);
    const request = ['#26', '#5', '#14', '#13', '#11'].find(id => members.includes(id))!;
    const other = RECIPES[0]!;
    const deniedCall = rpc('tools/call', { name: other.mcpName, arguments: other.inputExample });
    const start = balance();
    const denied = await read(post(app, path, deniedCall, rawKey));
    assert.ok(denied.error || denied.result?.isError);
    assert.equal(balance(), start);
    const batch = await read(post(app, path, [deniedCall, call(request, 2)], rawKey));
    assert.ok(batch.find((r: any) => r.id === 1)?.error || batch.find((r: any) => r.id === 1)?.result?.isError);
    assert.ok(batch.find((r: any) => r.id === 2)?.result?.structuredContent, JSON.stringify(batch).slice(0, 200));
    const price = byId.get(request)!.creditsPerCall;
    assert.equal(balance(), start - price);
    const idem = 'retry-' + request + '-' + members.length;
    await post(app, path, call(request), rawKey, idem);
    const replay = await read(post(app, '/mcp/' + byId.get(request)!.slug, call(request), rawKey, idem));
    assert.ok(replay.result.isError);
    assert.equal(balance(), start - 2 * price);
    assert.deepEqual(rt.metrics.mcpByEntry[path], { lists: 1, charged: 2, successes: 2 });
  }
  for (const c of catalog.filter(t => t.index >= 23)) {
    const input = c.inputExample;
    const start = balance();
    assert.equal((await post(app, c.routePath, {}, rawKey)).status, 400);
    assert.equal(balance(), start);
    const rest = await post(app, c.routePath, input, rawKey);
    assert.equal(rest.status, 200, c.slug);
    const one = await read(post(app, '/mcp/' + c.slug, call(originalId(c.index)), rawKey));
    assert.deepEqual(one.result.structuredContent, await rest.json());
    assert.equal(balance(), start - 2 * c.creditsPerCall);
  }
  const saas = byId.get('#13')!;
  const sample = saas.scenarios.find(s => s.id === 'OP-A10')!.payload!;
  const before = balance();
  const viaPack = await read(post(app, '/mcp/pack/growth', rpc('tools/call', { name: saas.mcpName, arguments: sample }), rawKey));
  const out = viaPack.result.structuredContent;
  assert.equal(out.summary.benchmark_seats, 100);
  assert.equal(out.seat_review.renewal_quantity, 99);
  assert.equal(out.seat_review.annual_savings_usd, 264);
  const changed = { ...sample, workload_benchmark: { seats: 34 } };
  assert.equal((await post(app, saas.routePath, changed, rawKey)).status, 400);
  assert.equal(balance(), before - saas.creditsPerCall);
  const locked = { ...sample, current: { plans: [{ name: 'Team', billing_unit: 'per_seat', minimum_seats: 100, monthly_price_usd: 22 }] } };
  const receipt = await read(post(app, saas.routePath, locked, rawKey));
  assert.equal(receipt.seat_review.reduction_limit, 0);
  assert.equal(receipt.seat_review.annual_savings_usd, 0);
  const plans = ['Team', 'Pro'].map(name => ({ name, billing_unit: 'per_seat', monthly_price_usd: 22, minimum_seats: 100 }));
  const ambiguous = { ...sample, current: { plans }, baseline: { plans } };
  assert.equal((await post(app, saas.routePath, ambiguous, rawKey)).status, 400);
  assert.equal(balance(), before - 2 * saas.creditsPerCall);
});

test('a restricted studio hides unavailable monitors in both public indexes', async t => {
  const rt = runtime();
  t.after(() => { delete process.env.UNITCOSTLAB_ENABLED_TOOLS; rt.close(); });
  process.env.UNITCOSTLAB_ENABLED_TOOLS = byId.get('#13')!.mcpName;
  const app = createHttpApp(rt);
  assert.equal((await read(app.request('/healthz'))).channels.monitors, undefined);
  assert.equal((await read(app.request('/?format=json'))).docs.monitors, undefined);
  assert.equal((await app.request('/v1/monitors')).status, 404);
});

test('a thin Actor cannot acquire more tools through the new paths', async t => {
  const rt = runtime();
  t.after(() => { delete process.env.UNITCOSTLAB_ENABLED_TOOLS; rt.close(); });
  process.env.UNITCOSTLAB_ENABLED_TOOLS = byId.get('#13')!.mcpName;
  let charged = 0;
  const app = createHttpApp(rt, { apifyChargeFn: async e => { charged += e.count!; } });
  for (const path of ['/mcp', '/mcp/featured', '/mcp/pack/growth', '/mcp/pack/data']) {
    const list = (await read(post(app, path, rpc('tools/list')))).result.tools;
    assert.deepEqual(list.map((x: any) => x.name), [byId.get('#13')!.mcpName]);
    const denied = await read(post(app, path, call('#11')));
    assert.ok(denied.error || denied.result?.isError);
  }
  assert.equal((await post(app, '/mcp/pack/trade', rpc('tools/list'))).status, 404);
  for (const path of ['/mcp/recipes', '/mcp/recipes/' + RECIPES[0]!.slug]) {
    assert.equal((await post(app, path, rpc('tools/list'))).status, 404);
  }
  assert.equal((await post(app, '/mcp/' + byId.get('#11')!.slug, call('#11'))).status, 404);
  assert.equal(charged, 0);
});

test('all 28 active contracts return usable, bounded x402 quotes over a real socket without settlement', async t => {
  const rt = runtime(true);
  t.after(() => rt.close());
  const app = createHttpApp(rt, { x402FacilitatorClient: {
    async getSupported() { return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } }; },
    async verify() { throw new Error('Unexpected verification'); },
    async settle() { throw new Error('Unexpected settlement'); },
  } });
  const server = serve({ hostname: '127.0.0.1', port: 0, fetch: async req => {
    const res = await app.fetch(req);
    res.headers.set('x-simulated-proxy', 'x'.repeat(512));
    return res;
  } });
  t.after(() => new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const sizes: Record<string, number> = {};
  for (const c of [...RECIPES, ...catalog]) {
    const res = await fetch('http://127.0.0.1:' + address.port + c.routePath, {
      method: 'POST', body: JSON.stringify(c.inputExample), headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    await res.arrayBuffer();
    assert.equal(res.status, 402, c.slug);
    const encoded = res.headers.get('payment-required')!;
    const quote = JSON.parse(Buffer.from(encoded, 'base64').toString());
    assert.equal(quote.accepts[0].amount, String(c.creditsPerCall * 10000));
    const { schema, info } = quote.extensions.bazaar;
    const result = new AjvJsonSchemaValidator().getValidator(schema)(info);
    assert.ok(result.valid, c.slug + ' ' + JSON.stringify(result).slice(0, 360));
    assert.ok(Buffer.byteLength(encoded) <= 15500);
    sizes[c.slug] = encoded.length;
  }
  assert.deepEqual(rt.metrics.chargedByChannel, {});
  t.diagnostic(JSON.stringify(sizes));
});
