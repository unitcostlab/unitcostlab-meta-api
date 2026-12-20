import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { APIFY_PPE_EVENT_NAME } from '../src/core/credits.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import {
  CITATION_FRESHNESS_SEO_METADATA,
  CitationFreshnessInputSchema,
  type CitationFreshnessOutput,
} from '../src/tools/citation-freshness-check/schema.js';
import {
  JOB_BOARD_VERIFY_SEO_METADATA,
  JobBoardVerifyInputSchema,
  type JobBoardVerifyOutput,
} from '../src/tools/job-board-verify/schema.js';
import {
  LOCAL_HOURS_HOLIDAY_SEO_METADATA,
  LocalHoursHolidayInputSchema,
  type LocalHoursHolidayOutput,
} from '../src/tools/local-hours-holiday-check/schema.js';
import {
  SAAS_PRICING_DIFF_SEO_METADATA,
  SaasPricingDiffInputSchema,
  type SaasPricingDiffOutput,
} from '../src/tools/saas-pricing-diff/schema.js';

process.env.LOG_SILENT = '1';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

describe('Matrix Expansion Official Tools (#13, #14, #17 and #18) — Engines, Live Fetch Guards & Four Shells', () => {
  describe('#13 SaaS Pricing Diff (/v1/saas-pricing-diff)', () => {
    let runtime: AppRuntime;
    let liveMode: 'ok' | 'down' = 'ok';

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        saasPricingPageFetcher: async (url) => {
          if (liveMode === 'down') {
            return { ok: false, status: 503, finalUrl: url, contentType: 'text/plain', bodyText: '', truncated: false };
          }
          return {
            ok: true,
            status: 200,
            finalUrl: url,
            contentType: 'text/html',
            bodyText: `<html><body>
              <h2>Starter</h2><p>$29/month per workspace</p><p>Up to 5,000 API calls</p>
              <h2>Growth</h2><p>$19/user/month</p><p>Up to 25,000 API calls</p>
            </body></html>`,
            truncated: false,
          };
        },
      });
    });

    after(() => runtime.close());

    it('Detects flat-to-per-seat shift and usage-quota shrinkflation with benchmark workload hike', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/saas-pricing-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SAAS_PRICING_DIFF_SEO_METADATA.inputExample),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as SaasPricingDiffOutput;
      assert.equal(out.verdict, 'SIGNIFICANT_EFFECTIVE_HIKE');
      assert.ok(out.summary.billing_unit_shifts_count >= 1);
      assert.ok(out.summary.limit_cuts_count >= 1);
      assert.ok((out.summary.max_effective_hike_pct ?? 0) > 25);
      assert.ok(out.detected_signals.length >= 1);
    });

    it('Supports live URL baseline snapshot, caches hits, blocks SSRF (400), and maps 503 outage to zero-charge 503', async () => {
      const app = createHttpApp(runtime);
      liveMode = 'ok';
      const first = await app.request('/v1/saas-pricing-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor_name: 'CloudOps',
          current: { pricing_url: 'https://pricing.example.com/plans' },
        }),
      });
      assert.equal(first.status, 200);
      const firstOut = (await first.json()) as SaasPricingDiffOutput;
      assert.equal(firstOut.verdict, 'BASELINE_READY');
      assert.equal(firstOut.meta.cache_hit, false);
      assert.ok(firstOut.summary.current_plan_count >= 1);

      const second = await app.request('/v1/saas-pricing-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor_name: 'CloudOps',
          current: { pricing_url: 'https://pricing.example.com/plans' },
        }),
      });
      assert.equal(second.status, 200);
      const secondOut = (await second.json()) as SaasPricingDiffOutput;
      assert.equal(secondOut.meta.cache_hit, true);

      const ssrf = await app.request('/v1/saas-pricing-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: { pricing_url: 'http://127.0.0.1/admin' } }),
      });
      assert.equal(ssrf.status, 400);

      liveMode = 'down';
      const outage = await app.request('/v1/saas-pricing-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: { pricing_url: 'https://down.example.com/pricing' } }),
      });
      assert.equal(outage.status, 503);
    });
  });

  describe('#14 Job Board Verify (/v1/job-board-verify)', () => {
    let runtime: AppRuntime;
    let atsMode: 'match' | 'empty' | 'down' = 'match';

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        atsBoardFetcher: async (url) => {
          if (atsMode === 'down') {
            return { ok: false, status: 503, finalUrl: url, contentType: 'text/plain', bodyText: '', truncated: false };
          }
          if (atsMode === 'empty') {
            return {
              ok: true,
              status: 200,
              finalUrl: url,
              contentType: 'application/json',
              bodyText: JSON.stringify({ jobs: [{ id: 99, title: 'Account Executive', location: { name: 'London' } }] }),
              truncated: false,
            };
          }
          return {
            ok: true,
            status: 200,
            finalUrl: url,
            contentType: 'application/json',
            bodyText: JSON.stringify({
              jobs: [
                {
                  id: 421,
                  title: 'Senior Platform Engineer',
                  location: { name: 'Remote - US (CA, NY, TX only)' },
                  absolute_url: 'https://boards.greenhouse.io/acme/jobs/421',
                  content: 'Must reside in US (CA, NY, TX). Overlap with US Eastern timezone (EST) required.',
                },
              ],
            }),
            truncated: false,
          };
        },
      });
    });

    after(() => runtime.close());

    it('Flags remote scope drift on offline snapshot and confirms live Greenhouse ATS match vs ghost job', async () => {
      const app = createHttpApp(runtime);
      const offline = await app.request('/v1/job-board-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(JOB_BOARD_VERIFY_SEO_METADATA.inputExample),
      });
      assert.equal(offline.status, 200);
      const offOut = (await offline.json()) as JobBoardVerifyOutput;
      assert.equal(offOut.verdict, 'ACTIVE_WITH_SCOPE_DRIFT');
      assert.ok(offOut.drift_flags.length >= 1);

      atsMode = 'match';
      const liveMatch = await app.request('/v1/job-board-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: 'Acme Corp',
          claimed_title: 'Senior Platform Engineer',
          claimed_remote_scope: 'remote_worldwide',
          ats_provider: 'greenhouse',
          ats_board_token: 'acme-match',
          include_live_lookup: true,
        }),
      });
      assert.equal(liveMatch.status, 200);
      const matchOut = (await liveMatch.json()) as JobBoardVerifyOutput;
      assert.equal(matchOut.meta.verification_source, 'greenhouse_api');
      assert.equal(matchOut.verdict, 'ACTIVE_WITH_SCOPE_DRIFT');
      assert.ok(matchOut.remote_boundaries.allowed_us_states.includes('CA'));

      atsMode = 'empty';
      const ghost = await app.request('/v1/job-board-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: 'Acme Corp',
          claimed_title: 'Principal Rust Compiler Engineer',
          ats_provider: 'greenhouse',
          ats_board_token: 'acme-ghost',
          include_live_lookup: true,
        }),
      });
      assert.equal(ghost.status, 200);
      const ghostOut = (await ghost.json()) as JobBoardVerifyOutput;
      assert.equal(ghostOut.verdict, 'NOT_FOUND_ON_VERIFIED_BOARD');

      atsMode = 'down';
      const errRes = await app.request('/v1/job-board-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: 'Acme Corp',
          claimed_title: 'Senior Platform Engineer',
          ats_provider: 'greenhouse',
          ats_board_token: 'acme-down',
          include_live_lookup: true,
        }),
      });
      assert.equal(errRes.status, 503);
    });
  });

  describe('#17 Citation Freshness Check (/v1/citation-freshness-check)', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        citationPageFetcher: async (url) => {
          if (url.includes('/gone')) {
            return { ok: false, status: 404, finalUrl: url, contentType: 'text/html', bodyText: 'Not Found', truncated: false };
          }
          return {
            ok: true,
            status: 200,
            finalUrl: url,
            contentType: 'text/html',
            bodyText: '<html><head><title>API Rate Limit Policy</title></head><body><p>Deprecated: endpoint removed. New quota is 120 rpm.</p></body></html>',
            truncated: false,
          };
        },
      });
    });

    after(() => runtime.close());

    it('Verifies offline fresh/drift/broken batch and runs live citation checks with SSRF blocking', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/citation-freshness-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(CITATION_FRESHNESS_SEO_METADATA.inputExample),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as CitationFreshnessOutput;
      assert.equal(out.overall_verdict, 'BROKEN_CITATIONS_DETECTED');
      assert.equal(out.summary.verified_fresh, 1);
      assert.equal(out.summary.drift_detected, 1);
      assert.equal(out.summary.link_broken, 1);

      const liveRes = await app.request('/v1/citation-freshness-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          include_live_fetch: true,
          citations: [
            {
              id: 'c1',
              url: 'https://docs.example.com/limits',
              expected_numbers: ['500'],
            },
            {
              id: 'c2',
              url: 'https://docs.example.com/gone',
            },
          ],
        }),
      });
      assert.equal(liveRes.status, 200);
      const liveOut = (await liveRes.json()) as CitationFreshnessOutput;
      assert.equal(liveOut.meta.live_fetches_executed, 2);
      assert.equal(liveOut.overall_verdict, 'BROKEN_CITATIONS_DETECTED');
      assert.ok(liveOut.results[0]!.flags.includes('RETRACTED_OR_DEPRECATED_NOTICE'));

      const ssrf = await app.request('/v1/citation-freshness-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          include_live_fetch: true,
          citations: [{ id: 'bad', url: 'http://10.0.0.1/secret' }],
        }),
      });
      assert.equal(ssrf.status, 400);
    });
  });

  describe('#18 Local Hours & Holiday Check (/v1/local-hours-holiday-check)', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        holidayApiFetcher: async (url) => ({
          ok: true,
          status: 200,
          finalUrl: url,
          contentType: 'application/json',
          bodyText: JSON.stringify([{ date: '2026-12-25', name: 'Christmas Day', localName: 'Christmas Day' }]),
          truncated: false,
        }),
      });
    });

    after(() => runtime.close());

    it('Flags official-vs-map schedule conflict and public holiday risk without falsely guaranteeing open', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/local-hours-holiday-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as LocalHoursHolidayOutput;
      assert.equal(out.verdict, 'SCHEDULE_CONFLICT_DETECTED');
      assert.equal(out.target_date_check.is_public_holiday, true);
      assert.ok(out.summary.conflict_days_count >= 1);

      const holidayOnly = await app.request('/v1/local-hours-holiday-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_name: 'Central Pharmacy',
          country_code: 'US',
          target_date: '2026-12-25',
          use_live_holiday_api: true,
          official_hours: { fri: '09:00-18:00' },
          map_hours: { fri: '09:00-18:00' },
        }),
      });
      assert.equal(holidayOnly.status, 200);
      const holOut = (await holidayOnly.json()) as LocalHoursHolidayOutput;
      assert.equal(holOut.verdict, 'HOLIDAY_VERIFICATION_REQUIRED');
      assert.equal(holOut.meta.holiday_source, 'live_nager_api');
    });
  });

  describe('Four-Shell Billing, x402, MCP, Idempotency, Metrics & Public Tasks for #13, #14, #17 and #18', () => {
    const mockFacilitator: FacilitatorClient = {
      async verify() {
        return { isValid: true, payer: '0x1111111111111111111111111111111111111111' };
      },
      async settle() {
        return {
          success: true,
          transaction: '0xdeadbeef',
          network: 'eip155:8453',
          payer: '0x1111111111111111111111111111111111111111',
        };
      },
      async getSupported() {
        return {
          kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
          extensions: ['bazaar'],
          signers: { 'eip155:*': ['0x0000000000000000000000000000000000000001'] },
        };
      },
    };

    const newToolCases = [
      { meta: SAAS_PRICING_DIFF_SEO_METADATA, schema: SaasPricingDiffInputSchema, expectedUsdc: '50000', credits: 5 },
      { meta: JOB_BOARD_VERIFY_SEO_METADATA, schema: JobBoardVerifyInputSchema, expectedUsdc: '60000', credits: 6 },
      { meta: CITATION_FRESHNESS_SEO_METADATA, schema: CitationFreshnessInputSchema, expectedUsdc: '50000', credits: 5 },
      { meta: LOCAL_HOURS_HOLIDAY_SEO_METADATA, schema: LocalHoursHolidayInputSchema, expectedUsdc: '30000', credits: 3 },
    ] as const;

    it('Enforces exact Stripe credits, x402 USDC 402 (with 400 before 402), idempotency 409, MCP PPE, and /metrics per-tool counters', async () => {
      const runtime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          auth: { required: true, stripeWebhookSecret: 'whsec_test', adminApiToken: 'adm_v15_test' },
          x402: {
            enabled: true,
            payTo: '0x2222222222222222222222222222222222222222',
            network: 'eip155:8453',
            facilitatorUrl: 'https://facilitator.payai.network',
            facilitatorApiKey: '',
            cdpApiKeyName: '',
            cdpApiKeyPrivateKey: '',
          },
        },
      });
      try {
        const acct = runtime.creditLedger.createAccount({ label: 'matrix-4tools', initialCredits: 50 });
        const app = createHttpApp(runtime, { x402FacilitatorClient: mockFacilitator, x402SyncOnStart: true });
        const authHeaders = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${acct.rawKey}`,
        };

        let expectedBalance = 50;
        for (const item of newToolCases) {
          // 1. Bad input returns 400 BEFORE 402 (zero charge)
          const bad = await app.request(item.meta.routePath, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          assert.equal(bad.status, 400, `Expected 400 before 402 on ${item.meta.routePath}`);

          // 2. Unpaid valid call returns x402 402 with exact USDC amount
          const unpaid = await app.request(item.meta.routePath, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.meta.inputExample),
          });
          assert.equal(unpaid.status, 402, `Expected 402 on ${item.meta.routePath}`);
          const decoded = JSON.parse(
            Buffer.from(unpaid.headers.get('payment-required')!, 'base64').toString('utf8'),
          ) as { accepts?: Array<{ amount?: string }> };
          assert.equal(decoded.accepts?.[0]?.amount, item.expectedUsdc);

          // 3. Paid Stripe credit call debits exact credits once; duplicate Idempotency-Key returns 409 ($0)
          const idemKey = `v15-idem-${item.meta.slug}`;
          const paid = await app.request(item.meta.routePath, {
            method: 'POST',
            headers: { ...authHeaders, 'Idempotency-Key': idemKey },
            body: JSON.stringify(item.meta.inputExample),
          });
          assert.equal(paid.status, 200, `Expected 200 on ${item.meta.routePath}`);
          expectedBalance -= item.credits;
          assert.equal(paid.headers.get('x-credits-charged'), String(item.credits));
          assert.equal(paid.headers.get('x-credits-remaining'), String(expectedBalance));

          const dup = await app.request(item.meta.routePath, {
            method: 'POST',
            headers: { ...authHeaders, 'Idempotency-Key': idemKey },
            body: JSON.stringify(item.meta.inputExample),
          });
          assert.equal(dup.status, 409, `Expected 409 duplicate idempotency on ${item.meta.routePath}`);
          assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, expectedBalance);
        }

        assert.equal(expectedBalance, 31);

        // 4. Apify Standby MCP fires exact unitcost-credit counts for #13, #14, #17 and #18
        const ppeCharges: Array<{ eventName: string; count: number }> = [];
        const standbyApp = createHttpApp(runtime, {
          apifyChargeFn: async ({ eventName, count }) => {
            ppeCharges.push({ eventName, count: count ?? 1 });
          },
        });
        for (const [idx, item] of newToolCases.entries()) {
          const mcpRes = await standbyApp.request('/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: idx + 1,
              method: 'tools/call',
              params: { name: item.meta.mcpName, arguments: item.meta.inputExample },
            }),
          });
          assert.equal(mcpRes.status, 200);
          const json = (await mcpRes.json()) as { result?: { isError?: boolean } };
          assert.notEqual(json.result?.isError, true, `MCP failed for ${item.meta.mcpName}`);
        }
        assert.deepEqual(
          ppeCharges,
          newToolCases.map((c) => ({ eventName: APIFY_PPE_EVENT_NAME, count: c.credits })),
        );

        // 5. /metrics exposes requestsByTool and bounded TTL caches
        const metricsRes = await app.request('/metrics', {
          headers: { Authorization: 'Bearer adm_v15_test' },
        });
        assert.equal(metricsRes.status, 200);
        const metricsJson = (await metricsRes.json()) as {
          metrics: { requestsByTool: Record<string, { total: number; success200: number; charged: number }> };
          caches: Record<string, unknown>;
        };
        for (const cacheKey of ['web_snapshots', 'ats_boards', 'holiday_calendars']) {
          assert.ok(cacheKey in metricsJson.caches, `Expected cache "${cacheKey}" in /metrics`);
        }
        for (const { meta } of newToolCases) {
          assert.ok((metricsJson.metrics.requestsByTool[meta.mcpName]?.charged ?? 0) >= 1, meta.slug);
        }
      } finally {
        runtime.close();
      }
    });

    it('Validates the #13, #14, #17 and #18 presets in the 79-task Apify manifest against their Zod schemas', () => {
      const publicTasksPath = path.join(ROOT_DIR, 'ops/apify-matrix/public-tasks.json');
      const parsed = JSON.parse(fs.readFileSync(publicTasksPath, 'utf8')) as {
        task_count: number;
        tasks: Array<{ input: { tool: string; payload: Record<string, unknown> } }>;
      };
      assert.equal(parsed.task_count, 117);
      assert.equal(parsed.tasks.length, 117);
      const expectedByTool = [4, 5, 3, 7];
      for (const [i, item] of newToolCases.entries()) {
        const matching = parsed.tasks.filter((t) => t.input.tool === item.meta.mcpName);
        assert.equal(matching.length, expectedByTool[i], item.meta.mcpName);
        for (const task of matching) {
          item.schema.parse(task.input.payload);
        }
      }
    });
  });
});
