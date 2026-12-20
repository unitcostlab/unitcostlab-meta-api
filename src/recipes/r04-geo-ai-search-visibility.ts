import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import {
  asArray,
  asRecord,
  defineRecipe,
  normalizeDomainToken,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  truncateStr,
} from './types.js';

const AI_CRAWLER_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'PerplexityBot',
  'Google-Extended',
] as const;

export const R04InputSchema = z
  .strictObject({
    brand_domain: z
      .string()
      .trim()
      .min(3)
      .max(120)
      .describe('Target brand root domain to measure in Google organic, Google AI Overview, and ChatGPT Search (e.g. "linear.app").'),
    queries: z
      .array(z.string().trim().min(2).max(160))
      .min(1)
      .max(3)
      .describe('1 to 3 high-intent buyer search queries to probe live across Google SERP, AI Overview, and ChatGPT.'),
    brand_aliases: z
      .array(z.string().trim().min(2).max(60))
      .max(5)
      .optional()
      .describe('Optional brand name aliases or product names (e.g. ["Linear", "Linear App"]) used for text mention matching.'),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'country must be a 2-letter ISO code (e.g. US, GB).')
      .default('US')
      .describe('Two-letter ISO country code for Google and ChatGPT localization (default: US).'),
    check_site_crawler_access: z
      .boolean()
      .default(true)
      .describe('Set true to fetch live https://<brand_domain>/robots.txt and /llms.txt and flag blocked AI crawlers.'),
  })
  .describe('Measure live brand visibility across Google organic SERP, Google AI Overview, ChatGPT citations, and site AI crawler readiness.');

const QueryMatrixRowSchema = z.object({
  query: z.string(),
  google_organic_rank: z.number().int().positive().nullable(),
  google_ai_overview_present: z.boolean(),
  google_ai_overview_cited: z.boolean(),
  chatgpt_mentioned: z.boolean(),
  chatgpt_cited: z.boolean(),
  chatgpt_in_search_results: z.boolean(),
  top_cited_competitors: z.array(z.string()).max(4),
});

export const R04OutputSchema = z.object({
  verdict: z.enum([
    'CRAWLER_BLOCKED',
    'SEO_ONLY_AI_BLIND',
    'STRONG_GEO',
    'PARTIAL_GEO_GAP',
    'LOW_VISIBILITY',
  ]),
  summary: z.string(),
  geo_score_0_to_100: z.number().int().min(0).max(100),
  brand: z.object({
    domain: z.string(),
    aliases_checked: z.array(z.string()).max(6),
    country: z.string(),
  }),
  query_matrix: z.array(QueryMatrixRowSchema).min(1).max(3),
  top_competing_cited_domains: z.array(z.object({ domain: z.string(), citations: z.number().int().positive() })).max(6),
  crawler_readiness: z.object({
    checked: z.boolean(),
    robots_txt_status: z.number().int().nullable(),
    llms_txt_present: z.boolean().nullable(),
    blocked_ai_crawlers: z.array(z.string()).max(6),
  }),
  prioritized_fixes: z.array(z.string()).max(5),
  coverage_gaps: z.array(z.string()).max(8),
  sources: z.array(RecipeSourceReceiptSchema),
  meta: RecipeMetaSchema,
});

function domainMatches(candidateUrlOrHost: string | null, targetDomain: string): boolean {
  if (!candidateUrlOrHost) return false;
  const host = normalizeDomainToken(candidateUrlOrHost);
  if (!host) return false;
  return host === targetDomain || host.endsWith(`.${targetDomain}`);
}

function parseGoogleOrganic(payload: unknown, targetDomain: string): { rank: number | null; competitors: string[] } {
  const root = asRecord(payload);
  const rows = root?.organic_results ?? root?.results ?? root?.organic ?? asRecord(root?.data)?.organic_results;
  if (!Array.isArray(rows)) throw new RecipeUpstreamError('Google organic results were not available.');
  let rank: number | null = null;
  const competitors: string[] = [];

  for (let i = 0; i < rows.length && i < 20; i += 1) {
    const rec = asRecord(rows[i]);
    if (!rec) continue;
    const url = pickString(rec, ['link', 'url', 'href', 'displayed_link', 'domain']);
    const pos = typeof rec.position === 'number' && rec.position > 0 ? Math.round(rec.position) : i + 1;
    if (domainMatches(url, targetDomain)) {
      if (rank === null || pos < rank) rank = pos;
    } else {
      const host = url ? normalizeDomainToken(url) : null;
      if (host && !competitors.includes(host)) competitors.push(host);
    }
  }
  return { rank, competitors: competitors.slice(0, 6) };
}

