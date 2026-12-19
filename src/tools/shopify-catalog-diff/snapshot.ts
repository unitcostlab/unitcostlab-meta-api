import { normalizePublicDomain, safePublicFetch, UnsafeTargetError } from '../../core/safe-http.js';
import {
  ProductListSchema,
  variantKey,
  type NormalizedProduct,
  type NormalizedVariant,
  type ProductSnapshot,
} from './schema.js';

export interface LiveShopifyCatalogResult {
  status: 'OK' | 'UNAVAILABLE';
  httpStatus: number | null;
  products: NormalizedProduct[];
  complete?: boolean;
  errorMessage?: string;
}
export type ShopifyCatalogFetcher = (domain: string, limit: number) => Promise<LiveShopifyCatalogResult>;

export function normalizeProductList(raw: ProductSnapshot[]): NormalizedProduct[] {
  return raw.map((p) => ({
    ...(p.id !== undefined ? { id: String(p.id) } : {}),
    handle: p.handle.toLowerCase(),
    title: p.title,
    vendor: p.vendor ?? null,
    product_type: p.product_type ?? null,
    variants: p.variants.map((v): NormalizedVariant => ({
      key: variantKey(v),
      identity: v.id !== undefined ? 'id' : v.sku ? 'sku' : 'title',
      title: v.title || 'Default Title',
      sku: v.sku || null,
      price: Number(v.price),
      compare_at_price: Number(v.compare_at_price) || null,
      referenceKnown: v.compare_at_price !== undefined,
      available: v.available ?? null,
    })),
  }));
}

// Keep identities and *all* variants of each exported product. Never turn a
// fallback key into a real Shopify ID when the snapshot is read back.
export function compactProduct(p: NormalizedProduct): ProductSnapshot {
  return {
    ...(p.id !== undefined ? { id: p.id } : {}),
    handle: p.handle,
    title: p.title,
    variants: p.variants.map((v) => ({
      ...(!v.identity || v.identity === 'id' ? { id: v.key } : {}),
      ...(v.sku ? { sku: v.sku } : {}),
      title: v.title,
      price: v.price,
      ...(v.referenceKnown !== false ? { compare_at_price: v.compare_at_price } : {}),
      available: v.available,
    })),
  };
}

export async function defaultShopifyCatalogFetcher(
  domain: string,
  limit: number,
  request = safePublicFetch,
): Promise<LiveShopifyCatalogResult> {
  const take = Math.max(1, Math.min(100, Math.trunc(limit)));
  const unavailable = (errorMessage: string, httpStatus: number | null = null): LiveShopifyCatalogResult =>
    ({ status: 'UNAVAILABLE', httpStatus, products: [], errorMessage });
  try {
    // The look-ahead product distinguishes a full page from a catalog of exactly N.
    const url = new URL(`https://${domain}/products.json?limit=${take + 1}`);
    const res = await request(url.href, {
      timeoutMs: 4500,
      maxBytes: 1_500_000,
      maxRedirects: 2,
      headers: { Accept: 'application/json' },
      allowRedirect: (_, to) => normalizePublicDomain(to.hostname) === domain &&
        to.pathname === url.pathname && to.search === url.search,
    });
    if (res.status !== 200 || !res.ok) return unavailable(`Catalog HTTP ${res.status}. Supply two authorized snapshots instead.`, res.status);
    if (res.truncated) return unavailable('Catalog exceeded the byte limit. Request a smaller limit.', res.status);
    const rows: unknown = JSON.parse(res.bodyText)?.products;
    if (!Array.isArray(rows) || !rows.length || rows.length > take + 1 ||
        rows.some((p) => !Array.isArray(p?.variants) || p.variants.length > 50)) {
      return unavailable('Empty, oversized or incomplete catalog. Supply two validated snapshots.', res.status);
    }
    const parsed = ProductListSchema.safeParse(rows);
    if (!parsed.success) return unavailable('Invalid or ambiguous live products. Check IDs, prices and variants.', res.status);
    return {
      status: 'OK',
      httpStatus: res.status,
      products: normalizeProductList(parsed.data.slice(0, take)),
      complete: rows.length <= take,
    };
  } catch (err) {
    if (err instanceof UnsafeTargetError) throw err;
    return unavailable('No usable public catalog. Supply two authorized snapshots or retry later.');
  }
}
