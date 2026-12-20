import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { it, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createComboRuntime } from '../src/combos/orchestrator.js';
import { createComboStudioApp } from '../src/combos/server.js';
import type { ComboSourcePlan } from '../src/combos/types.js';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { JOB_BOARD_VERIFY_SEO_METADATA, type JobBoardVerifyOutput } from '../src/tools/job-board-verify/schema.js';

const post = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
  body: JSON.stringify(body),
});

async function localLab(t: TestContext) {
  const runtime = await createComboRuntime({
    sanctionsSnapshot: { version: 'fixture', synced_at: '2026-12-18', sources: [], entries: [] },
  });
  t.after(() => runtime.close());
  return { runtime, app: createComboStudioApp(runtime) };
}

it('standalone lab binds loopback, ignores deployment settings and advertises its actual local port', async t => {
  const script = fileURLToPath(new URL('../src/combos/server.ts', import.meta.url));
  const child = spawn(process.execPath, ['--import', import.meta.resolve('tsx'), script], {
    env: {
      ...process.env, PORT: '0', HOST: '0.0.0.0', PUBLIC_BASE_URL: 'https://production.invalid',
      MONID_API_KEY: 'test-only', MONID_API_BASE_URL: 'http://127.0.0.1:1',
    },
    stdio: ['ignore', 'pipe', 'inherit'], timeout: 15_000,
  });
  const exit = once(child, 'exit');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await exit;
  });
  const banner = await Promise.race([once(child.stdout, 'data').then(([data]) => String(data)),
    exit.then(([code]) => 'Lab exited with code ' + code)]);
  const base = banner.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base, banner);
  const read = async (path: string) => {
    const res = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(4000) });
    assert.equal(res.status, 200);
    return await res.json() as Record<string, unknown>;
  };
  const [health, spec, preview] = await Promise.all([
    read('/combos/healthz'), read('/combos/openapi.json'), read('/combos/monid-connector.json'),
  ]);
  assert.equal(health.monid_gateway_configured, false);
  assert.equal(health.monid_runner_injected, false);
  assert.equal(health.billing_enabled, false);
  assert.deepEqual(spec.servers, [{ url: base }]);
  assert.equal(preview.baseUrl, base);
});

it('local snapshots succeed unbilled, invalid input and missing fixtures fail without a paid fallback', async t => {
  const { runtime, app } = await localLab(t);
  assert.equal(runtime.context.runMonid, undefined);
  const unavailable = await runtime.context.fetchJson('http://127.0.0.1:1/fixture');
  assert.equal(unavailable.error, 'OFFLINE_FIXTURE_REQUIRED');
  const url = '/v1/combos/serp-intent-overlap';
  const urls = ['https://example.org/1', 'https://example.org/2', 'https://example.org/3'];
  const [ok, bad, missing] = await Promise.all([
    app.request(url, post({ query_a: { query: 'first', urls }, query_b: { query: 'second', urls }, min_valid_urls_per_query: 3 })),
    app.request(url, post({})),
    app.request(url, post({ query_a: { query: 'first' }, query_b: { query: 'second' } })),
  ]);
  assert.deepEqual([ok.status, bad.status, missing.status], [200, 400, 503]);
  for (const res of [ok, bad, missing]) {
    assert.equal(res.headers.get('X-Billing-Charged'), 'false');
    assert.equal(res.headers.get('X-UnitCostLab-Scope'), 'local_lab');
    assert.equal(res.headers.has('X-Credits-Per-Call'), false);
  }
  assert.equal((await ok.json() as { shared_url_count: number }).shared_url_count, 3);
  const error = await missing.json() as { message: string; charged: boolean; retryable: boolean };
  assert.equal(error.charged, false);
  assert.equal(error.retryable, false);
  assert.match(error.message, /urls/);
  assert.doesNotMatch(error.message, /MONID_API_KEY/);
});

it('HTTP and MCP discovery distinguish local prototypes, blueprints and optional evidence', async t => {
  const { app } = await localLab(t);
  const paths = ['catalog', 'apify-tasks.json', 'monid-connector.json', 'openapi.json'];
  const responses = await Promise.all(paths.map(path => app.request('https://production.invalid/combos/' + path)));
  for (const res of responses) {
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.match(text, /"published":false/);
    assert.match(text, /"billing_enabled":false/);
    assert.doesNotMatch(text, /production\.invalid|api\.unitcostlab\.com|ppeEventName|credits_per_call|PER_CALL|requires Monid gateway/);
  }
  const find = async (q: string) => {
    const res = await app.request('/combos/search?q=' + encodeURIComponent(q) + '&limit=1');
    const body = await res.json() as { matches: Array<{ status: string; sources: ComboSourcePlan[] }> };
    return body.matches[0]!;
  };
  const hit = await find('domain-lookalike-ct-brand-shield');
  assert.equal(hit.status, 'BLUEPRINT_ONLY');
  assert.ok(hit.sources.some(s => s.runtime === 'node_dns'));
  assert.ok(hit.sources.some(s => s.sourceRef === '@crt_sh' && s.optional));
  const mcp = await app.request('/combos/mcp', post({
    jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'find_combo_recipe', arguments: { query: '论文撤稿', live_only: true, limit: 1 } },
  }));
  assert.equal(mcp.status, 200);
  assert.equal(mcp.headers.get('X-Billing-Charged'), 'false');
  const rpc = await mcp.json() as { result: { content: Array<{ text: string }> } };
  const result = JSON.parse(rpc.result.content[0]!.text);
  assert.equal(result.published, false);
  assert.equal(result.matches[0].status, 'LOCAL_PROTOTYPE');
  assert.equal(result.matches[0].slug, 'paper-retraction-audit');
});

