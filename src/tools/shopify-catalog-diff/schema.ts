import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { currencyScale } from '../../core/currency.js';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { checkedInput, timestamp } from '../internal/evidence-csv.js';
import { decimalInput } from '../cn-us-landed-cost/schema.js';
import { MerchantCheck, type merchantActions } from './merchant-check.js';
import type { VariantCheck } from './direct-variant.js';
import { variantHistory } from './variant-history.js';
import { orderBaseline, PriorOrder, type orderComparisons } from './order-baseline.js';
import { EventArchive, replayPublications } from './publication-events.js';

const Domain = z.string().trim().min(3).max(253).refine((s) => normalizePublicDomain(s) !== null, {
  message: 'Provide a public domain without credentials or a custom port.',
});
const idFor = (kind: 'Product' | 'ProductVariant') => {
  const prefix = 'gid://shopify/' + kind + '/';
  return z.union([z.string().trim().min(1).max(100), z.number().int().safe().nonnegative()])
    .transform((value, ctx) => {
      const id = String(value);
      if (!id.startsWith('gid://')) return id;
      if (id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length))) return id.slice(prefix.length);
      ctx.addIssue({ code: 'custom', message: 'Expected ' + prefix + '<numeric ID>.' });
      return z.NEVER;
    });
};
const Price = z.union([
  // Decimal validation stays exact on the server. JSON Schema multipleOf
  // rejects ordinary prices such as 19.99 in clients using binary division.
  decimalInput(0, 10_000_000, 4),
  z.string().trim().max(32).regex(/^\d+(?:\.\d{1,4})?$/).refine((v) => Number(v) <= 10_000_000),
]).describe('Amount in major currency units. Use a decimal point, no symbol or thousands separators.');

export const ShopifyVariantSnapshotSchema = z.object({
  id: idFor('ProductVariant').optional(),
  sku: z.string().trim().max(80).nullable().optional(),
  title: z.string().trim().max(120).default('Default Title'),
  price: Price,
  compare_at_price: z.union([Price, z.literal(''), z.null()]).optional(),
  available: z.boolean().nullable().optional().describe('Use null or omit for unobserved availability.'),
});
export const ShopifyProductSnapshotSchema = z.object({
  id: idFor('Product').optional().describe('Stable product ID. Send large IDs as strings, even after handle changes.'),
  handle: z.string().trim().min(1).max(180),
  title: z.string().trim().min(1).max(200),
  vendor: z.string().trim().max(120).nullable().optional(),
  product_type: z.string().trim().max(120).nullable().optional(),
  variants: boundedArray(ShopifyVariantSnapshotSchema, 50, 1),
});
export type ProductSnapshot = z.output<typeof ShopifyProductSnapshotSchema>;
type VariantSnapshot = ProductSnapshot['variants'][number];

export function variantKey(v: Pick<VariantSnapshot, 'id' | 'sku'> & { title?: string }): string {
  if (v.id !== undefined) return String(v.id);
  return v.sku ? `sku:${v.sku}` : `title:${(v.title || 'Default Title').toLowerCase()}`;
}

// Reject ambiguity before billing. Silently discarding a row would manufacture removals.
export const ProductListSchema = boundedArray(ShopifyProductSnapshotSchema, 150).superRefine((rows, ctx) => {
  const handles = new Set<string>();
  const ids = new Set<string>();
  const shopifyIds = new Set<string>();
  for (const [i, p] of rows.entries()) {
    const handle = p.handle.toLowerCase();
    if (handles.has(handle) || (p.id !== undefined && ids.has(String(p.id)))) {
      ctx.addIssue({ code: 'custom', path: [i], message: 'Duplicate product ID or handle within the snapshot.' });
    }
    handles.add(handle);
    if (p.id !== undefined) ids.add(String(p.id));
    const keys = new Set<string>();
    for (const [j, v] of p.variants.entries()) {
      const key = variantKey(v);
      // Native numeric/GID variant identities are shop-wide. Legacy local
      // labels (e.g. "red") remain scoped to their parent product.
      if (v.id && /^\d+$/.test(v.id)) {
        if (shopifyIds.has(v.id)) ctx.addIssue({ code: 'custom', path: [i, 'variants', j], message: 'Duplicate Shopify variant ID.' });
        shopifyIds.add(v.id);
      }
      if (keys.has(key)) {
        ctx.addIssue({ code: 'custom', path: [i, 'variants', j], message: 'Ambiguous variant. Supply unique variant IDs.' });
      }
      keys.add(key);
    }
  }
});

