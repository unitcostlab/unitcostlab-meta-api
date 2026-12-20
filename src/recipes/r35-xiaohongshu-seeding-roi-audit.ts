import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.09;
const MAX_PAYLOAD_BYTES = 4096;
const AD_SEEDING_RE = /(合作品牌|广告|推广|种草官|恰饭|PR|品牌合作|报备|赞助|送测)/i;
const NEGATIVE_REVIEW_RE = /(智商税|踩雷|假货|退货|差评|没效果|过敏|破损|货不对板|不值|退款)/i;

const inputSchema = z.strictObject({
  keyword: z.string().trim().min(1).max(120)
    .describe('Chinese brand or product search term across Xiaohongshu notes, store SKUs and Taobao (e.g. "防晒霜" or "珀莱雅早C晚A").'),
  product_id: z.string().trim().regex(/^[a-f0-9]{24}$/i).optional()
    .describe('Optional 24-character Xiaohongshu store product ID to audit detail and buyer reviews directly.'),
  tmall_only: z.boolean().default(false)
    .describe('Set true to restrict Taobao price-band comparison to official Tmall flagship listings (up to 10 results).'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'ORGANIC_HIGH_CONVERSION',
    'PAID_SEEDING_HEAVY_VERIFY_ROI',
    'PRICE_PREMIUM_VULNERABLE',
    'NEGATIVE_REVIEW_BACKLASH',
    'LIMITED_EVIDENCE',
  ]),
  keyword: z.string(),
  summary: z.string(),
  seeding_authenticity: z.object({
    notes_sampled: z.number().int(),
    suspected_sponsored_notes: z.number().int(),
    sponsored_note_ratio_pct: z.number(),
    median_note_likes: z.number().int().nullable(),
    off_platform_results_found: z.number().int().optional(),
    off_platform_backlash_hits: z.number().int().optional(),
  }),
  xhs_store_and_reviews: z.object({
    store_skus_found: z.number().int(),
    inspected_product_id: z.string().nullable(),
    xhs_median_price_cny: z.number().nullable(),
    inspected_sold_count: z.number().int().nullable(),
    attributed_organic_conversion_pct: z.number().nullable(),
    reviews_sampled: z.number().int(),
    avg_review_rating: z.number().nullable(),
    negative_review_ratio_pct: z.number(),
  }),
  taobao_benchmark: z.object({
    taobao_listings_found: z.number().int(),
    taobao_median_price_cny: z.number().nullable(),
    xhs_vs_taobao_premium_pct: z.number().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function rowsOf(payload: unknown): Record<string, unknown>[] {
  const rec = asRecord(payload);
  return asArray(rec?.results ?? rec?.items ?? rec?.notes ?? rec?.products ?? rec?.reviews ?? rec?.data ?? payload)
    .map((r) => asRecord(r))
    .filter((r): r is Record<string, unknown> => Boolean(r));
}

function medianVal(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? round2((s[m - 1]! + s[m]!) / 2) : round2(s[m]!);
}

export const r35 = defineRecipe({
  id: 'R35',
  slug: 'xiaohongshu-seeding-roi-audit',
  mcpName: 'audit_xiaohongshu_seeding_roi',
  shortLabel: 'Xiaohongshu Seeding ROI',
  title: 'Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit',
  domain: 'China Consumer & Social Commerce Intel',
  audience: 'China consumer brands, Xiaohongshu growth agencies, and retail investors',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 45,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '8–22s live Xiaohongshu × Taobao audit',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'xiaohongshu', 'taobao', 'tmall', 'seeding', 'china-consumer'],
  requiredIngredients: ['xiaohongshu_search', 'xiaohongshu_product_search', 'taobao_search', 'google_search'],
  optionalIngredients: ['xiaohongshu_product_detail', 'xiaohongshu_reviews'],
  freeSources: ['Sponsored-note ratio detector, buyer-review sentiment & Taobao price-premium engine'],
  description: 'Compares Xiaohongshu product reviews and prices with Taobao. Organic conversion requires attributed orders and impressions for the same product.',
  inputExample: {
    keyword: '物理防晒霜',
    tmall_only: false,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'xiaohongshu-seeding-roi-audit',
    mcpName: 'audit_xiaohongshu_seeding_roi',
    useWhen: 'Use when auditing China Xiaohongshu seeding authenticity, store buyer reviews and Taobao/Tmall price-band leakage for a consumer product.',
    minimumInput: 'Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only).',
    valueAndOutput: 'Reports seeding, reviews and price gaps. Organic conversion requires attributed orders and impressions.',
    scopeBoundary: 'Not for US TikTok Shop arbitrage or Amazon FBA landed-cost modeling.',
    llmsRoutingTask: 'Audit Xiaohongshu note seeding ratio, buyer reviews and Taobao/Tmall price gaps for China consumer brands',
    registryTitle: 'Xiaohongshu Seeding ROI & Taobao Price Audit | UnitCostLab',
    registryDescription: 'Xiaohongshu notes × store SKU & reviews × Taobao price-band ROI audit — $0.45/call.',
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

    const tbParams = input.tmall_only
      ? { keyword: input.keyword, tmall_only: true, limit: 10 }
      : { keyword: input.keyword, limit: 20 };

    const [notesRes, skuRes, taobaoRes, webRes] = await Promise.all([
      scope.callMonid('xiaohongshu_search', { keyword: input.keyword, sort: 'most_liked', date_range: 'last_30_days' }, { required: false }),
      scope.callMonid('xiaohongshu_product_search', { keyword: input.keyword }, { required: false }),
      scope.callMonid('taobao_search', tbParams, { required: false }),
      scope.callMonid('google_search', { q: `${input.keyword} 测评 OR 避雷`, gl: 'cn', hl: 'zh-cn', num: 10 }, { required: false }),
    ]);

    if (!notesRes && !skuRes && !taobaoRes && !webRes) {
      throw new RecipeUpstreamError('All live Xiaohongshu, Taobao and off-platform web search feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R35 xiaohongshu-seeding-roi-audit');

    const skus = rowsOf(skuRes?.value);
    const candidateId = input.product_id ?? pickString(skus[0] ?? null, ['id', 'product_id']);
    const validId = candidateId && /^[a-f0-9]{24}$/i.test(candidateId) ? candidateId : null;

    const [detailRes, reviewsRes] = validId
      ? await Promise.all([
          scope.callMonid('xiaohongshu_product_detail', { product_id: validId }, { required: false }),
          scope.callMonid('xiaohongshu_reviews', { product_id: validId, sort: 'newest' }, { required: false }),
        ])
      : [null, null];

    const notes = rowsOf(notesRes?.value);
    const sponsoredNotes = notes.filter((n) => {
      const text = `${pickString(n, ['title', 'desc', 'content']) ?? ''} ${JSON.stringify(n.tags ?? '')}`;
      return Boolean(n.is_sponsored || n.is_ad || AD_SEEDING_RE.test(text));
    }).length;
    const sponsoredRatio = notes.length > 0 ? round2((sponsoredNotes / notes.length) * 100) : 0;
    const noteLikes = notes
      .map((n) => parseAnyNumber(n.likes ?? n.liked_count ?? n.like_count))
      .filter((v): v is number => v !== null && v >= 0);
    const medianLikes = medianVal(noteLikes);

    const matched = skus.filter((s) => validId && pickString(s, ['product_id', 'id'])?.toLowerCase() === validId.toLowerCase());
    const xhsPrices = matched
      .map((s) => parseAnyNumber(s.price ?? s.price_cny))
      .filter((v): v is number => v !== null && v > 0);
    const detail = asRecord(asRecord(detailRes?.value)?.data) ?? asRecord(detailRes?.value);
    const returnedId = pickString(detail, ['product_id', 'id']);
    const detailRec = returnedId && returnedId.toLowerCase() !== validId?.toLowerCase() ? null : detail;
    const detailPrice = parseAnyNumber(detailRec?.price ?? detailRec?.price_cny);
    const xhsMedianPrice = detailPrice && detailPrice > 0 ? detailPrice : medianVal(xhsPrices);
    const soldCount = parseAnyNumber(
      detailRec?.sold_count ??
        detailRec?.sales_count ??
        detailRec?.sales ??
        matched[0]?.sold_count ??
        matched[0]?.sales_count ??
        matched[0]?.sales,
    );

    const webRows = rowsOf(
      asRecord(webRes?.value)?.organic_results ?? asRecord(webRes?.value)?.results ?? webRes?.value,
    );
    const offPlatformBacklashHits = webRows.filter((w) => {
      const txt = `${pickString(w, ['title']) ?? ''} ${pickString(w, ['snippet', 'description']) ?? ''}`;
      return NEGATIVE_REVIEW_RE.test(txt);
    }).length;

    const reviewProduct = pickString(asRecord(reviewsRes?.value), ['product_id']);
    const reviews = rowsOf(reviewsRes?.value).filter((review) => {
      const id = pickString(review, ['product_id', 'sku_id']) ?? reviewProduct;
      return !id || id.toLowerCase() === validId?.toLowerCase();
    });
    const reviewRatings = reviews
      .map((r) => parseAnyNumber(r.rating))
      .filter((v): v is number => v !== null && v > 0 && v <= 5);
    const avgRating = reviewRatings.length > 0
      ? round2(reviewRatings.reduce((a, b) => a + b, 0) / reviewRatings.length)
      : null;
    const negReviews = reviews.filter((r) => {
      const rating = parseAnyNumber(r.rating);
      const txt = pickString(r, ['text', 'content', 'comment']) ?? '';
      return (rating !== null && rating <= 3) || NEGATIVE_REVIEW_RE.test(txt);
    }).length;
    const negRatio = reviews.length > 0 ? round2((negReviews / reviews.length) * 100) : 0;

    const tbRows = rowsOf(taobaoRes?.value);
    const tbPrices = tbRows
      .map((t) => parseAnyNumber(t.coupon_price ?? t.price_cny ?? t.price))
      .filter((v): v is number => v !== null && v > 0);
    const tbMedian = medianVal(tbPrices);
    const premiumPct = xhsMedianPrice !== null && tbMedian !== null && tbMedian > 0
      ? round2(((xhsMedianPrice - tbMedian) / tbMedian) * 100)
      : null;

    const impressions = parseAnyNumber(detailRec?.organic_impressions);
    const orders = parseAnyNumber(detailRec?.attributed_organic_orders);
    const hasAttribution = soldCount !== null && orders !== null && impressions !== null
      && Number.isInteger(orders) && Number.isInteger(impressions) && impressions > 0
      && orders > 0 && orders <= impressions && orders <= soldCount;
    const organicRate = hasAttribution ? round2(orders / impressions * 100) : null;
    const hasNotesOrReviews = notes.length > 0 || reviews.length > 0;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'ORGANIC_HIGH_CONVERSION';
    if (!hasNotesOrReviews) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (reviews.length > 0 && (negRatio >= 25 || (avgRating !== null && avgRating < 3.8))) {
      verdict = 'NEGATIVE_REVIEW_BACKLASH';
    } else if (notes.length > 0 && sponsoredRatio >= 40) {
      verdict = 'PAID_SEEDING_HEAVY_VERIFY_ROI';
    } else if (premiumPct !== null && premiumPct >= 25) {
      verdict = 'PRICE_PREMIUM_VULNERABLE';
    } else if (organicRate === null || organicRate < 5 || notes.length === 0 || reviews.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    }

    const limitations: string[] = [];
    if (!hasNotesOrReviews) {
      limitations.push('Zero Xiaohongshu notes and zero buyer reviews sampled; high conversion cannot be certified.');
    }
    if (!hasAttribution) {
      limitations.push('Missing SKU-specific organic impressions or attributed orders; output reports observable sentiment only, not realized ROI.');
    } else {
      limitations.push('Conversion uses attributed organic orders per impression with a 5% high-rate threshold. Incremental ROI remains unknown.');
    }
    if (!validId) limitations.push('No 24-char Xiaohongshu store product_id resolved; deep SKU detail and buyer reviews skipped.');
    if (!taobaoRes) limitations.push('Taobao/Tmall price-band benchmark unavailable.');
    limitations.push('Sponsored-note ratio detects disclosure/PR cues and may undercount undisclosed KOC seeding.');

    const summary = truncateStr(
      `Xiaohongshu seeding audit ("${input.keyword}"): ${verdict}${!hasAttribution ? ' (observable sentiment only; no order attribution)' : ''}. Notes=${notes.length} (sponsored cue=${sponsoredRatio}%), XHS median=¥${xhsMedianPrice ?? '?'} vs Taobao=¥${tbMedian ?? '?'}${premiumPct !== null ? ` (${premiumPct > 0 ? '+' : ''}${premiumPct}%)` : ''}, reviews=${reviews.length} (neg=${negRatio}%).`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      keyword: input.keyword,
      summary,
      seeding_authenticity: {
        notes_sampled: notes.length,
        suspected_sponsored_notes: sponsoredNotes,
        sponsored_note_ratio_pct: sponsoredRatio,
        median_note_likes: medianLikes !== null ? Math.round(medianLikes) : null,
        off_platform_results_found: webRows.length,
        off_platform_backlash_hits: offPlatformBacklashHits,
      },
      xhs_store_and_reviews: {
        store_skus_found: skus.length,
        inspected_product_id: validId,
        xhs_median_price_cny: xhsMedianPrice,
        attributed_organic_conversion_pct: organicRate,
        inspected_sold_count: soldCount !== null ? Math.round(soldCount) : null,
        reviews_sampled: reviews.length,
        avg_review_rating: avgRating,
        negative_review_ratio_pct: negRatio,
      },
      taobao_benchmark: {
        taobao_listings_found: tbRows.length,
        taobao_median_price_cny: tbMedian,
        xhs_vs_taobao_premium_pct: premiumPct,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R35',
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
