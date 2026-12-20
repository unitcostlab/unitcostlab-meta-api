import assert from 'node:assert/strict';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { Hono } from 'hono';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { CreditLedger } from '../src/core/credits.js';
import { registerMonitorRoutes } from '../src/monitors/routes.js';
import { ads } from '../src/monitors/ads.js';
import { fetchAdsArchive } from '../src/monitors/ads-fetch.js';
import { churn } from '../src/monitors/churn.js';
import { patents } from '../src/monitors/patents.js';
import { fetchPublicOriginals } from '../src/monitors/patents-fetch.js';
import { projectLocalEvidence } from '../src/monitors/local-evidence.js';
import { prepareMonitor } from '../src/monitors/prepare.js';
import { prepareEvidenceFiles } from '../src/monitors/evidence-files.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';
import type { Prepared } from '../src/monitors/source-projections.js';

process.env.MONITOR_WEBHOOKS_JSON = '';

function fixture(t: TestContext) {
  const creditLedger = new CreditLedger(':memory:');
  t.after(() => creditLedger.close());
  const { rawKey } = creditLedger.createAccount({ label: 'g15', initialCredits: 800 });
  const app = new Hono();
  registerMonitorRoutes(app, { creditLedger, recordMetric() {} }, (_, next) => next());
  const spent = () => creditLedger.getAccountSummaryByRawKey(rawKey)!.totalConsumed;
  const post = (path: string, data: unknown, key?: string) => app.request('/v1/monitors/' + path, {
    method: 'POST', body: JSON.stringify(data),
    headers: { authorization: 'Bearer ' + rawKey, 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}) },
  });
  return { post, spent, creditLedger, app };
}

function route(t: TestContext) {
  const { post, spent } = fixture(t);
  return async ({ product, input }: { product: string; input: unknown }, status = 200, key?: string) => {
    const before = spent();
    const response = await post('preview', { product, input }, key);
    const receipt = await response.json() as { charged: boolean; result: Record<string, any> };
    assert.equal(response.status, status, JSON.stringify(receipt));
    assert.equal(receipt.charged, status === 200);
    assert.equal(spent() - before, status !== 200 ? 0 : product === patents.slug ? 12 : 8);
    if (status === 200) assert.ok(Buffer.byteLength(JSON.stringify(receipt.result)) <= 3072);
    return receipt.result;
  };
}

test('B016 a positive sighting on a partial page still dates the old creative', async t => {
  const preview = route(t);
  const input = structuredClone(ads.scenarios[0]!.input) as Prepared['input'];
  input.samples[1]!.ads = input.samples[0]!.ads;
  input.samples[2]!.comments = [{ ad_id: 'a', comment_id: 'u', objection: 'late arrival', posted_at: '2026-05-03T00:00:00Z' }];
  const result = await preview({ product: ads.slug, input });
  assert.equal(result.direct_new_claim_link, false);
  assert.equal(result.comment_evidence.outside_window, 1);
});

test('B008 a missing original or circular reposts cannot prove a switch', async t => {
  const preview = route(t);
  const copy = { case_id: 'link', origin_id: 'root', source: 'hacker_news', status: 'switched', from: 'a', to: 'b', triggers: ['price'] };
  for (const reports of [[copy], [copy, { ...copy, case_id: 'root', origin_id: 'link' }]]) {
    const result = await preview({ product: churn.slug, input: { products: ['a', 'b'], samples: [{ observed_at: '2026-05-08T12:00:00Z', reports }] } });
    assert.equal(result.reported_switches, 0);
    assert.equal(result.excluded.incomplete_switches, 1);
  }
});

test('B036 an impossible arXiv release order cannot displace the dated EP claim', async t => {
  const preview = route(t);
  const input = structuredClone(patents.scenarios[0]!.input) as Prepared['input'];
  (input.samples[0]!.records as Record<string, unknown>[])[1]!.published_on = '2026-02-01';
  const result = await preview({ product: patents.slug, input });
  assert.equal(result.review.matching_documents, 1);
  assert.equal(result.review.focus.locator, 'Claim 2');
  assert.equal(result.excluded.conflicting_documents, 2);
});

const stamp = (day: number) => '2026-06-' + String(day).padStart(2, '0') + 'T00:00:00Z';
function archive() {
  const prior = { id: 'old', page_id: 'p', video_id: 'v0', ad_creative_bodies: ['Free shipping.'], ad_delivery_start_time: stamp(2) };
  const next = { ...prior, id: 'live', video_id: 'v1', ad_delivery_start_time: stamp(9), ad_creative_bodies: ['Two-day delivery!'] };
  return {
    source: 'meta-archive', page_id: 'p', region: 'US', scope_id: 'feed', status: 'ALL', window_days: 7,
    since: stamp(1), until: stamp(15), observed_at: stamp(15),
    pages: [
      { cursor: null, next_cursor: 'page2', total: 3, data: [prior, next] },
      { cursor: 'page2', next_cursor: null as null | string, total: 3, data: [{ ...next }, { ...next, id: 'clone' }] },
    ],
    comments: [{ id: 'c-private', ad_id: 'live', video_id: 'v1', created_time: stamp(12), message: 'It arrived late!', author: 'redact-me' }],
    pilot: { sku: 'kit', region: 'US', commit_at: stamp(16), spend_minor: 25000, currency: 'USD', copy: 'Delivery in 2 days' },
    service: [{ sku: 'kit', region: 'US', day_basis: 'calendar', valid_from: stamp(1), valid_until: stamp(25),
      handling_max_days: 1, transit_max_days: 2 }],
  };
}

test('B016 one archive, two launch cohorts, cloned assets and a one-day delivery shortfall before spend', async t => {
  const preview = route(t);
  const raw = archive();
  const data = projectLocalEvidence(raw)!;
  assert.doesNotMatch(JSON.stringify(data), /redact-me|c-private|arrived late|Two-day|page2/);
  const result = await preview(data, 200, 'ad-run');
  assert.deepEqual(result.movement[0], { claim: 'delivery_2d', before: 0, now: 1 });
  assert.equal(result.direct_new_claim_link, true);
  assert.equal(result.focus.ad_id, 'live');
  assert.equal(result.test.held_minor, 25000);
  assert.equal(result.test.minimum_calendar_days, 3);
  assert.equal(result.test.shorten_fulfillment_by_days, 1);
  await preview(data, 409, 'ad-run');
  raw.service[0]!.transit_max_days = 1;
  const run = () => preview(projectLocalEvidence(raw)!);
  const eligible = await run();
  assert.equal(eligible.action, 'DELIVERY_TEST_ELIGIBLE');
  assert.equal(eligible.test.held_minor, 0);
  raw.comments[0]!.author = 'other';
  assert.deepEqual(await run(), eligible);
  raw.service.push({ ...raw.service[0]!, transit_max_days: 2 });
  assert.equal((await run()).test.block, 'RESOLVE_DAY_BASIS_OR_CONFLICT');
  raw.service.pop();
  raw.service[0]!.valid_until = stamp(16);
  assert.equal((await run()).test.block, 'RENEW_SERVICE_TERMS');
  raw.service = [];
  assert.equal((await run()).test.block, 'MATCH_SKU_AND_MARKET');
});

test('B016 wrong time, asset, scope, topic, missing pages or feedback cannot justify a pilot', async t => {
  const preview = route(t);
  for (const change of [{ video_id: 'v0' }, { created_time: stamp(8) }, { created_time: stamp(15) },
    { message: 'I paid for shipping.' }, { message: 'It was not late.' }, { ad_id: undefined }]) {
    const raw = archive();
    Object.assign(raw.comments[0]!, change);
    const result = await preview(projectLocalEvidence(raw)!);
    assert.equal(result.direct_new_claim_link, false);
    assert.equal(result.test.held_minor, 25000);
  }
  const raw = archive();
  raw.comments = [];
  assert.equal((await preview(projectLocalEvidence(raw)!)).linked, 0);
  raw.pages[1]!.next_cursor = 'p3';
  assert.equal((await preview(projectLocalEvidence(raw)!)).gap, 'FINISH_ALL_PAGES');
  raw.pages[1]!.data[1]!.page_id = 'other';
  assert.throws(() => projectLocalEvidence(raw), /AD_SCOPE_MISMATCH/);
  const projected = projectLocalEvidence(archive())!;
  projected.input.samples[0]!.region = 'GB';
  await preview(projected, 400);
  await preview({ product: ads.slug, input: archive() }, 400);
});

test('B016 covers 100 ad IDs in one historical export without fabricating a stop', async t => {
  const raw = archive();
  const page = raw.pages[1]!;
  page.data.push(...Array.from({ length: 97 }, (_, i) => ({ ...page.data[0]!, id: 'ad-' + i })));
  raw.pages.forEach(p => { p.total = 100; });
  const result = await route(t)(projectLocalEvidence(raw)!);
  assert.equal(result.unique_ads, 100);
  assert.equal(result.movement[0].now, 1);
  assert.equal(result.changes, undefined);
});

function switchExport() {
  const ticket = { id: 'message-1', customer: 'anonymous-1', created_at: stamp(10), body: 'We switched from board-a to board-b because the price doubled.' };
  const subscription = {
    id: 'plan-1', customer: 'anonymous-1', status: 'canceled', ended_at: Date.parse(stamp(11)) / 1000,
    cancellation_details: { feedback: 'too_expensive', reason: 'cancellation_requested', comment: 'redact-this' },
    items: { has_more: false, data: [{ price: { product: 'board-a' } }] },
  };
  return {
    source: 'switch-ledger', products: ['board-a', 'board-b'], observed_at: stamp(15), join_days: 3, lookback_days: 12,
    subscriptions: { has_more: false, data: [subscription, { ...structuredClone(subscription), id: 'plan-2', customer: 'anonymous-2' }] },
    tickets: { has_more: false, data: [ticket, { ...ticket, id: 'message-2', customer: 'anonymous-2', body: 'I migrated from board-a to board-b due to pricing.' }] },
    pilot: { from: 0, trigger: 'price', currency: 'USD', min_excess_cases: 2, spend_minor: 36000, commit_at: stamp(16) },
  };
}

test('B008 completed migration language and ended subscriptions must agree before funding a retention pilot', async t => {
  const preview = route(t);
  const raw = switchExport();
  const request = projectLocalEvidence(raw)!;
  assert.doesNotMatch(JSON.stringify(request), /anonymous|message-1|plan-1|redact-this|pricing|the price doubled/);
  const baseline = await preview(request);
  assert.equal(baseline.action, 'PILOT_THRESHOLD_MET');
  assert.equal(baseline.reported_switches, 2);
  assert.equal(baseline.ledger_check.matched_cancellations, 2);
  assert.equal(baseline.ledger_check.pilot.held_minor, 0);
  raw.subscriptions.data[0]!.cancellation_details.comment = 'irrelevant';
  assert.deepEqual(await preview(projectLocalEvidence(raw)!), baseline);
  raw.subscriptions.data[0]!.cancellation_details.feedback = 'customer_service';
  const mismatch = await preview(projectLocalEvidence(raw)!);
  assert.equal(mismatch.ledger_check.check_first.need, 'RECONCILE_CANCELLATION_REASON');
  assert.equal(mismatch.ledger_check.pilot.matched, 1);
  assert.equal(mismatch.ledger_check.pilot.additional_matches_needed, 1);
  assert.equal(mismatch.ledger_check.pilot.held_minor, 36000);
  raw.subscriptions.data[0]!.items.data[0]!.price.product = 'not-in-pair';
  assert.throws(() => projectLocalEvidence(raw), /SUBSCRIPTION_PRODUCT_MISMATCH/);
  await preview({ product: churn.slug, input: raw }, 400);
});

test('B008 isolates wrong workspace, reactivation, stale, missing, tentative and cloned evidence', async t => {
  const preview = route(t);
  for (const change of [
    { customer: 'anonymous-other' }, { status: 'active' }, { ended_at: null }, { ended_at: Date.parse(stamp(1)) / 1000 },
    { ended_at: Date.parse(stamp(4)) / 1000 }, { cancellation_details: { feedback: 'too_expensive', reason: 'payment_failed' } },
  ]) {
    const raw = switchExport();
    Object.assign(raw.subscriptions.data[0]!, change);
    const result = await preview(projectLocalEvidence(raw)!);
    assert.equal(result.ledger_check.pilot.additional_matches_needed, 1);
    assert.equal(result.action, 'HOLD_PILOT_SPEND');
  }
  const raw = switchExport();
  const run = () => preview(projectLocalEvidence(raw)!);
  raw.tickets.data[0]!.body = 'I plan to switch from board-a to board-b because of price.';
  const intent = await run();
  assert.equal(intent.reported_switches, 1);
  assert.equal(intent.excluded.considering, 1);
  raw.tickets.data[0]!.body = raw.tickets.data[1]!.body;
  assert.equal((await run()).ledger_check.matched_cancellations, 0);
  raw.tickets.data = [];
  assert.equal((await run()).reported_switches, 0);
  raw.tickets.data = switchExport().tickets.data;
  raw.subscriptions.has_more = true;
  assert.equal((await run()).ledger_check.pilot.block, 'REFRESH_BOTH_EXPORTS');
  const { subscriptions: _, ...missing } = raw;
  assert.equal((await preview(projectLocalEvidence(missing)!)).ledger_check.matched_cancellations, 0);
});

test('B008 reverse switch raises the boundary, an incentivized review or a shortlist does not', async t => {
  const preview = route(t);
  const review = { id: 8, productUrl: 'https://www.capterra.com/p/88/board-a/', switchedFrom: [{ slug: 'board-b' }],
    switchingReasons: 'Lower pricing', createdUtc: Date.parse(stamp(14)) / 1000, incentivized: false };
  const run = () => preview(projectLocalEvidence({ ...switchExport(), reviews: [review] })!);
  const result = await run();
  assert.equal(result.reported_switches, 3);
  assert.equal(result.ledger_check.pilot.opposing_reports, 1);
  assert.equal(result.ledger_check.pilot.additional_matches_needed, 1);
  review.incentivized = true;
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  review.switchedFrom = [];
  assert.equal((await run()).reported_switches, 2);
});

function publication(second = 'with optical feedback', parent = 'c1', date = '20260304') {
  const ref = parent ? 'The device of <claim-ref idref="' + parent + '">claim 1</claim-ref>' : 'A device';
  const xml = '<ep-patent-document country="EP" doc-number="1234567" kind="A1" date-publ="' + date + '">' +
    '<SDOBI><B140><date>' + date + '</date></B140><B320><date>20220101</date></B320></SDOBI>' +
    '<description><p>Irrelevant optical feedback and sensor in background.</p></description>' +
    '<claims lang="en"><claim id="c1" num="0001"><claim-text>A sensor housing.</claim-text></claim>' +
    '<claim id="c2" num="0002"><claim-text>' + ref + ' ' + second + '.</claim-text></claim></claims></ep-patent-document>';
  return { kind: 'epo_xml', xml, family_id: 'family1', expected_id: 'EP1234567A1' };
}

