import { z } from 'zod';
import { percentCents, usd } from '../cn-us-landed-cost/money.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { readBuyerReceipt } from './buyer-receipt.js';
import { compareEmailMeters } from './email-meter.js';
import type { SaasPricingDiffInput, SaasPricingDiffOutput as Output } from './schema.js';

const key = z.string().trim().min(1).max(128);
const epoch = z.number().int().min(1).max(4_102_444_800);
const cents = z.number().int().min(-1e10).max(1e10);
const discount = z.object({
  id: key, start: epoch, end: epoch.nullable(),
  coupon: z.object({
    duration: z.enum(['once', 'forever', 'repeating']),
    percent_off: z.number().positive().max(100).multipleOf(0.01), amount_off: z.null().optional(),
  }),
});
const recurring = z.object({
  id: key, product: key, type: z.literal('recurring'), currency: z.literal('usd'),
  billing_scheme: z.literal('per_unit'), unit_amount: cents.nonnegative(), unit_amount_decimal: z.string().max(32).optional(),
  transform_quantity: z.null().optional(),
  recurring: z.object({
    interval: z.literal('month'), interval_count: z.literal(1), usage_type: z.enum(['licensed', 'metered']),
    meter: key.nullish(),
  }),
});
const line = z.object({
  type: z.enum(['invoiceitem', 'subscription']).optional(),
  invoice: key.optional(), subscription: key.nullish(), customer: key.optional(),
  id: key, amount: cents, currency: z.literal('usd'), proration: z.literal(false), quantity: z.number().int().min(0).max(1e9).nullable(),
  period: z.object({ start: epoch, end: epoch }),
  price: z.union([recurring, z.object({ type: z.literal('one_time'), currency: z.literal('usd') }), z.null()]),
  discount_amounts: z.array(z.object({ amount: cents.nonnegative(), discount: key })).max(1),
  tax_amounts: z.array(z.unknown()).max(0).optional(),
});
const invoice = z.object({
  id: key, object: z.literal('invoice'), customer: key, subscription: key, currency: z.literal('usd'),
  created: epoch, status: z.enum(['paid', 'open', 'draft']), subtotal: cents, total: cents,
  tax: z.literal(0).nullish(), discounts: z.array(discount).max(12),
  lines: z.object({ has_more: z.literal(false), data: z.array(line).min(1).max(12) }),
});
type Invoice = z.infer<typeof invoice>;
function reject(code: string, message: string): never {
  throw new DomainNotFoundError(code, message, 400);
}
function read(raw: string, side: string): Invoice {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { reject('INVALID_INVOICE_JSON', side + ': invalid JSON.'); }
  const parsed = invoice.safeParse(value);
  if (!parsed.success) reject('UNSUPPORTED_INVOICE', side + '.' + parsed.error.issues[0]!.path.join('.') +
    ': provide complete monthly USD invoice lines with expanded prices and percentage discounts, no tax or proration.');
  return parsed.data;
}

// Use the service date as the UTC billing anchor, clipped in shorter months.
function nextMonth(start: number, offset: number) {
  const date = new Date(start * 1000);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + offset, 1);
  date.setUTCDate(Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()));
  return date.getTime() / 1000;
}

// Map the receipt to the same line calculator. The local line keys below are
// scoped to this document and never reported as external identifiers.
function seatInvoice(bill: ReturnType<typeof readBuyerReceipt>, paid: boolean): Invoice {
  const { id, start, quantity, percent, term } = bill;
  const period = { start, end: bill.end ?? nextMonth(start, 1) };
  const data = invoice.safeParse({
    id, customer: bill.account, subscription: bill.subscription, object: 'invoice', currency: 'usd',
    created: bill.created, status: paid ? 'paid' : 'draft', subtotal: bill.subtotal, total: bill.total,
    discounts: !percent ? [] : [{ id, start, end: term > 1 && term !== Infinity ? nextMonth(start, term) : null,
      coupon: { duration: term === 1 ? 'once' : term === Infinity ? 'forever' : 'repeating', percent_off: percent } }],
    lines: { has_more: false, data: [{
      id: 'seats', amount: bill.lineAmount, currency: 'usd', proration: false, quantity, period,
      price: { id, product: bill.plan, currency: 'usd', type: 'recurring', billing_scheme: 'per_unit',
        unit_amount: bill.rate, recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } },
      discount_amounts: percent ? [{ discount: id, amount: bill.discount }] : [],
    }, ...bill.adjustments.map((amount, index) => ({
      type: 'invoiceitem', id: String(index), amount, currency: 'usd', quantity: 1, period,
      proration: false, price: null, discount_amounts: [],
    }))] },
  });
  if (!data.success) reject('CHECK_BILLING_TEXT', 'Check receipt line amounts, dates and discount terms.');
  return data.data;
}

