import { round2, stripHtmlToText } from '../../core/text-extract.js';
import type {
  NormalizedSaasPlan,
  SaasPlanDiffEntry,
  SaasPlanItem,
  SaasPricingBillingUnit,
  SaasPricingDiffInput,
  SaasPricingDiffOutput,
} from './schema.js';

export const SAAS_PRICING_DIFF_RULES_VERSION = '2026-12-saas-pricing-diff-v1.0';

const TIER_SYNONYMS: Record<string, string> = {
  hobby: 'free',
  community: 'free',
  basic: 'starter',
  essential: 'starter',
  essentials: 'starter',
  standard: 'starter',
  core: 'starter',
  plus: 'pro',
  professional: 'pro',
  growth: 'pro',
  team: 'team',
  teams: 'team',
  business: 'business',
  scale: 'business',
  organization: 'enterprise',
  enterprise: 'enterprise',
};

const KNOWN_TIER_NAMES = [
  'Free',
  'Hobby',
  'Community',
  'Starter',
  'Basic',
  'Essential',
  'Essentials',
  'Standard',
  'Core',
  'Plus',
  'Pro',
  'Professional',
  'Growth',
  'Team',
  'Teams',
  'Business',
  'Scale',
  'Enterprise',
];

function normalizePlanKey(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/\b(plan|tier|edition|package|monthly|annual)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return cleaned || name.toLowerCase().trim();
}

function canonicalTierFamily(key: string): string {
  const firstToken = key.split(/\s+/)[0] ?? key;
  return TIER_SYNONYMS[key] ?? TIER_SYNONYMS[firstToken] ?? key;
}

export function normalizeStructuredPlan(plan: SaasPlanItem): NormalizedSaasPlan {
  const isFree =
    plan.billing_unit === 'free' ||
    (plan.monthly_price_usd === 0 && (plan.annual_price_usd === undefined || plan.annual_price_usd === 0));
  const isCustom =
    Boolean(plan.contact_sales_only) ||
    plan.billing_unit === 'custom_sales' ||
    (plan.monthly_price_usd === null && plan.annual_price_usd === null);

  let billingUnit: SaasPricingBillingUnit = plan.billing_unit ?? 'unknown';
  if (billingUnit === 'unknown') {
    if (isFree) billingUnit = 'free';
    else if (isCustom) billingUnit = 'custom_sales';
  }

  return {
    name: plan.name.trim(),
    normalized_key: normalizePlanKey(plan.name),
    monthly_price_usd: plan.monthly_price_usd ?? null,
    annual_price_usd: plan.annual_price_usd ?? null,
    billing_unit: billingUnit,
    included_seats: plan.included_seats ?? null,
    included_usage_limit: plan.included_usage_limit ?? null,
    usage_metric_label: plan.usage_metric_label ?? null,
    contact_sales_only: isCustom,
  };
}

function parseNumericShorthand(rawNum: string, suffix?: string): number | null {
  const clean = Number.parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(clean)) return null;
  const s = (suffix ?? '').toLowerCase();
  if (s === 'k') return clean * 1_000;
  if (s === 'm') return clean * 1_000_000;
  if (s === 'b') return clean * 1_000_000_000;
  return clean;
}

/**
 * Deterministic extractor for raw SaaS pricing page text/HTML.
 * Strips nav/footer/date noise and extracts recognized plan headers, prices, billing units, and quotas.
 */
