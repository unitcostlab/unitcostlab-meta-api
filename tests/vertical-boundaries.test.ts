import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import type { defineProduct } from '../src/products/define.js';
import { musicAudit, outdoor } from '../src/products/wave23/catalog-events.js';
import { collectibles } from '../src/products/wave23/collectibles.js';
import { customs, places } from '../src/products/wave23/commerce.js';
import { upgrades } from '../src/products/wave23/research.js';
import { foods, vehicles } from '../src/products/wave23/safety.js';
import { readiness } from '../src/products/wave23/site.js';
import { sourcing } from '../src/products/wave23/sourcing.js';
import { HtsStore } from '../src/tools/cn-us-landed-cost/hts-store.js';

async function run<T extends ReturnType<typeof defineProduct>>(tool: T, payload: unknown, htsStore?: HtsStore) {
  const { output, upstreamCostUsd } = await tool.execute({ htsStore } as AppRuntime, tool.inputSchema.parse(payload));
  assert.equal(upstreamCostUsd, 0);
  return output as T['outputSchema']['_output'];
}

test('#29 the earliest fix is not necessarily the first patch to retest', async () => {
  const data = upgrades.inputSchema.parse(upgrades.inputExample);
  data.registry = ['3.1.0', '3.0.2', '3.0.0', '3.0.1', '3.0.1-rc.1'];
  const report = data.reports[0]!;
  data.reports.push(
    { ...report, affected: '3.0.1', signature: 'follow-up regression', fixed: '3.0.2' },
    { ...report, affected: '>=2', signature: 'legacy error' },
    { ...report, reproduced: false },
  );
  const out = await run(upgrades, data);
  assert.equal(out.migration.action, 'RETEST_PATCH');
  assert.equal(out.migration.retest_patch, '3.0.2');
  assert.deepEqual(out.migration.excluded_by_reason, { OTHER_VERSION: 1, PREEXISTING: 1, NOT_REPRODUCED: 1 });
  data.registry = ['3.1.0', '3.0.1', '3.0.0'];
  assert.equal((await run(upgrades, data)).migration.retest_patch, null);
  assert.equal((await run(upgrades, { ...data, reports: [] })).migration.action, 'COLLECT_MIGRATION_EVIDENCE');
});

test('#29 public npm verification binds package and version, fails closed and never guesses from a private snapshot', async t => {
  const { registry, ...rest } = upgrades.inputExample;
  const data = { ...rest, verify_npm: true };
  const calls: string[] = [];
  let wrong = false;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    const latest = url.endsWith('/latest');
    return Response.json({ name: wrong ? 'different' : 'sample-ui', version: latest ? '3.0.1' : '3.0.0', deprecated: !latest });
  });
  assert.equal(upgrades.inputSchema.safeParse({ ...data, registry }).success, false);
  assert.equal(upgrades.inputSchema.safeParse({ ...data, package: '../other' }).success, false);
  const { migration } = await run(upgrades, data);
  assert.equal(migration.evidence, 'NPM');
  assert.equal(migration.action, 'REPLACE_DEPRECATED_TARGET');
  assert.equal(migration.retest_patch, '3.0.1');
  assert.deepEqual(calls.sort(), ['https://registry.npmjs.org/sample-ui/3.0.0', 'https://registry.npmjs.org/sample-ui/latest']);
  wrong = true;
  await assert.rejects(run(upgrades, data), { httpStatus: 503 });
  assert.equal(calls.length, 4);
});

test('#30 incompatible locations under one ID never earn avoided fees, including a new batch in reverse order', async () => {
  const a = { place_id: 'p', source: 'directory', address: 'Kiosk 2' };
  const b = { ...a, address: 'Kiosk 7' };
  for (const pair of [[a, b], [b, a]]) {
    const data = { baseline: pair, incoming: [a], detail_cost_usd: 0.018 };
    const out = await run(places, data);
    assert.equal(out.break_even_duplicates, 3);
    assert.equal(out.avoided_usd, 0);
    assert.deepEqual(out.review, [{ row: 0, reason: 'CONFLICTING_ID' }]);
    const fresh = await run(places, { ...data, baseline: [], incoming: pair, detail_cost_usd: 0 });
    assert.equal(fresh.review_count, 2);
    assert.equal(fresh.break_even_duplicates, null);
  }
});

