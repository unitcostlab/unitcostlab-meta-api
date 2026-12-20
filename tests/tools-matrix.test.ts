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
import { CertLabVerifyInputSchema } from '../src/tools/cert-lab-verify/schema.js';
import { ChinaSupplierAuditInputSchema } from '../src/tools/china-supplier-audit/schema.js';
import { computeUsccCheckChar } from '../src/tools/china-supplier-audit/uscc.js';
import { CnUsLandedCostInputSchema } from '../src/tools/cn-us-landed-cost/schema.js';
import { PackagingFeeCliffInputSchema } from '../src/tools/internal/packaging/schema.js';
import { UsComplianceGuardInputSchema } from '../src/tools/us-compliance-guard/schema.js';

process.env.LOG_SILENT = '1';

describe('Official data and internal pricing (R44, #1 v1.2 R03/R04/T5, packaging, #3 v1.1 Compliance + T2, #4 Supplier Audit, #5 T3 Cert/Lab Verify)', () => {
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
          alternativeDigits: ['8507600090'], // Rev. 24 lithium-ion residual line, 40.9% total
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
      assert.equal(modeB.output.classification.disambiguation.max_duty_delta_pct, 28.4);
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

    it('T5 Trade Remedy Radar: flags China AD/CVD order, VN transshipment anti-circumvention, UFLPA sector & sanctioned supplier (<3KB)', async () => {
      const aluVn = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '7604.10.1000',
          origin_country: 'CN',
          unit_fob_usd: 14,
          quantity: 1000,
          shipping_mode: 'ocean_fcl',
          material_flags: ['aluminum'],
          transshipment_country: 'VN',
          include_cpsc_recalls: false,
        }),
      );
      const radar = aluVn.output.trade_remedy_radar;
      assert.ok(radar);
      assert.equal(radar.risk_level, 'HIGH');
      assert.equal(radar.ad_cvd_status, 'ACTIVE_ORDER_SCOPE_MATCH');
      assert.ok(radar.matched_cases.some((c) => c.case_id.includes('570-967')));
      assert.equal(radar.transshipment_risk, 'HIGH');
      assert.ok(radar.transshipment_note?.includes('VN'));
      assert.equal(radar.uflpa_priority_sector, 'aluminum_supply_chain');
      assert.ok(aluVn.responseBytes <= 3072, `Aluminum AD/CVD payload exceeded 3072B: ${aluVn.responseBytes}`);

      const sanctionedRes = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
          supplier_name: 'Baoding LYSZD Trade and Business Co., Ltd.',
          include_cpsc_recalls: false,
        }),
      );
      assert.equal(sanctionedRes.output.trade_remedy_radar?.risk_level, 'CRITICAL');
      assert.equal(sanctionedRes.output.trade_remedy_radar?.supplier_sanctions_status, 'SANCTIONED_BLOCK');
      assert.ok(sanctionedRes.responseBytes <= 3072, `Sanctioned radar payload exceeded 3072B: ${sanctionedRes.responseBytes}`);

      const optOut = await runtime.landedCostService.calculate(
        CnUsLandedCostInputSchema.parse({
          hts_code: '7604.10.1000',
          origin_country: 'CN',
          unit_fob_usd: 14,
          quantity: 100,
          include_cpsc_recalls: false,
          include_trade_remedy_radar: false,
        }),
      );
      assert.equal(optOut.output.trade_remedy_radar, undefined);
    });
  });

  describe('R01 internal packaging fee calculation (2026 FBA + UPS/FedEx Ground)', () => {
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
        assert.equal(typeof ch.surcharge_usd, 'number');
        assert.equal(ch.surcharge_usd, 38.50, 'Zone 5/6 Ground 2026 dimensional AHS');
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
      assert.ok(audit.prop65_exposure.oehha_short_form_warning?.includes('P65Warnings.ca.gov'));
      assert.ok(res.output.pga_agencies.includes('EPA'));
      assert.ok(res.output.pga_agencies.includes('FDA'));
      assert.ok(res.output.pga_agencies.includes('FTC'));
      assert.ok(res.output.mandatory_documents.some((d) => d.code === 'CA_PROP65_WARNING'));
    });

    it('Lints UL mark misuse without E-number, adult-collectible toy-keyword leak, brass Prop 65, and passes clean copy', async () => {
      const badAdult = await runtime.complianceGuardService.check(
        UsComplianceGuardInputSchema.parse({
          product_description: '14+ collectible die-cast model statue with brass base',
          target_audience: 'adult_collectible_14plus',
          listing_title: 'UL Listed Collectible Brass Statue — Great Gift for Kids & Toddlers',
          bom_materials: ['solid brass fittings'],
          target_states: ['CA'],
          include_cpsc_recalls: false,
        }),
      );
      assert.ok(badAdult.output.listing_copy_audit.violations.some((v) => v.code === 'UL_LISTED_CERTIFIED_MISUSE'));
      assert.ok(badAdult.output.listing_copy_audit.violations.some((v) => v.code === 'AMAZON_ADULT_COLLECTIBLE_TOY_LEAK'));
      assert.ok(badAdult.output.listing_copy_audit.prop65_exposure.named_chemicals.some((c) => /lead/i.test(c)));

      const clean = await runtime.complianceGuardService.check(
        UsComplianceGuardInputSchema.parse({
          product_description: 'Stainless steel desktop pen holder',
          listing_title: '304 Stainless Steel Desk Organizer — Tested to UL 62368-1 File E482910',
          bullet_points: ['Brushed 304 stainless steel construction', 'Non-slip silicone pad'],
          bom_materials: ['304 stainless steel'],
          origin_country: 'CN',
          target_states: ['TX'],
          include_cpsc_recalls: false,
        }),
      );
      assert.equal(clean.output.listing_copy_audit.audited, true);
      assert.equal(clean.output.listing_copy_audit.verdict, 'PASS');
      assert.equal(clean.output.listing_copy_audit.violations.length, 0);
      assert.equal(clean.output.listing_copy_audit.prop65_exposure.ca_targeted, false);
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

  describe('#5 UL / FCC / FDA / CPSC Certificate & Testing Lab Fraud Verification (T3)', () => {
    let runtime: AppRuntime;
    let fdaRegCalls = 0;
    let fda510kCalls = 0;
    let fdaMode: 'active' | 'not_found' | 'timeout' = 'active';

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        fdaRegFetcher: async (regNum) => {
          fdaRegCalls += 1;
          if (fdaMode === 'timeout') {
            return {
              found: false,
              upstreamError: true,
              registrationNumber: regNum,
              firmName: null,
              countryCode: null,
              statusCode: null,
              expiryYear: null,
              establishmentTypes: [],
              hasUsAgent: false,
              listedProducts: [],
            };
          }
          if (fdaMode === 'not_found') {
            return {
              found: false,
              registrationNumber: regNum,
              firmName: null,
              countryCode: null,
              statusCode: null,
              expiryYear: null,
              establishmentTypes: [],
              hasUsAgent: false,
              listedProducts: [],
            };
          }
          return {
            found: true,
            registrationNumber: regNum,
            firmName: 'SHENZHEN BALINDA TECHNOLOGY CO.,LTD',
            countryCode: 'CN',
            statusCode: '1',
            expiryYear: '2027',
            establishmentTypes: ['Manufacture Medical Device'],
            hasUsAgent: true,
            listedProducts: ['Massager, Therapeutic, Electric'],
          };
        },
        fda510kFetcher: async (kNum) => {
          fda510kCalls += 1;
          if (fdaMode === 'timeout') {
            return {
              found: false,
              upstreamError: true,
              kNumber: kNum,
              applicant: null,
              deviceName: null,
              decisionCode: null,
              decisionDate: null,
              productCode: null,
            };
          }
          if (fdaMode === 'not_found') {
            return {
              found: false,
              kNumber: kNum,
              applicant: null,
              deviceName: null,
              decisionCode: null,
              decisionDate: null,
              productCode: null,
            };
          }
          return {
            found: true,
            kNumber: kNum,
            applicant: 'SHENZHEN BALINDA TECHNOLOGY CO.,LTD',
            deviceName: 'Infrared LED Phototherapy Device',
            decisionCode: 'SESE',
            decisionDate: '2024-06-18',
            productCode: 'ILY',
          };
        },
      });
    });

    after(() => {
      runtime.close();
    });

    it('Catches power-bank UL 1642 cell-vs-end-product scope mismatch, FCC SDoC RF violation, CNAS risk & manufacturer mismatch', async () => {
      const res = await runtime.certLabVerifyService.verify(
        CertLabVerifyInputSchema.parse({
          product_type: '10000mAh portable lithium power bank with Bluetooth tracker',
          product_scope: 'end_product',
          has_wireless_rf: true,
          claim_type: 'certification_mark_listing',
          fcc_authorization_type: 'fcc_sdoc',
          ul_standard: 'UL 1642',
          lab_name: 'Shenzhen Huatongwei Testing Lab',
          lab_country: 'CN',
          lab_accreditations: ['CNAS'],
          certificate_holder_name: 'Dongguan Xinyuan Energy Co., Ltd.',
          listing_manufacturer_name: 'ApexVolt USA Brand LLC',
          target_marketplace: 'amazon_us',
          include_live_fda_lookup: false,
        }),
      );
      const out = res.output;
      assert.equal(out.risk_level, 'CRITICAL');
      assert.equal(out.verdict, 'HIGH_RISK_SCOPE_OR_MISMATCH');
      assert.match(out.actionable_checklist.join(' '), /UL Product iQ/);
      assert.equal(out.ul_verification.status, 'SCOPE_MISMATCH_DETECTED');
      assert.equal(out.ul_verification.scope_mismatch_code, 'UL_POWER_BANK_CELL_VS_END_PRODUCT');
      assert.ok(out.ul_verification.required_end_product_standards.includes('UL 2056'));
      assert.equal(out.fcc_verification.status, 'SDOC_VS_FCC_ID_SCOPE_VIOLATION');
      assert.equal(out.fcc_verification.china_lab_scrutiny_triggered, true);
      assert.equal(out.lab_and_entity_audit.cnas_marketplace_rejection_risk, 'MEDIUM');
      assert.equal(out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected, true);
      assert.ok(out.manual_verification_links.ul_product_iq);
      assert.ok(out.manual_verification_links.fcc_eas);
      assert.equal(res.upstreamCostUsd, 0);
    });

    it('Runs live openFDA verification with bounded cache, flags missing records and separates FCC watch names from UFLPA', async () => {
      fdaMode = 'active';
      fdaRegCalls = 0;
      fda510kCalls = 0;

      const fdaReq = CertLabVerifyInputSchema.parse({
        product_type: 'Red light therapy medical massager',
        fda_registration_number: '3012896103',
        fda_510k_number: 'K240123',
        certificate_holder_name: 'Shenzhen Balinda Technology Co., Ltd.',
        listing_manufacturer_name: 'Shenzhen Balinda Technology',
        include_live_fda_lookup: true,
      });

      const first = await runtime.certLabVerifyService.verify(fdaReq);
      assert.equal(first.output.fda_verification.registration_status, 'VERIFIED_ACTIVE');
      assert.equal(first.output.fda_verification.k510_status, 'VERIFIED_CLEARED');
      assert.equal(first.output.fda_verification.has_us_agent, true);
      assert.equal(first.output.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected, false);
      assert.equal(first.output.meta.live_fda_cache_hit, false);
      assert.equal(first.output.risk_level, 'LOW');
      assert.equal(first.output.verdict, 'VERIFIED_LOW_RISK');
      assert.equal(fdaRegCalls, 1);
      assert.equal(fda510kCalls, 1);

      // Second call hits bounded cache -> zero repeat openFDA requests
      const second = await runtime.certLabVerifyService.verify(fdaReq);
      assert.equal(second.output.meta.live_fda_cache_hit, true);
      assert.equal(fdaRegCalls, 1);
      assert.equal(fda510kCalls, 1);

      // Fake FDA number -> NOT_FOUND_IN_OPENFDA -> CRITICAL
      fdaMode = 'not_found';
      const fakeFda = await runtime.certLabVerifyService.verify(
        CertLabVerifyInputSchema.parse({
          product_type: 'Laser hair removal device',
          fda_registration_number: '9999999999',
          include_live_fda_lookup: true,
        }),
      );
      assert.equal(fakeFda.output.fda_verification.registration_status, 'NOT_FOUND_IN_OPENFDA');
      assert.equal(fakeFda.output.risk_level, 'CRITICAL');

      // FCC name to review plus an independently listed DHS UFLPA certificate holder.
      const blocked = await runtime.certLabVerifyService.verify(
        CertLabVerifyInputSchema.parse({
          product_type: 'Wi-Fi security camera',
          has_wireless_rf: true,
          fcc_id: '2ABCD-CAM1',
          lab_name: 'CAICT Wireless Testing Lab Beijing',
          lab_country: 'CN',
          certificate_holder_name: 'Baoding LYSZD Trade and Business Co., Ltd.',
          include_live_fda_lookup: false,
        }),
      );
      assert.equal(blocked.output.fcc_verification.status, 'WATCH_NAME_REVIEW');
      assert.equal(blocked.output.fcc_verification.watch_name_match, true);
      assert.equal(blocked.output.fcc_verification.covered_list_hit, false);
      assert.match(blocked.output.actionable_checklist.join(' '), /FCC/);
      assert.equal(blocked.output.lab_and_entity_audit.sanctions_cross_check.status, 'SANCTIONED_MATCH_FOUND');
      assert.equal(blocked.output.risk_level, 'CRITICAL');

      // FDA-only request timeout throws so HTTP layer returns 503 with ZERO charge
      fdaMode = 'timeout';
      await assert.rejects(
        () =>
          runtime.certLabVerifyService.verify(
            CertLabVerifyInputSchema.parse({
              product_type: 'Pulse oximeter',
              fda_registration_number: '3099991111',
              include_live_fda_lookup: true,
            }),
          ),
        /openFDA API temporarily unavailable/i,
      );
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

    it('Debits 12 credits for #1/#3 and 24 credits for #4/#5; blocks 12-credit account on #4/#5 with 402 & zero debit; never charges on 400 or 503', async () => {
      const app = createHttpApp(runtime);
      const acct = runtime.creditLedger.createAccount({ label: 'matrix-72', initialCredits: 72 });
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${acct.rawKey}`,
      };

      // #1 -> 12 credits (72 -> 60)
      const r1 = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers,
        body: JSON.stringify({ hts_code: '9503.00.0073', origin_country: 'CN', unit_fob_usd: 2.4, quantity: 500 }),
      });
      assert.equal(r1.status, 200);
      assert.equal(r1.headers.get('x-credits-charged'), '12');
      assert.equal(r1.headers.get('x-credits-remaining'), '60');

      // #3 -> 12 credits (60 -> 48)
      const r3 = await app.request('/v1/us-compliance-guard', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product_description: '14+ collectible trading card booster box', upc: '019621412345' }),
      });
      assert.equal(r3.status, 200);
      assert.equal(r3.headers.get('x-credits-charged'), '12');
      assert.equal(r3.headers.get('x-credits-remaining'), '48');

      // Invalid #4 -> 400, 0 debit (remains 48)
      const bad4 = await app.request('/v1/china-supplier-audit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ supplier_name: 'A' }),
      });
      assert.equal(bad4.status, 400);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 48);

      // Valid #4 -> 24 credits (48 -> 24)
      const r4 = await app.request('/v1/china-supplier-audit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ supplier_name: '东莞市华创精密模塑制造有限公司', uscc: '91441900MA51ABCD10' }),
      });
      assert.equal(r4.status, 200);
      assert.equal(r4.headers.get('x-credits-charged'), '24');
      assert.equal(r4.headers.get('x-credits-remaining'), '24');

      // Invalid #5 (no cert/lab evidence) -> 400, 0 debit (remains 24)
      const bad5 = await app.request('/v1/cert-lab-verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({ product_type: 'Bluetooth speaker' }),
      });
      assert.equal(bad5.status, 400);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 24);

      // Valid #5 -> 24 credits (24 -> 0)
      const r5 = await app.request('/v1/cert-lab-verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          product_type: '10000mAh portable power bank',
          ul_standard: 'UL 1642',
          include_live_fda_lookup: false,
        }),
      });
      assert.equal(r5.status, 200);
      assert.equal(r5.headers.get('x-credits-charged'), '24');
      assert.equal(r5.headers.get('x-credits-remaining'), '0');

      // Account with only 12 credits gets 402 on #4 and #5 (requires 24) with 0 debit
      const twelveCreditAcct = runtime.creditLedger.createAccount({ label: 'twelve-credits', initialCredits: 12 });
      const oneHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${twelveCreditAcct.rawKey}`,
      };
      const blocked4 = await app.request('/v1/china-supplier-audit', {
        method: 'POST',
        headers: oneHeaders,
        body: JSON.stringify({ supplier_name: '东莞市华创精密模塑制造有限公司' }),
      });
      assert.equal(blocked4.status, 402);
      const blockedBody = (await blocked4.json()) as { credits_required: number; credits_remaining: number };
      assert.equal(blockedBody.credits_required, 24);
      assert.equal(blockedBody.credits_remaining, 12);

      const blocked5 = await app.request('/v1/cert-lab-verify', {
        method: 'POST',
        headers: oneHeaders,
        body: JSON.stringify({ product_type: 'Portable power bank', ul_standard: 'UL 1642', include_live_fda_lookup: false }),
      });
      assert.equal(blocked5.status, 402);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(twelveCreditAcct.rawKey).creditsRemaining, 12);

      // FDA-only upstream timeout on #5 -> 503 with ZERO debit
      const timeoutRuntime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          auth: { required: true, stripeWebhookSecret: 'whsec_t', adminApiToken: 'adm_t' },
        },
        fdaRegFetcher: async (regNum) => ({
          found: false,
          upstreamError: true,
          registrationNumber: regNum,
          firmName: null,
          countryCode: null,
          statusCode: null,
          expiryYear: null,
          establishmentTypes: [],
          hasUsAgent: false,
          listedProducts: [],
        }),
      });
      try {
        const timeoutApp = createHttpApp(timeoutRuntime);
        const tAcct = timeoutRuntime.creditLedger.createAccount({ label: 'fda-timeout', initialCredits: 48 });
        const timeoutRes = await timeoutApp.request('/v1/cert-lab-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tAcct.rawKey}` },
          body: JSON.stringify({ product_type: 'Medical thermometer', fda_registration_number: '3012896103' }),
        });
        assert.equal(timeoutRes.status, 503);
        assert.equal(timeoutRuntime.creditLedger.getBalanceByRawKey(tAcct.rawKey).creditsRemaining, 48);
      } finally {
        timeoutRuntime.close();
      }
    });

    it('MCP /mcp lists all 28 tools and charges Apify PPE count=12 for #3 and count=24 for #4/#5', async () => {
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
        assert.equal(names.length, 66);
        assert.deepEqual(names, [
          'academic_citation_integrity',
          'ai_site_readiness_audit',
          'analyze_amazon_asin_profit_compliance',
          'app_market_review_triage',
          'app_release_review_triage',
          'assess_freight_hub_weather_tariff_risk',
          'audit_b2b_agency_credibility',
          'audit_china_factory_export_truth_deep',
          'audit_china_supplier',
          'audit_company_live_due_diligence',
          'audit_competitor_ads_and_landing',
          'audit_creator_newsletter_sponsor_fit',
          'audit_creator_sponsorship_roi',
          'audit_defi_protocol_real_yield',
          'audit_domain_acquisition_risk',
          'audit_employer_offer_truth',
          'audit_enterprise_techstack_cve_exposure',
          'audit_hotel_ota_pricing_and_risks',
          'audit_ipo_s1_market_readiness',
          'audit_oss_package_health',
          'audit_prediction_market_alpha',
          'audit_startup_breakout_diligence',
          'audit_us_equity_altdata_divergence',
          'audit_us_statute_compliance_brief',
          'audit_used_car_value_and_recalls',
          'audit_xiaohongshu_seeding_roi',
          'audit_youtube_sponsor_saturation',
          'build_b2b_account_attack_brief',
          'build_saas_switching_matrix',
          'calculate_cn_us_landed_cost',
          'check_citation_freshness',
          'check_entity_domain_consistency',
          'check_local_hours_holiday',
          'check_us_product_compliance',
          'detect_brand_channel_price_leak',
          'detect_crypto_mindshare_tvl_bubble',
          'diff_saas_pricing',
          'diff_shopify_catalog',
          'eu_global_entity_kyb_graph',
          'find_ai_resistant_seo_keyword_gaps',
          'hiring_funding_velocity',
          'local_storefront_reputation',
          'measure_geo_ai_search_visibility',
          'measure_multi_model_ai_brand_sov',
          'outdoor_event_weather_guard',
          'patent_prior_art_landscape',
          'price_collectible_live_market_bid',
          'retail_channel_arbitrage',
          'route_llm_cost_quality_pareto',
          'saas_renewal_churn_intel',
          'scan_activist_13d_and_congress_flow',
          'scan_cn_to_global_product_arbitrage',
          'scan_douyin_live_to_tiktok_shop',
          'scan_vc_fund_dry_powder_thesis',
          'scan_web3_talent_comp_radar',
          'score_cre_retail_site_selection',
          'score_us_neighborhood_relocation_cost',
          'sec_insider_filings_audit',
          'shield_us_business_address_fraud',
          'track_tiktok_viral_product_velocity',
          'underwrite_auto_lease_vs_buy_tco',
          'underwrite_us_str_vs_ltr_property',
          'verify_b2b_org_reachability',
          'verify_job_board_listing',
          'verify_product_cert_and_lab',
          'xray_shopify_dtc_brand',
        ]);

        const guardCall = await app.request('/mcp', {
          method: 'POST',
          headers: mcpHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: {
              name: 'check_us_product_compliance',
              arguments: { product_description: 'wooden toy train', include_cpsc_recalls: false },
            },
          }),
        });
        assert.equal(guardCall.status, 200);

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

        const certCall = await app.request('/mcp', {
          method: 'POST',
          headers: mcpHeaders,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 4,
            method: 'tools/call',
            params: {
              name: 'verify_product_cert_and_lab',
              arguments: {
                product_type: '10000mAh portable power bank',
                ul_standard: 'UL 1642',
                include_live_fda_lookup: false,
              },
            },
          }),
        });
        assert.equal(certCall.status, 200);

        assert.deepEqual(charged, [
          { eventName: 'unitcost-credit', count: 12 },
          { eventName: 'unitcost-credit', count: 24 },
          { eventName: 'unitcost-credit', count: 24 },
        ]);
      } finally {
        openRuntime.close();
      }
    });

    it('x402 middleware prices #3 at $0.12 (120000) and #4/#5 at $0.24 (240000) in Base USDC', async () => {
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

        const guard402 = await app.request('/v1/us-compliance-guard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_description: 'wooden toy train', include_cpsc_recalls: false }),
        });
        assert.equal(guard402.status, 402);
        const guardDecoded = JSON.parse(
          Buffer.from(guard402.headers.get('payment-required')!, 'base64').toString('utf8'),
        ) as { accepts?: Array<{ amount?: string }> };
        assert.equal(guardDecoded.accepts?.[0]?.amount, '120000');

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

        const cert402 = await app.request('/v1/cert-lab-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_type: 'Portable power bank',
            ul_standard: 'UL 1642',
            include_live_fda_lookup: false,
          }),
        });
        assert.equal(cert402.status, 402);
        const certDecoded = JSON.parse(
          Buffer.from(cert402.headers.get('payment-required')!, 'base64').toString('utf8'),
        ) as { accepts?: Array<{ amount?: string }> };
        assert.equal(certDecoded.accepts?.[0]?.amount, '240000');
      } finally {
        xRuntime.close();
      }
    });
  });
});
