import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { loadConfig } from '../src/config.js';
import { RECIPE_INGREDIENTS, type RecipeIngredientRunner } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPES } from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { DomainNotFoundError } from '../src/tools/cn-us-landed-cost/service.js';

process.env.LOG_SILENT = '1';
const bid = RECIPES.find(r => r.id === 'R05')!;
const auth = { required: true, adminApiToken: 'local-admin', stripeWebhookSecret: 'local-webhook' };
const content = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
const runner: RecipeIngredientRunner = async ingredientId => {
  const spec = RECIPE_INGREDIENTS[ingredientId];
  const items = [625, 635, 645].map((price, i) => ({
    title: '1999 Pokemon Base Set Charizard Holo PSA 8', price, currency: 'USD', sold_date: '2026-10-1' + i,
  }));
  return {
    ingredientId, provider: spec.provider, endpoint: spec.endpoint, value: { items },
    usd: spec.unitUsd, cached: false, fetchedAt: '2026-12-20T00:00:00.000Z',
  };
};

function runtimeFor(t: TestContext, recipeRunner = runner) {
  const runtime = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:', auth,
      x402: { ...loadConfig().x402, enabled: false },
    },
    recipeRunner,
  });
  t.after(() => runtime.close());
  return runtime;
}

function rpc(rawKey: string, id: string) {
  return {
    method: 'POST',
    headers: { ...content, Authorization: 'Bearer ' + rawKey, 'Idempotency-Key': id },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: {
      name: bid.mcpName, arguments: bid.inputExample,
    } }),
  };
}

test('signed live USD packs, REST and both MCP entrances share one ledger and a private aggregate endpoint', async t => {
  const runtime = runtimeFor(t);
  const app = createHttpApp(runtime);
  const key = runtime.creditLedger.createAccount({ label: 'customer-private' });
  const checkout = async (id: string, live: boolean, currency: string) => {
    const body = JSON.stringify({
      id: 'evt_' + id, type: 'checkout.session.completed', livemode: live, data: { object: {
        id: 'cs_live_' + id, customer: 'cus_Private', payment_status: 'paid', livemode: live,
        amount_total: 12, currency, metadata: { api_key_hash: key.keyHash, credits: String(bid.creditsPerCall) },
      } },
    });
    const time = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', auth.stripeWebhookSecret).update(time + '.' + body).digest('hex');
    const response = await app.request('/webhooks/stripe', {
      method: 'POST', headers: { ...content, 'stripe-signature': 't=' + time + ',v1=' + signature }, body,
    });
    assert.equal(response.status, 200);
  };
  await checkout('TestMode', false, 'usd');
  await checkout('WrongCurrency', true, 'eur');
  await checkout('FirstPaid', true, 'usd');
  await checkout('SecondPaid', true, 'usd');
  assert.equal((await app.request('/metrics')).status, 401);
  assert.equal((await app.request('/metrics', { headers: { Authorization: 'Bearer ' + key.rawKey } })).status, 401);
  const rest = await app.request(bid.routePath, {
    method: 'POST', headers: { ...content, Authorization: 'Bearer ' + key.rawKey, 'Idempotency-Key': 'rest' },
    body: JSON.stringify(bid.inputExample),
  });
  assert.equal(rest.status, 200);
  const duplicate = await app.request('/mcp/recipes', rpc(key.rawKey, 'rest'));
  assert.match(await duplicate.text(), /DUPLICATE_IDEMPOTENCY_KEY/);
  for (const [path, id] of [['/mcp/recipes/' + bid.slug, 'single'], ['/mcp/recipes', 'bundle'], ['/mcp', 'all']] as const) {
    const response = await app.request(path, rpc(key.rawKey, id));
    assert.equal(response.status, 200);
    assert.match(await response.text(), /structuredContent/);
  }
  assert.equal(runtime.creditLedger.getBalanceByRawKey(key.rawKey).creditsRemaining, 0);
  const response = await app.request('/metrics', { headers: { Authorization: 'Bearer ' + auth.adminApiToken } });
  assert.equal(response.status, 200);
  const { recipes } = await response.json() as { recipes: ReturnType<typeof runtime.creditLedger.recipeMetrics.snapshot> };
  assert.deepEqual(Object.keys(recipes).sort(), RECIPES.map(r => r.id).sort());
  const row = recipes.R05!;
  assert.equal(row.attempts, 4);
  assert.equal(row.external_paid_calls, 2);
  assert.equal(row.unknown_calls, 2);
  assert.equal(row.repurchase_rate, 1);
  assert.equal(row.prepaid_revenue_usd, 0.24);
  assert.equal(row.cache_hits, 6);
  assert.equal(row.cache_hit_rate, 0.75);
  assert.equal(row.upstream_cost_usd, Number(rest.headers.get('X-Upstream-Cost-Usd')));
  assert.equal(recipes.R01!.attempts, 0);
  assert.doesNotMatch(JSON.stringify(recipes), /cs_live|ama_live|customer-private|cus_Private|Charizard|[a-f0-9]{64}/);
});

