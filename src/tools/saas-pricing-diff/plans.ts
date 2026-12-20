import { stripHtmlToText } from '../../core/text-extract.js';
import type { NormalizedSaasPlan, SaasPlanItem, SaasPricingBillingUnit } from './schema.js';
import { metric } from './workload.js';

export function normalizePlanKey(name: string): string {
  const normalized = name.normalize('NFKC').trim().toLowerCase();
  return normalized.replace(/\b(plan|tier|edition|package)\b/g, ' ').replace(/[^\p{L}\p{N}+]+/gu, ' ').trim() || normalized;
}

export function normalizeStructuredPlan(plan: SaasPlanItem): NormalizedSaasPlan {
  const custom = Boolean(plan.contact_sales_only || plan.billing_unit === 'custom_sales');
  const free = plan.monthly_price_usd === 0 && !plan.annual_price_usd && !custom;
  return {
    ...plan,
    name: plan.name.trim(),
    normalized_key: normalizePlanKey(plan.name),
    monthly_price_usd: plan.monthly_price_usd ?? null,
    annual_price_usd: plan.annual_price_usd ?? null,
    billing_unit: plan.billing_unit === 'unknown' && free ? 'free' : custom ? 'custom_sales' : plan.billing_unit,
    included_seats: plan.included_seats ?? null,
    included_usage_limit: plan.included_usage_limit ?? null,
    usage_metric_label: plan.usage_metric_label ?? null,
    contact_sales_only: custom,
  };
}

const NAME = /^(Free|Hobby|Community|Starter|Basic|Essentials?|Standard|Core|Plus|Pro\+?|Professional|Growth|Teams?|Business|Scale|Enterprise|Individual|Personal|Premium|Developer|Ultimate|Platform)(?:\s+(?:plan|tier|edition))?(?=\s*(?:$|[\$£€¥:|–—-]|US[D$]|(?:CA|AU|HK|SG|NZ|C|A)\$|contact sales|custom pricing|per\s))/i;
const FOREIGN = /\b(?:CAD|AUD|HKD|SGD|NZD|GBP|EUR|CNY|JPY|MXN|INR|BRL|TWD|USD?\s*equivalent)(?=\d|\b)|\b(?:CA|AU|HK|SG|NZ|MX|NT|C|A|S|R)\s*\$|[€£¥₹]/i;
const PRICE = /(?:\bUSD\s*\$?|(?:\bUS)?\$)\s*((?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d{1,12})?)(?!\d|[.,]\d)/gi;
const METERED = /(?:per\s+|\/\s*)(?:\d[\d,]*[kmb]?|(?:api\s+)?(?:credits?|calls?|requests?|gb|events?|rows?|tokens?))\b|usage[-\s]based|pay[-\s]as[-\s]you[-\s]go/i;
const SEAT = /(?:per\s+|\/\s*)(?:seat|user|member|editor|agent)s?\b|\d\s+(?:seat|user|member|editor|agent)\s*\//i;
const QUOTA = /\b(\d{1,13}(?:,\d{3})*(?:\.\d+)?)\s*([kmb])?\s+(events?|requests?|calls?|credits?|rows?|contacts?|runs?|pages?|queries|api\s+calls?|tokens?|[gmt]b|emails?|screenshots?)(?:\s*(?:\/|per)\s*(month|mo|year|yr|week|day|hour|hr|minute|min|second|sec|user|seat))?\b/gi;
const EXTRA = /\b(?:extra|additional|overage)\b.{0,40}(?:\$|\bUSD)|(?:\$|\bUSD).{1,25}\bper\s+(?:extra|additional)\b/i;

export const hasForeignPrice = (line: string) => FOREIGN.test(line);

