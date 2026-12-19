import type {
  ChannelCliffEvaluation,
  PackagingChannel,
  PackagingFeeCliffInput,
  UsCarrierZone,
} from './schema.js';

export interface FbaWeightBand {
  max_lb: number;
  under_10: number;
  '10_to_50': number;
  over_50: number;
}

export interface FbaTierRule {
  id: string;
  label: string;
  max_longest_in: number;
  max_median_in: number;
  max_shortest_in: number;
  max_length_plus_girth_in: number | null;
  max_weight_lb: number;
  uses_dim_weight: boolean;
  weight_bands?: FbaWeightBand[];
  above_3lb?: {
    base_under_10: number;
    base_10_to_50: number;
    base_over_50: number;
    step_lb: number;
    per_step_usd: number;
  };
  base_first_lb?: {
    under_10: number;
    '10_to_50': number;
    over_50: number;
  };
  per_additional_lb?: number;
  base_included_lb?: number;
}

export interface CarrierRule {
  label: string;
  dim_divisor_in3_per_lb: number;
  base_rate_first_lb_zone5: number;
  per_additional_lb_zone5: number;
  ahs: {
    max_longest_in: number;
    max_second_longest_in: number;
    max_length_plus_girth_in: number;
    max_cubic_in: number;
    max_actual_weight_lb: number;
    min_billable_weight_lb: number;
    surcharge_usd_by_zone: Record<UsCarrierZone, number>;
  };
  lps: {
    max_longest_in: number;
    max_length_plus_girth_in: number;
    min_billable_weight_lb: number;
    surcharge_usd_by_zone: Record<UsCarrierZone, number>;
  };
  over_maximum_limits: {
    max_longest_in: number;
    max_length_plus_girth_in: number;
    max_actual_weight_lb: number;
    surcharge_usd: number;
  };
}

export interface PackagingCliffRules {
  version: string;
  effective_as_of: string;
  amazon_fba_us: {
    dim_divisor_in3_per_lb: number;
    fuel_surcharge_pct: number;
    peak_surcharge_usd_standard: number;
    peak_surcharge_usd_bulky: number;
    tiers: FbaTierRule[];
  };
  carriers_us_2026: {
    ups_ground: CarrierRule;
    fedex_ground: CarrierRule;
  };
}

