import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { usd } from '../cn-us-landed-cost/money.js';
import { diffSaasPricing } from './engine.js';
import { hasForeignPrice, normalizePlanKey, normalizeStructuredPlan } from './plans.js';
import type { NormalizedSaasPlan, SaasPricingDiffInput as Input, SaasPricingDiffOutput as Output } from './schema.js';
import { metric, quote, type Benchmark } from './workload.js';

type Method = NonNullable<NormalizedSaasPlan['overage_billing']>;
type Meter = {
  plan: NormalizedSaasPlan;
  usage?: number;
  charge?: number;
  extension?: { quantity: number; blocks: boolean };
  totals?: { subtotal: number; total: number };
  consumed: Set<number>;
};
type Side = 'baseline' | 'current';
type Check = NonNullable<Output['invoice_check']>;
const count = '(\\d{1,3}(?:,\\d{3}){1,4}|\\d{1,13})';
const allowance = new RegExp('^(?:(?:includes?|included|monthly allowance|included usage|included emails)[: ]+)?' +
  count + ' emails?(?: ?(?:/|per ) ?(?:month|mo)| included(?: per month)?)?$', 'i');
const usage = new RegExp('^(?:(?:actual |total |monthly |actual monthly )?usage|emails? (?:sent|used)(?: this month)?|used)' +
  '[: ]+' + count + '(?: emails?)?(?: this month)?$|^' + count + ' emails? (?:sent|used)(?: this month)?$', 'i');
const zhLimit = new RegExp('^(?:每月(?:包含|含|含有|额度)|月额度|包含|含|套餐含)[: ]*' + count + ' *封(?:邮件)?$');
const zhUsage = new RegExp('^(?:实际用量|月用量|本月用量|已发送|实际发送|本月发送)[: ]*' + count + ' *封(?:邮件)?$');
const price = '(\\d{1,7}(?:\\.\\d{1,6})?)';
const unitPrice = new RegExp('^\\$' + price + ' *(?:/|per |for each )' +
  ' *(?:(started|commenced|begun) )?(?:block of )?' + count + '(?: (?:additional |extra )?emails?)?$', 'i');
const zhUnit = new RegExp('^每(开始|起算)? *(一?千|' + count + ') *封(?:邮件)? *(?:收取|收费)? *\\$' + price + '$');
const extended = new RegExp('^' + count + ' (emails?|started blocks?) [x×@] (\\$.+?) = \\$(\\d{1,9}(?:\\.\\d{1,2})?)$', 'i');
const prorate = /(?:^|[ ,;:(])(?:(?:partial blocks? (?:are |is )?)?(?:billed |charged )?(?:pro[- ]?rated|pro rata|proportionally)(?: for partial blocks?)?|按比例(?:计费|收费|收取)?)\)?$/i;
const whole = /(?:^|[ ,;:(])(?:or (?:any )?(?:part|fraction) thereof|(?:billed |charged )?per started block|(?:each |every )?started block (?:is )?(?:billed|charged) in full|partial blocks? (?:are |is )?(?:rounded up|billed in full)|rounded up to (?:a |the next )?whole block|按整千封计费|不足一千封按一千封计费)\)?$/i;
const num = (text: string) => Number(text.replaceAll(',', ''));

function reject(code: string, why: string): never {
  throw new DomainNotFoundError(code, why, 400);
}

// Do not promote a generic public "$2 / 1,000" observation into a contract.
// Only a bounded, single-plan excerpt can identify the scope of a rule.
export function hasEmailMeter(text: string) {
  return /(?:\bemails?\b|封)/i.test(text) &&
    /(?:\boverage\b|\bextra emails?\b|\b(?:actual|monthly) usage\b|\bemails? (?:sent|used)\b|千封|实际用量|月用量|超额)/i.test(text);
}

