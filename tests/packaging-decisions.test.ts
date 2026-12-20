import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { PackagingFeeCliffInputSchema } from '../src/tools/packaging-fee-cliff/schema.js';
import { PackagingFeeCliffService } from '../src/tools/packaging-fee-cliff/service.js';

const rules = JSON.parse(readFileSync(new URL('../rules/us_fba_carrier_cliffs_2026.json', import.meta.url), 'utf8'));
const service = new PackagingFeeCliffService(rules);

function price(length_in: number, width_in: number, height_in: number, opts: Record<string, unknown> = {}) {
  const input = PackagingFeeCliffInputSchema.parse({ length_in, width_in, height_in, unit_weight_lb: 4, ...opts });
  const result = service.evaluate(input);
  assert.equal(result.upstreamCostUsd, 0);
  assert.ok(result.responseBytes <= 3072, `Oversized response: ${result.responseBytes} bytes`);
  return result.output;
}

describe('Packaging decisions at production tolerance', () => {
  it('replays every accepted target after adding bulge on every axis', () => {
    for (const [l, w, h, t] of [
      [35, 18, 17, 6], [37, 37, 1.3, 2], [47.01, 20.01, 8.01, 2], [18, 14, 8.01, 2],
      [42, 21, 20, 2], [96, 30, 18, 2], [50, 49, 46, 5], [120, 110, 104, 2], [140, 140, 140, 25],
    ] as const) {
      const out = price(l, w, h, { tolerance_mm: t, annual_units: 50_000_000, zone: '7_8' });
      for (const ch of out.channels) {
        if (!ch.resize_effective) continue;
        assert.ok(ch.recommended_outer_mm && ch.target_fee_usd);
        const [a, b, c] = ch.recommended_outer_mm.map((d) => (d + t) / 25.4) as [number, number, number];
        const replay = price(a, b, c, { zone: '7_8', channels: [ch.channel] }).channels[0]!;
        assert.equal(replay.current_tier, ch.target_tier);
        assert.ok(replay.current_fee_usd <= ch.target_fee_usd);
        assert.ok(ch.current_fee_usd > ch.target_fee_usd);
      }
    }
    const out = price(35, 18, 17, { tolerance_mm: 6 });
    for (const ch of out.channels.slice(1)) {
      assert.equal(ch.current_tier, 'AHS');
      assert.equal(ch.target_tier, 'STANDARD');
      assert.equal(ch.resize_effective, true);
    }
  });

  it('uses Amazon XL handling rather than the Ground 165 inch limit for a long, light FBA carton', () => {
    const opts = { channels: ['amazon_fba_us'], unit_weight_lb: 18, tolerance_mm: 7 };
    const ch = price(97, 68, 2.02, opts).channels[0]!;
    assert.equal(ch.current_tier, 'extra_large_70_150');
    assert.equal(ch.surcharge_usd, 25);
    assert.equal(ch.current_fee_usd, 97.52);
    assert.equal(ch.target_tier, 'extra_large_0_50');
    assert.equal(ch.target_fee_usd, 36.30);
  });

  it('also bounds a cost peak inside the FBA tolerance interval near 50 lb', () => {
    const opts = { channels: ['amazon_fba_us'], unit_weight_lb: 18, tolerance_mm: 7 };
    const ch = price(60, 34, 3.5, opts).channels[0]!;
    assert.ok(ch.recommended_outer_mm && ch.target_fee_usd);
    const [nominal, middle, maximum] = [0, 0.75, 1].map((fraction) => {
      const dims = ch.recommended_outer_mm!.map((d) => (d + 7 * fraction) / 25.4) as [number, number, number];
      return price(...dims, opts).channels[0]!.current_fee_usd;
    });
    assert.ok(middle! > nominal! && middle! > maximum!);
    assert.equal(ch.target_fee_usd, middle);
    assert.equal(ch.target_fee_usd, 46.52);
  });

  it('applies volume, weight, rounding and no-stacking rules at strict boundaries', () => {
    for (const channel of ['ups_ground', 'fedex_ground']) {
      const channels = [channel];
      const base = price(40, 24, 18, { channels }).channels[0]!;
      assert.equal(base.current_tier, 'AHS'); // 17,280 exactly
      const larger = price(40, 24, 18.0001, { channels });
      assert.deepEqual(larger.normalized_package.ground_in_sorted, [40, 24, 19]);
      assert.equal(larger.channels[0]!.current_tier, 'LPS');
      assert.deepEqual(larger.channels[0]!.triggered_rules, ['LPS:volume>17280in3']);
      assert.equal(price(10, 10, 10, { channels, unit_weight_lb: 50 }).channels[0]!.current_tier, 'STANDARD');
      const heavy = price(35, 18, 17, { channels, unit_weight_lb: 110 }).channels[0]!;
      assert.equal(heavy.current_tier, 'AHS');
      assert.equal(heavy.surcharge_usd, 56.25);
      assert.equal(heavy.resize_effective, false);
      const locked = price(10, 10, 10, { channels, unit_weight_lb: 110.01 }).channels[0]!;
      assert.equal(locked.current_tier, 'LPS');
      assert.equal(locked.blocked_reason, 'ACTUAL_WEIGHT_EXCEEDS_LPS_110LB_CAP');
      assert.equal(locked.recommended_outer_mm, null);
    }
    assert.equal(price(12, 9, 0.75, { unit_weight_lb: 0.5 }).channels[0]!.current_tier, 'small_standard');
    assert.equal(price(12, 9, 0.75001, { unit_weight_lb: 0.5 }).channels[0]!.current_tier, 'large_standard');
  });

  it('uses both carton walls, original factory axes and net tooling payback', () => {
    const opts = {
      channels: ['amazon_fba_us'], annual_units: 1000, wall_thickness_mm: 2,
      min_inner_mm: { length: 197.2, width: 438, height: 335 },
      carton_change_usd_per_unit: 0.45, tooling_cost_usd: 320,
    };
    const out = price(8.3, 17.5, 13.5, opts);
    assert.equal(out.normalized_package.sorted_axes, 'WHL');
    const action = out.best_action;
    assert.deepEqual(action.factory_outer_mm, [201.2, 444.5, 342.9]);
    assert.deepEqual(action.max_packed_mm, [203.2, 446.5, 344.9]);
    assert.equal(action.break_even_savings_usd_per_unit, 0.77);
    assert.equal(price(8.3, 17.5, 13.5, { ...opts, annual_units: 999 }).best_action.break_even_savings_usd_per_unit, 0.78);
    assert.equal(action.decision, 'PILOT');
    assert.equal(action.first_year_net_usd, action.annual_savings_usd - 770);
    assert.equal(action.break_even_units, Math.ceil(320 / (action.savings_per_unit_usd - 0.45)));
    const blocked = price(8.3, 17.5, 13.5, { ...opts, wall_thickness_mm: 2.01 });
    assert.equal(blocked.channels[0]!.blocked_reason, 'BLOCKED_BY_MIN_INNER_FLOOR');
    assert.equal(blocked.channels[0]!.recommended_outer_mm, null);
    assert.equal(blocked.best_action.decision, 'NO_DROP');
    const loss = price(8.3, 17.5, 13.5, { ...opts, carton_change_usd_per_unit: 20 }).best_action;
    assert.equal(loss.decision, 'SKIP');
    assert.ok(loss.first_year_net_usd < 0);
    assert.equal(loss.break_even_units, null);
  });

  it('compares deeper cuts only with known interior dimensions and preserves axis-specific floors', () => {
    const channels = ['ups_ground'];
    const adjacent = price(42, 21, 20, { channels });
    assert.equal(adjacent.channels[0]!.target_tier, 'AHS');
    assert.equal(adjacent.best_action.decision, 'CHECK_FIT');
    const deeper = price(42, 21, 20, { channels, min_inner_mm: { length: 930, width: 350, height: 400 } });
    assert.equal(deeper.channels[0]!.target_tier, 'STANDARD');
    assert.ok(deeper.best_action.annual_savings_usd > adjacent.best_action.annual_savings_usd);
    const dims = deeper.best_action.factory_outer_mm!;
    assert.ok(dims[0] >= 930 && dims[1] >= 350 && dims[2] >= 400);
  });

  it('rejects ambiguous units and incomplete wall specifications before pricing', () => {
    const valid = { length_in: 10, width_in: 8, height_in: 3, unit_weight_lb: 2 };
    for (const extra of [{ length_cm: 160 }, { unit_weight_kg: 3 }, { wall_thickness_mm: 2 }, { tooling_cost_usd: -1 }]) {
      assert.equal(PackagingFeeCliffInputSchema.safeParse({ ...valid, ...extra }).success, false);
    }
  });
});