function preprint(version: number, day: number, words: string) {
  const id = 'arXiv:2602.00001v' + version;
  return { kind: 'arxiv_notice', version_text: id + '\n\n' + words,
    announcement: 'Date: ' + day + ' Mar 2026 00:00:00 +0000\nSubject: New articles\n\n' + id };
}
const originals = (...records: unknown[]) => ({
  source: 'public-originals', observed_at: stamp(15), cutoff_on: '2026-03-15', topic: 'alignment',
  required_features: ['sensor', 'control'], feature_terms: [{ feature: 'control', phrases: ['optical feedback'] }],
  records,
});

test('B036 local XML to paid route follows only the explicit parent, with reproducible offsets and date', async t => {
  const preview = route(t);
  const raw = originals(preprint(1, 1, 'A sensor.'), preprint(2, 20, 'A sensor with optical feedback.'), publication(),
    { kind: 'patent_index', publicationNumber: 'EP1234567A1', publishedUtc: Date.parse('2022-01-01') / 1000 });
  const data = await prepareMonitor(JSON.stringify(raw));
  assert.doesNotMatch(JSON.stringify(data), /ep-patent-document|optical feedback|sensor housing|Subject:/);
  const result = await preview(data);
  assert.equal(result.earliest_public_on, '2026-03-01');
  assert.equal(result.index_check.date_disagreements, 1);
  assert.equal(result.review.matching_documents, 1);
  assert.equal(result.filing_review, 'PAUSE_FOR_ORIGINAL_REVIEW');
  const lead = result.review.focus;
  assert.match(lead.verify_url, /20260304\/patents\/EP1234567NWA1\/document.xml$/);
  assert.equal(lead.locator, 'Claim 2');
  assert.deepEqual(lead.proof.chain, [2, 1]);
  assert.deepEqual(lead.proof.offsets, [[1, 2], [2, 'the device of claim 1 with '.length]]);
  const same = publication();
  same.xml = same.xml.replace('Irrelevant optical feedback and sensor', 'Other text');
  raw.records[2] = same;
  assert.deepEqual(await preview(projectLocalEvidence(raw)!), result);
  raw.records[2] = publication(undefined, 'c1', '20260315');
  const tied = await preview(projectLocalEvidence(raw)!);
  assert.equal(tied.review.matching_documents, 0);
  assert.equal(tied.filing_review, 'VERIFY_SAME_DAY_TIME');
  raw.records[2] = publication(undefined, 'c1', '20260316');
  assert.equal((await preview(projectLocalEvidence(raw)!)).review.matching_documents, 0);
});

test('B036 no sibling pooling, no inherited negation, no dangling links or inconsistent versions', async t => {
  const preview = route(t);
  const run = (...records: unknown[]) => preview(projectLocalEvidence(originals(...records))!);
  for (const row of [publication(undefined, ''), publication('without optical feedback'), publication(undefined, 'c9'),
    publication('with support'), publication('with optional optical feedback')]) {
    const result = await run(row);
    assert.equal(result.review.matching_documents, 0);
    assert.deepEqual(result.review.focus.missing_features, ['control']);
    assert.equal(result.filing_review, 'NO_CLEARANCE_EXPAND_SEARCH');
  }
  const different = publication('with support');
  const conflict = await run(different, publication());
  assert.equal(conflict.filing_review, 'RECONCILE_ORIGINALS');
  assert.equal(conflict.first_conflict, 'patent:EP1234567A1');
  assert.equal(conflict.review.matching_documents, 0);
  assert.deepEqual(await run(publication(), different), conflict);
  const ep = publication();
  assert.throws(() => projectLocalEvidence(originals({ ...ep, expected_id: 'EP1234567B1' })), /EP_PUBLICATION_MISMATCH/);
  assert.throws(() => projectLocalEvidence(originals({ ...ep, xml: ep.xml.replace('<date>20260304', '<date>20260309') })), /EP_PUBLICATION_DATE_CONFLICT/);
  assert.throws(() => projectLocalEvidence(originals({ ...ep, xml: ep.xml.replace('date-publ', 'date-of-filing') })), /MISSING_EP_PUBLICATION/);
  assert.throws(() => projectLocalEvidence(originals({ ...ep, xml: '<!DOCTYPE ep-patent-document [<!ENTITY x "xxx">]>' + ep.xml })), /UNSUPPORTED_EP_DTD/);
  const payload = projectLocalEvidence(originals(ep))!;
  payload.input.required_features = ['support', 'sensor'];
  await preview(payload, 400);
});

test('B036 requires exact public notice, withholds submitted-only preprints and later news revisions', async t => {
  const preview = route(t);
  const run = (...rows: unknown[]) => preview(projectLocalEvidence(originals(...rows))!);
  const older = preprint(1, 1, 'A sensor.');
  const newer = preprint(2, 10, 'A sensor with optical feedback.');
  const article = { kind: 'news_original', url: 'https://press.example/a', datePublished: '2026-02-21', articleBody: 'A sensor with optical feedback.' };
  const both = await run(older, newer, article);
  assert.equal(both.review.matching_documents, 2);
  assert.equal(both.review.focus.locator, 'Paragraph 1');
  const edited = { ...article, dateModified: '2026-03-20' };
  const one = await run(older, newer, edited);
  assert.equal(one.review.matching_documents, 1);
  assert.match(one.review.focus.verify_url, /00001v2$/);
  const noDate = await run(older, { ...newer, announcement: undefined, submitted_on: '2026-03-02' }, edited);
  assert.equal(noDate.review.matching_documents, 0);
  assert.equal(noDate.excluded.undated_records, 1);
  assert.throws(() => projectLocalEvidence(originals({ ...newer, announcement: older.announcement })), /ARXIV_VERSION_MISMATCH/);
});

test('Offline preparation strips raw evidence and bounds every report, bad raw uploads never charge', async t => {
  const preview = route(t);
  for (const source of [archive(), switchExport(), originals(publication())]) {
    const prepared = await prepareMonitor(JSON.stringify(source));
    assert.equal(prepared.input.samples.length, 1);
    await preview(prepared);
    await preview({ product: prepared.product, input: source }, 400);
    await preview({ product: prepared.product, input: { ...prepared.input, extra: 'z'.repeat(65536) } }, 413);
  }
  await assert.rejects(prepareMonitor(' '.repeat(2097153)), /SOURCE_TOO_LARGE/);
});

test('B016 replayed feedback cannot be rebound to another ad between archives', async t => {
  const preview = route(t);
  const first = archive();
  first.comments[0]!.ad_id = 'clone';
  const latest = archive();
  latest.observed_at = stamp(16);
  latest.service[0]!.transit_max_days = 1;
  const payload = projectLocalEvidence(first)!;
  payload.input.samples.push(...projectLocalEvidence(latest)!.input.samples);
  const result = await preview(payload);
  assert.equal(result.direct_new_claim_link, false);
  assert.equal(result.test.held_minor, 25000);
});

test('B016 revision of the same comment in either direction cannot justify spend or expose the original text', async t => {
  const preview = route(t);
  const initial = archive(), current = archive();
  initial.observed_at = initial.until = '2026-06-14T23:40:00Z';
  initial.since = '2026-05-31T23:40:00Z';
  current.service[0]!.transit_max_days = 1;
  const run = async () => {
    const payload = projectLocalEvidence(current)!;
    payload.input.samples.push(...projectLocalEvidence(initial)!.input.samples);
    assert.doesNotMatch(JSON.stringify(payload), /c-private|redact-me|not late|arrived late|Still waiting/);
    return preview(payload);
  };
  const positive = current.comments[0]!.message;
  const eligible = await run();
  assert.equal(eligible.action, 'DELIVERY_TEST_ELIGIBLE');
  const key = eligible.focus.comment_id;
  for (const [first, last] of [['It was not late.', positive], [positive, 'It was not late.'],
    ['Still waiting.', positive], [positive, 'It arrived 0 days late.']] as const) {
    initial.comments[0]!.message = first;
    current.comments[0]!.message = last;
    const revised = await run();
    assert.equal(revised.action, 'HOLD_TEST_SPEND');
    assert.equal(revised.test.held_minor, 25000);
    assert.equal(revised.direct_new_claim_link, false);
    assert.equal(revised.conflicting_comment, key);
  }
  initial.comments[0]!.id = 'unrelated';
  initial.comments[0]!.message = 'It was not late.';
  current.comments[0]!.message = positive;
  assert.deepEqual(await run(), eligible);
  initial.comments = [];
  assert.deepEqual(await run(), eligible);
});

test('B016 revision checks every flight against its own half-open export interval, including older crossing flights', async t => {
  const preview = route(t);
  const previous = archive(), current = archive();
  previous.observed_at = '2026-06-14T23:40:00Z';
  previous.since = '2026-05-31T23:40:00Z';
  previous.until = stamp(7);
  current.service[0]!.transit_max_days = 1;
  const data = projectLocalEvidence(current)!;
  assert.throws(() => projectLocalEvidence(previous), /VALIDATION_ERROR/);
  const prior = structuredClone(data.input.samples[0]!);
  Object.assign(prior, { observed_at: previous.observed_at, since: previous.since, until: previous.until });
  data.input.samples.push(prior);
  await preview(data, 400);
  prior.until = '2026-06-09T08:00:00+08:00';
  await preview(data, 400);
  prior.since = stamp(5);
  prior.until = '2026-06-09T08:00:01+08:00';
  prior.comments = [];
  assert.equal((await preview(data)).action, 'DELIVERY_TEST_ELIGIBLE');
  const ads = prior.ads as { ad_id: string; ended_at?: string }[];
  const older = ads.find(a => a.ad_id === 'old')!;
  older.ended_at = stamp(5);
  await preview(data, 400);
  older.ended_at = stamp(6);
  const latest = data.input.samples[0]!.ads as typeof ads;
  latest.find(a => a.ad_id === 'old')!.ended_at = stamp(6);
  assert.equal((await preview(data)).action, 'DELIVERY_TEST_ELIGIBLE');
});

test('B016 revision keeps at most 96 anonymous classifications, also for native post exports', async t => {
  const preview = route(t);
  const first = graphExport(), latest = graphExport();
  latest.observed_at = stamp(16);
  const row = first.comment_exports[0]!.response.data[0]!;
  first.comment_exports[0]!.response.data = Array.from({ length: 96 }, (_, i) => ({
    ...row, id: i ? 'other-' + i : row.id, message: 'Nothing arrived late.',
  }));
  const draft = await prepareMonitor(JSON.stringify(first));
  const sample = draft.input.samples[0]!;
  assert.doesNotMatch(JSON.stringify(sample), /Nothing arrived|comment-private|other-|never-emit/);
  const unknown = sample.unconfirmed_comment_ids as string[];
  assert.equal(unknown.length, 96);
  assert.equal(new Set(unknown).size, 96);
  assert.ok(unknown.every(id => /^[a-f0-9]{24}$/.test(id)));
  draft.input.samples.push(...projectLocalEvidence(latest)!.input.samples);
  const frozen = await preview(draft);
  assert.equal(frozen.test.held_minor, 25000);
  assert.equal(frozen.conflicting_comment, unknown[0]);
  sample.comments = draft.input.samples[1]!.comments;
  await preview(draft, 400);
  unknown.pop();
  await preview(draft, 400);
  unknown.shift();
  assert.equal((await preview(draft)).action, 'DELIVERY_TEST_ELIGIBLE');
});

test('B008 reversing the product pair after projection cannot reverse verified customer moves', async t => {
  const preview = route(t);
  const payload = projectLocalEvidence(switchExport())!;
  payload.input.products = ['board-b', 'board-a'];
  await preview(payload, 400);
});

test('B036 rejects an impossible notice date and conflicting XML publication identity', () => {
  const record = preprint(1, 10, 'sensor with optical feedback');
  record.announcement = record.announcement.replace('10 Mar', '30 Feb');
  assert.throws(() => projectLocalEvidence(originals(record)), /ARXIV_NOTICE_DATE_REQUIRED/);
  const ep = publication();
  ep.xml = ep.xml.replace('<SDOBI>', '<SDOBI><B110><dnum>9999999</dnum></B110>');
  assert.throws(() => projectLocalEvidence(originals(ep)), /EP_PUBLICATION_MISMATCH/);
});

test('All three scheduled decisions change on new evidence, charge once per claimed version and reject scope drift', async t => {
  const { post, spent, creditLedger } = fixture(t);
  const store = creditLedger.getMonitorStore(MonitorStore);
  const faster = archive();
  faster.service[0]!.transit_max_days--;
  const prior = switchExport();
  prior.tickets.data.pop();
  const captures = [
    [archive(), faster, 'action', 'HOLD_TEST_SPEND', 'DELIVERY_TEST_ELIGIBLE', 8],
    [prior, switchExport(), 'action', 'HOLD_PILOT_SPEND', 'PILOT_THRESHOLD_MET', 8],
    [originals(preprint(1, 1, 'A sensor.')), originals(publication()), 'filing_review',
      'NO_CLEARANCE_EXPAND_SEARCH', 'PAUSE_FOR_ORIGINAL_REVIEW', 12],
  ] as const;
  const jobs = [];
  for (const [first, next, field, initial, final, credits] of captures) {
    const original = projectLocalEvidence(first)!;
    const updated = projectLocalEvidence({ ...next, observed_at: stamp(16) })!;
    const created = await post('jobs', { ...original, max_credits: 2 * credits, interval_hours: 1, report_mode: 'changes_only' });
    assert.equal(created.status, 201);
    const { job_id } = await created.json() as { job_id: string };
    jobs.push({ path: 'jobs/' + job_id, updated, field, initial, final, credits });
  }
  const clock = Date.now();
  assert.equal((await runDue(store, clock)).reported, 3);
  for (const job of jobs) {
    const url = job.path + '/samples';
    const drift = { ...job.updated, input: { ...job.updated.input, unexpected: 'drift' } };
    assert.equal((await post(url, drift)).status, 400);
    const response = await post(url, job.updated);
    assert.equal(response.status, 200);
    assert.equal((await response.json() as { added: number }).added, 1);
  }
  assert.equal((await runDue(store, clock + 3600001)).reported, 3);
  assert.equal(spent(), 0);
  for (const { path, initial, final, credits, field } of jobs) {
    for (const [i, expected] of [initial, final].entries()) {
      const url = path + '/reports/' + (i + 1) + '/claim';
      const receipt = await (await post(url, {})).json() as { credits_charged: number; result: Record<string, unknown> };
      assert.equal(receipt.credits_charged, credits);
      assert.equal(receipt.result[field], expected);
      assert.equal((await (await post(url, {})).json() as { credits_charged: number }).credits_charged, 0);
    }
  }
  assert.equal(spent(), 56);
});

