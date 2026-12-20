import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { validateDiscoveryExtension } from '@x402/extensions/bazaar';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { FacilitatorClient } from '@x402/core/server';
import { loadConfig } from '../src/config.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import {
  createMonidRecipeRunner, recipeSourcePolicy, RECIPE_INGREDIENTS, RecipeUpstreamError,
  type RecipeIngredientId, type RecipeIngredientRunner, type RecipeMonidGateway,
} from '../src/core/monid-recipes.js';
import { r09 } from '../src/recipes/r09-retail-channel-arbitrage.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';
const configOverrides = { ledgerDbPath: ':memory:', htsDbPath: ':memory:' };
const product = { asin: 'B123456789', title: 'Acme AC-123 trading cards', price: '$36.00' };
const walmart = { product_id: '123', title: product.title, price: 27 };
const shopping = { gpcid: '456', source: 'Third Store', title: product.title, price: { value: 32, currency: 'USD' } };
const model = { upc_or_model: 'AC-123' };
const offerUrl = 'https://detail.1688.com/offer/1234567890.html';
const order = { ...model, alibaba_1688_url: offerUrl, freight_usd: 500, hts_code: '9504400000' };
const supplier = { id: '1234567890', title: product.title, currency: 'CNY', min_order_quantity: 100,
  price_tiers: [{ min_quantity: 1000, price: 35 }, { min_quantity: 100, price: 84 }, { min_quantity: 500, price: 70 }] };

type Feeds = Partial<Record<RecipeIngredientId, unknown>>;
// Synthetic values in the endpoint shapes documented by read-only Monid inspect, 2026-12-20.
const feeds: Feeds = {
  amazon_search: { organic_results: [{ ...product, title: 'Acme AC-1234', asin: 'B000000001' }, product] },
  amazon_product: { product_results: product },
  amazon_offers: { asin: product.asin, data: { buyBox: { sellerName: 'Acme', price: 36, currency: 'USD' } } },
  walmart_search: { products: [walmart] }, google_shopping: { shopping_results: [shopping] },
  alibaba1688_detail: { data: supplier },
};

function runner(data: Feeds): RecipeIngredientRunner {
  return async id => {
    if (data[id] === undefined) throw Error('upstream timeout');
    const spec = RECIPE_INGREDIENTS[id];
    return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
      fetchedAt: new Date().toISOString(), value: data[id], cached: false };
  };
}

function fixture(t: TestContext, recipeRunner = runner(feeds), recipePublicFetcher: AppRuntime['recipePublicFetcher'] =
  async () => { throw Error('public source offline'); }) {
  const rt = createAppRuntime({ configOverrides, recipeRunner, recipePublicFetcher });
  t.after(() => rt.close());
  return rt;
}

async function run(rt: AppRuntime, input: object, overrides?: Feeds) {
  if (overrides) rt.recipeCache.clear();
  const result = await r09.execute(overrides ? { ...rt, recipeRunner: runner({ ...feeds, ...overrides }) } : rt,
    r09.inputSchema.parse(input));
  assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
  assert.ok(result.responseBytes <= r09.maxPayloadBytes);
  const data = r09.outputSchema.parse(result.output);
  assert.equal(data.meta.upstream_cost_usd, result.upstreamCostUsd);
  assert.ok(result.upstreamCostUsd <= r09.upstreamCostCapUsd);
  return data;
}

