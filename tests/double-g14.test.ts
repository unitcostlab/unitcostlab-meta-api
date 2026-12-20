import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { limits } from '../src/monitors/contracts.js';
import { visibility } from '../src/monitors/visibility.js';
import { hiring } from '../src/monitors/hiring.js';
import { filings } from '../src/monitors/filings.js';
import { prepareMonitor } from '../src/monitors/prepare.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';
import type { MonitorDefinition } from '../src/monitors/types.js';

process.env.LOG_SILENT = '1';
process.env.X402_ENABLED = '0';
process.env.MONITOR_WEBHOOKS_JSON = '';

type Story = { publication: Record<string, unknown>; action: string; disclosure: string; origin_id: string; reposts: number };
type Report = {
  decision: { focus: { reason: string } }; edit_check: Record<string, unknown>;
  initial_diagnosis: Record<string, unknown>;
  release_decision: Record<string, unknown>;
  groups: { samples: number; query_id: string }[];
  qualification: Record<string, unknown>; added: number; net_postings: number; before: { observed_at: string };
  public_observations: Record<string, unknown>;
  lead_purchase: Record<string, unknown>; wire_purchase: Record<string, unknown>;
  trend: Record<string, unknown>; additions: Record<string, number>; action: string;
  calendar: Record<string, unknown>; stories: Story[]; unlinked_corrections: number;
  event_candidates: { stories: { disclosure: string; action: string; reason: string;
    candidates: { accession: string; origin_minus_sec_seconds: number }[] }[] };
};

function fixture(t: TestContext, balance = 500) {
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', htsDbPath: ':memory:', rateLimit: { maxHits: 80, maxBuckets: 8, windowMs: 60_000 },
  } });
  t.after(() => runtime.close());
  assert.equal(runtime.config.ledgerDbPath, ':memory:');
  assert.equal(runtime.config.htsDbPath, ':memory:');
  const ledger = runtime.creditLedger;
  const key = ledger.createAccount({ label: 'test-g14', initialCredits: balance }).rawKey;
  const app = createHttpApp(runtime);
  const spent = () => ledger.getAccountSummaryByRawKey(key)!.totalConsumed;
  const post = (path: string, payload: unknown, retry?: string) =>
    app.request('/v1/monitors/' + path, { method: 'POST', headers: {
      authorization: 'Bearer ' + key, 'content-type': 'application/json', ...(retry ? { 'Idempotency-Key': retry } : {}),
    }, body: JSON.stringify(payload) });
  const preview = async (m: MonitorDefinition, input: unknown, status = 200, retry?: string) => {
    const prior = spent();
    const res = await post('preview', { product: m.slug, input }, retry);
    const body = await res.json() as { result: Report; charged: boolean; error?: string };
    assert.equal(res.status, status, JSON.stringify(body).slice(0, 350));
    assert.equal(body.charged, status === 200);
    assert.equal(spent() - prior, status === 200 ? m.credits : 0);
    if (status === 200) {
      assert.equal(res.headers.get('X-Credits-Charged'), String(m.credits));
      assert.ok(Buffer.byteLength(JSON.stringify(body.result)) <= limits.max_report_bytes);
    }
    return body.result;
  };
  return Object.assign(preview, { post, spent, store: ledger.getMonitorStore(MonitorStore) });
}

const page = 'https://guide.example/bags';
const rival = 'https://shop.example/bags';
const audit = { url: page, final_url: page, canonical: page, status: 200, x_robots_tag: null, observed_at: '2026-06-05T09:05:00Z' };
const edit = { page, query_id: 'carry-on', control_query_id: 'daypack', model: 'answer-v1', market: 'US-en',
  source_id: 'openai.serpapi', changed_at: '2026-06-03T08:30:00Z', decision_at: '2026-06-05T09:15:00Z', http: audit };
function trace(day: string, query_id: string, cited: string) {
  const at = '2026-06-' + day + 'T09:00:00Z';
  return {
    observed_at: '2026-06-' + day + 'T09:01:00Z', query_id, market: edit.market, coverage_complete: true,
    ranking: { query_id, observed_at: at, market: edit.market, source: 'serpapi',
      organic_results: [{ position: 2, link: page }, { position: 1, link: rival }] },
    response: { id: 'resp_' + query_id + day, status: 'completed', model: edit.model, created_at: Date.parse(at) / 1000,
      output: [
        { type: 'web_search_call', status: 'completed', action: { type: 'search', sources: [{ url: rival }, { url: page }] } },
        { type: 'message', status: 'completed', content: [{ type: 'output_text', annotations: [{ type: 'url_citation', url: cited }] }] },
      ] },
  };
}
const testDays = ['01', '02', '04', '05'].flatMap(d => [trace(d, edit.query_id, d < '03' ? rival : page), trace(d, edit.control_query_id, page)]);
const seo = { site_domain: 'guide.example', edit, samples: testDays };

it('39 | exact-page recovery cannot justify an edit that loses the control question', async t => {
  const preview = fixture(t);
  const check = async (samples: unknown[]) => (await preview(visibility, { ...seo, samples })).edit_check;
  const base = await check(testDays);
  assert.equal(base.action, 'KEEP_TESTED_EDIT');
  const control = trace('05', edit.control_query_id, rival);
  assert.equal((await check([...testDays.slice(0, -1), control])).reason, 'CONTROL_REGRESSION');
  const noControl = await check(testDays.slice(0, -1));
  assert.deepEqual([noControl.action, noControl.additional_paired_days], ['HOLD', 1]);
  assert.deepEqual(await check([...testDays.toReversed(), trace('05', 'other', rival)]), base);
  const blocked = await preview(visibility, { ...seo, edit: { ...edit, http: { ...audit, status: 404 } } });
  assert.equal(blocked.edit_check.reason, 'PAGE_CONFLICT');
  assert.equal((await preview(visibility, { ...seo, edit: { ...edit, decision_at: '2026-06-06T09:05:01Z' } })).edit_check.reason,
    'NEED_CURRENT_HTTP');
  const pre = await preview(visibility, { ...seo, samples: testDays.slice(0, 4), edit: {
    ...edit, changed_at: undefined, http: { ...audit, observed_at: '2026-06-02T09:05:00Z' }, decision_at: '2026-06-02T09:15:00Z' } });
  assert.equal(pre.edit_check.action, 'TEST_ONE_PASSAGE');
  assert.equal(pre.edit_check.max_pages, 1);
});

it('39 | latest missing retrieval, replay, wrong rank clock and private text fail closed', async t => {
  const preview = fixture(t);
  const first = testDays[0]!;
  const duplicate = { ...first, observed_at: '2026-06-02T10:05:00Z' };
  const result = await preview(visibility, { ...seo, samples: [...testDays, duplicate] });
  assert.equal(result.groups.find(g => g.query_id === edit.query_id)?.samples, 4);
  const missing = trace('03', edit.query_id, rival);
  missing.coverage_complete = false;
  const output = missing.response.output;
  output[0]!.action!.sources = [];
  const noList = { ...missing, response: { ...missing.response, output: [
    { ...output[0], action: { type: 'search', sources: null } }, output[1],
  ] } };
  const gap = await preview(visibility, { site_domain: seo.site_domain, samples: [first, testDays[2], noList] });
  assert.equal(gap.decision.focus.reason, 'COMPARE_CITATIONS');
  const replay = { ...testDays[2]!, response: { ...testDays[2]!.response, id: first.response.id } };
  for (const bad of [replay, { ...first, ranking: { ...first.ranking, market: 'CA-fr' } },
    { ...first, ranking: { ...first.ranking, observed_at: '2026-06-01T07:59:59Z' } },
    { ...first, response: { ...first.response, text: 'private' } }, { ...noList, coverage_complete: true }]) {
    await preview(visibility, { ...seo, samples: [first, bad] }, 400);
  }
});

