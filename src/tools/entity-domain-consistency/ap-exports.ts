import { z } from 'zod';
import { currencyScale } from '../../core/currency.js';
import { csv, requireEvidence, rows, timestamp } from '../internal/evidence-csv.js';
import type { paymentRecordsSchema } from './payment-records.js';

// ID-only joins. Files must come from the same AP ledger. Bills and pending
// orders are complementary views of one cut, not two independently aged totals.
const aliases = {
  vendor_id: 'vendor_ref', supplier_id: 'vendor_ref', invoice_id: 'invoice_ref', bill_id: 'invoice_ref',
  payment_id: 'order_ref', order_id: 'order_ref', contact_id: 'contact_ref', destination_id: 'destination_ref',
  beneficiary_name: 'payee', vendor_name: 'payee', currency_code: 'currency', website_domain: 'domain',
  open_amount: 'open_balance', balance_due: 'open_balance', payment_amount: 'amount',
};
const decimal = z.string().max(20).regex(/^\d+(?:\.\d{1,4})?$/);
const minor = z.string().max(13).regex(/^\d+$/);
const file = csv('Use only the documented de-identified AP columns.', 30_000);

function amount(path: string, code: string, major?: string, units?: string) {
  requireEvidence((major === undefined) !== (units === undefined), path, 'Supply either a decimal or integer minor units.');
  if (units !== undefined) return Number(units);
  const scale = currencyScale(code);
  const [whole, fraction = ''] = major!.split('.');
  const digits = String(scale).length - 1;
  requireEvidence(!/[1-9]/.test(fraction.slice(digits)), path, 'Amount exceeds currency precision.');
  const value = Number(whole) * scale + Number(fraction.slice(0, digits).padEnd(digits, '0'));
  requireEvidence(Number.isSafeInteger(value), path, 'Amount out of range.');
  return value;
}

export function apExportsSchema(records: ReturnType<typeof paymentRecordsSchema>) {
  const vendor = records.shape.vendor.unwrap();
  const order = records.shape.instruction;
  const { order_ref } = order.shape;
  const { contact_ref } = vendor.shape;
  const bill = records.shape.bill.unwrap().omit({ pending: true, open_minor: true }).extend({
    captured_at: timestamp.optional(), open_balance: decimal.optional(), open_minor: minor.optional(),
    pending_count: z.string().regex(/^\d{1,3}$/).transform(Number).optional(),
    pending_total: decimal.optional(),
  });
  const instruction = order.extend({ amount: decimal.optional(), amount_minor: minor.optional() });
  const payment = instruction.omit({ requested_at: true, payee: true, destination_ref: true })
    .extend({ captured_at: timestamp.optional() });
  const callback = instruction.extend({ contact_ref, confirmed_at: timestamp });
  return z.strictObject({
    order_ref, as_of: timestamp, vendors: file, bills: file, instructions: file, pending: file, callbacks: file.optional(),
  }).transform(data => {
    const unique = <T>(list: T[], path: string, matches: (row: T) => boolean) => {
      const filtered = list.filter(matches);
      requireEvidence(filtered.length <= 1, 'ap_exports.' + path, 'Ambiguous ledger key. Supply one current row.');
      return filtered[0];
    };
    const orders = rows('ap_exports.instructions', data.instructions, instruction, 100, aliases);
    const selected = unique(orders, 'instructions', row => row.order_ref === data.order_ref);
    requireEvidence(selected, 'ap_exports.instructions', 'Requested order not found.');
    const master = unique(rows('ap_exports.vendors', data.vendors, vendor, 100, aliases), 'vendors',
      row => row.vendor_ref === selected.vendor_ref);
    const balance = unique(rows('ap_exports.bills', data.bills, bill, 100, aliases), 'bills',
      row => row.invoice_ref === selected.invoice_ref);
    const asOf = (at?: string) => !at || Date.parse(at) === Date.parse(data.as_of);
    requireEvidence(asOf(balance?.captured_at), 'ap_exports.bills', 'Different balance cut.');
    const pending: Array<{ order_ref: string; amount_minor: number }> = [];
    const seen = new Set<string>();
    for (const row of rows('ap_exports.pending', data.pending, payment, 100, aliases)) {
      requireEvidence(!seen.has(row.order_ref), 'ap_exports.pending', 'Duplicate pending order.');
      seen.add(row.order_ref);
      if (row.invoice_ref !== selected.invoice_ref && row.order_ref !== selected.order_ref) continue;
      requireEvidence(row.invoice_ref === selected.invoice_ref && row.vendor_ref === selected.vendor_ref &&
        row.currency === selected.currency && asOf(row.captured_at), 'ap_exports.pending',
      'Conflicting vendor, invoice, currency or balance cut for pending order.');
      pending.push({ order_ref: row.order_ref, amount_minor: amount('ap_exports.pending', row.currency, row.amount, row.amount_minor) });
    }
    if (balance) {
      requireEvidence(pending.length || balance.pending_count === 0 || balance.pending_total !== undefined,
        'ap_exports.pending', 'No matched pending orders. Supply the invoice pending count or pending total from the same ledger.');
      requireEvidence(balance.pending_count === undefined || balance.pending_count === pending.length, 'ap_exports.pending',
        'Pending order count differs from bill.');
      if (balance.pending_total !== undefined) {
        requireEvidence(amount('ap_exports.bills', balance.currency, balance.pending_total) === pending.reduce((n, p) => n + p.amount_minor, 0),
          'ap_exports.pending', 'Pending total differs from bill.');
      }
    }
    const confirmation = data.callbacks && unique(rows('ap_exports.callbacks', data.callbacks, callback, 100, aliases),
      'callbacks', row => row.order_ref === selected.order_ref);
    const convert = ({ amount: value, amount_minor, ...rest }: z.output<typeof instruction>, path: string) =>
      ({ ...rest, amount_minor: amount(path, rest.currency, value, amount_minor) });
    let call;
    if (confirmation) {
      const { contact_ref, confirmed_at, ...confirmed } = confirmation;
      call = { contact_ref, confirmed_at, instruction: convert(confirmed, 'ap_exports.callbacks') };
    }
    return records.parse({
      vendor: master, instruction: convert(selected, 'ap_exports.instructions'), callback: call,
      bill: balance && {
        vendor_ref: balance.vendor_ref, invoice_ref: balance.invoice_ref, currency: balance.currency,
        captured_at: data.as_of, pending,
        open_minor: amount('ap_exports.bills', balance.currency, balance.open_balance, balance.open_minor),
      },
    });
  });
}