test('R09 sends the five inspected wire contracts once, bills bounded PER_CALL costs and reuses cached receipts', async t => {
  assert.equal(r09.mcpName, 'retail_channel_arbitrage');
  assert.equal(r09.routePath, '/v1/recipes/retail-channel-arbitrage');
  assert.equal(r09.priceUsd, 0.20);
  assert.equal(r09.creditsPerCall, 20);
  assert.equal(r09.upstreamCostCapUsd, 0.010);
  assert.ok(r09.upstreamCostCapUsd <= r09.priceUsd * 0.25);
  const sent: Parameters<RecipeMonidGateway['runMonidRest']>[0][] = [];
  const gateway: RecipeMonidGateway = {
    createBudgetGuard: () => ({}), createCircuitBreaker: () => ({}),
    async runMonidRest(spec) {
      sent.push(spec);
      const { provider, endpoint, estimatedCostUsd: usd } = spec;
      const id = (Object.keys(feeds) as RecipeIngredientId[]).find(key => RECIPE_INGREDIENTS[key].endpoint === endpoint)!;
      return { ok: true, status: 'COMPLETED', raw: { cost: { value: usd, currency: 'USD' } }, output: feeds[id],
        totalCostUsd: usd, attempts: [{ runId: 'synthetic', provider, endpoint, status: 'COMPLETED',
          unresolved: false, costUsd: usd, budgetChargedUsd: usd }] };
    },
  };
  const { enabled } = recipeSourcePolicy({ RECIPE_MONID_API_KEY: 'mock', RECIPE_MONID_GATEWAY_PATH: '/mock',
    RECIPE_MONID_SOURCES: 'all', RECIPE_MONID_DAILY_USD: 'unlimited' });
  const fxRequests: string[] = [];
  const date = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const rt = fixture(t, createMonidRecipeRunner({ gateway, apiKey: 'mock', dailyUsd: null, allowed: enabled }), async url => {
    fxRequests.push(url);
    return { ok: true, status: 200, finalUrl: url, truncated: false, contentType: 'application/json',
      bodyText: JSON.stringify({ base: 'USD', quote: 'CNY', date, rate: 7 }) };
  });
  const data = await run(rt, order);
  const us = { amazon_domain: 'amazon.com', shipping_location: 'US', delivery_zip: '10001' };
  assert.deepEqual(Object.fromEntries(sent.map(s => [s.provider + ':' + s.endpoint, s.input])), {
    'litescrape:/amazon/search': { queryParams: { k: 'AC-123', ...us, page: 1 } },
    'litescrape:/amazon/product': { queryParams: { asin: product.asin, ...us } },
    'litescrape:/walmart/search': { queryParams: { query: 'AC-123', page: 1 } },
    'litescrape:/google/shopping': { queryParams: { q: 'AC-123', gl: 'us', num: 10 } },
    'everyinfra:/alibaba1688/product_detail': { body: { url: offerUrl } },
  });
  assert.ok(sent.every(s => s.estimatedCostUsd === (s.provider === 'everyinfra' ? 0.002444 : 0.00015)));
  assert.ok(sent.reduce((sum, s) => sum + s.maxCost, 0) <= 0.010);
  for (const id of [...r09.requiredIngredients, ...r09.optionalIngredients]) {
    assert.equal(RECIPE_INGREDIENTS[id].pricingModel, id === 'amazon_offers' ? 'PER_UNIT_MATRIX' : 'PER_CALL');
  }
  assert.equal(data.meta.upstream_cost_usd, 0.003044);
  assert.deepEqual(data.retail_band, { low_unit_usd: 27, high_unit_usd: 36, spread_usd: 9, spread_pct_of_low: 33.33 });
  assert.equal(data.economics.max_landed_unit_usd, 16.2);
  assert.equal(data.economics.cn_to_us?.hts_code, '9504.40.00.00');
  assert.equal(data.economics.cn_to_us?.schedule, rt.htsStore.meta.releaseName);
  assert.equal(data.economics.cn_to_us?.duty_pct, 12.5);
  assert.equal(data.economics.cn_to_us?.max_unit_fob_usd, 13.43);
  assert.equal(data.economics.headroom_vs_fob_ceiling_usd, 3.43);
  assert.deepEqual(data.economics.supplier, { offer_id: supplier.id, min_quantity: 500,
    unit_price: 70, currency: 'CNY', unit_usd: 10, cny_per_usd: 7, fx_date: date });
  assert.ok(data.limitations.some(s => s.includes('SEED_SCHEDULE')));
  assert.deepEqual(fxRequests, ['https://api.frankfurter.dev/v2/rate/USD/CNY?providers=ECB']);
  const cached = await run(rt, order);
  assert.equal(sent.length, 5);
  assert.equal(cached.meta.upstream_cost_usd, 0);
  assert.equal(cached.data_freshness.cached_sources, 5);
  assert.equal(cached.data_freshness.oldest_retail_fetch, data.data_freshness.oldest_retail_fetch);
});

