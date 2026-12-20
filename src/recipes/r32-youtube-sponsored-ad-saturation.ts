import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.09;
const MAX_PAYLOAD_BYTES = 4096;

const SPONSOR_CUE_RE = /\b(sponsored by|sponsor of today|today'?s video is sponsored|use code|promo code|link in the description|discount code|check out .{1,35} at)\b/gi;
const BUYER_INTENT_RE =
  /\b(bought|just ordered|ordered (?:one|this|it|mine)|purchas(?:ed|ing)|use code|promo code|worth (?:it|buying)|switched to|where (?:to|can i) buy|discount code|pricing|buy link|affiliate link)\b/i;
const NEGATIVE_LINK_OR_NONBUY_RE =
  /\b(broken link|dead link|bad link|wrong link|spam link|link (?:is )?(?:broken|dead|down|not working|doesn'?t work|404)|not worth it|wouldn'?t buy|don'?t buy|do not buy|never buy)\b/i;
const FATIGUE_RE = /\b(skip sponsor|sponsorblock|another ad|tired of .{0,20} ads|too many sponsors|sellout|shill|scam)\b/i;

const inputSchema = z.strictObject({
  category_query: z.string().trim().min(2).max(120)
    .describe('YouTube category or review search phrase to audit sponsor density (e.g. "best VPN review 2026").'),
  brand_name: z.string().trim().min(2).max(80).optional()
    .describe('Optional brand name to detect direct mentions inside video transcripts and audience comments.'),
  video_url: z.string().trim().url().optional()
    .describe('Optional specific YouTube video URL (https://www.youtube.com/watch?v=...) to inspect directly.'),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US')
    .describe('Two-letter ISO country code for YouTube search ranking (default "US").'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'GREENFIELD_HIGH_INTENT',
    'SPONSOR_BUYER_INTENT_SIGNAL',
    'MODERATE_SATURATION',
    'HIGH_AD_FATIGUE',
    'LIMITED_EVIDENCE',
  ]),
  category_query: z.string(),
  summary: z.string(),
  sponsor_saturation: z.object({
    videos_discovered: z.number().int(),
    transcripts_parsed: z.number().int(),
    sponsor_read_hits: z.number().int(),
    brand_mentioned_in_transcript: z.boolean(),
    inspected_video_id: z.string().nullable(),
    inspected_video_title: z.string().nullable(),
  }),
  audience_response: z.object({
    comments_analyzed: z.number().int(),
    buyer_intent_comments: z.number().int(),
    ad_fatigue_comments: z.number().int(),
    buyer_intent_rate_pct: z.number().nullable(),
    ad_fatigue_rate_pct: z.number().nullable(),
    brand_comment_mentions: z.number().int(),
  }),
  sponsor_excerpts: z.array(z.string()).max(4),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function extractVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return match?.[1] ?? null;
}

function collectTranscriptText(payload: unknown): string {
  const rec = asRecord(payload);
  const direct = pickString(rec, ['transcript_only_text', 'transcript', 'text']);
  if (direct) return direct;
  const segs = asArray(rec?.transcript ?? rec?.segments ?? rec?.captions ?? payload);
  return segs
    .map((s) => pickString(asRecord(s), ['text', 'content']) ?? '')
    .filter(Boolean)
    .join(' ');
}

function collectCommentTexts(payload: unknown): string[] {
  const rec = asRecord(payload);
  const rows = asArray(
    rec?.comments ?? rec?.items ?? rec?.results ?? asRecord(rec?.data)?.comments ?? payload,
  );
  const texts: string[] = [];
  for (const row of rows) {
    const obj = asRecord(row);
    const t = pickString(obj, ['content', 'text', 'comment', 'body']);
    if (t) texts.push(t);
  }
  return texts;
}

export const r32 = defineRecipe({
  id: 'R32',
  slug: 'youtube-sponsored-ad-saturation',
  mcpName: 'audit_youtube_sponsor_saturation',
  shortLabel: 'YouTube Sponsor Audit',
  title: 'YouTube Category Sponsor Ad Saturation & Audience Conversion Audit',
  domain: 'Creator Marketing & Media Buying',
  audience: 'Influencer media buyers, performance marketers, and sponsorship agencies',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 45,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '6–20s live YouTube search, caption & comment audit',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'youtube', 'sponsorship', 'transcript', 'comments', 'influencer'],
  requiredIngredients: ['youtube_search', 'youtube_transcript', 'youtube_comments'],
  optionalIngredients: ['dataforseo_youtube_comments'],
  freeSources: ['Deterministic sponsor-read parser & viewer intent/fatigue classifier'],
  description: 'Discovers top category YouTube videos, parses timed transcripts for embedded sponsor reads and audits viewer comments for purchase intent versus sponsor fatigue.',
  inputExample: {
    category_query: 'best standing desk review 2026',
    brand_name: 'FlexiSpot',
    country: 'US',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'youtube-sponsored-ad-saturation',
    mcpName: 'audit_youtube_sponsor_saturation',
    useWhen: 'Use when evaluating YouTube category sponsor saturation, transcript ad reads and viewer purchase intent before buying sponsorships.',
    minimumInput: 'Requires category_query (optional brand_name, video_url, country).',
    valueAndOutput: 'Fuses live YouTube search, captions and top comments into sponsor-read counts, buyer-intent rate and fatigue verdict.',
    scopeBoundary: 'Not for TikTok creator CPM audits or Meta/Google display ad libraries.',
    llmsRoutingTask: 'Audit YouTube video transcript sponsor reads and viewer comment intent vs ad fatigue in a category',
    registryTitle: 'YouTube Sponsor Saturation & Conversion Audit | UnitCostLab',
    registryDescription: 'YouTube search × live transcripts × comments sponsor fatigue & buyer-intent audit — $0.45/call.',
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

    const searchRes = await scope.callMonid(
      'youtube_search',
      { q: input.category_query, type: 'video', upload_date: 'this_year', gl: input.country, hl: 'en' },
      { required: false },
    );
    const searchRec = asRecord(searchRes?.value);
    const videos = asArray(searchRec?.video_results ?? searchRec?.results ?? searchRec?.items ?? searchRes?.value)
      .map((v) => asRecord(v))
      .filter((v): v is Record<string, unknown> => Boolean(v));

    const tokens = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const topic = tokens(input.category_query).filter((t) => !/^(?:best|top|reviews?|vs|the|and|for|20\d\d)$/.test(t));
    const matchesTopic = (title: string) => {
      const terms = new Set(tokens(title));
      return topic.length > 0 && topic.every((t) => terms.has(t));
    };
    const selectedId = extractVideoId(input.video_url);
    const firstVideo = input.video_url
      ? videos.find((v) => selectedId && (pickString(v, ['video_id', 'videoId', 'id']) ?? extractVideoId(pickString(v, ['url', 'link']))) === selectedId) ?? null
      : videos.find((v) => matchesTopic(pickString(v, ['title']) ?? '')) ?? videos[0] ?? null;
    const discoveredLink = pickString(firstVideo, ['link', 'url']);
    const discoveredId = pickString(firstVideo, ['video_id', 'videoId', 'id']) ?? extractVideoId(discoveredLink);
    const targetUrl = input.video_url ?? discoveredLink ?? (discoveredId ? `https://www.youtube.com/watch?v=${discoveredId}` : null);
    const targetId = extractVideoId(targetUrl) ?? discoveredId;
    const targetTitle = pickString(firstVideo, ['title']);

    if (!targetUrl && !searchRes) {
      throw new RecipeUpstreamError('YouTube search unavailable and no video_url supplied ($0.00 charged).');
    }

    const [txRes, scCommentsRes, dfsCommentsRes] = targetUrl
      ? await Promise.all([
          scope.callMonid('youtube_transcript', { url: targetUrl, language: 'en' }, { required: false }),
          scope.callMonid('youtube_comments', { url: targetUrl, order: 'top' }, { required: false }),
          targetId
            ? scope.callMonid(
                'dataforseo_youtube_comments',
                { video_id: targetId, location_code: 2840, language_code: 'en', depth: 20 },
                { required: false },
              )
            : Promise.resolve(null),
        ])
      : [null, null, null];

    if (!searchRes && !txRes && !scCommentsRes && !dfsCommentsRes) {
      throw new RecipeUpstreamError('All live YouTube search, transcript and comment feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R32 youtube-sponsored-ad-saturation');

    const transcriptText = txRes ? collectTranscriptText(txRes.value) : '';
    const hasTranscript = transcriptText.trim().length > 0;
    const sponsorMatches: string[] = [];
    if (hasTranscript) {
      let m: RegExpExecArray | null;
      const re = new RegExp(SPONSOR_CUE_RE.source, 'gi');
      while ((m = re.exec(transcriptText)) !== null && sponsorMatches.length < 4) {
        const start = Math.max(0, m.index - 40);
        const end = Math.min(transcriptText.length, m.index + 120);
        sponsorMatches.push(truncateStr(transcriptText.slice(start, end).replace(/\s+/g, ' ').trim(), 140));
      }
    }

    const brandLower = input.brand_name?.toLowerCase() ?? '';
    const brandInTranscript = Boolean(brandLower && hasTranscript && transcriptText.toLowerCase().includes(brandLower));

    const commentSet = new Set<string>([
      ...collectCommentTexts(scCommentsRes?.value),
      ...collectCommentTexts(dfsCommentsRes?.value),
    ]);
    const comments = [...commentSet];
    const buyerIntentCount = comments.filter((c) => BUYER_INTENT_RE.test(c) && !NEGATIVE_LINK_OR_NONBUY_RE.test(c)).length;
    const fatigueCount = comments.filter((c) => FATIGUE_RE.test(c)).length;
    const brandCommentMentions = brandLower
      ? comments.filter((c) => c.toLowerCase().includes(brandLower)).length
      : 0;
    const relevant = matchesTopic(targetTitle ?? '') || (!targetTitle && matchesTopic(transcriptText));
    const brandLinked = !brandLower || sponsorMatches.some((text) => text.toLowerCase().includes(brandLower));
    const enough = hasTranscript && relevant && brandLinked && comments.length >= 10;
    const intentRate = enough ? round2((buyerIntentCount / comments.length) * 100) : null;
    const fatigueRate = enough ? round2((fatigueCount / comments.length) * 100) : null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MODERATE_SATURATION';
    if (intentRate === null || fatigueRate === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (fatigueRate >= 12 || (sponsorMatches.length >= 3 && fatigueCount >= 2)) {
      verdict = 'HIGH_AD_FATIGUE';
    } else if (sponsorMatches.length === 0 && intentRate >= 15) {
      verdict = 'GREENFIELD_HIGH_INTENT';
    } else if (intentRate >= 15 && fatigueRate < 8) {
      verdict = 'SPONSOR_BUYER_INTENT_SIGNAL';
    }

    const limitations: string[] = [];
    if (!relevant) limitations.push('The inspected video does not establish the requested topic.');
    if (!brandLinked) limitations.push('No sponsorship excerpt links the requested brand to the video.');
    if (comments.length < 10) limitations.push('Fewer than ten distinct comments. Rates withheld.');
    limitations.push('Purchase intent in comments does not establish sales or attributed conversion.');
    if (!hasTranscript) {
      limitations.push(
        'Video transcript unavailable or empty; sponsorship saturation is unknown (sponsor_read_hits=0 does not prove zero sponsorships).',
      );
    }
    limitations.push('Transcript and comment signals reflect the primary target video; audit 3+ channels before scaling spend.');

    const summary = truncateStr(
      `YouTube sponsor audit ("${input.category_query}"): ${verdict}. Videos found=${videos.length}, sponsor cue hits=${sponsorMatches.length}, comments=${comments.length} (buyer intent=${intentRate === null ? 'n/a' : intentRate + '%'}, ad fatigue=${fatigueRate === null ? 'n/a' : fatigueRate + '%'}).`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      category_query: input.category_query,
      summary,
      sponsor_saturation: {
        videos_discovered: videos.length,
        transcripts_parsed: transcriptText ? 1 : 0,
        sponsor_read_hits: sponsorMatches.length,
        brand_mentioned_in_transcript: brandInTranscript,
        inspected_video_id: targetId ?? null,
        inspected_video_title: targetTitle ? truncateStr(targetTitle, 140) : null,
      },
      audience_response: {
        comments_analyzed: comments.length,
        buyer_intent_comments: buyerIntentCount,
        ad_fatigue_comments: fatigueCount,
        buyer_intent_rate_pct: intentRate,
        ad_fatigue_rate_pct: fatigueRate,
        brand_comment_mentions: brandCommentMentions,
      },
      sponsor_excerpts: sponsorMatches,
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R32',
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