test('#30 count a skip only after checking ID freshness and location, regardless of snapshot order', async () => {
  const row = { source: 'directory', place_id: 'store', address: 'Suite 16' };
  const old = { ...row, verified_on: '2025-12-19' };
  const fresh = { ...row, verified_on: '2025-12-20' };
  const data = { incoming: [row, { ...row, address: 'Suite 5' }], refresh_before: '2025-12-20', detail_cost_usd: 0.01 };
  for (const baseline of [[row], [old], [row, old]]) {
    const out = await run(places, { ...data, baseline });
    assert.equal(out.avoided_usd, 0);
    assert.deepEqual(out.review, [{ row: 0, reason: 'REFRESH_ID' }, { row: 1, reason: 'POSSIBLE_MOVE' }]);
  }
  for (const baseline of [[old, fresh], [fresh, old]]) {
    const out = await run(places, { ...data, baseline });
    assert.deepEqual(out.duplicates, [0]);
    assert.equal(out.net_savings_after_api_usd, -0.03);
  }
  const batch = await run(places, { ...data, baseline: [old], incoming: Array(2000).fill(row) });
  assert.equal(batch.review_count, 2000);
  assert.ok(batch.packed);
  assert.equal(batch.packed.legend[7], 'REFRESH_ID');
  assert.equal(batch.packed.data, '/'.repeat(1000));
  assert.ok(Buffer.byteLength(JSON.stringify(batch)) < 1500);
});

test('#30 a middle observation cannot hide a move between opposite ends of an ID cluster', async () => {
  const spot = { source: 'map', place_id: 'cafe', lat: 30, lon: 0 };
  for (const coords of [[0, 0.0008, 0.0016], [0.0008, 0, 0.0016], [0.0016, 0.0008, 0]]) {
    const baseline = coords.map(lon => ({ ...spot, lon }));
    const out = await run(places, { baseline, incoming: [spot], detail_cost_usd: 0.019999999999999 });
    assert.deepEqual(out.review, [{ row: 0, reason: 'CONFLICTING_ID' }]);
    assert.equal(out.break_even_duplicates, 3);
  }
  const wrap = await run(places, { baseline: [{ ...spot, lon: -179.9999 }],
    incoming: [{ ...spot, lon: 179.9999 }], detail_cost_usd: 0.02 });
  assert.equal(wrap.duplicate_count, 1);
  assert.equal(wrap.break_even_duplicates, 2);
});

test('#31 source-country pricing separates the cash hold from settlement and rejects impossible splits', async t => {
  const hts = new HtsStore(':memory:');
  t.after(() => hts.close());
  const tendata = { as_of: '2026-12-20', tier_a_usd: 0.024, tier_b_usd: 0.016, standard_usd: 0.008 };
  const request = { description: 'playing cards', broad_total: 200, narrow_total: 100, budget_usd: 1, tendata };
  const worst = await run(customs, request, hts);
  assert.equal(worst.plan.action, 'VERIFY_SOURCE_SPLIT');
  assert.equal(worst.queries[1]?.estimated_usd, 2.4);
  assert.equal(worst.queries[1]?.within_budget, false);
  assert.equal(worst.plan.max_first_page_rows, 41);
  assert.equal(worst.plan.avoided_usd, null);
  const broad = { tierAUnits: 50, tierBUnits: 50, tierCUnits: 100 };
  const narrow = { tierAUnits: 5, tierBUnits: 10, tierCUnits: 85 };
  const mix = await run(customs, { ...request, tendata: { ...tendata, broad, narrow } }, hts);
  assert.equal(mix.queries[1]?.estimated_usd, 0.96);
  assert.equal(mix.plan.action, 'USE_NARROW');
  assert.equal(mix.plan.avoided_usd, 1.84);
  assert.equal(mix.plan.max_first_page_rows, 41);
  assert.equal(mix.purchase_made, false);
  assert.equal(customs.inputSchema.safeParse({ ...request, tendata: { ...tendata, narrow: broad } }).success, false);
  const mixed = { ...request, fee: { unit_usd: 0.1, rows_per_unit: 90 } };
  assert.equal(customs.inputSchema.safeParse(mixed).success, false);
  const flat = await run(customs, { ...mixed, tendata: undefined, broad_total: 150, budget_usd: 0.3 }, hts);
  assert.equal(flat.plan.action, 'BROAD_AT_SAME_COST');
  assert.equal(flat.plan.max_rows_under_budget, 270);
});