test('B016 waiting alone is not a late-delivery objection and stale terms never open a spend gate', async t => {
  const preview = route(t);
  const raw = archive();
  raw.service[0]!.transit_max_days = 1;
  raw.comments[0]!.message = 'Still waiting.';
  assert.equal((await preview(projectLocalEvidence(raw)!)).direct_new_claim_link, false);
  raw.comments = archive().comments;
  raw.pilot.commit_at = stamp(17);
  assert.equal((await preview(projectLocalEvidence(raw)!)).test.block, 'REFRESH_ARCHIVE_AT_COMMIT');
  raw.pilot.commit_at = stamp(16);
  raw.pilot.copy = 'Two business days';
  assert.equal((await preview(projectLocalEvidence(raw)!)).test.block, 'USE_ONE_CALENDAR_DAY_PROMISE');
});

test('B008 native billing IDs remain local and a stale pair cannot authorize an experiment', async t => {
  const preview = route(t);
  const source = { ...switchExport(), billing_ids: ['prod_Ac9', null] };
  for (const sub of source.subscriptions.data) sub.items.data[0]!.price.product = 'prod_Ac9';
  const request = projectLocalEvidence(source)!;
  assert.doesNotMatch(JSON.stringify(request), /prod_Ac9/);
  assert.equal((await preview(request)).action, 'PILOT_THRESHOLD_MET');
  source.pilot.commit_at = stamp(17);
  assert.equal((await preview(projectLocalEvidence(source)!)).ledger_check.pilot.block, 'REFRESH_AT_COMMIT');
});

test('B036 every inverted version is disputed, including a non-adjacent v1', async t => {
  const source = originals(preprint(1, 3, 'sensor with optical feedback'), preprint(2, 5, 'other'), preprint(3, 1, 'other'));
  const result = await route(t)(projectLocalEvidence(source)!);
  assert.equal(result.excluded.conflicting_documents, 3);
  assert.equal(result.review.matching_documents, 0);
});

test('B016 first sighting within an incomplete page after the baseline does not invent a return', async t => {
  const payload = structuredClone(ads.scenarios[0]!.input) as Prepared['input'];
  payload.samples[1]!.ads = payload.samples[2]!.ads;
  const result = await route(t)({ product: ads.slug, input: payload });
  assert.equal(result.changes.reappeared, 0);
  assert.equal(result.changes.first_observed, 1);
  assert.equal(result.direct_new_claim_link, true);
});

test('B008 counts a first-person complaint separately, never assigning a destination or borrowing its reason', async t => {
  const raw = switchExport();
  raw.tickets.data[0]!.body = 'I am unhappy with board-a because of the price.';
  raw.tickets.data.push({ ...raw.tickets.data[0]!, id: 'noise', customer: 'unrelated', body: 'Thanks for checking!' });
  const result = await route(t)(projectLocalEvidence(raw)!);
  assert.equal(result.reported_switches, 1);
  assert.equal(result.excluded.complaints_only, 1);
  assert.equal(result.ledger_check.unclassified_tickets, 1);
  assert.equal(result.ledger_check.pilot.matched, 1);
});

test('Discovery accepts all three prepared envelopes, uppercases EP family and index IDs and accepts legacy lowercase IDs', async t => {
  const { app } = fixture(t);
  const catalog = await (await app.request('/v1/monitors')).json() as { products: { slug: string; schema: JsonSchemaType }[] };
  const ajv = new AjvJsonSchemaValidator();
  const originalsInput = originals(publication(), { kind: 'patent_index', publicationNumber: 'ep1234567a1' },
    preprint(1, 3, 'sensor with optical feedback'), { kind: 'news_original', url: 'https://press.example/example',
      datePublished: '2026-03-02', articleBody: 'A sensor.' });
  const uncertain = archive();
  uncertain.comments[0]!.message = 'It was not late.';
  for (const value of [archive(), uncertain, switchExport(), originalsInput, graphExport(), capacityArchive(), supportExports(),
    indexExport(), forumOriginals(), marketingOriginals()]) {
    const envelope = await prepareMonitor(JSON.stringify(value));
    const validate = ajv.getValidator(catalog.products.find(p => p.slug === envelope.product)!.schema);
    const result = validate(JSON.parse(JSON.stringify(envelope.input)));
    assert.ok(result.valid, result.errorMessage);
    if (value === originalsInput) {
      const rows = envelope.input.samples[0]!.records as Record<string, unknown>[];
      assert.equal(rows[0]!.family_id, 'FAMILY1');
      assert.equal(rows[1]!.publicationNumber, 'EP1234567A1');
      const legacy = { topic: 't', samples: [{ observed_at: stamp(15), records: [
        { kind: 'patent', family_id: 'family1', publication_id: 'ep1234567a1', published_on: '2026-03-02' },
      ] }] };
      assert.ok(validate(legacy).valid);
      assert.ok(patents.schema.safeParse(legacy).success);
      const clocked = await prepareMonitor(JSON.stringify(cutoffExport('filing')));
      const proof = validate(JSON.parse(JSON.stringify(clocked.input)));
      assert.ok(proof.valid, proof.errorMessage);
    }
  }
});

test('B016 requires a complete affirmative delivery complaint from the same context', async t => {
  const preview = route(t);
  const raw = archive();
  raw.service[0]!.transit_max_days = 1;
  const falseLinks: string[] = [];
  for (const message of ['Nothing arrived late.', 'Not a single order arrived late.', 'My parcel never arrived late.',
    "I don't think delivery was late.", '没有晚到。', '从来没有逾期。', 'My last order from another shop arrived late.',
    'It arrived late. Correction: it arrived early.', '“It arrived late” is not true.', 'I feared late delivery.',
    'It arrived late?', 'It arrived late, or so they said.', '即使晚到也没关系。']) {
    raw.comments[0]!.message = message;
    const result = await preview(projectLocalEvidence(raw)!);
    if (result.direct_new_claim_link || result.action !== 'HOLD_TEST_SPEND' || result.test.held_minor !== 25000) falseLinks.push(message);
  }
  assert.deepEqual(falseLinks, []);
  for (const message of ['My parcel arrived late.', 'Delivery was late!', '我的包裹晚到了。', '订单逾期送达。']) {
    raw.comments[0]!.message = message;
    assert.equal((await preview(projectLocalEvidence(raw)!)).action, 'DELIVERY_TEST_ELIGIBLE', message);
  }
});

test('B008 retracted or internally contradictory moves never count toward a pilot', async t => {
  const preview = route(t);
  const falseMoves: string[] = [];
  for (const correction of [' We switched back.', ' We returned to board-a.', ' We are using board-a again.',
    ' We only tried it.', ' Correction: the move failed.', ' 后来又换回去了。', ', then we moved back.',
    ' and later reverted.', ' and we did not migrate.']) {
    const source = switchExport();
    const row = source.tickets.data[0]!;
    row.body = row.body.slice(0, -1) + (correction.startsWith(' ') && !correction.startsWith(' and') ? '.' : '') + correction;
    const result = await preview(projectLocalEvidence(source)!);
    if (result.reported_switches !== 1 || result.action !== 'HOLD_PILOT_SPEND' ||
      result.ledger_check.matched_cancellations !== 1) falseMoves.push(correction);
  }
  assert.deepEqual(falseMoves, []);
});

test('B008 a withdrawal supersedes an earlier move without contaminating unrelated customers', async t => {
  const preview = route(t);
  const source = switchExport();
  const first = source.tickets.data[0]!;
  const followUp = { ...first, id: 'later', created_at: stamp(13), body: 'We returned to board-a.' };
  source.tickets.data.unshift(followUp);
  const run = () => preview(projectLocalEvidence(source)!);
  const held = await run();
  assert.equal(held.action, 'HOLD_PILOT_SPEND');
  assert.equal(held.ledger_check.check_first.need, 'VERIFY_LATEST_MOVE');
  assert.equal(held.reported_switches, 1);
  followUp.created_at = first.created_at;
  assert.equal((await run()).action, 'HOLD_PILOT_SPEND');
  followUp.created_at = stamp(8);
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  followUp.created_at = stamp(13);
  followUp.customer = 'unrelated';
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  followUp.customer = first.customer;
  followUp.body = 'Thanks for your help!';
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
});

test('B036 accept only affirmative inclusion of a feature in a claim or paragraph', async t => {
  const preview = route(t);
  const falseHits: string[] = [];
  const run = (record: unknown) => preview(projectLocalEvidence(originals(record))!);
  for (const clause of ['that excludes optical feedback', 'devoid of optical feedback', 'lacking optical feedback',
    'free of optical feedback', 'operating in the absence of optical feedback', 'omitting optical feedback',
    'that disables optical feedback', 'that would benefit from optical feedback', 'with optical feedback removed',
    'with optical feedback. This element is excluded', 'with optical feedback or a light', 'unrelated to optical feedback']) {
    const ep = await run(publication(clause));
    const paper = await run(preprint(1, 3, 'A sensor ' + clause + '.'));
    if (ep.review.matching_documents || paper.review.matching_documents) falseHits.push(clause);
  }
  assert.deepEqual(falseHits, []);
  for (const clause of ['with optical feedback', 'that includes optical feedback', 'further comprising an optical feedback loop']) {
    assert.equal((await run(publication(clause))).review.matching_documents, 1, clause);
  }
  assert.equal((await run(preprint(1, 3, 'A device comprising a sensor and optical feedback.'))).review.matching_documents, 1);
});

test('B008 a later confirmation needs a new end event after withdrawal, even across exports', async t => {
  const preview = route(t);
  const old = switchExport();
  old.tickets.data.push({ ...old.tickets.data[0]!, id: 'amendment', created_at: stamp(12), body: 'We switched back.' });
  const next = switchExport();
  next.observed_at = stamp(16);
  next.tickets.data[0] = { ...next.tickets.data[0]!, id: 'confirmed', created_at: stamp(13),
    body: '我们已从board-a换到board-b，因为价格上涨。' };
  const run = async () => {
    const data = projectLocalEvidence(old)!;
    data.input.samples.unshift(...projectLocalEvidence(next)!.input.samples);
    assert.doesNotMatch(JSON.stringify(data), /switched back|价格上涨|amendment/);
    return preview(data);
  };
  assert.equal((await run()).action, 'HOLD_PILOT_SPEND');
  next.subscriptions.data[0] = { ...next.subscriptions.data[0]!, id: 'replacement', ended_at: Date.parse(stamp(14)) / 1000 };
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
});

test('B036 affirmative component lists keep reference numerals and distinguish removed components', async t => {
  const preview = route(t);
  const check = (text: string) => preview(projectLocalEvidence(originals(preprint(1, 3, text)))!);
  assert.equal((await check('A device comprising a sensor (12) and an optical feedback loop (14).')).review.matching_documents, 1);
  assert.equal((await check('A device comprising a sensor (12) and an optical feedback loop (14) that was removed.')).review.matching_documents, 0);
});

test('B016 an observed flight end cannot be erased or postponed by a later archive', async t => {
  const preview = route(t);
  const earlier = archive();
  earlier.service[0]!.transit_max_days = 1;
  function setEnd(raw: ReturnType<typeof archive>, end?: string) {
    for (const ad of raw.pages.flatMap(p => p.data)) if (ad.id === 'live') Object.assign(ad, { ad_delivery_stop_time: end });
  }
  setEnd(earlier, '2026-06-10T19:00:00Z');
  const current = archive();
  current.observed_at = stamp(16);
  current.service[0]!.transit_max_days = 1;
  const run = () => {
    const data = projectLocalEvidence(current)!;
    data.input.samples.push(...projectLocalEvidence(earlier)!.input.samples);
    return preview(data);
  };
  for (const end of [undefined, stamp(14)]) {
    setEnd(current, end);
    const report = await run();
    assert.equal(report.direct_new_claim_link, false);
    assert.equal(report.action, 'HOLD_TEST_SPEND');
    assert.equal(report.conflicting_ad, 'live');
    assert.deepEqual(report.conflicting_end, { ad_id: 'live', known_end: '2026-06-10T19:00:00.000Z',
      reported_end: end ? new Date(end).toISOString() : null });
  }
  setEnd(current, '2026-06-11T03:00:00+08:00');
  const consistent = await run();
  assert.equal(consistent.conflicting_ad, null);
  assert.equal(consistent.rejected.outside_flight, 1);
  setEnd(earlier);
  const closed = await run();
  assert.equal(closed.conflicting_ad, null);
  assert.equal(closed.rejected.outside_flight, 1);
  setEnd(current, stamp(14));
  assert.equal((await run()).action, 'DELIVERY_TEST_ELIGIBLE');
});

test('B008 reverse reports obey the same horizon as the billing evidence, including the exact boundary', async t => {
  const preview = route(t);
  const raw = switchExport();
  const recent = { id: 8, productUrl: 'https://www.capterra.com/p/88/board-a/', switchedFrom: [{ slug: 'board-b' }],
    switchingReasons: 'Lower pricing', incentivized: false };
  const payload = (createdUtc?: number) => projectLocalEvidence({ ...raw, reviews: [{ ...recent, createdUtc }] })!;
  const start = Date.parse(stamp(3)) / 1000;
  for (const time of [Date.parse('2024-01-01T00:00:00Z') / 1000, start - 1]) {
    const report = await preview(payload(time));
    assert.equal(report.ledger_check.pilot.opposing_reports, 0);
    assert.equal(report.reported_switches, 2);
    assert.equal(report.action, 'PILOT_THRESHOLD_MET');
  }
  for (const time of [start, start + 1, undefined]) {
    const report = await preview(payload(time));
    assert.equal(report.ledger_check.pilot.opposing_reports, 1);
    assert.equal(report.action, 'HOLD_PILOT_SPEND');
  }
  const before = payload(start - 1);
  before.input.samples[0]!.observed_at = stamp(14);
  const after = payload();
  after.input.samples.push(...before.input.samples);
  assert.equal((await preview(after)).ledger_check.pilot.opposing_reports, 0);
  const later = projectLocalEvidence({ source: 'switch-ledger', products: raw.products, observed_at: stamp(16),
    reviews: [{ ...recent, createdUtc: Date.parse(stamp(15)) / 1000 + 1 }] })!;
  const base = projectLocalEvidence(raw)!;
  base.input.samples.push(...later.input.samples);
  const pending = await preview(base);
  assert.equal(pending.ledger_check.pilot.opposing_reports, 0);
  assert.equal(pending.ledger_check.pilot.block, 'REFRESH_BOTH_EXPORTS');
  assert.throws(() => payload(Date.parse(stamp(15)) / 1000 + 1), /FUTURE_REVIEW/);
});

test('B036 publication clock is UTC across equivalent offsets while date-only records keep their calendar day', async t => {
  const preview = route(t);
  const run = (datePublished: string, dateModified?: string) => preview(projectLocalEvidence(originals({
    kind: 'news_original', url: 'https://press.example/a', articleBody: 'A sensor with optical feedback.', datePublished, dateModified,
  }))!);
  const utc = await run('2026-03-15T06:30:00Z');
  assert.equal(utc.review.matching_documents, 0);
  assert.equal(utc.review.same_day_documents, 1);
  assert.deepEqual(await run('2026-03-14T23:30:00-07:00'), utc);
  assert.equal((await run('2026-03-15T00:30:00+07:00', '2026-03-14T17:30:00Z')).review.matching_documents, 1);
  const dated = await run('2026-03-14');
  assert.equal(dated.review.matching_documents, 1);
  assert.ok(!('published_at' in dated.timeline[0]));
});

