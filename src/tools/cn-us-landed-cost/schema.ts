import { z } from 'zod';
import type { TradeRemedyRadarOutput } from './trade-remedy-engine.js';

export const MATERIAL_FLAGS = [
  'steel',
  'aluminum',
  'lithium_battery',
  'button_battery',
  'wireless_rf',
  'food_contact',
  'cosmetic_skin',
  'wood_plant',
] as const;

export type MaterialFlag = (typeof MATERIAL_FLAGS)[number];

export const SHIPPING_MODES = ['express_air', 'air_freight', 'ocean_lcl', 'ocean_fcl'] as const;
export type ShippingMode = (typeof SHIPPING_MODES)[number];

export const TARGET_AUDIENCES = ['general', 'children_under_12', 'adult_collectible_14plus'] as const;
export type TargetAudience = (typeof TARGET_AUDIENCES)[number];

export function normalizeHtsDigits(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

export function formatHtsCode(digits: string): string {
  const d = normalizeHtsDigits(digits);
  if (d.length === 10) return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}.${d.slice(8, 10)}`;
  if (d.length === 8) return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}`;
  if (d.length === 6) return `${d.slice(0, 4)}.${d.slice(4, 6)}`;
  return d;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(val: string): boolean {
  if (!ISO_DATE_RE.test(val)) return false;
  const parsed = Date.parse(`${val}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === val;
}

export const CartonDimensionsSchema = z.object({
  length: z.number().finite().positive().max(1500),
  width: z.number().finite().positive().max(1500),
  height: z.number().finite().positive().max(1500),
});

export const CnUsLandedCostInputBaseSchema = z.object({
  hts_code: z
    .string()
    .trim()
    .min(6)
    .max(16)
    .refine(
      (v) => {
        const digits = normalizeHtsDigits(v);
        return digits.length === 6 || digits.length === 8 || digits.length === 10;
      },
      { message: 'hts_code must contain 6, 8, or 10 digits (e.g. 9503.00.0073)' },
    )
    .optional(),
  product_description: z.string().trim().min(5).max(400).optional(),
  origin_country: z.string().trim().toUpperCase().default('CN'),
  destination_country: z.string().trim().toUpperCase().default('US'),
  unit_fob_usd: z.number().finite().positive().max(1_000_000),
  quantity: z.number().int().min(1).max(10_000_000),
  shipping_mode: z.enum(SHIPPING_MODES).default('express_air'),
  freight_usd: z.number().finite().min(0).max(5_000_000).nullable().optional(),
  unit_weight_kg: z.number().finite().positive().max(10_000).optional(),
  carton_cm: CartonDimensionsSchema.optional(),
  units_per_carton: z.number().int().min(1).max(100_000).optional(),
  target_audience: z.enum(TARGET_AUDIENCES).default('general'),
  material_flags: z.array(z.enum(MATERIAL_FLAGS)).max(8).default([]),
  include_cpsc_recalls: z.boolean().default(true),
  etd_date: z
    .string()
    .trim()
    .refine(isValidIsoDate, { message: 'etd_date must be a valid ISO date YYYY-MM-DD' })
    .optional(),
  entry_date: z
    .string()
    .trim()
    .refine(isValidIsoDate, { message: 'entry_date must be a valid ISO date YYYY-MM-DD' })
    .optional(),
  transshipment_country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { message: 'transshipment_country must be a 2-letter ISO code (e.g. VN, MY, TH, MX)' })
    .optional(),
  supplier_name: z.string().trim().min(2).max(200).optional(),
  include_trade_remedy_radar: z.boolean().default(true),
});

export const CnUsLandedCostInputSchema = CnUsLandedCostInputBaseSchema.superRefine((val, ctx) => {
    if (!val.hts_code && !val.product_description) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hts_code'],
        message: 'Provide at least one of hts_code or product_description',
      });
    }
    if (val.origin_country !== 'CN' && val.origin_country !== 'HK') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['origin_country'],
        message: `UNSUPPORTED_CORRIDOR: v1.0 supports origin_country CN or HK only (got ${val.origin_country})`,
      });
    }
    if (val.destination_country !== 'US') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination_country'],
        message: `UNSUPPORTED_CORRIDOR: v1.0 supports destination_country US only (got ${val.destination_country})`,
      });
    }
  });

export type CnUsLandedCostInput = z.infer<typeof CnUsLandedCostInputSchema>;

export interface ClassificationAlternative {
  hts_code: string;
  description_short: string;
  mfn_rate_pct: number;
  effective_total_duty_pct: number;
}

export interface ClassificationDisambiguation {
  needed: boolean;
  max_duty_delta_pct: number;
  question: string | null;
  impact_summary: string | null;
}

export interface TransitWindowAlert {
  event_date: string;
  code: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
}

export interface TransitTariffRisk {
  evaluated: boolean;
  etd_date: string | null;
  entry_date_used: string;
  estimated_transit_days: number | null;
  window_alerts: TransitWindowAlert[];
  duty_exposure_range_pct: {
    min_pct: number;
    max_pct: number;
  };
}

export interface ComplianceFlag {
  code: string;
  agency: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
}

export interface CnUsLandedCostOutput {
  meta: {
    schema_version: '1.0';
    tariff_schedule_version: string;
    effective_as_of: string;
    execution_mode: 'deterministic_hts' | 'fts_llm_classified' | 'fts_deterministic_classified';
    cache_hit: boolean;
    latency_ms: number;
  };
  classification: {
    hts_code: string;
    description_short: string;
    confidence: number;
    alternatives: ClassificationAlternative[];
    disambiguation: ClassificationDisambiguation;
  };
  duty_stack: {
    mfn_rate_pct: number;
    mfn_raw: string;
    section_301_list_pct: number;
    section_301_list_heading: string | null;
    section_301_forced_labor_pct: number;
    section_301_forced_labor_heading: string | null;
    section_232_pct: number;
    section_232_heading: string | null;
    ieepa_status: 'TERMINATED_2026_02_20';
    effective_total_duty_pct: number;
    specific_duty_note: string | null;
  };
  customs_clearance: {
    de_minimis_eligible: false;
    de_minimis_reason: 'US_SECTION_321_SUSPENDED';
    entry_type: 'FORMAL_ENTRY' | 'INFORMAL_ENTRY';
    entry_type_triggers: string[];
    mpf_rate_pct: number;
    mpf_usd: number;
    mpf_min_floor_triggered: boolean;
    mpf_max_cap_triggered: boolean;
    mpf_effective_pct: number;
    hmf_usd: number;
  };
  logistics: {
    shipping_mode: ShippingMode;
    actual_weight_kg: number | null;
    volumetric_weight_kg: number | null;
    chargeable_weight_kg: number | null;
    volumetric_divisor: number | null;
    is_volumetric_penalized: boolean;
    freight_usd: number | null;
    freight_source: 'user_provided' | 'estimated_benchmark' | 'omitted';
    packaging_optimization_hint: string | null;
  };
  landed_cost_summary: {
    customs_value_fob_usd: number;
    total_duty_usd: number;
    customs_fees_usd: number;
    freight_usd: number;
    total_landed_cost_usd: number;
    landed_cost_per_unit_usd: number;
    landed_multiplier_vs_fob: number;
    duty_and_fee_pct_of_fob: number;
  };
  compliance_red_flags: {
    risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
    pga_agencies: string[];
    flags: ComplianceFlag[];
    cpsc_recent_recalls_count: number | null;
    top_recall_hazards: string[];
  };
  transit_tariff_risk?: TransitTariffRisk;
  trade_remedy_radar?: TradeRemedyRadarOutput;
  disclaimer: string;
}

export const TOOL_SEO_METADATA = {
  mcpName: 'calculate_cn_us_landed_cost',
  routePath: '/v1/cn-us-landed-cost',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'China to US Tariff, Landed Cost, AD/CVD Anti-Circumvention & CPSC Compliance Calculator (2026)',
  description:
    'Calculate real-time 2026 China/Hong Kong to US total landed cost in one deterministic call (<1.5s). Replaces 6 manual steps: 10-digit USITC HTSUS classification (with R03 disambiguation), stacked duty breakdown (MFN + Section 301 Lists 1-4A + July 2026 12.5% Forced Labor 9903.05.31 + Section 232, confirming IEEPA terminated Feb 2026), R04 transit tariff window alerts, US ITA AD/CVD antidumping/countervailing duty scope & SE Asia/Mexico anti-circumvention + DHS UFLPA sector/supplier radar, CBP FY2027 MPF ($34.58-$670.86) & ocean HMF, volumetric freight optimization, and live CPSC recalls.',
  tags: [
    'customs',
    'tariff',
    'us-china-trade',
    'hts-code',
    'landed-cost',
    'section-301',
    'ad-cvd',
    'anti-circumvention',
    'uflpa',
    'cpsc-compliance',
    'ecommerce-sourcing',
    'supply-chain',
  ],
  inputExample: {
    hts_code: '9503.00.0073',
    origin_country: 'CN',
    destination_country: 'US',
    unit_fob_usd: 2.4,
    quantity: 500,
    shipping_mode: 'express_air',
    unit_weight_kg: 0.08,
    carton_cm: { length: 50, width: 40, height: 30 },
    units_per_carton: 100,
    target_audience: 'adult_collectible_14plus',
  },
} as const;