const SnapshotContextSchema = z.strictObject({
  store_domain: Domain.optional(),
  shop: Domain.optional().describe('Shopify.shop from the public storefront. Keep the same myshopify.com identity for both dated, partial observations.'),
  market: z.string().trim().min(1).max(40).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  captured_at: timestamp.optional(),
  complete: z.boolean().optional().describe('Declare true only for a full same-scope export. Plain arrays lack completeness evidence by default.'),
  array_scope: z.literal('UNKNOWN').optional(),
});
export type SnapshotContext = z.infer<typeof SnapshotContextSchema>;

// Accept the caller's authorized Storefront API data.products directly. No
// store token, admin access or server-side cursor storage is needed.
// Accept standard GraphQL metadata, including Apollo's __typename. Cursors
// carry no evidence of completeness and are never echoed in a saved snapshot.
const graphType = z.string().optional();
const PageInfo = z.object({
  __typename: graphType, startCursor: z.string().nullish(), endCursor: z.string().nullish(),
  hasNextPage: z.boolean().optional(), hasPreviousPage: z.boolean().optional(),
});
const Currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const Money = z.object({ __typename: graphType, amount: Price, currencyCode: Currency });
function connection<T extends z.AnyZodObject>(node: T, min: number, max: number) {
  return z.object({
    __typename: graphType,
    pageInfo: PageInfo.optional(),
    nodes: boundedArray(node, max, min).optional(),
    edges: boundedArray(z.object({ __typename: graphType, cursor: z.string().optional(), node }), max, min).optional(),
  }).transform(({ pageInfo, nodes, edges }, ctx) => {
    if (!!nodes === !!edges) {
      ctx.addIssue({ code: 'custom', message: 'Supply either nodes or edges for this connection.' });
      return z.NEVER;
    }
    return { pageInfo, nodes: nodes ?? edges!.map(edge => edge.node!) };
  });
}
const StorefrontProducts = connection(ShopifyProductSnapshotSchema.omit({ variants: true }).extend({
  __typename: graphType,
  id: idFor('Product'),
  variants: connection(z.object({
    __typename: graphType,
    id: idFor('ProductVariant'),
    title: ShopifyVariantSnapshotSchema.shape.title,
    sku: ShopifyVariantSnapshotSchema.shape.sku,
    price: Money,
    compareAtPrice: Money.nullable().optional(),
    availableForSale: z.boolean().nullable().optional(),
  }), 1, 50),
}), 0, 150);
const Page = z.object({
  after: z.string().min(1).max(1024).nullish(), captured_at: timestamp,
  errors: boundedArray(z.unknown(), 0).optional(),
  data: z.object({
    shop: z.object({ primaryDomain: z.object({ host: Domain }) }),
    localization: z.object({ country: z.object({ isoCode: z.string().regex(/^[A-Z]{2}$/) }) }),
    products: StorefrontProducts,
  }),
});
const Products = z.union([ProductListSchema, StorefrontProducts, z.strictObject({
  pages: boundedArray(z.record(z.unknown()), 6, 1),
})]).describe('Array, Storefront data.products, or {pages:[{captured_at,after,data:{shop:{primaryDomain:{host}},localization:{country:{isoCode}},products}}]}. Use the same query, pass the actual after cursor, and request pageInfo on both levels.');

const completePage = (page?: z.output<typeof PageInfo>) =>
  page?.hasNextPage === false && page.hasPreviousPage === false;