it('39 | bind a nonrefundable implementation fee to one live revision with a real restore window', async t => {
  const preview = fixture(t);
  const quote = { quote_id: 'one-page', page, revision: 'v2', nonrefundable_minor: 85_000, currency: 'USD',
    issued_at: '2026-06-05T09:00:00Z', expires_at: '2026-06-05T10:15:00Z' };
  const publication_log = { page, from: '2026-06-01T08:00:00Z', through: edit.decision_at, complete: true,
    starting_revision: 'v1', deployments: [{ revision: 'v2', deployed_at: edit.changed_at }] };
  const rollback = { page, revision: 'v1', verified_at: audit.observed_at, expires_at: '2026-06-05T09:46:00Z' };
  const commitment = { quote, publication_log, rollback, currency: 'USD', budget_minor: 85_000, rollback_minutes: 30 };
  const run = async (change = {}, samples = testDays, http = { ...audit, revision: 'v2' }) =>
    (await preview(visibility, { ...seo, samples, edit: { ...edit, http, commitment: { ...commitment, ...change } } })).release_decision;
  const ready = await run();
  assert.deepEqual([ready.action, ready.commit_minor, ready.paused_minor, ready.latest_at, ready.seconds_left,
    ready.restore_revision, ready.causal_lift_verified],
  ['APPROVE_TESTED_REVISION_ONLY', 85_000, 0, '2026-06-05T09:15:59.999Z', 60, 'v1', false]);
  const stopped = await run({ rollback: { ...rollback, expires_at: '2026-06-05T09:45:00Z' } });
  assert.deepEqual([stopped.reason, stopped.commit_minor, stopped.paused_minor], ['INSUFFICIENT_ROLLBACK_WINDOW', 0, 85_000]);
  assert.equal((await run({ budget_minor: 84_999 })).required_discount_minor, 1);
  assert.equal((await run({ quote: { ...quote, page: rival } })).reason, 'WRONG_SERVICE_PAGE');
  assert.equal((await run({ quote: { ...quote, expires_at: edit.decision_at } })).reason, 'QUOTE_EXPIRED');
  assert.equal((await run({ rollback: undefined })).reason, 'NEED_VERIFIED_PRIOR_REVISION');
  assert.equal((await run({ publication_log: undefined })).reason, 'NEED_COMPLETE_PUBLICATION_LOG');
  assert.equal((await run({}, testDays, { ...audit, revision: 'v3' })).reason, 'REVISION_NOT_ISOLATED');
  assert.equal((await run({ publication_log: { ...publication_log,
    deployments: [...publication_log.deployments, { revision: 'v3', deployed_at: audit.observed_at }] } })).commit_minor, 0);
  assert.equal((await run({}, [...testDays.slice(0, -1), trace('05', edit.control_query_id, rival)])).reason, 'CONTROL_REGRESSION');
  const adjacent = testDays.map(row => {
    if (!row.observed_at.startsWith('2026-06-04')) return row;
    const instant = '2026-06-04T23:59:59Z';
    return { ...row, observed_at: instant, response: { ...row.response, created_at: Date.parse(instant) / 1000 },
      ranking: { ...row.ranking, observed_at: instant } };
  });
  assert.equal((await run({}, adjacent)).reason, 'NEED_SEPARATE_OBSERVATIONS');
  assert.deepEqual(await run({}, [...testDays, trace('05', 'unrelated', rival)]), ready);
});

const award = hiring.scenarios[1]!.input;
const recipient = { company_id: 'company-32', employer_domain: 'field.example', region: 'US-VA', uei: 'M4NT9Q8J7K2P' };
const post = (id: number, internal_job_id: string, listed_at: string, unlisted_at: string | null = null, region = 'US-VA') =>
  ({ id, internal_job_id, listed_at, unlisted_at, regions: [region], department: 'Ops' });
const posts = [
  post(1, 'stay', '2026-06-09T14:00:00Z'),
  post(2, 'closed', '2026-06-10T14:00:00Z', '2026-06-13T13:00:00Z'),
  post(3, 'move', '2026-06-10T14:00:00Z', '2026-06-13T08:00:00Z', 'US-MD'),
  post(4, 'move', '2026-06-13T08:00:00Z'),
  post(5, 'back', '2026-06-08T09:00:00Z', '2026-06-11T12:00:00Z'),
  post(6, 'back', '2026-06-13T09:00:00Z'),
  post(7, 'new1', '2026-06-13T10:00:00Z'), post(8, 'new1', '2026-06-13T11:00:00Z'),
  post(9, 'new2', '2026-06-13T12:00:00Z'),
];
const ledger = { board_id: 'field', covered_from: '2026-06-01T00:00:00Z', total: posts.length, posts };
const board = { ...recipient, observed_at: '2026-06-14T12:00:00Z', complete: true, posting_history: ledger };
const policy = { department: 'Ops', min_sustained_net: 1, decision_at: '2026-06-14T12:05:00Z' };
const hiringInput = { event: award.event, qualification: policy, samples: [board] };

it('40 | one posting audit recovers the baseline, offsets closures and finds the exact 24h recheck', async t => {
  const preview = fixture(t);
  const run = (rows: typeof posts) => preview(hiring, { ...hiringInput, samples: [
    { ...board, posting_history: { ...ledger, posts: rows, total: rows.length } },
  ] });
  const result = await run(posts);
  assert.equal(result.before.observed_at, '2026-06-12T03:59:59.999Z');
  assert.deepEqual([result.added, result.net_postings, result.additions.region_entered, result.additions.returning], [4, 3, 1, 1]);
  const q = result.qualification;
  assert.deepEqual([q.sustained_dated, q.removed, q.qualified_net, q.action], [2, 1, 1, 'ALLOCATE_ACCOUNT_REVIEW']);
  assert.deepEqual(q.qualified_ids, ['new1', 'new2']);
  const later = [...posts.slice(0, -1), post(9, 'new2', '2026-06-13T12:00:01Z')];
  const pending = (await run(later)).qualification;
  assert.deepEqual([pending.action, pending.qualified_net, pending.earliest_recheck_at, pending.recheck_ids],
    ['HOLD', 0, '2026-06-14T12:00:01.000Z', ['new2']]);
  const again = await preview(hiring, { ...hiringInput, samples: [{ ...board,
    observed_at: '2026-06-14T12:00:01Z', posting_history: { ...ledger, posts: later } }] });
  assert.equal(again.qualification.action, 'ALLOCATE_ACCOUNT_REVIEW');
  assert.deepEqual((await run([...posts.toReversed(), post(10, 'other', '2026-06-13T09:00:00Z', null, 'US-MD')])).qualification, q);
  const relist = await run([...posts.slice(0, -1), post(9, 'new2', '2026-06-13T08:00:00Z', '2026-06-14T11:05:00Z'),
    post(9, 'new2', '2026-06-14T11:06:00Z')]);
  assert.equal(relist.qualification.qualified_net, 0);
});

it('40 | snapshot gaps break tenure, bad UEI and incomplete or stale histories cannot allocate', async t => {
  const preview = fixture(t);
  const [a, b] = award.samples as Record<string, unknown>[];
  const last = { ...b, observed_at: '2026-06-14T18:00:00Z' };
  const run = (samples: unknown[]) => preview(hiring, { event: award.event, samples });
  assert.equal((await run([a, b, last])).action, 'REVIEW_EXPANSION');
  const gap = await run([a, b, { ...b, observed_at: '2026-06-14T09:00:00Z', complete: false }, last]);
  assert.deepEqual([gap.action, gap.trend.sustained_published_after_event], ['VERIFY_NEW_OPENINGS', 0]);
  for (const bad of [{ ...board, uei: 'N4NT9Q8J7K2P' }, { ...board, complete: false },
    { ...board, posting_history: { ...ledger, covered_from: '2026-06-12T04:00:00Z' } }]) {
    const report = await run([bad]);
    assert.equal(report.qualification.action, 'HOLD');
    assert.equal(report.net_postings, null);
  }
  const stale = await preview(hiring, { ...hiringInput, qualification: { ...policy, decision_at: '2026-06-16T12:00:01Z' } });
  assert.equal(stale.qualification.required, 'REFRESH_BOARD');
  for (const invalid of [{ ...ledger, total: 10 }, { ...ledger, total: 10, posts: [...posts, posts[0]] },
    { ...ledger, total: 501, posts: Array(501).fill({}) }]) {
    await preview(hiring, { ...hiringInput, samples: [{ ...board, posting_history: invalid }] }, 400);
  }
});

const cik = '0001000001', ref = '0001000001-26-000021', amendment = '0001000001-26-000022';
const observed_at = '2026-04-06T21:00:00Z';
const original = { identifier: 'wire', datePublished: '2026-04-06T19:05:00Z',
  citation: 'https://www.sec.gov/Archives/edgar/data/1000001/000100000126000021/news.htm' };
const issuerRelease = { cik, accession: ref, identifier: 'ir', datePublished: '2026-04-06T17:55:00Z' };
const recent = { accessionNumber: [ref], form: ['8-K'], reportDate: ['2026-04-06'],
  acceptanceDateTime: ['2026-04-06T19:00:00Z'], items: ['1.01,9.01'] };
