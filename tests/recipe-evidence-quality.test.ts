import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPE_INGREDIENTS, type RecipeIngredientId } from '../src/core/monid-recipes.js';
import {
  RECIPES,
  r01AmazonAsinProfitCompliance,
  r02CompanyLiveDueDiligence,
  r04GeoAiSearchVisibility,
  r05CollectibleLiveMarketBid,
  r08,
  r09,
  r13,
  r14,
  r17,
  r21,
  r24,
  r38,
  r46,
  r49,
} from '../src/recipes/index.js';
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
      rateLimit: { windowMs: 60_000, maxHits: 1_000, maxBuckets: 1_000 },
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
  const profile = { name: 'EXAMPLE Industries, Ltd.', employee_count: 35 };
  await send(query, { linkedin_company: profile });
  const result = r02CompanyLiveDueDiligence.outputSchema.parse(await send({ ...query, domain: 'example.test' }, {
    linkedin_company: { ...profile, website: 'https://example.test' },
    similarweb_overview: { domain: 'example.test', monthlyVisits: 55 },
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
  await send(query, sources([item]));
  const live = (items: unknown[]) => ({ ...sources(items), ebay_search: { items: [...other,
    { title: item.title, price: 700, currency: 'USD', item_id: 'active-1' }] } });
  const thin = r05CollectibleLiveMarketBid.outputSchema.parse(await send(query, live([item]), 200));
  assert.equal(thin.verdict, 'HOLD_THIN_COMPS');
  assert.equal(thin.bid_decision.max_safe_buy_usd, null);
  assert.equal(thin.active_market.clean_listings_count, 1);
  const correct = [1, 2, 3].map(i => ({ ...item, item_id: 'good' + i, price: 100 * i }));
  const ready = r05CollectibleLiveMarketBid.outputSchema.parse(
    await send(query, live([...other, ...correct, correct[0], correct[0]]), 200));
  assert.equal(ready.sold_comps.clean_comps_count, 3);
  assert.equal(ready.sold_comps.median_p50_usd, 200);
  assert.equal(ready.active_market.active_median_usd, 700);
});

test('all 50 recipes fail closed with HTTP 503 and 0 credits on {}, wrapper shells and error shells', async t => {
  assert.equal(RECIPES.length, 50);
  let shellPayload: unknown = {};
  const rt = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
      rateLimit: { windowMs: 60_000, maxHits: 1_000, maxBuckets: 1_000 },
    },
    recipePublicFetcher: async () => { throw Error('offline'); },
    recipeRunner: async id => {
      const spec = RECIPE_INGREDIENTS[id];
      return {
        ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
        cached: false, fetchedAt: new Date().toISOString(), value: shellPayload,
      };
    },
  });
  t.mock.method(rt.entityDomainConsistencyService, 'check', async () => { throw Error('offline'); });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'red-team-50', initialCredits: 100_000 });
  const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;

  const shells: Array<{ name: string; payload: unknown }> = [
    { name: 'empty-object', payload: {} },
    { name: 'unrelated-object', payload: { unrelated_field: 'unrelated' } },
    { name: 'unscoped-rating', payload: { rating: 4.5 } },
    { name: 'unscoped-price', payload: { price: 100 } },
    { name: 'generic-list-price', payload: { data: [{ id: 1, price: 49, brand: 'Hello', title: 'Unrelated' }] } },
    { name: 'same-boilerplate', payload: { text: 'Unknown response' } },
    { name: 'unscoped-zero', payload: { total: 0 } },
    { name: 'foreign-list', payload: { items: [{ id: 'other', name: 'other', title: 'unrelated' }] } },
    { name: 'input-echo', payload: { input: { price: 42, rating: 4.5 }, ok: true } },
    { name: 'nested-error', payload: { data: { error: 'invalid', price: 42, rating: 4.5 } } },
    { name: 'success-wrapper-shell', payload: { status: 'success', ok: true, data: {}, meta: { request_id: 'shell' } } },
    { name: 'empty-data-array-shell', payload: { status: 'ok', data: [] } },
    { name: 'error-shell', payload: { error: 'upstream rate limit', message: 'try again', code: 429 } },
  ];

  for (const shell of shells) {
    shellPayload = shell.payload;
    for (const recipe of RECIPES) {
      rt.recipeCache.clear();
      const before = balance();
      const res = await app.request(recipe.routePath, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(recipe.inputExample),
      });
      const body = await res.json() as Record<string, unknown>;
      assert.equal(res.status, 503, `${recipe.id} leaked on ${shell.name}: status=${res.status}`);
      assert.equal(before - balance(), 0, `${recipe.id} debited credits on ${shell.name}`);
      assert.equal(body.charged, false, `${recipe.id} charged !== false on ${shell.name}`);
      assert.equal(body.error, 'UPSTREAM_UNAVAILABLE', `${recipe.id} unexpected error on ${shell.name}`);
      assert.equal(body.verdict, undefined, `${recipe.id} emitted verdict on ${shell.name}`);
    }
  }
});

