import assert from 'node:assert/strict';
import { it } from 'node:test';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { JOB_BOARD_VERIFY_SEO_METADATA, type JobBoardVerifyOutput } from '../src/tools/job-board-verify/schema.js';

const post = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
  body: JSON.stringify(body),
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
    app.request('/v1/combos/retired', post({})), app.request('/combos/catalog'),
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