const edgar = { cik, filings: { recent } };
const press = { observed_at, coverage_complete: true, edgar, articles: [original] };
const input = { ciks: [cik], time_zone: 'America/New_York', samples: [press] };

it('41 | issuer disclosure can precede both the article and EDGAR, without changing the SEC clock', async t => {
  const preview = fixture(t);
  const run = async (sample: unknown) => (await preview(filings, { ...input, samples: [sample] })).stories[0]!;
  const ready = await run(press);
  assert.equal(ready.publication.action, 'ALLOW_ATTRIBUTED_FILING_NOTICE');
  assert.equal(ready.publication.valid_until, '2026-04-07T19:00:00.000Z');
  const early = { ...original, datePublished: '2026-04-06T18:00:00Z' };
  const report = await run({ ...press, articles: [early], issuer_releases: [issuerRelease] });
  assert.deepEqual([report.publication.reason, report.publication.origin_minus_issuer_seconds, report.publication.origin_minus_sec_seconds],
    ['ISSUER_ALREADY_PUBLIC', 300, -3600]);
  assert.equal((await run({ ...press, articles: [early] })).publication.reason, 'BEFORE_ACCEPTANCE');
  assert.equal((await run({ ...press, articles: [early], issuer_releases: [{ ...issuerRelease, cik: '1000002' }] })).publication.reason,
    'BEFORE_ACCEPTANCE');
  assert.equal((await run({ ...press, issuer_releases: [issuerRelease, { ...issuerRelease, datePublished: early.datePublished }] }))
    .publication.reason, 'ISSUER_RELEASE_CONFLICT');
  assert.equal((await run({ ...press, coverage_complete: false })).publication.reason, 'CONFIRM_CURRENT_SEC_COVERAGE');
  assert.equal((await run({ ...press, edgar: { ...edgar, cik: '1000002' } })).disclosure, 'UNVERIFIED');
  const expired = await preview(filings, { ...input, decision_at: '2026-04-07T19:00:01Z' });
  assert.equal(expired.stories[0]!.publication.reason, 'EXPIRED');
  const syndication = [original, { ...original, identifier: 'copy', isBasedOn: 'wire', datePublished: '2026-04-06T19:20:00Z' },
    { ...original, identifier: 'copy2', isBasedOn: 'copy', datePublished: '2026-04-06T19:25:00Z' }];
  const story = await run({ ...press, articles: [...syndication.toReversed(), original] });
  assert.deepEqual([story.reposts, story.origin_id, story.publication.reason], [2, 'wire', 'REPOST']);
  assert.equal((await run({ ...press, articles: syndication.slice(1) })).publication.reason, 'SUPPLY_ORIGINAL_AND_CLOCKS');
});

it('41 | resolve explicit corrections only, do not reward a forecast inserted after issuer release', async t => {
  const preview = fixture(t);
  const tail = { accessionNumber: [ref, amendment], form: ['8-K', '8-K/A'], items: ['1.01', '1.01'],
    reportDate: ['2026-04-06', '2026-04-06'], acceptanceDateTime: ['2026-04-06T19:00:00Z', '2026-04-06T20:00:00Z'] };
  const corrections = [{ accessionNumber: amendment, corrects_accession: ref }];
  const run = async (rows: unknown, amendments?: unknown) => (await preview(filings, { ...input,
    samples: [{ ...press, edgar: { cik, filings: { recent: rows }, amendments } }] })).stories[0]!;
  assert.equal((await run(tail, corrections)).disclosure, 'CORRECTED');
  for (const story of [await run(tail), await run({ ...tail, acceptanceDateTime: [tail.acceptanceDateTime[0], null] }, corrections),
    await run(tail, [{ ...corrections[0], corrects_accession: '0001000001-26-000099' }])]) {
    assert.deepEqual([story.disclosure, story.publication.reason], ['MATCHED', 'RESOLVE_AMENDMENT_OR_FILING']);
  }
  const calendar = filings.schema.parse(filings.scenarios[2]!.input);
  const accession = calendar.samples[2]!.filings[0]!.accession;
  const late = { observed_at: '2026-04-22T23:55:00Z', calendar: [{ cik, fiscal_quarter: '2026-Q1', expected_date: '2026-04-22' }] };
  const last = { ...calendar.samples[2]!, issuer_releases: [{ ...issuerRelease, accession, datePublished: '2026-04-22T23:50:00Z' }] };
  assert.equal((await preview(filings, { ...calendar, samples: [late, last] })).calendar.compared, 0);
  assert.equal((await preview(filings, { ...calendar, samples: [late, calendar.samples[2]] })).calendar.compared, 1);
  for (const malformed of [{ ...press, edgar: { cik, filings: { recent: { ...recent, items: [] } } } },
    { ...press, articles: [{ ...original, citation: original.citation + '?token=unsafe' }] },
    { ...press, issuer_releases: [{ ...issuerRelease, datePublished: '2026-04-07T17:55:00Z' }] }]) {
    await preview(filings, { ...input, samples: [malformed] }, 400);
  }
});

it('39–41 | paid previews obey the existing caps and retry, balance and size failures are free', async t => {
  const preview = fixture(t, 26);
  for (const [m, value] of [[visibility, seo], [hiring, hiringInput], [filings, input]] as const) {
    await preview(m, value, 200, m.slug);
    await preview(m, value, 409, m.slug);
    await preview(m, { ...value, extra: 'z'.repeat(limits.max_body_bytes) }, 413);
  }
  await preview(filings, input, 402);
});

it('39–41 | missing capture coverage and latest SEC outage stop favorable decisions, audit replay respects closed intervals', async t => {
  const preview = fixture(t);
  const next = { ...board, observed_at: '2026-06-14T12:02:00Z' };
  const reloaded = await preview(hiring, { ...hiringInput, samples: [next, board] });
  const partial = await preview(visibility, { ...seo, samples: [...testDays.slice(0, -1), { ...testDays.at(-1), coverage_complete: false }] });
  const outage = await preview(filings, { ...input, samples: [press, { observed_at: '2026-04-06T21:10:00Z', coverage_complete: false }] });
  assert.deepEqual([reloaded.qualification.action, partial.edit_check.action, outage.stories[0]!.publication.action],
    ['ALLOCATE_ACCOUNT_REVIEW', 'HOLD', 'HOLD']);
  const revised = await preview(hiring, { ...hiringInput, samples: [board, { ...next, posting_history: {
    ...ledger, posts: [...posts.slice(0, -1), post(9, 'new2', '2026-06-13T11:00:00Z')],
  } }] });
  assert.equal(revised.qualification.required, 'RESOLVE_CONFLICT');
});