function extend(doc: Invoice, side: 'baseline' | 'current') {
  const checks: NonNullable<Output['invoice_check']>['lines'] = [];
  const ids = new Set<string>(), used = new Set<string>();
  const discounts = new Map(doc.discounts.map(d => [d.id, d]));
  if (discounts.size !== doc.discounts.length) reject('DUPLICATE_DISCOUNT', side + ': repeated discount ID.');
  const products = new Map<string, { quantity: number; meter: string | null; id: string; price: number }>();
  const prices = new Set<string>();
  const months = Array<number>(12).fill(0);
  let start = 0, end = 0, subtotal = 0, net = 0, oneOff = 0, gross = 0, budget = 0;
  function check(item: string, expected: number, billed: number) {
    checks.push({ item, expected_usd: usd(expected), billed_usd: usd(billed), variance_usd: usd(billed - expected) });
  }
  for (const [i, l] of doc.lines.data.entries()) {
    const path = side + '.lines.data.' + i;
    if (ids.has(l.id)) reject('DUPLICATE_LINE', path);
    if (l.subscription != null && l.subscription !== doc.subscription || l.customer && l.customer !== doc.customer ||
        l.invoice && l.invoice !== doc.id || l.subscription === null && l.price?.type === 'recurring')
      reject('INVOICE_LINE_IDENTITY_CONFLICT', path + ': line refers to a different customer, subscription or invoice.');
    if (l.period.end < l.period.start) reject('PERIOD_MISMATCH', path + ': period end precedes its start.');
    ids.add(l.id);
    subtotal += l.amount;
    const price = l.price;
    const applied = l.discount_amounts[0];
    net += l.amount - (applied?.amount ?? 0);
    if (price?.type !== 'recurring') {
      if (applied || l.type !== 'invoiceitem' || price === null && l.quantity !== null && l.quantity !== 1)
        reject('UNSUPPORTED_ADJUSTMENT', path + ': require a separate fixed non-discounted invoice item.');
      oneOff += l.amount;
      continue;
    }
    start ||= l.period.start;
    end ||= l.period.end;
    if (start !== l.period.start || end !== l.period.end || nextMonth(start, 1) !== end)
      reject('PERIOD_MISMATCH', path + '.period: require one complete, aligned UTC billing month.');
    const meter = price.recurring.usage_type === 'metered' ? price.recurring.meter : null;
    if (l.quantity === null || !meter && price.recurring.usage_type === 'metered' ||
        price.unit_amount_decimal !== undefined && Number(price.unit_amount_decimal) !== price.unit_amount)
      reject('UNVERIFIED_PRICE_OR_QUANTITY', path + ': check meter, integer unit cents and quantity.');
    if (products.has(price.product) || prices.has(price.id)) reject('DUPLICATE_PRODUCT', path + ': require distinct prices and products.');
    prices.add(price.id);
    products.set(price.product, { quantity: l.quantity, meter: meter ?? null, id: price.id, price: price.unit_amount });
    const amount = price.unit_amount * l.quantity;
    if (amount > 1e10) reject('AMOUNT_TOO_LARGE', path);
    check('LINE_' + i, amount, l.amount);
    gross += amount;
    const d = applied && discounts.get(applied.discount);
    if (applied && !d) reject('MISSING_DISCOUNT', path + ': expand discounts on the invoice.');
    let credit = 0;
    if (d && applied) {
      used.add(d.id);
      if (d.start > start || d.end !== null && d.end <= start ||
        (d.coupon.duration === 'repeating') !== (d.end !== null))
        reject('DISCOUNT_PERIOD_CONFLICT', path + ': reconcile start, end and duration.');
      credit = percentCents(amount, d.coupon.percent_off);
      check('DISCOUNT_' + i, credit, applied.amount);
    }
    budget += amount - (d?.coupon.duration === 'once' ? 0 : credit);
    for (let m = 0; m < 12; m++) {
      const active = m === 0 || d?.coupon.duration === 'forever' ||
        (d?.end != null && nextMonth(start, m) < d.end);
      months[m]! += amount - (active ? credit : 0);
    }
  }
  if (!products.size || used.size !== discounts.size) reject('INCOMPLETE_INVOICE', side + ': missing recurring lines or discount allocation.');
  if (doc.lines.data.some(l => l.price?.type !== 'recurring' && (l.period.start < start || l.period.start >= end || l.period.end > end)))
    reject('PERIOD_MISMATCH', side + ': one-time adjustment outside the compared service month.');
  check('SUBTOTAL', subtotal, doc.subtotal);
  check('TOTAL', net, doc.total);
  return { checks, products, start, end, gross, oneOff, budget, months };
}

