import { z } from 'zod';
import { gtin } from '../us-compliance-guard/recall-index.js';
import type { CpscResult } from './cpsc-labs.js';
import type { DeviceEvidence } from './device-evidence.js';
import { excerpt } from './certificate-excerpts.js';
import type { MarkDocumentCheck } from './mark-documents.js';

export const CERT_PRODUCT_SCOPES = [
  'end_product',
  'battery_cell_only',
  'power_adapter_only',
  'component_subassembly',
] as const;
export type CertProductScope = (typeof CERT_PRODUCT_SCOPES)[number];

export const CERT_CLAIM_TYPES = ['test_report_only', 'certification_mark_listing', 'unknown'] as const;
export type CertClaimType = (typeof CERT_CLAIM_TYPES)[number];

export const FCC_AUTH_TYPES = ['fcc_id', 'fcc_sdoc', 'unknown'] as const;
export type FccAuthType = (typeof FCC_AUTH_TYPES)[number];

export const CERT_MARKETPLACES = ['amazon_us', 'amazon_uk', 'tiktok_shop_us', 'us_customs_cbp'] as const;
export type CertMarketplace = (typeof CERT_MARKETPLACES)[number];

export const CertLabVerifyInputBaseSchema = z.strictObject({
  mark_documents: z.strictObject({
    label: excerpt.optional().describe('Nameplate model, manufacturer, UL file (if printed) and FCC ID where applicable.'),
    certificate: excerpt.optional().describe('UL certificate, or paste a single redacted text packet with original page headings. Product Label + Children’s Product Certificate + Test Report binds the lot to the CPSC directory. Product Nameplate + UL Certificate of Compliance may include UL Test Report, Product iQ, Grant of Equipment Authorization and FCC Test Report. Keep dates and scope revisions.'),
    product_iq: excerpt.optional().describe('Authorized Product iQ excerpt with file, holder, models, mark, market, standard/edition, status and as of date. Match CCN, certificate/report revisions and limitations if present. A table must have one matching file and model row.'),
    authorization: excerpt.optional().describe('Private-label authority with holder, manufacturer, UL file, model, permission and valid from/until dates.'),
    fcc_grant: excerpt.optional().describe('FCC grant ID, grantee, grant date, status, as of date, modular type and exact model. Preserve application purpose, grant revision and notes. A grant table must have a unique matching FCC ID.'),
    fcc_report: excerpt.optional().describe('Test report number, FCC ID, applicant, model, lab, test date and result. Required if the grant omits the model.'),
  }).optional().describe('Compare US finished-product marks from authorized redacted fields, copied headings, CSV/TSV, Markdown or one HTML table with a definition list. Keep As Of, Retrieved On and Source URL if present. Dates YYYY-MM-DD. No live portal authentication.'),
  device_record: z.strictObject({
    number: z.string().trim().toUpperCase().regex(/^K\d{6}$/).optional(),
    product_code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
    models: z.array(z.string().trim().min(1).max(80)).max(40),
    status: z.enum(['CLEARED', 'EXEMPT', 'UNKNOWN']),
  }).optional().describe('Caller-supplied 510(k) comparison record. A matching model is not independent FDA verification.'),
  product_type: z.string().trim().min(2).max(200),
  product_model: z.string().trim().min(2).max(80).optional().describe('Exact label model for UL, FCC or FDA. Preserve leading zeroes and suffixes.'),
  fda_udi_di: z.string().trim().regex(/^\d{14}$/).refine(s => gtin(s) === s, 'Expected a GS1 GTIN-14 with a valid check digit.').optional()
    .describe('Primary GS1 UDI-DI from the base package. Exclude serial, lot, date and barcode application identifiers.'),
  fda_lot: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9./_-]{2,39}$/).optional()
    .describe('Lot on this device. Compared locally with explicit lots in an open FDA recall notice.'),
  include_udi_lookup: z.boolean().optional().describe('Check public UDI and open recall records when given a model or primary DI. Defaults on with live FDA lookup.'),
  fda_product_code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  product_scope: z.enum(CERT_PRODUCT_SCOPES).default('end_product'),
  has_wireless_rf: z.boolean().default(false),
  claim_type: z.enum(CERT_CLAIM_TYPES).default('unknown'),
  fcc_id: z.string().trim().min(3).max(40).optional(),
  fcc_authorization_type: z.enum(FCC_AUTH_TYPES).default('unknown'),
  ul_file_number: z.string().trim().min(3).max(30).optional(),
  ul_standard: z.string().trim().min(2).max(40).optional(),
  fda_registration_number: z
    .string()
    .trim()
    .regex(/^\d{7,12}$/, { message: 'fda_registration_number must be a 7-12 digit FDA Establishment Registration / FEI number' })
    .optional(),
  fda_510k_number: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(?:K|DEN|P|BK)\d{6}$/, { message: 'fda_510k_number must match K/DEN/P/BK + 6 digits (e.g. K193632)' })
    .optional(),
  cpsc_lab_id: z
    .string()
    .trim()
    .regex(/^\d{4,5}$/, { message: 'cpsc_lab_id must be a 4-5 digit official CPSC Accepted Lab ID' })
    .optional(),
  cpsc_scopes: z.array(z.string().trim().min(2).max(48)).min(1).max(8).optional()
    .describe('CPSC scope references in order, e.g. ASTM F963-23 4.27 or 16 CFR 1501. An edition alone cannot prove coverage.'),
  lab_name: z.string().trim().min(2).max(160).optional(),
  lab_country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { message: 'lab_country must be a 2-letter ISO code (e.g. CN, US, HK, DE)' })
    .optional(),
  lab_accreditations: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  certificate_holder_name: z.string().trim().min(2).max(200).optional(),
  listing_manufacturer_name: z.string().trim().min(2).max(200).optional(),
  target_marketplace: z.enum(CERT_MARKETPLACES).default('amazon_us'),
  include_live_fda_lookup: z.boolean().default(true),
});

