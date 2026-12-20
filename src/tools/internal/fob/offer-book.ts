import type { z } from 'zod';
import { carrierBids, type CarrierBid } from '../../cn-us-landed-cost/freight-book.js';
import { factoryOffers } from '../../cn-us-landed-cost/factory-export.js';
import { SHIPPING_MODES } from '../../cn-us-landed-cost/schema.js';
import { freightBook, isoDay, requireQuote, rows, sheet } from '../../cn-us-landed-cost/quote-sheet.js';
import { edges, matchParcel } from '../packaging/carton-book.js';
import type { MaxFobReverseCalcInput, MaxFobReverseCalcInputBaseSchema, PackageDimsCmSchema } from './schema.js';
import { warehousePairs } from './warehouse-export.js';

export const offerBook = freightBook.extend({
  etd_date: isoDay.optional(),
  broker_csv: freightBook.shape.broker_csv.describe(freightBook.shape.broker_csv.description +
    ' For a broker rate instead of a cap, replace the monetary columns with min_fob_usd,max_fob_usd,total_duty_pct,specific_usd,other_usd,fee_basis,chapter99. Inclusive shipment range, fixed specific and other charges, CBP FYyyyy and yes/no.'),
  offers_csv: sheet.describe('Factory CSV/TSV: quote,sku,port,moq,terms,currency,unit,fob,valid_from,valid_to. FOB USD/pc. Set sellable_units.'),
  resize_csv: sheet.optional().describe('FBA US fee pair or separate current/new 3PL rows. Match supplier, qty and box to freight. Include weight, dimensions, fees, tooling, ship date and validity.'),
});

export interface MatchedOffers {
  bids: CarrierBid[];
  fulfillmentRows?: Map<number, [number, number]>;
  resize?: {
    outer: [number, number, number]; current: number; target: number;
    change: number; setup: number;
  };
}

type Base = z.infer<typeof MaxFobReverseCalcInputBaseSchema>;
export function matchOffers(v: Base, book: z.infer<typeof offerBook>, schema: typeof PackageDimsCmSchema): MaxFobReverseCalcInput {
  requireQuote(v.freight_usd === undefined && !v.freight_quotes_usd && v.freight_per_unit_usd === undefined &&
    v.compare_shipping === undefined, 'quotes_csv', 'use the carrier export only');
  const demand = v.sellable_units;
  requireQuote(demand, 'sellable_units', 'provide a sales cap across all offers');
  const offers = factoryOffers(book.offers_csv, book);
  const tiers = [...offers.values()].map(({ row, qty, price }) => ({ label: 'offers_csv[' + row + ']',
    moq: qty, sellable_units: Math.min(demand, qty), quoted_fob_usd: price }));
  const quantities = new Set(offers.keys());
  requireQuote(quantities.has(v.quantity), 'offers_csv', 'missing planned quantity');
  const rates = book.resize_csv;
  const exported = rates && !/current[_ ]mm/i.test(rates.split(/\r?\n/, 1)[0]!)
    ? warehousePairs(rates, book, offers, v.package_dims, schema) : undefined;
  const pair = exported?.pair ?? (rates ? rows(rates, 'resize_csv', 1,
    'sku box channel currency basis current_mm outer_mm max_mm weight retail current target change_usd tooling_usd ship_date valid_from valid_to')[0] : undefined);
  const box = pair?.text('box');
  if (box) for (const invoice of offers.values()) {
    requireQuote(!invoice.box || invoice.box === box, 'offers_csv[' + invoice.row + ']', 'warehouse box mismatch');
  }
  const dims = exported?.dims ?? v.package_dims;
  const old = pair && edges(pair, 'current_mm');
  const target = pair && edges(pair, 'outer_mm', true);
  const bids = carrierBids(book, SHIPPING_MODES, v.origin_country, book.etd_date, quantities, {
    offers, box, nextBox: exported?.nextBox, hts: v.hts_code, allowBrokerRates: true,
    grossKg: dims?.unit_weight_kg ?? (v.net_weight_kg && v.net_weight_kg / v.quantity),
    volume: old && target ? (qty, revised) => (revised ? target : old).reduce((total, mm) => total * mm, qty) / 1e9 : undefined,
  });
  for (const b of bids) {
    requireQuote(!book.enter_by || b.entry <= book.enter_by, 'quotes_csv[' + b.row + ']', 'entry after deadline');
  }
  const primary = (qty: number) => {
    const bid = bids.find(b => b.qty === qty && b.mode === v.shipping_mode);
    requireQuote(bid, 'quotes_csv', 'missing selected freight for MOQ ' + qty);
    return bid;
  };
  const selected = primary(v.quantity);
  requireQuote(v.entry_date === undefined || v.entry_date === selected.entry, 'entry_date', 'freight mismatch');
  const baseBids = bids.filter(b => b.qty === v.quantity);
  const freight = baseBids.length === 1 ? { freight_usd: selected.total }
    : { freight_quotes_usd: Object.fromEntries(baseBids.map(b => [b.mode, b.total])) };
  const matched: MatchedOffers = { bids, fulfillmentRows: exported?.provenance };
  if (pair) {
    requireQuote(dims?.min_inner_mm && dims.wall_thickness_mm !== undefined, 'package_dims', 'supply fit and wall thickness');
    requireQuote(dims.tooling_cost_usd === undefined && dims.carton_change_usd_per_unit === undefined,
      'package_dims', 'use resize_csv for costs');
    pair.match('sku', book.sku);
    pair.match('currency', 'USD');
    pair.match('basis', 'unit');
    pair.match('channel', 'amazon_fba_us');
    requireQuote(pair.num('retail', 100_000) === v.retail_price_usd, pair.ref, 'retail mismatch');
    const ship = pair.date('ship_date');
    requireQuote(bids.every(b => b.entry <= ship), pair.ref, 'fulfillment before import');
    pair.valid(book.as_of, ship);
    const outer = target!;
    matchParcel(pair, dims, outer);
    const current = pair.num('current', 5000);
    requireQuote(v.fulfillment_fee_usd === undefined || v.fulfillment_fee_usd === current, pair.ref, 'fulfillment mismatch');
    matched.resize = { outer, current, target: pair.num('target', 5000),
      change: pair.num('change_usd', 50_000, 6), setup: pair.num('tooling_usd', 100_000_000) };
  }
  if (selected.rate) requireQuote(matched.resize || v.fulfillment_fee_usd !== undefined,
    'fulfillment_fee_usd', 'a broker rate needs quoted fulfillment or a dated warehouse pair');
  return { ...v, ...freight, entry_date: selected.entry, matched, package_dims: dims,
    fulfillment_fee_usd: matched.resize?.current ?? v.fulfillment_fee_usd,
    supplier_quotes: tiers.map(t => t.moq === v.quantity ? t : { ...t, freight_usd: primary(t.moq).total }) };
}
