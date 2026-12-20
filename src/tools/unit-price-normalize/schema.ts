import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';
import { supportedCurrencies } from '../../core/currency.js';
import { compatibleTarget } from './measures.js';

export const ECB_FX_NOTICE = 'European Central Bank reference rates are free at https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml. UnitCostLab calculates conversions for comparison only.';

export const UNIT_NAMES = [
  'g',
  'kg',
  'mg',
  'oz',
  'lb',
  'ml',
  'l',
  'fl_oz',
  'gal',
  'count',
  'm',
  'cm',
  'ft',
  'in',
] as const;

export const TARGET_UNITS = [
  'auto',
  '100g',
  'kg',
  'oz',
  'lb',
  '100ml',
  'l',
  'fl_oz',
  'count',
  'm',
  'ft',
] as const;

const Currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/)
  .refine((code) => supportedCurrencies.has(code), 'Use a supported ISO 4217 currency.');
const Quantity = z.number().finite().min(1e-12).max(1_000_000);
const Charge = z.number().finite().min(0).max(100_000)
  .refine(value => value === 0 || value >= 1e-12, 'Amount is below supported precision.');

const offerId = z.string().trim().min(1).max(80);
const checkout = z.strictObject({
  product_key: z.string().trim().min(1).max(120).describe('Exact GTIN or a confirmed model and variant key.'),
  condition: z.enum(['new', 'used', 'refurbished']),
  postal_code: z.string().trim().toUpperCase().min(1).max(24),
  purchasable: z.boolean(),
});

export const UnitPriceItemSchema = z.strictObject({
  shipping_unknown: z.boolean().optional().describe('Exclude from ranking instead of assuming free delivery.'),
  member_only: z.boolean().optional().describe('Exclude member prices from the public comparison.'),
  checkout: checkout.extend({
    listing_ref: z.string().trim().min(1).max(240).describe('Final seller listing identifier or canonical product URL without tracking parameters.'),
  }).optional(),
  id: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(2).max(240).describe('Product title (auto-parsed for pack & unit cues if explicit fields are omitted).'),
  merchant: z.string().trim().max(100).optional(),
  price: z.number().finite().min(1e-12).max(1_000_000_000).describe('Price of one entire listed pack, in item currency.'),
  currency: Currency.default('USD'),
  shipping_cost: Charge.default(0).describe('Item currency. Omission assumes zero.'),
  shipping_basis: z.enum(['per_order', 'per_pack']).default('per_order')
    .describe('For purchase_target, charge shipping once per order or once per listed pack.'),
  free_shipping_threshold: z.number().finite().min(1e-12).max(1e15).optional()
    .describe('Waive all shipping at or above this pre-tax merchandise subtotal in the original item currency. Applies to this listing alone.'),
  minimum_packs: z.number().int().positive().max(1e9).optional()
    .describe('Minimum whole listings per order. Supply purchase_target when this exceeds one.'),
  maximum_packs: z.number().int().positive().max(1e9).optional()
    .describe('Maximum whole listings available to buy in a single order.'),
  tax_cost: Charge.default(0).describe('Tax per listed pack in item currency. Omission assumes zero.'),
  pack_count: z.number().int().min(1).max(10_000).optional().describe('Number of inner units/packs included (e.g. 2 for a twin pack).'),
  unit_quantity: Quantity.optional().describe('Quantity per inner unit (e.g. 500 for 2 × 500 g, pack_count 2).'),
  unit_name: z.enum(UNIT_NAMES).optional().describe('Unit of measure for unit_quantity.'),
});

