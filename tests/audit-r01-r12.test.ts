import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type RecipeIngredientId } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { buildHtsSqlite, loadSeedRows } from '../src/tools/cn-us-landed-cost/hts-builder.js';
import { r01AmazonAsinProfitCompliance as asin } from '../src/recipes/r01-amazon-asin-profit-compliance.js';
import { r02CompanyLiveDueDiligence as company } from '../src/recipes/r02-company-live-due-diligence.js';
import { r03CompetitorAdAndLandingIntel as ads } from '../src/recipes/r03-competitor-ad-and-landing-intel.js';
import { r04GeoAiSearchVisibility as geo } from '../src/recipes/r04-geo-ai-search-visibility.js';
import { r05CollectibleLiveMarketBid as auction } from '../src/recipes/r05-collectible-live-market-bid.js';

process.env.LOG_SILENT = '1';

function offline(t: TestContext, feeds: Partial<Record<RecipeIngredientId, unknown>>, htsDbPath = ':memory:') {
  const unavailable = async () => { throw Error('offline'); };
  const rt = createAppRuntime({
    configOverrides: { htsDbPath, ledgerDbPath: ':memory:' },
    recipePublicFetcher: unavailable,
    recipeRunner: async ingredientId => {
      if (!Object.hasOwn(feeds, ingredientId)) throw Error('offline');
      const spec = RECIPE_INGREDIENTS[ingredientId];
      return { ingredientId, provider: spec.provider, endpoint: spec.endpoint, cached: false,
        usd: spec.unitUsd, value: feeds[ingredientId], fetchedAt: new Date().toISOString() };
    },
  });
  t.mock.method(rt.entityDomainConsistencyService, 'check', unavailable);
  t.after(() => rt.close());
  return rt;
}