function unpack(
  raw: z.output<typeof Products> | undefined, context: SnapshotContext | undefined, path: string, ctx: z.RefinementCtx,
): { rows?: ProductSnapshot[]; context?: SnapshotContext; history?: ReturnType<typeof variantHistory>['history'] } {
  if (!raw || Array.isArray(raw)) return { rows: raw, context };
  if ('pages' in raw) {
    const input = boundedArray(Page, 6, 1).safeParse(raw.pages);
    if (!input.success) {
      for (const issue of input.error.issues) ctx.addIssue({ ...issue, path: [path, 'pages', ...issue.path] });
      return { rows: [], context };
    }
    const pages = input.data, first = pages[0]!, last = pages.at(-1)!;
    const store = normalizePublicDomain(first.data.shop.primaryDomain.host)!;
    const market = first.data.localization.country.isoCode;
    const captured_at = last.captured_at;
    if ((context?.store_domain && normalizePublicDomain(context.store_domain) !== store) ||
        (context?.market && context.market.toUpperCase() !== market) ||
        (context?.captured_at && Date.parse(context.captured_at) !== Date.parse(captured_at))) {
      ctx.addIssue({ code: 'custom', path: [path], message: 'Page source conflicts with snapshot context.' });
    }
    const cursors = new Set<string>();
    for (const [i, page] of pages.entries()) {
      const prev = pages[i - 1];
      const info = prev?.data.products.pageInfo;
      if (normalizePublicDomain(page.data.shop.primaryDomain.host) !== store ||
          page.data.localization.country.isoCode !== market ||
          Date.parse(page.captured_at) < Date.parse(prev?.captured_at ?? first.captured_at) ||
          Date.parse(page.captured_at) - Date.parse(first.captured_at) > 900_000 ||
          (prev && (!page.after || cursors.has(page.after) || !info?.hasNextPage || info.endCursor !== page.after))) {
        ctx.addIssue({ code: 'custom', path: [path, 'pages', i], message: 'Store, market, capture window or pagination cursor mismatch.' });
      }
      if (page.after) cursors.add(page.after);
    }
    const nodes = pages.flatMap(page => page.data.products.nodes);
    if (nodes.length > 150) {
      ctx.addIssue({ code: 'custom', path: [path], message: 'Limit each capture to 150 products across pages.' });
      return { rows: [], context };
    }
    const bounded = pages.every(p => p.data.products.pageInfo?.hasPreviousPage !== undefined &&
      p.data.products.pageInfo.hasNextPage !== undefined);
    raw = { nodes, pageInfo: {
      hasPreviousPage: !!first.after || first.data.products.pageInfo?.hasPreviousPage !== false,
      hasNextPage: !bounded || last.data.products.pageInfo?.hasNextPage !== false,
    } };
    context = { ...context, store_domain: store, market, captured_at };
  }
  const currencies = new Set(context?.currency ? [context.currency] : []);
  const variantIds = new Set<string>();
  let complete = completePage(raw.pageInfo) && context?.complete !== false;
  const rows = raw.nodes.map((row) => {
    if (!completePage(row.variants.pageInfo)) complete = false;
    const variants = row.variants.nodes.map((v) => {
      if (variantIds.has(v.id)) ctx.addIssue({ code: 'custom', path: [path], message: 'Duplicate Storefront variant ID.' });
      variantIds.add(v.id);
      currencies.add(v.price.currencyCode);
      if (v.compareAtPrice) currencies.add(v.compareAtPrice.currencyCode);
      return {
        id: v.id, title: v.title, sku: v.sku, price: v.price.amount,
        compare_at_price: v.compareAtPrice === null ? null : v.compareAtPrice?.amount,
        available: v.availableForSale,
      };
    });
    return { ...row, variants };
  });
  if (currencies.size > 1) ctx.addIssue({ code: 'custom', path: [path], message: 'Mixed currencies inside this snapshot.' });
  const parsed = ProductListSchema.safeParse(rows);
  if (!parsed.success) {
    for (const e of parsed.error.issues) ctx.addIssue({ ...e, path: [path, 'nodes', ...e.path] });
  }
  return { rows: parsed.success ? parsed.data : [], context: { ...context, complete, currency: [...currencies][0] } };
}