it('main gateway has no prototype routes or independent discovery surface', async t => {
  const config = loadConfig();
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', htsDbPath: ':memory:', x402: { ...config.x402, enabled: false },
  } });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  assert.ok(!app.routes.some(route => /^\/(v1\/)?combos(\/|$)/.test(route.path)));
  const [tool, discovery] = await Promise.all([
    app.request('/v1/combos/serp-intent-overlap', post({})), app.request('/combos/catalog'),
  ]);
  assert.deepEqual([tool.status, discovery.status], [404, 404]);
});

it('#14 auto accepts a complete Greenhouse match during a Lever outage, otherwise fails unbilled', async t => {
  const config = loadConfig();
  const leverBoards: string[] = [];
  const job = {
    id: 421, title: 'Support Engineer', company_name: 'Fixture Inc', location: { name: 'Seattle' },
    absolute_url: 'https://boards.greenhouse.io/fixture/jobs/421', content: 'Full-time role in Seattle.',
  };
  const runtime = createAppRuntime({
    configOverrides: {
      ledgerDbPath: ':memory:', htsDbPath: ':memory:', x402: { ...config.x402, enabled: false },
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
    },
    atsBoardFetcher: async url => {
      const { hostname, pathname } = new URL(url);
      const status = hostname === 'api.lever.co' ? 503 : hostname === 'boards-api.greenhouse.io' ? 200 : 404;
      if (hostname === 'api.lever.co') leverBoards.push(pathname);
      const jobs = pathname === '/v1/boards/fixture/jobs' ? [job] : [];
      return {
        ok: status === 200, status, finalUrl: url, contentType: 'application/json', truncated: false,
        bodyText: JSON.stringify({ jobs, meta: { total: jobs.length } }),
      };
    },
  });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  const { routePath, creditsPerCall } = JOB_BOARD_VERIFY_SEO_METADATA;
  const ledger = runtime.creditLedger;
  const { rawKey } = ledger.createAccount({ label: 'offline-ats', initialCredits: 2 * creditsPerCall });
  const balance = () => ledger.getBalanceByRawKey(rawKey).creditsRemaining;
  const verify = (token: string) => app.request(routePath, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey },
    body: JSON.stringify({
      company_name: job.company_name, claimed_job_id: String(job.id), claimed_title: job.title,
      claimed_location: 'Seattle', ats_provider: 'auto', ats_board_token: token, include_live_lookup: true,
    }),
  });
  const matched = await verify('fixture');
  assert.equal(matched.status, 200);
  const result = await matched.json() as JobBoardVerifyOutput;
  assert.equal(result.verdict, 'CONFIRMED_ACTIVE_MATCH');
  assert.equal(result.meta.verification_source, 'greenhouse_api');
  assert.equal(result.meta.board_complete, true);
  assert.equal(result.decision.match_basis, 'JOB_ID');
  assert.equal(result.decision.action, 'USE_OFFICIAL_LINK');
  assert.ok(result.drift_flags.includes('OTHER_ATS_UNAVAILABLE'));
  assert.equal(result.matched_official_job?.job_id, '421');
  assert.equal(result.matched_official_job?.canonical_apply_url, job.absolute_url);
  assert.equal(matched.headers.get('X-Credits-Charged'), String(creditsPerCall));
  assert.equal(balance(), creditsPerCall);

  // Different token isolates this empty board from the successful cached lookup.
  const missing = await verify('empty');
  assert.equal(missing.status, 503);
  const failure = await missing.json() as { error: string; charged: boolean };
  assert.equal(failure.error, 'UPSTREAM_UNAVAILABLE');
  assert.equal(failure.charged, false);
  assert.equal(missing.headers.has('X-Credits-Charged'), false);
  assert.equal(balance(), creditsPerCall);
  assert.deepEqual(leverBoards, ['/v0/postings/fixture', '/v0/postings/empty']);
});
