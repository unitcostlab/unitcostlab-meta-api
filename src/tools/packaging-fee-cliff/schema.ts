import { z } from 'zod';

export const PACKAGING_CHANNELS = ['amazon_fba_us', 'ups_ground', 'fedex_ground'] as const;
export type PackagingChannel = (typeof PACKAGING_CHANNELS)[number];

export const US_CARRIER_ZONES = ['2', '3_4', '5_6', '7_8'] as const;
export type UsCarrierZone = (typeof US_CARRIER_ZONES)[number];

export const MinInnerMmSchema = z.strictObject({
  length: z.number().finite().positive().max(3000),
  width: z.number().finite().positive().max(3000),
  height: z.number().finite().positive().max(3000),
});

// JSON Schema multipleOf on fractional steps rejects valid decimals in common JS validators.
const nominalEdge = z.number().finite().min(0.1).max(3556)
  .refine(v => Math.round(v * 10) / 10 === v, 'Use at most one decimal place in mm')
  .describe('Millimetres with at most one decimal place.');
const quotedFee = z.number().finite().min(0).max(100_000)
  .refine(v => Math.round(v * 100) / 100 === v, 'Quote in whole cents')
  .describe('USD with at most two decimal places.');
const MerchantQuoteSchema = z.strictObject({
  channel: z.enum(PACKAGING_CHANNELS),
  current_fee_usd: quotedFee,
  target_fee_usd: quotedFee,
  target_outer_mm: z.strictObject({ length: nominalEdge, width: nominalEdge, height: nominalEdge })
    .describe('Proposed nominal outer dimensions on the original L/W/H axes, in 0.1 mm steps.'),
});
export type MerchantQuote = z.infer<typeof MerchantQuoteSchema>;

export const PackagingFeeCliffInputBaseSchema = z.strictObject({
  length_cm: z.number().finite().positive().max(350).optional(),
  width_cm: z.number().finite().positive().max(350).optional(),
  height_cm: z.number().finite().positive().max(350).optional(),
  length_in: z.number().finite().positive().max(140).optional(),
  width_in: z.number().finite().positive().max(140).optional(),
  height_in: z.number().finite().positive().max(140).optional(),
  unit_weight_kg: z.number().finite().positive().max(100).optional(),
  unit_weight_lb: z.number().finite().positive().max(220).optional(),
  channels: z.array(z.enum(PACKAGING_CHANNELS)).min(1).max(3).default(['amazon_fba_us', 'ups_ground', 'fedex_ground']),
  unit_price_usd: z.number().finite().positive().max(50_000).default(25),
  zone: z.enum(US_CARRIER_ZONES).default('5_6'),
  ground_zone: z.number().int().min(2).max(8).optional()
    .describe('Exact contiguous US Ground zone. Overrides zone. Otherwise compare the lower saving across the zone band.'),
  ground_residential: z.boolean().optional().describe('UPS residential or FedEx Home Delivery. Commercial by default.'),
  merchant_quotes: z.array(MerchantQuoteSchema).min(1).max(3).optional()
    .describe('Matched all-in USD per unit on the same lane and terms. Target fee must cover packed size through tolerance_mm. Only quoted channels compete.'),
  annual_units: z.number().int().min(1).max(50_000_000).default(10_000),
  tolerance_mm: z.number().finite().min(0).max(25).default(2),
  min_inner_mm: MinInnerMmSchema.optional(),
  wall_thickness_mm: z.number().finite().min(0).max(25).optional()
    .describe('Single wall per side. Requires min_inner_mm in the original L/W/H order.'),
  carton_change_usd_per_unit: z.number().finite().min(0).max(50_000).optional()
    .describe('Incremental packaging cost per shipped unit, USD. Defaults to zero.'),
  tooling_cost_usd: z.number().finite().min(0).max(100_000_000).optional()
    .describe('One-time redesign and tooling cost in USD. Defaults to zero.'),
  include_fba_fuel_surcharge: z.boolean().default(true),
  is_peak_season: z.boolean().default(false).describe('False models regular rates. True models Dec 19, 2026 peak rates for the full quantity.'),
});

