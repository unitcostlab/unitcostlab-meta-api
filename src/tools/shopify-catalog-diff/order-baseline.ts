import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { requireEvidence, timestamp } from '../internal/evidence-csv.js';
import type { VariantCheck } from './direct-variant.js';
import type { NormalizedProduct, ProductSnapshot, SnapshotContext } from './schema.js';

// A minimal Admin GraphQL selection. Never collect names, addresses, order IDs,
// access links, customer IDs or shop tokens. Do not pass order data to the page.
export const PriorOrder = z.strictObject({
  data: z.record(z.unknown()), extensions: z.record(z.unknown()).optional(),
}).describe('Redacted Admin GraphQL data.shop.primaryDomain.host and data.order: createdAt,sourceName,test,edited,cancelledAt,displayFinancialStatus,presentmentCurrencyCode,shippingAddress{countryCodeV2},lineItems{pageInfo{hasPreviousPage hasNextPage} nodes{title variantTitle product{id handle} variant{id product{id}} originalUnitPriceSet{presentmentMoney{amount currencyCode}}}}. Up to six lines. No personal data.');

const product = z.string().max(100).regex(/^gid:\/\/shopify\/Product\/\d+$/);
const currency = z.string().regex(/^[A-Z]{3}$/).refine(c => supportedCurrencies.has(c));
const line = z.strictObject({
  title: z.string().trim().min(1).max(200),
  variantTitle: z.string().trim().max(120).nullish(),
  product: z.strictObject({ id: product, handle: z.string().regex(/^[a-z0-9-]{1,180}$/) }),
  variant: z.strictObject({
    id: z.string().max(100).regex(/^gid:\/\/shopify\/ProductVariant\/\d+$/),
    product: z.strictObject({ id: product }),
  }),
  originalUnitPriceSet: z.strictObject({ presentmentMoney: z.strictObject({
    amount: z.string().max(24).regex(/^\d+(?:\.\d{1,4})?$/), currencyCode: currency,
  }) }),
});
const orderSelection = z.strictObject({
  shop: z.strictObject({ primaryDomain: z.strictObject({ host: z.string().max(253) }) }),
  order: z.strictObject({
    createdAt: timestamp, sourceName: z.literal('web'), test: z.literal(false), edited: z.literal(false),
    cancelledAt: z.null(), displayFinancialStatus: z.literal('PAID'), presentmentCurrencyCode: currency,
    shippingAddress: z.strictObject({ countryCodeV2: z.string().regex(/^[A-Z]{2}$/) }),
    lineItems: z.strictObject({
      pageInfo: z.strictObject({ hasPreviousPage: z.literal(false), hasNextPage: z.literal(false) }),
      nodes: boundedArray(line, 6, 1),
    }),
  }),
});

const shortId = (gid: string) => gid.slice(gid.lastIndexOf('/') + 1);

export function orderBaseline(raw: z.output<typeof PriorOrder>) {
  const { order, shop } = orderSelection.parse(raw.data);
  const host = normalizePublicDomain(shop.primaryDomain.host);
  const path = 'baseline_products.data.order';
  requireEvidence(host, path, 'Missing public shop domain.');
  const products = new Map<string, ProductSnapshot>();
  const handles = new Set<string>(), variants = new Set<string>();
  const code = order.presentmentCurrencyCode;
  const scale = currencyScale(code);
  for (const [i, item] of order.lineItems.nodes.entries()) {
    const at = path + '.lineItems.nodes.' + i;
    const { product, variant } = item;
    const { amount, currencyCode } = item.originalUnitPriceSet.presentmentMoney;
    const value = Number(amount);
    requireEvidence(currencyCode === code && value > 0 && value <= 10_000_000 && Math.round(value * scale) / scale === value,
      at, 'Check original unit price, currency or precision.');
    requireEvidence(variant.product.id === product.id && !variants.has(variant.id), at, 'Wrong product or duplicate order variant.');
    variants.add(variant.id);
    let row = products.get(product.id);
    if (!row) {
      requireEvidence(!handles.has(product.handle), at, 'Handle belongs to multiple products.');
      handles.add(product.handle);
      row = { id: shortId(product.id), handle: product.handle, title: item.title, variants: [] };
      products.set(product.id, row);
    }
    requireEvidence(product.handle === row.handle, at, 'Conflicting product handles.');
    // Only the order's original unit price is historical. Product relationships
    // are present-day identity evidence. Prior stock and promotions are unknown.
    row.variants.push({ id: shortId(variant.id), title: item.variantTitle || item.title.slice(0, 120), price: amount });
  }
  const context: SnapshotContext = { store_domain: host, currency: code, market: order.shippingAddress.countryCodeV2,
    captured_at: order.createdAt, complete: false };
  return { rows: [...products.values()], context, history: undefined };
}

export function orderComparisons(before: NormalizedProduct[], current: NormalizedProduct[], scope: SnapshotContext,
  direct?: VariantCheck) {
  const observed = new Map(current.map(p => [p.id, p]));
  return {
    basis: 'SHOPIFY_ORDER_ORIGINAL_UNIT' as const, ordered_at: scope.captured_at!, currency: scope.currency!,
    destination_country: scope.market!,
    lines: before.flatMap(p => p.variants.map(prior => {
      const match = observed.get(p.id)?.variants.find(v => v.key === prior.key);
      const page = direct && direct.product_id === p.id && direct.variant_id === prior.key ? direct : undefined;
      return { product_id: p.id!, variant_id: prior.key, original_price: prior.price,
        current_price: match?.price ?? page?.price ?? null,
        status: page?.status ?? (match ? 'OBSERVED' as const : 'MISSING_FROM_CAPTURE' as const) };
    })),
  };
}
