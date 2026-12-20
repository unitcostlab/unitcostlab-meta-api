import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type IngredientParams, type RecipeIngredientRunner,
  type RecipeIngredientId } from '../src/core/monid-recipes.js';
import type { AppRuntime } from '../src/core/runtime.js';
import { LocalHoursHolidayService } from '../src/tools/local-hours-holiday-check/service.js';
import { r10 } from '../src/recipes/r10-local-storefront-reputation.js';

// Simulated responses based on the free inspect summaries. No external requests.
const place = 'ChIJN1t_tDeuEmsRUsoyG83frY4', yelpId = 'test-shop-001';
const primary = { place_id: place };
const paired = { ...primary, yelp_place_id: yelpId };
const full = { ...primary, yelp_place_id: yelpId, official_url: 'https://venue.example/locations/12',
  business_name: 'Example Cafe', branch_id: '12', target_date: '2026-12-25', country_code: 'US' };
const fetchedAt = '2026-08-01T00:00:00.000Z';
const maps = [1, 2, 1, 5, 5, 4].map((rating, i) => ({
  review_id: 'private-google-' + i, place_id: place, rating, date: '2026-07-' + (20 - i), author: 'private-author',
  text: ['closed early', 'rude staff', 'waited, then overcharged', 'fine', 'happy', 'ok'][i],
  owner_reply: [null, 'private-response', undefined, { text: 'thanks' }, true, false][i],
}));
const yelp = { search_parameters: { place_id: yelpId, sortby: 'date_desc' },
  reviews: [{ date: 'Jul 17, 2026', rating: 4, text: 'private-yelp' }] };

function mock(google: unknown, secondary?: unknown, branch: string | null = '12', cost?: number) {
  const calls: [RecipeIngredientId, IngredientParams][] = [], urls: string[] = [];
  const recipeRunner: RecipeIngredientRunner = async (ingredientId, params) => {
    calls.push([ingredientId, params]);
    const spec = RECIPE_INGREDIENTS[ingredientId];
    const value = ingredientId === 'google_maps_reviews' ? google : secondary;
    if (value === undefined) throw Error('private-timeout');
    return { ingredientId, value, fetchedAt, provider: spec.provider, endpoint: spec.endpoint,
      usd: cost ?? spec.unitUsd, cached: false };
  };
  const localHoursHolidayService = new LocalHoursHolidayService({ fetcher: async url => {
    urls.push(url);
    if (!branch) throw Error('offline');
    const page = url === full.official_url;
    const object = { '@type': 'CafeOrCoffeeShop', name: full.business_name, branchCode: branch,
      openingHoursSpecification: [{ dayOfWeek: 'Friday', opens: '08:00', closes: '16:00' }] };
    return { ok: true, status: 200, finalUrl: url, truncated: false, contentType: page ? 'text/html' : 'application/json',
      bodyText: page ? '<script type="application/ld+json">' + JSON.stringify(object) + '</script>' :
        JSON.stringify([{ date: full.target_date, countryCode: 'US', name: 'Christmas Day', global: true }]) };
  } });
  const rt = { recipeRunner, localHoursHolidayService } as AppRuntime;
  return { calls, urls, run: async (input: object = primary) => {
    const result = await r10.execute(rt, r10.inputSchema.parse(input));
    assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
    assert.ok(result.responseBytes <= r10.maxPayloadBytes);
    assert.doesNotMatch(JSON.stringify(result.output), /private-|rude staff/);
    return r10.outputSchema.parse(result.output);
  } };
}

test('R10 reads Crawl4AI top-level rows alongside data.meta and preserves place and block checks', async () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ ...maps[i % maps.length], review_id: 'private-id-' + i,
    date: new Date(Date.UTC(2026, 6, 20 - i, 11, 23, 13)).toISOString().replace('.000Z', 'Z'),
    likes: 1, url: 'https://private-review.example' }));
  const meta = { blocked: false, partial: false, pages_fetched: 1, warnings: [], elapsed_ms: 120, llm_calls: 0 };
  const data = { recipe: 'google/maps-reviews', version: '1', meta };
  await assert.rejects(mock({ rows, data }).run(), /independent live external providers/);
  const out = await mock({ rows, data }, yelp).run(paired);
  assert.equal(out.google_maps.reviews, 40);
  assert.equal(out.google_maps.undated, 0);
  assert.equal(out.google_maps.recent?.last_day, '2026-07-20');
  assert.equal(out.meta.upstream_cost_usd, 0.00029);
  await assert.rejects(mock({ rows: [{ ...rows[0], place_id: 'wrong' }], data }).run(), RecipeUpstreamError);
  await assert.rejects(mock({ rows, data: { ...data, meta: { ...meta, blocked: true } } }).run(), RecipeUpstreamError);
  const partial = await mock({ rows, data: { ...data, meta: { ...meta, partial: true } } }, yelp).run(paired);
  assert.match(partial.limitations.join(' '), /partial/i);
});

