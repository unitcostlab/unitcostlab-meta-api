import { currencyScale, supportedCurrencies } from '../../../core/currency.js';
import { round2 } from '../../../core/text-extract.js';
import type { AdLandingConflict, AdLandingDriftInput, AdLandingDriftOutput } from './schema.js';
import { parseLandingSnapshot, parseOfferCopy, type ParsedLandingSignals } from './offer.js';
import { inspectCheckout } from './checkout.js';

export { parseLandingContent, type ParsedLandingSignals } from './offer.js';

export const AD_LANDING_DRIFT_RULES_VERSION = '2026-12-landing-evidence-v2.1';
const severityRank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

function describeSource(source: NonNullable<ParsedLandingSignals['sources']>['visible']) {
  return {
    price: source.price, currency: source.currency, price_qualifier: source.priceQualifier,
    availability: source.availability, promo_end_date: source.endDate,
  };
}

export function evaluateAdLandingDrift(params: {
  input: AdLandingDriftInput;
  landing: ParsedLandingSignals;
  landingSource: AdLandingDriftOutput['meta']['landing_source'];
  finalUrl: string | null;
  httpStatus: number | null;
  cacheHit: boolean;
  latencyMs: number;
}): AdLandingDriftOutput {
  const { input, landingSource, finalUrl, httpStatus, cacheHit, latencyMs } = params;
  const unaligned = input.target_market && input.landing_market !== input.target_market;
  const landing = unaligned ? parseLandingSnapshot({}, input.target_sku) : params.landing;
  const asOf = input.as_of_date ?? new Date().toISOString().slice(0, 10);
  const adText = input.ad_headline + '\n' + (input.ad_body ?? '');
  const parsed = parseOfferCopy(adText);
  const supplied = input.claimed_offer;
  const price = supplied?.price ?? parsed.price;
  const currency = supplied?.currency ?? parsed.currency;
  const priceQualifier = price === null ? null : supplied?.price_qualifier ?? parsed.priceQualifier ?? 'exact';
  const discount = supplied?.discount_pct ?? parsed.discount;
  const discountQualifier = discount === null ? null : supplied?.discount_qualifier ?? parsed.discountQualifier ?? 'exact';
  const promo = supplied?.promo_code?.toUpperCase() ?? parsed.codes[0] ?? null;
  const minimum = supplied?.free_shipping_threshold ?? parsed.shippingAmount;
  const freeShipping = supplied?.free_shipping_claimed ?? (parsed.freeShipping || minimum !== null);
  const deadline = supplied?.promo_end_date ?? parsed.endDate;
  const claimsStock = supplied?.in_stock_claimed ?? parsed.stock === 'in_stock';
  const afterCode = supplied?.price_after_code ?? parsed.codePrice;
  const checkout = input.checkout && inspectCheckout(input, landing, promo, afterCode, adText, deadline);
  const contrary = supplied && (
    supplied.price != null && parsed.price != null && supplied.price !== parsed.price ||
    supplied.currency && parsed.currency && !parsed.bareDollar && supplied.currency !== parsed.currency ||
    supplied.discount_pct != null && parsed.discount != null && supplied.discount_pct !== parsed.discount ||
    supplied.promo_code && parsed.codes.length > 0 && !parsed.codes.includes(promo!) ||
    supplied.promo_end_date && parsed.endDate && supplied.promo_end_date !== parsed.endDate ||
    supplied.free_shipping_threshold != null && parsed.shippingAmount != null && supplied.free_shipping_threshold !== parsed.shippingAmount ||
    supplied.price_after_code === false && parsed.codePrice ||
    supplied.in_stock_claimed === false && parsed.stock === 'in_stock'
  );
  const sourceConflicts = [...landing.sourceConflicts];
  if (contrary) sourceConflicts.unshift('AD_COPY_CLAIM_CONFLICT');
  const matched: string[] = [];
  const missing = [...landing.missing];
  if (unaligned) missing.unshift(input.landing_market ? 'MARKET_MISMATCH' : 'MARKET_UNKNOWN');
  const conflicts: AdLandingConflict[] = [];
  const flag = (code: string, severity: AdLandingConflict['severity'], ad: string, observed: string, summary: string) => {
    conflicts.push({ code, severity, ad_claim: ad, landing_observed: observed, summary });
  };
  if (checkout?.issue === 'FALSE_NO_MINIMUM') {
    flag(checkout.issue, 'CRITICAL', 'No minimum', checkout.currency + ' ' + checkout.threshold,
      'Remove the no-minimum claim and disclose the code requirement.');
  } else if (checkout?.issue === 'UNDISCLOSED_CODE_MINIMUM') {
    flag(checkout.issue, 'CRITICAL', checkout.advertised + ' units', checkout.required + ' units minimum',
      'Disclose the minimum, then retest this SKU at that quantity before resuming.');
  } else if (checkout?.issue === 'CHECKOUT_CLOSES_EARLY') {
    flag(checkout.issue, 'HIGH', deadline!, checkout.closes!, 'Correct the cutoff and stop the ad by the campaign closing instant.');
  } else if (checkout?.issue === 'CHECKOUT_CODE_REJECTED' || checkout?.issue === 'CHECKOUT_CAMPAIGN_ENDED') {
    flag(checkout.issue, 'CRITICAL', promo!, checkout.closes ?? 'Code unavailable for tested line',
      'Pause this offer. Restore the code and repeat the same basket test.');
  } else if (checkout?.issue) missing.unshift(checkout.issue);
  else if (checkout) matched.push('CHECKOUT_CODE_APPLIED');
  else if (input.target_sku && input.target_market && promo) missing.push('VERIFY_CODE_AT_CHECKOUT');
  const spoken: AdLandingDriftOutput['spoken_checks'] = input.spoken_promos?.mentions.map(({ code, at_seconds }) => {
    const windows = input.spoken_promos!.campaigns.filter(c => c.code === code);
    const status = !windows.length ? 'UNKNOWN' : windows.some(c => c.from <= asOf && asOf <= c.through) ? 'ACTIVE'
      : windows.every(c => c.from > asOf) ? 'NOT_STARTED' : 'EXPIRED';
    if (status === 'UNKNOWN') missing.push('VERIFY_SPOKEN_CODE_AT_' + at_seconds);
    else if (status !== 'ACTIVE') flag('SPOKEN_CODE_' + status, 'HIGH', code + ' @' + at_seconds + 's', asOf, 'Review this timestamp against the campaign calendar.');
    else matched.push('SPOKEN_CODE_ACTIVE_AT_' + at_seconds);
    return { code, at_seconds, status };
  });
  if (price === null && parsed.ambiguous) missing.push('CLARIFY_AD_PRICE');
  if (discount === null && parsed.ambiguousDiscount) missing.push('CLARIFY_AD_DISCOUNT');
  if (parsed.codes.length > 1 && !supplied?.promo_code) missing.push('CLARIFY_AD_CODE');
  if (supplied?.free_shipping_threshold === undefined && parsed.ambiguousShipping) missing.push('CLARIFY_AD_SHIPPING');
  if (!claimsStock && !deadline && !freeShipping && !promo && discount === null && price === null) missing.push('NO_TESTABLE_CLAIM');

  if (httpStatus === 404 || httpStatus === 410) {
    flag('LANDING_HTTP_ERROR', 'CRITICAL', 'Live destination', 'HTTP ' + httpStatus, 'Restore the destination or replace the ad URL.');
  } else if (httpStatus !== null && (httpStatus < 200 || httpStatus >= 300)) {
    missing.push('VERIFY_DESTINATION_HTTP_' + httpStatus);
  }
  if (landing.availability === 'out_of_stock' || landing.availability === 'discontinued') {
    flag('OUT_OF_STOCK_CONFLICT', 'CRITICAL', claimsStock ? 'Ready to ship' : 'Active promotion', landing.availability,
      'Pause this SKU or direct clicks to an available offer.');
  } else if (claimsStock) {
    if (landing.availability === 'preorder') {
      flag('PREORDER_NOT_IN_STOCK', 'HIGH', 'Ready to ship', 'Preorder or backorder', 'Disclose the preorder and remove immediate shipping claims.');
    } else if (landing.availability === 'unknown') missing.push('VERIFY_STOCK');
    else matched.push('STOCK');
  }

  if (deadline && deadline < asOf) {
    flag('PROMO_DATE_EXPIRED', 'CRITICAL', deadline, 'As of ' + asOf, 'Remove the expired promotion before resuming traffic.');
  } else if (landing.offerExpiredText || (landing.endDate && landing.endDate < asOf)) {
    flag('LANDING_PROMO_EXPIRED', 'CRITICAL', deadline ?? 'Active promotion', landing.endDate ?? 'Expired notice',
      'Restore the promotion or stop routing clicks to the expired offer.');
  } else if (deadline) {
    if (!landing.endDate) missing.push('VERIFY_PROMO_DEADLINE');
    else if (landing.endDate !== deadline) {
      flag('PROMO_DEADLINE_MISMATCH', landing.endDate < deadline ? 'HIGH' : 'MEDIUM',
        deadline, landing.endDate, 'Use the same end date in the ad and on the landing page.');
    } else matched.push('DEADLINE');
  }

  let gap: number | null = null;
  if (price !== null) {
    const actual = checkout?.payable ?? landing.price;
    if (actual === null) missing.push('VERIFY_PRICE');
    else if (!currency || !landing.currency || !supportedCurrencies.has(currency) || !supportedCurrencies.has(landing.currency)) {
      missing.push('VERIFY_PRICE_CURRENCY');
    } else if (currency !== landing.currency) {
      flag('CURRENCY_MISMATCH', 'HIGH', currency, landing.currency, 'Check market targeting and currency. No exchange rate assumed.');
    } else if (parsed.billingPeriod && landing.billingPeriod && parsed.billingPeriod !== landing.billingPeriod) {
      flag('BILLING_PERIOD_MISMATCH', 'HIGH', parsed.billingPeriod, landing.billingPeriod,
        'Use the same payment period before comparing prices.');
    } else if (parsed.billingPeriod && !landing.billingPeriod) {
      missing.push('VERIFY_BILLING_PERIOD');
    } else if (landing.finePrintConditions.includes('MEMBER_PRICE') && !parsed.memberPrice) {
      flag('MEMBER_PRICE_ELIGIBILITY_OMITTED', 'HIGH', 'Unqualified price', 'Member price', 'Disclose the membership requirement or use a public price.');
    } else if (parsed.memberPrice && !landing.finePrintConditions.includes('MEMBER_PRICE')) {
      missing.push('VERIFY_MEMBER_PRICE');
    } else if (landing.codePrice && !promo && !supplied?.price_after_code) {
      flag('COUPON_CONDITION_OMITTED', 'HIGH', 'Unqualified price', 'With coupon', 'Disclose the coupon needed for this price.');
    } else if ((afterCode && !landing.codePrice && checkout?.payable === undefined) ||
      (landing.codePrice && promo && landing.visiblePromoCodes.length && !landing.visiblePromoCodes.includes(promo))) {
      missing.push('VERIFY_DISCOUNTED_CHECKOUT_PRICE');
    } else if (priceQualifier === 'from' && landing.priceQualifier === 'exact' && actual > price && !input.target_sku) {
      missing.push('VERIFY_ENTRY_PRICE');
    } else if (priceQualifier === 'exact' && landing.priceQualifier === 'from' && actual <= price) {
      missing.push('VERIFY_EXACT_VARIANT_PRICE');
    } else {
      const scale = currencyScale(currency);
      const target = Math.round(price * scale);
      const observed = Math.round(actual * scale);
      if (target / scale !== price || observed / scale !== actual) missing.push('VERIFY_PRICE_PRECISION');
      else {
        gap = (observed - target) / scale;
        if (gap > 0) {
          const pct = price ? round2(gap * 100 / price) : null;
          flag(checkout?.payable === undefined ? 'PRICE_HIGHER_ON_LANDING' : 'PRICE_HIGHER_AT_CHECKOUT', pct === null || pct >= 15 ? 'CRITICAL' : 'HIGH',
            currency + ' ' + price, currency + ' ' + actual, 'Honor the advertised price or revise the offer' + (pct ? ' (+' + pct + '%).' : '.'));
        } else if (gap < 0 && priceQualifier === 'exact') {
          flag('PRICE_LOWER_ON_LANDING', 'MEDIUM', currency + ' ' + price, currency + ' ' + actual, 'Refresh the ad to show the lower price.');
        } else matched.push('PRICE');
      }
    }
  }

  if (discount !== null) {
    const actual = landing.displayedDiscountPct ?? (checkout?.applicable ? checkout.discount! : null);
    if (checkout?.applicable && landing.displayedDiscountPct != null &&
      Math.abs(landing.displayedDiscountPct - checkout.discount!) > 1e-8) sourceConflicts.push('CHECKOUT_DISCOUNT_CONFLICT');
    if (actual === null) missing.push('VERIFY_DISCOUNT');
    else if (discountQualifier === 'up_to' && landing.discountQualifier === 'exact' && actual < discount) {
      missing.push('VERIFY_MAX_DISCOUNT');
    } else if (actual < discount) {
      flag('DISCOUNT_MISMATCH', 'HIGH', discount + '%', actual + '%', 'Lower the advertised discount or correct the on-page offer.');
    } else if (discountQualifier === 'exact' && landing.discountQualifier === 'up_to') {
      flag('DISCOUNT_QUALIFIER_OMITTED', 'HIGH', discount + '%', 'Up to ' + actual + '%', 'Disclose the maximum and qualifying items.');
    } else matched.push('DISCOUNT');
  }
  if (promo) {
    if (landing.invalidPromoCodes.includes(promo)) {
      flag('PROMO_CODE_REJECTED', 'HIGH', promo, 'Invalid or expired', 'Replace the code or restore the advertised promotion.');
    } else if (landing.visiblePromoCodes.includes(promo)) matched.push('PROMO_CODE_VISIBLE');
    else if (!checkout?.applicable) missing.push('PROMO_CODE_NOT_VISIBLE_ON_LANDING');
  }
  if (freeShipping) {
    const required = landing.freeShippingThreshold;
    const adCurrency = supplied?.currency ?? parsed.shippingCurrency ?? currency;
    const actualCurrency = landing.freeShippingCurrency ?? landing.currency;
    const restriction = landing.finePrintConditions.find(c =>
      (c === 'FREE_SHIPPING_MEMBERS_ONLY' || c.startsWith('FREE_SHIPPING_REGION_')) && !parsed.shippingRestrictions.includes(c));
    if (landing.freeShippingDenied) {
      flag('FREE_SHIPPING_UNAVAILABLE', 'HIGH', 'Free shipping', 'Explicitly unavailable', 'Remove the shipping claim or enable it.');
    } else if (restriction) {
      flag('FREE_SHIPPING_ELIGIBILITY_OMITTED', 'HIGH', 'Free shipping', restriction, 'Disclose where and for whom shipping is free.');
    } else if (required !== null && required > 0) {
      const observed = (actualCurrency ? actualCurrency + ' ' : '') + required;
      if (!minimum) {
        flag('FREE_SHIPPING_THRESHOLD_OMITTED_IN_AD', 'HIGH', 'Free shipping', observed, 'State the minimum order in the ad.');
      } else if (!adCurrency || !actualCurrency || adCurrency !== actualCurrency) missing.push('VERIFY_SHIPPING_CURRENCY');
      else if (required > minimum) {
        flag('FREE_SHIPPING_MINIMUM_HIGHER', 'HIGH', adCurrency + ' ' + minimum, observed, 'Raise the advertised minimum or lower it on the page.');
      } else matched.push('FREE_SHIPPING');
    } else if (landing.freeShippingUnconditional || required === 0) matched.push('FREE_SHIPPING');
    else if (!landing.missing.includes('AMBIGUOUS_SHIPPING_MINIMUM')) missing.push('VERIFY_FREE_SHIPPING');
  }
  if (landing.finePrintConditions.includes('ANNUAL_COMMITMENT') && !parsed.annual && parsed.billingPeriod !== 'year') {
    flag('UNDISCLOSED_ANNUAL_COMMITMENT', 'HIGH', 'No annual term stated', 'Annual commitment', 'State the annual billing requirement.');
  } else if (landing.finePrintConditions.includes('RECURRING_OR_ANNUAL_BILLING_REQUIRED') &&
    !parsed.recurring && !/\b(?:subscription|annually|annual plan)\b/i.test(adText)) {
    flag('UNDISCLOSED_SUBSCRIPTION_OR_ANNUAL_TERM', 'MEDIUM', 'No term stated', 'Recurring or annual billing', 'State the billing commitment.');
  }
  if (landing.finePrintConditions.includes('INTRODUCTORY_OR_NEW_CUSTOMER_RESTRICTION') && !parsed.intro) {
    flag('UNDISCLOSED_INTRODUCTORY_TERM', 'MEDIUM', 'No restriction stated', 'Introductory or first order', 'State who qualifies and for how long.');
  }

  conflicts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  const criticalCount = conflicts.filter(c => c.severity === 'CRITICAL').length;
  const highCount = conflicts.filter(c => c.severity === 'HIGH').length;
  let verdict: AdLandingDriftOutput['verdict'];
  let action: AdLandingDriftOutput['recommended_action'];
  if (contrary || checkout && (sourceConflicts.length || checkout.issue && missing.includes(checkout.issue))) {
    verdict = 'INSUFFICIENT_EVIDENCE';
    action = 'VERIFY_LANDING';
    gap = null;
  } else if (criticalCount) {
    verdict = 'CRITICAL_AD_WASTE_STOP';
    action = 'PAUSE_AD_IMMEDIATELY';
  } else if (highCount) {
    verdict = 'CONFLICT_DETECTED';
    action = 'FIX_LANDING_OR_AD';
  } else if (landing.sourceConflicts.length || missing.length) {
    verdict = 'INSUFFICIENT_EVIDENCE';
    action = 'VERIFY_LANDING';
  } else if (conflicts.length) {
    verdict = 'MINOR_DISCLOSURE_GAP';
    action = 'UPDATE_AD_DISCLOSURE';
  } else {
    verdict = 'ALIGNED';
    action = 'KEEP_RUNNING';
  }

  return {
    meta: {
      rules_version: AD_LANDING_DRIFT_RULES_VERSION, latency_ms: latencyMs, landing_source: landingSource,
      final_url: finalUrl, http_status: httpStatus, as_of_date: asOf, cache_hit: cacheHit,
    },
    verdict, recommended_action: action,
    ...(spoken && { spoken_checks: spoken }),
    decision: {
      action, priority_code: action === 'VERIFY_LANDING' ? sourceConflicts[0] ?? missing[0]! : conflicts[0]?.code ?? null,
      matched_claims: contrary ? [] : matched, missing_evidence: missing, source_conflicts: sourceConflicts, offer_match: landing.offerMatch,
      ...(checkout && { checkout }),
    },
    extracted_ad_claims: {
      price, currency, price_qualifier: priceQualifier, discount_pct: discount, discount_qualifier: discountQualifier,
      promo_code: promo, free_shipping_claimed: freeShipping, free_shipping_threshold: minimum,
      promo_end_date: deadline, in_stock_claimed: claimsStock,
    },
    observed_landing: {
      price: landing.price, currency: landing.currency, price_qualifier: landing.priceQualifier, availability: landing.availability,
      displayed_discount_pct: landing.displayedDiscountPct, discount_qualifier: landing.discountQualifier,
      visible_promo_codes: landing.visiblePromoCodes, free_shipping_threshold: landing.freeShippingThreshold,
      promo_end_date: landing.endDate, fine_print_conditions: landing.finePrintConditions,
      ...(landing.sources && { sources: {
        json_ld: describeSource(landing.sources.json_ld), visible: describeSource(landing.sources.visible),
      } }),
    },
    summary: {
      conflict_count: conflicts.length, critical_count: criticalCount, high_count: highCount,
      price_gap_usd: currency === 'USD' ? gap : null, price_gap: gap, price_gap_currency: gap === null ? null : currency,
    },
    conflicts,
  };
}
