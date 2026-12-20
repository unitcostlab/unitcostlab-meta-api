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
  assert.deepEqual(Object.keys(getFor('R03', 'tiktok_ads')).sort(), ['query', 'region']);
  assert.deepEqual(Object.keys(getFor('R04', 'google_search')).sort(), ['gl', 'num', 'q']);
  assert.deepEqual(Object.keys(getFor('R04', 'google_ai_overview')).sort(), ['gl', 'q']);
  assert.equal(getFor('R04', 'google_search').q, getFor('R04', 'google_ai_overview').q);
  assert.match(String(getFor('R04', 'google_search').gl), /^[a-z]{2}$/);
  assert.deepEqual(getFor('R05', 'ebay_search'), { _nkw: getFor('R05', 'ebay_accepted_offers').query, ebay_domain: 'ebay.com' });
  assert.ok(Array.isArray(getFor('R40', 'ahrefs_keywords_overview').keywords));
  assert.ok(Array.isArray(getFor('R34', 'google_trends_interest').keywords));
  const ad = RECIPES.find(r => r.id === 'R03')!;
  sent.clear();
  await assert.rejects(ad.execute(runtime, ad.inputSchema.parse({ brand_or_domain: 'Brand Without Domain' })));
  assert.ok(sent.has('facebook_ads'));
  assert.ok(!sent.has('google_ads_company'));
});

test('an exporter name search total cannot stand in for a missing customs row count', async t => {
  const rt = createAppRuntime({ configOverrides });
  t.after(() => rt.close());
  const recipe = r02CompanyLiveDueDiligence;
  const input = recipe.inputSchema.parse({ company_name: 'Sample Supplier', include_trade_signals: true });
  for (const [total, expected] of [[undefined, null], [0, 0], [12, 12], [-3, null]] as const) {
    const recipeRunner: RecipeIngredientRunner = async (id) => {
      const spec = RECIPE_INGREDIENTS[id];
      if (id === 'tendata_row_count' && total === undefined) throw Error('no row-count response');
      const value = id === 'tendata_company_list' ? { total: 177 } :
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