test('B036 a future news or arXiv announcement clock cannot establish prior publication, including same-day minutes', async t => {
  const preview = route(t);
  const article = { kind: 'news_original', url: 'https://press.example/a', articleBody: 'A sensor with optical feedback.',
    datePublished: '2026-03-14T00:02:00Z' };
  const paper = preprint(1, 14, 'A sensor with optical feedback.');
  paper.announcement = paper.announcement.replace('00:00:00 +0000', '02:02:00 +0200');
  const run = (observed_at: string) => preview(projectLocalEvidence({ ...originals(article, paper), observed_at })!);
  for (const at of ['2026-03-14T00:01:00Z', '2026-03-14T08:01:00+08:00', '2026-03-13T17:01:00-07:00']) {
    const early = await run(at);
    assert.equal(early.review.matching_documents, 0);
    assert.equal(early.excluded.future_records, 2);
    assert.equal(early.earliest_public_on, null);
  }
  const available = await run('2026-03-13T17:02:00-07:00');
  assert.equal(available.review.matching_documents, 2);
  assert.equal(available.excluded.future_records, 0);
  const changed = await preview(projectLocalEvidence({ ...originals({ ...article, dateModified: '2026-03-14T00:03:00Z' }),
    observed_at: '2026-03-14T00:02:00Z' })!);
  assert.equal(changed.excluded.future_records, 1);
  assert.equal(changed.review.matching_documents, 0);
});

test('B036 version order also checks the exact UTC clock across same-day notices', async t => {
  const preview = route(t);
  const first = preprint(1, 14, 'A sensor.');
  first.announcement = first.announcement.replace('00:00:00 +0000', '12:00:00 +0000');
  const second = preprint(2, 14, 'A sensor with optical feedback.');
  const run = (clock: string) => preview(projectLocalEvidence(originals({
    ...second, announcement: second.announcement.replace('00:00:00 +0000', clock),
  }, first))!);
  const inverted = await run('12:30:00 +0100');
  assert.equal(inverted.review.matching_documents, 0);
  assert.equal(inverted.excluded.conflicting_documents, 2);
  assert.equal((await run('13:30:00 +0100')).review.matching_documents, 1);
});

function cutoffExport(basis: 'filing' | 'publication') {
  const target = publication(undefined, 'c1', '20260401');
  target.xml = target.xml.replace('1234567', '7654321').replace('<SDOBI>', '<SDOBI><B220><date>20260315</date></B220>');
  target.expected_id = 'EP7654321A1';
  const { cutoff_on: _cutoff, ...scope } = originals();
  return { ...scope, cutoff_source: { basis, publication_id: 'ep7654321a1' }, records: [target, publication(undefined, 'c1', '20260320')] };
}

test('B036 an EP original supplies the filing or publication cutoff without lending its own features', async t => {
  const preview = route(t);
  const prepare = (basis: 'filing' | 'publication') => prepareMonitor(JSON.stringify(cutoffExport(basis)));
  const filed = await prepare('filing');
  assert.doesNotMatch(JSON.stringify(filed), /<B220>|ep-patent-document|housing/);
  const first = await preview(filed);
  assert.equal(first.review.cutoff_on, '2026-03-15');
  assert.equal(first.cutoff_evidence.locator, 'B220/date');
  assert.equal(first.cutoff_evidence.publication_id, 'EP7654321A1');
  assert.match(first.cutoff_evidence.verify_url, /20260401\/patents\/EP7654321NWA1\/document.xml$/);
  assert.equal(first.review.matching_documents, 0);
  assert.equal(first.filing_review, 'NO_CLEARANCE_EXPAND_SEARCH');
  const published = await preview(await prepare('publication'));
  assert.equal(published.review.cutoff_on, '2026-04-01');
  assert.equal(published.cutoff_evidence.locator, '@date-publ');
  assert.equal(published.review.matching_documents, 1);
  assert.equal(published.review.same_day_documents, 0);
  assert.equal(published.review.focus.days_before_cutoff, 12);
  assert.equal(published.filing_review, 'PAUSE_FOR_ORIGINAL_REVIEW');
  assert.deepEqual(published.timeline.map((d: { reference: string }) => d.reference), ['EP1234567A1']);
  const { observed_at, records, ...scope } = cutoffExport('publication');
  const repeated = await prepareMonitor(JSON.stringify({ scope, captures: [
    { observed_at, records: [records[0]] }, { observed_at: stamp(16), records },
  ] }));
  assert.equal((await preview(repeated)).review.matching_documents, 1);
});

test('B036 the cutoff clock cannot borrow a priority, misplaced date, future publication or mismatched target', async t => {
  const preview = route(t);
  const raw = cutoffExport('filing');
  const target = raw.records[0]!;
  const noFiling = target.xml.replace('<B220><date>20260315</date></B220>', '');
  for (const xml of [noFiling, noFiling.replace('<description>', '<description><B220><date>20260315</date></B220>'),
    target.xml.replace('20260315', '20260420')]) {
    assert.throws(() => projectLocalEvidence({ ...raw, records: [{ ...target, xml }] }));
  }
  assert.throws(() => projectLocalEvidence({ ...raw, cutoff_on: '2022-01-01' }));
  assert.throws(() => projectLocalEvidence({ ...raw, observed_at: '2026-03-30T00:00:00Z' }));
  assert.throws(() => projectLocalEvidence({ ...raw, records: raw.records.slice(1) }));
  const data = projectLocalEvidence(raw)!;
  assert.equal(patents.schema.safeParse({ ...data.input, samples: [{ ...data.input.samples[0], observed_at: 'invalid' }] }).success, false);
  await preview({ ...data, input: { ...data.input, cutoff_on: '2026-03-16' } }, 400);
  const rows = data.input.samples[0]!.records as Record<string, unknown>[];
  rows.push({ ...rows[0], B220: '20260301' });
  await preview(data, 400);
  rows.pop();
  rows.shift();
  await preview(data, 400);
});

function indexExport() {
  const paper = preprint(1, 11, 'A sensor with optical feedback.');
  const article = { url: 'https://press.example/a', datePublished: '2026-03-10', articleBody: 'A sensor.' };
  return { ...originals(publication().xml, paper, article), indexes: [
    { source: 'serpapi-patents', response: { organic_results: [
      { publication_number: 'ep1234567a1', publication_date: '2026-03-04' },
      { publication_number: 'EP2222222A1', publication_date: '2026-02-01' },
    ] } },
    { source: 'arxiv-atom', xml: '<feed xmlns="http://www.w3.org/2005/Atom"><entry>' +
      '<id>https://arxiv.org/abs/2602.00001v1</id><published>2026-02-02T00:00:00Z</published></entry>' +
      '<entry><id>http://arxiv.org/abs/2602.00001v2</id></entry></feed>' },
    { source: 'newsapi', response: { status: 'ok', articles: [{ url: article.url + '?utm_source=archive' }] } },
  ] };
}

test('B036 intake associates search rows with downloaded originals without borrowing index dates or versions', async t => {
  const preview = route(t);
  const raw = indexExport();
  const run = async (records: unknown[]) => {
    const prepared = await prepareMonitor(JSON.stringify({ ...raw, records }));
    assert.doesNotMatch(JSON.stringify(prepared), /<feed|<entry|optical feedback|<claims|utm_source/);
    return preview(prepared);
  };
  const result = await run(raw.records.toReversed());
  assert.equal(result.review.matching_documents, 2);
  assert.equal(result.earliest_public_on, '2026-03-04');
  assert.deepEqual(result.candidate_check.items.map((r: any) => [r.reference, r.status]), [
    ['EP1234567A1', 'EARLIER_MATCH'], ['EP2222222A1', 'NEED_ORIGINAL'], ['2602.00001v1', 'EARLIER_MATCH'],
    ['2602.00001v2', 'NEED_ORIGINAL'], ['https://press.example/a', 'CHECK_FEATURES'],
  ]);
  const missing = await run([]);
  assert.equal(missing.review.matching_documents, 0);
  assert.equal(missing.earliest_public_on, null);
  assert.equal(missing.candidate_check.missing, 5);
  assert.equal(missing.filing_review, 'GET_INDEXED_ORIGINALS');
  const undated = await run([{ version_text: preprint(1, 11, 'A sensor with optical feedback.').version_text }]);
  assert.equal(undated.candidate_check.items[2].status, 'NEED_PUBLIC_DATE');
  assert.equal(undated.review.matching_documents, 0);
  const wrong = await run([publication(undefined, 'c1', '20260320').xml]);
  assert.equal(wrong.review.matching_documents, 0);
  assert.equal(wrong.candidate_check.items[0].status, 'RECHECK_INDEX_DATE');
  assert.equal((await run([publication().xml, publication('without optical feedback').xml])).candidate_check.items[0].status, 'CONFLICT');
});

test('B036 intake one bounded EP fetch checks both the requested date and document, with no network fallback', async t => {
  const preview = route(t);
  const { observed_at: _capture, records: _files, ...scope } = indexExport();
  const input = { ...scope, fetch_ep: { publication_id: 'ep1234567a1' } };
  const calls: string[] = [];
  let reply = () => new Response(publication().xml, { headers: { 'content-type': 'application/xml;charset=UTF-8' } });
  const network: NonNullable<Parameters<typeof fetchPublicOriginals>[1]> = {
    lookupFn: async host => { assert.equal(host, 'data.epo.org'); return [{ address: '1.1.1.1' }]; },
    fetchImpl: async (url, init) => {
      calls.push(url);
      assert.equal(init.redirect, 'manual');
      assert.doesNotMatch(JSON.stringify(init.headers), /authorization|cookie|token/i);
      return reply();
    },
  };
  await assert.rejects(prepareMonitor(JSON.stringify(input), { network }));
  for (const fetch_ep of [{ publication_id: 'https://example.com/' }, { publication_id: 'EP9999999A1' },
    { ...input.fetch_ep, published_on: '2026-05-05' }, { ...input.fetch_ep, headers: { Authorization: 'x' } }]) {
    await assert.rejects(fetchPublicOriginals({ ...input, fetch_ep }, network));
  }
  await assert.rejects(fetchPublicOriginals(input, { ...network, lookupFn: async () => [{ address: '127.0.0.1' }] }), /EP_SOURCE_UNAVAILABLE/);
  assert.equal(calls.length, 0);
  const data = await prepareMonitor(JSON.stringify(input), { fetchOfficial: true, network });
  assert.deepEqual(calls, ['https://data.epo.org/publication-server/rest/v1.2/publication-dates/20260304/patents/EP1234567NWA1/document.xml']);
  const check = await preview(data);
  assert.equal(check.review.matching_documents, 1);
  assert.equal(check.candidate_check.missing, 4);
  assert.doesNotMatch(JSON.stringify(data), /<claim|housing/);
  const xml = (body: string) => new Response(body, { headers: { 'content-type': 'text/xml' } });
  for (const [response, error] of [
    [() => new Response('', { status: 302, headers: { location: 'https://example.com/' } }), /SOURCE_HTTP_302/],
    [() => new Response('', { status: 429 }), /SOURCE_HTTP_429/],
    [() => new Response('not an original'), /INVALID_EP_RESPONSE/],
    [() => xml(publication().xml.replace('1234567', '1234568')), /EP_PUBLICATION_MISMATCH/],
    [() => xml(publication(undefined, 'c1', '20260305').xml), /EP_PUBLICATION_DATE_CONFLICT/],
    [() => xml(' '.repeat(524289)), /SOURCE_TOO_LARGE/],
  ] as const) {
    reply = response;
    const prior: number = calls.length;
    await assert.rejects(fetchPublicOriginals(input, network), error);
    assert.equal(calls.length, prior + 1);
  }
});

test('B036 intake keeps each missing candidate recoverable under a bounded report and rejects malformed index data', async t => {
  const preview = route(t);
  const rows = Array.from({ length: 32 }, (_, i) => ({ publicationNumber: 'US' + String(i + 1).padStart(26, '0') + 'A1' }));
  const capture = (indexes: unknown[]) => projectLocalEvidence({ ...originals(), indexes })!;
  const list = { source: 'anyapi-patents', response: { data: { results: rows } } };
  const report = await preview(capture([list]));
  assert.equal(report.candidate_check.missing, 32);
  assert.deepEqual(report.candidate_check.statuses_in_first_seen_order, Array(32).fill('NEED_ORIGINAL'));
  assert.throws(() => capture([list, { source: 'litescrape-patents', response: { patents: [{ publication_number: 'EP9876543A1' }] } }]), /INDEX_LIMIT/);
  assert.throws(() => capture([{ ...list, response: { ...list.response, error: 'expired' } }]));
  assert.throws(() => capture([{ source: 'arxiv-atom', xml: '<!DOCTYPE feed><feed/>' }]), /INVALID_ARXIV_INDEX/);
  assert.throws(() => capture([{ source: 'newsapi', response: { status: 'ok', articles: [{ url: 'https://press.example/a?token=private' }] } }]));
});

function supportExports() {
  const base = switchExport();
  const plans = base.subscriptions.data.map((s, i) => ({
    ...s, object: 'subscription', id: 'sub_' + i, livemode: true,
    customer: { id: 'cus_' + i, object: 'customer', email: 'do-not-send' },
    items: { ...s.items, object: 'list', data: [{ object: 'subscription_item', subscription: 'sub_' + i,
      price: { object: 'price', product: { object: 'product', id: 'prod_Board' } } }] },
  }));
  const tickets = base.tickets.data.map((t, i) => ({ id: 400 + i, submitter_id: 700 + i, requester_id: 700 + i,
    description: t.body, created_at: t.created_at, updated_at: t.created_at, is_public: true }));
  const users = tickets.map(t => ({ id: t.requester_id, external_id: 'cus_' + (t.requester_id - 700), role: 'end-user' }));
  return { ...base, billing_ids: ['prod_Board', null],
    subscriptions: { object: 'list', url: '/v1/subscriptions', data: plans, has_more: false },
    tickets: { tickets, users, previous_page: null, next_page: null as string | null, count: tickets.length } };
}

