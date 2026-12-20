import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createComboRuntime } from '../src/combos/orchestrator.js';
import { cardBidGradingCalcTool } from '../src/combos/tools/card-bid-grading-calc.js';
import { vehicleRecallFuelRoiTool } from '../src/combos/tools/vehicle-recall-fuel-roi.js';
import type { AppRuntime } from '../src/core/runtime.js';
import { wave23 } from '../src/products/wave23/index.js';
import { HtsStore } from '../src/tools/cn-us-landed-cost/hts-store.js';

const cases = new Map(wave23.flatMap(tool => tool.scenarios.map(s => [s.id, { tool, data: s.payload }] as const)));
function example(id: string) {
  return structuredClone(cases.get(id)!.data) as Record<string, any>;
}
async function run(id: string, data = example(id)) {
  const { tool } = cases.get(id)!;
  const input = tool.inputSchema.parse(data);
  const htsStore = id === 'B048' ? new HtsStore(':memory:') : undefined;
  try {
    const result = await tool.execute({ htsStore } as AppRuntime, input);
    assert.equal(result.upstreamCostUsd, 0);
    return result.output as Record<string, any>;
  } finally {
    htsStore?.close();
  }
}

test('Wave 2–3: 13 independent products map 38 unique offline scenarios to validated outputs', async () => {
  assert.deepEqual(wave23.map(t => t.index), Array.from({ length: 13 }, (_, i) => i + 26));
  assert.equal(cases.size, 38);
  assert.equal(wave23.flatMap(t => t.scenarios).length, cases.size);
  for (const tool of wave23) {
    assert.ok(tool.inputSchema.safeParse(tool.inputExample).success, tool.slug);
    assert.equal(tool.inputSchema.safeParse({}).success, false, tool.slug);
    assert.equal(tool.catalog.priceUsd, tool.creditsPerCall / 100);
  }
  for (const id of cases.keys()) assert.ok(Object.keys(await run(id)).length > 0, id);
});

test('#26: filter old versions and duplicates, require mapped releases, exclude resolved complaints', async () => {
  const data = example('C02');
  assert.equal((await run('C02')).higher_low_star_share, 'ios-JP');
  data.stores[1].reviews[0].version = 'old';
  data.stores[1].reviews.push(data.stores[1].reviews[1]);
  assert.equal((await run('C02', data)).comparison, 'INSUFFICIENT_REVIEWS');
  data.stores[1].version = 'other';
  assert.equal((await run('C02', data)).gap_pp, null);
  assert.deepEqual((await run('B031')).stores[1].missing_features, ['offline']);
  const android = example('B089');
  assert.equal((await run('B089')).stores[0].complaints[0].count, 1);
  android.stores[0].reviews[3].resolved = true;
  assert.equal((await run('B089', android)).stores[0].complaints[0].count, 0);
});

test('#27: second-pass aliases can close a gap while incompatible parts and wrong versions cannot', async () => {
  assert.equal((await run('B013')).verdict, 'WITHDRAW_GAP');
  assert.equal((await run('B065')).verdict, 'SAMPLED_GAP_REVIEW');
  assert.equal((await run('B017', { ...example('B017'), model: 'B3' })).verdict, 'SAMPLED_GAP_REVIEW');
  assert.deepEqual((await run('B099')).second_hits, []);
  assert.equal((await run('B107')).verdict, 'SECOND_SEARCH_REQUIRED');
});

test('#28: restrict comparisons to deliverable, public offers of the same variant and pack', async () => {
  const { results } = await run('B074');
  assert.equal(results[0].delivered_delta, -3);
  assert.equal(results[1].delivered_delta, null);
  const data = example('B074');
  data.channels[0].pack = 1;
  assert.equal((await run('B074', data)).verdict, 'NO_COMPARABLE_OFFER');
  assert.equal((await run('B087')).results[1].decision, 'PICKUP');
  assert.equal((await run('B051', { ...example('B051'), needed_by: '2027-01-01' })).results[0].decision, 'CHECK_DEADLINE');
});

