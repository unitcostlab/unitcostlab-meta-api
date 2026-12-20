import { evaluateSeats, SeatReviewOutput } from './seat-review.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { round2 } from '../../core/text-extract.js';
import { fitResponse } from './compact.js';
import { normalizePlanKey } from './plans.js';
import type {
  NormalizedSaasPlan as Plan, SaasPlanDiffEntry, SaasPricingDiffInput, SaasPricingDiffOutput as Output,
} from './schema.js';
import { metric, quote, reconcile, renewal, type Benchmark } from './workload.js';

export { extractPlansFromPageText, normalizeStructuredPlan } from './plans.js';
export const SAAS_PRICING_DIFF_RULES_VERSION = '2026-12-saas-pricing-diff-v2.1';

function pctDelta(oldValue: number | null, newValue: number | null): number | null {
  if (oldValue === null || newValue === null) return null;
  if (oldValue === 0) return newValue === 0 ? 0 : null;
  const pct = round2(((newValue - oldValue) / oldValue) * 100);
  return Number.isFinite(pct) ? pct : null;
}

interface Pair { prior?: Plan; current?: Plan }

// IDs take priority across the entire catalog. Similar marketing names like Growth and Pro
// do not prove continuity. Never consume another tier's exact match.
function align(prior: Plan[], current: Plan[]): Pair[] {
  const available = new Set(prior);
  const pairs: Pair[] = current.map(plan => ({ current: plan }));
  for (const pair of pairs) {
    const id = pair.current!.plan_id;
    const match = id && prior.find(p => p.plan_id === id);
    if (match) {
      pair.prior = match;
      available.delete(match);
    }
  }
  for (const pair of pairs) {
    if (pair.prior) continue;
    const plan = pair.current!;
    const candidates = [...available].filter(p =>
      p.normalized_key === plan.normalized_key && !(p.plan_id && plan.plan_id));
    if (candidates.length === 1 && pairs.filter(p => !p.prior && p.current!.normalized_key === plan.normalized_key).length === 1) {
      pair.prior = candidates[0]!;
      available.delete(pair.prior);
    }
  }
  return [...pairs, ...[...available].map(plan => ({ prior: plan }))];
}