export const CertLabVerifyInputSchema = CertLabVerifyInputBaseSchema.superRefine((val, ctx) => {
  if (val.device_record && !val.fda_510k_number?.startsWith('K')) {
    ctx.addIssue({ code: 'custom', path: ['fda_510k_number'], message: 'A 510(k) comparison requires the claimed K number.' });
  }
  if (val.cpsc_scopes && !val.cpsc_lab_id) {
    ctx.addIssue({ code: 'custom', path: ['cpsc_lab_id'], message: 'cpsc_scopes requires cpsc_lab_id.' });
  }
  const nonFdaModel = val.mark_documents || val.ul_file_number || val.fcc_id;
  if ((val.fda_product_code || (val.product_model && !nonFdaModel) || val.fda_udi_di) && !val.fda_510k_number) {
    ctx.addIssue({ code: 'custom', path: ['fda_510k_number'], message: 'FDA product code and model checks require a premarket number.' });
  }
  if (val.fda_lot && !val.fda_udi_di) {
    ctx.addIssue({ code: 'custom', path: ['fda_udi_di'], message: 'Lot screening requires the primary GS1 UDI-DI.' });
  }
  if ((val.fda_udi_di || val.include_udi_lookup) &&
      (!val.include_live_fda_lookup || val.include_udi_lookup === false || val.fda_510k_number?.startsWith('BK') ||
       (!val.product_model && !val.fda_udi_di))) {
    ctx.addIssue({ code: 'custom', path: ['include_udi_lookup'], message: 'UDI screening requires a live K, DEN or P lookup and a primary DI or model.' });
  }
  const hasAnyEvidence = Boolean(
    val.mark_documents || val.fcc_id ||
      val.fcc_authorization_type !== 'unknown' ||
      val.ul_file_number ||
      val.ul_standard ||
      val.fda_registration_number ||
      val.fda_510k_number ||
      val.cpsc_lab_id ||
      val.lab_name ||
      val.certificate_holder_name,
  );
  if (!hasAnyEvidence) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['fcc_id'],
      message:
        'Provide at least one certificate or lab signal (fcc_id, ul_file_number, ul_standard, fda_registration_number, fda_510k_number, cpsc_lab_id, lab_name, or certificate_holder_name).',
    });
  }
});

