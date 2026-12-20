import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPES, r02CompanyLiveDueDiligence } from '../src/recipes/index.js';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type RecipeIngredientRunner, type IngredientParams } from '../src/core/monid-recipes.js';

process.env.LOG_SILENT = '1';
const configOverrides = { ledgerDbPath: ':memory:', htsDbPath: ':memory:' };

// Capture the actual calls made by each recipe. Check after execution so
// an optional ingredient's error handler cannot hide an invalid assertion.
test('marketplace, customs, ads, search and sales requests use provider field names and enumerations', async t => {
  const sent = new Map<string, IngredientParams>();
  const sentByRecipe = new Map<string, IngredientParams>();
  let activeRecipeId = '';
  const runtime = createAppRuntime({ configOverrides, recipePublicFetcher: async () => { throw Error('offline'); }, recipeRunner: async (id, params) => {
    sent.set(id, params);
    sentByRecipe.set(`${activeRecipeId}:${id}`, params);
    throw Error('offline');
  } });
  t.after(() => runtime.close());
  t.mock.method(runtime.entityDomainConsistencyService, 'check', async () => { throw Error('offline'); });
  for (const recipe of RECIPES) {
    activeRecipeId = recipe.id;
    const input = recipe.inputSchema.parse({
      ...recipe.inputExample,
      ...(recipe.id === 'R01' && { amazon_domain: 'amazon.co.uk' }),
      ...(recipe.id === 'R02' && { include_trade_signals: true }),
      ...(recipe.id === 'R03' && { platforms: ['meta', 'google', 'tiktok'] }),
      ...(recipe.id === 'R04' && { check_site_crawler_access: false }),
    });
    await assert.rejects(recipe.execute(runtime, input), error => {
      assert.ok(error instanceof RecipeUpstreamError, recipe.id);
      assert.equal(error.httpStatus, 503);
      assert.equal(error.code, 'UPSTREAM_UNAVAILABLE');
      return true;
    });
  }
  const get = (id: string) => {
    assert.ok(sent.has(id), id);
    return sent.get(id)!;
  };
  const getFor = (recipeId: string, id: string) => {
    const key = `${recipeId}:${id}`;
    assert.ok(sentByRecipe.has(key), key);
    return sentByRecipe.get(key)!;
  };
  assert.equal(getFor('R01', 'amazon_offers').region, 'amazon.co.uk');
  assert.equal(getFor('R02', 'tendata_row_count').catalog, 'exports');
  assert.equal(getFor('R03', 'facebook_ads').status, 'ACTIVE');
  assert.deepEqual(Object.keys(getFor('R03', 'facebook_ads')).sort(), ['country', 'query', 'status']);
  assert.deepEqual(Object.keys(getFor('R03', 'google_ads_company')).sort(), ['domain', 'region']);
  assert.deepEqual(Object.keys(getFor('R03', 'google_ads_serp')).sort(), ['location', 'q', 'timeout']);
  assert.equal(getFor('R03', 'google_ads_serp').timeout, 50);
  assert.deepEqual(Object.keys(getFor('R03', 'tiktok_ads')).sort(), ['query', 'region']);
  assert.deepEqual(Object.keys(getFor('R04', 'google_search')).sort(), ['gl', 'num', 'q']);
  assert.deepEqual(Object.keys(getFor('R04', 'google_ai_overview')).sort(), ['gl', 'q']);
  assert.equal(getFor('R04', 'google_search').q, getFor('R04', 'google_ai_overview').q);
  assert.match(String(getFor('R04', 'google_search').gl), /^[a-z]{2}$/);
  assert.deepEqual(getFor('R05', 'ebay_search'), { _nkw: getFor('R05', 'ebay_accepted_offers').query, ebay_domain: 'ebay.com' });
  // R14, R16, R24, R31, R35, R39 live Monid wire-schema invariants
  assert.equal(typeof getFor('R14', 'sec_insider_trading').cik, 'string');
  assert.equal('ticker' in getFor('R14', 'sec_insider_trading'), false);
  assert.equal(typeof getFor('R14', 'linkedin_jobs').q, 'string');
  assert.equal('keywords' in getFor('R14', 'linkedin_jobs'), false);
  assert.equal('limit' in getFor('R14', 'reddit_search'), false);
  assert.equal(typeof getFor('R16', 'amazon_search').k, 'string');
  assert.equal(getFor('R16', 'amazon_search').amazon_domain, 'amazon.com');
  assert.equal(typeof getFor('R16', 'walmart_search').query, 'string');
  assert.equal('q' in getFor('R16', 'walmart_search'), false);
  assert.equal(typeof getFor('R24', 'sec_insider_trading').cik, 'string');
  assert.equal('ticker' in getFor('R24', 'sec_insider_trading'), false);
  assert.equal(typeof getFor('R31', 'amazon_search').k, 'string');
  assert.equal(getFor('R31', 'amazon_search').amazon_domain, 'amazon.com');
  assert.deepEqual(Object.keys(getFor('R35', 'google_search')).sort(), ['gl', 'hl', 'num', 'q']);
  assert.equal(typeof getFor('R39', 'airbnb_search').check_in_date, 'string');
  assert.equal(typeof getFor('R39', 'airbnb_search').check_out_date, 'string');
  assert.equal('checkin' in getFor('R39', 'airbnb_search'), false);
  assert.equal('checkout' in getFor('R39', 'airbnb_search'), false);
  assert.ok(Array.isArray(getFor('R40', 'ahrefs_keywords_overview').keywords));
  assert.ok(Array.isArray(getFor('R34', 'google_trends_interest').keywords));
  // Wave 4 (R41–R50) live Monid wire-schema & PER_RESULT cap invariants
  assert.equal(typeof getFor('R41', 'hunterio_domain_search').domain, 'string');
  assert.ok(Number(getFor('R41', 'hunterio_domain_search').limit) <= 10);
  assert.equal(typeof getFor('R41', 'apollo_org_enrich').domain, 'string');
  assert.ok(Array.isArray(getFor('R42', 'vaquill_us_statutes').citations));
  assert.ok((getFor('R42', 'vaquill_us_statutes').citations as string[]).length <= 4);
  assert.equal(getFor('R42', 'exa_search').type, 'auto');
  assert.ok(Number(getFor('R42', 'exa_search').numResults) <= 10);
  assert.equal(typeof getFor('R43', 'lob_address_verify').primary_line, 'string');
  assert.equal(typeof getFor('R44', 'web3_career_company_jobs').company_slug, 'string');
  assert.ok(Number(getFor('R45', 'fundmomentum_funds').limit) <= 8);
  assert.equal(typeof getFor('R46', 'carfax_estimated_payment').vin, 'string');
  assert.equal(typeof getFor('R47', 'twitter_mindshare').username, 'string');
  assert.equal(typeof getFor('R48', 'strale_ssl_check').domain, 'string');
  assert.equal(typeof getFor('R49', 'exa_search').query, 'string');
  assert.equal(typeof getFor('R50', 'open_meteo_forecast').place, 'string');
  assert.equal(typeof getFor('R50', 'accuweather_get_weather').city, 'string');
  const ad = RECIPES.find(r => r.id === 'R03')!;
  sent.clear();
  await assert.rejects(ad.execute(runtime, ad.inputSchema.parse({ brand_or_domain: 'Brand Without Domain' })));
  assert.ok(sent.has('facebook_ads'));
  assert.ok(sent.has('google_ads_serp'));
  assert.ok(!sent.has('google_ads_company'));
});

