import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { daysBetweenIsoDates } from '../../core/temporal-rules.js';
import { ComboBadRequestError, ComboUpstreamError, measureJsonBytes, quantileSorted, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const SaleIdentity = {
  item_id: z.string().trim().min(1).max(100).optional(),
  sold_at: z.string().datetime({ offset: true }).optional(),
};
const CompListingSchema = z.object({
  ...SaleIdentity,
  title: z.string().min(2).max(240),
  price_usd: z.number().positive().max(500_000),
  shipping_usd: z.number().min(0).max(5000).default(0),
});

// AnyAPI's completed-sales envelope: https://getanyapi.com/docs/api-reference/ebay/accepted-offers
// Use recorded source identity only. Never send or retry an upstream paid request.
const compsSource = z.object({ id: z.literal('compsapi') }).optional();
const receiptStatus = z.object({
  error: z.null().optional(), output: z.object({ source: compsSource, error: z.null().optional() }),
});
// Check extra provider metadata before Zod strips it from the public payload.
// A route in the request cannot override an error or a different actual source.
const AcceptedOffersSchema = z.preprocess((raw, ctx) => {
  const checked = receiptStatus.safeParse(raw);
  if (!checked.success) {
    ctx.addIssue({ code: 'custom', message: 'Check the completed compsapi receipt and source.', fatal: true });
    return z.NEVER;
  }
  return raw;
}, z.object({
  source: compsSource,
  route: z.literal('compsapi').optional(),
  as_of: z.string().date(),
  output: z.object({
    found: z.literal(true).optional(),
    data: z.object({ items: boundedArray(z.object({
      itemId: z.string().trim().min(1).max(100),
      title: CompListingSchema.shape.title,
      soldPrice: CompListingSchema.shape.price_usd.optional(),
      soldCurrency: z.string().length(3).optional(),
      soldUtc: z.number().int().positive().max(1e11).optional(),
      shippingCost: z.string().max(32).optional(),
      unitsSold: z.number().int().positive().optional(),
    }), 240) }),
  }),
}).refine(row => !!row.route || !!row.source, 'A recorded compsapi source is required'));

function parseAcceptedOffers(snapshot: z.infer<typeof AcceptedOffersSchema>) {
  return snapshot.output.data.items.flatMap(row => {
    if (row.soldCurrency !== 'USD' || !row.soldPrice || !row.soldUtc || row.unitsSold !== 1) return [];
    const sold_at = new Date(row.soldUtc * 1000).toISOString();
    const age = daysBetweenIsoDates(sold_at.slice(0, 10), snapshot.as_of);
    if (age < 0 || age > 30) return [];
    // compsapi represents free shipping as "$0". A missing amount leaves the
    // transaction total unknown and cannot support a dealer offer.
    const shipping = row.shippingCost?.trim();
    if (!shipping || !/^\$?\d{1,4}(?:\.\d{1,2})?$/.test(shipping)) return [];
    return [{ title: row.title, item_id: row.itemId, sold_at, price_usd: row.soldPrice,
      shipping_usd: Number(shipping.replace('$', '')) }];
  });
}

const GradingScenarioSchema = z.object({
  raw_card_cost_usd: z.number().positive().max(100_000),
  grading_and_shipping_fee_usd: z.number().min(0).max(5000).default(28),
  selling_fee_pct: z.number().min(0).max(40).optional(),
  psa9_expected_sale_usd: z.number().positive().max(500_000),
});

export const CardBidInput = z.object({
  tcgdex_card_id: z
    .string()
    .regex(/^[a-z0-9._-]{3,40}$/i, 'TCGdex card ID e.g. "swsh7-215" or "base1-4"')
    .describe('Canonical TCGdex English card ID (e.g. "swsh7-215" for Umbreon VMAX 215/203)'),
  target_grade: z.enum(['PSA 10', 'PSA 9']).default('PSA 10'),
  language: z.enum(['EN', 'JP']).default('EN'),
  sold_comps: boundedArray(CompListingSchema, 100).optional().describe('Realized transactions in USD'),
  accepted_offers: AcceptedOffersSchema.optional(),
  selling_fee_pct: z.number().min(0).max(40).optional().describe('Defaults to grading fee rate or 13.25%'),
  shipping_cost_usd: z.number().min(0).max(5000).default(0).describe('Seller fulfillment expense per resale'),
  return_loss_pct: z.number().min(0).max(60).default(0).describe('Expected return loss as percent of gross'),
  ask_comps: boundedArray(CompListingSchema, 100).optional().describe('Active fixed-price asking listings in USD'),
  safety_haircut_pct: z.number().min(0).max(40).default(12).describe('Dealer safety margin haircut applied to max bid ceiling (%)'),
  grading_scenario: GradingScenarioSchema.optional().describe('Optional raw-to-PSA10 break-even gem-rate calculation'),
});

const InputBaseSchema = CardBidInput;

const EXCLUDE_NOISE_RE = /\b(repack|mystery|lot|bundle|sequential|replica|copy|reprint|proxy|custom|metal card|display case|acrylic|empty box|slab guard|cgc|bgs|beckett|sgc|tag|ace\s*10|damage|damaged|heavy play|graded guard)\b/i;
const JAPANESE_NOISE_RE = /\b(japanese|jpn|jp|s-chinese|chinese|korean|kor|thai|indonesian)\b|日版|简体|繁体/i;

function filterComps(
  items: ReadonlyArray<z.infer<typeof CompListingSchema>>,
  params: { cardName: string; localId: string; targetGrade: 'PSA 10' | 'PSA 9'; language: 'EN' | 'JP' },
): { kept: number[]; rejectedCount: number; rejectionReasons: Record<string, number> } {
  const kept: number[] = [];
  const reasons: Record<string, number> = {};
  const bump = (r: string) => {
    reasons[r] = (reasons[r] ?? 0) + 1;
  };

  const nameTokens = params.cardName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t.length >= 3);
  const gradeRe = params.targetGrade === 'PSA 10' ? /\bpsa\s*10\b/i : /\bpsa\s*9\b/i;
  const wrongGradeRe = /\bpsa\s*\d+\.\d/i;
  const localIdNorm = params.localId.replace(/^0+/, '');

  // Inspect the full transaction group before using any price. One copy with
  // a different amount or identity invalidates the group in either order.
  const saleKey = (item: typeof items[number]) => item.item_id &&
    JSON.stringify([item.item_id, item.sold_at && new Date(item.sold_at).toISOString().slice(0, 10)]);
  const first = new Map<string, typeof items[number]>();
  const disputed = new Set<string>();
  for (const item of items) {
    const id = saleKey(item);
    if (!id) continue;
    const prior = first.get(id);
    if (!prior) first.set(id, item);
    else if (prior.price_usd !== item.price_usd || prior.shipping_usd !== item.shipping_usd ||
      prior.title.trim().toLowerCase() !== item.title.trim().toLowerCase()) disputed.add(id);
  }
  for (const item of items) {
    const id = saleKey(item);
    if (id) {
      if (disputed.has(id)) { bump('conflicting_sale'); continue; }
      if (!first.delete(id)) { bump('duplicate_sale'); continue; }
    }
    const t = item.title;
    const tl = t.toLowerCase();
    if (EXCLUDE_NOISE_RE.test(t)) {
      bump('non_single_or_other_grader');
      continue;
    }
    if ((params.language === 'EN' && JAPANESE_NOISE_RE.test(t)) ||
        (params.language === 'JP' && !/\b(japanese|jpn|jp)\b|日版/i.test(t))) {
      bump('wrong_language_jp_or_asia');
      continue;
    }
    if (!gradeRe.test(t) || wrongGradeRe.test(t) || t.match(/\bpsa\s*\d+/gi)?.length !== 1) {
      bump('grade_mismatch');
      continue;
    }
    if (nameTokens.length > 0 && !nameTokens.every((tok) => tl.includes(tok))) {
      bump('card_name_mismatch');
      continue;
    }
    const cardLabel = tl.replace(/\bpsa\s*\d+/g, ' ').replace(/\/\s*\d+/g, ' ');
    if (localIdNorm && !cardLabel.split(/[^a-z0-9]+/).some(token => token.replace(/^0+/, '') === localIdNorm.toLowerCase())) {
      bump('card_number_missing');
      continue;
    }
    kept.push(roundNum(item.price_usd + item.shipping_usd, 2));
  }

  kept.sort((a, b) => a - b);
  return { kept, rejectedCount: items.length - kept.length, rejectionReasons: reasons };
}

