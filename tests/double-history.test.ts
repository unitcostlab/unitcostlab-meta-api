import assert from 'node:assert/strict';
import { it } from 'node:test';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { prepareMonitor } from '../src/monitors/prepare.js';
import { planIntake } from '../src/monitors/intake-plan.js';
import { monitors } from '../src/monitors/registry.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';

const observed_at = '2026-05-01T00:00:00Z';
const next = '2026-05-05T12:00:00Z';
const privateText = 'NOT_FOR_UPLOAD';
const board = {
  source: 'greenhouse', board: 'sample', company_name: 'Demo', locations: ['CA'],
  event: { kind: 'funding', funding_id: 'fund1', company_id: 'demo', region: 'US-CA',
    employer_domain: 'example.org', occurred_at: '2026-05-03T12:00:00Z' },
};
const job = { id: 1, internal_job_id: 200, company_name: 'Demo', title: privateText, location: { name: 'CA' } };
const first = { observed_at, response: { meta: { total: 0 }, jobs: [] } };
const later = { observed_at: next, response: { meta: { total: 1 }, jobs: [job] } };
const archived = (scope: object, captures: unknown[]) => JSON.stringify({ scope, captures });

const term = { valid_from: observed_at, valid_until: next, calls_per_unit: 1, retries: 0, max_microusd_per_attempt: 150 };
const campaign = { source: 'cloro', rounds: 2, questions: 3, as_of: observed_at, through: next, budget_microusd: 24_900 };
const answers = { evidence: 'answers', quotes: [{ ...term, max_microusd_per_attempt: 4_000 }] };
const rankings = { evidence: 'rankings', quotes: [term] };
it('prices every question across the full period, refuses expired caps and includes retries even with no claim', () => {
  const run = (patch = {}) => planIntake({ ...campaign, evidence: [answers, rankings], ...patch });
  const quoted = run();
  assert.deepEqual([quoted.action, quoted.max_calls, quoted.max_collection_microusd, quoted.with_one_at_list_microusd,
    quoted.automatic_spend_microusd], ['CHECK_COVERAGE', 12, 24900, 144900, 0]);
  const gap = run({ budget_microusd: 24899 });
  assert.deepEqual([gap.action, gap.shortfall_microusd], ['OVER_BUDGET', 1]);
  const expired = run({ through: '2026-05-05T12:00:01Z' });
  assert.deepEqual([expired.action, expired.max_collection_microusd, expired.max_calls, expired.missing],
    ['NEED_HARD_CAP', null, null, ['answers', 'rankings']]);
  const partial = run({ with_backlinks: true,
    evidence: [{ ...answers, on_hand: 2 }, { ...rankings, quotes: [
      { ...term, calls_per_unit: 2, retries: 1 }, { ...term, max_microusd_per_attempt: 490 },
      { ...term, max_microusd_per_attempt: 0, valid_until: '2026-05-05T11:59:59Z' },
    ] }, { evidence: 'backlinks', on_hand: 2 }] });
  assert.deepEqual([partial.max_calls, partial.max_collection_microusd, partial.scenario], [10, 18940, 'B073']);
  const retry = run({ evidence: [answers, { ...rankings, quotes: [{ ...term, calls_per_unit: 2, retries: 1 }] }] });
  assert.deepEqual([retry.max_calls, retry.max_collection_microusd], [30, 27600]);
  for (const patch of [{ rounds: 22 }, { evidence: [rankings, rankings] }, { evidence: [{ ...answers, on_hand: 7 }] },
    { with_page_check: true }, { through: '2026-05-01T01:00:00+99:99' }, { budget_microusd: 1.1 },
    { evidence: [{ ...answers, quotes: [{ ...term, retries: 4 }] }] }]) assert.throws(() => run(patch));
});