test('R02 and R38 enforce 4-role payee/manufacturer conflict veto and unlinked customs guards', async t => {
  // R02: healthy supplier + mismatched declared_payee_name cannot PASS_LOW_RISK; escalates with young domain
  const rt = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
      rateLimit: { windowMs: 60_000, maxHits: 1_000, maxBuckets: 1_000 },
    },
    recipePublicFetcher: async () => { throw Error('offline'); },
    recipeRunner: async id => {
      const spec = RECIPE_INGREDIENTS[id];
      const map: Sources = {
        linkedin_company: { name: 'Precision Optics Shenzhen Ltd', website: 'https://precisionoptics.example', employee_count: 180 },
        similarweb_overview: { visits: 45_000, global_rank: 120_000 },
        tendata_row_count: { total: 42 },
      };
      if (!Object.hasOwn(map, id)) throw Error('offline');
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd, cached: false, fetchedAt: new Date().toISOString(), value: map[id] };
    },
  });
  let domainAgeDays = 1800;
  t.mock.method(rt.entityDomainConsistencyService, 'check', async () => ({
    output: {
      domain_evidence: {
        domain_age_days: domainAgeDays,
        has_mx: true,
        has_spf: true,
        has_dmarc: true,
      },
      sanctions_check: {
        matched_lists: [],
      },
    },
  }) as never);
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'r02-4role', initialCredits: 500 });

  const res1 = await app.request('/v1/recipes/company-live-due-diligence', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      company_name: 'Precision Optics Shenzhen Ltd',
      domain: 'precisionoptics.example',
      declared_payee_name: 'Harborview Logistics Partners LLC',
    }),
  });
  assert.equal(res1.status, 200);
  const d1 = r02CompanyLiveDueDiligence.outputSchema.parse(await res1.json());
  assert.equal(d1.infrastructure_and_sanctions.sanctions_hit, false);
  assert.equal(d1.counterparty_roles?.payee_matches_contracting, false);
  assert.equal(d1.counterparty_roles?.conflict_veto, true);
  assert.notEqual(d1.verdict, 'PASS_LOW_RISK');
  assert.equal(d1.verdict, 'VERIFY_CONFLICTS');

  domainAgeDays = 35;
  rt.recipeCache.clear();
  const res2 = await app.request('/v1/recipes/company-live-due-diligence', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      company_name: 'Precision Optics Shenzhen Ltd',
      domain: 'precisionoptics.example',
      declared_payee_name: 'Harborview Logistics Partners LLC',
    }),
  });
  assert.equal(res2.status, 200);
  const d2 = r02CompanyLiveDueDiligence.outputSchema.parse(await res2.json());
  assert.equal(d2.verdict, 'HIGH_RISK_HOLD');

  // R38: unlinked customs rows cannot certify VERIFIED_EXPORT_FACTORY; trading company cannot bypass via LinkedIn headcount
  const sendR38 = fixture(t, 'R38');
  const unlinked = r38.outputSchema.parse(await sendR38(
    { supplier_name: 'Shenzhen GaN Manufacturing Factory Co., Ltd.', product_keyword_cn: '氮化镓充电器' },
    {
      tendata_company_list: { results: [{ company_name: 'Other Exporter Ltd' }] },
      tendata_row_count: { total: 14 },
      alibaba1688_search: { results: [{ price_cny: 42 }, { price_cny: 45 }] },
      linkedin_company: { name: 'Shenzhen GaN Manufacturing Factory Co., Ltd.', employee_count: 160 },
    },
    200,
  ));
  assert.equal(unlinked.counterparty_roles?.exporter_entity_matched, false);
  assert.ok(unlinked.counterparty_roles?.unresolved_links.includes('export_count_unlinked_to_verified_entity'));
  assert.notEqual(unlinked.verdict, 'VERIFIED_EXPORT_FACTORY');

  const trader = r38.outputSchema.parse(await sendR38(
    { supplier_name: 'Shenzhen Apex Import Export Trading Co., Ltd.', product_keyword_cn: '氮化镓充电器' },
    {
      tendata_company_list: { results: [{ company_name: 'Shenzhen Apex Import Export Trading Co., Ltd.' }] },
      tendata_row_count: { total: 40 },
      alibaba1688_search: { results: [{ price_cny: 42 }] },
      linkedin_company: { name: 'Shenzhen Apex Import Export Trading Co., Ltd.', employee_count: 180 },
    },
    200,
  ));
  assert.equal(trader.verdict, 'LIKELY_TRADING_MIDDLEMAN');

  const payeeConflict = r38.outputSchema.parse(await sendR38(
    {
      supplier_name: 'Shenzhen GaN Manufacturing Factory Co., Ltd.',
      product_keyword_cn: '氮化镓充电器',
      declared_payee_name: 'Hong Kong Shell Holdings Limited',
    },
    {
      tendata_company_list: { results: [{ company_name: 'Shenzhen GaN Manufacturing Factory Co., Ltd.' }] },
      tendata_row_count: { total: 28 },
      alibaba1688_search: { results: [{ price_cny: 42 }] },
      linkedin_company: { name: 'Shenzhen GaN Manufacturing Factory Co., Ltd.', employee_count: 160 },
    },
    200,
  ));
  assert.equal(payeeConflict.counterparty_roles?.conflict_veto, true);
  assert.notEqual(payeeConflict.verdict, 'VERIFIED_EXPORT_FACTORY');
});

