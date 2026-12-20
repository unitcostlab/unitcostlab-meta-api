import { extractPageEvidence } from '../../../core/text-extract.js';
import { isValidIsoDate } from '../../../core/temporal-rules.js';
import type { AdLandingDriftInput, AdLandingDriftOutput } from './schema.js';

type Observed = AdLandingDriftOutput['observed_landing'];
type Price = { price: number | null; currency: string | null; priceQualifier: Observed['price_qualifier'] };
type Offer = Price & { availability: Observed['availability']; endDate: string | null };
type Match = AdLandingDriftOutput['decision']['offer_match'];

const symbols: Record<string, string> = {
  '$': 'USD', 'US$': 'USD', 'C$': 'CAD', 'CA$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'HK$': 'HKD', '€': 'EUR', '£': 'GBP',
};
const emptyPrice: Price = { price: null, currency: null, priceQualifier: null };
const emptyOffer: Offer = { ...emptyPrice, availability: 'unknown', endDate: null };
const dollarCurrencies = new Set(['USD', 'CAD', 'AUD', 'NZD', 'HKD', 'SGD', 'MXN']);

function money(amount: string): number | null {
  // Reject ranges, multiple decimal marks and unsupported formats instead of reading a prefix.
  if (!/^(?:\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,3})?$/.test(amount)) return null;
  const value = Number(amount.replaceAll(',', ''));
  return value <= 1_000_000 ? value : null;
}

function visibleMoney(raw: string, currency: string | null): number | null {
  const amount = raw.replace(/[.,]$/, '');
  if (currency === 'EUR' && /^(?:\d{1,7}|\d{1,3}(?:\.\d{3}){1,2}),\d{1,2}$/.test(amount)) {
    return money(amount.replaceAll('.', '').replace(',', '.'));
  }
  return money(amount);
}

