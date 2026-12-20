import { amountCents, usd } from '../cn-us-landed-cost/money.js';
import { ceil, decimal, diff, divide, roundMinor, times } from '../unit-price-normalize/decimal.js';
import type { NormalizedSaasPlan as Plan, SaasPricingDiffInput, SaasPricingDiffOutput } from './schema.js';

export type Benchmark = NonNullable<SaasPricingDiffInput['workload_benchmark']>;
type Decision = SaasPricingDiffOutput['decision'];

export function metric(label?: string | null): string {
  // Strip plurals only for known count nouns. "ms" and "m" are different units.
  return (label ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/\s*(?:\/|\bper )\s*(?:mo|month)$/, '').replace(/\bqueries$/, 'query')
    .replace(/\b(call|request|event|token|credit|email|message|screenshot|page|row|contact|run|minute|second|hour|user|seat|image|record|unit)s$/, '$1');
}

interface Bill {
  monthly: number | null;
  annualCents: number | null;
  reason?: string;
  chargedSeats?: number;
  billedBlocks?: number;
  surchargeCents?: number;
  receipt?: number[];
}

function unavailable(reason: string): Bill {
  return { monthly: null, annualCents: null, reason };
}

// Preserve both decimal endpoints through the subtraction. For example, a
// 0.1 → 0.3 band at $0.075 is exactly 1.5 cents, not 1.4999999999999998.
function meteredLine(price: number, from: number, through: number, blockSize = 1, whole = false) {
  const quantity = divide(diff(decimal(through), decimal(from)), decimal(blockSize));
  const blocks = whole ? Number(ceil(quantity)) : undefined;
  const cents = roundMinor(times(decimal(price), blocks === undefined ? quantity : decimal(blocks)), 100);
  return { cents, blocks };
}