test('R04 parses RFC 9309 robots.txt groups identically with or without blank lines', async t => {
  let robotsBody = '';
  const rt = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
      rateLimit: { windowMs: 60_000, maxHits: 1_000, maxBuckets: 1_000 },
    },
    recipePublicFetcher: async url => {
      if (url.endsWith('/robots.txt')) {
        return { ok: true, status: 200, finalUrl: url, contentType: 'text/plain', bodyText: robotsBody, truncated: false };
      }
      return { ok: false, status: 404, finalUrl: url, contentType: 'text/plain', bodyText: '', truncated: false };
    },
    recipeRunner: async id => {
      const spec = RECIPE_INGREDIENTS[id];
      const map: Sources = {
        google_search: { organic_results: [{ position: 1, link: 'https://acme.example/' }] },
        google_ai_overview: { text: 'Acme offers issue tracking.', sources: [{ link: 'https://acme.example/' }] },
        chatgpt_ask: { answer: 'Acme is cited at https://acme.example/.' },
      };
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd, cached: false, fetchedAt: new Date().toISOString(), value: map[id] };
    },
  });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'r04-robots', initialCredits: 500 });

  const runRobots = async (body: string) => {
    robotsBody = body;
    rt.recipeCache.clear();
    const res = await app.request('/v1/recipes/geo-ai-search-visibility', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand_domain: 'acme.example', queries: ['best issue tracker'], check_site_crawler_access: true }),
    });
    assert.equal(res.status, 200);
    return r04GeoAiSearchVisibility.outputSchema.parse(await res.json());
  };

  const withBlank = await runRobots('User-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nAllow: /\n');
  const withoutBlank = await runRobots('User-agent: GPTBot\nDisallow: /\nUser-agent: ClaudeBot\nAllow: /\n');
  assert.deepEqual(withBlank.crawler_readiness.blocked_ai_crawlers, withoutBlank.crawler_readiness.blocked_ai_crawlers);
  assert.ok(withoutBlank.crawler_readiness.blocked_ai_crawlers.includes('GPTBot'));
  assert.ok(!withoutBlank.crawler_readiness.blocked_ai_crawlers.includes('ClaudeBot'));
});

