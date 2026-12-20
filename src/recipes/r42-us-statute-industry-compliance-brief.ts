import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  truncateStr,
} from './types.js';

const CAP_USD = 0.11;
const MAX_PAYLOAD_BYTES = 4096;

const US_STATE_CODES = [
  'al', 'ak', 'az', 'ar', 'ca', 'co', 'ct', 'de', 'dc', 'fl', 'ga', 'hi', 'id',
  'il', 'in', 'ia', 'ks', 'ky', 'la', 'me', 'md', 'ma', 'mi', 'mn', 'ms', 'mo',
  'mt', 'ne', 'nv', 'nh', 'nj', 'nm', 'ny', 'nc', 'nd', 'oh', 'ok', 'or', 'pa',
  'pr', 'ri', 'sc', 'sd', 'tn', 'tx', 'ut', 'vt', 'va', 'wa', 'wv', 'wi', 'wy',
] as const;

const inputSchema = z.strictObject({
  citations: z.array(z.string().trim().min(3).max(120)).min(1).max(4)
    .describe('1 to 4 US federal or state Bluebook statutory/CFR citations to resolve via Vaquill (e.g. ["16 C.F.R. 1213", "15 U.S.C. 2063"]).'),
  product_or_topic: z.string().trim().min(2).max(120)
    .describe('Regulated product category or compliance topic for Exa enforcement search and live CPSC/FDA recall lookup (e.g. "lithium battery infant monitor").'),
  state: z.enum(US_STATE_CODES).optional()
    .describe('Optional lowercase two-letter US state jurisdiction (e.g. "ca", "ny") when resolving state-specific statutory citations.'),
  agency_focus: z.enum(['auto', 'cpsc', 'fda', 'ftc']).default('auto')
    .describe('Regulatory recall feed focus: "auto" (checks CPSC + FDA), "cpsc" (consumer goods), "fda" (food/drug/device), or "ftc".'),
});

const ResolvedStatuteSchema = z.object({
  citation: z.string(),
  resolved: z.boolean(),
  title_or_heading: z.string().nullable(),
  jurisdiction: z.string().nullable(),
  snippet: z.string().nullable(),
});

