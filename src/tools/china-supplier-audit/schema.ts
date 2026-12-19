import { z } from 'zod';

const organization = z.string().trim().min(2).max(200)
  .regex(/[\p{L}\p{N}].*[\p{L}\p{N}]/u, 'Supply a legal entity name')
  .refine(name => /\p{L}/u.test(name) && !/[\p{Cc}@]/u.test(name), 'Use an organization name only');

export const ChinaSupplierAuditInputSchema = z.object({
  supplier_name: organization,
  supplier_name_en: organization.optional(),
  beneficiary_name: organization.optional().describe('Corporate payee on bank instructions. Never send account numbers.'),
  exporter_name: organization.optional().describe('Exporter or shipper on the invoice or bill of lading.'),
  manufacturer_name: organization.optional().describe('Plant operator on the test report or audit.'),
  include_trade_signals: z.boolean().default(false).describe('Opt in to share the supplier name only with Monid/Tendata for company and customs-line counts. Requires a configured gateway.'),
  uscc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9A-Z]{18}$/, { message: 'uscc must be an 18-character alphanumeric China Unified Social Credit Code (GB 32100-2015)' })
    .optional(),
  city_or_address: z.string().trim().min(2).max(240).optional(),
  business_scope: z.string().trim().min(2).max(800).optional(),
  product_category: z.string().trim().min(2).max(80).optional(),
  claimed_certifications: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  claimed_direct_us_exports: z.boolean().default(false),
  provided_bol_count: z.number().int().min(0).max(100_000).nullable().optional(),
});

export type ChinaSupplierAuditInput = z.infer<typeof ChinaSupplierAuditInputSchema>;
export type Party = 'supplier' | 'beneficiary' | 'exporter' | 'manufacturer';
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
    screened_queries: string[];
    note: string;
  };
  payment_review: {
    action: 'STOP' | 'HOLD' | 'VERIFY_BEFORE_PAYMENT';
    different_names: Party[];
    next_step: string;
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
  title: 'China Supplier Due Diligence, DHS UFLPA / OFAC Sanctions & R13 Proxy-Export Audit',
  description:
    'Before a China/HK deposit, compare the seller, corporate payee, exporter and factory. Screen DHS UFLPA and OFAC SDN organization snapshots by name, aliases and available USCCs. Separate exact hits from review candidates, check GB 32100, 14 industrial belts and R13 proxy exports. Returns payment_review and evidence gaps. Optional Monid/Tendata counts are signals only. No registry or payment clearance.',
  tags: [
    'china-sourcing',
    'supplier-due-diligence',
    'uflpa-sanctions',
    'ofac-screening',
    'uscc-validator',
    'factory-audit',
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
