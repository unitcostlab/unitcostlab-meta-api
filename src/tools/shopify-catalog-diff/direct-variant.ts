import { Parser } from 'htmlparser2';
import { currencyScale } from '../../core/currency.js';
import { normalizePublicDomain, safePublicFetch } from '../../core/safe-http.js';
import type { NormalizedProduct, ShopifyCatalogDiffInput } from './schema.js';
import { freshStorefrontRead, storefrontIdentity } from './storefront-identity.js';

export type VariantCheck = {
  status: 'RECOVERED' | 'NOT_VISIBLE_AT_URL' | 'RECHECK';
  product_id?: string; variant_id?: string; checked_at?: string; reason: string;
  price?: number;
};

// The public catalog and this opt-in direct read never share a request.
// A missing handle is not evidence that Shopify deleted a product.
export async function checkMissingVariant(input: ShopifyCatalogDiffInput, baseline: NormalizedProduct[],
  current: NormalizedProduct[], request?: typeof safePublicFetch): Promise<VariantCheck> {
  const a = input.baseline_context, b = input.current_context;
  const read = request ?? (b?.shop ? freshStorefrontRead : safePublicFetch);
  const site = b?.store_domain && normalizePublicDomain(b.store_domain);
  if (!site || !a?.store_domain || normalizePublicDomain(a.store_domain) !== site ||
      !b.market || !/^[A-Z]{2}$/.test(b.market) || !b.currency ||
      !a.captured_at || (!(input.prior_order && !input.current_products) &&
        (!b.captured_at || Date.now() - Date.parse(b.captured_at) > 86_400_000))) {
    return { status: 'RECHECK', reason: 'REQUIRE_FRESH_SAME_MARKET_CAPTURES' };
  }
  const indexed = new Map(current.map(p => [p.id, p]));
  const handles = new Map(current.map(p => [p.handle, p.id]));
  for (const p of baseline) {
    if (!p.id || !/^\d+$/.test(p.id)) continue;
    const observed = indexed.get(p.id);
    const handle = observed?.handle ?? p.handle;
    const present = new Set(observed?.variants.map(v => v.key));
    const target = p.variants.find(v => v.identity === 'id' && /^\d+$/.test(v.key) && !present.has(v.key));
    if (!target) continue;
    const ids = { product_id: p.id, variant_id: target.key };
    if ((handles.has(handle) && handles.get(handle) !== p.id) || !/^[a-z0-9-]{1,180}$/.test(handle)) {
      return { ...ids, status: 'RECHECK', reason: 'HANDLE_CHANGED_OR_AMBIGUOUS' };
    }
    const url = new URL('https://' + site + '/products/' + handle);
    url.searchParams.set('variant', target.key);
    url.searchParams.set('country', b.market);
    const response = await read(url.href, {
      maxBytes: 1_500_000, timeoutMs: 4500, maxRedirects: 0,
      headers: { Accept: 'text/html', 'Cache-Control': 'no-cache' },
    });
    if (response.truncated || response.finalUrl !== url.href || !/^text\/html\b/i.test(response.contentType) ||
        ![200, 404, 410].includes(response.status)) throw new Error('Unavailable direct product page');
    const identity = storefrontIdentity(), products = new Set<string>();
    let type: string | undefined, source = '', matched = false, malformed = false, bound = false;
    let price: number | undefined, scriptCents: number | undefined;
    // Minor-unit conventions vary between Shopify script tags. Read major
    // units only from an Offer whose URL explicitly selects this variant.
    const readOffers = (raw: string) => {
      try {
        const data = JSON.parse(raw);
        if (data?.['@type'] !== 'Product' || !data.offers) return;
        const offers = Array.isArray(data.offers) ? data.offers : [data.offers];
        if (offers.length > 50) { malformed = true; return; }
        for (const offer of offers) {
          if (offer?.['@type'] !== 'Offer' || typeof offer.url !== 'string') continue;
          const link = new URL(offer.url, url.origin);
          if (link.searchParams.get('variant') !== target.key) continue;
          const value = Number(offer.price);
          const scale = currencyScale(b.currency!);
          if (link.origin !== url.origin || link.pathname !== url.pathname || link.username || link.password ||
              link.searchParams.getAll('variant').length !== 1 ||
              (link.searchParams.has('country') && link.searchParams.get('country') !== b.market) ||
              offer.priceCurrency !== b.currency || !['string', 'number'].includes(typeof offer.price) ||
              !/^\d+(?:\.\d{1,4})?$/.test(String(offer.price)) || value > 10_000_000 ||
              Math.round(value * scale) / scale !== value || price !== undefined ||
              (offer.priceValidUntil != null && !(Date.parse(offer.priceValidUntil) >= Date.now()))) {
            malformed = true;
          } else price = value;
        }
      } catch { malformed = true; }
    };
    const id = (value: unknown) => (typeof value === 'string' && /^\d{1,100}$/.test(value) ||
      Number.isSafeInteger(value)) ? String(value) : null;
    const readProduct = (raw: string, analytics = false) => {
      try {
        const data = JSON.parse(raw);
        if (analytics && data?.page) {
          if (data.page.pageType === 'product' && id(data.page.resourceId) === p.id) bound = true;
          else if (response.status === 200) malformed = true;
        }
        const item = data?.product ?? data;
        if (!Array.isArray(item?.variants) || item.id == null) return;
        if (item.variants.length > 50) { malformed = true; return; }
        const product = id(item.id);
        if (!product) { malformed = true; return; }
        products.add(product);
        let hits = 0;
        for (const v of item.variants) {
          if (id(v?.id) !== target.key) continue;
          hits++;
          // A script's bare number is never sufficient to quote a price.
          // A conflicting amount on the same variant must still veto it.
          if (input.prior_order && v.price != null) {
            const cents = Number(v.price);
            if (currencyScale(b.currency!) !== 100 || !['string', 'number'].includes(typeof v.price) ||
                !/^\d+$/.test(String(v.price)) || !Number.isSafeInteger(cents) ||
                scriptCents !== undefined && scriptCents !== cents) malformed = true;
            else scriptCents = cents;
          }
        }
        if (product === p.id && hits !== 1) malformed = true;
        if (product === p.id && hits === 1) matched = true;
      } catch { malformed = true; }
    };
    const parser = new Parser({
      onopentag(tag, attrs) {
        if (tag === 'script' && !attrs.src) { type = attrs.type ?? ''; source = ''; }
        // A recommendation carousel can hold valid variant JSON on a
        // different product's page. Bind the document as well as its data.
        if (tag === 'link' && attrs.rel?.toLowerCase() === 'canonical' && response.status === 200) {
          try {
            const other = new URL(attrs.href ?? '', url.origin);
            if (other.origin === url.origin && !other.username && !other.password &&
                other.pathname.replace(/\/$/, '') === url.pathname) bound = true;
            else malformed = true;
          } catch { malformed = true; }
        }
      },
      ontext(text) { if (type !== undefined) source += text; },
      onclosetag(tag) {
        if (tag !== 'script' || type === undefined) return;
        if (input.prior_order && type === 'application/ld+json') {
          readOffers(source);
        } else if (type === 'application/json') {
          if (source.includes('"variants"')) readProduct(source);
        } else if (!type || type === 'text/javascript') {
          identity.read(source);
          for (const m of source.matchAll(/(?:^|[;\n])[ \t]*(?:window\.)?ShopifyAnalytics\.meta\s*=\s*(\{[^;\n]+\})/g)) readProduct(m[1]!, true);
        }
        type = undefined;
      },
    });
    parser.end(response.bodyText);
    if (price !== undefined && scriptCents !== undefined && Math.round(price * 100) !== scriptCents) malformed = true;
    const evidence = { ...ids, checked_at: new Date().toISOString() };
    const scope = identity.result();
    if (malformed || scope.market !== b.market || scope.currency !== b.currency ||
        (b.shop && (scope.shop !== b.shop || scope.root !== '/'))) {
      return { ...evidence, status: 'RECHECK', reason: 'PAGE_MARKET_OR_DATA_UNCONFIRMED' };
    }
    if (response.status !== 200 && !products.size && price === undefined) {
      return { ...evidence, status: 'NOT_VISIBLE_AT_URL', reason: 'HTTP_' + response.status };
    }
    if (response.status === 200 && products.size === 1 && matched && bound) {
      return { ...evidence, status: 'RECOVERED', reason: 'PRODUCT_AND_VARIANT_ON_DIRECT_PAGE',
        ...(price !== undefined && { price }) };
    }
    return { ...evidence, status: 'RECHECK', reason: 'VARIANT_ID_UNCONFIRMED' };
  }
  return { status: 'RECHECK', reason: 'NO_MISSING_STABLE_VARIANT' };
}