function extractAmounts(text: string) {
  // French-style grouping uses a (possibly narrow) non-breaking space.
  text = text.replace(/(?<![\d.,])\d{1,3}(?: \d{3}){1,2}(?:,\d{1,2})?(?!\d)/g, (chunk, at: number) =>
    /(?:€|\bEUR) ?$/i.test(text.slice(Math.max(0, at - 5), at)) || /^ ?(?:€|EUR\b)/i.test(text.slice(at + chunk.length, at + chunk.length + 6))
      ? chunk.replaceAll(' ', '') : chunk);
  const prices: Price[] = [];
  const thresholds: Price[] = [];
  let ambiguous = false;
  let bareDollar = false;
  const amounts = /(?:\b(USD|EUR|GBP|CAD|AUD|HKD|JPY|CNY|INR|NZD|CHF)\s*|((?:US|CA?|AU?|HK)?\$|€|£|¥)\s*)(\d[\d,.]{0,19})(?!\d)|(?<![\d,.])(\d[\d,.]{0,19})[ ]*(€|EUR\b)/gi;
  for (const match of text.matchAll(amounts)) {
    const start = match.index!;
    const before = text.slice(Math.max(0, start - 75), start);
    const after = text.slice(start + match[0].length, start + match[0].length + 52);
    const unit = (match[1] ?? match[2] ?? match[5]!).toUpperCase();
    // The yen/yuan sign alone does not identify the market.
    const currency = unit === '¥' ? null : symbols[unit] ?? unit;
    const price = visibleMoney(match[3] ?? match[4]!, currency);
    const from = /\b(?:from|starts? at|starting at|as low as)\s*$/i.test(before) || /^\s*起/.test(after);
    const value: Price = { price, currency, priceQualifier: from ? 'from' : 'exact' };
    if (/(?:free (?:standard )?(?:shipping|delivery)|包邮)[^.!?\n]{0,48}(?:over|above|from|of|spend|minimum|orders?|at least|满|:|on)\s*$/i.test(before)
      || (/\bfree (?:standard )?(?:shipping|delivery)[\s,:(-]*$/i.test(before) && /^\s*(?:\+|minimum|or more|and up)/i.test(after))
      || /^\s*(?:\+|and (?:up|over)|or more|minimum)?\s*(?:for (?:free shipping|free delivery)|包邮)/i.test(after)
      || (/\b(?:spend|orders? (?:over|above|of))\s*$/i.test(before) && /\bfree (?:shipping|delivery)\b/i.test(after))) {
      if (thresholds.length < 2) thresholds.push(value);
      continue;
    }
    if (/\b(?:save|saving|discount|was|rrp|msrp|original(?:ly)?(?: price)?|list(?: price)?|compare at|regular price|shipping(?: fee)?|delivery(?: fee)?|minimum spend|orders? over|spend)\s*[:=-]?\s*$/i.test(before)
      || /\b(?:sales tax|tax|vat|gst|service fee|handling fee)\s*[:=-]?\s*$/i.test(before)
      || /^\s*(?:min(?:imum)?\b|minimum order\b)/i.test(after)
      || /\b(?:your )?purchase of\s*$/i.test(before)
      || /^\s*(?:off\b|savings?\b|discount\b|(?:shipping|delivery)\b|rebate\b)/i.test(after)) {
      // A lone "regular price" may be the current amount. Prefer any explicit sale price.
      if (!/\bregular price\s*[:=-]?\s*$/i.test(before) || /\b(?:sale|now|today)\b/i.test(after)) continue;
    }
    if (price === null || /^\s*(?:[-–—~]|to\b|至)\s*\d/i.test(after) || /\d\s*(?:[-–—~]|\bto|至)\s*$/i.test(before)) {
      ambiguous = true;
      continue;
    }
    if (!prices.some(p => p.price === price && p.currency === currency && p.priceQualifier === value.priceQualifier)) {
      if (prices.length) ambiguous = true;
      else {
        prices.push(value);
        bareDollar = unit === '$';
      }
    } else if (unit !== '$') {
      bareDollar = false;
    }
  }
  const threshold = thresholds[0];
  const ambiguousShipping = thresholds.some(t => t.price === null || t.price !== threshold?.price || t.currency !== threshold?.currency)
    || (!threshold && /\bfree (?:standard )?(?:shipping|delivery)[^.!?\n]{0,38}\b(?:over|above|spend|(?<!no )minimum|at least|orders? of)\b/i.test(text));
  return {
    ...(ambiguous ? emptyPrice : prices[0] ?? emptyPrice), bareDollar, ambiguous, ambiguousShipping,
    shippingAmount: ambiguousShipping ? null : threshold?.price ?? null,
    shippingCurrency: ambiguousShipping ? null : threshold?.currency ?? null,
  };
}

function endDate(text: string): string | null {
  // An unrelated ISO date such as a launch date is not a promotion deadline.
  const date = text.match(/(?:\b(?:ends?|ending|expires?|through|until|before|valid (?:to|thru)|last day)(?:\s+on)?|截止(?:至)?|有效期至)\s*[:：]?\s*(20\d{2}-\d\d-\d\d)\b/i)?.[1];
  if (!date || !isValidIsoDate(date)) return null;
  if (text.toLowerCase().includes('before ' + date)) {
    // Structured end dates are inclusive. Convert a copy deadline with "before" to the last valid day.
    return new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);
  }
  return date;
}

function availability(raw: string): Offer['availability'] {
  const status = raw.toLowerCase().split('/').pop()?.replace(/[-_ ]/g, '');
  if (['soldout', 'outofstock'].includes(status ?? '')) return 'out_of_stock';
  if (status === 'discontinued') return 'discontinued';
  if (['preorder', 'presale', 'backorder'].includes(status ?? '')) return 'preorder';
  if (status === 'instock' || status === 'limitedavailability') return 'in_stock';
  return 'unknown';
}

