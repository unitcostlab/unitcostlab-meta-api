import { z } from 'zod';
import { amountCents } from '../../cn-us-landed-cost/money.js';
import { isoDay, reference, requireQuote, rows, sheet, type SheetRow } from '../../cn-us-landed-cost/quote-sheet.js';
import { edges, separateCartons } from './packaging-export.js';
import type { PackagingChannel, PackagingFeeCliffInput } from './schema.js';
export { edges };

export const cartonBook = z.strictObject({
  sku: reference, as_of: isoDay,
  designs_csv: sheet.describe('Factory CSV/TSV: sku,box,outer_mm,change_usd,tooling_usd,valid_from,valid_to or current/new carton price rows.'),
  rates_csv: sheet.describe('Matched pairs or separate USD/unit rows per carton. Include SKU, lane, service, period, ship date, units, weight, dimensions at tolerance and validity.'),
});
type Dims = [number, number, number];
type Parcel = Pick<PackagingFeeCliffInput, 'length_cm' | 'width_cm' | 'height_cm' | 'length_in' | 'width_in' | 'height_in' |
  'unit_weight_kg' | 'unit_weight_lb' | 'tolerance_mm'>;
type Rate = { channel: PackagingChannel; units: number; before: number; after: number; row: number; original?: number };
export type Design = {
  row: number; target: Dims; change: number; setup: number; rates: Rate[]; original?: number;
};

export function matchParcel(r: SheetRow, parcel: Parcel, target: Dims) {
  const current = edges(r, 'current_mm');
  const max = edges(r, 'max_mm');
  const before = parcel.length_cm !== undefined
    ? [parcel.length_cm, parcel.width_cm!, parcel.height_cm!].map(d => d * 10)
    : [parcel.length_in!, parcel.width_in!, parcel.height_in!].map(d => d * 25.4);
  const mass = /^(\d{1,3}(?:\.\d{1,8})?)\s*(kg|lb)$/.exec(r.text('weight'));
  requireQuote(mass && Math.abs(+mass[1]! * (mass[2] === 'kg' ? 1 : 0.45359237) -
    (parcel.unit_weight_kg ?? parcel.unit_weight_lb! * 0.45359237)) < 1e-8, r.ref, 'weight mismatch');
  requireQuote(current.every((v, i) => Math.abs(v - before[i]!) < 1e-6), r.ref, 'current_mm mismatch');
  requireQuote(target.every((v, i) => v <= current[i]! + 1e-8) && target.some((v, i) => v < current[i]! - 1e-8),
    r.ref, 'shrink one or more axes without enlarging others');
  requireQuote(max.every((v, i) => v + 1e-8 >= target[i]! + parcel.tolerance_mm), r.ref, 'max_mm does not cover tolerance');
}

type Scope = Parcel & Pick<PackagingFeeCliffInput, 'channels' | 'ground_zone' | 'ground_residential' |
  'annual_units' | 'carton_change_usd_per_unit' | 'tooling_cost_usd' | 'min_inner_mm' | 'wall_thickness_mm'>;

export function matchCartons(v: Scope, book: z.infer<typeof cartonBook>): Design[] {
  requireQuote(v.min_inner_mm && v.wall_thickness_mm !== undefined, 'fit', 'supply min_inner_mm and wall_thickness_mm');
  requireQuote(v.carton_change_usd_per_unit === undefined && v.tooling_cost_usd === undefined,
    'designs_csv', 'use the quoted costs only');
  const designs = new Map<string, Design>();
  const separate = /change[ _]+usd/i.test(book.designs_csv.split(/\r?\n/, 1)[0]!) ? undefined : separateCartons(book, v.tolerance_mm);
  for (const r of separate?.designs ?? rows(book.designs_csv, 'designs_csv', 4, 'sku box outer_mm change_usd tooling_usd valid_from valid_to')) {
    r.match('sku', book.sku);
    r.valid(book.as_of);
    const box = r.text('box');
    requireQuote(!designs.has(box), r.ref, 'duplicate box');
    designs.set(box, { row: r.row, target: edges(r, 'outer_mm', true), change: r.num('change_usd', 50_000, 6),
      setup: r.num('tooling_usd', 100_000_000), rates: [], original: separate?.currentDesign });
  }

  // One demand plan and one current price per channel/period, shared by
  // every design. A missing loss-making leg must not improve a variant.
  const baseline = new Map<string, string>();
  const seen = new Set<string>();
  for (const r of separate?.rates ?? rows(book.rates_csv, 'rates_csv', 24,
    'sku box channel lane period ship_date units currency basis current_mm max_mm weight current target valid_from valid_to')) {
    r.match('sku', book.sku);
    r.match('currency', 'USD');
    r.match('basis', 'unit');
    const design = designs.get(r.text('box'));
    const ch = r.text('channel') as PackagingChannel;
    const date = r.date('ship_date');
    const period = r.text('period');
    requireQuote(design && v.channels.includes(ch) && (period === 'regular' || period === 'peak'), r.ref, 'box/channel/period mismatch');
    requireQuote(date >= book.as_of, r.ref, 'shipment before as_of');
    r.valid(book.as_of, date);
    if (ch !== 'amazon_fba_us') requireQuote(v.ground_zone, r.ref, 'exact ground_zone required');
    r.match('lane', ch === 'amazon_fba_us' ? 'US' : (v.ground_residential ? 'R' : 'C') + v.ground_zone);
    matchParcel(r, v, design.target);
    const units = r.num('units', 50_000_000, 0, 1);
    const before = amountCents(r.num('current', 100_000));
    const key = ch + '/' + period;
    const leg = design.row + '/' + key;
    const basis = [units, date, before].join('/');
    requireQuote(!seen.has(leg) && (!baseline.has(key) || baseline.get(key) === basis), r.ref, 'duplicate or conflicting leg');
    seen.add(leg);
    baseline.set(key, basis);
    design.rates.push({ row: r.row, channel: ch, units, before, after: amountCents(r.num('target', 100_000)),
      original: separate?.currentRows.get(r.row) });
  }
  for (const d of designs.values()) {
    requireQuote(d.rates.length === baseline.size && v.channels.every(ch => d.rates.some(r => r.channel === ch)) &&
      d.rates.reduce((sum, q) => sum + q.units, 0) === v.annual_units, 'designs_csv[' + d.row + ']', 'missing channel, period or units');
  }
  return [...designs.values()];
}
