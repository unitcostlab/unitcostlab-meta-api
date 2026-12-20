import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { marketSamples } from '../src/core/market-samples.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { products } from '../src/products/registry.js';
import { purchasePresets } from '../src/products/purchase-presets.js';
import { wholesale } from '../src/products/wave1/wholesale.js';
import { returns } from '../src/products/wave1/returns.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { reviews } from '../src/products/wave1/reviews.js';
import { kyb } from '../src/products/wave1/kyb.js';
import { apps, gaps } from '../src/products/wave23/research.js';
import { channels } from '../src/products/wave23/commerce.js';
import { createHttpApp } from '../src/shells/http-server.js';

const memory = { ledgerDbPath: ':memory:', htsDbPath: ':memory:' };
const rt = createAppRuntime({ configOverrides: memory, marketSamples: {} });
after(() => rt.close());
const response = (url: string, data: unknown) => ({
  finalUrl: url, ok: true, status: 200, contentType: 'application/json', truncated: false, bodyText: JSON.stringify(data),
});

test('every #21–28 catalog task yields an offline decision within the 3 KiB example budget', async t => {
  t.mock.method(Date, 'now', () => Date.parse(rt.sanctionsStore.syncedAt));
  const catalog = getStudioToolCatalog().filter(p => p.index >= 21 && p.index <= 28);
  assert.equal(catalog.length, 8);
  for (const tool of catalog) {
    const product = products.find(p => p.index === tool.index)!;
    for (const scenario of tool.scenarios) {
      const input = product.inputSchema.parse(scenario.payload);
      assert.ok(!input.live && !input.web_check && !input.verify_ios_versions, scenario.taskSlug);
      const result = await product.execute(rt, input);
      assert.match(result.output.decision.action, /^[A-Z_]+$/, scenario.taskSlug);
      assert.equal(result.upstreamCostUsd, 0);
      assert.ok(result.responseBytes <= 3072, scenario.taskSlug);
    }
  }
});

test('#21 demand and cash can each reverse the choice, with exact breakpoints', async () => {
  const preset = wholesale.inputSchema.parse(purchasePresets[21]![0]!.payload);
  const tier = preset.tiers[0]!;
  // Net contribution is 9.75 per unit, 6.00 after reserving the target margin.
  const tiers = [{ ...tier, sellable_units: 100 }, { ...tier, moq: 200, sellable_units: 200, unit_quote: 20 }];
  const check = async (sales_cap_units?: number, landed_budget_usd?: number) =>
    wholesale.outputSchema.parse((await wholesale.execute(rt, { ...preset, tiers, sales_cap_units, landed_budget_usd })).output);
  const first = await check();
  assert.equal(first.decision.action, 'VERIFY_DEMAND');
  assert.equal(first.decision.tier_index, 0);
  assert.equal(first.decision.planned_profit_usd, null);
  assert.deepEqual(first.tiers.map(r => [r.landed_usd, r.target_units]), [[540, 90], [680, 114]]);
  assert.equal((await check(89)).decision.action, 'REDUCE_ORDER');
  assert.equal((await check(90)).decision.planned_profit_usd, 337.5);
  assert.equal((await check(100)).decision.tier_index, 0);
  assert.equal((await check(180, 679.99)).decision.tier_index, 0);
  assert.deepEqual((await check(180, 680)).decision,
    { action: 'SELECT_TIER', tier_index: 1, planned_sales: 180, planned_profit_usd: 1075 });
  assert.equal((await check(180, 539.99)).decision.action, 'HOLD_FOR_BUDGET');
});

test('#21 a counter in supplier currency clears the target on forward replay with reserves and US fees', async () => {
  const decks = wholesale.inputSchema.parse(purchasePresets[21]![0]!.payload);
  const us = wholesale.inputSchema.parse({ ...wholesale.inputExample, sales_cap_units: 180, landed_budget_usd: 1300 });
  for (const input of [decks, us]) {
    const { decision } = (await wholesale.execute(rt, input)).output;
    assert.equal(decision.action, 'RENEGOTIATE');
    const bid = decision.counter_offer!;
    assert.equal(bid.currency, 'CNY');
    assert.ok(bid.unit_quote < input.tiers[bid.tier_index]!.unit_quote);
    if (input === decks) assert.equal(bid.unit_quote, 25.7142);
    input.tiers[bid.tier_index]!.unit_quote = bid.unit_quote;
    const replay = (await wholesale.execute(rt, wholesale.inputSchema.parse(input))).output;
    assert.equal(replay.decision.tier_index, bid.tier_index);
    assert.ok(replay.tiers[bid.tier_index]!.target_units! <= (input.sales_cap_units ?? 80));
  }
});