export const UnitPriceNormalizeInputBaseSchema = z.strictObject({
  checkout_filter: checkout.extend({ purchasable: z.literal(true) }).optional().describe('Only compare exact, purchasable seller offers to this destination.'),
  pack_history: z.strictObject({
    earlier: offerId, later: offerId, same_product: z.boolean(),
  }).optional().describe('Compare the shelf unit price of two time-ordered offers. The earlier ID is historical evidence and cannot fill a purchase_target.'),
  price_match: z.strictObject({
    purchased_id: offerId, competitor_id: offerId, purchased_on: z.string().date(), checked_on: z.string().date(),
    policy: z.strictObject({
      window_days: z.number().int().min(0).max(365),
      allowed_sellers: z.array(z.string().trim().min(1).max(100)).min(1).max(30),
    }).optional(),
  }).optional().describe('Requires checkout_filter. Compare one identical pack at both stores. Seller and elapsed days only. The receipt cannot fill a purchase_target.'),
  response_detail: z.enum(['auto', 'full']).default('auto')
    .describe('Auto keeps all ranks, order amounts and decisions within 12 KiB. Full includes every input label and diagnostic even for large batches.'),
  target_currency: Currency.default('USD'),
  target_unit: z.enum(TARGET_UNITS).optional().default('auto'),
  purchase_target: z.strictObject({
    quantity: z.number().finite().min(1e-12).max(1e9),
    unit: z.enum(UNIT_NAMES),
    max_excess_quantity: z.number().finite().nonnegative().max(1e9).optional()
      .describe('Maximum quantity above the request in the same unit. Zero requires an exact fill. Omit to allow any surplus.'),
  }).optional().describe('Minimum needed. Compare whole-pack orders from each offer separately, including a cheaper free-shipping order where available. US fl oz and US gallons.'),
  // Check the original keys before z.record trims and uppercases them, which
  // would otherwise silently replace a conflicting quote with the last one.
  fx_rates_to_target: z.preprocess((raw, ctx) => {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const seen = new Map<string, unknown>();
      for (const [key, rate] of Object.entries(raw)) {
        const code = key.trim().toUpperCase();
        if (seen.has(code) && seen.get(code) !== rate) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'Provide one unambiguous rate per source currency.' });
          break;
        }
        seen.set(code, rate);
      }
    }
    return raw;
  }, z.record(Currency, z.number().finite().min(1e-12).max(100_000)))
    .optional()
    .describe('Optional FX table mapping source ISO currency -> multiplier to target_currency (e.g. {"EUR": 1.08}).'),
  use_live_fx: z
    .boolean()
    .optional()
    .default(false)
    .describe('Fill missing rates from one ECB daily table. On a network outage, use Frankfurter v2 with provider ECB only. ' + ECB_FX_NOTICE),
  items: z.array(UnitPriceItemSchema).min(2).max(30),
});

