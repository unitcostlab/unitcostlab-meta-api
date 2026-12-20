import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { it, type TestContext } from 'node:test';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';
import { createMonitorWebhook, type MonitorWebhookOptions } from '../src/monitors/webhook.js';
import { verifyMonitorWebhook } from '../src/monitors/webhook-verify.js';

const start = Date.parse('2026-12-20T00:00:00Z');
const keyA = 'a'.repeat(64);
const keyB = 'b'.repeat(64);
const event = { keyHash: keyA, jobId: 'job-A', version: 1, materialChange: true };
const url = 'https://receiver.example/monitor';
const target = { url, allowlist: [url], secret: 'local-test-secret-A' };
const accounts = { [keyA]: target, [keyB]: { ...target, secret: 'local-test-secret-B' } };
type Transport = NonNullable<MonitorWebhookOptions['fetchImpl']>;

function fixture(t: TestContext, path = ':memory:') {
  const db = new DatabaseSync(path);
  const store = new MonitorStore(db, () => assert.fail('notifications must never debit credits'));
  t.after(() => { store.close(); if (db.isOpen) db.close(); });
  const job = db.prepare(`INSERT INTO monitor_jobs(job_id,key_hash,product,created_at,expires_at,
    interval_hours,next_run_at,credits_per_report,max_credits) VALUES (?,?,'test',?,?,1,?,1,10)`);
  job.run('job-A', keyA, start, start + 3_600_000, start);
  job.run('job-B', keyB, start, start + 3_600_000, start);
  const report = db.prepare(`INSERT INTO monitor_reports(job_id,version,created_at,as_of,sample_count,
    coverage_complete,elapsed_ms,result_json) VALUES (?,?,0,0,1,?,1,'PRIVATE-REPORT')`);
  report.run('job-A', 1, 1);
  report.run('job-A', 2, 0);
  report.run('job-B', 1, 1);
  const sent: Parameters<Transport>[] = [];
  const hosts: string[] = [];
  const clock = { time: start };
  const create = (overrides: Partial<MonitorWebhookOptions> = {}) => createMonitorWebhook({
    db, accounts, now: () => clock.time,
    lookupFn: async host => { hosts.push(host); return [{ address: '93.184.216.34' }]; },
    fetchImpl: async (...args) => { sent.push(args); return new Response(null, { status: 204 }); },
    ...overrides,
  });
  return { db, store, create, sent, hosts, clock };
}

it('defaults to off and requires the exact HTTPS URL and secret for the owning account', async t => {
  const { create, hosts, sent } = fixture(t);
  const previous = process.env.MONITOR_WEBHOOKS_JSON;
  t.after(() => {
    if (previous === undefined) delete process.env.MONITOR_WEBHOOKS_JSON;
    else process.env.MONITOR_WEBHOOKS_JSON = previous;
  });
  delete process.env.MONITOR_WEBHOOKS_JSON;
  assert.equal(create({ accounts: undefined }).enqueue(event), false);
  process.env.MONITOR_WEBHOOKS_JSON = '{';
  assert.equal(create({ accounts: undefined }).enqueue(event), false);
  for (const config of [
    {}, { [keyB]: target }, { [keyA]: { ...target, secret: ' ' } },
    { [keyA]: { ...target, allowlist: [] } }, { [keyA]: { ...target, url: url + '/other' } },
    ...['http://receiver.example', 'https://receiver.example:8000', 'https://user@receiver.example',
      'https://127.0.0.1', 'https://localhost', 'https://service.internal', 'https://[::1]']
      .map(value => ({ [keyA]: { ...target, url: value, allowlist: [value] } })),
  ]) {
    const hook = create({ accounts: config });
    assert.equal(hook.enqueue(event), false);
    await hook.drain();
  }
  assert.deepEqual(hosts, []);
  assert.deepEqual(sent, []);
  process.env.MONITOR_WEBHOOKS_JSON = JSON.stringify(accounts);
  assert.equal(create({ accounts: undefined }).enqueue(event), true);
});

