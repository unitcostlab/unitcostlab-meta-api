import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.08;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  handle: z.string().trim().min(1).max(60)
    .describe('Creator TikTok username or handle (with or without leading "@", e.g. "mkbhd" or "@charlidamelio").'),
  quoted_fee_usd: z.number().positive().max(500_000).optional()
    .describe('Optional creator quoted sponsorship fee in USD to compute effective CPM and fair-rate savings.'),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, '2-letter ISO country code').default('US')
    .transform((v) => v.toUpperCase())
    .describe('Two-letter ISO country code for TikTok Shop creator commerce lookup (default "US").'),
  benchmark_cpm_usd: z.number().min(5).max(200).default(22)
    .describe('Target fair CPM benchmark in USD per 1,000 median views used to anchor fair sponsorship fee (default 22).'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'FAIR_PRICE_HIGH_AUTHENTICITY',
    'OVERPRICED_NEGOTIATE',
    'ENGAGEMENT_ANOMALY_RISK',
    'LIMITED_EVIDENCE',
  ]),
  handle: z.string(),
  summary: z.string(),
  audience_and_reach: z.object({
    followers: z.number().int().nullable(),
    total_likes: z.number().int().nullable(),
    verified: z.boolean().nullable(),
    sampled_videos: z.number().int(),
    median_views: z.number().int().nullable(),
    mean_views: z.number().int().nullable(),
    viral_skew_ratio: z.number().nullable(),
    views_to_followers_pct: z.number().nullable(),
    median_engagement_rate_pct: z.number().nullable(),
    comment_to_like_ratio_pct: z.number().nullable(),
    cross_platform_profiles: z.array(z.string()).max(6),
  }),
  commerce_and_pricing: z.object({
    tiktok_shop_active: z.boolean().nullable(),
    tiktok_shop_units_sold: z.number().int().nullable(),
    tiktok_shop_products: z.number().int().nullable(),
    fair_fee_low_usd: z.number().nullable(),
    fair_fee_mid_usd: z.number().nullable(),
    fair_fee_high_usd: z.number().nullable(),
    quoted_fee_usd: z.number().nullable(),
    quoted_effective_cpm_usd: z.number().nullable(),
    quoted_vs_fair_mid_pct: z.number().nullable(),
  }),
  decision_boundaries: z.object({
    max_fair_sponsorship_fee_usd: z.number().nullable(),
    breakeven_orders_needed: z.number().int().nullable(),
    min_median_views_for_quote: z.number().int().nullable(),
  }).optional(),
  stress_scenarios: z.array(z.object({
    scenario: z.string(),
    effective_cpm_usd: z.number().nullable(),
    breakeven_orders: z.number().int().nullable(),
    roi_viable: z.boolean(),
  })).max(3).optional(),
  authenticity_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(6),
  meta: RecipeMetaSchema,
});

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export const r17 = defineRecipe({
  id: 'R17',
  slug: 'creator-sponsorship-roi-audit',
  mcpName: 'audit_creator_sponsorship_roi',
  shortLabel: 'Creator Sponsorship ROI',
  title: 'Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit',
  domain: 'Influencer Marketing & Creator Commerce Diligence',
  audience: 'DTC brand marketers, talent agencies, TikTok Shop operators, and sponsorship-buying agents',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–12s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'influencer', 'tiktok', 'cpm', 'fraud'],
  requiredIngredients: ['scrapecreators_tiktok_videos', 'tiktok_profile'],
  optionalIngredients: ['scrapecreators_social_profiles', 'tiktok_shop_creator'],
  freeSources: ['Deterministic median-view dispersion, engagement-skew and fair-CPM valuation engine'],
  description: 'Crosses TikTok profile stats, recent video view dispersion, cross-platform identity resolution and optional TikTok Shop sales to flag fake engagement and price fair sponsorship CPM.',
  inputExample: {
    handle: 'mkbhd',
    quoted_fee_usd: 8500,
    country: 'US',
    benchmark_cpm_usd: 22,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'creator-sponsorship-roi-audit',
    mcpName: 'audit_creator_sponsorship_roi',
    useWhen: 'Use when vetting a TikTok creator before a paid brand sponsorship or affiliate deal for real views, engagement fraud and fair CPM.',
    minimumInput: 'Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd).',
    valueAndOutput: 'Fuses TikTok profile stats, video view dispersion, cross-platform reach and TikTok Shop sales into a fair-rate band and fraud flags.',
    scopeBoundary: 'Not for paid ad libraries or B2B company due diligence.',
    studioRouting: 'For paid ads, use audit_competitor_ads_and_landing; for CN product trends, use scan_cn_to_global_product_arbitrage.',
    llmsRoutingTask: 'Audit TikTok creator authenticity, cross-platform reach, TikTok Shop sales and fair sponsorship CPM',
    registryTitle: 'Creator Sponsorship Fraud & Fair-CPM Audit | UnitCostLab',
    registryDescription: 'TikTok view dispersion, reach & Shop sales fair-CPM audit — $0.40/call ($0 on errors).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanHandle = input.handle.replace(/^@+/, '').trim();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [videosRes, profileRes, socialRes, shopRes] = await Promise.all([
      scope.callMonid(
        'scrapecreators_tiktok_videos',
        { handle: cleanHandle, sort_by: 'latest', trim: true },
        { required: true },
      ),
      scope.callMonid(
        'tiktok_profile',
        { username: cleanHandle },
        { required: true },
      ),
      scope.callMonid(
        'scrapecreators_social_profiles',
        { platform: 'tiktok', handle: cleanHandle },
        { required: false },
      ),
      scope.callMonid(
        'tiktok_shop_creator',
        { username: cleanHandle, country: input.country },
        { required: false },
      ),
    ]);
    assertMultiSourceQuorum(scope, 2, 'R17 creator-sponsorship-roi-audit');

    // Profile stats
    const profRoot = asRecord(profileRes?.value);
    const profStats = asRecord(profRoot?.stats ?? profRoot?.userInfo ?? profRoot?.data ?? profRoot);
    const profUser = asRecord(profRoot?.user ?? profStats?.user ?? profRoot);
    const followers = pickNumber(profStats, ['followerCount', 'followers', 'follower_count'])
      ?? pickNumber(profRoot, ['followerCount', 'followers', 'follower_count']);
    const totalLikes = pickNumber(profStats, ['heartCount', 'heart', 'likes', 'total_likes'])
      ?? pickNumber(profRoot, ['heartCount', 'likes', 'total_likes']);
    const verified = typeof profUser?.verified === 'boolean'
      ? profUser.verified
      : typeof profRoot?.verified === 'boolean'
        ? profRoot.verified
        : null;

    // Video dispersion & engagement
    const vidRoot = asRecord(videosRes?.value);
    const videoRows = asArray(
      vidRoot?.aweme_list ?? vidRoot?.videos ?? vidRoot?.items ?? vidRoot?.data ?? videosRes?.value,
    );
    const viewsList: number[] = [];
    const engRates: number[] = [];
    let totalSampleLikes = 0;
    let totalSampleComments = 0;
    for (const item of videoRows.slice(0, 30)) {
      const r = asRecord(item);
      if (!r) continue;
      const stats = asRecord(r.statistics ?? r.stats ?? r);
      const views = pickNumber(stats, ['play_count', 'playCount', 'views', 'view_count']);
      const likes = pickNumber(stats, ['digg_count', 'diggCount', 'likes', 'like_count']);
      const comments = pickNumber(stats, ['comment_count', 'commentCount', 'comments']);
      const shares = pickNumber(stats, ['share_count', 'shareCount', 'shares']) ?? 0;
      if (views !== null && views > 0) {
        viewsList.push(views);
        if (likes === null || comments === null) continue;
        engRates.push(((likes + comments + shares) / views) * 100);
        totalSampleLikes += likes;
        totalSampleComments += comments;
      }
    }

    const medViews = median(viewsList);
    const meanViews = viewsList.length > 0
      ? viewsList.reduce((a, b) => a + b, 0) / viewsList.length
      : null;
    const viralSkewRatio = medViews !== null && medViews > 0 && meanViews !== null
      ? round2(meanViews / medViews)
      : null;
    const viewsToFollowersPct = medViews !== null && followers !== null && followers > 0
      ? round2((medViews / followers) * 100)
      : null;
    const medEngRatePct = median(engRates) !== null ? round2(median(engRates)!) : null;
    const commentToLikePct = totalSampleLikes > 0
      ? round2((totalSampleComments / totalSampleLikes) * 100)
      : null;

    // Cross-platform identity resolution
    const socialRoot = asRecord(socialRes?.value);
    const socialCandidates = asRecord(socialRoot?.profiles ?? socialRoot?.links ?? socialRoot?.data ?? socialRoot);
    const crossPlatforms: string[] = [];
    if (socialCandidates) {
      for (const plat of ['instagram', 'youtube', 'twitter', 'x', 'facebook', 'twitch']) {
        const val = socialCandidates[plat];
        if (typeof val === 'string' && val.trim()) {
          crossPlatforms.push(`${plat}:${truncateStr(val, 40)}`);
        } else if (asRecord(val) && pickString(asRecord(val), ['handle', 'username', 'url'])) {
          crossPlatforms.push(`${plat}:${truncateStr(pickString(asRecord(val), ['handle', 'username', 'url'])!, 40)}`);
        }
      }
    }
    const socialArr = asArray(socialRoot?.profiles ?? socialRoot?.accounts);
    for (const entry of socialArr.slice(0, 6)) {
      const rec = asRecord(entry);
      const plat = pickString(rec, ['platform', 'network']);
      const urlOrHandle = pickString(rec, ['handle', 'username', 'url']);
      if (plat && urlOrHandle) {
        const tag = `${plat.toLowerCase()}:${truncateStr(urlOrHandle, 40)}`;
        if (!crossPlatforms.includes(tag)) crossPlatforms.push(tag);
      }
    }

    // TikTok Shop commerce conversion
    const shopRoot = asRecord(shopRes?.value);
    const shopData = asRecord(shopRoot?.data) ?? asRecord(shopRoot?.creator) ?? shopRoot;
    const shopUnits = pickNumber(shopData, ['units_sold', 'total_units_sold', 'sales_count', 'sold_count']);
    const shopProducts = pickNumber(shopData, ['promoted_products', 'product_count', 'products_count']);
    const shopActive = shopUnits === null && shopProducts === null ? null : Boolean((shopUnits !== null && shopUnits > 0) || (shopProducts !== null && shopProducts > 0));

    // Fair sponsorship fee band anchored to median views (not vanity followers or viral mean!)
    const fairMid = medViews !== null && medViews > 0
      ? round2((medViews / 1000) * input.benchmark_cpm_usd)
      : null;
    const fairLow = fairMid !== null ? round2(fairMid * 0.75) : null;
    const fairHigh = fairMid !== null ? round2(fairMid * 1.35) : null;
    const quotedCpm = input.quoted_fee_usd !== undefined && medViews !== null && medViews > 0
      ? round2((input.quoted_fee_usd / medViews) * 1000)
      : null;
    const quotedVsFairMidPct = input.quoted_fee_usd !== undefined && fairMid !== null && fairMid > 0
      ? round2(((input.quoted_fee_usd - fairMid) / fairMid) * 100)
      : null;

    // Authenticity / fraud flags
    const flags: string[] = [];
    let fraudScore = 0;
    if (viralSkewRatio !== null && viralSkewRatio >= 3.5) {
      flags.push(`High viral-outlier skew (${viralSkewRatio}x mean-to-median views); price off median views, not average.`);
      fraudScore += 1;
    }
    if (viewsToFollowersPct !== null && viewsToFollowersPct < 3 && (followers ?? 0) >= 50_000) {
      flags.push(`Dormant or bought follower base: median views are only ${viewsToFollowersPct}% of follower count.`);
      fraudScore += 2;
    }
    if (medEngRatePct !== null && medEngRatePct > 18 && commentToLikePct !== null && commentToLikePct < 0.35) {
      flags.push(`Suspected like-pod / botted likes: ${medEngRatePct}% engagement with only ${commentToLikePct}% comment-to-like ratio.`);
      fraudScore += 2;
    }
    if (engRates.length >= 3 && totalSampleLikes === 0 && totalSampleComments === 0) {
      flags.push('Zero audience engagement across sampled videos — possible passive or artificially inflated views.');
      fraudScore += 3;
    } else if (medEngRatePct !== null && medEngRatePct < 1.2 && viewsList.length >= 5) {
      flags.push(`Low viewer interaction (${medEngRatePct}% median engagement rate) suggests passive or low-intent reach.`);
      fraudScore += 1;
    }
    if (shopActive && shopUnits !== null) {
      flags.push(`Verified TikTok Shop commerce track record (${Math.round(shopUnits).toLocaleString('en-US')} units sold).`);
    }

    // Reverse-solving decision boundaries & 3 stress scenarios (zero upstream cost)
    const feeBasis = input.quoted_fee_usd ?? null;
    const maxFairFee = fairHigh !== null ? (fraudScore >= 2 ? fairMid : fairHigh) : null;
    const baseOrderMarginUsd = 25;
    const breakevenOrders = feeBasis !== null && feeBasis > 0 ? Math.ceil(feeBasis / baseOrderMarginUsd) : null;
    const minViewsForQuote = input.quoted_fee_usd !== undefined
      ? Math.round((input.quoted_fee_usd / input.benchmark_cpm_usd) * 1000)
      : null;
    const stressScenarios = medViews !== null && medViews > 0 && feeBasis !== null
      ? [
          (() => {
            const adjViews = medViews * 0.75;
            const cpm = round2((feeBasis / adjViews) * 1000);
            const orders = Math.ceil(feeBasis / baseOrderMarginUsd);
            return { scenario: 'views_minus_25pct', effective_cpm_usd: cpm, breakeven_orders: orders, roi_viable: cpm <= input.benchmark_cpm_usd * 1.35 && fraudScore < 3 };
          })(),
          (() => {
            const cpm = round2((feeBasis / medViews) * 1000);
            const orders = Math.ceil(feeBasis / (baseOrderMarginUsd * 0.7));
            return { scenario: 'conversion_minus_30pct', effective_cpm_usd: cpm, breakeven_orders: orders, roi_viable: cpm <= input.benchmark_cpm_usd * 1.15 && fraudScore < 3 };
          })(),
          (() => {
            const cpm = round2((feeBasis / medViews) * 1000);
            const orders = Math.ceil(feeBasis / (baseOrderMarginUsd * 0.85));
            return { scenario: 'aov_minus_15pct', effective_cpm_usd: cpm, breakeven_orders: orders, roi_viable: cpm <= input.benchmark_cpm_usd * 1.25 && fraudScore < 3 };
          })(),
        ]
      : undefined;

    let verdict: z.output<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if (medViews !== null && viewsList.length >= 1) {
      if (fraudScore >= 3) {
        verdict = 'ENGAGEMENT_ANOMALY_RISK';
      } else if (quotedVsFairMidPct !== null && quotedVsFairMidPct > 35) {
        verdict = 'OVERPRICED_NEGOTIATE';
      } else if (quotedVsFairMidPct !== null && engRates.length >= 3 && (medEngRatePct ?? 0) > 0 && fraudScore === 0) {
        verdict = 'FAIR_PRICE_HIGH_AUTHENTICITY';
      }
    }

    const limitations = [
      'Fair CPM band is anchored to recent sampled median video views and does not include usage-rights, whitelisting or exclusivity fees.',
      'Audience geography and age demographics require first-party creator backend screenshots prior to signing.',
    ];

    if (shopActive === null) limitations.push('Shop sales unavailable. The fee estimate covers video reach only.');
    if (feeBasis === null) limitations.push('No quoted fee. The reference band cannot establish price fairness.');
    if (engRates.length < 3) limitations.push('Fewer than three videos with measured engagement. Authenticity remains unverified.');

    const summary = truncateStr(
      `Verdict ${verdict} for @${cleanHandle}: followers ${followers !== null ? Math.round(followers).toLocaleString('en-US') : 'n/a'}, `
      + `median views ${medViews !== null ? Math.round(medViews).toLocaleString('en-US') : 'n/a'} (skew ${viralSkewRatio ?? 'n/a'}x, eng ${medEngRatePct ?? 'n/a'}%), `
      + `fair fee $${fairLow ?? 'n/a'}–$${fairHigh ?? 'n/a'}${quotedCpm !== null ? ` vs quoted CPM $${quotedCpm}` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      handle: cleanHandle,
      summary,
      audience_and_reach: {
        followers: followers !== null ? Math.round(followers) : null,
        total_likes: totalLikes !== null ? Math.round(totalLikes) : null,
        verified,
        sampled_videos: viewsList.length,
        median_views: medViews !== null ? Math.round(medViews) : null,
        mean_views: meanViews !== null ? Math.round(meanViews) : null,
        viral_skew_ratio: viralSkewRatio,
        views_to_followers_pct: viewsToFollowersPct,
        median_engagement_rate_pct: medEngRatePct,
        comment_to_like_ratio_pct: commentToLikePct,
        cross_platform_profiles: crossPlatforms.slice(0, 6),
      },
      commerce_and_pricing: {
        tiktok_shop_active: shopActive,
        tiktok_shop_units_sold: shopUnits !== null ? Math.round(shopUnits) : null,
        tiktok_shop_products: shopProducts !== null ? Math.round(shopProducts) : null,
        fair_fee_low_usd: fairLow,
        fair_fee_mid_usd: fairMid,
        fair_fee_high_usd: fairHigh,
        quoted_fee_usd: input.quoted_fee_usd !== undefined ? round2(input.quoted_fee_usd) : null,
        quoted_effective_cpm_usd: quotedCpm,
        quoted_vs_fair_mid_pct: quotedVsFairMidPct,
      },
      decision_boundaries: {
        max_fair_sponsorship_fee_usd: maxFairFee,
        breakeven_orders_needed: breakevenOrders,
        min_median_views_for_quote: minViewsForQuote,
      },
      ...(stressScenarios ? { stress_scenarios: stressScenarios } : {}),
      authenticity_flags: flags.slice(0, 6),
      limitations,
      sources: scope.receipts.slice(0, 6),
      meta: {
        recipe_id: 'R17',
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
