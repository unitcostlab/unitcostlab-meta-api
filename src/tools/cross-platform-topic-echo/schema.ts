import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';
import { isValidIsoDate } from '../../core/temporal-rules.js';

const term = z.string().trim().min(2).regex(/[\p{L}\p{N}]/u, 'Provide a meaningful word or phrase.');
const day = z.string().refine(isValidIsoDate, 'Use a real YYYY-MM-DD date.');

export const PlatformContentItemSchema = z.strictObject({
  platform: z.string().trim().min(1).max(40).describe('Source platform, e.g. reddit, youtube, tiktok, x, news.'),
  id: z.string().trim().min(1).max(120).optional(),
  author_key: z.string().trim().min(1).max(80).optional().describe('Opaque, batch-local key. Reuse across platforms only when the same author is confirmed. No handles or personal data.'),
  origin_id: z.string().trim().min(1).max(120).optional().describe('Same opaque ID for syndicated copies, translations or reposts of a single source across sites. Do not send author identities.'),
  title: z.string().trim().min(2).max(300),
  snippet: z.string().max(1500).optional(),
  url: z.string().trim().url().max(600).optional(),
  engagement: z.number().finite().min(0).max(1e9).optional().default(1),
  published_at: z.string().trim().max(40).optional(),
});

export const TopicDefinitionSchema = z.strictObject({
  topic_id: z.string().trim().min(1).max(60).optional(),
  label: z.string().trim().min(1).max(100).describe('Human-readable topic/theme name.'),
  aliases: z
    .array(term.max(80))
    .min(1)
    .max(15)
    .describe('Synonyms, phrases, or variants representing this topic across platforms.'),
});

export const CrossPlatformTopicEchoInputBaseSchema = z.strictObject({
  response_detail: z.enum(['auto', 'full']).default('auto')
    .describe('Auto keeps large batches under 12 KiB using sample indexes and, if needed, compact_topics. Full retains the expanded topics array.'),
  anchor_terms: z
    .array(term.max(60))
    .max(10)
    .optional()
    .describe('Optional product/category anchor terms; when provided, only items mentioning at least one anchor count.'),
  topics: z
    .array(TopicDefinitionSchema)
    .min(1)
    .max(20)
    .optional()
    .describe('Candidate topics with alias/synonym arrays. If omitted, recurring multi-platform keywords are auto-discovered.'),
  min_platforms_for_echo: z.number().int().min(2).max(5).optional().default(2),
  min_items_per_platform: z.number().int().min(1).max(20).optional().default(1)
    .describe('Required independent matches on each qualifying platform. Set to 2 or more to require repetition.'),
  require_known_authors: z.boolean().optional()
    .describe('Count only records with an author key after deduplication. Use anonymous keys, never personal details.'),
  min_distinct_days_per_platform: z.number().int().min(2).max(20).optional()
    .describe('Require independent matches on this many different UTC dates per platform. Missing dates are excluded. Each known author counts on their first matching date only.'),
  window: z.strictObject({ from: day, to: day }).optional()
    .describe('Inclusive UTC publication dates. Missing or ambiguous timestamps are excluded and counted separately.'),
  items: z
    .array(PlatformContentItemSchema)
    .min(1)
    .max(120)
    .optional()
    .describe('Multi-platform post/video/thread batch for deterministic offline deduplication and echo scoring.'),
  live_social_query: z.string().trim().min(2).max(120).optional()
    .describe('Opt in to the configured sample, e.g. Monid SFT Reddit, YouTube and TikTok or up to three host-authorized sources. Only this query is sent. Up to 10 posts per source.'),
  live_reddit_query: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .optional()
    .describe('Reddit-only search. Requires host-authorized access. No automatic fallback to other sources.'),
});

