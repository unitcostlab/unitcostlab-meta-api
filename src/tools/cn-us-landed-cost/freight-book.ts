import type { z } from 'zod';
import type { ShippingMode } from './schema.js';
import { amountCents, usd } from './money.js';
import type { FactoryOffer } from './factory-export.js';
import { freightText } from './freight-text.js';
import { bindBroker, brokerRows, type BrokerCap, type BrokerRate } from './broker-caps.js';
import { type freightBook, requireQuote, rows } from './quote-sheet.js';

export type FreightBook = z.infer<typeof freightBook>;
export type CarrierBid = {
  row: number; mode: ShippingMode; qty: number; entry: string; departure: string; total: number;
  resized?: number;
  resizedRow?: number;
  cap?: BrokerCap;
  resizedCap?: BrokerCap;
  rate?: BrokerRate;
  resizedRate?: BrokerRate;
  baseCents: number; minimumCents: number; feesCents: number;
};

type Link = {
  offers?: ReadonlyMap<number, FactoryOffer>; box?: string; nextBox?: string;
  grossKg?: number;
  hts?: string;
  unitFob?: number;
  allowBrokerRates?: boolean;
  volume?: (qty: number, revised: boolean) => number;
};
export function carrierBids(book: FreightBook, modes: readonly ShippingMode[], origin: string,
  departure: string | undefined, quantities: ReadonlySet<number>, link: Link = {}): CarrierBid[] {
  requireQuote(book.lane.startsWith(origin), 'lane', 'origin mismatch');
  const base = new Map<string, CarrierBid>();
  const alternatives = new Map<string, CarrierBid>();
  const references = new Set<string>();
  const max = quantities.size * modes.length * (link.nextBox ? 2 : 1);
  const text = !book.quotes_csv.split(/\r?\n/, 1)[0]!.split(/[,\t]/).some(k => /^"?quote"?$/i.test(k.trim()));
  const items = text ? freightText(book.quotes_csv, max) :
    rows(book.quotes_csv, 'quotes_csv', max, 'quote sku lane qty mode terms currency basis valid_from valid_to entry base fuel local',
      'minimum total supplier box' + (link.box && !link.nextBox ? ' resized_total' : ''));
  const etd = departure ?? (text ? items[0]?.date('etd') : undefined);
  requireQuote(etd && etd >= book.as_of, 'etd_date', 'departure required on or after as_of');
  const broker = brokerRows(book, origin, link.hts, items.length, link.allowBrokerRates);
  requireQuote(!broker || !link.box || link.nextBox, 'broker_csv', 'provide separate current and resized freight IDs');
  for (const r of items) {
    r.match('sku', book.sku);
    r.match('lane', book.lane);
    r.match('terms', 'FOB');
    r.match('currency', 'USD');
    r.match('basis', 'shipment');
    if (text) r.match('etd', etd);
    r.valid(book.as_of, etd);
    const entry = r.date('entry');
    requireQuote(entry >= etd, r.ref, 'entry before departure');
    const qty = r.num('qty', 10_000_000, 0, 1);
    const mode = r.text('mode') as ShippingMode;
    requireQuote(quantities.has(qty) && modes.includes(mode), r.ref, 'qty or mode mismatch');
    const id = qty + '/' + mode;
    const reference = r.text('quote');
    const invoice = link.offers?.get(qty);
    if (r.has('supplier') || (text && invoice) || invoice?.box || link.nextBox) {
      requireQuote(invoice, r.ref, 'missing factory quote');
      r.match('supplier', invoice.id);
    }
    const box = link.box ?? invoice?.box;
    const revised = !!link.nextBox && r.text('box') === link.nextBox;
    if (box && !revised) r.match('box', box);
    if (!box) requireQuote(!r.has('box'), r.ref, 'unmatched box');
    if (r.has('kg') && link.grossKg) {
      requireQuote(r.num('kg', 1e9, 6) + 1e-8 >= link.grossKg * qty, r.ref, 'chargeable weight below packed mass');
    }
    if (r.has('cbm') && link.volume) {
      requireQuote(r.num('cbm', 1e9, 6) + 1e-8 >= link.volume(qty, revised), r.ref, 'quoted volume below packed volume');
    }
    const target = revised ? alternatives : base;
    requireQuote(!target.has(id) && !references.has(reference), r.ref, 'duplicate quote or conflicting quantity, mode or box');
    references.add(reference);
    const cents = (key: string) => amountCents(r.num(key, 5_000_000));
    const baseCents = cents('base');
    const minimumCents = r.has('minimum') ? cents('minimum') : 0;
    const feesCents = cents('fuel') + cents('local');
    const totalCents = Math.max(baseCents, minimumCents) + feesCents;
    requireQuote(totalCents <= 500_000_000 && (!r.has('total') || cents('total') === totalCents), r.ref, 'freight total mismatch or over limit');
    target.set(id, { row: r.row, mode, qty, entry, departure: etd, total: usd(totalCents), baseCents, minimumCents, feesCents,
      ...(broker && bindBroker(broker, r, book.as_of, qty, invoice?.price ?? link.unitFob)),
      ...(link.box && !link.nextBox && { resized: r.num('resized_total', 5_000_000) }) });
  }
  if (link.nextBox) {
    for (const [id, bid] of base) {
      const next = alternatives.get(id);
      requireQuote(next && next.entry === bid.entry, 'quotes_csv[' + bid.row + ']', 'missing resized bid or conflicting entry');
      bid.resized = next.total;
      bid.resizedRow = next.row;
      bid.resizedCap = next.cap;
      bid.resizedRate = next.rate;
    }
    requireQuote(alternatives.size === base.size, 'quotes_csv', 'unmatched resized freight');
  }
  return [...base.values()];
}
