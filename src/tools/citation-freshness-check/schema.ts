import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';
import { bindDraft } from './citation-scope.js';

const doi = z.string().trim().max(160).regex(/^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i)
  .refine(s => !s.split('/').some(part => !part || part === '.' || part === '..'), 'Invalid DOI path');

function doiFromUrl(url: string): string | undefined {
  try {
    const target = new URL(url);
    if (!/^(?:dx\.)?doi\.org$/i.test(target.hostname)) return;
    const result = doi.safeParse(decodeURIComponent(target.pathname.slice(1)));
    if (result.success) return result.data.toLowerCase();
  } catch {
    // A URL with an invalid percent escape cannot provide a usable identifier.
  }
}

export const CitationActionSchema = z.enum([
  'REPLACE_SOURCE', 'RECHECK_CLAIM', 'VERIFY_DESTINATION', 'GET_ACCESS', 'RETRY_FETCH', 'PROVIDE_EVIDENCE', 'KEEP',
]);
export const CitationDecisionSchema = z.strictObject({
  action: CitationActionSchema,
  priority_order: z.array(z.number().int().min(0).max(9)).max(10)
    .describe('Zero-based indexes into results, highest priority first. Excludes KEEP.'),
});
const registrySignal = z.enum(['RETRACTED', 'NOTICE', 'UPDATE', 'NO_FLAG_SEEN', 'NOT_FOUND', 'UNAVAILABLE']);
export const DoiCheckSchema = z.strictObject({
  doi: z.string(),
  result: z.enum(['RETRACTED', 'VERIFY_RETRACTION', 'NOTICE', 'REVIEW_UPDATE', 'INCOMPLETE', 'NO_FLAG_SEEN'])
    .describe('RETRACTED requires two matching registry flags. NOTICE identifies the notice itself. No flag is not proof of validity.'),
  crossref: registrySignal,
  europe_pmc: registrySignal,
  notice_doi: z.string().optional(),
});
export type DoiCheck = z.infer<typeof DoiCheckSchema>;
const instant = z.string().datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)), 'Invalid UTC offset.');
const minor = z.number().int().nonnegative().max(100_000_000);
const printOrder = z.strictObject({
  draft_sha256: z.string().trim().toLowerCase().regex(/^[0-9a-f]{64}$/),
  captured_at: instant, lock_at: instant, cancel_before: instant,
  proof_lead_minutes: z.number().int().min(0).max(10080),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  units: z.number().int().positive().max(1000000), unit_cost_minor: minor,
  setup_minor: minor, cancel_fee_minor: minor,
});

export const CitationCheckItemSchema = z.strictObject({
  captured_at: instant.optional().describe('Observation time of the offline page, including UTC offset.'),
  sentence_ref: z.string().trim().min(1).max(120).optional().describe('Opaque editor locator (document, paragraph, sentence). One claim per citation.'),
  id: z.string().trim().min(1).max(80).optional(),
  url: z.string().trim().url().max(600).describe('Public citation URL to verify.'),
  doi: doi.optional().describe('Exact canonical DOI of the cited work. Used only if include_doi_checks=true. doi.org URLs supply this automatically.'),
  claimed_title: z.string().trim().max(240).optional().describe('Previously recorded page title.'),
  expected_quote: z.string().trim().min(4).max(800).optional().describe('Exact or near-exact quote expected to remain on the page.'),
  expected_numbers: z
    .array(z.string().trim().min(1).max(40))
    .max(10)
    .optional()
    .describe('Key figures, dates, or thresholds (e.g. "2026-07-08", "$29", "12.5%") expected to stay intact.'),
  expected_figures: z.array(z.strictObject({
    value: z.string().trim().min(1).max(40).regex(/\d/).describe('Number with units or currency, e.g. "15%" or "$29".'),
    context: z.string().trim().min(2).max(100).describe('Exact nearby label in the same clause, e.g. "net margin".'),
  })).max(10).optional().describe('Check each figure against its label rather than accepting a match anywhere on the page.'),
  current_http_status: z.number().int().min(100).max(599).optional().describe('Optional offline HTTP status for deterministic evaluation.'),
  current_final_url: z.string().trim().url().max(600).optional(),
  current_html: z.string().max(120_000).optional().describe('Optional offline current HTML snapshot.'),
  current_text: z.string().max(60_000).optional().describe('Optional offline current plain-text snapshot.'),
});

