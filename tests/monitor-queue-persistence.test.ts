import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { it, type TestContext } from 'node:test';
import { promisify } from 'node:util';
import { CreditLedger } from '../src/core/credits.js';
import { limits, productBySlug } from '../src/monitors/contracts.js';
import { monitors } from '../src/monitors/registry.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';
import type { MonitorWebhookEvent } from '../src/monitors/webhook.js';

process.env.LOG_SILENT = '1';
process.env.MONITOR_WEBHOOKS_JSON = '';
const hour = 3_600_000;
const churn = productBySlug(monitors, 'saas-churn-trigger-digest');
const sample = { observed_at: '2026-05-01T00:00:00Z', reports: [] };
const next = { ...sample, observed_at: '2026-05-02T00:00:00Z' };
const spec = {
  product: churn.slug, input: { products: ['one', 'two'], samples: [sample] },
  interval_hours: 1, retention_days: 3, max_credits: 100,
};

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ucl-monitor-'));
  const file = join(dir, 'test.sqlite');
  const ledger = new CreditLedger(file);
  const store = ledger.getMonitorStore(MonitorStore);
  const { keyHash, rawKey } = ledger.createAccount({ label: 'test', initialCredits: 100 });
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    if (!store.isClosed) ledger.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { dir, file, ledger, store, db, keyHash, rawKey };
}

it('B067/B008/B036 ignore timestamp and repeat-only changes in notifications, but detect new evidence', async t => {
  const { store, keyHash } = fixture(t);
  const events: MonitorWebhookEvent[] = [];
  t.mock.method(store.webhook, 'enqueue', (ev: MonitorWebhookEvent) => { events.push(ev); return false; });
  const now = Date.now();
  for (const id of ['B067', 'B008', 'B036']) {
    const product = monitors.find(p => p.scenarios.some(s => s.id === id))!;
    const input = product.scenarios.find(s => s.id === id)!.input;
    const job = store.create(keyHash, product, { ...spec, product: product.slug, input }, now);
    await runDue(store, now);
    const last = (input.samples as Record<string, unknown>[]).at(-1)!;
    store.append(keyHash, job.job_id, [{ ...last, observed_at: '2026-12-19T08:00:00Z' }], monitors, now);
    await runDue(store, now + hour);
    assert.deepEqual(events.splice(0).map(e => e.materialChange), [true, false], id);
    if (id === 'B067') {
      const report = (last.news as Record<string, unknown>[])[0]!;
      store.append(keyHash, job.job_id, [{
        observed_at: '2026-12-20T08:00:00Z', news: [{ ...report, origin_id: 'new', article_id: 'new' }],
      }], monitors, now + hour);
      await runDue(store, now + 2 * hour);
      assert.deepEqual(events.splice(0).map(e => e.materialChange), [true]);
    }
    store.remove(keyHash, job.job_id, now + 2 * hour);
  }
});

it('recovers leases, rejects stale writers after pause, and purges even paused and expired records', async t => {
  const { db, store, keyHash } = fixture(t);
  const now = Date.now();
  const job = store.create(keyHash, churn, spec, now);
  const first = store.takeDue(now)!;
  assert.ok(first);
  assert.equal(store.takeDue(now + 29_999), undefined);
  const retry = store.takeDue(now + 30_000)!;
  assert.ok(retry && retry.lease !== first.lease);
  const result = await store.analyzer.analyze(first.product, first.input_json);
  assert.equal(store.finishRun(first, result, now + 30_001), false);
  store.setPaused(keyHash, job.job_id, true, now + 30_002);
  assert.equal(store.finishRun(retry, result, now + 30_003), false);
  store.setPaused(keyHash, job.job_id, false, now + 40_000);
  assert.equal((await runDue(store, now + hour * 50)).reported, 1);
  const status = store.status(keyHash, job.job_id, now + hour * 50);
  assert.equal(status.next_run_at, new Date(now + hour * 51).toISOString());
  assert.equal(status.latest_version, 1);
  store.setPaused(keyHash, job.job_id, true, now + hour * 51);
  const expiry = now + hour * 72;
  assert.deepEqual(store.list(keyHash, expiry), []);
  assert.throws(() => store.claim(keyHash, job.job_id, 1, Response.json, expiry), /REPORT_NOT_FOUND/);
  assert.equal((await runDue(store, expiry)).expired, 1);
  for (const table of ['monitor_jobs', 'monitor_snapshots', 'monitor_reports', 'monitor_runs', 'monitor_webhook_outbox']) {
    assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get()!.n, 0, table);
  }
});

