import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const InputBaseSchema = z.object({
  app_id: z
    .string()
    .regex(/^\d{5,15}$/, 'Apple App Store track ID must be numeric (e.g. "544007664")')
    .describe('Numeric Apple App Store app ID'),
  country_a: z
    .string()
    .regex(/^[a-z]{2}$/i)
    .default('us')
    .describe('Primary storefront ISO-2 country code (e.g. us)'),
  country_b: z
    .string()
    .regex(/^[a-z]{2}$/i)
    .default('jp')
    .describe('Comparison storefront ISO-2 country code (e.g. jp, gb, de, kr)'),
  min_sample_per_region: z
    .number()
    .int()
    .min(5)
    .max(50)
    .default(15)
    .describe('Minimum same-version reviews per storefront required before ranking priority'),
});

interface StorefrontSummary {
  country: string;
  track_name: string;
  current_version: string;
  store_avg_rating: number | null;
  store_rating_count: number | null;
  fetched_reviews: number;
  same_version_reviews: number;
  low_star_1_2_count: number;
  low_star_pct: number | null;
  same_version_mean_rating: number | null;
  sample_low_star_titles: string[];
}

function parseAppleReviews(data: unknown, targetVersion: string): {
  fetched: number;
  sameVersion: number;
  lowStarCount: number;
  meanRating: number | null;
  lowTitles: string[];
} {
  const rawEntry = (data as { feed?: { entry?: unknown } })?.feed?.entry;
  const entries = Array.isArray(rawEntry) ? rawEntry : rawEntry ? [rawEntry] : [];
  let fetched = 0;
  let sameVersion = 0;
  let lowStarCount = 0;
  let ratingSum = 0;
  const lowTitles: string[] = [];

  for (const item of entries) {
    const rec = item as Record<string, { label?: string } | undefined>;
    const ratingStr = rec['im:rating']?.label;
    if (!ratingStr) continue; // skip feed metadata pseudo-entry
    const rating = Number.parseInt(ratingStr, 10);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) continue;
    fetched += 1;

    const ver = (rec['im:version']?.label ?? '').trim();
    if (ver === targetVersion) {
      sameVersion += 1;
      ratingSum += rating;
      if (rating <= 2) {
        lowStarCount += 1;
        const title = (rec.title?.label ?? '').trim().slice(0, 90);
        if (title && lowTitles.length < 5) {
          lowTitles.push(title);
        }
      }
    }
  }

  return {
    fetched,
    sameVersion,
    lowStarCount,
    meanRating: sameVersion > 0 ? roundNum(ratingSum / sameVersion, 2) : null,
    lowTitles,
  };
}

