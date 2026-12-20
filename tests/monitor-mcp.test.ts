import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { Hono } from 'hono';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { monitors } from '../src/monitors/registry.js';
import { registerMonitorRoutes } from '../src/monitors/routes.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';
import { monitorAnalysisName, registerMonitorMcp } from '../src/portal/monitor-mcp.js';

process.env.LOG_SILENT = '1';
process.env.MONITOR_WEBHOOKS_JSON = '';
process.env.X402_ENABLED = '0';

const scope = 'saas-churn-trigger-digest';
const foreign = 'competitor-ad-angle-tracker';
const input = { products: ['a', 'b'], samples: [{ observed_at: '2026-05-01T00:00:00Z', reports: [] }] };
const draft = { product: scope, input, max_credits: 24, interval_hours: 1, report_mode: 'changes_only' };
const envelope = (method: string, params: unknown = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
const analysis = { input, confirm_credits: 8, idempotency_key: 'sample-1' };
const origin = 'https://api.unitcostlab.com';
const endpoint = '/mcp/monitors';
const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

function fixture(t: TestContext, credits = 500, limit = 200) {
  const app = new Hono();
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', publicBaseUrl: origin, rateLimit: { maxHits: limit, maxBuckets: 100, windowMs: 60_000 },
  } });
  t.after(() => runtime.close());
  const ledger = runtime.creditLedger;
  const owner = ledger.createAccount({ label: 'monitor-mcp', initialCredits: credits });
  const stranger = ledger.createAccount({ label: 'other', initialCredits: credits });
  let restCalls = 0;
  registerMonitorMcp(app, runtime);
  registerMonitorRoutes(app, runtime, async (_c, next) => { restCalls++; await next(); });
  const send = (message: unknown, slug = '', key = '', extra: Record<string, string> = {}) => app.request(
    endpoint + (slug ? '/' + slug : ''), {
      method: 'POST', headers: { ...headers, ...(key && { authorization: 'Bearer ' + key }), ...extra },
      body: typeof message === 'string' ? message : JSON.stringify(message),
    });
  const invoke = async (name: string, args: unknown, slug = '', key = owner.rawKey, extra?: Record<string, string>) => {
    const res = await send(envelope('tools/call', { name, arguments: args }), slug, key, extra);
    assert.equal(res.status, 200);
    const text = await res.text();
    for (const secret of [owner.rawKey, stranger.rawKey, owner.keyHash, stranger.keyHash]) {
      assert.ok(!text.includes(secret));
    }
    const { result, error } = JSON.parse(text);
    assert.ok(result, JSON.stringify(error));
    assert.deepEqual(result.structuredContent, JSON.parse(result.content[0].text));
    assert.equal(Boolean(result.isError), Boolean(result.structuredContent.error));
    return result.structuredContent;
  };
  const list = async (slug = ''): Promise<Tool[]> => {
    const res = await send(envelope('tools/list'), slug);
    assert.equal(res.status, 200);
    return (await res.json() as { result: { tools: Tool[] } }).result.tools;
  };
  return {
    app, send, invoke, list, owner, stranger, restCalls: () => restCalls,
    store: ledger.getMonitorStore(MonitorStore),
    consumed: () => ledger.getAccountSummaryByRawKey(owner.rawKey)!.totalConsumed,
  };
}

