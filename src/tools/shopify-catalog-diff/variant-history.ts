import { z } from 'zod';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { requireEvidence, rows, timestamp } from '../internal/evidence-csv.js';
import type { ProductSnapshot, SnapshotContext } from './schema.js';

const id = (kind: string) => {
  const prefix = 'gid://shopify/' + kind + '/';
  return z.string().max(100).transform(v => v.startsWith(prefix) ? v.slice(prefix.length) : v)
    .pipe(z.string().regex(/^\d+$/));
};
const price = z.string().max(32).regex(/^\d+(?:\.\d{1,4})?$/).refine(v => Number(v) <= 10_000_000);
const history = z.object({
  product_id: id('Product'), variant_id: id('ProductVariant'),
  valid_from: timestamp, valid_to: timestamp.optional(),
  store_domain: z.string().max(253), market: z.string().max(40), currency: z.string().regex(/^[A-Z]{3}$/),
  price, compare_at_price: price.optional(),
  available: z.string().regex(/^(?:true|false|1|0)$/i).transform(v => /^(?:1|true)$/i.test(v)).optional(),
});

// As-of join on [valid_from, valid_to). Historical prices never establish
// scope completeness. Names and handles are display labels from the current observation.
export function variantHistory(raw: string, before: SnapshotContext | undefined, after: SnapshotContext | undefined,
  current: ProductSnapshot[] | undefined) {
  const path = 'baseline_products';
  requireEvidence(before?.captured_at && before.complete !== true && after?.captured_at && after.store_domain &&
    after.market && after.currency && current?.length, path,
    'Supply a target baseline_context.captured_at and a dated same-store, market and currency current snapshot. Do not mark history complete.');
  const at = Date.parse(before.captured_at);
  const latest = Date.parse(after.captured_at);
  const host = normalizePublicDomain(after.store_domain);
  const all = rows(path, raw, history, 500, {
    dbt_valid_from: 'valid_from', dbt_valid_to: 'valid_to', id: 'variant_id', variant_price: 'price',
    available_for_sale: 'available',
  });
  const intervals = new Map<string, Array<{ start: number; end: number; index: number }>>();
  const parents = new Map<string, string>();
  const selection = new Map<string, number>();
  const active = new Map<string, number>();
  for (const [index, row] of all.entries()) {
    const line = path + '.' + (index + 2);
    requireEvidence(normalizePublicDomain(row.store_domain) === host && row.currency === after.currency &&
      row.market.toUpperCase() === after.market.toUpperCase(), line, 'History row does not match the current shop, market and currency.');
    requireEvidence(!parents.has(row.variant_id) || parents.get(row.variant_id) === row.product_id, line, 'Variant changed product.');
    parents.set(row.variant_id, row.product_id);
    const start = Date.parse(row.valid_from), end = row.valid_to ? Date.parse(row.valid_to) : Infinity;
    requireEvidence(start < end, line, 'Invalid validity interval.');
    const prior = intervals.get(row.variant_id) ?? [];
    prior.push({ start, end, index });
    intervals.set(row.variant_id, prior);
    if (start <= at && at < end) selection.set(row.variant_id, index);
    if (start <= latest && latest < end) active.set(row.variant_id, index);
  }
  for (const list of intervals.values()) {
    list.sort((a, b) => a.start - b.start);
    for (let i = 1; i < list.length; i++) {
      requireEvidence(list[i - 1]!.end <= list[i]!.start, path + '.' + (list[i]!.index + 2), 'Overlapping variant history.');
    }
  }
  const products: ProductSnapshot[] = [];
  const lines: number[] = [];
  let matched = 0;
  for (const p of current) {
    const variants: ProductSnapshot['variants'] = [];
    for (const v of p.variants) {
      if (!v.id || !p.id) continue;
      requireEvidence(!parents.has(v.id) || parents.get(v.id) === p.id, path, 'History variant does not belong to the current product.');
      const now = active.get(v.id);
      if (now !== undefined) {
        const check = all[now]!;
        requireEvidence(Number(check.price) === Number(v.price) &&
          (check.available === undefined || v.available == null || v.available === check.available) &&
          (check.compare_at_price === undefined || v.compare_at_price === undefined ||
            Number(check.compare_at_price) === Number(v.compare_at_price)), path + '.' + (now + 2),
        'An interval covering the current capture contradicts its observed values.');
      }
      const index = selection.get(v.id);
      if (index === undefined) continue;
      const point = all[index]!;
      variants.push({ id: v.id, title: v.title, price: point.price, compare_at_price: point.compare_at_price, available: point.available });
      matched++;
      if (lines.length < 6) lines.push(index + 2);
    }
    if (variants.length) products.push({ id: p.id, handle: p.handle, title: p.title, variants });
  }
  requireEvidence(matched, path, 'No confirmed product and variant price covers the requested instant.');
  return {
    rows: products, context: { store_domain: host!, market: after.market, currency: after.currency,
      ...before, complete: false },
    history: { as_of: before.captured_at, rows: all.length, matched, source_lines: lines,
      uncovered_intervals: intervals.size - selection.size, historical_only: selection.size - matched },
  };
}