const RegulatoryHitSchema = z.object({
  source: z.string(),
  title: z.string(),
  date: z.string().nullable(),
  url: z.string().nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'ACTIVE_RECALL_OR_ENFORCEMENT_RISK',
    'STATUTES_VERIFIED_MONITOR_GUIDANCE',
    'STATUTES_VERIFIED_CLEAN_RECALLS',
    'UNRESOLVED_CITATIONS_REVIEW',
    'LIMITED_EVIDENCE',
  ]),
  product_or_topic: z.string(),
  summary: z.string(),
  statute_verification: z.object({
    requested_count: z.number().int(),
    resolved_count: z.number().int(),
    citations: z.array(ResolvedStatuteSchema).max(4),
  }),
  enforcement_and_recalls: z.object({
    cpsc_recalls_found: z.number().int().nullable(),
    fda_enforcements_found: z.number().int().nullable(),
    exa_regulatory_articles: z.number().int(),
    recent_alerts: z.array(RegulatoryHitSchema).max(5),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function normalizeCitationKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/§|sec\.|section|part|pt\./gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function citationMatchesRow(requested: string, row: Record<string, unknown>, expectedState?: string): boolean {
  const secRec = asRecord(row.section);
  const contRec = asRecord(row.container);
  const candidates = [
    pickString(row, ['inputCitation', 'citation', 'input', 'query', 'normalized_citation']),
    pickString(secRec, ['citation', 'citationShort', 'label']),
    pickString(contRec, ['citation', 'label']),
  ].filter((c): c is string => Boolean(c));
  if (candidates.length === 0) return false;

  const reqNorm = normalizeCitationKey(requested);
  const reqNums = reqNorm.match(/\d+[a-z0-9-]*/g) ?? [];
  const reqTokens = reqNorm.split(' ').filter((t) => t.length >= 2);
  if (reqTokens.length === 0) return false;

  if (expectedState) {
    const rowState = (pickString(secRec, ['state', 'jurisdiction']) ?? pickString(row, ['state', 'jurisdiction']) ?? '').toLowerCase();
    if (rowState && rowState !== 'us' && rowState !== 'federal' && rowState !== expectedState.toLowerCase()) {
      return false;
    }
  }

  for (const cand of candidates) {
    const candNorm = normalizeCitationKey(cand);
    if (candNorm === reqNorm) return true;
    // All numeric title/section identifiers in the requested citation must appear in the returned citation.
    const candWords = new Set(candNorm.split(' '));
    const numsMatch = reqNums.length > 0 && reqNums.every((n) => candWords.has(n));
    const nonNumReq = reqTokens.filter((t) => !/^\d/.test(t));
    const codeMatch = nonNumReq.length === 0 || nonNumReq.every((t) => candWords.has(t));
    if (numsMatch && codeMatch) return true;
  }
  return false;
}

export const r42 = defineRecipe({
  id: 'R42',
  slug: 'us-statute-industry-compliance-brief',
  mcpName: 'audit_us_statute_compliance_brief',
  shortLabel: 'US Statute & Recall Brief',
  title: 'US Federal/State Statute & Live Recall Compliance Brief',
  domain: 'US Legal, Regulatory & Product Safety Compliance',
  audience: 'Compliance counsel, regulatory ops teams, and US consumer/healthcare importers',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 55,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–14s live Vaquill × Exa × CPSC/openFDA compliance brief',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'legal', 'statutes', 'vaquill', 'exa', 'cpsc', 'fda', 'compliance'],
  requiredIngredients: ['vaquill_us_statutes', 'exa_search'],
  optionalIngredients: [],
  freeSources: ['CPSC SaferProducts Official Recalls API', 'openFDA Enforcement Reports API'],
  description: 'Resolves up to 4 US federal/state Bluebook statute or CFR citations via Vaquill, pairs Exa regulatory guidance search, and checks live CPSC and openFDA recall feeds.',
  inputExample: {
    citations: ['16 C.F.R. 1213', '15 U.S.C. 2063'],
    product_or_topic: 'bunk bed guardrail consumer safety',
    agency_focus: 'cpsc',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'us-statute-industry-compliance-brief',
    mcpName: 'audit_us_statute_compliance_brief',
    useWhen: 'Use when verifying US federal or state Bluebook statute/CFR citations alongside live CPSC/FDA recalls and recent enforcement actions.',
    minimumInput: 'Requires 1–4 Bluebook citations and product_or_topic (optional state, agency_focus).',
    valueAndOutput: 'Fuses Vaquill statutory text resolution, Exa regulatory guidance and CPSC/openFDA recall APIs into a cited compliance brief.',
    scopeBoundary: 'Not for formal legal representation, non-US statutory codes, or patent prior-art searches.',
    llmsRoutingTask: 'Verify US federal/state statute citations via Vaquill and cross-check Exa regulatory guidance plus live CPSC/FDA recalls',
    registryTitle: 'US Statute & Live Recall Compliance Brief | UnitCostLab',
    registryDescription: 'Vaquill US statutes × Exa regulatory search × CPSC/openFDA recalls — $0.55/call ($0 on err).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const boundedCitations = input.citations.slice(0, 4);
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const runCpsc = input.agency_focus === 'auto' || input.agency_focus === 'cpsc';
    const runFda = input.agency_focus === 'auto' || input.agency_focus === 'fda';
    const topicKeyword = input.product_or_topic;
    const cpscUrl = 'https://www.saferproducts.gov/RestWebServices/Recall?format=json&ProductName=' + encodeURIComponent(topicKeyword);
    const fdaUrl = 'https://api.fda.gov/drug/enforcement.json?search=' + encodeURIComponent('product_description:"' + topicKeyword.replace(/["\\]/g, ' ') + '"') + '&limit=5';

    const cpscPromise = runCpsc
      ? fetcher(
          cpscUrl,
          { timeoutMs: 4500, headers: { Accept: 'application/json' } },
        )
          .then((res) => {
            if (!res.ok || res.truncated || res.finalUrl !== cpscUrl) throw Error('Incomplete CPSC response');
            const parsed = JSON.parse(res.bodyText);
            if (!Array.isArray(parsed) || parsed.some((row) => !row?.RecallID && !row?.RecallNumber && !row?.Title)) {
              throw Error('Invalid CPSC results');
            }
            const rows = asArray(parsed).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
            scope.recordSource({ source: 'cpsc:saferproducts_recalls', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
            return rows;
          })
          .catch(() => {
            scope.recordSource({ source: 'cpsc:saferproducts_recalls', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
            return null;
          })
      : Promise.resolve(null);

    const fdaPromise = runFda
      ? fetcher(
          fdaUrl,
          { timeoutMs: 4500, headers: { Accept: 'application/json' } },
        )
          .then((res) => {
            if (res.truncated || res.finalUrl !== fdaUrl) throw Error('Incomplete openFDA response');
            const parsed = asRecord(JSON.parse(res.bodyText));
            const error = asRecord(parsed?.error);
            const noMatches = res.status === 404 && error?.code === 'NOT_FOUND' && /^No matches found[.]?$/i.test(String(error.message));
            const results = noMatches ? [] : res.ok ? parsed?.results : null;
            if (!Array.isArray(results) || results.some((row) => !row?.recall_number && !row?.product_description && !row?.reason_for_recall)) {
              throw Error('Invalid openFDA results');
            }
            const rows = results.map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
            scope.recordSource({ source: 'openfda:enforcement_api', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
            return rows;
          })
          .catch(() => {
            scope.recordSource({ source: 'openfda:enforcement_api', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
            return null;
          })
      : Promise.resolve(null);

    const [vaquillRes, exaRes, cpscRows, fdaRows] = await Promise.all([
      scope.callMonid(
        'vaquill_us_statutes',
        {
          citations: boundedCitations,
          ...(input.state ? { state: input.state } : {}),
        },
        { required: false },
      ),
      scope.callMonid(
        'exa_search',
        {
          query: `${input.product_or_topic} ${boundedCitations[0] ?? ''} US federal regulatory enforcement compliance guidance`,
          type: 'auto',
          numResults: 8,
        },
        { required: false },
      ),
      cpscPromise,
      fdaPromise,
    ]);

    if (!vaquillRes && !exaRes) {
      throw new RecipeUpstreamError('Both Vaquill statutory resolution and Exa regulatory search failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R42 us-statute-industry-compliance-brief');

    const vRec = asRecord(vaquillRes?.value);
    const vList = asArray(vRec?.results ?? vRec?.statutes ?? vRec?.citations ?? vRec?.data ?? vaquillRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));

    const resolvedCitations = boundedCitations.map((cit) => {
      // Strictly match requested Bluebook citation; NEVER backfill an unrelated row by array index.
      const matched = vList.find((r) => citationMatchesRow(cit, r, input.state)) ?? null;
      const sec = asRecord(matched?.section);
      const cont = asRecord(matched?.container);
      const text = pickString(sec, ['excerpt', 'text', 'body', 'content', 'snippet', 'summary'])
        ?? pickString(matched, ['excerpt', 'text', 'body', 'content', 'snippet', 'summary']);
      const heading = matched?.matchLevel === 'container'
        ? (pickString(cont, ['label', 'title']) ?? pickString(sec, ['title', 'heading']) ?? pickString(matched, ['title', 'heading', 'section_title', 'name']))
        : (pickString(sec, ['title', 'heading', 'name']) ?? pickString(cont, ['label', 'title']) ?? pickString(matched, ['title', 'heading', 'section_title', 'name']));
      const jurisdiction = pickString(sec, ['state', 'jurisdiction', 'corpusType'])
        ?? pickString(matched, ['jurisdiction', 'state', 'corpus', 'corpusType'])
        ?? (input.state ? input.state.toUpperCase() : 'US');
      const isResolved = Boolean(matched && (matched.resolved === true || matched.found === true || text || heading));
      return {
        citation: cit,
        resolved: isResolved,
        title_or_heading: isResolved && heading ? truncateStr(heading, 90) : null,
        jurisdiction: isResolved ? jurisdiction : null,
        snippet: isResolved && text ? truncateStr(text, 140) : null,
      };
    });
    const resolvedCount = resolvedCitations.filter((c) => c.resolved).length;

    const eRec = asRecord(exaRes?.value);
    const exaRows = asArray(eRec?.results ?? eRec?.data ?? exaRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));

    const alerts: Array<z.infer<typeof RegulatoryHitSchema>> = [];
    for (const r of (cpscRows ?? []).slice(0, 2)) {
      alerts.push({
        source: 'CPSC Recall',
        title: truncateStr(pickString(r, ['Title', 'Description']) ?? 'CPSC Safety Recall', 100),
        date: pickString(r, ['RecallDate', 'LastPublishDate']),
        url: pickString(r, ['URL']),
      });
    }
    for (const r of (fdaRows ?? []).slice(0, 2)) {
      alerts.push({
        source: 'openFDA Enforcement',
        title: truncateStr(pickString(r, ['reason_for_recall', 'product_description']) ?? 'FDA Enforcement Action', 100),
        date: pickString(r, ['recall_initiation_date', 'report_date']),
        url: null,
      });
    }
    for (const r of exaRows.slice(0, Math.max(1, 5 - alerts.length))) {
      alerts.push({
        source: 'Exa Regulatory Web',
        title: truncateStr(pickString(r, ['title']) ?? 'Regulatory article', 100),
        date: pickString(r, ['publishedDate', 'published_date']),
        url: pickString(r, ['url']),
      });
    }

    const recallTotal = (cpscRows?.length ?? 0) + (fdaRows?.length ?? 0);
    const recallFeedUnavailable = (runCpsc && cpscRows === null) || (runFda && fdaRows === null);
    const anyRecallFeedChecked = (runCpsc && cpscRows !== null) || (runFda && fdaRows !== null);
    const hasEnforcementWeb = exaRows.some((r) =>
      /\b(recall|penalty|consent decree|enforcement|violation|warning letter|fine)\b/i.test(
        `${pickString(r, ['title']) ?? ''} ${pickString(r, ['text', 'snippet']) ?? ''}`,
      ),
    );

    // High-consequence compliance guard:
    // 1. Official recall source failure NEVER equals "0 recalls / clean".
    // 2. Unrelated returned statute rows never resolve requested citations.
    let verdict: z.infer<typeof outputSchema>['verdict'] = 'STATUTES_VERIFIED_CLEAN_RECALLS';
    if (!vaquillRes && exaRows.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (recallTotal > 0) {
      verdict = 'ACTIVE_RECALL_OR_ENFORCEMENT_RISK';
    } else if (resolvedCount < boundedCitations.length) {
      verdict = 'UNRESOLVED_CITATIONS_REVIEW';
    } else if (recallFeedUnavailable || !anyRecallFeedChecked || hasEnforcementWeb) {
      verdict = 'STATUTES_VERIFIED_MONITOR_GUIDANCE';
    }

    const limitations: string[] = [];
    if (runFda) limitations.push('FDA coverage is limited to the first five drug enforcement matches. Food and device recalls are outside this query.');
    if (!vaquillRes) limitations.push('Vaquill statutory resolver unavailable; verify Bluebook citations manually.');
    if (resolvedCount < boundedCitations.length) {
      limitations.push(`Only ${resolvedCount}/${boundedCitations.length} requested citations matched Vaquill records; unrelated returned rows were excluded.`);
    }
    if (runCpsc && cpscRows === null) limitations.push('CPSC SaferProducts live recall response was missing or invalid — unavailable feed does NOT prove zero recalls.');
    if (runFda && fdaRows === null) limitations.push('openFDA live enforcement response was missing or invalid — unavailable feed does NOT prove zero recalls.');
    if (!anyRecallFeedChecked && (runCpsc || runFda)) {
      limitations.push('No official federal recall feed completed successfully; clean-recall clearance withheld.');
    }
    limitations.push('Informational regulatory brief only; not formal legal advice or counsel opinion.');

    const cpscSummary = runCpsc ? (cpscRows === null ? 'UNAVAILABLE' : String(cpscRows.length)) : 'skipped';
    const fdaSummary = runFda ? (fdaRows === null ? 'UNAVAILABLE' : String(fdaRows.length)) : 'skipped';
    const summary = truncateStr(
      `US Compliance Brief (${input.product_or_topic}): ${verdict}. Resolved ${resolvedCount}/${boundedCitations.length} citations, CPSC recalls=${cpscSummary}, FDA enforcements=${fdaSummary}, Exa sources=${exaRows.length}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      product_or_topic: input.product_or_topic,
      summary,
      statute_verification: {
        requested_count: boundedCitations.length,
        resolved_count: resolvedCount,
        citations: resolvedCitations,
      },
      enforcement_and_recalls: {
        cpsc_recalls_found: cpscRows?.length ?? null,
        fda_enforcements_found: fdaRows?.length ?? null,
        exa_regulatory_articles: exaRows.length,
        recent_alerts: alerts.slice(0, 5),
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R42',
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
