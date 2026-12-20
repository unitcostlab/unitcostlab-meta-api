import { z } from 'zod';
import { boundedArray } from '../../../core/bounded-array.js';
import { amountCents } from '../../cn-us-landed-cost/money.js';
import { readBook } from '../../cn-us-landed-cost/quote-sheet.js';
import { matchOffers, offerBook, type MatchedOffers } from './offer-book.js';
import {
  CnUsLandedCostInputBaseSchema, decimalInput, SHIPPING_MODES, shipmentFreight as totalFreight, type ShippingMode,
} from '../../cn-us-landed-cost/schema.js';
import { PackagingFeeCliffInputBaseSchema, type PackagingFeeCliffOutput } from '../packaging/schema.js';

const landed = CnUsLandedCostInputBaseSchema.shape;
const sellable = z.number().int().min(1).max(10_000_000).optional();
const shipmentFreight = totalFreight.optional();
const rate = (max: number, min = 0) => decimalInput(min, max, 4);

export const SupplierQuoteTierSchema = z.strictObject({
  label: z.string().trim().min(1).max(60).optional(),
  moq: landed.quantity.describe('Each tier models an order of exactly this many identical units.'),
  quoted_fob_usd: z.number().finite().positive().max(1_000_000)
    .describe('Supplier USD per imported unit. Sub-cent quotes are extended before rounding.'),
  freight_usd: shipmentFreight.describe('Selected-mode freight total for this MOQ. Required if changing the size of a shipment quoted as a total.'),
  sellable_units: sellable.describe('Units sold at this MOQ, excluding rejects, samples and write-offs.'),
});

export const PackageDimsCmSchema = PackagingFeeCliffInputBaseSchema.pick({
  length_cm: true, width_cm: true, height_cm: true, unit_weight_kg: true,
  min_inner_mm: true, wall_thickness_mm: true, tolerance_mm: true,
  carton_change_usd_per_unit: true, tooling_cost_usd: true,
  include_fba_fuel_surcharge: true, is_peak_season: true,
}).required({ length_cm: true, width_cm: true, height_cm: true, unit_weight_kg: true }).strict();

export const MaxFobReverseCalcInputBaseSchema = z.strictObject({
  retail_price_usd: decimalInput(0.01, 100_000, 2)
    .describe('USD per sellable unit, before selling fees. Use whole cents.'),
  target_net_margin_pct: rate(85, 1).default(25).describe('Target contribution as % of sales after all supplied costs. Rates allow up to four decimals.'),
  hts_code: landed.hts_code.describe('6, 8 or 10 digit HTSUS. Use instead of duty_rate_pct.'),
  duty_rate_pct: rate(200).optional().describe('Total ad valorem rate for a manual scenario. Omit with HTS.'),
  chapter99_applies: z.boolean().optional().describe('Chapter 99 entry threshold for a manual duty rate. Defaults to true for a positive rate.'),
  origin_country: z.enum(['CN', 'HK']).default('CN'),
  entry_date: landed.entry_date,
  material_flags: boundedArray(landed.material_flags.removeDefault().element, 8).default([]),
  metal_weight_pct: landed.metal_weight_pct,
  informational_material: landed.informational_material,
  net_weight_kg: landed.net_weight_kg.describe('Net shipment kg excluding packaging. Scaled by quantity for identical MOQ units.'),
  quantity: landed.quantity.default(500),
  sellable_units: sellable.describe('Units sold from this shipment. Defaults to quantity.'),
  shipping_mode: z.enum(SHIPPING_MODES).default('ocean_lcl'),
  freight_per_unit_usd: z.number().finite().min(0).max(10_000).optional()
    .describe('Freight per imported unit across MOQs. With no freight or packing data the illustrative fallback is $0.85.'),
  freight_usd: shipmentFreight.describe('Total freight for quantity and shipping_mode, excluding duty. Mutually exclusive with per-unit freight and carrier comparisons.'),
  freight_quotes_usd: landed.freight_quotes_usd,
  unit_weight_kg: landed.unit_weight_kg,
  units_per_carton: landed.units_per_carton,
  carton_cm: landed.carton_cm.describe('Master carton for benchmark freight. Supply units_per_carton and gross unit_weight_kg too.'),
  compare_shipping: landed.compare_shipping,
  other_costs_usd: landed.other_costs_usd.describe('Fixed non-dutiable costs per shipment, also applied once at each MOQ.'),
  platform_referral_fee_pct: rate(50).default(15),
  fulfillment_fee_usd: z.number().finite().min(0).max(5_000).optional()
    .describe('Per sellable unit. Overrides the modeled FBA fee and disables modeled trim savings.'),
  package_dims: PackageDimsCmSchema.optional().describe('FBA retail unit. Optional resize costs are non-dutiable buyer expenses for one order.'),
  target_acos_pct: rate(70).default(15).describe('Ad spend as a percentage of total revenue.'),
  returns_allowance_pct: rate(30).default(3),
  other_variable_cost_usd: z.number().finite().min(0).max(5_000).default(0).describe('Other cost per sellable unit.'),
  supplier_quotes: z.union([boundedArray(SupplierQuoteTierSchema, 6), offerBook]).default([]),
});