export const PackagingFeeCliffInputSchema = PackagingFeeCliffInputBaseSchema.superRefine((val, ctx) => {
  const hasMetric = val.length_cm !== undefined && val.width_cm !== undefined && val.height_cm !== undefined;
  const hasImperial = val.length_in !== undefined && val.width_in !== undefined && val.height_in !== undefined;
  const anyMetric = val.length_cm !== undefined || val.width_cm !== undefined || val.height_cm !== undefined;
  const anyImperial = val.length_in !== undefined || val.width_in !== undefined || val.height_in !== undefined;
  if ((!hasMetric && !hasImperial) || (anyMetric && anyImperial)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['length_cm'],
      message: 'Provide either metric (length_cm, width_cm, height_cm) or imperial (length_in, width_in, height_in) dimensions',
    });
  }
  if ((val.unit_weight_kg === undefined) === (val.unit_weight_lb === undefined)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['unit_weight_kg'],
      message: 'Provide exactly one of unit_weight_kg or unit_weight_lb',
    });
  }
  if (val.wall_thickness_mm !== undefined && !val.min_inner_mm) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['min_inner_mm'], message: 'Specify the required interior when giving wall thickness' });
  }
  const seen = new Set<PackagingChannel>();
  val.merchant_quotes?.forEach((q, idx) => {
    const path = ['merchant_quotes', idx];
    if (seen.has(q.channel) || !val.channels.includes(q.channel)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [...path, 'channel'], message: 'Use each selected channel at most once' });
    }
    seen.add(q.channel);
    const before = hasMetric
      ? [val.length_cm!, val.width_cm!, val.height_cm!].map(v => v * 10)
      : [val.length_in!, val.width_in!, val.height_in!].map(v => v * 25.4);
    const after = [q.target_outer_mm.length, q.target_outer_mm.width, q.target_outer_mm.height];
    if (after.some(v => v + val.tolerance_mm > 3556 + 1e-8)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [...path, 'target_outer_mm'], message: 'Packed size including tolerance exceeds 140 inches' });
    } else if (after.some((v, i) => v > before[i]! + 1e-8) || !after.some((v, i) => v < before[i]! - 1e-8)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [...path, 'target_outer_mm'], message: 'Shrink at least one original axis without enlarging any' });
    }
  });
});

export type PackagingFeeCliffInput = z.infer<typeof PackagingFeeCliffInputSchema>;

export interface ChannelCliffEvaluation {
  channel: PackagingChannel;
  pricing_basis: 'FBA_2026' | 'LIST_2026' | 'ZONE_FLOOR' | 'PRORATED' | 'USER_QUOTE' | 'PENALTY';
  priced_zone?: number;
  current_tier: string;
  current_tier_label: string;
  current_fee_usd: number;
  surcharge_usd: number | null;
  billable_weight_lb: number;
  dim_weight_lb: number;
  triggered_rules: string[];
  target_tier: string | null;
  target_tier_label: string | null;
  target_fee_usd: number | null;
  resize_effective: boolean;
  blocked_reason: string | null;
  recommended_outer_mm: [number, number, number] | null;
  trim_mm_by_axis: [number, number, number] | null;
  savings_per_unit_usd: number;
  annual_savings_usd: number;
  action_note: string;
}

export interface PackagingFeeCliffOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    effective_as_of: string;
    rate_period: 'REGULAR' | 'PEAK_2026_12_19';
    latency_ms: number;
  };
  normalized_package: {
    outer_mm_sorted: [number, number, number];
    outer_in_sorted: [number, number, number];
    ground_in_sorted: [number, number, number];
    ground_zone: number | null;
    length_plus_girth_in: number;
    cubic_in: number;
    actual_weight_lb: number;
    dim_weight_lb_139: number;
    tolerance_mm_applied: number;
    sorted_axes: string;
  };
  channels: ChannelCliffEvaluation[];
  best_action: {
    has_achievable_savings: boolean;
    best_channel: PackagingChannel | null;
    savings_per_unit_usd: number;
    annual_savings_usd: number;
    recommended_outer_mm: [number, number, number] | null;
    trim_mm_by_axis: [number, number, number] | null;
    factory_outer_mm: [number, number, number] | null;
    max_packed_mm: [number, number, number] | null;
    break_even_savings_usd_per_unit: number;
    first_year_net_usd: number;
    break_even_units: number | null;
    decision: 'NO_DROP' | 'SKIP' | 'CHECK_FIT' | 'PILOT';
    summary: string;
  };
  disclaimer: string;
}

export const PACKAGING_CLIFF_SEO_METADATA = {
  mcpName: 'check_packaging_fee_cliff',
  routePath: '/v1/packaging-fee-cliff',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer',
  description:
    'Optimize box dimensions to escape 2026 US Amazon FBA size-tier jumps and UPS/FedEx Ground AHS, LPS, and DIM-weight surcharge cliffs. Use when checking whether trimming millimeters off length, width, or height cuts fulfillment fees, calculating bulge tolerance and carton fit, or comparing merchant contract quotes. Returns exact factory_outer_mm targets, acceptance limits, annual net savings, and tooling payback. For China-to-US customs duties and ocean/air freight use calculate_cn_us_landed_cost; for reverse FOB bidding use calculate_max_fob_reverse. Covers non-apparel US FBA and contiguous-US Ground.',
  tags: [
    'amazon-fba',
    'fba-fee-calculator',
    'packaging-optimization',
    'box-dimensions',
    'ups-surcharges',
    'fedex-ahs',
    'lps-surcharge',
    'dimensional-weight',
    'ecommerce-fulfillment',
    'supply-chain',
  ],
  inputExample: {
    length_cm: 44.5,
    width_cm: 34.0,
    height_cm: 20.8,
    unit_weight_kg: 1.4,
    channels: ['amazon_fba_us', 'ups_ground', 'fedex_ground'],
    unit_price_usd: 29.99,
    zone: '5_6',
    annual_units: 12000,
    tolerance_mm: 2,
  },
} as const;