/** Annual commitments round the year once. Metered extras are invoiced each month. */
export function quote(plan: Plan, benchmark: Benchmark): Bill {
  const { seats, monthly_usage: usage, billing_cycle: cycle } = benchmark;
  const model = plan.billing_unit;
  if (plan.capture_warning) return unavailable(plan.capture_warning);
  if (plan.contact_sales_only || model === 'custom_sales') return unavailable('CONTACT_SALES');
  if (model === 'unknown') return unavailable('UNKNOWN_BILLING_UNIT');
  if (model === 'tiered_hybrid' && (plan.included_usage_limit === null || (plan.usage_overage_per_unit_usd === undefined && !plan.usage_tiers && !plan.overage_billing))) {
    return unavailable('NEED_TIER_SCHEDULE');
  }
  const rate = model === 'free' ? 0 : cycle === 'annual' ? plan.annual_price_usd : plan.monthly_price_usd;
  if (rate === null) return unavailable(cycle === 'annual' ? 'MISSING_ANNUAL_RATE' : 'MISSING_MONTHLY_RATE');
  const metered = model === 'per_usage_unit';
  if (metered && usage === undefined) return unavailable('MISSING_MONTHLY_USAGE');
  let surchargeCents = 0;
  if (model !== 'per_seat' && plan.included_seats !== null && seats > plan.included_seats) {
    if (plan.extra_seat_monthly_usd === undefined) return unavailable('SEAT_ALLOWANCE_EXCEEDED');
    surchargeCents = amountCents(plan.extra_seat_monthly_usd, seats - plan.included_seats);
    if (plan.extra_seat_monthly_usd > 0 && !surchargeCents) return unavailable('SUBCENT_CHARGE');
  }
  const extraSeats = surchargeCents;
  const usageCharges: number[] = [];
  let billedBlocks = usage !== undefined && plan.overage_billing === 'per_block' ? 0 : undefined;
  if (usage !== undefined && usage > 0) {
    if (!metered && plan.included_usage_limit === null) return unavailable('MISSING_USAGE_ALLOWANCE');
    if (!metric(plan.usage_metric_label) || !metric(benchmark.usage_metric_label)) return unavailable('MISSING_USAGE_METRIC');
    if (metric(plan.usage_metric_label) !== metric(benchmark.usage_metric_label)) return unavailable('USAGE_METRIC_MISMATCH');
    if (!metered && usage > plan.included_usage_limit!) {
      if (plan.usage_tiers) {
        let from = plan.included_usage_limit!;
        for (const tier of plan.usage_tiers) {
          const through = Math.min(usage, tier.through ?? usage);
          const { cents } = meteredLine(tier.unit_usd, from, through);
          if (tier.unit_usd > 0 && !cents) return unavailable('SUBCENT_CHARGE');
          usageCharges.push(cents);
          from = through;
          if (from >= usage) break;
        }
        if (from < usage) return unavailable('USAGE_OUTSIDE_TIER_SCHEDULE');
      } else {
        const confirmed = plan.overage_billing && plan.overage_quote;
        const price = confirmed?.usd ?? plan.usage_overage_per_unit_usd;
        if (price === undefined) {
          return unavailable(plan.overage_quote ? 'CONFIRM_OVERAGE_TERMS' : 'USAGE_ALLOWANCE_EXCEEDED');
        }
        const line = meteredLine(price, plan.included_usage_limit!, usage, confirmed?.units, plan.overage_billing === 'per_block');
        if (price > 0 && !line.cents) return unavailable('SUBCENT_CHARGE');
        usageCharges.push(line.cents);
        billedBlocks = line.blocks;
      }
      surchargeCents += usageCharges.reduce((sum, cents) => sum + cents, 0);
    }
  }
  const chargedSeats = model === 'per_seat' ? Math.max(seats, plan.minimum_seats ?? 1) : undefined;
  const allowance = plan.included_usage_limit ?? 0;
  const baseAnnual = metered
    ? meteredLine(rate, Math.min(usage!, allowance), usage!).cents * 12
    : cycle === 'annual' ? amountCents(rate, (chargedSeats ?? 1) * 12) : amountCents(rate, chargedSeats) * 12;
  const annualCents = baseAnnual + surchargeCents * 12;
  if (!Number.isSafeInteger(annualCents) || Math.round(annualCents / 100 * 100) !== annualCents) return unavailable('AMOUNT_OUT_OF_RANGE');
  // A positive sub-cent quote rounded down to zero cannot establish a free tier.
  if (rate > 0 && (!metered || usage! > allowance) && baseAnnual === 0) return unavailable('SUBCENT_CHARGE');
  const receipt = cycle === 'monthly' ? metered ? [0, extraSeats, baseAnnual / 12] : [baseAnnual / 12, extraSeats, ...usageCharges] : undefined;
  return { monthly: usd(Math.round(annualCents / 12)), annualCents, chargedSeats, billedBlocks, surchargeCents, receipt };
}

