import { amountCents, usd } from '../cn-us-landed-cost/money.js';
import type {
  ChannelCliffEvaluation,
  PackagingChannel,
  PackagingFeeCliffInput,
  UsCarrierZone,
} from './schema.js';

type Prices = [number, number, number];
interface FbaRates {
  regular_cents: Prices;
  peak_cents: Prices;
}

export interface FbaTierRule {
  id: string;
  label: string;
  max_longest_in: number | null;
  max_median_in: number | null;
  max_shortest_in: number | null;
  max_length_plus_girth_in: number | null;
  max_weight_lb: number | null;
  uses_dim_weight: boolean;
  bands?: Array<FbaRates & { max_lb: number }>;
  step?: FbaRates & { included_lb: number; step_lb: number; per_step_cents: number };
  handling_usd?: number;
}

type ZoneFees = Record<UsCarrierZone, number>;

export interface CarrierRule {
  label: string;
  dim_divisor_in3_per_lb: number;
  rates_cents: number[][];
  over_150_cents_per_lb?: number[];
  residential_usd: number;
  peak_usd: { ahs: number; lps: number; over_max: number; residential: number };
  ahs: {
    max_longest_in: number;
    max_second_longest_in: number;
    max_length_plus_girth_in: number;
    max_cubic_in: number;
    max_actual_weight_lb: number;
    min_billable_weight_lb: number;
    surcharge_usd_by_zone: ZoneFees;
    weight_usd_by_zone: ZoneFees;
    flat_usd_by_zone?: ZoneFees;
  };
  lps: {
    max_cubic_in: number;
    max_actual_weight_lb: number;
    max_longest_in: number;
    max_length_plus_girth_in: number;
    min_billable_weight_lb: number;
    surcharge_usd_by_zone: ZoneFees;
    residential_usd_by_zone?: ZoneFees;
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
    min_bulky_width_height_in: number;
    xl_handling_longest_in: number;
    xl_handling_girth_in: number;
    tiers: FbaTierRule[];
  };
  carriers_us_2026: {
    ups_ground: CarrierRule;
    fedex_ground: CarrierRule;
  };
}

const MM_PER_IN = 25.4;
const LB_PER_KG = 1 / 0.45359237;
const ZONES: Record<UsCarrierZone, number[]> = { '2': [2], '3_4': [3,4], '5_6': [5,6], '7_8': [7,8] };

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

interface Quote {
  tierIndex: number;
  tierId: string;
  tierLabel: string;
  feeUsd: number;
  surchargeUsd: number;
  billableWeightLb: number;
  dimWeightLb: number;
  triggeredRules: string[];
}

type FbaRules = PackagingCliffRules['amazon_fba_us'];

function fbaTierFee(tier: FbaTierRule, lb: number, input: PackagingFeeCliffInput, rules: FbaRules) {
  const idx = input.unit_price_usd < 10 ? 0 : input.unit_price_usd <= 50 ? 1 : 2;
  const column = input.is_peak_season ? 'peak_cents' : 'regular_cents';
  const band = tier.bands?.find((b) => lb <= b.max_lb + 1e-10);
  let cents: number;
  if (band) {
    cents = band[column][idx];
  } else {
    const step = tier.step!;
    const extra = Math.max(0, Math.ceil((lb - step.included_lb) / step.step_lb - 1e-10));
    cents = step[column][idx] + extra * step.per_step_cents;
  }
  // The fulfillment fee is stated before fuel. Round a half-cent up once per unit.
  const bps = input.include_fba_fuel_surcharge ? Math.round(rules.fuel_surcharge_pct * 100) : 0;
  return (cents + Math.round(cents * bps / 10_000)) / 100;
}

function bulkyDimLb(m: ReturnType<typeof dimsMmToMetrics>, rules: FbaRules) {
  const min = rules.min_bulky_width_height_in;
  return m.lIn * Math.max(m.mIn, min) * Math.max(m.sIn, min) / rules.dim_divisor_in3_per_lb;
}