test('R06 rejects DataForSEO fallback reviews belonging to a different app_id', async t => {
  const send = fixture(t, 'R06');
  await send(
    { app_id: '123456789', country: 'us' },
    {
      dataforseo_app_store_reviews: {
        tasks: [{
          status_code: 20000,
          data: { app_id: '999999999', country: 'us' },
          result: [{
            app_id: '999999999',
            items: [
              { id: 'r1', rating: { value: 1 }, review_text: 'App crashes constantly after update!' },
              { id: 'r2', rating: { value: 1 }, review_text: 'Freezes and crashes on launch!' },
              { id: 'r3', rating: { value: 1 }, review_text: 'Crash every time I open billing!' },
            ],
          }],
        }],
      },
    },
    503,
  );
});

test('R08, R14 and R24 enforce as_of_date cutoffs and anti-hallucination divergence/resonance guards', async t => {
  // R08: point-in-time cutoff + verified_net_usd vs unlinked_trades_count
  const tickersJson = JSON.stringify({ '0': { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' } });
  const submissionsJson = JSON.stringify({
    cik: '0000320193',
    name: 'Apple Inc.',
    tickers: ['AAPL'],
    filings: {
      recent: {
        form: ['4', '8-K', '4'],
        filingDate: ['2026-08-10', '2026-08-12', '2026-08-25'],
        acceptanceDateTime: ['2026-08-10T16:00:00Z', '2026-08-12T16:00:00Z', '2026-08-25T16:00:00Z'],
        accessionNumber: ['0000320193-26-000010', '0000320193-26-000011', '0000320193-26-000012'],
        primaryDocument: ['form4a.xml', 'form8k.htm', 'form4b.xml'],
      },
    },
  });
  const rtR08 = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
    },
    recipePublicFetcher: async url => {
      const bodyText = url.includes('company_tickers.json') ? tickersJson : submissionsJson;
      return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText, truncated: false };
    },
    recipeRunner: async id => {
      const spec = RECIPE_INGREDIENTS[id];
      if (id !== 'sec_insider_trading') throw Error('offline');
      return {
        ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd, cached: false, fetchedAt: new Date().toISOString(),
        value: {
          ticker: 'AAPL',
          trades: [
            {
              transaction_date: '2026-08-10 Purchase',
              filing_date: '2026-08-10',
              filing_url: 'https://www.secform4.com/filings/320193/0000320193-26-000010.htm',
              insider_name: 'Jane CFO',
              total_amount: '$100,000',
            },
            { transaction_date: '2026-08-05 Sale', filing_date: '2026-08-05', insider_name: 'Unlinked VP', total_amount: '$250,000' },
            { transaction_date: '2026-08-22 Sale', filing_date: '2026-08-25', insider_name: 'Post Cutoff Dir', total_amount: '$900,000' },
          ],
        },
      };
    },
  });
  t.after(() => rtR08.close());
  const appR08 = createHttpApp(rtR08);
  const { rawKey: keyR08 } = rtR08.creditLedger.createAccount({ label: 'r08-pit', initialCredits: 500 });
  const r08Res = await appR08.request('/v1/recipes/sec-insider-filings-audit', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + keyR08, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticker: 'AAPL', as_of_date: '2026-08-15' }),
  });
  assert.equal(r08Res.status, 200);
  const r08Data = r08.outputSchema.parse(await r08Res.json());
  assert.equal(r08Data.data_freshness.through, '2026-08-15');
  assert.ok(r08Data.filings.every(f => f.filed <= '2026-08-15'));
  assert.equal(r08Data.insider_activity.edgar_matches, 1);
  assert.equal(r08Data.insider_activity.verified_net_usd, 100_000);
  assert.equal(r08Data.insider_activity.unlinked_trades_count, 1);
  assert.ok((r08Data.insider_activity.excluded_post_cutoff ?? 0) >= 2);

  // R14: Wall Street only (missing alt-data) must stay LIMITED_EVIDENCE, and as_of_date filters post-cutoff Form 4
  const sendR14 = fixture(t, 'R14');
  const r14WallStOnly = r14.outputSchema.parse(await sendR14(
    { ticker: 'NVDA', cik: '0001045810', as_of_date: '2026-08-15' },
    {
      stockanalysis_stats: { data: { peRatio: 40, revenueGrowth: 65, profitMargin: 52 } },
      marketbeat_analyst_ratings: { buy: 38, hold: 3, sell: 0 },
      finviz_news_sentiment: { articles: [{ title: 'Earnings calendar update', sentiment: 'neutral' }] },
      sec_insider_trading: {
        trades: [{ transaction_date: '2026-08-22 Sale', filing_date: '2026-08-23', insider_name: 'Late Seller', total_amount: '$5,000,000' }],
      },
    },
    200,
  ));
  assert.equal(r14WallStOnly.verdict, 'LIMITED_EVIDENCE');
  assert.equal(r14WallStOnly.alt_data_reality.divergence_gap, 0);
  assert.equal(r14WallStOnly.alt_data_reality.insider_sells, 0);
  assert.equal(r14WallStOnly.point_in_time?.as_of_date, '2026-08-15');
  assert.equal(r14WallStOnly.point_in_time?.excluded_post_cutoff_count, 1);

  // R24: 0 insider trades cannot emit TRIPLE_SMART_MONEY_CONVERGENCE; preserves distinct filing vs event date & as_of_date cutoff
  const sendR24 = fixture(t, 'R24');
  const r24Data = r24.outputSchema.parse(await sendR24(
    { ticker: 'NVDA', issuer_cik: '0001045810', as_of_date: '2026-08-15' },
    {
      sec_13d_filings: {
        filings: [
          { ticker: 'NVDA', filer: 'Starboard Value', filing_date: '2026-08-10', event_date: '2026-08-03' },
          { ticker: 'NVDA', filer: 'Post Cutoff Fund', filing_date: '2026-08-25', event_date: '2026-08-20' },
        ],
      },
      congress_trades: {
        trades: [
          { ticker: 'NVDA', transaction_type: 'Purchase', politician: 'Rep. Alpha', disclosure_date: '2026-08-09' },
          { ticker: 'NVDA', transaction_type: 'Purchase', politician: 'Rep. Beta', filing_date: '2026-08-24' },
        ],
      },
      sec_insider_trading: {
        trades: [{ transaction_date: '2026-08-22 Purchase', filing_date: '2026-08-23', insider_name: 'Late Buyer', total_amount: '$100,000' }],
      },
    },
    200,
  ));
  assert.notEqual(r24Data.verdict, 'TRIPLE_SMART_MONEY_CONVERGENCE');
  assert.equal(r24Data.verdict, 'CONGRESS_ACTIVIST_BULLISH');
  assert.equal(r24Data.activist_13d.latest_filing_date, '2026-08-10');
  assert.equal(r24Data.activist_13d.latest_event_date, '2026-08-03');
  assert.equal(r24Data.insider_and_institution.insider_buys, 0);
  assert.equal(r24Data.point_in_time?.excluded_post_cutoff_count, 3);
});

