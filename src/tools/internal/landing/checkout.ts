import { z } from 'zod';
import { currencyScale, supportedCurrencies } from '../../../core/currency.js';
import { decimal, roundMinor, times } from '../decimal.js';
import type { AdLandingDriftInput as Input } from './schema.js';
import type { ParsedLandingSignals } from './offer.js';

const iso = z.string().datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const code = z.string().trim().toUpperCase().min(2).max(40);
const money = z.object({ currencyCode: z.string().length(3), amount: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/) });
const whole = z.number().int().min(1).max(1000000);
const singlePage = z.object({ hasNextPage: z.literal(false) });
const shop = z.object({ id: z.string().regex(/^gid:\/\/shopify\/Shop\/[1-9]\d{0,24}$/),
  primaryDomain: z.object({ host: z.string().min(1).max(253) }).optional() });
const productId = z.string().regex(/^gid:\/\/shopify\/ProductVariant\/[1-9]\d{0,24}$/);
export const stockCount = z.number().int().nonnegative().max(1e9).nullable();
const storefront = z.object({
  cart: z.unknown().optional(),
  shop, localization: z.object({ country: z.object({ isoCode: z.string().regex(/^[A-Z]{2}$/) }) }),
  node: z.object({ id: productId, sku: z.string().min(1).max(100), price: money, availableForSale: z.boolean(),
    quantityAvailable: stockCount.optional() }),
});
function dataOf(raw: string) {
  const value = JSON.parse(raw);
  if (value?.errors?.length) throw new Error('Incomplete Shopify response');
  return value && Object.hasOwn(value, 'data') ? value.data : value;
}
export const storefrontSnapshot = z.string().max(32000).describe(
  'Storefront JSON data {shop{id primaryDomain{host}},localization{country{isoCode}},node{id sku price availableForSale}}.',
).transform((raw, ctx) => {
  let data: unknown;
  try { data = dataOf(raw); } catch { data = null; }
  const capture = storefront.safeParse(data);
  if (!capture.success) {
    ctx.addIssue({ code: 'custom', message: 'Missing Storefront evidence ' + capture.error.issues[0]!.path.join('.') });
    return z.NEVER;
  }
  const { shop, node, localization, cart } = capture.data;
  return { variant_id: node.id, shop_id: shop.id, shop_host: shop.primaryDomain?.host,
    ...(cart !== undefined && { native_cart: raw }),
    market: localization.country.isoCode, sku: node.sku, actual_price: Number(node.price.amount),
    quantity_available: node.quantityAvailable ?? null,
    currency: node.price.currencyCode, availability: node.availableForSale ? 'in_stock' as const : 'out_of_stock' as const };
});
const cartSchema = z.object({
  updatedAt: iso, buyerIdentity: z.object({ countryCode: z.string().length(2) }),
  discountCodes: z.array(z.object({ code, applicable: z.boolean() })).length(1),
  lines: z.object({ pageInfo: singlePage, nodes: z.array(z.object({
    quantity: whole, sellingPlanAllocation: z.null().optional(),
    merchandise: z.object({ id: z.string().max(160), sku: z.string().max(100), availableForSale: z.boolean(),
      quantityAvailable: stockCount, price: money }),
    cost: z.object({ subtotalAmount: money, totalAmount: money }),
    discountAllocations: z.array(z.object({ code, discountedAmount: money })).max(1),
  })).length(1) }),
});
const discountSchema = z.object({
  updatedAt: iso, startsAt: iso, endsAt: iso.nullable(),
  status: z.string().min(1).optional(),
  // Earlier exports did not request these fields. If present, they must
  // support the same unrestricted one-time purchase tested in the cart.
  __typename: z.literal('DiscountCodeBasic').optional(),
  appliesOncePerCustomer: z.literal(false).optional(), usageLimit: z.null().optional(),
  codes: z.object({ nodes: z.array(z.object({ code })).min(1).max(30), pageInfo: singlePage }),
  customerSelection: z.object({ allCustomers: z.literal(true) }),
  customerGets: z.object({ value: z.object({ percentage: z.number().positive().max(1) }),
    appliesOnOneTimePurchase: z.literal(true).optional(),
    items: z.object({ allItems: z.literal(true) }).optional() }),
  minimumRequirement: z.union([
    z.object({ greaterThanOrEqualToSubtotal: money }).strict(),
    z.object({ greaterThanOrEqualToQuantity: z.union([whole, z.string().regex(/^[1-9]\d{0,5}$/).transform(Number)]) }).strict(),
  ]).nullable(),
});

