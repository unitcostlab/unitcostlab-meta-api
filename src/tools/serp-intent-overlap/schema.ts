import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { canonicalizeComparisonUrl } from '../../core/text-extract.js';

const webUrl = z.string().trim().url().max(600).refine(raw => {
  const u = URL.parse(raw);
  return Boolean(u && /^https?:$/.test(u.protocol) && !u.username && !u.password);
}, 'Provide HTTP(S) result URLs without embedded credentials.');
const ranking = z.array(webUrl).min(1).max(20);
const metric = z.number().int().nonnegative().max(1e12);

export const SerpQuerySetSchema = z.strictObject({
  keyword: z.string().trim().min(1).max(160).describe('Target search keyword or query.'),
  urls: ranking.describe('Organic URLs in rank order, highest first. Use the same engine, market, language, device and date for all queries.'),
  comparison_urls: ranking.optional().describe('Second ranked sample, e.g. a different date or engine. Supply for every query. Disagreement puts that pair on hold.'),
  search_performance: z.array(z.strictObject({
    page: webUrl, clicks: metric, impressions: metric.optional(),
  })).max(10).optional().describe('Optional first-party page totals for this query, e.g. Search Console. Use one date range and filters, include the leading pages. Supply for all queries with site_domain. [] means no data. Never sent upstream.'),
});

export const SerpIntentOverlapInputBaseSchema = z.strictObject({
  response_detail: z.enum(['auto', 'full']).default('auto')
    .describe('Auto returns all pair scores in compact_pairs for large batches. Full keeps the expanded pairwise_matrix and URL samples.'),
  web_check: z.strictObject({
    country_code: z.string().toUpperCase().regex(/^[A-Z]{2}$/),
    language_code: z.string().toLowerCase().regex(/^[a-z]{2,3}$/),
  }).optional().describe('Optional live second sample via TinyFish web search, 2–4 keywords. Sends only the keywords and locale through Monid. Requires a configured host. Does not replace the primary engine ranking.'),
  site_domain: z.string().trim().max(253).refine(value => !/[\s\/?#@:]/.test(value) && Boolean(normalizePublicDomain(value)),
    'Use a bare public domain.').optional().describe('Optional domain you control. Identify which existing page ranks for most terms in each cluster, including subdomains. No request is made.'),
  queries: z
    .array(SerpQuerySetSchema)
    .min(2)
    .max(15)
    .describe('2–15 keyword SERP result sets to cross-compare and cluster.'),
  merge_threshold: z
    .number()
    .finite()
    .min(0.1)
    .max(0.95)
    .optional()
    .default(0.35)
    .describe('Exact-URL Jaccard threshold at or above which two keywords share one target page.'),
  split_threshold: z
    .number()
    .finite()
    .min(0)
    .max(0.5)
    .optional()
    .default(0.1)
    .describe('Exact-URL Jaccard threshold at or below which two keywords require separate pages.'),
  min_urls_per_query: z
    .number()
    .int()
    .min(2)
    .max(10)
    .optional()
    .default(5)
    .describe('Minimum unique valid URLs per query required before recommending merge/split (otherwise abstains).'),
});

export const SerpIntentOverlapInputSchema = SerpIntentOverlapInputBaseSchema.superRefine((val, ctx) => {
  const keys = new Set<string>();
  const comparing = Boolean(val.queries[0]?.comparison_urls);
  const traffic = val.queries.some(q => q.search_performance !== undefined);
  const domain = val.site_domain && normalizePublicDomain(val.site_domain);
  if (traffic && !domain) ctx.addIssue({
    code: 'custom', path: ['site_domain'], message: 'search_performance requires the site you control.',
  });
  if (val.web_check && (comparing || val.queries.length > 4)) ctx.addIssue({
    code: 'custom', path: ['web_check'], message: 'Use web_check for 2–4 queries without comparison_urls.',
  });
  val.queries.forEach((q, i) => {
    const key = q.keyword.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
    if (keys.has(key)) ctx.addIssue({ code: 'custom', path: ['queries', i, 'keyword'], message: 'Use distinct keywords.' });
    keys.add(key);
    if (Boolean(q.comparison_urls) !== comparing) ctx.addIssue({
      code: 'custom', path: ['queries', i, 'comparison_urls'], message: 'Provide a second sample for all queries or none.',
    });
    const path = ['queries', i, 'search_performance'];
    if (traffic && !q.search_performance) ctx.addIssue({
      code: 'custom', path, message: 'Supply page totals for every query. Use [] for missing data.',
    });
    const pages = new Set<string>();
    q.search_performance?.forEach(({ page, clicks, impressions }, j) => {
      const normalized = canonicalizeComparisonUrl(page);
      if (!normalized || !domain || (normalized.host !== domain && !normalized.host.endsWith('.' + domain)) ||
          pages.has(normalized.canonicalUrl)) {
        ctx.addIssue({ code: 'custom', path: [...path, j, 'page'], message: 'Use one row per distinct page on site_domain.' });
      } else pages.add(normalized.canonicalUrl);
      if (impressions !== undefined && clicks > impressions) ctx.addIssue({
        code: 'custom', path: [...path, j, 'clicks'], message: 'Clicks cannot exceed impressions.',
      });
    });
  });
  if (val.split_threshold >= val.merge_threshold) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['split_threshold'],
      message: 'split_threshold must be strictly less than merge_threshold.',
    });
  }
});

