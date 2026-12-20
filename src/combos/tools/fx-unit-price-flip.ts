import { z } from 'zod';
import { ComboBadRequestError, ComboUpstreamError, measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const UnitTypeEnum = z.enum(['g', 'kg', 'oz', 'lb', 'ml', 'l', 'fl_oz', 'unit']);

const OfferSchema = z.object({
  offer_id: z.string().min(1).max(80),
  seller: z.string().max(120).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/i, 'ISO-4217 3-letter currency code (e.g. USD, EUR, GBP, JPY, CNY)'),
  headline_price: z.number().positive().max(1_000_000),
  shipping_fee: z.number().min(0).max(100_000).nullable().describe('Explicit shipping fee in same currency; null causes refusal rather than assuming free'),
  pack_count: z.number().positive().max(10_000).default(1).describe('Number of items/packs in bundle'),
  unit_amount_per_item: z.number().positive().max(1_000_000).describe('Net weight, volume, or count per item'),
  unit: UnitTypeEnum,
  is_subscription_promo: z.boolean().default(false).describe('True if price requires Subscribe & Save / membership lock-in'),
});

const InputBaseSchema = z.object({
  target_currency: z.string().regex(/^[A-Z]{3}$/i).default('USD'),
  allow_mixed_subscription_promos: z.boolean().default(false),
  offers: z.array(OfferSchema).min(2).max(12).describe('2-12 competing offers across currencies, pack sizes, and shipping fees'),
});

type UnitFamily = 'mass' | 'volume' | 'count';

function toCanonicalUnit(amount: number, unit: z.infer<typeof UnitTypeEnum>): { family: UnitFamily; canonicalAmount: number; canonicalLabel: string } {
  switch (unit) {
    case 'g':
      return { family: 'mass', canonicalAmount: amount / 100, canonicalLabel: '100g' };
    case 'kg':
      return { family: 'mass', canonicalAmount: amount * 10, canonicalLabel: '100g' };
    case 'oz':
      return { family: 'mass', canonicalAmount: (amount * 28.349523) / 100, canonicalLabel: '100g' };
    case 'lb':
      return { family: 'mass', canonicalAmount: (amount * 453.59237) / 100, canonicalLabel: '100g' };
    case 'ml':
      return { family: 'volume', canonicalAmount: amount / 100, canonicalLabel: '100ml' };
    case 'l':
      return { family: 'volume', canonicalAmount: amount * 10, canonicalLabel: '100ml' };
    case 'fl_oz':
      return { family: 'volume', canonicalAmount: (amount * 29.57353) / 100, canonicalLabel: '100ml' };
    case 'unit':
      return { family: 'count', canonicalAmount: amount, canonicalLabel: 'unit' };
  }
}