export function extractPlansFromPageText(rawText: string, isHtml: boolean): NormalizedSaasPlan[] {
  const text = isHtml ? stripHtmlToText(rawText, { stripChrome: true, maxChars: 60_000 }) : rawText.slice(0, 60_000);
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l.length <= 240);

  const tierRegex = new RegExp(`^(${KNOWN_TIER_NAMES.join('|')})(?:\\s+(?:plan|tier|edition))?\\b`, 'i');
  const sections: Array<{ name: string; lines: string[] }> = [];
  let currentSection: { name: string; lines: string[] } | null = null;

  for (const line of lines) {
    const headingMatch = line.match(tierRegex);
    // Avoid mistaking long prose sentences starting with "Free trial..." as a plan heading
    if (headingMatch && line.length <= 42 && !/\b(trial|forever|support|demo|quote|comparison)\b/i.test(line)) {
      const tierName = headingMatch[1]!;
      const normKey = normalizePlanKey(tierName);
      if (!sections.some((s) => normalizePlanKey(s.name) === normKey)) {
        currentSection = { name: tierName, lines: [line] };
        sections.push(currentSection);
        continue;
      }
    }
    if (currentSection && currentSection.lines.length < 18) {
      currentSection.lines.push(line);
    }
  }

  const plans: NormalizedSaasPlan[] = [];
  for (const sec of sections.slice(0, 12)) {
    const block = sec.lines.join(' | ');
    const lower = block.toLowerCase();
    const contactSales = /\b(contact\s+sales|custom\s+pricing|talk\s+to\s+sales|request\s+a\s+quote)\b/i.test(block);
    const priceMatches = [...block.matchAll(/\$\s*([0-9]{1,5}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:\/\s*(?:mo(?:nth)?|yr|year|seat|user|member))?/gi)];

    let monthlyPrice: number | null = null;
    let annualPrice: number | null = null;
    if (!contactSales && priceMatches.length > 0) {
      const parsedPrices = priceMatches
        .map((m) => Number.parseFloat(m[1]!.replace(/,/g, '')))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100_000);
      if (parsedPrices.length > 0) {
        monthlyPrice = parsedPrices[0]!;
        if (parsedPrices.length > 1 && /\b(annual|yearly|billed\s+annually)\b/i.test(lower)) {
          annualPrice = Math.min(...parsedPrices);
          monthlyPrice = Math.max(...parsedPrices);
        }
      }
    } else if (/^free$/i.test(sec.name) || /\$\s*0\b/.test(block)) {
      monthlyPrice = 0;
      annualPrice = 0;
    }

    let billingUnit: SaasPricingBillingUnit = 'unknown';
    if (contactSales) {
      billingUnit = 'custom_sales';
    } else if (monthlyPrice === 0) {
      billingUnit = 'free';
    } else if (/\b(per\s+(?:seat|user|member|editor|agent)|\/\s*(?:seat|user|member|editor))\b/i.test(lower)) {
      billingUnit = 'per_seat';
    } else if (/\b(per\s+(?:1k|10k|1m|credit|call|request|gb|event|row)|usage[-\s]based|pay[-\s]as[-\s]you[-\s]go)\b/i.test(lower)) {
      billingUnit = 'per_usage_unit';
    } else if (monthlyPrice !== null) {
      billingUnit = 'flat_workspace';
    }

    const seatsMatch = block.match(/\b(?:up\s+to\s+|includes?\s+)?([0-9]{1,4})\s+(?:seats?|users?|members?)\b/i);
    const includedSeats = seatsMatch ? Number.parseInt(seatsMatch[1]!, 10) : null;

    const usageMatch = block.match(
      /\b([0-9]{1,4}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*([kmb])?\s+(events?|requests?|calls?|credits?|rows?|contacts?|runs?|pages?|queries?|api\s+calls?|tokens?)(?:\s*\/\s*mo(?:nth)?)?\b/i,
    );
    const includedUsage = usageMatch ? parseNumericShorthand(usageMatch[1]!, usageMatch[2]) : null;
    const usageMetricLabel = usageMatch ? usageMatch[3]!.toLowerCase() : null;

    plans.push({
      name: sec.name,
      normalized_key: normalizePlanKey(sec.name),
      monthly_price_usd: monthlyPrice,
      annual_price_usd: annualPrice,
      billing_unit: billingUnit,
      included_seats: includedSeats,
      included_usage_limit: includedUsage,
      usage_metric_label: usageMetricLabel,
      contact_sales_only: contactSales,
    });
  }

  return plans;
}