// Rates are nonnegative and the current workload is already over budget.
// At most 40 probes for 10^12 units, on the chosen plan only.
function affordableUsage(plan: Plan, benchmark: Benchmark, budget: number): number | undefined {
  if (!benchmark.monthly_usage) return;
  const annualAt = (monthly_usage: number) => quote(plan, { ...benchmark, monthly_usage }).annualCents;
  const base = annualAt(0);
  if (base === null || base > budget) return;
  let low = 0, high = Math.floor(benchmark.monthly_usage);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const cost = annualAt(middle);
    if (cost === null) return;
    if (cost <= budget) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function reconcile(invoice: NonNullable<Benchmark['invoice']>, bill?: Bill): NonNullable<SaasPricingDiffOutput['invoice_check']> {
  const { side } = invoice;
  if (!bill?.receipt) return { side, status: 'UNVERIFIED', lines: [] };
  const expected = bill.receipt;
  const billed = [invoice.base_usd, invoice.extra_seats_usd, ...invoice.usage_usd];
  const lines = Array.from({ length: Math.max(expected.length, billed.length) }, (_, i) => {
    const cents = expected[i] ?? 0;
    const actual = billed[i] ?? 0;
    return { item: i === 0 ? 'BASE' : i === 1 ? 'EXTRA_SEATS' : 'USAGE_' + (i - 1),
      expected_usd: usd(cents), billed_usd: actual, variance_usd: usd(amountCents(actual) - cents) };
  });
  return { side, status: lines.some(line => line.variance_usd) ? 'MISMATCH' : 'MATCH', lines };
}

export function renewal(
  benchmark: Benchmark, prior: Plan | undefined, current: Plan | undefined, old: Bill | undefined,
  next: Bill | undefined, flags: string[], blocker?: string,
): Decision {
  const oldCents = old?.annualCents ?? null;
  const newCents = next?.annualCents ?? null;
  const reasons = [blocker, old?.reason, next?.reason].filter((r): r is string => Boolean(r));
  const result: Decision = {
    action: blocker === 'SELECT_PLAN' ? 'SELECT_PLAN' : 'VERIFY_TERMS',
    plan_name: current?.name ?? prior?.name ?? benchmark.target_plan_name ?? null,
    plan_id: current?.plan_id ?? prior?.plan_id ?? benchmark.target_plan_id,
    cost_scope: benchmark.monthly_usage === undefined ? 'SUBSCRIPTION_ONLY' : 'SUBSCRIPTION_AND_USAGE',
    reasons: [...new Set(reasons.length ? reasons : flags)],
    old_annual_usd: oldCents === null ? null : usd(oldCents),
    new_annual_usd: newCents === null ? null : usd(newCents),
    annual_delta_usd: null,
    ...(benchmark.monthly_usage !== undefined && { monthly_usage: benchmark.monthly_usage }),
    ...(benchmark.usage_metric_label && { usage_metric_label: benchmark.usage_metric_label }),
    ...(next?.chargedSeats && { billed_seats: next.chargedSeats }),
    ...(old?.billedBlocks !== undefined && { old_billed_blocks: old.billedBlocks }),
    ...(next?.billedBlocks !== undefined && { new_billed_blocks: next.billedBlocks }),
    ...(old?.surchargeCents && { old_monthly_surcharges_usd: usd(old.surchargeCents) }),
    ...(next?.surchargeCents && { new_monthly_surcharges_usd: usd(next.surchargeCents) }),
  };
  if (blocker || !prior || !current || oldCents === null || newCents === null) return result;
  const delta = newCents - oldCents;
  result.annual_delta_usd = usd(delta);
  result.action = delta > 0 ? 'NEGOTIATE' : delta < 0 ? 'CHECK_SAVINGS' : flags.length ? 'REVIEW_CHANGE' : 'NO_CHANGE';
  if (delta > 0) {
    result.required_discount_pct = Number((BigInt(delta) * 10_000n + BigInt(newCents) - 1n) / BigInt(newCents)) / 100;
    const cap = affordableUsage(current, benchmark, oldCents);
    if (cap !== undefined) result.break_even_monthly_usage = cap;
  }
  if (prior.billing_unit === 'flat_workspace' && current.billing_unit === 'per_seat' && newCents > 0) {
    const rate = benchmark.billing_cycle === 'annual' ? current.annual_price_usd : current.monthly_price_usd;
    if (rate) {
      const budget = oldCents - (next?.surchargeCents ?? 0) * 12;
      const annual = benchmark.billing_cycle === 'annual';
      const fits = (count: number) => annual ? amountCents(rate, count * 12) <= budget : amountCents(rate, count) * 12 <= budget;
      // A sub-cent rate can round across the budget at the boundary. Check the actual extended invoice.
      let low = 0;
      let high = 1_000_001;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (fits(middle)) low = middle;
        else high = middle - 1;
      }
      if (low < 1_000_001) result.break_even_seats = low < (current.minimum_seats ?? 1) ? 0 : low;
    }
  }
  return result;
}
