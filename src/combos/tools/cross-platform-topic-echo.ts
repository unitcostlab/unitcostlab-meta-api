import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const SocialItemSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().min(2).max(400),
  url: z.string().max(1000).optional(),
});

const PlatformBatchSchema = z.object({
  platform: z.enum(['reddit', 'youtube', 'tiktok', 'x', 'hackernews']),
  items: z.array(SocialItemSchema).max(100),
});

const InputBaseSchema = z.object({
  anchor_topic: z
    .string()
    .min(2)
    .max(120)
    .describe('Core anchor keyword/product/topic that every matched item must mention (e.g. "espresso", "notion")'),
  candidate_themes: z
    .array(
      z.object({
        theme: z.string().min(2).max(80),
        keywords: z.array(z.string().min(2).max(60)).min(1).max(10),
      }),
    )
    .min(1)
    .max(20)
    .describe('Candidate sub-themes and their matching trigger keywords to test for cross-platform echo'),
  platform_batches: z
    .array(PlatformBatchSchema)
    .min(2)
    .max(5)
    .optional()
    .describe('Caller-supplied sampled items from >=2 platforms ($0 upstream). If omitted, uses Monid free SFT search routes.'),
  min_platforms: z.number().int().min(2).max(5).default(2),
  min_total_hits: z.number().int().min(2).max(20).default(2),
});

function normTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();
}

function extractSftItems(output: unknown): Array<{ id?: string; title: string }> {
  const arr = Array.isArray(output)
    ? output
    : ((output as { items?: unknown[]; results?: unknown[]; posts?: unknown[]; videos?: unknown[] })?.items ??
        (output as { results?: unknown[] })?.results ??
        (output as { posts?: unknown[] })?.posts ??
        (output as { videos?: unknown[] })?.videos ??
        []);
  return (arr as Array<Record<string, unknown>>)
    .slice(0, 40)
    .map((r) => ({
      id: typeof r.id === 'string' || typeof r.id === 'number' ? String(r.id) : undefined,
      title: String(r.title ?? r.desc ?? r.description ?? r.text ?? '').slice(0, 360),
    }))
    .filter((i) => i.title.length >= 2);
}

export const crossPlatformTopicEchoTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'cross-platform-topic-echo',
  routePath: '/v1/combos/cross-platform-topic-echo',
  mcpName: 'cross_platform_topic_echo',
  title: 'Cross-Platform Topic Echo Validator (Reddit × YouTube × TikTok)',
  titleZh: '跨三平台（Reddit × YouTube × TikTok）独立共现选题验真',
  group: 'broad-growth-seo',
  breadth: 'BROAD',
  operator: 'R5_CROSS_PLATFORM_ECHO',
  entityKey: 'social_topic',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.004,
  latencyTarget: '30-2000ms',
  openWorldHint: true,
  description:
    'Deduplicates posts/videos by ID and normalized title within each platform, checks anchor-topic relevance, and validates which sub-themes repeat independently across at least 2 platforms rather than being single-platform noise.',
  cognitiveGap:
    'Single-platform viral anomalies mislead content teams; requiring deduplicated repetition across independent platforms filters out one-off noise.',
  sourcesSummary: ['Caller Multi-Platform Snapshots ($0) or Optional Monid sft:/free/{reddit,youtube,tiktok}/search ($0)'],
  tags: ['reddit', 'youtube', 'tiktok', 'topic-validation', 'content', 'cross-platform'],
  searchKeywords: ['reddit', 'youtube', 'tiktok', 'topic', 'trend', 'content', 'echo', '选题', '跨平台', '共现', '爆款', '话题'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    anchor_topic: 'espresso',
    candidate_themes: [
      { theme: 'grinder_dial_in', keywords: ['grinder', 'grind size', 'dial in', 'channeling'] },
      { theme: 'descaling_maintenance', keywords: ['descale', 'scale', 'boiler', 'gasket'] },
    ],
    platform_batches: [
      {
        platform: 'reddit',
        items: [
          { id: 'r1', title: 'Espresso channeling fix: dial in your grinder finer' },
          { id: 'r2', title: 'Espresso channeling fix: dial in your grinder finer' },
        ],
      },
      {
        platform: 'youtube',
        items: [
          { id: 'y1', title: 'How to dial in espresso grind size in 60 seconds' },
          { id: 'y2', title: 'Complete espresso machine descale guide' },
        ],
      },
      {
        platform: 'tiktok',
        items: [{ id: 't1', title: 'Stop espresso channeling with better grinder calibration' }],
      },
    ],
  },
  outputExample: {
    anchor_topic: 'espresso',
    validated_themes_count: 1,
  },
  scenarios: [
    {
      taskSlug: 'validate-cross-platform-content-themes',
      title: 'Validate which sub-topics independently repeat across Reddit, YouTube & TikTok',
      searchIntentQuery: 'validate recurring content topics across Reddit YouTube TikTok',
      summary: 'Deduplicates posts per platform and filters sub-topics echoed across >=2 independent channels.',
      payload: {
        anchor_topic: 'espresso',
        candidate_themes: [
          { theme: 'grinder_dial_in', keywords: ['grinder', 'grind size', 'dial in', 'channeling'] },
          { theme: 'descaling_maintenance', keywords: ['descale', 'scale', 'boiler', 'gasket'] },
        ],
        platform_batches: [
          {
            platform: 'reddit',
            items: [{ id: 'r1', title: 'Espresso channeling fix: dial in your grinder finer' }],
          },
          {
            platform: 'youtube',
            items: [
              { id: 'y1', title: 'How to dial in espresso grind size in 60 seconds' },
              { id: 'y2', title: 'Complete espresso machine descale guide' },
            ],
          },
          {
            platform: 'tiktok',
            items: [{ id: 't1', title: 'Stop espresso channeling with better grinder calibration' }],
          },
        ],
      },
    },
  ],
  async execute(input, ctx) {
    const guard = ctx.createCostGuard(this.upstreamCostCapUsd, this.priceUsd);
    let batches = input.platform_batches;

    if (!batches) {
      if (!ctx.runMonid) {
        throw new ComboUpstreamError(
          'PLATFORM_BATCHES_OR_MONID_REQUIRED',
          'Provide platform_batches ($0 upstream) or configure MONID_API_KEY to fetch free SFT Reddit/YouTube/TikTok search. Zero charge applied.',
        );
      }
      const targets: Array<{ platform: 'reddit' | 'youtube' | 'tiktok'; endpoint: string }> = [
        { platform: 'reddit', endpoint: '/free/reddit/search' },
        { platform: 'youtube', endpoint: '/free/youtube/search' },
        { platform: 'tiktok', endpoint: '/free/tiktok/search' },
      ];
      const settled = await Promise.all(
        targets.map(async (t) => {
          const res = await ctx.runMonid!(
            { provider: 'sft', endpoint: t.endpoint, input: { query: input.anchor_topic }, maxCostUsd: 0.0005, tag: `echo_${t.platform}` },
            guard,
          );
          return { platform: t.platform, ok: res.ok, items: res.ok ? extractSftItems(res.output) : [] };
        }),
      );
      const okBatches = settled.filter((s) => s.ok);
      if (okBatches.length < 2) {
        throw new ComboUpstreamError('INSUFFICIENT_LIVE_PLATFORMS', 'Fewer than 2 live social search platforms responded. Zero charge applied.');
      }
      batches = okBatches.map((b) => ({ platform: b.platform, items: b.items }));
    }

    const anchorLower = input.anchor_topic.trim().toLowerCase();
    const anchorTokens = anchorLower.split(/\s+/).filter((t) => t.length >= 2);

    // Pagination can split one source into several batches. Deduplicate IDs
    // across its pages before giving that source a single vote.
    const merged = new Map<string, (typeof batches)[number]['items']>();
    for (const { platform, items } of batches) {
      const prior = merged.get(platform);
      if (prior) prior.push(...items);
      else merged.set(platform, [...items]);
    }
    const dedupedPerPlatform = Array.from(merged, ([platform, items]) => {
      const seenIds = new Set<string>();
      const seenTitles = new Set<string>();
      const uniqueAnchored: Array<{ id: string | null; title: string; titleLower: string }> = [];
      let duplicatesRemoved = 0;
      let anchorMismatchesSkipped = 0;

      for (const item of items) {
        const nt = normTitle(item.title);
        if (!nt) continue;
        if ((item.id && seenIds.has(item.id)) || seenTitles.has(nt)) {
          duplicatesRemoved += 1;
          continue;
        }
        if (item.id) seenIds.add(item.id);
        seenTitles.add(nt);

        const lower = item.title.toLowerCase();
        const matchesAnchor =
          lower.includes(anchorLower) ||
          (anchorTokens.length > 0 && anchorTokens.every((tok) => lower.includes(tok)));
        if (!matchesAnchor) {
          anchorMismatchesSkipped += 1;
          continue;
        }
        uniqueAnchored.push({ id: item.id ?? null, title: item.title, titleLower: lower });
      }

      return {
        platform,
        raw_count: items.length,
        duplicates_removed: duplicatesRemoved,
        anchor_mismatches_skipped: anchorMismatchesSkipped,
        unique_anchored_items: uniqueAnchored,
      };
    });

    const themeReports = input.candidate_themes.map((ct) => {
      const kwLower = ct.keywords.map((k) => k.toLowerCase().trim()).filter(Boolean);
      const hitsByPlatform: Record<string, number> = {};
      const sampleTitles: string[] = [];
      let totalHits = 0;
      let platformsMatched = 0;

      for (const p of dedupedPerPlatform) {
        let pHits = 0;
        for (const item of p.unique_anchored_items) {
          if (kwLower.some((kw) => item.titleLower.includes(kw))) {
            pHits += 1;
            if (sampleTitles.length < 4) {
              sampleTitles.push(`[${p.platform}] ${item.title.slice(0, 110)}`);
            }
          }
        }
        hitsByPlatform[p.platform] = pHits;
        if (pHits > 0) {
          platformsMatched += 1;
          totalHits += pHits;
        }
      }

      const validated = platformsMatched >= input.min_platforms && totalHits >= input.min_total_hits;
      return {
        theme: ct.theme,
        verdict: validated
          ? ('CROSS_PLATFORM_ECHO_VALIDATED' as const)
          : platformsMatched === 1
            ? ('SINGLE_PLATFORM_ONLY' as const)
            : ('NO_SIGNAL_IN_SAMPLE' as const),
        platforms_matched: platformsMatched,
        total_unique_hits: totalHits,
        hits_by_platform: hitsByPlatform,
        sample_titles: sampleTitles,
      };
    });

    themeReports.sort((a, b) => b.platforms_matched - a.platforms_matched || b.total_unique_hits - a.total_unique_hits);

    const output = {
      anchor_topic: input.anchor_topic,
      platforms_evaluated: dedupedPerPlatform.map((p) => ({
        platform: p.platform,
        raw_count: p.raw_count,
        duplicates_removed: p.duplicates_removed,
        anchor_mismatches_skipped: p.anchor_mismatches_skipped,
        unique_anchored_count: p.unique_anchored_items.length,
      })),
      validated_themes_count: themeReports.filter((t) => t.verdict === 'CROSS_PLATFORM_ECHO_VALIDATED').length,
      themes: themeReports,
      refusal_boundary:
        'Measures deduplicated keyword repetition inside sampled platform batches only; never infers total search demand, audience demographics, or purchase conversion rate.',
      meta: {
        operator: 'R5_CROSS_PLATFORM_ECHO',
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
