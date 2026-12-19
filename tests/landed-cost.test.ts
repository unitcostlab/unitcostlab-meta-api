import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { flattenUsitcHierarchy, runHtsSyncCli } from '../src/cli/sync-usitc-hts.js';
import { buildHtsSqlite, loadSeedRows } from '../src/tools/cn-us-landed-cost/hts-builder.js';
import { CnUsLandedCostInputSchema as schema, MATERIAL_FLAGS, SHIPPING_MODES } from '../src/tools/cn-us-landed-cost/schema.js';
import { parseMfnRate } from '../src/tools/cn-us-landed-cost/duty-engine.js';
import { amountCents } from '../src/tools/cn-us-landed-cost/money.js';
import { MaxFobReverseCalcInputSchema } from '../src/tools/max-fob-reverse-calc/schema.js';
import { MAX_FOB_REVERSE_INPUT_JSON_SCHEMA } from '../src/shells/monid-connector.js';

const demo = {
  hts_code: '9503000090', unit_fob_usd: 2.4, quantity: 500, include_cpsc_recalls: false,
  unit_weight_kg: 0.08, carton_cm: { length: 50, width: 40, height: 30 }, units_per_carton: 100,
  other_costs_usd: 150, compare_shipping: true,
  pricing: { sale_price_usd: 12.99, target_margin_pct: 30, selling_fee_pct: 15, fulfillment_per_unit_usd: 2.50, sellable_units: 480 },
};
const basic = { hts_code: '9504400000', unit_fob_usd: 1, quantity: 1000, include_cpsc_recalls: false };

