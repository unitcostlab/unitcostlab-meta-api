import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { kyb, fetchKybEvidence } from '../src/products/wave1/kyb.js';
import { reviews } from '../src/products/wave1/reviews.js';
import { apps } from '../src/products/wave23/research.js';
import { vehicles, foods } from '../src/products/wave23/safety.js';
import { places } from '../src/products/wave23/commerce.js';
import { collectibles } from '../src/products/wave23/collectibles.js';
import { SanctionsStore } from '../src/tools/china-supplier-audit/sanctions-store.js';
import { checkRelease, ReleaseChecksSchema } from '../src/tools/oss-package-health-audit/release.js';
import { JobBoardVerifyInputSchema } from '../src/tools/job-board-verify/schema.js';
import { JobBoardVerifyService } from '../src/tools/job-board-verify/service.js';
import { LocalHoursHolidayInputSchema } from '../src/tools/local-hours-holiday-check/schema.js';
import { LocalHoursHolidayService } from '../src/tools/local-hours-holiday-check/service.js';
import { SerpIntentOverlapInputSchema } from '../src/tools/serp-intent-overlap/schema.js';
import { SerpIntentOverlapService } from '../src/tools/serp-intent-overlap/service.js';
import { CrossPlatformTopicEchoInputSchema } from '../src/tools/cross-platform-topic-echo/schema.js';
import { CrossPlatformTopicEchoService } from '../src/tools/cross-platform-topic-echo/service.js';
import { UnitPriceNormalizeInputSchema } from '../src/tools/unit-price-normalize/schema.js';
import { UnitPriceNormalizeService } from '../src/tools/unit-price-normalize/service.js';

// All replays pass through the actual product parser and use local evidence only.
const offline = async (): Promise<never> => { throw new Error('Unexpected network request'); };
const runtime = { sanctionsStore: new SanctionsStore({
  version: 'fixture', synced_at: new Date().toISOString(),
  sources: [{ name: 'OFAC', url: 'https://example.com', count: 1 }, { name: 'DHS', url: 'https://example.org', count: 1 }],
  entries: (['OFAC_SDN', 'DHS_UFLPA'] as const).map(list => ({
    id: list, name: 'Example Unrelated Limited', aliases: [], list, program: 'TEST', effective_date: null, remarks_short: '',
  })),
}) } as AppRuntime;
const orders = <T>(items: T[]) => [items, [...items].reverse()];

test('C01 a second Europe PMC record with the exact DOI can overturn a no-flag signal', async () => {
  const doi = '10.1234/example';
  const clean = { doi, pubTypeList: { pubType: ['Journal Article'] } };
  const risk = { doi, pubTypeList: { pubType: ['Retracted Publication'] } };
  for (const result of orders([clean, risk, { ...risk, doi: '10.1234/other' }])) {
    const registry_records = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
      data: url.includes('europepmc') ? { resultList: { result } } :
        url.includes('openalex') ? { doi, is_retracted: false } : { message: { DOI: doi } },
    }));
    const input = citation.inputSchema.parse({ works: [{ doi }], registry_records });
    assert.equal((await citation.execute(runtime, input)).output.citations[0]!.verdict, 'CONFLICT_REVIEW');
  }
});

test('C01 a notice DOI and its target have different meanings', async () => {
  const doi = '10.1234/notice';
  const results = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
    data: url.includes('europepmc') ? { resultList: { result: [{ doi, pubTypeList: { pubType: ['Retraction of Publication'] } }] } } :
      url.includes('openalex') ? { doi, is_retracted: false } : { message: { DOI: doi, 'update-to': [{ type: 'retraction' }] } },
  }));
  assert.deepEqual(results.map(r => r.signal), ['CORRECTION_OR_UPDATE', 'NO_FLAG', 'RETRACTION_NOTICE']);
});

test('C01 direct checks preserve a linked retraction notice and single-field Europe PMC warnings', async () => {
  const doi = '10.1234/notice';
  const result = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
    data: url.includes('crossref') ? { message: { DOI: doi, 'update-to': [{ type: 'retraction', DOI: '10.1234/study' }] } }
      : url.includes('europepmc') ? { resultList: { result: [{ doi, pubType: 'Retraction of Publication' }] } } : { doi, is_retracted: false },
  }));
  assert.deepEqual(result.map(r => r.signal), ['RETRACTION_NOTICE', 'NO_FLAG', 'RETRACTION_NOTICE']);
  const report = await citation.execute(runtime, citation.inputSchema.parse({ works: [{ doi }], registry_records: result }));
  assert.equal(report.output.decision.action, 'CHECK_NOTICE');
});