// Also used as a field allowlist by the local, read-only Shopify exporter.
export const captureFields = { shop, storefront: storefront.omit({ cart: true }), cart: cartSchema, discount: discountSchema };

export const checkoutCapture = z.strictObject({
  as_of_at: iso, landing_captured_at: iso, variant_id: z.string().min(1).max(160).optional(),
  cart_json: z.string().max(32000).optional(), discount_json: z.string().max(32000),
}).describe('Shopify shop.id + codeDiscountNode.codeDiscount. Include cart alongside landing_snapshot node or separately. Supply variant_id or HTTPS URL ?variant=. No buyer identifiers.');

export function linkedVariant(url?: string) {
  const address = url && URL.parse(url);
  if (!address || address.protocol !== 'https:' || address.username || address.password || address.port) return;
  const ids = address.searchParams.getAll('variant');
  if (ids.length === 1 && /^[1-9]\d{0,24}$/.test(ids[0]!)) return 'gid://shopify/ProductVariant/' + ids[0];
}

type Result = {
  issue?: string; threshold?: number; tested?: number; advertised?: number;
  price_basis?: 'UNIT' | 'BUNDLE';
  payable?: number; paid?: number; required?: number; shortfall?: number; discount?: number; currency?: string;
  closes?: string | null; applicable?: boolean;
};

const counts = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function purchaseTerms(text: string, currency: string, threshold: number | undefined): { issue: string } | { quantity: number } {
  const copy = text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
    .replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,
      word => String(counts.indexOf(word) + 1));
  const quantities = new Set<number>();
  for (const m of copy.matchAll(/\b(?:buy|at least|min(?:imum)?\.?(?: (?:order quantity|purchase|order|quantity|qty))?(?: of)?)[:=]? +(\d{1,7})\b(?![.,]\d|%| (?:usd|eur|gbp|dollars?|euros?|pounds?)\b)/g))
    quantities.add(Number(m[1]));
  for (const m of copy.matchAll(/\b(\d{1,7})[- ](?:items?|units?|pieces?|packs?|products?) (?:minimum|required|or more)\b/g))
    quantities.add(Number(m[1]));
  if (quantities.size > 1 || quantities.has(0)) return { issue: 'AMBIGUOUS_AD_QUANTITY' };
  for (const m of copy.matchAll(/\bmin(?:imum)?\.? (?:purchase|order|spend)(?: of)?[:=]? +([$£€]|[a-z]{3}) *(\d+(?:[.,]\d+)*)/g)) {
    const unit = m[1]!;
    const iso = unit === '$' ? 'USD' : unit === '£' ? 'GBP' : unit === '€' ? 'EUR' : unit.toUpperCase();
    if (iso !== currency || Number(m[2]) !== threshold) return { issue: 'VERIFY_AD_SPEND_MINIMUM' };
  }
  return { quantity: quantities.values().next().value ?? 1 };
}

const audience = '(?:(?:new|existing|returning|first[- ]time) (?:buyers?|customers?|users?|shoppers?)|members?|subscribers?|first (?:orders?|purchases?))';
const restricted = new RegExp('\\b(?:(?:only|exclusively|just)(?: available| valid)? (?:for|to|on) (?:your )?'
  + audience + '|(?:limited to|restricted to|exclusive to|must be(?: an?)?) ' + audience + '|' + audience + ' only)\\b', 'i');