function collectUrlsAndText(
  payload: unknown,
  opts?: { respectFootnote?: boolean },
): { text: string; urls: string[]; searched: string[] } {
  const urls: string[] = [];
  const searched: string[] = [];
  const textParts: string[] = [];
  const respectFootnote = opts?.respectFootnote ?? false;

  const pushUrl = (raw: unknown): void => {
    if (typeof raw === 'string' && /^https?:\/\//i.test(raw.trim())) {
      urls.push(raw.trim());
    }
  };

  const root = asRecord(payload);
  if (!root) {
    return { text: typeof payload === 'string' ? payload : '', urls: [], searched };
  }

  const nested = asRecord(root.ai_overview) ?? asRecord(root.result) ?? asRecord(root.data) ?? root;
  for (const key of ['answer', 'text', 'markdown', 'content', 'response', 'summary', 'overview']) {
    const val = nested[key] ?? root[key];
    if (typeof val === 'string' && val.trim()) textParts.push(val.trim());
  }

  // Gather text blocks (and nested list items in Litescrape AI Overview) if structured
  for (const block of asArray(nested.text_blocks ?? nested.blocks ?? root.text_blocks)) {
    const rec = asRecord(block);
    const snippet = pickString(rec, ['snippet', 'text', 'title', 'content']);
    if (snippet) textParts.push(snippet);
    for (const sub of asArray(rec?.list)) {
      const subRec = asRecord(sub);
      const subText = pickString(subRec, ['snippet', 'text', 'title', 'content']);
      if (subText) textParts.push(subText);
    }
  }

  // Gather references / citations / sources.
  // For Cloro ChatGPT responses, `sources` is the full inventory of pages searched;
  // `footnote: true` indicates background pages NOT linked/cited in the answer.
  for (const envelope of new Set([nested, root])) {
    for (const key of ['references', 'sources', 'citations', 'links', 'search_results']) {
      for (const item of asArray(envelope[key])) {
        const rec = asRecord(item);
        const url = typeof item === 'string' ? item : pickString(rec, ['url', 'link', 'href', 'source_url']);
        if (!url) continue;
        if (key === 'sources' || key === 'search_results') searched.push(url);
        if (key === 'search_results' || (respectFootnote && (rec?.footnote === true ||
            ((key === 'sources' || key === 'links') && rec?.footnote !== false)))) continue;
        pushUrl(url);
      }
    }
  }

  // Also extract inline markdown/raw URLs from answer text
  const combined = textParts.join('\n');
  const inlineUrls = combined.match(/https?:\/\/[^\s)>"']+/gi) ?? [];
  for (const u of inlineUrls.slice(0, 30)) pushUrl(u);

  return { text: combined.replace(/https?:\/\/[^\s)>"']+/gi, ''), urls: [...new Set(urls)], searched };
}

function textMentionsBrand(text: string, aliases: readonly string[]): boolean {
  const lower = text.toLowerCase();
  return aliases.some((alias) => {
    const token = alias.trim().toLowerCase();
    if (!token) return false;
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(lower);
  });
}

function parseBlockedAiCrawlers(robotsTxt: string): string[] {
  const lines = robotsTxt.split(/\r?\n/);
  const rulesByAgent = new Map<string, { disallowRoot: boolean; allowRoot: boolean }>();
  let currentAgents: string[] = [];
  let sawRuleInGroup = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) {
      // RFC 9309: blank lines are non-semantic formatting; group boundaries depend on rule -> user-agent transitions.
      continue;
    }
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const directive = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (directive === 'user-agent') {
      if (sawRuleInGroup) {
        currentAgents = [];
        sawRuleInGroup = false;
      }
      const agent = value.toLowerCase();
      if (agent) {
        currentAgents.push(agent);
        if (!rulesByAgent.has(agent)) {
          rulesByAgent.set(agent, { disallowRoot: false, allowRoot: false });
        }
      }
    } else if (directive === 'disallow' && currentAgents.length > 0) {
      sawRuleInGroup = true;
      if (value === '/' || value === '/*') {
        for (const agent of currentAgents) {
          const entry = rulesByAgent.get(agent);
          if (entry) entry.disallowRoot = true;
        }
      }
    } else if (directive === 'allow' && currentAgents.length > 0) {
      sawRuleInGroup = true;
      if (value === '/' || value === '/*') {
        for (const agent of currentAgents) {
          const entry = rulesByAgent.get(agent);
          if (entry) entry.allowRoot = true;
        }
      }
    }
  }

  const wildcard = rulesByAgent.get('*');
  const blocked: string[] = [];
  for (const bot of AI_CRAWLER_AGENTS) {
    const specific = rulesByAgent.get(bot.toLowerCase());
    if (specific) {
      if (specific.disallowRoot && !specific.allowRoot) blocked.push(bot);
    } else if (wildcard && wildcard.disallowRoot && !wildcard.allowRoot) {
      blocked.push(bot);
    }
  }
  return blocked;
}

export const r04GeoAiSearchVisibility = defineRecipe({
  id: 'R04',
  slug: 'geo-ai-search-visibility',
  mcpName: 'measure_geo_ai_search_visibility',
  shortLabel: 'R04 GEO & AI Search Visibility',
  title: 'Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe',
  domain: 'GEO / AI Search Optimization & SEO Intelligence',
  audience: 'Growth teams, SEO/GEO agencies, SaaS marketers & brand visibility monitors',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 25,
  upstreamCostCapUsd: 0.025,
  latencyTarget: '4–9s live multi-source',
  maxPayloadBytes: 4096,
  tags: ['geo', 'aeo', 'ai-overview', 'chatgpt', 'seo', 'robots-txt', 'llms-txt', 'monid-recipe'],
  requiredIngredients: ['google_search', 'google_ai_overview', 'chatgpt_ask'],
  optionalIngredients: [],
  freeSources: ['Live Public robots.txt AI-Crawler Audit', 'Live Public llms.txt Presence Check'],
  description:
    'Live Generative Engine Optimization (GEO) benchmark comparing a brand’s real-time visibility across Google organic SERP, Google AI Overview, and ChatGPT Search citations alongside live robots.txt/llms.txt AI crawler checks.',
  inputExample: {
    brand_domain: 'linear.app',
    queries: ['best issue tracker for software teams', 'jira alternatives for startups'],
    brand_aliases: ['Linear'],
    country: 'US',
    check_site_crawler_access: true,
  },
  inputSchema: R04InputSchema,
  outputSchema: R04OutputSchema,
  discoverability: {
    slug: 'geo-ai-search-visibility',
    mcpName: 'measure_geo_ai_search_visibility',
    useWhen:
      'Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks.',
    minimumInput: 'Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access).',
    valueAndOutput:
      'Separates search hits, mentions and citations across Google and ChatGPT, with a 0–100 GEO score.',
    scopeBoundary: 'Incomplete required probes return HTTP 503 with no charge.',
    studioRouting: 'For paid ad spy use audit_competitor_ads_and_landing; for company KYB use audit_company_live_due_diligence.',
    llmsRoutingTask: 'Live GEO / AI search visibility across Google SERP, AI Overview, ChatGPT citations & robots.txt blockers',
    registryTitle: 'Live GEO / AI Search Visibility (Google AIO & ChatGPT) | UnitCostLab',
    registryDescription: 'Measure Google organic, AI Overview & ChatGPT brand citations + robots.txt audit ($0.25/call).',
  },
  async execute(runtime, input) {
    const started = performance.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: 0.025,
    });

    const domain = normalizeDomainToken(input.brand_domain);
    if (!domain) {
      throw new DomainNotFoundError('INVALID_INPUT', `Invalid public brand_domain "${input.brand_domain}".`, 400);
    }
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError(
        'Monid visibility runner is not configured on this host (set RECIPE_MONID_*). Zero credits charged.',
      );
    }
    const baseName = domain.split('.')[0] ?? domain;
    const aliases = [...new Set([domain, baseName, ...(input.brand_aliases ?? [])])].slice(0, 6);

    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;

    // Stage 1: Parallel live queries across Google SERP, Google AI Overview, ChatGPT + robots.txt/llms.txt
    const crawlerPromise = input.check_site_crawler_access
      ? Promise.all([
          fetcher(`https://${domain}/robots.txt`, {
            timeoutMs: 4000,
            maxBytes: 64 * 1024,
            maxRedirects: 2,
            headers: { Accept: 'text/plain, */*;q=0.5' },
          }).catch(() => null),
          fetcher(`https://${domain}/llms.txt`, {
            timeoutMs: 4000,
            maxBytes: 64 * 1024,
            maxRedirects: 2,
            headers: { Accept: 'text/plain, text/markdown, */*;q=0.5' },
          }).catch(() => null),
        ])
      : Promise.resolve<[null, null]>([null, null]);

    const queryProbesPromise = Promise.all(
      input.queries.map(async (q) => {
        const [serpRes, aioRes, chatgptRes] = await Promise.all([
          scope.callMonid('google_search', { q, gl: input.country.toLowerCase(), num: 10 }, { required: false }),
          scope.callMonid('google_ai_overview', { q, gl: input.country.toLowerCase() }, { required: false }),
          scope.callMonid(
            'chatgpt_ask',
            { prompt: q, country: input.country, include: { markdown: true } },
            { required: false },
          ),
        ]);
        return { query: q, serpRes, aioRes, chatgptRes };
      }),
    );

    const [[robotsRes, llmsRes], queryResults] = await Promise.all([crawlerPromise, queryProbesPromise]);

    const coverageGaps: string[] = [];
    const competitorCounts = new Map<string, number>();
    const matrixRows: z.output<typeof QueryMatrixRowSchema>[] = [];

    let organicTop10Count = 0;
    let aioCitedCount = 0;
    let aioMentionedCount = 0;
    let chatgptMentionedCount = 0;
    let chatgptCitedCount = 0;

    for (const row of queryResults) {
      // These three probes form one comparison. Missing evidence must
      // never enter its denominator as a confirmed absence.
      if (!row.serpRes || !row.aioRes || !row.chatgptRes)
        throw new RecipeUpstreamError('A required Monid visibility comparison is incomplete.');
      const organic = parseGoogleOrganic(row.serpRes.value, domain);
      const aioPayload = asRecord(row.aioRes.value);
      const aio = collectUrlsAndText(row.aioRes.value);
      const gpt = collectUrlsAndText(row.chatgptRes.value, { respectFootnote: true });
      const aioPresent = aio.text.length > 0 || aio.urls.length > 0;
      const confirmedAbsent = aioPayload?.ai_overview === null || aioPayload?.ai_overview === false;
      if ((!aioPresent && !confirmedAbsent) || (!gpt.text && !gpt.urls.length))
        throw new RecipeUpstreamError('Unrecognized Monid AI response. Visibility is unknown.');
      const aioCited = aio.urls.some(u => domainMatches(u, domain));
      if (!aioCited && textMentionsBrand(aio.text, aliases)) {
        aioMentionedCount++;
        coverageGaps.push('AI Overview mentioned the brand without a matching source URL.');
      }
      const gptCited = gpt.urls.some((u) => domainMatches(u, domain));
      const gptMentioned = textMentionsBrand(gpt.text, aliases);

      if (organic.rank !== null && organic.rank <= 10) organicTop10Count += 1;
      if (aioCited) aioCitedCount += 1;
      if (gptMentioned) chatgptMentionedCount += 1;
      if (gptCited) chatgptCitedCount += 1;

      const rowComp = new Set<string>();
      for (const u of [...aio.urls, ...gpt.urls]) {
        const host = normalizeDomainToken(u);
        if (host && !domainMatches(host, domain)) {
          rowComp.add(host);
          competitorCounts.set(host, (competitorCounts.get(host) ?? 0) + 1);
        }
      }

      matrixRows.push({
        query: row.query,
        google_organic_rank: organic.rank,
        google_ai_overview_present: aioPresent,
        google_ai_overview_cited: aioCited,
        chatgpt_mentioned: gptMentioned,
        chatgpt_cited: gptCited,
        chatgpt_in_search_results: gpt.searched.some(u => domainMatches(u, domain)),
        top_cited_competitors: [...rowComp].slice(0, 4),
      });
    }

    // Crawler readiness synthesis
    let robotsStatus: number | null = null;
    let llmsPresent: boolean | null = null;
    let blockedCrawlers: string[] = [];

    if (input.check_site_crawler_access) {
      robotsStatus = robotsRes?.status ?? null;
      if (robotsRes && robotsRes.ok) {
        blockedCrawlers = parseBlockedAiCrawlers(robotsRes.bodyText);
      }
      scope.recordSource({
        source: `public_web:${domain}/robots.txt`,
        kind: 'public_web',
        status: robotsRes ? 'OK' : 'UNAVAILABLE',
        cost_usd: 0,
        fetched_at: new Date().toISOString(),
        note: robotsRes ? `HTTP ${robotsRes.status}; blocked=${blockedCrawlers.length}` : 'Fetch failed',
      });

      llmsPresent = llmsRes?.ok ? llmsRes.bodyText.trim().length >= 20 : llmsRes?.status === 404 ? false : null;
      if (llmsPresent === null) coverageGaps.push('Could not verify llms.txt availability.');
      scope.recordSource({
        source: `public_web:${domain}/llms.txt`,
        kind: 'public_web',
        status: llmsRes ? 'OK' : 'UNAVAILABLE',
        cost_usd: 0,
        fetched_at: new Date().toISOString(),
        note: llmsRes ? `HTTP ${llmsRes.status}; present=${llmsPresent}` : 'Fetch failed',
      });
    } else {
      scope.recordSource({
        source: 'public_web:crawler_access',
        kind: 'public_web',
        status: 'SKIPPED',
        cost_usd: 0,
        note: 'check_site_crawler_access=false',
      });
    }

    const qCount = input.queries.length;
    const organicShare = organicTop10Count / qCount;
    const aioShare = aioCitedCount / qCount;
    const gptMentionShare = chatgptMentionedCount / qCount;
    const gptCiteShare = chatgptCitedCount / qCount;

    let rawScore =
      organicShare * 25 +
      aioShare * 25 +
      gptMentionShare * 20 +
      gptCiteShare * 20 +
      (llmsPresent ? 10 : 0) -
      (blockedCrawlers.length > 0 ? Math.min(35, blockedCrawlers.length * 12) : 0);
    const geoScore = Math.max(0, Math.min(100, Math.round(rawScore)));

    const aiVisibilityHits = aioCitedCount + aioMentionedCount + chatgptMentionedCount + chatgptCitedCount;
    let verdict: z.output<typeof R04OutputSchema>['verdict'];
    if (blockedCrawlers.length > 0) {
      verdict = 'CRAWLER_BLOCKED';
    } else if (organicTop10Count > 0 && aiVisibilityHits === 0) {
      verdict = 'SEO_ONLY_AI_BLIND';
    } else if (geoScore >= 70 && aioCitedCount > 0 && chatgptMentionedCount > 0) {
      verdict = 'STRONG_GEO';
    } else if (geoScore >= 35 || aiVisibilityHits > 0 || organicTop10Count > 0) {
      verdict = 'PARTIAL_GEO_GAP';
    } else {
      verdict = 'LOW_VISIBILITY';
    }

    const fixes: string[] = [];
    if (blockedCrawlers.length > 0) {
      fixes.push(`Unblock ${blockedCrawlers.join(', ')} in https://${domain}/robots.txt so AI search engines can index core landing pages.`);
    }
    if (llmsPresent === false) {
      fixes.push(`Publish https://${domain}/llms.txt summarizing canonical product facts, pricing, and documentation URLs.`);
    }
    if (organicTop10Count > 0 && aioCitedCount === 0) {
      fixes.push('Add concise answer-first summaries, comparison tables, and Schema.org structured data to capture Google AI Overview citations.');
    }
    if (chatgptCitedCount === 0) {
      const topComp = [...competitorCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      fixes.push(
        topComp
          ? `Earn authoritative third-party comparisons and direct factual citations on domains ChatGPT already cites (e.g. ${topComp}).`
          : 'Publish verifiable benchmark specs, pricing tables, and third-party reviews to earn ChatGPT search citations.',
      );
    }
    if (fixes.length === 0) {
      fixes.push('Maintain citation share by keeping comparison pages, pricing, and /llms.txt refreshed monthly.');
    }

    const topCompetingDomains = [...competitorCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([compDomain, citations]) => ({ domain: compDomain, citations }));

    const summary = truncateStr(
      `GEO score ${geoScore}/100 for ${domain} across ${qCount} query(ies): Google top-10 ${organicTop10Count}/${qCount}, AI Overview cited ${aioCitedCount}/${qCount}, ChatGPT mentioned ${chatgptMentionedCount}/${qCount} (cited ${chatgptCitedCount}/${qCount}). Blocked AI bots: ${blockedCrawlers.length}.`,
      260,
    );

    const output: z.output<typeof R04OutputSchema> = {
      verdict,
      summary,
      geo_score_0_to_100: geoScore,
      brand: {
        domain,
        aliases_checked: aliases,
        country: input.country,
      },
      query_matrix: matrixRows,
      top_competing_cited_domains: topCompetingDomains,
      crawler_readiness: {
        checked: input.check_site_crawler_access,
        robots_txt_status: robotsStatus,
        llms_txt_present: llmsPresent,
        blocked_ai_crawlers: blockedCrawlers,
      },
      prioritized_fixes: fixes.slice(0, 5),
      coverage_gaps: coverageGaps.slice(0, 8),
      sources: [...scope.receipts],
      meta: {
        recipe_id: 'R04',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: scope.maxUpstreamCostUsd,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    };

    const validated = R04OutputSchema.parse(output);
    const responseBytes = Buffer.byteLength(JSON.stringify(validated), 'utf8');
    return { output: validated, upstreamCostUsd: scope.upstreamCostUsd, responseBytes };
  },
});
