import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { loadConfig } from '../src/config.js';
import { createMonidRecipeRunner, recipeSourcePolicy, type RecipeMonidGateway } from '../src/core/monid-recipes.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { r08 } from '../src/recipes/r08-sec-insider-filings-audit.js';
import { r11 } from '../src/recipes/r11-patent-prior-art-landscape.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';
const today = new Date().toISOString().slice(0, 10);
const fetcher: NonNullable<AppRuntime['recipePublicFetcher']> = async url => {
  if (url.startsWith('https://api.crossref.org/works?')) return { ok: true, status: 200, finalUrl: url,
    contentType: 'application/json', truncated: false, bodyText: JSON.stringify({ message: {
      items: [{ DOI: '10.1234/charging', title: ['Wireless charging study'] }] } }) };
  if (!url.startsWith('https://data.sec.gov/')) throw Error('offline');
  return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', truncated: false,
    bodyText: JSON.stringify({ cik: '0000320193', name: 'Example', tickers: ['AAPL'],
      filings: { recent: { form: ['4'], accessionNumber: ['0001140361-26-048649'], filingDate: [today],
        primaryDocument: ['xslF345X06/form4.xml'] } } }) };
};
const cases = [
  { recipe: r08, payload: { cik: '0000320193' }, price: 25, cap: 0.02 },
  { recipe: r11, payload: { query: 'wireless charging', country: 'US' }, price: 20, cap: 0.01 },
] as const;

// Synthetic responses and a local gateway. Assert the final wire requests outside
// the optional ingredient wrappers so a failed assertion cannot look like a gap.
function gatewayFixture(costOverride?: number) {
  const calls: Parameters<RecipeMonidGateway['runMonidRest']>[0][] = [];
  const gateway: RecipeMonidGateway = {
    createBudgetGuard: () => ({}), createCircuitBreaker: () => ({}),
    async runMonidRest(spec) {
      calls.push(spec);
      const { provider, endpoint } = spec;
      const usd = costOverride ?? spec.estimatedCostUsd;
      const output = endpoint === '/get_company_insider_trading'
        ? [{ transaction_date: today + ' Purchase', insider: 'Officer A', total: '$100.00',
            filing_url: 'https://www.sec.gov/Archives/edgar/data/320193/000114036126048649/form4.xml' }]
        : endpoint === '/google/patents'
          ? { patents: [{ publication_number: 'US11303135B2', title: 'Wireless charging' }] }
          : endpoint === '/google.patents' ? { data: { query: 'wireless charging', results: [] } }
          : { data: { posts: [] } };
      return { ok: true, status: 'COMPLETED', totalCostUsd: usd, output,
        raw: { cost: { currency: 'USD', value: usd } },
        attempts: [{ status: 'COMPLETED', unresolved: false, runId: 'fixture', provider, endpoint,
          costUsd: usd, budgetChargedUsd: usd }] } as Awaited<ReturnType<RecipeMonidGateway['runMonidRest']>>;
    },
  };
  const { enabled } = recipeSourcePolicy({ RECIPE_MONID_GATEWAY_PATH: '/test/gateway.mjs', RECIPE_MONID_API_KEY: 'fixture',
    RECIPE_MONID_DAILY_USD: 'unlimited', RECIPE_MONID_SOURCES: 'all' });
  const runner = createMonidRecipeRunner({ gateway, apiKey: 'fixture', dailyUsd: null, allowed: enabled });
  return { calls, runner };
}