test('an exporter name search total cannot stand in for a missing customs row count', async t => {
  const rt = createAppRuntime({ configOverrides });
  t.after(() => rt.close());
  const recipe = r02CompanyLiveDueDiligence;
  const input = recipe.inputSchema.parse({ company_name: 'Sample Supplier', domain: 'sample.test', include_trade_signals: true });
  for (const [total, expected] of [[undefined, null], [0, 0], [12, 12], [-3, null]] as const) {
    const recipeRunner: RecipeIngredientRunner = async (id) => {
      const spec = RECIPE_INGREDIENTS[id];
      if (id === 'tendata_row_count' && total === undefined) throw Error('no row-count response');
      const value = id === 'similarweb_overview' ? { domain: 'sample.test', visits: 1234 } :
        id === 'tendata_company_list' ? { total: 177 } :
        id === 'tendata_row_count' ? { total } : { name: 'Sample Supplier', employee_count: 10 };
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint,
        value, usd: 0, cached: false, fetchedAt: new Date().toISOString() };
    };
    rt.recipeCache.clear();
    const { output } = await recipe.execute({ ...rt, recipeRunner }, input);
    const result = recipe.outputSchema.parse(output);
    assert.equal(result.entity_profile.customs_trade_rows, expected);
    if (expected === null) assert.ok(result.coverage_gaps.some(gap => /customs/i.test(gap)));
  }
});
