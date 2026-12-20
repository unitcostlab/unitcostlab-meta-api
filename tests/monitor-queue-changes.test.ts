import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { it, type TestContext } from 'node:test';
import { CreditLedger } from '../src/core/credits.js';
import { jobSchema, productBySlug, snapshot } from '../src/monitors/contracts.js';
import { reportChanges } from '../src/monitors/insights.js';
import { monitors } from '../src/monitors/registry.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore, type Delivery } from '../src/monitors/store.js';

process.env.LOG_SILENT = '1';
process.env.MONITOR_WEBHOOKS_JSON = '';
const hour = 3_600_000;
const churn = productBySlug(monitors, 'saas-churn-trigger-digest');
const report = { case_id: 'r1', status: 'switched', from: 'a', to: 'b', source: 'reddit', triggers: ['export'] };
const sample = { observed_at: '2026-05-01T00:00:00Z', reports: [report] };
const spec = {
  product: churn.slug, input: { products: ['a', 'b'], samples: [sample] },
  interval_hours: 1, max_credits: 2 * churn.credits, retention_days: 3,
};

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ucl-changes-'));
  const file = join(dir, 'test.sqlite');
  let ledger = new CreditLedger(file);
  const { keyHash: owner } = ledger.createAccount({ label: 'owner', initialCredits: 100 });
  const { keyHash: other } = ledger.createAccount({ label: 'other', initialCredits: 100 });
  const now = Date.now();
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    ledger.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return {
    owner, other, now, db, store: ledger.getMonitorStore(MonitorStore),
    reopen() {
      ledger.close();
      ledger = new CreditLedger(file);
      return ledger.getMonitorStore(MonitorStore);
    },
  };
}

it('changes_only preserves budget, persists the baseline and reveals deltas only after both claims', async t => {
  const { store, reopen, owner, other, now, db } = fixture(t);
  const { job_id: id } = store.create(owner, churn, jobSchema.parse({ ...spec, report_mode: 'changes_only' }), now);
  assert.equal((await runDue(store, now)).reported, 1);
  const first = store.status(owner, id, now);
  assert.equal(first.reports[0]?.change, 'BASELINE');
  assert.equal(first.budget_slots_left, 1);
  assert.equal(first.outstanding_credits, churn.credits);
  assert.equal(store.append(owner, id, [sample], monitors, now).added, 0);
  store.append(owner, id, [{ ...sample, observed_at: '2026-05-02T00:00:00Z' }], monitors, now);
  assert.equal((await runDue(store, now + hour)).unchanged, 1);
  const unchanged = store.status(owner, id, now + hour);
  assert.equal(unchanged.last_outcome, 'NO_CHANGE');
  assert.equal(unchanged.budget_slots_left, 1);
  assert.equal(unchanged.latest_version, 1);
  assert.equal(unchanged.pending_samples, 0);
  assert.equal(unchanged.spent_credits, 0);
  assert.equal(unchanged.last_run_complete, true);
  const second = reopen();
  assert.equal(second.status(owner, id, now + hour).report_mode, 'changes_only');
  second.append(owner, id, [{
    observed_at: '2026-05-03T00:00:00Z', reports: [{ ...report, case_id: 'r2' }],
  }], monitors, now + hour);
  assert.equal((await runDue(second, now + 2 * hour)).reported, 1);
  const reopened = reopen();
  const state = reopened.status(owner, id, now + 2 * hour);
  assert.equal(state.state, 'PAUSED_BUDGET_CAP');
  assert.equal(state.budget_slots_left, 0);
  assert.equal(state.outstanding_credits, 2 * churn.credits);
  assert.deepEqual(state.reports.map(r => r.change), ['CHANGED', 'BASELINE']);
  assert.ok(!JSON.stringify(state).includes('reported_switches'));
  assert.throws(() => reopened.status(other, id), /JOB_NOT_FOUND/);
  assert.throws(() => reopened.claim(other, id, 2, Response.json), /REPORT_NOT_FOUND/);
  const claim = (version: number) => reopened.claim(owner, id, version, Response.json, now + 2 * hour).json() as Promise<Delivery>;
  const latest = await claim(2);
  assert.equal(latest.credits_charged, churn.credits);
  assert.deepEqual(latest.change, { kind: 'CHANGED', previous_version: 1, comparison: null });
  assert.equal((await claim(1)).change?.kind, 'BASELINE');
  const both = await claim(2);
  assert.equal(both.credits_charged, 0);
  assert.equal(both.change?.comparison?.numeric_deltas.reported_switches, 1);
  assert.ok(!both.change?.comparison?.changed_fields.includes('repeat_reports'));
  const done = reopened.status(owner, id, now + 2 * hour);
  assert.equal(done.outstanding_credits, 0);
  assert.equal(done.reports[0]?.claim_credits, 0);
  reopened.remove(owner, id, now + 2 * hour);
  for (const table of ['monitor_preferences', 'monitor_report_changes']) {
    assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get()?.n, 0);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM credit_events').get()?.n, 2);
});