test('#21 enumerate all tiers under 960 demand, price, FX and budget combinations and replay every counter', async () => {
  const base = wholesale.inputSchema.parse(wholesale.inputExample);
  const { us_duty_pct, us_chapter99, ...common } = base;
  const markets = [{ market: 'US', us_duty_pct, us_chapter99 }, { market: 'CA' }];
  let counters = 0;
  // The fixture keeps 74% of receipts, spends $2.20 per sale and targets 20%.
  // Use hundredths of a cent and the actual landed bill, independent of the
  // engine's rounded margin or computed minimum sales.
  for (const market of markets) for (const fx of [0.127301, 0.14, 0.1575]) for (const cents of [900, 1200, 1433, 1700]) {
    for (const cap of [0, 31, 48, 111, 180, 198, 250, 492]) for (const budget of [0, 500, 1300, 2000, 3500]) {
      const input = wholesale.inputSchema.parse({ ...common, ...market, sale_price: cents / 100,
        usd_per_quote_currency: fx, sales_cap_units: cap, landed_budget_usd: budget });
      const { decision, tiers } = wholesale.outputSchema.parse((await wholesale.execute(rt, input)).output);
      const eligible = tiers.flatMap((t, index) => {
        const sold = Math.min(t.sellable_units, cap);
        const profit = (cents * 74 - 22000) * sold - Math.round(t.landed_usd * 100) * 100;
        return t.landed_usd <= budget && profit >= cents * 20 * sold ? [{ index, profit, bill: t.landed_usd }] : [];
      }).sort((a, b) => b.profit - a.profit || a.bill - b.bill || a.index - b.index);
      assert.equal(decision.tier_index, eligible[0]?.index ?? null, JSON.stringify({ market, fx, cents, cap, budget }));
      if (decision.action !== 'RENEGOTIATE') continue;
      const bid = decision.counter_offer;
      assert.ok(bid);
      input.tiers[bid.tier_index]!.unit_quote = bid.unit_quote;
      const replay = await wholesale.execute(rt, wholesale.inputSchema.parse(input));
      assert.equal(replay.output.decision.action, 'SELECT_TIER');
      assert.equal(replay.output.decision.tier_index, bid.tier_index);
      counters++;
    }
  }
  assert.ok(counters > 0);
});

test('#22 a verified claim survives an earlier repost, one order cannot manufacture recurrence', async () => {
  const base = returns.inputSchema.parse(returns.inputExample);
  const ticket = { ...base.reports[1]!, inspection_confirmed: false, order_ref: 'opaque-a' };
  const buyer = { ...ticket, source: 'buyer' as const, id: 'message' };
  const copy = { ...ticket, source: 'creator' as const, id: 'echo', original_id: ticket.id, verified_order: false };
  for (const reports of [[copy, ticket, buyer], [buyer, ticket, copy]]) {
    const out = (await returns.execute(rt, { ...base, reports })).output;
    assert.equal(out.duplicates_removed, 1);
    assert.equal(out.decision.action, 'REVIEW');
    assert.equal(out.tickets[0]!.verified_reports, 1);
  }
  const repeated = (await returns.execute(rt, { ...base, reports: [ticket, { ...buyer, order_ref: 'opaque-b' }] })).output;
  assert.equal(repeated.decision.action, 'INSPECT_BATCH');
  assert.equal(repeated.tickets[0]!.reason, 'REPEATED_DEFECT');
  const conflict = (await returns.execute(rt, { ...base, reports: [
    { ...ticket, observed: 'broken' }, { ...ticket, observed: 'intact' },
  ] })).output;
  assert.equal(conflict.tickets[0]!.reason, 'CONFLICTING_REPORTS');
});