test('R09 rejects unsafe supplier URLs and route overrides before fetch', () => {
  for (const url of ['http://detail.1688.com/offer/1234567890.html', 'https://127.0.0.1/',
    'https://detail.1688.com@169.254.169.254/offer/1234567890.html', 'https://detail.1688.com.evil.test/offer/1234567890.html',
    'https://detail.1688.com:443/offer/1234567890.html', offerUrl + '?url=https://localhost', offerUrl + '#foo',
    'https://detail.1688.com/%2e%2e/offer/1234567890.html']) {
    assert.equal(r09.inputSchema.safeParse({ ...model, alibaba_1688_url: url }).success, false);
  }
  for (const bad of [{ upc_or_model: '012345678906' }, { upc_or_model: 'headphones' },
    { ...model, max_cost_usd: 99 }, { ...model, route: 'paid' }, { ...model, freight_usd: -1 }]) {
    assert.equal(r09.inputSchema.safeParse(bad).success, false);
  }
});

test('R09 normalizes equivalent sizes and unit prices, excludes different packs, variants and ambiguous amounts', async t => {
  const rt = fixture(t);
  const item = { ...product, title: 'Acme AC-123 Black 2 pack 0.5 L', price: 40 };
  const same = { ...walmart, title: 'Acme AC123 Black pack of 2 500 ml', price: 30 };
  const base = { amazon_search: { organic_results: [item] }, amazon_product: { product_results: item }, google_shopping: undefined,
    amazon_offers: { asin: item.asin, offers: [{ price: 40, seller_name: 'Acme' }] } };
  const data = await run(rt, model, { ...base, walmart_search: { products: [same] } });
  assert.equal(data.retail_band.low_unit_usd, 15);
  assert.equal(data.retail_band.spread_usd, 5);
  assert.equal(data.economics.max_landed_unit_usd, 9);
  assert.equal(data.offers.length, 2);
  assert.ok(data.limitations.some(s => s.includes('google_shopping')));
  assert.ok(data.sources.some(s => s.source.endsWith('/google/shopping') && s.status === 'UNAVAILABLE'));
  for (const change of [{ price: 'CAD $19' }, { price: -10 }, { currency: 'EUR' }, { price: { amount: 1, currency: 'JPY' } },
    { price: '$12–$18' }, { price: { value: 1, raw: '€1' } }, { condition: 'Refurbished' }, { pack_count: 1 },
    { title: 'Acme AC-123 Black 500 ml' }, { title: 'Acme AC123 Black 2 pack 500 g' },
    { title: 'Acme AC123 Red 2 pack 500 ml' }, { title: 'Acme AC123 Black 2 pack 400 ml' },
    { title: 'Acme AC1234 Black 2 pack 500 ml' }, { title: 'Case for Acme AC123 Black 2 pack 500 ml' }]) {
    await assert.rejects(run(rt, model, { ...base, walmart_search: { products: [{ ...same, ...change }] } }), RecipeUpstreamError);
  }
});

