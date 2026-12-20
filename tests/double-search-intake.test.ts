import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { lstat, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { measurePeriod } from '../src/monitors/search-period.js';
import { measureSearch } from '../src/monitors/search-intake.js';
import type { Gateway, IntakeClient } from '../src/monitors/search-gateway.js';
import { visibility } from '../src/monitors/visibility.js';

const days = ['2026-06-01', '2026-06-02'];
const now = Date.parse(days[0] + 'T12:00:00Z');
const example = { site_domain: 'guide.example', country: 'US', language: 'en', authorized_public_queries: true,
  days, questions: ['private example query', 'independent example control'],
  quote: { valid_from: days[0] + 'T00:00:00Z', valid_until: '2026-06-03T00:00:00Z', answer_microusd: 4000, ranking_microusd: 150 },
  budget_microusd: 16600 };
const ours = 'https://guide.example/a', other = 'https://other.example/page';
const gateway: Gateway = {
  createBudgetGuard: usd => ({ usd }), createCircuitBreaker: () => ({}),
  async runMonidRest(spec, options) {
    const { bucketKey, ...submitted } = spec;
    assert.equal(options.historyDir, false);
    assert.equal(options.authorizedMaxCostUsd, submitted.maxCost);
    const transport = options.fetchImpl as (url: string, init: RequestInit) => Promise<Response>;
    const response = await transport('https://api.monid.ai/v1/run', { method: 'POST',
      headers: { authorization: 'Bearer fixture', 'idempotency-key': 'example-' + bucketKey },
      body: JSON.stringify(submitted) });
    const run = await response.json() as { runId: string; output: unknown; cost: { value: number } };
    return { ok: true, status: 'COMPLETED', output: run.output, runId: run.runId,
      totalCostUsd: run.cost.value, attempts: [{ unresolved: false, reused: false }] };
  },
};
function client(alter?: (key: string, data: any) => void, adapter = gateway) {
  const calls: { key: string; cap: number }[] = [];
  const config: IntakeClient = { apiKey: 'fixture', gateway: adapter, send: async (url, init) => {
    assert.equal(url, 'https://api.monid.ai/v1/run');
    assert.equal(init.redirect, 'error');
    const { provider, endpoint, input, maxCost } = JSON.parse(String(init.body));
    calls.push({ key: provider, cap: maxCost });
    const search = provider === 'litescrape', value = search ? 0.00015 : 0.0028;
    const first = input.body?.prompt === example.questions[0];
    if (search) assert.deepEqual(input.queryParams.gl, 'us');
    else assert.deepEqual(input.body.include, { searchQueries: true, shopping: false });
    const output = search ? { organic_results: [{ position: 1, link: other }, { position: 2, link: ours }] } :
      { result: { text: 'private example output', sources: [{ url: other, footnote: !first }, { url: ours, footnote: first }] } };
    const row = { provider, endpoint, status: 'COMPLETED', runId: String(calls.length).padStart(26, '0'),
      cost: { value, currency: 'USD' }, output };
    alter?.(provider, row);
    return Response.json(row);
  } };
  return { calls, config };
}

it('39 | local two-day intake pairs actual receipts, strips prompts and produces one scoped report', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const { calls, config } = client();
  const quote = await measureSearch(example, false, config);
  assert.deepEqual([quote.plan.max_collection_microusd, quote.pending.length, calls.length], [16600, 4, 0]);
  const first = await measureSearch(example, true, config);
  assert.deepEqual([first.settled_microusd, first.pending.length, first.receipts.length], [5900, 2, 4]);
  const history = first.prepared!.input.samples;
  await assert.rejects(measureSearch({ ...example, history }, true, config), /NO_MEASUREMENT_DUE/);
  t.mock.timers.setTime(now + 86_400_000);
  const second = await measureSearch({ ...example, history }, true, config);
  assert.deepEqual([second.prepared!.input.samples.length, second.pending.length, calls.length], [4, 0, 8]);
  assert.deepEqual(calls.map(c => c.cap), [0.00015, 0.004, 0.00015, 0.004, 0.00015, 0.004, 0.00015, 0.004]);
  const report = visibility.analyze(visibility.schema.parse(second.prepared!.input));
  assert.match(JSON.stringify(report), /guide\.example\/a/);
  assert.doesNotMatch(JSON.stringify(second), /private example|example control|fixture/);
  await assert.rejects(measureSearch({ ...example, history, country: 'UK' }, true, config), /INVALID_ROUND_HISTORY/);
  assert.equal(calls.length, 8);
});

