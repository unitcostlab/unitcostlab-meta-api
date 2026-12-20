import type { FactoryOffer } from '../../cn-us-landed-cost/factory-export.js';
import { reference, requireQuote, rows, sheetRow, type SheetRow } from '../../cn-us-landed-cost/quote-sheet.js';
import { cartonDelta, cartonRole, edges, packageColumns } from '../packaging/packaging-export.js';
import type { PackageDimsCmSchema } from './schema.js';
import type { z } from 'zod';

type Dims = z.infer<typeof PackageDimsCmSchema>;
function parcel(r: SheetRow, original: Dims | undefined, schema: typeof PackageDimsCmSchema) {
  const [length, width, height] = edges(r, 'outer_mm');
  const hasFit = r.has('inner') || r.has('wall') || r.has('tolerance');
  const fit = hasFit ? edges(r, 'inner') : undefined;
  const walls = hasFit ? r.num('wall', 25, 6) : undefined;
  const tolerance = hasFit ? r.num('tolerance', 25, 6) : undefined;
  const supplied = original?.min_inner_mm;
  if (hasFit && original) {
    requireQuote((!supplied || [supplied.length, supplied.width, supplied.height].every((n, i) => n === fit![i])) &&
      (original.wall_thickness_mm === undefined || original.wall_thickness_mm === walls) && original.tolerance_mm === tolerance,
    r.ref, 'interior, wall or tolerance conflict');
  }
  const result = schema.safeParse({
    ...(original ?? { length_cm: length / 10, width_cm: width / 10, height_cm: height / 10,
      unit_weight_kg: r.num('kg', 100, 8, .00000001) }),
    ...(fit && { min_inner_mm: { length: fit[0], width: fit[1], height: fit[2] },
      wall_thickness_mm: walls, tolerance_mm: tolerance }),
  });
  requireQuote(result.success && result.data.min_inner_mm && result.data.wall_thickness_mm !== undefined,
    r.ref, 'need complete package, interior, walls and tolerance');
  return result.data;
}

// One retail pack, with independently quoted inbound freight per order.
// Do not reuse an invoice from a different quantity or supplier by position.
export function warehousePairs(raw: string, book: { sku: string; lane: string; as_of: string },
  offers: ReadonlyMap<number, FactoryOffer>, original: Dims | undefined, schema: typeof PackageDimsCmSchema) {
  const groups = new Map<number, { current?: SheetRow; revised?: SheetRow }>();
  for (const r of rows(raw, 'resize_csv', offers.size * 2,
    'quote supplier sku port qty_pcs box role service outer_mm max_mm kg retail_usd fee_usd_per_pc pack_usd_per_pc tooling_usd ship_date valid_from valid_to',
    'inner wall tolerance', packageColumns)) {
    r.match('sku', book.sku);
    r.match('port', book.lane.slice(0, 5));
    const qty = r.num('qty_pcs', 10_000_000, 0, 1);
    const offer = offers.get(qty);
    requireQuote(offer && reference.safeParse(r.text('quote')).success, r.ref, 'unknown quantity or invalid quote');
    r.match('supplier', offer.id);
    requireQuote(/^(?:FBA US|amazon_fba_us)$/i.test(r.text('service')), r.ref, 'require Amazon US fulfillment');
    const ship = r.date('ship_date');
    requireQuote(ship >= book.as_of, r.ref, 'shipment before quote comparison');
    r.valid(book.as_of, ship);
    const key = cartonRole(r);
    const pair = groups.get(qty) ?? {};
    requireQuote(!pair[key], r.ref, 'repeated carton variant');
    pair[key] = r;
    groups.set(qty, pair);
  }
  const provenance = new Map<number, [number, number]>();
  let first: { pair: SheetRow; dims: Dims; nextBox: string; basis: string } | undefined;
  for (const [qty, offer] of offers) {
    const { current: a, revised: b } = groups.get(qty) ?? {};
    requireQuote(a && b, 'offers_csv[' + offer.row + ']', 'need both fulfillment variants');
    const dims = parcel(a, original, schema);
    for (const field of ['quote', 'service', 'ship_date', 'valid_from', 'valid_to']) b.match(field, a.text(field));
    if (a.has('inner')) requireQuote(JSON.stringify(edges(a, 'inner')) === JSON.stringify(edges(b, 'inner')) &&
      a.num('wall', 25, 6) === b.num('wall', 25, 6) && a.num('tolerance', 25, 6) === b.num('tolerance', 25, 6),
    b.ref, 'inconsistent fit');
    const box = a.text('box');
    if (offer.box) a.match('box', offer.box);
    const nextBox = b.text('box');
    requireQuote(box !== nextBox, b.ref, 'repeated carton ID');
    const before = edges(a, 'outer_mm');
    requireQuote(edges(a, 'max_mm').every((n, i) => n + 1e-8 >= before[i]! + dims.tolerance_mm), a.ref, 'current tolerance not covered');
    const change = cartonDelta(a, b);
    const weight = a.num('kg', 100, 8);
    requireQuote(weight === b.num('kg', 100, 8) && weight === dims.unit_weight_kg &&
      a.num('retail_usd', 1e5) === b.num('retail_usd', 1e5), b.ref, 'weight or retail mismatch');
    const fields = {
      sku: book.sku, box, channel: 'amazon_fba_us', currency: 'USD', basis: 'unit', current_mm: before.join('x'),
      outer_mm: edges(b, 'outer_mm', true).join('x'), max_mm: edges(b, 'max_mm').join('x'), weight: a.text('kg') + 'kg',
      retail: a.text('retail_usd'), current: a.text('fee_usd_per_pc'), target: b.text('fee_usd_per_pc'), change_usd: change,
      tooling_usd: b.text('tooling_usd'), ship_date: a.date('ship_date'), valid_from: a.date('valid_from'), valid_to: a.date('valid_to'),
    };
    const basis = JSON.stringify([fields, nextBox, dims]);
    requireQuote(!first || first.basis === basis, b.ref, 'use the same retail pack and fulfillment terms across MOQs');
    first ??= { pair: sheetRow(b.row, b.ref, fields), dims, nextBox, basis };
    provenance.set(qty, [a.row, b.row]);
  }
  requireQuote(first, 'resize_csv', 'missing warehouse pairs');
  return { ...first, provenance };
}
