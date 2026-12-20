import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { supportedCurrencies } from '../../core/currency.js';
import { amountCents, usd } from '../../tools/cn-us-landed-cost/money.js';
import { decimalInput, SHIPPING_MODES } from '../../tools/cn-us-landed-cost/schema.js';
import { MaxFobReverseCalcInputSchema } from '../../tools/max-fob-reverse-calc/schema.js';
import { defineProduct } from '../define.js';

const cost = decimalInput(0, 5_000_000, 2);
const fx = z.number().finite().min(0.000001).max(100).refine(n => Math.round(n * 1e6) / 1e6 === n);
const count = z.number().int().min(1).max(1_000_000);
const sku = z.string().trim().min(1).max(64);
const pct = decimalInput(0, 50, 2);
const tier = z.strictObject({
  sku, moq: count, sellable_units: count.describe('After losses, defects and samples.'),
  unit_quote: decimalInput(0.0001, 100_000, 4),
  origin_to_port_usd: cost.describe('Total origin transport, export and packing uplift, separate from the domestic quote.'),
  first_leg_usd: cost.describe('International freight total for this exact tier.'),
  other_landed_usd: cost.describe('For non-US markets include the actual import taxes, clearance and local transport here. For US exclude duty, MPF and HMF.'),
});
const inputSchema = z.strictObject({
  sku, source: z.enum(['1688', 'aliexpress']), channel: z.enum(['direct', 'tiktok_shop', 'shopee', 'amazon']),
  market: z.string().regex(/^[A-Z]{2}$/), shipping_mode: z.enum(SHIPPING_MODES),
  quote_currency: z.enum(['CNY', 'USD']), usd_per_quote_currency: fx,
  settlement_currency: z.string().refine(c => supportedCurrencies.has(c)), usd_per_settlement_currency: fx,
  sale_price: decimalInput(0.01, 1_000_000, 2).describe('Realized price in settlement currency before the itemized fees.'),
  platform_pct: pct, creator_pct: pct, royalty_pct: pct,
  returns_allowance_pct: decimalInput(0, 30, 2), ads_pct: decimalInput(0, 70, 2),
  fulfillment_usd: decimalInput(0, 5_000, 2), target_margin_pct: decimalInput(1, 85, 2),
  sales_cap_units: z.number().int().min(0).max(1_000_000).optional()
    .describe('Conservative units you expect to sell in the planning window. Unsold inventory has zero recovery value.'),
  landed_budget_usd: decimalInput(0, 1_000_000_000, 2).optional()
    .describe('Cash available for the entire landed order, before proceeds from sales.'),
  us_duty_pct: decimalInput(0, 200, 2).optional(), us_chapter99: z.boolean().optional(),
  tiers: boundedArray(tier, 6, 1),
}).superRefine((v, ctx) => {
  const invalid = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  if (v.quote_currency === 'USD' && v.usd_per_quote_currency !== 1 ||
      v.settlement_currency === 'USD' && v.usd_per_settlement_currency !== 1 ||
      v.quote_currency === v.settlement_currency && v.usd_per_quote_currency !== v.usd_per_settlement_currency) {
    invalid(['quote_currency'], 'Use consistent FX rates. USD to USD must equal 1.');
  }
  const saleCents = convert(v.sale_price, v.usd_per_settlement_currency);
  if (saleCents < 1 || saleCents > 10_000_000) invalid(['sale_price'], 'Converted unit price must be USD 0.01 to 100,000.');
  const commission = v.platform_pct + v.creator_pct + v.royalty_pct;
  if (Math.round(commission * 100) > 5000 ||
      Math.round((commission + v.returns_allowance_pct + v.target_margin_pct + v.ads_pct) * 100) >= 10000) {
    invalid(['platform_pct'], 'Commission and royalties must be at most 50%. Total rates including target must be under 100%.');
  }
  if ((v.market === 'US') !== (v.us_duty_pct !== undefined) || (v.market === 'US') !== (v.us_chapter99 !== undefined)) {
    invalid(['market'], 'Supply both US duty rate and Chapter 99 scope only for US scenarios.');
  }
  v.tiers.forEach((t, i) => {
    if (t.sku !== v.sku) invalid(['tiers', i, 'sku'], 'Quotes must identify the exact same SKU and pack.');
    if (t.sellable_units > t.moq) invalid(['tiers', i, 'sellable_units'], 'Sellable quantity exceeds purchased quantity.');
    const quote = convert(t.unit_quote, v.usd_per_quote_currency, t.moq);
    if (quote < 1 || quote + Math.round(t.origin_to_port_usd * 100) > t.moq * 100_000_000) {
      invalid(['tiers', i, 'unit_quote'], 'Converted order must be at least one cent with FOB at most USD 1M per unit.');
    }
  });
});

