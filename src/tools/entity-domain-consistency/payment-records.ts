import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { supportedCurrencies } from '../../core/currency.js';
import { nameKey } from './identity.js';

const ref = z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_:-]{1,63}$/);
const time = z.string().datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const balance = z.number().int().min(0).max(1_000_000_000_000);
const money = balance.min(1);
const currency = z.string().regex(/^[A-Z]{3}$/).refine(v => supportedCurrencies.has(v), 'Use a supported currency code.');
const invoice = { vendor_ref: ref, invoice_ref: ref, currency };
const transfer = { ...invoice, order_ref: ref, amount_minor: money, destination_ref: ref };

// Reference keys belong to a single AP system. No bank details, phone numbers or credentials.
export function paymentRecordsSchema(party: z.ZodType<string>, domain: z.ZodType<string>) {
  const instruction = z.strictObject({ ...transfer, payee: party, requested_at: time });
  return z.strictObject({
    vendor: z.strictObject({
      vendor_ref: ref, payee: party, domain, destination_ref: ref, contact_ref: ref, verified_at: time,
    }).optional(),
    bill: z.strictObject({
      ...invoice, open_minor: balance, captured_at: time,
      pending: boundedArray(z.strictObject({ order_ref: ref, amount_minor: money }), 32),
    }).optional(),
    instruction,
    callback: z.strictObject({ instruction, contact_ref: ref, confirmed_at: time }).optional(),
  }).describe('AP exports with opaque IDs only. Vendor master verified before request (365d), immutable destination key per bank instruction, invoice open balance before pending orders (capture after request, 24h), proposed order (72h) and optional independent callback (24h). Use identical monetary minor units. Never include bank or phone numbers.');
}

type Records = z.output<ReturnType<typeof paymentRecordsSchema>>;
const DAY = 86_400_000;

export function reconcilePayment(records: Records, now: number, reported?: boolean) {
  const { vendor, bill, instruction: order, callback } = records;
  const requested = Date.parse(order.requested_at);
  const issues: string[] = [];
  const changed = vendor ? vendor.destination_ref !== order.destination_ref : null;
  const expired = (ms: number, days: number) => ms > now || now - ms > days * DAY;
  const sameBill = (row: Pick<typeof order, keyof typeof invoice>) =>
    row.vendor_ref === order.vendor_ref && row.invoice_ref === order.invoice_ref && row.currency === order.currency;
  if (expired(requested, 3)) issues.push('REFRESH_INSTRUCTION');
  if (!vendor) issues.push('VENDOR_RECORD_MISSING');
  else {
    const verified = Date.parse(vendor.verified_at);
    if (verified >= requested || expired(verified, 365)) issues.push('VENDOR_RECORD_OUT_OF_WINDOW');
    if (vendor.vendor_ref !== order.vendor_ref) issues.push('VENDOR_REF_MISMATCH');
    if (nameKey(vendor.payee) !== nameKey(order.payee)) issues.push('PAYEE_MISMATCH');
  }
  if (changed !== null && reported !== undefined && reported !== changed) issues.push('CHANGE_FLAG_CONFLICT');

  let available: number | null = null, reserved = 0;
  if (!bill) issues.push('OPEN_BILL_MISSING');
  else if (!sameBill(bill)) issues.push('BILL_SCOPE_MISMATCH');
  else if (Date.parse(bill.captured_at) < requested || expired(Date.parse(bill.captured_at), 1)) {
    issues.push('REFRESH_OPEN_BILL');
  } else {
    const seen = new Set(bill.pending.map(p => p.order_ref));
    if (seen.size !== bill.pending.length) issues.push('DUPLICATE_PENDING_REF');
    else if (seen.has(order.order_ref)) issues.push('ORDER_ALREADY_PENDING');
    else {
      reserved = bill.pending.reduce((sum, p) => sum + p.amount_minor, 0);
      available = Math.max(0, bill.open_minor - reserved);
      if (available < order.amount_minor) issues.push('EXCEEDS_UNRESERVED_BALANCE');
    }
  }
  if (callback) {
    if (!vendor || callback.contact_ref !== vendor.contact_ref) issues.push('CALLBACK_CONTACT_MISMATCH');
    const confirmedOrder = callback.instruction;
    if (!sameBill(confirmedOrder) || confirmedOrder.destination_ref !== order.destination_ref ||
        confirmedOrder.order_ref !== order.order_ref || confirmedOrder.amount_minor !== order.amount_minor ||
        nameKey(confirmedOrder.payee) !== nameKey(order.payee) || Date.parse(confirmedOrder.requested_at) !== requested) {
      issues.push('CALLBACK_INSTRUCTION_MISMATCH');
    }
    const confirmed = Date.parse(callback.confirmed_at);
    if (confirmed <= requested || expired(confirmed, 1)) issues.push('REPEAT_CALLBACK_AFTER_REQUEST');
  } else if (changed) issues.push('CALLBACK_MISSING');

  const status = issues.length ? 'HOLD' : changed ? 'VERIFY_BANK_PROOF' : 'RECONCILED';
  return {
    status, destination_changed: changed, currency: order.currency, unreserved_minor: available,
    ...(available !== null && bill && { open_minor: bill.open_minor, pending_count: bill.pending.length,
      reserved_minor: reserved, requested_minor: order.amount_minor }),
    reduce_by_minor: available === null ? null : Math.max(order.amount_minor - available, 0),
    issues,
  } as const;
}