test('partial upstream spend remains visible when REST and MCP return no report or credits', async t => {
  const runtime = runtimeFor(t, async (...args) => ({ ...await runner(...args), value: { items: [] } }));
  const app = createHttpApp(runtime);
  const key = runtime.creditLedger.createAccount({ label: 'internal-smoke', initialCredits: 80 });
  const rest = await app.request(bid.routePath, {
    method: 'POST', headers: { ...content, Authorization: 'Bearer ' + key.rawKey }, body: JSON.stringify(bid.inputExample),
  });
  assert.equal(rest.status, 503);
  assert.equal((await rest.json() as { charged: boolean }).charged, false);
  const mcp = await app.request('/mcp/recipes', rpc(key.rawKey, 'failed'));
  assert.match(await mcp.text(), /"isError":true/);
  assert.equal(runtime.creditLedger.getBalanceByRawKey(key.rawKey).creditsRemaining, 80);
  const row = runtime.creditLedger.recipeMetrics.snapshot().R05!;
  assert.equal(row.errors_503, 2);
  assert.equal(row.error_503_rate, 1);
  assert.equal(row.external_paid_calls, 0);
  assert.equal(row.realized_revenue_usd, 0);
  assert.equal(row.upstream_cost_usd,
    // The invalid response must not be cached. Both failed attempts incur upstream spend.
    2 * (RECIPE_INGREDIENTS.ebay_accepted_offers.unitUsd * 1e6 + RECIPE_INGREDIENTS.ebay_search.unitUsd * 1e6) / 1e6);
  assert.equal(row.gross_margin_rate, null);
});

test('a lost PPE acknowledgement is not proof of a charge or proof of no charge', async t => {
  const runtime = runtimeFor(t);
  let attempts = 0;
  const app = createHttpApp(runtime, { apifyChargeFn: async () => {
    attempts++;
    throw new DomainNotFoundError('APIFY_CHARGE_UNCONFIRMED', 'Platform acknowledgement unavailable', 503);
  } });
  const rest = await app.request(bid.routePath, { method: 'POST', headers: content, body: JSON.stringify(bid.inputExample) });
  assert.equal(rest.status, 503);
  const rpcRequest = rpc('apify-token', 'unconfirmed');
  const mcp = await app.request('/mcp/recipes', rpcRequest);
  const body = await mcp.json() as { result: { content: { text: string }[] } };
  for (const error of [await rest.json(), JSON.parse(body.result.content[0]!.text)]) {
    assert.equal(error.error, 'APIFY_CHARGE_UNCONFIRMED');
    assert.equal(error.charged, null);
  }
  assert.equal(attempts, 2);
  const row = runtime.creditLedger.recipeMetrics.snapshot().R05!;
  assert.equal(row.errors_503, 2);
  assert.equal(row.unknown_calls, 2);
  assert.equal(row.gross_profit_usd, null);
  assert.equal(row.external_paid_calls, 0);
  assert.equal(row.realized_revenue_usd, 0);
});

test('a parallel ingredient settling after a 503 adds cost only, without a second attempt or debit', async t => {
  let finish!: () => void;
  const late = new Promise<void>(resolve => { finish = resolve; });
  const runtime = runtimeFor(t, async (id, params) => {
    if (id === 'ebay_accepted_offers') throw new Error('fixture provider failure');
    await late;
    return runner(id, params);
  });
  const app = createHttpApp(runtime);
  const key = runtime.creditLedger.createAccount({ label: 'internal-smoke', initialCredits: 80 });
  const rest = await app.request(bid.routePath, {
    method: 'POST', headers: { ...content, Authorization: 'Bearer ' + key.rawKey }, body: JSON.stringify(bid.inputExample),
  });
  assert.equal(rest.status, 503);
  finish();
  await setImmediate();
  const row = runtime.creditLedger.recipeMetrics.snapshot().R05!;
  assert.equal(row.upstream_cost_usd, RECIPE_INGREDIENTS.ebay_search.unitUsd);
  assert.equal(row.attempts, 1);
  assert.equal(row.errors_503, 1);
  assert.equal(runtime.creditLedger.getBalanceByRawKey(key.rawKey).creditsRemaining, 80);
});

test('recipe allowlist gates paid routes, descriptions, schema, discovery, and MCP on the same Actor', async t => {
  const runtime = runtimeFor(t);
  const previous = process.env.UNITCOSTLAB_ENABLED_TOOLS;
  process.env.UNITCOSTLAB_ENABLED_TOOLS = bid.mcpName;
  t.after(() => {
    if (previous === undefined) delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
    else process.env.UNITCOSTLAB_ENABLED_TOOLS = previous;
  });
  const events: number[] = [];
  const app = createHttpApp(runtime, { apifyChargeFn: async event => { events.push(event.count!); } });
  const other = RECIPES.find(r => r.id !== bid.id)!;
  for (const path of ['/v1/recipes', '/openapi/recipes.json', '/monid-recipes-connector.json']) {
    const response = await app.request(path);
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.ok(text.includes(bid.mcpName));
    assert.ok(!text.includes(other.mcpName));
    if (path.includes('openapi')) {
      assert.match(text, /apifyToken/);
      assert.doesNotMatch(text, /BearerApiKey|x402/);
    }
  }
  const list = await app.request('/mcp/recipes', {
    method: 'POST', headers: content, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  const body = await list.json() as { result: { tools: { name: string }[] } };
  assert.deepEqual(body.result.tools.map(tool => tool.name), [bid.mcpName]);
  assert.equal((await app.request('/openapi/recipes/' + other.slug + '.json')).status, 404);
  assert.equal((await app.request('/mcp/recipes/' + other.slug, { method: 'POST', headers: content })).status, 404);
  assert.equal((await app.request(other.routePath, { method: 'POST', body: JSON.stringify(other.inputExample) })).status, 404);
  assert.equal((await app.request(bid.routePath, { method: 'POST', body: JSON.stringify(bid.inputExample) })).status, 200);
  assert.deepEqual(events, [bid.creditsPerCall]);
  const row = runtime.creditLedger.recipeMetrics.snapshot().R05!;
  assert.equal(row.unknown_calls, 1);
  assert.equal(row.external_paid_calls, 0);
});
