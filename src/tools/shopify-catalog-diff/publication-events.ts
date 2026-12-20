import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { requireEvidence, timestamp } from '../internal/evidence-csv.js';
import type { ProductSnapshot, SnapshotContext } from './schema.js';

// This is an envelope around existing Shopify deliveries, not a new
// Shopify history API. Only Online Store, base shop prices, no conversions.
export const EventArchive = z.strictObject({
  events: boundedArray(z.record(z.unknown()), 128, 1),
}).describe('Existing Online Store Shopify products/create or products/update deliveries. Supply {headers,body} or EventBridge detail.metadata and detail.payload. Keep topic, shop domain, event ID and triggered-at headers only. No tokens or signatures. Set baseline_context.captured_at and currency.');

const digits = z.string().regex(/^[1-9]\d{0,29}$/);
const id = z.union([digits, z.number().int().safe().positive()]).transform(String);
const gid = (kind: string) => z.string().max(100).transform(value => {
  const prefix = 'gid://shopify/' + kind + '/';
  return value.startsWith(prefix) ? value.slice(prefix.length) : '';
}).pipe(digits);
const handle = z.string().trim().min(1).max(180);
const title = z.string().trim().min(1).max(200);
const price = z.string().max(24).regex(/^\d+(?:\.\d{1,4})?$/).transform(Number)
  .refine(value => value <= 10_000_000);
const topic = z.enum(['products/create', 'products/update']);
const headers = z.object({
  'X-Shopify-Topic': topic, 'X-Shopify-Shop-Domain': z.string().max(253),
  'X-Shopify-Triggered-At': timestamp, 'X-Shopify-Event-Id': z.string().min(1).max(128),
});
const payload = z.object({
  id, admin_graphql_api_id: gid('Product').optional(), title, handle,
  published_scope: z.literal('web'), published_at: timestamp.nullable(), updated_at: timestamp,
  status: z.enum(['active', 'draft', 'archived', 'unlisted']),
  variants: boundedArray(z.object({
    id, product_id: id, admin_graphql_api_id: gid('ProductVariant').optional(),
    title: z.string().max(120), price,
  }), 50, 1),
  variant_gids: boundedArray(z.object({ admin_graphql_api_id: gid('ProductVariant') }), 50).optional(),
});
const delivery = z.union([
  z.strictObject({ headers, body: payload }),
  z.object({ detail: z.object({ metadata: headers, payload }) })
    .transform(({ detail }) => ({ headers: detail.metadata, body: detail.payload })),
]);
const page = z.object({ hasNextPage: z.boolean(), hasPreviousPage: z.boolean() });
const adminProduct = z.object({
  id: gid('Product'), handle, title, updatedAt: timestamp, publishedAt: timestamp.nullable(),
  status: z.enum(['ACTIVE', 'DRAFT', 'ARCHIVED', 'UNLISTED']), publishedOnPublication: z.boolean(),
  resourcePublicationsV2: z.object({ pageInfo: page, nodes: boundedArray(z.object({
    publication: z.object({ id: gid('Publication') }), isPublished: z.boolean(),
  }), 50) }),
  variants: z.object({ pageInfo: page, nodes: boundedArray(z.object({
    id: gid('ProductVariant'), price, title: z.string().max(120), availableForSale: z.boolean().optional(),
  }), 50, 1) }),
});
const admin = z.strictObject({
  shop: z.object({
    myshopifyDomain: z.string().max(253).regex(/^[a-z0-9-]+\.myshopify\.com$/),
    primaryDomain: z.object({ host: z.string().max(253) }),
    currencyCode: z.string().refine(c => supportedCurrencies.has(c)),
  }),
  publication: z.object({ id: gid('Publication'), name: z.literal('Online Store') }),
  products: z.object({ pageInfo: page, nodes: boundedArray(adminProduct, 150) }),
});

const complete = (p: z.output<typeof page>) => !p.hasPreviousPage && !p.hasNextPage;
const instant = (value: string | null) => value === null ? null : Date.parse(value);
type Change = z.output<typeof payload>;
type Status = 'WITHDRAWN' | 'REPUBLISHED' | 'LISTED' | 'PUBLISHED' | 'UNPUBLISHED' | 'RECHECK';
type Row = {
  product_id: string; variant_id: string; status: Status; reason?: string;
  prior_event_at: string | null; last_event_at: string; original_price: number | null;
  current_admin_price: number | null; withdrawn_observed_at?: string; republished_at?: string;
};

