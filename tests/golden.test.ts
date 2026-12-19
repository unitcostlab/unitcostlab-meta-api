import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { BudgetGuardError, RequestCostGuard } from '../src/core/cost-guard.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { webCrossborder, webLimiter, webPayment } from '../src/kit/workbench.js';
import type { CbpFeesRules } from '../src/tools/cn-us-landed-cost/cbp-engine.js';
import { CnUsLandedCostInputSchema } from '../src/tools/cn-us-landed-cost/schema.js';
import { evaluateLogistics } from '../src/tools/cn-us-landed-cost/logistics-engine.js';
import type { LlmClassifierFn } from '../src/tools/cn-us-landed-cost/classifier.js';

process.env.LOG_SILENT = '1';

describe('Golden Regression Suite (GT-01 ~ GT-06) + Workbench Kit Wiring', () => {
  let runtime: AppRuntime;
  let cbpRules: CbpFeesRules;
  let llmCallCount = 0;

  const mockClassifier: LlmClassifierFn = async ({ candidates, costGuard }) => {
    llmCallCount += 1;
    // Simulate realistic gpt-4o-mini token cost (~$0.00024)
    costGuard.assertCanSpend(0.00024, 'mock_llm_classify');
    costGuard.recordActual(0.00024);
    const stainlessFlask =
      candidates.find((c) => c.hts_digits.startsWith('961700')) ??
      candidates.find((c) => /flask|vacuum|insulated|mug|stainless/i.test(c.full_description)) ??
      candidates[0]!;
    const alts = candidates
      .filter((c) => c.hts_digits !== stainlessFlask.hts_digits)
      .slice(0, 2)
      .map((c) => c.hts_digits);

    return {
      primaryDigits: stainlessFlask.hts_digits,
      confidence: 0.91,
      alternativeDigits: alts,
      mode: 'fts_llm_classified',
      upstreamCostUsd: 0.00024,
    };
  };

  before(() => {
    runtime = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
      },
      classifier: mockClassifier,
      recallFetcher: async (keyword) => ({
        count: keyword === 'plush' ? 18 : 6,
        topHazards: ['Choking hazard from detachable small parts', 'Lead paint limit violation'],
      }),
    });
    cbpRules = JSON.parse(
      fs.readFileSync(path.join(runtime.config.rulesDir, 'cbp_fees_fy2027.json'), 'utf8'),
    ) as CbpFeesRules;
  });

  after(() => {
    runtime.close();
  });

  it('Live USITC HTSUS SQLite store is loaded with 2026HTSRev24 records', () => {
    assert.ok(runtime.htsStore.meta.recordCount >= 20, `expected HTS records, got ${runtime.htsStore.meta.recordCount}`);
    assert.match(runtime.htsStore.meta.releaseName, /2026HTS/i);
  });

  it('GT-01: IP plush pendant (9503.00.0073) triggers 16 CFR 1200, min MPF $34.58, volumetric freight hint, <= 3KB', async () => {
    const input = CnUsLandedCostInputSchema.parse({
      hts_code: '9503.00.0073',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 2.4,
      quantity: 500,
      shipping_mode: 'express_air',
      unit_weight_kg: 0.08,
      carton_cm: { length: 50, width: 40, height: 30 },
      units_per_carton: 100,
      target_audience: 'adult_collectible_14plus',
    });

    const res = await runtime.landedCostService.calculate(input);
    const out = res.output;

    assert.equal(out.meta.execution_mode, 'deterministic_hts');
    assert.equal(out.duty_stack.mfn_rate_pct, 0);
    assert.equal(out.duty_stack.section_301_forced_labor_pct, 12.5);
    assert.equal(out.duty_stack.section_301_forced_labor_heading, '9903.05.31');
    assert.equal(out.duty_stack.ieepa_status, 'TERMINATED_2026_02_20');
    assert.equal(out.duty_stack.effective_total_duty_pct, 12.5);

    assert.equal(out.customs_clearance.de_minimis_eligible, false);
    assert.equal(out.customs_clearance.entry_type, 'FORMAL_ENTRY');
    assert.equal(out.customs_clearance.mpf_usd, 34.58);
    assert.equal(out.customs_clearance.mpf_min_floor_triggered, true);
    assert.equal(out.customs_clearance.hmf_usd, 0);

    // 5 cartons * (50*40*30 / 5000 = 12kg) = 60kg volumetric vs 40kg actual
    assert.equal(out.logistics.actual_weight_kg, 40);
    assert.equal(out.logistics.volumetric_weight_kg, 60);
    assert.equal(out.logistics.chargeable_weight_kg, 60);
    assert.equal(out.logistics.freight_usd, 533.75);
    assert.equal(out.logistics.is_volumetric_penalized, true);
    assert.ok(out.logistics.packaging_optimization_hint?.includes('20cm'));
    assert.ok(out.logistics.packaging_optimization_hint?.includes('$533.75 -> $363.75'));
    assert.ok(out.logistics.packaging_optimization_hint?.includes('$170.00 / 31.85%'));

    assert.ok(
      out.compliance_red_flags.flags.some((f) => f.code === 'CPSC_PLUSH_AGE_DETERMINATION'),
      'Expected CPSC_PLUSH_AGE_DETERMINATION flag for 14+ plush',
    );
    assert.equal(out.compliance_red_flags.cpsc_recent_recalls_count, 18);
    assert.equal(res.upstreamCostUsd, 0);
    assert.ok(res.responseBytes <= 3072, `Response bytes ${res.responseBytes} exceeded 3072 B iron rule`);
  });

  it('GT-02: TCG / playing cards (9504.40.0000) $18,000 ocean_lcl hits exact MPF $62.35 and HMF $22.50', async () => {
    const input = CnUsLandedCostInputSchema.parse({
      hts_code: '9504.40.0000',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 1.8,
      quantity: 10_000,
      shipping_mode: 'ocean_lcl',
      freight_usd: 450,
    });

    const res = await runtime.landedCostService.calculate(input);
    const out = res.output;

    assert.equal(out.duty_stack.mfn_rate_pct, 0);
    assert.equal(out.duty_stack.section_301_forced_labor_pct, 12.5);
    assert.equal(out.customs_clearance.mpf_usd, 62.35);
    assert.equal(out.customs_clearance.mpf_min_floor_triggered, false);
    assert.equal(out.customs_clearance.mpf_max_cap_triggered, false);
    assert.equal(out.customs_clearance.hmf_usd, 22.5);
    assert.equal(out.landed_cost_summary.customs_value_fob_usd, 18_000);
    assert.equal(out.landed_cost_summary.customs_fees_usd, 84.85);
    assert.ok(res.responseBytes <= 3072);
  });

  it('GT-03: Small $400 commercial parcel (8517.62.0090) shatters $800 De Minimis myth & flags FCC + lithium battery', async () => {
    const input = CnUsLandedCostInputSchema.parse({
      hts_code: '8517.62.0090',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 8,
      quantity: 50,
      shipping_mode: 'express_air',
      material_flags: ['wireless_rf', 'lithium_battery'],
    });

    const res = await runtime.landedCostService.calculate(input);
    const out = res.output;

    assert.equal(out.customs_clearance.de_minimis_eligible, false);
    assert.equal(out.customs_clearance.de_minimis_reason, 'US_SECTION_321_SUSPENDED');
    assert.equal(out.customs_clearance.entry_type, 'FORMAL_ENTRY');
    assert.equal(out.customs_clearance.mpf_usd, 34.58);
    assert.equal(out.customs_clearance.mpf_effective_pct, 8.65);
    assert.ok(out.compliance_red_flags.pga_agencies.includes('FCC'));
    assert.ok(
      out.compliance_red_flags.flags.some((f) => f.code === 'DOT_PHMSA_UN38_3'),
      'Expected DOT_PHMSA_UN38_3 red flag',
    );
    assert.ok(res.responseBytes <= 3072);
  });

  it('GT-04: High-value $250,000 ocean_fcl steel goods (7326.90.8688) caps MPF at $670.86, HMF $312.50, stacks Sec 301 + Sec 232', async () => {
    const input = CnUsLandedCostInputSchema.parse({
      hts_code: '7326.90.8688',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 25,
      quantity: 10_000,
      shipping_mode: 'ocean_fcl',
      material_flags: ['steel'],
    });

    const res = await runtime.landedCostService.calculate(input);
    const out = res.output;

    assert.equal(out.customs_clearance.mpf_usd, 670.86);
    assert.equal(out.customs_clearance.mpf_max_cap_triggered, true);
    assert.equal(out.customs_clearance.hmf_usd, 312.5);
    // HTSUS Rev 24, III notes 16(c)(iv), 20(f) and 52(f)(1). The full-value
    // metal duty carries a 9903.05.90 exception to the note 52 surcharge.
    assert.equal(out.duty_stack.section_301_list_pct, 25);
    assert.equal(out.duty_stack.section_301_list_heading, '9903.88.03');
    assert.equal(out.duty_stack.section_301_forced_labor_pct, 0);
    assert.equal(out.duty_stack.exemption_heading, '9903.05.90');
    assert.equal(out.duty_stack.section_232_pct, 50);
    assert.equal(out.duty_stack.section_232_heading, '9903.82.02');
    assert.equal(out.duty_stack.effective_total_duty_pct, 77.9);
    assert.equal(out.landed_cost_summary.total_duty_usd, 194_750);
    assert.ok(out.meta.warnings.includes('VERIFY_301_EXCLUSION'));
    assert.ok(res.responseBytes <= 3072);
  });

  it('GT-05: Mode B natural language classification + L1 cache arbitrage across different quantity & unit_fob_usd', async () => {
    llmCallCount = 0;

    const firstInput = CnUsLandedCostInputSchema.parse({
      product_description: '304 stainless steel insulated travel mug 500ml',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 4.5,
      quantity: 300,
      shipping_mode: 'air_freight',
      material_flags: ['food_contact'],
    });

    const firstRes = await runtime.landedCostService.calculate(firstInput);
    assert.equal(firstRes.output.meta.execution_mode, 'fts_llm_classified');
    assert.equal(firstRes.output.meta.cache_hit, false);
    assert.equal(llmCallCount, 1);
    assert.ok(firstRes.upstreamCostUsd <= 0.005);
    assert.ok(firstRes.output.classification.alternatives.length >= 1);
    assert.ok(firstRes.output.compliance_red_flags.pga_agencies.includes('FDA'));

    // Second request changes quantity and unit_fob_usd -> MUST still hit L1 classification cache!
    const secondInput = CnUsLandedCostInputSchema.parse({
      product_description: '304   stainless steel insulated travel mug 500ml',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 6.2,
      quantity: 2000,
      shipping_mode: 'ocean_lcl',
      material_flags: ['food_contact'],
    });

    const t0 = performance.now();
    const secondRes = await runtime.landedCostService.calculate(secondInput);
    const elapsedMs = performance.now() - t0;

    assert.equal(secondRes.output.meta.cache_hit, true);
    assert.equal(secondRes.upstreamCostUsd, 0);
    assert.equal(llmCallCount, 1, 'LLM must NOT be called again on L1 cache hit');
    assert.ok(elapsedMs < 50, `Expected < 50ms on L1 hit, got ${elapsedMs.toFixed(2)}ms`);
    assert.equal(secondRes.output.landed_cost_summary.customs_value_fob_usd, 12_400);
    assert.ok(secondRes.responseBytes <= 3072);
  });

  it('GT-06: Validation rejects VN origin, missing hts+description, and negative FOB before execution', () => {
    const vn = CnUsLandedCostInputSchema.safeParse({
      hts_code: '9503.00.0073',
      origin_country: 'VN',
      unit_fob_usd: 2.4,
      quantity: 100,
    });
    assert.equal(vn.success, false);

    const missingBoth = CnUsLandedCostInputSchema.safeParse({
      origin_country: 'CN',
      unit_fob_usd: 2.4,
      quantity: 100,
    });
    assert.equal(missingBoth.success, false);

    const negFob = CnUsLandedCostInputSchema.safeParse({
      hts_code: '9503.00.0073',
      origin_country: 'CN',
      unit_fob_usd: -5,
      quantity: 100,
    });
    assert.equal(negFob.success, false);
  });

  it('Hong Kong origin applies 9903.05.43 (+12.5%) forced labor duty cleanly', async () => {
    const input = CnUsLandedCostInputSchema.parse({
      hts_code: '9503.00.0073',
      origin_country: 'HK',
      destination_country: 'US',
      unit_fob_usd: 3.0,
      quantity: 1000,
      shipping_mode: 'air_freight',
    });

    const res = await runtime.landedCostService.calculate(input);
    assert.equal(res.output.duty_stack.section_301_forced_labor_heading, '9903.05.43');
    assert.equal(res.output.duty_stack.section_301_forced_labor_pct, 12.5);
  });

  it('RequestCostGuard hard-blocks upstream cost above $0.015 cap (never allows negative margin)', () => {
    const guard = new RequestCostGuard(0.015, 0.12);
    guard.assertCanSpend(0.01, 'step1');
    guard.recordActual(0.01);
    assert.throws(() => guard.assertCanSpend(0.006, 'step2'), BudgetGuardError);
  });

  it('Workbench Kit real wiring verification: @website/crossborder, @website/limiter, @website/payment', () => {
    const dimKg = webCrossborder.estimateVolumetricWeightKg({
      lengthCm: 50,
      widthCm: 40,
      heightCm: 30,
      dimDivisor: 5000,
    });
    assert.equal(dimKg, 12);

    const limiter = webLimiter.createBoundedRateLimiter({ windowMs: 10_000, maxHits: 2, maxBuckets: 10 });
    assert.equal(limiter.check('client-a').allowed, true);
    assert.equal(limiter.check('client-a').allowed, true);
    assert.equal(limiter.check('client-a').allowed, false);
    limiter.clear();

    const secret = 'whsec_test_unit_123';
    const ts = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ id: 'evt_unit_1' });
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${body}`, 'utf8').digest('hex');
    const verified = webPayment.verifyHmacWebhookSignature({
      provider: 'stripe',
      rawBody: body,
      signatureHeader: `t=${ts},v1=${sig}`,
      secret,
      toleranceSec: 300,
    });
    assert.equal(verified.ok, true);
  });

  it('R01 regression: air_freight locked by 45kg min_chargeable_kg emits no false savings hint ($355 -> $355)', () => {
    const res = evaluateLogistics({
      shippingMode: 'air_freight',
      quantity: 100,
      unitWeightKg: 0.1, // 10kg actual
      cartonCm: { length: 50, width: 40, height: 40 }, // 13.33kg vol, both < 45kg floor
      unitsPerCarton: 100,
      rules: cbpRules,
    });

    assert.equal(res.actual_weight_kg, 10);
    assert.equal(res.volumetric_weight_kg, 13.33);
    assert.equal(res.chargeable_weight_kg, 45);
    assert.equal(res.freight_usd, 355);
    assert.equal(res.is_volumetric_penalized, false);
    assert.equal(res.packaging_optimization_hint, null);
  });

  it('R01 regression: express_air locked by 0.5kg step rounding emits no false savings hint ($74.75 -> $74.75)', () => {
    const res = evaluateLogistics({
      shippingMode: 'express_air',
      quantity: 100,
      unitWeightKg: 0.058, // 5.8kg actual -> steps up to 6.0kg
      cartonCm: { length: 40, width: 30, height: 25 }, // 6.0kg vol -> 6.0kg
      unitsPerCarton: 100,
      rules: cbpRules,
    });

    assert.equal(res.actual_weight_kg, 5.8);
    assert.equal(res.volumetric_weight_kg, 6);
    assert.equal(res.chargeable_weight_kg, 6);
    assert.equal(res.freight_usd, 74.75);
    assert.equal(res.is_volumetric_penalized, false);
    assert.equal(res.packaging_optimization_hint, null);
  });

  it('R01 regression: express_air recalculates full rate card including base_fee ($96.00 -> $74.75 = 22.14%, not 33%)', () => {
    const before = evaluateLogistics({
      shippingMode: 'express_air',
      quantity: 100,
      unitWeightKg: 0.056, // 5.6kg actual -> steps to 6.0kg ($74.75)
      cartonCm: { length: 50, width: 30, height: 28 }, // 8.4kg vol -> steps to 8.5kg ($96.00); old naive ratio said 33%
      unitsPerCarton: 100,
      rules: cbpRules,
    });

    assert.equal(before.freight_usd, 96);
    assert.equal(before.chargeable_weight_kg, 8.5);
    assert.equal(before.is_volumetric_penalized, true);
    assert.ok(before.packaging_optimization_hint, 'Expected verified packaging optimization hint');
    assert.match(before.packaging_optimization_hint, /from 28cm to 20cm/);
    assert.ok(before.packaging_optimization_hint.includes('$96.00 -> $74.75'));
    assert.ok(before.packaging_optimization_hint.includes('$21.25 / 22.14%'));
    assert.ok(!before.packaging_optimization_hint.includes('33%'));

    // Round-trip verification: applying the recommended height yields the exact promised freight
    const after = evaluateLogistics({
      shippingMode: 'express_air',
      quantity: 100,
      unitWeightKg: 0.056,
      cartonCm: { length: 50, width: 30, height: 20 },
      unitsPerCarton: 100,
      rules: cbpRules,
    });
    assert.equal(after.chargeable_weight_kg, 6);
    assert.equal(after.freight_usd, 74.75);
    assert.equal(after.is_volumetric_penalized, false);
    assert.equal(after.packaging_optimization_hint, null);
  });

  it('R01 regression: air_freight above 45kg floor targets 45kg cliff (45cm), not 10kg actual weight ($433 -> $355)', () => {
    const before = evaluateLogistics({
      shippingMode: 'air_freight',
      quantity: 100,
      unitWeightKg: 0.1, // 10kg actual, floor = 45kg
      cartonCm: { length: 100, width: 60, height: 60 }, // 60kg vol -> $433.00
      unitsPerCarton: 100,
      rules: cbpRules,
    });

    assert.equal(before.chargeable_weight_kg, 60);
    assert.equal(before.freight_usd, 433);
    assert.equal(before.is_volumetric_penalized, true);
    assert.ok(before.packaging_optimization_hint?.includes('from 60cm to 45cm'));
    assert.ok(before.packaging_optimization_hint?.includes('$433.00 -> $355.00'));
    assert.ok(before.packaging_optimization_hint?.includes('$78.00 / 18.01%'));

    const after = evaluateLogistics({
      shippingMode: 'air_freight',
      quantity: 100,
      unitWeightKg: 0.1,
      cartonCm: { length: 100, width: 60, height: 45 },
      unitsPerCarton: 100,
      rules: cbpRules,
    });
    assert.equal(after.chargeable_weight_kg, 45);
    assert.equal(after.freight_usd, 355);
    assert.equal(after.is_volumetric_penalized, false);
    assert.equal(after.packaging_optimization_hint, null);
  });

  it('R01 regression: user_provided freight never fabricates dollar or percentage savings estimates', () => {
    const res = evaluateLogistics({
      shippingMode: 'express_air',
      quantity: 500,
      freightUsd: 400,
      unitWeightKg: 0.08, // 40kg actual
      cartonCm: { length: 50, width: 40, height: 30 }, // 60kg vol
      unitsPerCarton: 100,
      rules: cbpRules,
    });

    assert.equal(res.freight_source, 'user_provided');
    assert.equal(res.freight_usd, 400);
    assert.equal(res.is_volumetric_penalized, true);
    assert.ok(res.packaging_optimization_hint, 'Expected physical volumetric-alignment note');
    assert.ok(res.packaging_optimization_hint.includes('30cm to 20cm'));
    assert.ok(res.packaging_optimization_hint.includes('contracted rate card'));
    assert.ok(!res.packaging_optimization_hint.includes('$'), 'Must not fabricate dollar savings for user_provided freight');
    assert.ok(!res.packaging_optimization_hint.includes('%'), 'Must not fabricate percentage savings for user_provided freight');
  });
});