export type MaxFobReverseCalcInput = Omit<z.infer<typeof MaxFobReverseCalcInputBaseSchema>, 'supplier_quotes'> & {
  supplier_quotes: z.infer<typeof SupplierQuoteTierSchema>[];
  matched?: MatchedOffers;
};
export const MaxFobReverseCalcInputSchema = MaxFobReverseCalcInputBaseSchema.transform((v, ctx): MaxFobReverseCalcInput => {
  const book = v.supplier_quotes;
  if (Array.isArray(book)) return { ...v, supplier_quotes: book };
  return readBook(ctx, 'supplier_quotes', () => matchOffers(v, book, PackageDimsCmSchema));
}).superRefine((v, ctx) => {
  const invalid = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  const totalPct = v.target_net_margin_pct + v.platform_referral_fee_pct + v.target_acos_pct + v.returns_allowance_pct;
  if (Math.round(totalPct * 10_000) >= 1_000_000) {
    invalid(['target_net_margin_pct'], 'Target margin, referral, ads and returns must total less than 100%.');
  }
  if (v.hts_code && v.duty_rate_pct !== undefined) invalid(['duty_rate_pct'], 'Provide HTS or a manual duty rate, not both.');
  if (v.duty_rate_pct === undefined && v.chapter99_applies !== undefined) {
    invalid(['chapter99_applies'], 'Use only with a manual duty rate.');
  }
  if (!v.hts_code && (v.metal_weight_pct !== undefined || v.informational_material !== undefined || v.net_weight_kg !== undefined)) {
    invalid(['hts_code'], 'An HTS code is required for metal, informational material or net weight treatment.');
  }
  const packedWeight = v.unit_weight_kg ?? v.package_dims?.unit_weight_kg;
  if (v.net_weight_kg && packedWeight && v.net_weight_kg > packedWeight * v.quantity + 1e-8) {
    invalid(['net_weight_kg'], 'Net weight cannot exceed packed weight.');
  }
  if (v.package_dims?.wall_thickness_mm !== undefined && !v.package_dims.min_inner_mm) {
    invalid(['package_dims', 'min_inner_mm'], 'Specify interior size when giving wall thickness.');
  }
  const hasTotal = v.freight_usd !== undefined || !!v.freight_quotes_usd;
  const hasPacking = !!(v.unit_weight_kg || v.units_per_carton || v.carton_cm);
  if (hasPacking && !(v.unit_weight_kg && v.units_per_carton && v.carton_cm)) {
    invalid(['carton_cm'], 'Benchmark freight requires unit_weight_kg, units_per_carton and carton_cm.');
  }
  if ((hasTotal && v.freight_per_unit_usd !== undefined) || (hasPacking && (hasTotal || v.freight_per_unit_usd !== undefined))) {
    invalid(['freight_per_unit_usd'], 'Choose one freight basis: per unit, total, carrier quotes or packing benchmark.');
  }
  if (v.freight_quotes_usd) {
    const modes = SHIPPING_MODES.filter(mode => v.freight_quotes_usd![mode] !== undefined);
    if (v.freight_usd !== undefined || v.compare_shipping === false || modes.length < 2 || !modes.includes(v.shipping_mode)) {
      invalid(['freight_quotes_usd'], 'Supply 2–4 comparable totals including shipping_mode, without freight_usd.');
    }
  } else if (v.compare_shipping && !hasPacking) {
    invalid(['compare_shipping'], 'Provide complete master carton data or carrier quotes.');
  }
  if (v.sellable_units && v.sellable_units > v.quantity) invalid(['sellable_units'], 'Sellable units cannot exceed quantity.');
  v.supplier_quotes.forEach((tier, i) => {
    if (Number.isSafeInteger(tier.moq) && tier.moq > 0 && Number.isFinite(tier.quoted_fob_usd) &&
        tier.quoted_fob_usd > 0 && amountCents(tier.quoted_fob_usd, tier.moq) === 0) {
      invalid(['supplier_quotes', i, 'quoted_fob_usd'], 'Total FOB must round to at least one cent.');
    }
    if (tier.moq !== v.quantity && hasTotal && tier.freight_usd === undefined) {
      invalid(['supplier_quotes', i, 'freight_usd'], 'Supply freight for this MOQ. A different order total cannot be reused.');
    }
    if ((tier.sellable_units && tier.sellable_units > tier.moq) ||
        (v.sellable_units && v.sellable_units < v.quantity && tier.moq !== v.quantity && !tier.sellable_units)) {
      invalid(['supplier_quotes', i, 'sellable_units'], 'Specify units sold for this MOQ, up to the order size.');
    }
  });
});

