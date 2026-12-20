import { z } from 'zod';
import { ComboBadRequestError, ComboUpstreamError, measureJsonBytes } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

export const DOI_RE = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i;

export function stripDoiPrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

export function normalizeDoi(raw: string): string {
  const cleaned = stripDoiPrefix(raw);
  if (!DOI_RE.test(cleaned)) {
    throw new ComboBadRequestError(
      'INVALID_DOI',
      `Invalid DOI "${raw}". Provide a valid canonical DOI (e.g. "10.1016/S0140-6736(97)11096-0"). Title-only fuzzy matching is refused.`,
    );
  }
  return cleaned;
}

const InputBaseSchema = z.object({
  doi: z.string().min(7).max(160).describe('Canonical DOI (with or without https://doi.org/ prefix)'),
  claimed_context: z
    .string()
    .max(240)
    .optional()
    .describe('Optional short note of how this citation is being used (for audit log context only)'),
});

type SourceVerdict = 'RETRACTED' | 'EXPRESSION_OF_CONCERN' | 'CORRECTION_OR_UPDATE' | 'NO_FLAG' | 'NOT_FOUND' | 'UNAVAILABLE';

interface RegistrySignal {
  source: 'crossref' | 'openalex' | 'europepmc';
  verdict: SourceVerdict;
  title: string | null;
  details: string[];
  from_cache: boolean;
}

export function classifyCrossref(data: unknown, doiLower: string): { verdict: SourceVerdict; title: string | null; details: string[]; isNotice?: boolean } {
  const msg = (data as { message?: Record<string, unknown> })?.message;
  if (typeof msg?.DOI !== 'string' || stripDoiPrefix(msg.DOI).toLowerCase() !== doiLower) {
    return { verdict: 'NOT_FOUND', title: null, details: ['Crossref returned no exact DOI match'] };
  }
  const titleArr = Array.isArray(msg.title) ? msg.title : [];
  const title = typeof titleArr[0] === 'string' ? titleArr[0] : null;
  const details: string[] = [];

  const updatedBy = Array.isArray(msg['updated-by']) ? (msg['updated-by'] as Array<Record<string, unknown>>) : [];
  const updateTo = Array.isArray(msg['update-to']) ? (msg['update-to'] as Array<Record<string, unknown>>) : [];
  const relation = (msg.relation && typeof msg.relation === 'object' ? msg.relation : {}) as Record<string, unknown>;

  let sawRetraction = false;
  let sawConcern = false;
  let sawCorrection = false;
  let isNotice = false;
  let incomplete = false;

  for (const upd of updatedBy) {
    if (!upd || (typeof upd.type !== 'string' && typeof upd.label !== 'string')) { incomplete = true; continue; }
    const label = `${String(upd.type ?? '')} ${String(upd.label ?? '')}`.trim();
    const updDoi = typeof upd.DOI === 'string' ? upd.DOI : '';
    if (/retract/i.test(label)) {
      sawRetraction = true;
      details.push(`updated-by retraction${updDoi ? ` (${updDoi})` : ''}`);
    } else if (/concern/i.test(label)) {
      sawConcern = true;
      details.push(`updated-by expression of concern${updDoi ? ` (${updDoi})` : ''}`);
    } else if (/correct|errat|corrigend|addend|update/i.test(label)) {
      sawCorrection = true;
      details.push(`updated-by ${label || 'update'}${updDoi ? ` (${updDoi})` : ''}`);
    }
  }

  for (const upd of updateTo) {
    if (!upd || (typeof upd.type !== 'string' && typeof upd.label !== 'string')) { incomplete = true; continue; }
    const label = `${String(upd.type ?? '')} ${String(upd.label ?? '')}`.trim();
    if (/retract/i.test(label)) {
      details.push('record itself is a retraction notice (update-to)');
      const target = typeof upd.DOI === 'string' && stripDoiPrefix(upd.DOI).toLowerCase();
      if (target && DOI_RE.test(target) && target !== doiLower) isNotice = true;
      sawCorrection = true;
    }
  }

  if (Array.isArray(relation['is-retracted-by']) && relation['is-retracted-by'].length > 0) {
    sawRetraction = true;
    details.push('relation.is-retracted-by present');
  }
  if (title && /^\s*retracted\b/i.test(title)) {
    sawRetraction = true;
    details.push('title carries RETRACTED prefix');
  }

  if (sawRetraction) return { verdict: 'RETRACTED', title, details };
  if (sawConcern) return { verdict: 'EXPRESSION_OF_CONCERN', title, details };
  if (sawCorrection) return { verdict: 'CORRECTION_OR_UPDATE', title, details, isNotice };
  if (incomplete) return { verdict: 'UNAVAILABLE', title, details: ['Incomplete Crossref update metadata'] };
  return { verdict: 'NO_FLAG', title, details: ['No Crossmark retraction or correction notice recorded'] };
}