export const cardBidGradingCalcTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'card-bid-grading-calc',
  routePath: '/v1/combos/card-bid-grading-calc',
  mcpName: 'card_bid_grading_calc',
  title: 'Graded Trading Card Max Bid Ceiling & PSA 10 Grading Break-Even',
  titleZh: '评级卡牌双币收购上限与 PSA 10 送评回本率精算',
  group: 'commerce-pricing-arb',
  breadth: 'VERTICAL',
  operator: 'R2_SOLD_VS_ASK',
  entityKey: 'collectible_card',
  creditsPerCall: 8,
  priceUsd: 0.08,
  upstreamCostCapUsd: 0,
  latencyTarget: '500-2000ms',
  openWorldHint: true,
  description:
    'Fetches canonical card metadata from TCGdex + live ECB USD/CNY exchange rate from Frankfurter, strictly filters sold & asking comps by language/number/grade (rejecting repacks, BGS/CGC, and JP reprints), and outputs USD/CNY max bid ceilings plus PSA 10 break-even gem-rate hurdle.',
  cognitiveGap:
    'Public Buy-It-Now asking medians regularly run 30–130% above actual realized transactions, and raw searches mix Japanese editions, repacks, and CGC slabs.',
  sourcesSummary: [
    'TCGdex Official Card API ($0)',
    'Frankfurter ECB FX API ($0)',
    'Caller-provided realized transactions and asks ($0)',
  ],
  tags: ['pokemon', 'tcg', 'psa-10', 'graded-cards', 'arbitrage', 'grading-roi'],
  searchKeywords: ['pokemon', 'tcg', 'psa 10', 'graded card', 'bid', 'ebay sold', 'grading', '卡牌', '收卡', '评级卡', '收购上限', '送评'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    tcgdex_card_id: 'swsh7-215',
    target_grade: 'PSA 10',
    language: 'EN',
    sold_comps: [
      { title: 'Umbreon VMAX 215/203 Evolving Skies PSA 10', price_usd: 1180, shipping_usd: 15 },
      { title: 'Pokemon Umbreon VMAX 215 PSA 10 Gem Mint', price_usd: 1210, shipping_usd: 0 },
      { title: 'Umbreon VMAX Alt Art 215/203 PSA 10', price_usd: 1250, shipping_usd: 10 },
      { title: 'Umbreon VMAX 215/203 PSA 10 English', price_usd: 1150, shipping_usd: 15 },
      { title: 'Umbreon VMAX 215/203 PSA 10', price_usd: 1290, shipping_usd: 0 },
      { title: 'Umbreon VMAX 215 Japanese PSA 10', price_usd: 2100, shipping_usd: 0 },
    ],
    ask_comps: [
      { title: 'Umbreon VMAX 215/203 PSA 10 Mint', price_usd: 1380, shipping_usd: 10 },
      { title: 'Umbreon VMAX 215/203 PSA 10', price_usd: 1450, shipping_usd: 0 },
      { title: 'Umbreon VMAX 215/203 PSA 10', price_usd: 1599, shipping_usd: 0 },
    ],
    grading_scenario: {
      raw_card_cost_usd: 820,
      grading_and_shipping_fee_usd: 75,
      selling_fee_pct: 13.25,
      psa9_expected_sale_usd: 890,
    },
  },
  outputExample: {
    verdict: 'BID_CEILING_COMPUTED',
    max_bid_ceiling_usd: 912.26,
    ask_vs_sold_premium_pct: 19.8,
  },
  scenarios: [
    {
      taskSlug: 'calculate-psa10-card-bid-ceiling-and-grading-breakeven',
      title: 'Compute PSA 10 card max buy offer (USD & CNY) and raw-card grading break-even rate',
      searchIntentQuery: 'calculate PSA 10 trading card max bid ceiling and grading break even',
      summary: 'Combines live TCGdex card identity + ECB USD/CNY FX with strict sold-vs-ask comp filtering.',
      payload: {
        tcgdex_card_id: 'swsh7-215',
        target_grade: 'PSA 10',
        language: 'EN',
        sold_comps: [
          { title: 'Umbreon VMAX 215/203 Evolving Skies PSA 10', price_usd: 1180, shipping_usd: 15 },
          { title: 'Pokemon Umbreon VMAX 215 PSA 10 Gem Mint', price_usd: 1210, shipping_usd: 0 },
          { title: 'Umbreon VMAX Alt Art 215/203 PSA 10', price_usd: 1250, shipping_usd: 10 },
          { title: 'Umbreon VMAX 215/203 PSA 10 English', price_usd: 1150, shipping_usd: 15 },
          { title: 'Umbreon VMAX 215/203 PSA 10', price_usd: 1290, shipping_usd: 0 },
        ],
        ask_comps: [
          { title: 'Umbreon VMAX 215/203 PSA 10 Mint', price_usd: 1380, shipping_usd: 10 },
          { title: 'Umbreon VMAX 215/203 PSA 10', price_usd: 1450, shipping_usd: 0 },
          { title: 'Umbreon VMAX 215/203 PSA 10', price_usd: 1599, shipping_usd: 0 },
        ],
      },
    },
  ],
  async execute(input, ctx) {
    if (!input.ask_comps || (!input.sold_comps && !input.accepted_offers) || (input.sold_comps && input.accepted_offers)) {
      throw new ComboBadRequestError('COMPS_REQUIRED', 'Provide asks and one sold snapshot. Unpinned paid lookups are disabled.');
    }
    if (input.target_grade !== 'PSA 10' && input.grading_scenario) {
      throw new ComboBadRequestError('WRONG_GRADE', 'A PSA 10 hurdle requires PSA 10 comps.');
    }
    const guard = ctx.createCostGuard(this.upstreamCostCapUsd, this.priceUsd);

    const [cardRes, fxRes] = await Promise.all([
      ctx.fetchJson(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(input.tcgdex_card_id)}`, {
        cacheKey: `combo:tcgdex:${input.tcgdex_card_id.toLowerCase()}`,
        cacheTtlMs: 24 * 60 * 60 * 1000,
      }),
      ctx.fetchJson('https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY,EUR,JPY', {
        cacheKey: 'combo:fx:usd:cny_eur_jpy',
        cacheTtlMs: 6 * 60 * 60 * 1000,
      }),
    ]);

    if (!cardRes.ok) {
      throw new ComboUpstreamError(
        'TCGDEX_CARD_LOOKUP_FAILED',
        `TCGdex lookup failed for "${input.tcgdex_card_id}" (${cardRes.error ?? cardRes.status}). Zero charge applied.`,
      );
    }
    if (!fxRes.ok) {
      throw new ComboUpstreamError('FRANKFURTER_FX_UNAVAILABLE', `Frankfurter FX failed (${fxRes.error}). Zero charge applied.`);
    }

    const card = cardRes.data as { id?: string; localId?: string; name?: string; set?: { id?: string; name?: string }; rarity?: string };
    const cardName = String(card.name ?? '').trim();
    const localId = String(card.localId ?? '').trim();
    if (!cardName || !localId || (card.id && card.id !== input.tcgdex_card_id)) {
      throw new ComboUpstreamError('TCGDEX_CARD_INVALID', `TCGdex returned incomplete or conflicting metadata for "${input.tcgdex_card_id}".`);
    }

    const fxData = fxRes.data as { date?: string; rates?: Record<string, number> };
    const usdCny = fxData.rates?.CNY;
    if (typeof usdCny !== 'number' || !Number.isFinite(usdCny) || usdCny <= 0) {
      throw new ComboUpstreamError('FX_CNY_RATE_MISSING', 'Frankfurter response did not contain a valid USD/CNY rate.');
    }

    const output = {
      ...calculateCardBid(input, cardName, localId, usdCny),
      card: {
        tcgdex_id: card.id ?? input.tcgdex_card_id,
        name: cardName,
        local_id: localId,
        set_name: card.set?.name ?? null,
        rarity: card.rarity ?? null,
        target_grade: input.target_grade,
        language: input.language,
      },
      fx_ecb: {
        date: fxData.date ?? null,
        usd_to_cny: usdCny,
      },
      meta: {
        operator: 'R2_SOLD_VS_ASK',
        upstream_cost_usd: guard.totalSpentUsd,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: guard.totalSpentUsd,
      responseBytes: measureJsonBytes(output),
    };
  },
};

export function calculateCardBid(input: z.infer<typeof CardBidInput>, cardName: string, localId: string, usdCny: number) {
  const soldRaw = input.sold_comps ?? (input.accepted_offers ? parseAcceptedOffers(input.accepted_offers) : []);
  const params = { cardName, localId, targetGrade: input.target_grade, language: input.language };
  const soldClean = filterComps(soldRaw, params);
  const askClean = filterComps(input.ask_comps ?? [], params);
  const excluded = (input.accepted_offers?.output.data.items.length ?? soldRaw.length) - soldRaw.length;
  if (excluded > 0) {
    soldClean.rejectedCount += excluded;
    soldClean.rejectionReasons.invalid_or_stale_sale = excluded;
  }

  const sampleSufficient = soldClean.kept.length >= 5 && askClean.kept.length >= 3;
  const soldQ25 = sampleSufficient ? roundNum(quantileSorted(soldClean.kept, 0.25), 2) : null;
  const soldMedian = sampleSufficient ? roundNum(quantileSorted(soldClean.kept, 0.5), 2) : null;
  const askMin = sampleSufficient ? askClean.kept[0]! : null;
  const askMedian = sampleSufficient ? roundNum(quantileSorted(askClean.kept, 0.5), 2) : null;

  const anchorUsd = soldQ25 !== null && askMin !== null ? Math.min(soldQ25, askMin) : null;
  const fee = input.selling_fee_pct ?? input.grading_scenario?.selling_fee_pct ?? 13.25;
  const net = (gross: number, rate: number) =>
    gross * (1 - (rate + input.return_loss_pct) / 100) - input.shipping_cost_usd;
  const netAnchor = anchorUsd === null ? null : net(anchorUsd, fee);
  const maxBidUsd = netAnchor === null ? null : roundNum(Math.max(0, netAnchor) * (1 - input.safety_haircut_pct / 100), 2);
  const maxBidCny = maxBidUsd !== null ? roundNum(maxBidUsd * usdCny, 2) : null;
  const askVsSoldPremiumPct =
    askMedian !== null && soldMedian !== null && soldMedian > 0
      ? roundNum(((askMedian - soldMedian) / soldMedian) * 100, 1)
      : null;

  let gradingBreakEven: Record<string, unknown> | null = null;
  if (input.grading_scenario && input.target_grade === 'PSA 10' && soldMedian !== null) {
    const gs = input.grading_scenario;
    const totalCost = gs.raw_card_cost_usd + gs.grading_and_shipping_fee_usd;
    const netPsa10 = net(soldMedian, gs.selling_fee_pct ?? fee);
    const netPsa9 = net(gs.psa9_expected_sale_usd, gs.selling_fee_pct ?? fee);
    const denom = netPsa10 - netPsa9;
    if (denom <= 0) {
      gradingBreakEven = {
        verdict: 'PSA10_PREMIUM_NEGATIVE_DO_NOT_GRADE',
        required_psa10_gem_rate_pct: null,
      };
    } else {
      const reqRate = (totalCost - netPsa9) / denom;
      gradingBreakEven = {
        verdict:
          reqRate <= 0
            ? 'PROFITABLE_EVEN_AT_PSA9'
            : reqRate > 1
              ? 'UNPROFITABLE_EVEN_AT_100PCT_PSA10'
              : reqRate <= 0.55
                ? 'FEASIBLE_GEM_RATE_HURDLE'
                : 'HIGH_GEM_RATE_RISK_OVER_55PCT',
        total_all_in_cost_usd: roundNum(totalCost, 2),
        net_proceeds_psa10_usd: roundNum(netPsa10, 2),
        net_proceeds_psa9_usd: roundNum(netPsa9, 2),
        required_psa10_gem_rate_pct: reqRate > 1 ? null : roundNum(Math.max(0, reqRate) * 100, 1),
        raw_unclamped_rate_pct: roundNum(reqRate * 100, 1),
      };
    }
  }

  return {
    verdict: !sampleSufficient ? 'REFUSE_THIN_CLEAN_COMPS' : maxBidUsd === 0 ? 'NO_POSITIVE_BID' : 'BID_CEILING_COMPUTED',
    comps_audit: {
      sold_kept: soldClean.kept.length,
      sold_rejected: soldClean.rejectedCount,
      sold_rejection_reasons: soldClean.rejectionReasons,
      ask_kept: askClean.kept.length,
      ask_rejected: askClean.rejectedCount,
      ask_rejection_reasons: askClean.rejectionReasons,
    },
    pricing: {
      sold_q25_usd: soldQ25,
      sold_median_usd: soldMedian,
      ask_min_usd: askMin,
      ask_median_usd: askMedian,
      ask_vs_sold_premium_pct: askVsSoldPremiumPct,
      safety_haircut_pct: input.safety_haircut_pct,
      selling_fee_pct: fee,
      shipping_cost_usd: input.shipping_cost_usd,
      return_loss_pct: input.return_loss_pct,
      net_anchor_usd: netAnchor === null ? null : roundNum(netAnchor, 2),
      max_bid_ceiling_usd: maxBidUsd,
      max_bid_ceiling_cny: maxBidCny,
    },
    grading_breakeven_scenario: gradingBreakEven,
    refusal_boundary:
      'Refuses bid ceiling unless >= 5 clean sold comps and >= 3 clean asking comps survive strict language/grade/number filtering. Grading break-even is scenario math only, never a physical grade prediction.',
  };
}