test('C01 damaged Crossref metadata must not erase an independent withdrawal signal', async () => {
  const doi = '10.1234/study';
  const result = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
    data: url.includes('crossref') ? { message: { DOI: doi, 'updated-by': [null] } }
      : url.includes('europepmc') ? { resultList: { result: [{ doi, pubType: 'Retracted Publication' }] } } : { doi, is_retracted: true },
  }));
  assert.deepEqual(result.map(r => r.signal), ['UNAVAILABLE', 'RETRACTED', 'RETRACTED']);
});

test('C02 storefront mirrors cannot lend the same review to two independent regional samples', async () => {
  const data = apps.inputSchema.parse(apps.inputExample);
  const [a, b] = data.stores;
  b!.reviews[0] = { ...a!.reviews[0]! };
  for (const stores of orders(data.stores)) {
    const { output } = await apps.execute(runtime, { ...data, stores });
    assert.deepEqual(output.stores.map((s: { same_version: number }) => s.same_version), [4, 4]);
    assert.deepEqual(output.stores.map((s: { conflicting_ids: number }) => s.conflicting_ids), [1, 1]);
    assert.equal(output.comparison, 'INSUFFICIENT_REVIEWS');
    assert.equal(output.gap_pp, null);
  }
  const mapped = apps.inputSchema.parse(apps.scenarios.find(s => s.id === 'B031')!.payload);
  mapped.stores[1]!.reviews[0]!.id = mapped.stores[0]!.reviews[0]!.id;
  assert.equal((await apps.execute(runtime, mapped)).output.comparison, 'COMPARABLE');
});

test('C03 severe warnings survive duplicate feeds, different components and the as-of cutoff', async () => {
  const input = vehicles.inputSchema.parse(vehicles.inputExample);
  const stop = input.nhtsa_campaigns![0]!;
  for (const nhtsa_campaigns of orders([stop, { ...stop, campaign_id: stop.campaign_id.toUpperCase(),
    park_it: false, component: 'battery', repair_receipt: 'one component' },
    { ...stop, campaign_id: 'later', date: '2027-01-01' }])) {
    const { output } = await vehicles.execute(runtime, { ...input, nhtsa_campaigns });
    assert.equal(output.model_campaign_count, 1);
    assert.equal(output.verify_campaigns[0]!.severity, 'DO_NOT_DRIVE');
    assert.equal(output.verdict, 'URGENT_VERIFY_BEFORE_USE');
  }
});

test('C04 block self-parent LEIs both in submitted records and the GLEIF response', async () => {
  const data = kyb.inputSchema.parse(kyb.inputExample);
  const company = data.gleif_records[0]!;
  company.parent!.lei = company.lei;
  assert.equal(kyb.inputSchema.safeParse(data).success, false);
  const live = kyb.inputSchema.parse({ payee_name: company.legal_name, lei: company.lei, live: true });
  await assert.rejects(fetchKybEvidence(live, async () => ({ status: 'FOUND', data: { data: {
    id: company.lei, attributes: { entity: { legalName: { name: company.legal_name }, status: 'ACTIVE' },
      registration: { status: 'ISSUED' } },
  } } })), /parent/i);
});

test('C04 show the most recent completed change for a recurring former name', async () => {
  const data = kyb.inputSchema.parse(kyb.scenarios.find(s => s.id === 'B043')!.payload);
  for (const previous_names of orders(['2020-01-01', '2022-05-03', '2099-01-01'].map(changed_on =>
    ({ name: data.payee_name, changed_on })))) {
    data.companies_house_record!.previous_names = previous_names;
    const { output } = await kyb.execute(runtime, data);
    assert.equal(output.uk_changed_on, '2022-05-03');
    assert.equal(output.uk_status, 'FORMER_NAME');
  }
});

test('C05 contradictory support schedules cannot authorize a deployment', () => {
  const as_of = '2026-04-01', row = { name: 'Node 20', eol: '2026-04-30' };
  for (const runtimes of orders([row, { name: 'NODE  20', eol: '2025-12-31', extended_through: '2027-01-01' }])) {
    assert.equal(ReleaseChecksSchema.safeParse({ as_of, runtimes }).success, false);
  }
  assert.equal(ReleaseChecksSchema.safeParse({ as_of, runtimes: [{ ...row, extended_through: '2025-12-31' }] }).success, false);
  const valid = ReleaseChecksSchema.parse({ as_of, runtimes: [row, { ...row, name: 'Node 22' }] });
  assert.equal(checkRelease(valid).review, false);
});

