import { z } from 'zod';
import { normalizePublicDomain } from '../../core/safe-http.js';

const Domain = z.string().trim().min(3).max(253).refine((s) => normalizePublicDomain(s) !== null, {
  message: 'Provide a public domain without credentials or a custom port.',
});
const idFor = (kind: 'Product' | 'ProductVariant') => {
  const prefix = 'gid://shopify/' + kind + '/';
  return z.union([z.string().trim().min(1).max(100), z.number().int().nonnegative().safe()])
    .transform((value, ctx) => {
      const id = String(value);
      if (!id.startsWith('gid://')) return id;
      if (id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length))) return id.slice(prefix.length);
      ctx.addIssue({ code: 'custom', message: 'Expected ' + prefix + '<numeric ID>.' });
      return z.NEVER;
    });
};
const Price = z.union([
  z.number().finite().min(0).max(10_000_000).multipleOf(0.0001),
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
  variants: z.array(ShopifyVariantSnapshotSchema).min(1).max(50),
});
export type ProductSnapshot = z.output<typeof ShopifyProductSnapshotSchema>;
type VariantSnapshot = ProductSnapshot['variants'][number];

export function variantKey(v: Pick<VariantSnapshot, 'id' | 'sku'> & { title?: string }): string {
  if (v.id !== undefined) return String(v.id);
  return v.sku ? `sku:${v.sku}` : `title:${(v.title || 'Default Title').toLowerCase()}`;
}

// Reject ambiguity before billing. Silently discarding a row would manufacture removals.
export const ProductListSchema = z.array(ShopifyProductSnapshotSchema).max(150).superRefine((rows, ctx) => {
  const handles = new Set<string>();
  const ids = new Set<string>();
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
      if (keys.has(key)) {
        ctx.addIssue({ code: 'custom', path: [i, 'variants', j], message: 'Ambiguous variant. Supply unique variant IDs.' });
      }
      keys.add(key);
    }
  }
});

const SnapshotContextSchema = z.strictObject({
  store_domain: Domain.optional(),
  market: z.string().trim().min(1).max(40).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  captured_at: z.string().datetime({ offset: true }).optional(),
  complete: z.boolean().optional().describe('False for a page, filtered subset or unfinished capture.'),
});
export type SnapshotContext = z.infer<typeof SnapshotContextSchema>;

// Accept the caller's authorized Storefront API data.products directly. No
// store token, admin access or server-side cursor storage is needed.
const PageInfo = z.object({ hasNextPage: z.boolean(), hasPreviousPage: z.boolean() });
const Currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const Money = z.object({ amount: Price, currencyCode: Currency });
const StorefrontProducts = z.object({
  pageInfo: PageInfo.optional(),
  nodes: z.array(ShopifyProductSnapshotSchema.omit({ variants: true }).extend({
    id: idFor('Product'),
    variants: z.object({
      pageInfo: PageInfo.optional(),
      nodes: z.array(z.object({
        id: idFor('ProductVariant'),
        title: ShopifyVariantSnapshotSchema.shape.title,
        sku: ShopifyVariantSnapshotSchema.shape.sku,
        price: Money,
        compareAtPrice: Money.nullable().optional(),
        availableForSale: z.boolean().nullable().optional(),
      })).min(1).max(50),
    }),
  })).max(150),
});
const Products = z.union([ProductListSchema, StorefrontProducts])
  .describe('Product array or Shopify Storefront API data.products with nodes, MoneyV2 and pageInfo on both connections.');

const completePage = (page?: z.output<typeof PageInfo>) =>
  !!page && !page.hasNextPage && !page.hasPreviousPage;

function unpack(
  raw: z.output<typeof Products> | undefined, context: SnapshotContext | undefined, path: string, ctx: z.RefinementCtx,
) {
  if (!raw || Array.isArray(raw)) return { rows: raw, context };
  const currencies = new Set(context?.currency ? [context.currency] : []);
  let complete = completePage(raw.pageInfo) && context?.complete !== false;
  const rows = raw.nodes.map((row) => {
    if (!completePage(row.variants.pageInfo)) complete = false;
    const variants = row.variants.nodes.map((v) => {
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
  store_domain: Domain.optional().describe('Fetch the public /products.json only when current_products is omitted.'),
  baseline_products: Products.optional(),
  baseline_context: SnapshotContextSchema.optional().describe('Copy current_context together with the previous compact_current_snapshot.'),
  current_products: Products.optional(),
  current_context: SnapshotContextSchema.optional().describe('Caller-declared scope. For live reads, capture time and coverage are determined by the service.'),
  limit: z.number().int().min(1).max(100).default(50).describe('Live product limit, a single bounded page.'),
  price_change_threshold_pct: z.number().finite().min(0).max(100).default(0.5),
  include_compact_snapshot: z.boolean().default(false).describe('Return whole products with their coverage context. Use true for the first caller-provided capture.'),
});

export const ShopifyCatalogDiffInputSchema = ShopifyCatalogDiffInputBaseSchema.transform((input, ctx) => {
  const baseline = unpack(input.baseline_products, input.baseline_context, 'baseline_products', ctx);
  const current = unpack(input.current_products, input.current_context, 'current_products', ctx);
  return {
    ...input, baseline_products: baseline.rows, current_products: current.rows,
    baseline_context: baseline.context, current_context: current.context,
  };
}).superRefine((v, ctx) => {
  const invalid = (key: string, message: string) => ctx.addIssue({ code: 'custom', path: [key], message });
  if (!v.store_domain && !v.current_products) invalid('current_products', 'Provide current_products or store_domain.');
  if (v.current_products && !v.baseline_products && (!v.include_compact_snapshot || !v.current_products.length)) {
    invalid('baseline_products', 'Supply both snapshots or set include_compact_snapshot=true to save the first nonempty observation.');
  }
  if (v.baseline_context && !v.baseline_products) invalid('baseline_context', 'A baseline context needs baseline_products.');
  const a = v.baseline_context, b = v.current_context;
  if (!v.current_products && (b?.captured_at || b?.complete !== undefined)) {
    invalid('current_context', 'Live coverage and capture time cannot be overridden.');
  }
  const domains = [v.store_domain, a?.store_domain, b?.store_domain].filter((s): s is string => !!s).map(normalizePublicDomain);
  if (new Set(domains).size > 1) invalid('store_domain', 'Store domains must match across snapshots.');
  if (v.baseline_products) {
    for (const key of ['currency', 'market'] as const) {
      if (a?.[key]?.toUpperCase() !== b?.[key]?.toUpperCase()) {
        invalid('current_context', `Supply the same ${key} on both snapshots or leave it unspecified on both.`);
      }
    }
    if (a?.captured_at && Date.parse(a.captured_at) > (b?.captured_at ? Date.parse(b.captured_at) : Date.now())) {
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
  title: 'Shopify Catalog Diff by Product and Variant ID',
  description:
    'Compare two same-market Shopify snapshots (arrays or Storefront API data.products), or supply store_domain for one public /products.json page. Track renames, variants, in-stock price cuts, compare-at changes and stock transitions. Measure the same basket across both dates. Partial pages suppress unconfirmed additions and removals. Save compact_current_snapshot and current_context together for the next call.',
  tags: [
    'shopify-diff',
    'competitor-monitoring',
    'price-tracking',
    'stockout-alerts',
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
