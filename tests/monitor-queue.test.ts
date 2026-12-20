import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { limits } from '../src/monitors/contracts.js';
import { monitors } from '../src/monitors/registry.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore, type Delivery } from '../src/monitors/store.js';

process.env.LOG_SILENT = '1';
process.env.MONITOR_WEBHOOKS_JSON = '';
process.env.X402_ENABLED = '0';
type Job = ReturnType<MonitorStore['status']>;
type Receipt = Delivery & { charged: boolean };
interface Catalog {
  ledger_unit_version: string;
  limits: typeof limits;
  report_modes: Record<string, string>;
  job_schema: { properties: { report_mode: { enum: string[] } } };
  products: { slug: string; credits: number; schema: Record<string, unknown>;
    evidence: Record<string, { sources: string[]; check: string; local_imports: string[] }>;
    scenarios: { id: string; input: unknown }[] }[];
}

async function read<T = Job>(res: Response | Promise<Response>): Promise<T> {
  return (await res).json() as Promise<T>;
}

const root = '/v1/monitors';
const churn = monitors.find(m => m.slug === 'saas-churn-trigger-digest')!;
const price = churn.credits;
const sample = { observed_at: '2026-05-06T10:00:00Z', reports: [] };
const input = { products: ['a', 'b'], samples: [sample] };
const preview = { product: churn.slug, input };
const spec = { ...preview, max_credits: 2 * price };

function fixture(t: TestContext, balance = 200, hits = 60) {
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', rateLimit: { maxHits: hits, maxBuckets: 100, windowMs: 60_000 },
  } });
  t.after(() => runtime.close());
  const ledger = runtime.creditLedger;
  const app = createHttpApp(runtime);
  const owner = ledger.createAccount({ label: 'monitor-test', initialCredits: balance });
  const other = ledger.createAccount({ label: 'monitor-other', initialCredits: balance });
  const store = ledger.getMonitorStore(MonitorStore);
  function api(method: string, path: string, value?: unknown, key = owner.rawKey, headers: Record<string, string> = {}) {
    return app.request(root + path, {
      method, headers: { ...(key && { authorization: 'Bearer ' + key }), 'content-type': 'application/json', ...headers },
      body: typeof value === 'string' ? value : JSON.stringify(value),
    });
  }
  return {
    api, owner, other, store, runtime, ledger,
    consumed: () => ledger.getAccountSummaryByRawKey(owner.rawKey)!.totalConsumed,
  };
}

it('discovers exactly the six offline products and executes all 11 catalog examples as paid previews', async t => {
  const { api, owner, other, consumed, runtime } = fixture(t);
  const res = await api('GET', '', undefined, '');
  assert.equal(res.status, 200);
  const catalog = await read<Catalog>(res);
  assert.equal(catalog.ledger_unit_version, 'cent_v2');
  assert.equal(catalog.products.length, 6);
  assert.deepEqual(catalog.job_schema.properties.report_mode.enum, ['all_updates', 'changes_only']);
  assert.deepEqual(Object.keys(catalog.report_modes), ['all_updates', 'changes_only']);
  assert.equal(catalog.limits.max_monthly_cost_usd, 0);
  const ids: string[] = [];
  let total = 0;
  for (const p of catalog.products) {
    assert.ok(p.schema.properties || p.schema.anyOf || p.schema.oneOf, p.slug);
    assert.ok(p.credits > 0);
    const definition = monitors.find(m => m.slug === p.slug)!;
    for (const scenario of p.scenarios) {
      ids.push(scenario.id);
      const plan = p.evidence[scenario.id];
      assert.ok(plan?.sources.length && plan.check && plan.local_imports.length, scenario.id);
      const request = { product: p.slug, input: scenario.input };
      const result = await api('POST', '/preview', request, owner.rawKey, { 'Idempotency-Key': scenario.id });
      assert.equal(result.status, 200, scenario.id);
      assert.equal(result.headers.get('X-Credits-Charged'), String(p.credits));
      const payload = await read<Receipt>(result);
      assert.equal(payload.charged, true);
      assert.deepEqual(payload.result, JSON.parse(JSON.stringify(definition.analyze(definition.schema.parse(scenario.input)))));
      total += p.credits;
    }
  }
  assert.deepEqual(ids.sort(), ['B001', 'B008', 'B009', 'B010', 'B016', 'B036', 'B046', 'B067', 'B073', 'B091', 'B098']);
  const repeat = { 'Idempotency-Key': 'B008' };
  assert.equal((await api('POST', '/preview', preview, owner.rawKey, repeat)).status, 409);
  assert.equal((await api('POST', '/preview', preview, other.rawKey, repeat)).status, 200);
  assert.equal(consumed(), total);
  assert.equal(runtime.metrics.chargedByChannel.stripe_credit, 12);
  const apify = createHttpApp(runtime, { apifyChargeFn: async () => assert.fail('monitor must not use PPE') });
  assert.equal((await apify.request(root)).status, 404);
  assert.equal((await apify.request(root + '/preview', { method: 'POST' })).status, 404);
});