it('39 | local Responses and SERP batch pairs exact questions and strips private payloads before the queued sample', async t => {
  const preview = fixture(t);
  const scope = { source: 'openai-responses', site_domain: seo.site_domain,
    edit: { page, question: 'private carry-on', changed_at: edit.changed_at, decision_at: edit.decision_at, http: audit } };
  const captures = testDays.map(row => ({
    observed_at: row.observed_at, request: { input: 'private ' + row.query_id, tools: [{ type: 'web_search', user_location: { country: 'US' } }] },
    response: { ...row.response, error: null, id: 'private-' + row.response.id,
      output: row.response.output.map(o => ({ ...o, text: 'private text', title: 'private title' })) },
    ranking: { observed_at: row.ranking.observed_at, search_parameters: {
      q: 'private ' + row.query_id, gl: 'us', hl: 'en', device: 'desktop' },
      organic_results: row.ranking.organic_results.map(r => ({ ...r, title: 'private search title' })) },
  }));
  const prepared = await prepareMonitor(JSON.stringify({ scope, captures: [...captures, captures[0]] }));
  assert.equal(prepared.input.samples.length, 8);
  assert.equal(prepared.product, visibility.slug);
  assert.ok(!JSON.stringify(prepared).includes('private'));
  const result = await preview(visibility, prepared.input);
  assert.equal(result.edit_check.action, 'KEEP_TESTED_EDIT');
  const last = captures.at(-1)!;
  const late = { ...last, observed_at: '2026-06-05T09:45:00Z',
    ranking: { ...last.ranking, observed_at: '2026-06-05T09:30:00Z' } };
  const batch = (replacement: unknown) =>
    prepareMonitor(JSON.stringify({ scope, captures: [...captures.slice(0, -1), replacement] }));
  const params = (settings: object) => ({ ...last, ranking: { ...last.ranking,
    search_parameters: { ...last.ranking.search_parameters, ...settings } } });
  for (const setting of [{ start: 10 }, { start: '10' }, { tbm: 'nws' }, { tbs: 'qdr:d' }, { udm: '2' },
    { google_domain: 'not-google.example' }, { uule: 'unverifiable' }]) {
    await assert.rejects(batch(params(setting)), /UNSUPPORTED_SERP_SCOPE|VALIDATION_ERROR/);
  }
  for (const setting of [{ google_domain: 'google.ca' }, { pws: '1' }, { filter: '0' }, { safe: 'active' },
    { hl: 'fr' }, { device: 'mobile' }, { lr: 'lang_en' }, { cr: 'countryCA' }]) {
    await assert.rejects(batch(params(setting)), /MONITOR_SCOPE_MISMATCH/);
  }
  const noise = await batch(params({ start: '0', no_cache: true, api_key: 'private', engine: 'google' }));
  assert.ok(!JSON.stringify(noise).includes('private'));
  assert.deepEqual((await preview(visibility, noise.input)).edit_check, result.edit_check);
  const split = await prepareMonitor(JSON.stringify({ scope: { source: scope.source, site_domain: scope.site_domain },
    captures: [captures[1], params({ google_domain: 'google.co.uk' })] }));
  assert.deepEqual((await preview(visibility, split.input)).groups.map(g => g.samples), [1, 1]);
  const delayed = await preview(visibility, (await batch(late)).input);
  const geo = [];
  for (const bad of [
    { ...last, request: { ...last.request, tools: [] } },
    { ...last, request: { ...last.request, tools: [{ type: 'web_search' }] } },
    { ...last, request: { ...last.request, tools: [{ type: 'web_search', user_location: { country: 'US', city: 'Austin' } }] },
      ranking: { ...last.ranking, search_parameters: { ...last.ranking.search_parameters, location: 'London' } } },
    { ...last, response: { ...last.response, tools: [{ type: 'web_search', user_location: { country: 'CN' } }] } },
  ]) {
    const artifact = await batch(bad).catch((err: Error) => err.message);
    geo.push(typeof artifact === 'string' ? artifact : (await preview(visibility, artifact.input)).edit_check.action);
  }
  assert.deepEqual([delayed.edit_check.action, ...geo], ['HOLD', 'UNCONFIRMED_SEARCH_SCOPE', 'UNCONFIRMED_SEARCH_SCOPE',
    'WRONG_MARKET', 'WRONG_MARKET']);
  assert.equal(delayed.edit_check.evidence_available_at, '2026-06-05T09:45:00.000Z');
  const capturedAfter = await preview(visibility, (await batch({ ...last, observed_at: late.observed_at })).input);
  assert.equal(capturedAfter.edit_check.reason, 'EVIDENCE_AFTER_CUTOFF');
  const first = captures[0]!;
  const single = async (body: string, headers = {}) => {
    const one = await prepareMonitor(JSON.stringify({
      source: scope.source, site_domain: scope.site_domain, ...first,
      page_response: { observed_at: first.observed_at, url: page, status: 200, final_url: page,
        headers: { 'Set-Cookie': 'private', ...headers }, body },
    }));
    assert.ok(!JSON.stringify(one).includes('private'));
    return preview(visibility, one.input);
  };
  const diagnosis = await single('<link rel="canonical" href="/bags"><p>private</p>');
  assert.deepEqual([diagnosis.initial_diagnosis.action, diagnosis.initial_diagnosis.comparison_page,
    diagnosis.initial_diagnosis.recurrence_verified, diagnosis.initial_diagnosis.paid_rewrite, diagnosis.edit_check.action],
  ['COMPARE_CITED_PASSAGE', rival, false, 'HOLD', 'HOLD']);
  const canonical = await single('<link rel="canonical" href="/other"><p>private</p>');
  assert.deepEqual([canonical.initial_diagnosis.action, canonical.initial_diagnosis.reason],
    ['CHECK_PAGE_BEFORE_COPY', 'CANONICAL_TARGET']);
  const block = '<META content="follow, NoIndex, noarchive" name="robots">';
  assert.equal((await single(block)).initial_diagnosis.reason, 'NOINDEX');
  for (const html of [block, '<meta name="robots" content="all NONE">', '<meta name="robots" content="no&#105;ndex">']) {
    assert.equal((await single(html, { 'X-Robots-Tag': 'index, follow' })).initial_diagnosis.reason, 'NOINDEX');
  }
  assert.equal((await single('<p>ok</p>', { 'X-Robots-Tag': 'noarchive, none' })).initial_diagnosis.reason, 'NOINDEX');
  const fake = '<!--' + block + '--><script>const demo = \'' + block + '\'</script><template>' + block +
    '</template>&lt;meta name="robots" content="noindex"&gt;<meta name="robots" content="nofollow">';
  assert.equal((await single(fake)).initial_diagnosis.action, 'COMPARE_CITED_PASSAGE');
  for (const [bad, code] of [
    [{ ...first, request: { input: 'wrong' } }, /WRONG_QUERY/],
    [{ ...first, request: { ...first.request, tools: [{ type: 'web_search', user_location: { country: 'CA' } }] } }, /WRONG_MARKET/],
    [{ ...first, ranking: { ...first.ranking, success: false } }, /VALIDATION_ERROR/],
  ] as const) await assert.rejects(prepareMonitor(JSON.stringify({ ...scope, ...bad })), code);
});

it('41 | local SEC submissions and NewsArticle fields select the referenced document and discard names', async t => {
  const preview = fixture(t);
  const response = { cik, phone: 'private', filings: { recent: {
    accessionNumber: ['0001000001-26-000011', ref], acceptanceDateTime: ['2026-04-06T17:00:00Z', recent.acceptanceDateTime[0]],
    reportDate: ['2026-04-06', '2026-04-06'], form: ['8-K', '8-K'], items: ['5.02', '1.01'], primaryDocument: ['private.htm', 'news.htm'],
  } } };
  const item = { source: 'edgar-news', observed_at, coverage_complete: true, response, cik, time_zone: input.time_zone,
    articles: [{ ...original, identifier: 'private wire id', author: 'private', articleBody: 'private' }] };
  const prepared = await prepareMonitor(JSON.stringify(item));
  assert.equal(prepared.product, filings.slug);
  assert.ok(!JSON.stringify(prepared).includes('private'));
  const story = (await preview(filings, prepared.input)).stories[0]!;
  assert.equal(story.publication.action, 'ALLOW_ATTRIBUTED_FILING_NOTICE');
  assert.equal(story.publication.origin_minus_sec_seconds, 300);
  await assert.rejects(prepareMonitor(JSON.stringify({ ...item, cik: '1000002' })), /ISSUER_MISMATCH/);
  await assert.rejects(prepareMonitor(JSON.stringify({ ...item, response: { ...response,
    filings: { recent: { ...response.filings.recent, form: ['8-K'] } } } })), /AMBIGUOUS_SEC_ROWS/);
});

it('40 | append a later audit via the registered job route, charge each changed report only once', async t => {
  const { post: call, spent, store } = fixture(t);
  const history = { ...ledger, posts: [...posts.slice(0, -1), post(9, 'new2', '2026-06-13T12:00:01Z')] };
  const first = { ...board, posting_history: history };
  const plan = { product: hiring.slug, report_mode: 'changes_only', interval_hours: 1,
    max_credits: 16, input: { ...hiringInput, samples: [first] } };
  const created = await call('jobs', plan);
  assert.equal(created.status, 201);
  const id = 'jobs/' + ((await created.json()) as { job_id: string }).job_id;
  const now = Date.now();
  assert.equal((await runDue(store, now)).reported, 1);
  const next = { ...first, observed_at: '2026-06-14T12:00:01Z' };
  assert.equal((await call(id + '/samples', { samples: [next] })).status, 200);
  assert.equal((await runDue(store, now + 3_600_000)).reported, 1);
  assert.equal(spent(), 0);
  for (const [version, expected, debit] of [[1, 'HOLD', 8], [2, 'ALLOCATE_ACCOUNT_REVIEW', 8], [2, 'ALLOCATE_ACCOUNT_REVIEW', 0]] as const) {
    const res = await call(id + '/reports/' + version + '/claim', {});
    const receipt = await res.json() as { credits_charged: number; result: Report };
    assert.equal(receipt.credits_charged, debit);
    assert.equal(receipt.result.qualification.action, expected);
  }
  assert.equal(spent(), 16);
});