/** Compare a paid run-rate budget with the first twelve months of an upcoming
 * invoice. Never multiply an isolated adjustment or a first-month coupon by 12. */
export function stripeRenewal(input: SaasPricingDiffInput, rules: string): Output {
  const receipt = input.baseline?.billing_text && readBuyerReceipt(input.baseline.billing_text, 'baseline');
  const renewal = input.current.billing_text && readBuyerReceipt(input.current.billing_text, 'current');
  if (receipt && renewal && (receipt.vendor !== renewal.vendor || input.vendor_name && input.vendor_name !== receipt.vendor))
    reject('INVOICE_IDENTITY_CONFLICT', 'Verify the supplier on both receipt and notice.');
  const asOf = input.as_of_at ? Date.parse(input.as_of_at) / 1000 : Date.now() / 1000;
  if (receipt && renewal && (receipt.meter || renewal.meter)) {
    if (!receipt.meter || !renewal.meter) reject('WORKLOAD_MISMATCH', 'Match both monthly email plans.');
    if (receipt.account !== renewal.account || receipt.subscription !== renewal.subscription ||
        receipt.id === renewal.id || receipt.created >= renewal.created)
      reject('INVOICE_IDENTITY_CONFLICT', 'Check account, subscription and ordered document IDs.');
    if (renewal.created > asOf || asOf - renewal.created >= 7 * 86400)
      reject('STALE_RENEWAL', 'Use a renewal created within the preceding seven days.');
    const end = nextMonth(renewal.start, 1);
    if (receipt.end !== renewal.start || nextMonth(receipt.start, 1) !== receipt.end ||
        renewal.end != null && renewal.end !== end || end <= asOf || renewal.start > asOf + 31 * 86400)
      reject('RENEWAL_PERIOD_MISMATCH', 'Use consecutive service months with a current or upcoming renewal.');
    return compareEmailMeters(input, receipt.meter, renewal.meter);
  }
  const prior = receipt ? seatInvoice(receipt, true) : read(input.baseline!.stripe_invoice_json!, 'baseline');
  const next = renewal ? seatInvoice(renewal, false) : read(input.current.stripe_invoice_json!, 'current');
  if (prior.customer !== next.customer || prior.subscription !== next.subscription || prior.id === next.id ||
      prior.status !== 'paid' || next.status === 'paid' || prior.created >= next.created)
    reject('INVOICE_IDENTITY_CONFLICT', 'Check subscription, customer and ordered paid/renewal invoice IDs.');
  if (next.created > asOf || asOf - next.created >= 7 * 86400)
    reject('STALE_RENEWAL', 'Use a renewal created within the preceding seven days.');
  const a = extend(prior, 'baseline'), b = extend(next, 'current');
  for (const d of next.discounts) {
    const old = prior.discounts.find(p => p.id === d.id);
    if (old && (d.coupon.duration === 'once' || old.start !== d.start || old.end !== d.end ||
      old.coupon.duration !== d.coupon.duration || old.coupon.percent_off !== d.coupon.percent_off))
      reject('DISCOUNT_VERSION_CONFLICT', 'Check for a repeated single-use discount or conflicting coupon terms.');
  }
  if (a.end !== b.start || b.end <= asOf || b.start > asOf + 31 * 86400)
    reject('RENEWAL_PERIOD_MISMATCH', 'Use consecutive service months with a current or upcoming renewal.');
  if (a.products.size !== b.products.size) reject('PRODUCT_SET_CHANGED', 'Match recurring products across both invoices.');
  for (const [product, before] of a.products) {
    const after = b.products.get(product);
    if (!after || before.quantity !== after.quantity || before.meter !== after.meter)
      reject('WORKLOAD_MISMATCH', 'Match recurring product, meter and quantity before comparing.');
    if (before.id === after.id && before.price !== after.price)
      reject('PRICE_VERSION_CONFLICT', 'The same Stripe price ID has two different unit amounts.');
  }
  const baselineMismatch = a.checks.some(c => c.variance_usd);
  const checks = baselineMismatch ? a.checks : b.checks;
  const mismatch = checks.some(c => c.variance_usd);
  const old = a.budget * 12;
  const year = b.months.reduce((sum, value) => sum + value, b.oneOff);
  if (year < 0 || next.total < 0) reject('UNSUPPORTED_CREDIT_BALANCE', 'Check credit carry-forward separately.');
  const delta = year - old;
  const reason = mismatch ? 'INVOICE_MISMATCH' : 'FIRST_YEAR_VS_PRIOR_RECURRING_BUDGET';
  const decision: Output['decision'] = {
    action: mismatch ? 'VERIFY_TERMS' : delta > 0 ? 'NEGOTIATE' : delta < 0 ? 'CHECK_SAVINGS' : 'REVIEW_CHANGE',
    plan_name: renewal ? renewal.plan : 'Monthly subscription', reasons: [reason],
    old_annual_usd: mismatch ? null : usd(old), new_annual_usd: mismatch ? null : usd(year),
    annual_delta_usd: mismatch ? null : usd(delta),
    ...(!mismatch && { first_invoice_usd: usd(next.total), one_time_usd: usd(b.oneOff),
      month_12_usd: usd(b.months[11]!), year_discount_usd: usd(b.gross * 12 - year + b.oneOff),
      required_credit_usd: usd(Math.max(0, delta)) }),
  };
  const change = mismatch || !old ? null : Math.round(delta * 10000 / old) / 100;
  return {
    meta: { rules_version: rules, latency_ms: 0, mode: 'SNAPSHOT_DIFF', vendor_name: input.vendor_name ?? null,
      baseline_source: receipt ? 'text' : 'plans', current_source: renewal ? 'text' : 'plans', current_final_url: null, cache_hit: false },
    verdict: mismatch ? 'INSUFFICIENT_EVIDENCE' : delta > 0 ? 'MATERIAL_PRICE_OR_PACKAGING_SHIFT' :
      delta < 0 ? 'PRICE_DECREASE_OR_EXPANDED' : 'NO_MATERIAL_CHANGE',
    decision, next_action: mismatch ? 'Reconcile the nonzero variances at the listed invoice line indexes before renewing.'
      : 'Compare the first year including one-time items with 12 prior recurring months. Require at least required_credit_usd in additional net credit. Hold usage and prices fixed.',
    invoice_check: { side: baselineMismatch ? 'baseline' : 'current', status: mismatch ? 'MISMATCH' : 'MATCH',
      lines: mismatch ? checks.filter(c => c.variance_usd) : checks },
    summary: { baseline_plan_count: 1, current_plan_count: 1, added_plans_count: 0, removed_plans_count: 0,
      price_increases_count: Number(!mismatch && delta > 0), price_decreases_count: Number(!mismatch && delta < 0),
      billing_unit_shifts_count: 0, limit_cuts_count: 0, max_effective_hike_pct: change && change > 0 ? change : null,
      benchmark_seats: renewal ? renewal.quantity : 1, benchmark_billing_cycle: 'monthly', benchmark_plan_name: decision.plan_name,
      benchmark_old_monthly_usd: mismatch ? null : usd(a.budget), benchmark_new_monthly_usd: mismatch ? null : usd(Math.round(year / 12)),
      benchmark_delta_usd: mismatch ? null : usd(Math.round(delta / 12)), benchmark_delta_pct: change },
    detected_signals: [reason], plan_diffs: [],
  };
}