it('commits with the report, filters unchanged runs and signs only allowlisted metadata per account', async t => {
  const { db, create, sent } = fixture(t);
  const hook = create();
  db.exec('BEGIN');
  assert.equal(hook.enqueue(event), true);
  db.exec('ROLLBACK');
  assert.equal(hook.enqueue({ ...event, materialChange: false }), false);
  assert.equal(hook.enqueue({ ...event, keyHash: keyB }), false);
  assert.equal(hook.enqueue({ ...event, version: 3 }), false);
  const extra = { ...event, input: 'PRIVATE-INPUT', result: 'PRIVATE-RESULT' };
  assert.equal(hook.enqueue(extra), true);
  assert.equal(hook.enqueue(event), false);
  assert.equal(hook.enqueue({ ...event, version: 2, materialChange: false }), true);
  assert.equal(hook.enqueue({ ...event, keyHash: keyB, jobId: 'job-B' }), true);
  assert.equal(sent.length, 0);
  const [first, second] = await Promise.all([hook.drain(), create().drain()]);
  assert.equal(first.delivered + second.delivered, 3);
  assert.equal(sent.length, 3);
  const ids = new Set<string>();
  const reports = new Set(['job-A:1', 'job-A:2', 'job-B:1']);
  for (const [endpoint, init] of sent) {
    assert.equal(endpoint, url);
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'manual');
    assert.ok(init.dispatcher && init.signal);
    const body = String(init.body);
    const { job_id, version } = JSON.parse(body);
    assert.ok(reports.delete(`${job_id}:${version}`));
    assert.deepEqual(JSON.parse(body), { job_id, version, event: version === 2 ? 'COVERAGE_GAP' : 'REPORT_READY' });
    const headers = new Headers(init.headers as Record<string, string>);
    const id = headers.get('Idempotency-Key')!;
    ids.add(id);
    assert.match(id, /^[a-f0-9]{64}$/);
    const timestamp = headers.get('X-UnitCostLab-Timestamp');
    assert.equal(timestamp, String(start / 1000));
    const { secret } = accounts[job_id === 'job-A' ? keyA : keyB]!;
    const expected = createHmac('sha256', secret).update(`${timestamp}.${id}.${body}`).digest('hex');
    assert.equal(headers.get('X-UnitCostLab-Signature'), 'sha256=' + expected);
    const wire = JSON.stringify([body, init.headers]);
    for (const forbidden of ['PRIVATE', secret, keyA, keyB]) assert.ok(!wire.includes(forbidden));
  }
  assert.equal(ids.size, 3);
  assert.equal(create().enqueue(event), false);
});

it('publishes through finishRun and drains via runDue without billing or disclosing report content', async t => {
  const { db, store, create, sent } = fixture(t);
  Object.assign(store.webhook, create());
  t.mock.method(store.analyzer, 'analyze', async () => ({ resultJson: '"PRIVATE-ANALYSIS"', elapsedMs: 2 }));
  db.exec(`
    DELETE FROM monitor_jobs WHERE job_id='job-B';
    DELETE FROM monitor_reports;
    INSERT INTO monitor_snapshots(job_id,input_json,sample_count,first_at,last_at,coverage_complete)
      VALUES ('job-A','PRIVATE-INPUT',1,0,0,1);
  `);
  assert.equal((await runDue(store, start)).reported, 1);
  assert.equal(sent.length, 1);
  assert.deepEqual(JSON.parse(String(sent[0]![1].body)), { event: 'REPORT_READY', job_id: 'job-A', version: 1 });
  assert.equal(db.prepare('SELECT claimed_at FROM monitor_reports').get()!.claimed_at, null);
});