it('40 | an undated observation cannot prove that a later posting was already live for 24h', async t => {
  const preview = fixture(t);
  const [a, b] = award.samples as { board: { jobs: Record<string, unknown>[] } }[];
  const dated = { ...b, observed_at: '2026-06-14T18:00:00Z', board: {
    ...b!.board, jobs: b!.board.jobs.map(j => j.id === 103 ? { ...j, first_published: '2026-06-14T17:00:00Z' } : j),
  } };
  const unknown = { ...b, board: { ...b!.board, jobs: b!.board.jobs.map(j => ({ ...j, first_published: null })) } };
  const result = await preview(hiring, { event: award.event, samples: [a, unknown, dated] });
  assert.deepEqual([result.trend.sustained_published_after_event, result.qualification.action], [0, 'HOLD']);
});

it('41 | a reused wire identifier cannot authorize alerts for two distinct submissions', async t => {
  const preview = fixture(t);
  const other = { ...original, citation: original.citation.replace('26000021/', '26000022/') };
  const rows = { accessionNumber: [ref, amendment], form: ['8-K', '8-K'], items: ['1.01', '5.02'],
    reportDate: ['2026-04-06', '2026-04-06'], acceptanceDateTime: ['2026-04-06T19:00:00Z', '2026-04-06T18:00:00Z'] };
  const document = { ...press, edgar: { cik, filings: { recent: rows } }, articles: [original, other] };
  const reports = await preview(filings, { ...input, samples: [document] });
  assert.deepEqual(reports.stories.map(s => s.publication.reason), ['ORIGIN_CONFLICT', 'ORIGIN_CONFLICT']);
});

it('41 | original news HTML resolves an explicit SEC citation and confines an unlinked rumor to candidates', async t => {
  const preview = fixture(t);
  const url = 'https://wire.example/article/contract';
  const title = 'Issuer Holdings Inc may sign a supply agreement';
  const page = (props: object, body = '') => ({ observed_at, status: 200, url,
    html: '<link rel="canonical" href="' + url + '"><script type="application/ld+json">' +
      JSON.stringify({ '@type': 'NewsArticle', datePublished: original.datePublished, headline: title,
        url, author: 'private', ...props }) + '</script><article>private' + body + '</article>' });
  const a = '0001000001-26-000020', old = '0001000001-26-000019';
  const rows = { accessionNumber: [a, ref, old], form: ['8-K', '8-K', '8-K'], items: ['5.02', '1.01', '1.01'],
    reportDate: ['2026-04-06', '2026-04-06', '2026-03-01'],
    acceptanceDateTime: ['2026-04-06T19:04:59Z', '2026-04-06T19:00:00Z', '2026-03-01T19:00:00Z'] };
  const source = { source: 'edgar-news', observed_at, coverage_complete: true, cik, time_zone: input.time_zone,
    decision_at: observed_at, wire_order: { currency: 'USD', budget_minor: 20_000, quote: {
      quote_id: 'q', article_id: url, channel: 'wire', cik, accession: ref, currency: 'USD', fee_minor: 20_000,
      issued_at: '2026-04-06T20:00:00Z', expires_at: '2026-04-06T21:05:00Z',
    } } };
  const run = async (article: unknown, recent = rows, options = {}) => {
    const prepared = await prepareMonitor(JSON.stringify({ ...source, articles: [article], ...options,
      response: { cik, name: 'Issuer Holdings, Inc.', filings: { recent } } }));
    const body = JSON.stringify(prepared);
    for (const detail of [url, 'private', 'Issuer Holdings', title]) assert.ok(!body.includes(detail));
    return preview(filings, prepared.input);
  };
  const anchor = '<cite><a href="' + original.citation + '">original</a></cite>';
  const linked = await run(page({}, anchor));
  assert.equal(linked.stories[0]!.publication.action, 'ALLOW_ATTRIBUTED_FILING_NOTICE');
  assert.deepEqual((await run(page({ citation: { url: original.citation } }))).stories, linked.stories);
  const rumor = await run(page({}, '<!--' + anchor + '--><aside>' + anchor + '</aside>'));
  assert.deepEqual([rumor.stories.length, rumor.wire_purchase.reason, rumor.wire_purchase.commit_minor],
    [0, 'VERIFY_ORIGINAL_AND_ACCESSION', 0]);
  const result = rumor.event_candidates.stories[0]!;
  assert.deepEqual([result.disclosure, result.action, result.reason, result.candidates.length,
    result.candidates[0]!.accession, result.candidates[0]!.origin_minus_sec_seconds],
  ['UNVERIFIED', 'HOLD', 'VERIFY_DIRECT_REFERENCE', 1, ref, 300]);
  const hint = async (props: object, changes = rows, options = {}) =>
    (await run(page(props), changes, options)).event_candidates.stories[0]!;
  assert.equal((await hint({}, { ...rows, items: ['1.01', '1.01', '1.01'] })).reason, 'MULTIPLE_POSSIBLE_FILINGS');
  assert.equal((await hint({ headline: 'Different firm in supply agreement' })).reason, 'NEED_ISSUER_IDENTITY');
  assert.equal((await hint({ headline: 'Issuer Holdings Inc update' })).reason, 'NEED_EVENT_EVIDENCE');
  assert.equal((await hint({ datePublished: null })).reason, 'NEED_PUBLICATION_CLOCK');
  assert.equal((await hint({ isBasedOn: { url: 'https://wire.example/unknown' } })).reason, 'SUPPLY_ORIGINAL_STORY');
  assert.equal((await hint({}, rows, { decision_at: '2026-04-06T20:59:59Z' })).reason, 'EVIDENCE_AFTER_CUTOFF');
  assert.equal((await hint({ dateModified: observed_at, citation: original.citation })).reason, 'CHECK_ORIGINAL_VERSION');
  const wrong = { about: { identifier: { propertyID: 'CIK', value: '1000002' } } };
  await assert.rejects(run(page(wrong, anchor)), /ISSUER_MISMATCH/);
  await assert.rejects(run(page({ citation: original.citation }, anchor.replace('26000021/', '26000022/'))),
    /AMBIGUOUS_ARTICLE_CITATION/);
  await assert.rejects(run(page({ url: url + '-other' })), /ARTICLE_PAGE_MISMATCH/);
});