export const ShopifyCatalogDiffInputBaseSchema = z.strictObject({
  verify_missing: z.literal(true).optional().describe('Authorize one direct GET for the first missing numeric variant. Supply comparable dated captures, or a single-line prior order and matching store_domain to check its product link without a current catalog. Never establishes permanent removal.'),
  merchant_check: z.record(z.unknown()).optional().describe('Own store only. {captured_at,market,fee_bps,minimum_margin_bps,fixed_cost_minor,data:{shop:{primaryDomain:{host},currencyCode},nodes:[{id,price,inventoryQuantity,inventoryItem:{unitCost:{amount,currencyCode}},product:{id,status,publishedOnPublication}}]}}. Up to six Admin variants, 24h max age. For a single Admin capture supply store_domain, omit both catalogs, request availableForSale or sellableOnlineQuantity and contextualPricing(context:{country:market}){price{amount currencyCode}}. Optional single offer {store_domain,market,captured_at,product_id,variant_id,price,currency} with matching GIDs within 1h.'),
  store_domain: Domain.optional().describe('For a store you may check. Without a current capture, fetch one public /products.json page, or one authorized product page for a single-line order. An Admin-only margin check stays offline.'),
  baseline_products: z.union([Products, PriorOrder, EventArchive, z.string().min(1).max(96_000).describe('Own variant history CSV/TSV: store_domain,market,currency,product_id,variant_id,valid_from,valid_to,price. Set baseline_context.captured_at.')]).optional(),
  baseline_context: SnapshotContextSchema.optional().describe('Copy current_context together with the previous compact_current_snapshot.'),
  current_products: z.union([Products, PriorOrder.describe('Only with events. Current Admin data.shop{myshopifyDomain primaryDomain{host} currencyCode}, publication{id name} and products{pageInfo nodes{id title handle status updatedAt publishedAt publishedOnPublication resourcePublicationsV2{pageInfo nodes{publication{id} isPublished}} variants{pageInfo nodes{id title price}}}}. Use the same Online Store publication ID. Set current_context.captured_at.')]).optional(),
  current_context: SnapshotContextSchema.optional().describe('Caller-declared scope. For live reads, capture time and coverage are determined by the service.'),
  limit: z.number().int().min(1).max(100).default(50).describe('Live product limit, a single bounded page.'),
  price_change_threshold_pct: z.number().finite().min(0).max(100).default(0.5),
  include_compact_snapshot: z.boolean().default(false).describe('Return whole products with their coverage context. Use true for the first caller-provided capture.'),
});