test('B008 intake accepts the native Stripe list and joins Zendesk requester identities without a labeled case table', async t => {
  const preview = route(t);
  const source = supportExports();
  const request = await prepareMonitor(JSON.stringify(source));
  assert.doesNotMatch(JSON.stringify(request), /sub_0|prod_Board|cus_1|do-not-send|price doubled|requester_id/);
  const report = await preview(request);
  assert.equal(report.action, 'PILOT_THRESHOLD_MET');
  assert.equal(report.ledger_check.pilot.matched, 2);
  const run = async () => preview(projectLocalEvidence(source)!);
  source.tickets.users.reverse();
  assert.deepEqual(await run(), report);
  source.tickets.users[0]!.external_id = 'cus_unrelated';
  assert.equal((await run()).ledger_check.pilot.matched, 1);
  source.tickets.users[0]!.external_id = 'cus_0';
  assert.throws(() => projectLocalEvidence(source), /AMBIGUOUS_CUSTOMER_LINK/);
  for (const change of [
    (s: typeof source) => { s.subscriptions.url = '/v1/invoices'; },
    (s: typeof source) => { s.subscriptions.data[0]!.items.data[0]!.subscription = 'sub_1'; },
    (s: typeof source) => { s.subscriptions.data[0]!.livemode = false; },
    (s: typeof source) => { s.tickets.tickets[0]!.submitter_id = 333; },
    (s: typeof source) => { s.tickets.users[0]!.role = 'agent'; },
  ]) {
    const invalid = supportExports();
    change(invalid);
    assert.throws(() => projectLocalEvidence(invalid));
  }
});

test('B008 intake checks Stripe page continuation and refuses to fund from a partial support export', async t => {
  const preview = route(t);
  const { subscriptions, ...base } = supportExports();
  const pages = subscriptions.data.map((s, i) => ({ starting_after: i ? 'sub_0' : null,
    response: { ...subscriptions, has_more: i === 0, data: [s] } }));
  const run = async (list: unknown) => preview(projectLocalEvidence({ ...base, subscriptions: list })!);
  assert.equal((await run({ pages })).action, 'PILOT_THRESHOLD_MET');
  for (const list of [pages[0]!.response, { pages: pages.slice(0, 1) }]) {
    assert.equal((await run(list)).ledger_check.pilot.block, 'REFRESH_BOTH_EXPORTS');
  }
  await assert.rejects(run({ pages: pages.slice(1) }), /BROKEN_SUBSCRIPTION_CHAIN/);
  base.tickets.next_page = 'https://example.invalid/page2';
  assert.equal((await run(subscriptions)).action, 'HOLD_PILOT_SPEND');
  base.tickets.next_page = null;
  base.tickets.tickets[0]!.updated_at = stamp(13);
  assert.equal((await run(subscriptions)).ledger_check.pilot.block, 'REFRESH_BOTH_EXPORTS');
});

function graphExport() {
  const { pilot, service, pages } = archive();
  service[0]!.transit_max_days = 1;
  const request = { ad_type: 'ALL', ad_active_status: 'ALL', ad_reached_countries: ['US'], search_page_ids: ['p'],
    ad_delivery_date_min: '2026-06-01', ad_delivery_date_max: '2026-06-14' };
  return { source: 'meta-archive', observed_at: stamp(15), pilot, service, pages: [
    { request, response: { data: [pages[0]!.data[0]!], summary: { total_count: 2 }, paging: {
      cursors: { after: 'token-private' }, next: 'https://graph.facebook.com/v24.0/ads_archive?after=token-private' } } },
    { request: { ...request, after: 'token-private' }, response: { data: [
      { ...pages[0]!.data[1]!, ad_delivery_stop_time: stamp(14) },
    ] } },
  ], creative_export: { data: [{ id: 'live', creative: { id: 'creative-1', video_id: 'v1', effective_object_story_id: 'p_101' } }] },
  comment_exports: [{ object_id: 'p_101', response: { data: [{ id: 'comment-private', message: 'My package arrived late.',
    created_time: stamp(12), object: { id: 'p_101' }, from: { name: 'never-emit' } }] } }] };
}

test('B016 intake binds raw Graph request pages to dated post comments and retains flight evidence', async t => {
  const preview = route(t);
  const source = graphExport();
  const run = async () => {
    const data = await prepareMonitor(JSON.stringify(source));
    assert.doesNotMatch(JSON.stringify(data), /never-emit|token-private|p_101|comment-private|package arrived/);
    return preview(data);
  };
  const result = await run();
  assert.equal(result.action, 'DELIVERY_TEST_ELIGIBLE');
  assert.equal(result.focus.ad_id, 'live');
  assert.equal(result.focus.ended_at, '2026-06-14T00:00:00.000Z');
  assert.deepEqual(result.focus.reply_origin, ['post', 1, 1]);
  assert.match(result.focus.comment_id, /^[a-f0-9]{24}$/);
  assert.equal(result.from, '2026-06-01T00:00:00.000Z');
  source.pages.reverse();
  assert.deepEqual(await run(), result);
  source.comment_exports[0]!.response.data[0]!.created_time = stamp(14);
  const rejected = await run();
  assert.equal(rejected.action, 'HOLD_TEST_SPEND');
  assert.equal(rejected.rejected.outside_flight, 1);
  assert.equal(rejected.outside_flight_focus.ended_at, result.focus.ended_at);
  assert.equal(rejected.outside_flight_focus.comment_id, result.focus.comment_id);
});

test('B016 intake cannot assert ALL for a partial, changed or wrong-scope cursor export, or reuse a post alias', async t => {
  const preview = route(t);
  for (const mutate of [
    (s: ReturnType<typeof graphExport>) => { s.pages.pop(); },
    (s: ReturnType<typeof graphExport>) => { delete s.pages[0]!.response.summary; },
    (s: ReturnType<typeof graphExport>) => { s.pages[0]!.response.summary!.total_count++; },
    (s: ReturnType<typeof graphExport>) => { s.creative_export.data = []; },
    (s: ReturnType<typeof graphExport>) => { s.comment_exports = []; },
  ]) {
    const source = graphExport();
    mutate(source);
    const result = await preview(projectLocalEvidence(source)!);
    assert.equal(result.action, 'HOLD_TEST_SPEND');
    assert.equal(result.direct_new_claim_link, false);
  }
  for (const mutate of [
    (s: ReturnType<typeof graphExport>) => { s.pages.shift(); },
    (s: ReturnType<typeof graphExport>) => { s.pages[0]!.request.ad_active_status = 'ACTIVE'; },
    (s: ReturnType<typeof graphExport>) => { s.pages[0]!.request.ad_delivery_date_min = '2026-06-02'; },
    (s: ReturnType<typeof graphExport>) => { s.pages[0]!.response.paging!.cursors.after = 'other'; },
    (s: ReturnType<typeof graphExport>) => { s.comment_exports[0]!.response.data[0]!.object.id = 'other'; },
    (s: ReturnType<typeof graphExport>) => { s.creative_export.data[0]!.creative.video_id = 'other'; },
    (s: ReturnType<typeof graphExport>) => { Object.assign(s.pages[1]!.response, { error: { message: 'denied' } }); },
  ]) {
    const source = graphExport();
    mutate(source);
    assert.throws(() => projectLocalEvidence(source));
  }
  const video = graphExport();
  video.comment_exports[0]!.object_id = video.comment_exports[0]!.response.data[0]!.object.id = 'v1';
  assert.deepEqual((await preview(projectLocalEvidence(video)!)).focus.reply_origin, ['video', 1, 1]);
  video.pages[0]!.response.data[0]!.video_id = 'v1';
  assert.equal((await preview(projectLocalEvidence(video)!)).action, 'HOLD_TEST_SPEND');
  const reused = graphExport();
  reused.creative_export.data.push({ id: 'other-flight', creative: { ...reused.creative_export.data[0]!.creative } });
  assert.equal((await preview(projectLocalEvidence(reused)!)).action, 'HOLD_TEST_SPEND');
});

function paperHtml(version = 1) {
  return '<html><head><link rel="canonical" href="https://arxiv.org/html/2602.00001v' + version + '"></head>' +
    '<body><article class="ltx_document"><p class="ltx_p">A sensor with <em>optical feedback</em>.</p>' +
    '</article></body></html>';
}

test('B036 intake fetches a bounded arXiv topic search and one versioned HTML, and waits for exact publication evidence', async t => {
  const preview = route(t);
  const { observed_at: _capture, records: _docs, ...base } = originals();
  const source = { ...base, topic: 'optical alignment', fetch_arxiv: { send_topic: true } };
  const atom = indexExport().indexes[1]!.xml!;
  const notice = preprint(1, 11, 'A sensor with optical feedback.').announcement;
  const calls: URL[] = [];
  let html = paperHtml(), feed = atom, status = 200;
  const network = {
    lookupFn: async () => [{ address: '1.1.1.1' }],
    fetchImpl: async (url: string) => {
      const target = new URL(url);
      calls.push(target);
      assert.equal(target.protocol, 'https:');
      if (target.host === 'export.arxiv.org') return new Response(feed, { headers: { 'content-type': 'application/atom+xml' } });
      assert.equal(target.host, 'arxiv.org');
      return new Response(html, { status, headers: { 'content-type': 'text/html;charset=UTF-8' } });
    },
  };
  const run = (value: unknown) => prepareMonitor(JSON.stringify(value), { fetchOfficial: true, network });
  await assert.rejects(run({ ...source, fetch_arxiv: {} }));
  await assert.rejects(run({ ...source, topic: 'email:foo@example.com' }));
  assert.equal(calls.length, 0);
  const without = await run(source);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]!.pathname, '/api/query');
  assert.equal(calls[0]!.searchParams.get('max_results'), '3');
  assert.match(calls[0]!.searchParams.get('search_query')!, /all:"optical alignment".*submittedDate:.*202603152359/);
  assert.equal(calls[1]!.href, 'https://arxiv.org/html/2602.00001v1');
  assert.doesNotMatch(JSON.stringify(calls), /sensor|feedback/);
  assert.doesNotMatch(JSON.stringify(without), /ltx_document|<em>|optical feedback/);
  const pending = await preview(without);
  assert.equal(pending.review.matching_documents, 0);
  assert.equal(pending.earliest_public_on, null);
  assert.deepEqual(pending.candidate_check.items.map((r: any) => r.status), ['NEED_PUBLIC_DATE', 'NEED_ORIGINAL']);
  const result = await preview(await run({ ...source, announcements: [notice] }));
  assert.equal(result.review.matching_documents, 1);
  assert.equal(result.review.focus.published_on, '2026-03-11');
  assert.equal(result.review.focus.verify_url, 'https://arxiv.org/abs/2602.00001v1');
  assert.equal(result.filing_review, 'PAUSE_FOR_ORIGINAL_REVIEW');
  status = 404;
  assert.equal((await preview(await run(source))).candidate_check.missing, 2);
  status = 200;
  html = paperHtml(2);
  await assert.rejects(run(source), /ARXIV_VERSION_MISMATCH/);
  html = paperHtml().replace('rel="canonical"', 'rel="irrelevant"');
  await assert.rejects(run(source), /ARXIV_HTML_ID_REQUIRED/);
  html = paperHtml().replace('</head>', '<meta name="citation_arxiv_id" content="2602.00003"></head>');
  await assert.rejects(run(source), /ARXIV_VERSION_MISMATCH/);
  feed = feed.replace('https://arxiv.org/', 'https://example.org/');
  await assert.rejects(run(source), /INVALID_ARXIV_INDEX/);
});

test('B008 intake replays a complete Zendesk conversation, never the agent response as a customer switch', async t => {
  const preview = route(t);
  const raw = supportExports();
  const first = raw.tickets.tickets[0]!;
  first.updated_at = stamp(13);
  const initial = { id: 900, author_id: first.requester_id, created_at: first.created_at, public: true, body: first.description };
  const reply = { ...initial, id: 901, author_id: 333, created_at: stamp(13), body: 'We switched back.' };
  const thread = { ticket_id: first.id, response: { previous_page: null, next_page: null, count: 2, comments: [reply, initial] } };
  const run = () => preview(projectLocalEvidence({ ...raw, tickets: { ...raw.tickets, comment_exports: [thread] } })!);
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  reply.author_id = first.requester_id;
  const hold = await run();
  assert.equal(hold.action, 'HOLD_PILOT_SPEND');
  assert.equal(hold.ledger_check.pilot.matched, 1);
  reply.body = 'Thanks again.';
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  thread.response.comments.shift();
  assert.equal((await run()).ledger_check.pilot.block, 'REFRESH_BOTH_EXPORTS');
  thread.ticket_id++;
  assert.throws(run, /CHECK_TICKET_THREAD/);
});

test('B036 intake a later matching notice dates the unchanged paper, never a conflicting copy', async t => {
  const preview = route(t);
  const indexed = indexExport();
  const source = { ...originals({ html: paperHtml() }), indexes: [indexed.indexes[1]] };
  const notice = preprint(1, 11, 'A sensor with optical feedback.').announcement;
  const run = async (html: string, announcement: string) => {
    const data = projectLocalEvidence(source)!;
    const next = projectLocalEvidence({ ...source, records: [{ html }], announcements: [announcement], observed_at: stamp(16) })!;
    data.input.samples.push(...next.input.samples);
    return preview(data);
  };
  const dated = await run(paperHtml(), notice);
  assert.equal(dated.review.matching_documents, 1);
  assert.equal(dated.review.focus.locator, 'Paragraph 1');
  assert.equal(dated.review.focus.original_url, 'https://arxiv.org/html/2602.00001v1');
  assert.equal((await run(paperHtml(), notice.replace('00001v1', '00001v2'))).review.matching_documents, 0);
  const conflict = await run(paperHtml().replace('A sensor', 'A sensor housing'), notice);
  assert.equal(conflict.review.matching_documents, 0);
  assert.equal(conflict.candidate_check.items[0].status, 'CONFLICT');
});

