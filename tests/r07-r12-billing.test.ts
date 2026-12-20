import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createMonidRecipeRunner, recipeSourcePolicy, type RecipeMonidGateway } from '../src/core/monid-recipes.js';
import { r07 } from '../src/recipes/r07-saas-renewal-churn-intel.js';
import { r12 } from '../src/recipes/r12-hiring-funding-velocity.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';
const configOverrides = { ledgerDbPath: ':memory:', htsDbPath: ':memory:' };
const input = { domain: 'acme.test' };
const proof: Record<string, unknown> = {
  '/linkedin/company': { name: 'Acme', website: 'https://acme.test', employee_count: 25 },
  '/linkedin/jobs': { jobs: [{ company: 'Acme', job_id: '123', title: 'Buyer' }] },
  '/g2/profile': { slug: 'acme', name: 'Acme', rating: 4.5, rating_scale: 5, review_count: 60 },
  '/reddit.search': { data: { posts: [{ id: 'demo', title: 'Review of acme.test', createdUtc: Math.floor(Date.now() / 1000) - 100 }] } },
  '/similarweb.overview': { data: { domain: input.domain, monthlyVisits: 10000 } },
};
async function careers(url: string) {
  const bodyText = url === 'https://acme.test/careers' ? '<a href="https://jobs.ashbyhq.com/acme">Careers</a>' :
    url === 'https://api.ashbyhq.com/posting-api/job-board/acme' ? JSON.stringify({ jobs: [{ id: 'ats-1', title: 'Buyer' }] }) : null;
  if (!bodyText) throw Error('offline');
  return { ok: true, status: 200, finalUrl: url, contentType: 'text/plain', truncated: false, bodyText };
}

