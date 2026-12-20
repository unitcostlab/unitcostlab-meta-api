import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { timestamp } from '../internal/evidence-csv.js';
import type { NormalizedProduct, NormalizedVariant, SnapshotContext } from './schema.js';

const money = z.string().max(24).regex(/^\d{1,8}(?:\.\d{1,4})?$/);
const bps = z.number().int().min(0).max(9999);
const host = z.string().max(253).refine(h => !!normalizePublicDomain(h));
const currency = z.string().regex(/^[A-Z]{3}$/);
const amount = z.object({ currencyCode: currency, amount: money });
const productId = z.string().max(100).regex(/^gid:\/\/shopify\/Product\/\d+$/);
const variantId = z.string().max(100).regex(/^gid:\/\/shopify\/ProductVariant\/\d+$/);
const adminVariant = z.object({
  id: variantId,
  product: z.object({
    id: productId,
    status: z.enum(['ACTIVE', 'DRAFT', 'ARCHIVED', 'UNLISTED']),
    publishedOnPublication: z.boolean(),
  }),
  price: money,
  contextualPricing: z.object({ price: amount }).nullish(),
  availableForSale: z.boolean().nullish(),
  sellableOnlineQuantity: z.number().int().safe().nullish(),
  inventoryQuantity: z.number().int().safe().nullish(),
  inventoryItem: z.object({
    unitCost: amount.nullish(),
  }).nullish(),
});

// One authorized Admin GraphQL data.nodes result for the same online-store
// publication. The service never fetches Admin data or accepts shop credentials.
export const MerchantCheck = z.strictObject({
  captured_at: timestamp,
  market: z.string().trim().min(1).max(40),
  fee_bps: bps, minimum_margin_bps: bps, fixed_cost_minor: z.number().int().min(0).max(1e9),
  offer: z.strictObject({
    store_domain: host, market: z.string().regex(/^[A-Z]{2}$/), captured_at: timestamp,
    product_id: productId, variant_id: variantId, price: money, currency,
  }).optional(),
  data: z.object({
    shop: z.object({ primaryDomain: z.object({ host }), currencyCode: currency }),
    nodes: boundedArray(adminVariant, 6, 1),
  }),
}).superRefine((v, ctx) => {
  if (v.fee_bps + v.minimum_margin_bps >= 10000) ctx.addIssue({ code: 'custom', message: 'Fees and target margin must total less than 100%.' });
  if (new Set(v.data.nodes.map(n => n.id)).size !== v.data.nodes.length) ctx.addIssue({ code: 'custom', message: 'Duplicate Admin variant ID.' });
  if (v.offer && v.data.nodes.length !== 1) ctx.addIssue({ code: 'custom', message: 'Supply one Admin node for the proposed offer.' });
  const seen = new Map<string, string>();
  for (const { product: p } of v.data.nodes) {
    const state = p.status + '/' + p.publishedOnPublication;
    if (seen.has(p.id) && seen.get(p.id) !== state) ctx.addIssue({ code: 'custom', message: 'Conflicting Admin publication evidence.' });
    seen.set(p.id, state);
  }
});

const shortId = (gid: string) => gid.slice(gid.lastIndexOf('/') + 1);

export function adminAvailability(node: z.output<typeof adminVariant>) {
  if (node.product.status !== 'ACTIVE' || !node.product.publishedOnPublication ||
      node.availableForSale === false || (node.sellableOnlineQuantity != null && node.sellableOnlineQuantity <= 0)) return false;
  if (node.inventoryQuantity == null || node.inventoryQuantity <= 0 ||
      node.availableForSale !== true && node.sellableOnlineQuantity == null) return null;
  return true;
}

function byVariant(products: NormalizedProduct[]) {
  const rows = new Map<string, { product?: string; variant: NormalizedVariant }>();
  for (const p of products) {
    for (const v of p.variants) {
      if (v.identity === 'id') rows.set(v.key, { product: p.id, variant: v });
    }
  }
  return rows;
}