test('B016 intake explicitly fetches bounded official pages, rebuilds cursors and never forwards a credential to a next URL', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(stamp(15)) });
  const preview = route(t);
  const { pilot, service, pages, comment_exports, creative_export } = graphExport();
  const source = { source: 'meta-archive', page_id: '123', region: 'US', pilot, service, creative_export, comment_exports };
  creative_export.data[0]!.creative.effective_object_story_id = '123_101';
  comment_exports[0]!.object_id = comment_exports[0]!.response.data[0]!.object.id = '123_101';
  const fake = 'offline-fake-graph-token';
  const calls: URL[] = [];
  const after = 'opaque-2=';
  let next = 'https://graph.facebook.com/v24.0/ads_archive?after=opaque-2%3D&access_token=' + fake + '&extra=private';
  let count: number | undefined = 2;
  const network: NonNullable<Parameters<typeof fetchAdsArchive>[1]> = {
    lookupFn: async host => { assert.equal(host, 'graph.facebook.com'); return [{ address: '1.1.1.1' }]; },
    fetchImpl: async (url, init) => {
      assert.equal(new Headers(init.headers as Record<string, string>).get('authorization'), 'Bearer ' + fake);
      assert.equal(init.redirect, 'manual');
      assert.doesNotMatch(url, /offline-fake|access_token|extra=|123_101|private/);
      const endpoint = new URL(url);
      calls.push(endpoint);
      const cursor = endpoint.searchParams.get('after');
      const rows = pages[cursor ? 1 : 0]!.response.data.map(ad => ({
        ...ad, page_id: '123', video_id: undefined, ad_delivery_stop_time: ad.id === 'live' ? stamp(14) : null,
      }));
      return Response.json({ data: rows, summary: count === undefined ? undefined : { total_count: count },
        paging: cursor ? undefined : { cursors: { after }, next } });
    },
  };
  await assert.rejects(fetchAdsArchive(source, network), /META_TOKEN_REQUIRED/);
  await assert.rejects(fetchAdsArchive({ ...source, access_token: fake }, network, fake), /VALIDATION_ERROR/);
  await assert.rejects(fetchAdsArchive({ ...source, max_pages: 9 }, network, fake));
  await assert.rejects(fetchAdsArchive({ ...source, through: '2026-06-16' }, network, fake));
  assert.equal(calls.length, 0);
  const data = await prepareMonitor(JSON.stringify(source), { fetchOfficial: true, network, metaToken: fake });
  assert.equal(calls.length, 2);
  for (const url of calls) {
    assert.equal(url.origin + url.pathname, 'https://graph.facebook.com/v24.0/ads_archive');
    assert.equal(url.searchParams.get('ad_active_status'), 'ALL');
    assert.equal(url.searchParams.get('ad_delivery_date_min'), '2026-06-01');
    assert.equal(url.searchParams.get('ad_delivery_date_max'), '2026-06-14');
    assert.equal(url.searchParams.get('search_page_ids'), '["123"]');
    assert.equal(url.searchParams.get('ad_reached_countries'), '["US"]');
    assert.equal(url.searchParams.get('limit'), '100');
  }
  assert.equal(calls[1]!.searchParams.get('after'), after);
  assert.doesNotMatch(JSON.stringify(data), /offline-fake|opaque-2|comment-private|123_101|private/);
  const result = await preview(data);
  assert.equal(result.action, 'DELIVERY_TEST_ELIGIBLE');
  assert.doesNotMatch(JSON.stringify(result), /offline-fake|opaque-2|comment-private|123_101|private/);
  assert.equal(result.focus.ended_at, '2026-06-14T00:00:00.000Z');
  const incomplete = await preview(await fetchAdsArchive({ ...source, max_pages: 1 }, network, fake));
  assert.equal(incomplete.gap, 'FINISH_ALL_PAGES');
  assert.equal(incomplete.test.held_minor, 25000);
  assert.equal(calls.length, 3);
  count = undefined;
  assert.equal((await preview(await fetchAdsArchive(source, network, fake))).action, 'HOLD_TEST_SPEND');
  assert.equal(calls.length, 5);
  next = 'https://wrong.example/ads_archive?after=opaque-2%3D';
  await assert.rejects(fetchAdsArchive(source, network, fake), /BROKEN_PAGE_CHAIN/);
  assert.equal(calls.length, 6);
});

test('B016 intake fails closed on a Graph error, overflow, redirect or cycle without exposing a secret', async () => {
  const fake = 'test-local-credential';
  const source = { source: 'meta-archive', page_id: '123', region: 'US' };
  const graph = (reply: () => Response) => fetchAdsArchive(source, {
    lookupFn: async () => [{ address: '1.1.1.1' }], fetchImpl: async () => reply(),
  }, fake);
  for (const [response, error] of [
    [() => new Response('', { status: 302, headers: { location: 'https://wrong.example/' } }), /SOURCE_HTTP_302/],
    [() => new Response('', { status: 403 }), /SOURCE_HTTP_403/],
    [() => Response.json({ data: [], error: { message: fake } }), /VALIDATION_ERROR/],
    [() => Response.json({ data: [{ id: fake, page_id: '123', ad_delivery_start_time: '2024-01-01T00:00:00Z',
      ad_creative_bodies: ['Free shipping.'] }], summary: { total_count: 1 } }), /UNSAFE_GRAPH_DATA/],
    [() => Response.json({ data: [], extra: 'a'.repeat(262145) }), /SOURCE_TOO_LARGE/],
    [() => { throw new Error(fake); }, /GRAPH_SOURCE_UNAVAILABLE/],
    [() => Response.json({ data: [], paging: { next: 'https://graph.facebook.com/ads_archive?after=' + fake } }), /BROKEN_PAGE_CHAIN/],
  ] as const) {
    let calls = 0;
    await assert.rejects(graph(() => { calls++; return response(); }), e => {
      assert.ok(e instanceof Error && error.test(e.message));
      assert.ok(!JSON.stringify(e).includes(fake));
      return true;
    });
    assert.equal(calls, 1);
  }
  let calls = 0;
  await assert.rejects(graph(() => {
    calls++;
    return Response.json({ data: [], paging: { next: 'https://graph.facebook.com/ads_archive?after=same' } });
  }), /BROKEN_PAGE_CHAIN/);
  assert.equal(calls, 2);
});

test('B016 intake only a positive delay in a direct, unqualified delivery statement can release spend', async t => {
  const preview = route(t);
  const source = archive();
  source.service[0]!.transit_max_days = 1;
  async function run(message: string) {
    source.comments[0]!.message = message;
    return preview(await prepareMonitor(JSON.stringify(source)));
  }
  const misses: string[] = [];
  for (const text of ['My package arrived 0 days late!', 'It arrived 00 days late.', '我的包裹晚到了0天。',
    'It arrived ０ days late.', 'It arrived zero days late.', '快递晚到了零天', '我的包裹晚到了００天。',
    '我的包裹晚到了〇天', 'It arrived -1 days late.', 'It arrived 0.0 days late.', '我的包裹晚到了两两天',
    'The delivery was not late.', 'No delay.', '准时送达，没有晚到。', 'It arrived late if you count weekends.',
    '要是晚到了两天。', 'It arrived late at another store.', 'Late delivery.', '逾期。']) {
    const r = await run(text);
    if (r.action !== 'HOLD_TEST_SPEND' || r.test.held_minor !== 25000 || r.direct_new_claim_link) misses.push(text);
  }
  assert.deepEqual(misses, []);
  for (const text of ['My package arrived 1 day late!', 'It arrived two days late.', '我的包裹晚到了两天。', '快递晚到了２天。']) {
    assert.equal((await run(text)).action, 'DELIVERY_TEST_ELIGIBLE', text);
  }
  source.comments[0]!.video_id = 'v0';
  assert.equal((await run('My package arrived 1 day late!')).action, 'HOLD_TEST_SPEND');
});

function officialResult(reference: string, month: string) {
  return '<ol><li class="arxiv-result"><p class="list-title"><a href="https://arxiv.org/abs/' +
    reference + '">arXiv:' + reference + '</a></p><p class="is-size-7">' +
    '<span class="has-text-black-bis">Submitted</span> 2 February, 2026; ' +
    '<span class="has-text-black-bis">originally announced</span> ' + month + '.</p></li></ol>';
}

test('B036 bound by official first announcement month, never by submission, another version or same-day evidence', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(stamp(15)) });
  const preview = route(t);
  const { observed_at: _capture, records: _docs, ...base } = originals();
  const source = { ...base, fetch_arxiv: { send_topic: true, publication_history: true } };
  const calls: URL[] = [];
  const first = '2602.00001';
  let version = 1, history = officialResult(first, 'February 2026');
  const network = {
    lookupFn: async () => [{ address: '1.1.1.1' }],
    fetchImpl: async (url: string) => {
      const target = new URL(url);
      calls.push(target);
      if (target.host === 'export.arxiv.org') return new Response(
        '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://arxiv.org/abs/' + first + 'v' + version +
        '</id><published>2026-02-02T00:00:00Z</published></entry></feed>', { headers: { 'content-type': 'application/atom+xml' } });
      assert.equal(target.host, 'arxiv.org');
      return new Response(target.pathname === '/search/' ? history : paperHtml(version), { headers: { 'content-type': 'text/html' } });
    },
  };
  const run = async (cutoff_on: string) => {
    calls.length = 0;
    const data = await prepareMonitor(JSON.stringify({ ...source, cutoff_on }), { fetchOfficial: true, network });
    assert.doesNotMatch(JSON.stringify(data), /<span|originally announced|<article|optical feedback/);
    return preview(data);
  };
  const earlier = await run('2026-03-02');
  assert.equal(calls.length, 3);
  assert.equal(calls[2]!.searchParams.get('query'), first);
  assert.equal(earlier.review.matching_documents, 1);
  assert.equal(earlier.earliest_public_on, null);
  assert.equal(earlier.review.focus.published_on, null);
  assert.equal(earlier.review.focus.public_by, '2026-03-01');
  assert.equal(earlier.review.focus.announced_month, '2026-02');
  assert.equal(earlier.timeline[0].public_by, '2026-03-01');
  assert.equal(earlier.timeline[0].published_on, null);
  assert.equal(earlier.review.focus.minimum_days_before_cutoff, 1);
  assert.equal(earlier.filing_review, 'PAUSE_FOR_ORIGINAL_REVIEW');
  assert.equal((await run('2026-03-01')).review.matching_documents, 0);
  history = officialResult('2602.00002', 'February 2026');
  assert.equal((await run('2026-03-02')).review.matching_documents, 0);
  history = officialResult(first, 'February 2026').replace('originally announced', 'Submitted');
  assert.equal((await run('2026-03-02')).review.matching_documents, 0);
  history = officialResult(first, 'February 2026') + officialResult(first, 'April 2026');
  await assert.rejects(run('2026-03-02'), /CONFLICTING_ANNOUNCEMENT/);
  history = officialResult(first, 'February 2026');
  version = 2;
  assert.equal((await run('2026-03-02')).review.matching_documents, 0);
  assert.equal((await run('2026-06-15')).review.matching_documents, 0);
  const upcoming = await run('2026-06-16');
  assert.equal(upcoming.review.matching_documents, 1);
  assert.equal(upcoming.review.focus.public_by, '2026-06-15');
  assert.equal(upcoming.review.focus.publication_basis, 'PUBLIC_HTML_CAPTURE');
  assert.equal(upcoming.review.focus.published_on, null);
});

test('B036 bound by EP XML after a date lookup by publication number alone, never by the lookup snippet', async t => {
  const preview = route(t);
  const { observed_at: _capture, records: _docs, ...base } = originals();
  const source = { ...base, fetch_ep: { publication_id: 'EP1234567A1', lookup_date: true } };
  const calls: URL[] = [];
  let date = '2026-03-04', number = 'EP1234567A1';
  const network = {
    lookupFn: async () => [{ address: '1.1.1.1' }],
    fetchImpl: async (url: string) => {
      const target = new URL(url);
      calls.push(target);
      if (target.host === 'patents.google.com') return new Response(
        '<dl><dd itemprop="publicationNumber">' + number + '</dd><dd itemprop="priorityDate">2020-01-01</dd>' +
        '<dd itemprop="publicationDate">' + date + '</dd></dl>', { headers: { 'content-type': 'text/html' } });
      assert.equal(target.host, 'data.epo.org');
      return new Response(publication().xml, { headers: { 'content-type': 'text/xml' } });
    },
  };
  const run = () => prepareMonitor(JSON.stringify(source), { fetchOfficial: true, network });
  const ok = await preview(await run());
  assert.equal(calls.length, 2);
  assert.equal(calls[0]!.pathname, '/patent/EP1234567A1/en');
  assert.match(calls[1]!.pathname, /20260304\/patents\/EP1234567NWA1/);
  assert.equal(ok.review.matching_documents, 1);
  assert.equal(ok.review.focus.published_on, date);
  number = 'EP1234567B1';
  await assert.rejects(run(), /EP_DATE_LOOKUP_FAILED/);
  assert.equal(calls.length, 3);
  number = 'EP1234567A1';
  date = '2026-03-05';
  await assert.rejects(run(), /EP_PUBLICATION_DATE_CONFLICT/);
  date = '';
  await assert.rejects(run(), /EP_DATE_LOOKUP_FAILED/);
});

function capacityArchive() {
  const raw = graphExport();
  const { service, ...capture } = raw;
  const lots = [{ sku: 'kit', parcels: 6 }, { sku: 'pins', parcels: 5 }, { sku: 'cards', parcels: 4 }];
  const first = { lane_id: 'flex', region: 'US', valid_from: stamp(1), valid_until: stamp(25), day_basis: 'calendar',
    transit_max_days: 1, capacity: 9, currency: 'USD', extra_minor_per_parcel: 100, skus: lots.map(l => l.sku) };
  const quotes = [first, { ...first, lane_id: 'kit-express', skus: ['kit'], capacity: 6, extra_minor_per_parcel: 200 }];
  return { ...capture, comment_exports: [], creative_export: undefined,
    service: lots.map(l => ({ ...service[0]!, sku: l.sku, transit_max_days: 2 })),
    capacity_plan: { lots, quotes, region: 'US', currency: 'USD', commit_at: stamp(16), max_extra_minor: 2000 } };
}

test('B016 bound by shared courier slots: optimize whole SKU lots from one archive without treating absent replies as consent', async t => {
  const preview = route(t);
  const raw = capacityArchive();
  const run = async () => preview(await prepareMonitor(JSON.stringify(raw)));
  const first = await run();
  assert.equal(first.action, 'HOLD_TEST_SPEND');
  assert.equal(first.test.held_minor, 25000);
  assert.equal(first.direct_new_claim_link, false);
  assert.equal(first.fulfillment.claim, 'delivery_2d');
  assert.equal(first.fulfillment.ad_id, 'live');
  assert.equal(first.fulfillment.covered_parcels, 11);
  assert.equal(first.fulfillment.extra_minor, 1700);
  assert.deepEqual(first.fulfillment.deferred_skus, ['cards']);
  assert.equal(first.fulfillment.additional_budget_for_all_minor, 100);
  raw.capacity_plan.max_extra_minor = 2100;
  const full = await run();
  assert.equal(full.fulfillment.covered_parcels, 15);
  assert.equal(full.fulfillment.extra_minor, 2100);
  assert.equal(full.fulfillment.additional_budget_for_all_minor, 0);
  assert.deepEqual(full.fulfillment.allocation.map((r: any) => [r.sku, r.lane_id, r.parcels]), [
    ['cards', 'flex', 4], ['kit', 'kit-express', 6], ['pins', 'flex', 5],
  ]);
  assert.equal(full.test.held_minor, 25000);
  raw.capacity_plan.lots.reverse();
  raw.capacity_plan.quotes.reverse();
  raw.service.reverse();
  assert.deepEqual((await run()).fulfillment, full.fulfillment);
  raw.capacity_plan.quotes[1]!.capacity = 8;
  const reduced = await run();
  assert.equal(reduced.fulfillment.covered_parcels, 11);
  assert.equal(reduced.fulfillment.additional_budget_for_all_minor, null);
  assert.equal(reduced.fulfillment.next_slot?.lane_id, 'flex');
  assert.equal(reduced.fulfillment.next_slot?.extra_parcels, 1);
  raw.capacity_plan.quotes[1]!.capacity++;
  assert.equal((await run()).fulfillment.covered_parcels, 15);
});

