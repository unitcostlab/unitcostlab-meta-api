import { z } from 'zod';
import {
  CnUsLandedCostInputBaseSchema,
  MATERIAL_FLAGS,
  TARGET_AUDIENCES,
  normalizeHtsDigits,
} from '../cn-us-landed-cost/schema.js';
import type { ListingCopyAuditOutput } from './listing-linter.js';
import { excerpt } from '../cert-lab-verify/certificate-excerpts.js';
import type { ChangeDocumentCheck } from './change-documents.js';

export const COMPLIANCE_MATERIAL_FLAGS = [...MATERIAL_FLAGS, 'magnets'] as const;
export type ComplianceMaterialFlag = (typeof COMPLIANCE_MATERIAL_FLAGS)[number];

export const SALES_CHANNELS = ['amazon_us', 'shopify_us', 'tiktok_shop_us', 'general_import'] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];

// For PGA presence checks never request contact details or broker credentials.
export const FULL_PGA_FIELDS = [
  'product_id', 'citation_codes', 'manufacture_date', 'manufacture_place', 'test_date', 'testing_lab', 'contact',
] as const;
export const REFERENCE_PGA_FIELDS = ['certifier_id', 'product_id', 'version_id'] as const;
export const MATERIAL_CHANGES = [
  'component_only', 'component_scope_unknown', 'product_design', 'production_process', 'manufacturer',
] as const;
export const CHANGE_EVIDENCE = [
  'scope_review', 'prior_reports', 'accepted_lab_retest', 'replacement_cpc', 'current_registry_version',
] as const;

