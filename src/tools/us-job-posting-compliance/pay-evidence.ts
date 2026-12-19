import type { NormalizedPay, PayBasis, PayPeriod, PublishedVariantInput, UsJobPostingComplianceInput } from './schema.js';

export type Posting = UsJobPostingComplianceInput['source_job'] | PublishedVariantInput;
export type PayEvidence =
  | { kind: 'observed'; pay: NormalizedPay }
  | { kind: 'absent' }
  | { kind: 'review'; field: string; code: string; message: string };

const review = (field: string, code: string, message: string): PayEvidence => ({ kind: 'review', field, code, message });
const missing = (field: string) => review(field, 'PAY_NOT_OBSERVED', 'Check the rendered job. An empty feed does not establish missing pay.');
const ambiguous = (field: string) => review(field, 'PAY_AMBIGUOUS', 'Select one location and one base-pay tier, with currency and period.');
const conflict = (field: string) => review(field, 'PAY_EVIDENCE_CONFLICT', 'Resolve conflicting pay fields before publishing.');
const ote = /\b(?:ote|on[ -]target earnings|total compensation|total cash)\b/i;
const nonBase = /\b(?:bonus(?:es)?|equity|stock|commissions?|incentives?)\b/i;
const base = /\bbase\s*(?:pay|wage|salary|compensation)?\b/i;
const periodToken = /(?:\/\s*|\b(?:per|a|an)\s+)?\b(annual(?:ly)?|years?|yearly|yr|hour(?:ly)?|hrs?|months?|monthly|mo)\b/gi;
const cashToken = /^(USD|US\$|CAD|CA\$|EUR|GBP|\$|€|£)?\s*((?:\d{1,3}(?:,\d{3}){1,2}|\d{1,8})(?:\.\d{1,2})?)\s*([kK])?\s*(USD|CAD|EUR|GBP)?$/i;

function currencyCode(token: string): string {
  const symbol = token.toUpperCase();
  if (symbol === '$' || symbol === 'US$') return 'USD';
  if (symbol === 'CA$') return 'CAD';
  if (symbol === '€') return 'EUR';
  if (symbol === '£') return 'GBP';
  return symbol;
}

function parseCash(value: string) {
  const match = cashToken.exec(value.trim());
  if (!match) return null;
  const [, prefix, digits, k, suffix] = match;
  if (prefix && suffix && currencyCode(prefix) !== currencyCode(suffix)) return null;
  // Parse in cents. Converting to Number before applying the "k" multiplier can introduce phantom drift.
  const [whole, decimal = ''] = digits!.replace(/,/g, '').split('.');
  const amount = (Number(whole) * 100 + Number(decimal.padEnd(2, '0'))) * (k ? 1000 : 1) / 100;
  if (amount > 10_000_000) return null;
  return { amount, currency: currencyCode(prefix || suffix || ''), k: !!k };
}

function observed(post: Posting, p: NormalizedPay): PayEvidence {
  if (p.pay_min == null && p.pay_max == null) return missing(p.from);
  if (p.pay_min != null && p.pay_max != null &&
    (p.pay_min > p.pay_max || (post.is_fixed_pay && p.pay_min !== p.pay_max))) return conflict(p.from);
  if (post.is_fixed_pay) {
    p.pay_min ??= p.pay_max;
    p.pay_max ??= p.pay_min;
  }
  if ((post.currency && post.currency !== p.currency)
    || (post.pay_period && post.pay_period !== p.pay_period)
    || (post.pay_basis && post.pay_basis !== p.pay_basis)) return conflict(p.from);
  return { kind: 'observed', pay: p };
}

/** A bounded fragment, never a whole job advert. Unrecognized prose cannot evidence an omission. */
function fragment(post: Posting, text: string, fallback: NormalizedPay): PayEvidence {
  const field = 'pay_text';
  const periods = new Set<PayPeriod>();
  let value = text.normalize('NFKC').replace(/[–—−]/g, '-')
    .replace(periodToken, (_match, unit: string) => {
      periods.add(/^h/i.test(unit) ? 'hourly' : /^m/i.test(unit) ? 'monthly' : 'annual');
      return ' ';
    }).trim();
  if (periods.size > 1 || (ote.test(value) && base.test(value)) || nonBase.test(value)) return ambiguous(field);
  const pay_basis = ote.test(value) ? 'ote_combined' : base.test(value) ? 'base_only' : fallback.pay_basis;
  const fixed = /\bfixed(?: rate)?\b/i.test(value) || post.is_fixed_pay;
  value = value.replace(ote, '').replace(base, '').replace(/\b(?:salary|wage|pay|range|fixed(?: rate)?)\b/gi, '')
    .replace(/^\s*[:=]\s*/, '').trim();
  const upperOnly = /^(?:up to|at most|maximum|max)\s+/i.test(value);
  const lowerOnly = /^(?:from|starting at|at least|minimum|min)\s+/i.test(value) || /\+$/.test(value);
  if ((upperOnly && lowerOnly) || (fixed && (upperOnly || lowerOnly))) return conflict(field);
  const parts = value.replace(/^(?:up to|at most|maximum|max|from|starting at|at least|minimum|min)\s+/i, '')
    .replace(/\+$/, '').split(/-|\bto\b/i);
  if (parts.length > 2 || (parts.length === 2 && (upperOnly || lowerOnly))) return ambiguous(field);
  const first = parseCash(parts[0]!);
  const last = parts.length === 2 ? parseCash(parts[1]!) : null;
  if (!first || (parts.length === 2 && !last)) return ambiguous(field);
  if (last && first.currency && last.currency && first.currency !== last.currency) return conflict(field);
  // No guessing that "$120-150k" means "$120k-150k", or that a single unlabeled number is fixed.
  if ((last && first.k !== last.k) || (!last && !upperOnly && !lowerOnly && !fixed)) return ambiguous(field);
  const explicitCurrency = first.currency || last?.currency || post.currency;
  const period = periods.values().next().value ?? post.pay_period ?? fallback.pay_period;
  if (!explicitCurrency && !periods.size && !post.pay_period) return ambiguous(field);
  return observed(post, {
    from: field, currency: explicitCurrency || fallback.currency, pay_period: period, pay_basis,
    pay_min: upperOnly ? null : first.amount, pay_max: upperOnly || fixed && !last ? first.amount : last?.amount ?? null,
  });
}