const MM_PER_IN = 25.4;
const LB_PER_KG = 2.20462262185;
const ZONE_BASE_MULTIPLIER: Record<UsCarrierZone, number> = {
  '2': 0.78,
  '3_4': 0.89,
  '5_6': 1.0,
  '7_8': 1.18,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function floor1(n: number): number {
  return Math.floor((n + 1e-9) * 10) / 10;
}

function sortDesc3(a: number, b: number, c: number): [number, number, number] {
  const sorted = [a, b, c].sort((x, y) => y - x);
  return [sorted[0]!, sorted[1]!, sorted[2]!];
}

function dimsMmToMetrics(dimsMm: [number, number, number], dimDivisor: number) {
  const [lIn, mIn, sIn] = [dimsMm[0] / MM_PER_IN, dimsMm[1] / MM_PER_IN, dimsMm[2] / MM_PER_IN];
  const lengthPlusGirthIn = lIn + 2 * (mIn + sIn);
  const cubicIn = lIn * mIn * sIn;
  const dimWeightLb = cubicIn / dimDivisor;
  return { lIn, mIn, sIn, lengthPlusGirthIn, cubicIn, dimWeightLb };
}

type PriceBandKey = 'under_10' | '10_to_50' | 'over_50';

function getPriceBandKey(unitPriceUsd: number): PriceBandKey {
  if (unitPriceUsd < 10) return 'under_10';
  if (unitPriceUsd <= 50) return '10_to_50';
  return 'over_50';
}

interface FbaEval {
  tierIndex: number;
  tierId: string;
  tierLabel: string;
  feeUsd: number;
  billableWeightLb: number;
  dimWeightLb: number;
  triggeredRules: string[];
}

function evaluateFbaOnce(params: {
  dimsMm: [number, number, number];
  actualWeightLb: number;
  unitPriceUsd: number;
  includeFuel: boolean;
  isPeak: boolean;
  fbaRules: PackagingCliffRules['amazon_fba_us'];
}): FbaEval {
  const { dimsMm, actualWeightLb, unitPriceUsd, includeFuel, isPeak, fbaRules } = params;
  const m = dimsMmToMetrics(dimsMm, fbaRules.dim_divisor_in3_per_lb);
  const bandKey = getPriceBandKey(unitPriceUsd);

  let matchedIdx = -1;
  const triggered: string[] = [];

  for (let i = 0; i < fbaRules.tiers.length; i += 1) {
    const t = fbaRules.tiers[i]!;
    const shippingWeight = t.uses_dim_weight ? Math.max(actualWeightLb, m.dimWeightLb) : actualWeightLb;
    const fitsLongest = m.lIn <= t.max_longest_in + 1e-6;
    const fitsMedian = m.mIn <= t.max_median_in + 1e-6;
    const fitsShortest = m.sIn <= t.max_shortest_in + 1e-6;
    const fitsLg = t.max_length_plus_girth_in === null || m.lengthPlusGirthIn <= t.max_length_plus_girth_in + 1e-6;
    const fitsWeight = actualWeightLb <= t.max_weight_lb + 1e-6 && shippingWeight <= t.max_weight_lb + 1e-6;

    if (fitsLongest && fitsMedian && fitsShortest && fitsLg && fitsWeight) {
      matchedIdx = i;
      break;
    }

    // Record why the immediate lower tier failed when we move up
    if (i === 0 || i === 1 || i === 2 || i === 3) {
      const reasons: string[] = [];
      if (!fitsLongest) reasons.push(`longest>${t.max_longest_in}"`);
      if (!fitsMedian) reasons.push(`median>${t.max_median_in}"`);
      if (!fitsShortest) reasons.push(`shortest>${t.max_shortest_in}"`);
      if (!fitsLg && t.max_length_plus_girth_in !== null) reasons.push(`L+G>${t.max_length_plus_girth_in}"`);
      if (!fitsWeight) reasons.push(`weight>${t.max_weight_lb}lb`);
      if (reasons.length > 0 && i <= 3) {
        triggered.push(`EXCEEDS_${t.id.toUpperCase()}(${reasons.join(',')})`);
      }
    }
  }

  if (matchedIdx === -1) {
    // Exceeds Extra-Large 70-150 lb
    const billableLb = Math.max(actualWeightLb, m.dimWeightLb);
    const baseFee = 194.95 + Math.ceil(Math.max(0, billableLb - 150)) * 0.19;
    const fuel = includeFuel ? baseFee * (fbaRules.fuel_surcharge_pct / 100) : 0;
    const peak = isPeak ? fbaRules.peak_surcharge_usd_bulky : 0;
    return {
      tierIndex: fbaRules.tiers.length,
      tierId: 'extra_large_over_150',
      tierLabel: 'Extra-Large (150+ lb / Over-Max)',
      feeUsd: round2(baseFee + fuel + peak),
      billableWeightLb: round2(billableLb),
      dimWeightLb: round2(m.dimWeightLb),
      triggeredRules: triggered.slice(-2),
    };
  }

  const tier = fbaRules.tiers[matchedIdx]!;
  const billableLb = tier.uses_dim_weight ? Math.max(actualWeightLb, m.dimWeightLb) : actualWeightLb;
  let baseFee = 0;

  if (tier.weight_bands) {
    const matchedBand = tier.weight_bands.find((b) => billableLb <= b.max_lb + 1e-6);
    if (matchedBand) {
      baseFee = matchedBand[bandKey];
    } else if (tier.above_3lb) {
      const base3 =
        bandKey === 'under_10'
          ? tier.above_3lb.base_under_10
          : bandKey === '10_to_50'
            ? tier.above_3lb.base_10_to_50
            : tier.above_3lb.base_over_50;
      const steps = Math.ceil(Math.max(0, billableLb - 3.0) / tier.above_3lb.step_lb);
      baseFee = base3 + steps * tier.above_3lb.per_step_usd;
    }
  } else if (tier.base_first_lb) {
    const included = tier.base_included_lb ?? 1;
    const extraLb = Math.ceil(Math.max(0, billableLb - included));
    baseFee = tier.base_first_lb[bandKey] + extraLb * (tier.per_additional_lb ?? 0.38);
  }

  const isStandard = tier.id === 'small_standard' || tier.id === 'large_standard';
  const fuel = includeFuel ? baseFee * (fbaRules.fuel_surcharge_pct / 100) : 0;
  const peak = isPeak ? (isStandard ? fbaRules.peak_surcharge_usd_standard : fbaRules.peak_surcharge_usd_bulky) : 0;

  return {
    tierIndex: matchedIdx,
    tierId: tier.id,
    tierLabel: tier.label,
    feeUsd: round2(baseFee + fuel + peak),
    billableWeightLb: round2(billableLb),
    dimWeightLb: round2(m.dimWeightLb),
    triggeredRules: matchedIdx === 0 ? [] : triggered.slice(-1),
  };
}

function clampLengthPlusGirthMm(
  dimsMm: [number, number, number],
  maxLgMm: number,
  minFloorMm: [number, number, number] | null,
): [number, number, number] {
  const out: [number, number, number] = [...dimsMm];
  const currentLg = () => out[0] + 2 * (out[1] + out[2]);
  const excess = currentLg() - maxLgMm;
  if (excess <= 0) return out;

  // Reducing median or shortest cuts L+G by 2x per mm; prefer trimming median then shortest then longest
  let remaining = excess;
  const trimAxis = (idx: 0 | 1 | 2, multiplier: number) => {
    if (remaining <= 0) return;
    const floor = minFloorMm ? minFloorMm[idx] : 1;
    const available = Math.max(0, out[idx] - floor);
    const needed = Math.ceil((remaining / multiplier) * 10) / 10;
    const cut = Math.min(available, needed);
    out[idx] = floor1(out[idx] - cut);
    remaining -= cut * multiplier;
  };

  trimAxis(1, 2);
  trimAxis(2, 2);
  trimAxis(0, 1);
  return sortDesc3(out[0], out[1], out[2]);
}

function clampCubicInMm(
  dimsMm: [number, number, number],
  maxCubicIn: number,
  minFloorMm: [number, number, number] | null,
): [number, number, number] {
  const out: [number, number, number] = [...dimsMm];
  const maxCubicMm3 = maxCubicIn * MM_PER_IN * MM_PER_IN * MM_PER_IN;
  const vol = out[0] * out[1] * out[2];
  if (vol <= maxCubicMm3) return out;

  // Scale down shortest and median first toward volume cap
  const ratio = Math.sqrt(maxCubicMm3 / vol);
  out[1] = floor1(Math.max(minFloorMm ? minFloorMm[1] : 1, out[1] * ratio));
  out[2] = floor1(Math.max(minFloorMm ? minFloorMm[2] : 1, out[2] * ratio));
  if (out[0] * out[1] * out[2] > maxCubicMm3) {
    const lTarget = maxCubicMm3 / (out[1] * out[2]);
    out[0] = floor1(Math.max(minFloorMm ? minFloorMm[0] : 1, lTarget));
  }
  return sortDesc3(out[0], out[1], out[2]);
}

function checkMinInnerViolation(
  targetMm: [number, number, number],
  minInnerSorted: [number, number, number] | null,
): boolean {
  if (!minInnerSorted) return false;
  return (
    targetMm[0] < minInnerSorted[0] - 1e-6 ||
    targetMm[1] < minInnerSorted[1] - 1e-6 ||
    targetMm[2] < minInnerSorted[2] - 1e-6
  );
}

function evaluateFbaChannel(params: {
  dimsMm: [number, number, number];
  actualWeightLb: number;
  unitPriceUsd: number;
  annualUnits: number;
  toleranceMm: number;
  minInnerSorted: [number, number, number] | null;
  includeFuel: boolean;
  isPeak: boolean;
  fbaRules: PackagingCliffRules['amazon_fba_us'];
}): ChannelCliffEvaluation {
  const { dimsMm, actualWeightLb, unitPriceUsd, annualUnits, toleranceMm, minInnerSorted, includeFuel, isPeak, fbaRules } =
    params;

  const current = evaluateFbaOnce({ dimsMm, actualWeightLb, unitPriceUsd, includeFuel, isPeak, fbaRules });

  if (current.tierIndex === 0) {
    return {
      channel: 'amazon_fba_us',
      current_tier: current.tierId,
      current_tier_label: current.tierLabel,
      current_fee_usd: current.feeUsd,
      surcharge_usd: 0,
      billable_weight_lb: current.billableWeightLb,
      dim_weight_lb: current.dimWeightLb,
      triggered_rules: [],
      target_tier: null,
      target_tier_label: null,
      target_fee_usd: null,
      resize_effective: false,
      blocked_reason: 'ALREADY_LOWEST_TIER',
      recommended_outer_mm: null,
      trim_mm_by_axis: null,
      savings_per_unit_usd: 0,
      annual_savings_usd: 0,
      action_note: 'Already in Small Standard-Size (lowest US FBA size tier); no dimensional cliff to remove.',
    };
  }

  const targetTier = fbaRules.tiers[Math.min(current.tierIndex - 1, fbaRules.tiers.length - 1)]!;

  if (actualWeightLb > targetTier.max_weight_lb + 1e-6) {
    return {
      channel: 'amazon_fba_us',
      current_tier: current.tierId,
      current_tier_label: current.tierLabel,
      current_fee_usd: current.feeUsd,
      surcharge_usd: 0,
      billable_weight_lb: current.billableWeightLb,
      dim_weight_lb: current.dimWeightLb,
      triggered_rules: current.triggeredRules,
      target_tier: targetTier.id,
      target_tier_label: targetTier.label,
      target_fee_usd: null,
      resize_effective: false,
      blocked_reason: 'ACTUAL_WEIGHT_EXCEEDS_TARGET_TIER',
      recommended_outer_mm: null,
      trim_mm_by_axis: null,
      savings_per_unit_usd: 0,
      annual_savings_usd: 0,
      action_note: `Cannot drop to ${targetTier.label}: actual unit weight (${round2(actualWeightLb)} lb) exceeds ${targetTier.max_weight_lb} lb tier ceiling; shrinking box dimensions saves $0.00.`,
    };
  }

  const safeMaxL = Math.max(1, floor1(targetTier.max_longest_in * MM_PER_IN - toleranceMm));
  const safeMaxM = Math.max(1, floor1(targetTier.max_median_in * MM_PER_IN - toleranceMm));
  const safeMaxS = Math.max(1, floor1(targetTier.max_shortest_in * MM_PER_IN - toleranceMm));

  let candidateMm: [number, number, number] = sortDesc3(
    Math.min(dimsMm[0], safeMaxL),
    Math.min(dimsMm[1], safeMaxM),
    Math.min(dimsMm[2], safeMaxS),
  );

  if (targetTier.max_length_plus_girth_in !== null) {
    const safeLgMm = targetTier.max_length_plus_girth_in * MM_PER_IN - toleranceMm * 5;
    candidateMm = clampLengthPlusGirthMm(candidateMm, safeLgMm, minInnerSorted);
  }

  if (targetTier.uses_dim_weight) {
    const maxCubicForWeight = targetTier.max_weight_lb * fbaRules.dim_divisor_in3_per_lb * 0.99;
    candidateMm = clampCubicInMm(candidateMm, maxCubicForWeight, minInnerSorted);
  }

  candidateMm = [round1(candidateMm[0]), round1(candidateMm[1]), round1(candidateMm[2])];

  if (checkMinInnerViolation(candidateMm, minInnerSorted)) {
    return {
      channel: 'amazon_fba_us',
      current_tier: current.tierId,
      current_tier_label: current.tierLabel,
      current_fee_usd: current.feeUsd,
      surcharge_usd: 0,
      billable_weight_lb: current.billableWeightLb,
      dim_weight_lb: current.dimWeightLb,
      triggered_rules: current.triggeredRules,
      target_tier: targetTier.id,
      target_tier_label: targetTier.label,
      target_fee_usd: null,
      resize_effective: false,
      blocked_reason: 'BLOCKED_BY_MIN_INNER_FLOOR',
      recommended_outer_mm: candidateMm,
      trim_mm_by_axis: null,
      savings_per_unit_usd: 0,
      annual_savings_usd: 0,
      action_note: `Reaching ${targetTier.label} requires outer box <= ${candidateMm.join('x')} mm (with ${toleranceMm}mm bulge safety), which violates min_inner_mm floor; savings = $0.00.`,
    };
  }

  const targetEval = evaluateFbaOnce({
    dimsMm: candidateMm,
    actualWeightLb,
    unitPriceUsd,
    includeFuel,
    isPeak,
    fbaRules,
  });

  const savingsPerUnit = round2(Math.max(0, current.feeUsd - targetEval.feeUsd));
  const dropped = targetEval.tierIndex < current.tierIndex && savingsPerUnit > 0;

  if (!dropped) {
    return {
      channel: 'amazon_fba_us',
      current_tier: current.tierId,
      current_tier_label: current.tierLabel,
      current_fee_usd: current.feeUsd,
      surcharge_usd: 0,
      billable_weight_lb: current.billableWeightLb,
      dim_weight_lb: current.dimWeightLb,
      triggered_rules: current.triggeredRules,
      target_tier: targetTier.id,
      target_tier_label: targetTier.label,
      target_fee_usd: targetEval.feeUsd,
      resize_effective: false,
      blocked_reason: 'NO_NET_FEE_REDUCTION',
      recommended_outer_mm: null,
      trim_mm_by_axis: null,
      savings_per_unit_usd: 0,
      annual_savings_usd: 0,
      action_note: `Re-evaluated FBA fee at ${candidateMm.join('x')} mm yields no net fee reduction vs current tier.`,
    };
  }

  const trimMm: [number, number, number] = [
    round1(Math.max(0, dimsMm[0] - candidateMm[0])),
    round1(Math.max(0, dimsMm[1] - candidateMm[1])),
    round1(Math.max(0, dimsMm[2] - candidateMm[2])),
  ];
  const annualSavings = round2(savingsPerUnit * annualUnits);

  return {
    channel: 'amazon_fba_us',
    current_tier: current.tierId,
    current_tier_label: current.tierLabel,
    current_fee_usd: current.feeUsd,
    surcharge_usd: 0,
    billable_weight_lb: current.billableWeightLb,
    dim_weight_lb: current.dimWeightLb,
    triggered_rules: current.triggeredRules,
    target_tier: targetEval.tierId,
    target_tier_label: targetEval.tierLabel,
    target_fee_usd: targetEval.feeUsd,
    resize_effective: true,
    blocked_reason: null,
    recommended_outer_mm: candidateMm,
    trim_mm_by_axis: trimMm,
    savings_per_unit_usd: savingsPerUnit,
    annual_savings_usd: annualSavings,
    action_note: `Trim outer box by [${trimMm.join(', ')}] mm to ${candidateMm.join('x')} mm (includes ${toleranceMm}mm bulge buffer) to drop from ${current.tierLabel} ($${current.feeUsd.toFixed(2)}) to ${targetEval.tierLabel} ($${targetEval.feeUsd.toFixed(2)}), saving $${savingsPerUnit.toFixed(2)}/unit ($${annualSavings.toLocaleString('en-US')}/yr).`,
  };
}

type CarrierTier = 'STANDARD' | 'AHS' | 'LPS' | 'OVER_MAX';

interface CarrierEval {
  tier: CarrierTier;
  tierLabel: string;
  totalFeeUsd: number;
  surchargeUsd: number;
  billableWeightLb: number;
  dimWeightLb: number;
  triggeredRules: string[];
}

function evaluateCarrierOnce(params: {
  dimsMm: [number, number, number];
  actualWeightLb: number;
  zone: UsCarrierZone;
  rule: CarrierRule;
}): CarrierEval {
  const { dimsMm, actualWeightLb, zone, rule } = params;
  const m = dimsMmToMetrics(dimsMm, rule.dim_divisor_in3_per_lb);
  const zoneMult = ZONE_BASE_MULTIPLIER[zone];
  const rawBillable = Math.max(1, Math.ceil(Math.max(actualWeightLb, m.dimWeightLb)));

  const overMaxReasons: string[] = [];
  if (m.lIn > rule.over_maximum_limits.max_longest_in + 1e-6) overMaxReasons.push(`longest>${rule.over_maximum_limits.max_longest_in}"`);
  if (m.lengthPlusGirthIn > rule.over_maximum_limits.max_length_plus_girth_in + 1e-6) {
    overMaxReasons.push(`L+G>${rule.over_maximum_limits.max_length_plus_girth_in}"`);
  }
  if (actualWeightLb > rule.over_maximum_limits.max_actual_weight_lb + 1e-6) {
    overMaxReasons.push(`weight>${rule.over_maximum_limits.max_actual_weight_lb}lb`);
  }

  if (overMaxReasons.length > 0) {
    const billable = Math.max(rawBillable, 150);
    const base = (rule.base_rate_first_lb_zone5 + Math.max(0, billable - 1) * rule.per_additional_lb_zone5) * zoneMult;
    const surcharge = rule.over_maximum_limits.surcharge_usd;
    return {
      tier: 'OVER_MAX',
      tierLabel: 'Over Maximum Limits Penalty',
      totalFeeUsd: round2(base + surcharge),
      surchargeUsd: surcharge,
      billableWeightLb: billable,
      dimWeightLb: round2(m.dimWeightLb),
      triggeredRules: overMaxReasons.map((r) => `OVER_MAX:${r}`),
    };
  }

  const lpsReasons: string[] = [];
  if (m.lIn > rule.lps.max_longest_in + 1e-6) lpsReasons.push(`longest>${rule.lps.max_longest_in}"`);
  if (m.lengthPlusGirthIn > rule.lps.max_length_plus_girth_in + 1e-6) lpsReasons.push(`L+G>${rule.lps.max_length_plus_girth_in}"`);

  if (lpsReasons.length > 0) {
    const billable = Math.max(rawBillable, rule.lps.min_billable_weight_lb);
    const base = (rule.base_rate_first_lb_zone5 + Math.max(0, billable - 1) * rule.per_additional_lb_zone5) * zoneMult;
    const surcharge = rule.lps.surcharge_usd_by_zone[zone];
    return {
      tier: 'LPS',
      tierLabel: 'Large Package Surcharge (LPS, 90 lb min)',
      totalFeeUsd: round2(base + surcharge),
      surchargeUsd: surcharge,
      billableWeightLb: billable,
      dimWeightLb: round2(m.dimWeightLb),
      triggeredRules: lpsReasons.map((r) => `LPS:${r}`),
    };
  }

  const ahsReasons: string[] = [];
  if (m.lIn > rule.ahs.max_longest_in + 1e-6) ahsReasons.push(`longest>${rule.ahs.max_longest_in}"`);
  if (m.mIn > rule.ahs.max_second_longest_in + 1e-6) ahsReasons.push(`second_longest>${rule.ahs.max_second_longest_in}"`);
  if (m.lengthPlusGirthIn > rule.ahs.max_length_plus_girth_in + 1e-6) ahsReasons.push(`L+G>${rule.ahs.max_length_plus_girth_in}"`);
  if (m.cubicIn > rule.ahs.max_cubic_in + 1e-6) ahsReasons.push(`volume>${rule.ahs.max_cubic_in}in3`);
  if (actualWeightLb > rule.ahs.max_actual_weight_lb + 1e-6) ahsReasons.push(`weight>${rule.ahs.max_actual_weight_lb}lb`);

  if (ahsReasons.length > 0) {
    const billable = Math.max(rawBillable, rule.ahs.min_billable_weight_lb);
    const base = (rule.base_rate_first_lb_zone5 + Math.max(0, billable - 1) * rule.per_additional_lb_zone5) * zoneMult;
    const surcharge = rule.ahs.surcharge_usd_by_zone[zone];
    return {
      tier: 'AHS',
      tierLabel: 'Additional Handling Surcharge (AHS, 40 lb min)',
      totalFeeUsd: round2(base + surcharge),
      surchargeUsd: surcharge,
      billableWeightLb: billable,
      dimWeightLb: round2(m.dimWeightLb),
      triggeredRules: ahsReasons.map((r) => `AHS:${r}`),
    };
  }

  const base = (rule.base_rate_first_lb_zone5 + Math.max(0, rawBillable - 1) * rule.per_additional_lb_zone5) * zoneMult;
  return {
    tier: 'STANDARD',
    tierLabel: 'Standard Ground Parcel (No Handling Surcharge)',
    totalFeeUsd: round2(base),
    surchargeUsd: 0,
    billableWeightLb: rawBillable,
    dimWeightLb: round2(m.dimWeightLb),
    triggeredRules: [],
  };
}

function buildCarrierTargetDims(params: {
  dimsMm: [number, number, number];
  targetTier: 'STANDARD' | 'AHS';
  toleranceMm: number;
  minInnerSorted: [number, number, number] | null;
  rule: CarrierRule;
}): [number, number, number] {
  const { dimsMm, targetTier, toleranceMm, minInnerSorted, rule } = params;
  if (targetTier === 'AHS') {
    const safeL = Math.max(1, floor1(rule.lps.max_longest_in * MM_PER_IN - toleranceMm));
    let candidate = sortDesc3(Math.min(dimsMm[0], safeL), dimsMm[1], dimsMm[2]);
    const safeLgMm = rule.lps.max_length_plus_girth_in * MM_PER_IN - toleranceMm * 5;
    candidate = clampLengthPlusGirthMm(candidate, safeLgMm, minInnerSorted);
    return [round1(candidate[0]), round1(candidate[1]), round1(candidate[2])];
  }

  // STANDARD target: L<=48", M<=30", L+G<=105", cubic<=10368 in^3
  const safeL = Math.max(1, floor1(rule.ahs.max_longest_in * MM_PER_IN - toleranceMm));
  const safeM = Math.max(1, floor1(rule.ahs.max_second_longest_in * MM_PER_IN - toleranceMm));
  let candidate = sortDesc3(Math.min(dimsMm[0], safeL), Math.min(dimsMm[1], safeM), dimsMm[2]);
  const safeLgMm = rule.ahs.max_length_plus_girth_in * MM_PER_IN - toleranceMm * 5;
  candidate = clampLengthPlusGirthMm(candidate, safeLgMm, minInnerSorted);
  const safeCubicIn = rule.ahs.max_cubic_in * 0.99;
  candidate = clampCubicInMm(candidate, safeCubicIn, minInnerSorted);
  return [round1(candidate[0]), round1(candidate[1]), round1(candidate[2])];
}

function evaluateCarrierChannel(params: {
  channel: 'ups_ground' | 'fedex_ground';
  dimsMm: [number, number, number];
  actualWeightLb: number;
  zone: UsCarrierZone;
  annualUnits: number;
  toleranceMm: number;
  minInnerSorted: [number, number, number] | null;
  rule: CarrierRule;
}): ChannelCliffEvaluation {
  const { channel, dimsMm, actualWeightLb, zone, annualUnits, toleranceMm, minInnerSorted, rule } = params;
  const current = evaluateCarrierOnce({ dimsMm, actualWeightLb, zone, rule });

  if (current.tier === 'STANDARD') {
    return {
      channel,
      current_tier: current.tier,
      current_tier_label: current.tierLabel,
      current_fee_usd: current.totalFeeUsd,
      surcharge_usd: current.surchargeUsd,
      billable_weight_lb: current.billableWeightLb,
      dim_weight_lb: current.dimWeightLb,
      triggered_rules: [],
      target_tier: null,
      target_tier_label: null,
      target_fee_usd: null,
      resize_effective: false,
      blocked_reason: 'ALREADY_STANDARD_NO_SURCHARGE',
      recommended_outer_mm: null,
      trim_mm_by_axis: null,
      savings_per_unit_usd: 0,
      annual_savings_usd: 0,
      action_note: `Clears all 2026 ${channel === 'ups_ground' ? 'UPS' : 'FedEx'} AHS/LPS dimensional thresholds; no handling surcharge triggered.`,
    };
  }

  // Try dropping directly to STANDARD first if weight permits, else drop to AHS from LPS/OVER_MAX
  const candidateTargets: Array<'STANDARD' | 'AHS'> =
    current.tier === 'AHS' ? ['STANDARD'] : ['STANDARD', 'AHS'];

  let lastBlockedReason = 'ACTUAL_WEIGHT_EXCEEDS_TIER_CAP';
  let lastTargetTier: string | null = null;
  let lastTargetLabel: string | null = null;

  for (const targetTier of candidateTargets) {
    lastTargetTier = targetTier;
    lastTargetLabel =
      targetTier === 'STANDARD'
        ? 'Standard Ground Parcel (No Handling Surcharge)'
        : 'Additional Handling Surcharge (AHS, 40 lb min)';

    if (targetTier === 'STANDARD' && actualWeightLb > rule.ahs.max_actual_weight_lb + 1e-6) {
      lastBlockedReason = 'ACTUAL_WEIGHT_EXCEEDS_AHS_50LB_CAP';
      continue;
    }
    if (targetTier === 'AHS' && actualWeightLb > rule.over_maximum_limits.max_actual_weight_lb + 1e-6) {
      lastBlockedReason = 'ACTUAL_WEIGHT_EXCEEDS_150LB_LIMIT';
      continue;
    }

    const candidateMm = buildCarrierTargetDims({
      dimsMm,
      targetTier,
      toleranceMm,
      minInnerSorted,
      rule,
    });

    if (checkMinInnerViolation(candidateMm, minInnerSorted)) {
      lastBlockedReason = 'BLOCKED_BY_MIN_INNER_FLOOR';
      continue;
    }

    const targetEval = evaluateCarrierOnce({ dimsMm: candidateMm, actualWeightLb, zone, rule });
    const savings = round2(Math.max(0, current.totalFeeUsd - targetEval.totalFeeUsd));
    if (targetEval.tier === targetTier && savings > 0) {
      const trimMm: [number, number, number] = [
        round1(Math.max(0, dimsMm[0] - candidateMm[0])),
        round1(Math.max(0, dimsMm[1] - candidateMm[1])),
        round1(Math.max(0, dimsMm[2] - candidateMm[2])),
      ];
      const annualSavings = round2(savings * annualUnits);
      return {
        channel,
        current_tier: current.tier,
        current_tier_label: current.tierLabel,
        current_fee_usd: current.totalFeeUsd,
        surcharge_usd: current.surchargeUsd,
        billable_weight_lb: current.billableWeightLb,
        dim_weight_lb: current.dimWeightLb,
        triggered_rules: current.triggeredRules,
        target_tier: targetEval.tier,
        target_tier_label: targetEval.tierLabel,
        target_fee_usd: targetEval.totalFeeUsd,
        resize_effective: true,
        blocked_reason: null,
        recommended_outer_mm: candidateMm,
        trim_mm_by_axis: trimMm,
        savings_per_unit_usd: savings,
        annual_savings_usd: annualSavings,
        action_note: `Trim outer box by [${trimMm.join(', ')}] mm to ${candidateMm.join('x')} mm to drop from ${current.tier} ($${current.totalFeeUsd.toFixed(2)}, incl. $${current.surchargeUsd.toFixed(2)} surcharge) to ${targetEval.tier} ($${targetEval.totalFeeUsd.toFixed(2)}), saving $${savings.toFixed(2)}/parcel ($${annualSavings.toLocaleString('en-US')}/yr).`,
      };
    }
    lastBlockedReason = 'NO_NET_FEE_REDUCTION';
  }

  return {
    channel,
    current_tier: current.tier,
    current_tier_label: current.tierLabel,
    current_fee_usd: current.totalFeeUsd,
    surcharge_usd: current.surchargeUsd,
    billable_weight_lb: current.billableWeightLb,
    dim_weight_lb: current.dimWeightLb,
    triggered_rules: current.triggeredRules,
    target_tier: lastTargetTier,
    target_tier_label: lastTargetLabel,
    target_fee_usd: null,
    resize_effective: false,
    blocked_reason: lastBlockedReason,
    recommended_outer_mm: null,
    trim_mm_by_axis: null,
    savings_per_unit_usd: 0,
    annual_savings_usd: 0,
    action_note:
      lastBlockedReason === 'ACTUAL_WEIGHT_EXCEEDS_AHS_50LB_CAP'
        ? `Actual weight (${round2(actualWeightLb)} lb) exceeds 50 lb AHS threshold; dimensional resize alone cannot eliminate AHS ($0.00 saved).`
        : `Cannot safely clear ${lastTargetTier ?? 'lower tier'} threshold without violating min_inner_mm floor or weight limits ($0.00 saved).`,
  };
}

export function evaluatePackagingCliffs(input: PackagingFeeCliffInput, rules: PackagingCliffRules) {
  const lMm = input.length_cm !== undefined ? input.length_cm * 10 : input.length_in! * MM_PER_IN;
  const wMm = input.width_cm !== undefined ? input.width_cm * 10 : input.width_in! * MM_PER_IN;
  const hMm = input.height_cm !== undefined ? input.height_cm * 10 : input.height_in! * MM_PER_IN;

  const dimsMm = sortDesc3(round1(lMm), round1(wMm), round1(hMm));
  const actualWeightLb =
    input.unit_weight_lb !== undefined ? input.unit_weight_lb : input.unit_weight_kg! * LB_PER_KG;

  const minInnerSorted = input.min_inner_mm
    ? sortDesc3(input.min_inner_mm.length, input.min_inner_mm.width, input.min_inner_mm.height)
    : null;

  const metrics = dimsMmToMetrics(dimsMm, rules.amazon_fba_us.dim_divisor_in3_per_lb);
  const uniqueChannels = Array.from(new Set<PackagingChannel>(input.channels));

  const channelResults: ChannelCliffEvaluation[] = uniqueChannels.map((ch) => {
    if (ch === 'amazon_fba_us') {
      return evaluateFbaChannel({
        dimsMm,
        actualWeightLb,
        unitPriceUsd: input.unit_price_usd,
        annualUnits: input.annual_units,
        toleranceMm: input.tolerance_mm,
        minInnerSorted,
        includeFuel: input.include_fba_fuel_surcharge,
        isPeak: input.is_peak_season,
        fbaRules: rules.amazon_fba_us,
      });
    }
    return evaluateCarrierChannel({
      channel: ch,
      dimsMm,
      actualWeightLb,
      zone: input.zone,
      annualUnits: input.annual_units,
      toleranceMm: input.tolerance_mm,
      minInnerSorted,
      rule: rules.carriers_us_2026[ch],
    });
  });

  const best = channelResults
    .filter((c) => c.resize_effective && c.savings_per_unit_usd > 0)
    .sort((a, b) => b.annual_savings_usd - a.annual_savings_usd)[0];

  return {
    normalized_package: {
      outer_mm_sorted: dimsMm,
      outer_in_sorted: [round2(metrics.lIn), round2(metrics.mIn), round2(metrics.sIn)] as [number, number, number],
      length_plus_girth_in: round2(metrics.lengthPlusGirthIn),
      cubic_in: round1(metrics.cubicIn),
      actual_weight_lb: round2(actualWeightLb),
      dim_weight_lb_139: round2(metrics.dimWeightLb),
      tolerance_mm_applied: input.tolerance_mm,
    },
    channels: channelResults,
    best_action: best
      ? {
          has_achievable_savings: true,
          best_channel: best.channel,
          savings_per_unit_usd: best.savings_per_unit_usd,
          annual_savings_usd: best.annual_savings_usd,
          recommended_outer_mm: best.recommended_outer_mm,
          trim_mm_by_axis: best.trim_mm_by_axis,
          summary: best.action_note,
        }
      : {
          has_achievable_savings: false,
          best_channel: null,
          savings_per_unit_usd: 0,
          annual_savings_usd: 0,
          recommended_outer_mm: null,
          trim_mm_by_axis: null,
          summary:
            'No dimensional resize unlocks a lower FBA/carrier fee tier under current weight and inner-floor constraints ($0.00 savings).',
        },
  };
}
