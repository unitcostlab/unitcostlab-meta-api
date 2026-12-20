import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoundedTtlCache } from '../src/core/cache.js';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type IngredientParams, type RecipeCachedPayload,
  type RecipeIngredientId, type RecipeIngredientRunner } from '../src/core/monid-recipes.js';
import type { AppRuntime } from '../src/core/runtime.js';
import { r06 } from '../src/recipes/r06-app-release-review-triage.js';

// Free monid inspect confirms the request fields and describes the response fields.
// All returned reviews and Apple metadata below are synthetic offline fixtures.
const id = '570060128', play = 'com.duolingo', fetchedAt = '2026-07-01T00:00:00.000Z';
const params = { product_id: id, country: 'us' };
const android = { product_id: play, gl: 'us', hl: 'en', store: 'apps' };
const input = r06.inputSchema.parse({ app_id: id, country: 'US', google_play_id: play });
const rows = [1, 1, 2, 4, 5, 3].map((rating, i) => ({
  id: 'private-review-' + i, author: 'private-author', rating, review_date: 'Jun 20, 2026',
  reviewed_version: i < 3 ? 'Version 3.10' : 'Version 3.9',
  text: ['crashes at login', '扣费后闪退', 'unexpected subscription', 'fine', 'no crashes', 'ok'][i],
}));
const reviews = { search_parameters: { ...params, sort: 'mostrecent', page: 1 }, reviews: rows };
const product = { search_parameters: params, version_history: [{ version: '3.10' }, { version: '3.9' }] };
const lookup = { resultCount: 1, results: [{ trackId: Number(id), version: '3.10', wrapperType: 'software' }] };
type Fixtures = Partial<Record<RecipeIngredientId, unknown>>;

function mock(fixtures: Fixtures, apple: unknown = lookup, cost?: number) {
  const calls: [RecipeIngredientId, IngredientParams][] = [];
  const urls: string[] = [];
  const recipeRunner: RecipeIngredientRunner = async (ingredientId, args) => {
    calls.push([ingredientId, args]);
    if (!Object.hasOwn(fixtures, ingredientId)) throw Error('offline timeout: private-error');
    const spec = RECIPE_INGREDIENTS[ingredientId];
    return { ingredientId, endpoint: spec.endpoint, provider: spec.provider, usd: cost ?? spec.unitUsd,
      cached: false, fetchedAt, value: fixtures[ingredientId] };
  };
  const recipePublicFetcher: NonNullable<AppRuntime['recipePublicFetcher']> = async url => {
    urls.push(url);
    if (!apple) throw Error('offline');
    return { ok: true, finalUrl: url, status: 200, contentType: 'application/json',
      bodyText: JSON.stringify(apple), truncated: false };
  };
  const recipeCache = new BoundedTtlCache<RecipeCachedPayload>({ maxEntries: 8, defaultTtlMs: 60000 });
  const rt = { recipeRunner, recipePublicFetcher, recipeCache } as AppRuntime;
  return { calls, urls, run: async (args = input) => {
    const result = await r06.execute(rt, args);
    assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
    assert.ok(result.responseBytes <= r06.maxPayloadBytes);
    assert.doesNotMatch(JSON.stringify(result.output), /private-|crashes at login/);
    return r06.outputSchema.parse(result.output);
  } };
}

test('R06 reads Litescrape release_version in both cohorts and checks the App Store product ID', async () => {
  const appleOnly = r06.inputSchema.parse({ app_id: id });
  const detail = { id: Number(id), search_parameters: { ...params, type: 'app' },
    version_history: [
      { release_version: '3.10', release_date: 'Jun 20, 2026', release_notes: 'private-current' },
      { release_version: '3.9.1', release_date: 'Jun 18, 2026', release_notes: 'private-previous' },
    ] };
  const sources = { app_store_product: detail, app_store_reviews: reviews };
  const out = await mock(sources).run(appleOnly);
  assert.equal(out.data_freshness.app_store_version, '3.10');
  assert.equal(out.sources.find(s => s.source.endsWith('/app-store/product'))?.status, 'OK');
  assert.equal(out.ios.previous_version, '3.9.1');
  assert.equal(out.ios.previous.reviews, 0);
  assert.equal(out.ios.rating_delta, null);
  await assert.rejects(mock(sources, null).run(appleOnly), /independent live external providers/);
  await assert.rejects(mock({ ...sources, app_store_product: { ...detail, id: '999' } }, null).run(appleOnly),
    RecipeUpstreamError);
});

