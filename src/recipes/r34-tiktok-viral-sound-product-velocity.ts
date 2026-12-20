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

const CAP_USD = 0.08;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  hashtag: z.string().trim().min(2).max(80).regex(/^#?[^\s#/&?=]+$/)
    .describe('TikTok product or viral trend hashtag with or without leading # (e.g. "tiktokmademebuyit" or "ledfacemask").'),
  product_keyword: z.string().trim().min(2).max(80)
    .describe('Matching Google Trends consumer search keyword to measure off-platform spillover (e.g. "led face mask").'),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US')
    .describe('Two-letter ISO market code for TikTok trending boards and Google Trends (default "US").'),
  time_window: z.enum(['7d', '30d', '90d']).default('30d')
    .describe('TikTok trending hashtag ranking window: 7d, 30d or 90d (default "30d").'),
  creator_handle: z.string().trim().min(2).max(60).optional()
    .describe('Optional lead TikTok Shop creator handle (without @) pushing the trend.'),
  creator_user_id: z.string().trim().regex(/^\d{3,25}$/).optional()
    .describe('Optional numeric TikTok creator user_id to pull historical follower milestones via TikHub.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'INFLECTION_BREAKOUT_NOW',
    'GROWING_ORGANIC_MOMENTUM',
    'PLATEAU_OR_PEAKED',
    'NICHE_LOW_VELOCITY',
    'LIMITED_EVIDENCE',
  ]),
  hashtag: z.string(),
  product_keyword: z.string(),
  summary: z.string(),
  tiktok_velocity: z.object({
    hashtag_posts_sampled: z.number().int(),
    median_post_views: z.number().int().nullable(),
    median_engagement_rate_pct: z.number().nullable(),
    in_market_trending_board: z.boolean(),
    trending_board_rank: z.number().int().nullable(),
    trending_board_total_sampled: z.number().int(),
  }),
  spillover_and_creator: z.object({
    google_trends_latest: z.number().nullable(),
    google_trends_avg: z.number().nullable(),
    google_trends_acceleration: z.number().nullable(),
    creator_shop_units_sold: z.number().int().nullable(),
    creator_milestones_count: z.number().int().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function medianNum(vals: number[]): number | null {
  if (vals.length === 0) return null;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? round2((s[m - 1]! + s[m]!) / 2) : round2(s[m]!);
}

export const r34 = defineRecipe({
  id: 'R34',
  slug: 'tiktok-viral-sound-product-velocity',
  mcpName: 'track_tiktok_viral_product_velocity',
  shortLabel: 'TikTok Viral Velocity',
  title: 'TikTok Viral Hashtag & Product Inflection Velocity Tracker',
  domain: 'Social Commerce & Trend Intelligence',
  audience: 'DTC founders, TikTok Shop merchandisers, and consumer trend analysts',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '6–22s live TikTok hashtag + Trends velocity',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'tiktok', 'hashtag', 'viral', 'google-trends', 'tikhub'],
  requiredIngredients: ['tiktok_hashtag_posts', 'tiktok_trending_hashtags', 'google_trends_interest'],
  optionalIngredients: ['tiktok_shop_creator', 'tikhub_creator_milestones'],
  freeSources: ['Deterministic post engagement dispersion & search spillover inflection detector'],
  description: 'Tracks live TikTok hashtag post views, engagement dispersion, market trending-board ranks, Google Trends search spillover and optional creator milestones.',
  inputExample: {
    hashtag: 'ledfacemask',
    product_keyword: 'led face mask',
    country: 'US',
    time_window: '30d',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'tiktok-viral-sound-product-velocity',
    mcpName: 'track_tiktok_viral_product_velocity',
    useWhen: 'Use when checking whether a TikTok product hashtag is accelerating into mainstream search demand or already plateauing.',
    minimumInput: 'Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id).',
    valueAndOutput: 'Fuses TikTok hashtag posts, trending-board rank, Google Trends spillover and creator milestones into a velocity verdict.',
    scopeBoundary: 'Not for single-creator fake-follower CPM audits or China 1688 factory cost sourcing.',
    llmsRoutingTask: 'Track TikTok product hashtag post velocity, trending-board rank and Google Trends search spillover',
    registryTitle: 'TikTok Viral Hashtag & Product Velocity Tracker | UnitCostLab',
    registryDescription: 'TikTok hashtag posts × trending boards × Google Trends spillover velocity — $0.40/call.',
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

    const cleanTag = input.hashtag.replace(/^#/, '').trim();
    const cleanHandle = input.creator_handle?.replace(/^@/, '').trim();

    const [postsRes, boardRes, trendsRes, shopRes, milestoneRes] = await Promise.all([
      scope.callMonid('tiktok_hashtag_posts', { hashtag: cleanTag, count: 20 }, { required: false }),
      scope.callMonid(
        'tiktok_trending_hashtags',
        { country: input.country, time_window: input.time_window },
        { required: false },
      ),
      scope.callMonid(
        'google_trends_interest',
        { keywords: [input.product_keyword], country: input.country.toLowerCase(), time_window: 'quarter' },
        { required: false },
      ),
      cleanHandle
        ? scope.callMonid('tiktok_shop_creator', { username: cleanHandle, country: input.country }, { required: false })
        : Promise.resolve(null),
      input.creator_user_id
        ? scope.callMonid('tikhub_creator_milestones', { user_id: input.creator_user_id }, { required: false })
        : Promise.resolve(null),
    ]);

    if (!postsRes && !boardRes && !trendsRes) {
      throw new RecipeUpstreamError('All live TikTok hashtag and Google Trends feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R34 tiktok-viral-sound-product-velocity');

    const postsRec = asRecord(postsRes?.value);
    const items = asArray(postsRec?.items ?? postsRec?.posts ?? postsRec?.videos ?? postsRec?.data ?? postsRes?.value)
      .map((i) => asRecord(i))
      .filter((i): i is Record<string, unknown> => Boolean(i));

    const viewCounts: number[] = [];
    const engRates: number[] = [];
    for (const item of items) {
      const stats = asRecord(item.stats ?? item.statistics ?? item.statsV2) ?? item;
      const views = parseAnyNumber(stats.playCount ?? stats.views ?? stats.play_count);
      const likes = parseAnyNumber(stats.diggCount ?? stats.likes ?? stats.like_count) ?? 0;
      const comments = parseAnyNumber(stats.commentCount ?? stats.comments ?? stats.comment_count) ?? 0;
      const shares = parseAnyNumber(stats.shareCount ?? stats.shares ?? stats.share_count) ?? 0;
      if (views !== null && views > 0) {
        viewCounts.push(views);
        engRates.push(((likes + comments + shares) / views) * 100);
      }
    }
    const medianViews = medianNum(viewCounts);
    const medianEng = medianNum(engRates);

    const boardRec = asRecord(boardRes?.value);
    const boardRows = asArray(boardRec?.results ?? boardRec?.hashtags ?? boardRec?.data ?? boardRes?.value)
      .map((r) => asRecord(r))
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const normalizedTag = cleanTag.toLowerCase().replace(/[^a-z0-9\p{L}\p{N}]+/gu, '');
    const boardHit = boardRows.find((r) => {
      const rawName = pickString(r, ['hashtag_name', 'name', 'hashtag'])?.replace(/^#/, '').trim().toLowerCase() ?? '';
      if (!rawName) return false;
      const normName = rawName.replace(/[^a-z0-9\p{L}\p{N}]+/gu, '');
      if (!normName || !normalizedTag) return false;
      if (normName === normalizedTag) return true;
      return normName.length >= 4 && normalizedTag.length >= 4 && (normName.includes(normalizedTag) || normalizedTag.includes(normName));
    });
    const boardRank = boardHit ? parseAnyNumber(boardHit.rank) : null;

    const trendRec = asRecord(trendsRes?.value);
    const trendRows = asArray(trendRec?.results ?? trendRec?.data ?? trendRec?.timeline ?? trendsRes?.value)
      .map((r) => asRecord(r))
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const tVals: number[] = [];
    for (const row of trendRows) {
      const vals = asRecord(row.values);
      const v = parseAnyNumber((vals ? Object.values(vals)[0] : undefined) ?? row.value ?? row.interest);
      if (v !== null) tVals.push(v);
    }
    const latestTrend = tVals.length > 0 ? round2(tVals[tVals.length - 1]!) : null;
    const avgTrend = tVals.length > 0 ? round2(tVals.reduce((a, b) => a + b, 0) / tVals.length) : null;
    const accel = latestTrend !== null && avgTrend !== null && avgTrend > 0 ? round2(latestTrend / avgTrend) : null;

    const shopRec = asRecord(asRecord(shopRes?.value)?.data) ?? asRecord(shopRes?.value);
    const shopUnits = parseAnyNumber(shopRec?.units_sold ?? shopRec?.sold_count ?? shopRec?.total_sales);
    const mileRec = asRecord(asRecord(milestoneRes?.value)?.data) ?? asRecord(milestoneRes?.value);
    const milestones = asArray(mileRec?.milestones);

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'GROWING_ORGANIC_MOMENTUM';
    if (items.length === 0 && !boardHit && tVals.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (
      (boardHit !== undefined || (medianViews ?? 0) >= 50_000) &&
      (accel ?? 1) >= 1.2 &&
      (medianEng ?? 5) >= 4
    ) {
      verdict = 'INFLECTION_BREAKOUT_NOW';
    } else if (accel !== null && accel < 0.8) {
      verdict = 'PLATEAU_OR_PEAKED';
    } else if (items.length < 3 && !boardHit && (latestTrend ?? 0) < 25) {
      verdict = 'NICHE_LOW_VELOCITY';
    }

    const limitations: string[] = [];
    if (shopUnits === null) {
      limitations.push(
        'No TikTok Shop unit-sales or order data observed; reporting content and search trend velocity only (commercial conversion unverified).',
      );
    }
    if (!postsRes) limitations.push('TikTok hashtag post sample unavailable.');
    if (!boardRes) limitations.push('TikTok market trending hashtag board unavailable.');
    if (!trendsRes) limitations.push('Google Trends spillover series unavailable.');
    limitations.push('Viral spikes can revert rapidly; verify landed unit economics before committing MOQ.');

    const summary = truncateStr(
      `TikTok viral tracker (#${cleanTag} / "${input.product_keyword}"): ${verdict}${shopUnits === null ? ' (content trend only; no sales volume verified)' : ''}. Posts=${items.length}${medianViews !== null ? `, median views=${Math.round(medianViews)}` : ''}${boardHit ? `, trending rank=#${boardRank ?? '?'}` : ''}${accel !== null ? `, Google Trends accel=${accel}x` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      hashtag: `#${cleanTag}`,
      product_keyword: input.product_keyword,
      summary,
      tiktok_velocity: {
        hashtag_posts_sampled: items.length,
        median_post_views: medianViews !== null ? Math.round(medianViews) : null,
        median_engagement_rate_pct: medianEng,
        in_market_trending_board: Boolean(boardHit),
        trending_board_rank: boardRank !== null ? Math.round(boardRank) : null,
        trending_board_total_sampled: boardRows.length,
      },
      spillover_and_creator: {
        google_trends_latest: latestTrend,
        google_trends_avg: avgTrend,
        google_trends_acceleration: accel,
        creator_shop_units_sold: shopUnits !== null ? Math.round(shopUnits) : null,
        creator_milestones_count: milestoneRes ? milestones.length : null,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R34',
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
