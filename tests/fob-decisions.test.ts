import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { buildHtsSqlite, loadSeedRows } from '../src/tools/cn-us-landed-cost/hts-builder.js';
import { CnUsLandedCostInputSchema, SHIPPING_MODES } from '../src/tools/cn-us-landed-cost/schema.js';
import {
  MaxFobReverseCalcInputSchema as schema, MAX_FOB_REVERSE_SEO_METADATA as tool,
} from '../src/tools/max-fob-reverse-calc/schema.js';

process.env.LOG_SILENT = '1';
const cards = {
  retail_price_usd: 10.01, quantity: 500, hts_code: '9504400000', target_net_margin_pct: 30,
  platform_referral_fee_pct: 15, target_acos_pct: 0, returns_allowance_pct: 0,
  fulfillment_fee_usd: 2.5, shipping_mode: 'ocean_lcl', freight_per_unit_usd: 1,
};
const manual = {
  retail_price_usd: 270, quantity: 1, duty_rate_pct: 0, target_net_margin_pct: 5,
  platform_referral_fee_pct: 0, target_acos_pct: 0, returns_allowance_pct: 0,
  fulfillment_fee_usd: 0, freight_per_unit_usd: 0,
};
const packing = {
  unit_weight_kg: 0.1, units_per_carton: 100, carton_cm: { length: 50, width: 40, height: 30 },
};
const example = tool.inputExample;