export type SerpIntentOverlapInput = z.infer<typeof SerpIntentOverlapInputSchema>;

const indexes = z.array(z.number().int().min(0).max(14)).max(15);
const clickCounts = z.array(z.number().int().nonnegative().nullable()).max(15);
const siteEvidence = z.object({
  tied_clusters: indexes,
  changed_target_clusters: indexes,
  comparison_target_rows: z.array(z.array(z.number().int().min(0).max(19)).length(2).nullable()).max(15).optional()
    .describe('For each changed cluster in order, [query index, comparison_urls index] of the new target, or null when no candidate remains. Supplied comparisons only.'),
  shared_target_clusters: indexes,
  performance: z.object({
    target_clicks: clickCounts, other_clicks: clickCounts,
    leading_page_indexes: z.array(z.number().int().min(0).max(9).nullable()).max(15),
    conflicting_queries: indexes, inconclusive_queries: indexes,
  }).optional().describe('Per query in request order. Positive unique click leader indexes refer to search_performance. Missing values are null, never inferred zeros. Only supplied rows are compared.'),
}).describe('Zero-based indexes into clusters. A tie, changed or missing comparison target, one URL proposed for different clusters or unresolved page traffic requires review before redirects.');

export const SerpDecisionSchema = z.object({
  action: z.enum(['CONSOLIDATE', 'KEEP_SEPARATE', 'REVIEW_BOUNDARIES', 'COLLECT_MORE_RESULTS']),
  held_keywords: z.array(z.string()).describe('No page is recommended yet for these keywords.'),
  cross_cluster_merge_pairs: z.number().int().nonnegative().describe('Merge edges held apart because not every pair in their union agrees.'),
  unstable_pairs: z.number().int().nonnegative(),
  comparison_used: z.boolean(),
  comparison_source: z.enum(['NONE', 'SUPPLIED', 'TINYFISH_WEB', 'HOST_WEB']),
  site_evidence: siteEvidence.optional(),
});
export const SerpPairReasonSchema = z.enum(['TOO_FEW_URLS', 'TOP_RESULTS_DISAGREE', 'SAMPLE_DISAGREEMENT', 'URL_OVERLAP',
  'DEPTH_SENSITIVE', 'OWN_SITE_SENSITIVE']);
export const SerpRecommendationSchema = z.enum([
  'MERGE_INTO_ONE_PAGE', 'MANUAL_REVIEW_HYBRID_INTENT', 'SPLIT_SEPARATE_PAGES', 'INSUFFICIENT_SAMPLE',
]);
export const CompactPairsSchema = z.strictObject({
  columns: z.array(z.string()).length(13),
  reasons: z.array(SerpPairReasonSchema),
  recommendations: z.array(SerpRecommendationSchema),
  rows: z.array(z.array(z.number().finite().nonnegative().nullable()).length(13)).min(1).max(105),
}).describe('Replaces pairwise_matrix when compacted. Query indexes refer to the request. Recommendation and reason indexes refer to the tables here. All indexes are zero-based.');

export interface SerpPairwiseComparison {
  keyword_a: string;
  keyword_b: string;
  valid_urls_a: number;
  valid_urls_b: number;
  shared_exact_urls_count: number;
  exact_url_jaccard: number;
  host_jaccard: number;
  top3_shared: number;
  reason: z.infer<typeof SerpPairReasonSchema>;
  comparison_jaccard?: number;
  comparison_shared_exact_urls_count?: number;
  comparison_top3_shared?: number;
  recommendation: z.infer<typeof SerpRecommendationSchema>;
  shared_urls_sample: string[];
}

