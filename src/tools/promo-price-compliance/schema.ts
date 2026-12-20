import { z } from 'zod';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { ReleaseDecisionSchema, ReleaseFindingSchema, type ReleaseGate } from '../../core/release-gate.js';
import { isValidIsoDate } from '../../core/temporal-rules.js';

export const PROMO_JURISDICTIONS = [
  'EU_GENERIC',
  'EU_DE',
  'EU_FR',
  'EU_NL',
  'EU_IT',
  'EU_ES',
  'EU_PL',
  'EU_BE',
  'UK',
  'US_FEDERAL',
  'US_CA',
  'US_NY',
] as const;
export type PromoJurisdiction = (typeof PROMO_JURISDICTIONS)[number];

export const PROMO_PRODUCT_TYPES = [
  'tangible_goods',
  'perishable_goods',
  'digital_content_or_service',
  'service',
] as const;
export type PromoProductType = (typeof PROMO_PRODUCT_TYPES)[number];

export const PROMO_OFFER_TYPES = [
  'standard_discount',
  'sitewide_promo_code',
  'rrp_comparison',
  'subscription_intro',
] as const;
export type PromoOfferType = (typeof PROMO_OFFER_TYPES)[number];

const IsoDateRequiredSchema = z
  .string()
  .trim()
  .refine(isValidIsoDate, 'Use valid YYYY-MM-DD ISO date');

const IsoDateOptionalSchema = IsoDateRequiredSchema.optional();

const Identifier = z.string().trim().min(1).max(80).regex(/^[^\x00-\x1f\x7f]+$/u)
  .refine(text => !/[\ud800-\udfff]/u.test(text), 'Use a valid Unicode identifier');
const Currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/)
  .refine(code => supportedCurrencies.has(code), 'Use a supported ISO 4217 currency');

/** Decimal strings are bounded before conversion, so every allowed minor-unit integer is safe. */
function money(allowZero = false) {
  const number = z.number().finite().max(10_000_000);
  return z.union([
    allowZero ? number.nonnegative() : number.positive(),
    z.string().max(13).regex(/^[0-9]{1,8}(?:\.[0-9]{1,4})?$/)
      .transform(Number)
      .refine(value => value <= 10_000_000 && (allowZero || value > 0), 'Amount outside permitted range'),
  ]);
}

function representable(value: number, scale: number): boolean {
  return Math.round(value * scale) / scale === value;
}

const percent = z.number().finite().min(0).max(100)
  .refine(value => representable(value, 100), 'At most two decimal places');

const landingSnapshot = z.strictObject({
  actual_price: money(),
  currency: Currency,
  displayed_reference_price: money().optional(),
  displayed_discount_pct: percent.optional(),
  displayed_discount_amount: money(true).optional(),
});

export const PriceHistoryPointSchema = z.object({
  date: IsoDateRequiredSchema,
  price: money().describe('Actual public price, including generally available codes and earlier sales.'),
  seller_id: Identifier.optional().describe('Opaque case-sensitive merchant identifier, without personal information.'),
  channel_id: Identifier.optional().describe('Sales channel or individual point of sale.'),
  sku: Identifier.optional().describe('Exact variant identifier, case-sensitive.'),
  currency: Currency.optional().describe('ISO 4217. No currency conversion.'),
  is_promo: z.boolean().default(false).describe('Mark every step of a continuous reduction true.'),
  is_expiry_clearance: z.boolean().optional().describe('ES only. Food-waste markdown close to the expiry or best-before date.'),
}).strict();

