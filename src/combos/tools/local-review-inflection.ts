import { z } from 'zod';
import { measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const ReviewItemSchema = z.object({
  review_id: z.string().max(120).optional(),
  rating: z.number().min(1).max(5),
  text: z.string().max(600).optional(),
  published_at: z.string().max(60).datetime({ offset: true }),
});

const InputBaseSchema = z.object({
  place_summary: z.object({
    place_id: z.string().max(160).optional(),
    title: z.string().min(1).max(200),
    lifetime_rating: z.number().min(1).max(5),
    lifetime_review_count: z.number().int().min(1),
  }),
  reviews_source_place_id: z.string().max(160).optional().describe('Place ID from the reviews feed for strict identity alignment'),
  reviews_source_title: z.string().max(200).optional().describe('Title from the reviews feed if place_id is absent'),
  recent_reviews: z.array(ReviewItemSchema).max(100).describe('Newest reviews (deduplicated internally; reviewer PII omitted)'),
  min_recent_reviews: z.number().int().min(5).max(30).default(8),
  drop_threshold_stars: z.number().min(0.3).max(2.5).default(0.7),
  min_low_star_count: z.number().int().min(2).max(15).default(3),
  as_of: z.string().datetime({ offset: true }).optional(),
  window_days: z.number().int().min(1).max(365).default(30),
});

function normPlaceTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();
}

export function recentSample<T extends z.infer<typeof ReviewItemSchema>>(reviews: T[], asOf: number, days: number,
  equivalent: (a: T, b: T) => boolean = (a, b) => a.rating === b.rating && a.text?.trim() === b.text?.trim()) {
  const start = asOf - days * 86_400_000;
  const ordered = reviews.map(row => ({ row, time: Date.parse(row.published_at) }))
    .filter(item => item.time >= start && item.time <= asOf).sort((a, b) => b.time - a.time);
  const latest = new Map<string, { row: T; time: number; conflict: boolean }>();
  for (const { row, time } of ordered) {
    const key = row.review_id?.trim() ? 'id:' + row.review_id.trim() :
      ['text', row.rating, time, row.text?.trim().toLowerCase()].join(':');
    const prior = latest.get(key);
    if (!prior) latest.set(key, { row, time, conflict: false });
    // A strictly newer revision supersedes all older ones. At the same
    // instant, incompatible votes or receipts cannot be resolved by order.
    else if (prior.time === time && !prior.conflict) {
      prior.conflict = !equivalent(prior.row, row);
    }
  }
  const unique = [...latest.values()].filter(v => !v.conflict).map(v => v.row);
  return { unique, conflicts: latest.size - unique.length, duplicates: ordered.length - unique.length, outside: reviews.length - ordered.length };
}

