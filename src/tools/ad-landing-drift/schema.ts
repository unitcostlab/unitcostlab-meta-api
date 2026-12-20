import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';

const sku = z.string().trim().min(1).max(100);
const market = z.string().trim().toUpperCase().regex(/^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/);
const promoCode = z.string().trim().toUpperCase().min(2).max(40);
const priceQualifier = z.enum(['exact', 'from']);
const discountQualifier = z.enum(['exact', 'up_to']);

export const ClaimedOfferSchema = z.strictObject({
  price: z.number().finite().min(0).max(1_000_000).optional(),
  price_qualifier: priceQualifier.optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  discount_pct: z.number().finite().min(0).max(99).optional(),
  discount_qualifier: discountQualifier.optional(),
  promo_code: z.string().trim().min(2).max(40).optional(),
  price_after_code: z.boolean().optional().describe('True when the stated price requires application of the advertised code.'),
  free_shipping_claimed: z.boolean().optional(),
  free_shipping_threshold: z.number().finite().min(0).max(100_000).optional(),
  promo_end_date: z.string().date().optional(),
  in_stock_claimed: z.boolean().optional(),
});

export const LandingSnapshotSchema = z.strictObject({
  sku: sku.optional(),
  actual_price: z.number().finite().min(0).max(1_000_000).nullable().optional(),
  price_qualifier: priceQualifier.optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  availability: z.enum(['in_stock', 'out_of_stock', 'preorder', 'discontinued', 'unknown']).optional(),
  displayed_discount_pct: z.number().finite().min(0).max(99).nullable().optional(),
  discount_qualifier: discountQualifier.optional(),
  visible_promo_codes: z.array(z.string().trim().min(2).max(40)).max(10).optional(),
  invalid_promo_codes: z.array(z.string().trim().min(2).max(40)).max(10).optional()
    .describe('Codes explicitly rejected or expired. A code absent from the page is not necessarily invalid.'),
  price_after_code: z.boolean().optional().describe('True only if actual_price already reflects application of the advertised coupon.'),
  free_shipping_threshold: z.number().finite().min(0).max(100_000).nullable().optional(),
  free_shipping_unconditional: z.boolean().optional(),
  offer_expired: z.boolean().optional(),
  promo_end_date: z.string().date().optional(),
});

export const AdLandingDriftInputBaseSchema = z.strictObject({
  target_market: market.optional().describe('Advertised market, e.g. US or US-CA. Supply landing_market from the same capture to compare a local offer.'),
  landing_market: market.optional().describe('Market observed at the final URL. Never inferred from currency.'),
  spoken_promos: z.strictObject({
    mentions: z.array(z.strictObject({
      at_seconds: z.number().finite().min(0).max(86400), code: promoCode,
    })).min(1).max(20),
    campaigns: z.array(z.strictObject({
      code: promoCode, from: z.string().date(), through: z.string().date(),
    })).max(40),
  }).optional().describe('Timestamped transcript codes and the authoritative campaign windows for this market and SKU. Dates are inclusive.'),
  ad_platform: z.enum(['meta', 'google', 'tiktok', 'linkedin', 'generic']).optional().default('generic'),
  ad_headline: z.string().trim().min(2).max(300).describe('Ad headline or primary hook text.'),
  ad_body: z.string().trim().max(2000).optional().describe('Ad body copy / CTA text containing offer claims.'),
  as_of_date: z
    .string()
    .date()
    .optional()
    .describe('Reference ISO date (YYYY-MM-DD) for checking expired promo dates.'),
  claimed_offer: ClaimedOfferSchema.optional().describe(
    'Optional structured ad claims. Missing fields are auto-extracted deterministically from ad_headline + ad_body.',
  ),
  target_sku: sku.optional().describe('Exact advertised SKU for Product/Offer JSON-LD or landing_snapshot.sku. Omit to abstain on ambiguous variants.'),
  landing_url: z
    .string()
    .trim()
    .url()
    .max(600)
    .optional()
    .describe('Public landing page URL (SSRF-guarded live fetch when landing_html/landing_text/landing_snapshot omitted).'),
  landing_html: z
    .string()
    .min(10)
    .max(120_000)
    .optional()
    .describe('Optional offline landing page HTML (extracts Product/Offer JSON-LD + visible text).'),
  landing_text: z.string().min(10).max(60_000).optional().describe('Optional offline landing page visible text.'),
  landing_snapshot: LandingSnapshotSchema.optional().describe('Optional pre-parsed landing page snapshot.'),
});

export const AdLandingDriftInputSchema = AdLandingDriftInputBaseSchema.superRefine((val, ctx) => {
  val.spoken_promos?.campaigns.forEach((c, i) => {
    if (c.from > c.through) ctx.addIssue({ code: 'custom', path: ['spoken_promos', 'campaigns', i], message: 'Campaign end before start.' });
  });
  if (!val.landing_url && !val.landing_html && !val.landing_text && !val.landing_snapshot) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['landing_url'],
      message: 'Provide at least one landing page source: landing_url, landing_html, landing_text, or landing_snapshot.',
    });
  }
});