test('#29: group reproduced blockers, filter patched releases and keep absent tags unconfirmed', async () => {
  const data = example('B034');
  data.reports.push({ ...data.reports[0], source: 'issue-2' });
  const out = await run('B034', data);
  assert.equal(out.blockers.length, 1);
  assert.equal(out.blockers[0].sources.length, 2);
  assert.equal(out.docs_coverage_pct, 100);
  assert.equal((await run('B093')).blockers.length, 0);
  assert.equal((await run('B102', { ...example('B102'), cloud_only: false })).release, 'UNCONFIRMED');
  assert.equal((await run('B102', { ...example('B102'), target: '3.0.0-rc.1' })).release, 'PRERELEASE');
});

function unpack(out: Record<string, any>) {
  assert.equal(out.packed.encoding, 'base64-3bit-msb');
  assert.equal(out.packed.data.length, Math.ceil(out.incoming_count / 2));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  return Array.from({ length: out.incoming_count }, (_, i) => {
    const v = alphabet.indexOf(out.packed.data[i >> 1]);
    assert.ok(v >= 0);
    return out.packed.legend[i % 2 ? v & 7 : v >> 3];
  });
}

test('#30: 2,000 baseline and incoming rows, exact identity only, net savings after price', async () => {
  const data = example('C10');
  const rows = Array.from({ length: 2000 }, (_, i) => ({ source: 'maps', place_id: String(i) }));
  data.baseline = rows;
  data.incoming = rows.map((_, i) => ({ source: 'maps', place_id: String(i + 1200) }));
  const out = await run('C10', data);
  assert.equal(out.duplicate_count, 800);
  assert.equal(out.new_count, 1200);
  assert.equal(out.review_count, 0);
  assert.deepEqual(unpack(out), [...Array(800).fill('DUPLICATE'), ...Array(1200).fill('NEW')]);
  assert.ok(Buffer.byteLength(JSON.stringify(out)) < 1500);
  assert.equal(out.net_savings_after_api_usd, 71.96);
  await assert.rejects(run('C10', { ...data, incoming: [...rows, rows[0]] }), /2000/);
  const other = await run('B026');
  assert.deepEqual(other.review.map((r: { reason: string }) => r.reason), ['VERIFY_SAME_BRANCH', 'POSSIBLE_MOVE']);
  assert.equal(other.avoided_usd, 0);
});

test('#30: odd-size packed results retain every review reason without manufacturing a padding row', async () => {
  const input = example('B026');
  const same = input.baseline[0];
  const pattern = [same, { source: 'maps' }, ...input.incoming, { ...same, lat: 31, place_id: 'other' }];
  input.incoming = [...Array.from({ length: 399 }, () => pattern).flat(), { source: 'maps', place_id: 'new' }, same];
  const out = await run('B026', input);
  assert.equal(out.incoming_count, 1997);
  assert.deepEqual(unpack(out), [...Array.from({ length: 399 }, () =>
    ['DUPLICATE', 'MISSING_ID', 'VERIFY_SAME_BRANCH', 'POSSIBLE_MOVE', 'AMBIGUOUS_CONTACT']).flat(), 'NEW', 'DUPLICATE']);
  assert.equal(out.review_count, 1596);
  assert.equal(out.duplicate_count, 400);
  assert.equal(out.new_count, 1);
});

test('#31: HTS candidates and rounded billing units use the local release. Missing fees stay unknown', async () => {
  const result = await run('B048');
  assert.ok(result.candidates.some((r: { code: string }) => r.code.replaceAll('.', '') === '9504400000'));
  assert.equal(result.queries[0].within_budget, false);
  assert.equal(result.queries[1].estimated_usd, 1.5);
  assert.equal(result.purchase_made, false);
  const data = example('B048');
  delete data.fee;
  assert.equal((await run('B048', data)).queries[0].estimated_usd, null);
});