export const localReviewInflectionTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'local-review-inflection',
  routePath: '/v1/combos/local-review-inflection',
  mcpName: 'local_review_inflection',
  title: 'Storefront Lifetime Rating vs. Recent Review Cliff Early Warning',
  titleZh: '门店历史总评分 vs 近期差评骤降拐点预警',
  group: 'local-travel-vertical',
  breadth: 'BROAD',
  operator: 'R6_HISTORY_VS_INFLECTION',
  entityKey: 'local_place',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.004,
  latencyTarget: '20-100ms',
  openWorldHint: false,
  description:
    'Detects sudden operational quality cliffs hidden behind high lifetime storefront ratings. Verifies exact Place ID or title identity alignment, deduplicates newest reviews, compares recent mean vs lifetime rating, and flags INSPECT_RECENT_REVIEWS before the public average drops.',
  cognitiveGap:
    'A restaurant, clinic, or hotel with 1,200 reviews at 4.6 stars takes months to lose 0.2 lifetime stars even after management changes collapse service to 2.8 stars.',
  sourcesSummary: ['Deterministic Multi-Source Review Inflection Engine ($0)', 'Optional Monid Google Maps + Reviews Input'],
  tags: ['reviews', 'reputation', 'rating-drop', 'franchise', 'hospitality', 'early-warning'],
  searchKeywords: ['google reviews', 'rating drop', 'reputation', 'hotel', 'restaurant', 'franchise', '差评', '口碑', '门店', '总评分', '预警'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    place_summary: {
      place_id: 'ChIJ_CAFE_99',
      title: 'Harbor Bistro',
      lifetime_rating: 4.6,
      lifetime_review_count: 840,
    },
    as_of: '2026-12-20T00:00:00Z',
    reviews_source_place_id: 'ChIJ_CAFE_99',
    recent_reviews: [
      { review_id: 'rv1', published_at: '2026-12-11T00:00:00Z', rating: 1, text: '45 min wait and cold soup after new owner took over' },
      { review_id: 'rv2', published_at: '2026-12-12T00:00:00Z', rating: 2, text: 'Order wrong twice, noisy and dirty tables' },
      { review_id: 'rv3', published_at: '2026-12-13T00:00:00Z', rating: 1, text: 'Overcharged on bill, rude host' },
      { review_id: 'rv4', published_at: '2026-12-14T00:00:00Z', rating: 4, text: 'Good drinks, slow kitchen' },
      { review_id: 'rv5', published_at: '2026-12-15T00:00:00Z', rating: 2, text: 'Portions shrank dramatically' },
      { review_id: 'rv6', published_at: '2026-12-16T00:00:00Z', rating: 5, text: 'Nice patio view' },
      { review_id: 'rv7', published_at: '2026-12-17T00:00:00Z', rating: 3, text: 'Used to be much better last year' },
      { review_id: 'rv8', published_at: '2026-12-18T00:00:00Z', rating: 2, text: 'Waited 30 minutes for check' },
    ],
  },
  outputExample: {
    verdict: 'INSPECT_RECENT_REVIEWS',
    lifetime_rating: 4.6,
    recent_mean_rating: 2.5,
    rating_delta_recent_minus_lifetime: -2.1,
  },
  scenarios: [
    {
      taskSlug: 'detect-storefront-recent-review-cliff',
      title: 'Detect whether a high-rated storefront is suffering a sudden recent low-star cliff',
      searchIntentQuery: 'detect recent negative review drop hidden behind high lifetime rating',
      summary: 'Flags franchises or venues whose newest reviews plunge >=0.7 stars below lifetime rating.',
      payload: {
        place_summary: {
          place_id: 'ChIJ_CAFE_99',
          title: 'Harbor Bistro',
          lifetime_rating: 4.6,
          lifetime_review_count: 840,
        },
        as_of: '2026-12-20T00:00:00Z',
        reviews_source_place_id: 'ChIJ_CAFE_99',
        recent_reviews: [
          { review_id: 'rv1', published_at: '2026-12-11T00:00:00Z', rating: 1, text: '45 min wait and cold soup' },
          { review_id: 'rv2', published_at: '2026-12-12T00:00:00Z', rating: 2, text: 'Order wrong twice' },
          { review_id: 'rv3', published_at: '2026-12-13T00:00:00Z', rating: 1, text: 'Overcharged on bill' },
          { review_id: 'rv4', published_at: '2026-12-14T00:00:00Z', rating: 4, text: 'Good drinks, slow kitchen' },
          { review_id: 'rv5', published_at: '2026-12-15T00:00:00Z', rating: 2, text: 'Portions shrank dramatically' },
          { review_id: 'rv6', published_at: '2026-12-16T00:00:00Z', rating: 5, text: 'Nice patio view' },
          { review_id: 'rv7', published_at: '2026-12-17T00:00:00Z', rating: 3, text: 'Used to be much better' },
          { review_id: 'rv8', published_at: '2026-12-18T00:00:00Z', rating: 2, text: 'Waited 30 minutes for check' },
        ],
      },
    },
  ],
  async execute(input, ctx) {
    const pId = input.place_summary.place_id?.trim() ?? '';
    const rId = input.reviews_source_place_id?.trim() ?? '';
    let identityAligned = false;
    let identityMethod: 'PLACE_ID_EXACT' | 'TITLE_EXACT' | 'UNALIGNED' = 'UNALIGNED';

    if (pId && rId) {
      if (pId === rId) {
        identityAligned = true;
        identityMethod = 'PLACE_ID_EXACT';
      }
    } else if (input.reviews_source_title) {
      if (normPlaceTitle(input.place_summary.title) === normPlaceTitle(input.reviews_source_title)) {
        identityAligned = true;
        identityMethod = 'TITLE_EXACT';
      }
    } else if (!rId && !input.reviews_source_title) {
      // Single-source bundle explicitly bound by caller when no conflicting secondary source metadata supplied
      identityAligned = true;
      identityMethod = pId ? 'PLACE_ID_EXACT' : 'TITLE_EXACT';
    }

    if (!identityAligned) {
      const output = {
        verdict: 'REFUSE_PLACE_IDENTITY_MISMATCH',
        identity_alignment: identityMethod,
        place_title: input.place_summary.title,
        lifetime_rating: input.place_summary.lifetime_rating,
        refusal_boundary:
          'Place ID or exact normalized venue title disagreed between summary and reviews feed; refused inflection alert to prevent blaming the wrong branch.',
        meta: { operator: 'R6_HISTORY_VS_INFLECTION', upstream_cost_usd: 0, evaluated_at: ctx.nowIso() },
      };
      return { output, upstreamCostUsd: 0, responseBytes: measureJsonBytes(output) };
    }

    const { unique: uniqueReviews, duplicates: duplicatesRemoved, outside } =
      recentSample(input.recent_reviews, Date.parse(input.as_of ?? ctx.nowIso()), input.window_days);

    if (uniqueReviews.length < input.min_recent_reviews) {
      const output = {
        verdict: 'REFUSE_INSUFFICIENT_RECENT_SAMPLE',
        identity_alignment: identityMethod,
        place_title: input.place_summary.title,
        unique_recent_reviews: uniqueReviews.length,
        min_required: input.min_recent_reviews,
        duplicates_removed: duplicatesRemoved,
        outside_window: outside,
        refusal_boundary: `Requires at least ${input.min_recent_reviews} unique newest reviews before flagging a rating cliff.`,
        meta: { operator: 'R6_HISTORY_VS_INFLECTION', upstream_cost_usd: 0, evaluated_at: ctx.nowIso() },
      };
      return { output, upstreamCostUsd: 0, responseBytes: measureJsonBytes(output) };
    }

    const meanRecent = uniqueReviews.reduce((acc, r) => acc + r.rating, 0) / uniqueReviews.length;
    const lowStarReviews = uniqueReviews.filter((r) => r.rating <= 2);
    const delta = meanRecent - input.place_summary.lifetime_rating;

    const cliffDetected =
      delta <= -input.drop_threshold_stars && lowStarReviews.length >= input.min_low_star_count;

    const verdict = cliffDetected
      ? 'INSPECT_RECENT_REVIEWS'
      : delta >= 0.4
        ? 'RECENT_TREND_IMPROVING'
        : 'STABLE_NO_CLIFF_DETECTED';

    // Keep no reviewer names/handles; excerpt only anonymized text snippets
    const lowStarSnippets = lowStarReviews
      .map((r) => (r.text ?? '').trim().slice(0, 140))
      .filter(Boolean)
      .slice(0, 5);

    const output = {
      verdict,
      identity_alignment: identityMethod,
      place_id: pId || null,
      place_title: input.place_summary.title,
      lifetime_rating: input.place_summary.lifetime_rating,
      lifetime_review_count: input.place_summary.lifetime_review_count,
      unique_recent_reviews: uniqueReviews.length,
      duplicates_removed: duplicatesRemoved,
      outside_window: outside,
      recent_mean_rating: roundNum(meanRecent, 2),
      rating_delta_recent_minus_lifetime: roundNum(delta, 2),
      recent_low_star_1_2_count: lowStarReviews.length,
      recent_low_star_share_pct: roundNum((lowStarReviews.length / uniqueReviews.length) * 100, 1),
      low_star_snippets: lowStarSnippets,
      refusal_boundary:
        'Flags statistical divergence between recent review sample and lifetime rating only; verify operational root cause before penalizing a branch.',
      meta: {
        operator: 'R6_HISTORY_VS_INFLECTION',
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