it('generates a checklist for each monitor, never equates missing rates or existing originals with verified coverage', () => {
  const entries = [
    ['openai-responses', { questions: 2, with_page_check: true }, [4, 4, 1]],
    ['award-postings', {}, [1, 2]], ['edgar-news', {}, [2, 2, 2]], ['meta-archive', {}, [2, 2]],
    ['switch-ledger', { with_counter_reviews: true }, [2, 2, 4]], ['public-originals', { originals_per_round: 6 }, [12, 12]],
  ] as const;
  for (const [i, [source, options, counts]] of entries.entries()) {
    const request = { source, rounds: 2, budget_microusd: 0, as_of: observed_at, through: next, ...options };
    const missing = planIntake(request);
    assert.equal(missing.product, monitors[i]!.slug);
    assert.equal(missing.action, 'NEED_HARD_CAP');
    assert.deepEqual(missing.lines.map(s => s.units), counts);
    const local = planIntake({ ...request, evidence: missing.lines.map(l => ({ evidence: l.evidence, on_hand: l.units })) });
    assert.deepEqual([local.action, local.max_collection_microusd, local.automatic_spend_microusd, local.coverage_verified],
      ['CHECK_COVERAGE', 0, 0, false]);
  }
  assert.throws(() => planIntake({ ...campaign, source: 'constructor' }), /UNKNOWN_IMPORT_PLAN/);
});

it('bounds actual official reads, document history and every captured board independently of credits', () => {
  const base = { as_of: observed_at, through: next, budget_microusd: 1_000_000, rounds: 2 };
  const cases = [
    [{ source: 'award-postings', direct: { kind: 'award-postings', archive: true } }, 14, 10],
    [{ source: 'award-postings', direct: { kind: 'award-postings' } }, 4, 2],
    [{ source: 'meta-archive', direct: { kind: 'meta-archive' } }, 16, 2],
    [{ source: 'meta-archive', direct: { kind: 'meta-archive', max_pages: 3 } }, 6, 2],
    [{ source: 'public-originals', originals_per_round: 1, direct: { kind: 'arxiv', publication_history: true } }, 6, 2],
    [{ source: 'public-originals', originals_per_round: 1, direct: { kind: 'ep', lookup_date: true } }, 4, 2],
    [{ source: 'public-originals', originals_per_round: 1, direct: { kind: 'ep' } }, 2, 2],
  ] as const;
  for (const [params, count, samples] of cases) {
    const input = { ...base, ...params };
    const blank = planIntake(input);
    assert.deepEqual([blank.samples, blank.max_direct_gets, blank.max_calls, blank.action],
      [samples, count, null, 'NEED_HARD_CAP']);
    const evidence = blank.lines.map(({ evidence }) => ({ evidence, quotes: [term] }));
    const exact = planIntake({ ...input, evidence, budget_microusd: count * 150 });
    assert.deepEqual([exact.max_calls, exact.max_collection_microusd, exact.action], [count, count * 150, 'CHECK_COVERAGE']);
    assert.equal(planIntake({ ...input, evidence, budget_microusd: count * 150 - 1 }).action, 'OVER_BUDGET');
    assert.throws(() => planIntake({ ...input, evidence: [{ ...evidence[0], on_hand: 1 }] }), /PER_REQUEST_QUOTE/);
    assert.throws(() => planIntake({ ...input, evidence: [{ ...evidence[0], quotes: [{ ...term, retries: 1 }] }] }),
      /PER_REQUEST_QUOTE/);
  }
  assert.throws(() => planIntake({ ...base, ...cases[0][0], rounds: 13 }), /SAMPLE_LIMIT/);
  assert.throws(() => planIntake({ ...base, ...cases[2][0], source: 'award-postings' }), /INVALID_PLAN_SCOPE/);
  assert.throws(() => planIntake({ ...base, ...cases[4][0], originals_per_round: 2 }), /INVALID_PLAN_SCOPE/);
});

it('turns complete employer exports into a single ordered, deduplicated and de-identified comparison', async () => {
  const result = await prepareMonitor(archived(board, [
    later, first, { ...first, observed_at: '2026-05-01T08:00:00+08:00' },
  ]));
  assert.equal(result.product, monitors[1]!.slug);
  assert.deepEqual(result.input.samples.map(s => Date.parse(String(s.observed_at))), [Date.parse(observed_at), Date.parse(next)]);
  assert.ok(!JSON.stringify(result).includes(privateText));
  const product = monitors[1]!;
  assert.equal(product.analyze(product.schema.parse(result.input)).net_postings, 1);
  const changed = await prepareMonitor(archived(board, [first, { ...first, observed_at: next }]));
  assert.equal(product.analyze(product.schema.parse(changed.input)).net_postings, 0);
  const gap = await prepareMonitor(archived(board, [later]));
  assert.equal(product.analyze(product.schema.parse(gap.input)).net_postings, null);
});