it('publishes six named tools and seven job actions without authorization, with isolated product scopes', async t => {
  const { send, list, consumed, restCalls } = fixture(t);
  const hello = await send(envelope('initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'monitor-test', version: '1' },
  }));
  assert.equal(hello.status, 200);
  const init = (await hello.json() as { result: { serverInfo: { name: string }; instructions: string } }).result;
  assert.equal(init.serverInfo.name, 'unitcostlab-monitors');
  assert.match(init.instructions, /even without changes/);
  assert.match(init.instructions, /R12 \$0.20\/check/);
  assert.equal((await send({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const tools = await list();
  assert.equal(new Set(tools.map(tool => tool.name)).size, 13);
  assert.equal(monitors.length, 6);
  for (const product of monitors) {
    const scoped = await list(product.slug);
    assert.equal(scoped.length, 8);
    const create = scoped.find(t => t.name === 'create_monitor_job')!;
    assert.equal(create.annotations?.openWorldHint,true);
    assert.equal(create.annotations?.destructiveHint,true);
    assert.equal((create.inputSchema.oneOf as unknown[]).length,2);
    assert.match(create.description!,/confirm_credits/);
    assert.equal(new Set(scoped.map(t => t.title)).size, 8);
    for (const entry of scoped) {
      assert.ok(entry.title?.trim());
      assert.equal(entry.annotations?.title, entry.title);
      assert.equal(entry.title, tools.find(t => t.name === entry.name)?.title);
      assert.equal(typeof entry.annotations?.readOnlyHint, 'boolean');
      assert.equal(typeof entry.annotations?.destructiveHint, 'boolean');
    }
    assert.deepEqual(scoped.filter(t => t.name.startsWith('analyze_')).map(t => t.name), [monitorAnalysisName(product.slug)]);
    const analyzer = tools.find(t => t.name === monitorAnalysisName(product.slug))!;
    assert.deepEqual(analyzer.inputSchema.required?.sort(), ['confirm_credits', 'idempotency_key', 'input']);
    assert.equal((analyzer.inputSchema.properties!.confirm_credits as { const: number }).const, product.credits);
    assert.equal(analyzer.annotations?.destructiveHint, true);
  }
  assert.equal(restCalls(), 0);
  assert.equal(consumed(), 0);
});

it('runs all eleven previews against an in-memory REST ledger and does not double-charge retries', async t => {
  const { invoke, consumed, restCalls } = fixture(t);
  let total = 0;
  let count = 0;
  for (const p of monitors) for (const scenario of p.scenarios) {
    const args = { input: scenario.input, idempotency_key: scenario.id, confirm_credits: p.credits };
    const receipt = await invoke(monitorAnalysisName(p.slug), args, p.slug);
    assert.equal(receipt.charged, true, p.slug);
    assert.equal(receipt.product, p.slug);
    assert.equal(receipt.credits_charged, p.credits);
    total += p.credits;
    count++;
    assert.equal(consumed(), total);
  }
  assert.equal(count, 11);
  assert.equal(restCalls(), 11);
  const name = monitorAnalysisName(scope);
  assert.equal((await invoke(name, analysis)).charged, true);
  const retry = await invoke(name, analysis, scope);
  assert.equal(retry.http_status, 409);
  assert.equal(retry.charged, false);
  assert.equal(consumed(), total + 8);
});

it('checks report cost, key ownership and product scope before changing jobs or claiming versions', async t => {
  const { invoke, store, stranger, consumed } = fixture(t);
  const { job_id, report_mode } = await invoke('create_monitor_job', draft, scope);
  assert.ok(job_id);
  assert.equal(report_mode, 'changes_only');
  assert.equal((await invoke('list_monitor_jobs', {}, scope)).jobs.length, 1);
  assert.deepEqual((await invoke('list_monitor_jobs', {}, foreign)).jobs, []);
  assert.deepEqual((await invoke('list_monitor_jobs', {}, '', stranger.rawKey)).jobs, []);
  assert.equal((await invoke('create_monitor_job', draft, foreign)).error, 'UNKNOWN_MONITOR');
  assert.equal((await invoke('pause_monitor_job', { job_id }, foreign)).http_status, 404);
  assert.equal((await invoke('pause_monitor_job', { job_id }, '', stranger.rawKey)).http_status, 404);
  assert.equal((await invoke('get_monitor_job', { job_id })).state, 'active');
  assert.equal((await invoke('pause_monitor_job', { job_id }, scope)).state, 'paused');
  assert.equal((await invoke('resume_monitor_job', { job_id })).state, 'active');
  const batch = { job_id, samples: [{ observed_at: '2026-05-02T00:00:00Z', reports: [] }] };
  assert.equal((await invoke('append_monitor_samples', batch, foreign)).http_status, 404);
  assert.equal((await invoke('append_monitor_samples', batch, scope)).added, 1);
  assert.equal((await runDue(store)).reported, 1);
  const status = await invoke('get_monitor_job', { job_id }, scope);
  assert.equal(status.reports[0].claim_credits, 8);
  const claim = { job_id, version: 1, confirm_credits: 8 };
  const tool = 'claim_monitor_report';
  assert.equal((await invoke(tool, claim, foreign)).http_status, 404);
  assert.equal((await invoke(tool, claim, '', stranger.rawKey)).http_status, 404);
  assert.equal((await invoke(tool, { job_id, version: 1 })).charged, false);
  assert.equal((await invoke(tool, { ...claim, confirm_credits: 0 })).error, 'PRICE_CONFIRMATION_REQUIRED');
  assert.equal(consumed(), 0);
  const first = await invoke(tool, claim, scope);
  assert.equal(first.credits_charged, 8);
  const repeat = await invoke(tool, { ...claim, confirm_credits: 0 });
  assert.equal(repeat.charged, false);
  assert.deepEqual(repeat.result, first.result);
  assert.equal(consumed(), 8);
});

it('rejects unsafe envelopes, unauthorized calls and mismatched budgets before billing', async t => {
  const { app, send, invoke, owner, consumed } = fixture(t, 0);
  const name = monitorAnalysisName(scope);
  const rpc = envelope('tools/call', { name, arguments: analysis });
  assert.equal((await app.request(endpoint)).status, 405);
  assert.equal((await send(envelope('tools/list'), 'unknown')).status, 404);
  assert.equal((await send(rpc)).status, 401);
  assert.equal((await send(rpc, scope, owner.rawKey, { origin: 'https://invalid.example' })).status, 403);
  assert.equal((await send([rpc], scope, owner.rawKey)).status, 400);
  assert.equal((await send({ ...rpc, id: undefined }, scope, owner.rawKey)).status, 400);
  assert.equal((await send('x'.repeat(70_000), scope, owner.rawKey, { 'content-length': '1' })).status, 413);
  assert.equal((await send('{')).status, 400);
  const leaked = await send({ ...rpc, id: owner.rawKey }, scope, owner.rawKey);
  assert.equal(leaked.status, 400);
  assert.ok(!(await leaked.text()).includes(owner.rawKey));
  assert.equal((await invoke(name, analysis, foreign)).error, 'UNKNOWN_TOOL');
  assert.equal((await invoke(name, { ...analysis, confirm_credits: 6 })).error, 'PRICE_CONFIRMATION_REQUIRED');
  assert.equal((await invoke(name, { ...analysis, input: {} })).http_status, 400);
  assert.equal((await invoke(name, analysis, '', owner.rawKey, { 'idempotency-key': 'mismatch' })).error, 'IDEMPOTENCY_KEY_MISMATCH');
  assert.equal((await invoke(name, analysis)).http_status, 402);
  assert.equal((await invoke('get_monitor_job', { job_id: '../other' })).error, 'INVALID_JOB_ARGUMENTS');
  assert.equal((await invoke('create_monitor_job', { ...draft, url: 'https://example.org' })).http_status, 400);
  assert.equal(consumed(), 0);
});

it('rate limits public discovery separately from authenticated REST operations', async t => {
  const { send } = fixture(t, 20, 1);
  assert.equal((await send(envelope('tools/list'))).status, 200);
  assert.equal((await send(envelope('tools/list'))).status, 429);
});