describe('US official 2026 rate cards and matched quotations', () => {
  it('reproduces all 2,100 contiguous-US Ground base prices, excluding separately shown surcharges', () => {
    // SHA-256 of the two 150x7 matrices extracted from the official PDFs,
    // in cents, UPS then FedEx. Recreate from sources in PACKAGING_EVIDENCE.
    const prices = ['ups_ground', 'fedex_ground'].map(channel =>
      Array.from({ length: 150 }, (_, row) =>
        Array.from({ length: 7 }, (_, col) => {
          const result = price(5, 4, 3, {
            channels: [channel], unit_weight_lb: row + 1, ground_zone: col + 2,
          }).channels[0]!;
          assert.equal(result.pricing_basis, 'LIST_2026');
          assert.equal(result.priced_zone, col + 2);
          assert.equal(result.billable_weight_lb, row + 1);
          return Math.round((result.current_fee_usd - result.surcharge_usd!) * 100);
        })));
    assert.equal(createHash('sha256').update(JSON.stringify(prices)).digest('hex'),
      '68908852596e9e2bcee62d9ae9cf77b19aca500f101aae0e084138d9202ce8ef');
  });

  it('distinguishes exact zone, household surcharge and the Dec 19 peak week', () => {
    const opts = { channels: ['ups_ground', 'fedex_ground'], ground_zone: 8, unit_weight_lb: 1 };
    const commercial = price(5, 4, 3, opts);
    assert.deepEqual(commercial.channels.map(c => c.current_fee_usd), [15.03, 15.01]);
    const home = price(5, 4, 3, { ...opts, ground_residential: true });
    assert.deepEqual(home.channels.map(c => c.current_fee_usd), [21.53, 21.46]);
    const peak = price(5, 4, 3, { ...opts, ground_residential: true, is_peak_season: true });
    assert.equal(peak.meta.rate_period, 'PEAK_2026_12_19');
    assert.deepEqual(peak.channels.map(c => c.current_fee_usd), [22.28, 22.26]);
    const bulky = price(40, 24, 19, { ...opts, ground_residential: true, is_peak_season: true });
    assert.deepEqual(bulky.channels.map(c => c.surcharge_usd), [331 + 117.50, 330 + 117.25]);
    const flat = price(12, 10, 1, { ...opts, ground_zone: 5 });
    assert.deepEqual(flat.channels.map(c => c.surcharge_usd), [33.25, 0]);
    assert.equal(flat.channels[0]!.billable_weight_lb, 1);
    assert.equal(flat.channels[0]!.blocked_reason, 'FLAT_PACKAGE_AHS');
  });

  it('uses a matched zone for both legs, even when zone 6 has less saving than zone 5', () => {
    const options = {
      channels: ['ups_ground'], zone: '5_6', tolerance_mm: 0,
      min_inner_mm: { length: 711.2, width: 355.6, height: 381 },
    };
    const result = price(29, 14, 15, options);
    const ch = result.channels[0]!;
    assert.equal(result.normalized_package.ground_zone, null);
    assert.equal(ch.pricing_basis, 'ZONE_FLOOR');
    assert.equal(ch.priced_zone, 6);
    assert.equal(ch.current_fee_usd, 62.01);
    assert.equal(ch.target_fee_usd, 61.82);
    assert.equal(ch.savings_per_unit_usd, 0.19);
    assert.equal(price(29, 14, 15, { ...options, ground_zone: 5 }).channels[0]!.savings_per_unit_usd, 0.87);
  });

  it('keeps potential refusal penalties out of annual savings', () => {
    const res = price(109, 6, 3, { channels: ['ups_ground', 'fedex_ground'], annual_units: 50_000_000 });
    assert.equal(res.best_action.decision, 'NO_DROP');
    for (const ch of res.channels) {
      assert.equal(ch.pricing_basis, 'PENALTY');
      assert.equal(ch.surcharge_usd, 1875);
      assert.equal(ch.blocked_reason, 'CARRIER_ACCEPTANCE_REQUIRED');
      assert.equal(ch.annual_savings_usd, 0);
    }
  });

  it('reproduces Amazon non-apparel price columns, weight steps, fuel, and season-specific rates', () => {
    const fba = { channels: ['amazon_fba_us'], unit_weight_lb: 0.125, include_fba_fuel_surcharge: false };
    const regular = [9.99, 10, 50, 50.01].map(unit_price_usd =>
      price(10, 8, 0.5, { ...fba, unit_price_usd }).channels[0]!.current_fee_usd);
    assert.deepEqual(regular, [2.43, 3.32, 3.32, 3.58]);
    assert.equal(price(10, 8, 0.5, { ...fba, unit_weight_lb: 0.625 }).channels[0]!.current_fee_usd, 3.68);
    const peak = price(10, 8, 0.5, { ...fba, is_peak_season: true, include_fba_fuel_surcharge: true });
    assert.equal(peak.channels[0]!.current_fee_usd, 3.63);
    // The FBA >150-lb band bills actual pounds above 151, even when DIM is heavier.
    assert.equal(price(70, 30, 15, { ...fba, unit_weight_lb: 152 }).channels[0]!.current_fee_usd, 195.14);
    assert.equal(price(70, 30, 15, { ...fba, unit_weight_lb: 151, is_peak_season: true }).channels[0]!.current_fee_usd, 203.46);
  });

  it('matches official Amazon bulletin board, whiteboard and same-tier repacking examples', () => {
    const fba = { channels: ['amazon_fba_us'], include_fba_fuel_surcharge: false };
    const bulletin = price(97, 14.5, 2, { ...fba, unit_price_usd: 55, unit_weight_lb: 20 }).channels[0]!;
    assert.equal(bulletin.current_fee_usd, 50.93);
    assert.equal(bulletin.surcharge_usd, 17);
    assert.equal(bulletin.target_fee_usd, 33.93);
    assert.equal(bulletin.savings_per_unit_usd, 17);
    const whiteboard = price(40, 1, 25, { ...fba, unit_weight_lb: 4.5 }).channels[0]!;
    assert.equal(whiteboard.dim_weight_lb, 14.39);
    assert.equal(whiteboard.current_fee_usd, 14.67);
    const repacked = price(12.2, 12, 4.3, {
      ...fba, unit_weight_lb: 3.6, min_inner_mm: { length: 307, width: 300, height: 80 }, tolerance_mm: 0,
    }).channels[0]!;
    assert.equal(repacked.current_tier, 'large_standard');
    assert.equal(repacked.target_tier, repacked.current_tier);
    assert.equal(repacked.current_fee_usd, 7.53);
    assert.equal(repacked.target_fee_usd, 7.21);
  });

  const pair = {
    channel: 'ups_ground', current_fee_usd: 42.50, target_fee_usd: 31.80,
    target_outer_mm: { length: 1200, width: 210, height: 100 },
  };
  const quoted = {
    unit_weight_lb: 7, ground_zone: 5, ground_residential: true, annual_units: 1000,
    min_inner_mm: { length: 1180, width: 195, height: 90 }, merchant_quotes: [pair],
  };

  it('binds an all-in quote pair to physical axes, never ranking an unquoted model over it', () => {
    const r = price(48.1, 8.4, 4.5, quoted);
    const q = r.channels[1]!;
    assert.equal(q.pricing_basis, 'USER_QUOTE');
    assert.equal(q.surcharge_usd, null);
    assert.equal(q.savings_per_unit_usd, 10.70);
    assert.equal(r.best_action.best_channel, 'ups_ground');
    assert.ok(r.channels[2]!.savings_per_unit_usd > q.savings_per_unit_usd);
    assert.equal(r.best_action.first_year_net_usd, 10700);
    assert.deepEqual(r.best_action.max_packed_mm, [1202, 212, 102]);
    const loss = price(48.1, 8.4, 4.5, { ...quoted, merchant_quotes: [{ ...pair, target_fee_usd: 43.5 }] });
    assert.equal(loss.best_action.decision, 'SKIP');
    assert.equal(loss.best_action.first_year_net_usd, -1000);
    const blocked = price(48.1, 8.4, 4.5, { ...quoted, wall_thickness_mm: 6 });
    assert.equal(blocked.channels[1]!.blocked_reason, 'BLOCKED_BY_MIN_INNER_FLOOR');
    assert.equal(blocked.best_action.decision, 'NO_DROP');
  });

  it('extends fractional carton costs before rounding and checks first-year payback on either side', () => {
    const opts = { ...quoted, merchant_quotes: [{ ...pair, target_fee_usd: 42.20 }],
      carton_change_usd_per_unit: 0.29, tooling_cost_usd: 10 };
    for (const n of [999, 1000, 1001]) {
      const action = price(48.1, 8.4, 4.5, { ...opts, annual_units: n }).best_action;
      assert.equal(action.break_even_units, 1000);
      assert.equal(action.first_year_net_usd, (n - 1000) / 100);
      assert.equal(action.decision, n > 1000 ? 'PILOT' : 'SKIP');
    }
    const halfCents = price(48.1, 8.4, 4.5, { ...opts, annual_units: 3,
      carton_change_usd_per_unit: 0.005, tooling_cost_usd: 0 }).best_action;
    assert.equal(halfCents.first_year_net_usd, 0.88);
  });

  it('rejects duplicated, misaligned or incomplete quotes and unsupported zones', () => {
    const input = { length_in: 48.1, width_in: 8.4, height_in: 4.5, ...quoted };
    for (const invalid of [
      { ground_zone: 9 }, { channels: ['fedex_ground'] }, { merchant_quotes: [pair, pair] },
      { merchant_quotes: [{ ...pair, target_fee_usd: 10.123 }] }, { merchant_quotes: [{ channel: 'ups_ground' }] },
      { merchant_quotes: [{ ...pair, target_outer_mm: { length: 1500, width: 210, height: 100 } }] },
    ]) assert.equal(PackagingFeeCliffInputSchema.safeParse({ ...input, ...invalid }).success, false);
  });
});