export const appMarketReviewTriageTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'app-market-review-triage',
  routePath: '/v1/combos/app-market-review-triage',
  mcpName: 'app_market_review_triage',
  title: 'Cross-Region iOS App Same-Version Negative Review Triage',
  titleZh: '出海 iOS 应用跨区同版本差评归因分流',
  group: 'commerce-pricing-arb',
  breadth: 'BROAD',
  operator: 'R3_CROSS_GEO_ARB',
  entityKey: 'app_mobile',
  creditsPerCall: 5,
  priceUsd: 0.05,
  upstreamCostCapUsd: 0.005,
  latencyTarget: '500-2000ms',
  openWorldHint: true,
  description:
    'Locks exact current iOS App Store version across two regional storefronts (e.g. US vs JP) via Apple Lookup + Customer Reviews RSS, filters reviews strictly to the identical version, strips all reviewer PII, and ranks regional localization triage priority.',
  cognitiveGap:
    'Headline store ratings average across years of legacy builds, masking sudden regional payment, font, or translation regressions on the latest release.',
  sourcesSummary: ['Apple iTunes Lookup API ($0)', 'Apple App Store Customer Reviews RSS JSON ($0)'],
  tags: ['ios', 'app-store', 'localization', 'reviews', 'mobile', 'triage'],
  searchKeywords: ['ios', 'app', 'app store', 'reviews', 'localization', 'us', 'jp', 'negative', '应用', '出海', '差评', '本地化'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    app_id: '544007664',
    country_a: 'us',
    country_b: 'jp',
    min_sample_per_region: 15,
  },
  outputExample: {
    app_id: '544007664',
    verdict: 'TRIAGE_REGION_B_FIRST',
    version_locked: true,
  },
  scenarios: [
    {
      taskSlug: 'ios-us-vs-jp-same-version-review-triage',
      title: 'Compare US vs JP negative review spike on identical iOS app version',
      searchIntentQuery: 'compare iOS app store negative reviews across US and JP same version',
      summary: 'Detects regional localization or payment regressions hidden behind global star ratings with zero reviewer PII.',
      payload: { app_id: '544007664', country_a: 'us', country_b: 'jp', min_sample_per_region: 15 },
    },
  ],
  async execute(input, ctx) {
    const ccA = input.country_a.toLowerCase();
    const ccB = input.country_b.toLowerCase();

    const [lookA, lookB, revA, revB] = await Promise.all([
      ctx.fetchJson(`https://itunes.apple.com/lookup?id=${input.app_id}&country=${ccA}`, {
        cacheKey: `combo:apple:lookup:${input.app_id}:${ccA}`,
        cacheTtlMs: 30 * 60 * 1000,
      }),
      ctx.fetchJson(`https://itunes.apple.com/lookup?id=${input.app_id}&country=${ccB}`, {
        cacheKey: `combo:apple:lookup:${input.app_id}:${ccB}`,
        cacheTtlMs: 30 * 60 * 1000,
      }),
      ctx.fetchJson(
        `https://itunes.apple.com/${ccA}/rss/customerreviews/page=1/id=${input.app_id}/sortby=mostrecent/json`,
        { cacheKey: `combo:apple:rev:${input.app_id}:${ccA}`, cacheTtlMs: 15 * 60 * 1000 },
      ),
      ctx.fetchJson(
        `https://itunes.apple.com/${ccB}/rss/customerreviews/page=1/id=${input.app_id}/sortby=mostrecent/json`,
        { cacheKey: `combo:apple:rev:${input.app_id}:${ccB}`, cacheTtlMs: 15 * 60 * 1000 },
      ),
    ]);

    if (!lookA.ok || !lookB.ok || !revA.ok || !revB.ok) {
      throw new ComboUpstreamError(
        'APPLE_STOREFRONT_FETCH_FAILED',
        `Apple storefront lookup/RSS fetch failed (${ccA}:${lookA.status}/${revA.status}, ${ccB}:${lookB.status}/${revB.status}). Zero charge applied.`,
      );
    }

    const appA = ((lookA.data as { results?: Array<Record<string, unknown>> })?.results ?? [])[0];
    const appB = ((lookB.data as { results?: Array<Record<string, unknown>> })?.results ?? [])[0];
    if (!appA || !appB) {
      throw new ComboUpstreamError(
        'APP_NOT_LISTED_IN_BOTH_REGIONS',
        `App ID ${input.app_id} was not found in both storefronts (${ccA.toUpperCase()} & ${ccB.toUpperCase()}).`,
      );
    }

    const verA = String(appA.version ?? '').trim();
    const verB = String(appB.version ?? '').trim();
    const parsedA = parseAppleReviews(revA.data, verA);
    const parsedB = parseAppleReviews(revB.data, verB);

    const summaryA: StorefrontSummary = {
      country: ccA.toUpperCase(),
      track_name: String(appA.trackName ?? ''),
      current_version: verA,
      store_avg_rating: typeof appA.averageUserRating === 'number' ? roundNum(appA.averageUserRating, 2) : null,
      store_rating_count: typeof appA.userRatingCount === 'number' ? appA.userRatingCount : null,
      fetched_reviews: parsedA.fetched,
      same_version_reviews: parsedA.sameVersion,
      low_star_1_2_count: parsedA.lowStarCount,
      low_star_pct: parsedA.sameVersion > 0 ? roundNum((parsedA.lowStarCount / parsedA.sameVersion) * 100, 1) : null,
      same_version_mean_rating: parsedA.meanRating,
      sample_low_star_titles: parsedA.lowTitles,
    };

    const summaryB: StorefrontSummary = {
      country: ccB.toUpperCase(),
      track_name: String(appB.trackName ?? ''),
      current_version: verB,
      store_avg_rating: typeof appB.averageUserRating === 'number' ? roundNum(appB.averageUserRating, 2) : null,
      store_rating_count: typeof appB.userRatingCount === 'number' ? appB.userRatingCount : null,
      fetched_reviews: parsedB.fetched,
      same_version_reviews: parsedB.sameVersion,
      low_star_1_2_count: parsedB.lowStarCount,
      low_star_pct: parsedB.sameVersion > 0 ? roundNum((parsedB.lowStarCount / parsedB.sameVersion) * 100, 1) : null,
      same_version_mean_rating: parsedB.meanRating,
      sample_low_star_titles: parsedB.lowTitles,
    };

    const versionLocked = verA.length > 0 && verA === verB;
    const minSampleMet =
      summaryA.same_version_reviews >= input.min_sample_per_region &&
      summaryB.same_version_reviews >= input.min_sample_per_region;

    let verdict:
      | 'REFUSE_VERSION_MISMATCH'
      | 'REFUSE_INSUFFICIENT_SAME_VERSION_SAMPLE'
      | 'TRIAGE_REGION_A_FIRST'
      | 'TRIAGE_REGION_B_FIRST'
      | 'BALANCED_NO_CLEAR_REGIONAL_SPIKE';
    let lowStarGapPctPoints: number | null = null;

    if (!versionLocked) {
      verdict = 'REFUSE_VERSION_MISMATCH';
    } else if (!minSampleMet || summaryA.low_star_pct === null || summaryB.low_star_pct === null) {
      verdict = 'REFUSE_INSUFFICIENT_SAME_VERSION_SAMPLE';
    } else {
      lowStarGapPctPoints = roundNum(summaryB.low_star_pct - summaryA.low_star_pct, 1);
      if (lowStarGapPctPoints >= 10) {
        verdict = 'TRIAGE_REGION_B_FIRST';
      } else if (lowStarGapPctPoints <= -10) {
        verdict = 'TRIAGE_REGION_A_FIRST';
      } else {
        verdict = 'BALANCED_NO_CLEAR_REGIONAL_SPIKE';
      }
    }

    const output = {
      app_id: input.app_id,
      version_locked: versionLocked,
      locked_version: versionLocked ? verA : null,
      min_sample_required: input.min_sample_per_region,
      verdict,
      low_star_gap_pct_points_b_minus_a: lowStarGapPctPoints,
      region_a: summaryA,
      region_b: summaryB,
      refusal_boundary:
        'Compares only exact same-version recent RSS samples (max 50/region). Refuses triage ranking on version mismatch or thin samples; strips all reviewer author names/PII.',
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
