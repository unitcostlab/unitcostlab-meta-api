import { z } from 'zod';
import {
  MATERIAL_FLAGS,
  TARGET_AUDIENCES,
  normalizeHtsDigits,
} from '../cn-us-landed-cost/schema.js';
import type { ListingCopyAuditOutput } from './listing-linter.js';

export const COMPLIANCE_MATERIAL_FLAGS = [...MATERIAL_FLAGS, 'magnets'] as const;
export type ComplianceMaterialFlag = (typeof COMPLIANCE_MATERIAL_FLAGS)[number];

export const SALES_CHANNELS = ['amazon_us', 'shopify_us', 'tiktok_shop_us', 'general_import'] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];

export const UsComplianceGuardInputSchema = z.object({
  product_description: z.string().trim().min(5).max(400),
  hts_code: z
    .string()
    .trim()
    .min(6)
    .max(16)
    .refine(
      (v) => {
        const d = normalizeHtsDigits(v);
        return d.length === 6 || d.length === 8 || d.length === 10;
      },
      { message: 'hts_code must contain 6, 8, or 10 digits (e.g. 9503.00.0073)' },
    )
    .optional(),
  upc: z
    .string()
    .trim()
    .regex(/^\d{8,14}$/, { message: 'upc must be an 8-14 digit string preserving leading zeros (GTIN-8/UPC-A/EAN-13/GTIN-14)' })
    .optional(),
  brand: z.string().trim().min(1).max(80).optional(),
  model: z.string().trim().min(1).max(80).optional(),
  target_audience: z.enum(TARGET_AUDIENCES).default('general'),
  material_flags: z.array(z.enum(COMPLIANCE_MATERIAL_FLAGS)).max(9).default([]),
  sales_channel: z.enum(SALES_CHANNELS).default('amazon_us'),
  include_cpsc_recalls: z.boolean().default(true),
  listing_title: z.string().trim().min(1).max(300).optional(),
  bullet_points: z.array(z.string().trim().min(1).max(600)).max(10).optional(),
  a_plus_text: z.string().trim().min(1).max(3000).optional(),
  bom_materials: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
  origin_country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { message: 'origin_country must be a 2-letter ISO country code (e.g. CN, HK, US)' })
    .default('CN'),
  target_states: z
    .array(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/))
    .max(10)
    .default(['CA']),
});

export type UsComplianceGuardInput = z.infer<typeof UsComplianceGuardInputSchema>;

export interface MandatoryDocumentItem {
  code: string;
  name: string;
  agency: string;
  efiling_required: boolean;
  estimated_lab_cost_usd: string;
  summary: string;
  triggered_by: string[];
}

export interface ChannelListingWarning {
  code: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  mitigation: string;
}

export interface UsComplianceGuardOutput {
  meta: {
    schema_version: '1.1';
    rules_version: string;
    listing_rules_version: string;
    effective_as_of: string;
    latency_ms: number;
  };
  upc_validation: {
    provided: boolean;
    normalized_upc: string | null;
    format: 'GTIN-8' | 'UPC-A' | 'EAN-13' | 'GTIN-14' | 'NON_STANDARD_LENGTH' | null;
    check_digit_valid: boolean | null;
    leading_zeros_preserved: boolean;
  };
  resolved_hts: {
    hts_code: string | null;
    source: 'user_provided' | 'fts_inferred' | 'unmatched';
    description_short: string | null;
  };
  cpsc_efiling: {
    mandatory_effective_date: string;
    status: 'REQUIRED_SINCE_2026_07_08' | 'LIKELY_REQUIRED_VERIFY_AGE' | 'NOT_TRIGGERED';
    cbp_pga_message_set_required: boolean;
    summary: string;
  };
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  pga_agencies: string[];
  mandatory_documents: MandatoryDocumentItem[];
  channel_listing_warnings: ChannelListingWarning[];
  listing_copy_audit: ListingCopyAuditOutput;
  recall_screening: {
    queried: boolean;
    query_mode: 'upc' | 'brand_model' | 'category_keyword' | 'skipped';
    query_value: string | null;
    status: 'MATCHES_FOUND' | 'NO_MATCHES' | 'UNAVAILABLE_TIMEOUT_FALLBACK' | 'SKIPPED';
    matches_count: number | null;
    top_hazards: string[];
  };
  disclaimer: string;
}

export const COMPLIANCE_GUARD_SEO_METADATA = {
  mcpName: 'check_us_product_compliance',
  routePath: '/v1/us-compliance-guard',
  creditsPerCall: 1,
  priceUsd: 0.12,
  title: '2026 US Product Compliance, CPSC eFiling & Listing Copy Linter (EPA/FDA/FTC/Prop 65)',
  description:
    'Pre-listing US compliance & copy-linting gate for Amazon US, TikTok Shop US, Shopify, and CBP import entries. Evaluates mandatory July 8, 2026 CPSC eFiling & required lab certificates (CPC, GCC, Reese’s Law, FCC, UN38.3, FDA MoCRA), scans listing_title/bullet_points/a_plus_text/bom_materials for EPA FIFRA pesticide takedown triggers (40 CFR 152.25), FDA disease/"FDA Approved" traps, UL/FCC/Made-in-USA claim misuse, and California Prop 65 bounty-litigation materials with 2025-2028 OEHHA named-chemical short-form warnings, flags Amazon TCG false-positive traps, validates GTIN/UPC leading zeros, and screens live CPSC recalls.',
  tags: [
    'us-compliance',
    'cpsc-efiling',
    'amazon-compliance',
    'listing-linter',
    'epa-fifra',
    'prop-65',
    'cpc-certificate',
    'cpsc-recalls',
    'ecommerce-sourcing',
  ],
  inputExample: {
    product_description: '14+ collectible trading card booster box with acrylic deck holder and magnetic clasp',
    hts_code: '9504.40.0000',
    upc: '019621412345',
    target_audience: 'adult_collectible_14plus',
    material_flags: ['magnets'],
    sales_channel: 'amazon_us',
    include_cpsc_recalls: true,
  },
} as const;