export const PromoPriceComplianceInputBaseSchema = z.object({
  jurisdiction: z.enum(PROMO_JURISDICTIONS).default('EU_GENERIC'),
  seller_id: Identifier.optional().describe('Exact trader to screen. Required when the feed includes seller identifiers.'),
  channel_id: Identifier.default('default_webshop').describe('One seller and one point of sale.'),
  sku: Identifier.optional().describe('Exact variant to screen. Required for a feed with SKU labels.'),
  product_type: z.enum(PROMO_PRODUCT_TYPES).default('tangible_goods'),
  offer_type: z.enum(PROMO_OFFER_TYPES).default('standard_discount'),
  currency: Currency.default('EUR').describe('ISO 4217. Amounts must be representable in the currency’s minor unit.'),
  promo_start_date: IsoDateRequiredSchema.describe('Local first day of this reduction. For CA, use the advertisement publication date.'),
  as_of_date: IsoDateOptionalSchema.describe('Last date of available evidence, defaults to promo_start_date. Future rows are ignored.'),
  promo_price: money().describe('New price, as a number or plain decimal string such as "79.90".'),
  claimed_reference_price: money().optional().describe('Former price presented as the discount base.'),
  claimed_discount_pct: percent.optional().describe('Percentage points, up to two decimal places.'),
  claimed_discount_amount: money(true).optional().describe('Claimed savings, in the same currency as promo_price.'),
  landing_snapshot: landingSnapshot.optional().describe(
    'Check the linked page for this exact offer in the same call. Supply its actual visible prices and savings independently of the ad.',
  ),
  history_mode: z.enum(['observations', 'daily_lows', 'complete_changes']).default('observations')
    .describe('Observations can flag errors only. Supply every daily public low, or an opening price and every effective price change through yesterday without interruptions.'),
  price_history: z.array(PriceHistoryPointSchema).max(200).default([])
    .describe('Local calendar dates. Unlabelled dimensions inherit only in single-scope feeds. Use daily_lows for multiple prices on the same day.'),
  product_launch_date: IsoDateOptionalSchema.describe('First public offer by this seller, excluding relaunches.'),
  is_progressive_reduction: z.boolean().default(false),
  progressive_campaign_start_date: IsoDateOptionalSchema.describe('First reduction in this single uninterrupted campaign.'),
  progressive_campaign_end_date: IsoDateOptionalSchema.describe('Last included campaign day. Documents the defined period for French successive reductions.'),
  expiry_clearance_disclosed: z.boolean().optional().describe('DE only. Was impending spoilage or expiry the reason for the markdown and identified to consumers?'),
  disclosed_former_price_date: IsoDateOptionalSchema.describe('CA only. Exact date of the prevailing former price clearly and conspicuously stated in the ad.'),
  is_personalized_or_loyalty_only: z.boolean().default(false),
}).strict();

export const PromoPriceComplianceInputSchema = PromoPriceComplianceInputBaseSchema.superRefine((val, ctx) => {
  const issue = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  const scales = new Map<string, number>();
  const checkAmount = (value: number | undefined, code: string, path: (string | number)[]) => {
    if (value === undefined || !supportedCurrencies.has(code)) return;
    if (!scales.has(code)) scales.set(code, currencyScale(code));
    if (!representable(value, scales.get(code)!)) issue(path, `Use whole ${code} minor units`);
  };
  for (const field of ['promo_price', 'claimed_reference_price', 'claimed_discount_amount'] as const) {
    checkAmount(val[field], val.currency, [field]);
  }
  if (val.landing_snapshot) {
    for (const field of ['actual_price', 'displayed_reference_price', 'displayed_discount_amount'] as const) {
      checkAmount(val.landing_snapshot[field], val.landing_snapshot.currency, ['landing_snapshot', field]);
    }
  }
  if (!val.seller_id && val.price_history.some(point => point.seller_id)) {
    issue(['seller_id'], 'Choose a target seller for a seller-labelled feed');
  }
  if (!val.sku && val.price_history.some(point => point.sku)) {
    issue(['sku'], 'Choose a target SKU for a SKU-labelled feed');
  }
  const changes = new Map<string, z.infer<typeof PriceHistoryPointSchema>>();
  val.price_history.forEach((point, index) => {
    checkAmount(point.price, point.currency ?? val.currency, ['price_history', index, 'price']);
    if (val.history_mode !== 'complete_changes') return;
    const key = JSON.stringify([point.seller_id, point.channel_id?.toLowerCase(), point.sku, point.currency, point.date]);
    const existing = changes.get(key);
    if (existing && (existing.price !== point.price || existing.is_promo !== point.is_promo ||
        Boolean(existing.is_expiry_clearance) !== Boolean(point.is_expiry_clearance))) {
      issue(['price_history', index, 'date'], 'Conflicting same-day change points. Supply daily_lows or ordered days.');
    }
    changes.set(key, point);
  });
  if (val.is_progressive_reduction && val.progressive_campaign_start_date && val.progressive_campaign_start_date > val.promo_start_date) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['progressive_campaign_start_date'],
      message: 'progressive_campaign_start_date must be on or before promo_start_date',
    });
  }
  if (val.product_launch_date && val.product_launch_date > val.promo_start_date) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['product_launch_date'],
      message: 'product_launch_date must be on or before promo_start_date',
    });
  }
  if (val.progressive_campaign_end_date && (!val.is_progressive_reduction || !val.progressive_campaign_start_date ||
      val.progressive_campaign_end_date < val.promo_start_date)) {
    issue(['progressive_campaign_end_date'], 'Specify a campaign start and an end on or after the screened reduction');
  }
  if (val.product_launch_date && val.is_progressive_reduction && val.progressive_campaign_start_date &&
      val.product_launch_date > val.progressive_campaign_start_date) {
    issue(['product_launch_date'], 'A campaign cannot begin before the product launch');
  }
  if (val.disclosed_former_price_date && (val.jurisdiction !== 'US_CA' ||
      val.disclosed_former_price_date >= val.promo_start_date || val.claimed_reference_price === undefined)) {
    issue(['disclosed_former_price_date'], 'Requires a CA former price and a date before publication');
  }
});