describe('Max FOB order proof and supplier negotiation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fob-decisions-'));
  let runtime: AppRuntime;
  const run = (args: unknown) => runtime.maxFobReverseCalcService.evaluate(schema.parse(args));
  const calculate = (args: unknown) => run(args).output;
  const forward = async (args: unknown) =>
    (await runtime.landedCostService.calculate(CnUsLandedCostInputSchema.parse(args))).output;

  before(() => {
    const dbPath = join(dir, 'rev24.sqlite');
    const seed = loadSeedRows();
    const { rows, snapshot } = loadSeedRows(join(PROJECT_ROOT, 'tests/fixtures/hts-rev24.json'));
    buildHtsSqlite({
      dbPath, rows: [...seed.rows, ...rows], releaseName: snapshot.release_name,
      releaseDate: snapshot.release_date, sourceLabel: snapshot.source,
    });
    const config = loadConfig();
    runtime = createAppRuntime({
      configOverrides: { htsDbPath: dbPath, ledgerDbPath: ':memory:', llm: { ...config.llm, apiKey: '' },
        auth: { ...config.auth, required: false }, x402: { ...config.x402, enabled: false } },
      recallFetcher: async () => { throw new Error('FOB execution should never fetch recalls'); },
    });
  });
  after(() => {
    runtime.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('does not turn a rounded per-piece fee into permission to overbid', () => {
    const out = calculate(cards);
    const limit = out.max_fob_result;
    assert.equal(limit.max_unit_fob_usd, 1.71);
    assert.equal(limit.landed_budget_usd, 1502.75);
    assert.equal(limit.total_landed_cost_at_max_fob_usd, 1497.53);
    assert.equal(limit.margin_at_max_pct, 30.1043);
    assert.equal(limit.next_cent_over_budget_usd, 0.41);
  });

  it('agrees with forward #1 at the ceiling and one cent higher across duties, modes, losses and shipment fees', async () => {
    const cases = [
      {}, { hts_code: '9504400000', origin_country: 'HK' },
      { hts_code: '4202321000', net_weight_kg: 100 },
      { hts_code: '6402912600' },
      { hts_code: '9403200082', metal_weight_pct: 14.99 }, { hts_code: '9403200082', metal_weight_pct: 15 },
      { hts_code: '4911912040', informational_material: true },
      { hts_code: '3923210095' },
      { hts_code: '8507600090', quantity: 100_000, sellable_units: 95_000, other_costs_usd: 109.99 },
    ];
    for (const extra of cases) {
      for (const mode of SHIPPING_MODES) {
        const input = schema.parse({ ...cards, ...extra, shipping_mode: mode, retail_price_usd: 32.99,
          platform_referral_fee_pct: 15.01, target_acos_pct: 5.01, returns_allowance_pct: 2.97,
          other_variable_cost_usd: 0.35 });
        const limit = runtime.maxFobReverseCalcService.evaluate(input).output.max_fob_result;
        const price = limit.max_unit_fob_usd;
        assert.ok(price > 0);
        const quote = (fob: number) => forward({
          hts_code: input.hts_code, quantity: input.quantity, unit_fob_usd: fob,
          metal_weight_pct: input.metal_weight_pct, net_weight_kg: input.net_weight_kg,
          informational_material: input.informational_material, other_costs_usd: input.other_costs_usd,
          origin_country: input.origin_country, shipping_mode: mode, freight_usd: input.quantity,
          include_cpsc_recalls: false, include_trade_remedy_radar: false,
          pricing: { sale_price_usd: 32.99, selling_fee_pct: 22.99, target_margin_pct: 30,
            fulfillment_per_unit_usd: 2.85, sellable_units: input.sellable_units },
        });
        const at = await quote(price);
        const next = await quote(Number((price + 0.01).toFixed(2)));
        assert.equal(at.pricing?.max_unit_fob_usd, price, input.hts_code);
        assert.equal(at.pricing?.meets_target, true);
        assert.equal(next.pricing?.meets_target, false);
        assert.equal(at.landed_cost_summary.total_landed_cost_usd, limit.total_landed_cost_at_max_fob_usd);
        assert.equal(at.pricing?.margin_pct, limit.margin_at_max_pct);
        assert.equal(Number((next.landed_cost_summary.total_landed_cost_usd - limit.landed_budget_usd).toFixed(2)),
          limit.next_cent_over_budget_usd);
      }
    }
  });

  it('proves both formal-entry cliffs and rounds MPF half cents only for display', () => {
    for (const [chapter99_applies, retail_price_usd, threshold, shortfall] of [
      [true, 270, 250, 28.4], [false, 2640, 2500, 29.72],
    ] as const) {
      const limit = calculate({ ...manual, chapter99_applies, retail_price_usd }).max_fob_result;
      assert.equal(limit.entry_at_max, 'INFORMAL_ENTRY');
      assert.equal(limit.next_cent_triggers_formal, true);
      assert.equal(limit.max_unit_fob_usd, threshold);
      assert.equal(limit.next_cent_over_budget_usd, shortfall);
    }
    const exact = calculate({ ...manual, quantity: 4, retail_price_usd: 100.93,
      target_net_margin_pct: 25, chapter99_applies: true });
    assert.equal(exact.duty_and_clearance_basis.mpf_per_unit_at_max_fob_usd, 8.65);
    assert.equal(exact.max_fob_result.landed_budget_usd, exact.max_fob_result.total_landed_cost_at_max_fob_usd);
    assert.equal(exact.max_fob_result.next_cent_over_budget_usd, 0.04);
  });

  it('compares actual shipment totals for fractional supplier prices and never grants a pass at a loss', () => {
    const out = calculate({ ...cards, supplier_quotes: [1.719, 1.7199].map(quoted_fob_usd => ({ moq: 500, quoted_fob_usd })) });
    const [pass, fail] = out.quote_tier_comparisons;
    assert.equal(pass!.verdict, 'PASS');
    assert.equal(pass!.quoted_fob_usd, 1.719);
    assert.equal(fail!.verdict, 'NEGOTIATE');
    assert.equal(fail!.required_fob_discount_pct, 0.58);
    const loss = calculate({ ...cards, fulfillment_fee_usd: 20,
      supplier_quotes: [{ moq: 1000, quoted_fob_usd: 0.0049 }] });
    assert.equal(loss.quote_tier_comparisons[0]!.verdict, 'REJECT');
    assert.equal(loss.quote_tier_comparisons[0]!.quoted_fob_usd, 0.0049);
    assert.equal(loss.unit_economics.break_even_roas, null);
    assert.equal(loss.max_fob_result.margin_at_max_pct, null);
    assert.equal(loss.decision.max_acos_pct, null);
    assert.equal(loss.decision.max_freight_usd, null);
    assert.ok(loss.max_fob_result.next_cent_over_budget_usd > 0);
  });

  it('reports a separate lot ceiling if only fractional-cent pricing works', () => {
    const out = calculate({ ...manual, retail_price_usd: 0.01, quantity: 10_000,
      supplier_quotes: [{ moq: 10_000, quoted_fob_usd: 0.008 }] });
    assert.equal(out.max_fob_result.max_unit_fob_usd, 0);
    // $95 budget less $2.77 informal MPF. One full cent per piece would cost $100 before MPF.
    assert.equal(out.max_fob_result.subcent_order_cap_usd, 92.23);
    assert.equal(out.max_fob_result.next_cent_over_budget_usd, 7.77);
    assert.ok(out.meta.warnings.includes('SUBCENT_BID_ONLY'));
    assert.equal(out.quote_tier_comparisons[0]!.verdict, 'PASS');
    assert.equal(out.decision.action, 'VERIFY_SUBCENT');
  });

  it('reprices the selected carrier and every alternative including HMF', async () => {
    const freight_quotes_usd = { express_air: 152, air_freight: 150.3, ocean_lcl: 150 };
    const input = { ...cards, quantity: 10, retail_price_usd: 140, freight_per_unit_usd: undefined, freight_quotes_usd };
    const comparison = calculate(input).shipping_comparison!;
    assert.equal(comparison.best_mode, 'air_freight');
    for (const [mode, freight_usd] of Object.entries(freight_quotes_usd)) {
      const actual = await forward({ hts_code: cards.hts_code, quantity: 10, unit_fob_usd: 1,
        shipping_mode: mode, freight_usd, include_cpsc_recalls: false,
        pricing: { sale_price_usd: 140, selling_fee_pct: 15, target_margin_pct: 30, fulfillment_per_unit_usd: 2.5 } });
      assert.equal(comparison.max_fob_usd[mode as keyof typeof freight_quotes_usd], actual.pricing?.max_unit_fob_usd);
    }
  });

  it('tests the unchanged supplier quote before asking for a discount and respects each shipping basis', () => {
    const supplier = { moq: 1000, quoted_fob_usd: 5.5 };
    const args = {
      retail_price_usd: 44.99, target_net_margin_pct: 22, duty_rate_pct: 12.5, chapter99_applies: true,
      quantity: 1000, shipping_mode: 'express_air', fulfillment_fee_usd: 12.93,
      freight_quotes_usd: { express_air: 1750, air_freight: 1290, ocean_lcl: 950 }, supplier_quotes: [supplier],
    };
    const original = calculate(args);
    const bySea = calculate({ ...args, shipping_mode: 'ocean_lcl' });
    assert.equal(original.decision.action, 'CHECK_FREIGHT');
    assert.equal(original.decision.counter_fob_usd, 4.91);
    assert.equal(bySea.decision.action, 'SHORTLIST');
    assert.deepEqual(original.decision.shipping_option, {
      mode: 'ocean_lcl', source: 'carrier_quote', freight_usd: 950, landed_savings_usd: 793.12,
      margin_pct: bySea.quote_tier_comparisons[0]!.projected_net_margin_pct,
    });
    assert.equal(bySea.decision.shipping_option, undefined);
    for (const override of [{ sellable_units: 850 }, { freight_usd: 1750 }, { moq: 2000, freight_usd: 3500 }]) {
      const alternate = calculate({ ...args, supplier_quotes: [{ ...supplier, ...override }] });
      assert.equal(alternate.decision.shipping_option, undefined);
    }
  });

  it('recomputes carton count, minimum freight and sellable volume at each MOQ', () => {
    const base = { ...cards, ...packing, quantity: 100, retail_price_usd: 69.99,
      freight_per_unit_usd: undefined, compare_shipping: true, shipping_mode: 'express_air' };
    const out = calculate({ ...base, supplier_quotes: [{ moq: 101, quoted_fob_usd: 15, sellable_units: 98 }] });
    // The base charge includes the first 0.5 kg. DIM is 12 kg per carton.
    assert.equal(out.duty_and_clearance_basis.freight_usd, 28 + (12 - 0.5) * 8.5);
    assert.equal(out.duty_and_clearance_basis.freight_source, 'benchmark');
    const nextCarton = calculate({ ...base, quantity: 101, sellable_units: 98 });
    assert.equal(nextCarton.duty_and_clearance_basis.freight_usd, 28 + (24 - 0.5) * 8.5);
    assert.equal(out.quote_tier_comparisons[0]!.max_fob_usd, nextCarton.max_fob_result.max_unit_fob_usd);
    for (const mode of SHIPPING_MODES) {
      const direct = calculate({ ...base, shipping_mode: mode, compare_shipping: false });
      assert.equal(out.shipping_comparison!.max_fob_usd[mode], direct.max_fob_result.max_unit_fob_usd);
    }
  });

  it('chooses a feasible counter within plan before suggesting excess inventory, with achievable single-cost alternatives', () => {
    const runExample = run(example);
    const out = runExample.output;
    assert.equal(runExample.upstreamCostUsd, 0);
    assert.ok(runExample.responseBytes <= 3072);
    assert.deepEqual(out.quote_tier_comparisons.map(t => t.verdict), ['REJECT', 'NEGOTIATE', 'PASS']);
    assert.equal(out.decision.action, 'COUNTER');
    assert.equal(out.decision.quote_index, 1);
    assert.equal(out.decision.counter_fob_usd, 5.62);
    assert.equal(out.decision.trim_can_meet_target, true);
    assert.equal(out.quote_tier_comparisons[1]!.required_fob_discount_pct, 8.62);
    assert.equal(out.decision.budget_left_usd, -595.52);
    const single = { ...example, supplier_quotes: [example.supplier_quotes[1]] };
    const pass = (changes: object) => calculate({ ...single, ...changes }).quote_tier_comparisons[0]!.verdict === 'PASS';
    assert.equal(pass({ target_acos_pct: out.decision.max_acos_pct }), true);
    assert.equal(pass({ target_acos_pct: out.decision.max_acos_pct! + 0.01 }), false);
    assert.equal(pass({ freight_per_unit_usd: undefined, freight_usd: out.decision.max_freight_usd }), true);
    assert.equal(pass({ freight_per_unit_usd: undefined, freight_usd: out.decision.max_freight_usd! + 0.01 }), false);
    const over = calculate({ ...example, supplier_quotes: [example.supplier_quotes[2]] });
    assert.equal(over.decision.action, 'CHECK_DEMAND');
    assert.equal(over.decision.extra_units, 2000);
  });

  it('shows how many units must sell before committing to a cheaper but larger MOQ', () => {
    const quote = example.supplier_quotes[2];
    const at = (sellable_units: number) => calculate({ ...example,
      supplier_quotes: [{ ...quote, sellable_units }] }).quote_tier_comparisons[0]!;
    const result = calculate(example);
    assert.deepEqual(result.quote_tier_comparisons.map(t => t.min_units_to_sell), [null, null, 2938]);
    assert.equal(at(2938).verdict, 'PASS');
    assert.notEqual(at(2937).verdict, 'PASS');
    assert.equal(at(1000).projected_net_margin_pct, -9.5065);
    const fractional = { ...manual, quantity: 500, retail_price_usd: 2.99,
      fulfillment_fee_usd: 0.435, other_variable_cost_usd: 0.079,
      supplier_quotes: [{ moq: 500, quoted_fob_usd: 1.95 }] };
    const floor = calculate(fractional).quote_tier_comparisons[0]!.min_units_to_sell!;
    assert.equal(calculate({ ...fractional, sellable_units: floor }).quote_tier_comparisons[0]!.verdict, 'PASS');
    assert.notEqual(calculate({ ...fractional, sellable_units: floor - 1 }).quote_tier_comparisons[0]!.verdict, 'PASS');
  });

  it('keeps exact whole-cent fees in the sales threshold alongside sub-cent costs', () => {
    const args = { ...manual, shipping_mode: 'express_air', retail_price_usd: 0.09, quantity: 1000,
      fulfillment_fee_usd: 0.07, other_variable_cost_usd: 0.001,
      supplier_quotes: [{ moq: 1000, quoted_fob_usd: 0.005 }] };
    const tier = (sold: number) => calculate({ ...args, sellable_units: sold }).quote_tier_comparisons[0]!;
    assert.equal(tier(1000).min_units_to_sell, 537);
    assert.equal(tier(537).verdict, 'PASS');
    assert.notEqual(tier(536).verdict, 'PASS');
    const underwater = calculate({ ...args, retail_price_usd: 0.07 }).quote_tier_comparisons[0]!;
    assert.equal(underwater.verdict, 'REJECT');
    assert.equal(underwater.min_units_to_sell, null);
  });

  it('rechecks price-dependent fulfillment at the minimum retail price and one cent below', () => {
    const common = { ...manual, quantity: 1000, fulfillment_fee_usd: undefined,
      package_dims: { length_cm: 20, width_cm: 12, height_cm: 3, unit_weight_kg: 0.1 } };
    for (const [start, quote] of [[9.99, 7.5], [49.99, 44.99]] as const) {
      const priceAt = (retail_price_usd: number) => calculate({ ...common, retail_price_usd,
        supplier_quotes: [{ moq: 1000, quoted_fob_usd: quote }] });
      const source = priceAt(start);
      const price = source.decision.min_retail_price_usd!;
      assert.ok(price > start + 0.01);
      const target = priceAt(price);
      assert.notEqual(target.unit_economics.fulfillment_fee_usd, source.unit_economics.fulfillment_fee_usd);
      assert.equal(target.quote_tier_comparisons[0]!.verdict, 'PASS');
      assert.notEqual(priceAt(Number((price - 0.01).toFixed(2))).quote_tier_comparisons[0]!.verdict, 'PASS');
    }
    assert.equal(calculate(example).decision.min_retail_price_usd, 46.32);
    const impossible = calculate({ ...manual, supplier_quotes: [{ moq: 1, quoted_fob_usd: 150000 }] });
    assert.equal(impossible.decision.min_retail_price_usd, null);
  });

  it('allows a resize only against the modeled fee, tests fit and subtracts all incremental costs', () => {
    const trim = calculate(example).packaging_headroom_opportunity;
    assert.equal(trim.rate_period, 'REGULAR');
    assert.deepEqual(trim.factory_outer_mm, [445, 340, 201.2]);
    assert.deepEqual(trim.max_packed_mm, [447, 342, 203.2]);
    assert.equal(trim.max_fob_after_trim_usd, 7.53);
    const override = calculate({ ...example, fulfillment_fee_usd: 0 });
    assert.equal(override.packaging_headroom_opportunity.unlocked_extra_fob_usd, 0);
    assert.equal(override.packaging_headroom_opportunity.fba_fee_savings_usd, 0);
    const withDims = (options: object) => calculate({ ...example, package_dims: { ...example.package_dims, ...options } });
    const peak = withDims({ is_peak_season: true });
    assert.equal(peak.packaging_headroom_opportunity.rate_period, 'PEAK_2026_12_19');
    assert.equal(peak.unit_economics.fulfillment_fee_usd, 14);
    assert.ok(peak.max_fob_result.max_unit_fob_usd < 5.62);
    const fit = withDims({ min_inner_mm: { length: 430, width: 322, height: 202 }, wall_thickness_mm: 2 });
    assert.equal(fit.packaging_headroom_opportunity.max_fob_after_trim_usd, null);
    const costly = withDims({ carton_change_usd_per_unit: 2, tooling_cost_usd: 200 });
    assert.equal(costly.packaging_headroom_opportunity.net_order_savings_usd, -40);
    assert.equal(costly.packaging_headroom_opportunity.max_fob_after_trim_usd, null);
    assert.equal(costly.decision.trim_can_meet_target, false);
  });

  it('uses specific duty on actual quantity or net weight, and surfaces conditional tariff warnings', () => {
    const byKg = { ...cards, retail_price_usd: 30, hts_code: '4202321000', net_weight_kg: 100 };
    const kg = calculate({ ...byKg, supplier_quotes: [{ moq: 250, quoted_fob_usd: 1 }] });
    assert.equal(kg.duty_and_clearance_basis.specific_duty_usd, 12.1);
    assert.equal(kg.quote_tier_comparisons[0]!.max_fob_usd,
      calculate({ ...byKg, quantity: 250, net_weight_kg: 50 }).max_fob_result.max_unit_fob_usd);
    const three = calculate({ ...cards, hts_code: '6402912600', quantity: 3 });
    assert.equal(three.duty_and_clearance_basis.specific_duty_usd, 2.7);
    const rack = calculate({ ...cards, hts_code: '9403200082', metal_weight_pct: 15 });
    assert.ok(rack.meta.warnings.includes('VERIFY_METAL_ORIGIN_USE'));
    assert.ok(rack.duty_and_clearance_basis.headings?.includes('9903.82.09'));
    const sample = calculate({ retail_price_usd: 99 });
    assert.equal(sample.meta.status, 'illustrative');
    assert.equal(sample.decision.action, 'VERIFY_INPUTS');
    assert.deepEqual(sample.meta.warnings.sort(), ['FREIGHT_ASSUMED', 'FULFILLMENT_ASSUMED', 'HTS_MISSING_BASELINE_ONLY']);
  });

  it('shows the price risk if a dated Section 301 exclusion cannot be claimed', () => {
    const base = { ...cards, retail_price_usd: 12.35, target_net_margin_pct: 25,
      target_acos_pct: 10, returns_allowance_pct: 4, fulfillment_fee_usd: 2, freight_per_unit_usd: 0.8 };
    const claim = calculate({ ...base, hts_code: '3923210095' });
    const denied = calculate({ ...base, hts_code: undefined, duty_rate_pct: 40.5, chapter99_applies: true });
    assert.equal(claim.max_fob_result.max_unit_fob_usd, 2.43);
    assert.equal(claim.decision.action, 'VERIFY_INPUTS');
    assert.deepEqual(claim.duty_and_clearance_basis.section_301_exclusion,
      { through: '2027-01-09', rate_pct: 25, max_fob_without_exclusion_usd: 1.99 });
    assert.equal(denied.max_fob_result.max_unit_fob_usd, 1.99);
    assert.equal(calculate({ ...base, hts_code: '3923210095', origin_country: 'HK' })
      .duty_and_clearance_basis.section_301_exclusion, undefined);
  });

  it('rejects ambiguous fees, unknown fields and missing evidence before consuming a credit', async () => {
    const app = createHttpApp(runtime);
    const account = runtime.creditLedger.createAccount({ label: 'fob test', initialCredits: 6 });
    const post = (args: object) => app.request(tool.routePath, {
      method: 'POST', body: JSON.stringify(args), headers: { Authorization: 'Bearer ' + account.rawKey,
        'content-type': 'application/json', 'idempotency-key': 'fob-proof' },
    });
    for (const invalid of [
      { hts_code: '420222' }, { hts_code: '9403200082' }, { hts_code: '4202321000' },
      { hts_code: '91022130' }, { hts_code: 'x9504400000' }, { duty_rate_pct: 1 },
      { chapter99_applies: false }, { retial_price_usd: 5 }, { retail_price_usd: 1e-7 },
      { sellable_units: 501 }, { freight_usd: 500 }, { compare_shipping: true },
      { freight_per_unit_usd: undefined, freight_quotes_usd: { ocean_lcl: 150 } },
      { supplier_quotes: [{ moq: 1, quoted_fob_usd: 0.001 }] },
      { freight_per_unit_usd: undefined, freight_usd: 50, supplier_quotes: [{ moq: 1000, quoted_fob_usd: 1 }] },
      { sellable_units: 480, supplier_quotes: [{ moq: 1000, quoted_fob_usd: 1 }] },
      { package_dims: { ...example.package_dims, wall_thickness_mm: 1 } },
    ]) {
      assert.equal((await post({ ...cards, ...invalid })).status, 400, JSON.stringify(invalid));
    }
    const balance = () => runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining;
    assert.equal(balance(), 6);
    assert.equal((await post(cards)).status, 200);
    assert.equal(balance(), 3);
  });

  it('does not strip a misspelled MCP freight field and bill for an assumed rate', async () => {
    const app = createHttpApp(runtime);
    const account = runtime.creditLedger.createAccount({ label: 'fob mcp', initialCredits: 6 });
    const invoke = async (args: object) => {
      const response = await app.request('/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream',
          authorization: 'Bearer ' + account.rawKey },
        body: JSON.stringify({ jsonrpc: '2.0', id: 42, method: 'tools/call',
          params: { name: tool.mcpName, arguments: args } }),
      });
      return (await response.json() as { result: { isError?: boolean; structuredContent?: unknown } }).result;
    };
    const rejected = await invoke({ ...example, freight_per_unit_usd: undefined, freigth_per_unit_usd: 2.2 });
    assert.equal(rejected.isError, true);
    assert.equal(rejected.structuredContent, undefined);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 6);
    const valid = await invoke(example);
    assert.ok(valid.structuredContent);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 3);
  });

  it('does not debit for inconsistent tariff metadata or a response too large to preserve the evidence', async () => {
    const app = createHttpApp(runtime);
    const account = runtime.creditLedger.createAccount({ label: 'fob metadata', initialCredits: 6 });
    const post = (args: object) => app.request(tool.routePath, {
      method: 'POST', body: JSON.stringify(args), headers: {
        authorization: 'Bearer ' + account.rawKey, 'content-type': 'application/json',
      },
    });
    // Simulate a bad local schedule revision, then an oversized source label
    // on a manual-rate quote (the latter does not read the schedule).
    const stored = runtime.htsStore.meta.releaseName;
    try {
      runtime.htsStore.meta.releaseName = 'x'.repeat(4200);
      assert.equal((await post(cards)).status, 503);
      const oversized = await post(manual);
      assert.equal(oversized.status, 413);
      assert.equal((await oversized.json() as { error: string }).error, 'BATCH_TOO_LARGE');
      assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 6);
    } finally {
      runtime.htsStore.meta.releaseName = stored;
    }
  });

  it('retains every ceiling and verdict within 4 KiB for six large multilingual quotes', () => {
    const quotes = Array.from({ length: 6 }, (_, i) => ({ label: '样'.repeat(60), moq: 9_999_999 - i,
      quoted_fob_usd: 999999.12345678 + i / 1000, sellable_units: 1 + i }));
    const result = run({ ...example, hts_code: '4202321000', net_weight_kg: 1234567,
      material_flags: ['steel', 'lithium_battery'], retail_price_usd: 99999.99,
      quantity: 9_999_999, sellable_units: 9_999_998, freight_per_unit_usd: undefined,
      ...packing, unit_weight_kg: 1.4, compare_shipping: true, supplier_quotes: quotes });
    assert.ok(result.responseBytes <= 4096);
    assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
    assert.equal(result.output.meta.compacted, true);
    assert.deepEqual(result.output.quote_tier_comparisons.map(t => t.quoted_fob_usd), quotes.map(t => t.quoted_fob_usd));
    assert.ok(result.output.quote_tier_comparisons.every(t => t.max_fob_usd === 0 && t.verdict === 'REJECT'));
    assert.equal(result.upstreamCostUsd, 0);
  });
});
