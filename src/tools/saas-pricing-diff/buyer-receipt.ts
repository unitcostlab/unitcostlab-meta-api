import { isValidIsoDate } from '../../core/temporal-rules.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { hasEmailMeter, readEmailMeter } from './email-meter.js';

const months = 'January February March April May June July August September October November December'.split(' ');
function day(value: string) {
  const match = /^([a-z]+) (\d{1,2}), (\d{4})$/i.exec(value);
  if (match) {
    const month = months.findIndex(name => [name, name.slice(0, 3)].some(t => t.toLowerCase() === match[1]!.toLowerCase()));
    value = match[3] + '-' + String(month + 1).padStart(2, '0') + '-' + match[2]!.padStart(2, '0');
  }
  return isValidIsoDate(value) ? Date.parse(value) / 1000 : NaN;
}

// One monthly seat or email plan copied from a receipt or a renewal notice.
// Account and subscription identifiers may be replaced consistently before import.
export function readBuyerReceipt(raw: string, side: 'baseline' | 'current') {
  const fail = (why: string): never => { throw new DomainNotFoundError('CHECK_BILLING_TEXT', side + ' ' + why, 400); };
  const rows = raw.split(/\r?\n/).map(r => r.trim().replace(/\s+/g, ' ')).filter(Boolean);
  if (rows.length > 64 || !/\bUSD\b/i.test(raw)) fail('Use up to 64 de-identified USD receipt lines.');
  const meter = hasEmailMeter(raw) ? readEmailMeter(rows, side, true) : undefined;
  const seen = new Set<string>();
  const amounts = new Map<string, number>();
  let id = '', vendor = '', account = '', subscription = '', plan = '';
  let created = NaN, start = NaN, end: number | undefined, notice = false;
  let quantity = 0, rate = 0, lineAmount = 0, percent = 0, term = 0, discount = 0;
  const adjustments: number[] = [];
  const cents = (s: string) => {
    if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(s)) return fail('Check amount precision.');
    return Math.round(Number(s) * 100);
  };
  for (const [index, source] of rows.entries()) {
    if (meter?.consumed.has(index)) continue;
    const row = source.replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/[–—]/g, '-');
    const issue = (why: string) => fail('line ' + (index + 1) + ' ' + why);
    if (row.length > 240) issue('Too long.');
    const once = (key: string) => {
      if (seen.has(key)) issue('Repeated ' + key + '.');
      seen.add(key);
    };
    if (/^(?:description|plan) (?:qty|quantity|seats) (?:unit price|rate) (?:amount|total)$/i.test(row)) continue;
    if (/^(?:currency:\s*)?USD$/i.test(row)) continue;
    const doc = /^(invoice|receipt|order|renewal notice|quote|renewal)(?: number| id| no\.?)?[: #]+([\w./-]{1,80})$/i.exec(row);
    if (doc) { once('document'); id = doc[2]!; notice = /^(renewal|quote)/i.test(doc[1]!); continue; }
    const party = /^(vendor|seller|account|customer|workspace|subscription)(?: number| id)?\s*[:#]\s*(.{1,80})$/i.exec(row);
    if (party) {
      const name = party[1]!.toLowerCase(), ref = party[2]!;
      if (name === 'subscription') { once('subscription'); subscription = ref; }
      else if (name === 'vendor' || name === 'seller') { once('vendor'); vendor = ref; }
      else { once('account'); account = ref; }
      continue;
    }
    const issued = /^(?:issued(?: on)?|issue date|date of issue|date)[: ]+(.+)$/i.exec(row);
    if (issued) { once('date'); created = day(issued[1]!); continue; }
    const period = /^(?:billing period|service period|period|renews on|renewal date)[: ]+(.+)$/i.exec(row);
    if (period) {
      once('period');
      const parts = period[1]!.split(/ (?:to|-) /i);
      if (parts.length !== 2 && !(parts.length === 1 && /^renew/i.test(row))) issue('Check service dates.');
      start = day(parts[0]!);
      if (parts.length === 2) end = day(parts[1]!);
      continue;
    }
    const seats = /^(.{1,80}?) (?:- )?(\d{1,7})(?: (?:seats?|users?))? (?:[x×@] )?\$([\d.]+)(\/(?:mo|month))? (?:= )?\$([\d.]+)(?: USD)?$/i.exec(row);
    if (seats) {
      once('recurring line');
      if (!seats[4] && !/\bmonthly\b/i.test(seats[1]!)) issue('Identify the monthly price.');
      plan = seats[1]!.replace(/(?: -)? \(?monthly\)?$/i, '');
      quantity = Number(seats[2]); rate = cents(seats[3]!); lineAmount = cents(seats[5]!);
      continue;
    }
    const promo = /^(?:discount[: ]+)?(\d{1,3}(?:\.\d{1,2})?)% (?:off )?(first month|once|every month|forever|(?:for )?(\d{1,2}) months?)[: ]+-\$([\d.]+)(?: USD)?$/i.exec(row);
    if (promo) {
      once('discount'); percent = Number(promo[1]); discount = cents(promo[4]!);
      term = promo[3] ? Number(promo[3]) : /every|forever/i.test(promo[2]!) ? Infinity : 1;
      if (!term || !percent) issue('Check discount and duration.');
      continue;
    }
    const extra = /^(setup fee|one-time fee|one-time credit)[: ]+(-?)\$([\d.]+)(?: USD)?$/i.exec(row);
    if (extra) {
      once(extra[1]!.toLowerCase());
      if (Boolean(extra[2]) !== /credit/i.test(extra[1]!)) issue('Check adjustment sign.');
      adjustments.push((extra[2] ? -1 : 1) * cents(extra[3]!));
      continue;
    }
    const amount = /^(subtotal|total|tax|amount paid|amount due|renewal total)[: ]+(?:USD )?\$([\d.]+)(?: USD)?$/i.exec(row);
    if (!amount) return issue('Unrecognized term. Supply the complete supported billing section.');
    const label = amount[1]!.toLowerCase();
    once(label);
    amounts.set(label, cents(amount[2]!));
  }
  const paid = side === 'baseline';
  const ratesOnly = meter && !paid && notice && !amounts.size && meter.charge === undefined;
  const total = amounts.get(paid ? 'amount paid' : 'amount due') ?? (paid ? undefined : amounts.get('renewal total'));
  if (!ratesOnly && (total == null || !amounts.has('subtotal') || amounts.get('tax') !== 0 ||
      [...amounts].some(([key, amount]) => !['tax', 'subtotal'].includes(key) && amount !== total) ||
      amounts.has(paid ? 'amount due' : 'amount paid'))) return fail('Check zero tax, subtotal and paid or due total.');
  if (meter) {
    if (plan || adjustments.length || percent || paid && notice ||
        !ratesOnly && (meter.charge === undefined || meter.usage === undefined))
      return fail('Provide one monthly email plan, its usage and billed overage without seat or discount adjustments.');
    if (!ratesOnly) meter.totals = { subtotal: amounts.get('subtotal')!, total: total! };
  }
  if (!id || !vendor || !account || !subscription || !meter && (!plan || !quantity) || !Number.isFinite(created) ||
      !Number.isFinite(start) || end !== undefined && !Number.isFinite(end))
    return fail('Check vendor, account, subscription, ID, issue day, service period and monthly line.');
  return { id, vendor, account, subscription, plan, created, start, end, quantity, rate, lineAmount,
    adjustments, percent, term, discount, meter, subtotal: amounts.get('subtotal'), total };
}