export function merchantActions(
  check: z.output<typeof MerchantCheck>, baseline: NormalizedProduct[], current: NormalizedProduct[],
  before: SnapshotContext | undefined, after: SnapshotContext | undefined, complete: boolean, adminOnly = false,
) {
  const { data: { shop, nodes }, fixed_cost_minor, minimum_margin_bps, fee_bps, offer } = check;
  const prior = byVariant(baseline), latest = byVariant(current);
  const visible = new Set(current.map(p => p.id));
  const admin = Date.parse(check.captured_at), observed = Date.parse(after?.captured_at ?? '');
  const now = Date.now();
  const site = normalizePublicDomain(shop.primaryDomain.host);
  const scope = (adminOnly ? [after] : [before, after]).every(ctx => ctx?.store_domain && normalizePublicDomain(ctx.store_domain) === site &&
    ctx.market?.toUpperCase() === check.market.toUpperCase() && ctx.currency === shop.currencyCode);
  const fresh = (adminOnly || before?.captured_at && Date.parse(before.captured_at) < observed) && observed <= now && admin <= now &&
    Math.max(now - observed, now - admin) <= 86_400_000 && Math.abs(admin - observed) <= 3600_000;

  return nodes.map((node, index) => {
    const product_id = shortId(node.product.id), variant_id = shortId(node.id);
    const id = { index, product_id, variant_id };
    const stop = (reason: string) => ({ ...id, action: 'RECHECK' as const, reason });
    if (!scope || !supportedCurrencies.has(shop.currencyCode)) return stop('STORE_MARKET_OR_CURRENCY');
    if (!fresh) return stop(adminOnly ? 'REFRESH_ADMIN_OBSERVATION' : 'REFRESH_BOTH_WITHIN_ONE_HOUR');
    const a = prior.get(variant_id), b = latest.get(variant_id);
    const hidden = node.product.status !== 'ACTIVE' || !node.product.publishedOnPublication;
    const marketPrice = node.contextualPricing?.price;
    if (marketPrice && marketPrice.currencyCode !== shop.currencyCode) return stop('MARKET_PRICE_CURRENCY');
    const listed = Number(marketPrice?.amount ?? node.price);
    if (adminOnly) {
      if (offer) {
        if (offer.product_id !== node.product.id || offer.variant_id !== node.id) return stop('PRODUCT_VARIANT_BINDING');
        if (normalizePublicDomain(offer.store_domain) !== site || offer.market !== check.market.toUpperCase() ||
            offer.currency !== shop.currencyCode) return stop('OFFER_STORE_MARKET_OR_CURRENCY');
        const draft = Date.parse(offer.captured_at);
        if (draft > now || now - draft > 86_400_000 || Math.abs(admin - draft) > 3600_000) return stop('REFRESH_ADMIN_AND_OFFER');
      }
      if (hidden) return stop('CHECK_MARKET_VISIBILITY');
      if (adminAvailability(node) !== true) return stop('VERIFY_SELLABLE_STOCK');
      if (!marketPrice) return stop('CHECK_CONTEXTUAL_PRICE');
    } else if (!a || a.product !== product_id || (b && b.product !== product_id)) {
      return stop('PRODUCT_VARIANT_BINDING');
    } else if (!b) {
      if (!complete) return stop('COMPLETE_BOTH_CATALOGS');
      if (hidden && visible.has(product_id)) return stop('PUBLICATION_CONFLICT');
      if (node.product.publishedOnPublication || !['ARCHIVED', 'DRAFT'].includes(node.product.status)) return stop('CHECK_MARKET_VISIBILITY');
      return { ...id, action: 'PAUSE_PROMOTION' as const, reason: node.product.status };
    } else {
      if (hidden) return stop('PUBLICATION_CONFLICT');
      if (listed !== b.variant.price) return stop('ADMIN_PRICE_DIFFERS');
      if (b.variant.available !== true || node.inventoryQuantity == null || node.inventoryQuantity <= 0 ||
          adminAvailability(node) === false) return stop('VERIFY_SELLABLE_STOCK');
    }
    const cost = node.inventoryItem?.unitCost;
    if (!cost || cost.currencyCode !== shop.currencyCode) return stop('UNIT_COST_OR_CURRENCY');
    const scale = currencyScale(shop.currencyCode);
    const proposed = offer ? Number(offer.price) : listed;
    const amounts = [Number(cost.amount), listed, proposed, ...(a ? [a.variant.price] : [])];
    if (amounts.some(v => Math.round(v * scale) / scale !== v)) return stop('MINOR_UNIT_PRECISION');
    const total = Math.round(Number(cost.amount) * scale) + fixed_cost_minor;
    // Round up once, including currencies with four minor-unit digits.
    const retained = BigInt(10000 - fee_bps - minimum_margin_bps);
    const floor = Number((BigInt(total) * 10000n + retained - 1n) / retained);
    if (!Number.isSafeInteger(floor)) return stop('PRICE_OUT_OF_RANGE');
    const price = Math.round(proposed * scale);
    return {
      ...id, action: price < floor ? 'HOLD_BELOW_FLOOR' as const : 'WITHIN_FLOOR' as const,
      currency: shop.currencyCode, price_minor: price,
      ...(a ? { old_price_minor: Math.round(a.variant.price * scale) }
        : { listed_minor: Math.round(listed * scale), basis: offer ? 'PROPOSED_OFFER' : 'ADMIN_CURRENT_PRICE' }),
      floor_minor: floor, raise_by_minor: Math.max(0, floor - price),
    };
  });
}