export const CrossPlatformTopicEchoInputSchema = CrossPlatformTopicEchoInputBaseSchema.superRefine((val, ctx) => {
  if (val.window && val.window.from > val.window.to) ctx.addIssue({
    code: 'custom', path: ['window'], message: 'from must be on or before to.',
  });
  if (val.window && val.min_distinct_days_per_platform &&
      (Date.parse(val.window.to) - Date.parse(val.window.from)) / 86400000 + 1 < val.min_distinct_days_per_platform) {
    ctx.addIssue({ code: 'custom', path: ['min_distinct_days_per_platform'], message: 'Need a wider UTC date window.' });
  }
  const ids = val.topics?.map((t, i) => t.topic_id ?? 'topic-' + (i + 1));
  if (ids && new Set(ids).size !== ids.length) ctx.addIssue({
    code: 'custom', path: ['topics'], message: 'Use unique topic IDs, including generated topic-N IDs.',
  });
  if (val.live_social_query && val.live_reddit_query) ctx.addIssue({
    code: 'custom', path: ['live_social_query'], message: 'The social search already includes Reddit. Choose one live mode.',
  });
  if (!val.items?.length && !val.live_reddit_query && !val.live_social_query) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['items'],
      message: 'Provide items[], live_reddit_query or live_social_query.',
    });
  }
});

export type PlatformContentItem = z.infer<typeof PlatformContentItemSchema>;
export type TopicDefinition = z.infer<typeof TopicDefinitionSchema>;
export type CrossPlatformTopicEchoInput = z.infer<typeof CrossPlatformTopicEchoInputSchema>;

export const TopicDecisionSchema = z.object({
  action: z.enum(['SHORTLIST_FOR_RESEARCH', 'VERIFY_REPETITION', 'EXPAND_SAMPLE', 'REVIEW_SYNDICATION', 'NO_MATCH']),
  topic_id: z.string().nullable(),
  evidence_item_indexes: z.array(z.number().int().min(0).max(119)).max(120).optional()
    .describe('All independent input rows counted for the leading topic. Zero-based. Excludes upstream items.'),
  supporting_platforms: z.array(z.string()),
  supporting_platform_indexes: z.array(z.number().int().nonnegative()).optional()
    .describe('Replaces supporting_platforms if names would exceed the budget. Indexes into summary.distinct_platforms.'),
  repeated_platforms: z.number().int().nonnegative().describe('Platforms with at least two qualifying independent observations.'),
  required_platforms: z.number().int().positive(),
  required_items_per_platform: z.number().int().positive(),
  sample_check: z.object({
    require_known_authors: z.boolean(),
    required_distinct_days: z.number().int().min(0).max(20),
    distinct_days: z.array(z.number().int().nonnegative()).max(123).optional()
      .describe('Leading topic, in summary.distinct_platforms order. One first qualifying date per known author.'),
    repeated_platforms_with_known_authors: z.number().int().nonnegative(),
    minimum_additional_items: z.number().int().nonnegative()
      .describe('Best-case shortfall to a shortlist for this topic. Assumes new independent matches on the required platforms and dates.'),
  }).optional(),
});
export const TopicClassificationSchema = z.enum([
  'CROSS_PLATFORM_CONFIRMED', 'BELOW_THRESHOLD', 'SINGLE_PLATFORM_ECHO', 'NO_SIGNAL',
]);
const index = z.number().int().nonnegative();
export const CompactTopicsSchema = z.strictObject({
  columns: z.array(z.string()).length(10),
  classifications: z.array(TopicClassificationSchema),
  rows: z.array(z.array(z.number().finite().nonnegative().nullable()).length(10)).min(1).max(20),
  platform_counts: z.array(z.array(index).max(123)).max(20),
  sample_indexes: z.array(z.array(index.max(119)).max(3)).max(20),
  discovered_labels: z.array(z.string()).max(10).optional(),
}).describe('Ranked table replacing topics for large batches. topic_index refers to request topics or discovered_labels (auto- IDs). classification_index uses classifications. Each platform_counts row follows summary.distinct_platforms. Sample indexes refer only to input items. Indexes start at zero.');

export interface TopicEchoRow {
  distinct_known_authors?: number;
  unknown_author_items?: number;
  shared_author_items_excluded?: number;
  topic_id: string;
  label: string;
  classification: z.infer<typeof TopicClassificationSchema>;
  platform_count: number;
  platforms: string[];
  matched_items_count: number;
  per_platform_counts: Record<string, number>;
  weighted_echo_score: number;
  matched_aliases: string[];
  sample_titles: string[];
  sample_indexes: number[];
  qualifying_platforms: number;
  repeated_platforms: number;
}