export function readEmailMeter(rows: string[], side: Side, receipt: boolean): Meter {
  const fail = (why: string): never => reject(receipt ? 'CHECK_BILLING_TEXT' : 'CHECK_METERED_TERMS', side + ' ' + why);
  if (rows.length > 64) fail('Use at most 64 lines for one monthly email plan.');
  let name = '', base: number | undefined, included: number | undefined, used: number | undefined;
  let rate: NormalizedSaasPlan['overage_quote'], method: Method | undefined, charge: number | undefined;
  let extension: Meter['extension'];
  const consumed = new Set<number>();
  const seen = new Set<string>();
  for (const [i, source] of rows.entries()) {
    if (source.length > 240 || hasForeignPrice(source.normalize('NFKC'))) fail('Use short USD-only lines.');
    const row = source.normalize('NFKC').trim().replace(/\s+/g, ' ').replace(/[–—]/g, '-')
      .replace(/\bUSD +\$?/gi, '$').replace(/\bUS\$/gi, '$').replace(/(\$\d+(?:\.\d+)?) USD\b/gi, '$1')
      .replace(/[.。]$/, '');
    const mark = (field: string) => {
      if (seen.has(field)) fail('Repeated or conflicting ' + field + ' at line ' + (i + 1) + '.');
      seen.add(field);
      consumed.add(i);
    };
    const planName = /^(?:plan|subscription plan)[: ]+([\p{L}\p{N} ._+-]{1,80})$/iu.exec(row);
    if (planName || !receipt && i === 0 && /^[\p{L}\p{N} ._+-]{1,80}$/u.test(row)) {
      mark('plan'); name = planName?.[1] ?? row; continue;
    }
    const combined = /^(.+?)(?:,|;| -)? (includes? .+)$/i.exec(row);
    const monthly = /^(?:([a-z0-9][\w .+-]{0,79}?) (?:- )?)?\$(\d{1,7}(?:\.\d{1,2})?) *(?:\/|per ) *(?:mo|month)$/i.exec(combined?.[1] ?? row)
      ?? /^(.{1,80}?) (?:\(monthly\)|monthly|每月|月费)[: ]*\$(\d{1,7}(?:\.\d{1,2})?)$/i.exec(row)
      ?? /^(?:monthly fee|monthly base(?: fee)?|base fee|月费)[: ]+()\$(\d{1,7}(?:\.\d{1,2})?)(?: *(?:\/|per ) *(?:mo|month))?$/i.exec(row);
    if (monthly) {
      if (monthly[1]) { mark('plan'); name = monthly[1]; }
      if (combined) {
        const quota = allowance.exec(combined[2]!);
        if (!quota) return fail('Check the included email allowance.');
        mark('allowance'); included = num(quota[1]!);
      }
      mark('monthly price'); base = Number(monthly[2]); continue;
    }
    const limit = allowance.exec(row) ?? zhLimit.exec(row);
    if (limit) { mark('allowance'); included = num(limit[1]!); continue; }
    const actual = usage.exec(row) ?? zhUsage.exec(row);
    if (actual) { mark('monthly usage'); used = num(actual[1] ?? actual[2]!); continue; }
    const billed = /^(?:overage charge|usage charge|overage amount|overage total|overage fee|超额费用|超额费)[: ]+\$(\d{1,9}(?:\.\d{1,2})?)$/i.exec(row);
    if (receipt && billed) { mark('usage charge'); charge = Math.round(Number(billed[1]) * 100); continue; }
    if (/^(?:currency: *)?USD$/i.test(source)) { consumed.add(i); continue; }

    let term = row.replace(/^(?:extra emails?|additional emails?|overage(?: rate| pricing)?|超额(?:单价|费率|部分)?)[ @:]+/i, '');
    const line = receipt && extended.exec(term);
    if (line) {
      mark('usage charge');
      charge = Math.round(Number(line[4]) * 100);
      extension = { quantity: num(line[1]!), blocks: /^started/i.test(line[2]!) };
      if (extension.blocks) { mark('partial block rule'); method = 'per_block'; }
      term = line[3]!;
    }
    const policy = prorate.exec(term) ?? whole.exec(term);
    if (policy) {
      mark('partial block rule');
      method = prorate.test(term) ? 'prorated' : 'per_block';
      term = term.slice(0, policy.index).trim().replace(/[,;:]$/, '').trim();
      if (!term) continue;
    }
    const en = unitPrice.exec(term);
    const zh = zhUnit.exec(term);
    if (en || zh) {
      mark('overage quote');
      if (en?.[2] || zh?.[1]) { mark('partial block rule'); method = 'per_block'; }
      const units = en ? num(en[3]!) : zh![3] ? num(zh![3]) : 1000;
      const amount = Number(en?.[1] ?? zh![4]);
      if (!units || units > 1e12 || !amount || amount > 1e6) fail('Check rate and block size.');
      rate = { units, usd: amount };
      continue;
    }
    if (!receipt || policy || line) fail('Unsupported rate or condition at line ' + (i + 1) + '.');
  }
  if (!name || name.length > 80 || base == null || base > 1e6 || included == null || included > 1e12 ||
    used != null && used > 1e12 || !rate) return fail('Give a monthly USD base price, email allowance and one overage quote.');
  const plan = normalizeStructuredPlan({ name, monthly_price_usd: base, billing_unit: 'flat_workspace',
    usage_metric_label: 'emails', included_usage_limit: included, overage_quote: rate, overage_billing: method });
  return { plan, usage: used, charge, extension, consumed };
}

function invoiceCheck(side: Side, meter: Meter, benchmark: Benchmark): Check | undefined {
  if (!meter.totals) return;
  const bill = quote(meter.plan, benchmark);
  if (!bill.receipt || !meter.plan.overage_billing) return { side, status: 'UNVERIFIED', lines: [] };
  if (meter.extension) {
    const units = meter.extension.blocks ? bill.billedBlocks : Math.max(0, benchmark.monthly_usage! - meter.plan.included_usage_limit!);
    if (units !== meter.extension.quantity) reject('WORKLOAD_MISMATCH', side + ' check the billed block or excess email count.');
  }
  const expected = bill.receipt[0]! + (bill.receipt[2] ?? 0);
  const lines: Check['lines'] = [];
  const check = (item: string, cents: number, actual: number) => lines.push({
    item, expected_usd: usd(cents), billed_usd: usd(actual), variance_usd: usd(actual - cents),
  });
  check('USAGE_1', bill.receipt[2] ?? 0, meter.charge!);
  check('SUBTOTAL', expected, meter.totals.subtotal);
  check('TOTAL', expected, meter.totals.total);
  return { side, status: lines.some(l => l.variance_usd) ? 'MISMATCH' : 'MATCH', lines };
}