it('delivers just one signed receipt for each real monitor scenario across two accounts', async t => {
  const { monitors } = await import('../src/monitors/registry.js');
  const { db, store, create, sent } = fixture(t);
  db.exec('DELETE FROM monitor_jobs');
  Object.assign(store.webhook, create());
  const jobs = new Map<string, string>();
  for (const product of monitors) {
    for (const { input } of product.scenarios) {
      const owner = jobs.size % 2 === 0 ? keyA : keyB;
      const job = store.create(owner, product, {
        product: product.slug, input, interval_hours: 1, retention_days: 1, max_credits: product.credits,
      }, start);
      jobs.set(job.job_id, accounts[owner]!.secret);
    }
  }
  assert.ok(jobs.size >= 11);
  const ticks = Math.ceil(jobs.size / 8);
  for (let i = 0; i <= ticks; i++) assert.equal((await runDue(store, start)).failed, 0);
  assert.equal(sent.length, jobs.size);
  for (const [, init] of sent) {
    const headers = new Headers(init.headers as Record<string, string>);
    const body = String(init.body);
    const { job_id } = JSON.parse(body);
    const secret = jobs.get(job_id);
    assert.ok(secret);
    const verified = verifyMonitorWebhook(headers, body, secret, start);
    assert.equal(verified?.version, 1);
    assert.equal(verified.job_id, job_id);
    jobs.delete(job_id);
  }
  assert.equal(jobs.size, 0);
  assert.equal(db.prepare('SELECT 1 FROM monitor_reports WHERE claimed_at IS NOT NULL').get(), undefined);
});

it('distinguishes an unchanged observation from a missed upload in changes_only mode', async t => {
  const { monitors } = await import('../src/monitors/registry.js');
  const { db, store, create, sent, clock } = fixture(t);
  db.exec('DELETE FROM monitor_jobs');
  Object.assign(store.webhook, create());
  const product = monitors.find(p => p.slug === 'saas-churn-trigger-digest')!;
  const sample = () => ({ observed_at: new Date(clock.time).toISOString(), reports: [] });
  const job = store.create(keyA, product, {
    product: product.slug, input: { products: ['one', 'two'], samples: [sample()] },
    interval_hours: 1, retention_days: 1, max_credits: product.credits * 3, report_mode: 'changes_only',
  }, start);
  assert.equal((await runDue(store, clock.time)).reported, 1);
  clock.time += 3_600_000;
  store.append(keyA, job.job_id, [sample()], monitors, clock.time);
  assert.equal((await runDue(store, clock.time)).unchanged, 1);
  assert.equal(sent.length, 1);
  clock.time += 3_600_000;
  assert.equal((await runDue(store, clock.time)).empty, 1);
  clock.time += 3_600_000;
  store.append(keyA, job.job_id, [sample()], monitors, clock.time);
  assert.equal((await runDue(store, clock.time)).reported, 1);
  assert.deepEqual(sent.map(([, init]) => JSON.parse(String(init.body))), [
    { event: 'REPORT_READY', job_id: job.job_id, version: 1 },
    { event: 'COVERAGE_GAP', job_id: job.job_id, version: null },
    { event: 'REPORT_READY', job_id: job.job_id, version: 2 },
  ]);
});

