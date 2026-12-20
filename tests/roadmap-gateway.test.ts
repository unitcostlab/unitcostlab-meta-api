import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { serve } from '@hono/node-server';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime, type RuntimeMetrics } from '../src/core/runtime.js';
import { products } from '../src/products/registry.js';
import { executeStudioToolByName } from '../src/shells/apify-entry.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

const runtime = createAppRuntime({
  configOverrides: {
    publicBaseUrl: 'https://api.unitcostlab.test',
    ledgerDbPath: ':memory:',
    auth: { required: true, stripeWebhookSecret: '', adminApiToken: 'test-admin' },
    rateLimit: { maxHits: 250, maxBuckets: 100, windowMs: 60_000 },
  },
});
const app = createHttpApp(runtime);
const catalog = getStudioToolCatalog(runtime.config);
const product = (index: number) => products.find(p => p.catalog.index === index)!.catalog;
const balance = (key: string) => runtime.creditLedger.getBalanceByRawKey(key).creditsRemaining;
const auth = (key: string, id?: string) => ({
  authorization: 'Bearer ' + key,
  ...(id && { 'idempotency-key': id }),
});
const rpc = (name: string, args: unknown) => ({
  jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
});
const jsonHeaders = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
let base: string;
function post(path: string, payload: unknown, headers: Record<string, string> = {}) {
  return fetch(base + path, {
    method: 'POST', headers: { ...jsonHeaders, ...headers }, body: JSON.stringify(payload),
  });
}
async function mcp(response: Response) {
  assert.equal(response.status, 200);
  const { result } = await response.json() as {
    result: { isError?: boolean; content: { text: string }[]; structuredContent?: unknown };
  };
  return result;
}
async function metrics() {
  const response = await fetch(base + '/metrics', { headers: auth('test-admin') });
  assert.equal(response.status, 200);
  return (await response.json() as { metrics: RuntimeMetrics }).metrics;
}

function assertPackedPlaces(output: unknown) {
  const data = output as {
    incoming_count: number; duplicate_count: number; new_count: number; review_count: number;
    packed: { encoding: string; data: string; legend: string[]; decode: string };
  };
  assert.equal(data.incoming_count, 2_000);
  assert.equal(data.new_count, 2_000);
  assert.equal(data.duplicate_count, 0);
  assert.equal(data.review_count, 0);
  const { packed } = data;
  assert.equal(packed.encoding, 'base64-3bit-msb');
  assert.equal(packed.data.length, 1_000);
  assert.ok(packed.decode.length > 0);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let row = 0; row < 2_000; row++) {
    const value = alphabet.indexOf(packed.data[row >> 1]!);
    assert.ok(value >= 0, 'Invalid base64 at row ' + row);
    assert.equal(packed.legend[row % 2 ? value & 7 : value >> 3], 'NEW', 'row ' + row);
  }
}