export const CitationFreshnessInputBaseSchema = z.strictObject({
  print_order: printOrder.optional().describe('Auto-release print order. Exact UTF-8 Markdown SHA-256, inclusive proof completion at lock, exclusive cancellation deadline. Flat setup plus units, one currency. No action is sent.'),
  draft_markdown: z.string().min(1).max(24_000).optional()
    .describe('Excerpt with one literal [quoted claim](https://source#section) per supplied URL. Only URLs listed in citations are checked.'),
  as_of: instant.optional().describe('Fixed editorial cutoff for replay. Omit for server time after live checks. Undated, future and expired snapshots are held.'),
  max_age_hours: z.number().int().min(1).max(720).optional().describe('Maximum page age at cutoff. Defaults to 24 hours.'),
  include_doi_checks: z.boolean().optional().default(false).describe(
    'Opt in to two public registry queries per batch. Only DOIs are sent to Crossref and Europe PMC. Requires include_live_fetch=true.',
  ),
  include_live_fetch: z
    .boolean()
    .optional()
    .default(true)
    .describe('Fetch live public URLs (SSRF-guarded, bounded parallel) for items lacking offline current_html/current_text/current_http_status.'),
  citations: z.array(CitationCheckItemSchema).min(1).max(10),
});

export const CitationFreshnessInputSchema = CitationFreshnessInputBaseSchema.transform((input, ctx) => {
  if (input.print_order && !input.draft_markdown) {
    ctx.addIssue({ code: 'custom', path: ['print_order'], message: 'Supply the exact draft_markdown before checking a print order.' });
    return z.NEVER;
  }
  if (!input.draft_markdown) return input;
  const citations = bindDraft(input);
  if (!citations) {
    ctx.addIssue({ code: 'custom', path: ['draft_markdown'], message: 'Provide exactly one matching literal quote per citation URL and fragment.' });
    return z.NEVER;
  }
  return { ...input, citations };
}).superRefine((input, ctx) => {
  if (!input.include_doi_checks) return;
  if (!input.include_live_fetch || !input.citations.some(citationDoi)) {
    ctx.addIssue({ code: 'custom', path: ['include_doi_checks'], message: 'DOI checks require live mode and at least one canonical DOI or doi.org URL.' });
  }
  input.citations.forEach((item, index) => {
    const fromUrl = doiFromUrl(item.url);
    if (fromUrl && item.doi && fromUrl !== item.doi.toLowerCase()) {
      ctx.addIssue({ code: 'custom', path: ['citations', index, 'doi'], message: 'DOI does not match the doi.org URL.' });
    }
  });
});

export type CitationCheckItemInput = z.infer<typeof CitationCheckItemSchema>;
export type CitationFreshnessInput = z.infer<typeof CitationFreshnessInputSchema>;

export function citationDoi(item: CitationCheckItemInput): string | undefined {
  return item.doi?.toLowerCase() ?? doiFromUrl(item.url);
}

export interface CitationCheckResultRow {
  observed_at_utc?: string;
  figure_change?: { basis: 'expected_quote' | 'expected_figures'; index: number; observed: string; source_line: number };
  sentence_ref?: string;
  id: string;
  url: string;
  final_url: string | null;
  canonical_url: string | null;
  source_mode: 'offline_snapshot' | 'live_fetch';
  http_status: number | null;
  status: 'VERIFIED_FRESH' | 'DRIFT_DETECTED' | 'LINK_BROKEN' | 'ACCESS_BLOCKED' | 'UNVERIFIED';
  action: z.infer<typeof CitationActionSchema>;
  doi_check?: DoiCheck;
  title_observed: string | null;
  title_similarity: number | null;
  quote_match: 'FOUND' | 'MISSING' | 'NOT_CHECKED';
  missing_numbers: string[];
  missing_number_indexes?: number[];
  failed_figure_indexes: number[];
  flags: string[];
}