it('restores persisted plans and serializes independent Node processes competing to run and claim them', async t => {
  const { ledger, store, db, file, keyHash, rawKey } = fixture(t);
  const now = Date.now();
  const job = store.create(keyHash, churn, spec, now);
  assert.equal((await runDue(store, now)).reported, 1);
  store.append(keyHash, job.job_id, [next], monitors, now);
  ledger.close();
  const code = `
    import { CreditLedger } from './src/core/credits.ts';
    import { MonitorStore } from './src/monitors/store.ts';
    import { runDue } from './src/monitors/scheduler.ts';
    const [file, hash, id, timestamp] = process.argv.slice(1);
    const ledger = new CreditLedger(file);
    try {
      const store = ledger.getMonitorStore(MonitorStore);
      const tick = await runDue(store, Number(timestamp));
      const res = store.claim(hash, id, 1, data => Response.json(data), Number(timestamp));
      console.log(JSON.stringify([tick.reported, (await res.json()).credits_charged]));
    } finally { ledger.close(); }
  `;
  const run = async () => {
    const args = ['--import', 'tsx', '--input-type=module', '-e', code, file, keyHash, job.job_id, String(now + hour * 25)];
    const { stdout } = await promisify(execFile)(process.execPath, args, { timeout: 20_000 });
    return JSON.parse(stdout) as [number, number];
  };
  const [a, b] = await Promise.all([run(), run()]);
  assert.equal(a[0] + b[0], 1);
  assert.equal(a[1] + b[1], churn.credits);
  const owner = db.prepare('SELECT key_hash, latest_version, run_count, spent_credits FROM monitor_jobs').get()!;
  assert.deepEqual({ ...owner }, { key_hash: keyHash, latest_version: 2, run_count: 2, spent_credits: churn.credits });
  const events = db.prepare('SELECT event_id, delta_credits FROM credit_events').all();
  assert.equal(events.length, 1);
  assert.equal(events[0]!.delta_credits, -churn.credits);
  for (const table of ['monitor_jobs', 'monitor_snapshots', 'monitor_reports', 'monitor_runs', 'credit_events']) {
    assert.equal(JSON.stringify(db.prepare('SELECT * FROM ' + table + ' LIMIT 4').all()).includes(rawKey), false);
  }
});

