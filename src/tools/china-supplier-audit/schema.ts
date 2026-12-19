import { z } from 'zod';

export const ChinaSupplierAuditInputSchema = z.object({
  supplier_name: z.string().trim().min(2).max(200),
  supplier_name_en: z.string().trim().min(2).max(200).optional(),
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

export interface SanctionsHit {
  id: string;
  list: 'DHS_UFLPA' | 'OFAC_SDN';
  matched_name: string;
  program: string;
  effective_date: string | null;
  match_type: 'EXACT_NAME' | 'EXACT_ALIAS' | 'FUZZY_TOKEN_OVERLAP';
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
    latency_ms: number;
  };
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  verdict:
    | 'DO_NOT_TRANSACT_SANCTIONED'
    | 'HIGH_RISK_INVESTIGATE'
    | 'PROCEED_WITH_R13_VERIFICATION'
    | 'LOW_RISK_VERIFIED_SIGNALS';
  sanctions_screening: {
    status: 'SANCTIONED_MATCH_FOUND' | 'CLEAR_IN_SNAPSHOT';
    uflpa_hit: boolean;
    ofac_sdn_hit: boolean;
    hits: SanctionsHit[];
    screened_queries: string[];
    note: string;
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
    status: 'sanctioned_block' | 'verified_direct_exporter' | 'inconclusive_proxy_export_likely';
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
  creditsPerCall: 2,
  priceUsd: 0.24,
  title: 'China Supplier Due Diligence, DHS UFLPA / OFAC Sanctions & R13 Proxy-Export Audit',
  description:
    'Instant pre-PO China & Hong Kong supplier screening: <5ms live screening against official U.S. DHS UFLPA Entity List & U.S. Treasury OFAC SDN sanctions snapshots, GB 32100-2015 18-digit USCC checksum & entity-type verification, factory vs. trading company signal scoring across 14 China industrial belts, and the R13 proxy-export anti-false-negative protocol (preventing false rejection of genuine factories exporting via licensed agents). Zero fabricated customs records.',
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
