import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { normalizePublicDomain, safePublicFetch } from '../core/safe-http.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.1;
const MAX_PAYLOAD_BYTES = 4096;

const SPAM_ANCHOR_RX = /(casino|gambl|poker|slot|viagra|cialis|pharma|porn|xxx|betting|essay|payday|loan|crypto\s*signal|博彩|菠菜|色情|代孕)/i;

const inputSchema = z.strictObject({
  domain: z.string().trim().min(3).max(180)
    .describe('Target domain being evaluated for acquisition, expired-domain auction or brand transfer (e.g. "cloudflare.com").'),
  asking_price_usd: z.number().positive().max(10_000_000).optional()
    .describe('Optional seller asking price or auction bid in USD to benchmark price per referring domain and authority.'),
  include_anchors: z.boolean().default(true)
    .describe('Set true to inspect top-5 Ahrefs backlink anchor texts (hard-capped at limit=5) for PBN/casino/pharma spam.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'CLEAN_ACQUISITION_CANDIDATE',
    'PROCEED_WITH_DISCOUNT',
    'HIGH_PENALTY_OR_PBN_RISK',
    'LIMITED_EVIDENCE',
  ]),
  domain: z.string(),
  summary: z.string(),
  authority_and_links: z.object({
    domain_rating: z.number().nullable(),
    ahrefs_rank: z.number().int().nullable(),
    live_backlinks: z.number().int().nullable(),
    all_time_backlinks: z.number().int().nullable(),
    live_refdomains: z.number().int().nullable(),
    all_time_refdomains: z.number().int().nullable(),
    refdomain_survival_pct: z.number().nullable(),
    top_anchors: z.array(z.string()).max(5),
    spam_anchor_hits: z.number().int(),
  }),
  indexation_and_history: z.object({
    google_indexed_sample_count: z.number().int().nullable(),
    google_ai_overview_present: z.boolean().nullable(),
    monthly_web_visits: z.number().int().nullable(),
    detected_tech_count: z.number().int().nullable(),
    wayback_snapshots: z.number().int().nullable(),
    wayback_first_year: z.number().int().nullable(),
    wayback_last_year: z.number().int().nullable(),
    wayback_redirect_or_error_pct: z.number().nullable(),
    asking_price_per_live_refdomain_usd: z.number().nullable(),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

interface WaybackSummary {
  snapshots: number;
  firstYear: number | null;
  lastYear: number | null;
  badStatusPct: number | null;
}

async function fetchWaybackHistory(
  fetcher: typeof safePublicFetch,
  domain: string,
): Promise<WaybackSummary | null> {
  const url = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}&output=json&fl=timestamp,statuscode&collapse=timestamp:6&limit=60`;
  const res = await fetcher(url, { timeoutMs: 8_000, maxBytes: 120_000 });
  if (!res.ok || !res.bodyText) return null;
  const parsed = JSON.parse(res.bodyText) as unknown;
  if (!Array.isArray(parsed) || res.truncated) return null;
  if (parsed.length <= 1) {
    return { snapshots: 0, firstYear: null, lastYear: null, badStatusPct: null };
  }
  const rows = parsed.slice(1).filter((r): r is unknown[] => Array.isArray(r) && r.length >= 2);
  const years: number[] = [];
  let bad = 0;
  for (const row of rows) {
    const ts = String(row[0] ?? '');
    const yr = Number(ts.slice(0, 4));
    if (Number.isInteger(yr) && yr >= 1996 && yr <= 2035) years.push(yr);
    const status = Number(row[1]);
    if (!/^\d{14}$/.test(ts) || !Number.isInteger(status) || status < 100 || status > 599) return null;
    if (status >= 300) bad += 1;
  }
  return {
    snapshots: rows.length,
    firstYear: years.length ? Math.min(...years) : null,
    lastYear: years.length ? Math.max(...years) : null,
    badStatusPct: rows.length ? round2((bad / rows.length) * 100) : null,
  };
}

export const r19 = defineRecipe({
  id: 'R19',
  slug: 'domain-acquisition-risk-audit',
  mcpName: 'audit_domain_acquisition_risk',
  shortLabel: 'Domain Acquisition Risk',
  title: 'Domain Acquisition, SEO Penalty & PBN Risk Audit',
  domain: 'Domain Investing, SEO Due Diligence & M&A',
  audience: 'Domain investors, SEO agencies, niche-site acquirers, and brand M&A diligence agents',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–14s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'seo', 'ahrefs', 'domains', 'wayback'],
  requiredIngredients: ['ahrefs_domain_rating', 'ahrefs_backlinks_stats', 'similarweb_overview'],
  optionalIngredients: ['google_search', 'ahrefs_anchors', 'dataforseo_domain_tech', 'google_ai_overview'],
  freeSources: ['Wayback Machine CDX archive history API', 'Deterministic PBN / link-decay / de-indexation risk model'],
  description: 'Crosses Ahrefs Domain Rating, live-vs-all-time backlink decay, top-5 anchor spam screening, Google indexation, Similarweb traffic, tech footprint and Wayback Machine history before buying a domain.',
  inputExample: {
    domain: 'cloudflare.com',
    asking_price_usd: 15000,
    include_anchors: true,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'domain-acquisition-risk-audit',
    mcpName: 'audit_domain_acquisition_risk',
    useWhen: 'Use before buying an expired, auction or brand domain to detect SEO penalties, PBN link decay, spam anchors and Wayback history gaps.',
    minimumInput: 'Requires target domain (optional asking_price_usd and include_anchors).',
    valueAndOutput: 'Fuses Ahrefs DR, live-vs-all-time backlinks, top-5 anchors, Google indexation, Similarweb traffic and Wayback history into a risk verdict.',
    scopeBoundary: 'Not for brand AI search citation audits or company KYB checks.',
    studioRouting: 'For AI search visibility, use measure_geo_ai_search_visibility; for KYB, use audit_company_live_due_diligence.',
    llmsRoutingTask: 'Audit domain acquisition value, SEO de-indexation penalty, PBN link decay and spam anchor risk',
    registryTitle: 'Domain Acquisition, SEO Penalty & PBN Risk Audit | UnitCostLab',
    registryDescription: 'Ahrefs DR/anchors × Wayback × Google indexation domain acquisition audit — $0.50/call ($0 on err).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const cleanDomain = normalizePublicDomain(input.domain);
    if (!cleanDomain) {
      throw new DomainNotFoundError('INVALID_INPUT', 'Invalid public domain supplied.', 400);
    }
    const startedAt = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);
    const indexQuery = `site:${cleanDomain}`;
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;

    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [drRes, blRes, anchorsRes, swRes, techRes, serpRes, aioRes, waybackRaw] = await Promise.all([
      scope.callMonid('ahrefs_domain_rating', { target: cleanDomain, date: todayIso }, { required: true }),
      scope.callMonid('ahrefs_backlinks_stats', { target: cleanDomain, date: todayIso }, { required: true }),
      input.include_anchors
        ? scope.callMonid('ahrefs_anchors', { target: cleanDomain, limit: 5 }, { required: false })
        : Promise.resolve(null),
      scope.callMonid('similarweb_overview', { domain: cleanDomain }, { required: true }),
      scope.callMonid('dataforseo_domain_tech', { target: cleanDomain }, { required: false }),
      scope.callMonid('google_search', { q: indexQuery, gl: 'us', num: 10 }, { required: false }),
      scope.callMonid('google_ai_overview', { q: indexQuery, gl: 'us' }, { required: false }),
      fetchWaybackHistory(fetcher, cleanDomain).catch(() => null),
    ]);
    assertMultiSourceQuorum(scope, 2, 'R19 domain-acquisition-risk-audit');

    const waybackRes = waybackRaw;
    scope.recordSource({
      source: 'wayback:cdx',
      kind: 'public_web',
      status: waybackRes ? 'OK' : 'UNAVAILABLE',
      cost_usd: 0,
    });

    // Ahrefs DR
    const drRoot = asRecord(drRes?.value);
    const drNode = asRecord(drRoot?.domain_rating) ?? asRecord(drRoot?.data) ?? drRoot;
    const domainRating = pickNumber(drNode, ['domain_rating', 'dr']);
    const ahrefsRank = pickNumber(drNode, ['ahrefs_rank', 'rank']);

    // Ahrefs Backlinks Stats
    const blRoot = asRecord(blRes?.value);
    const blNode = asRecord(blRoot?.metrics ?? blRoot?.stats ?? blRoot?.data ?? blRoot);
    const liveBacklinks = pickNumber(blNode, ['live', 'live_backlinks', 'backlinks']);
    const allTimeBacklinks = pickNumber(blNode, ['all_time', 'all_time_backlinks', 'backlinks_all_time']);
    const liveRefdomains = pickNumber(blNode, ['live_refdomains', 'refdomains', 'referring_domains']);
    const allTimeRefdomains = pickNumber(blNode, ['all_time_refdomains', 'refdomains_all_time']);
    const refdomainSurvivalPct = liveRefdomains !== null && allTimeRefdomains !== null && allTimeRefdomains > 0
      ? round2((liveRefdomains / allTimeRefdomains) * 100)
      : null;

    // Ahrefs top-5 anchors
    const anchorRoot = asRecord(anchorsRes?.value);
    const anchorRows = asArray(anchorRoot?.anchors ?? anchorRoot?.data ?? anchorRoot?.items ?? anchorsRes?.value);
    const topAnchors: string[] = [];
    let spamAnchorHits = 0;
    for (const row of anchorRows.slice(0, 5)) {
      const rec = asRecord(row);
      const text = typeof row === 'string' ? row.trim() : pickString(rec, ['anchor', 'text', 'anchor_text']);
      if (text) {
        topAnchors.push(truncateStr(text, 60));
        if (SPAM_ANCHOR_RX.test(text)) spamAnchorHits += 1;
      }
    }

    // Google indexation + AIO (distinguish parsed zero results from schema-drifted/unparseable payloads)
    const serpRoot = asRecord(serpRes?.value);
    const serpKnownArray = [
      serpRoot?.organic_results,
      serpRoot?.results,
      serpRoot?.items,
      serpRoot?.data,
    ].find((candidate): candidate is unknown[] => Array.isArray(candidate));
    const serpExplicitZero =
      serpRoot?.total_results === 0 ||
      serpRoot?.no_results === true ||
      pickString(asRecord(serpRoot?.search_information), ['organic_results_state'])?.toLowerCase().includes('fully empty') === true;
    const indexed = (serpKnownArray ?? []).filter(row => {
      const url = pickString(asRecord(row), ['url', 'link', 'target']);
      if (!url) return false;
      const host = normalizePublicDomain(url);
      return host === cleanDomain || host?.endsWith(`.${cleanDomain}`);
    });
    const serpParsedOk = Boolean(serpRes && (indexed.length > 0 || (serpExplicitZero && !serpKnownArray?.length)));
    const serpParseFailed = Boolean(serpRes && !serpParsedOk);
    const googleIndexedSampleCount = serpParsedOk ? indexed.length : null;
    const aioRoot = asRecord(aioRes?.value);
    const aioInner = asRecord(aioRoot?.ai_overview) ?? aioRoot;
    const aioPresent = aioRes
      ? Boolean(
          pickString(aioInner, ['text', 'answer', 'overview', 'ai_overview']) ||
            asArray(aioInner?.text_blocks ?? aioInner?.references ?? aioInner?.sources).length > 0,
        )
      : null;

    // Similarweb & Tech
    const swRoot = asRecord(swRes?.value);
    const swNode = asRecord(swRoot?.data ?? swRoot?.overview ?? swRoot);
    const monthlyVisits = pickNumber(swNode, ['monthly_visits', 'monthlyVisits', 'visits', 'total_visits', 'totalVisits']);

    const techRoot = Array.isArray(techRes?.value) ? asRecord(techRes.value[0]) : asRecord(techRes?.value);
    const techFirstTask = asRecord(asArray(techRoot?.tasks)[0]);
    const techNode = asRecord(asArray(techFirstTask?.result)[0]) ?? techRoot;
    const techInner = asRecord(techNode?.technologies ?? techNode?.data ?? techNode);
    const detectedTechCount = techInner
      ? Object.values(techInner).reduce<number>((sum, val) => {
          if (Array.isArray(val)) return sum + val.length;
          const subRec = asRecord(val);
          if (subRec) {
            return sum + Object.values(subRec).reduce<number>((subSum, subVal) => {
              if (Array.isArray(subVal)) return subSum + subVal.length;
              return subSum + 1;
            }, 0);
          }
          return sum;
        }, 0)
      : null;

    const pricePerRefdomain = input.asking_price_usd !== undefined && liveRefdomains !== null && liveRefdomains > 0
      ? round2(input.asking_price_usd / liveRefdomains)
      : null;

    // Risk analysis
    const riskFlags: string[] = [];
    let severity = 0;
    if (spamAnchorHits > 0) {
      riskFlags.push(`Spam / casino / pharma anchor poisoning detected (${spamAnchorHits} of top ${topAnchors.length} anchors).`);
      severity += 3;
    }
    if ((domainRating ?? 0) >= 35 && googleIndexedSampleCount === 0) {
      riskFlags.push(`De-indexation warning: strong DR (${round2(domainRating!)}) with 0 pages returned for site:${cleanDomain}.`);
      severity += 3;
    }
    if (refdomainSurvivalPct !== null && refdomainSurvivalPct < 25 && (allTimeRefdomains ?? 0) >= 50) {
      riskFlags.push(`Severe backlink churn: only ${refdomainSurvivalPct}% of historical referring domains remain live (classic PBN drop signal).`);
      severity += 2;
    }
    if ((domainRating ?? 0) >= 45 && monthlyVisits !== null && monthlyVisits < 500) {
      riskFlags.push(`Authority-traffic divergence: DR ${round2(domainRating!)} paired with negligible human traffic (${Math.round(monthlyVisits)} visits/mo).`);
      severity += 1;
    }
    if (waybackRes?.badStatusPct !== null && waybackRes?.badStatusPct !== undefined && waybackRes.badStatusPct >= 60) {
      riskFlags.push(`Unstable Wayback archive history: ${waybackRes.badStatusPct}% of sampled snapshots were 3xx/4xx/5xx redirects or errors.`);
      severity += 1;
    }

    let verdict: z.output<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if (domainRating !== null || liveRefdomains !== null) {
      if (severity >= 3) verdict = 'HIGH_PENALTY_OR_PBN_RISK';
      else if (severity >= 1) verdict = 'PROCEED_WITH_DISCOUNT';
      else if (indexed.length > 0 && waybackRes?.firstYear && waybackRes.snapshots > 0) verdict = 'CLEAN_ACQUISITION_CANDIDATE';
    }

    const limitations = [
      'Ahrefs anchor inspection is hard-capped to top 5 anchors to bound per-row billing; inspect full anchor exports before wiring large acquisition sums.',
      'Google Search Console manual-action notices are private to the verified domain owner and cannot be read externally.',
    ];
    if (!waybackRes?.firstYear) limitations.push('No verified archive history. Historical use remains unknown.');
    if (!serpRes) limitations.push('No verified Google site index response. Indexation remains unknown.');
    if (serpParseFailed) {
      limitations.push('Google site: search response failed schema parsing (unrecognized fields); indexation count is unknown and no de-indexation penalty was inferred.');
    }
    const sources = scope.receipts.slice(0, 8).map((r) =>
      serpParseFailed && r.source.includes('google') && !r.source.includes('ai_overview') && !r.source.includes('ai-overview')
        ? { ...r, status: 'UNAVAILABLE' as const, note: 'SERP response schema unrecognized; parse failed.' }
        : r,
    );

    const summary = truncateStr(
      `Verdict ${verdict} for ${cleanDomain}: Ahrefs DR ${domainRating !== null ? round2(domainRating) : 'n/a'}, `
      + `live refdomains ${liveRefdomains !== null ? Math.round(liveRefdomains).toLocaleString('en-US') : 'n/a'} `
      + `(survival ${refdomainSurvivalPct ?? 'n/a'}%), spam anchors ${spamAnchorHits}, Google site: hits ${googleIndexedSampleCount ?? 'n/a'}, `
      + `Wayback ${waybackRes ? `${waybackRes.snapshots} snaps (${waybackRes.firstYear ?? '?'}–${waybackRes.lastYear ?? '?'})` : 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      domain: cleanDomain,
      summary,
      authority_and_links: {
        domain_rating: domainRating !== null ? round2(domainRating) : null,
        ahrefs_rank: ahrefsRank !== null ? Math.round(ahrefsRank) : null,
        live_backlinks: liveBacklinks !== null ? Math.round(liveBacklinks) : null,
        all_time_backlinks: allTimeBacklinks !== null ? Math.round(allTimeBacklinks) : null,
        live_refdomains: liveRefdomains !== null ? Math.round(liveRefdomains) : null,
        all_time_refdomains: allTimeRefdomains !== null ? Math.round(allTimeRefdomains) : null,
        refdomain_survival_pct: refdomainSurvivalPct,
        top_anchors: topAnchors,
        spam_anchor_hits: spamAnchorHits,
      },
      indexation_and_history: {
        google_indexed_sample_count: googleIndexedSampleCount,
        google_ai_overview_present: aioPresent,
        monthly_web_visits: monthlyVisits !== null ? Math.round(monthlyVisits) : null,
        detected_tech_count: detectedTechCount,
        wayback_snapshots: waybackRes?.snapshots ?? null,
        wayback_first_year: waybackRes?.firstYear ?? null,
        wayback_last_year: waybackRes?.lastYear ?? null,
        wayback_redirect_or_error_pct: waybackRes?.badStatusPct ?? null,
        asking_price_per_live_refdomain_usd: pricePerRefdomain,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources,
      meta: {
        recipe_id: 'R19',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: sources.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: sources.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