// Extend the full supplier invoice before rounding cents, including decimal FX.
function convert(price: number, fxRate: number, qty = 1) {
  // Zod still runs cross-field checks after some individual bounds errors.
  if (!Number.isSafeInteger(qty) || !Number.isFinite(price * 1e4) || !Number.isFinite(fxRate * 1e6)) return 0;
  const extended = BigInt(Math.round(price * 1e4)) * BigInt(Math.round(fxRate * 1e6)) * BigInt(qty);
  return Number((extended + 50_000_000n) / 100_000_000n);
}

const sample = {
  sku: 'binder-A5-blue', source: '1688', channel: 'direct', market: 'US', shipping_mode: 'air_freight',
  quote_currency: 'CNY', usd_per_quote_currency: 0.14, settlement_currency: 'USD', usd_per_settlement_currency: 1,
  sale_price: 12, platform_pct: 7, creator_pct: 0, royalty_pct: 5, returns_allowance_pct: 6, ads_pct: 8,
  fulfillment_usd: 2.2, target_margin_pct: 20, us_duty_pct: 15, us_chapter99: true,
  tiers: [
    { sku: 'binder-A5-blue', moq: 50, sellable_units: 48, unit_quote: 29, origin_to_port_usd: 45, first_leg_usd: 100, other_landed_usd: 20 },
    { sku: 'binder-A5-blue', moq: 200, sellable_units: 198, unit_quote: 19, origin_to_port_usd: 50, first_leg_usd: 180, other_landed_usd: 20 },
    { sku: 'binder-A5-blue', moq: 500, sellable_units: 492, unit_quote: 16, origin_to_port_usd: 70, first_leg_usd: 310, other_landed_usd: 28 },
  ],
};
const { us_duty_pct, us_chapter99, ...international } = sample;
const comparison = z.object({
  moq: count, sellable_units: count, purchase_usd: z.number(), estimated_fob_usd: z.number(), landed_usd: z.number(),
  max_purchase_unit_usd: z.number().nullable().describe('Conservative unit ceiling for the target at capped sales, before checking the cash budget.'),
  break_even_units: count.nullable(), break_even_sell_through_pct: z.number().nullable(),
  profit_if_all_sellable_sold_usd: z.number(), profit_at_break_even_usd: z.number().nullable(),
  target_units: count.nullable().describe('Fewest sales earning the target margin. Null if even selling all available units falls short.'),
  verdict: z.enum(['MEETS_TARGET', 'BELOW_TARGET', 'LOSS_EVEN_AT_SELLOUT']),
});