export function classifyOpenAlex(data: unknown, doiLower: string): { verdict: SourceVerdict; title: string | null; details: string[] } {
  const rec = data as { doi?: unknown; title?: unknown; is_retracted?: unknown; publication_year?: unknown } | null;
  if (typeof rec?.doi !== 'string' || stripDoiPrefix(rec.doi).toLowerCase() !== doiLower) {
    return { verdict: 'NOT_FOUND', title: null, details: ['OpenAlex returned no exact DOI match'] };
  }
  const title = typeof rec.title === 'string' ? rec.title : null;
  if (typeof rec.is_retracted !== 'boolean') return { verdict: 'UNAVAILABLE', title, details: ['OpenAlex flag missing'] };
  if (rec.is_retracted === true) {
    return { verdict: 'RETRACTED', title, details: ['OpenAlex is_retracted=true'] };
  }
  return {
    verdict: 'NO_FLAG',
    title,
    details: [`OpenAlex is_retracted=false (year=${String(rec.publication_year ?? 'unknown')})`],
  };
}

export function classifyEuropePmc(data: unknown, doiLower: string): { verdict: SourceVerdict; title: string | null; details: string[]; isNotice?: boolean } {
  const results = (data as { resultList?: { result?: Array<Record<string, unknown>> } })?.resultList?.result;
  if (!Array.isArray(results) || results.length === 0) {
    return { verdict: 'NOT_FOUND', title: null, details: ['DOI not indexed in Europe PMC (non-biomedical or unindexed)'] };
  }
  const exact = results.find((r) => typeof r?.doi === 'string' && r.doi.trim().toLowerCase() === doiLower);
  if (!exact) {
    return { verdict: 'NOT_FOUND', title: null, details: ['Europe PMC returned no exact DOI match'] };
  }
  const title = typeof exact.title === 'string' ? exact.title : null;
  const pubTypesRaw = (exact.pubTypeList as { pubType?: unknown } | undefined)?.pubType;
  const pubTypes = [exact.pubType, ...(Array.isArray(pubTypesRaw) ? pubTypesRaw : [])]
    .filter((value): value is string => typeof value === 'string' && !!value.trim());
  const details: string[] = [];

  const isRetracted =
    pubTypes.some((t) => /retracted publication/i.test(t)) ||
    exact.isRetracted === 'Y';
  const hasConcern = pubTypes.some((t) => /expression of concern/i.test(t));
  const isNotice = pubTypes.some(t => /\bretraction (?:of publication|notice)\b/i.test(t));
  const hasErratum = pubTypes.some((t) => /\b(?:erratum|corrigendum|corrected and republished)\b/i.test(t));

  if (isRetracted) {
    details.push(`Europe PMC pubType indicates retraction (${pubTypes.join(', ')})`);
    return { verdict: 'RETRACTED', title, details };
  }
  if (hasConcern) {
    details.push(`Europe PMC pubType indicates concern (${pubTypes.join(', ')})`);
    return { verdict: 'EXPRESSION_OF_CONCERN', title, details };
  }
  if (isNotice) return { verdict: 'CORRECTION_OR_UPDATE', title, isNotice, details: ['Europe PMC identifies a retraction notice'] };
  if (hasErratum) {
    details.push(`Europe PMC pubType indicates erratum/correction (${pubTypes.join(', ')})`);
    return { verdict: 'CORRECTION_OR_UPDATE', title, details };
  }
  return {
    verdict: 'NO_FLAG',
    title,
    details: [`Indexed in Europe PMC (${pubTypes.slice(0, 3).join(', ') || 'article'}), no retraction pubType`],
  };
}

