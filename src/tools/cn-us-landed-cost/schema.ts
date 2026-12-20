import { z } from 'zod';
import { amountCents } from './money.js';
import { carrierBids, type CarrierBid } from './freight-book.js';
import { freightBook, readBook, requireQuote, sheet } from './quote-sheet.js';
import { factoryOffers } from './factory-export.js';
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

export const CartonDimensionsSchema = z.strictObject({
  length: z.number().finite().positive().max(1500),
  width: z.number().finite().positive().max(1500),
  height: z.number().finite().positive().max(1500),
});

export const HTS_PATTERN = /^\d{4}(?:[.\s-]?\d{2}){1,3}$/;
// Ajv tests multipleOf: 0.01 by division, so it rejects e.g. 19.99 and
// 640.29. Publish numeric bounds, then check precision before billing.
export function decimalInput(min: number, max: number, places: 2 | 4) {
  const scale = 10 ** places;
  return z.number().finite().min(min).max(max)
    .refine(value => Math.round(value * scale) / scale === value, `Use at most ${places} decimal places`);
}
const hundredths = (max: number, min = 0) => decimalInput(min, max, 2);
const percentage = hundredths(99.99);
const freightQuote = hundredths(5_000_000).optional().describe('Total USD, up to two decimal places.');
export const FreightQuotesSchema = z.strictObject({
  express_air: freightQuote, air_freight: freightQuote, ocean_lcl: freightQuote, ocean_fcl: freightQuote,
});
export const PricingSchema = z.strictObject({
  sale_price_usd: hundredths(1_000_000, 0.01).optional().describe('Selling price per sellable unit, before selling fees. Use whole cents.'),
  target_margin_pct: percentage.default(0).describe('Contribution as % of sales after import, selling and fulfillment costs. Up to two decimals.'),
  selling_fee_pct: percentage.default(0).describe('Marketplace and payment fees as % of sales. Up to two decimals.'),
  fulfillment_per_unit_usd: hundredths(1_000_000).default(0).describe('Pick, pack and outbound shipping per sold unit. Use whole cents.'),
  sellable_units: z.number().int().min(1).max(10_000_000).optional().describe('Sellable units after rejects or samples. Defaults to quantity.'),
});