function describe(pair: Pair, benchmark: Benchmark, inferred: boolean) {
  const { prior, current } = pair;
  const old = prior && quote(prior, benchmark);
  const next = current && quote(current, benchmark);
  const before = old?.annualCents ?? null;
  const after = next?.annualCents ?? null;
  const effectiveDelta = pctDelta(before, after);
  const flags: string[] = [];
  let quotaDelta: number | null = null;
  let limitCuts = 0;
  let unitShift = false;
  let expanded = false;
  let structuralChange = false;
  let priceChange = 0;
  let freeToPaid = false;
  const oldQuote = prior?.overage_quote;
  const newQuote = current?.overage_quote;
  const quoteChanged = prior && current && (oldQuote?.usd !== newQuote?.usd || oldQuote?.units !== newQuote?.units);
  if (prior && current) {
    if (prior.normalized_key !== current.normalized_key) flags.push('PLAN_RENAMED_OR_REPACKAGED');
    if (prior.billing_unit !== current.billing_unit) {
      unitShift = prior.billing_unit !== 'unknown' && current.billing_unit !== 'unknown';
      flags.push(prior.billing_unit === 'flat_workspace' && current.billing_unit === 'per_seat'
        ? 'FLAT_TO_PER_SEAT_SHIFT' : 'BILLING_UNIT_CHANGED');
    }
    if (!prior.contact_sales_only && current.contact_sales_only) flags.push('GATED_TO_CONTACT_SALES');
    if (prior.contact_sales_only && !current.contact_sales_only) flags.push('PUBLIC_PRICE_RESTORED');
    const oldUsage = prior.included_usage_limit;
    const newUsage = current.included_usage_limit;
    if (metric(prior.usage_metric_label) !== metric(current.usage_metric_label)) {
      flags.push('USAGE_METRIC_CHANGED');
    } else if (oldUsage !== null && newUsage !== null) {
      quotaDelta = pctDelta(oldUsage, newUsage);
      if (newUsage < oldUsage) {
        flags.push('USAGE_LIMIT_SHRINKFLATION');
        limitCuts++;
      } else if (newUsage > oldUsage) {
        flags.push('USAGE_LIMIT_EXPANDED');
        expanded = true;
      }
    } else if (oldUsage !== newUsage) {
      flags.push('USAGE_LIMIT_DISCLOSURE_CHANGED');
    }
    if (prior.included_seats !== current.included_seats) {
      if (prior.included_seats === null || current.included_seats === null) flags.push('SEAT_ALLOWANCE_DISCLOSURE_CHANGED');
      else if (current.included_seats < prior.included_seats) {
        flags.push('INCLUDED_SEATS_CUT');
        limitCuts++;
      } else {
        flags.push('INCLUDED_SEATS_EXPANDED');
        expanded = true;
      }
    }
    if ((prior.minimum_seats ?? 1) !== (current.minimum_seats ?? 1)) flags.push('MINIMUM_SEATS_CHANGED');
    if (prior.extra_seat_monthly_usd !== current.extra_seat_monthly_usd) flags.push('EXTRA_SEAT_RATE_CHANGED');
    if (prior.usage_overage_per_unit_usd !== current.usage_overage_per_unit_usd || (quoteChanged && oldQuote && newQuote)) {
      flags.push('OVERAGE_RATE_CHANGED');
    }
    if (quoteChanged && (!oldQuote || !newQuote)) flags.push('OVERAGE_QUOTE_DISCLOSURE_CHANGED');
    if (prior.overage_billing !== current.overage_billing) flags.push('OVERAGE_BILLING_CHANGED');
    if (JSON.stringify(prior.usage_tiers) !== JSON.stringify(current.usage_tiers)) flags.push('USAGE_TIERS_CHANGED');
    if (prior.key_features && current.key_features) {
      const features = (p: Plan) => new Set(p.key_features!.map(feature => feature.trim().toLowerCase()));
      const a = features(prior), b = features(current);
      if ([...a].some(key => !b.has(key))) flags.push('FEATURE_NO_LONGER_LISTED');
      if ([...b].some(key => !a.has(key))) { flags.push('FEATURE_ADDED'); expanded = true; }
    }
    if (prior.monthly_price_usd && current.monthly_price_usd && prior.annual_price_usd !== null && current.annual_price_usd !== null &&
        (current.annual_price_usd / current.monthly_price_usd - prior.annual_price_usd / prior.monthly_price_usd) * 100 >= 3) {
      flags.push('ANNUAL_DISCOUNT_REDUCED');
    }
    if (before !== null && after !== null) {
      priceChange = Math.sign(after - before);
      freeToPaid = before === 0 && after > 0;
    }
    // A different list rate can be masked by an offsetting seat/usage change or a different selected cycle.
    const monthlyChanged = prior.monthly_price_usd !== current.monthly_price_usd;
    const annualChanged = prior.annual_price_usd !== current.annual_price_usd;
    if (monthlyChanged && (!priceChange || benchmark.billing_cycle === 'annual')) flags.push('MONTHLY_RATE_CHANGED');
    if (annualChanged && (!priceChange || benchmark.billing_cycle === 'monthly')) flags.push('ANNUAL_RATE_CHANGED');
    structuralChange = flags.some(f => !['USAGE_LIMIT_EXPANDED', 'INCLUDED_SEATS_EXPANDED', 'FEATURE_ADDED', 'PUBLIC_PRICE_RESTORED'].includes(f));
    if (priceChange > 0) flags.push('EFFECTIVE_PRICE_INCREASE');
    if (priceChange < 0) flags.push('EFFECTIVE_PRICE_DECREASE');
    if (freeToPaid) flags.push('ZERO_TO_PAID');
  } else if (prior) {
    flags.push(inferred ? 'MISSING_FROM_PAGE_CAPTURE' : 'PLAN_REMOVED');
    if (!inferred && (prior.billing_unit === 'free' || prior.monthly_price_usd === 0)) flags.push('FREE_TIER_REMOVED');
  } else {
    flags.push('PLAN_ADDED');
  }
  const entry: SaasPlanDiffEntry = {
    plan_name: (current ?? prior)!.name,
    plan_id: current?.plan_id ?? prior?.plan_id,
    baseline_plan_name: prior?.name ?? null,
    status: !prior ? 'ADDED' : !current ? (inferred ? 'UNCONFIRMED' : 'REMOVED') : flags.length ? 'MODIFIED' : 'UNCHANGED',
    monthly_price_old_usd: prior?.monthly_price_usd ?? null,
    monthly_price_new_usd: current?.monthly_price_usd ?? null,
    monthly_delta_pct: pctDelta(prior?.monthly_price_usd ?? null, current?.monthly_price_usd ?? null),
    annual_price_old_usd: prior?.annual_price_usd ?? null,
    annual_price_new_usd: current?.annual_price_usd ?? null,
    annual_delta_pct: pctDelta(prior?.annual_price_usd ?? null, current?.annual_price_usd ?? null),
    billing_unit_old: prior?.billing_unit ?? null,
    billing_unit_new: current?.billing_unit ?? null,
    usage_limit_old: prior?.included_usage_limit ?? null,
    usage_limit_new: current?.included_usage_limit ?? null,
    usage_limit_delta_pct: quotaDelta,
    ...(quoteChanged && { overage_quote_old: oldQuote ?? null, overage_quote_new: newQuote ?? null }),
    effective_workload_old_usd: old?.monthly ?? null,
    effective_workload_new_usd: next?.monthly ?? null,
    effective_workload_delta_pct: effectiveDelta,
    flags,
  };
  return { ...pair, entry, old, next, limitCuts, unitShift, priceChange, freeToPaid, structuralChange, expanded };
}

