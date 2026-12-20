import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { it, type TestContext } from 'node:test';
import { Hono } from 'hono';
import { RECIPE_INGREDIENTS, type RecipeIngredientRunner, type RecipeIngredientSpec } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { registerMonitorRoutes } from '../src/monitors/routes.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore } from '../src/monitors/store.js';
import { registerMonitorMcp } from '../src/portal/monitor-mcp.js';
import { RECIPES } from '../src/recipes/index.js';

process.env.LOG_SILENT = '1';
const root = '/v1/monitors';
const hour = 3_600_000;
const product = 'competitor-ad-angle-tracker';
const draft = {
  product, source: 'recipe', confirm_credits: 20, interval_hours: 1, retention_days: 3, max_credits: 60,
  input: { brand_or_domain: 'acme.test', platforms: ['meta', 'google'], verify_landing_pages: false },
};

function setup(t: TestContext, file = ':memory:', balance = 100, raw?: string) {
  const signal = { calls: 0, ads: 1, fail: false, before: () => {} };
  const runner: RecipeIngredientRunner = async ingredientId => {
    signal.calls++;
    if (ingredientId === 'facebook_ads') signal.before();
    if (signal.fail) throw new Error('private gateway failure');
    assert.ok(['facebook_ads', 'google_ads_company', 'google_ads_serp'].includes(ingredientId));
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[ingredientId];
    return {
      ingredientId, provider: spec.provider, endpoint: spec.endpoint, route: spec.lockedRoute,
      usd: spec.unitUsd, cached: false, fetchedAt: new Date().toISOString(),
      value: ingredientId === 'google_ads_serp'
        ? { ads: [{ title: 'Acme Sponsored', link: 'https://acme.test/pad' }] }
        : ingredientId === 'google_ads_company'
          ? { ads: [{ advertiser_name: 'Acme', id: 'acme-search', headline: 'Acme ad library' }] }
          : { ads: Array.from({ length: signal.ads }, (_, n) => ({
        id: 'ad-' + n, page_name: 'Acme', snapshot: { title: 'Unique ad ' + n, body: { text: 'Product ' + n } },
      })) },
    };
  };
  const runtime = createAppRuntime({
    configOverrides: { ledgerDbPath: file }, recipeRunner: runner,
    recipePublicFetcher: async () => { throw new Error('Unexpected network call'); },
  });
  const app = new Hono();
  registerMonitorRoutes(app, runtime, (_, next) => next());
  registerMonitorMcp(app, runtime);
  const ledger = runtime.creditLedger;
  const key = raw ?? ledger.createAccount({ label: 'live monitor', initialCredits: balance }).rawKey;
  const hash = ledger.getBalanceByRawKey(key).keyHash;
  const store = ledger.getMonitorStore(MonitorStore);
  t.after(() => { if (!store.isClosed) runtime.close(); });
  const api = async (path: string, payload?: unknown, status = 200, authorization = key) => {
    const response = await app.request(root + path, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { authorization: 'Bearer ' + authorization, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json() as Record<string, any>;
    assert.equal(response.status, status, JSON.stringify(data).slice(0, 300));
    if (status >= 400) assert.equal(data.charged, false);
    return data;
  };
  const tick = (now: number) => { runtime.recipeCache.clear(); return runDue(store, now); };
  return { api, app, hash, store, key, runtime, signal, tick,
    remaining: () => ledger.getBalanceByRawKey(key).creditsRemaining };
}

it('runs R03 from a single target on schedule and charges only committed reports, never reads', async t => {
  const { api, signal, remaining, tick } = setup(t);
  const job = await api('/jobs', draft, 201);
  const now = Date.parse(job.created_at);
  const path = '/jobs/' + job.job_id;
  assert.equal(job.sample_count, 0);
  assert.equal(job.recipe_id, 'R03');
  assert.equal(job.source, 'recipe');
  assert.equal(job.credits_per_run, 20);
  assert.equal(job.max_cost_per_run_usd, 0.01);
  assert.equal(signal.calls, 0);
  assert.equal(remaining(), 100);
  assert.equal((await tick(now)).reported, 1);
  assert.equal((await tick(now + hour - 1)).reported, 0);
  assert.equal(signal.calls, 3);
  assert.equal(remaining(), 80);
  const first = await api(path + '/reports/1/claim', {});
  assert.equal(first.change.kind, 'BASELINE');
  assert.equal(first.result.channel_coverage.total_unique_ads, 3);
  assert.equal(first.credits_charged, 0);
  signal.fail = true;
  assert.equal((await tick(now + hour)).failed, 1);
  const failed = await api(path);
  assert.equal(failed.latest_version, 1);
  assert.equal(failed.failed_runs, 1);
  assert.equal(failed.coverage_gap, true);
  assert.equal(remaining(), 80);
  assert.ok(!JSON.stringify(failed).includes('private gateway'));
  signal.fail = false;
  signal.ads = 3;
  assert.equal((await tick(now + 2 * hour)).reported, 1);
  const second = await api(path + '/reports/2/claim', {});
  assert.equal(second.change.kind, 'COVERAGE_RESTORED');
  assert.equal(second.change.comparison.numeric_deltas['channel_coverage.total_unique_ads'], 2);
  assert.equal(second.change.previous_version, 1);
  assert.equal(second.credits_charged, 0);
  assert.equal((await api(path + '/reports/2/claim', {})).credits_charged, 0);
  assert.equal(remaining(), 60);
  assert.equal((await tick(now + 3 * hour)).reported, 1);
  const capped = await api(path);
  assert.equal(capped.state, 'PAUSED_BUDGET_CAP');
  assert.equal(capped.outstanding_credits, 0);
  assert.equal(capped.sample_count, 3);
  assert.equal(capped.spent_credits, 60);
  assert.equal(capped.budget_slots_left, 0);
  assert.ok(capped.upstream_cost_usd > 0);
  assert.equal((await tick(now + 4 * hour)).reported, 0);
  assert.equal(signal.calls, 12);
  assert.equal(remaining(), 40);
});

it('persists changes-only baselines, records no-change charges and stops at the exact budget', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ucl-recipe-'));
  const file = join(dir, 'ledger.db');
  try {
    const a = setup(t, file);
    const job = await a.api('/jobs', { ...draft, report_mode: 'changes_only' }, 201);
    const now = Date.parse(job.created_at);
    const path = '/jobs/' + job.job_id;
    assert.equal((await a.tick(now)).reported, 1);
    a.runtime.close();
    const b = setup(t, file, 0, a.key);
    // No incoming request after restart. Concurrent ticks race for one lease.
    const checks = await Promise.all([b.tick(now + hour), b.tick(now + hour)]);
    assert.equal(checks[0]!.unchanged + checks[1]!.unchanged, 1);
    assert.equal(b.signal.calls, 3);
    assert.equal(b.remaining(), 60);
    const interim = await b.api(path);
    assert.equal(interim.budget_slots_left, 1);
    assert.equal(interim.latest_version, 1);
    assert.equal(interim.last_outcome, 'NO_CHANGE');
    b.signal.ads = 2;
    assert.equal((await b.tick(now + hour * 2)).reported, 1);
    const status = await b.api(path);
    assert.equal(status.latest_version, 2);
    assert.equal(status.sample_count, 3);
    assert.equal(status.state, 'PAUSED_BUDGET_CAP');
    assert.equal(status.reports[0].claim_credits, 0);
    assert.equal(status.reports[1].claimed, false);
    const second = await b.api(path + '/reports/2/claim', {});
    assert.equal(second.change.kind, 'CHANGED');
    assert.deepEqual(second.change.comparison.numeric_deltas, {
      'channel_coverage.meta_active_ads': 1, 'channel_coverage.total_unique_ads': 1,
    });
    assert.equal(b.remaining(), 40);
    assert.equal((await b.api(path + '/resume', {}, 409)).error, 'PAUSED_BUDGET_CAP');
    assert.equal((await b.tick(now + hour * 3)).reported, 0);
    const metrics = b.runtime.creditLedger.recipeMetrics.snapshot().R03!;
    assert.equal(metrics.successes, 3);
    assert.equal(metrics.external_paid_calls, 0);
    assert.equal((await b.tick(now + hour * 72)).expired, 1);
    b.runtime.close();
    const db = new DatabaseSync(file);
    try {
      for (const table of ['monitor_recipe_jobs', 'monitor_runs', 'monitor_reports', 'monitor_report_changes']) {
        assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get()!.n, 0);
      }
      assert.equal(db.prepare('SELECT count(*) n FROM credit_events').get()!.n, 3);
    } finally { db.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('validates recipe targets, approved price, budget, scope, ownership and configuration before collection', async t => {
  const { api, runtime, remaining, signal, tick } = setup(t);
  const stranger = runtime.creditLedger.createAccount({ label: 'other', initialCredits: 50 }).rawKey;
  await api('/jobs', { ...draft, input: { samples: [] } }, 400);
  await api('/jobs', { ...draft, confirm_credits: undefined }, 400);
  await api('/jobs', { ...draft, max_credits: 19 }, 400);
  await api('/jobs', { ...draft, recipe_id: 'R12' }, 400);
  await api('/jobs', { ...draft, confirm_credits: 19 }, 409);
  await api('/preview', draft, 400);
  const job = await api('/jobs', draft, 201);
  const path = '/jobs/' + job.job_id;
  const now = Date.parse(job.created_at);
  await api(path, undefined, 404, stranger);
  assert.equal((await api(path + '/samples', { samples: [{ observed_at: job.created_at }] }, 409)).error, 'RECIPE_JOB_NO_UPLOADS');
  assert.equal((await api(path + '/pause', {})).state, 'paused');
  assert.equal((await tick(now)).reported, 0);
  await api(path + '/resume', {});
  runtime.recipeRunner = undefined;
  await api('/jobs', draft, 503);
  assert.equal((await tick(now + hour)).failed, 1);
  assert.equal((await api(path)).latest_version, 0);
  assert.equal(signal.calls, 0);
  assert.equal(remaining(), 100);
});

it('does not fetch when short of credits and rolls back a lost debit race', async t => {
  const { api, remaining, key, signal, tick, runtime } = setup(t, ':memory:', 20);
  const job = await api('/jobs', draft, 201);
  const now = Date.parse(job.created_at);
  signal.before = () => {
    assert.equal(runtime.creditLedger.debitCreditsByRawKey(key, 1, 'concurrent', 'test').ok, true);
  };
  assert.equal((await tick(now)).failed, 1);
  assert.equal(remaining(), 19);
  assert.equal((await tick(now + hour)).failed, 1);
  assert.equal(signal.calls, 3);
  const status = await api('/jobs/' + job.job_id);
  assert.equal(status.last_outcome, 'INSUFFICIENT_CREDITS');
  assert.equal(status.spent_credits, 0);
  assert.equal(status.sample_count, 0);
  assert.equal(status.reports.length, 0);
});

it('revokes an in-flight lease on pause before the recipe can publish or charge', async t => {
  const { api, signal, hash, store, remaining, tick } = setup(t);
  const job = await api('/jobs', draft, 201);
  const now = Date.parse(job.created_at);
  signal.before = () => { store.setPaused(hash, job.job_id, true, now); };
  assert.equal((await tick(now)).reported, 0);
  assert.equal(signal.calls, 3);
  assert.equal((await api('/jobs/' + job.job_id)).state, 'paused');
  assert.equal(remaining(), 100);
});

it('rolls back a report write failure along with the debit, metric and version', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ucl-recipe-rollback-'));
  const file = join(dir, 'ledger.db');
  const { api, remaining, runtime, tick } = setup(t, file);
  const db = new DatabaseSync(file);
  try {
    const job = await api('/jobs', draft, 201);
    const now = Date.parse(job.created_at);
    db.exec("CREATE TRIGGER break_report BEFORE INSERT ON monitor_reports BEGIN SELECT RAISE(ABORT, 'broken'); END");
    assert.equal((await tick(now)).failed, 1);
    assert.equal(remaining(), 100);
    assert.equal(db.prepare('SELECT count(*) n FROM credit_events').get()!.n, 0);
    assert.equal((await api('/jobs/' + job.job_id)).latest_version, 0);
    db.exec('DROP TRIGGER break_report');
    assert.equal((await tick(now + hour)).reported, 1);
    assert.equal(remaining(), 80);
    const metrics = runtime.creditLedger.recipeMetrics.snapshot().R03!;
    assert.equal(metrics.successes, 1);
    assert.equal(metrics.errors_503, 1);
  } finally {
    db.close();
    runtime.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

const targets = [
  ['competitor-ad-angle-tracker', 'R03', draft.input],
  ['geo-vs-seo-visibility-monitor', 'R04', { brand_domain: 'acme.test', queries: ['charging pad'], check_site_crawler_access: false }],
  ['saas-churn-trigger-digest', 'R07', { domain: 'acme.test' }],
  ['sec-rumor-earnings-clock', 'R08', { ticker: 'AAPL' }],
  ['patent-prior-art-timeline', 'R11', { query: 'wireless charging' }],
  ['funded-hiring-velocity-monitor', 'R12', { domain: 'acme.test' }],
] as const;

it('dispatches all six registry recipes through their real parsers with offline ingredient and SEC responses', async t => {
  const { api, runtime, tick, remaining } = setup(t, ':memory:', 500);
  const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const patent = { publication_number: 'US11303135B2', title: 'Wireless charging pad', priority_date: '2020-01-15',
    link: 'https://patents.google.com/patent/US11303135B2/en', assignee: 'ACME' };
  const proof: Record<string, unknown> = {
    facebook_ads: { ads: [{ id: '1', page_name: 'Acme', snapshot: { title: 'Acme pad' } }] },
    google_ads_company: { ads: [{ advertiser_name: 'Acme', id: 'ad-1', headline: 'Acme flagship' }] },
    google_ads_serp: { ads: [{ title: 'Acme sponsored', link: 'https://acme.test/pad' }] },
    google_search: { organic_results: [{ position: 1, link: 'https://acme.test/pad' }] },
    google_ai_overview: { text: 'Acme', sources: [{ url: 'https://acme.test/pad' }] },
    chatgpt_ask: { text: 'Acme', citations: [{ url: 'https://acme.test/pad' }] },
    g2_profile: { slug: 'acme', name: 'Acme', rating: 4.5, rating_scale: 5, review_count: 60 },
    similarweb_overview: { data: { domain: 'acme.test', monthlyVisits: 10000 } },
    reddit_search: { data: { posts: [] } },
    linkedin_company: { name: 'Acme', website: 'https://acme.test', employee_count: 25 },
    linkedin_jobs: { jobs: [{ company: 'Acme', job_id: '123', title: 'Buyer' }] },
    google_patents: { patents: [patent] },
    google_patents_serper: { data: { query: 'wireless charging', results: [{
      publicationNumber: patent.publication_number, title: patent.title, link: patent.link, assignee: 'ACME',
    }] } },
    sec_insider_trading: { cik: '320193', transactions: [{ transaction_date: day + ' Sale', insider: 'Director A',
      shares: '1,000', total: '$1,000', filing_url: 'https://www.sec.gov/Archives/edgar/data/320193/000114036126048649/xslF345X06/form4.xml' }] },
  };
  let broken = false;
  runtime.recipeRunner = async ingredientId => {
    if (broken || !proof[ingredientId]) throw Error('fixture unavailable');
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[ingredientId];
    return { ingredientId, provider: spec.provider, endpoint: spec.endpoint, route: spec.lockedRoute, usd: spec.unitUsd,
      cached: false, value: proof[ingredientId], fetchedAt: new Date().toISOString() };
  };
  runtime.recipePublicFetcher = async url => {
    const mock = (bodyText: string) => ({ ok: true, status: 200, truncated: false, finalUrl: url,
      contentType: 'application/json', bodyText });
    if (url.startsWith('https://api.crossref.org/')) return mock(JSON.stringify({ message: { items: [
      { DOI: '10.1000/wireless', title: ['Wireless charging pad design'], issued: { 'date-parts': [[2022, 7, 1]] } },
    ] } }));
    if (url === 'https://acme.test/careers') return mock('<a href="https://jobs.ashbyhq.com/acme">Jobs</a>');
    if (url.startsWith('https://api.ashbyhq.com/')) return mock(JSON.stringify({
      jobs: [{ id: 'job-1', title: 'Engineer', publishedAt: new Date().toISOString() }],
    }));
    if (!url.includes('.sec.gov/')) throw Error('optional source offline');
    const data = url.endsWith('company_tickers.json') ? { 0: { cik_str: 320193, ticker: 'AAPL' } } : {
      cik: '0000320193', name: 'Example Inc.', tickers: ['AAPL'], filings: { recent: {
        form: ['4'], filingDate: [day], accessionNumber: ['0001140361-26-048649'], primaryDocument: ['xslF345X06/form4.xml'],
      } },
    };
    return { ok: true, status: 200, truncated: false, finalUrl: url, contentType: 'application/json', bodyText: JSON.stringify(data) };
  };
  const catalog = await api('');
  assert.equal(catalog.recipe_runner_configured, true);
  const jobs = await Promise.all(targets.map(async ([slug, id, input]) => {
    const recipe = RECIPES.find(r => r.id === id)!;
    const info = catalog.products.find((m: { slug: string }) => m.slug === slug).recipe;
    assert.equal(info.id, id);
    assert.equal(info.route, recipe.routePath);
    assert.equal(info.credits_per_run, recipe.creditsPerCall);
    assert.ok(info.max_cost_per_run_usd <= recipe.priceUsd / 4);
    assert.deepEqual(info.job_example.input, recipe.inputExample);
    const job = await api('/jobs', { ...info.job_example, input, interval_hours: 1 }, 201);
    return { path: '/jobs/' + job.job_id, recipe };
  }));
  const now = Date.now();
  const result = await tick(now);
  const total = jobs.reduce((n, x) => n + x.recipe.creditsPerCall, 0);
  for (const { path, recipe } of jobs) {
    const status = await api(path);
    assert.equal(status.last_outcome, 'REPORTED', recipe.id);
    const first = await api(path + '/reports/1/claim', {});
    assert.equal(first.result.meta.recipe_id, recipe.id);
    assert.equal(first.credits_charged, 0);
    recipe.outputSchema.parse(first.result);
  }
  assert.equal(result.reported, 6);
  assert.equal(remaining(), 500 - total);
  broken = true;
  assert.equal((await tick(now + hour)).failed, 6);
  assert.equal(remaining(), 500 - total);
  for (const { recipe } of jobs) {
    const metric = runtime.creditLedger.recipeMetrics.snapshot()[recipe.id]!;
    assert.equal(metric.successes, 1);
    assert.equal(metric.errors_503, 1);
  }
});

it('creates, checks and claims a prepaid recipe through scoped MCP without a second charge', async t => {
  const { app, key, remaining, tick } = setup(t);
  async function invoke(name: string, args: object) {
    const res = await app.request('/mcp/monitors/' + product, {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + key },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
    assert.equal(res.status, 200);
    const rpc = await res.json() as { result: { structuredContent: Record<string, any> } };
    return rpc.result.structuredContent;
  }
  assert.equal((await invoke('create_monitor_job', { ...draft, confirm_credits: 8 })).error, 'PRICE_CONFIRMATION_REQUIRED');
  const { job_id } = await invoke('create_monitor_job', draft);
  assert.ok(job_id);
  assert.equal((await tick(Date.now())).reported, 1);
  const status = await invoke('get_monitor_job', { job_id });
  assert.equal(status.reports[0].claim_credits, 0);
  const claim = await invoke('claim_monitor_report', { job_id, version: 1, confirm_credits: 0 });
  assert.equal(claim.result.meta.recipe_id, 'R03');
  assert.equal(remaining(), 80);
});

it('discloses partial coverage without storing upstream exception text and compares restoration', async t => {
  const { api, tick, remaining, runtime } = setup(t);
  const success = runtime.recipeRunner!;
  let missing = true;
  runtime.recipeRunner = async (id, params) => {
    if (id !== 'google_ads_company') return success(id, params);
    if (missing) throw new Error('internal provider diagnostic');
    return success(id, params);
  };
  const job = await api('/jobs', { ...draft, report_mode: 'changes_only',
    input: { ...draft.input, brand_or_domain: 'acme.test', platforms: ['meta', 'google'] } }, 201);
  const now = Date.parse(job.created_at);
  assert.equal((await tick(now)).reported, 1);
  const path = '/jobs/' + job.job_id + '/reports/';
  const partial = await api(path + '1/claim', {});
  assert.equal(partial.coverage_complete, false);
  assert.ok(partial.result.coverage_gaps.length);
  assert.ok(partial.result.sources.some((s: {status: string}) => s.status === 'UNAVAILABLE'));
  assert.equal(JSON.stringify(partial).includes('internal provider diagnostic'), false);
  missing = false;
  assert.equal((await tick(now + hour)).reported, 1);
  const recovered = await api(path + '2/claim', {});
  assert.equal(recovered.change.kind, 'COVERAGE_RESTORED');
  assert.equal(recovered.coverage_complete, true);
  assert.equal(remaining(), 60);
});

it('opens an upload-only ledger without converting its plans, applying a recipe price or losing its claims', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ucl-monitor-upgrade-'));
  const file = join(dir, 'ledger.db');
  try {
    const old = setup(t, file);
    const sample = { observed_at: '2026-05-01T00:00:00Z', reports: [] };
    const job = await old.api('/jobs', {
      product: 'saas-churn-trigger-digest', input: { products: ['a', 'b'], samples: [sample] },
      report_mode: 'changes_only', max_credits: 24,
    }, 201);
    const path = '/jobs/' + job.job_id;
    const now = Date.parse(job.created_at);
    assert.equal((await old.tick(now)).reported, 1);
    const claim = await old.api(path + '/reports/1/claim', {});
    assert.equal(claim.credits_charged, 8);
    await old.api(path + '/pause', {});
    old.runtime.close();
    // Recreate the pre-v2 layout in this isolated fixture, preserving every
    // upload, preference, credit event and report in the existing tables.
    const db = new DatabaseSync(file);
    try { db.exec('DROP TABLE monitor_recipe_jobs'); } finally { db.close(); }
    const upgraded = setup(t, file, 0, old.key);
    const status = await upgraded.api(path);
    assert.equal(status.state, 'paused');
    assert.equal(status.report_mode, 'changes_only');
    assert.equal(status.credits_per_report, 8);
    assert.equal(status.recipe_id, null);
    assert.equal(status.reports[0].claimed, true);
    assert.equal(status.source, 'authorized_upload');
    assert.deepEqual((await upgraded.api(path + '/reports/1/claim', {})).result, claim.result);
    await upgraded.api(path + '/resume', {});
    assert.equal((await upgraded.tick(now + 24 * hour)).empty, 1);
    assert.equal(upgraded.signal.calls, 0);
    assert.equal(upgraded.remaining(), 92);
    upgraded.runtime.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it('prevents a restricted tool deployment from scheduling or running other recipes against a shared ledger', async t => {
  const { api, runtime, signal, tick, remaining } = setup(t);
  const job = await api('/jobs', draft, 201);
  const now = Date.parse(job.created_at);
  const original = process.env.UNITCOSTLAB_ENABLED_TOOLS;
  try {
    process.env.UNITCOSTLAB_ENABLED_TOOLS = RECIPES.find(r => r.id === 'R12')!.mcpName;
    const limited = new Hono();
    registerMonitorRoutes(limited, runtime, (_, next) => next());
    assert.equal((await limited.request(root)).status, 404);
    assert.equal((await tick(now)).reported, 0);
    assert.equal(signal.calls, 0);
    assert.equal(remaining(), 100);
  } finally {
    if (original === undefined) delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
    else process.env.UNITCOSTLAB_ENABLED_TOOLS = original;
  }
  assert.equal((await tick(now)).reported, 1);
});

it('does not publish or charge when a monitor has only one provider', async t => {
  const { api, tick, remaining } = setup(t);
  const job = await api('/jobs', { ...draft, input: { ...draft.input, platforms: ['meta'] } }, 201);
  assert.equal((await tick(Date.parse(job.created_at))).failed, 1);
  assert.equal((await api('/jobs/' + job.job_id)).sample_count, 0);
  assert.equal(remaining(), 100);
});