export const fxUnitPriceFlipTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'fx-unit-price-flip',
  routePath: '/v1/combos/fx-unit-price-flip',
  mcpName: 'fx_unit_price_flip',
  title: 'Multi-Currency Pack-Size & Shipping True Unit-Price Flip Calculator',
  titleZh: '跨币种装量与运费归一化真实单价反转比价器',
  group: 'commerce-pricing-arb',
  breadth: 'BROAD',
  operator: 'R3_CROSS_GEO_ARB',
  entityKey: 'product_sku',
  creditsPerCall: 3,
  priceUsd: 0.03,
  upstreamCostCapUsd: 0.004,
  latencyTarget: '150-900ms',
  openWorldHint: true,
  description:
    'Normalizes 2–12 multi-currency offers across pack counts, metric/imperial weights or volumes, shipping fees, and live ECB Frankfurter exchange rates into one true landed unit price—explicitly flagging rank flips versus misleading headline prices.',
  cognitiveGap:
    'Headline shelf prices routinely reverse rank once hidden shipping fees, bundle pack counts, oz-vs-gram conversions, and live FX spreads are normalized.',
  sourcesSummary: ['Frankfurter ECB Live FX API ($0)', 'Deterministic Metric/Imperial Unit Normalizer ($0)'],
  tags: ['unit-price', 'fx', 'currency', 'pack-size', 'shipping', 'price-comparison', 'arbitrage'],
  searchKeywords: ['unit price', 'pack size', 'shipping', 'currency', 'fx', 'compare', 'arbitrage', '比价', '单价', '规格', '运费', '汇率', '反转'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    target_currency: 'USD',
    offers: [
      { offer_id: 'us_single', seller: 'US Shop', currency: 'USD', headline_price: 14.99, shipping_fee: 6.99, pack_count: 1, unit_amount_per_item: 12, unit: 'oz', is_subscription_promo: false },
      { offer_id: 'eu_twin_pack', seller: 'EU Roaster', currency: 'EUR', headline_price: 26.5, shipping_fee: 3.5, pack_count: 2, unit_amount_per_item: 500, unit: 'g', is_subscription_promo: false },
    ],
  },
  outputExample: {
    verdict: 'RANK_FLIP_DETECTED',
    best_true_unit_offer_id: 'eu_twin_pack',
    headline_cheapest_offer_id: 'us_single',
  },
  scenarios: [
    {
      taskSlug: 'compare-cross-currency-pack-shipping-unit-price',
      title: 'Normalize USD vs EUR pack size, oz/gram weight & shipping to find the real cheapest offer',
      searchIntentQuery: 'compare cross currency product unit price with pack size and shipping',
      summary: 'Converts live ECB FX, metric/imperial units, and shipping fees to catch misleading headline price winners.',
      payload: {
        target_currency: 'USD',
        offers: [
          { offer_id: 'us_single', seller: 'US Shop', currency: 'USD', headline_price: 14.99, shipping_fee: 6.99, pack_count: 1, unit_amount_per_item: 12, unit: 'oz', is_subscription_promo: false },
          { offer_id: 'eu_twin_pack', seller: 'EU Roaster', currency: 'EUR', headline_price: 26.5, shipping_fee: 3.5, pack_count: 2, unit_amount_per_item: 500, unit: 'g', is_subscription_promo: false },
        ],
      },
    },
  ],
  async execute(input, ctx) {
    const targetCcy = input.target_currency.toUpperCase();

    // Refuse missing shipping rather than silently assuming $0 shipping
    const missingShipping = input.offers.filter((o) => o.shipping_fee === null).map((o) => o.offer_id);
    if (missingShipping.length > 0) {
      throw new ComboBadRequestError(
        'MISSING_SHIPPING_FEE',
        `Shipping fee is null for offer(s) [${missingShipping.join(', ')}]. Provide explicit shipping_fee (use 0 only if verified free shipping).`,
      );
    }

    // Refuse mixing Subscribe & Save promo pricing with one-time purchases unless explicitly opted in
    const hasSub = input.offers.some((o) => o.is_subscription_promo);
    const hasOneTime = input.offers.some((o) => !o.is_subscription_promo);
    if (hasSub && hasOneTime && !input.allow_mixed_subscription_promos) {
      throw new ComboBadRequestError(
        'MIXED_SUBSCRIPTION_AND_ONETIME_OFFERS',
        'Refused to mix subscription-promo offers with one-time purchase offers. Set allow_mixed_subscription_promos=true or separate them.',
      );
    }

    // Ensure all offers share a convertible measurement family (mass / volume / count)
    const convertedUnits = input.offers.map((o) => toCanonicalUnit(o.unit_amount_per_item * o.pack_count, o.unit));
    const families = new Set(convertedUnits.map((u) => u.family));
    if (families.size > 1) {
      throw new ComboBadRequestError(
        'INCOMPATIBLE_UNIT_FAMILIES',
        `Cannot directly compare incompatible unit families: ${Array.from(families).join(', ')}.`,
      );
    }
    const canonicalLabel = convertedUnits[0]!.canonicalLabel;

    // Fetch live ECB FX rates if any offer uses a different currency than target_currency
    const otherCcys = Array.from(
      new Set(input.offers.map((o) => o.currency.toUpperCase()).filter((c) => c !== targetCcy)),
    ).sort();

    let fxDate: string | null = null;
    const rateToTarget = new Map<string, number>([[targetCcy, 1]]);

    if (otherCcys.length > 0) {
      const symbols = otherCcys.join(',');
      const fxRes = await ctx.fetchJson(
        `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(targetCcy)}&symbols=${encodeURIComponent(symbols)}`,
        {
          cacheKey: `combo:fx:${targetCcy}:${symbols}`,
          cacheTtlMs: 6 * 60 * 60 * 1000,
        },
      );
      if (!fxRes.ok) {
        throw new ComboUpstreamError(
          'FRANKFURTER_FX_UNAVAILABLE',
          `Live ECB FX lookup failed for ${targetCcy} -> [${symbols}] (${fxRes.error ?? fxRes.status}). Zero charge applied.`,
        );
      }
      const fxData = fxRes.data as { date?: string; rates?: Record<string, number> };
      fxDate = fxData.date ?? null;
      for (const c of otherCcys) {
        const targetPerUnit = fxData.rates?.[c];
        if (typeof targetPerUnit !== 'number' || targetPerUnit <= 0) {
          throw new ComboBadRequestError('UNSUPPORTED_FX_CURRENCY', `ECB Frankfurter does not publish FX rate for "${c}".`);
        }
        // base=targetCcy => 1 targetCcy = targetPerUnit c => 1 c = 1 / targetPerUnit targetCcy
        rateToTarget.set(c, 1 / targetPerUnit);
      }
    }

    const evaluated = input.offers.map((o, idx) => {
      const ccy = o.currency.toUpperCase();
      const fxFactor = rateToTarget.get(ccy)!;
      const unitInfo = convertedUnits[idx]!;
      const headlineTarget = o.headline_price * fxFactor;
      const shippingTarget = (o.shipping_fee ?? 0) * fxFactor;
      const landedTotalTarget = headlineTarget + shippingTarget;
      const trueUnitPrice = landedTotalTarget / unitInfo.canonicalAmount;

      return {
        offer_id: o.offer_id,
        seller: o.seller ?? null,
        original_currency: ccy,
        fx_rate_to_target: roundNum(fxFactor, 6),
        headline_price_target: roundNum(headlineTarget, 2),
        shipping_fee_target: roundNum(shippingTarget, 2),
        landed_total_target: roundNum(landedTotalTarget, 2),
        total_canonical_units: roundNum(unitInfo.canonicalAmount, 3),
        canonical_unit_label: canonicalLabel,
        true_unit_price_target: roundNum(trueUnitPrice, 4),
        is_subscription_promo: o.is_subscription_promo,
      };
    });

    const byHeadline = [...evaluated].sort((a, b) => a.headline_price_target - b.headline_price_target);
    const byTrueUnit = [...evaluated].sort((a, b) => a.true_unit_price_target - b.true_unit_price_target);

    const headlineWinner = byHeadline[0]!;
    const trueWinner = byTrueUnit[0]!;
    const rankFlipped = headlineWinner.offer_id !== trueWinner.offer_id;
    const secondTrue = byTrueUnit[1]!;
    const savingsVsRunnerUpPct =
      secondTrue.true_unit_price_target > 0
        ? roundNum(((secondTrue.true_unit_price_target - trueWinner.true_unit_price_target) / secondTrue.true_unit_price_target) * 100, 1)
        : 0;
    const savingsVsHeadlineWinnerPct =
      headlineWinner.true_unit_price_target > 0
        ? roundNum(
            ((headlineWinner.true_unit_price_target - trueWinner.true_unit_price_target) / headlineWinner.true_unit_price_target) * 100,
            1,
          )
        : 0;

    const output = {
      verdict: rankFlipped ? 'RANK_FLIP_DETECTED' : 'HEADLINE_WINNER_CONFIRMED',
      rank_flipped: rankFlipped,
      target_currency: targetCcy,
      canonical_unit: canonicalLabel,
      fx_date: fxDate,
      headline_cheapest_offer_id: headlineWinner.offer_id,
      best_true_unit_offer_id: trueWinner.offer_id,
      savings_vs_headline_winner_pct: savingsVsHeadlineWinnerPct,
      savings_vs_runner_up_pct: savingsVsRunnerUpPct,
      ranked_by_true_unit_price: byTrueUnit,
      refusal_boundary:
        'Excludes import VAT/duties and payment card FX surcharges unless included in shipping_fee. Refuses missing shipping or mixed subscription/one-time offers.',
      meta: {
        operator: 'R3_CROSS_GEO_ARB',
        upstream_cost_usd: 0,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: measureJsonBytes(output),
    };
  },
};