test('#32: crawler-specific root rules, JSON-LD extraction, redirects, soft 404, SSRF and source outage', async () => {
  const data = example('B062');
  const out = await run('B062');
  assert.equal(out.root_access[0].signal, 'ROOT_BLOCKED');
  assert.equal(out.root_access[1].signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.deepEqual(out.json_ld_types, ['Organization']);
  data.snapshot.llms.body = '<html>Oops</html>';
  data.snapshot.robots.status = 302;
  const bad = await run('B062', data);
  assert.equal(bad.files.robots, 'REDIRECT');
  assert.equal(bad.files.llms, 'INVALID_OR_EMPTY');
  assert.equal(bad.root_access[0].signal, 'UNKNOWN');
  await assert.rejects(run('B062', { domain: '127.0.0.1', live: true }), /public hostname/);
  await assert.rejects(run('B062', { domain: 'example.com', snapshot: {
    dns_public: null, rdap: 'UNAVAILABLE', robots: null, llms: null, home: null, sitemap: null,
  } }), { httpStatus: 503 });
});

test('C12: dealer proceeds first, then haircut. Never request an unlocked paid fallback', async () => {
  const tool = cardBidGradingCalcTool;
  const runtime = await createComboRuntime({
    runMonid: async () => assert.fail('paid route must not be called'),
    fetchImpl: async url => ({
      ok: true, status: 200, finalUrl: url, truncated: false, contentType: 'application/json',
      bodyText: JSON.stringify(url.includes('tcgdex') ? { name: 'Umbreon VMAX', localId: '215' } : { rates: { CNY: 7.25 } }),
    }),
  });
  try {
    const { output } = await tool.execute(tool.inputSchema.parse(tool.inputExample), runtime.context);
    const pricing = output.pricing as Record<string, number>;
    assert.equal(pricing.max_bid_ceiling_usd, 912.26);
    assert.equal(pricing.net_anchor_usd, 1036.66);
    const fees = { ...tool.inputExample, shipping_cost_usd: 10, return_loss_pct: 2 };
    const after = await tool.execute(tool.inputSchema.parse(fees), runtime.context);
    assert.equal((after.output.pricing as Record<string, number>).max_bid_ceiling_usd, 882.43);
    await assert.rejects(tool.execute(tool.inputSchema.parse({ ...fees, sold_comps: undefined }), runtime.context), { code: 'COMPS_REQUIRED' });
  } finally { runtime.close(); }
});

test('#33: require a pinned realized-sale envelope and reject duplicate comps and wrong card numbers', async () => {
  const input = example('C12');
  const a = input.analysis;
  // AnyAPI /ebay.accepted_offers: prices are numbers, shipping is formatted text, and timestamps are seconds.
  const items = a.sold_comps.map((r: Record<string, unknown>) => ({
    itemId: r.item_id, title: r.title, soldPrice: r.price_usd, soldCurrency: 'USD',
    shippingCost: '$8.50', soldUtc: Date.parse('2026-11-19T12:00:00Z') / 1000, unitsSold: 1,
  }));
  delete a.sold_comps;
  a.accepted_offers = { as_of: '2026-11-20', source: { id: 'compsapi' }, output: { found: true, data: { items } } };
  const quote = await run('C12', input);
  assert.equal(quote.verdict, 'BID_CEILING_COMPUTED');
  assert.equal(quote.pricing.sold_median_usd, 1218.50);
  items[4].title = 'Aurora 1215/1400 PSA 10';
  items.push(items[0], { ...items[0], itemId: 'stale', soldUtc: 1 }, { ...items[0], itemId: 'multi', unitsSold: 2 },
    { ...items[0], itemId: 'wrong-usd', soldCurrency: 'JPY' });
  const thin = await run('C12', input);
  assert.equal(thin.pricing.max_bid_ceiling_usd, null);
  assert.equal(thin.comps_audit.sold_rejected, 5);
  a.accepted_offers.source.id = 'other';
  await assert.rejects(run('C12', input));
});

test('#33: account for unsold pieces, repair costs and uncertain product matching', async () => {
  const box = await run('B038');
  assert.equal(box.box.loss_if_unsold_usd, 42.12);
  assert.equal(box.box.minimum_each_usd, 19.37);
  assert.equal((await run('B059')).spread.margin_usd, null);
  assert.ok((await run('B095')).spread.margin_usd < 0);
  assert.ok((await run('B039')).reissue.relative_change_pp < 0);
});

test('#34: sample dimensions, creator de-duplication, rights and release timing are independent', async () => {
  assert.equal((await run('B014')).sample.shortfall, 3);
  assert.equal((await run('B106')).target_authors, 2);
  assert.equal((await run('B018')).catalog, 'DETAIL_ONLY');
  assert.equal((await run('B050')).markets.length, 2);
  assert.equal((await run('B037')).verdict, 'HOLD_FOR_RIGHTS');
  const window = example('B041');
  assert.equal((await run('B041')).verdict, 'REVIEW_STOCKOUT');
  window.release.as_of = '2026-10-01';
  assert.equal((await run('B041', window)).verdict, 'PRE_LAUNCH');
});

test('#35: scan severe campaigns past the twentieth row in both the prototype and main API', async () => {
  const input = example('C03');
  const recall = input.nhtsa_campaigns[0];
  input.nhtsa_campaigns = Array.from({ length: 21 }, (_, i) => ({ ...recall, campaign_id: 'A' + i, park_it: i === 20 }));
  assert.equal((await run('C03', input)).verdict, 'URGENT_VERIFY_BEFORE_USE');
  input.nhtsa_campaigns[20].repair_receipt = 'Document 5';
  assert.equal((await run('C03', input)).verdict, 'VERIFY_VIN_AND_RECEIPTS');
  const tool = vehicleRecallFuelRoiTool;
  const runtime = await createComboRuntime({ fetchImpl: async url => ({
    ok: true, status: 200, finalUrl: url, truncated: false, contentType: 'application/json',
    bodyText: JSON.stringify({ results: Array.from({ length: 21 }, (_, i) => ({ NHTSACampaignNumber: 'A' + i, parkIt: i === 20 ? true : 'false' })) }),
  }) });
  try {
    const { output } = await tool.execute(tool.inputSchema.parse(tool.inputExample), runtime.context);
    assert.equal(output.severe_hazard_recalls, 1);
    assert.equal((output.recalls as { campaign_number: string }[])[0]!.campaign_number, 'A20');
  } finally { runtime.close(); }
});

test('#35: pre-recall timeline, no EV payback, odometer filtering and missing evidence', async () => {
  const data = example('B070');
  data.complaints.push(data.complaints[0]);
  assert.deepEqual((await run('B070', data)).complaint_signals[0], {
    component: 'brakes', independent_reports: 2, campaign_date: '2026-03-15', lead_days: 14,
  });
  assert.equal((await run('B007')).energy[1].payback_years, null);
  const auction = example('B082');
  auction.comparables[0].miles += 8000;
  assert.equal((await run('B082', auction)).price_check.matches, 0);
  await assert.rejects(run('B082', { ...auction, nhtsa_campaigns: null }), { httpStatus: 503 });
});

test('#36: separate exact GTIN, distinct lot and negative allergen claims', async () => {
  const input = example('C06');
  const out = await run('C06');
  assert.deepEqual(out.listing_gaps, ['milk']);
  assert.equal(out.notice_matches[0].signal, 'GTIN_AND_LOT');
  input.lot = 'L-1';
  input.listing = 'Milk-free spread, hazelnuts and soy';
  const other = await run('C06', input);
  assert.equal(other.notice_matches[0].signal, 'OTHER_LISTED_LOT');
  assert.deepEqual(other.conflicting_claims, ['milk']);
  await assert.rejects(run('C06', { ...input, barcode: '3017620422004' }), /Invalid GTIN/);
});

test('#37: distinguish wrong artist and missing ISRC from a verified match', async () => {
  const { results } = await run('B053');
  assert.equal(results[0].state, 'MATCH');
  assert.deepEqual(results[1].flags, ['VERSION_CONFLICT', 'ARTIST_PAGE_CONFLICT']);
  assert.equal(results[2].state, 'TITLE_CANDIDATE');
  assert.deepEqual(results[2].flags, []);
});

test('#38: polygon, timezone, alert period, unavailable sources and missing zones', async () => {
  const data = example('B025');
  assert.equal((await run('B025')).verdict, 'URGENT_REVIEW');
  assert.equal((await run('B025', { ...data, venue: [-98.1, 30.25] })).verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  assert.equal((await run('B025', { ...data, nws_alerts: null })).verdict, 'UNKNOWN');
  data.nws_alerts[0].geometry = null;
  assert.equal((await run('B025', data)).verdict, 'UNKNOWN');
  data.nws_alerts[0].ugc = ['TXZ192'];
  assert.equal((await run('B025', { ...data, ugc: ['TXZ192'] })).hits[0].match, 'ZONE');
  data.nws_alerts[0].onset = '2026-06-02T01:00:00Z';
  data.nws_alerts[0].expires = '2026-06-02T02:00:00Z';
  assert.equal((await run('B025', data)).verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  await assert.rejects(run('B025', { ...data, time_zone: 'Not/AZone' }), /Invalid time zone/);
});

function compactDetail(out: Record<string, any>) {
  assert.ok(Buffer.byteLength(JSON.stringify(out)) <= 3072);
  assert.ok(out.compact?.decode);
  return out.compact;
}

test('large #28 output restores all signed price pairs and excludes non-comparable rows', async () => {
  const data = example('B074');
  data.channels = Array.from({ length: 200 }, (_, i) => ({
    ...data.channels[0], seller: 'store-' + i, checkout: i / 2, shipping: i % 5, member_only: i === 16,
  }));
  const compact = compactDetail(await run('B074', data));
  assert.deepEqual(compact.unmatched, { MEMBERS_ONLY: [16] });
  const bytes = Buffer.from(compact.deltas, 'base64');
  assert.equal(bytes.length, 1990);
  let cursor = 0;
  for (const [i, row] of data.channels.entries()) {
    if (i === 16) continue;
    const delta = row.checkout - data.brand.checkout;
    assert.equal(bytes.readIntBE(cursor, 5) / compact.scale, delta);
    assert.equal(bytes.readIntBE(cursor + 5, 5) / compact.scale, delta + row.shipping);
    cursor += 10;
  }
});

test('large #29 and #34 output preserves issue groups and every retained author', async () => {
  const issues = example('B034');
  issues.reports = Array.from({ length: 250 }, (_, i) => ({
    ...issues.reports[0], signature: 'migration-' + Math.floor(i / 2), source: 'issue-' + i,
  }));
  issues.documented_signatures = ['migration-20'];
  const r = compactDetail(await run('B034', issues));
  assert.deepEqual(r.documented_groups, [20]);
  assert.deepEqual(r.groups, Array.from({ length: 125 }, (_, i) => [2 * i, 2 * i + 1]));
  const sample = example('B014');
  sample.evidence = Array.from({ length: 300 }, (_, i) => ({
    ...sample.evidence[0], id: 'feedback-' + i, market: i % 2 ? 'CA' : 'US', author: 'user-' + i,
  }));
  const compact = compactDetail(await run('B014', sample));
  assert.deepEqual(compact.evidence_by_market, [0, 1].map(n => Array.from({ length: 150 }, (_, i) => 2 * i + n)));
});

test('large #36 output preserves lot matches and missing evidence. Large #37 output retains combined identity conflicts', async () => {
  const food = example('C06');
  food.openfda = Array.from({ length: 100 }, (_, i) => ({
    ...food.openfda[0], recall_number: 'notice-' + i, lots: i === 1 ? [] : i === 2 ? ['OTHER'] : ['L-12'],
  }));
  const notices = compactDetail(await run('C06', food)).notices_by_signal;
  assert.deepEqual(notices.OTHER_LISTED_LOT, [2]);
  assert.deepEqual(notices.REVIEW_LOT, [1]);
  assert.deepEqual(notices.GTIN_AND_LOT, [0, ...Array.from({ length: 97 }, (_, i) => i + 3)]);
  const data = example('B053');
  data.listings = Array.from({ length: 400 }, (_, i) => ({ ...data.listings[i % 3], track_id: 'id-' + i }));
  const c = compactDetail(await run('B053', data));
  assert.equal(c.codes.length, 400);
  for (const [i, code] of c.codes.entries()) {
    assert.equal(c.states[code & 7], i % 3 === 2 ? 'TITLE_CANDIDATE' : 'REVIEW');
    const flags = c.flags.filter((_: string, j: number) => code & (1 << (j + 3)));
    assert.deepEqual(flags, [['MULTIPLE_TRACK_IDS'], ['VERSION_CONFLICT', 'ARTIST_PAGE_CONFLICT', 'MULTIPLE_TRACK_IDS'], []][i % 3]);
  }
});

test('large #38 output preserves each severe polygon, zone and unknown alert reference', async () => {
  const data = example('B025');
  data.ugc = ['TXZ192'];
  data.nws_alerts = Array.from({ length: 100 }, (_, i) => ({
    ...data.nws_alerts[0], id: 'alert-' + i, ugc: i === 0 ? ['TXZ192'] : [], geometry: i < 2 ? null : data.nws_alerts[0].geometry,
  }));
  const out = await run('B025', data);
  const compact = compactDetail(out);
  assert.equal(out.verdict, 'URGENT_REVIEW');
  assert.deepEqual(compact.zone, [0]);
  assert.deepEqual(compact.unresolved, [1]);
  assert.deepEqual(compact.polygon, Array.from({ length: 98 }, (_, i) => i + 2));
});