// Synthetic responses, actual gateway input construction. Field names and
// request placements checked using read-only monid inspect on 2026-12-20.
for (const recipe of [r07, r12]) {
  const renewal = recipe === r07;
  test(recipe.id + ' sends only inspect-declared fields with fixed per-source route and cost ceilings', async t => {
    const calls: Parameters<RecipeMonidGateway['runMonidRest']>[0][] = [];
    const gateway: RecipeMonidGateway = {
      createCircuitBreaker() { return {}; },
      createBudgetGuard(usd) { return { usd }; },
      async runMonidRest(spec) {
        calls.push(spec);
        const cost = spec.estimatedCostUsd;
        return { ok: true, status: 'COMPLETED', output: proof[spec.endpoint], totalCostUsd: cost,
          raw: { cost: { currency: 'USD', value: cost } },
          attempts: [{ status: 'COMPLETED', unresolved: false, runId: 'offline', provider: spec.provider,
            endpoint: spec.endpoint, costUsd: cost, budgetChargedUsd: cost }] };
      },
    };
    const policy = recipeSourcePolicy({ RECIPE_MONID_GATEWAY_PATH: '/offline/mock.mjs', RECIPE_MONID_API_KEY: 'offline',
      RECIPE_MONID_SOURCES: 'all', RECIPE_MONID_DAILY_USD: '1' });
    const rt = createAppRuntime({ configOverrides,
      recipeRunner: createMonidRecipeRunner({ gateway, apiKey: 'offline', dailyUsd: null, allowed: policy.enabled }),
      recipePublicFetcher: careers });
    t.after(() => rt.close());
    const first = await recipe.execute(rt, input);
    const second = await recipe.execute(rt, input);
    assert.equal(recipe.mcpName, recipe.slug.replaceAll('-', '_'));
    assert.equal(recipe.priceUsd, renewal ? 0.25 : 0.20);
    assert.equal(recipe.upstreamCostCapUsd, renewal ? 0.015 : 0.005);
    assert.ok(recipe.upstreamCostCapUsd <= recipe.priceUsd / 4);
    assert.equal(first.upstreamCostUsd, renewal ? 0.002799 : 0.0003);
    assert.equal(first.responseBytes, Buffer.byteLength(JSON.stringify(first.output)));
    assert.ok(first.responseBytes <= recipe.maxPayloadBytes && second.responseBytes <= recipe.maxPayloadBytes);
    assert.equal(second.upstreamCostUsd, 0);
    assert.equal(recipe.outputSchema.parse(second.output).meta.cache_hits, renewal ? 5 : 2);
    assert.equal(calls.length, renewal ? 5 : 2);
    assert.ok(calls.reduce((total, c) => total + c.maxCost, 0) <= recipe.upstreamCostCapUsd);
    assert.deepEqual(Object.fromEntries(calls.map(c => [c.provider + ':' + c.endpoint, [c.input, c.maxCost]])), {
      'litescrape:/linkedin/company': [{ queryParams: { company: 'acme' } }, 0.0002],
      'litescrape:/linkedin/jobs': [{ queryParams: { q: 'acme', page: 1 } }, 0.0002],
      ...(renewal && {
        'everyinfra:/g2/profile': [{ body: { url: 'acme' } }, 0.0016],
        'anyapi:/similarweb.overview': [{ body: { domain: 'acme.test', route: 'albatross', max_cost_usd: 0.001 } }, 0.001],
        'anyapi:/reddit.search': [{ body: { query: '"acme.test"', sort: 'relevance', timeframe: 'month',
          route: 'backchannel', max_cost_usd: 0.0004 } }, 0.0004],
      }),
    });
  });

  test(recipe.id + ' refuses private addresses, arbitrary URLs and source overrides at validation', () => {
    for (const domain of ['127.0.0.1', '127.1', 'foo.local', 'host.internal', 'user@vendor.com',
      'https://example.com', 'example.com:1234', 'example.com/path', '169.254.169.254', '[::1]'])
      assert.equal(recipe.inputSchema.safeParse({ domain }).success, false, domain);
    assert.equal(recipe.inputSchema.safeParse({ ...input, route: 'unlimited' }).success, false);
    assert.equal(recipe.inputSchema.safeParse({ ...input, [renewal ? 'g2_slug' : 'linkedin_slug']: '../secret' }).success, false);
    assert.ok(recipe.inputSchema.safeParse(recipe.inputExample).success);
  });

  test(recipe.id + ' prepaid and x402 timeout or over-cap failures return 503 without debit or settlement', async t => {
    let settles = 0, checks = 0, fault: 'timeout' | 'cost' | 'ok' = 'timeout';
    const payTo = '0x1111111111111111111111111111111111111111';
    const facilitator: FacilitatorClient = {
      async getSupported() { return { kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
        extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } }; },
      async verify() { checks++; return { isValid: true, payer: '0x2222222222222222222222222222222222222222' }; },
      async settle() { settles++; throw Error('Unexpected settlement'); },
    };
    const rt = createAppRuntime({
      configOverrides: { ...configOverrides, auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
        x402: { ...loadConfig().x402, enabled: true, network: 'eip155:8453', payTo, facilitatorUrl: 'https://facilitator.test' } },
      recipePublicFetcher: careers,
      recipeRunner: async id => {
        if (fault === 'timeout') throw Error('upstream timeout');
        const endpoint = ({ linkedin_company: '/linkedin/company', linkedin_jobs: '/linkedin/jobs', g2_profile: '/g2/profile' } as
          Record<string, string>)[id];
        if (!endpoint) throw Error('optional source offline');
        return { ingredientId: id, provider: id === 'g2_profile' ? 'everyinfra' : 'litescrape', endpoint,
          fetchedAt: new Date().toISOString(), cached: false, usd: fault === 'cost' ? 1 : 0, value: proof[endpoint] };
      },
    });
    t.after(() => rt.close());
    const app = createHttpApp(rt, { x402FacilitatorClient: facilitator, x402SyncOnStart: true });
    const { rawKey } = rt.creditLedger.createAccount({ label: 'synthetic', initialCredits: 100 });
    const request = (headers: Record<string, string>) => app.request(recipe.routePath, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(input) });
    const auth = { Authorization: 'Bearer ' + rawKey };
    const quote = await request({});
    assert.equal(quote.status, 402);
    const header = quote.headers.get('payment-required');
    assert.ok(header && Buffer.byteLength(header) < 15.5 * 1024);
    const { accepts, resource } = JSON.parse(Buffer.from(header, 'base64').toString());
    assert.equal(accepts[0].amount, String(recipe.priceUsd * 1e6));
    const sig = Buffer.from(JSON.stringify({ x402Version: 2, accepted: accepts[0], resource, payload: {} })).toString('base64');
    for (const mode of ['timeout', 'cost'] as const) {
      fault = mode;
      for (const headers of [auth, { 'PAYMENT-SIGNATURE': sig }]) {
        const response = await request(headers);
        const reply = await response.json() as Record<string, unknown>;
        assert.equal(response.status, 503, JSON.stringify(reply));
        assert.equal(reply.charged, false);
        assert.equal(reply.error, 'UPSTREAM_UNAVAILABLE');
      }
    }
    assert.equal(checks, 2);
    assert.equal(settles, 0);
    assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 100);
    fault = 'ok';
    const success = await request(auth);
    assert.equal(success.status, 200, await success.text());
    assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 100 - recipe.creditsPerCall);
  });
}