test('R06 fixed-price wire contract, Apple verification, distinct cohorts and cached evidence', async () => {
  assert.equal(r06.priceUsd, 0.15);
  assert.equal(r06.upstreamCostCapUsd, 0.005);
  const fake = mock({
    app_store_product: product, app_store_reviews: reviews,
    google_play_product: { product_info: { version: '7.1' }, search_parameters: android },
    google_play_reviews: { search_parameters: { ...android, sort_by: 2 }, reviews: [
      { id: 'p1', app_version: '7.1', snippet: 'charged twice', rating: 1 },
      { id: 'p2', app_version: '7.0', snippet: 'slow', rating: 3 },
    ] },
  });
  const out = await fake.run();
  assert.equal(fake.calls.length, 4);
  assert.deepEqual(Object.fromEntries(fake.calls), { app_store_product: params,
    app_store_reviews: { ...params, sort: 'mostrecent', page: 1 },
    google_play_product: android, google_play_reviews: { ...android, sort_by: 2, num: 25 } });
  assert.deepEqual(fake.urls, ['https://itunes.apple.com/lookup?id=570060128&country=us&entity=software']);
  for (const [key] of fake.calls) {
    const spec = RECIPE_INGREDIENTS[key];
    assert.equal(spec.provider, 'litescrape');
    assert.equal(spec.inputMode, 'queryParams');
    assert.equal(spec.pricingModel, 'PER_CALL');
    assert.equal(spec.unitUsd, 0.00015);
    assert.equal(spec.endpoint, '/' + key.replace('_', '-').replace('_', '/'));
  }
  assert.equal(out.verdict, 'INVESTIGATE_RELEASE');
  assert.equal(out.ios.previous_version, '3.9');
  assert.equal(out.ios.rating_delta, -2.67);
  assert.deepEqual(out.ios.current, { reviews: 3, mean_stars: 1.33, low_stars: 3, crash_mentions: 2, billing_mentions: 2 });
  assert.equal(out.ios.previous.crash_mentions, 0);
  assert.equal(out.android?.current_version, '7.1');
  assert.equal(out.android?.current.billing_mentions, 1);
  assert.equal(out.android?.rating_delta, null);
  assert.equal(out.meta.upstream_cost_usd, 0.0006);
  assert.equal(out.meta.sources_succeeded, 5);
  const cached = await fake.run();
  assert.equal(cached.meta.cache_hits, 4);
  assert.equal(cached.meta.upstream_cost_usd, 0);
  assert.equal(cached.data_freshness.oldest_fetch, fetchedAt);
  assert.equal(fake.calls.length, 4);
});

test('R06 excludes unrelated, duplicate, conflicting, invalid and excess reviews without inventing matched versions', async () => {
  const sample = [rows[0], rows[0], rows[1], { ...rows[1], rating: 5 }, { ...rows[2], product_id: '777' },
    { ...rows[2], country: 'gb' }, { ...rows[2], rating: '4/5' }, { ...rows[2], reviewed_version: null },
    ...Array.from({ length: 100 }, (_, i) => ({ ...rows[5], id: 'old-' + i }))];
  const fake = mock({ app_store_reviews: { ...reviews, reviews: sample } });
  const out = await fake.run(r06.inputSchema.parse({ app_id: id }));
  assert.equal(fake.calls.length, 2);
  assert.equal(out.ios.current.reviews, 1);
  assert.equal(out.ios.previous.reviews, 17);
  assert.equal(out.ios.other_or_unknown.reviews, 1);
  assert.equal(out.ios.excluded, sample.length - 19);
  assert.equal(out.ios.rating_delta, null);
  assert.equal(out.verdict, 'INSUFFICIENT_VERSION_SAMPLE');
  assert.equal(out.data_freshness.app_store_version, null);
  assert.match(out.limitations.join(' '), /Using Apple Lookup only/);
});