test('B016 bound by the same launch windows, SKU service, commitment, currencies and original claim', async t => {
  const preview = route(t);
  for (const change of [
    (raw: ReturnType<typeof capacityArchive>) => { raw.capacity_plan.quotes[0]!.currency = 'EUR'; },
    (raw: ReturnType<typeof capacityArchive>) => { raw.capacity_plan.quotes[0]!.valid_until = stamp(16); },
    (raw: ReturnType<typeof capacityArchive>) => { raw.service[1]!.day_basis = 'business'; },
    (raw: ReturnType<typeof capacityArchive>) => { raw.service.pop(); },
    (raw: ReturnType<typeof capacityArchive>) => { raw.service.push({ ...raw.service[0]!, handling_max_days: 2 }); },
    (raw: ReturnType<typeof capacityArchive>) => { raw.capacity_plan.commit_at = stamp(17); },
    (raw: ReturnType<typeof capacityArchive>) => { raw.pages[0]!.response.data[0]!.ad_creative_bodies = ['Delivery in 2 days']; },
    (raw: ReturnType<typeof capacityArchive>) => { raw.pages.pop(); },
  ]) {
    const raw = capacityArchive();
    change(raw);
    const result = await preview(projectLocalEvidence(raw)!);
    assert.equal(result.action, 'HOLD_TEST_SPEND');
    assert.equal(result.fulfillment.action, 'HOLD_CAPACITY');
    assert.ok(result.fulfillment.block);
    assert.equal(result.fulfillment.allocation.length, 0);
  }
});

test('B008 bound by one product, not one line item, on a mixed native subscription list', async t => {
  const preview = route(t);
  const raw = supportExports();
  const first = raw.subscriptions.data[0]!;
  const unrelated = structuredClone(first);
  unrelated.id = 'sub_unrelated';
  unrelated.items.data[0]!.subscription = unrelated.id;
  unrelated.items.data[0]!.price.product.id = 'prod_Else';
  raw.subscriptions.data.unshift(unrelated);
  first.items.data.push(structuredClone(first.items.data[0]!));
  const run = () => preview(projectLocalEvidence(raw)!);
  const result = await run();
  assert.equal(result.action, 'PILOT_THRESHOLD_MET');
  assert.equal(result.ledger_check.matched_cancellations, 2);
  assert.equal(result.ledger_check.unrelated_subscriptions, 1);
  first.items.data[1]!.price.product.id = 'prod_Else';
  assert.throws(run, /AMBIGUOUS_SUBSCRIPTION_PRODUCTS/);
  first.items.data.pop();
  unrelated.items.data[0]!.price.product.id = 'prod_Board';
  assert.equal((await run()).action, 'HOLD_PILOT_SPEND');
  unrelated.ended_at = Date.parse(stamp(4)) / 1000;
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  unrelated.status = 'active';
  assert.equal((await run()).action, 'HOLD_PILOT_SPEND');
});

test('B016 bound by captured launch evidence even when the operator has no post or comment exports', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(stamp(15)) });
  const preview = route(t);
  const { capacity_plan, pilot, service, pages } = capacityArchive();
  const source = { source: 'meta-archive', page_id: '2345', region: 'US', capacity_plan, pilot, service };
  let count: number | undefined = 2, gets = 0;
  const network = {
    lookupFn: async () => [{ address: '1.1.1.1' }],
    fetchImpl: async (url: string) => {
      const target = new URL(url);
      gets++;
      assert.equal(target.host, 'graph.facebook.com');
      assert.equal(target.pathname, '/v24.0/ads_archive');
      assert.equal(target.searchParams.get('ad_delivery_date_min'), '2026-06-01');
      assert.equal(target.searchParams.get('ad_delivery_date_max'), '2026-06-14');
      assert.doesNotMatch(url, /kit|pins|cards|flex|2000|comment|offline-secret/);
      return Response.json({ summary: count && { total_count: count }, data: pages.flatMap(page =>
        page.response.data.map(ad => ({ ...ad, video_id: undefined, page_id: '2345' }))) });
    },
  };
  const run = async () => preview(await prepareMonitor(JSON.stringify(source),
    { fetchOfficial: true, network, metaToken: 'offline-secret' }));
  const ok = await run();
  assert.equal(gets, 1);
  assert.equal(ok.fulfillment.action, 'RECHECK_COURIER_SLOTS');
  assert.equal(ok.fulfillment.covered_parcels, 11);
  assert.equal(ok.action, 'HOLD_TEST_SPEND');
  assert.equal(ok.test.held_minor, 25000);
  assert.equal(ok.direct_new_claim_link, false);
  count = undefined;
  assert.equal((await run()).fulfillment.block, 'FINISH_ALL_PAGES');
  assert.equal(gets, 2);
});

test('B016 bound by the largest supported plan, no reuse of duplicate lanes and no hidden charge for standard service', async t => {
  const preview = route(t);
  const raw = capacityArchive();
  const plan = raw.capacity_plan;
  const run = () => preview(projectLocalEvidence(raw)!);
  plan.lots = Array.from({ length: 6 }, (_, i) => ({ sku: 'lot' + i, parcels: 1_000_000 }));
  raw.service = plan.lots.map(l => ({ ...raw.service[0]!, sku: l.sku }));
  plan.quotes = Array.from({ length: 3 }, (_, i) => ({ ...plan.quotes[0]!, lane_id: 'lane' + i, capacity: 2_000_000,
    skus: plan.lots.map(l => l.sku), extra_minor_per_parcel: 100_000_000 }));
  plan.max_extra_minor = 600_000_000_000_000;
  const max = await run();
  assert.equal(max.fulfillment.covered_parcels, 6_000_000);
  assert.equal(max.fulfillment.extra_minor, plan.max_extra_minor);
  plan.max_extra_minor--;
  const short = await run();
  assert.equal(short.fulfillment.covered_parcels, 5_000_000);
  assert.equal(short.fulfillment.additional_budget_for_all_minor, 1);
  raw.service[0]!.transit_max_days--;
  assert.equal((await run()).fulfillment.allocation[0]!.lane_id, null);
  assert.equal((await run()).fulfillment.covered_parcels, 6_000_000);
  plan.quotes[2]!.lane_id = 'lane1';
  assert.equal((await run()).fulfillment.block, 'DUPLICATE_LANE');
  plan.lots.push({ sku: 'extra', parcels: 1 });
  assert.throws(run, /VALIDATION_ERROR/);
});

test('B036 bound by consistent submission, first announcement and capture evidence for the same version', async t => {
  const preview = route(t);
  const data = projectLocalEvidence({ ...originals({ html: paperHtml() }), cutoff_on: '2026-06-01' })!;
  const row = (data.input.samples[0]!.records as any[])[0]!;
  const evidence = { reference: row.arxiv_id, body_id: row.extraction.body_id, captured_at: stamp(14), announced_month: '2026-04' };
  row.availability = evidence;
  const run = () => preview(data);
  assert.equal((await run()).review.matching_documents, 1);
  row.availability = { ...evidence, reference: '2602.00001v2' };
  await preview(data, 400);
  row.availability = { ...evidence, body_id: '0'.repeat(24) };
  await preview(data, 400);
  row.availability = { ...evidence, captured_at: stamp(16) };
  await preview(data, 400);
  row.availability = evidence;
  row.atom_published_at = '2026-05-20T12:00:00Z';
  assert.equal((await run()).review.matching_documents, 0);
  delete row.atom_published_at;
  row.submitted_on = '2026-05-20';
  assert.equal((await run()).review.matching_documents, 0);
  delete row.submitted_on;
  const named = projectLocalEvidence({ ...originals({ html: paperHtml(),
    announcement: preprint(1, 10, 'test').announcement }), observed_at: stamp(16), cutoff_on: '2026-06-01' })!;
  data.input.samples.push(...named.input.samples);
  assert.equal((await run()).filing_review, 'RECONCILE_ORIGINALS');
  evidence.announced_month = '2026-03';
  const dated = await run();
  assert.equal(dated.review.focus.published_on, '2026-03-10');
  assert.equal(dated.review.matching_documents, 1);
});

test('B036 bound by a later-version capture can expose an impossible order without inventing either release day', async t => {
  const preview = route(t);
  const source = originals({ html: paperHtml(2) }, preprint(1, 12, 'A sensor.'));
  const data = projectLocalEvidence(source)!;
  const row = (data.input.samples[0]!.records as any[])[0]!;
  row.availability = { reference: row.arxiv_id, body_id: row.extraction.body_id, captured_at: '2026-03-11T23:59:00Z' };
  const inconsistent = await preview(data);
  assert.equal(inconsistent.review.matching_documents, 0);
  assert.equal(inconsistent.excluded.conflicting_documents, 2);
  row.availability.captured_at = '2026-03-12T00:01:00Z';
  const possible = await preview(data);
  assert.equal(possible.review.matching_documents, 1);
  assert.equal(possible.earliest_public_on, '2026-03-12');
  assert.equal(possible.review.focus.published_on, null);
});

test('B008 bound by the exact configured display names in native customer tickets, with separate billing keys', async t => {
  const preview = route(t);
  const raw = supportExports();
  raw.products = ['Team Board', 'Sprint Desk'];
  for (const row of raw.tickets.tickets) {
    row.description = row.description.replace('board-a', 'Team Board').replace('board-b', 'Sprint Desk');
  }
  const run = async () => preview(await prepareMonitor(JSON.stringify(raw)));
  assert.equal((await run()).ledger_check.pilot.matched, 2);
  const first = raw.tickets.tickets[0]!;
  first.description = first.description.replace('Team Board', 'Team Board Plus');
  assert.equal((await run()).ledger_check.pilot.held_minor, 36000);
  first.description = '我们已经从Team Board换到Sprint Desk，因为价格翻倍。';
  assert.equal((await run()).action, 'PILOT_THRESHOLD_MET');
  first.description += '我们已换回Team Board。';
  assert.equal((await run()).ledger_check.pilot.held_minor, 36000);
});

test('B036 bound by a versioned official HTML base element, with the retrievable v1 chosen for a historical search', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(stamp(15)) });
  const preview = route(t);
  const { observed_at: _capture, records: _docs, ...base } = originals();
  const source = { ...base, fetch_arxiv: { send_topic: true, publication_history: true } };
  const feed = '<feed xmlns="http://www.w3.org/2005/Atom">' +
    '<entry><id>https://arxiv.org/abs/2602.00010v2</id></entry>' +
    '<entry><id>https://arxiv.org/abs/2602.00001v1</id></entry></feed>';
  let href = '/html/2602.00001v1/';
  const network = {
    lookupFn: async () => [{ address: '1.1.1.1' }],
    fetchImpl: async (url: string) => {
      const u = new URL(url);
      if (u.host === 'export.arxiv.org') return new Response(feed, { headers: { 'content-type': 'application/atom+xml' } });
      if (u.pathname === '/search/') return new Response(officialResult('2602.00001', 'February 2026'),
        { headers: { 'content-type': 'text/html' } });
      assert.equal(u.pathname, '/html/2602.00001v1');
      const html = paperHtml().replace(/<link [^>]*>/, '<base href="' + href + '">');
      return new Response(html, { headers: { 'content-type': 'text/html' } });
    },
  };
  const run = async () => preview(await prepareMonitor(JSON.stringify(source), { fetchOfficial: true, network }));
  const result = await run();
  assert.equal(result.review.matching_documents, 1);
  assert.deepEqual(result.candidate_check.items.map((r: any) => r.status), ['NEED_ORIGINAL', 'EARLIER_BY_BOUND']);
  href = '/html/2602.00001v2/';
  await assert.rejects(run(), /ARXIV_VERSION_MISMATCH/);
  href = 'https://unrelated.example/html/2602.00001v1/';
  await assert.rejects(run(), /ARXIV_HTML_ID_REQUIRED/);
});

function forumOriginals() {
  const at = Date.parse(stamp(10)) / 1000;
  function original(id: string, selftext: string) {
    const permalink = '/r/Business/comments/' + id + '/our_tooling/';
    return { kind: 't3', data: { id, name: 't3_' + id, permalink, url: 'https://www.reddit.com' + permalink,
      is_self: true, title: 'Our tooling', selftext, created_utc: at, author: 'redact-forum-author' } };
  }
  const from = original('xab123', 'We switched from board-a to board-b because the price doubled.');
  const intent = original('ycd234', 'I plan to switch from board-a to board-b due to data export.');
  const complaint = original('zef345', 'We are unhappy with board-a because of poor support.');
  return { source: 'switch-ledger', observed_at: stamp(15), products: ['board-a', 'board-b'],
    reddit: { kind: 'Listing', data: { children: [from, intent, complaint], after: null } },
    hacker_news: [{ id: 5509876, type: 'story', url: from.data.url, title: from.data.selftext, time: at + 60, by: 'never-emit' }],
    capterra: { data: { items: [{ id: 8, productUrl: 'https://www.capterra.com/p/88/board-a/',
      switchedFrom: [{ slug: 'board-b' }], switchingReasons: 'Better integrations', createdUtc: at, incentivized: true }] } },
  };
}

test('B008 raw native posts reproduce the two-way move and intent boundary without labels or manual repost links', async t => {
  const preview = route(t);
  const raw = forumOriginals();
  const run = async () => {
    const payload = await prepareMonitor(JSON.stringify(raw));
    assert.doesNotMatch(JSON.stringify(payload), /redact-forum|never-emit|xab123|5509876|Our tooling|price doubled|reddit\.com|capterra\.com/);
    return preview(payload);
  };
  const first = await run();
  assert.equal(first.reported_switches, 2);
  assert.equal(first.repeat_reports, 1);
  assert.equal(first.excluded.considering, 1);
  assert.equal(first.excluded.complaints_only, 1);
  assert.equal(first.incentivized_switches, 1);
  assert.equal(first.action, 'SEEK_CORROBORATION');
  assert.equal(first.priorities[0].trigger, 'price');
  assert.equal(first.priorities[0].single_source_channels, 1);
  assert.equal(first.discussion_check.linked_reposts, 1);
  assert.deepEqual(first.paths[0].sources, ['reddit']);
  raw.reddit.data.children[1]!.data.selftext = 'I switched from board-a to board-b due to data export.';
  const moved = await run();
  assert.equal(moved.reported_switches, 3);
  assert.equal(moved.excluded.considering, 0);
  assert.equal(moved.paths[0].cases, 2);
  assert.ok(moved.priorities.some((p: any) => p.trigger === 'export'));
  raw.capterra.data.items[0]!.switchedFrom = [];
  assert.equal((await run()).reported_switches, 2);
  const swapped = projectLocalEvidence(raw)!;
  swapped.input.products = ['board-b', 'board-a'];
  await preview(swapped, 400);
  await preview({ product: churn.slug, input: raw }, 400);
});

