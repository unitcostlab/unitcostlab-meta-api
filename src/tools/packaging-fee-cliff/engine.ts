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
    weight_usd_by_zone: Record<UsCarrierZone, number>;
  };
  lps: {
    max_cubic_in: number;
    max_actual_weight_lb: number;
    max_longest_in: number;
    max_length_plus_girth_in: number;
    min_billable_weight_lb: number;
    surcharge_usd_by_zone: Record<UsCarrierZone, number>;
  };
  over_maximum_limits: {
    min_billable_weight_lb: number;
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
const LB_PER_KG = 1 / 0.45359237;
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

type Dims = [number, number, number];

function groundInches(mm: number): number {
  return Math.max(1, Math.ceil(mm / MM_PER_IN - 1e-10));
}

function dimsMmToMetrics(dimsMm: Dims, dimDivisor: number, ground = false) {
  const [lIn, mIn, sIn] = dimsMm.map((mm) => ground ? groundInches(mm) : mm / MM_PER_IN) as Dims;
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

interface Quote {
  tierIndex: number;
  tierId: string;
  tierLabel: string;
  feeUsd: number;
  surchargeUsd?: number;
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
}): Quote {
  const { dimsMm, actualWeightLb, unitPriceUsd, includeFuel, isPeak, fbaRules } = params;
  const m = dimsMmToMetrics(dimsMm, fbaRules.dim_divisor_in3_per_lb);
  const bandKey = getPriceBandKey(unitPriceUsd);

  let matchedIdx = -1;
  let triggered: string[] = [];

  for (let i = 0; i < fbaRules.tiers.length; i += 1) {
    const t = fbaRules.tiers[i]!;
    const shippingWeight = t.uses_dim_weight ? Math.max(actualWeightLb, m.dimWeightLb) : actualWeightLb;
    const fitsLongest = m.lIn <= t.max_longest_in + 1e-10;
    const fitsMedian = m.mIn <= t.max_median_in + 1e-10;
    const fitsShortest = m.sIn <= t.max_shortest_in + 1e-10;
    const fitsLg = t.max_length_plus_girth_in === null || m.lengthPlusGirthIn <= t.max_length_plus_girth_in + 1e-10;
    const fitsWeight = shippingWeight <= t.max_weight_lb + 1e-10;

    if (fitsLongest && fitsMedian && fitsShortest && fitsLg && fitsWeight) {
      matchedIdx = i;
      break;
    }

    const reasons: string[] = [];
    if (!fitsLongest) reasons.push(`longest>${t.max_longest_in}"`);
    if (!fitsMedian) reasons.push(`median>${t.max_median_in}"`);
    if (!fitsShortest) reasons.push(`shortest>${t.max_shortest_in}"`);
    if (!fitsLg) reasons.push(`L+G>${t.max_length_plus_girth_in}"`);
    if (!fitsWeight) reasons.push(`weight>${t.max_weight_lb}lb`);
    triggered = [`EXCEEDS_${t.id.toUpperCase()}(${reasons.join(',')})`];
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
      triggeredRules: triggered,
    };
  }

  const tier = fbaRules.tiers[matchedIdx]!;
  const billableLb = tier.uses_dim_weight ? Math.max(actualWeightLb, m.dimWeightLb) : actualWeightLb;
  return {
    tierIndex: matchedIdx,
    tierId: tier.id,
    tierLabel: tier.label,
    feeUsd: fbaTierFee(tier, billableLb, bandKey, includeFuel, isPeak, fbaRules),
    billableWeightLb: round2(billableLb),
    dimWeightLb: round2(m.dimWeightLb),
    triggeredRules: triggered,
  };
}

function fbaTierFee(
  tier: FbaTierRule, billableLb: number, bandKey: PriceBandKey,
  includeFuel: boolean, isPeak: boolean, fbaRules: PackagingCliffRules['amazon_fba_us'],
): number {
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

  return round2(baseFee + fuel + peak);
}

interface Envelope {
  outer: Dims;
  floor: Dims;
  tolerance: number;
}