export function parseOfferCopy(raw: string) {
  const text = raw.normalize('NFKC').replace(/[^\S\n]+/g, ' ');
  const amounts = extractAmounts(text);
  const codes = new Set<string>();
  const invalidCodes = new Set<string>();
  for (const m of text.matchAll(/(?:\b(?:(?:promo|coupon|voucher|discount)\s+)?code\b|\b(?:coupon|voucher|promo)\b|优惠码)\s*[:#-]?\s*([A-Z0-9][A-Z0-9_-]{1,39})\b/gi)) {
    const code = m[1]!.toUpperCase();
    if (/^(?:CODE|COUPON|PROMO|OFF|HERE|NOW|TODAY|IS|NOT|INVALID|EXPIRED|REQUIRED|NEEDED|APPLIED|AT|FOR|ENDS?)$/.test(code)) continue;
    const following = text.slice(m.index! + m[0].length, m.index! + m[0].length + 56);
    if (/^\s*(?:(?:is|has|was)\s+)?(?:expired|invalid|no longer valid|not valid|not accepted)\b/i.test(following)) invalidCodes.add(code);
    codes.add(code);
    if (codes.size === 10) break;
  }
  const discounts = new Map<number, NonNullable<Observed['discount_qualifier']>>();
  for (const m of text.matchAll(/\b(?:(up to|as much as)\s+)?(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:off|discount|savings?)\b/gi)) {
    discounts.set(Number(m[2]), m[1] ? 'up_to' : 'exact');
    if (discounts.size > 1) break;
  }
  for (const m of text.matchAll(/\bsave\s+(?:(up to)\s+)?(\d{1,2}(?:\.\d{1,2})?)\s*%/gi)) {
    discounts.set(Number(m[2]), m[1] ? 'up_to' : 'exact');
    if (discounts.size > 1) break;
  }
  const discount = discounts.size === 1 ? [...discounts][0] : undefined;
  const stockOut = /\b(?:out of stock|not in stock|sold out|currently unavailable|no longer available)\b|售罄|已下架|无货/i.test(text);
  const preorder = /\b(?:pre-?order|back-?order)\b|预售/i.test(text);
  const stockIn = /(?<!not )\b(?:in stock|ready to ship|ships today)\b|有现货|库存充足/i.test(text);
  const stock: Offer['availability'] = stockOut ? 'out_of_stock' : preorder ? 'preorder' : stockIn ? 'in_stock' : 'unknown';
  const shippingDenied = /\b(?:no free shipping|free shipping (?:is )?(?:not available|unavailable|excluded|does not apply))\b|不包邮/i.test(text);
  const freeShipping = !shippingDenied && /\bfree (?:standard )?(?:shipping|delivery)\b|包邮/i.test(text);
  const shippingRestrictions: string[] = [];
  if (freeShipping) {
    if (/\bfree (?:standard )?(?:shipping|delivery)[^.!?\n]{0,40}\b(?:members?|subscribers?) only\b|\b(?:members?|subscribers?) only[^.!?\n]{0,32}\bfree shipping\b/i.test(text)) {
      shippingRestrictions.push('FREE_SHIPPING_MEMBERS_ONLY');
    }
    const region = text.match(/\bfree (?:standard )?(?:shipping|delivery) (?:to|in|within) (?:the )?([a-z ]{2,35}) only\b/i)?.[1];
    if (region && !/member|subscriber/i.test(region)) shippingRestrictions.push('FREE_SHIPPING_REGION_' + region.trim().toUpperCase().replaceAll(' ', '_'));
  }
  const codePrice = /\b(?:with|using|after|apply)\s+(?:(?:coupon|promo)\s+)?code\b/i.test(text);
  const memberPrice = /\b(?:member(?:s|['’]s)?[- ](?:only )?(?:price|pricing|deal)|(?:price|deal) for members)\b|[\d€£$][\d,.]{0,19}\s+(?:for )?members\b|会员(?:专享)?价/i.test(text);
  const period = text.match(/(?:\bper |\/)(mo|month|yr|year|week)\b/i)?.[1]?.toLowerCase();
  const billingPeriod = period === 'mo' ? 'month' : period === 'yr' ? 'year' : period;
  const annual = /\b(?:(?:billed|paid) (?:annually|yearly)|annual commitment|annual plan|annual billing)\b/i.test(text);
  const recurring = annual || !!billingPeriod ||
    /(?<!no )\b(?:auto[- ]?renews?|recurring subscription|subscription required)\b/i.test(text);
  const intro = /\b(?:first month only|new customers? only|introductory price|first order only)\b|仅限新客/i.test(text);
  return {
    ...amounts, stock, stockConflict: stockIn && (stockOut || preorder), codes: [...codes], invalidCodes: [...invalidCodes], codePrice, memberPrice, endDate: endDate(text),
    discount: discount?.[0] ?? null, discountQualifier: discount?.[1] ?? null,
    ambiguousDiscount: discounts.size > 1, freeShipping, shippingDenied, shippingRestrictions, recurring, annual, billingPeriod, intro,
    expired: /\b(?:offer (?:has )?(?:ended|expired)|promotion (?:has )?expired|sale ended|deal expired)\b|活动已结束/i.test(text),
  };
}

type Json = Record<string, unknown>;
function scalar(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function record(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseStructured(raw: Json): Offer {
  const isRange = raw.price == null && raw.lowPrice != null;
  const price = money(scalar(raw.price ?? raw.lowPrice));
  const currency = typeof raw.priceCurrency === 'string' ? raw.priceCurrency.trim().toUpperCase() : '';
  const date = scalar(raw.priceValidUntil ?? raw.validThrough).split('T')[0]!;
  return {
    price, currency: /^[A-Z]{3}$/.test(currency) ? currency : null,
    priceQualifier: price === null ? null : isRange ? 'from' : 'exact',
    availability: availability(scalar(record(raw.availability) ? raw.availability['@id'] : raw.availability)),
    endDate: isValidIsoDate(date) ? date : null,
  };
}

type Selection = { offer: Offer; match: Match; multiple: boolean; priceGap?: string };
const list = (raw: unknown): unknown[] => raw == null ? [] : Array.isArray(raw) ? raw : [raw];
const typesOf = (node: Json) => list(node['@type']).map(t => scalar(t).split('/').pop());

function selectPrice(raw: Json, asOf: string, resolve: (item: unknown) => Json | undefined): Pick<Selection, 'offer' | 'priceGap'> {
  const base = parseStructured(raw);
  const uncertain = (priceGap: string) => ({ offer: { ...base, ...emptyPrice }, priceGap });
  const upcoming = (item: Json) => {
    const start = scalar(item.validFrom).split('T')[0]!;
    return item.validFrom != null && (!isValidIsoDate(start) || start > asOf);
  };
  const conditional = (item: Json) => item.priceType != null || item.validForMemberTier != null ||
    item.eligibleQuantity != null || item.eligibleTransactionVolume != null || item.eligibleCustomerType != null ||
    item.billingDuration != null || item.billingIncrement != null || item.referenceQuantity != null;
  if (upcoming(raw)) return uncertain('VERIFY_OFFER_START_DATE');
  if (conditional(raw)) return uncertain('VERIFY_PUBLIC_PRICE');
  if (raw.priceSpecification == null) return { offer: base };

  // A crossed-out list price, member price or quantity break is not a public offer.
  // Only interpret a general-purpose unit price, never shipping fees or price components.
  let active = base.price !== null ? base : undefined;
  for (const entry of list(raw.priceSpecification)) {
    const item = resolve(entry);
    if (!item) return uncertain('VERIFY_PRICE_SPECIFICATION');
    const types = typesOf(item);
    if (types.length && !types.some(t => t === 'UnitPriceSpecification' || t === 'PriceSpecification')) continue;
    if (conditional(item) || upcoming(item)) continue;
    const unit = parseStructured(item);
    if (unit.endDate && unit.endDate < asOf) continue;
    if (unit.price === null || (item.validThrough != null && !unit.endDate)) return uncertain('VERIFY_PRICE_SPECIFICATION');
    const currency = unit.currency ?? base.currency;
    if ((active && active.price !== unit.price) || (active?.currency && currency && active.currency !== currency) ||
        (base.currency && currency && base.currency !== currency)) return uncertain('MULTIPLE_STRUCTURED_PRICES');
    active = {
      ...unit, currency: currency ?? active?.currency ?? null, availability: base.availability,
      priceQualifier: active?.priceQualifier === 'from' ? 'from' : unit.priceQualifier,
      endDate: active?.endDate ?? base.endDate ?? unit.endDate,
    };
  }
  return active ? { offer: active } : uncertain('VERIFY_PUBLIC_PRICE');
}

function selectOffer(objects: Json[], asOf: string, targetSku?: string): Selection {
  const ambiguous: Selection = { offer: emptyOffer, match: 'AMBIGUOUS', multiple: true };
  if (objects.length >= 40) return ambiguous;
  // Index only inline graph nodes. An @id is an opaque local key, never a URL to follow.
  const definitions = new Map<string, Json>();
  const nodes = [...objects];
  for (const node of nodes) {
    if (list(node['@type']).length > 16) return ambiguous;
    const id = scalar(node['@id']);
    if (id && Object.keys(node).some(key => !key.startsWith('@'))) {
      if (definitions.has(id)) return ambiguous;
      definitions.set(id, node);
    }
    for (const field of ['hasVariant', 'offers', 'priceSpecification', 'itemOffered']) {
      const children = list(node[field]);
      if (nodes.length + children.length > 200) return ambiguous;
      nodes.push(...children.filter(record));
    }
  }
  const resolve = (item: unknown) => {
    if (!record(item)) return;
    const id = scalar(item['@id']);
    return id ? definitions.get(id) : item;
  };
  const offers = new Map<Json, string>();
  const products = new Set<Json>();
  for (const entity of nodes) {
    const types = typesOf(entity);
    const isOffer = types.includes('Offer') || types.includes('AggregateOffer');
    const isProduct = types.includes('Product') || types.includes('ProductGroup') || !types.length;
    if (!isOffer && !isProduct) continue;
    if (isProduct && list(entity.hasVariant).some(v => !resolve(v))) return ambiguous;
    const product = types.includes('Product') && resolve(entity);
    if (product) products.add(product);
    const candidates = isOffer ? [entity] : list(entity.offers);
    for (const candidate of candidates) {
      const offer = resolve(candidate);
      if (!offer) return ambiguous;
      const offerTypes = typesOf(offer);
      if (offerTypes.length && !offerTypes.some(t => t === 'Offer' || t === 'AggregateOffer')) return ambiguous;
      const item = resolve(offer.itemOffered);
      if (offer.itemOffered != null && (!item || item === offer)) return ambiguous;
      const skus = new Set([offers.get(offer), scalar(offer.sku), scalar(entity.sku), scalar(item?.sku)].filter(Boolean));
      if (skus.size > 1) return ambiguous;
      offers.set(offer, skus.values().next().value ?? '');
      if (offers.size > 60) return ambiguous;
    }
  }
  const choices = [...offers].filter(([, sku]) => !targetSku || sku === targetSku);
  const multiple = offers.size > 1 || products.size > 1;
  if (choices.length > 1 || (multiple && !targetSku)) return ambiguous;
  if (!choices.length) return { offer: emptyOffer, match: targetSku ? 'SKU_NOT_FOUND' : 'UNSPECIFIED', multiple };
  return { ...selectPrice(choices[0]![0], asOf, resolve), match: targetSku ? 'SKU_MATCH' : 'SINGLE', multiple };
}

export interface ParsedLandingSignals extends Offer {
  offerMatch: Match;
  sourceConflicts: string[];
  missing: string[];
  displayedDiscountPct: number | null;
  discountQualifier: Observed['discount_qualifier'];
  visiblePromoCodes: string[];
  invalidPromoCodes: string[];
  codePrice: boolean;
  billingPeriod?: string;
  freeShippingThreshold: number | null;
  freeShippingCurrency: string | null;
  freeShippingUnconditional: boolean;
  freeShippingDenied: boolean;
  offerExpiredText: boolean;
  finePrintConditions: string[];
  sources?: { json_ld: Offer; visible: Offer };
}

export function parseLandingContent(raw: string, isHtml: boolean, targetSku?: string, asOf = new Date().toISOString().slice(0, 10)): ParsedLandingSignals {
  const page = isHtml ? extractPageEvidence(raw, { maxChars: 60_001 }) : null;
  const text = page?.text ?? raw;
  if (text.length > 60_000) {
    return { ...parseLandingSnapshot({}), offerMatch: 'UNSPECIFIED', missing: ['INCOMPLETE_BODY'] };
  }
  const gate = /^(?:access denied|just a moment|security check|verify (?:you are|you're) (?:a )?human|checking your browser|sign in to continue)\b/i;
  if (gate.test(page?.title ?? '') || gate.test(text.trimStart())) {
    return { ...parseLandingSnapshot({}), offerMatch: 'UNSPECIFIED', missing: ['ACCESS_CHALLENGE'] };
  }
  const { offer, match, multiple, priceGap } = selectOffer(page?.jsonLd ?? [], asOf, targetSku);
  if (match === 'SKU_NOT_FOUND' || match === 'AMBIGUOUS') {
    return { ...parseLandingSnapshot({}), offerMatch: match, missing: [match === 'SKU_NOT_FOUND' ? 'SKU_NOT_FOUND' : 'SELECT_OFFER_SKU'] };
  }
  // Unscoped visible copy cannot safely be assigned to a specific variant.
  const copy = parseOfferCopy(multiple ? '' : text);
  const nativeCurrency = copy.bareDollar && offer.currency && dollarCurrencies.has(offer.currency)
    ? offer.currency : copy.currency;
  const visible: Offer = {
    price: copy.price, currency: nativeCurrency, priceQualifier: copy.priceQualifier,
    availability: copy.stock, endDate: copy.endDate,
  };
  const sourceConflicts: string[] = [];
  const missing: string[] = [];
  const priceConflict = offer.price !== null && visible.price !== null &&
    (offer.price !== visible.price || (offer.currency && visible.currency && offer.currency !== visible.currency));
  const stockConflict = copy.stockConflict || (offer.availability !== 'unknown' &&
    visible.availability !== 'unknown' && offer.availability !== visible.availability);
  const dateConflict = offer.endDate && visible.endDate && offer.endDate !== visible.endDate;
  if (priceConflict) sourceConflicts.push('PRICE_SOURCE_DISAGREEMENT');
  if (stockConflict) sourceConflicts.push('STOCK_SOURCE_DISAGREEMENT');
  if (dateConflict) sourceConflicts.push('DEADLINE_SOURCE_DISAGREEMENT');
  if (priceGap) missing.push(priceGap);
  if (copy.ambiguous) missing.push('MULTIPLE_VISIBLE_PRICES');
  if (copy.ambiguousDiscount) missing.push('MULTIPLE_VISIBLE_DISCOUNTS');
  if (copy.ambiguousShipping) missing.push('AMBIGUOUS_SHIPPING_MINIMUM');
  if (!text.trim() && match === 'UNSPECIFIED') missing.push('NO_VISIBLE_CONTENT');
  const finePrintConditions = [...copy.shippingRestrictions];
  if (copy.memberPrice) finePrintConditions.push('MEMBER_PRICE');
  if (copy.recurring) finePrintConditions.push('RECURRING_OR_ANNUAL_BILLING_REQUIRED');
  if (copy.annual) finePrintConditions.push('ANNUAL_COMMITMENT');
  if (copy.intro) finePrintConditions.push('INTRODUCTORY_OR_NEW_CUSTOMER_RESTRICTION');
  if (copy.shippingAmount !== null) finePrintConditions.push('FREE_SHIPPING_MIN_ORDER_' + copy.shippingAmount);
  const uncertainPrice = priceConflict || priceGap || copy.ambiguous;
  return {
    offerMatch: match, sourceConflicts, missing, finePrintConditions,
    price: uncertainPrice ? null : offer.price ?? visible.price,
    currency: uncertainPrice ? null : offer.currency ?? visible.currency,
    priceQualifier: uncertainPrice ? null : visible.priceQualifier === 'from' ? 'from' : offer.priceQualifier ?? visible.priceQualifier,
    availability: stockConflict ? 'unknown' : offer.availability === 'unknown' ? visible.availability : offer.availability,
    endDate: dateConflict ? null : offer.endDate ?? visible.endDate,
    displayedDiscountPct: copy.discount, discountQualifier: copy.discountQualifier,
    visiblePromoCodes: copy.codes, invalidPromoCodes: copy.invalidCodes, codePrice: copy.codePrice, billingPeriod: copy.billingPeriod,
    freeShippingThreshold: copy.shippingAmount, freeShippingCurrency: copy.shippingCurrency,
    freeShippingUnconditional: copy.freeShipping && copy.shippingAmount === null && !copy.ambiguousShipping,
    freeShippingDenied: copy.shippingDenied, offerExpiredText: copy.expired,
    ...(sourceConflicts.length && { sources: { json_ld: offer, visible } }),
  };
}

export function parseLandingSnapshot(snap: NonNullable<AdLandingDriftInput['landing_snapshot']>, targetSku?: string): ParsedLandingSignals {
  const matched = !targetSku || targetSku === snap.sku;
  const threshold = snap.free_shipping_threshold ?? null;
  const shippingConflict = !!snap.free_shipping_unconditional && !!threshold;
  return {
    offerMatch: matched ? targetSku ? 'SKU_MATCH' : 'SINGLE' : 'SKU_NOT_FOUND',
    sourceConflicts: shippingConflict ? ['SHIPPING_SOURCE_DISAGREEMENT'] : [],
    missing: matched ? [] : ['SKU_NOT_FOUND'],
    price: matched ? snap.actual_price ?? null : null, currency: matched ? snap.currency ?? null : null,
    priceQualifier: matched && snap.actual_price != null ? snap.price_qualifier ?? 'exact' : null,
    availability: matched ? snap.availability ?? 'unknown' : 'unknown',
    endDate: matched ? snap.promo_end_date ?? null : null, offerExpiredText: matched && !!snap.offer_expired,
    displayedDiscountPct: matched ? snap.displayed_discount_pct ?? null : null,
    discountQualifier: matched && snap.displayed_discount_pct != null ? snap.discount_qualifier ?? 'exact' : null,
    visiblePromoCodes: matched ? (snap.visible_promo_codes ?? []).map(c => c.toUpperCase()) : [],
    invalidPromoCodes: matched ? (snap.invalid_promo_codes ?? []).map(c => c.toUpperCase()) : [],
    codePrice: !!snap.price_after_code,
    freeShippingThreshold: matched && !shippingConflict ? threshold : null,
    freeShippingCurrency: snap.currency ?? null,
    freeShippingUnconditional: matched && !!snap.free_shipping_unconditional && !shippingConflict, freeShippingDenied: false,
    finePrintConditions: threshold === null ? [] : ['FREE_SHIPPING_MIN_ORDER_' + threshold],
  };
}