function evaluateFbaOnce(dims: Dims, weight: number, input: PackagingFeeCliffInput, rules: FbaRules): Quote {
  const m = dimsMmToMetrics(dims, rules.dim_divisor_in3_per_lb);
  let triggered: string[] = [];
  for (const [tierIndex, tier] of rules.tiers.entries()) {
    const dim = tier.bands ? m.dimWeightLb : bulkyDimLb(m, rules);
    const lb = tier.uses_dim_weight ? Math.max(weight, dim) : weight;
    const reasons: string[] = [];
    if (m.lIn > (tier.max_longest_in ?? Infinity) + 1e-10) reasons.push(`longest>${tier.max_longest_in}"`);
    if (m.mIn > (tier.max_median_in ?? Infinity) + 1e-10) reasons.push(`median>${tier.max_median_in}"`);
    if (m.sIn > (tier.max_shortest_in ?? Infinity) + 1e-10) reasons.push(`shortest>${tier.max_shortest_in}"`);
    if (m.lengthPlusGirthIn > (tier.max_length_plus_girth_in ?? Infinity) + 1e-10) reasons.push(`L+G>${tier.max_length_plus_girth_in}"`);
    if (lb > (tier.max_weight_lb ?? Infinity) + 1e-10) reasons.push(`weight>${tier.max_weight_lb}lb`);
    if (reasons.length) {
      triggered = [`EXCEEDS_${tier.id.toUpperCase()}(${reasons.join(',')})`];
      continue;
    }
    const oversized = m.lIn > rules.xl_handling_longest_in + 1e-10 || m.lengthPlusGirthIn > rules.xl_handling_girth_in + 1e-10;
    const surcharge = oversized ? tier.handling_usd ?? 0 : 0;
    if (surcharge) triggered.push('XL_HANDLING');
    return {
      tierIndex, tierId: tier.id, tierLabel: tier.label, surchargeUsd: surcharge,
      feeUsd: round2(fbaTierFee(tier, lb, input, rules) + surcharge),
      billableWeightLb: round2(lb), dimWeightLb: round2(dim), triggeredRules: triggered,
    };
  }
  throw new Error('Missing FBA upper weight tier');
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

function fitFba(box: Envelope, target: FbaTierRule, rules: FbaRules): Dims | null {
  const { outer, floor, tolerance: t } = box;
  const limits = [target.max_longest_in ?? Infinity, target.max_median_in ?? Infinity, target.max_shortest_in ?? Infinity] as const;
  const dims = axes.map((i) => Math.min(outer[i], floor1(limits[i] * MM_PER_IN - t))) as Dims;
  if (axes.some((i) => dims[i] < floor[i])) return null;
  const maxLg = (target.max_length_plus_girth_in ?? Infinity) * MM_PER_IN;
  const maxVol = target.uses_dim_weight
    ? (target.max_weight_lb ?? Infinity) * rules.dim_divisor_in3_per_lb * MM_PER_IN ** 3 : Infinity;
  const minDim = target.bands ? 0 : rules.min_bulky_width_height_in * MM_PER_IN;

  // For a fixed amount of trim, reducing the shortest available axis
  // minimizes volume and never reduces girth less than trimming a longer one.
  for (const i of [2, 1, 0] as const) {
    const a = dims[0] + t, b = dims[1] + t, c = dims[2] + t;
    const girthExcess = Math.max(0, a + 2 * (b + c) - maxLg);
    const otherArea = i === 2 ? a * Math.max(b, minDim) : i === 1
      ? a * Math.max(c, minDim) : Math.max(b, minDim) * Math.max(c, minDim);
    const volumeCap = Math.max(i === 0 ? 0 : minDim, maxVol / otherArea);
    const cap = Math.min(dims[i] - girthExcess / (i === 0 ? 1 : 2), volumeCap - t);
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
  return a + 2 * (b + c) <= maxLg + 1e-8 &&
    a * Math.max(b, minDim) * Math.max(c, minDim) <= maxVol + 1e-5 ? dims : null;
}

const groundTiers = ['STANDARD', 'AHS', 'LPS', 'OVER_MAX'] as const;
const groundLabels = ['Standard Ground', 'Additional handling', 'Large / oversize', 'Over maximum'] as const;

function evaluateGround(
  dims: Dims, weight: number, zoneNumber: number, rule: CarrierRule, input: PackagingFeeCliffInput,
): Quote {
  const zone: UsCarrierZone = zoneNumber === 2 ? '2' : zoneNumber <= 4 ? '3_4' : zoneNumber <= 6 ? '5_6' : '7_8';
  const m = dimsMmToMetrics(dims, rule.dim_divisor_in3_per_lb, true);
  const billable = Math.max(1, Math.ceil(Math.max(weight, m.dimWeightLb) - 1e-10));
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
      surcharge = input.ground_residential && rule.lps.residential_usd_by_zone
        ? rule.lps.residential_usd_by_zone[zone] : rule.lps.surcharge_usd_by_zone[zone];
    } else {
      minimum = rule.ahs.min_billable_weight_lb;
      surcharge = weight > rule.ahs.max_actual_weight_lb
        ? rule.ahs.weight_usd_by_zone[zone] : rule.ahs.surcharge_usd_by_zone[zone];
    }
    break;
  }
  if (index === 0 && rule.ahs.flat_usd_by_zone && m.sIn <= 1) {
    // UPS irregular-sort packaging follows dimensional and weight charges.
    // It does not impose the 40 lb dimensional minimum.
    index = 1;
    surcharge = rule.ahs.flat_usd_by_zone[zone];
    triggers.push('flat<=1"');
  }
  const charged = Math.max(billable, minimum);
  const column = zoneNumber - 2;
  const cents = charged <= 150 ? rule.rates_cents[charged - 1]![column]!
    : rule.over_150_cents_per_lb ? charged * rule.over_150_cents_per_lb[column]!
      : Math.round(rule.rates_cents[149]![column]! * charged / 150);
  const peak = rule.peak_usd;
  if (input.is_peak_season) surcharge += [0, peak.ahs, peak.lps, peak.over_max][index]!;
  const residential = input.ground_residential ? rule.residential_usd + (input.is_peak_season ? peak.residential : 0) : 0;
  return {
    tierIndex: index, tierId: groundTiers[index]!, tierLabel: groundLabels[index]!,
    feeUsd: round2(cents / 100 + surcharge + residential), surchargeUsd: round2(surcharge),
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
  channel: PackagingChannel, dims: Dims, weight: number, box: Envelope, order: Order,
  input: PackagingFeeCliffInput, rules: PackagingCliffRules,
): ChannelCliffEvaluation {
  const fba = rules.amazon_fba_us;
  const ground = channel === 'amazon_fba_us' ? null : rules.carriers_us_2026[channel];
  const supplied = input.merchant_quotes?.find(q => q.channel === channel);
  const zones = ground ? (input.ground_zone ? [input.ground_zone] : ZONES[input.zone]) : [0];
  const quote = (edges: Dims, zone = zones[0]!) => ground
    ? evaluateGround(edges, weight, zone, ground, input)
    : evaluateFbaOnce(edges, weight, input, fba);
  const current = quote(dims);
  const basis: ChannelCliffEvaluation['pricing_basis'] = supplied ? 'USER_QUOTE'
    : !ground ? 'FBA_2026' : current.tierId === 'OVER_MAX' ? 'PENALTY'
      : !ground.over_150_cents_per_lb && current.billableWeightLb > 150 ? 'PRORATED'
        : zones.length > 1 ? 'ZONE_FLOOR' : 'LIST_2026';
  const result: ChannelCliffEvaluation = {
    channel, pricing_basis: basis, priced_zone: ground && !supplied ? zones[0] : undefined,
    current_tier: current.tierId, current_tier_label: current.tierLabel,
    current_fee_usd: supplied?.current_fee_usd ?? current.feeUsd, surcharge_usd: supplied ? null : current.surchargeUsd,
    billable_weight_lb: current.billableWeightLb, dim_weight_lb: current.dimWeightLb,
    triggered_rules: current.triggeredRules,
    target_tier: null, target_tier_label: null, target_fee_usd: null, resize_effective: false,
    blocked_reason: ground ? 'ALREADY_STANDARD_NO_SURCHARGE' : 'ALREADY_LOWEST_TIER',
    recommended_outer_mm: null, trim_mm_by_axis: null, savings_per_unit_usd: 0, annual_savings_usd: 0,
    action_note: 'Lowest tier.',
  };
  if (current.tierId === 'OVER_MAX') {
    // No reliable savings baseline: the carrier can refuse the present parcel.
    result.blocked_reason = 'CARRIER_ACCEPTANCE_REQUIRED';
    result.action_note = 'Refusal possible. No assumed savings.';
    return result;
  }

  const consider = (candidate: Dims, maxTier: number) => {
    const nominalDims = sortDesc3(...candidate);
    const high = sortDesc3(...(candidate.map(d => d + box.tolerance) as Dims));
    const nominal = quote(nominalDims);
    const inflated = quote(high);
    if (inflated.tierIndex > maxTier || nominal.tierIndex > maxTier) return false;
    let from = current.feeUsd;
    let fee = Math.max(nominal.feeUsd, inflated.feeUsd);
    let pricedZone = zones[0]!;
    if (supplied) {
      from = supplied.current_fee_usd;
      fee = supplied.target_fee_usd;
    } else if (ground && zones.length > 1) {
      // Compare both legs in the SAME zone. A higher zone need not mean
      // a larger saving because the weight tables are nonlinear.
      const other = zones[1]!;
      const baseline = quote(dims, other).feeUsd;
      const upper = Math.max(quote(nominalDims, other).feeUsd, quote(high, other).feeUsd);
      if (round2(baseline - upper) < round2(from - fee)) {
        from = baseline;
        fee = upper;
        pricedZone = other;
      }
    } else if (!ground && nominal.tierIndex < inflated.tierIndex) {
      // At the 50 lb boundary re-basing can make an intermediate bulge
      // cost more than either endpoint. Bound each crossed tier separately.
      const m = dimsMmToMetrics(high, fba.dim_divisor_in3_per_lb);
      for (let k = nominal.tierIndex; k < inflated.tierIndex; k++) {
        const crossed = fba.tiers[k]!;
        const dim = crossed.bands ? m.dimWeightLb : bulkyDimLb(m, fba);
        const upper = Math.min(crossed.max_weight_lb ?? Infinity,
          crossed.uses_dim_weight ? Math.max(weight, dim) : weight);
        const handling = inflated.surchargeUsd ? crossed.handling_usd ?? 0 : 0;
        fee = Math.max(fee, round2(fbaTierFee(crossed, upper, input, fba) + handling));
      }
    }
    const savings = round2(from - fee);
    // A same-tier DIM fallback only replaces a blocked size cliff when
    // the extra carton cost and tooling are paid back in the first year.
    if (!supplied && inflated.tierIndex === current.tierIndex && inflated.surchargeUsd === current.surchargeUsd &&
      amountCents(Math.max(0, savings), input.annual_units) <=
        amountCents(input.carton_change_usd_per_unit ?? 0, input.annual_units) + amountCents(input.tooling_cost_usd ?? 0)) {
      return false;
    }
    if (!supplied && (savings <= 0 || savings < result.savings_per_unit_usd ||
      (savings === result.savings_per_unit_usd && !closer(candidate, result.recommended_outer_mm)))) return false;
    result.current_fee_usd = from;
    if (ground && !supplied) result.priced_zone = pricedZone;
    result.target_tier = inflated.tierId;
    result.target_tier_label = inflated.tierLabel;
    result.target_fee_usd = fee;
    result.resize_effective = savings > 0;
    result.blocked_reason = savings > 0 ? null : 'NO_NET_FEE_REDUCTION';
    result.recommended_outer_mm = candidate;
    result.trim_mm_by_axis = axes.map(j => round1(dims[j] - candidate[j])) as Dims;
    result.savings_per_unit_usd = Math.max(0, savings);
    result.annual_savings_usd = usd(amountCents(result.savings_per_unit_usd, input.annual_units));
    result.action_note = supplied ? 'All-in quote pair.'
      : fee > inflated.feeUsd ? 'Fee capped across tiers.' : 'Test at full tolerance.';
    return true;
  };

  if (supplied) {
    const q = supplied.target_outer_mm;
    const after = reorder([q.length, q.width, q.height], order);
    if (axes.some(i => after[i] < box.floor[i])) {
      result.blocked_reason = 'BLOCKED_BY_MIN_INNER_FLOOR';
      result.action_note = 'Quote fails fit.';
    } else if (!consider(after, current.tierIndex)) {
      result.blocked_reason = 'QUOTE_TIER_WORSENS';
      result.action_note = 'Requote at tolerance.';
    }
    return result;
  }

  if (!ground && current.surchargeUsd) {
    const noHandling = { ...fba.tiers[current.tierIndex]!,
      max_longest_in: fba.xl_handling_longest_in, max_length_plus_girth_in: fba.xl_handling_girth_in };
    const candidate = fitEnvelope(box, b => fitFba(b, noHandling, fba));
    if (candidate && consider(candidate, current.tierIndex) && !input.min_inner_mm) return result;
  }
  // Without known fit, stop at the adjacent cliff. Otherwise compare all
  // reachable cheaper tiers, retaining the least trim among equal savings.
  for (let i = current.tierIndex - 1; i >= 0; i--) {
    const cap = ground ? [ground.ahs, ground.lps, ground.over_maximum_limits][i]! : null;
    const tier = fba.tiers[i]!;
    if (i === current.tierIndex - 1 && !result.resize_effective) {
      result.target_tier = cap ? groundTiers[i]! : tier.id;
      result.target_tier_label = cap ? groundLabels[i]! : tier.label;
    } else if (!input.min_inner_mm) break;
    if (weight > (cap ? cap.max_actual_weight_lb : tier.max_weight_lb ?? Infinity) + 1e-10) {
      if (!result.resize_effective) {
        result.blocked_reason = cap
          ? ['ACTUAL_WEIGHT_EXCEEDS_AHS_50LB_CAP', 'ACTUAL_WEIGHT_EXCEEDS_LPS_110LB_CAP'][i]!
          : 'ACTUAL_WEIGHT_EXCEEDS_TARGET_TIER';
        result.action_note = 'Weight locked.';
      }
      break;
    }
    const candidate = fitEnvelope(box, b => cap ? fitGround(b, cap) : fitFba(b, tier, fba));
    if (!candidate) {
      if (!result.resize_effective) {
        result.blocked_reason = input.min_inner_mm ? 'BLOCKED_BY_MIN_INNER_FLOOR' : 'TOLERANCE_EXCEEDS_LIMIT';
        result.action_note = 'Check fit or tolerance.';
      }
      break;
    }
    if (!consider(candidate, i) && !result.resize_effective) {
      result.blocked_reason = ground?.ahs.flat_usd_by_zone && dims[2] <= MM_PER_IN
        ? 'FLAT_PACKAGE_AHS' : 'NO_NET_FEE_REDUCTION';
      result.action_note = 'No reliable saving.';
    }
  }
  if (input.min_inner_mm) {
    const min = sortDesc3(...(box.floor.map(d => d + box.tolerance) as Dims));
    const low = quote(min);
    if (low.tierIndex === current.tierIndex && low.feeUsd < current.feeUsd) {
      // A tier may be locked by actual weight while a DIM weight step is not.
      const maximumWeight = ground ? low.billableWeightLb : fbaBandCeiling(min, weight, fba, low.tierIndex);
      const candidate = fitEnvelope(box, b => {
        if (ground) {
          const cap = [ground.ahs, ground.lps, ground.over_maximum_limits][current.tierIndex]!;
          const maxCubic = 'max_cubic_in' in cap ? cap.max_cubic_in : Infinity;
          return fitGround(b, { ...cap, max_cubic_in: Math.min(maxCubic, maximumWeight * ground.dim_divisor_in3_per_lb) });
        }
        return fitFba(b, { ...fba.tiers[low.tierIndex]!, max_weight_lb: maximumWeight }, fba);
      });
      if (candidate) consider(candidate, current.tierIndex);
    }
  }
  return result;
}

function fbaBandCeiling(dims: Dims, weight: number, fba: FbaRules, index: number): number {
  const tier = fba.tiers[index]!;
  const metrics = dimsMmToMetrics(dims, fba.dim_divisor_in3_per_lb);
  const lb = Math.max(weight, tier.bands ? metrics.dimWeightLb : bulkyDimLb(metrics, fba));
  const band = tier.bands?.find(b => lb <= b.max_lb + 1e-10);
  if (band) return band.max_lb;
  const step = tier.step!;
  return Math.ceil(lb / step.step_lb - 1e-10) * step.step_lb;
}

// Solve at full precision so a sub-cent change close to the gross saving
// cannot introduce a spurious extra unit of payback.
function paybackUnits(grossCents: number, changeUsd: number, setupCents: number): number | null {
  const [mantissa, exp] = changeUsd.toString().split('e');
  const [whole, fraction = ''] = mantissa!.split('.');
  const scale = 10n ** BigInt(fraction.length - Number(exp ?? 0));
  const margin = BigInt(grossCents) * scale - BigInt(whole! + fraction) * 100n;
  if (margin <= 0n) return null;
  const units = Number((BigInt(setupCents) * scale + margin - 1n) / margin);
  return Number.isSafeInteger(units) ? units : null;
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
    // Every recommendation including its bulge must be replayable through
    // the same API. The largest accepted imperial edge is 140 inches.
    outer: dims.map(d => floor1(Math.min(d, 140 * MM_PER_IN - input.tolerance_mm))) as Dims,
    floor: lower.map((d) => Math.max(0.1, -floor1(-(d + walls)))) as Dims,
    tolerance: input.tolerance_mm,
  };

  const metrics = dimsMmToMetrics(dims, rules.amazon_fba_us.dim_divisor_in3_per_lb);
  const channels = Array.from(new Set(input.channels), ch => evaluateChannel(ch, dims, weight, box, order, input, rules));
  const delta = (c: ChannelCliffEvaluation) => amountCents(c.current_fee_usd) - amountCents(c.target_fee_usd!);
  const best = channels.filter(c => input.merchant_quotes
    ? c.pricing_basis === 'USER_QUOTE' && c.target_fee_usd !== null : c.resize_effective)
    .sort((a, b) => delta(b) - delta(a))[0];
  const change = input.carton_change_usd_per_unit ?? 0;
  const setupCents = amountCents(input.tooling_cost_usd ?? 0);
  const factory = best?.recommended_outer_mm ? restore(best.recommended_outer_mm, order) : null;
  // Acceptance limits are rounded down to factory precision. Negotiated rates
  // can be checked against the break-even saving independently of rate tables.
  const maxPacked = factory?.map(d => floor1(d + box.tolerance)) as Dims | undefined;
  const annualCost = amountCents(change, input.annual_units) + setupCents;
  const threshold = usd(Math.ceil(annualCost / input.annual_units));
  const net = best ? usd(delta(best) * input.annual_units - annualCost) : 0;
  const breakEven = best ? paybackUnits(delta(best), change, setupCents) : null;
  const decision: 'NO_DROP' | 'SKIP' | 'CHECK_FIT' | 'PILOT' =
    !best ? 'NO_DROP' : net <= 0 ? 'SKIP' : !inner ? 'CHECK_FIT' : 'PILOT';
  return {
    normalized_package: {
      outer_mm_sorted: dims.map((mm) => Math.round(mm * 1e6) / 1e6) as Dims,
      outer_in_sorted: [round2(metrics.lIn), round2(metrics.mIn), round2(metrics.sIn)] as Dims,
      ground_in_sorted: dims.map(groundInches) as Dims,
      ground_zone: input.ground_zone ?? (input.zone === '2' ? 2 : null),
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
      break_even_units: breakEven,
      decision,
      summary: {
        NO_DROP: 'No viable resize.',
        SKIP: 'No first-year gain.',
        CHECK_FIT: 'Confirm interior fit.',
        PILOT: 'Measure packed samples before rollout.',
      }[decision],
    },
  };
}