export function replayPublications(archive: z.output<typeof EventArchive>, raw: unknown,
  before?: SnapshotContext, after?: SnapshotContext) {
  const { shop, products, publication } = admin.parse(raw);
  const host = normalizePublicDomain(shop.primaryDomain.host);
  const currency = shop.currencyCode;
  const oldPath = 'baseline_products.events', newPath = 'current_products.data.products';
  requireEvidence(host && before?.captured_at && after?.captured_at && before.currency === currency &&
    [before, after].every(c => (!c.store_domain || normalizePublicDomain(c.store_domain) === host) &&
      (!c.market || c.market === 'SHOP_BASE') && (!c.currency || c.currency === currency) &&
      c.complete !== true && !c.array_scope), oldPath,
    'Supply both capture times and the original base currency. Match the online shop and omit catalog completeness claims.');
  const cut = Date.parse(before.captured_at), end = Date.parse(after.captured_at), now = Date.now();
  requireEvidence(cut < end && end <= now, newPath, 'Expected the reference time before the current capture.');
  const scale = currencyScale(currency);
  const parent = new Map<string, string>();
  function bind(productId: string, variantId: string, value: number, path: string) {
    requireEvidence(!parent.has(variantId) || parent.get(variantId) === productId, path, 'Variant changed parent.');
    requireEvidence(Math.round(value * scale) / scale === value, path, 'Unsupported price precision.');
    parent.set(variantId, productId);
  }
  const seen = new Set<string>();
  const created = new Map<string, Change>();
  const history = new Map<string, Change[]>();
  for (const [index, item] of archive.events.entries()) {
    const path = oldPath + '.' + index;
    const { headers: h, body: b } = delivery.parse(item);
    const key = h['X-Shopify-Event-Id'], sent = Date.parse(h['X-Shopify-Triggered-At']);
    const updated = Date.parse(b.updated_at), published = instant(b.published_at);
    requireEvidence(!seen.has(key) && h['X-Shopify-Shop-Domain'] === shop.myshopifyDomain &&
      (!b.admin_graphql_api_id || b.admin_graphql_api_id === b.id), path, 'Duplicate event or mismatched shop/product.');
    requireEvidence(updated <= sent && sent <= end && (published === null || published <= updated && b.status === 'active'),
      path, 'Unconfirmed or scheduled publication, or invalid event timing.');
    seen.add(key);
    if (h['X-Shopify-Topic'] === 'products/create') {
      requireEvidence(!created.has(b.id), path, 'Duplicate product creation.');
      created.set(b.id, b);
    }
    const ids = new Set<string>();
    for (const v of b.variants) {
      requireEvidence(v.product_id === b.id && !ids.has(v.id) && (!v.admin_graphql_api_id || v.admin_graphql_api_id === v.id),
        path, 'Duplicate or conflicting event variant.');
      ids.add(v.id);
      bind(b.id, v.id, v.price, path);
    }
    if (b.variant_gids) {
      const gids = new Set(b.variant_gids.map(v => v.admin_graphql_api_id));
      requireEvidence(gids.size === b.variant_gids.length && ids.size === gids.size &&
        b.variants.every(v => gids.has(v.id)), path, 'Incomplete variant payload.');
    }
    const events = history.get(b.id) ?? [];
    events.push(b);
    history.set(b.id, events);
  }
  const current = new Map<string, z.output<typeof adminProduct>>();
  const handles = new Set<string>();
  for (const p of products.nodes) {
    requireEvidence(!current.has(p.id) && !handles.has(p.handle) && Date.parse(p.updatedAt) <= end &&
      (!p.publishedAt || Date.parse(p.publishedAt) <= Date.parse(p.updatedAt)), newPath, 'Duplicate or future Admin product.');
    current.set(p.id, p);
    handles.add(p.handle);
    const ids = new Set<string>();
    for (const v of p.variants.nodes) {
      requireEvidence(!ids.has(v.id), newPath, 'Duplicate Admin variant.');
      ids.add(v.id);
      bind(p.id, v.id, v.price, newPath);
    }
  }

  const rows: Row[] = [], baseline: ProductSnapshot[] = [], latest: ProductSnapshot[] = [];
  const withdrawn = new Set<string>();
  const full = after.complete !== false && before.complete !== false && complete(products.pageInfo) && products.nodes.every(p =>
    complete(p.variants.pageInfo) && complete(p.resourcePublicationsV2.pageInfo));
  const counts: Record<Status, number> = { WITHDRAWN: 0, REPUBLISHED: 0, LISTED: 0, PUBLISHED: 0, UNPUBLISHED: 0, RECHECK: 0 };
  for (const [product_id, list] of history) {
    list.sort((a, b) => Date.parse(a.updated_at) - Date.parse(b.updated_at));
    requireEvidence(!created.has(product_id) || created.get(product_id) === list[0], oldPath, 'Product update precedes creation.');
    const prior = list.findLast(b => Date.parse(b.updated_at) <= cut);
    const last = list.at(-1)!, p = current.get(product_id);
    let removed: string | undefined, restored: string | undefined;
    let uncertain = false;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1]!, b = list[i]!;
      requireEvidence(Date.parse(a.updated_at) < Date.parse(b.updated_at), oldPath, 'Conflicting event times.');
      if (!a.published_at && b.published_at) {
        requireEvidence(Date.parse(b.published_at) > Date.parse(a.updated_at), oldPath, 'Republication precedes an unpublished observation.');
      }
      if (Date.parse(b.updated_at) <= cut) continue;
      // A shifted publication date without the intervening withdrawal,
      // or an effective date preceding the cut but no contemporaneous
      // price, is not a continuous history.
      if (b.published_at && (a.published_at ? instant(a.published_at) !== instant(b.published_at)
        : Date.parse(b.published_at) <= cut)) uncertain = true;
      if (a.published_at && !b.published_at) { removed = b.updated_at; restored = undefined; }
      if (removed && !a.published_at && b.published_at) restored = b.published_at;
    }
    const priorVariants = new Map(prior?.variants.map(v => [v.id, v]));
    const lastVariants = new Map(last.variants.map(v => [v.id, v]));
    const observed = new Map(p?.variants.nodes.map(v => [v.id, v]));
    const ids = new Set([...priorVariants.keys(), ...lastVariants.keys(), ...observed.keys()]);
    const channels = p?.resourcePublicationsV2.nodes.filter(r => r.publication.id === publication.id) ?? [];
    const bound = channels.length === 1 ? channels[0]!.isPublished === p?.publishedOnPublication
      : channels.length === 0 && p?.publishedOnPublication === false;
    const comparable = prior && p && Date.parse(last.updated_at) === Date.parse(p.updatedAt) &&
      instant(last.published_at) === instant(p.publishedAt) && p.publishedOnPublication === !!last.published_at &&
      p.status === last.status.toUpperCase() && p.handle === last.handle;
    const identity = prior && list.filter(b => Date.parse(b.updated_at) >= Date.parse(prior.updated_at))
      .every(b => b.variants.length === ids.size && b.variants.every(v => ids.has(v.id)));
    const equalPrices = observed.size === ids.size && [...ids].every(key => lastVariants.has(key) &&
      lastVariants.get(key)?.price === observed.get(key)?.price);
    const reason = !prior ? 'NO_EVENT_AT_REFERENCE' : !p ? 'ADMIN_PRODUCT_MISSING'
      : now - end > 86_400_000 ? 'REFRESH_ADMIN' : !full ? 'INCOMPLETE_ADMIN_PAGE'
      : !bound ? 'CHECK_PUBLICATION_ID' : uncertain ? 'MISSING_PUBLICATION_TRANSITION'
      : !comparable ? 'PUBLICATION_OR_REVISION_CONFLICT' : !identity ? 'VARIANT_SET_CHANGED'
      : !equalPrices ? 'VARIANT_PRICE_OR_ID_CONFLICT' : undefined;
    const status: Status = reason ? 'RECHECK' : last.published_at
      ? restored ? 'REPUBLISHED' : prior?.published_at ? 'LISTED' : 'PUBLISHED'
      : prior?.published_at && removed ? 'WITHDRAWN' : 'UNPUBLISHED';
    if (status === 'WITHDRAWN') withdrawn.add(product_id);
    for (const variant_id of ids) {
      counts[status]++;
      rows.push({ product_id, variant_id, status, reason, prior_event_at: prior?.updated_at ?? null,
        last_event_at: last.updated_at, original_price: prior?.published_at ? priorVariants.get(variant_id)?.price ?? null : null,
        current_admin_price: observed.get(variant_id)?.price ?? null, withdrawn_observed_at: removed, republished_at: restored });
    }
    if (reason || !p || !prior) continue;
    if (prior.published_at) baseline.push({ id: product_id, title: prior.title, handle: prior.handle,
      variants: prior.variants.map(v => ({ id: v.id, title: v.title, price: v.price })) });
    if (p.publishedOnPublication) latest.push({ id: product_id, title: p.title, handle: p.handle,
      variants: p.variants.nodes.map(v => ({ id: v.id, title: v.title, price: v.price, available: v.availableForSale })) });
  }
  // Expose bounded evidence, prioritizing unresolved and withdrawn rows.
  const priority = { RECHECK: 0, WITHDRAWN: 1, REPUBLISHED: 2, PUBLISHED: 3, LISTED: 4, UNPUBLISHED: 5 };
  rows.sort((a, b) => priority[a.status] - priority[b.status]);
  const context: SnapshotContext = { store_domain: host, market: 'SHOP_BASE', currency, complete: false };
  return {
    baseline_products: baseline, current_products: latest,
    baseline_context: { ...context, captured_at: before.captured_at },
    current_context: { ...context, captured_at: after.captured_at },
    channel_withdrawals: withdrawn,
    publication_review: {
      publication_id: publication.id, channel: publication.name, as_of: before.captured_at,
      admin_pages_complete: full, events: archive.events.length, variant_counts: counts,
      admin_products_without_events: products.nodes.filter(p => !history.has(p.id)).length,
      lines: rows.slice(0, 8), omitted_lines: Math.max(0, rows.length - 8),
    },
  };
}