const axes = [0, 1, 2] as const;
const orders = [
  [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
] as const;
type Axis = (typeof axes)[number];
type Order = readonly [Axis, Axis, Axis];

function reorder(values: Dims, order: Order): Dims {
  return [values[order[0]], values[order[1]], values[order[2]]];
}

function restore(values: Dims, order: Order): Dims {
  const restored: Dims = [0, 0, 0];
  for (const i of axes) restored[order[i]] = values[i];
  return restored;
}

// Minimize total trim at each fee cliff, keeping more internal volume on ties.
function closer(candidate: Dims, best: Dims | null): boolean {
  if (!best) return true;
  const delta = round1(candidate[0] + candidate[1] + candidate[2] - best[0] - best[1] - best[2]);
  return delta > 0 || (delta === 0 && candidate[0] * candidate[1] * candidate[2] > best[0] * best[1] * best[2]);
}

// Only unequal, inverted floors can make a change of rank useful. Keep floors
// attached to the original axes, even when the finished box changes orientation.
function fitEnvelope(box: Envelope, fit: (envelope: Envelope) => Dims | null): Dims | null {
  const { outer, floor, tolerance } = box;
  if (axes.some((i) => floor[i] > outer[i])) return null;
  if (floor[0] >= floor[1] && floor[1] >= floor[2]) return fit(box);
  let best: Dims | null = null;
  for (const order of orders) {
    const hi = reorder(outer, order);
    const lo = reorder(floor, order);
    hi[1] = Math.min(hi[0], hi[1]);
    hi[2] = Math.min(hi[1], hi[2]);
    lo[1] = Math.max(lo[2], lo[1]);
    lo[0] = Math.max(lo[1], lo[0]);
    if (axes.some((i) => hi[i] < lo[i])) continue;
    const candidate = fit({ outer: hi, floor: lo, tolerance });
    if (candidate && closer(candidate, best)) best = restore(candidate, order);
  }
  return best;
}

function fitFba(box: Envelope, target: FbaTierRule, divisor: number): Dims | null {
  const { outer, floor, tolerance: t } = box;
  const limits = [target.max_longest_in, target.max_median_in, target.max_shortest_in] as const;
  const dims = axes.map((i) => Math.min(outer[i], floor1(limits[i] * MM_PER_IN - t))) as Dims;
  if (axes.some((i) => dims[i] < floor[i])) return null;
  const maxLg = (target.max_length_plus_girth_in ?? Infinity) * MM_PER_IN;
  const maxVol = target.uses_dim_weight ? target.max_weight_lb * divisor * MM_PER_IN ** 3 : Infinity;

  // For a fixed amount of trim, reducing the shortest available axis
  // minimizes volume and never reduces girth less than trimming a longer one.
  for (const i of [2, 1, 0] as const) {
    const a = dims[0] + t, b = dims[1] + t, c = dims[2] + t;
    const girthExcess = Math.max(0, a + 2 * (b + c) - maxLg);
    const otherArea = i === 2 ? a * b : i === 1 ? a * c : b * c;
    const cap = Math.min(dims[i] - girthExcess / (i === 0 ? 1 : 2), maxVol / otherArea - t);
    dims[i] = Math.max(floor[i], floor1(cap));
  }
  // Keep girth and total trim fixed. Balance the two shorter edges up to
  // the volume limit so girth-only corrections don't flatten the carton.
  const sum = round1(dims[1] + dims[2]);
  const half = sum / 2;
  const maxArea = maxVol / (dims[0] + t);
  const delta = Math.sqrt(Math.max(0, (half + t) ** 2 - maxArea));
  const shorter = floor1(Math.min(outer[2], limits[2] * MM_PER_IN - t, sum - floor[1], half - delta));
  if (shorter > dims[2]) {
    dims[1] = round1(sum - shorter);
    dims[2] = shorter;
  }
  const [a, b, c] = dims.map((d) => d + t) as Dims;
  return a + 2 * (b + c) <= maxLg + 1e-8 && a * b * c <= maxVol + 1e-5 ? dims : null;
}

const groundTiers = ['STANDARD', 'AHS', 'LPS', 'OVER_MAX'] as const;
const groundLabels = ['Standard Ground', 'Additional handling', 'Large / oversize', 'Over maximum'] as const;

function evaluateGround(dims: Dims, weight: number, zone: UsCarrierZone, rule: CarrierRule): Quote {
  const m = dimsMmToMetrics(dims, rule.dim_divisor_in3_per_lb, true);
  const billable = Math.max(1, Math.ceil(Math.max(weight, m.dimWeightLb)));
  const triggers: string[] = [];
  let index = 0;
  let minimum = 0;
  let surcharge = 0;
  for (const [level, cap] of [[3, rule.over_maximum_limits], [2, rule.lps], [1, rule.ahs]] as const) {
    if (m.lIn > cap.max_longest_in) triggers.push(`longest>${cap.max_longest_in}"`);
    if ('max_second_longest_in' in cap && m.mIn > cap.max_second_longest_in) triggers.push(`second_longest>${cap.max_second_longest_in}"`);
    if (m.lengthPlusGirthIn > cap.max_length_plus_girth_in) triggers.push(`L+G>${cap.max_length_plus_girth_in}"`);
    if ('max_cubic_in' in cap && m.cubicIn > cap.max_cubic_in) triggers.push(`volume>${cap.max_cubic_in}in3`);
    if (weight > cap.max_actual_weight_lb) triggers.push(`weight>${cap.max_actual_weight_lb}lb`);
    if (!triggers.length) continue;
    index = level;
    if (level === 3) {
      minimum = rule.over_maximum_limits.min_billable_weight_lb;
      surcharge = rule.over_maximum_limits.surcharge_usd;
    } else if (level === 2) {
      minimum = rule.lps.min_billable_weight_lb;
      surcharge = rule.lps.surcharge_usd_by_zone[zone];
    } else {
      minimum = rule.ahs.min_billable_weight_lb;
      surcharge = weight > rule.ahs.max_actual_weight_lb
        ? rule.ahs.weight_usd_by_zone[zone] : rule.ahs.surcharge_usd_by_zone[zone];
    }
    break;
  }
  const charged = Math.max(billable, minimum);
  const freight = (rule.base_rate_first_lb_zone5 + (charged - 1) * rule.per_additional_lb_zone5) * ZONE_BASE_MULTIPLIER[zone];
  return {
    tierIndex: index, tierId: groundTiers[index]!, tierLabel: groundLabels[index]!,
    feeUsd: round2(freight + surcharge), surchargeUsd: surcharge,
    billableWeightLb: charged, dimWeightLb: round2(m.dimWeightLb),
    triggeredRules: triggers.map((r) => `${groundTiers[index]}:${r}`),
  };
}

type GroundLimit = CarrierRule['ahs'] | CarrierRule['lps'] | CarrierRule['over_maximum_limits'];

function fitGround(box: Envelope, cap: GroundLimit): Dims | null {
  const { outer, floor, tolerance: t } = box;
  const low = floor.map((d) => groundInches(d + t)) as Dims;
  const high = outer.map((d) => groundInches(d + t)) as Dims;
  const maxL = Math.min(high[0], cap.max_longest_in);
  const maxM = Math.min(high[1], 'max_second_longest_in' in cap ? cap.max_second_longest_in : maxL);
  const maxVol = 'max_cubic_in' in cap ? cap.max_cubic_in : Infinity;
  let best: Dims | null = null;
  // Whole-inch measurement bounds this search to <=108 lengths and <=54
  // widths. Once L and M are fixed only the largest feasible S can win.
  for (let l = maxL; l >= low[0]; l--) {
    const room = Math.floor((cap.max_length_plus_girth_in - l) / 2);
    const a = Math.min(outer[0], floor1(l * MM_PER_IN - t));
    for (let m = Math.min(l, maxM, room - low[2]); m >= low[1]; m--) {
      const s = Math.min(m, high[2], room - m, Math.floor(maxVol / (l * m)));
      if (s < low[2]) continue;
      const b = Math.min(outer[1], floor1(m * MM_PER_IN - t));
      const c = Math.min(outer[2], floor1(s * MM_PER_IN - t));
      const dims: Dims = [a, b, c];
      if (a >= floor[0] && b >= floor[1] && c >= floor[2] && closer(dims, best)) best = dims;
    }
  }
  return best;
}

function evaluateChannel(
  channel: PackagingChannel, dims: Dims, weight: number, box: Envelope,
  input: PackagingFeeCliffInput, rules: PackagingCliffRules,
): ChannelCliffEvaluation {
  const fba = rules.amazon_fba_us;
  const ground = channel === 'amazon_fba_us' ? null : rules.carriers_us_2026[channel];
  const quote = (edges: Dims) => ground
    ? evaluateGround(edges, weight, input.zone, ground)
    : evaluateFbaOnce({
        dimsMm: edges, actualWeightLb: weight, unitPriceUsd: input.unit_price_usd,
        includeFuel: input.include_fba_fuel_surcharge, isPeak: input.is_peak_season, fbaRules: fba,
      });
  const current = quote(dims);
  const result: ChannelCliffEvaluation = {
    channel, current_tier: current.tierId, current_tier_label: current.tierLabel,
    current_fee_usd: current.feeUsd, surcharge_usd: current.surchargeUsd ?? 0,
    billable_weight_lb: current.billableWeightLb, dim_weight_lb: current.dimWeightLb,
    triggered_rules: current.triggeredRules,
    target_tier: null, target_tier_label: null, target_fee_usd: null, resize_effective: false,
    blocked_reason: ground ? 'ALREADY_STANDARD_NO_SURCHARGE' : 'ALREADY_LOWEST_TIER',
    recommended_outer_mm: null, trim_mm_by_axis: null, savings_per_unit_usd: 0, annual_savings_usd: 0,
    action_note: 'Lowest tier.',
  };
  // Without interior dimensions, limit speculation to the adjacent cliff.
  // Otherwise compare a minimum-trim candidate at every reachable lower tier.
  for (let i = current.tierIndex - 1; i >= 0; i--) {
    const cap = ground ? [ground.ahs, ground.lps, ground.over_maximum_limits][i]! : null;
    const tier = fba.tiers[i]!;
    if (i === current.tierIndex - 1) {
      result.target_tier = cap ? groundTiers[i]! : tier.id;
      result.target_tier_label = cap ? groundLabels[i]! : tier.label;
    } else if (!input.min_inner_mm) break;
    if (weight > (cap ? cap.max_actual_weight_lb : tier.max_weight_lb)) {
      if (!result.resize_effective && i === current.tierIndex - 1) {
        result.blocked_reason = cap
          ? ['ACTUAL_WEIGHT_EXCEEDS_AHS_50LB_CAP', 'ACTUAL_WEIGHT_EXCEEDS_LPS_110LB_CAP', 'ACTUAL_WEIGHT_EXCEEDS_150LB_LIMIT'][i]!
          : 'ACTUAL_WEIGHT_EXCEEDS_TARGET_TIER';
        result.action_note = 'Weight locked.';
      }
      break;
    }
    const candidate = fitEnvelope(box, (b) =>
      cap ? fitGround(b, cap) : fitFba(b, tier, fba.dim_divisor_in3_per_lb));
    if (!candidate) {
      if (!result.resize_effective) {
        result.blocked_reason = input.min_inner_mm ? 'BLOCKED_BY_MIN_INNER_FLOOR' : 'TOLERANCE_EXCEEDS_LIMIT';
        result.action_note = 'Check fit or tolerance.';
      }
      break;
    }
    const nominal = quote(sortDesc3(...candidate));
    const high = sortDesc3(...(candidate.map((d) => d + box.tolerance) as Dims));
    const inflated = quote(high);
    let fee = Math.max(nominal.feeUsd, inflated.feeUsd);
    // A tier transition can reset the per-pound base. At the 50 lb FBA
    // boundary, for example, an intermediate bulge can cost more than
    // either endpoint. Bound every crossed tier by its highest possible fee.
    if (!ground && nominal.tierIndex < inflated.tierIndex) {
      const dim = dimsMmToMetrics(high, fba.dim_divisor_in3_per_lb).dimWeightLb;
      for (let k = nominal.tierIndex; k < inflated.tierIndex; k++) {
        const crossed = fba.tiers[k]!;
        const upper = Math.min(crossed.max_weight_lb, crossed.uses_dim_weight ? Math.max(weight, dim) : weight);
        fee = Math.max(fee, fbaTierFee(crossed, upper, getPriceBandKey(input.unit_price_usd),
          input.include_fba_fuel_surcharge, input.is_peak_season, fba));
      }
    }
    const savings = round2(current.feeUsd - fee);
    if (inflated.tierIndex > i || nominal.tierIndex > i || savings <= result.savings_per_unit_usd) {
      if (!result.resize_effective) {
        result.blocked_reason = 'NO_NET_FEE_REDUCTION';
        result.action_note = 'No reliable saving.';
      }
      continue;
    }
    result.target_tier = inflated.tierId;
    result.target_tier_label = inflated.tierLabel;
    result.target_fee_usd = fee;
    result.resize_effective = true;
    result.blocked_reason = null;
    result.recommended_outer_mm = candidate;
    result.trim_mm_by_axis = axes.map((j) => round1(dims[j] - candidate[j])) as Dims;
    result.savings_per_unit_usd = savings;
    result.annual_savings_usd = round2(savings * input.annual_units);
    result.action_note = current.tierId === 'OVER_MAX' ? 'Possible refusal. Penalty scenario.'
      : fee > inflated.feeUsd ? 'Fee capped across tiers.' : 'Test at full tolerance.';
  }
  return result;
}

export function evaluatePackagingCliffs(input: PackagingFeeCliffInput, rules: PackagingCliffRules) {
  const raw: Dims = input.length_cm !== undefined
    ? [input.length_cm * 10, input.width_cm! * 10, input.height_cm! * 10]
    : [input.length_in! * MM_PER_IN, input.width_in! * MM_PER_IN, input.height_in! * MM_PER_IN];
  const order = [...axes].sort((a, b) => raw[b] - raw[a]) as [Axis, Axis, Axis];
  const dims = reorder(raw, order);
  const weight = input.unit_weight_lb ?? input.unit_weight_kg! * LB_PER_KG;
  const inner = input.min_inner_mm;
  const walls = 2 * (input.wall_thickness_mm ?? 0);
  const lower: Dims = inner ? reorder([inner.length, inner.width, inner.height], order) : [0, 0, 0];
  const box: Envelope = {
    outer: dims.map(floor1) as Dims,
    floor: lower.map((d) => Math.max(0.1, -floor1(-(d + walls)))) as Dims,
    tolerance: input.tolerance_mm,
  };

  const metrics = dimsMmToMetrics(dims, rules.amazon_fba_us.dim_divisor_in3_per_lb);
  const channels = Array.from(new Set(input.channels), (ch) => evaluateChannel(ch, dims, weight, box, input, rules));
  const best = channels.filter((c) => c.resize_effective).sort((a, b) => b.annual_savings_usd - a.annual_savings_usd)[0];
  const change = input.carton_change_usd_per_unit ?? 0;
  const setup = input.tooling_cost_usd ?? 0;
  const factory = best?.recommended_outer_mm ? restore(best.recommended_outer_mm, order) : null;
  // Acceptance limits are rounded down to factory precision. Negotiated rates
  // can be checked against the break-even saving independently of rate tables.
  const maxPacked = factory?.map(d => floor1(d + box.tolerance)) as Dims | undefined;
  const threshold = Math.ceil((change + setup / input.annual_units) * 100 - 1e-8) / 100;
  const margin = (best?.savings_per_unit_usd ?? 0) - change;
  const net = best ? round2(margin * input.annual_units - setup) : 0;
  const breakEven = margin > 0 ? Math.ceil(setup / margin - 1e-9) : NaN;
  const decision: 'NO_DROP' | 'SKIP' | 'CHECK_FIT' | 'PILOT' =
    !best ? 'NO_DROP' : net <= 0 ? 'SKIP' : !inner || best.current_tier === 'OVER_MAX' ? 'CHECK_FIT' : 'PILOT';
  return {
    normalized_package: {
      outer_mm_sorted: dims.map((mm) => Math.round(mm * 1e6) / 1e6) as Dims,
      outer_in_sorted: [round2(metrics.lIn), round2(metrics.mIn), round2(metrics.sIn)] as Dims,
      ground_in_sorted: dims.map(groundInches) as Dims,
      sorted_axes: order.map((i) => 'LWH'[i]).join(''),
      length_plus_girth_in: round2(metrics.lengthPlusGirthIn),
      cubic_in: round1(metrics.cubicIn),
      actual_weight_lb: round2(weight),
      dim_weight_lb_139: round2(metrics.dimWeightLb),
      tolerance_mm_applied: input.tolerance_mm,
    },
    channels,
    best_action: {
      has_achievable_savings: net > 0,
      best_channel: best?.channel ?? null,
      savings_per_unit_usd: best?.savings_per_unit_usd ?? 0,
      annual_savings_usd: best?.annual_savings_usd ?? 0,
      recommended_outer_mm: best?.recommended_outer_mm ?? null,
      trim_mm_by_axis: best?.trim_mm_by_axis ?? null,
      factory_outer_mm: factory,
      max_packed_mm: maxPacked ?? null,
      break_even_savings_usd_per_unit: threshold,
      first_year_net_usd: net,
      break_even_units: Number.isSafeInteger(breakEven) ? Math.max(0, breakEven) : null,
      decision,
      summary: {
        NO_DROP: 'No viable tier drop.',
        SKIP: 'Costs consume first-year savings.',
        CHECK_FIT: best?.current_tier === 'OVER_MAX' ? 'Verify carrier acceptance and charges.' : 'Supply interior limits before ordering.',
        PILOT: 'Measure packed samples before rollout.',
      }[decision],
    },
  };
}