test('R06 degrades on missing optional feeds and rejects an unrelated Android package and Apple record', async () => {
  const other = { results: [{ ...lookup.results[0], trackId: 999 }] };
  await assert.rejects(mock({ app_store_reviews: reviews, app_store_product: product,
    google_play_reviews: { ...reviews, search_parameters: { ...android, product_id: 'wrong.app' } } }, other).run(),
    /independent live external providers/);
  const out = await mock({ dataforseo_app_store_reviews: { items: rows.map(row => ({ ...row, country: 'us' })) }, app_store_product: product,
    google_play_reviews: { ...reviews, search_parameters: { ...android, product_id: 'wrong.app' } } }, other).run();
  assert.equal(out.android, null);
  assert.equal(out.sources.find(s => s.source.endsWith('/google-play/reviews'))?.status, 'UNAVAILABLE');
  assert.equal(out.data_freshness.apple_lookup_version, null);
  assert.equal(out.data_freshness.app_store_version, '3.10');
  assert.match(out.limitations.join(' '), /Google Play reviews unavailable/);
  assert.equal(out.sources.find(s => s.kind === 'official_live')?.status, 'UNAVAILABLE');
  assert.equal(out.meta.upstream_cost_usd, 0.0018);
  const partial = await mock({ app_store_product: product, app_store_reviews: reviews,
    google_play_reviews: { reviews: [{ rating: 1, snippet: 'billing problem', app_version: '5' }] } }).run();
  assert.equal(partial.android?.current_version, null);
  assert.equal(partial.android?.other_or_unknown.billing_mentions, 1);
  assert.equal(partial.android?.current.reviews, 0);
  assert.equal(partial.android?.rating_delta, null);
  assert.ok(partial.sources.some(s => s.source.endsWith('/google-play/product') && s.status === 'UNAVAILABLE'));
});

test('R06 requires country confirmation from a fallback task or review and rejects conflicting storefronts', async () => {
  const appleOnly = r06.inputSchema.parse({ app_id: id });
  const item = { rating: { value: 1 }, review_text: 'App crashes', app_version: '3.10' };
  const sample = (data: object, entries: object[] = [item]) => mock({
    app_store_product: product,
    dataforseo_app_store_reviews: { tasks: [{ data: { app_id: id, ...data }, result: [{ items: entries }] }] },
  });
  for (const data of [{}, { country: 'gb' }, { location_code: 2826 }, { country: 'us', location_name: 'Canada' }])
    await assert.rejects(sample(data).run(appleOnly), RecipeUpstreamError);
  const ok = sample({ location_code: 2840 }, [item, { ...item, location_code: 2826, review_text: 'Wrong store' }]);
  const apple = await ok.run(appleOnly);
  assert.equal(apple.ios.current.reviews, 1);
  assert.equal(apple.ios.excluded, 1);
  assert.deepEqual(ok.calls.find(([key]) => key === 'dataforseo_app_store_reviews')?.[1], {
    app_id: id, location_code: 2840, language_code: 'en', depth: 25, sort_by: 'most_recent',
  });
  const both = mock({ app_store_reviews: reviews, dataforseo_google_play_reviews: { items: [item] } });
  assert.equal((await both.run()).android, null);
  assert.equal(both.calls.find(([key]) => key === 'dataforseo_google_play_reviews')?.[1].location_code, 2840);
});

test('R06 calculates deltas before rounding and reports conflicting version sources', async () => {
  const ratings = [1, 2, 2, 1, 1, 2];
  const out = await mock({ app_store_reviews: { ...reviews,
    reviews: rows.map((r, i) => ({ ...r, rating: ratings[i] })) },
    app_store_product: { ...product, version: '3.9' } }).run(r06.inputSchema.parse({ app_id: id }));
  assert.equal(out.ios.rating_delta, 0.33);
  assert.equal(out.ios.current_version, '3.10');
  assert.match(out.limitations.join(' '), /versions disagree/);
});

test('R06 rejects invalid inputs and fails closed on empty, unrelated, over-budget or unverifiable primary evidence', async () => {
  for (const patch of [{ app_id: '0' }, { app_id: 'https://127.0.0.1' }, { country: '../' },
    { google_play_id: '127.0.0.1' }, { reviews: rows }])
    assert.equal(r06.inputSchema.safeParse({ ...input, ...patch }).success, false);
  for (const change of [{ product_id: '999' }, { country: 'jp' }, { page: 2 }, { sort: 'mosthelpful' }]) {
    await assert.rejects(mock({ app_store_reviews: { ...reviews,
      search_parameters: { ...reviews.search_parameters, ...change } } }).run(), RecipeUpstreamError);
  }
  for (const sample of [undefined, [], [{ rating: 6, text: 'bad', version: '2' }], [{ rating: 1, text: 'unknown' }]])
    await assert.rejects(mock({ app_store_reviews: { reviews: sample } }).run(), RecipeUpstreamError);
  await assert.rejects(mock({ app_store_reviews: reviews }, null).run(), RecipeUpstreamError);
  await assert.rejects(mock({ app_store_reviews: reviews }, lookup, 0.02).run(), RecipeUpstreamError);
  await assert.rejects(mock({}).run(), RecipeUpstreamError);
});
