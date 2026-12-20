import { z } from 'zod';
import { normalizeEntityName } from './sanctions-store.js';
import { computeUsccCheckChar } from './uscc.js';
import type { RegistrationCheck } from './registration.js';
import type { TradeControls } from './trade-controls.js';
import { excerpt } from '../cert-lab-verify/certificate-excerpts.js';
import type { PaymentDocumentCheck } from './payment-documents.js';

const organization = z.string().trim().min(2).max(200)
  .regex(/[\p{L}\p{N}].*[\p{L}\p{N}]/u, 'Supply a legal entity name')
  .refine(name => /\p{L}/u.test(name) && !/[\p{Cc}@]/u.test(name), 'Use an organization name only');

const documentId = z.string().trim().toUpperCase().regex(/^[0-9A-Z]{18}$/, 'Supply an 18-character mainland USCC');
const validCode = (s: string) => /^..\d{6}/.test(s) && computeUsccCheckChar(s.slice(0, 17)) === s[17];

export const ChinaSupplierAuditInputBaseSchema = z.strictObject({
  supplier_name: organization,
  payment_documents: z.strictObject({
    invoice: excerpt.optional().describe('Pro forma invoice number, date, seller, USCC, beneficiary, total and deposit amount or percentage.'),
    registration: excerpt.optional().describe('Corporate register excerpt with legal name, USCC, status and as of date.'),
    bank: excerpt.optional().describe('Redacted corporate bank letter with holder, USCC, BIC, beneficiary reference and issue date.'),
    wire: excerpt.optional().describe('Draft payment with invoice number, beneficiary, BIC, beneficiary reference, date and amount.'),
    mandate: excerpt.optional().describe('For agency collections include invoice number, principal, principal USCC, agent, agent USCC, beneficiary reference, scope, limit, valid from and valid until.'),
    payables: excerpt.optional().describe('Complete same-day AP CSV/TSV for one deposit, excluding this draft. Up to 16 rows. Transaction ID,Invoice No,Invoice Revision,Beneficiary ID,BIC,Value Date,Amount,Status,As Of. Include currency and all settled, in-transit and cancelled transfers. If using a shared statement header include Transaction Count, Settled Total and Pending Total. Match the revision on invoice, draft and mandate.'),
  }).optional().describe('Compare mainland corporate deposits locally. Redacted English/Chinese fields, one-record CSV/TSV or a single table. Use YYYY-MM-DD, USD/EUR/CNY/HKD and opaque beneficiary refs only. No account numbers, people or contact details.'),
  supplier_name_en: organization.optional(),
  beneficiary_name: organization.optional().describe('Corporate payee on bank instructions. Never send account numbers.'),
  exporter_name: organization.optional().describe('Exporter or shipper on the invoice or bill of lading.'),
  manufacturer_name: organization.optional().describe('Plant operator on the test report or audit.'),
  beneficiary_uscc: documentId.optional(),
  exporter_uscc: documentId.optional(),
  manufacturer_uscc: documentId.optional(),
  verify_registration: z.boolean().default(false).describe('Send only the seller USCC to GLEIF. Compare current LEI legal names. Limited coverage, not GSXT.'),
  owners: z.array(z.object({
    name: organization, uscc: documentId.refine(validCode, 'Invalid owner USCC').optional(),
    share_pct: z.number().finite().positive().max(100)
      .refine(v => Math.round(v * 100) / 100 === v, 'Use at most two decimal places for share_pct')
      .describe('Percentage of direct ownership with at most two decimal places.'),
  }).strict()).min(1).max(8).optional().describe('Direct corporate owners of the supplier, one row per owner. No individuals or indirect shares. Local screening only.'),
  include_trade_signals: z.boolean().default(false).describe('Opt in to share the supplier name only with Monid/Tendata for company and customs-line counts. Requires a configured gateway.'),
  uscc: documentId.optional(),
  city_or_address: z.string().trim().min(2).max(240).optional(),
  business_scope: z.string().trim().min(2).max(800).optional(),
  product_category: z.string().trim().min(2).max(80).optional(),
  claimed_certifications: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  claimed_direct_us_exports: z.boolean().default(false),
  provided_bol_count: z.number().int().min(0).max(100_000).nullable().optional(),
});

export const ChinaSupplierAuditInputSchema = ChinaSupplierAuditInputBaseSchema.superRefine((p, ctx) => {
  const fail = (key: string, message: string) => ctx.addIssue({ code: 'custom', path: [key], message });
  if (p.verify_registration && (!p.uscc || !validCode(p.uscc))) fail('uscc', 'verify_registration requires a valid seller USCC');
  for (const role of ['beneficiary', 'exporter', 'manufacturer'] as const) {
    if (p[`${role}_uscc`] && !p[`${role}_name`]) fail(role + '_name', 'Supply the legal name for this role');
  }
  if (p.owners) {
    const names = new Set(p.owners.map(o => normalizeEntityName(o.name)));
    const ids = p.owners.flatMap(o => o.uscc ? [o.uscc] : []);
    if (names.size !== p.owners.length || new Set(ids).size !== ids.length) fail('owners', 'Duplicate owner. Consolidate direct shares first.');
    if (p.owners.reduce((n, o) => n + Math.round(o.share_pct * 100), 0) > 10_000) fail('owners', 'Direct ownership exceeds 100%');
  }
});