export const wholesale = defineProduct({
  index: 21, slug: 'wholesale-1688-moq-margin-room', shortLabel: '#21 MOQ Margin',
  title: '1688 MOQ, Purchase Ceiling & Break-Even Sell-Through',
  domain: 'Cross-border sourcing', audience: 'Wholesale buyers and marketplace operators', matrixGroup: 'trade-sourcing',
  creditsPerCall: 8, tags: ['1688', 'moq', 'margin', 'tiktok', 'shopee', 'amazon'],
  description: 'Choose a same-SKU order under a landed cash budget and sales cap. Read decision.action, target units and break-even sales after freight, losses, commissions and returns. US quotes use the reverse FOB engine. Supply import costs for other markets.',
  inputSchema, inputExample: sample,
  scenarios: [
    { id: 'B020', title: 'Compare three 1688 tiers', summary: 'Compare cash committed and the quantity needed to recover each order.', payload: sample },
    { id: 'B079', title: 'TikTok Shop creator commission', summary: 'Check the margin left after referral commissions and refund allowance.', payload: { ...sample, channel: 'tiktok_shop', creator_pct: 11, returns_allowance_pct: 9 } },
    { id: 'B080', title: 'Shopee Malaysia settlement', summary: 'Convert MYR receipts and include seller-supplied local import charges.', payload: {
      ...international, channel: 'shopee', market: 'MY', settlement_currency: 'MYR', usd_per_settlement_currency: 0.22,
      sale_price: 52, platform_pct: 12, tiers: [{ ...sample.tiers[1], other_landed_usd: 80 }],
    } },
    { id: 'B096', title: 'AliExpress to Amazon unit spread', summary: 'Recheck single-unit resale after fulfillment, referral fees and cross-border freight.', payload: {
      ...sample, source: 'aliexpress', channel: 'amazon', platform_pct: 15, quote_currency: 'USD', usd_per_quote_currency: 1,
      tiers: [{ sku: sample.sku, moq: 1, sellable_units: 1, unit_quote: 4.2, origin_to_port_usd: 0.25, first_leg_usd: 2.55, other_landed_usd: 0 }],
    } },
  ],
  outputSchema: z.object({
    sku, channel: z.string(), market: z.string(), sale_price_usd: z.number(), cost_basis: z.string(), tiers: z.array(comparison),
    decision: z.object({
      action: z.enum(['SELECT_TIER', 'VERIFY_DEMAND', 'REDUCE_ORDER', 'RENEGOTIATE', 'REWORK_COSTS', 'HOLD_FOR_BUDGET']),
      tier_index: z.number().int().nullable().describe('Zero-based quote. Null when no tier clears the applicable constraints.'),
      planned_sales: z.number().int().nullable(), planned_profit_usd: z.number().nullable(),
      counter_offer: z.object({
        tier_index: z.number().int(), currency: z.enum(['USD', 'CNY']), unit_quote: z.number(),
      }).optional().describe('Smallest proportional cut among affordable quotes. Round down in supplier currency and recheck landed costs before ordering.'),
    }),
    limitation: z.string(),
  }),
  run(input, runtime) {
    const sale = convert(input.sale_price, input.usd_per_settlement_currency);
    const commission = Math.round(100 * (input.platform_pct + input.royalty_pct + input.creator_pct));
    const keep = 10000 - commission - Math.round(100 * (input.ads_pct + input.returns_allowance_pct));
    const net = BigInt(sale * keep - amountCents(input.fulfillment_usd) * 10000);
    const target = net - BigInt(sale * Math.round(100 * input.target_margin_pct));
    const budget = input.landed_budget_usd === undefined ? Infinity : amountCents(input.landed_budget_usd);
    const eligible: { index: number; cost: number; sales: number; profit: bigint }[] = [];
    const bids: { tier_index: number; unit_quote: number; share: number }[] = [];
    const tiers = input.tiers.map((t, index) => {
      const sales = Math.min(input.sales_cap_units ?? t.sellable_units, t.sellable_units);
      const purchase = convert(t.unit_quote, input.usd_per_quote_currency, t.moq);
      const origin = amountCents(t.origin_to_port_usd);
      const fob = purchase + origin;
      const extras = amountCents(t.first_leg_usd) + amountCents(t.other_landed_usd);
      let landed = fob + extras;
      let maxPurchase = Math.floor((Number(target * BigInt(sales) / 10000n) - extras - origin) / t.moq);
      if (input.market === 'US') {
        const quote = { moq: t.moq, quoted_fob_usd: fob / (100 * t.moq), sellable_units: Math.max(1, sales) };
        const forward = runtime.maxFobReverseCalcService.evaluate(MaxFobReverseCalcInputSchema.parse({
          retail_price_usd: usd(sale), target_net_margin_pct: input.target_margin_pct, quantity: t.moq, sellable_units: quote.sellable_units,
          duty_rate_pct: input.us_duty_pct, chapter99_applies: input.us_chapter99, shipping_mode: input.shipping_mode,
          freight_usd: t.first_leg_usd, other_costs_usd: t.other_landed_usd,
          platform_referral_fee_pct: commission / 100, fulfillment_fee_usd: input.fulfillment_usd,
          target_acos_pct: input.ads_pct, returns_allowance_pct: input.returns_allowance_pct, supplier_quotes: [quote],
        })).output.quote_tier_comparisons[0]!;
        landed = amountCents(forward.landed_order_usd!);
        maxPurchase = sales ? amountCents(forward.max_fob_usd) - Math.ceil(origin / t.moq) : 0;
      }
      const order = BigInt(landed) * 10000n;
      const required = net > 0n ? (order + net - 1n) / net : null;
      const sold = BigInt(t.sellable_units);
      const canRecover = required !== null && required <= sold;
      const targetUnits = target * sold >= order ? Number((order + target - 1n) / target) : null;
      if (landed <= budget && targetUnits !== null && sales >= targetUnits) {
        eligible.push({ index, cost: landed, sales, profit: net * BigInt(sales) - order });
      } else if (landed <= budget && maxPurchase > 0) {
        // USD cents / (USD per unit * 1e6) -> ten-thousandths of quote currency.
        const bid = Number(BigInt(maxPurchase) * 100000000n / BigInt(Math.round(input.usd_per_quote_currency * 1e6))) / 10000;
        if (bid > 0 && bid < t.unit_quote && convert(bid, input.usd_per_quote_currency, t.moq) > 0) {
          bids.push({ tier_index: index, unit_quote: bid, share: bid / t.unit_quote });
        }
      }
      const profit = (n: bigint) => Number((net * n - order + (net * n >= order ? 5000n : -5000n)) / 10000n) / 100;
      return {
        moq: t.moq, sellable_units: t.sellable_units, target_units: targetUnits,
        purchase_usd: usd(purchase), estimated_fob_usd: usd(fob), landed_usd: usd(landed),
        max_purchase_unit_usd: maxPurchase > 0 ? usd(maxPurchase) : null,
        break_even_units: canRecover ? Number(required) : null,
        break_even_sell_through_pct: canRecover ? Math.ceil(Number(required) * 10000 / t.moq) / 100 : null,
        profit_at_break_even_usd: canRecover ? profit(required!) : null,
        profit_if_all_sellable_sold_usd: profit(sold),
        verdict: !canRecover ? 'LOSS_EVEN_AT_SELLOUT' : target * sold >= order ? 'MEETS_TARGET' : 'BELOW_TARGET',
      };
    });
    // Without demand evidence, show the least cash exposed, never assume the
    // largest tier will sell. With a cap, maximize exact profit before rounding.
    const planned = input.sales_cap_units !== undefined;
    const best = eligible.sort((a, b) => planned && a.profit !== b.profit
      ? (a.profit > b.profit ? -1 : 1) : a.cost - b.cost || a.index - b.index)[0];
    const affordable = tiers.filter(t => amountCents(t.landed_usd) <= budget);
    const bid = bids.sort((a, b) => b.share - a.share)[0];
    const action = best ? planned ? 'SELECT_TIER' : 'VERIFY_DEMAND'
      : !affordable.length ? 'HOLD_FOR_BUDGET'
      : affordable.some(t => t.target_units !== null) || input.sales_cap_units === 0 ? 'REDUCE_ORDER'
      : bid ? 'RENEGOTIATE' : 'REWORK_COSTS';
    return {
      sku: input.sku, channel: input.channel, market: input.market, sale_price_usd: usd(sale), tiers,
      decision: { action, tier_index: best?.index ?? null, planned_sales: planned && best ? best.sales : null,
        ...(action === 'RENEGOTIATE' && bid && { counter_offer: {
          tier_index: bid.tier_index, currency: input.quote_currency, unit_quote: bid.unit_quote,
        } }),
        planned_profit_usd: planned && best ? usd(Number((best.profit + 5000n) / 10000n)) : null },
      cost_basis: input.market === 'US' ? 'US_FOB_ENGINE_WITH_SUPPLIED_DUTY' : 'SUPPLIED_IMPORT_TOTALS',
      limitation: 'Tier verdicts assume sellout. Sell-through uses ordered units. With a sales cap choose maximum feasible profit, otherwise verify demand for the lowest cash tier. No AD/CVD assessment.',
    };
  },
});