test('R09 aligns GTIN and ASIN, verifies the marketplace, and never counts Google reposts as independent merchants', async t => {
  const rt = fixture(t);
  const upc = '012345678905';
  const data = await run(rt, { upc_or_model: upc }, {
    amazon_search: { organic_results: [{ ...product, upc }] }, amazon_product: { product_results: { ...product, upc } },
    walmart_search: { products: [{ ...walmart, gtin: '00' + upc }] },
    google_shopping: { shopping_results: [{ ...shopping, upc: '012345678906', title: upc }] },
  });
  assert.equal(data.offers.length, 2);
  for (const change of [
    { amazon_product: { product_results: { ...product, asin: 'B000000012' } } },
    { amazon_product: { product_results: product, search_parameters: { amazon_domain: 'amazon.ca' } } },
    { amazon_product: { product_results: { ...product, title: 'Acme AC-456' } } },
    { amazon_product: { product_results: { ...product, currency_code: 'JPY' } } },
    { amazon_search: { organic_results: [product], search_parameters: { k: 'AC-456' } } },
    { walmart_search: undefined, google_shopping: { shopping_results: ['Walmart.com', 'Amazon.com', ''].map(source => ({ ...shopping, source })) } },
  ]) await assert.rejects(run(rt, model, change), RecipeUpstreamError);
});

test('R09 rejects mismatched structured variants, ambiguous evidence and non-US response envelopes', async t => {
  const rt = fixture(t);
  const item = { ...product, color: 'Coral', size: 'Small', brand: 'Acme' };
  const other = { ...walmart, color: 'Coral', size: 'Small', brand: 'Acme' };
  const base = { amazon_product: { product_results: item }, google_shopping: undefined };
  for (const change of [{ color: 'Teal' }, { size: 'Large' }, { brand: 'Different' },
    { title: 'Acme AC-123 protective case' }, { price: { raw: '$27', amount: 27, value: 270 } },
    { title: 'Acme AC-123 trading cards (like new)' }, { title: 'Acme AC-123 trading cards', stock: 0 }]) {
    await assert.rejects(run(rt, model, { ...base, walmart_search: { products: [{ ...other, ...change }] } }),
      RecipeUpstreamError, JSON.stringify(change));
  }
  await assert.rejects(run(rt, model, { ...base, walmart_search: {
    currency: 'CAD', data: { products: [other] },
  } }), RecipeUpstreamError);
});

test('R09 leaves missing costs open and uses only deterministic local USITC lookup, including title hints', async t => {
  const rt = fixture(t);
  const calc = t.mock.method(rt.landedCostService, 'calculate');
  const unclassified = await run(rt, { ...model, freight_usd: 5, target_margin_pct: 20, fulfillment_per_unit_usd: 8 });
  assert.equal(unclassified.economics.max_landed_unit_usd, 9.55);
  assert.equal(unclassified.economics.cn_to_us, null);
  assert.equal(calc.mock.callCount(), 0);
  assert.ok(unclassified.sources.some(s => s.kind === 'local_rules' && s.status === 'SKIPPED'));
  const noFreight = await run(rt, { ...model, hts_code: '9504400000' });
  assert.equal(noFreight.economics.freight_usd, null);
  assert.equal(noFreight.economics.cn_to_us?.max_unit_fob_usd, null);
  assert.ok(noFreight.limitations.some(s => /Freight missing/.test(s)));
  const unknown = await run(rt, { ...model, hts_code: '9999999999', freight_usd: 20 });
  assert.equal(unknown.economics.cn_to_us, null);
  assert.ok(unknown.sources.some(s => s.kind === 'local_rules' && s.status === 'UNAVAILABLE'));
  const playingCards = { ...product, title: 'Acme AC-123 playing cards' };
  const hint = await run(rt, model, { amazon_search: { organic_results: [playingCards] },
    amazon_product: { product_results: playingCards }, walmart_search: { products: [playingCards] }, google_shopping: undefined });
  assert.equal(hint.economics.cn_to_us?.basis, 'title_hint');
  assert.equal(hint.economics.cn_to_us?.hts_code, '9504.40.00.00');
  assert.ok(hint.limitations.some(s => /Title-based/.test(s)));
  assert.equal(calc.mock.callCount(), 3);
  for (const call of calc.mock.calls) {
    const req = call.arguments[0];
    assert.match(req.hts_code!, /^\d{10}$/);
    assert.equal(req.product_description, undefined);
    assert.equal(req.include_cpsc_recalls, false);
    assert.equal(req.include_trade_remedy_radar, false);
  }
});