test('#22 contradictory observations on one order block both a rewrite and a batch accusation', async () => {
  const base = returns.inputSchema.parse(returns.inputExample);
  const ticket = { ...base.reports[0]!, issue: 'material' as const, expected: 'linen', observed: 'linen', order_ref: 'opaque' };
  const buyer = { ...ticket, id: 'feedback', source: 'buyer' as const, observed: 'nylon' };
  for (const reports of [[buyer, ticket], [ticket, buyer]]) {
    const { output } = await returns.execute(rt, { ...base, reports });
    assert.equal(output.decision.action, 'REVIEW');
    assert.equal(output.tickets[0].reason, 'CONFLICTING_REPORTS');
    assert.equal(output.tickets[0].verified_reports, 1);
  }
  const independent = await returns.execute(rt, { ...base, reports: [ticket, { ...buyer, order_ref: 'another' }] });
  assert.equal(independent.output.tickets[0].reason, 'BROKEN_PROMISE');
});

test('#23 inspect all exact DOI hits and distinguish a broken response from a missing paper', async () => {
  const doi = '10.1234/sample';
  const rows = [{ doi, pubTypeList: { pubType: ['Article'] } }, { doi, isRetracted: 'Y' }];
  for (const result of [rows, [...rows].reverse()]) {
    const signals = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
      data: url.includes('europepmc') ? { resultList: { result } } : {} }));
    assert.deepEqual(signals.map(r => r.signal), ['UNAVAILABLE', 'UNAVAILABLE', 'RETRACTED']);
  }
  await assert.rejects(fetchCitationRecords(doi, async () => ({ status: 'FOUND', data: {} })), { httpStatus: 503 });
});

test('#23 two official batch requests cover ten DOIs without copying a retraction to a linked preprint', async () => {
  const ids = Array.from({ length: 10 }, (_, i) => '10.1234/work-' + i);
  const works = ids.map((doi, i) => i ? { doi } : { doi, version_of: ids[1], endpoint: 'private-endpoint' });
  const urls: string[] = [];
  const runtime = { ...rt, citationRegistryFetcher: async (url: string) => {
    urls.push(decodeURIComponent(url));
    if (url.includes('crossref')) return response(url, { message: { items: ids.map((DOI, i) => ({
      DOI, title: ['Study'], ...(i === 1 && { 'updated-by': [{ type: 'retraction' }] }),
    })) } });
    return response(url, { resultList: { result: ids.map((doi, i) => ({
      doi, pubType: i === 1 ? 'Retracted Publication' : i === 2 ? 'Retraction of Publication' : 'Journal Article',
    })) } });
  } };
  const input = citation.inputSchema.parse({ works: [...works, works[0]], live: true });
  const out = citation.outputSchema.parse((await citation.execute(runtime, input)).output);
  assert.equal(urls.length, 2);
  assert.ok(urls.every(url => ids.every(id => url.includes(id)) && !url.includes('private-endpoint')));
  assert.equal(out.duplicate_dois, 1);
  assert.equal(out.decision.action, 'REVIEW_RETRACTION');
  assert.equal(out.decision.citation_index, 1);
  assert.deepEqual(out.decision.linked_to_flag, [0]);
  assert.deepEqual(out.citations.slice(0, 3).map(c => c.verdict), ['NO_FLAG_SEEN', 'RETRACTION_REVIEW', 'CHECK_NOTICE']);
  assert.equal(citation.inputSchema.safeParse({ works: [...works, { doi: '10.1234/over-limit' }], live: true }).success, false);
  assert.equal(citation.inputSchema.safeParse({ works: [{ doi: '10.1234/a/../b' }] }).success, false);
});

test('#24 a drop masked by the lifetime average can be exposed by the preceding equal window', async () => {
  const input = reviews.inputSchema.parse(reviews.inputExample);
  input.min_reviews = 5;
  input.window_days = 7;
  const branch = input.branches[0]!;
  branch.lifetime_rating = 3;
  branch.reviews = [1, 2, 2, 5, 5, 5, 5, 5, 5, 5].map((rating, i) => ({
    rating, review_id: 'row' + i, published_at: new Date(Date.parse(input.as_of) - (i + 3) * 86400000).toISOString(),
  }));
  branch.reviews.push({ ...branch.reviews[0]!, published_at: '2026-12-09T01:00:00Z', rating: 5 });
  const result = (await reviews.execute(rt, input)).output;
  assert.equal(result.decision.action, 'INSPECT_BRANCH');
  assert.equal(result.branches[0]!.drop_stars, 0);
  assert.deepEqual(result.branches[0]!.prior, { mean: 5, count: 5, drop_stars: 2 });
  branch.reviews.splice(5, 1);
  const thin = (await reviews.execute(rt, input)).output;
  assert.equal(thin.branches[0]!.prior?.drop_stars, null);
  assert.equal(thin.branches[0]!.verdict, 'STABLE');
});