export const ShopifyCatalogDiffInputSchema = ShopifyCatalogDiffInputBaseSchema.transform((input, ctx) => checkedInput(ctx, () => {
  const prior = input.baseline_products;
  const raw = input.current_products;
  const archive = prior && typeof prior === 'object' && 'events' in prior;
  const snapshot = raw && 'data' in raw;
  let publication: ReturnType<typeof replayPublications> | undefined;
  if (archive || snapshot) {
    if (!archive || !snapshot || input.merchant_check || input.verify_missing || input.include_compact_snapshot) {
      ctx.addIssue({ code: 'custom', path: ['current_products'], message:
        'Pair product events with an authorized Admin product query. Do not mix with public or merchant checks or export a partial replay.' });
      return z.NEVER;
    }
    publication = replayPublications(prior, raw.data, input.baseline_context, input.current_context);
  }
  const current = unpack(snapshot ? undefined : raw, input.current_context, 'current_products', ctx);
  const order = prior && typeof prior === 'object' && 'data' in prior;
  const baseline = typeof prior === 'string'
    ? variantHistory(prior, input.baseline_context, current.context, current.rows)
    : order ? orderBaseline(prior) : unpack(archive ? undefined : prior, input.baseline_context, 'baseline_products', ctx);
  if (order) {
    const directOnly = !current.rows;
    const missingScope = !current.context?.store_domain || !current.context.market ||
      !current.context.currency || !current.context.captured_at;
    const scale = currencyScale(baseline.context!.currency!);
    const invalidRows = current.rows?.some(p => !p.id || !/^\d+$/.test(p.id) ||
      p.variants.some(v => !v.id || !/^\d+$/.test(v.id) || Math.round(Number(v.price) * scale) / scale !== Number(v.price)));
    if (input.baseline_context || input.merchant_check || invalidRows ||
        (!directOnly && missingScope) || (directOnly && (!input.verify_missing || !input.store_domain ||
          input.current_context || input.include_compact_snapshot ||
          baseline.rows?.length !== 1 || baseline.rows[0]!.variants.length !== 1))) {
      ctx.addIssue({ code: 'custom', path: ['baseline_products'], message:
        'Use a redacted order without baseline overrides. Supply a dated same-shop, country and currency catalog with numeric IDs and exact currency amounts or authorize a single-line link check.' });
      return z.NEVER;
    }
    if (directOnly) current.context = { ...baseline.context, captured_at: undefined };
  }
  const merchant = input.merchant_check && MerchantCheck.safeParse(input.merchant_check);
  if (merchant && !merchant.success) {
    for (const issue of merchant.error.issues) ctx.addIssue({ ...issue, path: ['merchant_check', ...issue.path] });
    return z.NEVER;
  }
  const adminOnly = !!merchant && !baseline.rows && !current.rows;
  if (adminOnly && merchant) {
    const { data: { shop }, captured_at, market } = merchant.data;
    if (!input.store_domain || normalizePublicDomain(input.store_domain) !== normalizePublicDomain(shop.primaryDomain.host) ||
        !/^[A-Z]{2}$/.test(market) || input.current_context || input.include_compact_snapshot) {
      ctx.addIssue({ code: 'custom', path: ['merchant_check'], message:
        'For one Admin capture match store_domain, use a country market, and omit catalog contexts and compact snapshots.' });
      return z.NEVER;
    }
    current.context = { store_domain: input.store_domain, market, captured_at, currency: shop.currencyCode, complete: false };
  }
  return {
    ...input, baseline_products: baseline.rows, current_products: current.rows,
    history: baseline.history, ...(order && { prior_order: true }),
    merchant_check: merchant?.data, ...(adminOnly && { admin_only: true }),
    baseline_context: baseline.context, current_context: current.context,
    ...publication,
  };
})).superRefine((v, ctx) => {
  const invalid = (key: string, message: string) => ctx.addIssue({ code: 'custom', path: [key], message });
  if (!v.store_domain && !v.current_products) invalid('current_products', 'Provide current_products or store_domain.');
  if (v.current_products && !v.baseline_products && (!v.include_compact_snapshot || !v.current_products.length)) {
    invalid('baseline_products', 'Supply both snapshots or set include_compact_snapshot=true to save the first nonempty observation.');
  }
  if (v.baseline_context && !v.baseline_products) invalid('baseline_context', 'A baseline context needs baseline_products.');
  const a = v.baseline_context, b = v.current_context;
  if (a?.shop || b?.shop) {
    if ((v.baseline_products && a?.shop !== b?.shop) || !v.current_products || v.merchant_check || v.history ||
        v.prior_order || v.publication_review) invalid('current_context', 'Use the same Shopify.shop on both public captures.');
    for (const c of [a, b]) {
      if (!c) continue;
      if (!c.store_domain || !c.shop || !/^[a-z0-9-]+\.myshopify\.com$/.test(c.shop) ||
          normalizePublicDomain(c.store_domain) !== c.store_domain ||
          (c.store_domain.endsWith('.myshopify.com') && c.store_domain !== c.shop) ||
          !c.captured_at || !c.currency || !c.market || !/^[A-Z]{2}$/.test(c.market) || c.complete !== false) {
        invalid('current_context', 'Keep the public domain, shop, market, currency, capture time and complete=false together.');
      }
    }
  }
  if (v.merchant_check && !v.admin_only && (!v.baseline_products || !v.current_products || v.merchant_check.offer)) {
    invalid('merchant_check', 'Supply both authorized captures, or use the Admin-only mode for one offer.');
  }
  if (v.verify_missing && (!v.baseline_products?.length || !v.current_products && !v.prior_order || v.merchant_check || v.history)) {
    invalid('verify_missing', 'Use two supplied captures without Admin evidence for a public direct recheck.');
  }
  for (const [key, item] of [['baseline_context', a], ['current_context', b]] as const) {
    if (item?.array_scope && item.complete) invalid(key, 'Unknown coverage conflicts with complete=true.');
    if (item?.captured_at && !(Date.parse(item.captured_at) <= Date.now())) invalid(key, 'Capture time must not be in the future.');
  }
  if (!v.current_products && !v.admin_only && !v.prior_order && (b?.captured_at || b?.complete !== undefined)) {
    invalid('current_context', 'Live coverage and capture time cannot be overridden.');
  }
  const domains = [v.store_domain, a?.store_domain, b?.store_domain].filter((s): s is string => !!s).map(normalizePublicDomain);
  if (new Set(domains).size > 1) invalid('store_domain', 'Store domains must match across snapshots.');
  if (v.baseline_products) {
    const parents = new Map<string, string>();
    for (const p of [...v.baseline_products, ...(v.current_products ?? [])]) {
      if (!p.id) continue;
      for (const row of p.variants) {
        if (!row.id || !/^\d+$/.test(row.id)) continue;
        if (parents.has(row.id) && parents.get(row.id) !== p.id) invalid('current_products', 'Variant ID changed parent product.');
        parents.set(row.id, p.id);
      }
    }
    for (const key of ['currency', 'market'] as const) {
      if (a?.[key]?.toUpperCase() !== b?.[key]?.toUpperCase()) {
        invalid('current_context', `Supply the same ${key} on both snapshots or leave it unspecified on both.`);
      }
    }
    if (a?.captured_at && Date.parse(a.captured_at) >= (b?.captured_at ? Date.parse(b.captured_at) : Date.now())) {
      invalid('baseline_context', 'The baseline must precede the current observation.');
    }
  }
});

