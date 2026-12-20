import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { ProductListSchema } from './schema.js';
import { freshStorefrontRead, ObservationError, storefrontIdentity } from './storefront-identity.js';

const id = z.union([z.string().regex(/^[1-9]\d{0,29}$/), z.number().int().positive().safe()]).transform(String);
const money = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).transform(Number).pipe(z.number().max(10_000_000));
const cents = z.number().int().min(0).max(1_000_000_000);
const label = z.string().min(1).max(120).refine(v => v.trim() === v);
const option = z.object({
  name: label, position: z.number().int().min(1).max(3), values: boundedArray(label, 50, 1),
});
const attribution = { shop: z.string().optional(), currency: z.string().optional(), country: z.string().optional() };
const variant = z.object({
  ...attribution, id, title: label, available: z.boolean(), option1: label, option2: label.nullable(), option3: label.nullable(),
});
const product = z.object({
  id, handle: z.string().regex(/^[a-z0-9-]{1,180}$/), title: z.string().trim().min(1).max(200),
  ...attribution, options: boundedArray(option, 3, 1), available: z.boolean().optional(),
});
const listing = product.extend({
  variants: boundedArray(variant.extend({ price: money, compare_at_price: money.nullable(), product_id: id }), 50, 1),
});
const catalog = z.strictObject({ products: boundedArray(listing, 3) });
const ajax = product.extend({
  price_min: cents.optional(), price_max: cents.optional(),
  variants: boundedArray(variant.extend({
    price: cents, compare_at_price: cents.nullable(), options: boundedArray(label, 3, 1), product_id: id.optional(),
  }), 50, 1),
});

export type StorefrontNetwork = Pick<NonNullable<Parameters<typeof freshStorefrontRead>[1]>, 'lookupFn' | 'fetchImpl'>;

function requireObservation(value: unknown, code: string): asserts value {
  if (!value) throw new ObservationError(code);
}

function readScope(html: string, domain: string) {
  const identity = storefrontIdentity();
  let inline = false, source = '';
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (tag === 'script') {
        inline = !attrs.src && (!attrs.type || attrs.type === 'text/javascript');
        source = '';
      }
    },
    ontext(text) { if (inline) source += text; },
    onclosetag(tag) {
      if (tag === 'script' && inline) { identity.read(source); inline = false; }
    },
  });
  parser.end(html);
  const { shop, market, currency, root } = identity.result();
  requireObservation(shop && /^[a-z0-9-]+\.myshopify\.com$/.test(shop) && normalizePublicDomain(shop) === shop &&
    (!domain.endsWith('.myshopify.com') || domain === shop) && root === '/', 'SHOP_UNCONFIRMED');
  requireObservation(market && /^[A-Z]{2}$/.test(market) && !['ZZ', 'EU', 'UN'].includes(market) &&
    new Intl.DisplayNames('en', { type: 'region', fallback: 'none' }).of(market), 'MARKET_UNCONFIRMED');
  requireObservation(currency && supportedCurrencies.has(currency) && currencyScale(currency) === 100, 'CURRENCY_UNCONFIRMED');
  return { store_domain: domain, shop, market, currency };
}

// /products.json quotes decimal amounts. Shopify Ajax quotes integer
// hundredths for the supported currencies. Neither response by itself
// proves a complete set of options or even the active market.
function checkVariants(row: z.infer<typeof listing>, item: z.infer<typeof ajax>, scope: ReturnType<typeof readScope>,
  identities: Map<string, string>) {
  requireObservation(row.id === item.id && row.handle === item.handle && row.title === item.title &&
    row.variants.length === item.variants.length && JSON.stringify(row.options) === JSON.stringify(item.options),
  'AJAX_PRODUCT_MISMATCH');
  for (const p of [row, item]) {
    requireObservation(p.available === undefined || p.available === p.variants.some(v => v.available),
      'PRICE_OR_AVAILABILITY_MISMATCH');
    for (const source of [p, ...p.variants]) {
      requireObservation((source.currency === undefined || source.currency === scope.currency) &&
        (source.shop === undefined || source.shop === scope.shop) &&
        (source.country === undefined || source.country === scope.market), 'STOREFRONT_SCOPE_MISMATCH');
    }
  }
  const prices = item.variants.map(v => v.price);
  requireObservation((item.price_min === undefined || item.price_min === Math.min(...prices)) &&
    (item.price_max === undefined || item.price_max === Math.max(...prices)), 'PRICE_OR_AVAILABILITY_MISMATCH');
  const axes = row.options.map(o => new Set(o.values));
  const names = row.options.map(o => o.name);
  // Only complete, small option grids are eligible. A sparse product may
  // be legitimate, but a missing combination must not imply a stockout.
  requireObservation(new Set(names).size === names.length &&
    row.options.every((o, i) => o.position === i + 1 && axes[i]!.size === o.values.length) &&
    axes.reduce((n, a) => n * a.size, 1) === row.variants.length, 'INCOMPLETE_OPTION_GRID');
  const byId = new Map(item.variants.map(v => [v.id, v]));
  const seen = new Set<string>();
  for (const v of row.variants) {
    const other = byId.get(v.id);
    const values = [v.option1, v.option2, v.option3];
    const selected = values.slice(0, axes.length);
    const key = JSON.stringify(selected);
    requireObservation(other && v.product_id === row.id && (!other.product_id || other.product_id === row.id) &&
      !identities.has(v.id) && !seen.has(key) && v.title === other.title && v.title === selected.join(' / ') &&
      values.every((x, i) => i < axes.length ? x !== null && axes[i]!.has(x) : x === null) &&
      JSON.stringify([other.option1, other.option2, other.option3]) === JSON.stringify(values) &&
      JSON.stringify(other.options) === key, 'VARIANT_OR_OPTION_MISMATCH');
    requireObservation(other.price === Math.round(v.price * 100) && other.available === v.available &&
      other.compare_at_price === (v.compare_at_price === null ? null : Math.round(v.compare_at_price * 100)),
    'PRICE_OR_AVAILABILITY_MISMATCH');
    seen.add(key);
    identities.set(v.id, JSON.stringify([row.id, names, selected]));
  }
}