it('40 | raw ATS event export and nonrefundable lead quote choose the cheapest sustained net role', async t => {
  const preview = fixture(t);
  const events = posts.flatMap(row => {
    const key = { post_id: row.id, job_id: row.internal_job_id };
    return [
      { ...key, event_id: 'p' + row.id, at: row.listed_at, action: 'published', department: row.department,
        recruiter: 'private', locations: row.regions.map(region => ({ country_code: 'US', state_code: region.slice(3) })) },
      ...(row.unlisted_at ? [{ ...key, event_id: 'c' + row.id, at: row.unlisted_at, action: 'unpublished' }] : []),
    ];
  });
  const quote = { ...recipient, event_id: 'DEMO-26-04', board_id: 'field', quote_id: 'q1',
    issued_at: '2026-06-14T12:00:00Z', expires_at: '2026-06-14T13:00:00Z', fee_minor: 50, currency: 'USD',
    lines: [{ job_id: 'back', amount_minor: 10 }, { job_id: 'move', amount_minor: 15 },
      { job_id: 'new1', amount_minor: 950 }, { job_id: 'new2', amount_minor: 750 }, { job_id: 'new2', amount_minor: 750 }] };
  const lead_order = { budget_minor: 800, currency: 'USD', quote };
  const qualification = { ...policy, board_id: 'field', lead_order };
  const response = { company_id: recipient.company_id, employer_domain: recipient.employer_domain, board_id: 'field',
    recipient_uei: recipient.uei, covered_from: ledger.covered_from, opening_inventory: [], complete: true,
    total_events: events.length, events: [...events.toReversed(), events[0]!] };
  const raw = { source: 'award-postings', event: award.event, observed_at: board.observed_at, qualification, response };
  const run = async (changes: object) => {
    const prepared = await prepareMonitor(JSON.stringify({ ...raw, ...changes }));
    assert.equal(prepared.product, hiring.slug);
    assert.ok(!JSON.stringify(prepared).includes('private'));
    return (await preview(hiring, prepared.input)).lead_purchase;
  };
  const purchase = await run({});
  assert.deepEqual([purchase.action, purchase.commit_minor, purchase.max_justified_units, purchase.job_ids],
    ['APPROVE_MINIMUM_LEAD_ORDER', 800, 1, ['new2']]);
  const history = await prepareMonitor(JSON.stringify({
    scope: { source: raw.source, event: raw.event, qualification },
    captures: [{ observed_at: '2026-06-14T11:59:59Z', response }, { observed_at: board.observed_at, response }],
  }));
  assert.equal(history.input.samples.length, 2);
  assert.deepEqual((await preview(hiring, history.input)).lead_purchase, purchase);
  const notEnough = await run({ qualification: { ...qualification, lead_order: { ...lead_order, budget_minor: 799 } } });
  assert.deepEqual([notEnough.commit_minor, notEnough.required_discount_minor], [0, 1]);
  const later = await run({ response: { ...response, events: response.events.map(e =>
    e.event_id === 'p9' ? { ...e, at: '2026-06-13T12:00:01Z' } : e) } });
  assert.equal(later.reason, 'NEED_QUALIFIED_QUOTED_ROLES');
  assert.equal((await run({ response: { ...response, board_id: 'other' } })).reason, 'BOARD_ID_MISMATCH');
  assert.equal((await run({ qualification: { ...qualification, decision_at: quote.expires_at } })).reason, 'QUOTE_OUTSIDE_WINDOW');
  assert.equal((await run({ response: { ...response, complete: false } })).commit_minor, 0);
  const short = await preview(hiring, { ...hiringInput, qualification,
    samples: [{ ...board, posting_history: { ...ledger, covered_from: '2026-06-12T03:59:59.999Z' } }] });
  assert.deepEqual([short.qualification.action, short.lead_purchase.reason], ['HOLD', 'NEED_PRIOR_DAY_HISTORY']);
  for (const [changes, reason] of [
    [{ recipient_uei: 'N4NT9Q8J7K2P' }, /EMPLOYER_MISMATCH/],
    [{ total_events: 100 }, /MISSING_BOARD_EVENTS/],
    [{ opening_inventory: undefined }, /VALIDATION_ERROR/],
    [{ events: [...events, { ...events[0], at: '2026-06-10T00:00:00Z' }] }, /CONFLICTING_EVENT/],
  ] as const) await assert.rejects(prepareMonitor(JSON.stringify({ ...raw, response: { ...response, ...changes } })), reason);
});

it('41 | EDGAR SGML header, channel log, fee window and embargo gate a paid wire notice', async t => {
  const preview = fixture(t);
  const sec_submission = [
    '<SEC-DOCUMENT>0001000001-26-000021.txt : 20260406', '<SEC-HEADER>0001000001-26-000021.hdr.sgml : 20260406',
    '<ACCEPTANCE-DATETIME>20260406150000', 'ACCESSION NUMBER: 0001000001-26-000021',
    'CONFORMED SUBMISSION TYPE: 8-K', 'CONFORMED PERIOD OF REPORT: 20260406',
    'FILER:', '    COMPANY DATA:', '       CENTRAL INDEX KEY: 0001000001',
    '</SEC-HEADER>', '<DOCUMENT>private exhibit</DOCUMENT>', '</SEC-DOCUMENT>',
  ].join('\n');
  const quote = { article_id: original.identifier, accession: ref, cik, channel: 'channel1', quote_id: 'price1',
    currency: 'USD', fee_minor: 25000, issued_at: '2026-04-06T20:00:00Z', expires_at: '2026-04-06T21:05:00Z' };
  const dispatch_log = { channel: quote.channel, covered_from: '2026-04-06T15:00:00Z', as_of: observed_at, complete: true, sent: [] };
  const order = { currency: 'USD', budget_minor: 25000, quote, dispatch_log, embargo_until: observed_at };
  const raw = { source: 'edgar-news', cik, observed_at, decision_at: observed_at, coverage_complete: true,
    time_zone: input.time_zone, response: edgar, sec_submission, articles: [original], wire_order: order };
  const run = async (changes: object) => {
    const prepared = await prepareMonitor(JSON.stringify({ ...raw, ...changes }));
    assert.ok(!JSON.stringify(prepared).includes('private'));
    return (await preview(filings, prepared.input)).wire_purchase;
  };
  const ready = await run({});
  assert.deepEqual([ready.action, ready.commit_minor, ready.latest_at],
    ['APPROVE_ATTRIBUTED_WIRE_FEE', 25000, '2026-04-06T21:04:59.999Z']);
  const sent = [{ cik, accession: ref, sent_at: '2026-04-06T20:05:00Z' }];
  const revise = (fields: object) => run({ wire_order: { ...order, ...fields } });
  assert.equal((await revise({ embargo_until: '2026-04-06T21:00:01Z' })).reason, 'WAIT_AND_RECHECK');
  assert.equal((await revise({ budget_minor: 24999 })).required_discount_minor, 1);
  assert.equal((await revise({ dispatch_log: { ...dispatch_log, sent } })).reason, 'ALREADY_DISTRIBUTED');
  assert.equal((await revise({ dispatch_log: { ...dispatch_log, complete: false } })).reason, 'REFRESH_CHANNEL_LOG');
  assert.equal((await revise({ quote: { ...quote, accession: amendment } })).reason, 'MATCH_DIRECT_FILING');
  assert.equal((await run({ sec_submission: undefined })).reason, 'NEED_ORIGINAL_SEC_HEADER');
  assert.equal((await run({ sec_submission: sec_submission.replace('150000', '150001') })).reason, 'HEADER_CONFLICT');
  const disagreement = await prepareMonitor(JSON.stringify({ ...raw, sec_submission: sec_submission.replace('150000', '150001') }));
  assert.equal((await preview(filings, disagreement.input)).stories[0]!.publication.reason, 'HEADER_CONFLICT');
  assert.equal((await run({ issuer_releases: [{ ...issuerRelease, datePublished: '2026-04-06T19:01:00Z' }] })).reason,
    'ISSUER_ALREADY_PUBLIC');
  const extra = { accessionNumber: [ref, amendment], form: ['8-K', '8-K/A'], items: ['1.01', '1.01'],
    reportDate: ['2026-04-06', '2026-04-05'], acceptanceDateTime: ['2026-04-06T19:00:00Z', '2026-04-06T20:00:00Z'] };
  assert.equal((await run({ response: { cik, filings: { recent: extra } } })).reason, 'RESOLVE_AMENDMENT_OR_FILING');
  const updated = { cik, filings: { recent: { ...extra, reportDate: ['2026-04-06', '2026-04-06'] } } };
  const statement = 'This Amendment No. 1 amends the Current Report on Form 8-K (Accession No. ' + ref + ').';
  const correction = sec_submission.replaceAll(ref, amendment).replace('TYPE: 8-K', 'TYPE: 8-K/A')
    .replace('150000', '160000').replace('<DOCUMENT>private exhibit</DOCUMENT>',
      ['<DOCUMENT>', '<TYPE>8-K/A', '<SEQUENCE>1', '<FILENAME>amended.htm', '<TEXT>',
        '<p>private ' + statement + '</p>', '</TEXT>', '</DOCUMENT>'].join('\n'));
  const amend = (text: string) => run({ response: updated, amendment_submissions: [text] });
  assert.equal((await amend(correction)).reason, 'REVIEW_CORRECTION');
  await assert.rejects(amend(correction.replace('160000', '160001')), /AMENDMENT_HEADER_MISMATCH/);
  await assert.rejects(amend(correction.replace('amends', 'mentions')), /AMBIGUOUS_AMENDMENT/);
  await assert.rejects(amend(correction.replace(statement, '<!--' + statement + '-->')), /AMBIGUOUS_AMENDMENT/);
  const unrelated = await revise({ dispatch_log: { ...dispatch_log, sent: [{ ...sent[0], cik: '1000002' }] } });
  assert.deepEqual(unrelated, ready);
  const text = 'The company announced a five-year supply agreement covering spare parts in its Virginia operations. No quantity minimum applies.';
  const exhibit = ['<DOCUMENT>', '<TYPE>EX-99.1', '<SEQUENCE>2', '<FILENAME>release.htm', '<TEXT>',
    '<html><body><p>' + text + '</p></body></html>', '</TEXT>', '</DOCUMENT>'].join('\n');
  const url = 'https://ir.issuer.example/news/contract';
  const meta = { '@type': 'NewsArticle', url, datePublished: '2026-04-06T17:55:00Z', dateModified: observed_at };
  const issuer_page = { observed_at, url, status: 200, html: '<script type="application/ld+json">' + JSON.stringify(meta) +
    '</script><article>' + text + '</article>' };
  const docs = { ...raw, response: { ...edgar, investorWebsite: 'https://ir.issuer.example/' }, issuer_page,
    sec_submission: sec_submission.replace('<DOCUMENT>private exhibit</DOCUMENT>', exhibit) };
  const projected = await prepareMonitor(JSON.stringify(docs));
  assert.ok(!JSON.stringify(projected).includes('Virginia operations'));
  const linked = await preview(filings, projected.input);
  const p = linked.stories[0]!.publication;
  assert.equal(p.issuer_published_at, meta.datePublished);
  assert.equal((p.issuer_exhibit as { url: string }).url, 'https://www.sec.gov/Archives/edgar/data/1000001/000100000126000021/release.htm');
  assert.deepEqual([linked.wire_purchase.reason, linked.wire_purchase.commit_minor], ['ISSUER_ALREADY_PUBLIC', 0]);
  const { source, time_zone, decision_at, wire_order, cik: issuerCik, ...capture } = docs;
  const batch = await prepareMonitor(JSON.stringify({
    scope: { source, time_zone, decision_at, cik: issuerCik, wire_order }, captures: [capture],
  }));
  assert.deepEqual((await preview(filings, batch.input)).wire_purchase, linked.wire_purchase);
  await assert.rejects(prepareMonitor(JSON.stringify({ ...docs,
    issuer_page: { ...issuer_page, html: issuer_page.html.replace('five-year', 'six-year') } })), /EXHIBIT_BODY_MISMATCH/);
  await assert.rejects(prepareMonitor(JSON.stringify({ ...docs, response: { ...edgar,
    investorWebsite: 'https:\/\/wrong.example/' } })), /ISSUER_PAGE_MISMATCH/);
});