test('#24 conflicting menu versions never produce an arbitrary price claim', async () => {
  const input = reviews.inputSchema.parse(reviews.scenarios[2]!.payload);
  const menu = input.branches[0]!.menu;
  menu.push({ ...menu[0]!, price_minor: 525 });
  for (const list of [menu, [...menu].reverse()]) {
    input.branches[0]!.menu = list;
    const out = (await reviews.execute(rt, input)).output;
    assert.equal(out.decision.action, 'CHECK_RECEIPTS');
    assert.equal(out.branches[0]!.menu_checks[0]!.verdict, 'AMBIGUOUS_MENU');
    assert.equal(out.branches[0]!.menu_checks[0]!.difference_minor, null);
  }
});

test('#25 name-only candidates and unsupported parent claims stay under review', async t => {
  t.mock.method(Date, 'now', () => Date.parse(rt.sanctionsStore.syncedAt));
  const input = kyb.inputSchema.parse(kyb.inputExample);
  const candidate = (await kyb.execute(rt, { ...input, lei: undefined })).output;
  assert.equal(candidate.verdict, 'REVIEW');
  assert.equal(candidate.lei, null);
  assert.equal(candidate.decision.action, 'REQUEST_LEI');
  input.expected_parent_lei = input.gleif_records[0]!.parent!.lei;
  assert.equal((await kyb.execute(rt, input)).output.decision.parent_check, 'ID_MATCH');
  input.expected_parent_lei = '000000EXAMPLELOOM101';
  const mismatch = (await kyb.execute(rt, input)).output;
  assert.deepEqual(mismatch.decision, { action: 'VERIFY_PARENT', parent_check: 'ID_MISMATCH' });
  delete input.gleif_records[0]!.parent;
  assert.equal((await kyb.execute(rt, input)).output.decision.parent_check, 'UNVERIFIED');
  assert.equal(kyb.inputSchema.safeParse({ ...input, expected_parent_lei: input.lei }).success, false);
});

test('#26 reject mismatched rollouts and conflicting review IDs before comparing low-star shares', async () => {
  const input = apps.inputSchema.parse(apps.inputExample);
  const [a, b] = input.stores;
  const observe = async () => (await apps.execute(rt, input)).output;
  const small = await observe();
  assert.equal(small.higher_low_star_share, 'ios-JP');
  assert.equal(small.decision.store, null);
  b!.release_id = 'early';
  const staged = await observe();
  assert.equal(staged.decision.action, 'ALIGN_RELEASES');
  assert.equal(staged.gap_pp, null);
  assert.equal(staged.stores[0]!.missing_features, null);
  b!.release_id = a!.release_id;
  b!.reviews.push({ ...b!.reviews[0]!, rating: 5 });
  const duplicate = await observe();
  assert.equal(duplicate.stores[1]!.reviews_needed, 1);
  assert.equal(duplicate.stores[1]!.conflicting_ids, 1);
  assert.equal(duplicate.decision.action, 'COLLECT_REVIEWS');
  b!.reviews.reverse();
  assert.deepEqual(await observe(), duplicate);
  for (const s of input.stores) {
    s.reviews = Array.from({ length: 30 }, (_, i) => ({
      id: 'r' + i, version: s.version, rating: s.country === 'JP' ? 1 : 5, body: 'Recording',
    }));
  }
  const mirrored = await observe();
  assert.deepEqual(mirrored.decision, { action: 'COLLECT_REVIEWS', store: null });
  assert.equal(mirrored.stores[0]!.conflicting_ids, 30);
  assert.equal(mirrored.stores[1]!.conflicting_ids, 30);
  for (const s of input.stores) {
    for (const review of s.reviews) review.id = s.country + '-' + review.id;
  }
  assert.deepEqual((await observe()).decision, { action: 'INVESTIGATE_STORE', store: 'ios-JP' });
});