export interface QuoteTierEvaluation {
  label: string;
  moq: number;
  quoted_fob_usd: number;
  max_fob_usd: number;
  landed_order_usd?: number;
  projected_landed_unit_usd: number;
  projected_net_profit_usd: number;
  projected_net_margin_pct: number;
  min_units_to_sell?: number | null;
  gap_vs_max_fob_usd: number;
  required_fob_discount_pct: number;
  verdict: 'PASS' | 'NEGOTIATE' | 'REJECT';
}

export interface MaxFobReverseCalcOutput {
  meta: {
    schema_version: '1.0';
    tariff_schedule_version: string;
    rules_version: string;
    effective_as_of: string;
    latency_ms: number;
    status: 'illustrative' | 'review' | 'estimate';
    warnings: string[];
    unpriced_freight_rows?: number[];
    compacted?: true;
  };
  verdict: 'FEASIBLE' | 'UNFEASIBLE_NEGATIVE_HEADROOM';
  unit_economics: {
    retail_price_usd: number;
    target_net_margin_pct: number;
    target_net_profit_usd: number;
    platform_referral_fee_usd: number;
    fulfillment_fee_usd: number;
    fulfillment_source: 'user_provided' | 'fba_2026_dims' | 'default_estimate';
    ads_budget_usd: number;
    returns_allowance_usd: number;
    other_variable_cost_usd: number;
    max_landed_cost_usd: number;
    break_even_roas: number | null;
    sellable_units: number;
  };
  duty_and_clearance_basis: {
    hts_code: string | null;
    effective_total_duty_pct: number;
    duty_source: 'usitc_2026_hts' | 'caller_duty_rate' | 'default_cn_baseline';
    chapter99_applies: boolean;
    specific_duty_usd?: number;
    ad_valorem_pct?: number;
    headings?: string[];
    section_301_exclusion?: { through: string; rate_pct: number; max_fob_without_exclusion_usd: number };
    mpf_per_unit_at_max_fob_usd: number;
    hmf_per_unit_at_max_fob_usd: number;
    freight_per_unit_usd: number;
    freight_source: 'per_unit' | 'carrier_quote' | 'benchmark' | 'default_estimate';
    freight_usd: number;
  };
  max_fob_result: {
    max_unit_fob_usd: number;
    max_order_fob_usd: number;
    landed_multiplier_at_max_fob: number | null;
    total_landed_cost_at_max_fob_usd: number;
    landed_budget_usd: number;
    margin_at_max_pct: number | null;
    next_cent_over_budget_usd: number;
    entry_at_max: 'FORMAL_ENTRY' | 'INFORMAL_ENTRY' | null;
    next_cent_triggers_formal?: true;
    subcent_order_cap_usd?: number;
  };
  shipping_comparison?: {
    max_fob_usd: Partial<Record<ShippingMode, number>>;
    best_mode: ShippingMode;
  };
  packaging_headroom_opportunity: {
    evaluated: boolean;
    rate_period?: PackagingFeeCliffOutput['meta']['rate_period'];
    fba_rules_version?: string;
    current_fba_tier: string | null;
    target_fba_tier: string | null;
    fba_fee_savings_usd: number;
    unlocked_extra_fob_usd: number;
    max_fob_after_trim_usd: number | null;
    summary: string;
    factory_outer_mm?: [number, number, number];
    max_packed_mm?: [number, number, number];
    net_order_savings_usd?: number;
  };
  quote_tier_comparisons: QuoteTierEvaluation[];
  customs_limit?: {
    offer_row: number;
    freight_row: number;
    entry: string;
    mode: ShippingMode;
    resized: boolean;
    invoice_usd: number;
    max_total_usd: number | null;
    gap_before_customs_usd?: number;
    at_cap?: { broker_row: number; cap_usd: number; margin_room_usd: number };
    at_rate?: {
      broker_row: number;
      fulfillment_rows?: [number, number];
      valid_to: string;
      invoice_range_usd: [number, number];
      total_duty_pct: number;
      fee_basis: string;
      chapter99: boolean;
      specific_usd: number;
      other_usd: number;
      at_offer_left_usd: number;
      boundary: 'BUDGET' | 'QUOTE_RANGE' | 'NO_FEASIBLE_CENT';
      max_fob_usd: number | null;
      at_max_left_usd: number | null;
      next_cent_over_usd: number | null;
      at_max_customs_usd: number | null;
      next_cent_customs_usd: number | null;
    };
  };
  decision: {
    action: 'VERIFY_INPUTS' | 'VERIFY_SUBCENT' | 'REQUEST_QUOTES' | 'REWORK_COSTS' | 'SHORTLIST' | 'COUNTER' | 'REPRICE' | 'CHECK_DEMAND' | 'CHECK_FREIGHT';
    quote_index?: number;
    extra_units?: number;
    counter_fob_usd?: number;
    budget_left_usd?: number;
    max_acos_pct?: number | null;
    max_freight_usd?: number | null;
    min_retail_price_usd?: number | null;
    trim_can_meet_target?: boolean;
    plan?: {
      mode: ShippingMode;
      freight_row?: number;
      original_freight_row?: number;
      fulfillment_rows?: [number, number];
      offer_row?: number;
      resized: boolean;
      freight_usd: number;
      sellable: number;
      min_sales?: number | null;
      max_fob_usd: number;
      at_max_left_usd: number | null;
      next_cent_over_usd: number;
      at_offer_left_usd: number;
      max_tooling_usd?: number | null;
      switch_only_left_usd?: number;
      resize_only_left_usd?: number;
    };
    shipping_option?: {
      mode: ShippingMode;
      source: 'carrier_quote' | 'benchmark';
      freight_usd: number;
      landed_savings_usd: number;
      margin_pct: number;
    };
  };
  disclaimer: string;
}
