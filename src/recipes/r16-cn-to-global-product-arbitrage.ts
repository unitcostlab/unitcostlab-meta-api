import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.1;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  cn_keyword: z.string().trim().min(1).max(80)
    .describe('Chinese product or trend keyword (e.g. "磁吸支架" or "便携咖啡机") for Xiaohongshu, Douyin Mall and 1688 search.'),
  en_keyword: z.string().trim().min(2).max(120)
    .describe('English global retail equivalent keyword (e.g. "magnetic phone stand") for Amazon, Walmart and Google Shopping.'),
  fx_cny_per_usd: z.number().min(4).max(12).default(7.2)
    .describe('CNY per USD exchange rate used to convert 1688/Douyin factory prices to USD (default 7.2).'),
  amazon_domain: z.string().trim().min(4).max(40).default('amazon.com')
    .describe('Target Amazon marketplace domain (default "amazon.com").'),
});

const outputSchema = z.object({
  verdict: z.enum(['HIGH_ARBITRAGE_OPPORTUNITY', 'MODERATE_ARBITRAGE', 'CROWDED_OR_THIN_MARGIN', 'LIMITED_EVIDENCE']),
  cn_keyword: z.string(),
  en_keyword: z.string(),
  summary: z.string(),
  china_demand_and_supply: z.object({
    xiaohongshu_notes: z.number().int(),
    xiaohongshu_total_engagement: z.number().int(),
    xiaohongshu_commercial_share_pct: z.number().nullable(),
    douyin_products: z.number().int(),
    douyin_median_cny: z.number().nullable(),
    douyin_total_monthly_sales: z.number().int(),
    factory_1688_offers: z.number().int(),
    factory_1688_median_usd: z.number().nullable(),
    factory_1688_min_moq: z.number().int().nullable(),
  }),
  global_retail_gap: z.object({
    amazon_results: z.number().int(),
    amazon_median_usd: z.number().nullable(),
    amazon_avg_rating: z.number().nullable(),
    walmart_results: z.number().int(),
    walmart_median_usd: z.number().nullable(),
    google_shopping_median_usd: z.number().nullable(),
    retail_to_factory_multiple: z.number().nullable(),
    est_gross_margin_after_35pct_ops_pct: z.number().nullable(),
  }),
  action_notes: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function parsePrice(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const m = value.replaceAll(',', '').match(/\d+(?:\.\d+)?/);
    if (m) {
      const n = Number(m[0]);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

function parsePackCount(rec: Record<string, unknown> | null): number {
  if (!rec) return 1;
  const direct = pickNumber(rec, ['pack_size', 'pack_count', 'unit_count', 'units_per_pack', 'qty_per_pack']);
  if (direct !== null && direct >= 1 && direct <= 500) return Math.round(direct);
  const title = `${typeof rec.title === 'string' ? rec.title : ''} ${typeof rec.name === 'string' ? rec.name : ''} ${typeof rec.subject === 'string' ? rec.subject : ''}`;
  if (!title.trim()) return 1;
  const enPatterns = [
    /\b(\d{1,3})\s*[-]?\s*(?:pack|pk|pcs|pieces?|count|ct|units?|sets?)\b/i,
    /\b(?:pack|set|lot|box|bundle)\s+of\s+(\d{1,3})\b/i,
    /\b(\d{1,3})\s*x\b/i,
  ];
  for (const re of enPatterns) {
    const m = title.match(re);
    if (m?.[1]) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n >= 2 && n <= 500) return n;
    }
  }
  const cnMatch = title.match(/(\d{1,3})\s*(?:个装|件装|支装|只装|片装|包装|条装|双装|颗装|瓶装|卷装|套装|只|件|个|支)(?:$|[\s,，/（）()【】])/);
  if (cnMatch?.[1]) {
    const n = Number(cnMatch[1]);
    if (Number.isInteger(n) && n >= 2 && n <= 500) return n;
  }
  return 1;
}

function extractSpecSignature(rows: unknown[]): { materials: Set<string>; capacitiesMl: number[] } {
  const materials = new Set<string>();
  const capacitiesMl: number[] = [];
  const matRules: Array<[RegExp, string]> = [
    [/stainless\s*steel|304|316|不锈钢/i, 'stainless'],
    [/titanium|钛/i, 'titanium'],
    [/alumini?um|铝/i, 'aluminum'],
    [/plastic|\babs\b|\bpp\b|塑料|acrylic|亚克力/i, 'plastic'],
    [/silicone|硅胶/i, 'silicone'], [/rubber|橡胶/i, 'rubber'],
    [/glass|玻璃/i, 'glass'], [/ceramic|陶瓷/i, 'ceramic'],
    [/wood|木/i, 'wood'], [/bamboo|竹/i, 'bamboo'],
    [/leather|真皮/i, 'leather'], [/pu皮|faux leather/i, 'synthetic'],
  ];
  for (const item of rows.slice(0, 20)) {
    const r = asRecord(item);
    if (!r) continue;
    const text = `${typeof r.title === 'string' ? r.title : ''} ${typeof r.name === 'string' ? r.name : ''} ${typeof r.subject === 'string' ? r.subject : ''} ${typeof r.material === 'string' ? r.material : ''}`;
    for (const [re, label] of matRules) {
      if (re.test(text)) materials.add(label);
    }
    const explicit = pickNumber(r, ['capacity_ml', 'volume_ml']);
    if (explicit !== null && explicit > 0) capacitiesMl.push(explicit);
    const ml = text.match(/(\d{2,5})\s*(?:ml\b|毫升)/i);
    if (ml?.[1]) {
      const v = Number(ml[1]);
      if (Number.isFinite(v) && v >= 10 && v <= 50_000) capacitiesMl.push(v);
    }
    const oz = text.match(/(\d{1,3}(?:\.\d+)?)\s*(?:fl\s*)?oz\b/i);
    if (oz?.[1]) {
      const v = Number(oz[1]) * 29.5735;
      if (Number.isFinite(v) && v >= 10 && v <= 50_000) capacitiesMl.push(v);
    }
  }
  return { materials, capacitiesMl };
}

function extractPricesAndRatings(raw: unknown): { count: number; prices: number[]; ratings: number[]; packNormalizedCount: number; rows: unknown[] } {
  const root = asRecord(raw);
  const rows = asArray(
    root?.organic_results ?? root?.shopping_results ?? root?.products ?? root?.results ?? root?.items ?? root?.data ?? raw,
  );
  const prices: number[] = [];
  const ratings: number[] = [];
  let packNormalizedCount = 0;
  for (const item of rows.slice(0, 30)) {
    const r = asRecord(item);
    if (!r) continue;
    const p = parsePrice(r.price ?? r.extracted_price ?? r.price_usd ?? asRecord(r.price)?.value);
    if (p !== null && p >= 0.5 && p <= 5000) {
      const pack = parsePackCount(r);
      if (pack > 1) packNormalizedCount += 1;
      prices.push(p / pack);
    }
    const rating = pickNumber(r, ['rating', 'stars', 'score']);
    if (rating !== null && rating >= 1 && rating <= 5) ratings.push(rating);
  }
  return { count: rows.length, prices, ratings, packNormalizedCount, rows };
}

export const r16 = defineRecipe({
  id: 'R16',
  slug: 'cn-to-global-product-arbitrage',
  mcpName: 'scan_cn_to_global_product_arbitrage',
  shortLabel: 'CN-to-Global Arbitrage',
  title: 'China Viral Trend to Global Retail Arbitrage Radar',
  domain: 'Cross-Border Product Discovery & Supply Arbitrage',
  audience: 'Cross-border sellers, sourcing directors, TikTok Shop brands, and product-scout agents',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '8–25s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'cross-border', 'xiaohongshu', 'douyin', '1688'],
  requiredIngredients: ['xiaohongshu_search', 'alibaba1688_search', 'amazon_search'],
  optionalIngredients: ['douyin_product_search', 'walmart_search', 'google_shopping'],
  freeSources: ['Deterministic CN-to-US retail-to-factory multiple and supply-gap scoring engine'],
  description: 'Crosses live China social virality (Xiaohongshu, Douyin Mall) and 1688 factory pricing against Amazon, Walmart and Google Shopping supply to spot cross-border arbitrage.',
  inputExample: {
    cn_keyword: '磁吸手机支架',
    en_keyword: 'magnetic phone stand desk',
    fx_cny_per_usd: 7.2,
    amazon_domain: 'amazon.com',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'cn-to-global-product-arbitrage',
    mcpName: 'scan_cn_to_global_product_arbitrage',
    useWhen: 'Use when scouting viral Chinese products on Xiaohongshu, Douyin Mall and 1688 for cross-border retail gaps on Walmart and Google Shopping.',
    minimumInput: 'Requires cn_keyword (Chinese term) and en_keyword (English term).',
    valueAndOutput: 'Fuses Xiaohongshu engagement, Douyin 30-day sales, 1688 wholesale quotes and overseas medians into an arbitrage multiple.',
    scopeBoundary: 'Not for single-listing landed-cost audits or domestic spread checks.',
    studioRouting: 'For single-listing landed costs, use analyze_amazon_asin_profit_compliance; for US retail spread, use retail_channel_arbitrage.',
    llmsRoutingTask: 'Discover cross-border arbitrage gaps between China Xiaohongshu/Douyin/1688 trends and overseas retail supply',
    registryTitle: 'China Viral to Global Retail Arbitrage Radar | UnitCostLab',
    registryDescription: 'Xiaohongshu × Douyin × 1688 vs overseas retail arbitrage multiple — $0.50/call ($0 on errors).',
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

    const [xhsRes, douyinRes, aliRes, amzRes, wmtRes, gshopRes] = await Promise.all([
      scope.callMonid(
        'xiaohongshu_search',
        { keyword: input.cn_keyword, sort: 'most_liked', date_range: 'last_30_days' },
        { required: true },
      ),
      scope.callMonid(
        'douyin_product_search',
        { keyword: input.cn_keyword, page: 1 },
        { required: false },
      ),
      scope.callMonid(
        'alibaba1688_search',
        { keyword: input.cn_keyword, sort: 'popular', limit: 20 },
        { required: true },
      ),
      scope.callMonid(
        'amazon_search',
        { k: input.en_keyword, amazon_domain: input.amazon_domain, page: 1 },
        { required: true },
      ),
      scope.callMonid(
        'walmart_search',
        { query: input.en_keyword, page: 1 },
        { required: false },
      ),
      scope.callMonid(
        'google_shopping',
        { q: input.en_keyword },
        { required: false },
      ),
    ]);
    assertMultiSourceQuorum(scope, 2, 'R16 cn-to-global-product-arbitrage');

    // Xiaohongshu signals
    const xhsRoot = asRecord(xhsRes?.value);
    const xhsRows = asArray(xhsRoot?.data ?? xhsRoot?.notes ?? xhsRoot?.items ?? xhsRes?.value);
    let xhsEngagement = 0;
    let xhsCommercial = 0;
    for (const item of xhsRows.slice(0, 30)) {
      const r = asRecord(item);
      if (!r) continue;
      xhsEngagement += (pickNumber(r, ['like_count', 'likes']) ?? 0)
        + (pickNumber(r, ['collect_count', 'collects']) ?? 0)
        + (pickNumber(r, ['comment_count', 'comments']) ?? 0);
      if (r.is_goods_note === true || r.is_cooperation_note === true) xhsCommercial += 1;
    }
    const xhsCommercialPct = xhsRows.length > 0 ? round2((xhsCommercial / xhsRows.length) * 100) : null;

    // Douyin Mall signals
    const dyRoot = asRecord(douyinRes?.value);
    const dyRows = asArray(dyRoot?.data ?? dyRoot?.products ?? dyRoot?.items ?? douyinRes?.value);
    const dyPricesCny: number[] = [];
    let dyMonthlySales = 0;
    for (const item of dyRows.slice(0, 30)) {
      const r = asRecord(item);
      if (!r) continue;
      const p = parsePrice(r.price_cny ?? r.price);
      if (p !== null) dyPricesCny.push(p);
      const sales = pickNumber(r, ['monthly_sales', 'sales', 'sold_count']);
      if (sales !== null && sales > 0) dyMonthlySales += Math.round(sales);
    }

    // 1688 wholesale signals (unit-normalized when pack count is present)
    const aliRoot = asRecord(aliRes?.value);
    const aliRows = asArray(aliRoot?.data ?? aliRoot?.items ?? aliRoot?.offers ?? aliRes?.value);
    const aliPricesUsd: number[] = [];
    const aliMoqs: number[] = [];
    let aliPackNormalized = 0;
    for (const item of aliRows.slice(0, 20)) {
      const r = asRecord(item);
      if (!r) continue;
      const cny = parsePrice(r.price_min ?? r.price ?? r.price_max);
      if (cny !== null) {
        const pack = parsePackCount(r);
        if (pack > 1) aliPackNormalized += 1;
        aliPricesUsd.push((cny / pack) / input.fx_cny_per_usd);
      }
      const moq = pickNumber(r, ['min_order_quantity', 'moq']);
      if (moq !== null && moq >= 1) aliMoqs.push(Math.round(moq));
    }
    const factoryMedianUsd = median(aliPricesUsd);
    const minMoq = aliMoqs.length > 0 ? Math.min(...aliMoqs) : null;

    // Global retail benchmarks (unit-normalized for multi-packs)
    const amz = extractPricesAndRatings(amzRes?.value);
    const wmt = extractPricesAndRatings(wmtRes?.value);
    const gshop = extractPricesAndRatings(gshopRes?.value);
    const amzMedian = median(amz.prices);
    const wmtMedian = median(wmt.prices);
    const gshopMedian = median(gshop.prices);
    const amzAvgRating = amz.ratings.length > 0
      ? round2(amz.ratings.reduce((a, b) => a + b, 0) / amz.ratings.length) : null;

    // Compare unit-normalized prices within each matched specification. A matching row must
    // never unlock the use of unrelated prices from the same search results.
    const matchRatios: number[] = [];
    const retailRows = [...amz.rows.slice(0, 30), ...wmt.rows.slice(0, 30), ...gshop.rows.slice(0, 30)]
      .map(raw => ({ spec: extractSpecSignature([raw]), price: extractPricesAndRatings([raw]).prices[0] }));
    for (const raw of aliRows.slice(0, 20)) {
      const factory = asRecord(raw);
      if (!factory) continue;
      const cny = parsePrice(factory.price_min ?? factory.price ?? factory.price_max);
      const spec = extractSpecSignature([raw]);
      if (cny === null || spec.materials.size !== 1) continue;
      const unitCost = cny / parsePackCount(factory) / input.fx_cny_per_usd;
      for (const { spec: retail, price } of retailRows) {
        if (!price || retail.materials.size !== 1 || ![...spec.materials].every(m => retail.materials.has(m))) continue;
        const capacity = [...spec.capacitiesMl, ...retail.capacitiesMl];
        if (capacity.length && (!spec.capacitiesMl.length || !retail.capacitiesMl.length ||
          Math.max(...capacity) / Math.min(...capacity) > 1.02)) continue;
        matchRatios.push(price / unitCost);
      }
    }
    const ratio = median(matchRatios);
    const specMismatch = ratio === null;
    const multiple = ratio === null ? null : round2(ratio);
    const estGrossMarginPct = ratio === null ? null : round2((0.65 - 1 / ratio) * 100);

    const actionNotes: string[] = [];
    if (amz.packNormalizedCount + wmt.packNormalizedCount + gshop.packNormalizedCount + aliPackNormalized > 0) {
      actionNotes.push('Multi-pack listings were unit-normalized before computing retail-to-factory spread.');
    }
    if (specMismatch) {
      actionNotes.push(
        'No verified material and capacity match. Check the actual SKU and pack size before quoting.',
      );
    }
    if (!specMismatch && multiple !== null && multiple >= 4) {
      actionNotes.push(`Matched offers have a median ${multiple}x unit retail-to-factory spread.`);
    }
    if (amzAvgRating !== null && amzAvgRating < 4.2) {
      actionNotes.push(`Weak overseas incumbent quality (Amazon avg ${amzAvgRating}/5) signals product-improvement opening.`);
    }
    if (xhsEngagement >= 5000 || dyMonthlySales >= 5000) {
      actionNotes.push(`Validated China consumer demand (${xhsEngagement.toLocaleString('en-US')} XHS engagement, ${dyMonthlySales.toLocaleString('en-US')} Douyin monthly sales).`);
    }
    if (minMoq !== null) {
      actionNotes.push(`Lowest sampled 1688 MOQ is ${minMoq} units — suitable for lean pilot batch.`);
    }

    let verdict: z.output<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if (xhsRows.length > 0 || dyRows.length > 0) {
      if (specMismatch) {
        verdict = 'LIMITED_EVIDENCE';
      } else if ((multiple ?? 0) >= 3.5 && (estGrossMarginPct ?? 0) >= 30 && (xhsEngagement >= 1000 || dyMonthlySales >= 500)) {
        verdict = 'HIGH_ARBITRAGE_OPPORTUNITY';
      } else if ((multiple ?? 0) >= 2.3 && (estGrossMarginPct ?? 0) >= 18) {
        verdict = 'MODERATE_ARBITRAGE';
      } else {
        verdict = 'CROWDED_OR_THIN_MARGIN';
      }
    }

    const limitations: string[] = [];
    if (specMismatch) {
      limitations.push('Comparable material and capacity were not verified across the two markets.');
    }
    limitations.push(
      'Cross-language keyword pairing can compare slightly different specs; verify exact dimensions, certifications (FCC/UL/CPSC) and design patents before ordering.',
      'Estimated gross margin deducts a 35% allowance for freight, tariffs and marketplace fees; run R01 for exact HTSUS/FBA landed cost.',
    );

    const summary = truncateStr(
      `Verdict ${verdict} for "${input.cn_keyword}" -> "${input.en_keyword}": XHS ${xhsRows.length} notes (${xhsEngagement} eng), `
      + `Douyin ${dyMonthlySales} mo-sales, 1688 median $${factoryMedianUsd !== null ? round2(factoryMedianUsd) : 'n/a'} vs Amazon $${amzMedian !== null ? round2(amzMedian) : 'n/a'} `
      + `(${multiple ?? 'n/a'}x multiple, est margin ${estGrossMarginPct ?? 'n/a'}%).`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      cn_keyword: input.cn_keyword,
      en_keyword: input.en_keyword,
      summary,
      china_demand_and_supply: {
        xiaohongshu_notes: xhsRows.length,
        xiaohongshu_total_engagement: Math.round(xhsEngagement),
        xiaohongshu_commercial_share_pct: xhsCommercialPct,
        douyin_products: dyRows.length,
        douyin_median_cny: median(dyPricesCny) !== null ? round2(median(dyPricesCny)!) : null,
        douyin_total_monthly_sales: dyMonthlySales,
        factory_1688_offers: aliRows.length,
        factory_1688_median_usd: factoryMedianUsd !== null ? round2(factoryMedianUsd) : null,
        factory_1688_min_moq: minMoq,
      },
      global_retail_gap: {
        amazon_results: amz.count,
        amazon_median_usd: amzMedian !== null ? round2(amzMedian) : null,
        amazon_avg_rating: amzAvgRating,
        walmart_results: wmt.count,
        walmart_median_usd: wmtMedian !== null ? round2(wmtMedian) : null,
        google_shopping_median_usd: gshopMedian !== null ? round2(gshopMedian) : null,
        retail_to_factory_multiple: multiple,
        est_gross_margin_after_35pct_ops_pct: estGrossMarginPct,
      },
      action_notes: actionNotes.slice(0, 6),
      limitations,
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R16',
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