export type PromoPriceComplianceInput = z.infer<typeof PromoPriceComplianceInputSchema>;

const landingAudit = z.object({
  ad_decision: z.enum(['PASS', 'REVIEW', 'BLOCK']),
  release_gate: ReleaseDecisionSchema.shape.release_gate,
  keep_price_patch: z.object({
    actual_price: z.number().positive(), currency: Currency, displayed_reference_price: z.number().positive(),
    displayed_discount_pct: percent, displayed_discount_amount: z.number().nonnegative(),
  }).optional().describe('Replace landing_snapshot with this corrected display, verify actual changes, then rerun.'),
});

export interface PromoComplianceFinding {
  code: string;
  severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  citation: string;
  message: string;
}

export interface PromoPriceComplianceOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    as_of_date: string;
    latency_ms: number;
  };
  verdict: 'COMPLIANT' | 'NON_COMPLIANT' | 'EXEMPT_OR_OUT_OF_SCOPE' | 'INSUFFICIENT_HISTORY';
  release_gate: ReleaseGate;
  landing_audit?: z.infer<typeof landingAudit>;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  regime_summary: {
    jurisdiction: PromoJurisdiction;
    jurisdiction_name: string;
    regime: string;
    citation: string;
    source_url: string;
    lookback_days: number;
    aldi_sud_discount_base_enforced: boolean;
    scope_status: 'IN_SCOPE' | 'EXEMPT_OR_OUT_OF_SCOPE';
    scope_reason: string;
  };
  channel_audit: {
    channel_id: string;
    seller_id?: string;
    sku?: string;
    history_mode: PromoPriceComplianceInput['history_mode'];
    total_history_points: number;
    matching_channel_points: number;
    ignored_other_channel_points: number;
    ignored_other_seller_points?: number;
    ignored_other_sku_points: number;
    ignored_other_currency_points: number;
    ambiguous_points: number;
    window_start_date: string;
    window_end_date: string;
    points_in_window: number;
    required_days: number;
    covered_days: number;
    first_missing_date: string | null;
    carried_from: string | null;
    history_complete: boolean;
  };
  price_math: {
    currency: string;
    promo_price: number;
    statutory_prior_lowest_price: number | null;
    statutory_prior_lowest_date: string | null;
    highest_price_in_window: number | null;
    max_legal_discount_pct: number | null;
    max_legal_discount_amount: number | null;
    claimed_reference_price: number | null;
    claimed_discount_pct: number | null;
    claimed_discount_amount: number | null;
    discount_pct_overstatement: number | null;
    basis: 'ROLLING_LOW' | 'PRE_CAMPAIGN_LOW' | 'SINCE_LAUNCH_LOW' | 'BEFORE_FIRST_REDUCTION' | 'FORMER_PRICE' | 'OUT_OF_SCOPE';
  };
  reference_audit?: {
    window_type: 'SCREEN_ONLY' | 'THREE_CALENDAR_MONTHS';
    matching_days: number;
    observed_low: number | null;
    discount_pct_from_claimed_price: number | null;
    savings_from_claimed_price: number | null;
    disclosed_date_match?: boolean;
  };
  compliant_display_payload: {
    can_advertise_price_reduction: boolean;
    recommended_reference_price: number | null;
    recommended_max_discount_pct: number | null;
    recommended_max_discount_amount: number | null;
    copy_guidance: string;
    keep_price_patch?: {
      claimed_reference_price: number;
      claimed_discount_pct: number;
      claimed_discount_amount: number;
    };
    keep_discount_patch?: {
      promo_price: number;
      claimed_reference_price: number;
      claimed_discount_pct: number;
      claimed_discount_amount: number;
    };
    recheck_if_price_unchanged?: {
      price: number;
      on: string;
      projected_prior_low: number;
    };
  };
  findings: PromoComplianceFinding[];
  findings_summary?: { total: number; omitted_codes: string[] };
  temporal_alerts: Array<{
    code: string;
    status: string;
    superseded_by: string | null;
    note: string;
  }>;
  disclaimer: string;
}