test('R09 gracefully degrades a missing feed, invalid offer identity, unaffordable tier, mixed currency or stale FX', async t => {
  const rt = fixture(t);
  for (const bad of [undefined, { ...supplier, id: '1234567891' }, { ...supplier, min_order_quantity: 1001 },
    { ...supplier, stock: 499 }, { ...supplier, title: 'Acme AC-123 3 pack' }, { ...supplier, currency: 'JPY' },
    { ...supplier, title: 'Acme AC-124' }, { ...supplier, price_tiers: [{ min_quantity: 1000, price: 5 }] },
    { ...supplier, price_tiers: [{ min_quantity: 1, price: 8, currency: 'USD' }] },
    { ...supplier, price_tiers: [], price_min: 1, price_max: 20 }]) {
    const data = await run(rt, order, { alibaba1688_detail: bad });
    assert.equal(data.economics.supplier, null);
    assert.equal(data.economics.headroom_vs_fob_ceiling_usd, null);
    assert.ok(data.limitations.some(s => /1688 unavailable/.test(s)));
  }
  const usd = await run(rt, order, { alibaba1688_detail: { ...supplier, currency: 'USD' }, walmart_search: undefined });
  assert.equal(usd.economics.supplier?.unit_usd, 70);
  assert.ok(usd.economics.headroom_vs_fob_ceiling_usd! < 0);
  assert.equal(usd.sources.some(s => s.kind === 'public_web'), false);
  for (const value of [{ base: 'USD', quote: 'CNY', rate: 7, date: '2001-01-02' },
    { base: 'CNY', quote: 'USD', rate: 0.14, date: new Date().toISOString().slice(0, 10) }]) {
    const data = await run({ ...rt, recipePublicFetcher: async url => ({
      ok: true, status: 200, finalUrl: url, truncated: false, contentType: 'application/json', bodyText: JSON.stringify(value),
    }) }, order, {});
    assert.equal(data.economics.supplier?.unit_price, 70);
    assert.equal(data.economics.supplier?.unit_usd, null);
    assert.equal(data.economics.headroom_vs_fob_ceiling_usd, null);
    assert.ok(data.sources.some(s => s.kind === 'public_web' && s.status === 'UNAVAILABLE'));
    assert.ok(data.limitations.some(s => s.includes('CNY only')));
  }
});

test('R09 bounds search scans, evidence titles and serialized output with large multibyte rows', async t => {
  const rt = fixture(t);
  const title = product.title + ' 测试'.repeat(2500);
  const repeat = (v: unknown) => Array(1000).fill(v);
  const data = await run(rt, order, {
    amazon_search: { organic_results: repeat({ ...product, title }) },
    amazon_product: { product_results: { ...product, title } },
    walmart_search: { products: repeat({ ...walmart, title }) },
    google_shopping: { shopping_results: repeat({ ...shopping, title }) },
  });
  assert.equal(data.offers.length, 3);
  assert.ok(data.offers.every(row => row.title.length <= 90));
  const invalid = Array(32).fill({ title: 'Other SKU', price: 1 });
  await assert.rejects(run(rt, model, { walmart_search: { products: [...invalid, walmart] }, google_shopping: undefined }),
    RecipeUpstreamError);
});