test('R10 uses the fixed-price Maps body and Yelp query, disjoint sample dates, known replies and live-hours service', async () => {
  const fixture = mock([...maps].reverse(), yelp);
  const out = await fixture.run(full);
  assert.equal(r10.priceUsd, 0.15);
  assert.equal(r10.upstreamCostCapUsd, 0.005);
  assert.deepEqual(fixture.calls, [
    ['google_maps_reviews', { place, sort: 'newest', limit: 40 }],
    ['yelp_reviews', { place_id: yelpId, sortby: 'date_desc', num: 40 }],
  ]);
  assert.deepEqual(fixture.urls.sort(), ['https://date.nager.at/api/v3/PublicHolidays/2026/US', full.official_url]);
  assert.deepEqual(fixture.calls.map(([key]) => {
    const spec = RECIPE_INGREDIENTS[key];
    return [spec.provider, spec.endpoint, spec.pricingModel, spec.inputMode, spec.unitUsd];
  }), [['crawl4ai', '/google/maps-reviews', 'PER_CALL', 'body', 0.00014],
    ['litescrape', '/yelp/reviews', 'PER_CALL', 'queryParams', 0.00015]]);
  assert.equal(out.meta.upstream_cost_usd, 0.00029);
  assert.equal(out.verdict, 'REVIEW_SPIKE');
  assert.equal(out.google_maps.low_star_change_pp, 100);
  assert.equal(out.google_maps.recent?.first_day, '2026-07-18');
  assert.equal(out.google_maps.earlier?.last_day, '2026-07-17');
  assert.equal(out.google_maps.recent?.replies_known, 2);
  assert.equal(out.google_maps.recent?.reply_rate_pct, 50);
  assert.equal(out.google_maps.earlier?.reply_rate_pct, 66.67);
  assert.equal(out.google_maps.replies_known, 5);
  assert.equal(out.google_maps.reply_rate_pct, 60);
  assert.equal(out.google_maps.unanswered_low_stars, 1);
  assert.deepEqual(out.google_maps.complaints, { service: 1, wait: 1, billing: 1, hours: 1 });
  assert.equal(out.yelp?.reviews, 1);
  assert.equal(out.yelp?.reply_rate_pct, null);
  assert.equal(out.yelp?.low_star_change_pp, null);
  assert.equal(out.hours?.verdict, 'HOLIDAY_VERIFICATION_REQUIRED');
  assert.equal(out.hours?.official_window, '08:00-16:00');
  assert.equal(out.hours?.holiday, 'Christmas Day');
  assert.equal(out.hours?.holiday_risk, true);
  assert.equal(out.meta.sources_succeeded, 4);
  assert.equal(out.data_freshness.google_fetched_at, fetchedAt);
});

test('R10 excludes wrong branches, duplicate and conflicting reviews, invalid ratings and ambiguous date order', async () => {
  const sameDay = maps.map(r => ({ ...r, date: '2026-07-01' }));
  const fixture = mock({ data: { reviews: [...sameDay, sameDay[0], { ...sameDay[1], rating: 4 },
    { ...maps[0], place_id: 'other-branch' }, { ...maps[0], rating: '1/5' },
    { ...maps[0], review_id: 'future', date: '2030-12-25' },
    { ...maps[0], review_id: 'invalid', date: '2026-02-30' }] } }, yelp);
  const out = await fixture.run(paired);
  assert.equal(fixture.calls.length, 2);
  assert.equal(fixture.urls.length, 0);
  assert.equal(out.meta.upstream_cost_usd, 0.00029);
  assert.equal(out.google_maps.reviews, 7);
  assert.equal(out.google_maps.excluded, 5);
  assert.equal(out.google_maps.undated, 2);
  assert.equal(out.google_maps.low_star_change_pp, null);
  assert.equal(out.verdict, 'INSUFFICIENT_DATED_REVIEWS');
  assert.equal(out.hours, null);
  assert.equal(out.yelp?.reviews, 1);
  assert.match(out.limitations.join(' '), /Hours not checked/);
});