export type ShopifyCatalogDiffInput = z.infer<typeof ShopifyCatalogDiffInputSchema>;

export interface NormalizedVariant {
  key: string;
  identity?: 'id' | 'sku' | 'title';
  referenceKnown?: boolean;
  title: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  available: boolean | null;
}

export interface NormalizedProduct {
  id?: string;
  handle: string;
  title: string;
  vendor: string | null;
  product_type: string | null;
  variants: NormalizedVariant[];
}

interface VariantEvent {
  handle: string;
  product_title: string;
  variant_key: string;
}
export interface PriceChangeItem extends VariantEvent {
  old_price: number;
  new_price: number;
  delta_amount: number;
  delta_pct: number | null;
  direction: 'INCREASE' | 'CUT';
  was_available: boolean | null;
  available: boolean | null;
}
export interface DiscountChangeItem extends VariantEvent {
  old_compare_at: number | null;
  new_compare_at: number | null;
  new_price: number;
  old_discount_pct: number;
  new_discount_pct: number;
  event: 'PROMO_STARTED' | 'PROMO_ENDED' | 'PROMO_CHANGED';
  basis: 'REFERENCE_ONLY' | 'PRICE_ONLY' | 'PRICE_AND_REFERENCE';
}
export interface AvailabilityChangeItem extends VariantEvent {
  event: 'STOCKOUT' | 'RESTOCK';
}
export type CatalogEvents = {
  new_products: Array<{ handle: string; title: string; min_price: number; variant_count: number }>;
  removed_products: Array<{ handle: string; title: string }>;
  handle_changes: Array<{ id: string; old_handle: string; new_handle: string }>;
  variant_changes: Array<{ handle: string; variant_key: string; event: 'ADDED' | 'REMOVED' }>;
  price_changes: PriceChangeItem[];
  discount_changes: DiscountChangeItem[];
  availability_changes: AvailabilityChangeItem[];
};