test('C06 a range of lots is unresolved evidence even with an exact product barcode', async () => {
  const input = foods.inputSchema.parse(foods.inputExample);
  for (const scope of ['L-10 through L-14', 'L-10 to L-14', 'L-10 至 L-14']) {
    input.openfda![0]!.lots = [scope];
    const { output } = await foods.execute(runtime, input);
    assert.equal(output.notice_matches![0]!.signal, 'REVIEW_LOT', scope);
    assert.equal(output.verdict, 'CHECK_NOTICE_AND_PACKAGE');
  }
  input.openfda![0]!.lots = ['L-12', 'L-10 through L-14'];
  assert.equal((await foods.execute(runtime, input)).output.notice_matches![0]!.signal, 'GTIN_AND_LOT');
});

test('C07 an official row cannot direct applicants to another posting ID, even on a complete board', async () => {
  const role = { title: 'Platform Engineer', job_id: '123', apply_url: 'https://boards.greenhouse.io/acme/jobs/456' };
  const service = new JobBoardVerifyService({ fetcher: offline });
  for (const claimed_job_id of ['123', '456', undefined]) {
    const input = JobBoardVerifyInputSchema.parse({ company_name: 'Acme', claimed_title: role.title, claimed_job_id,
      official_jobs_snapshot: [role], official_board_complete: true });
    const { output } = await service.verify(input);
    assert.equal(output.decision.action, 'VERIFY_ROLE');
    assert.equal(output.matched_official_job, null);
    assert.equal(output.closest_open_roles.length, 0);
    assert.ok(output.drift_flags.includes('OFFICIAL_ID_URL_CONFLICT'));
  }
});

test('C07 namespace handling is limited to Greenhouse and must not hide an incomplete board during an outage', async () => {
  const claim = { company_name: 'Acme', claimed_title: 'Designer', claimed_job_id: 'gh-123' };
  const role = { title: claim.claimed_title, job_id: '123' };
  const apply_url = 'https://boards.greenhouse.io/acme/jobs/123';
  const match = async (link: string) => (await new JobBoardVerifyService({ fetcher: offline }).verify(JobBoardVerifyInputSchema.parse({
    ...claim, claimed_apply_url: link, official_jobs_snapshot: [{ ...role, apply_url: link }],
  }))).output;
  assert.equal((await match(apply_url)).decision.action, 'USE_OFFICIAL_LINK');
  assert.equal((await match('https://jobs.lever.co/acme/123')).decision.action, 'VERIFY_ROLE');
  const service = new JobBoardVerifyService({ fetcher: async url => {
    const status = url.includes('greenhouse') ? 200 : url.includes('lever') ? 503 : 404;
    return { status, ok: status === 200, finalUrl: url, contentType: 'application/json', truncated: false,
      bodyText: JSON.stringify({ meta: { total: 5 }, jobs: [{ title: role.title, id: 123, absolute_url: apply_url, content: 'Open' }] }) };
  } });
  await assert.rejects(service.verify(JobBoardVerifyInputSchema.parse({ ...claim, claimed_job_id: '123',
    include_live_lookup: true, ats_board_token: 'acme', ats_provider: 'auto' })), { httpStatus: 503 });
});

test('C08 a branch with contradictory dated notices must surface in the overall schedule audit', async () => {
  const date = '2026-12-18', schedule = { fri: '09:00-17:00' };
  for (const notices of orders([{ date, hours: 'closed' }, { date, hours: '10:00-11:00' }])) {
    const input = LocalHoursHolidayInputSchema.parse({ business_name: 'Cafe', target_date: date, target_time: '12:00',
      official_hours: schedule, map_hours: schedule, branches: [{ branch_id: 'second', official_hours: schedule, map_hours: schedule, notices }] });
    const { output } = await new LocalHoursHolidayService({ fetcher: offline }).check(input);
    assert.equal(output.branch_checks![0]!.action, 'VERIFY_NOTICE');
    assert.equal(output.verdict, 'SCHEDULE_CONFLICT_DETECTED');
    assert.ok(output.flags.includes('BRANCH_HOURS_CONFLICT'));
    assert.equal(output.decision.action, 'PLAN_VISIT');
  }
});