function computeEffectiveWorkloadCost(
  plan: NormalizedSaasPlan,
  seats: number,
  cycle: 'monthly' | 'annual',
): number | null {
  if (plan.contact_sales_only || plan.billing_unit === 'custom_sales') return null;
  const unitPrice = cycle === 'annual' ? (plan.annual_price_usd ?? plan.monthly_price_usd) : plan.monthly_price_usd;
  if (unitPrice === null) return null;
  if (plan.billing_unit === 'free' || unitPrice === 0) return 0;
  if (plan.billing_unit === 'per_seat') {
    return round2(unitPrice * Math.max(1, seats));
  }
  return round2(unitPrice);
}

function pctDelta(oldVal: number | null, newVal: number | null): number | null {
  if (oldVal === null || newVal === null) return null;
  if (oldVal === 0) return newVal === 0 ? 0 : null;
  return round2(((newVal - oldVal) / oldVal) * 100);
}

export function diffSaasPricing(params: {
  input: SaasPricingDiffInput;
  baselinePlans: NormalizedSaasPlan[];
  currentPlans: NormalizedSaasPlan[];
  baselineSource: 'plans' | 'text' | 'html' | 'live_url' | 'none';
  currentSource: 'plans' | 'text' | 'html' | 'live_url';
  currentFinalUrl: string | null;
  cacheHit: boolean;
  latencyMs: number;
}): SaasPricingDiffOutput {
  const { input, baselinePlans, currentPlans, baselineSource, currentSource, currentFinalUrl, cacheHit, latencyMs } =
    params;
  const seats = input.workload_benchmark?.seats ?? 1;
  const cycle = input.workload_benchmark?.billing_cycle ?? 'monthly';

  const mode =
    baselineSource === 'none'
      ? 'LIVE_BASELINE_SNAPSHOT'
      : currentSource === 'live_url' || baselineSource === 'live_url'
        ? 'LIVE_DIFF'
        : 'SNAPSHOT_DIFF';

  if (baselineSource === 'none') {
    return {
      meta: {
        rules_version: SAAS_PRICING_DIFF_RULES_VERSION,
        latency_ms: latencyMs,
        mode,
        vendor_name: input.vendor_name ?? null,
        baseline_source: 'none',
        current_source: currentSource,
        current_final_url: currentFinalUrl,
        cache_hit: cacheHit,
      },
      verdict: 'BASELINE_READY',
      next_action:
        currentPlans.length > 0
          ? 'Store compact_current_snapshot and pass it as baseline.plans on your next check.'
          : 'No standard tier blocks detected automatically; supply explicit plans[] or verify page text.',
      summary: {
        baseline_plan_count: 0,
        current_plan_count: currentPlans.length,
        added_plans_count: 0,
        removed_plans_count: 0,
        price_increases_count: 0,
        price_decreases_count: 0,
        billing_unit_shifts_count: 0,
        limit_cuts_count: 0,
        max_effective_hike_pct: null,
        benchmark_seats: seats,
        benchmark_billing_cycle: cycle,
        benchmark_plan_name: null,
        benchmark_old_monthly_usd: null,
        benchmark_new_monthly_usd: null,
        benchmark_delta_usd: null,
        benchmark_delta_pct: null,
      },
      detected_signals: currentPlans.length === 0 ? ['NO_PLANS_EXTRACTED_FROM_TEXT'] : ['BASELINE_CAPTURED'],
      plan_diffs: [],
      ...(input.include_compact_snapshot ? { compact_current_snapshot: currentPlans } : {}),
    };
  }

  // Pair plans by exact normalized_key first, then by canonicalTierFamily
  const unmatchedBase = new Map<number, NormalizedSaasPlan>();
  baselinePlans.forEach((p, i) => unmatchedBase.set(i, p));

  const matchedPairs: Array<{ base: NormalizedSaasPlan; curr: NormalizedSaasPlan; renamed: boolean }> = [];
  const unmatchedCurr: NormalizedSaasPlan[] = [];

  for (const curr of currentPlans) {
    let matchedIdx: number | null = null;
    let renamed = false;

    for (const [idx, base] of unmatchedBase) {
      if (base.normalized_key === curr.normalized_key) {
        matchedIdx = idx;
        break;
      }
    }
    if (matchedIdx === null) {
      const currFam = canonicalTierFamily(curr.normalized_key);
      for (const [idx, base] of unmatchedBase) {
        if (canonicalTierFamily(base.normalized_key) === currFam) {
          matchedIdx = idx;
          renamed = true;
          break;
        }
      }
    }

    if (matchedIdx !== null) {
      matchedPairs.push({ base: unmatchedBase.get(matchedIdx)!, curr, renamed });
      unmatchedBase.delete(matchedIdx);
    } else {
      unmatchedCurr.push(curr);
    }
  }

  const planDiffs: SaasPlanDiffEntry[] = [];
  const signals = new Set<string>();
  let priceIncreases = 0;
  let priceDecreases = 0;
  let billingUnitShifts = 0;
  let limitCuts = 0;
  let maxEffectiveHikePct: number | null = null;

  for (const { base, curr, renamed } of matchedPairs) {
    const flags: string[] = [];
    if (renamed) {
      flags.push('PLAN_RENAMED_OR_REPACKAGED');
      signals.add('PLAN_RENAMED_OR_REPACKAGED');
    }

    const monthlyDelta = pctDelta(base.monthly_price_usd, curr.monthly_price_usd);
    const annualDelta = pctDelta(base.annual_price_usd, curr.annual_price_usd);
    const usageDelta = pctDelta(base.included_usage_limit, curr.included_usage_limit);
    const effOld = computeEffectiveWorkloadCost(base, seats, cycle);
    const effNew = computeEffectiveWorkloadCost(curr, seats, cycle);
    const effDelta = pctDelta(effOld, effNew);

    if (base.billing_unit !== curr.billing_unit && base.billing_unit !== 'unknown' && curr.billing_unit !== 'unknown') {
      billingUnitShifts += 1;
      if (base.billing_unit === 'flat_workspace' && curr.billing_unit === 'per_seat') {
        flags.push('FLAT_TO_PER_SEAT_SHIFT');
        signals.add('FLAT_TO_PER_SEAT_SHIFT');
      } else if (!base.contact_sales_only && curr.contact_sales_only) {
        flags.push('GATED_TO_CONTACT_SALES');
        signals.add('GATED_TO_CONTACT_SALES');
      } else {
        flags.push('BILLING_UNIT_CHANGED');
        signals.add('BILLING_UNIT_CHANGED');
      }
    }

    if (usageDelta !== null && usageDelta < -5) {
      limitCuts += 1;
      flags.push('USAGE_LIMIT_SHRINKFLATION');
      signals.add('USAGE_LIMIT_SHRINKFLATION');
    }

    if (
      base.included_seats !== null &&
      curr.included_seats !== null &&
      curr.included_seats < base.included_seats
    ) {
      limitCuts += 1;
      flags.push('INCLUDED_SEATS_CUT');
      signals.add('INCLUDED_SEATS_CUT');
    }

    const effectiveIncrease =
      (effOld !== null && effNew !== null && effNew > effOld) ||
      (effOld === null && base.monthly_price_usd !== null && curr.monthly_price_usd !== null && curr.monthly_price_usd > base.monthly_price_usd);
    const effectiveDecrease =
      (effOld !== null && effNew !== null && effNew < effOld) ||
      (effOld === null && base.monthly_price_usd !== null && curr.monthly_price_usd !== null && curr.monthly_price_usd < base.monthly_price_usd);

    if (effectiveIncrease) {
      priceIncreases += 1;
      flags.push('EFFECTIVE_PRICE_INCREASE');
      signals.add('EFFECTIVE_PRICE_INCREASE');
      const hikeMetric = effDelta ?? monthlyDelta;
      if (hikeMetric !== null && (maxEffectiveHikePct === null || hikeMetric > maxEffectiveHikePct)) {
        maxEffectiveHikePct = hikeMetric;
      }
    } else if (effectiveDecrease) {
      priceDecreases += 1;
      flags.push('EFFECTIVE_PRICE_DECREASE');
      signals.add('EFFECTIVE_PRICE_DECREASE');
    }

    // Check annual discount reduction
    if (
      base.monthly_price_usd &&
      base.annual_price_usd !== null &&
      curr.monthly_price_usd &&
      curr.annual_price_usd !== null
    ) {
      const oldDisc = (1 - base.annual_price_usd / base.monthly_price_usd) * 100;
      const newDisc = (1 - curr.annual_price_usd / curr.monthly_price_usd) * 100;
      if (oldDisc - newDisc >= 3) {
        flags.push('ANNUAL_DISCOUNT_REDUCED');
        signals.add('ANNUAL_DISCOUNT_REDUCED');
      }
    }

    planDiffs.push({
      plan_name: curr.name,
      baseline_plan_name: base.name,
      status: flags.length > 0 ? 'MODIFIED' : 'UNCHANGED',
      monthly_price_old_usd: base.monthly_price_usd,
      monthly_price_new_usd: curr.monthly_price_usd,
      monthly_delta_pct: monthlyDelta,
      annual_price_old_usd: base.annual_price_usd,
      annual_price_new_usd: curr.annual_price_usd,
      annual_delta_pct: annualDelta,
      billing_unit_old: base.billing_unit,
      billing_unit_new: curr.billing_unit,
      usage_limit_old: base.included_usage_limit,
      usage_limit_new: curr.included_usage_limit,
      usage_limit_delta_pct: usageDelta,
      effective_workload_old_usd: effOld,
      effective_workload_new_usd: effNew,
      effective_workload_delta_pct: effDelta,
      flags,
    });
  }

  for (const removed of unmatchedBase.values()) {
    const flags = ['PLAN_REMOVED'];
    if (removed.billing_unit === 'free' || removed.monthly_price_usd === 0) {
      flags.push('FREE_TIER_REMOVED');
      signals.add('FREE_TIER_REMOVED');
    } else {
      signals.add('PLAN_REMOVED');
    }
    planDiffs.push({
      plan_name: removed.name,
      baseline_plan_name: removed.name,
      status: 'REMOVED',
      monthly_price_old_usd: removed.monthly_price_usd,
      monthly_price_new_usd: null,
      monthly_delta_pct: null,
      annual_price_old_usd: removed.annual_price_usd,
      annual_price_new_usd: null,
      annual_delta_pct: null,
      billing_unit_old: removed.billing_unit,
      billing_unit_new: null,
      usage_limit_old: removed.included_usage_limit,
      usage_limit_new: null,
      usage_limit_delta_pct: null,
      effective_workload_old_usd: computeEffectiveWorkloadCost(removed, seats, cycle),
      effective_workload_new_usd: null,
      effective_workload_delta_pct: null,
      flags,
    });
  }

  for (const added of unmatchedCurr) {
    const flags = ['PLAN_ADDED'];
    signals.add('PLAN_ADDED');
    planDiffs.push({
      plan_name: added.name,
      baseline_plan_name: null,
      status: 'ADDED',
      monthly_price_old_usd: null,
      monthly_price_new_usd: added.monthly_price_usd,
      monthly_delta_pct: null,
      annual_price_old_usd: null,
      annual_price_new_usd: added.annual_price_usd,
      annual_delta_pct: null,
      billing_unit_old: null,
      billing_unit_new: added.billing_unit,
      usage_limit_old: null,
      usage_limit_new: added.included_usage_limit,
      usage_limit_delta_pct: null,
      effective_workload_old_usd: null,
      effective_workload_new_usd: computeEffectiveWorkloadCost(added, seats, cycle),
      effective_workload_delta_pct: null,
      flags,
    });
  }

  // Pick benchmark plan
  const targetKey = input.workload_benchmark?.target_plan_name
    ? normalizePlanKey(input.workload_benchmark.target_plan_name)
    : null;
  const benchmarkEntry =
    (targetKey
      ? planDiffs.find(
          (d) =>
            normalizePlanKey(d.plan_name) === targetKey ||
            (d.baseline_plan_name && normalizePlanKey(d.baseline_plan_name) === targetKey),
        )
      : undefined) ??
    planDiffs.find((d) => d.effective_workload_old_usd !== null && d.effective_workload_new_usd !== null);

  const benchOld = benchmarkEntry?.effective_workload_old_usd ?? null;
  const benchNew = benchmarkEntry?.effective_workload_new_usd ?? null;
  const benchDeltaUsd = benchOld !== null && benchNew !== null ? round2(benchNew - benchOld) : null;
  const benchDeltaPct = pctDelta(benchOld, benchNew);

  const hasSevereHike =
    (maxEffectiveHikePct !== null && maxEffectiveHikePct >= 20) ||
    signals.has('FLAT_TO_PER_SEAT_SHIFT') ||
    signals.has('FREE_TIER_REMOVED');

  const hasMaterialShift =
    priceIncreases > 0 || billingUnitShifts > 0 || limitCuts > 0 || unmatchedBase.size > 0;

  let verdict: SaasPricingDiffOutput['verdict'];
  let nextAction: string;
  if (hasSevereHike) {
    verdict = 'SIGNIFICANT_EFFECTIVE_HIKE';
    nextAction =
      'Lock legacy renewal pricing or benchmark alternative vendors before next billing cycle; audit seat/usage overage exposure.';
  } else if (hasMaterialShift) {
    verdict = 'MATERIAL_PRICE_OR_PACKAGING_SHIFT';
    nextAction =
      'Review modified tier limits and billing unit rules against actual team usage before approving renewal.';
  } else if (priceDecreases > 0 || unmatchedCurr.length > 0) {
    verdict = 'PRICE_DECREASE_OR_EXPANDED';
    nextAction = 'Check whether migrating to the new or lower-priced plan reduces monthly SaaS spend.';
  } else {
    verdict = 'NO_MATERIAL_CHANGE';
    nextAction = 'No pricing or packaging changes detected; retain snapshot for next scheduled check.';
  }

  return {
    meta: {
      rules_version: SAAS_PRICING_DIFF_RULES_VERSION,
      latency_ms: latencyMs,
      mode,
      vendor_name: input.vendor_name ?? null,
      baseline_source: baselineSource,
      current_source: currentSource,
      current_final_url: currentFinalUrl,
      cache_hit: cacheHit,
    },
    verdict,
    next_action: nextAction,
    summary: {
      baseline_plan_count: baselinePlans.length,
      current_plan_count: currentPlans.length,
      added_plans_count: unmatchedCurr.length,
      removed_plans_count: unmatchedBase.size,
      price_increases_count: priceIncreases,
      price_decreases_count: priceDecreases,
      billing_unit_shifts_count: billingUnitShifts,
      limit_cuts_count: limitCuts,
      max_effective_hike_pct: maxEffectiveHikePct,
      benchmark_seats: seats,
      benchmark_billing_cycle: cycle,
      benchmark_plan_name: benchmarkEntry?.plan_name ?? null,
      benchmark_old_monthly_usd: benchOld,
      benchmark_new_monthly_usd: benchNew,
      benchmark_delta_usd: benchDeltaUsd,
      benchmark_delta_pct: benchDeltaPct,
    },
    detected_signals: [...signals],
    plan_diffs: planDiffs,
    ...(input.include_compact_snapshot ? { compact_current_snapshot: currentPlans } : {}),
  };
}