export interface ShopifyCatalogDiffOutput extends CatalogEvents {
  merchant_actions?: ReturnType<typeof merchantActions>;
  meta: {
    schema_version: '1.0';
    rules_version: string;
    mode: 'SNAPSHOT_DIFF' | 'SNAPSHOT_BASELINE' | 'LIVE_STORE_DIFF' | 'LIVE_SNAPSHOT_BASELINE';
    store_domain: string | null;
    cache_hit: boolean;
    latency_ms: number;
  };
  verdict: 'BASELINE_READY' | 'PARTIAL_COVERAGE' | 'CHANGES_DETECTED' | 'NO_CHANGES';
  next_action: string;
  current_context: SnapshotContext;
  coverage: {
    scope: 'CALLER_SNAPSHOTS' | 'PUBLIC_STOREFRONT';
    comparable_assortment: boolean;
    matched_variants: number;
    fallback_product_matches: number;
    fallback_variant_matches: number;
    current_only_unconfirmed: number;
    baseline_only_unconfirmed: number;
    unknown_availability: number;
    omitted_events: number;
    snapshot_omitted_products: number;
    unconfirmed_variants?: number;
    recheck?: Array<{ product: string; variant?: string }>;
    direct_check?: VariantCheck;
    history?: ReturnType<typeof variantHistory>['history'];
    admin_current_only?: true;
    order_comparison?: ReturnType<typeof orderComparisons>;
    publication_review?: ReturnType<typeof replayPublications>['publication_review'];
    absence_basis?: 'SNAPSHOTS_ONLY' | 'INSUFFICIENT_COVERAGE' | 'PUBLICATION_EVENTS_AND_ADMIN';
  };
  summary: {
    baseline_product_count: number;
    current_product_count: number;
    new_products_count: number;
    removed_products_count: number;
    handle_changes_count: number;
    added_variants_count: number;
    removed_variants_count: number;
    price_increases_count: number;
    price_cuts_count: number;
    in_stock_price_cuts_count: number;
    matched_basket_change_pct: number | null;
    in_stock_basket: { variants: number; before: number; after: number; change_pct: number | null } | null;
    discount_changes_count: number;
    stockouts_count: number;
    restocks_count: number;
    current_avg_price: number | null;
    current_in_stock_variant_ratio_pct: number | null;
  };
  compact_current_snapshot?: ProductSnapshot[];
  disclaimer: string;
}
export const SHOPIFY_CATALOG_DIFF_SEO_METADATA = {
  mcpName: 'diff_shopify_catalog',
  routePath: '/v1/shopify-catalog-diff',
  slug: 'shopify-catalog-diff',
  creditsPerCall: 5,
  priceUsd: 0.05,
  title: 'Shopify Store Catalog Price, Promo & Stockout Diff API',
  description:
    'Diff authorized Shopify snapshots by product and variant ID within one market and currency. Send arrays, Storefront API data.products or a permitted store_domain for one /products.json page. Compare matched prices with items in stock both times. Track price cuts, compare_at_price promotions, stockouts, restocks and renames. Partial pages suppress unconfirmed additions and removals. Set include_compact_snapshot=true to save the snapshot and context. Use diff_saas_pricing for subscriptions.',
  tags: [
    'shopify-diff',
    'shopify-products-json',
    'competitor-monitoring',
    'price-tracking',
    'price-drop-detector',
    'variant-tracking',
    'stockout-alerts',
    'restock-monitor',
    'ecommerce-intelligence',
    'catalog-snapshot',
    'dtc-analytics',
  ],
  inputExample: {
    price_change_threshold_pct: 1,
    baseline_context: { currency: 'USD', market: 'US', complete: true },
    current_context: { currency: 'USD', market: 'US', complete: true },
    baseline_products: [
      {
        id: 'p-1',
        handle: 'merino-runner-black',
        title: 'Merino Runner — Obsidian Black',
        vendor: 'StrideLab',
        variants: [
          { id: 'v-9', title: 'US 9', price: '110.00', compare_at_price: null, available: true },
          { id: 'v-10', title: 'US 10', price: '110.00', compare_at_price: null, available: true },
        ],
      },
      {
        id: 'p-2',
        handle: 'canvas-slip-sand',
        title: 'Canvas Slip-On — Sand',
        vendor: 'StrideLab',
        variants: [{ id: 'v-s9', title: 'US 9', price: '88.00', compare_at_price: null, available: false }],
      },
    ],
    current_products: [
      {
        id: 'p-1',
        handle: 'merino-runner-black',
        title: 'Merino Runner — Obsidian Black',
        vendor: 'StrideLab',
        variants: [
          { id: 'v-9', title: 'US 9', price: '95.00', compare_at_price: '110.00', available: true },
          { id: 'v-10', title: 'US 10', price: '110.00', compare_at_price: null, available: false },
        ],
      },
      {
        id: 'p-2',
        handle: 'canvas-slip-sand',
        title: 'Canvas Slip-On — Sand',
        vendor: 'StrideLab',
        variants: [{ id: 'v-s9', title: 'US 9', price: '92.00', compare_at_price: null, available: true }],
      },
      {
        id: 'p-3',
        handle: 'trail-knit-olive',
        title: 'Trail Knit Waterproof — Olive',
        vendor: 'StrideLab',
        variants: [{ id: 'v-t10', title: 'US 10', price: '138.00', compare_at_price: null, available: true }],
      },
    ],
  },
} as const;