export type CertLabVerifyInput = z.infer<typeof CertLabVerifyInputSchema>;

export interface FdaLiveVerificationBlock {
  queried: boolean;
  registration_status:
    | 'VERIFIED_ACTIVE'
    | 'ACTIVE_NUMBER_PENDING'
    | 'VERIFIED_INACTIVE_OR_EXPIRED'
    | 'STATUS_UNCONFIRMED'
    | 'NOT_FOUND_IN_OPENFDA'
    | 'UPSTREAM_TIMEOUT_UNVERIFIED'
    | 'NOT_REQUESTED';
  k510_status:
    | 'VERIFIED_CLEARED'
    | 'VERIFIED_OTHER_DECISION'
    | 'DE_NOVO_GRANTED'
    | 'PMA_APPROVED'
    | 'PMA_WITHDRAWN'
    | 'PMA_RECLASSIFIED'
    | 'LIMITED_INDICATIONS'
    | 'NOT_FOUND_IN_OPENFDA'
    | 'UPSTREAM_TIMEOUT_UNVERIFIED'
    | 'NOT_REQUESTED';
  registered_firm_name: string | null;
  registered_country: string | null;
  reg_expiry_year: string | null;
  establishment_types: string[];
  has_us_agent: boolean | null;
  listed_products_sample: string[];
  k510_applicant: string | null;
  k510_device_name: string | null;
  k510_decision_date: string | null;
  decision_code?: string | null;
  product_code?: string | null;
  registration_link?: 'LINKED' | 'NOT_LISTED';
  product_code_check?: 'MATCH' | 'MISMATCH' | 'UNCONFIRMED';
  model_check?: 'IN_DEVICE_NAME' | 'UNCONFIRMED' | 'UDI_MATCH' | 'UDI_CONFLICT';
  udi?: DeviceEvidence['udi'];
  recall?: DeviceEvidence['recall'];
  approval_misrepresentation_note: string | null;
}

export interface UlVerificationBlock {
  checked: boolean;
  status:
    | 'SCOPE_MISMATCH_DETECTED'
    | 'MARK_MISUSE_RISK'
    | 'SCOPE_REVIEW_REQUIRED'
    | 'FORMAT_INVALID'
    | 'FORMAT_AND_SCOPE_OK_PORTAL_MANUAL_VERIFY'
    | 'SUPPLIED_RECORD_HOLD'
    | 'SUPPLIED_SCOPE_ALIGNED_MANUAL_VERIFY'
    | 'NOT_REQUESTED';
  file_number_valid_format: boolean | null;
  scope_mismatch_code: string | null;
  required_end_product_standards: string[];
  summary: string;
}

export interface FccVerificationBlock {
  checked: boolean;
  status:
    | 'WATCH_NAME_REVIEW'
    | 'GRANT_EVIDENCE_MISSING'
    | 'SDOC_SCOPE_REVIEW'
    | 'SDOC_VS_FCC_ID_SCOPE_VIOLATION'
    | 'FORMAT_INVALID'
    | 'FORMAT_OK_EAS_MANUAL_VERIFY'
    | 'SUPPLIED_GRANT_HOLD'
    | 'SUPPLIED_GRANT_ALIGNED_MANUAL_VERIFY'
    | 'NOT_REQUESTED';
  fcc_id_valid_format: boolean | null;
  grantee_code: string | null;
  covered_list_hit: boolean;
  watch_name_match: boolean;
  official_lookup?: 'MANUAL_REQUIRED';
  china_lab_scrutiny_triggered: boolean;
  summary: string;
}