it('verifies raw bytes, freshness and account, and deduplicates a retry after the receiver lost its ack', async t => {
  const { db, create, sent, clock } = fixture(t);
  db.exec('CREATE TEMP TABLE receiver_actions(id TEXT PRIMARY KEY)');
  const apply = db.prepare('INSERT INTO receiver_actions VALUES (?) ON CONFLICT(id) DO NOTHING');
  const hook = create({ fetchImpl: async (...args) => {
    sent.push(args);
    const init = args[1];
    const verified = verifyMonitorWebhook(new Headers(init.headers as Record<string, string>),
      Buffer.from(String(init.body)), target.secret, clock.time);
    if (!verified) return new Response(null, { status: 401 });
    apply.run(verified.idempotencyKey);
    if (sent.length === 1) throw new Error('connection lost after commit');
    return new Response(null, { status: 204 });
  } });
  hook.enqueue(event);
  assert.equal((await hook.drain()).retried, 1);
  clock.time += 60_000;
  assert.equal((await hook.drain()).delivered, 1);
  assert.equal(sent.length, 2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM receiver_actions').get()!.n, 1);
  const first = sent[0]![1];
  const headers = new Headers(first.headers as Record<string, string>);
  const raw = String(first.body);
  assert.equal(verifyMonitorWebhook(headers, raw + ' ', target.secret, start), null);
  assert.equal(verifyMonitorWebhook(headers, raw, 'other-secret', start), null);
  assert.equal(verifyMonitorWebhook(headers, raw, target.secret, start + 301_000), null);
  assert.equal(verifyMonitorWebhook(headers, raw, target.secret, start - 301_000), null);
  headers.set('Idempotency-Key', 'c'.repeat(64));
  assert.equal(verifyMonitorWebhook(headers, raw, target.secret, start), null);
});

it('alerts once per missed interval sequence and announces recovery even for an unchanged finding', async t => {
  const { db, store, create, sent, clock } = fixture(t);
  const hour = 3_600_000;
  Object.assign(store.webhook, create());
  let fails = true;
  t.mock.method(store.analyzer, 'analyze', async () => {
    if (fails) throw new Error('PRIVATE-ANALYSIS-ERROR');
    return { resultJson: '"PRIVATE-ANALYSIS"', elapsedMs: 2, materialChange: false };
  });
  db.exec(`
    DELETE FROM monitor_jobs WHERE job_id='job-B';
    DELETE FROM monitor_reports;
    UPDATE monitor_jobs SET expires_at=expires_at+86400000;
    INSERT INTO monitor_snapshots(job_id,input_json,sample_count,first_at,last_at,coverage_complete)
      VALUES ('job-A','PRIVATE-INPUT',1,0,0,1);
  `);
  async function tick(h: number) {
    clock.time = start + h * hour;
    return runDue(store, clock.time);
  }
  assert.equal((await tick(0)).failed, 1);
  assert.equal((await tick(1)).failed, 1);
  assert.equal(db.prepare('SELECT 1 FROM monitor_reports').get(), undefined);
  assert.equal(sent.length, 1);
  const gap = sent[0]![1];
  const verified = verifyMonitorWebhook(new Headers(gap.headers as Record<string, string>),
    String(gap.body), target.secret, start);
  assert.equal(verified?.version, null);
  fails = false;
  assert.equal((await tick(2)).reported, 1);
  assert.equal((await tick(3)).empty, 1);
  assert.equal((await tick(4)).empty, 1);
  db.exec('UPDATE monitor_snapshots SET sample_count=2');
  assert.equal((await tick(5)).reported, 1);
  db.exec('UPDATE monitor_snapshots SET sample_count=3, coverage_complete=0');
  await tick(6);
  db.exec('UPDATE monitor_snapshots SET sample_count=4');
  await tick(7);
  assert.deepEqual(sent.map(([, init]) => JSON.parse(String(init.body))), [
    { event: 'COVERAGE_GAP', job_id: 'job-A', version: null },
    { event: 'REPORT_READY', job_id: 'job-A', version: 1 },
    { event: 'COVERAGE_GAP', job_id: 'job-A', version: null },
    { event: 'REPORT_READY', job_id: 'job-A', version: 2 },
    { event: 'COVERAGE_GAP', job_id: 'job-A', version: 3 },
  ]);
  assert.equal(new Set(sent.map(([, init]) => (init.headers as Record<string, string>)['Idempotency-Key'])).size, 5);
  assert.equal(db.prepare('SELECT 1 FROM monitor_reports WHERE claimed_at IS NOT NULL').get(), undefined);
});

it('atomically scopes missing-run alerts and drops obsolete gap retries on recovery or cancellation', async t => {
  const { db, store, create, clock, sent } = fixture(t);
  const hook = create({ accounts: { [keyA]: target }, fetchImpl: async (...args) => {
    sent.push(args);
    return new Response(null, { status: 503 });
  } });
  const run = db.prepare(`INSERT INTO monitor_runs(job_id, scheduled_at, finished_at, outcome, coverage_complete)
    VALUES (?, ?, ?, ?, ?)`);
  const gapCount = () => db.prepare('SELECT count(*) AS n FROM monitor_webhook_gaps').get()!.n;
  db.exec('BEGIN');
  run.run('job-A', start, start, 'FAILED', 0);
  db.exec('ROLLBACK');
  run.run('job-B', start, start, 'FAILED', 0);
  assert.equal(gapCount(), 0);
  run.run('job-A', start, start, 'FAILED', 0);
  assert.equal((await hook.drain()).retried, 1);
  clock.time += 60_000;
  run.run('job-A', clock.time, clock.time, 'REPORTED', 1);
  assert.equal((await hook.drain()).skipped, 1);
  run.run('job-A', clock.time + 1, clock.time + 1, 'NO_NEW_SAMPLES', 0);
  assert.equal(gapCount(), 2);
  store.remove(keyA, 'job-A', clock.time + 2);
  assert.equal(gapCount(), 0);
  await hook.drain();
  assert.equal(sent.length, 1);
});

it('respects receiver backpressure in seconds and HTTP dates without shortening normal backoff', async t => {
  const { clock, create, sent } = fixture(t);
  const hook = create({ fetchImpl: async (...args) => {
    sent.push(args);
    if (sent.length === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '180' } });
    if (sent.length === 2) return new Response(null, {
      status: 503, headers: { 'Retry-After': new Date(start + 480_000).toUTCString() },
    });
    return new Response(null, { status: 202 });
  } });
  hook.enqueue(event);
  assert.equal((await hook.drain()).retried, 1);
  clock.time += 179_999;
  await hook.drain();
  assert.equal(sent.length, 1);
  clock.time++;
  assert.equal((await hook.drain()).retried, 1);
  clock.time = start + 479_999;
  await hook.drain();
  assert.equal(sent.length, 2);
  clock.time++;
  assert.equal((await hook.drain()).delivered, 1);
});