const NEXT: Record<Output['decision']['action'], string> = {
  SAVE_BASELINE: 'Store compact_current_snapshot and pass it as baseline.plans on the next check.',
  SELECT_PLAN: 'Set workload_benchmark.target_plan_name or target_plan_id to price one tier.',
  VERIFY_TERMS: 'Verify the target tier and missing billing terms before relying on a renewal estimate.',
  NEGOTIATE: 'Request the indicated all-in discount or keep the previous annual budget as the renewal cap.',
  REVIEW_CHANGE: 'Review the changed terms before renewing even though the modeled spend is unchanged.',
  CHECK_SAVINGS: 'Confirm feature parity and usage limits before accepting the modeled savings.',
  NO_CHANGE: 'Keep the last verified snapshot. The selected workload has no observed price or packaging change.',
};

export function diffSaasPricing(params: {
  input: SaasPricingDiffInput;
  baselinePlans: Plan[];
  currentPlans: Plan[];
  baselineSource: Output['meta']['baseline_source'];
  currentSource: Output['meta']['current_source'];
  currentFinalUrl: string | null;
  cacheHit: boolean;
  latencyMs: number;
}): Output {
  const { input, baselinePlans, currentPlans, baselineSource, currentSource } = params;
  const benchmark: Benchmark = input.workload_benchmark ?? { seats: input.seat_review?.purchased ?? 1, billing_cycle: 'monthly' };
  const initial = baselineSource === 'none';
  const rows = initial ? [] : align(baselinePlans, currentPlans).map(pair => describe(pair, benchmark, currentSource !== 'plans'));
  const signals = new Set(rows.flatMap(row => row.entry.flags));
  const target = benchmark.target_plan_name && normalizePlanKey(benchmark.target_plan_name);
  const targetId = benchmark.target_plan_id;
  const matches = target || targetId ? rows.filter(({ prior, current }) =>
    (!target || prior?.normalized_key === target || current?.normalized_key === target) &&
    (!targetId || prior?.plan_id === targetId || current?.plan_id === targetId))
    : rows.filter(r => r.prior && r.current);
  const chosen = matches.length === 1 ? matches[0] : undefined;
  const blocker = !matches.length ? (target || targetId ? 'TARGET_PLAN_NOT_FOUND' : 'NO_MATCHED_PLANS')
    : matches.length > 1 ? (target || targetId ? 'AMBIGUOUS_TARGET_PLAN' : 'SELECT_PLAN')
    : !chosen?.prior ? 'NO_BASELINE_FOR_PLAN' : !chosen.current ? 'CURRENT_PLAN_NOT_FOUND' : undefined;
  if (input.seat_review && blocker) {
    throw new DomainNotFoundError('INVALID_INPUT',
      'Seat review requires one matching plan in both snapshots. Set workload_benchmark.target_plan_id or target_plan_name.', 400);
  }
  const decision: Output['decision'] = initial ? {
    action: 'SAVE_BASELINE', plan_name: null, reasons: ['BASELINE_CAPTURED'],
    old_annual_usd: null, new_annual_usd: null, annual_delta_usd: null,
  } : renewal(benchmark, chosen?.prior, chosen?.current, chosen?.old, chosen?.next, chosen?.entry.flags ?? [], blocker);
  if (initial) signals.add('BASELINE_CAPTURED');
  if (decision.action === 'VERIFY_TERMS') decision.reasons.forEach(reason => signals.add(reason));
  const invoice = benchmark.invoice && reconcile(benchmark.invoice, benchmark.invoice.side === 'baseline' ? chosen?.old : chosen?.next);
  if (invoice?.status === 'MISMATCH') {
    signals.add('INVOICE_MISMATCH');
    decision.reasons.push('INVOICE_MISMATCH');
    // Keep the negotiation target when an independently priced renewal costs more.
    // An invoice mismatch still blocks acceptance and appears in next_action.
    if (decision.action !== 'VERIFY_TERMS' && decision.action !== 'NEGOTIATE') decision.action = 'REVIEW_CHANGE';
  }
  for (const plan of currentPlans) if (plan.capture_warning) signals.add(plan.capture_warning);
  const hikes = rows.map(r => r.entry.effective_workload_delta_pct).filter((p): p is number => p != null && p > 0);
  const maxHike = hikes.length ? Math.max(...hikes) : null;
  const increases = rows.filter(r => r.priceChange > 0).length;
  const decreases = rows.filter(r => r.priceChange < 0).length;
  const removed = rows.filter(r => r.entry.status === 'REMOVED').length;
  const unconfirmed = rows.filter(r => r.entry.status === 'UNCONFIRMED').length;
  const added = rows.filter(r => !r.prior).length;
  let verdict: Output['verdict'];
  if (initial) verdict = 'BASELINE_READY';
  else if (decision.action === 'VERIFY_TERMS' || signals.has('MISSING_FROM_PAGE_CAPTURE')) verdict = 'INSUFFICIENT_EVIDENCE';
  else if ((maxHike ?? 0) >= 20 || rows.some(r => r.freeToPaid)) verdict = 'SIGNIFICANT_EFFECTIVE_HIKE';
  else if (increases || removed || rows.some(r => r.structuralChange)) verdict = 'MATERIAL_PRICE_OR_PACKAGING_SHIFT';
  else if (decreases || added || rows.some(r => r.expanded)) verdict = 'PRICE_DECREASE_OR_EXPANDED';
  else if (!rows.some(r => r.old?.annualCents != null && r.next?.annualCents != null)) verdict = 'INSUFFICIENT_EVIDENCE';
  else verdict = 'NO_MATERIAL_CHANGE';

  // Isolate price changes at fixed volume from reductions in seat quantity.
  // The contract and the published plan may both impose a binding floor.
  const review = input.seat_review;
  let seat_review: Output['seat_review'];
  if (review) {
    const current = chosen?.current;
    const minimum = Math.max(review.minimum, current?.minimum_seats ?? 0);
    const result = SeatReviewOutput.parse(evaluateSeats({ ...review, minimum }));
    const after = current && result.renewal_quantity > 0 && decision.new_annual_usd !== null
      ? quote(current, { ...benchmark, seats: result.renewal_quantity }).annualCents : null;
    const before = chosen?.next?.annualCents;
    seat_review = {
      ...result,
      renewal_annual_usd: after == null ? null : after / 100,
      annual_savings_usd: before == null || after == null ? null : (before - after) / 100,
    };
  }

  return fitResponse({
    ...(seat_review && { seat_review }),
    meta: {
      rules_version: SAAS_PRICING_DIFF_RULES_VERSION, latency_ms: params.latencyMs,
      mode: initial ? 'LIVE_BASELINE_SNAPSHOT' : currentSource === 'live_url' || baselineSource === 'live_url' ? 'LIVE_DIFF' : 'SNAPSHOT_DIFF',
      vendor_name: input.vendor_name ?? null, baseline_source: baselineSource, current_source: currentSource,
      current_final_url: params.currentFinalUrl, cache_hit: params.cacheHit,
    },
    verdict, decision,
    next_action: invoice?.status === 'MISMATCH' ? 'Reconcile each invoice variance before accepting the renewal or relying on the quoted savings.'
      : initial && !input.include_compact_snapshot
      ? 'Enable include_compact_snapshot to save the extracted plans for future checks.' : NEXT[decision.action],
    ...(invoice && { invoice_check: invoice }),
    summary: {
      baseline_plan_count: baselinePlans.length, current_plan_count: currentPlans.length,
      added_plans_count: added, removed_plans_count: removed,
      ...(unconfirmed && { unconfirmed_plan_count: unconfirmed }),
      price_increases_count: increases, price_decreases_count: decreases,
      billing_unit_shifts_count: rows.filter(r => r.unitShift).length,
      limit_cuts_count: rows.reduce((sum, row) => sum + row.limitCuts, 0),
      max_effective_hike_pct: maxHike, benchmark_seats: benchmark.seats,
      benchmark_billing_cycle: benchmark.billing_cycle, benchmark_plan_name: chosen?.entry.plan_name ?? null,
      benchmark_old_monthly_usd: chosen?.old?.monthly ?? null, benchmark_new_monthly_usd: chosen?.next?.monthly ?? null,
      benchmark_delta_usd: decision.annual_delta_usd === null ? null : round2(decision.annual_delta_usd / 12),
      benchmark_delta_pct: chosen?.entry.effective_workload_delta_pct ?? null,
    },
    detected_signals: [...signals], plan_diffs: rows.map(r => r.entry),
    ...(input.include_compact_snapshot ? { compact_current_snapshot: currentPlans } : {}),
  }, input, rows, baselinePlans, chosen?.entry);
}
