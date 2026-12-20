import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  normalizeDomainToken,
  parseAnyNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.11;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Target website root domain to benchmark Ahrefs Domain Rating against keyword difficulty (e.g. "linear.app").'),
  keywords: z.array(z.string().trim().min(2).max(80)).min(1).max(3)
    .describe('1 to 3 commercial or editorial seed keywords to audit for Ahrefs KD/volume, Google AI Overview cannibalization and Trends momentum.'),
  country: z.string().trim().toLowerCase().regex(/^[a-z]{2}$/).default('us')
    .describe('Two-letter lowercase ISO country code for Ahrefs, Google AI Overview and Trends (default "us").'),
});

const KeywordOpportunitySchema = z.object({
  keyword: z.string(),
  search_volume: z.number().int().nullable(),
  keyword_difficulty: z.number().nullable(),
  cpc_usd: z.number().nullable(),
  traffic_potential: z.number().int().nullable(),
  winnable_for_domain: z.boolean().nullable(),
  ai_cannibalization_risk: z.enum(['low', 'medium', 'high']).nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_MOAT_WINNABLE_GAP',
    'AI_OVERVIEW_CANNIBALIZED',
    'AUTHORITY_GAP_TOO_HIGH',
    'MIXED_SELECTIVE_TARGETS',
    'LIMITED_EVIDENCE',
  ]),
  domain: z.string(),
  summary: z.string(),
  domain_authority: z.object({
    ahrefs_domain_rating: z.number().nullable(),
    ahrefs_rank: z.number().int().nullable(),
    primary_keyword_ai_overview_present: z.boolean().nullable(),
    trends_latest_index: z.number().nullable(),
    trends_period_avg: z.number().nullable(),
    trends_momentum_ratio: z.number().nullable(),
  }),
  keyword_blueprint: z.array(KeywordOpportunitySchema).max(3),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r40 = defineRecipe({
  id: 'R40',
  slug: 'seo-content-moat-keyword-gap',
  mcpName: 'find_ai_resistant_seo_keyword_gaps',
  shortLabel: 'AI-Resistant SEO Gaps',
  title: 'AI-Resistant High-Value SEO Keyword Gap Blueprint',
  domain: 'SEO & Content Moat Strategy',
  audience: 'Heads of SEO, content strategists, and SaaS demand-gen teams',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 55,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–18s live Ahrefs × Google AI Overview × Trends audit',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'seo', 'ahrefs', 'keywords', 'ai-overview', 'google-trends'],
  requiredIngredients: ['ahrefs_keywords_overview', 'ahrefs_domain_rating', 'google_ai_overview', 'google_trends_interest'],
  optionalIngredients: [],
  freeSources: ['Deterministic Domain-Rating vs KD winnability & AI-Overview cannibalization scorer'],
  description: 'Combines Ahrefs Keywords Explorer volume/KD/CPC, target Domain Rating, Google AI Overview presence and Google Trends velocity to surface winnable, AI-resistant SEO targets.',
  inputExample: {
    domain: 'linear.app',
    keywords: ['issue tracking software', 'sprint planning tool'],
    country: 'us',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'seo-content-moat-keyword-gap',
    mcpName: 'find_ai_resistant_seo_keyword_gaps',
    useWhen: 'Use when prioritizing SEO keywords that a domain can actually rank for without being cannibalized by Google AI Overviews.',
    minimumInput: 'Requires domain and 1–3 keywords (optional country).',
    valueAndOutput: 'Fuses Ahrefs keyword volume/KD/CPC, Domain Rating, Google AI Overview and Trends into a winnable keyword blueprint.',
    scopeBoundary: 'Not for multi-model brand Share-of-Voice or expired-domain PBN acquisition checks.',
    llmsRoutingTask: 'Identify AI-resistant, winnable SEO keyword gaps via Ahrefs volume/KD, Domain Rating, Google AI Overview and Trends',
    registryTitle: 'AI-Resistant SEO Keyword Gap Blueprint | UnitCostLab',
    registryDescription: 'Ahrefs Keywords × Domain Rating × Google AI Overview × Trends SEO gap audit — $0.55/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanDomain = normalizeDomainToken(input.domain) ?? input.domain;
    const boundedKeywords = input.keywords.slice(0, 3);
    const todayIso = new Date().toISOString().slice(0, 10);

    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const normalizeKw = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, ' ');
    const parseAioPresent = (payload: unknown): boolean | null => {
      if (payload === undefined || payload === null) return null;
      const rec = asRecord(payload);
      if (!rec) return null;
      const nested = asRecord(rec.ai_overview);
      const text =
        pickString(rec, ['text', 'markdown', 'answer', 'ai_overview']) ??
        pickString(nested, ['text', 'markdown', 'answer']) ??
        '';
      const blocks = [nested?.text_blocks, nested?.references, nested?.citations, rec.text_blocks, rec.references, rec.citations];
      const present = !!text || blocks.some((arr) => asArray(arr).length > 0);
      if (rec.has_ai_overview === false) return present ? null : false;
      if (rec.has_ai_overview === true || present) return true;
      return blocks.some(Array.isArray) ? false : null;
    };

    const [kwRes, drRes, trendsRes, ...aioResponses] = await Promise.all([
      scope.callMonid(
        'ahrefs_keywords_overview',
        { country: input.country, keywords: boundedKeywords },
        { required: false },
      ),
      scope.callMonid(
        'ahrefs_domain_rating',
        { target: cleanDomain, date: todayIso },
        { required: false },
      ),
      scope.callMonid(
        'google_trends_interest',
        { keywords: boundedKeywords, country: input.country, time_window: 'year' },
        { required: false },
      ),
      ...boundedKeywords.map((kw) =>
        scope.callMonid('google_ai_overview', { q: kw, gl: input.country }, { required: false }),
      ),
    ]);

    const anyAioSucceeded = aioResponses.some((res) => Boolean(res));
    if (!kwRes && !drRes && !anyAioSucceeded && !trendsRes) {
      throw new RecipeUpstreamError('All live Ahrefs, Google AI Overview and Trends feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R40 seo-content-moat-keyword-gap');

    const drRec = asRecord(asRecord(drRes?.value)?.domain_rating) ?? asRecord(drRes?.value);
    const domainRating = parseAnyNumber(drRec?.domain_rating ?? drRec?.dr);
    const ahrefsRank = parseAnyNumber(drRec?.ahrefs_rank ?? drRec?.rank);

    const aioPresencePerKeyword: Array<boolean | null> = boundedKeywords.map((_kw, idx) =>
      aioResponses[idx] ? parseAioPresent(aioResponses[idx]?.value) : null,
    );
    const primaryAioPresent = aioPresencePerKeyword[0] ?? null;

    const trendRec = asRecord(trendsRes?.value);
    const trendRows = asArray(trendRec?.results ?? trendRec?.data ?? trendRec?.timeline ?? trendsRes?.value)
      .map((r) => asRecord(r))
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const orderedTrendRows = [...trendRows].sort((a, b) => {
      const ta = Date.parse(pickString(a, ['date', 'timestamp', 'time']) ?? '');
      const tb = Date.parse(pickString(b, ['date', 'timestamp', 'time']) ?? '');
      if (Number.isFinite(ta) && Number.isFinite(tb)) return ta - tb;
      return 0;
    });
    const trendNums: number[] = [];
    for (const row of orderedTrendRows) {
      const vals = asRecord(row.values);
      const v = parseAnyNumber((vals ? Object.values(vals)[0] : undefined) ?? row.value ?? row.interest);
      if (v !== null) trendNums.push(v);
    }
    const latestTrend = trendNums.length > 0 ? round2(trendNums[trendNums.length - 1]!) : null;
    const avgTrend = trendNums.length > 0 ? round2(trendNums.reduce((a, b) => a + b, 0) / trendNums.length) : null;
    const momentum = latestTrend !== null && avgTrend !== null && avgTrend > 0 ? round2(latestTrend / avgTrend) : null;

    const kwRec = asRecord(kwRes?.value);
    const kwRows = asArray(kwRec?.keywords ?? kwRec?.results ?? kwRec?.data ?? kwRes?.value)
      .map((r) => asRecord(r))
      .filter((r): r is Record<string, unknown> => Boolean(r));

    const byKw = new Map<string, Record<string, unknown>>();
    for (const r of kwRows) {
      const rawKey = pickString(r, ['keyword', 'term', 'query']);
      if (rawKey) {
        const normKey = normalizeKw(rawKey);
        if (!byKw.has(normKey)) byKw.set(normKey, r);
      }
    }

    let unmatchedKeywordRows = 0;
    const blueprint = boundedKeywords.map((kw, idx) => {
      // Strict normalized keyword binding only — never backfill by positional array index
      const row = byKw.get(normalizeKw(kw)) ?? null;
      if (!row && kwRows.length > 0) unmatchedKeywordRows += 1;
      const volume = parseAnyNumber(row?.volume ?? row?.search_volume);
      const kd = parseAnyNumber(row?.difficulty ?? row?.keyword_difficulty ?? row?.kd);
      const rawCpc = parseAnyNumber(row?.cpc ?? row?.cpc_usd);
      // Ahrefs sometimes reports CPC in cents when > 50; keep reasonable USD scale
      const cpcUsd = rawCpc !== null ? round2(rawCpc > 80 ? rawCpc / 100 : rawCpc) : null;
      const tp = parseAnyNumber(row?.traffic_potential ?? row?.trafficPotential);

      const kwAioPresent = aioPresencePerKeyword[idx] ?? null;
      const winnable = kd !== null && domainRating !== null && kwAioPresent !== null ? kd <= domainRating + 12 : null;
      const informational = /\b(what is|how to|meaning|definition|why does)\b/i.test(kw);
      // Per-keyword AI Overview only — never extrapolate keyword[0]'s AI Overview to other keywords
      const aiRisk: 'low' | 'medium' | 'high' | null = kwAioPresent === null ? null :
        (kwAioPresent && informational) || (kwAioPresent && cpcUsd !== null && cpcUsd < 0.8)
          ? 'high'
          : kwAioPresent || informational
            ? 'medium'
            : 'low';

      return {
        keyword: kw,
        search_volume: volume !== null ? Math.round(volume) : null,
        keyword_difficulty: kd !== null ? round2(kd) : null,
        cpc_usd: cpcUsd,
        traffic_potential: tp !== null ? Math.round(tp) : null,
        winnable_for_domain: winnable,
        ai_cannibalization_risk: aiRisk,
      };
    });

    const winnableCount = blueprint.filter((b) => b.winnable_for_domain).length;
    const highAiRiskCount = blueprint.filter((b) => b.ai_cannibalization_risk === 'high').length;
    const hasMetrics = blueprint.some((b) => b.search_volume !== null || b.keyword_difficulty !== null);
    const unprobedAioCount = aioPresencePerKeyword.filter((v) => v === null).length;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MIXED_SELECTIVE_TARGETS';
    if (!hasMetrics || unprobedAioCount > 0 || !blueprint.some((b) => b.winnable_for_domain !== null)) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (winnableCount > 0 && highAiRiskCount === 0 && (momentum ?? 1) >= 0.9) {
      verdict = 'HIGH_MOAT_WINNABLE_GAP';
    } else if (highAiRiskCount >= Math.ceil(blueprint.length / 2)) {
      verdict = 'AI_OVERVIEW_CANNIBALIZED';
    } else if (hasMetrics && winnableCount === 0) {
      verdict = 'AUTHORITY_GAP_TOO_HIGH';
    }

    const limitations: string[] = [];
    if (!kwRes) limitations.push('Ahrefs Keywords Explorer metrics unavailable.');
    if (unmatchedKeywordRows > 0) {
      limitations.push(`${unmatchedKeywordRows} seed keyword(s) had no exact match in Ahrefs response; positional backfill is disabled.`);
    }
    if (!drRes) limitations.push('Ahrefs Domain Rating unavailable. Domain-specific winnability is unknown.');
    if (unprobedAioCount > 0) {
      limitations.push(`Google AI Overview probe unavailable for ${unprobedAioCount}/${boundedKeywords.length} keyword(s); primary keyword AIO is never extrapolated.`);
    }

    const summary = truncateStr(
      `SEO gap blueprint (${cleanDomain}, DR=${domainRating ?? '?'}): ${verdict}. Winnable=${winnableCount}/${blueprint.length}, primary AI Overview=${primaryAioPresent === null ? 'unknown' : primaryAioPresent ? 'present' : 'absent'} (probed per keyword),${momentum !== null ? ` Trends momentum=${momentum}x` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      domain: cleanDomain,
      summary,
      domain_authority: {
        ahrefs_domain_rating: domainRating !== null ? round2(domainRating) : null,
        ahrefs_rank: ahrefsRank !== null ? Math.round(ahrefsRank) : null,
        primary_keyword_ai_overview_present: primaryAioPresent,
        trends_latest_index: latestTrend,
        trends_period_avg: avgTrend,
        trends_momentum_ratio: momentum,
      },
      keyword_blueprint: blueprint,
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R40',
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