export type AdLandingDriftInput = z.infer<typeof AdLandingDriftInputSchema>;

export const AdVerdictSchema = z.enum(['ALIGNED', 'MINOR_DISCLOSURE_GAP', 'CONFLICT_DETECTED', 'CRITICAL_AD_WASTE_STOP', 'INSUFFICIENT_EVIDENCE']);
export const AdActionSchema = z.enum(['KEEP_RUNNING', 'UPDATE_AD_DISCLOSURE', 'FIX_LANDING_OR_AD', 'PAUSE_AD_IMMEDIATELY', 'VERIFY_LANDING']);
export const AdDecisionSchema = z.strictObject({
  action: AdActionSchema,
  priority_code: z.string().nullable().describe('First conflict or evidence gap to address. Null when the checked claims align.'),
  matched_claims: z.array(z.string()),
  missing_evidence: z.array(z.string()).describe('Missing or inconclusive evidence. A missing code does not prove coupon rejection.'),
  source_conflicts: z.array(z.string()).describe('Inconsistent page signals. Resolve them for the advertised SKU before changing the ad.'),
  offer_match: z.enum(['SINGLE', 'SKU_MATCH', 'AMBIGUOUS', 'SKU_NOT_FOUND', 'UNSPECIFIED']),
});

export interface AdLandingConflict {
  code: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  ad_claim: string;
  landing_observed: string;
  summary: string;
}

export interface AdLandingDriftOutput {
  spoken_checks?: { at_seconds: number; code: string; status: 'ACTIVE' | 'EXPIRED' | 'NOT_STARTED' | 'UNKNOWN' }[];
  meta: {
    rules_version: string;
    latency_ms: number;
    landing_source: 'live_url' | 'html' | 'text' | 'snapshot';
    final_url: string | null;
    http_status: number | null;
    as_of_date: string;
    cache_hit: boolean;
    compacted?: boolean;
  };
  verdict: z.infer<typeof AdVerdictSchema>;
  recommended_action: z.infer<typeof AdActionSchema>;
  decision: z.infer<typeof AdDecisionSchema>;
  extracted_ad_claims: {
    price: number | null;
    currency: string | null;
    price_qualifier: z.infer<typeof priceQualifier> | null;
    discount_pct: number | null;
    discount_qualifier: z.infer<typeof discountQualifier> | null;
    promo_code: string | null;
    free_shipping_claimed: boolean;
    free_shipping_threshold: number | null;
    promo_end_date: string | null;
    in_stock_claimed: boolean;
  };
  observed_landing: {
    price: number | null;
    currency: string | null;
    price_qualifier: z.infer<typeof priceQualifier> | null;
    availability: 'in_stock' | 'out_of_stock' | 'preorder' | 'discontinued' | 'unknown';
    displayed_discount_pct: number | null;
    discount_qualifier: z.infer<typeof discountQualifier> | null;
    visible_promo_codes: string[];
    free_shipping_threshold: number | null;
    promo_end_date: string | null;
    fine_print_conditions: string[];
    sources?: Record<'json_ld' | 'visible', {
      price: number | null;
      currency: string | null;
      price_qualifier: z.infer<typeof priceQualifier> | null;
      availability: NonNullable<z.infer<typeof LandingSnapshotSchema>['availability']>;
      promo_end_date: string | null;
    }>;
  };
  summary: {
    conflict_count: number;
    critical_count: number;
    high_count: number;
    price_gap_usd: number | null;
    price_gap: number | null;
    price_gap_currency: string | null;
  };
  conflicts: AdLandingConflict[];
}

export const AD_LANDING_DRIFT_SEO_METADATA = {
  slug: 'ad-landing-drift',
  routePath: '/v1/ad-landing-drift',
  mcpName: 'check_ad_landing_drift',
  title: 'Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor',
  creditsPerCall: 6,
  priceUsd: Number((6 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Decide whether to pause a paid ad, fix a claim, or verify missing evidence. Compare price and currency, discount conditions, coupon visibility, free-shipping minimums, expiry and stock against a public landing page or snapshot. Set target_sku for variants. Distinguishes JSON-LD vs visible copy conflicts and missing evidence from confirmed ad drift. Returns decision.action, priority_code and ranked fixes. A visible coupon is not a checkout test. For historical reference prices use check_promo_price_compliance.',
  tags: [
    'ad-compliance',
    'ad-policy',
    'landing-page',
    'landing-page-qa',
    'meta-ads',
    'google-ads',
    'tiktok-ads',
    'wasted-ad-spend',
    'out-of-stock-check',
    'cro',
    'paid-media',
    'promo-audit',
  ],
  inputExample: {
    ad_platform: 'meta',
    as_of_date: '2026-12-20',
    ad_headline: '$39 Flash Sale — 40% Off + Free Shipping',
    ad_body: 'Use code FLASH40 before 2026-12-15. In stock and ready to ship today!',
    landing_html:
      '<html><head><title>AeroDesk Lamp</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"AeroDesk Lamp","offers":{"@type":"Offer","price":"64.00","priceCurrency":"USD","availability":"https://schema.org/OutOfStock"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>',
  },
} as const;