export const UnitPriceNormalizeInputSchema = UnitPriceNormalizeInputBaseSchema.superRefine((input, ctx) => {
  const ids = new Set<string>();
  input.items.forEach((item, index) => {
    const id = item.id ?? `item-${index + 1}`;
    if (ids.has(id)) ctx.addIssue({ code: 'custom', path: ['items', index, 'id'], message: 'Offer IDs must be unique, including generated item-N IDs.' });
    ids.add(id);
    if (item.unit_name === 'count' && item.unit_quantity !== undefined && !Number.isInteger(item.unit_quantity)) {
      ctx.addIssue({ code: 'custom', path: ['items', index, 'unit_quantity'], message: 'Use whole pieces for count.' });
    }
    if ((item.minimum_packs ?? 1) > (item.maximum_packs ?? Infinity)) {
      ctx.addIssue({ code: 'custom', path: ['items', index, 'maximum_packs'], message: 'The maximum cannot be below the minimum order.' });
    }
    if ((item.minimum_packs ?? 1) > 1 && !input.purchase_target) {
      ctx.addIssue({ code: 'custom', path: ['purchase_target'], message: 'Provide the quantity needed to compare minimum orders above one pack.' });
    }
  });
  const h = input.pack_history, p = input.price_match;
  if (h && (!ids.has(h.earlier) || !ids.has(h.later) || h.earlier === h.later))
    ctx.addIssue({ code: 'custom', path: ['pack_history'], message: 'Use two distinct IDs in this batch.' });
  if (p && (!input.checkout_filter || p.checked_on < p.purchased_on || !ids.has(p.purchased_id) ||
      !ids.has(p.competitor_id) || p.purchased_id === p.competitor_id))
    ctx.addIssue({ code: 'custom', path: ['price_match'], message: 'Provide checkout_filter, ordered dates and two distinct IDs in this batch.' });
  if (input.purchase_target?.unit === 'count' && !Number.isInteger(input.purchase_target.quantity)) {
    ctx.addIssue({ code: 'custom', path: ['purchase_target', 'quantity'], message: 'Use whole pieces for count.' });
  }
  if (input.purchase_target?.unit === 'count' && !Number.isInteger(input.purchase_target.max_excess_quantity ?? 0)) {
    ctx.addIssue({ code: 'custom', path: ['purchase_target', 'max_excess_quantity'], message: 'Use whole pieces for count.' });
  }
  if (!compatibleTarget(input.target_unit, input.purchase_target?.unit)) {
    ctx.addIssue({ code: 'custom', path: ['purchase_target', 'unit'], message: 'purchase_target and target_unit must use the same dimension.' });
  }
  if (!input.use_live_fx) {
    for (const code of new Set(input.items.map(item => item.currency))) {
      if (code !== input.target_currency && input.fx_rates_to_target?.[code] === undefined) {
        ctx.addIssue({ code: 'custom', path: ['fx_rates_to_target', code], message: 'Provide the missing conversion rate or set use_live_fx=true.' });
      }
    }
  }
  if ((input.fx_rates_to_target?.[input.target_currency] ?? 1) !== 1) {
    ctx.addIssue({ code: 'custom', path: ['fx_rates_to_target', input.target_currency], message: 'The target currency must convert to itself at 1.' });
  }
});

export type UnitPriceItemInput = z.infer<typeof UnitPriceItemSchema>;
export type UnitPriceNormalizeInput = z.infer<typeof UnitPriceNormalizeInputSchema>;

export const UnitPriceDecisionSchema = z.object({
  action: z.enum(['COMPARE_UNITS', 'BUY_WHOLE_PACKS', 'REVIEW_TIE', 'CHECK_UNITS', 'REVIEW_EXCLUSIONS']),
  selected_id: z.string().nullable().describe('Unique winner among comparable offers. Applies to the order if purchase_target was supplied.'),
  runner_up_id: z.string().nullable(),
  savings_vs_runner_up_pct: z.number().finite().nullable(),
  tied_ids: z.array(z.string()).optional(),
  comparable_sticker_id: z.string().optional(),
  requested_quantity: z.number().positive().optional(),
  quantity_unit: z.enum(UNIT_NAMES).optional(),
  packs: z.number().int().positive().optional().describe('Number of entire listings to buy.'),
  total_target: z.number().nonnegative().optional(),
  excess_quantity: z.number().nonnegative().optional(),
  savings_vs_runner_up_target: z.number().nonnegative().optional(),
  shipping_optimization: z.object({
    minimum_packs: z.number().int().positive(),
    minimum_total_target: z.number().nonnegative(),
    extra_packs: z.number().int().positive(),
    savings_target: z.number().positive(),
  }).optional().describe('When extra packs lower the selected checkout total, compare it with the smallest feasible order of the same listing. All amounts in target currency.'),
  unit_winner_differs: z.boolean().optional(),
});

export interface NormalizedUnitPriceRow {
  id: string;
  title: string;
  merchant?: string | null;
  sticker_rank: number;
  landed_unit_rank: number | null;
  comparable: boolean;
  dimension?: 'mass' | 'volume' | 'count' | 'length' | 'unknown';
  detected_pack_count?: number;
  total_base_quantity?: number | null;
  target_unit?: string | null;
  sticker_price_target?: number;
  landed_total_target?: number;
  shelf_unit_price_target?: number | null;
  landed_unit_price_target: number | null;
  premium_vs_best_pct?: number | null;
  notes: string[];
  fx_to_target?: number;
  fx_source?: 'caller_fx' | 'live_ecb_reference' | 'live_frankfurter_ecb';
  order?: {
    packs: number;
    total_target: number;
    excess_quantity: number;
    shipping_basis: 'per_order' | 'per_pack';
  };
}

