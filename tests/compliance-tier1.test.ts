import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { serve } from '@hono/node-server';
import type { FacilitatorClient } from '@x402/core/server';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA, AppSdkPrivacyDiffInputSchema } from '../src/tools/app-sdk-privacy-diff/schema.js';
import { PROMO_PRICE_SEO_METADATA, PromoPriceComplianceInputSchema } from '../src/tools/promo-price-compliance/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  UsJobPostingComplianceInputSchema,
} from '../src/tools/us-job-posting-compliance/schema.js';

process.env.LOG_SILENT = '1';

describe('Tier-1 Compliance Meta-API Matrix (#6 US Job Posting, #7 Promo Price, #8 App SDK Privacy)', () => {
  let runtime: AppRuntime;

  before(() => {
    runtime = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        auth: {
          required: true,
          stripeWebhookSecret: 'whsec_tier1_test',
          adminApiToken: 'adm_tier1_test',
        },
      },
    });
  });

  after(() => {
    runtime.close();
  });

  describe('#6 POST /v1/us-job-posting-compliance', () => {
    it('Catches ATS-to-job-board drift (Greenhouse pay drop, LinkedIn OTE mixing & generic search URL) and isolates upcoming DE 2027-09-26', () => {
      const parsed = UsJobPostingComplianceInputSchema.parse(US_JOB_POSTING_SEO_METADATA.inputExample);
      const res = runtime.jobPostingComplianceService.evaluate(parsed);
      const out = res.output;

      assert.equal(out.verdict, 'HIGH_RISK_OMISSION');
      assert.equal(out.risk_level, 'HIGH');
      assert.equal(res.upstreamCostUsd, 0);

      // Delaware is upcoming as of 2026-12-20
      const de = out.jurisdiction_matrix.find((j) => j.code === 'DE');
      assert.ok(de);
      assert.equal(de.temporal_status, 'UPCOMING');
      assert.equal(de.coverage_status, 'UPCOMING_NOT_YET_IN_FORCE');
      assert.equal(de.effective_from, '2027-09-26');
      assert.ok((de.days_until_effective ?? 0) > 200);

      // Greenhouse dropped pay + benefits
      const gh = out.channel_diffs.find((c) => c.channel === 'greenhouse_api');
      assert.ok(gh);
      assert.equal(gh.status, 'COMPLIANCE_GAP');
      assert.ok(gh.drifts.some((d) => d.code === 'CHANNEL_PAY_DROPPED'));
      assert.ok(gh.drifts.some((d) => d.code === 'CHANNEL_BENEFITS_DROPPED'));

      // LinkedIn mixed OTE + pay value drift + generic URL
      const li = out.channel_diffs.find((c) => c.channel === 'linkedin');
      assert.ok(li);
      assert.equal(li.status, 'COMPLIANCE_GAP');
      assert.ok(li.drifts.some((d) => d.code === 'CHANNEL_PAY_VALUE_DRIFT'));
      assert.ok(li.drifts.some((d) => d.code === 'CHANNEL_OTE_MIXED_WITHOUT_BASE'));
      assert.ok(li.drifts.some((d) => d.code === 'CHANNEL_GENERIC_OR_REDIRECTED_URL'));
    });

    it('Activates Delaware automatically when as_of_date >= 2027-09-26 (temporal rule engine switch)', () => {
      const parsed = UsJobPostingComplianceInputSchema.parse({
        as_of_date: '2027-09-26',
        job_title: 'Warehouse Operations Supervisor',
        target_jurisdictions: ['DE'],
        employer_headcount_total: 40,
        employer_headcount_by_state: { DE: 15 },
        source_job: {
          pay_min: 75000,
          pay_max: 90000,
          has_benefits_summary: true,
        },
      });
      const out = runtime.jobPostingComplianceService.evaluate(parsed).output;
      const de = out.jurisdiction_matrix.find((j) => j.code === 'DE');
      assert.ok(de);
      assert.equal(de.temporal_status, 'ACTIVE');
      assert.equal(de.coverage_status, 'COVERED');
      assert.equal(de.required_in_posting.pay_range, true);
      assert.equal(de.required_in_posting.benefits, true);
      assert.equal(out.verdict, 'COMPLIANT_ON_SUPPLIED_FACTS');
    });

    it('Honors WA single fixed-rate figure, NY incidental remote nexus, unauthorized third-party scrape exclusion & CT/NV/RI stage triggers', () => {
      const parsed = UsJobPostingComplianceInputSchema.parse({
        as_of_date: '2026-12-20',
        job_title: 'Account Executive (Remote)',
        target_jurisdictions: ['WA', 'NY', 'CT', 'NV', 'RI'],
        is_remote: true,
        remote_eligible_states: ['WA', 'CT', 'NV', 'RI'],
        ny_presence_is_incidental_only: true,
        employer_headcount_total: 50,
        employer_headcount_by_state: { WA: 10 },
        source_job: {
          pay_min: 115000,
          pay_max: 115000,
          is_fixed_pay: true,
          pay_basis: 'base_only',
          has_benefits_summary: true,
        },
        published_variants: [
          {
            channel: 'unauthorized_scraper_board',
            is_authorized_by_employer: false,
            pay_min: null,
            pay_max: null,
          },
        ],
      });
      const out = runtime.jobPostingComplianceService.evaluate(parsed).output;

      // Single fixed pay accepted (INFO only, never an error)
      assert.ok(out.source_findings.some((f) => f.code === 'FIXED_RATE_DISCLOSURE_ACCEPTED' && f.severity === 'INFO'));
      assert.ok(!out.source_findings.some((f) => f.code === 'OPEN_ENDED_PAY_RANGE'));

      // NY incidental remote presence -> INCIDENTAL_NEXUS_REVIEW + missing fact prompt
      const ny = out.jurisdiction_matrix.find((j) => j.code === 'NY');
      assert.equal(ny?.coverage_status, 'INCIDENTAL_NEXUS_REVIEW');
      assert.ok(out.missing_facts.some((m) => m.includes('NY nexus confirmation')));

      // CT/NV/RI are stage-trigger-only (not public posting mandates)
      for (const st of ['CT', 'NV', 'RI']) {
        const j = out.jurisdiction_matrix.find((item) => item.code === st);
        assert.equal(j?.coverage_status, 'STAGE_TRIGGER_ONLY');
        assert.equal(j?.required_in_posting.pay_range, false);
      }

      // Unauthorized scrape returns UNAUTHORIZED_REPOST_NOTE instead of employer COMPLIANCE_GAP
      assert.equal(out.channel_diffs[0]?.status, 'UNAUTHORIZED_REPOST_NOTE');
      assert.equal(out.verdict, 'COMPLIANT_ON_SUPPLIED_FACTS');
    });

    it('Surfaces missing_facts and NEEDS_FACTS_VERIFICATION when employer headcount is omitted instead of falsely accusing illegality', () => {
      const parsed = UsJobPostingComplianceInputSchema.parse({
        as_of_date: '2026-12-20',
        job_title: 'Product Designer',
        target_jurisdictions: ['CA', 'MA'],
        source_job: {
          pay_min: 140000,
          pay_max: 170000,
          has_benefits_summary: true,
        },
      });
      const out = runtime.jobPostingComplianceService.evaluate(parsed).output;
      assert.equal(out.verdict, 'NEEDS_FACTS_VERIFICATION');
      assert.ok(out.missing_facts.some((f) => f.includes('employer_headcount_total')));
      assert.ok(out.missing_facts.some((f) => f.includes('employer_headcount_by_state.CA')));
    });

    it('Rejects invalid pay_min > pay_max and impossible ISO dates (2026-02-30)', () => {
      assert.throws(() =>
        UsJobPostingComplianceInputSchema.parse({
          job_title: 'Engineer',
          target_jurisdictions: ['CA'],
          source_job: { pay_min: 200000, pay_max: 150000 },
        }),
      );
      assert.throws(() =>
        UsJobPostingComplianceInputSchema.parse({
          as_of_date: '2026-02-30',
          job_title: 'Engineer',
          target_jurisdictions: ['CA'],
          source_job: { pay_min: 100000, pay_max: 150000 },
        }),
      );
    });
  });

  describe('#7 POST /v1/promo-price-compliance', () => {
    it('Enforces CJEU Case C-330/23 (Aldi Süd) exact discount cap & isolates cross-channel prices', () => {
      const parsed = PromoPriceComplianceInputSchema.parse(PROMO_PRICE_SEO_METADATA.inputExample);
      const res = runtime.promoPriceComplianceService.evaluate(parsed);
      const out = res.output;

      assert.equal(res.upstreamCostUsd, 0);
      assert.equal(out.verdict, 'NON_COMPLIANT');
      assert.equal(out.risk_level, 'CRITICAL');

      // FR €65 must NOT pollute DE €80 prior lowest
      assert.equal(out.channel_audit.ignored_other_channel_points, 1);
      assert.equal(out.price_math.statutory_prior_lowest_price, 80);
      assert.equal(out.price_math.statutory_prior_lowest_date, '2026-12-02');
      assert.equal(out.price_math.max_legal_discount_pct, 10);
      assert.equal(out.price_math.max_legal_discount_amount, 8);
      assert.equal(out.price_math.discount_pct_overstatement, 18);

      assert.ok(out.findings.some((f) => f.code === 'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION'));
      assert.ok(out.findings.some((f) => f.code === 'EU_OMNIBUS_PRIOR_PRICE_MISMATCH'));
      assert.equal(out.compliant_display_payload.recommended_reference_price, 80);
      assert.equal(out.compliant_display_payload.recommended_max_discount_pct, 10);
    });

    it('Checks an incomplete continuous-sale record without assuming a defined French campaign period', () => {
      const baseReq = {
        channel_id: 'eu_webshop',
        promo_start_date: '2026-12-20',
        promo_price: 60,
        claimed_reference_price: 100,
        claimed_discount_pct: 40,
        is_progressive_reduction: true,
        progressive_campaign_start_date: '2026-12-10',
        price_history: [
          { date: '2026-11-25', price: 100, channel_id: 'eu_webshop' },
          { date: '2026-12-10', price: 80, channel_id: 'eu_webshop', is_promo: true },
        ],
      };

      const deOut = runtime.promoPriceComplianceService.evaluate(
        PromoPriceComplianceInputSchema.parse({ ...baseReq, jurisdiction: 'EU_DE' }),
      ).output;
      assert.equal(deOut.verdict, 'COMPLIANT');
      assert.equal(deOut.release_gate.decision, 'REVIEW', 'A possible anchor does not prove complete coverage');
      assert.equal(deOut.price_math.statutory_prior_lowest_price, 100);
      assert.ok(deOut.findings.some((f) => f.code === 'PROGRESSIVE_REDUCTION_ANCHOR_APPLIED'));

      const frOut = runtime.promoPriceComplianceService.evaluate(
        PromoPriceComplianceInputSchema.parse({ ...baseReq, jurisdiction: 'EU_FR' }),
      ).output;
      assert.equal(frOut.verdict, 'NON_COMPLIANT');
      assert.equal(frOut.release_gate.decision, 'REVIEW', 'The French exception needs a defined period');
      assert.equal(frOut.price_math.statutory_prior_lowest_price, 80);
      assert.ok(frOut.findings.some((f) => f.code === 'MEMBER_STATE_PROGRESSIVE_REDUCTION_DISALLOWED'));
      assert.ok(frOut.findings.some((f) => f.code === 'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION'));
    });

    it('Applies scope exemptions accurately (digital_content_or_service exempt in EU_DE, in-scope in EU_PL; perishables exempt in EU_DE)', () => {
      const deDigital = runtime.promoPriceComplianceService.evaluate(
        PromoPriceComplianceInputSchema.parse({
          jurisdiction: 'EU_DE',
          product_type: 'digital_content_or_service',
          promo_start_date: '2026-12-20',
          promo_price: 19,
          price_history: [{ date: '2026-12-01', price: 29 }],
        }),
      ).output;
      assert.equal(deDigital.verdict, 'EXEMPT_OR_OUT_OF_SCOPE');
      assert.equal(deDigital.regime_summary.scope_status, 'EXEMPT_OR_OUT_OF_SCOPE');

      const plDigital = runtime.promoPriceComplianceService.evaluate(
        PromoPriceComplianceInputSchema.parse({
          jurisdiction: 'EU_PL',
          product_type: 'digital_content_or_service',
          promo_start_date: '2026-12-20',
          promo_price: 25,
          claimed_reference_price: 40,
          claimed_discount_pct: 37.5,
          price_history: [{ date: '2026-12-01', price: 29 }],
        }),
      ).output;
      assert.equal(plDigital.regime_summary.scope_status, 'IN_SCOPE');
      assert.equal(plDigital.verdict, 'NON_COMPLIANT');

      const dePerishable = runtime.promoPriceComplianceService.evaluate(
        PromoPriceComplianceInputSchema.parse({
          jurisdiction: 'EU_DE',
          product_type: 'perishable_goods',
          promo_start_date: '2026-12-20',
          promo_price: 3.5,
          price_history: [{ date: '2026-12-10', price: 5 }],
        }),
      ).output;
      assert.equal(dePerishable.verdict, 'EXEMPT_OR_OUT_OF_SCOPE');
    });

    it('Flags California three-month evidence gaps and emits the vacated FTC negative option alert', () => {
      const caOut = runtime.promoPriceComplianceService.evaluate(
        PromoPriceComplianceInputSchema.parse({
          jurisdiction: 'US_CA',
          currency: 'USD',
          offer_type: 'subscription_intro',
          promo_start_date: '2026-12-20',
          promo_price: 49,
          claimed_reference_price: 99,
          claimed_discount_pct: 50,
          price_history: [{ date: '2026-11-15', price: 79 }],
        }),
      ).output;

      assert.equal(caOut.verdict, 'NON_COMPLIANT');
      assert.ok(caOut.findings.some((f) => f.code === 'US_CA_17501_INFLATED_FORMER_PRICE'));
      assert.ok(caOut.findings.some((f) => f.code === 'US_CA_90DAY_PREVAILING_PRICE_GAP'));
      assert.ok(
        caOut.temporal_alerts.some(
          (a) => a.code === 'FTC_2024_NEGATIVE_OPTION_VACATED' && a.status === 'VACATED_OR_REPEALED',
        ),
      );
    });
  });

  describe('#8 POST /v1/app-sdk-privacy-diff', () => {
    it('Parses Podfile.lock diff, flags Apple mandatory PrivacyInfo.xcprivacy SDKs, Required Reason API gaps, ATT conflict & dual-store deltas', () => {
      const parsed = AppSdkPrivacyDiffInputSchema.parse(APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample);
      const res = runtime.appSdkPrivacyDiffService.evaluate(parsed);
      const out = res.output;

      assert.equal(res.upstreamCostUsd, 0);
      assert.equal(out.verdict, 'APPLE_MANIFEST_OR_STORE_BLOCKER');
      assert.equal(out.risk_level, 'CRITICAL');
      assert.equal(out.dependency_diff.detected_format, 'podfile_lock');
      assert.equal(out.dependency_diff.added_sdks.length, 2);
      assert.equal(out.dependency_diff.upgraded_sdks.length, 1);

      // Apple names the actual bundled SDKs. A privacy risk signal alone cannot put an SDK on its list.
      assert.ok(out.apple_manifest_audit.mandatory_manifest_sdks.length >= 3);
      assert.deepEqual(out.apple_manifest_audit.mandatory_manifest_sdks.map(s => s.sdk_name).sort(),
        ['Alamofire', 'FirebaseCrashlytics', 'SnapKit']);
      assert.ok(out.apple_manifest_audit.missing_required_reason_apis.includes('NSPrivacyAccessedAPICategoryUserDefaults'));
      assert.ok(out.apple_manifest_audit.att_tracking_review_sdks.includes('AppsFlyerFramework'));

      assert.ok(out.findings.some((f) => f.code === 'APPLE_MANDATORY_SDK_PRIVACY_MANIFEST_ADDED'));
      assert.ok(out.findings.some((f) => f.code === 'IOS_REQUIRED_REASON_API_GAP'));
      assert.ok(out.findings.some((f) => f.code === 'IOS_TRACKING_DECLARATION_CONFLICT_RISK'));
      assert.ok(out.findings.some((f) => f.code === 'APPLE_APP_PRIVACY_DELTA_DETECTED'));
      assert.ok(out.findings.some((f) => f.code === 'GOOGLE_PLAY_DATA_SAFETY_DELTA_DETECTED'));
      assert.ok(out.config_verification_notes.length >= 2);
    });

    it('Parses Package.resolved (SPM), Gradle, pubspec.lock and detects cross-store parity warnings & unrecognized SDKs', () => {
      // 1. SPM Package.resolved
      const spmOut = runtime.appSdkPrivacyDiffService.evaluate(
        AppSdkPrivacyDiffInputSchema.parse({
          platform: 'ios',
          lockfile_format: 'auto',
          new_lockfile_text: JSON.stringify({
            pins: [
              { identity: 'firebase-ios-sdk', state: { version: '11.4.0' } },
              { identity: 'custom-internal-chart-kit', state: { version: '1.0.0' } },
            ],
          }),
        }),
      ).output;
      assert.equal(spmOut.dependency_diff.detected_format, 'package_resolved');
      assert.ok(spmOut.dependency_diff.unrecognized_added_sdks.includes('custom-internal-chart-kit'));
      assert.ok(spmOut.findings.some((f) => f.code === 'UNRECOGNIZED_ADDED_SDKS_MANUAL_REVIEW'));

      // 2. Gradle + cross-store parity check (Device ID declared on Apple only)
      const gradleOut = runtime.appSdkPrivacyDiffService.evaluate(
        AppSdkPrivacyDiffInputSchema.parse({
          platform: 'cross_platform',
          lockfile_format: 'auto',
          new_lockfile_text: [
            '# Gradle lockfile',
            'com.google.firebase:firebase-analytics:22.1.0=releaseRuntimeClasspath',
            'com.appsflyer:af-android-sdk:6.15.0=releaseRuntimeClasspath',
          ].join('\n'),
          current_apple_app_privacy: ['Identifiers > Device ID'],
          current_google_play_data_safety: [],
        }),
      ).output;
      assert.equal(gradleOut.dependency_diff.detected_format, 'gradle');
      assert.ok(
        gradleOut.store_declaration_deltas.cross_store_parity_warnings.some(
          (w) => w.code === 'CROSS_STORE_DEVICE_ID_PARITY_GAP',
        ),
      );

      // 3. Flutter pubspec.lock
      const flutterOut = runtime.appSdkPrivacyDiffService.evaluate(
        AppSdkPrivacyDiffInputSchema.parse({
          platform: 'cross_platform',
          lockfile_format: 'auto',
          new_lockfile_text: [
            'packages:',
            '  sentry_flutter:',
            '    dependency: "direct main"',
            '    version: "8.9.0"',
          ].join('\n'),
        }),
      ).output;
      assert.equal(flutterOut.dependency_diff.detected_format, 'pubspec_lock');
      assert.equal(flutterOut.dependency_diff.added_sdks[0]?.matched_rule_id, 'sentry');
    });

    it('Rejects request with neither new_sdks nor new_lockfile_text', () => {
      assert.throws(() => AppSdkPrivacyDiffInputSchema.parse({ platform: 'ios' }));
    });
  });

  describe('End-to-End 4-Shell Billing & Discovery (#6, #7, #8)', () => {
    it('REST Stripe billing debits 12 credits each for #6/#7/#8 and guarantees 0 debit on 400 validation errors', async () => {
      const app = createHttpApp(runtime);
      const acct = runtime.creditLedger.createAccount({ label: 'tier1-buyer', initialCredits: 36 });
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${acct.rawKey}`,
      };

      // Invalid #6 -> 400, 0 debit (stays 36)
      const bad6 = await app.request('/v1/us-job-posting-compliance', {
        method: 'POST',
        headers,
        body: JSON.stringify({ job_title: 'Dev', target_jurisdictions: ['CA'], source_job: { pay_min: 200, pay_max: 100 } }),
      });
      assert.equal(bad6.status, 400);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 36);

      // Valid #6 -> 12 credits (36 -> 24)
      const ok6 = await app.request('/v1/us-job-posting-compliance', {
        method: 'POST',
        headers,
        body: JSON.stringify(US_JOB_POSTING_SEO_METADATA.inputExample),
      });
      assert.equal(ok6.status, 200);
      assert.equal(ok6.headers.get('x-credits-charged'), '12');
      assert.equal(ok6.headers.get('x-credits-remaining'), '24');

      // Valid #7 -> 12 credits (24 -> 12)
      const ok7 = await app.request('/v1/promo-price-compliance', {
        method: 'POST',
        headers,
        body: JSON.stringify(PROMO_PRICE_SEO_METADATA.inputExample),
      });
      assert.equal(ok7.status, 200);
      assert.equal(ok7.headers.get('x-credits-charged'), '12');
      assert.equal(ok7.headers.get('x-credits-remaining'), '12');

      // Invalid #8 -> 400, 0 debit (stays 12)
      const bad8 = await app.request('/v1/app-sdk-privacy-diff', {
        method: 'POST',
        headers,
        body: JSON.stringify({ platform: 'ios' }),
      });
      assert.equal(bad8.status, 400);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 12);

      // Valid #8 -> 12 credits (12 -> 0)
      const ok8 = await app.request('/v1/app-sdk-privacy-diff', {
        method: 'POST',
        headers,
        body: JSON.stringify(APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample),
      });
      assert.equal(ok8.status, 200);
      assert.equal(ok8.headers.get('x-credits-charged'), '12');
      assert.equal(ok8.headers.get('x-credits-remaining'), '0');
    });

    it('Remote MCP /mcp executes #6/#7/#8 and fires Apify PPE count=12 strictly on success', async () => {
      const charged: Array<{ eventName: string; count: number }> = [];
      const openRuntime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
      try {
        const app = createHttpApp(openRuntime, {
          apifyChargeFn: async ({ eventName, count }) => {
            charged.push({ eventName, count: count ?? 1 });
          },
        });
        const mcpHeaders = {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        };

        for (const [id, name, args] of [
          [10, 'check_us_job_posting_compliance', US_JOB_POSTING_SEO_METADATA.inputExample],
          [11, 'check_promo_price_compliance', PROMO_PRICE_SEO_METADATA.inputExample],
          [12, 'check_app_sdk_privacy_diff', APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample],
        ] as const) {
          const res = await app.request('/mcp', {
            method: 'POST',
            headers: mcpHeaders,
            body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }),
          });
          assert.equal(res.status, 200);
          const json = (await res.json()) as { result?: { isError?: boolean } };
          assert.notEqual(json.result?.isError, true, `Expected MCP tool ${name} to succeed`);
        }

        assert.deepEqual(charged, [
          { eventName: 'unitcost-credit', count: 12 },
          { eventName: 'unitcost-credit', count: 12 },
          { eventName: 'unitcost-credit', count: 12 },
        ]);
      } finally {
        openRuntime.close();
      }
    });

    it('x402 middleware prices #6/#7/#8 at $0.12 (120000 Base USDC) with Bazaar discovery and returns 400 BEFORE 402 on bad input', async (t) => {
      let settlements = 0;
      const mockFacilitator: FacilitatorClient = {
        async verify() {
          return { isValid: true, payer: '0x1111111111111111111111111111111111111111' };
        },
        async settle() {
          settlements++;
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

      const xRuntime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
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
        const app = createHttpApp(xRuntime, { x402FacilitatorClient: mockFacilitator, x402SyncOnStart: true });
        // In-memory requests cannot detect an oversized PAYMENT-REQUIRED header.
        const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 });
        t.after(() => new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())));
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address === 'object');

        // Invalid payload must return 400 BEFORE 402
        const badPromo = await app.request('/v1/promo-price-compliance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ promo_start_date: 'not-a-date', promo_price: -5 }),
        });
        assert.equal(badPromo.status, 400);

        // Valid unpaid calls return 402 with 120000 Base USDC + Bazaar extension
        for (const [path, body] of [
          ['/v1/us-job-posting-compliance', US_JOB_POSTING_SEO_METADATA.inputExample],
          ['/v1/promo-price-compliance', PROMO_PRICE_SEO_METADATA.inputExample],
          ['/v1/app-sdk-privacy-diff', APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample],
        ] as const) {
          const res = await app.request(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          assert.equal(res.status, 402, `Expected 402 for ${path}`);
          const decoded = JSON.parse(
            Buffer.from(res.headers.get('payment-required')!, 'base64').toString('utf8'),
          ) as { accepts?: Array<{ amount?: string; network?: string }>; resource: unknown; extensions?: Record<string, unknown> };
          assert.equal(decoded.accepts?.[0]?.network, 'eip155:8453');
          assert.equal(decoded.accepts?.[0]?.amount, '120000');
          assert.ok(decoded.extensions && 'bazaar' in decoded.extensions);
          const status = await new Promise<number | undefined>((resolve, reject) => {
            const req = request({
              host: '127.0.0.1', port: address.port, path, method: 'POST', agent: false,
              headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000),
            }, response => {
              response.resume();
              resolve(response.statusCode);
            });
            req.on('error', reject);
            req.end(JSON.stringify(body));
          });
          assert.equal(status, 402, 'The full Bazaar challenge must reach a standard HTTP client');
          const proof = { x402Version: 2, accepted: decoded.accepts![0], resource: decoded.resource, payload: {} };
          const paid = await app.request(path, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Payment-Signature': Buffer.from(JSON.stringify(proof)).toString('base64'),
            },
            body: JSON.stringify(body),
          });
          assert.equal(paid.status, 200);
          assert.ok(paid.headers.has('payment-response'));
          assert.equal(paid.headers.get('x-release-decision'), 'BLOCK');
          assert.equal((await paid.json() as { release_gate: { decision: string } }).release_gate.decision, 'BLOCK');
        }
        assert.equal(settlements, 3);
        assert.equal(xRuntime.metrics.chargedByChannel.x402, 3);
      } finally {
        xRuntime.close();
      }
    });
  });
});