it('keeps coverage transitions even if identical findings accompany a partial upload or a missed interval', async t => {
  const { store, owner, now } = fixture(t);
  const product = productBySlug(monitors, 'sec-rumor-earnings-clock');
  const input = { ciks: ['1234'], time_zone: 'UTC', samples: [{ observed_at: '2026-05-01T00:00:00Z' }] };
  const { job_id: id } = store.create(owner, product, {
    ...spec, input, product: product.slug, report_mode: 'changes_only', max_credits: product.credits * 6,
  }, now);
  await runDue(store, now);
  for (const [index, complete] of [false, false, true, null, true].entries()) {
    const time = now + (index + 1) * hour;
    if (complete !== null) store.append(owner, id, [{
      observed_at: new Date(Date.parse(input.samples[0]!.observed_at) + (index + 1) * hour).toISOString(),
      coverage_complete: complete,
    }], monitors, time);
    await runDue(store, time);
    const status = store.status(owner, id, time);
    assert.equal(status.coverage_complete, false);
    assert.equal(status.last_run_complete, !!complete);
    assert.equal(status.coverage_gap, !complete);
    assert.equal(status.last_outcome, ['REPORTED', 'NO_CHANGE', 'REPORTED', 'NO_NEW_SAMPLES', 'REPORTED'][index]);
  }
  assert.deepEqual(store.status(owner, id, now + 5 * hour).reports.map(r => r.change),
    ['COVERAGE_RESTORED', 'COVERAGE_RESTORED', 'COVERAGE_GAP', 'BASELINE']);
  store.setPaused(owner, id, true, now + 5 * hour);
  assert.equal((await runDue(store, now + 6 * hour)).empty, 0);
  assert.equal((await runDue(store, now + 72 * hour)).expired, 1);
});

it('keeps all_updates for prior jobs and rejects unsupported modes', async t => {
  const { store, owner, now } = fixture(t);
  assert.equal(jobSchema.safeParse({ ...spec, report_mode: 'silent' }).success, false);
  const job = store.create(owner, churn, spec, now);
  assert.equal(job.report_mode, 'all_updates');
  await runDue(store, now);
  store.append(owner, job.job_id, [{ ...sample, observed_at: '2026-05-02T00:00:00Z' }], monitors, now);
  assert.equal((await runDue(store, now + hour)).reported, 1);
  const state = store.status(owner, job.job_id, now + hour);
  assert.deepEqual(state.reports.map(r => r.change), ['UNCHANGED', 'BASELINE']);
});

it('does not trust a board completion flag with missing or replayed Greenhouse pages', async t => {
  const { store, owner, now } = fixture(t);
  const product = productBySlug(monitors, 'funded-hiring-velocity-monitor');
  const base = product.scenarios.find(s => s.id === 'B010')!.input;
  const row = (base.samples as Record<string, unknown>[]).find(r => !!r.board)!;
  const job = { id: 1, internal_job_id: 2 };
  for (const jobs of [[job], [job, job]]) {
    const input = { ...base, samples: [{ ...row, complete: true, board: {
      provider: 'greenhouse', board_id: 'field', total: 2, jobs,
    } }] };
    assert.equal(snapshot(product, input).complete, false);
    const { job_id: id } = store.create(owner, product, { ...spec, input, product: product.slug }, now);
    await runDue(store, now);
    assert.equal(store.status(owner, id, now).last_run_complete, false);
  }
});

it('distinguishes same-day repeats from changed citation rates, independent days and newly sponsored windows', () => {
  for (const id of ['B001', 'B073', 'B091']) {
    const product = monitors.find(m => m.scenarios.some(s => s.id === id))!;
    const input = product.scenarios.find(s => s.id === id)!.input;
    const samples = input.samples as Record<string, unknown>[];
    const last = samples.at(-1)!;
    const at = Date.parse(String(last.observed_at));
    const analyze = (add: unknown[] = []) => JSON.stringify(product.analyze(product.schema.parse({
      ...input, samples: [...samples, ...add],
    })));
    const baseline = analyze();
    const repeat = { ...last, observed_at: new Date(at + 60_000).toISOString() };
    assert.deepEqual(reportChanges(baseline, analyze([repeat])).changed_fields, [], id);
    const tomorrow = { ...last, observed_at: new Date(at + 24 * hour).toISOString() };
    assert.ok(reportChanges(baseline, analyze([tomorrow])).changed_fields.length, id);
    if (id === 'B001') {
      const change = reportChanges(baseline, analyze([{ ...repeat, visible_citations: [] }]));
      assert.ok(change.changed_fields.includes('groups'));
    }
  }
});

it('limits field detail while keeping business dates and bounded numeric deltas', () => {
  const fields = Object.fromEntries(Array.from({ length: 15 }, (_, i) => ['value' + i, i]));
  const diff = reportChanges(JSON.stringify({ accepted_at: '2026-01-01', net: 0.3, list: [1, 2] }),
    JSON.stringify({ accepted_at: '2026-01-02', net: 0.4, list: [2, 1], ...fields }));
  assert.equal(diff.changed_fields.length, 12);
  assert.deepEqual(diff.changed_fields.slice(0, 3), ['accepted_at', 'list', 'net']);
  assert.equal(diff.omitted_fields, 6);
  assert.deepEqual(diff.numeric_deltas, { net: 0.1 });
});