it('fails a whole archive on an override, upstream failure, conflict, bad time, oversized list or opt-in network flag', async () => {
  for (const [rows, reason] of [
    [[first, { ...later, company_name: 'Somebody' }], /CAPTURE_SCOPE_OVERRIDE/],
    [[first, { ...later, response: { ...later.response, success: false } }], /VALIDATION_ERROR/],
    [[first, { ...later, observed_at: '2026-05-01T08:00:00+08:00' }], /CONFLICTING_CAPTURE/],
    [[first, { ...later, observed_at: 'invalid' }], /VALIDATION_ERROR/],
    [[first, { ...later, observed_at: '2999-01-01T00:00:00Z' }], /FUTURE_CAPTURE/],
    [Array(65).fill(first), /VALIDATION_ERROR/],
    [[], /VALIDATION_ERROR/],
  ] as const) {
    await assert.rejects(prepareMonitor(archived(board, [...rows])), reason);
  }
  await assert.rejects(prepareMonitor(archived({ ...board, response: first.response }, [{ observed_at }, { observed_at: next }])),
    /INVALID_CAPTURE_SCOPE/);
  await assert.rejects(prepareMonitor(archived(board, [first]), { fetchOfficial: true }), /VALIDATION_ERROR/);
});

it('keeps separate questions and missing retrieval evidence at the same instant', async () => {
  const scope = { source: 'cloro', site_domain: 'example.org', model: 'm1', market: 'us', rank_source: 'litescrape' };
  const row = { observed_at, query_id: 'q1', response: { result: { sources: [], searchQueries: [privateText] } },
    ranking: { organic_results: [{ position: 1, link: 'https://example.org/a' }] } };
  const out = await prepareMonitor(archived(scope, [row, { ...row, query_id: 'q2', response: null }]));
  assert.equal(out.input.samples.length, 2);
  assert.equal(out.input.samples.find(s => s.query_id === 'q2')?.visible_citations, null);
  assert.deepEqual(out.input.samples.find(s => s.query_id === 'q1')?.visible_citations, []);
  assert.ok(!JSON.stringify(out).includes(privateText));
  await assert.rejects(prepareMonitor(archived(scope, [row, { ...row, market: 'UK' }])), /CAPTURE_SCOPE_OVERRIDE/);
});

it('never treats explicit upstream truncation or invalid provider times as complete evidence', async () => {
  for (const altered of [{ ...first.response, truncated: true }, { ...first.response, partial: true },
    { ...later.response, jobs: [{ ...job, first_published: '2026-05-01T00:00:00+99:99' }] }]) {
    await assert.rejects(prepareMonitor(JSON.stringify({ ...board, ...first, response: altered })), /VALIDATION_ERROR/);
  }
});

it('joins independent API and rank exports by exact question, country, UTC date and time before stripping text', async () => {
  const scope = { source: 'openai-responses', site_domain: 'example.org' };
  const trace = (q: string, id: string) => ({
    observed_at: '2026-05-01T00:05:00Z',
    request: { input: q, tools: [{ type: 'web_search', user_location: { country: 'US' } }] },
    response: { id, status: 'completed', created_at: Date.parse(observed_at) / 1000, model: 'test',
      output: [
        { type: 'web_search_call', status: 'completed', action: { type: 'search', sources: [{ url: 'https://example.org/a' }] } },
        { type: 'message', status: 'completed', content: [{ type: 'output_text', text: privateText, annotations: [] }] },
      ] },
  });
  const rank = (q: string) => ({
    observed_at: '2026-05-01T00:06:00Z',
    search_parameters: { q, gl: 'us', hl: 'en', device: 'desktop' },
    organic_results: [{ position: 1, link: 'https://example.org/a', title: privateText }],
  });
  const a = privateText + ' A', b = privateText + ' B';
  const traces = [trace(a, 'id1'), trace(b, 'id2')], rankings = [rank(b), rank(a)];
  const consume = (patch = {}) => prepareMonitor(JSON.stringify({ scope, traces, rankings, ...patch }));
  const data = await consume();
  assert.equal(data.input.samples.length, 2);
  assert.equal(data.input.samples[0]?.observed_at, '2026-05-01T00:06:00.000Z');
  assert.ok(!JSON.stringify(data).includes(privateText));
  const manual = await prepareMonitor(archived(scope, traces.map((v, i) =>
    ({ ...v, ranking: rankings[1 - i], observed_at: '2026-05-01T00:06:00.000Z' }))));
  assert.deepEqual(data, manual);
  assert.deepEqual(await consume({ rankings: rankings.toReversed() }), data);
  for (const patch of [
    { rankings: [rank(a)] },
    { rankings: [rank(b), rank(a.toLowerCase())] },
    { rankings: [rank(b), { ...rank(a), observed_at: '2026-05-01T01:00:01Z' }] },
    { rankings: [rank(b), { ...rank(a), observed_at: '2026-04-30T23:59:59Z' }] },
    { rankings: [rank(b), { ...rank(a), search_parameters: { ...rank(a).search_parameters, gl: 'ca' } }] },
  ]) await assert.rejects(consume(patch), /UNPAIRED_SEARCH/);
  await assert.rejects(consume({ rankings: [rank(a), rank(b), rank(a)] }), /AMBIGUOUS_SEARCH/);
  await assert.rejects(consume({ traces: [traces[0], trace(a, 'id3')], rankings: [rank(a)] }), /REUSED_RANKING/);
  await assert.rejects(consume({ rankings: [rank(a), rank(b), rank('unrelated')] }), /UNUSED_RANKING/);
  await assert.rejects(consume({ traces: Array(65).fill(traces[0]) }), /VALIDATION_ERROR/);
  await assert.rejects(consume({ traces: [trace(a, 'id1'), {
    ...trace(b, 'id2'), observed_at: '2026-04-30T23:59:59Z' }] }), /IMPOSSIBLE_RESPONSE_TIME/);
});