export const paperRetractionAuditTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'paper-retraction-audit',
  routePath: '/v1/combos/paper-retraction-audit',
  mcpName: 'paper_retraction_audit',
  title: 'Multi-Registry Academic Paper Retraction & Correction Audit',
  titleZh: '学术论文三源交叉撤稿与更正验真',
  group: 'dev-research-ops',
  breadth: 'BROAD',
  operator: 'R1_TRUTH_VS_CLAIM',
  entityKey: 'academic_doi',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.005,
  latencyTarget: '400-1800ms',
  openWorldHint: true,
  description:
    'Triangulates Crossref Crossmark updates, OpenAlex retraction flags, and Europe PMC publication types for a canonical DOI. Separates hard retractions, expressions of concern, harmless errata/corrections, and cross-registry conflicts.',
  cognitiveGap:
    'Single-registry checks frequently miss publisher Crossmark notices or conflate minor errata with full retractions.',
  sourcesSummary: ['Crossref REST API ($0)', 'OpenAlex Works API ($0)', 'Europe PMC REST API ($0)'],
  tags: ['academic', 'doi', 'retraction', 'citation-audit', 'crossref', 'openalex', 'europepmc'],
  searchKeywords: ['doi', 'retraction', 'paper', 'citation', 'erratum', 'correction', '撤稿', '论文', '引用', '更正', '学术'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    doi: '10.1016/S0140-6736(97)11096-0',
    claimed_context: 'Literature review screening before publication',
  },
  outputExample: {
    doi: '10.1016/S0140-6736(97)11096-0',
    verdict: 'FLAG_RETRACTION',
    retraction_sources: ['crossref', 'openalex', 'europepmc'],
    conflict_detected: false,
  },
  scenarios: [
    {
      taskSlug: 'audit-medical-citation-retraction',
      title: 'Check whether a cited medical DOI is retracted across Crossref, OpenAlex & Europe PMC',
      searchIntentQuery: 'check if academic paper DOI is retracted or corrected',
      summary: 'Triangulates 3 free scholarly registries on one DOI to block retracted citations in AI writing or medical briefs.',
      payload: { doi: '10.1016/S0140-6736(97)11096-0' },
    },
  ],
  async execute(input, ctx) {
    const doi = normalizeDoi(input.doi);
    const doiLower = doi.toLowerCase();
    const encoded = encodeURIComponent(doi);

    const [crRes, oaRes, epmcRes] = await Promise.all([
      ctx.fetchJson(`https://api.crossref.org/works/${encoded}`, {
        cacheKey: `combo:doi:cr:${doiLower}`,
        cacheTtlMs: 6 * 60 * 60 * 1000,
      }),
      ctx.fetchJson(
        `https://api.openalex.org/works/https://doi.org/${encoded}?select=id,doi,title,publication_year,is_retracted,type`,
        {
          cacheKey: `combo:doi:oa:${doiLower}`,
          cacheTtlMs: 6 * 60 * 60 * 1000,
        },
      ),
      ctx.fetchJson(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22${encoded}%22&format=json&resultType=core`,
        {
          cacheKey: `combo:doi:epmc:${doiLower}`,
          cacheTtlMs: 6 * 60 * 60 * 1000,
        },
      ),
    ]);

    const signals: RegistrySignal[] = [
      crRes.ok
        ? { source: 'crossref', ...classifyCrossref(crRes.data, doiLower), from_cache: crRes.fromCache }
        : {
            source: 'crossref',
            verdict: crRes.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE',
            title: null,
            details: [crRes.error ?? `HTTP_${crRes.status}`],
            from_cache: false,
          },
      oaRes.ok
        ? { source: 'openalex', ...classifyOpenAlex(oaRes.data, doiLower), from_cache: oaRes.fromCache }
        : {
            source: 'openalex',
            verdict: oaRes.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE',
            title: null,
            details: [oaRes.error ?? `HTTP_${oaRes.status}`],
            from_cache: false,
          },
      epmcRes.ok
        ? { source: 'europepmc', ...classifyEuropePmc(epmcRes.data, doiLower), from_cache: epmcRes.fromCache }
        : {
            source: 'europepmc',
            verdict: epmcRes.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE',
            title: null,
            details: [epmcRes.error ?? `HTTP_${epmcRes.status}`],
            from_cache: false,
          },
    ];

    const availableSignals = signals.filter((s) => s.verdict !== 'UNAVAILABLE');
    if (availableSignals.length === 0) {
      throw new ComboUpstreamError(
        'ALL_SCHOLARLY_REGISTRIES_UNAVAILABLE',
        'All three scholarly registries (Crossref, OpenAlex, Europe PMC) failed to respond. Zero charge applied.',
      );
    }

    const foundSignals = availableSignals.filter((s) => s.verdict !== 'NOT_FOUND');
    const retractionSources = foundSignals.filter((s) => s.verdict === 'RETRACTED').map((s) => s.source);
    const concernSources = foundSignals.filter((s) => s.verdict === 'EXPRESSION_OF_CONCERN').map((s) => s.source);
    const correctionSources = foundSignals.filter((s) => s.verdict === 'CORRECTION_OR_UPDATE').map((s) => s.source);
    const cleanSources = foundSignals.filter((s) => s.verdict === 'NO_FLAG').map((s) => s.source);

    const conflictDetected = retractionSources.length > 0 && cleanSources.length > 0;

    let verdict:
      | 'FLAG_RETRACTION'
      | 'RESOLVE_REGISTRY_CONFLICT'
      | 'EXPRESSION_OF_CONCERN'
      | 'CHECK_CORRECTION_UPDATE'
      | 'NO_FLAG_SEEN'
      | 'DOI_NOT_FOUND_IN_REGISTRIES';

    if (foundSignals.length === 0) {
      verdict = 'DOI_NOT_FOUND_IN_REGISTRIES';
    } else if (retractionSources.length >= 2) {
      verdict = 'FLAG_RETRACTION';
    } else if (retractionSources.length === 1 && cleanSources.length > 0) {
      verdict = 'RESOLVE_REGISTRY_CONFLICT';
    } else if (retractionSources.length === 1) {
      verdict = 'FLAG_RETRACTION';
    } else if (concernSources.length > 0) {
      verdict = 'EXPRESSION_OF_CONCERN';
    } else if (correctionSources.length > 0) {
      verdict = 'CHECK_CORRECTION_UPDATE';
    } else {
      verdict = 'NO_FLAG_SEEN';
    }

    const resolvedTitle = signals.find((s) => s.title)?.title ?? null;

    const output = {
      doi,
      title: resolvedTitle,
      verdict,
      conflict_detected: conflictDetected,
      retraction_sources: retractionSources,
      concern_sources: concernSources,
      correction_sources: correctionSources,
      clean_sources: cleanSources,
      registries_checked: signals.length,
      registries_found: foundSignals.length,
      recommended_action:
        verdict === 'FLAG_RETRACTION'
          ? 'Do not cite as supporting evidence; inspect publisher retraction notice.'
          : verdict === 'RESOLVE_REGISTRY_CONFLICT'
            ? 'Registries disagree on retraction status; verify directly on the publisher landing page before citing.'
            : verdict === 'EXPRESSION_OF_CONCERN'
              ? 'Publisher issued an expression of concern; disclose caveat or replace citation.'
              : verdict === 'CHECK_CORRECTION_UPDATE'
                ? 'Correction/erratum exists (not a retraction); check whether the corrected figure/table affects your claim.'
                : verdict === 'DOI_NOT_FOUND_IN_REGISTRIES'
                  ? 'DOI was not resolved in any checked registry; verify typo or preprint status.'
                  : 'No retraction or erratum flag seen across responding registries; absence of flag is not proof of scientific validity.',
      registry_signals: signals,
      refusal_boundary:
        'Canonical DOI lookup only (no fuzzy title matching). NO_FLAG_SEEN never certifies a paper’s claims as valid or unretracted outside indexed feeds.',
      meta: {
        operator: 'R1_TRUTH_VS_CLAIM',
        upstream_cost_usd: 0,
        evaluated_at: ctx.nowIso(),
        claimed_context: input.claimed_context ?? null,
      },
    };

    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: measureJsonBytes(output),
    };
  },
};
