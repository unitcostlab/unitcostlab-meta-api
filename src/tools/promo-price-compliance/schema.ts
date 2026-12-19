import { z } from 'zod';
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

export const PriceHistoryPointSchema = z.object({
  date: IsoDateRequiredSchema,
  price: z.number().finite().positive().max(10_000_000),
  channel_id: z.string().trim().min(1).max(80).optional(),
  is_promo: z.boolean().default(false),
});

export const PromoPriceComplianceInputBaseSchema = z.object({
  jurisdiction: z.enum(PROMO_JURISDICTIONS).default('EU_GENERIC'),
  channel_id: z.string().trim().min(1).max(80).default('default_webshop'),
  product_type: z.enum(PROMO_PRODUCT_TYPES).default('tangible_goods'),
  offer_type: z.enum(PROMO_OFFER_TYPES).default('standard_discount'),
  currency: z.string().trim().toUpperCase().length(3).default('EUR'),
  promo_start_date: IsoDateRequiredSchema,
  as_of_date: IsoDateOptionalSchema,
  promo_price: z.number().finite().positive().max(10_000_000),
  claimed_reference_price: z.number().finite().positive().max(10_000_000).optional(),
  claimed_discount_pct: z.number().finite().min(0).max(100).optional(),
  claimed_discount_amount: z.number().finite().min(0).max(10_000_000).optional(),
  price_history: z.array(PriceHistoryPointSchema).max(200).default([]),
  product_launch_date: IsoDateOptionalSchema,
  is_progressive_reduction: z.boolean().default(false),
  progressive_campaign_start_date: IsoDateOptionalSchema,
  is_personalized_or_loyalty_only: z.boolean().default(false),
});

export const PromoPriceComplianceInputSchema = PromoPriceComplianceInputBaseSchema.superRefine((val, ctx) => {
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
});

export type PromoPriceComplianceInput = z.infer<typeof PromoPriceComplianceInputSchema>;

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
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  regime_summary: {
    jurisdiction: PromoJurisdiction;
    jurisdiction_name: string;
    regime: string;
    citation: string;
    lookback_days: number;
    aldi_sud_discount_base_enforced: boolean;
    scope_status: 'IN_SCOPE' | 'EXEMPT_OR_OUT_OF_SCOPE';
    scope_reason: string;
  };
  channel_audit: {
    channel_id: string;
    total_history_points: number;
    matching_channel_points: number;
    ignored_other_channel_points: number;
    window_start_date: string;
    window_end_date: string;
    points_in_window: number;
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
  };
  compliant_display_payload: {
    can_advertise_price_reduction: boolean;
    recommended_reference_price: number | null;
    recommended_max_discount_pct: number | null;
    recommended_max_discount_amount: number | null;
    copy_guidance: string;
  };
  findings: PromoComplianceFinding[];
  temporal_alerts: Array<{
    code: string;
    status: string;
    superseded_by: string | null;
    note: string;
  }>;
  disclaimer: string;
}

export const PROMO_PRICE_SEO_METADATA = {
  mcpName: 'check_promo_price_compliance',
  routePath: '/v1/promo-price-compliance',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: '2026 EU Omnibus Art. 6a (Aldi Süd C-330/23) & UK/US Promo Price Compliance Calculator',
  description:
    'Deterministic promotional pricing & legal discount calculator for EU Omnibus Directive Art. 6a, CJEU Case C-330/23 (Aldi Süd), UK DMCC Act 2024, and US FTC / California § 17501. Computes per-channel 30-day statutory lowest prior price, exact maximum legal advertised discount %, member-state progressive-reduction rules (DE/NL/IT/ES/BE vs FR/PL), and ready-to-render compliant price labels.',
  tags: [
    'eu-omnibus',
    'pricing-compliance',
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
    claimed_reference_price: 100,
    claimed_discount_pct: 28,
    price_history: [
      { date: '2026-11-25', price: 100, channel_id: 'de_webshop' },
      { date: '2026-12-02', price: 80, channel_id: 'de_webshop', is_promo: true },
      { date: '2026-12-10', price: 100, channel_id: 'de_webshop' },
      { date: '2026-12-04', price: 65, channel_id: 'fr_webshop' },
    ],
  },
} as const;
