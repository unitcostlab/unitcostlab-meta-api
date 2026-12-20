import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPE_INGREDIENTS, type RecipeIngredientId } from '../src/core/monid-recipes.js';
import { RECIPES, r02CompanyLiveDueDiligence, r04GeoAiSearchVisibility, r05CollectibleLiveMarketBid } from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';
type Sources = Partial<Record<RecipeIngredientId, unknown>>;

// Exercise the credit boundary as well as each decision. No external calls.
function fixture(t: TestContext, recipeId: string) {
  const recipe = RECIPES.find(r => r.id === recipeId)!;
  let sources: Sources = {};
  const rt = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
    },
    recipePublicFetcher: async () => { throw Error('offline'); },
    recipeRunner: async id => {
      if (!Object.hasOwn(sources, id)) throw Error('offline');
      const spec = RECIPE_INGREDIENTS[id];
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
        cached: false, fetchedAt: new Date().toISOString(), value: sources[id] };
    },
  });
  t.mock.method(rt.entityDomainConsistencyService, 'check', async () => { throw Error('offline'); });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'synthetic evidence', initialCredits: 500 });
  const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  return async (input: object, responses: Sources, status = 503) => {
    sources = responses;
    rt.recipeCache.clear();
    const before = balance();
    const response = await app.request(recipe.routePath, {
      method: 'POST', headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const reply = await response.json() as Record<string, unknown>;
    assert.equal(response.status, status);
    assert.equal(before - balance(), status === 200 ? recipe.creditsPerCall : 0);
    if (status === 503) {
      assert.equal(reply.charged, false);
      assert.equal(reply.error, 'UPSTREAM_UNAVAILABLE');
      assert.equal(reply.verdict, undefined);
    }
    return reply;
  };
}

test('R01 refuses a different ASIN, ambiguous prices and unconverted local currency', async t => {
  const send = fixture(t, 'R01');
  const listing = { asin: 'B000111111', title: 'Insulated travel mug', price: 29.99 };
  const offers = { offers: [{ price: 29.99, seller_name: 'Example' }] };
  const input = { asin: listing.asin };
  await send({ asin: 'B000222222' }, { amazon_product: listing, amazon_offers: offers });
  for (const variant of [{ currency: 'JPY', price: 2999 }, { price: { currency: 'JPY', amount: 2999 } },
    { price: 'CAD $89.99' }, { price: '10.00–29.99' }, { price: -10 }, { price: '-$10' }]) {
    await send(input, { amazon_product: { ...listing, ...variant }, amazon_offers: offers });
  }
  await send({ ...input, amazon_domain: 'amazon.co.jp' }, { amazon_product: listing, amazon_offers: offers });
  await send(input, { amazon_product: listing, amazon_offers: { ...offers, asin: 'B000222222' } });
  await send(input, { amazon_product: listing });
});

test('R02 cannot pass or charge for an unrelated company profile or a lone job hit', async t => {
  const send = fixture(t, 'R02');
  const query = { company_name: 'Example Industries Ltd' };
  await send(query, { linkedin_company: { name: 'Unrelated LLC', employee_count: 20 } });
  await send(query, { linkedin_jobs: { total: 2 } });
  const result = r02CompanyLiveDueDiligence.outputSchema.parse(await send(query, {
    linkedin_company: { name: 'EXAMPLE Industries, Ltd.', employee_count: 35 },
  }, 200));
  assert.equal(result.verdict, 'VERIFY_CONFLICTS');
  assert.equal(result.entity_profile.employee_count, 35);
});

test('R03 incomplete or empty ad results are not evidence of low spend', async t => {
  const send = fixture(t, 'R03');
  const query = { brand_or_domain: 'brand.example', verify_landing_pages: false };
  await send(query, { facebook_ads: { ads: [] } });
  await send(query, { facebook_ads: { ads: [{ title: 'Expired', is_active: false }] }, google_ads_company: { ads: [] } });
  await send(query, { facebook_ads: { message: 'Missing page' }, google_ads_company: {} });
});

test('R04 unavailable AI evidence and unlinked mentions are not citation measurements', async t => {
  const send = fixture(t, 'R04');
  const query = { brand_domain: 'acme.example', queries: ['best issue tracker'], check_site_crawler_access: false };
  const organic = { google_search: { organic_results: [{ position: 1, link: 'https://acme.example/' }] } };
  await send(query, organic);
  await send(query, { ...organic, google_ai_overview: {}, chatgpt_ask: {} });
  const result = r04GeoAiSearchVisibility.outputSchema.parse(await send(query, {
    ...organic, google_ai_overview: { text: 'Acme offers issue tracking.' },
    chatgpt_ask: { answer: 'Consider competing tools.' },
  }, 200));
  assert.equal(result.query_matrix[0]!.google_ai_overview_present, true);
  assert.equal(result.query_matrix[0]!.google_ai_overview_cited, false);
  assert.notEqual(result.verdict, 'SEO_ONLY_AI_BLIND');
});

test('R05 filters mismatched items and duplicate sales before making a bid', async t => {
  const send = fixture(t, 'R05');
  const query = { item_query: '1999 Red Dragon', grade: 'PSA 8', asking_price_usd: 50 };
  const item = { title: '1999 Red Dragon PSA 8', price: 640, currency: 'USD', sold_date: '2026-10-01', item_id: 'abc' };
  const other = [1, 2, 3].map(i => ({ ...item, item_id: 'other' + i, title: '1999 Green Fox PSA 8' }));
  const sources = (items: unknown[]) => ({ ebay_accepted_offers: { items }, ebay_search: { items: other } });
  await send(query, sources(other));
  await send(query, sources([item, item, item]));
  const thin = r05CollectibleLiveMarketBid.outputSchema.parse(await send(query, sources([item]), 200));
  assert.equal(thin.verdict, 'HOLD_THIN_COMPS');
  assert.equal(thin.bid_decision.max_safe_buy_usd, null);
  assert.equal(thin.active_market.clean_listings_count, 0);
  const correct = [1, 2, 3].map(i => ({ ...item, item_id: 'good' + i, price: 100 * i }));
  const ready = r05CollectibleLiveMarketBid.outputSchema.parse(
    await send(query, sources([...other, ...correct, correct[0], correct[0]]), 200));
  assert.equal(ready.sold_comps.clean_comps_count, 3);
  assert.equal(ready.sold_comps.median_p50_usd, 200);
  assert.equal(ready.active_market.active_median_usd, null);
});