describe('UnitCostLab v1.6.0 synchronous gateway', () => {
  let server: ReturnType<typeof serve>;
  before(async () => {
    server = serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch });
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    base = 'http://127.0.0.1:' + address.port;
  });
  after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    runtime.close();
  });

  it('discovers exactly 38 synchronous tools and advertises monitoring separately outside Apify', async () => {
    assert.equal(products.length, 18);
    assert.equal(catalog.length, 38);
    assert.equal(catalog.flatMap(t => t.scenarios).length, 160);
    assert.equal(products.flatMap(p => p.scenarios).length, 55);
    const root = await (await fetch(base + '/', { headers: { accept: 'application/json' } })).json() as {
      docs: { monitors?: string };
      endpoints: { path: string; mcp_tool: string; credits_per_call: number; price_usd: number }[];
    };
    assert.equal(root.docs.monitors, runtime.config.publicBaseUrl + '/v1/monitors');
    assert.deepEqual(root.endpoints.map(e => [e.path, e.mcp_tool, e.credits_per_call, e.price_usd]),
      catalog.map(t => [t.routePath, t.mcpName, t.creditsPerCall, t.priceUsd]));
    const monitors = await fetch(base + '/v1/monitors');
    assert.equal(monitors.status, 200);
    const asyncList = await monitors.json() as { products: { scenarios: unknown[] }[] };
    assert.equal(asyncList.products.length, 6);
    assert.equal(asyncList.products.flatMap(m => m.scenarios).length, 11);
    const health = await (await fetch(base + '/healthz')).json() as {
      channels: { monitors?: string }; tools_live: string[];
    };
    assert.equal(health.channels.monitors, '/v1/monitors');
    assert.deepEqual(health.tools_live, catalog.map(t => t.routePath));
    const init = await post('/mcp', {
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-06-18', clientInfo: { name: 'gateway-test', version: '1' }, capabilities: {} },
    });
    assert.equal((await init.json() as { result: { serverInfo: { version: string } } }).result.serverInfo.version, '1.6.0');
    const list = await post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    const { result } = await list.json() as {
      result: { tools: { name: string; inputSchema: { type: string }; outputSchema?: { type: string } }[] };
    };
    assert.deepEqual(result.tools.map(t => t.name), catalog.map(t => t.mcpName));
    for (const t of result.tools.slice(20)) {
      assert.equal(t.inputSchema.type, 'object', t.name);
      assert.equal(t.outputSchema?.type, 'object', t.name);
    }
    assert.equal((await fetch(base + '/metrics')).status, 401);
    assert.equal((await metrics()).success200, 0);
  });

  it('executes every new example through HTTP and MCP with exact per-call debits and metrics', async t => {
    t.mock.method(Date, 'now', () => Date.parse(runtime.sanctionsStore.syncedAt));
    let remaining = products.reduce((n, p) => n + 2 * p.catalog.creditsPerCall, 0);
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'all-18', initialCredits: remaining });
    const before = await metrics();
    for (const { catalog: tool, outputSchema } of products) {
      const { routePath, mcpName, inputExample, creditsPerCall } = tool;
      // Reuse the same two keys across products to verify operation scoping.
      const res = await post(routePath, inputExample, auth(rawKey, 'first'));
      assert.equal(res.status, 200, routePath);
      assert.equal(res.headers.get('x-billing-channel'), 'stripe_credit');
      assert.equal(res.headers.get('x-credits-charged'), String(creditsPerCall));
      remaining -= creditsPerCall;
      assert.equal(res.headers.get('x-credits-remaining'), String(remaining));
      assert.equal(balance(rawKey), remaining);
      const expected = outputSchema.parse(await res.json());
      const result = await mcp(await post('/mcp', rpc(mcpName, inputExample), auth(rawKey, 'second')));
      assert.ok(!result.isError, mcpName);
      assert.deepEqual(result.structuredContent, expected, mcpName);
      assert.deepEqual(JSON.parse(result.content[0]!.text), expected, mcpName);
      remaining -= creditsPerCall;
      assert.equal(balance(rawKey), remaining, mcpName);
    }
    assert.equal(remaining, 0);
    const after = await metrics();
    assert.equal(after.success200 - before.success200, 36);
    assert.equal(after.chargedByChannel.stripe_credit, 36);
    for (const { catalog: tool } of products) {
      assert.deepEqual(after.requestsByTool[tool.mcpName], { total: 2, success200: 2, charged: 2 }, tool.mcpName);
    }
  });

  it('gates execution and keeps invalid and unavailable requests free on REST, MCP and Standby', async t => {
    const tool = product(25);
    const { routePath, mcpName, inputExample, creditsPerCall } = tool;
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'retry-after-refresh', initialCredits: creditsPerCall });
    const headers = auth(rawKey, 'refresh');
    const call = rpc(mcpName, inputExample);
    for (const h of [{}, auth('ama_live_invalid')]) {
      assert.equal((await post(routePath, inputExample, h)).status, 401);
      assert.equal((await post('/mcp', call, h)).status, 401);
    }
    const { rawKey: low } = runtime.creditLedger.createAccount({ label: 'underfunded', initialCredits: 1 });
    assert.equal((await post(routePath, inputExample, auth(low))).status, 402);
    const denied = await mcp(await post('/mcp', call, auth(low)));
    assert.equal(JSON.parse(denied.content[0]!.text).error, 'INSUFFICIENT_CREDITS');
    assert.equal(balance(low), 1);

    const events: number[] = [];
    const standby = createHttpApp(runtime, { apifyChargeFn: async event => { events.push(event.count!); } });
    const send = (path: string, payload: unknown) => standby.request(path, {
      method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload),
    });
    assert.equal((await standby.request('/v1/monitors')).status, 404);
    assert.equal((await (await standby.request('/')).json() as { docs: { monitors?: string } }).docs.monitors, undefined);
    const invalid = { payee_name: 'Sample Vendor' };
    assert.equal((await post(routePath, invalid, headers)).status, 400);
    assert.equal((await mcp(await post('/mcp', rpc(mcpName, invalid), headers))).isError, true);
    assert.equal((await send(routePath, invalid)).status, 400);
    assert.equal((await mcp(await send('/mcp', rpc(mcpName, invalid)))).isError, true);
    const synced = Date.parse(runtime.sanctionsStore.syncedAt);
    let now = synced + 8 * 86_400_000;
    t.mock.method(Date, 'now', () => now);
    for (const res of [await post(routePath, inputExample, headers), await send(routePath, inputExample)]) {
      assert.equal(res.status, 503);
      assert.equal((await res.json() as { error: string }).error, 'UPSTREAM_UNAVAILABLE');
    }
    for (const res of [await post('/mcp', call, headers), await send('/mcp', call)]) {
      const result = await mcp(res);
      assert.equal(result.isError, true);
      assert.equal(JSON.parse(result.content[0]!.text).error, 'UPSTREAM_UNAVAILABLE');
    }
    assert.equal(balance(rawKey), creditsPerCall);
    assert.deepEqual(events, []);
    now = synced;
    assert.equal((await post(routePath, inputExample, headers)).status, 200);
    assert.equal(balance(rawKey), 0);
    assert.equal((await send(routePath, inputExample)).status, 200);
    assert.ok(!(await mcp(await send('/mcp', call))).isError);
    assert.deepEqual(events, [creditsPerCall, creditsPerCall]);
  });

  it('debits a concurrent retry once, even across protocols and at zero balance', async () => {
    const { mcpName, routePath, inputExample, creditsPerCall } = product(21);
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'concurrent', initialCredits: creditsPerCall * 2 });
    const first = auth(rawKey, 'one');
    const call = rpc(mcpName, inputExample);
    const pair = await Promise.all([post(routePath, inputExample, first), post(routePath, inputExample, first)]);
    assert.deepEqual(pair.map(r => r.status).sort(), [200, 409]);
    assert.equal(balance(rawKey), creditsPerCall);
    const second = auth(rawKey, 'two');
    assert.ok(!(await mcp(await post('/mcp', call, second))).isError);
    assert.equal((await post(routePath, inputExample, second)).status, 409);
    for (const h of [first, second]) {
      const duplicate = await mcp(await post('/mcp', call, h));
      assert.equal(duplicate.isError, true);
      assert.equal(JSON.parse(duplicate.content[0]!.text).error, 'DUPLICATE_IDEMPOTENCY_KEY');
    }
    assert.equal((await post('/mcp', call, auth(rawKey, 'three'))).status, 402);
    assert.equal(balance(rawKey), 0);
  });

  it('runs a prepaid operation once across overlapping REST and MCP retries, scoped to account and tool', async t => {
    const target = products.find(p => p.catalog.index === 30)!;
    const { mcpName, routePath, inputExample, creditsPerCall } = target.catalog;
    const other = product(21);
    const { rawKey } = runtime.creditLedger.createAccount({
      label: 'in-flight', initialCredits: 2 * creditsPerCall + other.creditsPerCall,
    });
    const second = runtime.creditLedger.createAccount({ label: 'independent', initialCredits: creditsPerCall });
    const execute = target.execute;
    let executions = 0;
    const call = rpc(mcpName, inputExample);
    for (const first of ['REST', 'MCP']) {
      let onStart!: () => void;
      let onFinish!: () => void;
      const started = new Promise<void>(resolve => { onStart = resolve; });
      const finish = new Promise<void>(resolve => { onFinish = resolve; });
      const headers = auth(rawKey, first);
      const before = executions;
      const hold = t.mock.method(target, 'execute', async (...args: Parameters<typeof execute>) => {
        if (executions++ === before) {
          onStart();
          await finish;
        }
        return execute(...args);
      });
      const owner = first === 'REST' ? post(routePath, inputExample, headers) : post('/mcp', call, headers);
      await started;
      try {
        const rejected = await post(routePath, inputExample, headers);
        assert.equal(rejected.status, 409);
        assert.equal((await rejected.json() as { in_progress: boolean }).in_progress, true);
        const duplicate = await mcp(await post('/mcp', call, headers));
        assert.equal(duplicate.isError, true);
        const error = JSON.parse(duplicate.content[0]!.text);
        assert.equal(error.error, 'DUPLICATE_IDEMPOTENCY_KEY');
        assert.equal(error.charged, false);
        assert.equal(executions, before + 1);
        if (first === 'REST') {
          assert.equal((await post(routePath, inputExample, auth(second.rawKey, first))).status, 200);
          assert.equal((await post(other.routePath, other.inputExample, headers)).status, 200);
          assert.equal(balance(second.rawKey), 0);
        }
      } finally {
        onFinish();
        await owner;
        hold.mock.restore();
      }
      if (first === 'REST') assert.equal((await owner).status, 200);
      else assert.ok(!(await mcp(await owner)).isError);
    }
    assert.equal(executions, 3);
    assert.equal(balance(rawKey), 0);
  });

  it('never bills unreadable output, records one failure per call and lets the same key retry', async t => {
    const target = products.find(p => p.catalog.index === 30)!;
    const { mcpName, routePath, inputExample, creditsPerCall } = target.catalog;
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'wire-error', initialCredits: 2 * creditsPerCall });
    const execute = target.execute;
    const fail = t.mock.method(target, 'execute', async (...args: Parameters<typeof execute>) => {
      const res = await execute(...args);
      return { ...res, output: { ...res.output, invalid: 1n } };
    });
    const call = rpc(mcpName, inputExample);
    const before = (await metrics()).requestsByTool[mcpName]!;
    const failed = await post(routePath, inputExample, auth(rawKey, 'rest'));
    assert.equal(failed.status, 503);
    assert.equal((await failed.json() as { charged: boolean }).charged, false);
    assert.equal(failed.headers.get('x-credits-charged'), null);
    const failedRpc = await mcp(await post('/mcp', call, auth(rawKey, 'mcp')));
    assert.equal(failedRpc.isError, true);
    assert.equal(JSON.parse(failedRpc.content[0]!.text).charged, false);
    assert.equal(balance(rawKey), 2 * creditsPerCall);
    assert.deepEqual((await metrics()).requestsByTool[mcpName], { ...before, total: before.total + 2 });
    fail.mock.restore();
    assert.equal((await post(routePath, inputExample, auth(rawKey, 'rest'))).status, 200);
    assert.ok(!(await mcp(await post('/mcp', call, auth(rawKey, 'mcp')))).isError);
    assert.equal(balance(rawKey), 0);
  });

  it('refuses an empty serialized report even on tools without a published output schema', async t => {
    const { mcpName, routePath, inputExample, creditsPerCall } = catalog.find(tool => tool.index === 2)!;
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'empty', initialCredits: creditsPerCall * 2 });
    const service = runtime.packagingCliffService;
    const evaluate = service.evaluate.bind(service);
    t.mock.method(service, 'evaluate', (...args: Parameters<typeof evaluate>) => {
      const report = evaluate(...args);
      return { ...report, output: { ...report.output, toJSON: () => ({}) } };
    });
    const rest = await post(routePath, inputExample, auth(rawKey));
    assert.equal(rest.status, 503);
    assert.equal((await mcp(await post('/mcp', rpc(mcpName, inputExample), auth(rawKey)))).isError, true);
    await assert.rejects(executeStudioToolByName(runtime, mcpName, inputExample), { code: 'UPSTREAM_UNAVAILABLE' });
    assert.equal(balance(rawKey), 2 * creditsPerCall);
  });

  it('supports 2,000 places and enforces request limits before billing, including chunked bodies', async () => {
    const { mcpName, routePath, maxPayloadBytes, creditsPerCall } = product(30);
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'places', initialCredits: 3 * creditsPerCall });
    const headers = auth(rawKey);
    const incoming = Array.from({ length: 2_000 }, (_, i) => ({ source: 'maps', place_id: 'branch-' + i }));
    const batch = { incoming, baseline: [], detail_cost_usd: 0.09 };
    assert.ok(Buffer.byteLength(JSON.stringify(batch)) > 64 * 1024);
    const call = rpc(mcpName, batch);
    assert.equal((await post('/mcp', call)).status, 413);
    const res = await post(routePath, batch, headers);
    assert.equal(res.status, 200);
    const raw = await res.text();
    assert.ok(Buffer.byteLength(raw) <= 3 * 1024, 'REST bytes: ' + Buffer.byteLength(raw));
    assertPackedPlaces(JSON.parse(raw));
    const reply = await post('/mcp', call, headers);
    const rpcBytes = (await reply.clone().arrayBuffer()).byteLength;
    assert.ok(rpcBytes <= 3 * 1024, 'MCP envelope bytes: ' + rpcBytes);
    const result = await mcp(reply);
    assert.ok(!result.isError);
    assertPackedPlaces(result.structuredContent);
    assert.deepEqual(JSON.parse(result.content[0]!.text), result.structuredContent);
    assert.equal(balance(rawKey), creditsPerCall);
    const oversized = { data: 'x'.repeat(maxPayloadBytes) };
    assert.equal((await post(routePath, oversized, headers)).status, 413);
    assert.equal((await post('/mcp', rpc(mcpName, oversized), headers)).status, 413);
    const tooBig = { data: 'x'.repeat(product(21).maxPayloadBytes) };
    assert.equal((await post('/mcp', rpc(product(21).mcpName, tooBig), headers)).status, 413);
    const chunked = await app.request(product(21).routePath, {
      method: 'POST', headers: { ...headers, ...jsonHeaders }, body: JSON.stringify(tooBig),
    });
    assert.equal(chunked.status, 413);
    assert.equal(balance(rawKey), creditsPerCall);
  });

  it('drains oversized HTTP bodies before reusing a connection for another request', async t => {
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'oversize-keepalive', initialCredits: 12 });
    const headers = { ...auth(rawKey), ...jsonHeaders };
    const observed: string[] = [];
    const observe = (req: IncomingMessage, res: ServerResponse) => {
      res.once('finish', () => {
        if (res.statusCode === 413) {
          observed.push(req.complete && req.readableEnded ? 'drained' : 'unread ' + req.url);
        }
      });
    };
    server.prependListener('request', observe);
    t.after(() => { server.off('request', observe); });

    const places = product(30);
    const payload = { data: 'x'.repeat(places.maxPayloadBytes + 64 * 1024) };
    const chunks = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 24; i++) controller.enqueue(Buffer.alloc(16 * 1024, 120));
        controller.close();
      },
    });
    const chunked: RequestInit & { duplex: 'half' } = { method: 'POST', headers, body: chunks, duplex: 'half' };
    const responses = await Promise.all([
      post(places.routePath, payload, headers),
      post('/mcp', rpc(places.mcpName, payload), headers),
      post('/mcp', rpc(places.mcpName, { data: 'x'.repeat(96 * 1024) })),
      fetch(base + product(21).routePath, chunked),
    ]);
    for (const res of responses) {
      assert.equal(res.status, 413);
      assert.equal((await res.json() as { error: string }).error, 'PAYLOAD_TOO_LARGE');
    }
    assert.deepEqual(observed, Array(4).fill('drained'));
    const next = await post(places.routePath, places.inputExample, headers);
    assert.equal(next.status, 200);
    assert.equal(balance(rawKey), 12 - places.creditsPerCall);
  });
});