it('rejects future observations and a changed board or conflicting archive across uploads without saving or billing', async t => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    x402: { ...loadConfig().x402, enabled: false } } });
  t.after(() => runtime.close());
  assert.equal(runtime.config.ledgerDbPath, ':memory:');
  assert.equal(runtime.config.htsDbPath, ':memory:');
  const app = createHttpApp(runtime);
  const owner = runtime.creditLedger.createAccount({ label: 'archive-boundaries', initialCredits: 100 });
  const post = async (path: string, data: unknown) => {
    const res = await app.request('/v1/monitors/' + path, {
      method: 'POST', headers: { authorization: 'Bearer ' + owner.rawKey, 'content-type': 'application/json' },
      body: JSON.stringify(data),
    });
    return { status: res.status, body: await res.json() as { job_id: string; error?: string; added?: number } };
  };
  const initial = await prepareMonitor(archived(board, [first]));
  const create = await post('jobs', { ...initial, max_credits: 16 });
  assert.equal(create.status, 201);
  const path = 'jobs/' + create.body.job_id + '/samples';
  const future = { ...initial, input: { ...initial.input,
    samples: [{ ...initial.input.samples[0], observed_at: '2999-05-01T00:00:00Z' }] } };
  const other = await prepareMonitor(archived({ ...board, locations: ['WA'] }, [later]));
  const conflict = await prepareMonitor(archived(board, [{ ...later, observed_at: '2026-05-01T08:00:00+08:00' }, later]));
  const results = [];
  for (const [url, data] of [['preview', future], ['jobs', { ...future, max_credits: 16 }], [path, future],
    [path, { samples: future.input.samples }], [path, other], [path, conflict]] as const) {
    const { status, body } = await post(url, data);
    results.push([status, body.error]);
  }
  assert.deepEqual(results, [
    [400, 'FUTURE_CAPTURE'], [400, 'FUTURE_CAPTURE'], [400, 'FUTURE_CAPTURE'], [400, 'FUTURE_CAPTURE'],
    [400, 'MONITOR_SCOPE_MISMATCH'], [400, 'CONFLICTING_CAPTURE'],
  ]);
  await assert.rejects(prepareMonitor(JSON.stringify({ ...board, ...first, observed_at: '2999-05-01T00:00:00Z' })), /FUTURE_CAPTURE/);
  const store = runtime.creditLedger.getMonitorStore(MonitorStore);
  assert.equal(store.list(owner.keyHash).length, 1);
  assert.equal(store.list(owner.keyHash)[0]!.sample_count, 1);
  const same = await prepareMonitor(archived(board, [{ ...first, observed_at: '2026-05-01T08:00:00+08:00' }]));
  assert.equal((await post(path, same)).body.added, 0);
  assert.equal((await post(path, await prepareMonitor(archived(board, [later])))).body.added, 1);
  assert.equal(runtime.creditLedger.getBalanceByRawKey(owner.rawKey).creditsRemaining, 100);
});