export interface SerpIntentCluster {
  cluster_id: string;
  recommended_primary_keyword: string;
  keywords: string[];
  avg_internal_jaccard: number;
  min_internal_jaccard: number;
  site_match?: {
    candidate_url: string;
    keywords_covered: number;
    competing_urls: number;
    best_rank: number;
    selection_tied: boolean;
    competing_pages?: { url: string; keywords_covered: number; best_rank: number }[];
  };
  page_strategy: 'SINGLE_CANONICAL_PAGE' | 'DEDICATED_STANDALONE_PAGE';
}

export interface SerpIntentOverlapOutput {
  decision: z.infer<typeof SerpDecisionSchema>;
  meta: {
    rules_version: string;
    latency_ms: number;
    merge_threshold: number;
    split_threshold: number;
    min_urls_per_query: number;
    valid_urls_by_query: number[];
    comparison_valid_urls_by_query?: number[];
    tracking_params_stripped_count: number;
    compacted?: boolean;
    full_response_bytes?: number;
    input_references?: boolean;
    omitted_fields?: string[];
    full_response_hint?: string;
  };
  verdict: 'MERGE_OPPORTUNITIES_FOUND' | 'DISTINCT_INTENTS_SPLIT' | 'HYBRID_REVIEW_NEEDED' | 'INSUFFICIENT_SAMPLE';
  summary: {
    total_keywords: number;
    total_pairs_compared: number;
    recommended_page_clusters: number;
    merge_pairs_count: number;
    review_pairs_count: number;
    split_pairs_count: number;
    abstained_pairs_count: number;
  };
  clusters: SerpIntentCluster[];
  pairwise_matrix: SerpPairwiseComparison[];
  compact_pairs?: z.infer<typeof CompactPairsSchema>;
}

export const SERP_INTENT_OVERLAP_SEO_METADATA = {
  slug: 'serp-intent-overlap',
  routePath: '/v1/serp-intent-overlap',
  mcpName: 'analyze_serp_intent_overlap',
  title: 'SERP Intent Overlap & Keyword Merge vs. Split Clustering API',
  creditsPerCall: 4,
  priceUsd: Number((4 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Plan pages for 2–15 SEO queries. Compare exact URL and host overlap, top results, matched ranking depth and a second sample. Every pair must agree to share a page. Add site_domain and optional search_performance page clicks to flag conflicting targets before consolidating. Inspect decision.action and held_keywords. Offline unless web_check requests a second source for 2–4 queries.',
  tags: [
    'seo',
    'serp-clustering',
    'keyword-clustering',
    'keyword-intent',
    'search-intent',
    'seo-architecture',
    'programmatic-seo',
    'url-overlap',
    'content-ops',
    'cannibalization',
  ],
  inputExample: {
    merge_threshold: 0.35,
    split_threshold: 0.1,
    min_urls_per_query: 5,
    queries: [
      {
        keyword: 'china to us tariff calculator',
        urls: [
          'https://hts.usitc.gov/search?utm_source=google',
          'https://api.unitcostlab.com/tools/cn-us-landed-cost',
          'https://www.trade.gov/tariff-tools',
          'https://www.cbp.gov/trade/programs-administration/determining-duty-rates',
          'https://www.flexport.com/glossary/landed-cost/',
          'https://www.shopify.com/blog/landed-cost',
        ],
      },
      {
        keyword: 'import duty calculator china to usa',
        urls: [
          'https://hts.usitc.gov/search',
          'https://api.unitcostlab.com/tools/cn-us-landed-cost?gclid=abc123',
          'https://www.trade.gov/tariff-tools',
          'https://www.cbp.gov/trade/programs-administration/determining-duty-rates',
          'https://www.simplyduty.com/import-calculator/',
          'https://www.freightos.com/freight-resources/customs-duty-calculator/',
        ],
      },
      {
        keyword: 'amazon fba box size limits 2026',
        urls: [
          'https://sellercentral.amazon.com/help/hub/reference/G201105770',
          'https://api.unitcostlab.com/tools/packaging-fee-cliff',
          'https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates.page',
          'https://www.fedex.com/en-us/shipping/rate-changes.html',
          'https://www.junglescout.com/resources/articles/amazon-fba-fees/',
          'https://www.helium10.com/blog/amazon-fba-size-tiers/',
        ],
      },
    ],
  },
} as const;