export const shipmentFreight = z.number().finite().min(0).max(5_000_000);
export const CnUsLandedCostInputBaseSchema = z.strictObject({
  hts_code: z
    .string()
    .trim()
    .min(6)
    .max(16)
    .regex(HTS_PATTERN, 'Use a 6, 8, or 10 digit HTS code, e.g. 9503.00.0073')
    .optional().describe('Use an exact 10-digit HTSUS code when possible. Supply hts_code or product_description.'),
  product_description: z.string().trim().min(2).max(400).optional().describe('Product, material and use in English (5+ characters) or common Chinese sourcing terms (2+).'),
  origin_country: z.string().trim().toUpperCase().default('CN').describe('Country of manufacture, CN or HK.'),
  destination_country: z.string().trim().toUpperCase().default('US').describe('US only.'),
  unit_fob_usd: z.union([z.number().finite().positive().max(1_000_000), sheet])
    .describe('USD per imported unit or factory CSV/TSV with freight bids.'),
  quantity: z.number().int().min(1).max(10_000_000).describe('Imported units. Use pairs for a rate per pair.'),
  shipping_mode: z.enum(SHIPPING_MODES).default('express_air'),
  freight_usd: z.union([shipmentFreight, freightBook]).nullable().optional()
    .describe('USD total (zero explicit) or 2–4 FOB freight bids. With a sheet supply etd_date, omit freight_quotes_usd and compare_shipping.'),
  freight_quotes_usd: FreightQuotesSchema.optional().describe('Compare 2–4 carrier totals for the same shipment, including shipping_mode. Exclude duties and CBP fees. No benchmarks or freight_usd.'),
  unit_weight_kg: z.number().finite().positive().max(10_000).optional().describe('Packed gross kg per imported unit.'),
  net_weight_kg: z.number().finite().positive().max(1e11).optional().describe('Shipment net kg, required for per-kg duties. Exclude packaging.'),
  metal_weight_pct: z.number().finite().min(0).max(100).optional().describe('Aggregate applicable metal weight % per article for US note 16(c).'),
  informational_material: z.boolean().optional().describe('Chapter 49 only. Confirm eligibility for 9903.05.92 (publications, photographs or other informational materials). Defaults to true for 4901–4905 only.'),
  other_costs_usd: z.number().finite().min(0).max(5_000_000).optional().describe('Shipment non-dutiable insurance, broker, inland delivery and other costs outside freight.'),
  compare_shipping: z.boolean().optional().describe('Compare all four modes with weight and packing, or only the modes included in freight_quotes_usd. Ocean HMF is recalculated.'),
  pricing: PricingSchema.optional().describe('Set target_margin_pct for required price. Add sale_price_usd for contribution and separate FOB and freight ceilings. Fees plus margin must be below 100%.'),
  carton_cm: CartonDimensionsSchema.optional().describe('Outer dimensions in cm of one packed carton.'),
  units_per_carton: z.number().int().min(1).max(100_000).optional().describe('Units per carton. Omission with dimensions assumes a single carton.'),
  target_audience: z.enum(TARGET_AUDIENCES).default('general'),
  material_flags: z.array(z.enum(MATERIAL_FLAGS)).max(8).default([]),
  include_cpsc_recalls: z.boolean().default(true),
  etd_date: z
    .string()
    .trim()
    .regex(ISO_DATE_RE).refine(isValidIsoDate, { message: 'etd_date must be a valid ISO date YYYY-MM-DD' })
    .optional().describe('Departure date YYYY-MM-DD for transit alerts only.'),
  entry_date: z
    .string()
    .trim()
    .regex(ISO_DATE_RE).refine(isValidIsoDate, { message: 'entry_date must be a valid ISO date YYYY-MM-DD' })
    .optional().describe('Expected CBP entry date YYYY-MM-DD. Rates remain on the stated snapshot.'),
  transshipment_country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { message: 'transshipment_country must be a 2-letter ISO code (e.g. VN, MY, TH, MX)' })
    .optional().describe('Transit country for anti-circumvention screening. Does not change origin.'),
  supplier_name: z.string().trim().min(2).max(200).optional().describe('Factory or supplier for local DHS UFLPA and OFAC SDN snapshot checks.'),
  include_trade_remedy_radar: z.boolean().default(true).describe('Check AD/CVD order scope, transshipment and UFLPA sector risk. No AD/CVD duty is included.'),
});