it('runs all six imported histories through paid previews and binds append to the original product and scope', async t => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    x402: { ...loadConfig().x402, enabled: false }, rateLimit: { maxHits: 100, maxBuckets: 50, windowMs: 60_000 } } });
  t.after(() => runtime.close());
  assert.equal(runtime.config.ledgerDbPath, ':memory:');
  const app = createHttpApp(runtime);
  const owner = runtime.creditLedger.createAccount({ label: 'monitor-archive', initialCredits: 300 });
  const credits = () => runtime.creditLedger.getBalanceByRawKey(owner.rawKey).creditsRemaining;
  const post = (path: string, data: unknown) => app.request('/v1/monitors/' + path, {
    method: 'POST', headers: { authorization: 'Bearer ' + owner.rawKey, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  const accessionNumber = '0000123456-26-000123';
  const sources = [
    [{ source: 'cloro', site_domain: 'example.org', model: 'model', market: 'us', rank_source: 'litescrape', query_id: 'q' },
      { ranking: { organic_results: [] }, response: { result: { sources: [], searchQueries: ['search'] } } }],
    [board, { response: first.response }],
    [{ source: 'sec', cik: '345', time_zone: 'UTC' },
      { matches: [{ accessionNumber, subject: { fiscal_quarter: '2026-Q1' } }], response: { cik: '345',
        filings: { recent: { accessionNumber: [accessionNumber], acceptanceDateTime: ['2026-04-28T00:00:00Z'],
          reportDate: ['2026-03-31'], items: [''], form: ['10-Q'] } } } }],
    [{ source: 'anyapi-meta', page_id: '55', route: 'fixed', region: 'US', scope_id: 'us', status: 'ACTIVE' },
      { labels: [], pages: [{ cursor: null, response: { data: { ads: [], totalResults: 0, nextCursor: null } } }] }],
    [{ source: 'anyapi-capterra', products: ['old', 'new'], reviewed_id: '15' },
      { response: { data: { items: [{ id: 1, productUrl: 'https://www.capterra.com/p/15/new/', switchedFrom: [{ slug: 'old' }] }] } } }],
    [{ source: 'litescrape-patents', topic: 'pressure', cutoff_on: '2025-01-01' },
      { response: { patents: [{ publication_number: 'EP1234567A1' }] } }],
  ] as const;
  for (const [i, [scope, raw]] of sources.entries()) {
    const product = monitors[i]!;
    const data = await prepareMonitor(archived(scope, [{ ...raw, observed_at }, { ...raw, observed_at: next }]));
    assert.equal(data.product, product.slug);
    const before = credits();
    const quote = await post('preview', data);
    assert.equal(quote.status, 200, await quote.clone().text());
    assert.equal(before - credits(), product.credits);
    assert.equal((await quote.json() as { sample_count: number }).sample_count, 2);
    const one = { product: data.product, input: { ...data.input, samples: data.input.samples.slice(0, 1) } };
    const created = await post('jobs', { ...one, max_credits: product.credits });
    assert.equal(created.status, 201, await created.clone().text());
    const path = 'jobs/' + (await created.json() as { job_id: string }).job_id + '/samples';
    const good = { ...data, input: Object.fromEntries(Object.entries(data.input).reverse()) };
    const field = Object.keys(data.input).find(k => k !== 'samples')!;
    const wrong = { ...data, input: { ...data.input, [field]: 'other-scope' } };
    const free = credits();
    for (const invalid of [wrong, { ...data, product: monitors[(i + 1) % 6]!.slug }]) {
      const denied = await post(path, invalid);
      assert.equal(denied.status, 400);
      assert.equal((await denied.json() as { error: string }).error, 'MONITOR_SCOPE_MISMATCH');
    }
    const accepted = await post(path, good);
    assert.equal(accepted.status, 200, await accepted.clone().text());
    assert.equal((await accepted.json() as { added: number }).added, 1);
    assert.equal((await (await post(path, good)).json() as { added: number }).added, 0);
    assert.equal(credits(), free);
  }
  const free = credits();
  const store = runtime.creditLedger.getMonitorStore(MonitorStore);
  await runDue(store, Date.now() + 1000);
  assert.equal(credits(), free);
  assert.equal(store.list(owner.keyHash).filter(j => j.latest_version === 1).length, 6);
});