test('#26 Apple Lookup receives only app and storefront metadata and holds stale comparisons', async () => {
  const input = apps.inputSchema.parse({ ...apps.inputExample, app_id: '12345678', verify_ios_versions: true });
  const requests: string[] = [];
  const runtime = { ...rt, iosVersionFetcher: async (url: string) => {
    requests.push(url);
    return response(url, { results: [{ trackId: 12345678, wrapperType: 'software', version: url.includes('country=US') ? '3.2' : '3.3' }] });
  } };
  const out = (await apps.execute(runtime, input)).output;
  assert.deepEqual(requests, ['US', 'JP'].map(cc => 'https://itunes.apple.com/lookup?id=12345678&country=' + cc + '&entity=software'));
  assert.equal(out.stores[1]!.current_ios_version, '3.3');
  assert.equal(out.decision.action, 'REFRESH_REVIEWS');
  assert.equal(out.higher_low_star_share, null);
  assert.equal(out.gap_pp, null);
  assert.ok(!apps.inputSchema.safeParse({ ...input, app_id: 'private-product' }).success);
});

test('#27 classify the closest useful evidence only if a single criterion is missing', async () => {
  const input = gaps.inputSchema.parse(purchasePresets[27]![1]!.payload);
  const translation = (await gaps.execute(rt, input)).output;
  assert.deepEqual(translation.decision, { action: 'REVIEW_TRANSLATION', resource_id: 'manual-de' });
  assert.deepEqual(translation.exclusion_reasons, ['CONTENT', 'LANGUAGE']);
  input.model = 'new-device';
  assert.equal((await gaps.execute(rt, input)).output.decision.action, 'VALIDATE_DEMAND');
  input.second_pass![0]!.language = 'en';
  assert.equal((await gaps.execute(rt, input)).output.decision.action, 'VERIFY_COMPATIBILITY');
  input.second_pass![0]!.compatible_with = ['new-device'];
  assert.equal((await gaps.execute(rt, input)).output.decision.action, 'REUSE_RESOURCE');
});

test('#27 optional Monid search has zero budget, no author tokens, no implicit content validation', async () => {
  const calls: unknown[] = [];
  const samples = marketSamples({
    createCircuitBreaker: () => ({}),
    createBudgetGuard(usd) { assert.equal(usd, 0); return {}; },
    async runMonidRest(spec, options) {
      assert.equal(spec.maxCost, 0);
      assert.equal(options.authorizedMaxCostUsd, 0);
      assert.equal(options.historyDir, false);
      assert.equal(spec.provider, 'tinyfish');
      assert.equal(spec.endpoint, '/free/search');
      assert.ok('queryParams' in spec.input);
      calls.push(spec.input);
      const query = spec.input.queryParams.query;
      return { ok: true, status: 'COMPLETED', totalCostUsd: 0,
        attempts: [{ provider: spec.provider, endpoint: spec.endpoint, unresolved: false, status: 'COMPLETED',
          runId: 'local-' + calls.length, costUsd: 0, budgetChargedUsd: 0 }],
        output: { query, results: [{ position: 1, url: 'https://example.org/manual?utm_source=' + calls.length },
          { position: 2, url: 'https://example.com/guide-' + calls.length }] } };
    },
  }, 'local-fixture');
  const runtime = { ...rt, marketSamples: samples };
  const input = gaps.inputSchema.parse({ ...gaps.inputExample, author_ids: ['opaque-token'], web_check: { country_code: 'US' } });
  assert.equal((await gaps.execute(runtime, input)).output.decision.action, 'REUSE_RESOURCE');
  assert.deepEqual(calls, []);
  delete input.second_pass;
  const out = (await gaps.execute(runtime, input)).output;
  assert.deepEqual(calls, ['install offline v3', 'air gap setup v3'].map(query => ({ queryParams: { query, location: 'US', language: 'en' } })));
  assert.equal(out.verdict, 'CANDIDATES_UNVERIFIED');
  assert.equal(out.decision.action, 'REVIEW_CANDIDATES');
  assert.equal(out.web_sample?.shared_pages, 1);
  assert.equal(out.web_sample?.unique_pages, 3);
  assert.deepEqual(out.web_sample?.candidate_hosts, ['example.org', 'example.com']);
  assert.deepEqual(out.web_sample?.candidate_pages, [
    { url: 'https://example.org/manual', query_indexes: [0, 1] },
    { url: 'https://example.com/guide-1', query_indexes: [0] },
    { url: 'https://example.com/guide-2', query_indexes: [1] },
  ]);
  assert.doesNotMatch(JSON.stringify(out), /opaque-token|utm_source/);
  await assert.rejects(gaps.execute(rt, input), { httpStatus: 503 });
});