test('R09 rejects equivalent out-of-stock signals and flags NO_SPREAD when shipping erases list spread', async t => {
  const send = fixture(t, 'R09');
  const amzSearch = { search_parameters: { k: '012345678905' }, organic_results: [{ asin: 'B000999999', title: 'Apex Widget 012345678905' }] };
  const amzProduct = {
    search_parameters: { asin: 'B000999999', amazon_domain: 'amazon.com', shipping_location: 'US' },
    currency: 'USD',
    product_results: { asin: 'B000999999', title: 'Apex Widget 012345678905', price: '$100.00', condition: 'New', in_stock: true },
  };
  // Walmart offer with available: false / OutOfStock is excluded -> single source -> 503
  await send(
    { upc_or_model: '012345678905' },
    {
      amazon_search: amzSearch,
      amazon_product: amzProduct,
      walmart_search: { search_parameters: { query: '012345678905' }, products: [{ title: 'Apex Widget 012345678905', price: 80, currency: 'USD', condition: 'New', availability_status: 'OutOfStock' }] },
    },
    503,
  );
  // $0.01 list spread wiped out by $15 explicit shipping on lower Walmart offer -> NO_SPREAD
  const shipped = r09.outputSchema.parse(await send(
    { upc_or_model: '012345678905' },
    {
      amazon_search: amzSearch,
      amazon_product: amzProduct,
      amazon_offers: { asin: 'B000999999', offers: [{ price: 100, seller_name: 'Shop A' }] },
      walmart_search: {
        search_parameters: { query: '012345678905' },
        products: [{ title: 'Apex Widget 012345678905', price: 99.99, shipping_cost: 15, currency: 'USD', condition: 'New', in_stock: true }],
      },
    },
    200,
  ));
  assert.equal(shipped.verdict, 'NO_SPREAD');
  assert.ok((shipped.economics.net_spread_after_shipping_usd ?? 0) < 0);
});