it('39 | validates the whole budget and date before loading an account or dispatching any query', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const { config, calls } = client();
  for (const [change, problem] of [
    [{ authorized_public_queries: undefined }, /PUBLIC_QUERY_CONSENT_REQUIRED/],
    [{ budget_microusd: 16599 }, /OVER_BUDGET/],
    [{ quote: { ...example.quote, valid_until: '2026-06-02T23:59:59Z' } }, /NEED_HARD_CAP/],
    [{ questions: ['test', 'Test '] }, /DUPLICATE_OR_UNORDERED_PLAN/],
    [{ days: [days[1]] }, /NO_MEASUREMENT_DUE/],
    [{ questions: ['test'], history: [{ query_id: 'OTHER' }] }, /VALIDATION_ERROR/],
  ] as const) await assert.rejects(measureSearch({ ...example, ...change }, true, config), problem);
  assert.equal(calls.length, 0);
});

it('39 | four original collection days through page, fee and restore checks without another external call', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const plan = { ...example, days: [...days, '2026-06-04', '2026-06-05'],
    quote: { ...example.quote, valid_until: '2026-06-06T00:00:00Z' }, budget_microusd: 33200 };
  const collector = (recovery: number) => client((key, row) => {
    if (key === 'cloro' && Date.now() >= recovery) {
      row.output.result.sources = [{ url: ours, footnote: false }, { url: other, footnote: true }];
    }
  });
  async function wholePeriod(config: IntakeClient) {
    let history: unknown[] = [];
    for (const d of plan.days) {
      t.mock.timers.setTime(Date.parse(d + 'T09:00:00Z'));
      const intake = await measureSearch({ ...plan, history }, true, config);
      history = intake.prepared!.input.samples;
    }
    return history;
  }
  const late = collector(now + 3 * 86_400_000);
  const lateHistory = await wholePeriod(late.config);
  const { calls, config } = collector(Date.parse('2026-06-04T09:00:00Z'));
  const history = await wholePeriod(config);
  const decision_at = '2026-06-05T09:15:00Z', changed_at = '2026-06-03T08:30:00Z';
  const observed_at = '2026-06-05T09:05:00Z';
  t.mock.timers.setTime(Date.parse(decision_at));
  const page_response = { url: ours, final_url: ours, observed_at, status: 200, headers: { 'x-revision': 'v2' },
    body: '<link rel="canonical" href="' + ours + '"><article>private page</article>' };
  const quote = { quote_id: 'inv1', page: ours, revision: 'v2', nonrefundable_minor: 85000, currency: 'USD',
    issued_at: '2026-06-05T09:01:00Z', expires_at: '2026-06-05T10:15:00Z' };
  const publication_log = { page: ours, from: '2026-06-01T08:00:00Z', through: decision_at, complete: true,
    starting_revision: 'v1', deployments: [{ revision: 'v2', deployed_at: changed_at }] };
  const rollback = { page: ours, revision: 'v1', verified_at: observed_at, expires_at: '2026-06-05T09:46:00Z' };
  const commitment = { quote, publication_log, rollback, currency: 'USD', budget_minor: 85000, rollback_minutes: 30 };
  const review = { question_index: 0, control_index: 1, changed_at, decision_at, page_response, commitment };
  const evaluate = async (changes = {}, samples = history) => {
    const checked = await measureSearch({ ...plan, history: samples, review: { ...review, ...changes } }, false, config);
    assert.doesNotMatch(JSON.stringify(checked), /private page|example query|example control/);
    const report = visibility.analyze(visibility.schema.parse(checked.prepared!.input));
    return report.release_decision as { commit_minor: number; reason: string | null };
  };
  const incomplete = await evaluate({}, lateHistory);
  assert.deepEqual([incomplete.commit_minor, incomplete.reason], [0, 'RETEST_BOTH']);
  assert.equal(late.calls.length, 16);
  const pass = await evaluate();
  assert.equal(pass.commit_minor, 85000, String(pass.reason));
  const held = await evaluate({ commitment: { ...commitment, rollback: { ...rollback, expires_at: '2026-06-05T09:45:00Z' } } });
  assert.deepEqual([held.commit_minor, held.reason], [0, 'INSUFFICIENT_ROLLBACK_WINDOW']);
  assert.equal((await evaluate({ page_response: { ...page_response, body: '<meta name=robots content=noindex>' } })).commit_minor, 0);
  assert.equal(calls.length, 16);
});

