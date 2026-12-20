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

const CAP_USD = 0.12;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  prompt: z.string().trim().min(5).max(300)
    .describe('Commercial buyer-intent question to test across 4 AI answer engines (e.g. "best warehouse WMS for mid-market 3PL").'),
  brand: z.string().trim().min(2).max(80)
    .describe('Target brand name to measure Share-of-Voice in AI answers (e.g. "ShipBob").'),
  brand_domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Target brand root domain to verify citation URLs across engines (e.g. "shipbob.com").'),
  competitors: z.array(z.string().trim().min(2).max(60)).max(4).default([])
    .describe('Optional list of up to 4 competitor brand names to benchmark AI answer share-of-voice against.'),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US')
    .describe('Uppercase ISO-3166 alpha-2 country code for logged-out consumer AI queries (default "US").'),
  include_google_aio: z.literal(true).default(true)
    .describe('Omit or pass true. Google AI Overview supplies the second independent provider required for this comparison.'),
});

const EngineResultSchema = z.object({
  engine: z.enum(['chatgpt', 'gemini', 'google_ai_mode', 'bing_ai_mode', 'google_ai_overview']),
  available: z.boolean(),
  brand_mentioned: z.boolean(),
  brand_domain_cited: z.boolean(),
  total_citations: z.number().int(),
  competitors_mentioned: z.array(z.string()).max(4),
});