test('R01 only allows a test purchase on bounded costs and viable margins in every scenario', async t => {
  const base = { asin: 'B000111111', title: 'Playing cards', price: 50 };
  const checked = { ...base, dimensions: '4 x 2 x 0.5 inches', weight: '0.2 pounds' };
  const query = { asin: base.asin, unit_fob_usd: 0.5, hts_code: '9504400000' };
  const dir = mkdtempSync(join(tmpdir(), 'r01-hts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'test.sqlite');
  const { snapshot } = loadSeedRows();
  buildHtsSqlite({ dbPath, releaseName: snapshot.release_name, releaseDate: snapshot.release_date, sourceLabel: 'synthetic schedule',
    rows: [{ htsno: '9504.40.00.00', hts_digits: query.hts_code, chapter: '95', heading4: '9504',
      subheading6: '950440', description: 'Playing cards', full_description: 'Playing cards',
      general: 'Free', special: '', other: '', units_json: '[]', footnotes_text: '' }] });
  const run = async (item: object, changes: object, path = dbPath) => {
    const rt = offline(t, { amazon_product: item, amazon_offers: { offers: [{ price: 50, seller_name: 'Acme' }] } }, path);
    return asin.outputSchema.parse((await asin.execute(rt, asin.inputSchema.parse({ ...query, ...changes }))).output);
  };
  for (const [item, changes] of [[base, { hts_code: undefined, pack_units: 5 }], [base, {}],
    [checked, { hts_code: undefined }], [checked, { unit_fob_usd: undefined }]] as const) {
    const report = await run(item, changes);
    assert.equal(report.verdict, 'NEGOTIATE_FOB_OR_TRIM_BOX');
    assert.ok(report.stress_scenarios?.every(s => !s.viable));
  }
  const partial = await run(checked, {}, ':memory:');
  assert.equal(partial.verdict, 'NEGOTIATE_FOB_OR_TRIM_BOX');
  assert.match(partial.coverage_gaps.join(' '), /SEED_SCHEDULE/);
  const viable = await run(checked, {});
  assert.equal(viable.verdict, 'BUY_TEST_VIABLE', JSON.stringify(viable.economics));
  assert.ok(viable.stress_scenarios?.every(s => s.viable));
  const marginal = await run(checked, { unit_fob_usd: viable.economics.max_allowable_fob_usd - 0.1 });
  assert.equal(marginal.verdict, 'NEGOTIATE_FOB_OR_TRIM_BOX');
  assert.ok(marginal.stress_scenarios?.some(s => !s.viable));
});

test('R02 checks the legal contracting name, including suffixes, without accepting a longer profile alias', async t => {
  const domain = 'acme.test', company_name = 'Acme Inc.';
  const rt = offline(t, { linkedin_company: { name: 'Acme Logistics LLC', employee_count: 200, website: 'https://acme.test' },
    similarweb_overview: { domain, monthly_visits: 10000 } });
  const run = async (declared_payee_name: string) => company.outputSchema.parse((await company.execute(rt,
    company.inputSchema.parse({ domain, company_name, declared_payee_name }))).output);
  for (const payee of ['Acme Inc. Logistics LLC', 'Acme LLC', 'Acme Logistics LLC']) {
    const report = await run(payee);
    assert.equal(report.counterparty_roles?.payee_matches_contracting, false);
    assert.equal(report.counterparty_roles?.conflict_veto, true);
    assert.notEqual(report.verdict, 'PASS_LOW_RISK');
    assert.match(report.coverage_gaps.join(' '), /collection authority/);
  }
  assert.equal((await run('ACME, INC')).counterparty_roles?.payee_matches_contracting, true);
});

test('R03 long-running ads in one snapshot are insufficient to infer spend growth', async t => {
  const start_date = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const rt = offline(t, {
    facebook_ads: { ads: [{ id: 'meta1', page_name: 'Acme', title: 'Acme launch', link_url: 'https://acme.test', start_date }] },
    google_ads_serp: { ads: [{ id: 'g1', title: 'Acme deal', link: 'https://acme.test/shop', start_date }] },
  });
  const report = ads.outputSchema.parse((await ads.execute(rt, ads.inputSchema.parse({
    brand_or_domain: 'acme.test', verify_landing_pages: false,
  }))).output);
  assert.equal(report.channel_coverage.longest_running_days, 45);
  assert.equal(report.verdict, 'ACTIVE_TESTING');
  assert.match(report.summary, /single-snapshot/i);
});

test('R04 distinguishes retrieved references, prose and inline citations', async t => {
  const url = 'https://acme.test/about';
  const run = async (chatgpt_ask: object) => {
    const rt = offline(t, { google_search: { organic_results: [{ position: 1, link: url }] },
      google_ai_overview: { text: 'A product overview' }, chatgpt_ask });
    return geo.outputSchema.parse((await geo.execute(rt, geo.inputSchema.parse({
      brand_domain: 'acme.test', queries: ['best issue tracker'], check_site_crawler_access: false,
    }))).output).query_matrix[0]!;
  };
  const background = await run({ answer: 'Consider other products.', search_results: [{ url, title: 'Acme' }],
    sources: [{ url, title: 'Acme' }] });
  assert.equal(background.chatgpt_in_search_results, true);
  assert.equal(background.chatgpt_mentioned, false);
  assert.equal(background.chatgpt_cited, false);
  const mention = await run({ answer: 'Consider Acme.' });
  assert.equal(mention.chatgpt_mentioned, true);
  assert.equal(mention.chatgpt_cited, false);
  const linked = await run({ answer: 'See [source](' + url + ').' });
  assert.equal(linked.chatgpt_cited, true);
  assert.equal(linked.chatgpt_mentioned, false);
});

test('R05 historical sales cannot support a bid without a matching replacement offer', async t => {
  const title = '1999 Red Dragon PSA 8';
  const items = [100, 200, 300].map(price => ({ price, title, item_id: String(price), sold_date: '2020-01-01', currency: 'USD' }));
  const run = async (active: object[]) => {
    const rt = offline(t, { ebay_accepted_offers: { items }, ebay_search: { items: active } });
    return auction.outputSchema.parse((await auction.execute(rt, auction.inputSchema.parse({
      item_query: '1999 Red Dragon', grade: 'PSA 8', asking_price_usd: 50,
    }))).output);
  };
  await assert.rejects(run([]), RecipeUpstreamError);
  await assert.rejects(run([{ title: '1999 Red Dragon PSA 9', price: 500, currency: 'USD' }]), RecipeUpstreamError);
  const report = await run([{ title, item_id: 'active', price: 45, currency: 'USD' }]);
  assert.equal(report.sold_comps.median_p50_usd, 200);
  assert.ok(report.bid_decision.max_safe_buy_usd! < 45);
  assert.notEqual(report.verdict, 'ACCEPT_ASK');
});