export interface LabAndMismatchBlock {
  cpsc?: CpscResult;
  cpsc_lab_id_valid_format: boolean | null;
  recognized_global_tic_lab: boolean | null;
  cnas_marketplace_rejection_risk: 'LOW' | 'MEDIUM' | 'HIGH';
  manufacturer_mismatch: {
    evaluated: boolean;
    mismatch_detected: boolean;
    token_overlap_score: number | null;
    compared_entities: string[];
    note: string;
  };
  sanctions_cross_check: {
    status: 'SANCTIONED_MATCH_FOUND' | 'REVIEW_CANDIDATE' | 'CLEAR_IN_SNAPSHOT' | 'NOT_EVALUATED';
    matched_entities: string[];
  };
}

export interface CertLabVerifyOutput {
  mark_review?: MarkDocumentCheck;
  caller_device_check?: 'REVIEW_EXEMPTION' | 'NEED_EVIDENCE' | 'NUMBER_CONFLICT' | 'PRODUCT_CODE_CONFLICT' | 'MODEL_NOT_LISTED' | 'MATCH_ON_SUPPLIED_FIELDS';
  meta: {
    schema_version: '1.0';
    rules_version: string;
    data_as_of: string;
    live_fda_cache_hit: boolean;
    compacted?: boolean;
    latency_ms: number;
  };
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  verdict:
    | 'CRITICAL_FRAUD_OR_RESTRICTED_ENTITY'
    | 'HIGH_RISK_SCOPE_OR_MISMATCH'
    | 'MANUAL_VERIFY_REQUIRED'
    | 'VERIFIED_LOW_RISK';
  fda_verification: FdaLiveVerificationBlock;
  ul_verification: UlVerificationBlock;
  fcc_verification: FccVerificationBlock;
  lab_and_entity_audit: LabAndMismatchBlock;
  red_flags: string[];
  actionable_checklist: string[];
  evidence_sources: string[];
  manual_verification_links: Record<string, string>;
  disclaimer: string;
}

export const CERT_LAB_VERIFY_SEO_METADATA = {
  mcpName: 'verify_product_cert_and_lab',
  routePath: '/v1/cert-lab-verify',
  creditsPerCall: 24,
  priceUsd: 0.24,
  title: 'UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier',
  description:
    'Verify supplier safety certificates and test lab credentials before purchasing electronics, medical devices, batteries, or children’s products. Use when auditing UL component-vs-end-product scope (e.g., UL 1642 cell vs. UL 2056 power bank), FCC grants/SDoC and FCC Covered List labs, live openFDA registration/510(k)/De Novo/PMA/UDI/recalls, CPSC accredited lab clauses, or holder-vs-manufacturer mismatches. Returns risk level, scope conflicts, and official verification checklists. For pre-publish product/listing rules and CPSC eFiling dates, use check_us_product_compliance. UL/FCC/BK require manual portal confirmation; records alone do not authenticate PDFs.',
  tags: [
    'certificate-verification',
    'fake-certificate',
    'fda-510k',
    'fda-udi',
    'openfda',
    'fcc-id',
    'sdoc',
    'fcc-covered-list',
    'ul-2056',
    'cpsc-lab',
    'testing-lab-audit',
    'amazon-compliance',
    'supply-chain-fraud',
  ],
  inputExample: {
    product_type: '10000mAh portable lithium power bank with Bluetooth tracker',
    product_scope: 'end_product',
    has_wireless_rf: true,
    claim_type: 'certification_mark_listing',
    fcc_authorization_type: 'fcc_sdoc',
    ul_standard: 'UL 1642',
    lab_name: 'Shenzhen Huatongwei Testing Lab',
    lab_country: 'CN',
    lab_accreditations: ['CNAS'],
    certificate_holder_name: 'Dongguan Xinyuan Energy Co., Ltd.',
    listing_manufacturer_name: 'ApexVolt USA Brand LLC',
    target_marketplace: 'amazon_us',
    include_live_fda_lookup: false,
  },
} as const;