it('39 | a broken or wrong rank stops before the answer. Cost and receipt conflicts never authorize a fallback', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const change: Array<[(key: string, r: any) => void, number, RegExp]> = [
    [(_, r) => { r.output.organic_results[1].position = 3; }, 1, /RANK_SCOPE_MISMATCH/],
    [(_, r) => { r.output.search_parameters = { gl: 'jp' }; }, 1, /RANK_SCOPE_MISMATCH/],
    [(_, r) => { r.output.truncated = true; }, 1, /VALIDATION_ERROR/],
    [(_, r) => { r.cost.value = 0.000151; }, 1, /RECONCILE/],
    [(_, r) => { r.cost = null; }, 1, /RECONCILE/],
    [(_, r) => { r.endpoint = '/other'; }, 1, /RECONCILE/],
    [(_, r) => { r.cost.currency = 'EUR'; }, 1, /RECONCILE/],
    [(_, r) => { r.runId = '1'.repeat(26); }, 2, /RECONCILE/],
    [(key, r) => { if (key === 'cloro') r.output.result.country = 'JP'; }, 2, /ANSWER_SCOPE_MISMATCH/],
    [(key, r) => { if (key === 'cloro') r.output.result.sources = []; }, 2, /UNCONFIRMED_SEARCH/],
  ];
  for (const [fn, n, reason] of change) {
    const { config, calls } = client(fn);
    await assert.rejects(measureSearch(example, true, config), reason);
    assert.equal(calls.length, n);
  }
});

it('39 | rejects off-scope first pages before buying an answer, without leaking an echoed query', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  for (const params of [{ tbm: 'nws' }, { tbs: 'qdr:d' }, { google_domain: 'google.ca' }, { start: '10' },
    { num: 5 }, { location: 'Austin' }, { udm: 2 }, { page_token: 'next' }, { safe: 'active' },
    { filter: 0 }, { uule: 'elsewhere' }, { as_sitesearch: 'other.example' }, { extra_filter: true }]) {
    const { config, calls } = client((_, row) => { row.output.search_parameters = params; });
    await assert.rejects(measureSearch(example, true, config), e => {
      assert.match(String(e), /RANK_SCOPE_MISMATCH/);
      assert.doesNotMatch(JSON.stringify(e), /private example/);
      return true;
    });
    assert.equal(calls.length, 1);
  }
  const { config, calls } = client((key, row) => {
    if (key === 'litescrape') row.output.search_parameters = { gl: 'us', hl: 'en', google_domain: 'google.com',
      engine: 'google', device: 'desktop', start: '0', num: '10' };
  });
  const result = await measureSearch(example, true, config);
  assert.equal(calls.length, 4);
  assert.equal(result.prepared!.input.samples.length, 2);
});

async function privatePeriod(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'ucl-visibility-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const period = { ...example, at_utc: '12:00' };
it('39 | one foreground period spans both UTC days and reuses its private, scoped receipts', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const dir = await privatePeriod(t), { config, calls } = client();
  const waits: number[] = [];
  const run = await measurePeriod(period, dir, { collect: true, client: config, waitUntil: async at => {
    waits.push(at);
    t.mock.timers.setTime(at);
  } });
  assert.deepEqual([run.settled_microusd, run.comparison_complete, run.receipts.length, calls.length], [11800, true, 8, 8]);
  assert.deepEqual(waits, [now + 86_400_000]);
  assert.deepEqual(await measurePeriod({ ...period, authorized_public_queries: undefined }, dir), run);
  assert.deepEqual(await measurePeriod(period, dir, { collect: true, client: config }), run);
  await assert.rejects(measurePeriod({ ...period, site_domain: 'other.example' }, dir), /DIFFERENT_PERIOD/);
  assert.equal(calls.length, 8);
  for (const name of await readdir(dir)) {
    assert.equal((await lstat(join(dir, name))).mode & 0o777, 0o600);
    assert.doesNotMatch(await readFile(join(dir, name), 'utf8'), /private example|example control|fixture|prompt|Bearer/);
  }
  const path = join(dir, days[0] + '.complete.json');
  const body = JSON.parse(await readFile(path, 'utf8'));
  body.data.receipts[1].cost_microusd = 5000;
  await writeFile(path, JSON.stringify(body));
  await assert.rejects(measurePeriod(period, dir), /PERIOD_RECEIPT_MISMATCH/);
});
it('39 | resumes before dispatch but never buys a missing past observation or retries a partial charge', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const dir = await privatePeriod(t), { config, calls } = client();
  const run = { collect: true, client: config, waitUntil: async () => { throw new Error('stopped locally'); } };
  await assert.rejects(measurePeriod({ ...period, budget_microusd: 16599 }, dir, run), /OVER_BUDGET/);
  await assert.rejects(measurePeriod({ ...period, authorized_public_queries: undefined }, dir, run), /CONSENT_REQUIRED/);
  assert.deepEqual(await readdir(dir), []);
  await assert.rejects(measurePeriod(period, dir, run), /stopped locally/);
  const partial = await measurePeriod(period, dir);
  assert.equal(partial.comparison_complete, false);
  assert.deepEqual([partial.pending.length, partial.receipts.length, calls.length], [2, 4, 4]);
  t.mock.timers.setTime(now + 86_400_000);
  const complete = await measurePeriod(period, dir, run);
  assert.deepEqual([complete.comparison_complete, complete.pending.length, calls.length], [true, 0, 8]);
  await assert.rejects(measurePeriod(period, await privatePeriod(t), run), /MISSED_PERIOD_WINDOW/);
  assert.equal(calls.length, 8);
  const wrong = client((_, row) => { row.cost = null; });
  const fresh = await privatePeriod(t), one = { ...period, days: [days[1]] };
  await assert.rejects(measurePeriod(one, fresh, { ...run, client: wrong.config }), /RECONCILE_BEFORE_RETRY/);
  await assert.rejects(measurePeriod(one, fresh, run), /RECONCILE_PERIOD_BEFORE_RETRY/);
  assert.deepEqual([wrong.calls.length, calls.length], [1, 8]);
});
it('39 | concurrent users share one purchase, refused files cannot cause a second purchase', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const dir = await privatePeriod(t), { config, calls } = client();
  const one = { ...period, days: [days[0]] };
  const results = await Promise.allSettled([1, 2].map(() => measurePeriod(one, dir, { collect: true, client: config })));
  assert.ok(results.some(r => r.status === 'fulfilled'));
  assert.equal(calls.length, 4);
  const second = await privatePeriod(t);
  await symlink(join(dir, 'plan.json'), join(second, 'plan.json'));
  await assert.rejects(measurePeriod(one, second, { collect: true, client: config }), /UNSAFE_PERIOD_FILE/);
  assert.equal(calls.length, 4);
});
it('39 | a prior day rank receipt cannot be reused to buy an answer on the following day', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const dir = await privatePeriod(t), { config, calls } = client((_, r) => {
    if (Date.now() > now) r.runId = '1'.padStart(26, '0');
  });
  await assert.rejects(measurePeriod(period, dir, {
    collect: true, client: config, waitUntil: async at => { t.mock.timers.setTime(at); },
  }), /RECONCILE_BEFORE_RETRY/);
  assert.equal(calls.length, 5);
});