const publicOrder = { ...recipient, event_id: 'DEMO-26-04', board_id: 'field', quote_id: 'public1',
  issued_at: '2026-06-14T12:00:00Z', expires_at: '2026-06-14T13:00:00Z', fee_minor: 50, currency: 'USD',
  lines: [{ job_id: 'move', amount_minor: 5 }, { job_id: 'A2', amount_minor: 750 }, { job_id: 'A3', amount_minor: 800 }] };

it('40 | two sightings cannot authorize a quote for continuous listing or ignore a reassigned post', async t => {
  const preview = fixture(t);
  const row = (id: number, internal_job_id: string) => ({ id, internal_job_id, first_published: '2026-06-13T10:00:00Z' });
  const sample = (observed_at: string, jobs: ReturnType<typeof row>[]) => ({ ...recipient, observed_at, complete: true,
    board: { provider: 'greenhouse', board_id: 'field', total: jobs.length, jobs } });
  const quote = { ...publicOrder };
  const input = { event: award.event, qualification: { ...policy, department: undefined,
    lead_order: { quote, currency: 'USD', budget_minor: 800 } },
  samples: [sample('2026-06-11T18:00:00Z', []), sample('2026-06-13T12:00:00Z', [row(1, 'A2')]),
    sample('2026-06-14T12:00:00Z', [row(1, 'A2')])] };
  const result = await preview(hiring, input);
  assert.deepEqual([result.lead_purchase.reason, result.lead_purchase.commit_minor], ['NEED_CONTINUOUS_LISTING_HISTORY', 0]);
  const conflict = await preview(hiring, { ...input, samples: [...input.samples,
    sample('2026-06-13T18:00:00Z', [row(1, 'A3')])] });
  assert.equal(conflict.qualification.required, 'POST_ID_REASSIGNED');
});

it('40 | public Greenhouse history prices only expressly repeated observations bound to the award', async t => {
  const preview = fixture(t);
  const recipient_name = 'Field LLC';
  const usaspending = { type: 'C', category: 'contract', piid: publicOrder.event_id, date_signed: '2026-06-12',
    recipient: { recipient_uei: recipient.uei, recipient_name, officer: 'private' },
    place_of_performance: { location_country_code: 'USA', state_code: 'VA' } };
  const event = { kind: 'federal_award', company_id: recipient.company_id, employer_domain: recipient.employer_domain,
    time_zone: 'America/New_York', usaspending };
  const lead_order = { currency: 'USD', budget_minor: 800, quote: { ...publicOrder, basis: 'repeated_observations' } };
  const scope = { source: 'award-postings', event, board: 'field', qualification: { ...policy, lead_order } };
  const job = (id: number, internal_job_id: string, first_published: string, name = 'Richmond, VA') => ({
    id, internal_job_id, first_published, company_name: 'FIELD LLC', location: { name },
    absolute_url: 'https://job-boards.greenhouse.io/field/jobs/' + id, departments: [{ name: 'Ops' }], content: 'private',
  });
  const capture = (observed_at: string, jobs: ReturnType<typeof job>[]) => ({
    observed_at, url: 'https://boards-api.greenhouse.io/v1/boards/field/jobs?content=true',
    http_status: 200, response: { meta: { total: jobs.length }, jobs },
  });
  const before = '2026-06-10T08:00:00Z', after = '2026-06-13T10:00:00Z';
  const first = capture('2026-06-11T18:00:00Z', [job(101, 'old', before), job(102, 'move', before, 'Bowie, MD')]);
  const current = [job(103, 'move', after), job(104, 'A2', after), job(105, 'A2', after), job(106, 'A3', after)];
  const mid = capture('2026-06-13T12:00:00Z', current), last = capture('2026-06-14T12:00:00Z', current);
  const run = async (captures: unknown[], shared = scope) => {
    const result = await prepareMonitor(JSON.stringify({ scope: shared, captures }));
    assert.ok(!JSON.stringify(result).includes('private'));
    return preview(hiring, result.input);
  };
  const full = await run([last, mid, first, mid]);
  assert.deepEqual([full.added, full.net_postings, full.qualification.qualified_net, full.lead_purchase.commit_minor,
    full.lead_purchase.job_ids], [3, 2, 1, 800, ['A2']]);
  assert.deepEqual([full.public_observations.continuous_listing_verified, full.public_observations.departures],
    [false, [{ job_id: 'old', last_seen_at: '2026-06-11T18:00:00.000Z', first_absent_at: '2026-06-13T12:00:00.000Z' }]]);
  const interstate = job(207, 'A2', after, 'Bowie, MD');
  const front = await run([first, capture(mid.observed_at, [interstate, ...current]), last]);
  const back = await run([first, capture(mid.observed_at, [...current, interstate]), last]);
  assert.deepEqual(front.lead_purchase, back.lead_purchase);
  assert.equal(back.lead_purchase.commit_minor, 800);
  const moved = { ...interstate, first_published: '2026-06-13T09:59:59Z' };
  assert.equal((await run([first, capture(mid.observed_at, [...current, moved]), last])).lead_purchase.commit_minor, 0);
  assert.equal((await run([first, { ...mid, observed_at: '2026-06-13T12:00:01Z' }, last])).lead_purchase.commit_minor, 0);
  assert.equal((await run([first, mid, capture('2026-06-14T12:00:00Z', current.slice(0, -1))])).lead_purchase.commit_minor, 0);
  assert.equal((await run([first, mid, { ...last, response: { jobs: current, meta: { total: 5 } } }])).lead_purchase.commit_minor, 0);
  const history = (id: number, time = after) => ({
    url: 'https://job-boards.greenhouse.io/field/jobs/' + id, company: recipient_name,
    company_object: { domain: 'field.example' }, first_seen_at: time, last_seen_at: '2026-06-14T10:00:00Z',
  });
  const withHistory = (data: unknown[]) => ({ ...last, observed_history: { data, metadata: { total_results: data.length } } });
  const external = await run([withHistory([history(104), history(105), history(106)])]);
  assert.deepEqual([external.net_postings, external.public_observations.repeat_seen_ids,
    external.public_observations.action, external.lead_purchase.commit_minor],
  [null, ['A2', 'A3'], 'VERIFY_CURRENT_POSTS_ONLY', 0]);
  const relist = await run([first, mid, withHistory([history(104, before)])]);
  assert.deepEqual([relist.qualification.qualified_net, relist.lead_purchase.commit_minor], [0, 0]);
  const earlierAd = await run([first, mid, withHistory([history(104, '2026-06-13T09:59:59Z')])]);
  assert.equal(earlierAd.lead_purchase.commit_minor, 0);
  const missing = await run([first, mid, withHistory([{ ...history(104), first_missing_at: '2026-06-14T10:30:00Z' }])]);
  assert.equal(missing.lead_purchase.commit_minor, 0);
  const now = await run([last]);
  assert.deepEqual([now.public_observations.repeat_seen_ids, now.lead_purchase.commit_minor], [[], 0]);
  await assert.rejects(run([withHistory([{ ...history(104), company_object: { domain: 'wrong.example' } }])]), /EMPLOYER_MISMATCH/);
  await assert.rejects(run([withHistory([{ ...history(104), last_seen_at: '2026-06-14T12:00:01Z' }])]), /OBSERVATION_CLOCK/);
  await assert.rejects(run([{ ...last, url: last.url.replace('field', 'other') }]), /BOARD_ID_MISMATCH/);
  await assert.rejects(run([last], { ...scope, event: { ...event, usaspending: { ...usaspending,
    recipient: { ...usaspending.recipient, recipient_name: 'Wrong LLC' } } } }), /EMPLOYER_MISMATCH/);
  await assert.rejects(run([capture(last.observed_at, [job(104, 'A2', after, 'Richmond, VA or remote')])]), /UNRESOLVED_REGION/);
});

