import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  parseUsdNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.11;
const MAX_PAYLOAD_BYTES = 4096;
const CNY_TO_USD = 1 / 7.25;

const inputSchema = z.strictObject({
  cn_keyword: z.string().trim().min(1).max(120)
    .describe('Chinese Douyin live-commerce and 1688 search phrase (e.g. "磁吸充电宝" or "筋膜枪").'),
  en_keyword: z.string().trim().min(2).max(80)
    .describe('English overseas demand keyword for Google Trends velocity check (e.g. "magnetic power bank").'),
  target_us_retail_usd: z.number().min(2).max(500).default(29.99)
    .describe('Caller target in USD, used only for comparison with independently observed retail prices (default 29.99).'),
  target_country: z.string().trim().toLowerCase().regex(/^[a-z]{2}$/).default('us')
    .describe('Two-letter lowercase ISO country code for Google Trends demand probe (default "us").'),
  tiktok_creator_handle: z.string().trim().min(2).max(60).optional()
    .describe('Optional TikTok Shop creator handle (without @) to benchmark live affiliate conversion capacity.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_ALPHA_ARBITRAGE',
    'EARLY_BREAKOUT_TEST',
    'MARGIN_COMPRESSED',
    'SATURATED_OR_WEAK_DEMAND',
    'LIMITED_EVIDENCE',
  ]),
  cn_keyword: z.string(),
  en_keyword: z.string(),
  summary: z.string(),
  douyin_live: z.object({
    live_products_found: z.number().int(),
    median_live_price_cny: z.number().nullable(),
    median_live_price_usd: z.number().nullable(),
    top_product_id: z.string().nullable(),
    top_product_sold_count: z.number().int().nullable(),
    top_shop_name: z.string().nullable(),
  }),
  factory_and_margin: z.object({
    offers_1688_found: z.number().int(),
    median_1688_fob_usd: z.number().nullable(),
    target_us_retail_usd: z.number(),
    amazon_us_median_usd: z.number().nullable().optional(),
    estimated_gross_multiple: z.number().nullable(),
    estimated_unit_margin_pct: z.number().nullable(),
  }),
  overseas_momentum: z.object({
    google_trends_latest_index: z.number().nullable(),
    google_trends_period_avg: z.number().nullable(),
    trend_acceleration_ratio: z.number().nullable(),
    tiktok_creator_sold_units: z.number().int().nullable(),
    tiktok_creator_avg_views: z.number().int().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function extractRows(payload: unknown): Record<string, unknown>[] {
  const rec = asRecord(payload);
  const raw = asArray(
    rec?.results ?? rec?.organic_results ?? rec?.items ?? rec?.products ?? rec?.data ?? rec?.offers ?? payload,
  );
  return raw.map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => Boolean(item));
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? round2((sorted[mid - 1]! + sorted[mid]!) / 2)
    : round2(sorted[mid]!);
}

export const r31 = defineRecipe({
  id: 'R31',
  slug: 'douyin-live-trend-to-tiktok-shop',
  mcpName: 'scan_douyin_live_to_tiktok_shop',
  shortLabel: 'Douyin→TikTok Arbitrage',
  title: 'Douyin Live Breakout to TikTok Shop Arbitrage Scanner',
  domain: 'Social Commerce & Cross-Border Sourcing',
  audience: 'TikTok Shop sellers, cross-border DTC buyers, and MCN sourcing leads',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 55,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '8–30s live CN-to-US social commerce fusion',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'douyin', 'tiktok-shop', '1688', 'google-trends', 'arbitrage'],
  requiredIngredients: ['douyin_live_product_search', 'alibaba1688_search', 'google_trends_interest', 'amazon_search'],
  optionalIngredients: ['douyin_product_detail', 'tiktok_shop_creator'],
  freeSources: ['CNY-to-USD FX & landed gross-multiple arbitrage engine'],
  description: 'Crosses live Douyin live-stream SKUs and product sales with 1688 wholesale pricing, Google Trends demand acceleration and optional TikTok Shop creator metrics.',
  inputExample: {
    cn_keyword: '磁吸充电宝',
    en_keyword: 'magnetic power bank',
    target_us_retail_usd: 34.99,
    target_country: 'us',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'douyin-live-trend-to-tiktok-shop',
    mcpName: 'scan_douyin_live_to_tiktok_shop',
    useWhen: 'Use when spotting China Douyin live-stream breakout products to launch on TikTok Shop with 1688 costs and US search velocity.',
    minimumInput: 'Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle).',
    valueAndOutput: 'Fuses live Douyin live SKUs, 1688 factory medians, Google Trends slope and creator reach into an arbitrage verdict.',
    scopeBoundary: 'Not for Amazon ASIN FBA fee calculation or Xiaohongshu seeding audits.',
    llmsRoutingTask: 'Spot Douyin live-stream breakout SKUs, 1688 factory costs and US Google Trends demand for TikTok Shop',
    registryTitle: 'Douyin Live to TikTok Shop Arbitrage Scanner | UnitCostLab',
    registryDescription: 'Douyin Live SKUs × 1688 FOB × Google Trends × TikTok Shop arbitrage audit — $0.55/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const cleanHandle = input.tiktok_creator_handle?.replace(/^@/, '').trim();
    const [douyinLiveRes, factoryRes, trendsRes, amazonRes, creatorRes] = await Promise.all([
      scope.callMonid('douyin_live_product_search', { keyword: input.cn_keyword, limit: 3 }, { required: false }),
      scope.callMonid('alibaba1688_search', { keyword: input.cn_keyword, sort: 'popular', limit: 20 }, { required: false }),
      scope.callMonid(
        'google_trends_interest',
        { keywords: [input.en_keyword], country: input.target_country, time_window: 'quarter' },
        { required: false },
      ),
      scope.callMonid(
        'amazon_search',
        { k: input.en_keyword, amazon_domain: 'amazon.com', page: 1 },
        { required: false },
      ),
      cleanHandle
        ? scope.callMonid(
            'tiktok_shop_creator',
            { username: cleanHandle, country: input.target_country.toUpperCase() },
            { required: false },
          )
        : Promise.resolve(null),
    ]);

    if (!douyinLiveRes && !factoryRes && !trendsRes && !amazonRes) {
      throw new RecipeUpstreamError('All live Douyin, 1688, Google Trends and Amazon US feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R31 douyin-live-trend-to-tiktok-shop');

    const douyinRows = extractRows(douyinLiveRes?.value);
    const topProductId = pickString(douyinRows[0] ?? null, ['product_id', 'productId', 'id']);
    const detailRes = topProductId && /^\d{6,24}$/.test(topProductId)
      ? await scope.callMonid('douyin_product_detail', { product_id: topProductId }, { required: false })
      : null;

    const douyinPricesCny = douyinRows
      .map((r) => parseAnyNumber(r.price_cny ?? r.price ?? r.discount_price_cny))
      .filter((n): n is number => n !== null && n > 0);
    const detailRec = asRecord(asRecord(detailRes?.value)?.data) ?? asRecord(detailRes?.value);
    const detailPriceCny = parseAnyNumber(detailRec?.discount_price_cny ?? detailRec?.price_cny);
    if (detailPriceCny && detailPriceCny > 0 && douyinPricesCny.length === 0) {
      douyinPricesCny.push(detailPriceCny);
    }
    const medianDouyinCny = median(douyinPricesCny);
    const medianDouyinUsd = medianDouyinCny !== null ? round2(medianDouyinCny * CNY_TO_USD) : null;
    const topSoldRaw = parseAnyNumber(
      detailRec?.sold_count ??
        detailRec?.sales_count ??
        detailRec?.sales ??
        detailRec?.monthly_sales ??
        douyinRows[0]?.sold_count ??
        douyinRows[0]?.sales_count ??
        douyinRows[0]?.sales ??
        douyinRows[0]?.monthly_sales,
    );
    const topShopName = pickString(detailRec, ['shop_name', 'shopName']) ?? pickString(douyinRows[0] ?? null, ['shop_name', 'shop_id']);

    const factoryRows = extractRows(factoryRes?.value);
    const factoryUsdPrices = factoryRows
      .map((r) => parseAnyNumber(r.price_cny ?? r.price_min ?? r.price ?? r.unit_price))
      .filter((n): n is number => n !== null && n > 0)
      .map((cny) => round2(cny * CNY_TO_USD));
    const medianFobUsd = median(factoryUsdPrices);
    const amzRows = extractRows(amazonRes?.value);
    const terms = input.en_keyword.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const priced = amzRows.flatMap((row) => {
      const usd = parseUsdNumber(row.extracted_price ?? row.price_usd ?? row.price, row.currency ?? asRecord(row.price)?.currency);
      if (usd === null || usd <= 0.5 || usd >= 2000) return [];
      const name = pickString(row, ['title', 'name', 'product_title'])?.toLowerCase();
      const words = new Set(name?.match(/[\p{L}\p{N}]+/gu));
      if (name && (!terms.every((t) => words.has(t)) || /\b(?:replacement|accessory|case only|compatible with)\b/.test(name))) return [];
      return [{ usd, comparable: !!name && terms.length > 0 }];
    });
    const effectiveRetailUsd = median(priced.filter((p) => p.comparable).map((p) => p.usd));
    const amazonUsMedianUsd = effectiveRetailUsd ?? median(priced.map((p) => p.usd));
    const targetConflictsWithMarket =
      effectiveRetailUsd !== null && input.target_us_retail_usd > effectiveRetailUsd * 1.25;
    const landedEstimateUsd = medianFobUsd !== null ? round2(medianFobUsd * 1.45 + 3.2) : null;
    const grossMultiple = effectiveRetailUsd !== null && medianFobUsd && medianFobUsd > 0 ? round2(effectiveRetailUsd / medianFobUsd) : null;
    const estMarginPct = landedEstimateUsd !== null && effectiveRetailUsd !== null && effectiveRetailUsd > 0
      ? round2(((effectiveRetailUsd * 0.82 - landedEstimateUsd) / effectiveRetailUsd) * 100)
      : null;

    const trendRows = extractRows(trendsRes?.value);
    const trendValues: number[] = [];
    for (const row of trendRows) {
      const vals = asRecord(row.values);
      const val = parseAnyNumber(
        (vals ? Object.values(vals)[0] : undefined) ?? row.value ?? row.interest ?? row.score,
      );
      if (val !== null) trendValues.push(val);
    }
    const latestTrend = trendValues.length > 0 ? round2(trendValues[trendValues.length - 1]!) : null;
    const avgTrend = trendValues.length > 0
      ? round2(trendValues.reduce((acc, v) => acc + v, 0) / trendValues.length)
      : null;
    const trendAccel = latestTrend !== null && avgTrend !== null && avgTrend > 0
      ? round2(latestTrend / avgTrend)
      : null;

    const creatorRec = asRecord(asRecord(creatorRes?.value)?.data) ?? asRecord(creatorRes?.value);
    const creatorSold = parseAnyNumber(creatorRec?.units_sold ?? creatorRec?.total_sales ?? creatorRec?.sold_count);
    const creatorAvgViews = parseAnyNumber(creatorRec?.avg_views ?? creatorRec?.average_views);

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'EARLY_BREAKOUT_TEST';
    const availableCount = [douyinLiveRes, factoryRes, trendsRes].filter(Boolean).length;
    if (effectiveRetailUsd === null || medianFobUsd === null || availableCount < 2) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (
      !targetConflictsWithMarket &&
      grossMultiple !== null &&
      grossMultiple >= 4.5 &&
      (estMarginPct ?? 0) >= 35 &&
      (trendAccel ?? 1) >= 1.15 &&
      douyinRows.length > 0
    ) {
      verdict = 'HIGH_ALPHA_ARBITRAGE';
    } else if (grossMultiple !== null && (grossMultiple < 2.8 || (estMarginPct ?? 0) < 20)) {
      verdict = 'MARGIN_COMPRESSED';
    } else if ((trendAccel !== null && trendAccel < 0.8) && douyinRows.length === 0) {
      verdict = 'SATURATED_OR_WEAK_DEMAND';
    }

    const limitations: string[] = [];
    if (effectiveRetailUsd === null) limitations.push('No matching Amazon US spot quote. Untitled prices are search benchmarks only. The target price is a scenario input.');
    if (!douyinLiveRes) limitations.push('Douyin live product search unavailable; domestic live validation omitted.');
    if (!factoryRes) limitations.push('1688 wholesale pricing unavailable; factory FOB margin could not be computed.');
    if (!trendsRes) limitations.push('Google Trends overseas velocity unavailable.');
    if (targetConflictsWithMarket && amazonUsMedianUsd !== null) {
      limitations.push(
        `Target US retail ($${round2(input.target_us_retail_usd)}) conflicts with live comparable US spot median ($${amazonUsMedianUsd}); arbitrage multiple and margin anchored on observed $${amazonUsMedianUsd} spot price.`,
      );
    }
    limitations.push('Unit margin assumes ~18% TikTok Shop referral/affiliate fee and 1.45x + $3.20 freight/duty buffer.');

    const summary = truncateStr(
      `Douyin→TikTok audit ("${input.cn_keyword}" / "${input.en_keyword}"): ${verdict}. Live Douyin SKUs=${douyinRows.length}${medianFobUsd !== null ? `, 1688 median FOB=$${medianFobUsd}` : ''}${grossMultiple !== null ? ` (${grossMultiple}x retail)` : ''}${trendAccel !== null ? `, US Trends ratio=${trendAccel}x` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      cn_keyword: input.cn_keyword,
      en_keyword: input.en_keyword,
      summary,
      douyin_live: {
        live_products_found: douyinRows.length,
        median_live_price_cny: medianDouyinCny,
        median_live_price_usd: medianDouyinUsd,
        top_product_id: topProductId ?? null,
        top_product_sold_count: topSoldRaw !== null ? Math.round(topSoldRaw) : null,
        top_shop_name: topShopName ?? null,
      },
      factory_and_margin: {
        offers_1688_found: factoryRows.length,
        median_1688_fob_usd: medianFobUsd,
        target_us_retail_usd: round2(input.target_us_retail_usd),
        amazon_us_median_usd: amazonUsMedianUsd,
        estimated_gross_multiple: grossMultiple,
        estimated_unit_margin_pct: estMarginPct,
      },
      overseas_momentum: {
        google_trends_latest_index: latestTrend,
        google_trends_period_avg: avgTrend,
        trend_acceleration_ratio: trendAccel,
        tiktok_creator_sold_units: creatorSold !== null ? Math.round(creatorSold) : null,
        tiktok_creator_avg_views: creatorAvgViews !== null ? Math.round(creatorAvgViews) : null,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R31',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