export function compareEmailMeters(input: Input, prior: Meter, current: Meter): Output {
  const given = input.workload_benchmark;
  const volume = prior.usage ?? current.usage ?? given?.monthly_usage;
  if (volume === undefined) reject('MISSING_MONTHLY_USAGE', 'Supply actual monthly emails sent or a monthly workload.');
  if (!Number.isSafeInteger(volume) || [prior.usage, current.usage, given?.monthly_usage].some(n => n != null && n !== volume) ||
      given?.usage_metric_label && metric(given.usage_metric_label) !== 'email' || given?.billing_cycle === 'annual' ||
      given?.seats && given.seats !== 1 || given?.target_plan_id || input.seat_review ||
      given?.target_plan_name && normalizePlanKey(given.target_plan_name) !== current.plan.normalized_key ||
      prior.plan.name.toLowerCase() !== current.plan.name.toLowerCase())
    reject('WORKLOAD_MISMATCH', 'Match the same monthly email plan, metric, volume and pricing period.');
  const benchmark: Benchmark = { ...given, target_plan_name: current.plan.name, monthly_usage: volume,
    usage_metric_label: 'emails', seats: 1, billing_cycle: 'monthly' };
  const out = diffSaasPricing({ input: { ...input, workload_benchmark: benchmark },
    baselinePlans: [prior.plan], currentPlans: [current.plan], baselineSource: input.baseline?.plans ? 'plans' : 'text', currentSource: 'text',
    currentFinalUrl: null, cacheHit: false, latencyMs: 0 });
  const old = invoiceCheck('baseline', prior, benchmark);
  const next = invoiceCheck('current', current, benchmark);
  const issue = [old, next, out.invoice_check].find(c => c?.status === 'MISMATCH') ??
    [old, next, out.invoice_check].find(c => c?.status === 'UNVERIFIED');
  const missing = !prior.plan.overage_billing || !current.plan.overage_billing;
  const report = issue ?? next ?? old;
  if (report) out.invoice_check = report;
  if (issue || missing || out.decision.action === 'VERIFY_TERMS') {
    const reasons = issue?.status === 'MISMATCH' ? ['INVOICE_MISMATCH'] :
      missing ? ['CONFIRM_OVERAGE_TERMS'] : out.decision.reasons;
    out.decision = { action: 'VERIFY_TERMS', plan_name: current.plan.name, monthly_usage: volume, usage_metric_label: 'emails',
      cost_scope: 'SUBSCRIPTION_AND_USAGE', old_annual_usd: null, new_annual_usd: null, annual_delta_usd: null, reasons };
    out.verdict = 'INSUFFICIENT_EVIDENCE';
    out.next_action = missing ? 'Confirm how each plan bills a partial overage block before renewing.' :
      'Reconcile the invoice lines and the applicable rate before renewing.';
    out.detected_signals = reasons;
    out.plan_diffs = [];
    if (issue?.status === 'MISMATCH') delete out.compact_current_snapshot;
    Object.assign(out.summary, { price_increases_count: 0, price_decreases_count: 0, max_effective_hike_pct: null,
      benchmark_old_monthly_usd: null, benchmark_new_monthly_usd: null, benchmark_delta_usd: null, benchmark_delta_pct: null });
  }
  return out;
}

export function compareEmailCards(input: Input): Output | undefined {
  const prior = input.baseline, current = input.current;
  if (!current.page_text || current.plans || prior?.page_html || current.page_html) return;
  const saved = prior?.plans?.length === 1 ? prior.plans[0] : undefined;
  if (prior?.plans && (!saved?.overage_quote || saved.billing_unit !== 'flat_workspace' ||
      metric(saved.usage_metric_label) !== 'email')) return;
  if (prior && !prior.page_text && !saved) return;
  const explicit = /(?:pro[- ]?rated|pro rata|proportionally|(?:started|commenced|begun) (?:block|\d)|part thereof|partial blocks?|\busage[: ]+[\d]|emails? (?:sent|used)|按比例|每开始|实际用量|月用量|已发送)/i;
  if (![prior?.page_text, current.page_text].some(t => t && explicit.test(t) && /(?:\bemails?\b|封)/i.test(t))) return;
  const rows = (s: string) => s.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  const next = readEmailMeter(rows(current.page_text), 'current', false);
  if (!prior) return diffSaasPricing({ input, baselinePlans: [], currentPlans: [next.plan],
    baselineSource: 'none', currentSource: 'text', currentFinalUrl: null, cacheHit: false, latencyMs: 0 });
  const old = saved ? { plan: normalizeStructuredPlan(saved), consumed: new Set<number>() }
    : readEmailMeter(rows(prior.page_text!), 'baseline', false);
  return compareEmailMeters(input, old, next);
}