function captureTier(name: string, lines: string[], foreignPage: boolean): NormalizedSaasPlan {
  const block = lines.join(' | ');
  const contact = /\b(contact\s+sales|custom\s+pricing|talk\s+to\s+sales|request\s+a\s+quote)\b/i.test(block);
  const foreign = FOREIGN.test(block) || (foreignPage && !/\b(?:USD|US\$)/i.test(block));
  const monthly = new Set<number>();
  const annual = new Set<number>();
  let ambiguous = false;
  // Anchor each price to its own interval. "$120/year" and "$10/mo billed annually"
  // both quote $10 effective, whereas "$120/mo" is not an annual offer.
  const matches = [...block.matchAll(PRICE)];
  if (!foreign && !contact) {
    for (const [i, match] of matches.entries()) {
      const price = Number(match[1]!.replace(/,/g, ''));
      if (price > 1_000_000) continue;
      const tail = block.slice(match.index! + match[0].length, matches[i + 1]?.index)
        .replace(/[|()]+/g, ' ').trim().slice(0, 100).split(/\b(?:up\s+to|includes?|with)\b|[.;]|\s\d[\d,]*\s+(?:api|event|token|gb|call|credit|rows?)/i)[0]!;
      const prefix = block.slice(0, match.index).split(/[|()]/).at(-1)!.trim();
      const monthlyRate = /(?:\/|\bper\s+)\s*(?:mo|month)\b|^monthly\b/i.test(tail);
      const yearlyTotal = /(?:\/|\bper\s+)\s*(?:yr|year)\b/i.test(tail);
      const annualRate = /\b(?:billed|paid|charged)\s+(?:annually|yearly)\b|\b(?:annual|yearly)\s+(?:plan|billing)\b/i.test(tail) ||
        /\b(?:annually|yearly)\b/i.test(tail) || /^(?:annual|annually|yearly)(?:\s+plan)?\s*:?$/i.test(prefix);
      if (/^(?:\/|per\s+)\s*(?:day|week|wk|quarter|qtr)\b|^(?:quarterly|weekly|daily|one[- ]time)\b/i.test(tail)) {
        ambiguous = true;
      } else if (yearlyTotal || (annualRate && !monthlyRate)) annual.add(price / 12);
      else if (annualRate) annual.add(price);
      else monthly.add(price);
    }
  }
  const first = (amounts: Set<number>) => amounts.size === 1 ? [...amounts][0]! : null;
  const free = !contact && !foreign && !ambiguous && !/^free trial/i.test(block) &&
    ((/^free$/i.test(name) && !matches.length && /\b(?:always free|free forever|no charge)\b/i.test(block)) ||
      (first(monthly) === 0 && (!annual.size || first(annual) === 0)));
  const month = free ? 0 : first(monthly);
  const year = free ? 0 : first(annual);
  let unit: SaasPricingBillingUnit = 'unknown';
  if (contact) unit = 'custom_sales';
  else if (free) unit = 'free';
  else if (METERED.test(block)) unit = 'tiered_hybrid'; // Bucket size and overage policy require explicit terms.
  else if (SEAT.test(block)) unit = 'per_seat';
  else if (month !== null || year !== null) unit = 'flat_workspace';
  const min = block.match(/(?:minimum(?:\s+of)?|at\s+least)\s+(\d{1,6})\s+(?:seats?|users?|members?)\b/i);
  const seat = block.match(/\b(?:up\s+to|includes?|with)\s+(\d{1,6})\s+(?:seats?|users?|members?)\b/i);
  const quotas = unit === 'tiered_hybrid' ? [] : [...block.matchAll(QUOTA)];
  const quota = quotas.find(q => /^(?:month|mo)$/i.test(q[4] ?? '')) ?? quotas.find(q => !q[4]);
  const multiplier = quota?.[2]?.toLowerCase();
  const included = quota ?
    Number(quota[1]!.replace(/,/g, '')) * (multiplier === 'b' ? 1e9 : multiplier === 'm' ? 1e6 : multiplier === 'k' ? 1e3 : 1) : null;
  return normalizeStructuredPlan({
    name, monthly_price_usd: month, annual_price_usd: year, billing_unit: unit,
    included_seats: seat ? Number(seat[1]) : null,
    ...(unit === 'per_seat' && min && Number(min[1]) > 0 && { minimum_seats: Number(min[1]) }),
    included_usage_limit: included !== null && included <= 1e12 ? included : null,
    usage_metric_label: quota?.[3]?.toLowerCase() ?? null,
    contact_sales_only: contact,
    ...(foreign ? { capture_warning: 'NON_USD_PRICE' as const }
      : ambiguous || monthly.size > 1 || annual.size > 1 ? { capture_warning: 'AMBIGUOUS_PRICE' as const } : {}),
  });
}