export interface CrossPlatformTopicEchoOutput {
  meta: {
    rules_version: string;
    latency_ms: number;
    live_reddit_used: boolean;
    live_source?: 'reddit_oauth' | 'host_reddit' | 'monid_sft' | 'host_social';
    live_counts?: Record<string, number>;
    cache_hit: boolean;
    compacted?: boolean;
    full_response_bytes?: number;
    input_references?: boolean;
    omitted_fields?: string[];
    full_response_hint?: string;
  };
  verdict: 'CROSS_PLATFORM_SIGNALS_FOUND' | 'SINGLE_PLATFORM_ONLY' | 'NO_RECURRING_SIGNAL' | 'INSUFFICIENT_PLATFORM_SUPPORT';
  decision: z.infer<typeof TopicDecisionSchema>;
  summary: {
    raw_items_count: number;
    deduped_items_count: number;
    duplicates_removed: number;
    syndicated_groups_excluded: number;
    outside_window: number;
    undated_excluded: number;
    anchor_filtered_out: number;
    unknown_author_excluded?: number;
    distinct_platforms: string[];
    confirmed_cross_platform_topics: number;
    single_platform_topics: number;
  };
  topics: TopicEchoRow[];
  compact_topics?: z.infer<typeof CompactTopicsSchema>;
}

export const CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA = {
  slug: 'cross-platform-topic-echo',
  routePath: '/v1/cross-platform-topic-echo',
  mcpName: 'analyze_cross_platform_topics',
  title: 'Cross-Platform Topic Echo & Independent Signal Check',
  creditsPerCall: 4,
  priceUsd: Number((4 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Prioritize topics for research across platforms. Excludes reposts and confirmed cross-posting authors. Check independent repetition across UTC dates, require known authors or see how many additional observations are needed. Offline by default. Optional live_social_query for Monid Reddit, YouTube and TikTok or host-authorized sources, live_reddit_query for authorized Reddit. Mentions do not establish sentiment, sales or purchase intent.',
  tags: [
    'content-research',
    'social-listening',
    'trend-validation',
    'audience-research',
    'pain-point-discovery',
    'deduplication',
    'social-signals',
    'reddit',
    'youtube',
    'tiktok',
    'topic-clustering',
  ],
  inputExample: {
    anchor_terms: ['standing desk', 'desk'],
    min_platforms_for_echo: 2,
    topics: [
      {
        topic_id: 'wobble-stability',
        label: 'High-height wobble & stability complaints',
        aliases: ['wobble', 'shaky', 'stability', 'dual motor wobble'],
      },
      {
        topic_id: 'cable-management',
        label: 'Under-desk cable management pain',
        aliases: ['cable tray', 'cable management', 'wire clutter'],
      },
      {
        topic_id: 'rgb-led-strip',
        label: 'RGB desk lighting aesthetic',
        aliases: ['rgb strip', 'led backlight', 'neon desk'],
      },
    ],
    items: [
      {
        platform: 'reddit',
        id: 'rd-101',
        title: 'Why does every 2-leg standing desk wobble at 45 inches?',
        url: 'https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/?utm_source=share',
        engagement: 420,
      },
      {
        platform: 'reddit',
        id: 'rd-101-dup',
        title: 'Why does every 2-leg standing desk wobble at 45 inches?',
        url: 'https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/',
        engagement: 420,
      },
      {
        platform: 'youtube',
        id: 'yt-202',
        title: '4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements',
        engagement: 18500,
      },
      {
        platform: 'tiktok',
        id: 'tt-303',
        title: 'Fixing shaky standing desk monitor wobble in 60 seconds',
        engagement: 9400,
      },
      {
        platform: 'reddit',
        id: 'rd-104',
        title: 'Best under-desk cable tray for standing desk wire clutter',
        engagement: 195,
      },
      {
        platform: 'youtube',
        id: 'yt-205',
        title: 'Clean Standing Desk Cable Management Guide (2026)',
        engagement: 12000,
      },
      {
        platform: 'tiktok',
        id: 'tt-306',
        title: 'Cozy RGB strip desk setup glow-up',
        engagement: 45000,
      },
    ],
  },
} as const;