test('#27 preserve the actual help URL without echoing tracking, credentials or signed query links', async () => {
  const input = gaps.inputSchema.parse({ ...gaps.inputExample, second_pass: [], web_check: { country_code: 'US' } });
  const runtime = { ...rt, marketSamples: { web: async () => [
    ['https://127.0.0.1/private', 'https://test:secret@example.org/private', 'https://example.org:8080/private',
      'https://example.org/file?token=secret', 'https://www.example.org/help/?utm_source=test#private'],
    ['https://example.org/help', 'https://example.com/video'],
  ] } };
  const out = (await gaps.execute(runtime, input)).output;
  assert.deepEqual(out.web_sample.candidate_pages, [
    { url: 'https://www.example.org/help/', query_indexes: [0, 1] },
    { url: 'https://example.com/video', query_indexes: [1] },
  ]);
  assert.doesNotMatch(JSON.stringify(out), /secret|private|utm_source|127\.0\.0\.1|8080/);
});

test('#28 never advertise a price gap against a late or undated brand delivery', async () => {
  const input = channels.inputSchema.parse({ ...channels.inputExample, needed_by: '2027-02-10' });
  input.channels[0]!.delivery_day = '2027-02-10';
  const observe = async () => (await channels.execute(rt, input)).output;
  const unknown = await observe();
  assert.equal(unknown.decision.baseline, 'MISSING_DATE');
  assert.equal(unknown.results![0]!.delivered_delta, null);
  input.brand.delivery_day = '2027-02-11';
  const late = await observe();
  assert.deepEqual(late.decision, { action: 'VERIFY_ALTERNATE', baseline: 'LATE', channel_index: 0, delivered_total: 17 });
  assert.equal(late.results![0]!.checkout_delta, null);
  input.brand.delivery_day = '2027-02-09';
  assert.equal((await observe()).decision.action, 'USE_CHANNEL');
  input.channels[0]!.shipping = 5;
  assert.deepEqual((await observe()).decision, { action: 'KEEP_BRAND', baseline: 'PUBLIC', channel_index: null, delivered_total: 20 });
  input.brand.member_only = true;
  const member = await observe();
  assert.equal(member.decision.action, 'VERIFY_ALTERNATE');
  assert.equal(member.results[0].decision, 'PRIVATE_BASELINE');
  assert.equal(member.results[0].delivered_delta, null);
});

test('#28 use exact minor units and retain the cheapest eligible channel in compact reports', async () => {
  const input = channels.inputSchema.parse(channels.inputExample);
  input.brand.checkout = 10;
  input.channels = Array.from({ length: 200 }, (_, i) => ({
    ...input.channels[0]!, seller: 'store-' + i, checkout: i === 177 ? 1.005 : 2.5, shipping: 0,
  }));
  const { output, responseBytes } = await channels.execute(rt, input);
  assert.ok(output.compact);
  assert.ok(responseBytes <= 3072);
  assert.equal(output.decision.channel_index, 177);
  assert.equal(output.decision.delivered_total, 1.01);
  assert.equal(Buffer.from(output.compact.deltas, 'base64').readIntBE(177 * 10, 5), -899);
});

test('official registry failures, wrong Apple IDs and unusable search results cost no credits', async t => {
  const runtime = createAppRuntime({
    configOverrides: { ...memory, auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
    citationRegistryFetcher: async url => response(url, {}),
    iosVersionFetcher: async url => response(url, { results: [{ trackId: 999999, wrapperType: 'software', version: '3.2' }] }),
    marketSamples: { web: async () => [[], []] },
  });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  const { rawKey } = runtime.creditLedger.createAccount({ label: 'local-only', initialCredits: 30 });
  for (const [tool, body] of [
    [citation, { works: [{ doi: '10.1234/demo' }], live: true }],
    [citation, { works: [{ doi: '10.1234/demo' }, { doi: '10.1234/other' }], live: true }],
    [apps, { ...apps.inputExample, app_id: '12345678', verify_ios_versions: true }],
    [gaps, { ...gaps.inputExample, web_check: { country_code: 'US' }, second_pass: [] }],
  ] as const) {
    const res = await app.request(tool.catalog.routePath, { method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey } });
    assert.equal(res.status, 503, tool.slug);
    assert.equal((await res.json() as { charged: boolean }).charged, false);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 30);
  }
});