test('R10 degrades on optional outages without using another merchant’s ratings or opening hours', async () => {
  await assert.rejects(mock([maps[0]], undefined, null).run(full), /independent live external providers/);
  const out = await mock([maps[0]], yelp, null).run(full);
  assert.equal(out.hours, null);
  assert.equal(out.yelp?.reviews, 1);
  assert.equal(out.data_freshness.yelp_fetched_at, fetchedAt);
  assert.equal(out.verdict, 'VERIFY_HOURS');
  assert.equal(out.sources.filter(s => s.status === 'UNAVAILABLE').length, 2);
  assert.match(out.limitations.join(' '), /calendar unavailable/);
  const wrong = await mock([maps[0]], { ...yelp, search_parameters: { place_id: 'other-yelp' } }, '98').run(full);
  assert.equal(wrong.yelp, null);
  assert.equal(wrong.data_freshness.yelp_fetched_at, null);
  assert.match(wrong.limitations.join(' '), /Yelp unavailable/);
  assert.equal(wrong.sources.find(s => s.source.endsWith('/yelp/reviews'))?.status, 'UNAVAILABLE');
  assert.equal(wrong.hours?.official_window, null);
  assert.equal(wrong.hours?.verdict, 'INSUFFICIENT_EVIDENCE');
  assert.ok(wrong.hours?.reasons.includes('BRANCH_ID_MISMATCH'));
  assert.equal(wrong.meta.upstream_cost_usd, 0.00029);
});

test('R10 rejects URL injection, wrong region and invalid dates before execution', () => {
  for (const official_url of ['http://example.org', 'https://127.0.0.1', 'https://[::1]', 'https://localhost',
    'https://a.local', 'https://a:b@public.example', 'file:///etc/passwd', 'https://example.org:8080'])
    assert.equal(r10.inputSchema.safeParse({ ...full, official_url }).success, false, official_url);
  for (const patch of [{ place_id: 'https://evil.example' }, { yelp_place_id: 'http://localhost' },
    { subdivision_code: 'GB-SCT' }, { target_date: '2026-02-29' }, { business_name: undefined }, { target_date: undefined }])
    assert.equal(r10.inputSchema.safeParse({ ...full, ...patch }).success, false);
});

test('R10 requires matching primary evidence, enforces fixed retrieval bounds and rejects excess costs', async () => {
  for (const bad of [undefined, [], [{ ...maps[0], place_id: 'wrong' }], [{ text: 'fine', rating: 3 }],
    { place_id: 'wrong', reviews: maps }, { sort: 'relevant', reviews: maps }, { error: 'down', reviews: maps }])
    await assert.rejects(mock(bad).run(), RecipeUpstreamError);
  await assert.rejects(mock(maps, undefined, '12', 0.006).run(), RecipeUpstreamError);
  const huge = Array.from({ length: 200 }, (_, i) => ({ ...maps[0], review_id: String(i), text: '文'.repeat(5000) }));
  const report = await mock(huge, yelp).run(paired);
  assert.equal(report.google_maps.reviews, 40);
  assert.equal(report.google_maps.excluded, 160);
});

test('R10 isolates shared-phone branches when street, city or branch number conflicts', async () => {
  const phone = '+1 512-555-0100';
  const google = { place_id: place, reviews: maps.map(m => ({ ...m, rating: 5 })), phone,
    address: '100 Main Street, Austin, TX 78701', branch_number: '12' };
  for (const conflicting of [{ address: '999 Oak Blvd, Dallas, TX 75201', phone },
    { address: '100 Main Street, Dallas, TX 75201' }, { branch_number: '11', phone }]) {
    const other = { ...yelp, ...conflicting, reviews: maps.map(({ place_id: _, ...m }) => m) };
    const isolated = await mock(google, other).run(full);
    assert.equal(isolated.yelp, null);
    assert.notEqual(isolated.verdict, 'REVIEW_SPIKE');
    assert.equal(isolated.sources.find(s => s.source.endsWith('/yelp/reviews'))?.status, 'UNAVAILABLE');
    await assert.rejects(mock(google, other).run(paired), /independent live external providers/);
  }
});