test('R09 HTTP 503 and invalid evidence debit zero credits, valid partial coverage debits 20 once', async t => {
  let responses: Feeds = {};
  const rt = createAppRuntime({
    configOverrides: { ...configOverrides, auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
    recipeRunner: (id, params) => runner(responses)(id, params),
  });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'test-r09', initialCredits: 100 });
  const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  const send = async (data: Feeds) => {
    responses = data;
    rt.recipeCache.clear();
    return app.request(r09.routePath, { method: 'POST', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey,
    }, body: JSON.stringify(model) });
  };
  for (const broken of [{}, { ...feeds, amazon_product: undefined }, { ...feeds, walmart_search: undefined, google_shopping: undefined },
    { ...feeds, amazon_offers: undefined }, { ...feeds, amazon_offers: { asin: 'B000000001', offers: [{ seller_name: 'Other', price: 36 }] } },
    { ...feeds, amazon_product: { product_results: { ...product, asin: 'B123456780' } } }]) {
    const res = await send(broken);
    assert.equal(res.status, 503);
    const body = await res.json() as { error: string; charged: boolean };
    assert.equal(body.error, 'UPSTREAM_UNAVAILABLE');
    assert.equal(body.charged, false);
    assert.equal(balance(), 100);
  }
  const success = await send({ ...feeds, google_shopping: undefined });
  assert.equal(success.status, 200);
  assert.equal(success.headers.get('x-credits-charged'), '20');
  assert.equal(r09.outputSchema.parse(await success.json()).offers.length, 2);
  assert.equal(balance(), 80);
});

test('R09 chooses the cheapest matched delivered offer per channel and separates selling fees from freight', async t => {
  const rt = fixture(t);
  const data = await run(rt, model, { google_shopping: undefined, walmart_search: { products: [
    { ...walmart, shipping: 15 }, { ...walmart, product_id: '456', price: 28, shipping: 0 },
  ] } });
  assert.equal(data.offers[0]?.listing_id, '456');
  assert.equal(data.offers[0]?.unit_with_shipping_usd, 28);
  assert.equal(data.verdict, 'SPREAD_OBSERVED');
  assert.equal(data.retail_band.spread_usd, 8);
  assert.equal(data.economics.net_spread_after_shipping_usd, 8);
  assert.equal(data.economics.net_spread_after_selling_fee_usd, 2.6);
  assert.equal(data.meta.distinct_providers_succeeded, 2);
});

test('R09 signed x402 request with upstream timeout returns HTTP 503 and no settlement', async t => {
  const payTo = '0x1111111111111111111111111111111111111111';
  let verifies = 0;
  let settles = 0;
  const facilitator: FacilitatorClient = {
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
        extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
    },
    async verify() {
      verifies++;
      return { isValid: true, payer: '0x2222222222222222222222222222222222222222' };
    },
    async settle() {
      settles++;
      return { success: true, network: 'eip155:8453', transaction: '0xabc' };
    },
  };
  const rt = createAppRuntime({ configOverrides: { ...configOverrides,
    x402: { ...loadConfig().x402, enabled: true, payTo, network: 'eip155:8453', facilitatorUrl: 'https://facilitator.test' } },
    recipeRunner: runner({ ...feeds, amazon_product: undefined }),
  });
  t.after(() => rt.close());
  const app = createHttpApp(rt, { x402FacilitatorClient: facilitator, x402SyncOnStart: true });
  const send = (signature?: string) => app.request(r09.routePath, { method: 'POST', body: JSON.stringify(model),
    headers: { 'Content-Type': 'application/json', ...(signature && { 'PAYMENT-SIGNATURE': signature }) } });
  const quote = await send();
  assert.equal(quote.status, 402);
  const required = quote.headers.get('payment-required')!;
  assert.ok(required && Buffer.byteLength(required) < 15.5 * 1024);
  const { resource, accepts, extensions } = JSON.parse(Buffer.from(required, 'base64').toString());
  assert.equal(accepts[0].amount, '200000');
  assert.equal(validateDiscoveryExtension(extensions.bazaar).valid, true);
  const body = extensions.bazaar.schema.properties.input.properties.body;
  const validate = new AjvJsonSchemaValidator().getValidator(body);
  assert.equal(validate({ ...r09.inputExample, freight_usd: 19.99 }).valid, true);
  const signed = Buffer.from(JSON.stringify({ x402Version: 2, resource, accepted: accepts[0], payload: {} })).toString('base64');
  const result = await send(signed);
  assert.equal(result.status, 503);
  assert.equal((await result.json() as { charged: boolean }).charged, false);
  assert.equal(verifies, 1);
  assert.equal(settles, 0);
  assert.equal(result.headers.has('payment-response'), false);
});