test('C09 Google export redirects and direct organic results identify the same landing pages offline', async () => {
  const links = Array.from({ length: 5 }, (_, i) => 'https://shop.example.com/items?variant=' + i);
  const wrapped = links.map(link => 'https://www.google.com/url?sa=t&q=' + encodeURIComponent(link + '&utm_source=search'));
  const analyze = async (urls: string[]) => (await new SerpIntentOverlapService().analyze(SerpIntentOverlapInputSchema.parse({
    queries: [{ keyword: 'desk leg', urls: links }, { keyword: 'legs for desk', urls }], site_domain: 'example.com',
  }))).output;
  const output = await analyze(wrapped);
  assert.equal(output.decision.action, 'CONSOLIDATE');
  assert.equal(output.pairwise_matrix[0]!.shared_exact_urls_count, 5);
  assert.equal(output.clusters[0]!.site_match?.keywords_covered, 2);
  const invalid = await analyze(wrapped.map(url => url + '&url=https://example.org'));
  assert.equal(invalid.decision.action, 'COLLECT_MORE_RESULTS');
  assert.equal((await analyze(wrapped.map(url => url.replace('google.com', 'example.net')))).decision.action, 'KEEP_SEPARATE');
});

test('C10 a sparse copy of a place cannot hide a move or invent avoided charges', async () => {
  const input = places.inputSchema.parse(places.inputExample);
  const shop = input.baseline[0]!;
  const sparse = { place_id: shop.place_id, source: shop.source };
  for (const baseline of orders([sparse, shop])) {
    const { output } = await places.execute(runtime, { ...input, baseline, incoming: [{ ...shop, lat: 35 }] });
    assert.equal(output.avoided_usd, 0);
    assert.equal(output.review_count, 1);
  }
});

test('C10 a repeated export of the same contact is one branch, distinct IDs still need verification', async () => {
  const input = places.inputSchema.parse(places.inputExample);
  const shop = input.baseline[0]!;
  const incoming = [{ ...shop, source: 'other' }];
  const check = async (baseline: typeof input.baseline) => (await places.execute(runtime, { ...input, baseline, incoming })).output;
  for (const baseline of orders([shop, { ...shop, lat: undefined, lon: undefined }])) {
    assert.equal((await check(baseline)).review![0]!.reason, 'VERIFY_SAME_BRANCH');
  }
  const ambiguous = await check([shop, { ...shop, place_id: 'another' }]);
  assert.equal(ambiguous.review![0]!.reason, 'AMBIGUOUS_CONTACT');
  assert.equal(ambiguous.avoided_usd, 0);
});

test('C11 a post attributed to incompatible authors is not independent support', async () => {
  const sample = { platform: 'reddit', title: 'desk wobble on carpet', id: 'one' };
  for (const items of orders([{ ...sample, author_key: 'A' }, { ...sample, author_key: 'B' },
    { platform: 'youtube', title: 'desk wobble on tile', author_key: 'C' }])) {
    const input = CrossPlatformTopicEchoInputSchema.parse({ items, topics: [{ label: 'wobble', aliases: ['wobble'] }] });
    const { output } = await new CrossPlatformTopicEchoService().analyze(input);
    assert.deepEqual(output.decision.supporting_platforms, ['youtube']);
    assert.equal(output.summary.confirmed_cross_platform_topics, 0);
  }
});

test('C12 conflicting receipts for the same sale never make a fifth usable comparable', async () => {
  const data = collectibles.inputSchema.parse(collectibles.inputExample);
  const a = data.analysis;
  assert.equal(a.type, 'card');
  const sales = a.sold_comps!, first = sales[0]!;
  for (const sold_comps of orders([...sales, first, { ...first, price_usd: 9999 }])) {
    const { output } = await collectibles.execute(runtime, { analysis: { ...a, sold_comps } });
    assert.equal(output.comps_audit!.sold_kept, 4);
    assert.equal(output.comps_audit!.sold_rejected, 3);
    assert.equal(output.comps_audit!.sold_rejection_reasons.conflicting_sale, 3);
    assert.equal(output.pricing!.max_bid_ceiling_usd, null);
  }
  const { output } = await collectibles.execute(runtime, { analysis: { ...a, sold_comps: [...sales, first] } });
  assert.equal(output.comps_audit!.sold_kept, 5);
  assert.equal(output.verdict, 'BID_CEILING_COMPUTED');
});

