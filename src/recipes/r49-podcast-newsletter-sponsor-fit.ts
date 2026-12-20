import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  normalizeDomainToken,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.08;
const MAX_PAYLOAD_BYTES = 4096;

const SPONSOR_RE = /\b(sponsored by|brought to you by|use code|promo code|discount code|affiliate link|check out our sponsor|link in the description)\b/gi;
const BRAND_SAFETY_RE = /\b(scam|lawsuit|controversy|boycott|cancelled|fraud|rug pull|ftc complaint)\b/i;

const inputSchema = z.strictObject({
  creator_name: z.string().trim().min(2).max(100)
    .describe('Podcast host, newsletter author or long-form YouTube creator name (e.g. "Lenny Rachitsky", "Lex Fridman").'),
  handle: z.string().trim().min(2).max(60)
    .describe('Primary social handle (without @) for ScrapeCreators profile lookup (e.g. "lennysan", "lexfridman").'),
  platform: z.enum(['youtube', 'tiktok', 'instagram', 'twitter']).default('youtube')
    .describe('Social platform for ScrapeCreators profile check (default "youtube").'),
  newsletter_or_site_domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/).optional()
    .describe('Optional newsletter or podcast website root domain (e.g. "lennysnewsletter.com") for SimilarWeb readership volume.'),
  sample_youtube_url: z.string().trim().url().optional()
    .describe('Optional long-form YouTube episode URL to measure real ad-read density inside the transcript.'),
  sponsor_category: z.string().trim().min(2).max(60).optional()
    .describe('Optional advertiser category (e.g. "B2B SaaS", "fintech") to check historical sponsor overlap.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'STRONG_SPONSOR_FIT',
    'MODERATE_FIT_VERIFY_EXCLUSIVITY',
    'OVERSATURATED_AD_LOAD',
    'BRAND_SAFETY_OR_REACH_CAUTION',
    'LIMITED_EVIDENCE',
  ]),
  creator_name: z.string(),
  fit_score_0_to_100: z.number().int().min(0).max(100).nullable(),
  summary: z.string(),
  reach_and_sponsorship: z.object({
    social_followers: z.number().int().nullable(),
    newsletter_monthly_visits: z.number().int().nullable(),
    transcript_word_count: z.number().int().nullable(),
    transcript_sponsor_mentions: z.number().int().nullable(),
    episode_views: z.number().int().nullable(),
    audience_category_match: z.boolean().nullable(),
    transcript_density_per_1k_words: z.number().nullable().optional(),
    exa_sponsor_and_press_hits: z.number().int(),
    brand_safety_flags_count: z.number().int(),
  }),
  decision_boundaries: z.object({
    estimated_effective_reach: z.number().int(),
    benchmark_cpm_usd: z.number(),
    max_recommended_sponsorship_usd: z.number(),
  }).optional(),
  stress_scenarios: z.array(z.object({
    scenario: z.enum(['ctr_minus_30pct', 'ad_skip_plus_25pct', 'reach_minus_20pct']),
    est_clicks: z.number().int(),
    effective_cpc_usd: z.number().nullable(),
    max_fair_fee_usd: z.number(),
  })).max(3).optional(),
  sponsor_signals: z.array(z.string()).max(5),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r49 = defineRecipe({
  id: 'R49',
  slug: 'podcast-newsletter-sponsor-fit',
  mcpName: 'audit_creator_newsletter_sponsor_fit',
  shortLabel: 'Podcast/Newsletter Sponsor Fit',
  title: 'Podcast, Long-Form Video & Newsletter Sponsor Fit Audit',
  domain: 'Creator Media Buying & Sponsorship Diligence',
  audience: 'Growth marketers, podcast media buyers, and B2B newsletter sponsors',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–16s live ScrapeCreators × YouTube Transcript × Exa × SimilarWeb',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'podcast', 'newsletter', 'sponsorship', 'scrapecreators', 'exa', 'similarweb'],
  requiredIngredients: ['scrapecreators_social_profiles', 'exa_search'],
  optionalIngredients: ['youtube_transcript', 'similarweb_overview'],
  freeSources: ['Deterministic transcript sponsor-density & brand-safety classifier'],
  description: 'Audits podcast, newsletter and long-form creator sponsorships by fusing ScrapeCreators audience profiles, episode transcript ad-read density, Exa sponsor/brand-safety press and SimilarWeb traffic.',
  inputExample: {
    creator_name: 'Lenny Rachitsky',
    handle: 'lennyspodcast',
    platform: 'youtube',
    newsletter_or_site_domain: 'lennysnewsletter.com',
    sponsor_category: 'B2B SaaS',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'podcast-newsletter-sponsor-fit',
    mcpName: 'audit_creator_newsletter_sponsor_fit',
    useWhen: 'Use before booking podcast, newsletter or long-form video sponsorships to audit reach, ad density and brand safety.',
    minimumInput: 'Requires creator_name and handle. Add sample_youtube_url and sponsor_category for fit.',
    valueAndOutput: 'Returns reach. Fit and pricing require audience evidence and a linked episode with views.',
    scopeBoundary: 'Not for TikTok Shop live sellers or broad category-wide YouTube search saturation.',
    llmsRoutingTask: 'Audit a podcast, newsletter or long-form creator sponsor fit via ScrapeCreators, transcript ad density, Exa press and SimilarWeb',
    registryTitle: 'Podcast & Newsletter Sponsor Fit Audit | UnitCostLab',
    registryDescription: 'ScrapeCreators × transcripts × Exa × SimilarWeb podcast/newsletter sponsor fit — $0.40/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanHandle = input.handle.replace(/^@/, '');
    const cleanDomain = input.newsletter_or_site_domain
      ? normalizeDomainToken(input.newsletter_or_site_domain) ?? input.newsletter_or_site_domain
      : null;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [profileRes, exaRes, txRes, swRes] = await Promise.all([
      scope.callMonid(
        'scrapecreators_social_profiles',
        { platform: input.platform, handle: cleanHandle },
        { required: false },
      ),
      scope.callMonid(
        'exa_search',
        {
          query: `"${input.creator_name}" ${input.sponsor_category ?? ''} podcast newsletter sponsor audience controversy`,
          type: 'auto',
          numResults: 8,
        },
        { required: false },
      ),
      input.sample_youtube_url
        ? scope.callMonid('youtube_transcript', { url: input.sample_youtube_url, language: 'en' }, { required: false })
        : Promise.resolve(null),
      cleanDomain
        ? scope.callMonid('similarweb_overview', { domain: cleanDomain }, { required: false })
        : Promise.resolve(null),
    ]);

    if (!profileRes && !exaRes && !txRes && !swRes) {
      throw new RecipeUpstreamError('All live creator profile, Exa, transcript and SimilarWeb feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R49 podcast-newsletter-sponsor-fit');

    const pObj = asRecord(asRecord(profileRes?.value)?.data) ?? asRecord(profileRes?.value);
    const profileRows = asArray(pObj?.profiles).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
    const sameHandle = (handle: string) => handle.replace(/^@/, '').toLowerCase() === cleanHandle.toLowerCase();
    const matchedProfile = profileRows.find((r) => {
      const account = pickString(r, ['handle', 'username']);
      return (pickString(r, ['platform']) ?? '').toLowerCase() === input.platform && (!account || sameHandle(account));
    }) ?? null;
    const followersRaw = pickNumber(pObj, ['followerCount', 'followers', 'subscriberCount', 'subscribers', 'follower_count'])
      ?? pickNumber(asRecord(pObj?.stats ?? pObj?.statistics), ['followerCount', 'subscriberCount', 'followers'])
      ?? pickNumber(matchedProfile, ['followerCount', 'followers', 'subscriberCount', 'subscribers', 'follower_count']);
    const followers = followersRaw !== null ? Math.round(followersRaw) : null;
    const crossPlatformProfiles = profileRows.length;
    const sameHandleCandidates = asArray(pObj?.same_handle_candidate_urls).length;
    const linkedWebsites = asArray(pObj?.expanded_website_urls).length;

    const swOuter = asRecord(swRes?.value);
    const swObj = asRecord(swOuter?.data) ?? swOuter;
    const swFound = swOuter?.found !== false && swObj?.found !== false;
    const visitsRaw = swFound
      ? (pickNumber(swObj, ['monthlyVisits', 'visits', 'totalVisits', 'monthly_visits'])
        ?? pickNumber(asRecord(swObj?.engagements ?? swObj?.engagments ?? swObj?.engagement), ['visits', 'monthlyVisits']))
      : null;
    const visits = visitsRaw !== null ? Math.round(visitsRaw) : null;

    const txObj = asRecord(txRes?.value);
    const txArray = asArray(txObj?.transcript ?? txObj?.captions ?? txObj?.segments ?? txRes?.value);
    const txText =
      pickString(txObj, ['transcript_only_text', 'text', 'fullText', 'transcript']) ??
      txArray.map((seg) => pickString(asRecord(seg), ['text']) ?? '').join(' ');
    const wordCount = txText.trim() ? txText.trim().split(/\s+/).length : null;
    const sponsorMentions = wordCount !== null ? (txText.match(SPONSOR_RE) ?? []).length : 0;
    const transcriptDensityPer1k = wordCount !== null && wordCount > 0
      ? round2((sponsorMentions / wordCount) * 1000)
      : null;

    const exaObj = asRecord(exaRes?.value);
    const exaRows = asArray(exaObj?.results ?? exaObj?.data ?? exaRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const safetyHits = exaRows.filter((r) =>
      BRAND_SAFETY_RE.test(`${pickString(r, ['title']) ?? ''} ${pickString(r, ['text', 'snippet']) ?? ''}`),
    );

    const sponsorSignals: string[] = [];
    if (followers !== null) sponsorSignals.push(`Verified ${input.platform} audience: ${followers.toLocaleString()} followers/subscribers.`);
    else if (crossPlatformProfiles > 0 || linkedWebsites > 0 || sameHandleCandidates > 0) {
      sponsorSignals.push(
        `Verified cross-platform creator footprint: ${crossPlatformProfiles} profile(s), ${sameHandleCandidates} same-handle match(es), ${linkedWebsites} linked website(s).`,
      );
    }
    if (visits !== null) sponsorSignals.push(`Newsletter/site web traffic: ~${visits.toLocaleString()} monthly visits (SimilarWeb).`);
    if (wordCount !== null) sponsorSignals.push(`Sample episode transcript (${wordCount.toLocaleString()} words) contained ${sponsorMentions} sponsor/promo read cues.`);
    for (const r of exaRows.slice(0, 2)) {
      const t = pickString(r, ['title']);
      if (t) sponsorSignals.push(`Exa press: ${truncateStr(t, 100)}`);
    }

    const category = input.sponsor_category?.toLowerCase().replace(/\s+/g, ' ');
    const interests = asArray(matchedProfile?.audience_interests ?? pObj?.audience_interests)
      .filter((value): value is string => typeof value === 'string');
    const audienceMatch = category && interests.length
      ? interests.some((s) => s.trim().toLowerCase().replace(/\s+/g, ' ') === category) : null;
    const channel = pickString(txObj, ['channel_handle', 'channel_username', 'uploader_handle']);
    const views = pickNumber(txObj, ['view_count', 'viewCount', 'views']);
    const linked = !!channel && sameHandle(channel);
    const episodeViews = linked && views !== null && views > 0 ? Math.round(views) : null;
    const sufficient = linked && (wordCount ?? 0) >= 20 && !!category && audienceMatch !== null;
    const contentMatch = !!category && txText.toLowerCase().replace(/\s+/g, ' ').includes(category);
    let score = 48;
    if (audienceMatch === true) score += 18;
    else if (audienceMatch === false) score -= 18;
    else if (crossPlatformProfiles >= 1 && (sameHandleCandidates >= 2 || linkedWebsites >= 1)) score += 6;
    if (contentMatch) score += 18;
    if (exaRows.length >= 4) score += 8;
    if (sponsorMentions >= 6) score -= 18;
    else if (sponsorMentions >= 1 && sponsorMentions <= 3) score += 6;
    if (safetyHits.length >= 2) score -= 28;
    else if (safetyHits.length === 1) score -= 12;
    const boundedScore = sufficient ? Math.max(0, Math.min(100, Math.round(score))) : null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MODERATE_FIT_VERIFY_EXCLUSIVITY';
    if (boundedScore === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (safetyHits.length >= 2 || boundedScore < 35) {
      verdict = 'BRAND_SAFETY_OR_REACH_CAUTION';
    } else if (sponsorMentions >= 6) {
      verdict = 'OVERSATURATED_AD_LOAD';
    } else if (boundedScore >= 70 && audienceMatch && contentMatch && episodeViews !== null) {
      verdict = 'STRONG_SPONSOR_FIT';
    }

    const effectiveReach = sufficient && contentMatch && audienceMatch ? episodeViews ?? 0 : 0;
    const benchmarkCpmUsd = 28;
    const qualityMult = (safetyHits.length >= 2 ? 0.4 : safetyHits.length === 1 ? 0.75 : 1.0)
      * (sponsorMentions >= 6 ? 0.65 : 1.0);
    const maxRecommendedFeeUsd = effectiveReach > 0
      ? round2((effectiveReach / 1000) * benchmarkCpmUsd * qualityMult)
      : null;
    const decisionBoundaries = effectiveReach > 0 && maxRecommendedFeeUsd !== null
      ? {
          estimated_effective_reach: effectiveReach,
          benchmark_cpm_usd: benchmarkCpmUsd,
          max_recommended_sponsorship_usd: maxRecommendedFeeUsd,
        }
      : undefined;
    const stressScenarios = effectiveReach > 0 && maxRecommendedFeeUsd !== null
      ? (() => {
          const baseCtr = 0.015;
          const baseRetained = 0.80;
          const buildRow = (
            scenario: 'ctr_minus_30pct' | 'ad_skip_plus_25pct' | 'reach_minus_20pct',
            reachMult: number,
            retained: number,
            ctrMult: number,
          ) => {
            const clicks = Math.max(0, Math.round(effectiveReach * reachMult * retained * baseCtr * ctrMult));
            const feeMult = reachMult * (retained / baseRetained) * ctrMult;
            return {
              scenario,
              est_clicks: clicks,
              effective_cpc_usd: clicks > 0 ? round2(maxRecommendedFeeUsd / clicks) : null,
              max_fair_fee_usd: round2(maxRecommendedFeeUsd * feeMult),
            };
          };
          return [
            buildRow('ctr_minus_30pct', 1.0, baseRetained, 0.7),
            buildRow('ad_skip_plus_25pct', 1.0, 0.55, 1.0),
            buildRow('reach_minus_20pct', 0.8, baseRetained, 1.0),
          ];
        })()
      : undefined;

    const limitations: string[] = [];
    if (!sufficient || episodeViews === null) limitations.push('Reach only unless a linked episode, its views, at least 20 transcript words and sponsor-category audience evidence are available.');
    if (effectiveReach > 0) limitations.push('The CPM illustration uses one episode’s observed views. It does not guarantee future impressions.');
    if (!input.sample_youtube_url) limitations.push('Pass sample_youtube_url to measure exact transcript sponsor-read density.');
    if (!cleanDomain) limitations.push('Pass newsletter_or_site_domain to benchmark Substack/site readership via SimilarWeb.');
    limitations.push('Email open rates and podcast audio downloads require direct publisher media-kit confirmation.');

    const summary = truncateStr(
      `Sponsor Fit (${input.creator_name}): ${verdict} (${boundedScore ?? 'n/a'}/100). Social=${followers?.toLocaleString() ?? 'n/a'}, web visits=${visits?.toLocaleString() ?? 'n/a'}, transcript ad cues=${wordCount !== null ? sponsorMentions : 'n/a'}, safety flags=${safetyHits.length}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      creator_name: input.creator_name,
      fit_score_0_to_100: boundedScore,
      summary,
      reach_and_sponsorship: {
        social_followers: followers,
        newsletter_monthly_visits: visits,
        transcript_word_count: wordCount,
        transcript_sponsor_mentions: wordCount !== null ? sponsorMentions : null,
        episode_views: episodeViews,
        audience_category_match: audienceMatch,
        transcript_density_per_1k_words: transcriptDensityPer1k,
        exa_sponsor_and_press_hits: exaRows.length,
        brand_safety_flags_count: safetyHits.length,
      },
      ...(decisionBoundaries ? { decision_boundaries: decisionBoundaries } : {}),
      ...(stressScenarios ? { stress_scenarios: stressScenarios } : {}),
      sponsor_signals: sponsorSignals.slice(0, 5),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R49',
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