// Preserve an observed quote for future comparisons without turning it into a
// charge. The label must agree with the plan's allowance, never an extra seat.
function observedOverage(lines: string[], label: string): SaasPlanItem['overage_quote'] {
  let result: SaasPlanItem['overage_quote'];
  for (const line of lines) {
    if (FOREIGN.test(line)) return;
    const price = [...line.matchAll(PRICE)][0]!;
    const usd = Number(price[1]!.replace(/,/g, ''));
    const prefix = line.slice(0, price.index).trim();
    const suffix = line.slice(price.index! + price[0].length).trim();
    const single = !prefix && suffix.match(/^per\s+(?:extra|additional)(?:\s+([a-z ]+))?\.?$/i);
    const block = prefix.match(/^(?:extra|additional)\s+([a-z ]+?)\s*(?:@|:)?$/i);
    const amount = suffix.match(/^(?:\/|per)\s*((?:\d{1,3}(?:,\d{3})+|\d{1,13}))\.?$/i);
    if (!single && (!block || !amount)) return;
    const unitLabel = single ? single[1] : block![1];
    if (unitLabel && metric(unitLabel) !== metric(label)) return;
    const units = single ? 1 : Number(amount![1]!.replace(/,/g, ''));
    if (!(usd > 0 && usd <= 1e6 && units > 0 && units <= 1e12)) return;
    if (result && (result.usd !== usd || result.units !== units)) return;
    result = { usd, units };
  }
  return result;
}

export function extractPlansFromPageText(rawText: string, isHtml: boolean): NormalizedSaasPlan[] {
  const text = isHtml ? stripHtmlToText(rawText, { stripChrome: true, maxChars: 60_000 }) : rawText.slice(0, 60_000);
  const sections: Array<{ name: string; lines: string[] }> = [];
  let recording = false;
  for (const line of text.split(/\r?\n/).map(l => l.trim())) {
    if (!line || line.length > 500) continue;
    const heading = line.match(NAME);
    if (heading) {
      if (sections.length === 60) break;
      sections.push({ name: heading[1]!, lines: [line] });
      recording = true;
      continue;
    }
    const current = sections.at(-1);
    if (/^(?:buy now|start free trial|try for free)\b/i.test(line)) recording = false;
    if (current && recording && current.lines.length < 18) current.lines.push(line);
  }
  const foreignPage = text.split(/\r?\n/).some(l => /\b(?:prices?|currency|rates?)\b/i.test(l) && FOREIGN.test(l));
  // A comparison table often repeats every card. Merge only compatible observations.
  // Conflicting duplicates require the caller to select an explicit quote.
  const plans = new Map<string, NormalizedSaasPlan>();
  const extraLines = new Map<string, string[]>();
  for (const section of sections) {
    const extras: string[] = [];
    const baseLines = section.lines.filter(line => {
      if (!EXTRA.test(line) || [...line.matchAll(PRICE)].length !== 1) return true;
      extras.push(line);
      return false;
    });
    const plan = captureTier(section.name, baseLines, foreignPage);
    if (!plan.capture_warning && !plan.contact_sales_only && plan.monthly_price_usd === null && plan.annual_price_usd === null) continue;
    if (extras.length) extraLines.set(plan.normalized_key, [...(extraLines.get(plan.normalized_key) ?? []), ...extras]);
    const prior = plans.get(plan.normalized_key);
    if (!prior) {
      if (plans.size < 20) plans.set(plan.normalized_key, plan);
      continue;
    }
    if (prior.billing_unit !== plan.billing_unit ||
        ['monthly_price_usd', 'annual_price_usd', 'included_usage_limit', 'included_seats', 'minimum_seats', 'usage_metric_label']
          .some(key => {
            const a = prior[key as keyof NormalizedSaasPlan], b = plan[key as keyof NormalizedSaasPlan];
            return a != null && b != null && a !== b;
          })) {
      prior.capture_warning = 'AMBIGUOUS_PRICE';
      prior.monthly_price_usd = null;
      prior.annual_price_usd = null;
      continue;
    }
    if (prior.capture_warning || plan.capture_warning) {
      prior.capture_warning ??= plan.capture_warning;
      continue;
    }
    prior.monthly_price_usd ??= plan.monthly_price_usd;
    prior.annual_price_usd ??= plan.annual_price_usd;
    prior.included_usage_limit ??= plan.included_usage_limit;
    prior.included_seats ??= plan.included_seats;
    prior.minimum_seats ??= plan.minimum_seats;
    prior.usage_metric_label ??= plan.usage_metric_label;
  }
  for (const [key, lines] of extraLines) {
    const plan = plans.get(key);
    if (plan?.usage_metric_label && !plan.capture_warning && !plan.contact_sales_only && plan.included_usage_limit != null) {
      const observed = observedOverage(lines, plan.usage_metric_label);
      if (observed) plan.overage_quote = observed;
    }
  }
  return [...plans.values()];
}