it('requires prepaid authentication even in development and shares the gateway limiter', async t => {
  const { api, consumed } = fixture(t, 100, 1);
  assert.equal((await api('GET', '/jobs', undefined, '')).status, 401);
  assert.equal((await api('POST', '/preview', preview, 'ama_live_unknown')).status, 401);
  assert.equal((await api('GET', '/jobs')).status, 200);
  assert.equal((await api('POST', '/preview', preview)).status, 429);
  assert.equal(consumed(), 0);
});

it('rejects invalid envelopes, overlong bodies and samples, bad dates, extra fields and unbounded plans for free', async t => {
  const { api, consumed, owner } = fixture(t);
  for (const invalid of [
    '{', [], { ...preview, unexpected: true }, { ...preview, product: 'not-a-product' },
    { ...preview, input: { ...input, extra: true } },
    ...[[], Array(65).fill(sample), [{ ...sample, observed_at: '2026-05-06T10:00:00' }], [{ ...sample, extra: true }]]
      .map(samples => ({ ...preview, input: { ...input, samples } })),
  ]) assert.equal((await api('POST', '/preview', invalid)).status, 400);
  assert.equal((await api('POST', '/preview', '字'.repeat(22_000), owner.rawKey, { 'content-length': '1' })).status, 413);
  assert.equal((await api('POST', '/jobs', spec, owner.rawKey, { 'content-length': '999999' })).status, 413);
  for (const invalid of [
    preview, { ...spec, webhook_url: 'https://example.org' }, { ...spec, max_cost_per_run_usd: 1 },
    { ...spec, report_mode: 'unrecognized' },
    ...[0, -1, 0.5, 169].map(interval_hours => ({ ...spec, interval_hours })),
    ...[0, 31, 1.5].map(retention_days => ({ ...spec, retention_days })),
    ...[price - 1, 1_001, 8.2].map(max_credits => ({ ...spec, max_credits })),
  ]) assert.equal((await api('POST', '/jobs', invalid)).status, 400);
  assert.deepEqual((await read<{ jobs: Job[] }>(api('GET', '/jobs'))).jobs, []);
  assert.equal(consumed(), 0);
});

it('keeps queues and reports private and free until first claim, including on insufficient funds and retries', async t => {
  const { api, ledger, store, owner, other, consumed } = fixture(t, 0);
  const created = await api('POST', '/jobs', spec);
  assert.equal(created.status, 201);
  const job = await read(created);
  const path = '/jobs/' + job.job_id;
  const claim = path + '/reports/1/claim';
  assert.equal((await api('POST', claim)).status, 404);
  assert.equal((await runDue(store)).reported, 1);
  for (const [method, suffix, payload] of [
    ['GET', ''], ['DELETE', ''], ['POST', '/pause'], ['POST', '/resume'],
    ['POST', '/reports/1/claim'], ['POST', '/samples', { samples: [sample] }],
  ] as const) {
    assert.equal((await api(method, path + suffix, payload, other.rawKey)).status, 404);
  }
  assert.deepEqual((await read<{ jobs: Job[] }>(api('GET', '/jobs', undefined, other.rawKey))).jobs, []);
  const status = await read(api('GET', path));
  assert.equal(status.latest_version, 1);
  assert.equal(status.reports[0]?.claimed, false);
  for (const secret of [owner.keyHash, owner.rawKey, 'input_json', 'result_json', 'reported_switches']) {
    assert.equal(JSON.stringify(status).includes(secret), false);
  }
  assert.equal((await api('POST', '/preview', preview)).status, 402);
  assert.equal((await api('POST', claim)).status, 402);
  assert.equal((await api('POST', path + '/reports/01/claim')).status, 400);
  assert.equal((await api('POST', claim, { version: 2 })).status, 400);
  assert.equal(consumed(), 0);
  ledger.topupByKeyHash({ eventId: 'test', apiKeyHash: owner.keyHash, credits: price, amountUsd: 0, source: 'test' });
  const first = await read<Receipt>(api('POST', claim));
  assert.equal(first.credits_charged, price);
  assert.equal(first.credits_remaining, 0);
  const again = await read<Receipt>(api('POST', claim));
  assert.equal(again.charged, false);
  assert.deepEqual(again.result, first.result);
  assert.equal(consumed(), price);
  assert.equal((await api('DELETE', path)).status, 200);
  assert.equal((await api('GET', path)).status, 404);
  assert.equal((await api('POST', claim)).status, 404);
  assert.equal(consumed(), price);
});