const claimPatch = z.object({
  claimed_reference_price: z.number().positive(), claimed_discount_pct: z.number().min(0).max(100),
  claimed_discount_amount: z.number().nonnegative(),
});

export const PromoPriceDecisionSchema = ReleaseDecisionSchema.extend({
  verdict: z.enum(['COMPLIANT', 'NON_COMPLIANT', 'EXEMPT_OR_OUT_OF_SCOPE', 'INSUFFICIENT_HISTORY']),
  landing_audit: landingAudit.optional(),
  channel_audit: z.object({
    seller_id: z.string().optional(), ignored_other_seller_points: z.number().int().nonnegative().optional(),
    channel_id: z.string(), sku: z.string().optional(), history_mode: PromoPriceComplianceInputBaseSchema.shape.history_mode.removeDefault(),
    history_complete: z.boolean(), required_days: z.number().int().nonnegative(), covered_days: z.number().int().nonnegative(),
    first_missing_date: z.string().nullable(),
  }).passthrough(),
  price_math: z.object({
    currency: z.string(), promo_price: z.number(),
    basis: z.enum(['ROLLING_LOW', 'PRE_CAMPAIGN_LOW', 'SINCE_LAUNCH_LOW', 'BEFORE_FIRST_REDUCTION', 'FORMER_PRICE', 'OUT_OF_SCOPE']),
    statutory_prior_lowest_price: z.number().nullable().describe('A candidate upper bound only when the history is incomplete.'),
    max_legal_discount_pct: z.number().nullable(),
  }).passthrough(),
  compliant_display_payload: z.object({
    can_advertise_price_reduction: z.boolean().describe('True only when release_gate.decision is PASS.'),
    recommended_reference_price: z.number().nullable(), recommended_max_discount_pct: z.number().nullable(),
    recommended_max_discount_amount: z.number().nullable(),
    keep_price_patch: claimPatch.optional().describe('Merge with the original request, then rerun before publication.'),
    keep_discount_patch: claimPatch.extend({ promo_price: z.number().positive() }).optional(),
    recheck_if_price_unchanged: z.object({ price: z.number(), on: z.string(), projected_prior_low: z.number() }).optional(),
  }).passthrough(),
  findings: z.array(ReleaseFindingSchema),
});

export const PROMO_PRICE_SEO_METADATA = {
  mcpName: 'check_promo_price_compliance',
  routePath: '/v1/promo-price-compliance',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor',
  description:
    'Check strikethrough discounts, reference prices and progressive markdowns for one seller, SKU and channel. Audit the ad and optional landing_snapshot in one call. Apply EU Omnibus Art. 6a (30-day low, CJEU Aldi Süd C-330/23) or screen former-price evidence under UK DMCC, US FTC Guides and California B&P Code § 17501. Returns release_gate, display or price patches and conditional recheck dates. Use check_ad_landing_drift for stock, shipping and expiry, or diff_shopify_catalog for Shopify competitor changes. Verify legal applicability separately.',
  tags: [
    'eu-omnibus',
    'omnibus-directive',
    'pricing-compliance',
    'strikethrough-pricing',
    'reference-price',
    'fake-discount',
    'aldi-sud-c-330-23',
    'ecommerce-promotions',
    'ftc-pricing',
    'california-17501',
    'uk-dmcc',
  ],
  inputExample: {
    jurisdiction: 'EU_DE',
    channel_id: 'de_webshop',
    product_type: 'tangible_goods',
    offer_type: 'standard_discount',
    currency: 'EUR',
    promo_start_date: '2026-12-20',
    promo_price: 72,
    history_mode: 'complete_changes',
    claimed_reference_price: 100,
    claimed_discount_pct: 28,
    price_history: [
      { date: '2026-11-20', price: 100, channel_id: 'de_webshop' },
      { date: '2026-11-25', price: 100, channel_id: 'de_webshop' },
      { date: '2026-12-02', price: 80, channel_id: 'de_webshop', is_promo: true },
      { date: '2026-12-10', price: 100, channel_id: 'de_webshop' },
      { date: '2026-12-04', price: 65, channel_id: 'fr_webshop' },
    ],
  },
} as const;