function parseJson<T extends z.ZodTypeAny>(schema: T, text: string, code: string): z.output<T> {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new ObservationError(code); }
  const result = schema.safeParse(data);
  requireObservation(result.success, code);
  return result.data;
}

// A single page with one look-ahead row. A short page is still not an
// attestation of the entire storefront. The API always gets complete=false.
export async function observeStorefront(domain: string, network: StorefrontNetwork) {
  requireObservation(normalizePublicDomain(domain) === domain, 'INVALID_PUBLIC_DOMAIN');
  const started = Date.now(), deadline = performance.now() + 4500;
  const get = async (path: string, maxBytes: number) => {
    const url = 'https://' + domain + path;
    const timeoutMs = Math.floor(deadline - performance.now());
    requireObservation(timeoutMs > 0, 'CAPTURE_TIMEOUT');
    const res = await freshStorefrontRead(url, {
      lookupFn: network.lookupFn, fetchImpl: network.fetchImpl, maxBytes, timeoutMs,
      headers: { Accept: path === '/' ? 'text/html' : 'application/json, text/javascript' },
    });
    const type = res.contentType.split(';')[0]?.trim().toLowerCase();
    const validType = path === '/' ? type === 'text/html' : type === 'application/json' ||
      path.endsWith('.js') && (type === 'text/javascript' || type === 'application/javascript');
    requireObservation(res.ok && res.status === 200 && res.finalUrl === url && !res.truncated &&
      validType && !res.bodyText.includes('\ufffd'), 'INCOMPLETE_STOREFRONT_RESPONSE');
    return res;
  };
  const home = await get('/', 700_000);
  const scope = readScope(home.bodyText, domain);
  const path = '/products.json?limit=4';
  const page = await get(path, 350_000);
  const captured_at = new Date().toISOString();
  const { products } = parseJson(catalog, page.bodyText, 'INVALID_OR_OVERSIZED_CATALOG');
  const rows = ProductListSchema.safeParse(products);
  requireObservation(rows.success, 'AMBIGUOUS_CATALOG_ID');
  const identities = new Map<string, string>();
  const checks = await Promise.all(products.map(p => get('/products/' + p.handle + '.js', 150_000)));
  for (const [i, row] of products.entries()) {
    checkVariants(row, parseJson(ajax, checks[i]!.bodyText, 'INVALID_AJAX_PRODUCT'), scope, identities);
  }
  requireObservation(Date.now() >= started && Date.now() - started <= 4500 && performance.now() <= deadline, 'CAPTURE_TIMEOUT');
  const snapshot = {
    current_context: { ...scope, captured_at, complete: false },
    compact_current_snapshot: rows.data,
    evidence: {
      catalog: path, catalog_http_date: page.httpDate,
      scope: 'Shopify.shop / Shopify.country / Shopify.currency.active', home_http_date: home.httpDate,
      variant_check: '/products/{handle}.js', checked_products: products.length, checked_variants: identities.size,
      full_option_grids: products.length ? true : null, stock_signal: 'available', assortment: 'PUBLIC_SAMPLE',
    },
  };
  requireObservation(Buffer.byteLength(JSON.stringify(snapshot)) <= 16_384, 'SNAPSHOT_TOO_LARGE');
  return { snapshot, identities };
}