export const UsComplianceGuardInputSchema = z.strictObject({
  change_documents: z.strictObject({
    previous_cpc: excerpt.optional().describe('Prior CPC excerpt with certificate number, manufacturer, model, citations and prior Version ID for reference filing.'),
    order: excerpt.optional().describe('Production/lot record with model, lot, manufacturer and date of manufacture.'),
    report: excerpt.optional().describe('Retest with report number, manufacturer, model, lot, sample, result, test date, CPSC Lab ID and clauses. Optional lab name, country and accreditation dates. Up to 8 clause rows for one finished-product report.'),
    lab_accreditation: excerpt.optional().describe('Dated laboratory scope supplied by the caller. Include issuer, accreditation number, issue date, CPSC Lab ID, lab name and country, as of date, exact approved testing scope, status and validity per clause. Match any scope revision on the report. No authentication or historical CPSC approval is inferred.'),
    cpc: excerpt.optional().describe('Replacement CPC with certificate and report numbers, model, lot, manufacturer, manufacture/test/issue dates, CPSC lab ID or unique branch name and country, and citations.'),
    registry: excerpt.optional().describe('Product Registry excerpt with certifier, product and version IDs, certificate number, status and as of date.'),
  }).optional().describe('Compare a children’s product factory change from redacted fields, CSV/TSV or one table. Dates YYYY-MM-DD, clauses separated by semicolons. Include Product ID and Certifier ID on the new CPC for reference filing. Directory scope is dated, not historical approval. No personal data.'),
  recall_watch: z.strictObject({
    notice_ref: z.string().trim().min(1).max(64),
    listings: z.array(z.strictObject({
      listing_id: z.string().trim().min(1).max(48), active: z.boolean(),
      brand: z.string().trim().min(1).max(80).optional(), model: z.string().trim().min(1).max(80).optional(),
      lot: z.string().trim().min(1).max(60).optional(),
    })).min(1).max(8),
  }).optional().describe('Compare seller listings to the caller-provided recall brand, model and lot_code on this request. Does not verify the notice.'),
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
  lot_code: z.string().trim().min(2).max(60).optional()
    .describe('Product lot or batch. Compared locally only. Never supply customer or contact data.'),
  material_change: z.enum(MATERIAL_CHANGES).optional()
    .describe('Change after certification that may affect compliance. component_only requires evidence that the effect is isolated.'),
  change_evidence: z.array(z.enum(CHANGE_EVIDENCE)).max(5).default([])
    .describe('Names of evidence held for the current revision. No files or personal details.'),
  target_audience: z.enum(TARGET_AUDIENCES).default('general'),
  material_flags: z.array(z.enum(COMPLIANCE_MATERIAL_FLAGS)).max(9).default([]),
  sales_channel: z.enum(SALES_CHANNELS).default('amazon_us'),
  include_cpsc_recalls: z.boolean().default(true),
  entry_date: CnUsLandedCostInputBaseSchema.shape.entry_date,
  entry_route: z.enum(['standard', 'ftz_withdrawal', 'international_mail', 'domestic']).optional(),
  pga_mode: z.enum(['full', 'reference']).default('full'),
  pga_fields: z.array(z.enum([...FULL_PGA_FIELDS, 'certifier_id', 'version_id'])).max(7).default([]),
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
  caller_notice_check?: { notice_ref: string; listings: Array<{
    action: 'INACTIVE' | 'VERIFY_NOTICE' | 'CHECK_IDENTIFIERS' | 'OTHER_LOT' | 'OTHER_PRODUCT';
  } & ({ listing_id: string } | { listing_index: number })> };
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
    status: 'REQUIRED_SINCE_2026_07_08' | 'LIKELY_REQUIRED_VERIFY_AGE' | 'NOT_TRIGGERED'
      | 'FTZ_REQUIRED_SINCE_2027_01_08' | 'BEFORE_EFFECTIVE_DATE' | 'DOMESTIC_NO_ENTRY' | 'MAIL_REGISTRY_REQUIRED';
    entry_date: string;
    entry_route: NonNullable<UsComplianceGuardInput['entry_route']>;
    filing_method: 'full' | 'reference' | 'registry' | null;
    missing_fields: string[];
    cbp_pga_message_set_required: boolean;
    summary: string;
  };
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  decision: {
    action: 'HOLD_RECALL' | 'HOLD_CERTIFICATE' | 'FIX_LISTING' | 'PREPARE_FILING' | 'REVIEW' | 'NO_FLAGS';
    next_step: string;
  };
  material_change_review?: {
    status: 'RETEST_OR_RECERTIFY' | 'VERIFY_SCOPE' | 'EVIDENCE_DECLARED';
    test_scope: 'FINISHED_PRODUCT' | 'AFFECTED_COMPONENT' | 'ASSESS_AFFECTED_RULES' | 'CONFIRM_CERTIFICATE_TYPE';
    missing: (typeof CHANGE_EVIDENCE)[number][];
    reference: string;
    documents?: ChangeDocumentCheck;
  };
  omitted?: { documents: string[]; warnings: string[]; claims: string[]; material_labels?: number };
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
    match_basis: 'UPC' | 'BRAND_MODEL' | 'BRAND_LOT' | 'MODEL_ONLY' | 'LOT_ONLY' | 'CATEGORY_ONLY' | 'NONE' | 'UNKNOWN';
    recall_numbers: string[];
    partial: boolean;
    checked_at?: string;
    index_as_of?: string;
    lot_status?: 'LISTED' | 'OTHER_LOT_LISTED' | 'UNRESOLVED';
  };
  disclaimer: string;
}

export const COMPLIANCE_GUARD_SEO_METADATA = {
  mcpName: 'check_us_product_compliance',
  routePath: '/v1/us-compliance-guard',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'US Product Compliance, CPSC eFiling & Listing Copy Linter',
  description:
    'Screen US consumer product imports and Amazon/DTC listing copy for CPSC, EPA FIFRA, FDA, FTC, UL/FCC, and California Prop 65 compliance gaps before shipping or publishing. Use when checking CPC/GCC triggers, CPSC eFiling/ACE PGA readiness (July 8, 2026 standard; Jan 8, 2027 FTZ), material-change retesting, live CPSC recalls by GTIN/brand/model/lot, or risky listing claims ("FDA approved", "kills germs", "Made in USA"). Returns prioritized release actions and evidence gaps. To authenticate a supplier UL/FCC/FDA 510(k)/CPSC lab certificate document, use verify_product_cert_and_lab. Screening only; not legal clearance.',
  tags: [
    'us-compliance',
    'cpsc-efiling',
    'amazon-compliance',
    'marketplace-compliance',
    'listing-linter',
    'epa-fifra',
    'fda-claims',
    'ftc-made-in-usa',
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
