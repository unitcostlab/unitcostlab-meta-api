import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { RECIPES } from '../src/recipes/index.js';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createApifyPpeCharger, runApifyStandardTask } from '../src/shells/apify-entry.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { CN_US_LANDED_COST_OUTPUT_EXAMPLE as sample } from '../src/shells/monid-connector.js';
import {
  CnUsLandedCostInputBaseSchema, TOOL_SEO_METADATA as tool, type CnUsLandedCostOutput,
} from '../src/tools/cn-us-landed-cost/schema.js';

process.env.LOG_SILENT = '1';
const local = {
  ledgerDbPath: ':memory:', htsDbPath: ':memory:',
  llm: { ...loadConfig().llm, apiKey: '' },
  auth: { ...loadConfig().auth, required: false },
  x402: { ...loadConfig().x402, enabled: false },
};
const body = tool.inputExample;
const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
function send(app: ReturnType<typeof createHttpApp>, path: string, data: unknown, extra = {}) {
  return app.request(path, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(data) });
}
const call = (args: unknown) => ({
  jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: tool.mcpName, arguments: args },
});
const key = (token: string, id: string) => ({ Authorization: `Bearer ${token}`, 'idempotency-key': id, 'x-request-id': 'trace-' + id });
type Schema = { properties: Record<string, { additionalProperties: boolean; properties: object }>; additionalProperties: boolean };
type OpenApi = { paths: Record<string, { post: { requestBody: { content: { 'application/json': { schema: Schema; example: unknown } } } } }> };
type Rpc = { result: { isError?: boolean; content: { text: string }[]; structuredContent: CnUsLandedCostOutput } };
const rpcResult = async (res: Response) => (await res.json() as Rpc).result;