describe('Landed cost quote contract', () => {
  let rt: AppRuntime;
  const temp = mkdtempSync(join(tmpdir(), 'landed-contract-'));
  const dbPath = join(temp, 'test.sqlite');
  const run = (args: Record<string, unknown>) => rt.landedCostService.calculate(schema.parse({ ...basic, ...args }));
  const quote = async (args: Record<string, unknown>) => (await run(args)).output;
  const recallKeys: string[] = [];

  before(() => {
    const { rows } = loadSeedRows();
    const extra = loadSeedRows(join(PROJECT_ROOT, 'tests/fixtures/hts-rev24.json'));
    buildHtsSqlite({
      dbPath, rows: [...rows, ...extra.rows], releaseName: extra.snapshot.release_name,
      releaseDate: extra.snapshot.release_date, sourceLabel: extra.snapshot.source,
    });
    rt = createAppRuntime({
      configOverrides: { htsDbPath: dbPath, ledgerDbPath: ':memory:', llm: { ...loadConfig().llm, apiKey: '' } },
      recallFetcher: async (word) => {
        recallKeys.push(word);
        if (word === 'playing cards') throw new Error('offline');
        return { count: 0, topHazards: [] };
      },
    });
  });
  after(() => {
    rt.close();
    rmSync(temp, { recursive: true, force: true });
  });

  it('rejects unknown fields, invalid suffixes, mismatched packing and unpriceable margins', async () => {
    for (const input of [
      { freigth_usd: 500 }, { hts_code: 'abc950300' }, { hts_code: '9503....00' },
      { carton_cm: { ...demo.carton_cm, widht: 40 } }, { units_per_carton: 4 },
      { unit_fob_usd: 0.000001, quantity: 1 }, { compare_shipping: true },
      { pricing: { target_margin_pct: 85, selling_fee_pct: 15 } }, { pricing: { sellable_units: 1001 } },
      { pricing: { sale_price_usd: 12.991 } }, { pricing: { sale_price: 15 } }, { metal_weight_pct: 101 },
      { net_weight_kg: 12, unit_weight_kg: .01 }, { etd_date: '2026-12-12', entry_date: '2026-12-02' },
      { freight_quotes_usd: { express_air: 100 } },
      { freight_quotes_usd: { air_freight: 120, ocean_fcl: 200 } },
      { freight_quotes_usd: { express_air: 100, air_freight: 0, wrong: 125 } },
      { freight_quotes_usd: { express_air: 100, air_freight: -1 } },
      { freight_quotes_usd: { express_air: 0, air_freight: 120 }, freight_usd: 0 },
      { freight_quotes_usd: { express_air: 100, air_freight: 0 }, compare_shipping: false },
    ]) assert.equal(schema.safeParse({ ...basic, ...input }).success, false, JSON.stringify(input));
    for (const hts_code of ['4202229999', '42022299', '4202224099', '8507600020', '3926909985', '9403200081']) {
      await assert.rejects(run({ hts_code }), { code: 'HTS_NOT_FOUND' });
    }
    await assert.rejects(run({ hts_code: '420222' }), { code: 'HTS_AMBIGUOUS' });
    const broad = await quote({ hts_code: '9503.00.00' });
    assert.ok(broad.meta.warnings.includes('CONFIRM_HTS_SUFFIX'));
    assert.ok(broad.classification.alternatives.length);
  });

  it('validates the rounded shipment FOB before a zero denominator can enter a quote', async () => {
    // Binary multiplication rounds this decimal extension up to 0.005.
    const belowHalfCent = { unit_fob_usd: 0.0003846153846153846, quantity: 13 };
    assert.equal(schema.safeParse({ ...basic, ...belowHalfCent }).success, false);
    for (const quantity of [0, -1, 0.5, Infinity, 1e18]) {
      assert.equal(schema.safeParse({ ...basic, unit_fob_usd: 0.0005, quantity }).success, false);
    }
    const exact = await quote({ unit_fob_usd: 0.0005, quantity: 10, freight_usd: 0 });
    assert.equal(exact.landed_cost_summary.customs_value_fob_usd, 0.01);
    assert.equal(exact.landed_cost_summary.landed_multiplier_vs_fob, 278);
  });

  it('replays the 18 public API comparison scenarios against fixed Rev. 24 and FY2027 amounts', async () => {
    // Manual inputs and assumptions are documented in docs/CN_US_LANDED_COST.md.
    // Rows: HTS, origin, sea, FOB, duty, MPF, HMF, total. All amounts in dollars.
    const rows = [
      ['9504400000', 'CN', false, 1200, 150, 34.58, 0, 1384.58],
      ['9503000073', 'CN', true, 3000, 375, 34.58, 3.75, 3413.33],
      ['4911912040', 'CN', false, 3000, 375, 34.58, 0, 3409.58],
      ['3926909989', 'CN', false, 6000, 1518, 34.58, 0, 7552.58],
      ['8507600090', 'CN', false, 3000, 1227, 34.58, 0, 4261.58],
      ['7326908688', 'CN', true, 250000, 194750, 670.86, 312.5, 445733.36],
      ['6109100040', 'CN', false, 3000, 1095, 34.58, 0, 4129.58],
      ['8517620090', 'CN', false, 10000, 750, 34.64, 0, 10784.64],
      ['8517620090', 'HK', true, 10000, 0, 34.64, 12.5, 10047.14],
      ['9504400000', 'CN', true, 250, 31.25, 2.77, 0, 284.02],
      ['9504400000', 'CN', true, 251, 31.38, 34.58, .31, 317.27],
      ['4202321000', 'CN', false, 1000, 433.1, 34.58, 0, 1467.68],
      ['9617001000', 'CN', false, 3000, 591, 34.58, 0, 3625.58],
      ['3923210095', 'CN', false, 4000, 620, 34.58, 0, 4654.58],
      ['4901990093', 'CN', false, 1500, 112.5, 34.58, 0, 1647.08],
      ['9403200082', 'CN', true, 2000, 1000, 34.58, 2.5, 3037.08],
      ['9504400000', 'HK', false, 1200, 150, 34.58, 0, 1384.58],
      ['8507600090', 'HK', false, 2500, 397.5, 34.58, 0, 2932.08],
    ] as const;
    for (const [hts_code, origin_country, sea, fob, duty, mpf, hmf, total] of rows) {
      const quantity = hts_code === '4202321000' ? 1000 : 100;
      const { landed_cost_summary: s, customs_clearance: c } = await quote({
        hts_code, origin_country, quantity, unit_fob_usd: fob / quantity,
        freight_usd: 0, shipping_mode: sea ? 'ocean_lcl' : 'air_freight',
        ...(hts_code === '4202321000' && { net_weight_kg: 100 }),
        ...(hts_code === '9403200082' && { metal_weight_pct: 15 }),
      });
      assert.deepEqual([s.customs_value_fob_usd, s.total_duty_usd, c.mpf_usd, c.hmf_usd, s.total_landed_cost_usd],
        [fob, duty, mpf, hmf, total], `${origin_country} ${hts_code} $${fob}`);
    }
  });

  it('applies note 20 conditional suffixes, note 31 and note 52 exemptions by origin', async () => {
    const wireless = await quote({ hts_code: '8517.62.0090' });
    assert.equal(wireless.duty_stack.section_301_list_heading, '9903.88.15');
    assert.equal(wireless.duty_stack.exemption_heading, '9903.05.86');
    assert.equal(wireless.landed_cost_summary.total_duty_usd, 75);
    const hk = await quote({ hts_code: '8517620090', origin_country: 'HK' });
    assert.equal(hk.duty_stack.effective_total_duty_pct, 0);
    assert.equal(hk.duty_stack.section_301_list_heading, null);
    const battery = await quote({ hts_code: '8507600090' });
    assert.equal(battery.duty_stack.section_301_list_heading, '9903.91.06');
    assert.equal(battery.duty_stack.effective_total_duty_pct, 40.9);
    assert.equal((await quote({ hts_code: '9617001000' })).duty_stack.section_301_list_pct, 0);
    assert.equal((await quote({ hts_code: '7117199000' })).duty_stack.section_301_list_pct, 7.5);
    assert.equal((await quote({ hts_code: '4901990093' })).duty_stack.exemption_heading, '9903.05.92');
  });

  it('distinguishes whole-line claims, conditional exclusions, informational use and unresolved scope', async () => {
    const goods = { hts_code: '3923210095', unit_fob_usd: 4, freight_usd: 50 };
    const bags = await quote({ ...goods, entry_date: '2027-01-10' });
    assert.deepEqual(bags.duty_stack.section_301_exclusion,
      { heading: '9903.88.69', through: '2027-01-09', saved_usd: 1000, rate_pct: 25 });
    assert.equal(bags.landed_cost_summary.total_duty_usd, 620);
    assert.ok(bags.meta.warnings.includes('CHECK_301_EXPIRY'));
    assert.deepEqual(bags.transit_tariff_risk?.duty_exposure_range_pct, { min_pct: 15.5, max_pct: 40.5 });
    assert.equal((await quote({ ...goods, origin_country: 'HK' })).duty_stack.section_301_exclusion, undefined);
    assert.equal((await quote({ hts_code: '3926909915' })).duty_stack.section_301_exclusion?.saved_usd, 75);
    const ambiguous = await quote({ hts_code: '3926909989' });
    assert.ok(ambiguous.meta.warnings.includes('VERIFY_301_EXCLUSION'));
    assert.equal(ambiguous.duty_stack.section_301_list_pct, 7.5);
    const photos = { hts_code: '4911912040' };
    assert.ok((await quote(photos)).meta.warnings.includes('VERIFY_INFORMATIONAL_USE'));
    assert.equal((await quote({ ...photos, informational_material: true })).duty_stack.exemption_heading, '9903.05.92');
    assert.equal((await quote({ ...photos, informational_material: false })).duty_stack.effective_total_duty_pct, 12.5);
    await assert.rejects(run({ informational_material: true }), { code: 'INFORMATIONAL_SCOPE_REQUIRED' });
    for (const hts_code of ['8426190000', '2931909052']) {
      await assert.rejects(run({ hts_code }), { code: 'DUTY_SCOPE_REQUIRED', httpStatus: 400 });
    }
  });

  it('tests the 15% metal threshold and does not infer Section 232 from a material alone', async () => {
    const rack = { hts_code: '9403200082' };
    await assert.rejects(run(rack), { code: 'METAL_SHARE_REQUIRED' });
    const thin = await quote({ ...rack, metal_weight_pct: 14.99 });
    const thick = await quote({ ...rack, metal_weight_pct: 15 });
    assert.equal(thin.duty_stack.section_232_pct, 0);
    assert.equal(thin.duty_stack.section_301_forced_labor_pct, 12.5);
    assert.equal(thick.duty_stack.section_232_heading, '9903.82.09');
    assert.equal(thick.duty_stack.section_232_pct, 25);
    assert.equal(thick.duty_stack.exemption_heading, '9903.05.90');
    assert.equal((await quote({ material_flags: ['steel'] })).duty_stack.section_232_pct, 0);
  });

  it('separates specific and ad valorem duty, never substitutes gross for net weight', async () => {
    const item = { hts_code: '4202321000', unit_weight_kg: 0.12 };
    await assert.rejects(run(item), { code: 'NET_WEIGHT_REQUIRED' });
    const byKg = await quote({ ...item, net_weight_kg: 100 });
    assert.equal(byKg.duty_stack.specific_duty_usd, 12.1);
    assert.equal(byKg.duty_stack.effective_total_duty_pct, 43.31);
    assert.equal(byKg.landed_cost_summary.total_duty_usd, 433.1);
    const pair = await quote({ hts_code: '6402912600', unit_fob_usd: 3 });
    assert.equal(pair.duty_stack.specific_duty_usd, 900);
    assert.equal(parseMfnRate('0.4¢ each + 6.4%', 1000).specificCents, 400);
    assert.equal(parseMfnRate('$1.34/1000', 1500).specificCents, 201);
    for (const hts_code of ['6103220010', '91022130']) {
      await assert.rejects(run({ hts_code }), { code: 'MFN_REVIEW_REQUIRED' });
    }
    assert.equal(amountCents(1.005), 101);
    assert.equal(amountCents(0.0049, 500), 245);
  });

  it('uses strict >$250 and >$2500 entry thresholds and exempts informal ocean freight from HMF', async () => {
    for (const [hts_code, threshold] of [['9504400000', 250], ['8517130000', 2500]] as const) {
      const args = { hts_code, shipping_mode: 'ocean_lcl', quantity: 1, unit_fob_usd: threshold, freight_usd: 0 };
      const informal = (await quote(args)).customs_clearance;
      assert.equal(informal.entry_type, 'INFORMAL_ENTRY');
      assert.equal(informal.mpf_usd, 2.77);
      assert.equal(informal.hmf_usd, 0);
      const formal = (await quote({ ...args, unit_fob_usd: threshold + .01 })).customs_clearance;
      assert.equal(formal.entry_type, 'FORMAL_ENTRY');
      assert.equal(formal.mpf_usd, 34.58);
      assert.equal(formal.hmf_usd, threshold === 250 ? 0.31 : 3.13);
    }
  });

  it('prices dense LCL, multi-container FCL, payload limits, partial cartons and air step boundaries', async () => {
    const box = { carton_cm: { length: 100, width: 100, height: 100 }, units_per_carton: 1 };
    const lcl = await quote({ ...box, shipping_mode: 'ocean_lcl', unit_weight_kg: 3500, quantity: 1 });
    assert.equal(lcl.logistics.chargeable_weight_kg, 3500);
    assert.equal(lcl.logistics.freight_usd, 787.50);
    const fcl = await quote({ ...box, shipping_mode: 'ocean_fcl', unit_weight_kg: 1, quantity: 137 });
    assert.deepEqual(fcl.logistics.containers, { ft20: 1, hc40: 2 });
    assert.equal(fcl.logistics.freight_usd, 9750);
    const payload = await quote({ ...box, shipping_mode: 'ocean_fcl', unit_weight_kg: 9000, quantity: 3 });
    assert.deepEqual(payload.logistics.containers, { ft20: 2, hc40: 0 });
    assert.equal((await quote({ shipping_mode: 'ocean_fcl' })).logistics.freight_usd, null);
    assert.equal((await quote({ ...box, units_per_carton: 10, quantity: 11 })).logistics.volumetric_weight_kg, 400);
    assert.equal((await quote({ unit_weight_kg: 0.5001, quantity: 1 })).logistics.chargeable_weight_kg, 1);
  });

  it('distinguishes omitted freight and explicit $0, even when planning a sale', async () => {
    const args = { pricing: demo.pricing, other_costs_usd: 150, quantity: 500, unit_fob_usd: 2.4 };
    const partial = await quote(args);
    assert.equal(partial.meta.quote_status, 'partial');
    assert.deepEqual(partial.pricing, { sellable_units: 480, max_freight_usd: 694.78 });
    const free = await quote({ ...args, freight_usd: 0 });
    assert.equal(free.logistics.freight_source, 'user_provided');
    assert.equal(free.meta.quote_status, 'estimate');
    assert.equal(free.pricing?.meets_target, true);
    assert.equal(free.pricing?.max_freight_usd, 694.78);
  });

  it('reconciles every mode to a direct quote, including ocean HMF and user overrides', async () => {
    const result = await run(demo);
    assert.equal(result.upstreamCostUsd, 0);
    assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
    assert.ok(result.responseBytes <= 3072);
    assert.deepEqual(result.output.shipping_comparison, {
      landed_usd: { express_air: 2068.33, air_freight: 1915.58, ocean_lcl: 1961.08, ocean_fcl: 3986.08 },
      lowest_mode: 'air_freight', saving_usd: 152.75,
      lowest_meets_target: true, lowest_margin_pct: 35.0324, lowest_max_unit_fob_usd: 2.95,
    });
    const contracted = await quote({ ...demo, freight_usd: 410 });
    for (const mode of SHIPPING_MODES) {
      const direct = await quote({ ...demo, compare_shipping: false, shipping_mode: mode, freight_usd: mode === 'express_air' ? 410 : undefined });
      assert.equal(contracted.shipping_comparison?.landed_usd[mode], direct.landed_cost_summary.total_landed_cost_usd);
    }
    assert.equal(contracted.shipping_comparison?.saving_usd, 29);
    assert.ok(contracted.meta.warnings.includes('MIXED_FREIGHT_SOURCES'));
  });

  it('compares carrier totals without packing data and can overturn the cheapest freight after HMF', async () => {
    const request = { quantity: 500, unit_fob_usd: 2.4, other_costs_usd: 150, pricing: demo.pricing,
      freight_quotes_usd: { express_air: 750, air_freight: 640, ocean_lcl: 639 } };
    const out = await quote(request);
    assert.equal(out.logistics.freight_source, 'user_provided');
    assert.equal(out.pricing?.meets_target, false);
    assert.deepEqual(out.shipping_comparison, {
      basis: 'carrier_quotes', landed_usd: { express_air: 2284.58, air_freight: 2174.58, ocean_lcl: 2175.08 },
      lowest_mode: 'air_freight', saving_usd: 110, lowest_meets_target: true,
      lowest_margin_pct: 30.8786, lowest_max_unit_fob_usd: 2.49,
    });
    for (const [shipping_mode, limit] of [['express_air', 2.30], ['air_freight', 2.49]] as const) {
      const chosen = await quote({ ...request, shipping_mode });
      assert.equal(chosen.pricing?.max_unit_fob_usd, limit);
      assert.equal((await quote({ ...request, shipping_mode, unit_fob_usd: limit })).pricing?.meets_target, true);
      assert.equal((await quote({ ...request, shipping_mode, unit_fob_usd: limit + .01 })).pricing?.meets_target, false);
    }
    // A switch into ocean changes the FOB ceiling as HMF varies with customs value.
    const ocean = { ...request, freight_quotes_usd: { express_air: 750, ocean_lcl: 500 } };
    const switched = await quote(ocean);
    const direct = await quote({ ...ocean, shipping_mode: 'ocean_lcl' });
    assert.equal(switched.shipping_comparison?.lowest_margin_pct, direct.pricing?.margin_pct);
    assert.equal(switched.shipping_comparison?.lowest_max_unit_fob_usd, direct.pricing?.max_unit_fob_usd);
    assert.equal(switched.shipping_comparison?.lowest_meets_target, direct.pricing?.meets_target);
    const free = await quote({ ...request, compare_shipping: true, freight_quotes_usd: { express_air: 0, air_freight: 0 } });
    assert.equal(free.shipping_comparison?.lowest_mode, 'express_air');
    assert.equal(free.shipping_comparison?.saving_usd, 0);
    assert.equal(free.logistics.freight_usd, 0);
    assert.ok(!('ocean_lcl' in free.shipping_comparison!.landed_usd));
    const edge = await quote({ shipping_mode: 'ocean_lcl', freight_quotes_usd: { ocean_lcl: 5, air_freight: 0 },
      quantity: 1, unit_fob_usd: 1000, pricing: { sale_price_usd: 1160 } });
    assert.equal(edge.pricing?.max_freight_usd, null);
    assert.equal(edge.shipping_comparison?.lowest_meets_target, true);
  });

  it('rounds target and break-even prices upward and verifies both budget ceilings to the cent', async () => {
    const out = await quote(demo);
    assert.deepEqual(out.pricing, {
      sellable_units: 480, contribution_usd: 2031.59, margin_pct: 32.5826,
      break_even_price_usd: 8.02, target_price_usd: 12.39, meets_target: true,
      max_unit_fob_usd: 2.68, max_freight_usd: 694.78,
    });
    const withSale = (price: number) => quote({ ...demo, pricing: { ...demo.pricing, sale_price_usd: price } });
    assert.equal((await withSale(12.39)).pricing?.meets_target, true);
    assert.equal((await withSale(12.38)).pricing?.meets_target, false);
    assert.ok((await withSale(8.02)).pricing!.contribution_usd! >= 0);
    assert.ok((await withSale(8.01)).pricing!.contribution_usd! < 0);
    for (const [key, limit] of [['unit_fob_usd', 2.68], ['freight_usd', 694.78]] as const) {
      assert.equal((await quote({ ...demo, [key]: limit })).pricing?.meets_target, true);
      assert.equal((await quote({ ...demo, [key]: limit + .01 })).pricing?.meets_target, false);
    }
    const loss = await withSale(1);
    assert.equal(loss.pricing?.max_unit_fob_usd, null);
    assert.equal(loss.pricing?.max_freight_usd, null);
  });

  it('checks the supplier ceiling across formal entry discontinuities, MPF tiers and specific duties', async () => {
    for (const quantity of [1, 10, 250, 1000, 10_000, 200_000]) {
      for (const hts_code of ['9504400000', '8517130000', '4202321000']) {
        const extra = { quantity, hts_code, shipping_mode: 'ocean_lcl', freight_usd: 1,
          net_weight_kg: quantity / 5, pricing: { sale_price_usd: 18.95, target_margin_pct: 22.5, selling_fee_pct: 8.75 } };
        const ceiling = (await quote(extra)).pricing!.max_unit_fob_usd!;
        assert.ok(ceiling > 0);
        assert.equal((await quote({ ...extra, unit_fob_usd: ceiling })).pricing!.meets_target, true);
        assert.equal((await quote({ ...extra, unit_fob_usd: ceiling + 0.01 })).pricing!.meets_target, false);
      }
    }
  });

  it('agrees with reverse pricing on statutory rates, exact-cent orders and HMF for the same budget', async () => {
    const reverse = (hts_code: string, quantity: number, price: number) =>
      rt.maxFobReverseCalcService.evaluate(MaxFobReverseCalcInputSchema.parse({
        hts_code, quantity, retail_price_usd: price, target_net_margin_pct: 30,
        platform_referral_fee_pct: 15, fulfillment_fee_usd: 2.50, shipping_mode: 'ocean_lcl',
        freight_per_unit_usd: 1, target_acos_pct: 0, returns_allowance_pct: 0,
      })).output.max_fob_result;
    for (const [hts_code, count, price, expected] of [
      ['9504400000', 3, 17, 4.38], ['7326908688', 3, 17, 2.77],
      ['9504400000', 500, 20, 6.59], ['8507600090', 500, 20, 5.26],
    ] as const) {
      const calc = reverse(hts_code, count, price);
      assert.equal(calc.max_unit_fob_usd, expected);
      const forward = await quote({
        hts_code, quantity: count, unit_fob_usd: expected, shipping_mode: 'ocean_lcl', freight_usd: count,
        pricing: { ...demo.pricing, sellable_units: count, sale_price_usd: price },
      });
      assert.equal(forward.pricing?.max_unit_fob_usd, expected);
      assert.equal(forward.landed_cost_summary.total_landed_cost_usd, calc.total_landed_cost_at_max_fob_usd);
    }
    assert.throws(() => reverse('420222', 3, 17), { code: 'HTS_AMBIGUOUS' });
    assert.throws(() => reverse('4202321000', 500, 20), { code: 'NET_WEIGHT_REQUIRED' });
    assert.throws(() => reverse('9403200082', 500, 20), { code: 'METAL_SHARE_REQUIRED' });
  });

  it('reconciles the worked three-carrier negotiation including loss, extra costs and the first unaffordable cent', async () => {
    const shipment = {
      hts_code: '9504400000', origin_country: 'CN', quantity: 500, other_costs_usd: 150,
      freight_quotes_usd: { express_air: 750, air_freight: 640, ocean_lcl: 639 },
    };
    const pricing = demo.pricing;
    const forward = await quote({ ...shipment, unit_fob_usd: 2.4, pricing });
    const routes = forward.shipping_comparison!;
    const orders = [2.40, 2.49, 2.50];
    const reverse = rt.maxFobReverseCalcService.evaluate(MaxFobReverseCalcInputSchema.parse({
      ...shipment, shipping_mode: routes.lowest_mode, sellable_units: pricing.sellable_units,
      retail_price_usd: pricing.sale_price_usd, platform_referral_fee_pct: pricing.selling_fee_pct,
      fulfillment_fee_usd: pricing.fulfillment_per_unit_usd, target_net_margin_pct: pricing.target_margin_pct,
      target_acos_pct: 0, returns_allowance_pct: 0,
      supplier_quotes: orders.map(quoted_fob_usd => ({ moq: shipment.quantity, quoted_fob_usd })),
    })).output;
    assert.equal(reverse.max_fob_result.landed_budget_usd, 2229.36);
    assert.equal(reverse.max_fob_result.next_cent_over_budget_usd, 1.47);
    assert.equal(reverse.max_fob_result.max_unit_fob_usd, routes.lowest_max_unit_fob_usd);
    assert.equal(reverse.shipping_comparison?.max_fob_usd.express_air, forward.pricing!.max_unit_fob_usd);
    assert.equal(reverse.quote_tier_comparisons.length, orders.length);
    for (const [i, comparison] of reverse.quote_tier_comparisons.entries()) {
      const direct = await quote({ ...shipment, unit_fob_usd: orders[i], pricing, shipping_mode: routes.lowest_mode });
      assert.equal(comparison.landed_order_usd, direct.landed_cost_summary.total_landed_cost_usd);
      assert.equal(comparison.projected_net_margin_pct, direct.pricing!.margin_pct);
      assert.equal(comparison.verdict === 'PASS', direct.pricing!.meets_target);
    }
  });

  it('passes cent prices and percentages from a carrier comparison to the reverse quote client', async () => {
    const shipment = {
      hts_code: '9504400000', quantity: 500, other_costs_usd: 150,
      freight_quotes_usd: { express_air: 750.07, air_freight: 640.29, ocean_lcl: 639.5 },
    };
    const pricing = { ...demo.pricing, sale_price_usd: 19.99, selling_fee_pct: 1.15,
      target_margin_pct: 29.08, fulfillment_per_unit_usd: 2.49 };
    const forward = await quote({ ...shipment, unit_fob_usd: 2.4, pricing });
    const routes = forward.shipping_comparison!;
    const input = {
      ...shipment, shipping_mode: routes.lowest_mode, sellable_units: pricing.sellable_units,
      retail_price_usd: pricing.sale_price_usd, platform_referral_fee_pct: pricing.selling_fee_pct,
      target_net_margin_pct: pricing.target_margin_pct, fulfillment_fee_usd: pricing.fulfillment_per_unit_usd,
      target_acos_pct: 0, returns_allowance_pct: 0,
    };
    const gate = new AjvJsonSchemaValidator().getValidator(MAX_FOB_REVERSE_INPUT_JSON_SCHEMA as JsonSchemaType);
    const accepted = gate(input);
    assert.ok(accepted.valid, accepted.errorMessage);
    const reverse = rt.maxFobReverseCalcService.evaluate(MaxFobReverseCalcInputSchema.parse(input)).output;
    assert.equal(reverse.max_fob_result.max_unit_fob_usd, routes.lowest_max_unit_fob_usd);
    assert.equal(MaxFobReverseCalcInputSchema.safeParse({ ...input, target_net_margin_pct: 29.0815 }).success, true);
    for (const bad of [{ retail_price_usd: 19.991 }, { retail_price_usd: 100000.01 }, { target_net_margin_pct: 0.99 },
      { target_net_margin_pct: 29.08151 }, { platform_referral_fee_pct: 1e-7 }]) {
      assert.equal(MaxFobReverseCalcInputSchema.safeParse({ ...input, ...bad }).success, false);
    }
  });

  it('uses Chinese sourcing terms for ranked candidates and labels every inferred code', async () => {
    for (const [description, expected] of [
      ['3–12岁毛绒玩具钥匙扣', '9503.00.00.73'], ['集换式卡牌游戏', '9504.40.00.00'], ['亚克力立牌', '3926.90.99.89'],
      ['充电宝', '8507.60.00.90'], ['保温杯', '9617.00.10.00'], ['盲盒', '9503.00.00.90'],
      ['婴幼儿毛绒玩具', '9503.00.00.71'], ['14+毛绒公仔', '9503.00.00.90'], ['成人毛绒钥匙扣', '9503.00.00.90'],
      ['偶像写真小卡', '4911.91.20.40'], ['非游戏集换式照片卡', '4911.91.20.40'], ['游戏卡牌', '9504.40.00.00'],
      ['0.6mm胶印照片卡', '4911.91.30.00'], ['数字数码印刷小卡', '4911.91.40.40'], ['明信片', '4909.00.20.00'],
      ['平面纸图粘在亚克力立牌', '4911.91.40.40'], ['毛绒玩具包装盒', '4819.20.00.40'],
      ['女式纯棉T恤', '6109.10.00.40'], ['女童纯棉T恤', '6109.10.00.45'], ['书包', '4202.92.31.20'],
      ['usb-c fast wall charger power adapter 65w', '8504.40.95.20'], ['150W充电器', '8504.40.95.20'],
      ['151瓦充电器', '8504.40.95.30'], ['2.1L保温杯', '9617.00.40.00'], ['1500毫升保温杯', '9617.00.30.00'],
      ['aluminum laptop stand foldable desk holder', '8473.30.51.00'], ['手机壳', '3926.90.99.89'],
    ]) {
      const result = await quote({ product_description: description, hts_code: undefined });
      assert.equal(result.classification.hts_code, expected, description);
      assert.ok(result.meta.warnings.includes('CONFIRM_CLASSIFICATION'));
      assert.ok(result.classification.confidence < 1);
      assert.ok(result.classification.disambiguation.needed && result.classification.disambiguation.question);
    }
    const plush = await quote({ product_description: '毛绒玩具', hts_code: undefined });
    assert.match(plush.classification.disambiguation.question!, /age/);
    assert.deepEqual(plush.classification.alternatives.map(a => a.hts_code), ['9503.00.00.73', '9503.00.00.71']);
    for (const product_description of ['无法识别', '不锈钢', '纯棉毛绒玩具收纳袋', 'fake nonsensical model zxqzz1']) {
      await assert.rejects(run({ product_description, hts_code: undefined }), { code: 'CLASSIFICATION_NO_MATCH' });
    }
  });

  it('separates the article, its retail packing and a separately imported accessory', async () => {
    for (const [description, code] of [
      ['儿童毛绒玩具，6岁，彩盒包装', '9503000073'], ['彩盒装游戏卡牌', '9504400000'],
      ['彩盒包装的游戏卡牌套装', '9504400000'], ['扑克牌套装', '9504400000'],
      ['playing cards with paperboard box', '9504400000'], ['带包装盒的手机壳', '3926909989'],
      ['纯棉T恤，纸盒包装', '6109100012'], ['手办，带彩盒', '9503000090'],
      ['毛绒玩具包装盒', '4819200040'], ['卡牌游戏用彩盒', '4819200040'],
      ['non-corrugated folding carton for playing cards', '4819200040'],
      ['非游戏用蓝牙耳机', '8518302000'], ['儿童毛绒玩具', '9503000073'],
      ['2岁毛绒娃娃', '9503000071'], ['16岁毛绒公仔', '9503000090'],
      ['plush toy ages 10 and up', '9503000073'],
      ['14+毛绒公仔，警告：不适合3岁以下儿童', '9503000090'],
      ['毛绒玩具，适用6岁以上，不适合3岁以下儿童', '9503000073'],
      ['plush toy ages 14+ not for children under 3', '9503000090'],
    ] as const) {
      const out = await quote({ product_description: description, hts_code: undefined });
      assert.equal(out.classification.hts_code.replaceAll('.', ''), code, description);
      assert.ok(out.meta.warnings.includes('CONFIRM_CLASSIFICATION'));
    }
    for (const product_description of ['游戏卡牌保护套', 'trading card game sleeves', '盲盒公仔收纳盒',
      '手办展示架', '徽章背卡', '棉花娃娃衣服']) {
      await assert.rejects(run({ product_description, hts_code: undefined }),
        { code: 'CLASSIFICATION_NO_MATCH', message: /accessory/i });
    }
  });

  it('separates a clean category lookup from failed, cached, disabled and inapplicable recalls', async () => {
    const failure = await quote({ include_cpsc_recalls: true });
    assert.equal(failure.compliance_red_flags.recall_status, 'unavailable');
    assert.equal(failure.compliance_red_flags.cpsc_recent_recalls_count, null);
    await quote({ include_cpsc_recalls: true });
    assert.equal(recallKeys.filter((k) => k === 'playing cards').length, 1);
    const clean = await quote({ hts_code: '9503000073', include_cpsc_recalls: true });
    assert.equal(clean.compliance_red_flags.recall_status, 'checked');
    assert.equal(clean.compliance_red_flags.cpsc_recent_recalls_count, 0);
    assert.equal((await quote({})).compliance_red_flags.recall_status, 'disabled');
    assert.equal((await quote({ hts_code: '4202221500', include_cpsc_recalls: true })).compliance_red_flags.recall_status, 'not_applicable');
  });

  it('keeps every risk code and price in a <=3072-byte multi-feature response', async () => {
    const { output: out, responseBytes } = await run({
      ...demo, material_flags: MATERIAL_FLAGS, target_audience: 'adult_collectible_14plus',
      product_description: 'Adult collectible plush toy', etd_date: '2026-07-01', entry_date: '2027-01-02',
      include_cpsc_recalls: true,
    });
    assert.ok(responseBytes <= 3072, String(responseBytes));
    assert.equal(out.meta.compacted, true);
    const risk = out.compliance_red_flags;
    assert.ok(risk.flags.length, 'A compact quote must still show the highest priority flag');
    const codes = [...risk.flags.map((f) => f.code), ...(risk.additional_flag_codes ?? [])];
    assert.equal(new Set(codes).size, 8);
    assert.ok(codes.includes('USDA_LACEY_ACT_ISPM15'));
    assert.ok(codes.includes('CPSC_PLUSH_AGE_DETERMINATION'));
    assert.equal(out.pricing?.max_unit_fob_usd, 2.68);
    assert.equal(out.shipping_comparison?.lowest_mode, 'air_freight');
  });

  it('bounds large quotes without trading away cents or compliance codes', async () => {
    const shipment = {
      ...demo, quantity: 9_999_999, unit_fob_usd: 58765.123456, unit_weight_kg: 977.5532,
      shipping_mode: 'ocean_fcl', units_per_carton: 17, other_costs_usd: 4_999_999.99,
      carton_cm: { length: 145.888, width: 147, height: 101.2345 },
      pricing: { ...demo.pricing, sellable_units: 9_218_756, sale_price_usd: 958637.99, selling_fee_pct: 25.77 },
      include_cpsc_recalls: true, material_flags: MATERIAL_FLAGS, target_audience: 'children_under_12',
      etd_date: '2026-06-01', entry_date: '2027-01-02',
    };
    const { output, responseBytes } = await run(shipment);
    assert.ok(responseBytes <= 3072);
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
    assert.ok(output.compliance_red_flags.flags[0]?.code);
    assert.equal(output.landed_cost_summary.total_landed_cost_usd, output.shipping_comparison?.landed_usd.ocean_fcl);
    assert.equal(output.landed_cost_summary.customs_value_fob_usd, 587651175794.88);
    const full = await run({ ...shipment, hts_code: '6505008015', supplier_name: 'Example Manufacturing Co',
      net_weight_kg: 987656789.34, transshipment_country: 'VN', etd_date: '2026-06-01', entry_date: '2027-01-02',
      material_flags: MATERIAL_FLAGS, include_cpsc_recalls: true,
      freight_quotes_usd: { express_air: 4999999.99, air_freight: 4956899.92, ocean_fcl: 4999999.50, ocean_lcl: 4999994.22 } });
    assert.ok(full.responseBytes <= 3072);
    assert.equal(full.output.duty_stack.section_301_exclusion?.heading, '9903.88.69');
    assert.equal(full.output.duty_stack.specific_duty_usd, 184691819.61);
    assert.ok(full.output.compliance_red_flags.flags[0]?.code);
    assert.equal(full.output.shipping_comparison?.lowest_mode, 'air_freight');
    assert.ok(full.output.shipping_comparison?.lowest_max_unit_fob_usd);
    await assert.rejects(run({ ...shipment, pricing: { sellable_units: 1, target_margin_pct: 99.99 } }),
      { code: 'AMOUNT_PRECISION_EXCEEDED', httpStatus: 400 });
  });

  it('inherits parent footnotes and refuses to swap an incomplete or changing revision', async (t) => {
    const rows = flattenUsitcHierarchy([
      { htsno: '9503.00.00', indent: 0, general: 'Free', footnotes: [{ value: 'Parent note' }] },
      { htsno: '9503.00.00.90', indent: 1, footnotes: [{ value: 'Child note' }] },
      { htsno: '4420.11.00', indent: 2, general: '3.2%', footnotes: [{ value: 'Wood note' }] },
      { htsno: '4420.11.00.10', indent: 4, description: 'Of mango wood' },
      { htsno: '4420.11.00.30', indent: 4, description: 'Of teak' },
      { htsno: '4420.12.00', indent: 1, general: 'Free', footnotes: [{ value: 'Legal note' }] },
      { indent: 2, description: 'Wood', footnotes: [{ value: 'Group note' }] },
      { htsno: '4420.12.00.10', indent: 3, footnotes: [{ value: 'Leaf note' }] },
    ]);
    assert.equal(rows[1]?.footnotes_text, 'Parent note | Child note');
    assert.equal(rows[3]?.general, '3.2%');
    assert.equal(rows[4]?.footnotes_text, 'Wood note');
    assert.equal(rows[6]?.footnotes_text, 'Legal note | Group note | Leaf note');
    const destination = join(temp, 'retained.sqlite');
    writeFileSync(destination, 'intact');
    const release = [{ status: 'current', name: '2026HTSRev24', date: '12/07/2026' }];
    const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) =>
      Response.json(url.includes('releaseList') ? release : []));
    const args = ['--full', '--out', destination];
    await assert.rejects(runHtsSyncCli(args), /incomplete/);
    assert.equal(readFileSync(destination, 'utf8'), 'intact');
    fetchMock.mock.mockImplementation(async () => Response.json([{ ...release[0], name: '2027HTSBasic' }]));
    await assert.rejects(runHtsSyncCli(args), /Review Chapter 99/);
    await assert.rejects(runHtsSyncCli(['--seed-only', '--out', destination]), /subset/);
    assert.equal(readFileSync(destination, 'utf8'), 'intact');
  });
});
