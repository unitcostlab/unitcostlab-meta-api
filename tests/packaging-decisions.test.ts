import assert from 'node:assert/strict';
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

  it('also bounds a cost peak inside the FBA tolerance interval near 50 lb', () => {
    const opts = { channels: ['amazon_fba_us'], unit_weight_lb: 18, tolerance_mm: 7 };
    const ch = price(97, 68, 2.02, opts).channels[0]!;
    assert.ok(ch.recommended_outer_mm && ch.target_fee_usd);
    const [nominal, middle, maximum] = [0, 0.75, 1].map((fraction) => {
      const dims = ch.recommended_outer_mm!.map((d) => (d + 7 * fraction) / 25.4) as [number, number, number];
      return price(...dims, opts).channels[0]!.current_fee_usd;
    });
    assert.ok(middle! > nominal! && middle! > maximum!);
    assert.equal(ch.target_fee_usd, middle);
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
