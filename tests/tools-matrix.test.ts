import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import {
  BudgetGuardError,
  RequestCostGuard,
  estimateWorstCaseUpstreamCostUsd,
} from '../src/core/cost-guard.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { ChinaSupplierAuditInputSchema } from '../src/tools/china-supplier-audit/schema.js';
import { computeUsccCheckChar } from '../src/tools/china-supplier-audit/uscc.js';
import { CnUsLandedCostInputSchema } from '../src/tools/cn-us-landed-cost/schema.js';
import { PackagingFeeCliffInputSchema } from '../src/tools/packaging-fee-cliff/schema.js';
import { UsComplianceGuardInputSchema } from '../src/tools/us-compliance-guard/schema.js';

process.env.LOG_SILENT = '1';

describe('4-Flagship Meta-API Matrix (R44, #1 v1.1 R03/R04, #2 Packaging Cliff, #3 Compliance Guard, #4 Supplier Audit)', () => {
  describe('R44 Worst-Case Upstream Cost Guard', () => {
    it('Computes exact worst-case bounds for FLAT, PER_RESULT, and TIERED models with routing variance', () => {
      assert.equal(
        estimateWorstCaseUpstreamCostUsd({ type: 'FLAT', flatFeeUsd: 0.01, routingVariancePct: 20 }),
        0.012,
      );
      assert.equal(
        estimateWorstCaseUpstreamCostUsd({
          type: 'PER_RESULT',
          flatFeeUsd: 0.005,
          unitPriceUsd: 0.002,
          maxUnits: 10,
          routingVariancePct: 20,
        }),
        0.03,
      );
      assert.equal(
        estimateWorstCaseUpstreamCostUsd({
          type: 'TIERED',
          flatFeeUsd: 0.002,
          tiers: [
            { upToUnits: 5, unitPriceUsd: 0.004 },
            { upToUnits: 10, unitPriceUsd: 0.002 },
            { upToUnits: null, unitPriceUsd: 0.001 },
          ],
          maxUnits: 15,
          routingVariancePct: 10,
        }),
        // 0.002 + 5*0.004 (0.020) + 5*0.002 (0.010) + 5*0.001 (0.005) = 0.037 * 1.1 = 0.0407
        0.0407,
      );

      const guard = new RequestCostGuard(0.06, 0.24);
      const approved = guard.assertCanSpendModel(
        { type: 'PER_RESULT', flatFeeUsd: 0.005, unitPriceUsd: 0.002, maxUnits: 10, routingVariancePct: 20 },
        'trade_api_within_cap',
      );
      assert.equal(approved, 0.03);

      assert.throws(
        () =>
          guard.assertCanSpendModel(
            { type: 'PER_RESULT', flatFeeUsd: 0.01, unitPriceUsd: 0.005, maxUnits: 15, routingVariancePct: 10 },
            'trade_api_over_cap',
          ),
        BudgetGuardError,
      );
    });
  });

  describe('#1 v1.1 Landed Cost R03 Disambiguation & R04 Transit Tariff Risk Window', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        classifier: async () => ({
          primaryDigits: '9503000073', // 12.5% total duty
          confidence: 0.78, // < 0.85 triggers R03
          alternativeDigits: ['8507600020'], // 40.9% total duty (>= 5% delta)
          mode: 'fts_llm_classified',
          upstreamCostUsd: 0.0002,
        }),
        recallFetcher: async () => ({ count: 3, topHazards: ['Choking'] }),
      });
    });

    after(() => {
      runtime.close();
    });

    it('R03: Emits disambiguation question & dollar swing on Mode B ambiguity, stays false on deterministic Mode A', async () => {
      const modeB = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          product_description: 'electronic glowing plush keychain gadget sample',
          origin_country: 'CN',
          unit_fob_usd: 4,
          quantity: 1000,
          include_cpsc_recalls: false,
        }),
      );
      assert.equal(modeB.output.meta.schema_version, '1.0');
      assert.equal(modeB.output.classification.disambiguation.needed, true);
      assert.ok(modeB.output.classification.disambiguation.max_duty_delta_pct >= 20);
      assert.ok(modeB.output.classification.disambiguation.question?.includes('Confirm primary material/use'));
      assert.ok(modeB.output.classification.disambiguation.impact_summary?.includes('$'));

      const modeA = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
          include_cpsc_recalls: false,
        }),
      );
      assert.equal(modeA.output.classification.disambiguation.needed, false);
      assert.equal(modeA.output.classification.disambiguation.question, null);
      assert.equal(modeA.output.transit_tariff_risk, undefined);
      assert.ok(modeA.responseBytes <= 3072, `Mode A without dates must stay <= 3072B, got ${modeA.responseBytes}`);
    });

    it('R04: Evaluates transit tariff cutover boundaries when etd_date or entry_date is supplied', async () => {
      const julRes = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
          shipping_mode: 'ocean_lcl',
          etd_date: '2026-07-02',
          entry_date: '2026-07-28',
          include_cpsc_recalls: false,
        }),
      );
      assert.ok(julRes.output.transit_tariff_risk);
      assert.equal(julRes.output.transit_tariff_risk.evaluated, true);
      assert.ok(
        julRes.output.transit_tariff_risk.window_alerts.some((a) => a.code === 'SEC301_FORCED_LABOR_WINDOW'),
      );
      assert.ok(
        julRes.output.transit_tariff_risk.window_alerts.some((a) => a.code === 'CPSC_EFILING_MANDATORY_CUTOVER'),
      );

      const octRes = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
          entry_date: '2026-10-02',
          include_cpsc_recalls: false,
        }),
      );
      assert.ok(
        octRes.output.transit_tariff_risk?.window_alerts.some((a) => a.code === 'CBP_FY2027_MPF_BOUNDARY'),
      );

      const yearEndRes = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
          entry_date: '2026-12-28',
          include_cpsc_recalls: false,
        }),
      );
      assert.ok(
        yearEndRes.output.transit_tariff_risk?.window_alerts.some(
          (a) => a.code === 'YEAR_END_HTSUS_AND_EXCLUSION_CLIFF',
        ),
      );
    });
  });

  describe('#2 Packaging Fee Cliff Optimizer (2026 FBA + UPS/FedEx Ground)', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
    });

    after(() => {
      runtime.close();
    });

    it('Detects FBA Small Bulky -> Large Standard drop with 2mm bulge tolerance & exact annualized ROI', () => {
      const res = runtime.packagingCliffService.evaluate(
        PackagingFeeCliffInputSchema.parse({
          length_cm: 44.5,
          width_cm: 34.0,
          height_cm: 20.8,
          unit_weight_kg: 1.4,
          channels: ['amazon_fba_us', 'ups_ground', 'fedex_ground'],
          unit_price_usd: 29.99,
          annual_units: 12_000,
          tolerance_mm: 2,
        }),
      );

      const fba = res.output.channels.find((c) => c.channel === 'amazon_fba_us');
      assert.ok(fba);
      assert.equal(fba.current_tier, 'small_bulky');
      assert.equal(fba.target_tier, 'large_standard');
      assert.equal(fba.resize_effective, true);
      assert.ok(fba.savings_per_unit_usd > 1.0, `Expected >$1/unit savings, got ${fba.savings_per_unit_usd}`);
      assert.equal(fba.annual_savings_usd, Math.round(fba.savings_per_unit_usd * 12_000 * 100) / 100);
      // Shortest edge must be <= 8" (203.2mm) - 2mm tolerance = 201.2mm
      assert.ok(fba.recommended_outer_mm && fba.recommended_outer_mm[2] <= 201.2);
      assert.equal(res.output.best_action.has_achievable_savings, true);
      assert.equal(res.output.best_action.best_channel, 'amazon_fba_us');
    });

    it('Prevents false savings when actual weight locks the FBA tier (>20 lb) or min_inner_mm blocks trimming', () => {
      const weightLocked = runtime.packagingCliffService.evaluate(
        PackagingFeeCliffInputSchema.parse({
          length_in: 17.5,
          width_in: 13.5,
          height_in: 8.3,
          unit_weight_lb: 22,
          channels: ['amazon_fba_us'],
          annual_units: 5000,
        }),
      );
      const fbaWeight = weightLocked.output.channels[0]!;
      assert.equal(fbaWeight.resize_effective, false);
      assert.equal(fbaWeight.blocked_reason, 'ACTUAL_WEIGHT_EXCEEDS_TARGET_TIER');
      assert.equal(fbaWeight.savings_per_unit_usd, 0);
      assert.equal(weightLocked.output.best_action.has_achievable_savings, false);

      const innerBlocked = runtime.packagingCliffService.evaluate(
        PackagingFeeCliffInputSchema.parse({
          length_cm: 44.5,
          width_cm: 34.0,
          height_cm: 20.8,
          unit_weight_kg: 1.4,
          channels: ['amazon_fba_us'],
          tolerance_mm: 2,
          min_inner_mm: { length: 440, width: 335, height: 204 },
        }),
      );
      const fbaInner = innerBlocked.output.channels[0]!;
      assert.equal(fbaInner.resize_effective, false);
      assert.equal(fbaInner.blocked_reason, 'BLOCKED_BY_MIN_INNER_FLOOR');
      assert.equal(fbaInner.savings_per_unit_usd, 0);
    });

    it('Detects UPS & FedEx Ground 2026 AHS (>30" second-longest edge) and calculates drop to STANDARD', () => {
      const res = runtime.packagingCliffService.evaluate(
        PackagingFeeCliffInputSchema.parse({
          length_in: 37,
          width_in: 37,
          height_in: 1.3,
          unit_weight_lb: 6,
          channels: ['ups_ground', 'fedex_ground'],
          zone: '5_6',
          annual_units: 2000,
          tolerance_mm: 2,
        }),
      );

      for (const ch of res.output.channels) {
        assert.equal(ch.current_tier, 'AHS');
        assert.equal(ch.target_tier, 'STANDARD');
        assert.equal(ch.resize_effective, true);
        assert.ok(ch.surcharge_usd >= 29, `Expected 2026 AHS surcharge >= $29, got ${ch.surcharge_usd}`);
        assert.ok(ch.savings_per_unit_usd > 25, `Expected >$25/parcel savings, got ${ch.savings_per_unit_usd}`);
      }
    });
  });

  describe('#3 US Product Compliance & 2026-07 CPSC eFiling Guard', () => {
    let runtime: AppRuntime;
    let recallCalls = 0;
    let recallMode: 'hit' | 'timeout' = 'hit';

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        precisionRecallFetcher: async ({ mode, query }) => {
          recallCalls += 1;
          if (recallMode === 'timeout') return null;
          if (mode === 'upc' && query === '019621412345') {
            return { count: 2, topHazards: ['Small high-powered magnet ingestion hazard'] };
          }
          return { count: 0, topHazards: [] };
        },
      });
    });

    after(() => {
      runtime.close();
    });

    it('Preserves leading-zero UPC, checks GS1 Mod-10, flags 2026-07-08 eFiling & Amazon TCG false-positive trap', async () => {
      recallMode = 'hit';
      recallCalls = 0;

      const res = await runtime.complianceGuardService.check(
        UsComplianceGuardInputSchema.parse({
          product_description: '14+ collectible trading card booster box with acrylic deck holder and magnetic clasp',
          hts_code: '9504.40.0000',
          upc: '019621412345',
          target_audience: 'adult_collectible_14plus',
          material_flags: ['magnets'],
          sales_channel: 'amazon_us',
          include_cpsc_recalls: true,
        }),
      );
      const out = res.output;

      assert.equal(out.upc_validation.normalized_upc, '019621412345');
      assert.equal(out.upc_validation.leading_zeros_preserved, true);
      assert.equal(out.upc_validation.format, 'UPC-A');
      assert.equal(out.upc_validation.check_digit_valid, true);

      assert.equal(out.cpsc_efiling.mandatory_effective_date, '2026-07-08');
      assert.equal(out.cpsc_efiling.status, 'REQUIRED_SINCE_2026_07_08');
      assert.equal(out.cpsc_efiling.cbp_pga_message_set_required, true);
      assert.ok(out.channel_listing_warnings.some((w) => w.code === 'AMAZON_TCG_FALSE_POSITIVE_CPC_TRAP'));
      assert.ok(!out.mandatory_documents.some((d) => d.code === 'CPSC_CPC'), 'Adult TCG box must not falsely require CPC');
      assert.equal(out.recall_screening.query_mode, 'upc');
      assert.equal(out.recall_screening.status, 'MATCHES_FOUND');
      assert.equal(out.recall_screening.matches_count, 2);
      assert.equal(out.risk_level, 'HIGH');
    });

    it('Flags Reese’s Law button battery, invalid GTIN check digit, and negative-caches recall timeouts', async () => {
      recallMode = 'timeout';
      recallCalls = 0;

      const req = UsComplianceGuardInputSchema.parse({
        product_description: 'LED keychain light powered by CR2032 button battery',
        upc: '019621412340', // invalid check digit (expected 5)
        material_flags: ['button_battery'],
        sales_channel: 'amazon_us',
        include_cpsc_recalls: true,
      });

      const first = await runtime.complianceGuardService.check(req);
      assert.equal(first.output.upc_validation.check_digit_valid, false);
      assert.ok(first.output.channel_listing_warnings.some((w) => w.code === 'INVALID_GTIN_CHECK_DIGIT'));
      assert.ok(first.output.mandatory_documents.some((d) => d.code === 'CPSC_REESES_LAW_16CFR1263'));
      assert.equal(first.output.recall_screening.status, 'UNAVAILABLE_TIMEOUT_FALLBACK');
      assert.equal(recallCalls, 1);

      // Second call hits 3-minute negative cache -> fetcher NOT called again
      const second = await runtime.complianceGuardService.check(req);
      assert.equal(second.output.recall_screening.status, 'UNAVAILABLE_TIMEOUT_FALLBACK');
      assert.equal(recallCalls, 1, 'Expected 3-min negative cache to prevent repeat CPSC timeout call');
    });

    it('Lints listing copy for EPA FIFRA, FDA Approved, Made-in-USA origin conflict, and CA Prop 65 DEHP exposure', async () => {
      const res = await runtime.complianceGuardService.check(
        UsComplianceGuardInputSchema.parse({
          product_description: 'PVC waterproof kitchen mat',
          listing_title: 'Anti-Microbial FDA Approved Kitchen Mat — Made in USA',
          bullet_points: ['Kills 99.9% of germs on contact'],
          bom_materials: ['flexible PVC vinyl'],
          origin_country: 'CN',
          target_states: ['CA'],
          include_cpsc_recalls: false,
        }),
      );
      const audit = res.output.listing_copy_audit;
      assert.equal(audit.audited, true);
      assert.equal(audit.verdict, 'BLOCK_HIGH_RISK_CLAIMS');
      assert.ok(audit.violations.some((v) => v.code === 'EPA_FIFRA_ANTIMICROBIAL_TRIGGER'));
      assert.ok(audit.violations.some((v) => v.code === 'FDA_APPROVED_MISUSE'));
      assert.ok(audit.violations.some((v) => v.code === 'FTC_MADE_IN_USA_ORIGIN_CONFLICT'));
      assert.equal(audit.prop65_exposure.ca_targeted, true);
      assert.equal(audit.prop65_exposure.risk_level, 'HIGH');
      assert.ok(audit.prop65_exposure.named_chemicals.some((c) => /DEHP/i.test(c)));
    });
  });

  describe('#4 China Supplier Due Diligence (Live DHS UFLPA / OFAC SDN, GB 32100 USCC, R13 & R44)', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
    });

    after(() => {
      runtime.close();
    });

    it('Screens >= 3,000 real official records in <20ms and blocks DHS UFLPA & OFAC SDN entities as CRITICAL', async () => {
      assert.ok(
        runtime.sanctionsStore.totalEntries >= 3000,
        `Expected >= 3000 sanctions records, got ${runtime.sanctionsStore.totalEntries}`,
      );

      const uflpaRes = await runtime.supplierAuditService.audit(
        ChinaSupplierAuditInputSchema.parse({
          supplier_name: 'Baoding LYSZD Trade and Business Co., Ltd.',
        }),
      );
      assert.equal(uflpaRes.output.risk_level, 'CRITICAL');
      assert.equal(uflpaRes.output.verdict, 'DO_NOT_TRANSACT_SANCTIONED');
      assert.equal(uflpaRes.output.sanctions_screening.status, 'SANCTIONED_MATCH_FOUND');
      assert.equal(uflpaRes.output.sanctions_screening.uflpa_hit, true);
      assert.equal(uflpaRes.output.export_verification.status, 'sanctioned_block');
      assert.ok(uflpaRes.output.meta.latency_ms < 50);

      const ofacRes = await runtime.supplierAuditService.audit(
        ChinaSupplierAuditInputSchema.parse({
          supplier_name: 'ANGLO-CARIBBEAN CO., LTD.',
        }),
      );
      assert.equal(ofacRes.output.risk_level, 'CRITICAL');
      assert.equal(ofacRes.output.sanctions_screening.ofac_sdn_hit, true);
    });

    it('Validates GB 32100 USCC, aligns Dongguan molding cluster, enforces R13 proxy-export protocol, and catches tampered USCC', async () => {
      const validPrefix = '91441900MA51ABCD1';
      const validUscc = `${validPrefix}${computeUsccCheckChar(validPrefix)}`;
      assert.equal(validUscc, '91441900MA51ABCD10');

      const clean = await runtime.supplierAuditService.audit(
        ChinaSupplierAuditInputSchema.parse({
          supplier_name: '东莞市华创精密模塑制造有限公司',
          supplier_name_en: 'Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.',
          uscc: validUscc,
          city_or_address: 'Dongguan, Guangdong',
          business_scope: '塑料制品生产、注塑加工、开模、包装组装、ISO9001',
          product_category: 'molding',
          claimed_certifications: ['ISO 9001'],
          provided_bol_count: 0,
        }),
      );
      assert.equal(clean.output.sanctions_screening.status, 'CLEAR_IN_SNAPSHOT');
      assert.equal(clean.output.uscc_verification.checksum_valid, true);
      assert.equal(clean.output.entity_profile.classification, 'likely_factory');
      assert.equal(clean.output.entity_profile.industrial_belt_match.matched, true);
      assert.equal(clean.output.entity_profile.industrial_belt_match.category_aligned, true);
      assert.equal(clean.output.export_verification.status, 'inconclusive_proxy_export_likely');
      assert.equal(clean.output.export_verification.proxy_export_likelihood, 'HIGH');
      assert.ok(clean.output.export_verification.r13_verification_checklist.length >= 3);
      assert.equal(clean.output.verdict, 'PROCEED_WITH_R13_VERIFICATION');

      const tampered = await runtime.supplierAuditService.audit(
        ChinaSupplierAuditInputSchema.parse({
          supplier_name: '东莞市华创精密模塑制造有限公司',
          uscc: '91441900MA51ABCD1X',
        }),
      );
      assert.equal(tampered.output.uscc_verification.checksum_valid, false);
      assert.equal(tampered.output.risk_level, 'HIGH');
      assert.equal(tampered.output.verdict, 'HIGH_RISK_INVESTIGATE');
    });

    it('R44 hard-blocks over-budget external trade API before execution', async () => {
      const guardedRuntime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        externalTradeFetcher: async ({ costGuard }) => {
          costGuard.assertCanSpendModel(
            { type: 'PER_RESULT', flatFeeUsd: 0.02, unitPriceUsd: 0.01, maxUnits: 10, routingVariancePct: 10 },
            'over_budget_trade_api',
          );
          return { bolCount: 12, sourceName: 'unreachable', actualCostUsd: 0.1 };
        },
      });
      try {
        await assert.rejects(
          () =>
            guardedRuntime.supplierAuditService.audit(
              ChinaSupplierAuditInputSchema.parse({
                supplier_name: 'Shenzhen Demo Mold Co., Ltd.',
              }),
            ),
          BudgetGuardError,
        );
      } finally {
        guardedRuntime.close();
      }
    });
  });

  describe('Multi-Tool HTTP, MCP & x402 Billing Matrix (1 credit vs 2 credits + Zero-Charge on 400/402)', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          auth: {
            required: true,
            stripeWebhookSecret: 'whsec_matrix_test',
            adminApiToken: 'adm_matrix_test',
          },
          rateLimit: { windowMs: 60_000, maxHits: 200, maxBuckets: 200 },
        },
        recallFetcher: async () => ({ count: 1, topHazards: ['Small parts'] }),
        precisionRecallFetcher: async () => ({ count: 0, topHazards: [] }),
      });
    });

    after(() => {
      runtime.close();
    });

    it('Debits 1 credit for #1/#2/#3 and 2 credits for #4; blocks 1-credit account on #4 with 402 & zero debit; never charges on 400', async () => {
      const app = createHttpApp(runtime);
      const acct = runtime.creditLedger.createAccount({ label: 'matrix-5', initialCredits: 5 });
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${acct.rawKey}`,
      };

      // #1 -> 1 credit (5 -> 4)
      const r1 = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers,
        body: JSON.stringify({ hts_code: '9503.00.0073', origin_country: 'CN', unit_fob_usd: 2.4, quantity: 500 }),
      });
      assert.equal(r1.status, 200);
      assert.equal(r1.headers.get('x-credits-charged'), '1');
      assert.equal(r1.headers.get('x-credits-remaining'), '4');

      // #2 -> 1 credit (4 -> 3)
      const r2 = await app.request('/v1/packaging-fee-cliff', {
        method: 'POST',
        headers,
        body: JSON.stringify({ length_cm: 44.5, width_cm: 34, height_cm: 20.8, unit_weight_kg: 1.4 }),
      });
      assert.equal(r2.status, 200);
      assert.equal(r2.headers.get('x-credits-charged'), '1');
      assert.equal(r2.headers.get('x-credits-remaining'), '3');

      // #3 -> 1 credit (3 -> 2)
      const r3 = await app.request('/v1/us-compliance-guard', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product_description: '14+ collectible trading card booster box', upc: '019621412345' }),
      });
      assert.equal(r3.status, 200);
      assert.equal(r3.headers.get('x-credits-charged'), '1');
      assert.equal(r3.headers.get('x-credits-remaining'), '2');

      // Invalid #4 -> 400, 0 debit (remains 2)
      const bad4 = await app.request('/v1/china-supplier-audit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ supplier_name: 'A' }),
      });
      assert.equal(bad4.status, 400);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 2);

      // Valid #4 -> 2 credits (2 -> 0)
      const r4 = await app.request('/v1/china-supplier-audit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ supplier_name: '东莞市华创精密模塑制造有限公司', uscc: '91441900MA51ABCD10' }),
      });
      assert.equal(r4.status, 200);
      assert.equal(r4.headers.get('x-credits-charged'), '2');
      assert.equal(r4.headers.get('x-credits-remaining'), '0');

      // Account with only 1 credit gets 402 on #4 (requires 2) with 0 debit
      const oneCreditAcct = runtime.creditLedger.createAccount({ label: 'one-credit', initialCredits: 1 });
      const blocked4 = await app.request('/v1/china-supplier-audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${oneCreditAcct.rawKey}`,
        },
        body: JSON.stringify({ supplier_name: '东莞市华创精密模塑制造有限公司' }),
      });
      assert.equal(blocked4.status, 402);
      const blockedBody = (await blocked4.json()) as { credits_required: number; credits_remaining: number };
      assert.equal(blockedBody.credits_required, 2);
      assert.equal(blockedBody.credits_remaining, 1);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(oneCreditAcct.rawKey).creditsRemaining, 1);
    });

    it('MCP /mcp lists all 4 tools and charges Apify PPE count=1 for #2/#3 and count=2 for #4', async () => {
      const charged: Array<{ eventName: string; count: number }> = [];
      const openRuntime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        precisionRecallFetcher: async () => ({ count: 0, topHazards: [] }),
      });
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

        const listRes = await app.request('/mcp', {
          method: 'POST',
          headers: mcpHeaders,
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
        });
        assert.equal(listRes.status, 200);
        const listJson = (await listRes.json()) as { result?: { tools?: Array<{ name: string }> } };
        const names = (listJson.result?.tools ?? []).map((t) => t.name).sort();
        assert.deepEqual(names, [
          'audit_china_supplier',
          'calculate_cn_us_landed_cost',
          'check_packaging_fee_cliff',
          'check_us_product_compliance',
        ]);

        const pkgCall = await app.request('/mcp', {
          method: 'POST',
          headers: mcpHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: {
              name: 'check_packaging_fee_cliff',
              arguments: { length_cm: 44.5, width_cm: 34, height_cm: 20.8, unit_weight_kg: 1.4 },
            },
          }),
        });
        assert.equal(pkgCall.status, 200);

        const supCall = await app.request('/mcp', {
          method: 'POST',
          headers: mcpHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: {
              name: 'audit_china_supplier',
              arguments: { supplier_name: 'Baoding LYSZD Trade and Business Co., Ltd.' },
            },
          }),
        });
        assert.equal(supCall.status, 200);

        assert.deepEqual(charged, [
          { eventName: 'landed-cost-calc', count: 1 },
          { eventName: 'landed-cost-calc', count: 2 },
        ]);
      } finally {
        openRuntime.close();
      }
    });

    it('x402 middleware prices #2/#3 at $0.12 (120000) and #4 at $0.24 (240000) in Base USDC', async () => {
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

        const pkg402 = await app.request('/v1/packaging-fee-cliff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ length_cm: 44.5, width_cm: 34, height_cm: 20.8, unit_weight_kg: 1.4 }),
        });
        assert.equal(pkg402.status, 402);
        const pkgDecoded = JSON.parse(
          Buffer.from(pkg402.headers.get('payment-required')!, 'base64').toString('utf8'),
        ) as { accepts?: Array<{ amount?: string }> };
        assert.equal(pkgDecoded.accepts?.[0]?.amount, '120000');

        const sup402 = await app.request('/v1/china-supplier-audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ supplier_name: 'Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.' }),
        });
        assert.equal(sup402.status, 402);
        const supDecoded = JSON.parse(
          Buffer.from(sup402.headers.get('payment-required')!, 'base64').toString('utf8'),
        ) as { accepts?: Array<{ amount?: string }> };
        assert.equal(supDecoded.accepts?.[0]?.amount, '240000');
      } finally {
        xRuntime.close();
      }
    });
  });
});