it('40 | fetch award and public board, verify exact-time archive bytes, and cap every failure before charging', async t => {
  const preview = fixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-14T12:00:00Z') });
  const award_id = 'CONT_AWD_DEMO-26-04_9700_-NONE-_-NONE-';
  const url = 'https://boards-api.greenhouse.io/v1/boards/field/jobs';
  const deal = { generated_unique_award_id: award_id, piid: 'DEMO-26-04', category: 'contract',
    date_signed: '2026-06-12', recipient: { recipient_name: 'Field LLC', recipient_uei: recipient.uei, phone: 'private' },
    place_of_performance: { location_country_code: 'USA', state_code: 'VA' } };
  const quote = { ...publicOrder, basis: 'repeated_observations', lines: [{ job_id: '301', amount_minor: 750 }] };
  const qualification = { min_sustained_net: 1, max_gap_hours: 48, decision_at: '2026-06-14T12:00:00Z',
    lead_order: { currency: 'USD', budget_minor: 800, quote } };
  const req = { source: 'award-postings', award_id, board: 'field', company_id: recipient.company_id,
    employer_domain: recipient.employer_domain, time_zone: 'America/New_York', archive: true, qualification };
  const original = { jobs: [], meta: { total: 0 } };
  const current = { jobs: [{ id: 104, internal_job_id: 301, company_name: 'Field LLC',
    absolute_url: 'https://job-boards.greenhouse.io/field/jobs/104', location: { name: 'Richmond, VA' },
    first_published: '2026-06-13T10:00:00Z' }], meta: { total: 1 } };
  // Independent CDX payload checksums for the two UTF-8 fixture bodies.
  const head = ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'];
  const before = ['20260611180000', url, '200', 'application/json', 'GV6ZU7TMP5KQDMVHB3JOSYJFY4T4B2OA'];
  const after = ['20260613120000', url, '200', 'application/json', 'EUIXMV2BZQD3RHD63DC4T6OQCRHQO7AL'];
  const cd = [head, after, before];
  let callsWhenOffline = 0;
  await assert.rejects(prepareMonitor(JSON.stringify(req), { network: {
    lookupFn: async () => { callsWhenOffline++; return []; },
  } }), /VALIDATION_ERROR/);
  assert.equal(callsWhenOffline, 0);
  const deliver = (data: unknown[], changes: object = {}) => {
    const calls: string[] = [];
    const task = prepareMonitor(JSON.stringify({ ...req, ...changes }), { fetchOfficial: true, network: {
      lookupFn: async () => [{ address: '93.184.216.34' }],
      fetchImpl: async (url, init) => {
        const response = data[calls.push(url) - 1];
        assert.equal(init.redirect, 'manual');
        assert.equal(init.method, 'GET');
        assert.doesNotMatch(JSON.stringify([url, init.headers]), /company-32|field\.example|M4NT9Q|private|public1|Authorization/);
        assert.ok(response !== undefined, 'unexpected call');
        return response instanceof Response ? response : Response.json(response);
      },
    } });
    return { calls, task };
  };
  const valid = deliver([deal, current, cd, original, current]);
  const got = await valid.task;
  assert.equal(preview.spent(), 0);
  assert.equal(got.input.samples.length, 3);
  assert.doesNotMatch(JSON.stringify(got), /private|Field LLC/);
  assert.deepEqual(valid.calls.slice(0, 2), ['https://api.usaspending.gov/api/v2/awards/' + award_id + '/', url]);
  const index = new URL(valid.calls[2]!);
  assert.deepEqual([index.origin, index.pathname, index.searchParams.get('url'), index.searchParams.get('matchType'),
    index.searchParams.get('limit')], ['https://web.archive.org', '/cdx/search/cdx', url, 'exact', '5']);
  assert.deepEqual(valid.calls.slice(3), ['20260611180000', '20260613120000'].map(t => 'https://web.archive.org/web/' + t + 'id_/' + url));
  const report = await preview(hiring, got.input);
  assert.deepEqual([report.qualification.qualified_net, report.lead_purchase.commit_minor,
    report.public_observations.continuous_listing_verified, preview.spent()], [1, 800, false, 8]);
  const delayed = await preview(hiring, { ...got.input, samples: got.input.samples.map(s => {
    const b = s.board as { award_observation: Record<string, unknown> };
    return { ...s, board: { ...b, award_observation: { ...b.award_observation, retrieved_at: '2026-06-14T12:00:01Z' } } };
  }) });
  assert.deepEqual([delayed.lead_purchase.reason, delayed.lead_purchase.commit_minor], ['BOARD_AFTER_CUTOFF', 0]);
  const asOf = await deliver([deal, current, cd, original, current],
    { qualification: { ...qualification, decision_at: undefined } }).task;
  assert.equal((asOf.input.qualification as typeof qualification).decision_at, '2026-06-14T12:00:00.000Z');
  assert.equal((await preview(hiring, asOf.input)).lead_purchase.commit_minor, 800);
  for (const archive of [true, false]) {
    const entry = deliver([deal, current, []], { archive });
    const limited = await entry.task;
    assert.equal(entry.calls.length, archive ? 3 : 2);
    const held = await preview(hiring, limited.input);
    assert.deepEqual([held.net_postings, held.lead_purchase.commit_minor], [null, 0]);
  }
  const charged = preview.spent();
  for (const [changes, data, error] of [
    [{ board: 'https://other.example/' }, [], /VALIDATION_ERROR/],
    [{ award_id: '../x' }, [], /VALIDATION_ERROR/],
    [{}, [{ ...deal, generated_unique_award_id: award_id.replace('9700', '9800') }], /WRONG_AWARD/],
    [{}, [{ ...deal, recipient: { ...deal.recipient, recipient_uei: 'N4NT9Q8J7K2P' } }], /QUOTE_SCOPE_MISMATCH/],
    [{}, [deal, new Response('', { status: 302, headers: { Location: 'https://other.example/' } })], /SOURCE_HTTP_302/],
    [{}, [deal, { ...current, meta: { total: 2 } }], /INCOMPLETE_BOARD/],
    [{}, [deal, current, [head, [...before.slice(0, 1), url + '?other', ...before.slice(2)]]], /ARCHIVE_BOARD_MISMATCH/],
    [{}, [deal, current, [head, before, [...before.slice(0, -1), after[4]]]], /ARCHIVE_CONFLICT/],
    [{}, [deal, current, [head, ...Array(5).fill(before)]], /ARCHIVE_COVERAGE_LIMIT/],
    [{}, [deal, current, [head, ['20260614120001', ...after.slice(1)]]], /ARCHIVE_CLOCK/],
    [{}, [deal, current, cd, current], /ARCHIVE_PAYLOAD_MISMATCH/],
    [{}, [deal, current, cd, new Response(null, { status: 404 })], /SOURCE_HTTP_404/],
    [{}, [deal, current, new Response(' '.repeat(32769))], /SOURCE_TOO_LARGE/],
  ] as const) {
    const { calls, task } = deliver([...data], changes);
    await assert.rejects(task, error);
    assert.equal(calls.length, data.length);
  }
  assert.equal(preview.spent(), charged);
});