it('persists exponential retry deadlines, stable ids and a redacted terminal failure across reopen', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'monitor-webhook-'));
  const path = join(dir, 'outbox.db');
  const { db, clock, create, sent } = fixture(t, path);
  const fetchImpl: Transport = async (...args) => {
    sent.push(args);
    if (sent.length !== 2) throw new Error('PRIVATE-TRANSPORT-ERROR ' + target.secret);
    return new Response('PRIVATE-RESPONSE', { status: 503 });
  };
  const hook = create({ fetchImpl });
  hook.enqueue(event);
  assert.equal((await hook.drain()).retried, 1);
  db.close();
  const reopened = new DatabaseSync(path);
  t.after(() => { reopened.close(); rmSync(dir, { recursive: true }); });
  const resumed = create({ db: reopened, fetchImpl });
  for (const delay of [60_000, 120_000]) {
    clock.time += delay - 1;
    const count = sent.length;
    await resumed.drain();
    assert.equal(sent.length, count);
    clock.time++;
    const totals = await resumed.drain();
    assert.equal(count === 1 ? totals.retried : totals.failed, 1);
  }
  clock.time += 300_000;
  await resumed.drain();
  assert.equal(sent.length, 3);
  assert.equal(new Set(sent.map(([, init]) => (init.headers as Record<string, string>)['Idempotency-Key'])).size, 1);
  assert.equal(resumed.enqueue(event), false);
  const row = reopened.prepare('SELECT * FROM monitor_webhook_outbox').get()!;
  assert.equal(row.status, 'failed');
  assert.equal(row.attempts, 3);
  assert.equal(row.next_attempt_at, null);
  assert.equal(row.last_error, 'transport_error');
  for (const forbidden of ['PRIVATE', target.secret, url]) assert.ok(!JSON.stringify(row).includes(forbidden));
});