export interface UnitPriceNormalizeOutput {
  amounts_by_rank?: { sticker_price_target: number[]; landed_total_target: number[] };
  pack_change?: { status: 'UNKNOWN' | 'SHRINKFLATION' | 'SMALLER_PACK' | 'NO_REDUCTION';
    quantity_change_pct: number | null; shelf_unit_change_pct: number | null };
  price_match_check?: { gap_target: number | null; status: 'INCOMPARABLE' | 'NO_SAVINGS' | 'NEED_POLICY' | 'OUTSIDE_WINDOW' | 'SELLER_EXCLUDED' | 'REVIEW_CLAIM' };
  meta: {
    rules_version: string;
    latency_ms: number;
    target_currency: string;
    normalized_unit: string | null;
    fx_source: 'single_currency' | 'caller_fx' | 'live_ecb_reference' | 'live_frankfurter_ecb';
    fx_date: string | null;
    fx_notice?: string;
    cache_hit: boolean;
    compacted?: boolean;
    full_response_bytes?: number;
    input_references?: boolean;
    omitted_fields?: string[];
    full_response_hint?: string;
  };
  verdict: 'COMPARISON_READY' | 'RANK_REVERSAL_DETECTED' | 'PARTIAL_INCOMPARABLE' | 'INCOMPARABLE_UNITS';
  decision: z.infer<typeof UnitPriceDecisionSchema>;
  summary: {
    total_items: number;
    comparable_items: number;
    incomparable_items: number;
    best_value_id: string | null;
    best_value_title: string | null;
    best_landed_unit_price: number | null;
    cheapest_sticker_id: string;
    rank_reversal_vs_sticker: boolean;
    max_unit_savings_pct: number | null;
  };
  ranked_items: NormalizedUnitPriceRow[];
}

export const UNIT_PRICE_NORMALIZE_SEO_METADATA = {
  slug: 'unit-price-normalize',
  routePath: '/v1/unit-price-normalize',
  mcpName: 'normalize_unit_prices',
  title: 'Multi-Pack, Weight, Volume & FX Unit-Price Comparator',
  creditsPerCall: 3,
  priceUsd: Number((3 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Compare 2–30 offers by landed unit cost. Set purchase_target for the cheapest whole-pack order from one listing, considering order minimums, limits, surplus and free shipping. See excess quantity and savings vs the runner-up. Flags incompatible measures and ties. Missing tax and shipping default to zero. Use your FX or opt in to ECB rates. ' + ECB_FX_NOTICE,
  tags: [
    'unit-price',
    'price-per-unit',
    'price-comparison',
    'unit-converter',
    'multipack-math',
    'shopping-agent',
    'currency-conversion',
    'ecommerce',
    'procurement',
    'grocery',
    'normalization',
  ],
  inputExample: {
    target_currency: 'USD',
    target_unit: '100g',
    purchase_target: { quantity: 300, unit: 'g' },
    items: [
      {
        id: 'sku-small-bag',
        title: 'Arabica Whole Bean Coffee 12 oz Bag',
        merchant: 'QuickMart',
        price: 11.99,
        shipping_cost: 4.99,
      },
      {
        id: 'sku-twin-pack',
        title: 'Arabica Whole Bean Coffee 2 x 500g Twin Pack',
        merchant: 'RoastDirect',
        price: 24.5,
        shipping_cost: 0,
      },
      {
        id: 'sku-bulk-2lb',
        title: 'Arabica Whole Bean Coffee 2 lb Value Bag',
        merchant: 'WarehouseClub',
        price: 27.99,
        shipping_cost: 0,
      },
    ],
  },
} as const;