describe('CN-US channel, payment and example consistency', () => {
  const rt = createAppRuntime({ configOverrides: local });
  const app = createHttpApp(rt);
  after(() => rt.close());

  it('keeps the shipment editor and both human and agent guides tied to the live route', async () => {
    const home = await app.request('/', { headers: { Accept: 'text/html' } });
    assert.equal(home.status, 200);
    const html = await home.text();
    for (const id of ['shipment', 'live-run', 'live-quote-fields', 'live-decision', 'live-limit', 'live-audience']) {
      assert.equal(html.split(`id="${id}"`).length, 2, id);
    }
    const data = html.match(/<script id="portal-presets-data" type="application\/json">([^<]+)<\/script>/);
    assert.ok(data?.[1]);
    const defaults = JSON.parse(data[1]).liveDefaults;
    assert.deepEqual(defaults[tool.routePath], { credits: tool.creditsPerCall, payload: body });
    assert.deepEqual(Object.keys(defaults).sort(), [...RECIPES, ...getStudioToolCatalog(rt.config)].map(t => t.routePath).sort());
    for (const r of RECIPES) {
      assert.deepEqual(defaults[r.routePath], { credits: r.creditsPerCall, payload: r.inputExample });
    }
    const payload = html.match(/<textarea id="live-payload"[^>]*>([^<]+)<\/textarea>/);
    assert.ok(payload?.[1]);
    assert.deepEqual(JSON.parse(payload[1].replaceAll('&quot;', '"')), RECIPES[0]!.inputExample);
    for (const path of ['/tools/cn-us-landed-cost', '/docs']) {
      for (const Accept of ['text/html', 'text/markdown']) {
        const res = await app.request(path, { headers: { Accept } });
        assert.equal(res.status, 200);
        assert.ok(res.headers.get('content-type')?.startsWith(Accept));
        const text = await res.text();
        for (const field of ['freight_quotes_usd', 'lowest_margin_pct', 'Idempotency-Key', 'lowest_max_unit_fob_usd']) {
          assert.ok(text.includes(field), `${path} ${Accept} must explain ${field}`);
        }
        if (Accept === 'text/html') assert.match(text, /href="\/#shipment"/);
      }
    }
  });

  it('executes the exported plush, playing card, lithium and B058 entry-date scenarios with identical catalog inputs', async () => {
    const spec = getStudioToolCatalog(rt.config).find(t => t.routePath === tool.routePath)!;
    const exports = JSON.parse(readFileSync(join(PROJECT_ROOT, 'ops/apify-matrix/public-tasks.json'), 'utf8'));
    const tasks = exports.tasks.filter((t: { input: { tool: string } }) => t.input.tool === tool.mcpName);
    assert.equal(tasks.length, spec.scenarios.length);
    // Both card shipments use HTS 9504.40.0000, with different freight and entry assumptions.
    const totals = new Map<string, [string, number]>([
      ['cn-us-tariff-plush-toy-hts-9503', ['9503000090', 2068.33]],
      ['cn-us-playing-cards-freight-margin', ['9504400000', 2284.58]],
      ['cn-us-lithium-electronics-tariff-adcvd', ['8507600090', 6137.76]],
      ['cn-us-landed-cost-b058', ['9504400000', 1696.08]],
    ]);
    for (const scenario of spec.scenarios) {
      const task = tasks.find((t: { task_slug: string }) => t.task_slug === 'ucl-' + scenario.taskSlug);
      assert.ok(task, scenario.taskSlug);
      assert.deepEqual(task.input.payload, scenario.payload ?? { ...spec.inputExample, ...scenario.inputOverride });
      assert.equal(task.input.payload.include_cpsc_recalls, false);
      const res = await send(app, tool.routePath, task.input.payload);
      assert.equal(res.status, 200, scenario.taskSlug);
      const out = await res.json() as CnUsLandedCostOutput;
      const code = out.classification.hts_code.replaceAll('.', '');
      assert.equal(code, task.input.payload.hts_code.replaceAll('.', ''));
      const expected = totals.get(scenario.taskSlug);
      assert.ok(expected, scenario.taskSlug);
      assert.equal(code, expected[0], scenario.taskSlug);
      assert.equal(out.landed_cost_summary.total_landed_cost_usd, expected[1], scenario.taskSlug);
      if (scenario.taskSlug === 'cn-us-landed-cost-b058') {
        assert.equal(task.scenario_id, 'B058');
        assert.equal(out.logistics.shipping_mode, 'ocean_lcl');
        assert.equal(out.logistics.freight_source, 'user_provided');
        assert.equal(out.logistics.freight_usd, 310);
        assert.equal(out.landed_cost_summary.customs_value_fob_usd, 1200);
        assert.equal(out.landed_cost_summary.total_duty_usd, 150);
        assert.equal(out.customs_clearance.mpf_usd, 34.58);
        assert.equal(out.customs_clearance.hmf_usd, 1.5);
        assert.equal(out.duty_stack.effective_total_duty_pct, 12.5);
        assert.ok(out.meta.warnings.includes('SNAPSHOT_NOT_ENTRY_DATE'));
        const transit = out.transit_tariff_risk;
        assert.ok(transit?.evaluated);
        assert.equal(transit.etd_date, '2026-06-19');
        assert.equal(transit.entry_date_used, '2026-07-09');
        assert.equal(transit.estimated_transit_days, null);
        assert.deepEqual(transit.window_alerts.map(a => [a.code, a.event_date, a.severity]),
          [['CPSC_EFILING_MANDATORY_CUTOVER', '2026-07-08', 'HIGH']]);
      }
      totals.delete(scenario.taskSlug);
    }
    assert.equal(totals.size, 0);
  });

  it('publishes the same fields in MCP, OpenAPI, Monid and both Actor schemas', async () => {
    const list = await send(app, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    const tools = (await list.json() as { result: { tools: { name: string; inputSchema: Schema }[] } }).result.tools;
    const openApi = await (await app.request('/openapi.json')).json() as OpenApi;
    const manifest = await (await app.request('/monid-connector.json')).json() as { endpoints: { id: string; input_schema: Schema }[] };
    const actor = (name: string) => JSON.parse(readFileSync(join(PROJECT_ROOT, '.actor', name), 'utf8'));
    const fields = Object.keys(CnUsLandedCostInputBaseSchema.shape).sort();
    const operation = (doc: OpenApi) => doc.paths[tool.routePath]!.post.requestBody.content['application/json'];
    const schemas = [
      tools.find(t => t.name === tool.mcpName)!.inputSchema,
      operation(openApi).schema,
      manifest.endpoints.find(e => e.id === tool.mcpName)!.input_schema,
      operation(actor('web_server_openapi.json')).schema,
    ];
    const validator = new AjvJsonSchemaValidator();
    const { req, res } = JSON.parse(readFileSync(join(PROJECT_ROOT,
      'tests/fixtures/synthetic-carrier-quotes.json'), 'utf8')).calls[0];
    for (const schema of schemas) {
      const gate = validator.getValidator(schema as JsonSchemaType);
      const valid = gate(req.body);
      assert.ok(valid.valid, valid.errorMessage);
      assert.equal(gate({ ...req.body, pricing: { sale_price_usd: -1 } }).valid, false);
      assert.equal(gate({ ...req.body, pricing: { selling_fee_pct: 100 } }).valid, false);
      assert.deepEqual(Object.keys(schema.properties).sort(), fields);
      assert.equal(schema.additionalProperties, false);
      assert.equal(schema.properties.pricing!.additionalProperties, false);
      assert.equal(schema.properties.freight_quotes_usd!.additionalProperties, false);
      assert.deepEqual(Object.keys(schema.properties.freight_quotes_usd!.properties).sort(),
        ['air_freight', 'express_air', 'ocean_fcl', 'ocean_lcl']);
      assert.deepEqual(Object.keys(schema.properties.pricing!.properties).sort(), Object.keys(body.pricing).sort());
    }
    const flagship = actor('input_schema.json').properties;
    assert.equal(flagship.tool.default, RECIPES[0]!.mcpName);
    assert.deepEqual(flagship.tool.enum, [...RECIPES, ...getStudioToolCatalog(rt.config)].map(t => t.mcpName));
    assert.equal(flagship.payload.editor, 'json');
    const official = JSON.parse(readFileSync(join(PROJECT_ROOT, 'ops/apify-matrix/official/.actor/input_schema.json'), 'utf8'));
    const { tool: picker, payload, ...flat } = official.properties;
    assert.deepEqual(Object.keys(flat).sort(), fields);
    assert.equal(picker.default, tool.mcpName);
    assert.deepEqual(picker.enum, getStudioToolCatalog(rt.config).map(t => t.mcpName));
    assert.equal(payload.type, 'object');
    assert.equal(payload.editor, 'json');
    assert.deepEqual(operation(openApi).example, body);
    assert.deepEqual(operation(actor('web_server_openapi.json')).example, body);
    const posted = await send(app, tool.routePath, req.body);
    assert.equal(posted.status, 200);
    const rpc = await rpcResult(await send(app, '/mcp', call(req.body)));
    for (const out of [await posted.json() as CnUsLandedCostOutput, rpc.structuredContent]) {
      assert.deepEqual(out.pricing, res.body.pricing);
      assert.deepEqual(out.shipping_comparison, res.body.shipping_comparison);
      assert.deepEqual(out.landed_cost_summary, res.body.landed_cost_summary);
    }
  });

  it('matches published amounts and reports a missing freight quote on both channels', async () => {
    const expected = await send(app, tool.routePath, body);
    const actual = await expected.json() as CnUsLandedCostOutput;
    assert.equal(expected.status, 200);
    assert.equal(expected.headers.get('x-quote-status'), 'review');
    assert.ok(actual.meta.warnings.includes('SEED_SCHEDULE'));
    for (const field of ['duty_stack', 'landed_cost_summary', 'customs_clearance', 'pricing', 'shipping_comparison', 'trade_remedy_radar'] as const) {
      assert.deepEqual(actual[field], sample[field], field);
    }
    const basic = { hts_code: body.hts_code, unit_fob_usd: 1, quantity: 1, include_cpsc_recalls: false };
    const partial = await send(app, tool.routePath, basic, { 'x-monid-request-id': 'trace-only' });
    assert.equal(partial.headers.get('x-quote-status'), 'partial');
    assert.equal((await partial.json() as CnUsLandedCostOutput).logistics.freight_usd, null);
    assert.equal(rt.metrics.chargedByChannel.monid, undefined);
    const rpc = await send(app, '/mcp', call(basic));
    assert.equal((await rpcResult(rpc)).structuredContent.meta.quote_status, 'partial');
  });

  it('validates strict arguments before a debit, including MCP unknown keys and missing duty inputs', async () => {
    const account = rt.creditLedger.createAccount({ label: 'test', initialCredits: 3 * tool.creditsPerCall });
    const auth = key(account.rawKey, 'only-success-billed');
    for (const bad of [
      { freigth_usd: 440 }, { pricing: { target_profit: 25 } },
      { unit_fob_usd: 0.0003846153846153846, quantity: 13, pricing: {} },
      { pricing: { sale_price_usd: 1e-7 } }, { pricing: { fulfillment_per_unit_usd: 1e-7 } },
      { pricing: { selling_fee_pct: 0.001 } }, { pricing: { target_margin_pct: 1e-7 } },
      { freight_quotes_usd: { express_air: 750, air_freight: 1e-8 } },
      { hts_code: '9504409999' }, { hts_code: '9403200082' },
      { pricing: { selling_fee_pct: 15, target_margin_pct: 85 } },
    ]) {
      const args = { ...body, ...bad };
      assert.equal((await send(app, tool.routePath, args, auth)).status, 400);
      const rpc = await send(app, '/mcp', call(args), auth);
      assert.equal((await rpcResult(rpc)).isError, true);
    }
    assert.equal(rt.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 3 * tool.creditsPerCall);
    const rpc = await send(app, '/mcp', call(body), auth);
    const payload = await rpcResult(rpc);
    assert.deepEqual(payload.structuredContent.pricing, sample.pricing);
    assert.deepEqual(payload.structuredContent, JSON.parse(payload.content[0]!.text));
    const replay = await send(app, '/mcp', call(body), auth);
    assert.equal(JSON.parse((await rpcResult(replay)).content[0]!.text).error, 'DUPLICATE_IDEMPOTENCY_KEY');
    assert.equal(rt.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 2 * tool.creditsPerCall);
  });

  it('isolates idempotency keys across accounts and debits once on overlapping retries', async () => {
    for (const label of ['A', 'B']) {
      const account = rt.creditLedger.createAccount({ label, initialCredits: tool.creditsPerCall });
      const request = () => send(app, tool.routePath, body, key(account.rawKey, 'order-1'));
      const pair = await Promise.all([request(), request()]);
      assert.deepEqual(pair.map(r => r.status).sort(), [200, 409]);
      assert.equal((await pair.find(r => r.status === 409)!.json() as { error: string }).error, 'DUPLICATE_IDEMPOTENCY_KEY');
      assert.equal((await request()).status, 409);
      const replay = await send(app, tool.routePath, body, { ...key(account.rawKey, 'order-1'), 'x-request-id': 'new-trace' });
      assert.equal(replay.status, 409);
      assert.equal((await replay.json() as { charged: boolean }).charged, false);
      assert.equal(rt.creditLedger.getAccountSummaryByRawKey(account.rawKey)?.totalConsumed, tool.creditsPerCall);
    }
  });

  it('caps uncached classification spend, rejects invented codes and shares simultaneous provider calls', async (t) => {
    const build = (price: number) => createAppRuntime({ configOverrides: { ...local,
      llm: { ...local.llm, apiBaseUrl: 'https://example.invalid', apiKey: 'test', inputCostPer1M: price, outputCostPer1M: 0.6 },
    } });
    const high = build(6), low = build(0.15);
    t.after(() => { high.close(); low.close(); });
    const paid = createHttpApp(low);
    let valid = false;
    const upstream = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
      const headers = new Headers(init.headers);
      assert.equal(headers.get('maxCost'), '0.005');
      assert.ok(headers.get('Idempotency-Key'));
      assert.ok(!String(init.body).includes('PRIVATE SUPPLIER'));
      const content = JSON.stringify({ primary_digits: valid ? '9503000090' : '9999999999', confidence: .81 });
      return Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 180, completion_tokens: 31 } });
    });
    const args = { product_description: '毛绒玩具', quantity: 100, unit_fob_usd: 2, supplier_name: 'PRIVATE SUPPLIER',
      include_cpsc_recalls: false, freight_usd: 120 };
    const blocked = await send(createHttpApp(high), tool.routePath, { ...args, product_description: '毛绒'.repeat(199) });
    assert.equal(blocked.status, 503);
    assert.equal((await blocked.json() as { error: string }).error, 'BUDGET_GUARD_TRIPPED');
    assert.equal((await send(paid, tool.routePath, { ...args, product_description: '游戏卡牌' })).status, 200);
    assert.equal(upstream.mock.callCount(), 0);
    const account = low.creditLedger.createAccount({ label: 'test', initialCredits: tool.creditsPerCall });
    const bad = await send(paid, tool.routePath, args, key(account.rawKey, 'invalid-pick'));
    assert.equal(bad.status, 503);
    assert.equal(low.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, tool.creditsPerCall);
    valid = true;
    const results = await Promise.all(Array.from({ length: 6 }, () => send(paid, tool.routePath, args)));
    assert.ok(results.every((r) => r.status === 200));
    assert.equal(upstream.mock.callCount(), 2); // one failed selection, one shared success
    const retry = await send(paid, tool.routePath, args, key(account.rawKey, 'invalid-pick'));
    assert.equal(retry.status, 200);
    assert.equal(retry.headers.get('x-cache'), 'HIT');
    assert.equal(low.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 0);
    assert.equal(upstream.mock.callCount(), 2);
  });

  it('never charges the default shipment when an explicit Actor tool or payload is malformed', async () => {
    const env = {
      ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'inputs', ACTOR_DEFAULT_DATASET_ID: 'reports',
      APIFY_TOKEN: 'test', APIFY_ACTOR_RUN_ID: 'bad-input', APIFY_API_BASE_URL: 'https://example.invalid',
    };
    for (const invalid of [{ payload: '{"quantity":2}' }, { payload: [] }, { payload: null }, { tool: 12 }, { tool: ' ' }]) {
      const methods: string[] = [];
      const run = () => runApifyStandardTask({
        runtime: rt, env,
        fetchImpl: async (_url, init) => {
          methods.push(init!.method!);
          return Response.json({ ...body, tool: tool.mcpName, ...invalid });
        },
      });
      await assert.rejects(run(), { code: 'INVALID_INPUT' });
      assert.deepEqual(methods, ['GET']);
    }
  });

  it('never reports a successful Apify calculation after a rejected charge', async (t) => {
    const env = { APIFY_TOKEN: 'test', APIFY_ACTOR_RUN_ID: 'mock', APIFY_API_BASE_URL: 'https://example.invalid' };
    const request = t.mock.fn(async (_url: unknown, _options?: RequestInit) => new Response(null, { status: 403 }));
    const charger = createApifyPpeCharger(env, request);
    assert.ok(charger);
    const apify = createHttpApp(rt, { apifyChargeFn: charger });
    assert.equal((await send(apify, tool.routePath, { ...body, freigth_usd: 25 })).status, 400);
    assert.equal(request.mock.callCount(), 0);
    assert.equal((await send(apify, tool.routePath, body)).status, 503);
    assert.equal((await rpcResult(await send(apify, '/mcp', call(body)))).isError, true);
    assert.equal(request.mock.callCount(), 2);
    for (const { arguments: [url, opts] } of request.mock.calls) {
      assert.equal(url, 'https://example.invalid/v2/actor-runs/mock/charge');
      assert.ok(new Headers(opts?.headers).get('Idempotency-Key'));
      assert.deepEqual(JSON.parse(String(opts?.body)), { eventName: 'unitcost-credit', count: tool.creditsPerCall });
    }
    assert.equal(rt.metrics.chargedByChannel.apify, undefined);
  });

  it('counts only confirmed x402 settlements and cancels unpriceable requests', async () => {
    const network = 'eip155:8453' as const;
    const payer = '0x1111111111111111111111111111111111111111';
    const payTo = '0x2222222222222222222222222222222222222222';
    const runtime = createAppRuntime({ configOverrides: {
      ...local, x402: { ...local.x402, enabled: true, network, payTo },
    } });
    let settles = 0;
    try {
      const paid = createHttpApp(runtime, { x402FacilitatorClient: {
        async verify() { return { isValid: true, payer }; },
        async getSupported() {
          return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
        },
        async settle() {
          settles++;
          return { success: settles > 1, transaction: '0xf00', network, payer,
            ...(settles === 1 ? { errorReason: 'insufficient_funds' } : {}) };
        },
      } });
      const challenge = await send(paid, tool.routePath, body);
      const { accepts, resource } = JSON.parse(Buffer.from(challenge.headers.get('payment-required')!, 'base64').toString());
      const payment = { x402Version: 2, accepted: accepts[0], resource, payload: {} };
      const signature = { 'payment-signature': Buffer.from(JSON.stringify(payment)).toString('base64') };
      assert.equal((await send(paid, tool.routePath, { ...body, hts_code: '9504409999' }, signature)).status, 400);
      assert.equal(settles, 0);
      assert.equal((await send(paid, tool.routePath, body, signature)).status, 402);
      assert.equal(runtime.metrics.success200, 0);
      assert.equal(runtime.metrics.chargedByChannel.x402, undefined);
      assert.equal((await send(paid, tool.routePath, body, signature)).status, 200);
      assert.equal(settles, 2);
      assert.equal(runtime.metrics.success200, 1);
      assert.equal(runtime.metrics.chargedByChannel.x402, 1);
    } finally {
      runtime.close();
    }
  });
});