export function inspectCheckout(input: Input, landing: ParsedLandingSignals, promo: string | null,
  afterCode: boolean, adText: string, deadline: string | null): Result {
  const raw = input.checkout!;
  const fail = (issue: string) => ({ issue });
  let cartData: unknown, discountData: unknown;
  const snap = input.landing_snapshot;
  const variantId = raw.variant_id ?? linkedVariant(input.landing_url);
  const cartJson = raw.cart_json ?? (snap && 'native_cart' in snap ? snap.native_cart : undefined);
  if (!cartJson) return fail('CHECK_CART_MISSING');
  try {
    const basket = dataOf(cartJson), rules = dataOf(raw.discount_json);
    const store = shop.safeParse(basket?.shop), issuer = shop.safeParse(rules?.shop);
    if (!store.success || !issuer.success || !snap?.shop_id || !snap.variant_id) return fail('NEED_SHOP_AND_VARIANT_IDS');
    const hosts = [snap.shop_host, store.data.primaryDomain?.host, issuer.data.primaryDomain?.host]
      .filter(Boolean).map(host => host!.toLowerCase());
    if (issuer.data.id !== store.data.id || snap.shop_id !== store.data.id || new Set(hosts).size > 1)
      return fail('CHECKOUT_SHOP_MISMATCH');
    if (snap.variant_id !== variantId || !productId.safeParse(variantId).success ||
        snap.market && snap.market !== input.target_market) return fail('CHECKOUT_SCOPE_MISMATCH');
    if (input.landing_url) {
      const url = new URL(input.landing_url);
      const targets = url.searchParams.getAll('variant');
      if (!snap.shop_host || url.hostname !== snap.shop_host.toLowerCase() || url.protocol !== 'https:' ||
        targets.length > 1 || targets.length && 'gid://shopify/ProductVariant/' + targets[0] !== snap.variant_id)
        return fail('LANDING_URL_MISMATCH');
    }
    cartData = Object.hasOwn(basket, 'cart') ? basket.cart : basket;
    discountData = Object.hasOwn(rules, 'codeDiscountNode') ? rules.codeDiscountNode?.codeDiscount : rules;
  } catch { return fail('INVALID_CHECKOUT_JSON'); }
  const parsed = cartSchema.safeParse(cartData);
  const offer = discountSchema.safeParse(discountData);
  if (!parsed.success) return fail('CHECK_CART_' + parsed.error.issues[0]!.path.join('.'));
  if (!offer.success) return fail('CHECK_DISCOUNT_' + offer.error.issues[0]!.path.join('.'));
  const cart = parsed.data, d = offer.data;
  const now = Date.parse(raw.as_of_at), page = Date.parse(raw.landing_captured_at), checked = Date.parse(cart.updatedAt);
  const start = Date.parse(d.startsAt), end = d.endsAt ? Date.parse(d.endsAt) : Infinity;
  if (page > now || checked > now || now - Math.min(page, checked) > 900000 ||
      Date.parse(d.updatedAt) > Math.min(checked, page)) return fail('REFRESH_CHECKOUT_AND_LANDING');
  if (start >= end || checked < start || page < start) return fail('CAMPAIGN_WINDOW_MISMATCH');
  const item = cart.lines.nodes[0]!, variant = item.merchandise, applied = cart.discountCodes[0]!;
  if (variant.id !== variantId || variant.sku !== input.target_sku || landing.offerMatch !== 'SKU_MATCH' ||
      input.target_market !== input.landing_market || input.target_market !== cart.buyerIdentity.countryCode)
    return fail('CHECKOUT_SCOPE_MISMATCH');
  const allocation = item.discountAllocations[0];
  if (!promo || applied.code !== promo || d.codes.nodes.filter(n => n.code === promo).length !== 1 ||
      allocation && allocation.code !== promo) return fail('CHECKOUT_CODE_MISMATCH');
  const requirement = d.minimumRequirement;
  const minimum = requirement && 'greaterThanOrEqualToSubtotal' in requirement ? requirement.greaterThanOrEqualToSubtotal : null;
  const currency = variant.price.currencyCode;
  if (!supportedCurrencies.has(currency) || currency !== landing.currency) return fail('CHECKOUT_CURRENCY_MISMATCH');
  const scale = currencyScale(currency);
  const amounts = [variant.price, item.cost.subtotalAmount, item.cost.totalAmount,
    ...(allocation ? [allocation.discountedAmount] : []), ...(minimum ? [minimum] : [])];
  if (amounts.some(a => a.currencyCode !== currency || Math.round(Number(a.amount) * scale) / scale !== Number(a.amount)))
    return fail('CHECKOUT_CURRENCY_OR_PRECISION');
  const minor = (v: z.infer<typeof money>) => Math.round(Number(v.amount) * scale);
  const price = minor(variant.price), subtotal = minor(item.cost.subtotalAmount), total = minor(item.cost.totalAmount);
  const quantity = item.quantity;
  if (!price || price * quantity !== subtotal || subtotal - (allocation ? minor(allocation.discountedAmount) : 0) !== total ||
    !Number.isSafeInteger(subtotal) || !Number.isSafeInteger(total) || (total % quantity !== 0))
    return fail('RECONCILE_CART_LINE');
  if (variant.quantityAvailable == null || variant.quantityAvailable < quantity ||
      'quantity_available' in snap && (snap.quantity_available == null || snap.quantity_available < quantity) ||
      !variant.availableForSale || landing.availability !== 'in_stock') return fail('CHECKOUT_STOCK_CONFLICT');
  const required = requirement && 'greaterThanOrEqualToQuantity' in requirement
    ? requirement.greaterThanOrEqualToQuantity : minimum ? Math.max(1, Math.ceil(minor(minimum) / price)) : 1;
  const terms = purchaseTerms(adText, currency, minimum ? minor(minimum) / scale : undefined);
  if ('issue' in terms) return fail(terms.issue);
  const advertised = terms.quantity;
  const each = /\b(?:each|per (?:unit|item|piece)|apiece)\b|\/(?:unit|item|pc)\b/i.test(adText);
  const totalClaim = /\b(?:total|altogether|combined|for both|for the pair)\b/i.test(adText);
  if (each && totalClaim) return fail('AMBIGUOUS_PRICE_BASIS');
  const bundle = totalClaim || !each && /\bbuy\s+[1-9]\d{0,5}\s+(?:items?\s+)?for\s+(?:only\s+)?(?:[$£€]|[A-Z]{3}\s*\d)/i.test(adText);
  if (advertised > 1 && !each && !bundle && afterCode && /[$£€]\s*\d/.test(adText)) return fail('AMBIGUOUS_PRICE_BASIS');
  if (/\b(?:bogo|(?:get |plus )?(?:one|two|[1-9]\d*) (?:more )?(?:free|at no cost)|free (?:gift|item|unit))\b/i.test(adText))
    return fail('VERIFY_EXTRA_ITEM');
  if (restricted.test(adText.normalize('NFKC').replace(/\s+/g, ' ')))
    return fail('VERIFY_CUSTOMER_ELIGIBILITY');
  const payable = total / quantity;
  const expected = roundMinor(times(decimal(subtotal), decimal(d.customerGets.value.percentage)), 1);
  if (applied.applicable !== Boolean(allocation) || (applied.applicable &&
      (minor(allocation!.discountedAmount) !== expected || !expected || quantity < required)))
    return fail('DISCOUNT_ALLOCATION_CONFLICT');
  const regular = price / scale;
  if (landing.price == null || !landing.codePrice && landing.price !== regular ||
    landing.codePrice && applied.applicable && landing.price !== payable / scale)
    return fail('LANDING_CART_PRICE_CONFLICT');
  if (landing.sourceConflicts.length || landing.invalidPromoCodes.includes(promo) && applied.applicable)
    return fail('CHECKOUT_SOURCE_CONFLICT');
  if (applied.applicable && checked >= end) return fail('CAMPAIGN_WINDOW_CONFLICT');
  const requiredSubtotal = minimum ? minor(minimum) : required * price;
  if (!Number.isSafeInteger(requiredSubtotal)) return fail('CHECKOUT_AMOUNT_TOO_LARGE');
  const report: Result = {
    required, tested: quantity, advertised, applicable: applied.applicable, currency, closes: d.endsAt,
    threshold: requiredSubtotal / scale, shortfall: Math.max(0, requiredSubtotal - advertised * price) / scale,
    paid: total / scale, discount: d.customerGets.value.percentage * 100,
    ...(applied.applicable && afterCode && { payable: (bundle ? total : payable) / scale, price_basis: bundle ? 'BUNDLE' : 'UNIT' }),
  };
  if (now >= end) return { ...report, issue: 'CHECKOUT_CAMPAIGN_ENDED' };
  if (d.status && d.status !== 'ACTIVE') return fail('CHECKOUT_CAMPAIGN_STATUS_CONFLICT');
  if (deadline && Date.parse(deadline) + 86400000 > end) return { ...report, issue: 'CHECKOUT_CLOSES_EARLY' };
  if (requirement && (required > 1 || minimum && minor(minimum) > 0) &&
      /\b(?:no (?:order |purchase )?min(?:imum)?|without (?:a )?minimum|any (?:order|purchase)(?: size)?|no spend required)\b/i.test(adText))
    return { ...report, issue: 'FALSE_NO_MINIMUM' };
  if (advertised < required) return { ...report, issue: 'UNDISCLOSED_CODE_MINIMUM' };
  if (quantity !== advertised) return { ...report, issue: 'RETEST_ADVERTISED_QUANTITY' };
  if (!applied.applicable) return { ...report, issue: 'CHECKOUT_CODE_REJECTED' };
  return report;
}