test('Step 4 underwriting recipes R01/R13/R17/R21/R46/R49 emit reverse-solved boundaries, 3 stress scenarios and stay <= 4096B', async t => {
  const assertBytes = (obj: unknown, label: string) => {
    const bytes = Buffer.byteLength(JSON.stringify(obj), 'utf8');
    assert.ok(bytes <= 4096, `${label} exceeded 4096B (${bytes}B)`);
  };

  // R01: pack_units=5 normalizes $50 pack -> $10/unit + decision_boundaries + 3 stress_scenarios
  const sendR01 = fixture(t, 'R01');
  const dR01 = r01AmazonAsinProfitCompliance.outputSchema.parse(await sendR01(
    { asin: 'B000111111', pack_units: 5, unit_fob_usd: 2.5 },
    {
      amazon_product: { asin: 'B000111111', title: 'Stainless Travel Cup 5-Pack', price: 50, currency: 'USD' },
      amazon_offers: { asin: 'B000111111', offers: [{ price: 50, seller_name: 'SellerA' }] },
    },
    200,
  ));
  assert.equal(dR01.economics.unit_retail_price_usd, 10);
  assert.ok(dR01.decision_boundaries && dR01.decision_boundaries.max_allowable_fob_usd >= 0);
  assert.equal(dR01.stress_scenarios?.length, 3);
  assertBytes(dR01, 'R01');

  // R13: explicit total_price=450 over 3 nights normalizes to $150/night + boundaries + 3 scenarios
  const sendR13 = fixture(t, 'R13');
  const dR13 = r13.outputSchema.parse(await sendR13(
    { zpid: '29505949', location: 'Austin, TX', check_in_date: '2026-10-01', check_out_date: '2026-10-04' },
    {
      zillow_property: { price: 420_000, zestimate: 410_000, rentZestimate: 2_800, bedrooms: 3, bathrooms: 2, livingArea: 1800, streetAddress: '100 Main St' },
      zillow_neighborhood: { typicalHomeValue: 415_000, typicalRent: 2_750 },
      airbnb_search: { results: [{ total_price: 450 }, { total_price: 480 }, { total_price: 420 }] },
    },
    200,
  ));
  assert.equal(dR13.str_underwriting.median_nightly_usd, 150);
  assert.ok(dR13.decision_boundaries?.max_purchase_price_usd && dR13.decision_boundaries.max_purchase_price_usd > 0);
  assert.ok(dR13.decision_boundaries?.min_str_occupancy_pct !== null);
  assert.ok(dR13.decision_boundaries?.max_tolerable_mortgage_rate_pct !== null);
  assert.equal(dR13.stress_scenarios?.length, 3);
  assertBytes(dR13, 'R13');

  // R17: 3+ videos with 0 likes & 0 comments forces ENGAGEMENT_ANOMALY_RISK + boundaries + 3 scenarios
  const sendR17 = fixture(t, 'R17');
  const dR17 = r17.outputSchema.parse(await sendR17(
    { handle: 'botcreator', quoted_fee_usd: 2500 },
    {
      tiktok_profile: { followerCount: 250_000, heartCount: 500_000 },
      scrapecreators_tiktok_videos: {
        aweme_list: [
          { statistics: { play_count: 80_000, digg_count: 0, comment_count: 0 } },
          { statistics: { play_count: 90_000, digg_count: 0, comment_count: 0 } },
          { statistics: { play_count: 85_000, digg_count: 0, comment_count: 0 } },
        ],
      },
      tiktok_shop_creator: { creator: 'botcreator', products: [{ product_id: 'p1', sold_count: 10 }] },
    },
    200,
  ));
  assert.equal(dR17.verdict, 'ENGAGEMENT_ANOMALY_RISK');
  assert.ok(dR17.decision_boundaries?.max_fair_sponsorship_fee_usd !== null);
  assert.equal(dR17.stress_scenarios?.length, 3);
  assertBytes(dR17, 'R17');

  // R21: 0 Crexi & 0 Homes comps cannot issue STRONG_SITE + boundaries + 3 scenarios
  const sendR21 = fixture(t, 'R21');
  const dR21 = r21.outputSchema.parse(await sendR21(
    { city_state: 'Austin, TX', state_code: 'TX', annual_rent_usd: 72_000, sqft: 1800 },
    {
      crexi_search: { results: [{ city: 'Dallas', area_sqft: 2100, annual_rent_usd: 77000 }] },
      census_query: { raw_data: [{ median_household_income: 120_000, total_population: 980_000 }] },
      zillow_neighborhood: { typicalHomeValue: 560_000, typicalRent: 2_600, oneYearChange: 4.5 },
    },
    200,
  ));
  assert.notEqual(dR21.verdict, 'STRONG_SITE');
  assert.equal(dR21.verdict, 'NEGOTIATE_LEASE');
  assert.ok(dR21.decision_boundaries && dR21.decision_boundaries.min_daily_customers_breakeven! > 0);
  assert.equal(dR21.stress_scenarios?.length, 3);
  assertBytes(dR21, 'R21');

  // R46: closed-form breakeven lease & residual + 3 stress scenarios (mileage overage hurts lease)
  const sendR46 = fixture(t, 'R46');
  const dR46 = r46.outputSchema.parse(await sendR46(
    { vin: '5YJ3E1EA5PF512345', state_code: 'CA', zip: '94107', powertrain: 'ev', annual_miles: 12_000, monthly_lease_quote_usd: 499 },
    {
      carfax_estimated_payment: { monthly_payment: 690 },
      carfax_value: { onePrice: 38_000 },
      edmunds_vehicle: { price: 38_000, make: 'Tesla', model: 'Model 3', year: 2024 },
      aaa_state_price_details: { data: { prices: { Regular: '$4.85' } } },
      aaa_ev_charging_prices: { data: { ev_data: [{ LOCATION_STATE: 'CA', ev_costperkwh: 0.44 }] } },
    },
    200,
  ));
  assert.ok(dR46.decision_boundaries && dR46.decision_boundaries.breakeven_monthly_lease_usd > 0);
  assert.ok(dR46.decision_boundaries.breakeven_36m_residual_pct !== null && dR46.decision_boundaries.breakeven_36m_residual_pct > 0);
  assert.equal(dR46.stress_scenarios?.length, 3);
  const mileScenario = dR46.stress_scenarios?.find(s => s.scenario === 'mileage_plus_25pct');
  const energyScenario = dR46.stress_scenarios?.find(s => s.scenario === 'energy_plus_25pct');
  assert.ok(mileScenario && energyScenario && mileScenario.lease_36m_net_cost_usd > energyScenario.lease_36m_net_cost_usd);
  assertBytes(dR46, 'R46');

  // R49: reach alone cannot support a quote. Add a linked episode to exercise all three scenarios.
  const sendR49 = fixture(t, 'R49');
  const dR49 = r49.outputSchema.parse(await sendR49(
    { creator_name: 'Lenny Rachitsky', handle: 'lennyspodcast', newsletter_or_site_domain: 'lennysnewsletter.com' },
    {
      scrapecreators_social_profiles: { followerCount: 150_000 },
      similarweb_overview: { visits: 240_000 },
      exa_search: { results: [{ title: 'Lenny Podcast B2B SaaS sponsor profile', text: 'Great product management audience' }] },
    },
    200,
  ));
  assert.equal(dR49.reach_and_sponsorship.transcript_word_count, null);
  assert.equal(dR49.reach_and_sponsorship.transcript_density_per_1k_words, null);
  assert.match(dR49.summary, /transcript ad cues=n\/a/);
  assert.equal(dR49.decision_boundaries, undefined);
  assert.equal(dR49.stress_scenarios, undefined);
  assertBytes(dR49, 'R49');
  const quoted = r49.outputSchema.parse(await sendR49(
    { creator_name: 'Lenny Rachitsky', handle: 'lennyspodcast', newsletter_or_site_domain: 'lennysnewsletter.com',
      sample_youtube_url: 'https://www.youtube.com/watch?v=abc123def45', sponsor_category: 'B2B SaaS' },
    {
      scrapecreators_social_profiles: { handle: 'lennyspodcast', followerCount: 150_000, audience_interests: ['B2B SaaS'] },
      similarweb_overview: { visits: 240_000 },
      exa_search: { results: [{ title: 'Lenny Podcast B2B SaaS sponsor profile', text: 'Great product management audience' }] },
      youtube_transcript: { channel_handle: 'lennyspodcast', view_count: 15_000,
        text: 'Today we discuss B2B SaaS pricing with a product manager who built a new tool for enterprise procurement and reviewed the payment experience.' },
    }, 200,
  ));
  assert.ok(quoted.decision_boundaries && quoted.decision_boundaries.max_recommended_sponsorship_usd > 0);
  assert.equal(quoted.stress_scenarios?.length, 3);
  assertBytes(quoted, 'R49');
});

test('a missing required source blocks both REST and MCP charges even with two other providers', async t => {
  const recipe = RECIPES.find(r => r.id === 'R48')!;
  const rt = createAppRuntime({
    configOverrides: { htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
    recipePublicFetcher: async () => { throw Error('offline'); },
    recipeRunner: async id => {
      const spec = RECIPE_INGREDIENTS[id];
      if (id === 'strale_dns_lookup') throw Error('offline');
      const value = id === 'strale_ssl_check' ? { valid: true, days_remaining: 90 }
        : { technologies: { web_servers: ['Nginx'] } };
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
        fetchedAt: new Date().toISOString(), cached: false, value };
    },
  });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'required-source', initialCredits: 500 });
  const headers = { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const input = { domain: 'example.org' };
  const rest = await app.request(recipe.routePath, { method: 'POST', headers, body: JSON.stringify(input) });
  assert.equal(rest.status, 503);
  assert.match(await rest.text(), /strale_dns_lookup/);
  const mcp = await app.request('/mcp/recipes/' + recipe.slug, { method: 'POST', headers, body: JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: recipe.mcpName, arguments: input },
  }) });
  assert.match(await mcp.text(), /"isError":true/);
  assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 500);
});