it('isolates per-key job caps, bounds accumulated snapshots and discards duplicates before enforcing capacity', async t => {
  const { api, owner, other, consumed } = fixture(t);
  const samples = Array.from({ length: 64 }, (_, i) => ({
    ...sample, observed_at: new Date(Date.parse(sample.observed_at) + i * 60_000).toISOString(),
  }));
  const job = await read(api('POST', '/jobs', { ...spec, input: { ...input, samples } }));
  const path = '/jobs/' + job.job_id + '/samples';
  const duplicate = { reports: [], observed_at: '2026-05-06T18:00:00+08:00' };
  assert.equal((await read<{ added: number }>(api('POST', path, { samples: [duplicate] }))).added, 0);
  for (const bad of [[], [{ ...sample, observed_at: '2026-05-07T00:00:00Z' }], [{ observed_at: 'invalid' }]]) {
    assert.equal((await api('POST', path, { samples: bad })).status, 400);
  }
  for (let i = 1; i < limits.max_jobs_per_key; i++) assert.equal((await api('POST', '/jobs', spec)).status, 201);
  assert.equal((await api('POST', '/jobs', spec, owner.rawKey)).status, 409);
  assert.equal((await api('POST', '/jobs', spec, other.rawKey)).status, 201);
  assert.equal((await read<{ jobs: Job[] }>(api('GET', '/jobs'))).jobs.length, limits.max_jobs_per_key);
  assert.equal(consumed(), 0);
});

it('preserves the due date through pause, skips empty slots and makes only two versions available within budget', async t => {
  const { api, store, consumed } = fixture(t);
  const job = await read(api('POST', '/jobs', spec));
  const start = Date.parse(job.created_at!);
  const path = '/jobs/' + job.job_id;
  const day = 86_400_000;
  assert.equal((await read(api('POST', path + '/pause'))).state, 'paused');
  assert.equal((await api('POST', path + '/samples', { samples: [sample] })).status, 409);
  assert.equal((await runDue(store, start)).reported, 0);
  assert.equal((await read(api('POST', path + '/resume'))).state, 'active');
  assert.equal((await runDue(store, start)).reported, 1);
  assert.equal((await read<{ added: number }>(api('POST', path + '/samples', { samples: [sample] }))).added, 0);
  assert.equal((await runDue(store, start + day)).empty, 1);
  const empty = await read(api('GET', path));
  assert.equal(empty.coverage_gap, true);
  assert.equal(empty.latest_version, 1);
  const next = { ...sample, observed_at: '2026-05-07T10:00:00Z' };
  assert.equal((await read<{ added: number }>(api('POST', path + '/samples', { samples: [next, next] }))).added, 1);
  await api('POST', path + '/pause');
  await api('POST', path + '/resume');
  assert.equal((await runDue(store, start + day * 2 - 1)).reported, 0);
  assert.equal((await runDue(store, start + day * 2)).reported, 1);
  const status = await read(api('GET', path));
  assert.equal(status.latest_version, 2);
  assert.equal(status.state, 'PAUSED_BUDGET_CAP');
  assert.equal(status.next_run_at, null);
  assert.equal(status.spent_credits, 0);
  assert.equal((await api('POST', path + '/resume')).status, 409);
  assert.equal((await api('POST', path + '/samples', { samples: [sample] })).status, 409);
  for (const version of [2, 1, 2, 1]) {
    const receipt = await read<Receipt>(api('POST', path + '/reports/' + version + '/claim'));
    assert.equal(receipt.sample_count, version);
  }
  assert.equal(consumed(), 2 * price);
  assert.equal((await read(api('GET', path))).spent_credits, 2 * price);
});