it('stops at explicit receiver abort or a retry past expiry and cancels the response stream', async t => {
  const { db, create } = fixture(t);
  let cancelled = 0;
  const hook = create({ fetchImpl: async (_, init) => {
    const headers = new Headers();
    if (JSON.parse(String(init.body)).version === 1) headers.set('Webhook-Delivery', 'abort-message');
    else headers.set('Retry-After', '3600');
    const body = new ReadableStream({ cancel() { cancelled++; } });
    return new Response(body, { headers, status: 503 });
  } });
  hook.enqueue(event);
  hook.enqueue({ ...event, version: 2 });
  assert.equal((await hook.drain()).failed, 2);
  assert.equal(cancelled, 2);
  assert.equal(db.prepare('SELECT 1 FROM monitor_webhook_outbox WHERE next_attempt_at IS NOT NULL').get(), undefined);
});

it('bounds a tick and records a crashed third attempt without posting a fourth time', async t => {
  const { db, create, sent, clock } = fixture(t);
  const hook = create();
  const add = db.prepare(`INSERT INTO monitor_reports(job_id,version,created_at,as_of,sample_count,
    coverage_complete,elapsed_ms,result_json) VALUES ('job-A',?,0,0,1,1,1,'PRIVATE-REPORT')`);
  for (let version = 1; version <= 10; version++) {
    if (version > 2) add.run(version);
    assert.equal(hook.enqueue({ ...event, version }), true);
  }
  db.prepare(`UPDATE monitor_webhook_outbox SET status='sending', attempts=3, next_attempt_at=?
    WHERE version=10`).run(start + 30_000);
  assert.equal((await hook.drain()).delivered, 8);
  assert.equal((await hook.drain()).delivered, 1);
  clock.time += 30_000;
  assert.equal((await hook.drain()).failed, 1);
  assert.equal(sent.length, 9);
  assert.equal(db.prepare('SELECT last_error FROM monitor_webhook_outbox WHERE version=10').get()!.last_error,
    'interrupted');
});

it('rejects mixed public/private DNS and treats redirects as terminal without following Location', async t => {
  const { db, create, sent, hosts } = fixture(t);
  const unsafe = create({ lookupFn: async () => [{ address: '93.184.216.34' }, { address: '::ffff:127.0.0.1' }] });
  unsafe.enqueue(event);
  assert.equal((await unsafe.drain()).failed, 1);
  assert.equal(sent.length, 0);
  const redirect = create({ fetchImpl: async (...args) => {
    sent.push(args);
    return new Response(null, { status: 307, headers: { location: 'https://other.example/' } });
  } });
  redirect.enqueue({ ...event, version: 2 });
  assert.equal((await redirect.drain()).failed, 1);
  assert.deepEqual(hosts, ['receiver.example']);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]![1].redirect, 'manual');
  const errors = db.prepare('SELECT last_error FROM monitor_webhook_outbox ORDER BY version').all();
  assert.deepEqual(errors.map(r => r.last_error), ['unsafe_target', 'http_307']);
});

it('rechecks expiry, owner, pause and configuration before retrying, including after DNS', async t => {
  for (const reason of ['expiry', 'owner', 'pause', 'config', 'delete']) {
    const { db, store, create, hosts, sent, clock } = fixture(t);
    const first = create({ fetchImpl: async () => new Response(null, { status: 429 }) });
    first.enqueue(event);
    assert.equal((await first.drain()).retried, 1);
    clock.time += 60_000;
    if (reason === 'expiry') clock.time = start + 3_600_000;
    if (reason === 'owner') db.prepare("UPDATE monitor_jobs SET key_hash=? WHERE job_id='job-A'").run(keyB);
    if (reason === 'pause') db.exec("UPDATE monitor_jobs SET state='paused' WHERE job_id='job-A'");
    const resumed = create(reason === 'config' ? { accounts: {} } : reason === 'delete' ? {
      lookupFn: async () => {
        store.remove(keyA, 'job-A', clock.time);
        return [{ address: '93.184.216.34' }];
      },
    } : {});
    assert.equal((await resumed.drain()).skipped, 1, reason);
    assert.equal(sent.length, 0, reason);
    assert.equal(hosts.length, 1, reason);
    if (reason === 'delete') assert.equal(db.prepare('SELECT 1 FROM monitor_webhook_outbox').get(), undefined);
  }
});