it('rolls back failed response building and failed claim writes, and recovers without duplicate debits', async t => {
  const { ledger, store, db, keyHash, rawKey } = fixture(t);
  const job = store.create(keyHash, churn, spec);
  const consumed = () => ledger.getAccountSummaryByRawKey(rawKey)!.totalConsumed;
  const broken = () => new Response('error', { status: 503 });
  await assert.rejects(store.preview(keyHash, churn, spec.input, 'preview', broken), /DELIVERY_FAILED/);
  assert.equal((await runDue(store)).reported, 1);
  assert.throws(() => store.claim(keyHash, job.job_id, 1, broken), /DELIVERY_FAILED/);
  db.exec(`CREATE TRIGGER fail_claim BEFORE UPDATE OF claimed_at ON monitor_reports
    BEGIN SELECT RAISE(ABORT, 'mock write failure'); END;`);
  assert.throws(() => store.claim(keyHash, job.job_id, 1, Response.json), /mock write failure/);
  db.exec('DROP TRIGGER fail_claim');
  assert.equal(consumed(), 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM credit_events').get()!.n, 0);
  assert.equal(store.status(keyHash, job.job_id).reports[0]?.claimed, false);
  assert.equal(store.claim(keyHash, job.job_id, 1, Response.json).status, 200);
  assert.equal((await store.preview(keyHash, churn, spec.input, 'preview', Response.json)).status, 200);
  assert.equal(consumed(), 2 * churn.credits);
  // Even an identical client-selected retry string on the legacy API is independent.
  assert.equal(ledger.debitCreditsByRawKey(rawKey, 1, 'test', 'api_debit',
    'monitor_preview:' + churn.slug + ':preview').ok, true);
  assert.equal(ledger.debitCreditsByRawKey(rawKey, 1, 'test2', 'api_debit',
    'monitor_preview:' + churn.slug + ':preview').reason, 'DUPLICATE_IDEMPOTENCY_KEY');
});

it('fails closed on a worker error, then retries the still-pending samples at the next slot', async t => {
  const { store, keyHash, db } = fixture(t);
  const now = Date.now();
  const job = store.create(keyHash, churn, spec, now);
  const failure = t.mock.method(store.analyzer, 'analyze', async () => { throw new Error('private'); });
  assert.equal((await runDue(store, now)).failed, 1);
  const failed = store.status(keyHash, job.job_id, now);
  assert.equal(failed.last_outcome, 'FAILED');
  assert.equal(failed.coverage_gap, true);
  assert.equal(failed.pending_samples, 1);
  assert.equal(failed.reports.length, 0);
  assert.equal(failed.spent_credits, 0);
  failure.mock.restore();
  assert.equal((await runDue(store, now + hour)).reported, 1);
  assert.equal((await runDue(store, now + 2 * hour)).empty, 1);
  const runs = db.prepare('SELECT outcome,upstream_cost_usd,pages_fetched FROM monitor_runs ORDER BY scheduled_at').all();
  assert.deepEqual(runs.map(r => r.outcome), ['FAILED', 'REPORTED', 'NO_NEW_SAMPLES']);
  assert.ok(runs.every(r => r.upstream_cost_usd === 0 && r.pages_fetched === 0));
  store.remove(keyHash, job.job_id);
  assert.equal(db.prepare('SELECT count(*) AS n FROM monitor_runs').get()!.n, 0);
});

it('keeps gap metadata, bounds aggregate input bytes and leaves the previous snapshot intact after refusal', async t => {
  const { store, keyHash, db } = fixture(t);
  const product = productBySlug(monitors, 'funded-hiring-velocity-monitor');
  const input = product.scenarios[0]!.input;
  const job = store.create(keyHash, product, { ...spec, product: product.slug, input });
  assert.equal(job.coverage_complete, false);
  assert.equal(job.coverage_gap, true);
  assert.equal(job.truncated_by_budget, false);
  assert.equal((await runDue(store)).reported, 1);
  assert.equal(store.status(keyHash, job.job_id).reports[0]?.coverage_complete, false);
  assert.equal(db.prepare('SELECT coverage_complete FROM monitor_runs').get()!.coverage_complete, 0);
  const large = {
    ...(input.samples as Record<string, unknown>[])[0]!, observed_at: '2026-12-09T00:00:00Z',
    job_ids: Array.from({ length: 500 }, (_, i) => String(i).padStart(86, 'a')),
  };
  assert.ok(Buffer.byteLength(JSON.stringify(large)) < limits.max_body_bytes);
  store.append(keyHash, job.job_id, [large], monitors);
  assert.throws(() => store.append(keyHash, job.job_id, [
    { ...large, observed_at: '2026-12-10T00:00:00Z' },
  ], monitors), /SNAPSHOT_TOO_LARGE/);
  assert.equal(store.status(keyHash, job.job_id).sample_count, job.sample_count + 1);
});