test('R08 and R11 use inspected query/body shapes, locked routes, per-call caps and exact success charges', async t => {
  const { calls, runner } = gatewayFixture();
  const rt = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
    recipePublicFetcher: fetcher, recipeRunner: runner });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'synthetic billing', initialCredits: 100 });
  for (const { recipe, payload, price, cap } of cases) {
    assert.equal(recipe.creditsPerCall, price);
    assert.equal(recipe.upstreamCostCapUsd, cap);
    assert.ok(cap <= recipe.priceUsd * 0.25);
    const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
    const start = balance();
    const response = await app.request(recipe.routePath, { method: 'POST', body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey } });
    assert.equal(response.status, 200);
    assert.equal(start - balance(), price);
    const result = recipe.outputSchema.parse(await response.json());
    assert.ok(result.meta.upstream_cost_usd <= cap);
    assert.equal(result.meta.upstream_cost_usd, recipe.id === 'R08' ? 0.0103 : 0.00114);
  }
  assert.deepEqual(calls.map(c => [c.provider, c.endpoint, c.input, c.estimatedCostUsd]), [
    ['secform4', '/get_company_insider_trading', { queryParams: { cik: '320193' } }, 0.01],
    ['anyapi', '/reddit.search', { body: { query: '"AAPL"', sort: 'relevance', timeframe: 'year',
      route: 'backchannel', max_cost_usd: 0.0004 } }, 0.0003],
    ['litescrape', '/google/patents', { queryParams: { q: 'wireless charging', country: 'US', limit: 10, timeout: 15 } }, 0.00015],
    ['anyapi', '/google.patents', { body: { query: 'wireless charging', route: 'serper', max_cost_usd: 0.001 } }, 0.00099],
  ]);
  assert.ok(calls[0]!.maxCost + calls[1]!.maxCost <= r08.upstreamCostCapUsd);
  assert.ok(calls[2]!.maxCost + calls[3]!.maxCost <= r11.upstreamCostCapUsd);
});

test('R08 and R11 return 503 without debiting credits or settling x402 when a required feed times out or exceeds cap', async t => {
  let settled = 0, verified = 0, attempts = 0;
  const facilitator: FacilitatorClient = {
    async getSupported() { return { kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
      extensions: ['bazaar'], signers: { 'eip155:*': ['0x1111111111111111111111111111111111111111'] } }; },
    async verify() { verified++; return { isValid: true, payer: '0x2222222222222222222222222222222222222222' }; },
    async settle() { settled++; throw Error('must never settle a failed recipe'); },
  };
  const defaults = loadConfig();
  let over: ReturnType<typeof gatewayFixture> | undefined;
  const rt = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true },
      x402: { ...defaults.x402, enabled: true, network: 'eip155:8453', payTo: '0x1111111111111111111111111111111111111111',
        facilitatorUrl: 'https://facilitator.test' } },
    recipePublicFetcher: fetcher,
    recipeRunner: async (id, input) => {
      if (over) return over.runner(id, input);
      attempts++;
      throw new Error('fixture timeout');
    },
  });
  t.after(() => rt.close());
  const app = createHttpApp(rt, { x402FacilitatorClient: facilitator, x402SyncOnStart: true });
  const { rawKey } = rt.creditLedger.createAccount({ label: 'synthetic billing', initialCredits: 100 });
  for (const { recipe, payload } of cases) {
    const request = (headers: Record<string, string>) => app.request(recipe.routePath, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json', ...headers },
    });
    const quote = await request({});
    assert.equal(quote.status, 402);
    const payment = JSON.parse(Buffer.from(quote.headers.get('payment-required')!, 'base64').toString());
    assert.equal(payment.accepts[0].amount, String(recipe.priceUsd * 1e6));
    const signature = Buffer.from(JSON.stringify({ x402Version: 2, resource: payment.resource,
      accepted: payment.accepts[0], payload: {} })).toString('base64');
    for (const fault of ['timeout', 'over-cap']) {
      for (const headers of [{ Authorization: 'Bearer ' + rawKey }, { 'PAYMENT-SIGNATURE': signature }] as Record<string, string>[]) {
        over = fault === 'over-cap' ? gatewayFixture(0.03) : undefined;
        const response = await request(headers);
        assert.equal(response.status, 503);
        assert.equal((await response.json() as { charged: boolean }).charged, false);
        assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 100);
        if (over) assert.equal(over.calls.length, 2);
      }
    }
  }
  assert.equal(attempts, 8);
  assert.equal(verified, 4);
  assert.equal(settled, 0);
});