type Shipment = Omit<z.infer<typeof CnUsLandedCostInputBaseSchema>, 'freight_usd' | 'unit_fob_usd'> & {
  unit_fob_usd: number;
  freight_usd?: number | null;
  carrier_book?: { bids: CarrierBid[]; as_of: string; enter_by?: string; offer_row?: number };
};
export const CnUsLandedCostInputSchema = CnUsLandedCostInputBaseSchema.transform((v, ctx): Shipment => {
  const book = v.freight_usd;
  if (book == null || typeof book !== 'object') {
    if (typeof v.unit_fob_usd === 'number') return { ...v, freight_usd: book, unit_fob_usd: v.unit_fob_usd };
    ctx.addIssue({ code: 'custom', path: ['unit_fob_usd'], fatal: true, message: 'A factory sheet requires matching freight bids' });
    return z.NEVER;
  }
  return readBook(ctx, 'freight_usd', () => {
    requireQuote(!v.freight_quotes_usd && v.compare_shipping !== false, 'quotes_csv', 'choose one freight basis');
    const offers = typeof v.unit_fob_usd === 'string' ? factoryOffers(v.unit_fob_usd, book) : undefined;
    const invoice = offers?.get(v.quantity);
    const unit = invoice?.price ?? v.unit_fob_usd;
    requireQuote(typeof unit === 'number', 'offers_csv', 'quantity mismatch');
    const carton = v.carton_cm;
    const perBox = v.units_per_carton;
    const bids = carrierBids(book, SHIPPING_MODES, v.origin_country, v.etd_date, new Set([v.quantity]), {
      offers, hts: v.hts_code, unitFob: unit, grossKg: v.unit_weight_kg ?? (v.net_weight_kg && v.net_weight_kg / v.quantity),
      volume: carton && perBox ? qty => Math.ceil(qty / perBox) * carton.length * carton.width * carton.height / 1e6 : undefined,
    });
    const selected = bids.find(b => b.mode === v.shipping_mode);
    requireQuote(bids.length >= 2 && selected, 'quotes_csv', 'include shipping_mode and an alternative');
    requireQuote(!v.entry_date || v.entry_date === selected.entry, 'entry_date', 'selected quote mismatch');
    return { ...v, unit_fob_usd: unit, freight_usd: undefined, etd_date: selected.departure, entry_date: selected.entry,
      freight_quotes_usd: Object.fromEntries(bids.map(b => [b.mode, b.total])),
      carrier_book: { bids, as_of: book.as_of, enter_by: book.enter_by, offer_row: invoice?.row } };
  });
}).superRefine((val, ctx) => {
    const invalid = (path: string[], message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
    if (val.product_description && val.product_description.length < 5 && !/\p{Script=Han}/u.test(val.product_description)) {
      invalid(['product_description'], 'Provide at least 5 English characters or 2 Chinese characters');
    }
    // Use the same decimal extension as the quote. Invalid quantities are
    // already flagged by the field validators and cannot be passed to BigInt.
    if (val.unit_fob_usd > 0 && val.unit_fob_usd < 0.01 &&
        Number.isSafeInteger(val.quantity) && val.quantity > 0 && amountCents(val.unit_fob_usd, val.quantity) === 0) {
      invalid(['unit_fob_usd'], 'Total FOB must round to at least one cent');
    }
    if (val.units_per_carton !== undefined && !val.carton_cm) {
      invalid(['carton_cm'], 'Include carton dimensions with units_per_carton');
    }
    if (val.freight_quotes_usd) {
      const modes = SHIPPING_MODES.filter((mode) => val.freight_quotes_usd![mode] !== undefined);
      if (val.freight_usd != null || val.compare_shipping === false || modes.length < 2 || !modes.includes(val.shipping_mode)) {
        invalid(['freight_quotes_usd'], 'Supply 2–4 comparable quotes including shipping_mode. Omit freight_usd and do not disable comparison.');
      }
    } else if (val.compare_shipping && (!val.unit_weight_kg || !val.carton_cm || !val.units_per_carton)) {
      invalid(['compare_shipping'], 'Supply unit_weight_kg, carton_cm and units_per_carton for all four modes');
    }
    if (val.net_weight_kg && val.unit_weight_kg && val.net_weight_kg > val.unit_weight_kg * val.quantity + 1e-8) {
      invalid(['net_weight_kg'], 'Shipment net weight cannot exceed gross weight');
    }
    if (val.pricing) {
      const p = val.pricing;
      if (Math.round((p.selling_fee_pct + p.target_margin_pct) * 100) >= 10000) {
        invalid(['pricing', 'target_margin_pct'], 'Selling fees and target margin must total less than 100%');
      }
      if (p.sellable_units && p.sellable_units > val.quantity) {
        invalid(['pricing', 'sellable_units'], 'Sellable units cannot exceed imported quantity');
      }
    }
    if (val.etd_date && val.entry_date && val.entry_date < val.etd_date) {
      invalid(['entry_date'], 'Entry date cannot precede departure');
    }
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

export interface PricingResult {
  sellable_units: number;
  break_even_price_usd?: number;
  target_price_usd?: number;
  contribution_usd?: number;
  margin_pct?: number;
  meets_target?: boolean;
  max_unit_fob_usd?: number | null;
  max_freight_usd?: number | null;
}

export interface ShippingComparison {
  landed_usd: Partial<Record<ShippingMode, number>>;
  lowest_mode: ShippingMode;
  saving_usd: number;
  basis?: 'carrier_quotes' | 'mixed';
  lowest_meets_target?: boolean;
  lowest_margin_pct?: number;
  lowest_max_unit_fob_usd?: number | null;
}

export interface ClassificationAlternative {
  hts_code: string;
  description_short: string;
  mfn_rate_pct: number;
  effective_total_duty_pct: number;
}

export interface ClassificationDisambiguation {
  needed: boolean;
  max_duty_delta_pct: number;
  question?: string | null;
  impact_summary?: string | null;
}

export interface TransitWindowAlert {
  event_date: string;
  code: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
}

export interface TransitTariffRisk {
  evaluated: boolean;
  etd_date?: string | null;
  entry_date_used: string;
  estimated_transit_days?: number | null;
  window_alerts: TransitWindowAlert[];
  additional_alert_codes?: string[];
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

type RemedyCase = TradeRemedyRadarOutput['matched_cases'][number];
// Compact quotes retain every case ID, scope status, routing risk, sector
// and supplier finding. Full case narratives are optional at the byte limit.
type RemedySummary = Omit<TradeRemedyRadarOutput, 'matched_cases' | 'transshipment_note' | 'uflpa_priority_sector'> & {
  matched_cases: Array<Pick<RemedyCase, 'case_id'> & Partial<RemedyCase>>;
  transshipment_note?: string | null;
  uflpa_priority_sector?: string | null;
};

export interface CnUsLandedCostOutput {
  booking?: {
    offer_row?: number;
    action: 'SELECT' | 'REQUOTE' | 'VERIFY' | 'HOLD_DATES';
    candidate?: ShippingMode;
    row?: number;
    entry?: string;
    late_rows?: number[];
    unpriced_dates?: number[];
    customs_limits?: {
      reference: ShippingMode;
      max_delta_to_win_usd: Partial<Record<ShippingMode, number>>;
      max_total_usd?: Partial<Record<ShippingMode, number | null>>;
      at_caps?: { mode: ShippingMode; freight_row: number; broker_row: number; cap_usd: number;
        landed_usd: number; margin_room_usd?: number };
    };
    freight_usd?: number;
    landed_usd?: number;
    max_freight_usd?: number | null;
    challenger?: ShippingMode;
    challenger_row?: number;
    cap_before_fees_usd?: number | null;
    renegotiate?: string[];
    undercut_usd?: number | null;
    cut_usd?: number | null;
    without_claim?: { landed_usd: number; max_freight_usd?: number | null; meets_target?: boolean };
  };
  meta: {
    schema_version: '1.0';
    tariff_schedule_version: string;
    effective_as_of: string;
    execution_mode: 'deterministic_hts' | 'fts_llm_classified' | 'fts_deterministic_classified';
    cache_hit: boolean;
    latency_ms: number;
    quote_status: 'estimate' | 'review' | 'partial';
    warnings: string[];
    compacted?: boolean;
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
    mfn_raw?: string;
    section_301_list_pct: number;
    section_301_list_heading?: string | null;
    section_301_forced_labor_pct: number;
    section_301_forced_labor_heading?: string | null;
    section_232_pct: number;
    section_232_heading?: string | null;
    ieepa_status?: 'TERMINATED_2026_02_20';
    effective_total_duty_pct: number;
    specific_duty_note?: string | null;
    specific_duty_usd?: number;
    exemption_heading?: string;
    section_301_exclusion?: { heading: string; through: string; saved_usd: number; rate_pct: number };
  };
  customs_clearance: {
    de_minimis_eligible: false;
    de_minimis_reason?: 'US_SECTION_321_SUSPENDED';
    entry_type: 'FORMAL_ENTRY' | 'INFORMAL_ENTRY';
    entry_type_triggers?: string[];
    mpf_rate_pct?: number;
    mpf_usd: number;
    mpf_min_floor_triggered?: boolean;
    mpf_max_cap_triggered?: boolean;
    mpf_effective_pct?: number;
    hmf_usd: number;
  };
  logistics: {
    shipping_mode: ShippingMode;
    actual_weight_kg?: number | null;
    volumetric_weight_kg?: number | null;
    chargeable_weight_kg?: number | null;
    volumetric_divisor?: number | null;
    is_volumetric_penalized?: boolean;
    freight_usd: number | null;
    freight_source: 'user_provided' | 'estimated_benchmark' | 'omitted';
    packaging_optimization_hint?: string | null;
    volume_cbm?: number;
    containers?: { ft20: number; hc40: number };
  };
  landed_cost_summary: {
    customs_value_fob_usd: number;
    total_duty_usd: number;
    customs_fees_usd: number;
    freight_usd: number;
    other_costs_usd?: number;
    total_landed_cost_usd: number;
    landed_cost_per_unit_usd: number;
    landed_multiplier_vs_fob: number;
    duty_and_fee_pct_of_fob?: number;
  };
  compliance_red_flags: {
    risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
    pga_agencies: string[];
    flags: ComplianceFlag[];
    cpsc_recent_recalls_count: number | null;
    top_recall_hazards: string[];
    recall_status: 'disabled' | 'not_applicable' | 'unavailable' | 'checked';
    recall_keyword?: string;
    additional_flag_codes?: string[];
  };
  transit_tariff_risk?: TransitTariffRisk;
  pricing?: PricingResult;
  shipping_comparison?: ShippingComparison;
  trade_remedy_radar?: RemedySummary;
  disclaimer: string;
}

export const TOOL_SEO_METADATA = {
  mcpName: 'calculate_cn_us_landed_cost',
  routePath: '/v1/cn-us-landed-cost',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'China to US Landed Cost, Tariff, Freight & Margin Calculator',
  description:
    'Calculate exact China/HK-to-US import landed cost, stacked tariffs, freight, and profit margin from unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Use when quoting US import duties (HTSUS MFN, Section 301 including 9903.05.31, Section 232, exclusions), CBP MPF/HMF fees, express/air/ocean shipping comparisons, or AD/CVD and UFLPA warnings. Returns itemized per-unit landed cost, duty stack, freight_quotes_usd comparison, margin/max-FOB math, and meta.quote_status. Dated USITC estimate; confirm with a licensed customs broker.',
  tags: [
    'customs',
    'tariff',
    'us-china-trade',
    'hts-code',
    'landed-cost',
    'import-duty',
    'section-301',
    'ad-cvd',
    'anti-circumvention',
    'uflpa',
    'cpsc-compliance',
    'freight-calculator',
    'profit-margin',
    'ecommerce-sourcing',
    'supply-chain',
  ],
  inputExample: {
    hts_code: '9504.40.0000',
    origin_country: 'CN',
    destination_country: 'US',
    unit_fob_usd: 2.4,
    quantity: 500,
    shipping_mode: 'express_air',
    unit_weight_kg: 0.08,
    carton_cm: { length: 50, width: 40, height: 30 },
    units_per_carton: 100,
    target_audience: 'adult_collectible_14plus',
    include_cpsc_recalls: false,
    compare_shipping: true,
    other_costs_usd: 150,
    pricing: {
      sale_price_usd: 12.99,
      selling_fee_pct: 15,
      fulfillment_per_unit_usd: 2.50,
      sellable_units: 480,
      target_margin_pct: 30,
    },
  },
} as const;