function greenhouse(post: Posting, fallback: NormalizedPay): PayEvidence {
  const field = 'pay_input_ranges';
  const ranges = post.pay_input_ranges!;
  const salary = ranges.filter(r => !ote.test(r.title ?? '') && !nonBase.test(r.title ?? ''));
  const target = ranges.filter(r => ote.test(r.title ?? ''));
  const selected = salary.length === 1 ? salary[0] : ranges.length === 1 ? target[0] : undefined;
  if (!selected || (ote.test(selected.title ?? '') && base.test(selected.title ?? ''))) return ambiguous(field);
  const period = selected.title?.match(/\b(hourly|annual|yearly|monthly)\b/i)?.[1]?.toLowerCase();
  return observed(post, {
    from: field, currency: selected.currency_type,
    pay_min: selected.min_cents == null ? null : selected.min_cents / 100,
    pay_max: selected.max_cents == null ? null : selected.max_cents / 100,
    pay_period: period === 'hourly' || period === 'monthly' ? period : period ? 'annual' : fallback.pay_period,
    pay_basis: ote.test(selected.title ?? '') ? 'ote_combined' : base.test(selected.title ?? '') ? 'base_only' : fallback.pay_basis,
  });
}

function ashby(post: Posting): PayEvidence {
  const field = 'ashby_components';
  const salaries = post.ashby_components!.filter(c => c.compensationType === 'Salary');
  const salary = salaries[0];
  if (salaries.length !== 1 || !salary?.currencyCode) return ambiguous(field);
  const interval = salary.interval?.toUpperCase();
  const period = interval === '1 YEAR' ? 'annual' : interval === '1 HOUR' ? 'hourly' : interval === '1 MONTH' ? 'monthly' : null;
  if (!period) return ambiguous(field);
  return observed(post, {
    from: field, currency: salary.currencyCode, pay_period: period, pay_basis: 'base_only',
    pay_min: salary.minValue ?? null, pay_max: salary.maxValue ?? null,
  });
}

export function readPay(post: Posting, source?: NormalizedPay): PayEvidence {
  const numeric: NormalizedPay = {
    from: 'numeric', pay_min: post.pay_min ?? null, pay_max: post.pay_max ?? null,
    currency: post.currency ?? source?.currency ?? 'USD',
    pay_period: post.pay_period ?? source?.pay_period ?? 'annual',
    pay_basis: post.pay_basis ?? source?.pay_basis ?? 'base_only',
  };
  const inputs: PayEvidence[] = [];
  if (post.pay_text) inputs.push(fragment(post, post.pay_text, numeric));
  if (post.pay_input_ranges?.length) inputs.push(greenhouse(post, numeric));
  if (post.ashby_components?.length) inputs.push(ashby(post));
  if (post.pay_min != null || post.pay_max != null) inputs.push(observed(post, numeric));
  const explicitAbsence = post.pay_min === null && post.pay_max === null;
  const first = inputs[0];
  if (!first) {
    if (explicitAbsence || post.has_pay_link || post.pay_basis === 'commission_only') return { kind: 'absent' };
    if (post.pay_input_ranges) return missing('pay_input_ranges');
    if (post.ashby_components) return missing('ashby_components');
    if ('channel' in post) return missing('pay_min');
    return { kind: 'absent' };
  }
  if (first.kind !== 'observed') return first;
  if (explicitAbsence) return conflict(first.pay.from);
  for (const entry of inputs.slice(1)) {
    if (entry.kind !== 'observed') return entry;
    const { pay: a } = first, { pay: b } = entry;
    if (a.pay_min !== b.pay_min || a.pay_max !== b.pay_max || a.pay_period !== b.pay_period
      || a.pay_basis !== b.pay_basis || a.currency !== b.currency) return conflict(b.from);
  }
  return first;
}