const outputSchema = z.object({
  verdict: z.enum([
    'DOMINANT_AI_SOV',
    'PARTIAL_ENGINE_COVERAGE',
    'COMPETITOR_DOMINATED_AI',
    'INVISIBLE_IN_AI_ANSWERS',
    'LIMITED_EVIDENCE',
  ]),
  brand: z.string(),
  prompt: z.string(),
  summary: z.string(),
  share_of_voice: z.object({
    engines_checked: z.number().int(),
    engines_mentioning_brand: z.number().int(),
    engines_citing_domain: z.number().int(),
    brand_mention_rate_pct: z.number(),
    brand_citation_rate_pct: z.number(),
    top_competitor_by_mentions: z.string().nullable(),
    top_competitor_engine_count: z.number().int(),
  }),
  engine_matrix: z.array(EngineResultSchema).max(5),
  blind_spot_engines: z.array(z.string()).max(5),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function extractHostname(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

function hostBelongsToDomain(host: string, rootDomain: string): boolean {
  const cleanHost = host.toLowerCase().replace(/^www\./, '');
  const cleanRoot = rootDomain.toLowerCase().replace(/^www\./, '');
  return cleanHost === cleanRoot || cleanHost.endsWith(`.${cleanRoot}`);
}

function extractStructuredCitationHosts(sources: unknown[]): string[] {
  const hosts: string[] = [];
  for (const s of sources.slice(0, 60)) {
    if (typeof s === 'string') {
      const h = extractHostname(s);
      if (h) hosts.push(h);
      continue;
    }
    const sr = asRecord(s);
    if (!sr) continue;
    const candidate = pickString(sr, ['url', 'link', 'href', 'domain', 'host', 'hostname', 'source_url']);
    if (candidate) {
      const h = extractHostname(candidate);
      if (h) hosts.push(h);
    }
  }
  return hosts;
}

function inspectAiEngine(
  engine: z.infer<typeof EngineResultSchema>['engine'],
  payload: unknown | null,
  brand: string,
  domain: string,
  competitors: readonly string[],
  answers: Set<string>,
): z.infer<typeof EngineResultSchema> {
  const unavailable = {
    engine,
    available: false,
    brand_mentioned: false,
    brand_domain_cited: false,
    total_citations: 0,
    competitors_mentioned: [],
  };
  if (!payload) return unavailable;
  const obj = asRecord(asRecord(payload)?.data) ?? asRecord(payload);
  const aioObj = asRecord(obj?.ai_overview);
  const blockTexts = asArray(aioObj?.text_blocks ?? obj?.text_blocks)
    .map((b) => {
      const br = asRecord(b);
      return pickString(br, ['snippet', 'text']) ?? (typeof b === 'string' ? b : '');
    })
    .filter(Boolean)
    .join(' ');
  const rawText =
    pickString(obj, ['text', 'answer', 'markdown', 'ai_overview', 'content']) ??
    pickString(aioObj, ['text', 'markdown', 'summary']) ??
    (blockTexts || null);
  if (!rawText?.trim()) return unavailable;
  const text = rawText.toLowerCase();
  answers.add(text.trim().replace(/\s+/g, ' '));
  const rawSources = [
    ...asArray(obj?.sources),
    ...asArray(obj?.citationPills),
    ...asArray(obj?.citations),
    ...asArray(obj?.references),
    ...asArray(aioObj?.references),
    ...asArray(aioObj?.citations),
  ];
  const sources = rawSources.filter((s) => {
    const sr = asRecord(s);
    return !(sr && sr.footnote === true);
  });
  const citedHosts = extractStructuredCitationHosts(sources);
  const brandLower = brand.toLowerCase();
  const domLower = domain.toLowerCase().replace(/^www\./, '');

  // Strict domain boundary & structured citation guard:
  // 1. "notsnowflake.com" must NEVER match "snowflake.com" (exact host or subdomain boundary only).
  // 2. Plain text mentions without a structured citation URL/domain never count as a citation.
  const domainCited = citedHosts.some((h) => hostBelongsToDomain(h, domLower));

  return {
    engine,
    available: true,
    brand_mentioned: text.includes(brandLower),
    brand_domain_cited: domainCited,
    total_citations: citedHosts.length,
    competitors_mentioned: competitors.filter((c) => text.includes(c.toLowerCase())).slice(0, 4),
  };
}

export const r27 = defineRecipe({
  id: 'R27',
  slug: 'multi-model-brand-share-of-voice',
  mcpName: 'measure_multi_model_ai_brand_sov',
  shortLabel: 'Multi-Model AI SOV',
  title: 'Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)',
  domain: 'GEO & Multi-Model AI Search Analytics',
  audience: 'CMOs, GEO growth teams, PR agencies, and category marketing leads',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 60,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '10–28s parallel 5-engine live probe',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'geo', 'chatgpt', 'gemini', 'google-ai-mode', 'bing-ai-mode'],
  requiredIngredients: ['chatgpt_ask', 'gemini_ask', 'google_ai_mode', 'bing_ai_mode', 'google_ai_overview'],
  optionalIngredients: [],
  freeSources: ['Cross-engine brand mention, citation attribution & competitor SOV matrix'],
  description: 'Runs one buyer-intent prompt live across ChatGPT, Gemini, Google AI Mode, Bing AI Mode and Google AI Overview to benchmark brand citations and competitor Share-of-Voice.',
  inputExample: {
    prompt: 'best cloud data warehouse for enterprise analytics',
    brand: 'Snowflake',
    brand_domain: 'snowflake.com',
    competitors: ['Databricks', 'BigQuery', 'Redshift'],
    country: 'US',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'multi-model-brand-share-of-voice',
    mcpName: 'measure_multi_model_ai_brand_sov',
    useWhen: 'Use when benchmarking brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors.',
    minimumInput: 'Requires prompt, brand and brand_domain (optional competitors, country).',
    valueAndOutput: 'Probes five live AI engines in parallel for brand mention/citation rates, competitor wins and blind spots.',
    scopeBoundary: 'Not for classic SEO backlinks, paid ads, or site crawl checks.',
    llmsRoutingTask: 'Benchmark brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors',
    registryTitle: 'Multi-Model AI Brand Share-of-Voice Benchmark | UnitCostLab',
    registryDescription: 'ChatGPT × Gemini × Google AI × Bing AI live brand SOV benchmark — $0.60/call ($0 on err).',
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

    const [cg, gm, gai, bai, aio] = await Promise.all([
      scope.callMonid('chatgpt_ask', { prompt: input.prompt, country: input.country, include: { markdown: true } }),
      scope.callMonid('gemini_ask', { prompt: input.prompt, country: input.country }),
      scope.callMonid('google_ai_mode', { prompt: input.prompt, country: input.country }),
      scope.callMonid('bing_ai_mode', { prompt: input.prompt, country: input.country }),
      scope.callMonid('google_ai_overview', { q: input.prompt, gl: input.country.toLowerCase() }),
    ]);

    const distinctAnswers = new Set<string>();
    const matrix = [
      inspectAiEngine('chatgpt', cg?.value ?? null, input.brand, input.brand_domain, input.competitors, distinctAnswers),
      inspectAiEngine('gemini', gm?.value ?? null, input.brand, input.brand_domain, input.competitors, distinctAnswers),
      inspectAiEngine('google_ai_mode', gai?.value ?? null, input.brand, input.brand_domain, input.competitors, distinctAnswers),
      inspectAiEngine('bing_ai_mode', bai?.value ?? null, input.brand, input.brand_domain, input.competitors, distinctAnswers),
      inspectAiEngine('google_ai_overview', aio?.value ?? null, input.brand, input.brand_domain, input.competitors, distinctAnswers),
    ];

    const available = matrix.filter((m) => m.available);
    const providers = new Set([cg, gm, gai, bai, aio].flatMap((source, i) =>
      source && matrix[i]?.available ? [source.provider] : []));
    if (distinctAnswers.size === 1 && !available.some(r => r.total_citations > 0)) {
      throw new RecipeUpstreamError('Identical uncited responses cannot support an independent comparison ($0.00 charged).');
    }
    if (providers.size < 2) {
      throw new RecipeUpstreamError('Fewer than two independent providers returned usable answers ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R27 multi-model-brand-share-of-voice');

    const mentioned = available.filter((m) => m.brand_mentioned).length;
    const cited = available.filter((m) => m.brand_domain_cited).length;
    const mentionPct = round2((mentioned / available.length) * 100);
    const citationPct = round2((cited / available.length) * 100);

    const compCounts = new Map<string, number>();
    for (const row of available) {
      for (const comp of row.competitors_mentioned) {
        compCounts.set(comp, (compCounts.get(comp) ?? 0) + 1);
      }
    }
    const topComp = [...compCounts.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const blindSpots = available.filter((m) => !m.brand_mentioned).map((m) => m.engine);

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'PARTIAL_ENGINE_COVERAGE';
    if (available.length < 2) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (mentioned === 0) {
      verdict = topComp && topComp[1] >= 2 ? 'COMPETITOR_DOMINATED_AI' : 'INVISIBLE_IN_AI_ANSWERS';
    } else if (mentionPct >= 75 && citationPct >= 50) {
      verdict = 'DOMINANT_AI_SOV';
    } else if (topComp && topComp[1] > mentioned) {
      verdict = 'COMPETITOR_DOMINATED_AI';
    }

    const limitations: string[] = [];
    const failed = matrix.filter((m) => !m.available).map((m) => m.engine);
    if (failed.length) limitations.push(`Unavailable engine(s) during this probe: ${failed.join(', ')}.`);
    limitations.push('Consumer AI outputs are stochastic; run across 3–5 prompt phrasings for campaign baselines.');

    const summary = truncateStr(
      `${input.brand} across ${available.length} live AI engines: ${verdict}. Mentioned on ${mentioned}/${available.length} (${mentionPct}%), domain cited on ${cited}/${available.length} (${citationPct}%)${topComp ? `; top competitor=${topComp[0]} (${topComp[1]}/${available.length})` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      brand: input.brand,
      prompt: input.prompt,
      summary,
      share_of_voice: {
        engines_checked: available.length,
        engines_mentioning_brand: mentioned,
        engines_citing_domain: cited,
        brand_mention_rate_pct: mentionPct,
        brand_citation_rate_pct: citationPct,
        top_competitor_by_mentions: topComp ? topComp[0] : null,
        top_competitor_engine_count: topComp ? topComp[1] : 0,
      },
      engine_matrix: matrix,
      blind_spot_engines: blindSpots.slice(0, 5),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R27',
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