it('39 | a changed or withdrawn model ID cannot create comparable days', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  let echo: object = { model: 'm1', country: 'US' };
  const { config, calls } = client((key, r) => { if (key === 'cloro') Object.assign(r.output.result, echo); });
  const first = await measureSearch(example, true, config);
  const history = first.prepared!.input.samples;
  t.mock.timers.setTime(now + 86_400_000);
  for (const next of [{ model: 'm2' }, {}, { model: 'm1', modelVersion: 'other' }]) {
    echo = next;
    await assert.rejects(measureSearch({ ...example, history }, true, config), /ANSWER_SCOPE_MISMATCH/);
  }
  echo = { model: 'm1', disableWebSearch: false, device: 'desktop' };
  const last = await measureSearch({ ...example, history }, true, config);
  assert.equal(calls.length, 14);
  assert.equal(last.prepared!.input.samples.length, 4);
  assert.match(last.plan.model, /^chatgpt-consumer-web\.[0-9a-f]{32}$/);
  assert.ok(last.prepared!.input.samples.every(r => r.model === last.plan.model));
  const reread = await measureSearch({ ...example, history: last.prepared!.input.samples }, false, config);
  assert.deepEqual(reread.prepared, last.prepared);
  const mismatch = history.map((r, i) => i ? r : { ...r, model: 'chatgpt-consumer-web' });
  await assert.rejects(measureSearch({ ...example, history: mismatch }, false, config), /INVALID_ROUND_HISTORY/);
});

it('39 | contradictory result and response scope is never ignored when search appears successful', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  for (const edit of [{ disableWebSearch: true }, { country: null }, { prompt: null }, { model: null },
    { city: 'Paris' }, { state: 'CA' }, { device: 'mobile' }, { language: 'ja' }, { region: 'JP' },
    { include: { shopping: true } }, { modelVersion: '' }, { webSearchEnabled: false }]) {
    for (const nested of [false, true]) {
      const { config, calls } = client((key, r) => {
        if (key === 'cloro') Object.assign(nested ? r.output.result : r.output, edit);
      });
      await assert.rejects(measureSearch(example, true, config), e => {
        assert.match(String(e), /ANSWER_SCOPE_MISMATCH/);
        assert.doesNotMatch(JSON.stringify(e), /private example|independent example/);
        return true;
      });
      assert.equal(calls.length, 2);
    }
  }
  const { config } = client((key, r) => {
    if (key === 'cloro') { r.output.result.model = 'm1'; r.output.model = 'm2'; }
  });
  await assert.rejects(measureSearch(example, true, config), /ANSWER_SCOPE_MISMATCH/);
});