test('B008 raw native copies require an identifiable original and cannot upgrade a denial, a tentative move or a different destination', async t => {
  const preview = route(t);
  const raw = forumOriginals();
  const first = raw.reddit.data.children[0]!;
  const copy = structuredClone(first);
  Object.assign(copy.data, { id: 'cop345', name: 't3_cop345', is_self: false, crosspost_parent: first.data.name,
    permalink: '/r/elsewhere/comments/cop345/forwarded/', created_utc: first.data.created_utc + 30 });
  raw.reddit.data.children.push(copy);
  const run = () => preview(projectLocalEvidence(raw)!);
  const linked = await run();
  assert.equal(linked.reported_switches, 2);
  assert.equal(linked.repeat_reports, 2);
  assert.equal(linked.discussion_check.linked_reposts, 2);
  const text = first.data.selftext;
  for (const msg of ['', '[deleted]', 'We did not switch from board-a to board-b because of price.',
    'We switched from board-a to board-c because of price.', 'I plan to switch from board-a to board-b.',
    'We switched from board-a to board-b. We switched back.']) {
    first.data.selftext = msg;
    assert.equal((await run()).reported_switches, 1, msg);
  }
  first.data.selftext = text;
  raw.reddit.data.children.shift();
  const missing = await run();
  assert.equal(missing.reported_switches, 1);
  assert.equal(missing.discussion_check.unresolved_reposts, 2);
  raw.reddit.data.children.unshift(first);
  const url = raw.hacker_news[0]!.url;
  raw.hacker_news[0]!.url = url.replace('reddit.com', 'reddit.com.example');
  assert.equal((await run()).discussion_check.linked_reposts, 1);
  raw.hacker_news[0]!.url = url;
  raw.hacker_news[0]!.time -= 120;
  assert.equal((await run()).discussion_check.linked_reposts, 1);
  first.data.permalink = first.data.permalink.replace('xab123', 'wrong');
  assert.throws(run, /POST_ID_MISMATCH/);
});

test('B008 raw native reply chains link across captures, reject revisions and never trust a repost link alone', async t => {
  const preview = route(t);
  const raw = forumOriginals();
  const { reddit, hacker_news, capterra, observed_at, ...scope } = raw;
  const first = { observed_at: stamp(12), reddit };
  const later = { observed_at, hacker_news, capterra };
  const run = async (captures: unknown[]) => preview(await prepareMonitor(JSON.stringify({ scope, captures })));
  const result = await run([later, first]);
  assert.equal(result.reported_switches, 2);
  assert.equal(result.discussion_check.linked_reposts, 1);
  assert.equal((await run([later])).reported_switches, 1);
  const revised = structuredClone(first);
  revised.observed_at = stamp(14);
  revised.reddit.data.children[0]!.data.selftext = 'We returned to board-a.';
  const conflict = await run([first, revised, later]);
  assert.equal(conflict.reported_switches, 1);
  assert.equal(conflict.discussion_check.conflicting_posts, 1);
  const tooMany = Array.from({ length: 33 }, (_, i) => ({ ...hacker_news[0], id: 5100 + i }));
  await assert.rejects(run([{ ...later, hacker_news: tooMany }]), /VALIDATION_ERROR/);
});

function pageOriginals(video = '812') {
  const comment = { id: 'raw-comment-id', message: 'My package arrived late!', created_time: stamp(12),
    from: { name: 'raw-author' }, is_hidden: false };
  return { id: '123', videos: { data: [{ id: video, created_time: stamp(9), from: { id: '123' },
    comments: { data: [comment] } }] } };
}
function marketingOriginals() {
  const capture = (day: number, video: string, message: string) => ({
    observed_at: stamp(day), ad_export: { data: [{
      account_id: '765', id: '901', effective_status: 'ACTIVE',
      adset: { targeting: { geo_locations: { countries: ['US'] } } },
      creative: { id: 'asset-' + video, effective_object_story_id: '123_' + video,
        object_story_spec: { page_id: '123', video_data: { video_id: video, message } } },
    }], summary: { total_count: 1 } }, page_export: pageOriginals(video),
  });
  const start = capture(8, '811', 'Free shipping.');
  start.page_export.videos.data = [];
  const end = capture(15, '812', 'Two-day delivery!');
  return { scope: { source: 'meta-archive', page_id: '123', region: 'US' }, captures: [start, end] };
}
test('B016 raw native marketing snapshots identify a new promise on the same ad and link only its own dated video feedback', async t => {
  const preview = route(t);
  const raw = marketingOriginals();
  const run = async () => {
    const payload = await prepareMonitor(JSON.stringify(raw));
    assert.doesNotMatch(JSON.stringify(payload), /raw-author|raw-comment-id|123_812|arrived late|shipping\.|Two-day|video_data/);
    return preview(payload);
  };
  const first = await run();
  assert.equal(first.status, 'COMPARABLE');
  assert.equal(first.changes.creative_changed, 1);
  assert.equal(first.direct_new_claim_link, true);
  assert.equal(first.action, 'REVIEW_NEW_CLAIM');
  assert.equal(first.comment_evidence.direct, 1);
  assert.deepEqual(first.reply_focus.reply_origin, ['video', 1, 1]);
  assert.equal(first.reply_focus.video_id, '812');
  const end = raw.captures[1]!;
  const video = end.page_export.videos.data[0]!;
  video.id = 'different';
  assert.equal((await run()).direct_new_claim_link, false);
  video.id = '812';
  const comment = video.comments.data[0]!;
  comment.created_time = stamp(8);
  assert.equal((await run()).direct_new_claim_link, false);
  comment.created_time = stamp(12);
  comment.message = 'They charged me for shipping.';
  assert.equal((await run()).direct_new_claim_link, false);
  comment.message = 'My package arrived late!';
  comment.is_hidden = true;
  assert.equal((await run()).direct_new_claim_link, false);
  comment.is_hidden = false;
  video.comments.data = [];
  assert.equal((await run()).direct_new_claim_link, false);
  video.comments.data = [comment];
  end.ad_export.summary.total_count++;
  assert.notEqual((await run()).status, 'COMPARABLE');
  end.ad_export.summary.total_count--;
  end.ad_export.data[0]!.adset.targeting.geo_locations.countries[0] = 'CA';
  await assert.rejects(run(), /AD_SCOPE_MISMATCH/);
});

test('B016 raw native post attachments, denied access, edits and post reuse cannot silently change the attributed video', async t => {
  const preview = route(t);
  const raw = marketingOriginals();
  const end = raw.captures[1]!;
  const video = end.page_export.videos.data[0]!;
  const post = { ...video, id: '123_812', attachments: { data: [{ type: 'video_inline', target: { id: '812' } }] } };
  const page = { id: '123', posts: { data: [post] } };
  const run = async (p: unknown) => preview(await prepareMonitor(JSON.stringify({ scope: raw.scope,
    captures: [raw.captures[0], { ...end, page_export: p }] })));
  assert.equal((await run(page)).direct_new_claim_link, true);
  post.attachments.data[0]!.target.id = '813';
  assert.equal((await run(page)).direct_new_claim_link, false);
  post.attachments.data[0]!.target.id = '812';
  post.id = '123_777';
  assert.equal((await run(page)).direct_new_claim_link, false);
  post.id = '123_812';
  assert.equal((await run(undefined)).direct_new_claim_link, false);
  assert.equal((await run({ error: { code: 200, message: 'Permission denied' } })).direct_new_claim_link, false);
  const revised = structuredClone(end);
  revised.observed_at = stamp(13);
  revised.page_export.videos.data[0]!.comments.data[0]!.message = 'It was not late.';
  const current = await preview(await prepareMonitor(JSON.stringify({ ...raw, captures: [revised, end] })));
  assert.equal(current.comment_evidence.direct, 0);
  assert.match(current.conflicting_comment, /^[a-f0-9]{24}$/);
  const copy = structuredClone(end.ad_export.data[0]!);
  copy.id = 'other';
  end.ad_export.data.push(copy);
  end.ad_export.summary.total_count++;
  assert.equal((await run(page)).direct_new_claim_link, false);
});

test('B016 raw native owner exports attach to two launch cohorts from the bounded ad fetch without any hand-built pairing', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(stamp(15)) });
  const preview = route(t);
  const { pilot, service, pages } = graphExport();
  const { ad_export, page_export } = marketingOriginals().captures[1]!;
  const source = { source: 'meta-archive', page_id: '123', region: 'US', pilot, service, creative_export: ad_export };
  let gets = 0;
  const network = {
    lookupFn: async () => [{ address: '1.1.1.1' }],
    fetchImpl: async (url: string) => {
      gets++;
      assert.equal(new URL(url).pathname, '/v24.0/ads_archive');
      assert.doesNotMatch(url, /raw-author|raw-comment|812|asset-|video_data|reply|post|access_token/);
      return Response.json({ data: pages.flatMap(page => page.response.data.map(a => ({
        ...a, id: a.id === 'live' ? '901' : '900', page_id: '123', video_id: undefined,
      }))), summary: { total_count: 2 } });
    },
  };
  const run = async (p: unknown) => preview(await prepareMonitor(JSON.stringify({ ...source, page_export: p }),
    { fetchOfficial: true, network, metaToken: 'offline-token' }));
  const ok = await run(page_export);
  assert.equal(ok.action, 'DELIVERY_TEST_ELIGIBLE');
  assert.deepEqual(ok.focus.reply_origin, ['video', 1, 1]);
  assert.equal(ok.focus.video_id, '812');
  const video = page_export.videos.data[0]!;
  video.id = '999';
  assert.equal((await run(page_export)).test.held_minor, 25000);
  video.id = '812';
  video.comments.data[0]!.created_time = stamp(14);
  assert.equal((await run(page_export)).test.held_minor, 25000);
  video.comments.data[0]!.created_time = stamp(12);
  video.comments.data[0]!.message = 'My package never arrived late.';
  assert.equal((await run(page_export)).test.held_minor, 25000);
  for (const missing of [undefined, { error: { code: 10 } }, { id: '123', videos: { data: [] } }]) {
    assert.equal((await run(missing)).test.held_minor, 25000);
  }
  assert.equal(gets, 7);
});

test('B016 raw native archive requires the same ad, market and original message, and does not use incomplete comment threads', async t => {
  const preview = route(t);
  const { creative_export: _old, comment_exports: _oldReplies, ...raw } = graphExport();
  const { ad_export, page_export } = marketingOriginals().captures[1]!;
  const row = ad_export.data[0]!;
  row.id = 'live';
  row.creative.effective_object_story_id = 'p_812';
  row.creative.object_story_spec.page_id = 'p';
  page_export.id = page_export.videos.data[0]!.from.id = 'p';
  for (const page of raw.pages) for (const ad of page.response.data) Object.assign(ad, { video_id: undefined });
  const run = async () => preview(await prepareMonitor(JSON.stringify({ ...raw, creative_export: ad_export, page_export })));
  assert.equal((await run()).test.held_minor, 0);
  const original = row.creative.object_story_spec.video_data.message;
  row.creative.object_story_spec.video_data.message = 'Free shipping.';
  assert.equal((await run()).test.held_minor, 25000);
  row.creative.object_story_spec.video_data.message = original;
  row.adset.targeting.geo_locations.countries[0] = 'CA';
  assert.equal((await run()).test.held_minor, 25000);
  row.adset.targeting.geo_locations.countries[0] = 'US';
  ad_export.summary.total_count = 2;
  assert.equal((await run()).test.held_minor, 25000);
  ad_export.summary.total_count = 1;
  row.id = 'unrelated';
  assert.equal((await run()).test.held_minor, 25000);
  row.id = 'live';
  const thread = page_export.videos.data[0]!.comments;
  Object.assign(thread, { paging: { next: 'https://example.invalid/next' } });
  assert.equal((await run()).test.held_minor, 25000);
  Object.assign(thread, { paging: undefined });
  assert.equal((await run()).test.held_minor, 0);
});

test('B008 raw native posts reject unresolved identity, crossposts with conflicting destinations, denials in titles and future reports', async t => {
  const preview = route(t);
  const raw = forumOriginals();
  const first = raw.reddit.data.children[0]!.data;
  const run = () => preview(projectLocalEvidence(raw)!);
  first.title = 'Correction: we did not switch';
  assert.equal((await run()).reported_switches, 1);
  first.title = 'Our tooling';
  const permalink = first.permalink;
  first.permalink = '';
  assert.equal((await run()).reported_switches, 1);
  first.permalink = permalink;
  Object.assign(first, { crosspost_parent: 't3_other', url: raw.reddit.data.children[1]!.data.url });
  assert.throws(run, /CONFLICTING_REPOST_ORIGIN/);
  Object.assign(first, { crosspost_parent: undefined, url: 'https://www.reddit.com' + permalink });
  first.created_utc = Date.parse(stamp(16)) / 1000;
  assert.throws(run, /VALIDATION_ERROR/);
});

test('B016 and B008 raw native files prepare without per-record annotation, remote reads, paths or raw text in the output', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ucl-native-files-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const preview = route(t);
  const forum = forumOriginals();
  const [first, last] = marketingOriginals().captures;
  const files = [first!.ad_export, last!.ad_export, last!.page_export, forum.reddit, forum.hacker_news, forum.capterra];
  const paths = files.map((_, i) => join(dir, i + '.json'));
  await Promise.all(paths.map((path, i) => writeFile(path, JSON.stringify(files[i]), { flag: 'wx' })));
  const meta = ['meta', '123', 'US', stamp(8), paths[0]!, '-', stamp(15), paths[1]!, paths[2]!];
  const posts = ['forum', 'board-a', 'board-b', stamp(15), ...paths.slice(3)];
  const payload = await prepareEvidenceFiles(meta);
  assert.doesNotMatch(JSON.stringify(payload), /ucl-native-files|raw-comment|My package|raw-author/);
  assert.equal((await preview(payload)).direct_new_claim_link, true);
  assert.equal((await preview(await prepareEvidenceFiles(posts))).reported_switches, 2);
  meta[8] = '-';
  assert.equal((await preview(await prepareEvidenceFiles(meta))).direct_new_claim_link, false);
  meta[8] = join(dir, 'alias');
  await symlink(paths[2]!, meta[8]);
  await assert.rejects(prepareEvidenceFiles(meta), /CANNOT_READ_EXPORT/);
  posts[4] = join(dir, 'large');
  await writeFile(posts[4], Buffer.alloc(2_097_153), { flag: 'wx' });
  await assert.rejects(prepareEvidenceFiles(posts), /SOURCE_TOO_LARGE/);
});

test('B016 raw native first-seen ad cannot acquire old replies from an existing video before the comparison period', async t => {
  const preview = route(t);
  const raw = marketingOriginals();
  const end = raw.captures[1]!;
  end.ad_export.data[0]!.id = '902';
  const video = end.page_export.videos.data[0]!;
  video.created_time = stamp(1);
  const comment = video.comments.data[0]!;
  const run = async () => preview(await prepareMonitor(JSON.stringify(raw)));
  for (const time of [stamp(7), '2026-06-08T08:00:00+08:00']) {
    comment.created_time = time;
    const report = await run();
    assert.equal(report.direct_new_claim_link, false);
    assert.equal(report.comment_evidence.outside_window, 1);
  }
  comment.created_time = '2026-06-08T00:00:01Z';
  assert.equal((await run()).direct_new_claim_link, true);
});