export type ChinaSupplierAuditInput = z.infer<typeof ChinaSupplierAuditInputSchema>;
export type Party = 'supplier' | 'beneficiary' | 'exporter' | 'manufacturer';
export type OwnerRole = `owner_${number}`;
export interface TradeSignals {
  year: number;
  company_candidates: number;
  us_import_lines: number;
  name_match_in_sample: boolean;
}

export interface SanctionsHit {
  id: string;
  list: 'DHS_UFLPA' | 'OFAC_SDN';
  matched_name: string;
  program: string;
  effective_date: string | null;
  match_type: 'EXACT_NAME' | 'EXACT_ALIAS' | 'EXACT_USCC' | 'FUZZY_TOKEN_OVERLAP';
  different_listed_uscc?: boolean;
  party?: Party;
  match_score: number;
  remarks_short: string;
}

export interface UsccVerificationResult {
  provided: boolean;
  uscc: string | null;
  checksum_valid: boolean | null;
  registration_authority: string | null;
  entity_type: string | null;
  admin_division_code: string | null;
  note: string;
}

export interface ChinaSupplierAuditOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    sanctions_snapshot_version: string;
    sanctions_records_screened: number;
    data_as_of: { dhs: string | null; ofac: string | null; synced: string };
    compacted?: boolean;
    latency_ms: number;
  };
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  verdict:
    | 'DO_NOT_TRANSACT_SANCTIONED'
    | 'HIGH_RISK_INVESTIGATE'
    | 'PROCEED_WITH_R13_VERIFICATION'
    | 'LOW_RISK_VERIFIED_SIGNALS';
  sanctions_screening: {
    status: 'SANCTIONED_MATCH_FOUND' | 'POSSIBLE_MATCH_REVIEW' | 'CLEAR_IN_SNAPSHOT' | 'LIMITED_COVERAGE';
    review_parties: Party[];
    exact_parties: Party[];
    refresh_required: boolean;
    uflpa_hit: boolean;
    ofac_sdn_hit: boolean;
    hits: SanctionsHit[];
    matched_refs?: string[];
    screened_queries: string[];
    note: string;
  };
  payment_review: {
    action: 'STOP' | 'HOLD' | 'VERIFY_BEFORE_PAYMENT';
    different_names: Party[];
    conflicting_ids?: Party[];
    list_id_conflicts?: Party[];
    documents?: PaymentDocumentCheck;
    next_step: string;
  };
  trade_controls: TradeControls;
  registration_check?: RegistrationCheck;
  ownership_review?: {
    status: 'POTENTIAL_50_PERCENT' | 'REVIEW' | 'LIMITED_COVERAGE' | 'NO_DIRECT_HIT';
    disclosed_pct: number;
    potential_sdn_pct: number | null;
    candidates: Array<{ party: OwnerRole; id: string; basis: SanctionsHit['match_type'] }>;
    candidate_refs?: string[];
    scope: string;
  };
  uscc_verification: UsccVerificationResult;
  entity_profile: {
    classification: 'likely_factory' | 'likely_trading_company' | 'hybrid_factory_trader' | 'insufficient_signals';
    factory_score: number;
    trader_score: number;
    matched_signals: string[];
    industrial_belt_match: {
      matched: boolean;
      cluster_province: string | null;
      category_aligned: boolean | null;
      note: string;
    };
  };
  export_verification: {
    status: 'sanctioned_block' | 'identity_review_pending' | 'verified_direct_exporter' | 'reported_unverified' | 'inconclusive_proxy_export_likely';
    trade_signals?: TradeSignals;
    export_records_source: 'caller_provided' | 'external_trade_api' | 'not_connected_zero_fabrication';
    direct_us_bol_count: number | null;
    proxy_export_likelihood: 'HIGH' | 'MEDIUM' | 'LOW' | 'NOT_APPLICABLE';
    r13_anti_false_negative_note: string;
    r13_verification_checklist: string[];
  };
  data_sources_used: string[];
  red_flags: string[];
  disclaimer: string;
}

export const SUPPLIER_AUDIT_SEO_METADATA = {
  mcpName: 'audit_china_supplier',
  routePath: '/v1/china-supplier-audit',
  creditsPerCall: 24,
  priceUsd: 0.24,
  upstreamCostCapUsd: 0.04,
  title: 'China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener',
  description:
    'Screen China and Hong Kong factories or trading companies before paying a deposit or issuing a PO. Use when validating an 18-digit GB 32100 USCC checksum, checking factory vs. trading-company scope, screening seller/payee/exporter/factory/owners against DHS UFLPA, OFAC SDN, BIS Entity List, and non-SDN CMIC, checking 50% ownership risk, detecting R13 proxy-export gaps, or verifying GLEIF legal names. Returns risk verdict, sanctions breakdown, and verification gaps. For global non-China vendor email/domain RDAP age or changed wire-payee checks, use check_entity_domain_consistency. Screening only; not legal clearance.',
  tags: [
    'china-sourcing',
    'hong-kong-supplier',
    'supplier-due-diligence',
    'uflpa-sanctions',
    'ofac-screening',
    'bis-entity-list',
    'uscc-validator',
    'gleif',
    'factory-audit',
    'trading-company-check',
    'supply-chain-risk',
  ],
  inputExample: {
    supplier_name: '东莞市华创精密模塑制造有限公司',
    supplier_name_en: 'Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.',
    uscc: '91441900MA51ABCD10',
    city_or_address: 'Dongguan, Guangdong',
    business_scope: '塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001',
    product_category: 'molding',
    claimed_certifications: ['ISO 9001', 'BSCI'],
    claimed_direct_us_exports: false,
    provided_bol_count: 0,
  },
} as const;