test('#31 no budget pass from rounding a quote down or rounding buying power up', async t => {
  const hts = new HtsStore(':memory:');
  t.after(() => hts.close());
  const data = { description: 'playing cards', broad_total: 4, narrow_total: 1 };
  for (const [budget_usd, unit_usd] of [[0.008, 0.0080004], [0.007999999999999, 0.008]] as const) {
    const out = await run(customs, { ...data, budget_usd, fee: { unit_usd, rows_per_unit: 1 } }, hts);
    assert.equal(out.queries[1]?.within_budget, false);
    assert.equal(out.plan.max_rows_under_budget, 0);
    assert.equal(out.plan.action, 'INSUFFICIENT_ADMISSION_BUDGET');
    assert.equal(out.plan.avoided_usd, null);
  }
  const empty = await run(customs, { ...data, budget_usd: 1, narrow_total: 0, fee: { unit_usd: 0.1, rows_per_unit: 1 } }, hts);
  assert.equal(empty.plan.action, 'REOPEN_BROAD');
  assert.equal(empty.plan.avoided_usd, null);
  const exact = await run(customs, { ...data, budget_usd: 0.3, narrow_total: 3, fee: { unit_usd: 0.1, rows_per_unit: 1 } }, hts);
  assert.equal(exact.plan.max_rows_under_budget, 3);
  assert.equal(exact.queries[1]?.within_budget, true);
  assert.equal(exact.plan.avoided_usd, 0.1);
});