test('C12 an absent shipping amount is not evidence of free shipping on a recorded compsapi sale', async () => {
  const card = collectibles.inputSchema.parse(collectibles.inputExample).analysis;
  assert.equal(card.type, 'card');
  const { sold_comps, ...analysis } = card;
  const quote = async (shipping?: string) => {
    const items = sold_comps!.map((r, i) => ({ itemId: r.item_id, title: r.title, soldPrice: r.price_usd,
      soldCurrency: 'USD', unitsSold: 1, soldUtc: Date.parse('2026-12-01T12:00Z') / 1000, shippingCost: i ? '$0' : shipping }));
    const input = collectibles.inputSchema.parse({ analysis: { ...analysis,
      accepted_offers: { route: 'compsapi', as_of: '2026-12-15', output: { data: { items } } } } });
    return (await collectibles.execute(runtime, input)).output;
  };
  assert.equal((await quote()).pricing!.max_bid_ceiling_usd, null);
  assert.equal((await quote('$0')).verdict, 'BID_CEILING_COMPUTED');
});

test('C12 a pinned request cannot overwrite a conflicting or failed provider receipt', () => {
  const card = collectibles.inputSchema.parse(collectibles.inputExample).analysis;
  assert.equal(card.type, 'card');
  const { sold_comps, ...analysis } = card;
  const items = sold_comps!.map(r => ({ itemId: r.item_id, title: r.title, soldPrice: r.price_usd,
    soldCurrency: 'USD', unitsSold: 1, soldUtc: Date.parse('2026-12-01T12:00Z') / 1000, shippingCost: '$0' }));
  const data = { items };
  const parse = (output: object, error: unknown = null) => collectibles.inputSchema.safeParse({ analysis: { ...analysis,
    accepted_offers: { route: 'compsapi', as_of: '2026-12-15', output, error } } });
  assert.ok(parse({ data, source: { id: 'compsapi' }, error: null }).success);
  assert.equal(parse({ data, source: { id: 'other' } }).success, false);
  assert.equal(parse({ data, error: 'partial result' }).success, false);
  assert.equal(parse({ data }, 'unavailable').success, false);
});

test('C13 an unresolved rating edit at the same instant cannot create a review cliff', async () => {
  const input = reviews.inputSchema.parse(reviews.inputExample);
  const branch = input.branches[0]!, first = branch.reviews[0]!;
  const conflict = { ...first, rating: 5, published_at: '2026-12-10T13:00:00+01:00' };
  for (const rows of orders([...branch.reviews, conflict])) {
    const { output } = await reviews.execute(runtime, { ...input, branches: [{ ...branch, reviews: rows }] });
    assert.equal(output.branches[0]!.recent_count, 7);
    assert.equal(output.branches[0]!.conflicting_ids, 1);
    assert.equal(output.branches[0]!.verdict, 'INSUFFICIENT_SAMPLE');
  }
  const updated = { ...first, rating: 3, published_at: '2026-12-12T00:00:00Z' };
  const { output } = await reviews.execute(runtime, { ...input, branches: [{ ...branch, reviews: [...branch.reviews, conflict, updated] }] });
  assert.equal(output.branches[0]!.recent_count, 8);
});

test('C13 equivalent receipt timestamps do not turn one priced receipt into contradictory evidence', async () => {
  const input = reviews.inputSchema.parse(reviews.scenarios.find(s => s.id === 'B027')!.payload);
  const rows = input.branches[0]!.reviews, r = rows[0]!;
  rows.push({ ...r, receipt: { ...r.receipt!, purchased_at: '2026-12-12T02:30:00+01:00' } });
  const check = async () => (await reviews.execute(runtime, input)).output.branches[0]!;
  assert.equal((await check()).menu_checks[0]?.difference_minor, 125);
  rows[1]!.receipt!.price_minor = 400;
  assert.equal((await check()).menu_checks.length, 0);
  assert.equal((await check()).conflicting_ids, 1);
});

test('C14 conflicting FX aliases cannot choose a cheaper seller by JSON key order', async () => {
  const items = [{ title: 'Coffee 1 kg', currency: 'EUR', price: 10 }, { title: 'Coffee 1 kg', currency: 'USD', price: 11 }];
  for (const fx_rates_to_target of [{ eur: 1, EUR: 1.2 }, { EUR: 1.2, eur: 1 }, { EUR: 1.2, 'EUR ': 1 }]) {
    assert.equal(UnitPriceNormalizeInputSchema.safeParse({ items, use_live_fx: false, fx_rates_to_target }).success, false);
  }
  const input = UnitPriceNormalizeInputSchema.parse({ items, use_live_fx: false, fx_rates_to_target: { eur: 1.2, EUR: 1.2 } });
  const result = await new UnitPriceNormalizeService().normalize(input);
  assert.equal(result.output.decision.selected_id, 'item-2');
});