export interface CitationFreshnessOutput {
  print_check?: {
    evaluated_at_utc: string;
    action: 'VERIFY_ORDER' | 'CITATIONS_CLEAR_AT_LOCK' | 'REPROOF' | 'CANCEL_BEFORE_LOCK' | 'CONTACT_PRINTER';
    reason: string;
    currency: string;
    order_minor?: number;
    avoidable_minor?: number;
    start_reproof_by_utc?: string;
    cancel_before_utc?: string;
    refresh_from_utc?: string;
    refresh_indexes?: number[];
  };
  publication: {
    action: 'HOLD' | 'TEXT_MATCHED_AS_OF';
    blocked_indexes: number[];
    unscoped_indexes: number[];
    undated_indexes: number[];
  };
  meta: {
    rules_version: string;
    latency_ms: number;
    live_fetches_executed: number;
    cache_hits: number;
    registry_requests: number;
    compacted?: boolean;
    input_references?: boolean;
  };
  overall_verdict: 'ALL_FRESH' | 'PARTIAL_STALE_CITATIONS' | 'BROKEN_CITATIONS_DETECTED' | 'UNVERIFIED';
  decision: z.infer<typeof CitationDecisionSchema>;
  next_action: string;
  summary: {
    total_citations: number;
    link_only?: number;
    verified_fresh: number;
    drift_detected: number;
    link_broken: number;
    access_blocked: number;
    unverified: number;
  };
  results: CitationCheckResultRow[];
}

export const CITATION_FRESHNESS_SEO_METADATA = {
  slug: 'citation-freshness-check',
  routePath: '/v1/citation-freshness-check',
  mcpName: 'check_citation_freshness',
  title: 'RAG & Web Citation Link-Rot, Quote & Number Drift Verifier',
  creditsPerCall: 5,
  priceUsd: Number((5 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Prioritize repairs for 1–10 RAG, report or documentation citations. Check public URLs or snapshots for broken destinations, blocked access, changed titles, quotes, exact figures and deprecation notices. Use expected_figures to bind amounts or rates to a nearby label. Optional include_doi_checks compares Crossref and Europe PMC signals for the exact DOI. Returns decision.priority_order and a per-item action. Matching a page does not establish that a claim is true. Set include_live_fetch=false for offline checks.',
  tags: [
    'citations',
    'citation-verification',
    'rag',
    'knowledge-base',
    'link-rot',
    'broken-links',
    'quote-verification',
    'hallucination-check',
    'ai-grounding',
    'fact-checking',
    'content-freshness',
  ],
  inputExample: {
    include_live_fetch: false,
    citations: [
      {
        id: 'cit-cpsc-rule',
        url: 'https://docs.example.org/cpsc-efiling-2026',
        claimed_title: 'CPSC eFiling 2026 Timeline',
        expected_quote: 'mandatory eFiling starts July 8, 2026',
        expected_numbers: ['2026', 'July 8'],
        current_http_status: 200,
        current_html:
          '<html><head><title>CPSC eFiling 2026 Timeline</title><link rel="canonical" href="https://docs.example.org/cpsc-efiling-2026"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>',
      },
      {
        id: 'cit-vendor-price',
        url: 'https://vendor.example.com/pricing',
        claimed_title: 'Starter Plan Pricing',
        expected_quote: 'Starter plan is $29 per month',
        expected_numbers: ['$29'],
        expected_figures: [{ context: 'Starter plan', value: '$29' }],
        current_http_status: 200,
        current_html:
          '<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>',
      },
      {
        id: 'cit-old-spec',
        url: 'https://spec.example.net/v1-archive',
        claimed_title: 'v1 Specification',
        current_http_status: 404,
      },
    ],
  },
} as const;