test('#32 the most specific root rule wins, noindex and broken XML are separate from crawl permissions', async () => {
  const data = readiness.inputSchema.parse(readiness.inputExample);
  const s = data.snapshot!;
  s.robots!.body = 'User-agent: *\nAllow: /\nDisallow: /$\nUser-agent: GPTBot\nDisallow: /\nAllow: /';
  s.home!.body += '<meta content="follow, NOINDEX" name="robots">';
  s.sitemap = { status: 200, body: '<urlset><url></urlset>', truncated: false };
  const out = await run(readiness, data);
  assert.equal(out.root_access[0]?.signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.equal(out.root_access[1]?.signal, 'ROOT_BLOCKED');
  assert.deepEqual(out.decision, { action: 'REVIEW_ROOT_POLICY', bot: 'OAI-SearchBot', robots_line: 3 });
  assert.equal(out.indexing, 'META_NOINDEX');
  assert.equal(out.files.home_json_ld, 'PRESENT');
  assert.equal(out.files.sitemap, 'INVALID_OR_EMPTY');
  s.home!.truncated = true;
  assert.equal((await run(readiness, data)).indexing, 'UNKNOWN');
});

test('#32 look up the decisive robots line only in applicable groups and separate retries from changes', async () => {
  const data = readiness.inputSchema.parse(readiness.inputExample);
  const s = data.snapshot!;
  s.robots!.body = 'User-agent : GPTBot\rDisallow: /admin\rUser-agent: *\rDisallow: /';
  s.sitemap!.status = 200;
  s.sitemap!.body = '<sm:urlset xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9"/>';
  const first = await run(readiness, data);
  assert.equal(first.files.sitemap, 'PRESENT');
  assert.equal(first.root_access[0]?.signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.deepEqual(first.decision, { action: 'REVIEW_ROOT_POLICY', bot: 'OAI-SearchBot', robots_line: 4 });
  s.robots!.truncated = true;
  assert.deepEqual((await run(readiness, data)).decision, { action: 'RETRY_ROBOTS', bot: null, robots_line: null });
  s.robots!.truncated = false;
  s.robots!.body = 'User-agent: *\nAllow: /';
  s.home!.body += '<meta name="robots" content="none">';
  assert.equal((await run(readiness, data)).decision.action, 'REVIEW_META_NOINDEX');
  s.sitemap!.body = '<!DOCTYPE urlset><urlset/>';
  assert.equal((await run(readiness, data)).files.sitemap, 'INVALID_OR_EMPTY');
});

test('#33 calculate a counteroffer without letting the asking seller serve as evidence', async () => {
  const { analysis } = collectibles.inputSchema.parse(collectibles.inputExample);
  assert.equal(analysis.type, 'card');
  const out = await run(collectibles, { analysis: { ...analysis, seller_offer_usd: 950 } });
  assert.equal(out.negotiation?.action, 'COUNTER_AT_OR_BELOW_CEILING');
  assert.equal(out.negotiation?.required_reduction_usd, 77.88);
  assert.equal(out.negotiation?.downside_if_bought_usd, 41.05);
  const thin = await run(collectibles, { analysis: { ...analysis, seller_offer_usd: 1, ask_comps: analysis.ask_comps!.slice(1) } });
  assert.equal(thin.negotiation?.action, 'GET_MATCHED_SALES');
  assert.equal(thin.negotiation?.required_reduction_usd, null);
});

test('#33 remaining inventory cannot recover costs when each shipment loses money', async () => {
  const box = { type: 'box', selling_fee_pct: 10, return_loss_pct: 0, shipping_cost_usd: 3,
    box_cost_usd: 48, confirmed_sales_usd: [30], unsold_count: 6 };
  const at = async (planned_each_usd: number) => (await run(collectibles, { analysis: { ...box, planned_each_usd } })).sell_through;
  assert.deepEqual(await at(10), { action: 'TRACK_REQUIRED_SALES', net_each_usd: 6, required_units: 4,
    can_remain_unsold: 2, result_if_all_sold_usd: 12 });
  assert.equal((await at(6))?.required_units, null);
  assert.equal((await at(3))?.action, 'REPRICE_OR_BUNDLE');
});

test('#33 handle sub-cent platform fees before rounding the minimum gross resale price', async () => {
  const box = { type: 'box', box_cost_usd: 24, confirmed_sales_usd: [12.02], unsold_count: 1,
    selling_fee_pct: 13.25, return_loss_pct: 0, shipping_cost_usd: 3 };
  // 34.58 * .8675 - 6 = 23.99815. The displayed subtotal rounds to 24,
  // but only the next cent actually covers the entire case.
  const low = await run(collectibles, { analysis: { ...box, planned_each_usd: 22.56 } });
  assert.equal(low.box?.minimum_each_usd, 22.57);
  assert.equal(low.sell_through?.action, 'REPRICE_OR_REDUCE_COST');
  const enough = await run(collectibles, { analysis: { ...box, planned_each_usd: 22.57 } });
  assert.equal(enough.sell_through?.required_units, 1);
  assert.equal(enough.sell_through?.result_if_all_sold_usd, 0.01);
});

test('#33 remove both conflicting reissue observations before estimating inventory changes', async () => {
  const { analysis } = collectibles.inputSchema.parse(collectibles.scenarios.find(s => s.id === 'B039')!.payload);
  assert.equal(analysis.type, 'reissue');
  const sales = [...analysis.sales, { ...analysis.sales[0]!, usd: 1000 }, analysis.sales[1]!];
  for (const rows of [sales, sales.toReversed()]) {
    const out: typeof collectibles.outputSchema._output = await run(collectibles, { analysis: { ...analysis, sales: rows } });
    assert.equal(out.verdict, 'VERIFY_CONFLICTING_SALES');
    assert.equal(out.reissue?.conflicting_sale_ids, 1);
    assert.deepEqual(out.reissue?.sample_sizes, [1, 2, 2, 2]);
    assert.equal(out.reissue?.inventory_delta_usd, -141);
  }
});

test('#34 requests, praise and objections do not vote together. Check the upper tolerance too', async () => {
  const d = sourcing.inputSchema.parse(sourcing.inputExample);
  const sample_check = { ...d.sample_check!, maximum: 69, observed: 70 };
  const over = await run(sourcing, { ...d, sample_check });
  assert.equal(over.sample?.excess, 1);
  assert.equal(over.verdict, 'REVISE_SAMPLE');
  const praise = d.evidence.map(v => ({ ...v, kind: 'praise' }));
  assert.equal((await run(sourcing, { ...d, evidence: praise })).verdict, 'INSUFFICIENT_LOCAL_EVIDENCE');
  const evidence = [...d.evidence, { ...d.evidence[0], kind: 'objection', id: 'return' }];
  for (const order of [evidence, evidence.toReversed()]) {
    const result = await run(sourcing, { ...d, evidence: order });
    assert.equal(result.demand.requests, 1);
    assert.equal(result.demand.mixed_authors, 1);
    assert.equal(result.verdict, 'REVIEW_MIXED_FEEDBACK');
  }
});

test('#34 a stockout cannot override an out-of-tolerance sample or missing rights', async () => {
  const d = sourcing.inputSchema.parse(sourcing.inputExample);
  const release = { airing: '2026-10-01', as_of: '2026-10-14', official_launch: '2026-10-10', licensed_market: true, stock: 'out' };
  const sample_check = { ...d.sample_check!, minimum: 0.125, maximum: 0.15, observed: 0.124 };
  const under = await run(sourcing, { ...d, sample_check, release });
  assert.equal(under.window?.signal, 'REVIEW_STOCKOUT');
  assert.equal(under.verdict, 'REVISE_SAMPLE');
  assert.ok(Math.abs(under.sample!.shortfall! - 0.001) < 1e-12);
  const over = await run(sourcing, { ...d, sample_check: { ...sample_check, observed: 0.154 } });
  assert.ok(Math.abs(over.sample!.excess! - 0.004) < 1e-12);
  const hold = await run(sourcing, { ...d, sample_check, release: { ...release, licensed_market: false } });
  assert.equal(hold.verdict, 'CHECK_LICENSE');
});

test('#35 five years of energy savings cannot remove a stop-driving hold', async () => {
  const input = vehicles.inputSchema.parse(vehicles.inputExample);
  const out = await run(vehicles, { ...input, energy: [{ ...input.energy[0], ownership_years: 5 }] });
  assert.equal(out.energy[0]?.ownership?.recoverable_premium_usd, 4980);
  assert.equal(out.energy[0]?.break_even_miles, 48193);
  assert.equal(out.decision.action, 'HOLD_FOR_VIN_CHECK');
});

test('#36 do not treat traces or plant milk as a declaration and keep the lot hold independent', async () => {
  const data = { ...foods.inputExample, allergens: ['en:milk', 'en:sesame'],
    listing: 'Coconut milk. May contain traces of milk. Contains sesame.',
    openfda: [{ recall_number: 'all', barcodes: ['3017620422003'], lots: ['All lots'], status: 'Ongoing' }] };
  const out = await run(foods, data);
  assert.deepEqual(out.listing_gaps, ['milk']);
  assert.deepEqual(out.precaution_only, ['milk']);
  assert.equal(out.notice_matches?.[0]?.signal, 'ALL_LOTS');
  assert.equal(out.listing_action, 'VERIFY_DECLARATIONS');
  assert.equal(out.recall_action, 'CHECK_NOTICE_AND_PACKAGE');
  const neg = await run(foods, { ...data, listing: 'Free from milk and sesame. Contains soy.', openfda: null });
  assert.deepEqual(neg.conflicting_claims, ['milk', 'sesame']);
  assert.equal(neg.recall_action, 'GET_NOTICES');
  const absent = await run(foods, { ...data, allergens: [], openfda: [] });
  assert.equal(absent.listing_action, 'VERIFY_LABEL');
});

test('#36 precautionary factory statements and lot ranges need a package check', async () => {
  const data = foods.inputSchema.parse(foods.inputExample);
  const notice = data.openfda![0]!;
  for (const [verb, scope] of [['Manufactured', 'L-10 through L-18'], ['Processed', 'unknown'], ['Packed', 'L10-L18']] as const) {
    const out = await run(foods, { ...data, allergens: ['en:milk', 'en:sesame'],
      listing: verb + ' in a facility that also handles milk. Contains sesame.',
      openfda: [{ ...notice, lots: [scope] }] });
    assert.deepEqual(out.precaution_only, ['milk']);
    assert.deepEqual(out.listing_gaps, ['milk']);
    assert.equal(out.notice_matches?.[0]?.signal, 'REVIEW_LOT');
    assert.equal(out.recall_action, 'CHECK_NOTICE_AND_PACKAGE');
  }
});

test('#37 second ISRC for the same master needs review even after the first code matches', async () => {
  const d = musicAudit.inputSchema.parse(musicAudit.inputExample);
  const row = d.listings[0]!;
  const release = { ...d.release, artists: d.release.artists.slice(0, 1), isrc: 'us-abc-26-00001' };
  const other = { ...row, platform: 'STREAM A', track_id: 'second', isrc: 'USABC2600002' };
  const audit = (version: string) => run(musicAudit, { release, listings: [row, { ...other, version }] });
  const out = await audit('Studio');
  assert.equal(out.verdict, 'REVIEW_METADATA');
  assert.equal(out.corrections.action, 'VERIFY_MASTER_RECORDING');
  assert.deepEqual(out.results?.[1]?.flags, ['POSSIBLE_ISRC_SPLIT']);
  assert.equal((await audit('Remix')).verdict, 'MATCHED_MANIFEST');
});

test('#38 do not compare county to forecast zone, and reject a collapsed warning polygon', async () => {
  const data = outdoor.inputSchema.parse(outdoor.inputExample);
  const row = data.nws_alerts![0]!;
  const request = { ...data, ugc: ['TXC453'], nws_alerts: [{ ...row, geometry: null, ugc: ['TXZ192'] }] };
  assert.equal((await run(outdoor, request)).verdict, 'UNKNOWN');
  assert.equal((await run(outdoor, { ...request, ugc: ['TXZ193'] })).verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  const matching = await run(outdoor, { ...request, ugc: ['txz192'] });
  assert.deepEqual(matching.priority, { id: 'demo', severity: 'Severe',
    from: '2026-06-01T23:30:00.000Z', until: '2026-06-02T00:30:00.000Z' });
  const invalid = await run(outdoor, { ...data, ugc: ['missing'], nws_alerts: [{ ...row, geometry: null, ugc: ['missing'] }] });
  assert.equal(invalid.verdict, 'UNKNOWN');
  assert.equal(invalid.hit_count, 0);
  assert.equal(outdoor.inputSchema.safeParse({ ...data, nws_alerts: [{ ...row, geometry: {
    type: 'Polygon', coordinates: [[[0, 0], [1, 1], [2, 2], [0, 0]]],
  } }] }).success, false);
});

test('#38 official point lookup uses latitude first. A partial or failed response never becomes a clear result', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T22:59:00Z') });
  const { observed_at, nws_alerts, ...base } = outdoor.inputExample;
  const live = { ...base, live_nws: true };
  const body = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {
    id: 'alert', status: 'Actual', messageType: 'Update', event: 'Flood Warning', severity: 'Severe',
    onset: null, effective: '2026-06-01T22:45:00Z', expires: '2026-06-02T00:10:00Z',
  } }] };
  let next = async () => Response.json(body);
  const calls = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.weather.gov/alerts/active?status=actual&point=30.25,-97.75');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    return next();
  });
  assert.equal(outdoor.inputSchema.safeParse({ ...live, observed_at, nws_alerts }).success, false);
  const out = await run(outdoor, live);
  assert.equal(out.verdict, 'URGENT_REVIEW');
  assert.equal(out.priority?.from, '2026-06-01T23:00:00.000Z');
  assert.equal(out.hits?.[0]?.match, 'NWS_POINT');
  next = async () => Response.json({ ...body, pagination: { next: 'https://example.com/' } });
  await assert.rejects(run(outdoor, live), { httpStatus: 503 });
  next = async () => { throw new DOMException('time limit', 'TimeoutError'); };
  await assert.rejects(run(outdoor, live), { httpStatus: 503 });
  assert.equal(calls.mock.callCount(), 3);
});
