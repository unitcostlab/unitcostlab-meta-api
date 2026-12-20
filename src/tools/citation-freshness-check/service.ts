import type { BoundedTtlCache } from '../../core/cache.js';
import { safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { assertHttpUrl } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { evaluateCitationRow, summarizeCitations, type EvaluatedCitationEvidence } from './engine.js';
import { lookupDoiChecks, type RegistryFetcher } from './doi.js';
import { citationDoi, type CitationFreshnessInput, type CitationFreshnessOutput } from './schema.js';

export type CitationPageFetcher = (url: string) => Promise<SafeFetchResult>;

export interface CitationFreshnessServiceDeps {
  fetcher?: CitationPageFetcher;
  registryFetcher?: RegistryFetcher;
  cache?: BoundedTtlCache<SafeFetchResult>;
}

export interface CitationFreshnessExecutionResult {
  output: CitationFreshnessOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const MAX_CONCURRENCY = 5;
const MAX_OUTPUT_BYTES = 12_288;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

// Never drop a row or change an action. Prefer the original input echoes. When
// those alone exceed the budget, use JSON Pointers into the caller's request.
function fitResponse(output: CitationFreshnessOutput, input: CitationFreshnessInput): number {
  const original = bytes(output);
  if (original <= MAX_OUTPUT_BYTES) return original;
  output.meta.compacted = true;
  for (const row of output.results) {
    row.title_observed = null;
    row.final_url = null;
    row.canonical_url = null;
  }
  const reduced = bytes(output);
  if (reduced <= MAX_OUTPUT_BYTES) return reduced;
  output.meta.input_references = true;
  output.results.forEach((row, index) => {
    const source = input.citations[index]!;
    const path = '#/citations/' + index + '/';
    if (bytes(row.url) > 64) row.url = path + 'url';
    if (source.id && bytes(row.id) > 48) row.id = path + 'id';
    if (row.sentence_ref && bytes(row.sentence_ref) > 48) row.sentence_ref = path + 'sentence_ref';
    if (bytes(row.missing_numbers) > 64) {
      row.missing_number_indexes = source.expected_numbers!.flatMap((token, i) => row.missing_numbers.includes(token) ? [i] : []);
      row.missing_numbers = [];
    }
  });
  const referenced = bytes(output);
  if (referenced <= MAX_OUTPUT_BYTES) return referenced;
  for (const row of output.results) if (row.doi_check) delete row.doi_check.notice_doi;
  return bytes(output);
}

export class CitationFreshnessService {
  private readonly fetcher: CitationPageFetcher;
  private readonly registryFetcher?: RegistryFetcher;
  private readonly cache?: BoundedTtlCache<SafeFetchResult>;

  constructor(deps: CitationFreshnessServiceDeps = {}) {
    this.fetcher = deps.fetcher ?? (url => safePublicFetch(url, {
      timeoutMs: 4500, maxBytes: 192 * 1024, maxRedirects: 3,
      headers: { Accept: 'text/html, text/plain;q=0.8, */*;q=0.5' },
    }));
    this.registryFetcher = deps.registryFetcher ?? deps.fetcher;
    this.cache = deps.cache;
  }

  async check(input: CitationFreshnessInput): Promise<CitationFreshnessExecutionResult> {
    const start = Date.now();
    const urls = new Map<string, number[]>();
    const dois = new Map<number, string>();
    const evidence: EvaluatedCitationEvidence[] = input.citations.map((item, index) => {
      const id = item.id ?? 'citation-' + (index + 1);
      if (input.include_doi_checks && input.include_live_fetch) {
        const doi = citationDoi(item);
        if (doi) dois.set(index, doi);
      }
      const offline = !input.include_live_fetch || item.current_html !== undefined ||
        item.current_text !== undefined || item.current_http_status !== undefined;
      if (offline) {
        return {
          item, id, sourceMode: 'offline_snapshot',
          httpStatus: item.current_http_status ?? (item.current_html || item.current_text ? 200 : null),
          finalUrl: item.current_final_url ?? item.url, bodyText: item.current_html ?? item.current_text ?? null,
          isHtml: item.current_html !== undefined,
        };
      }

      // Validate the entire batch before sending requests, including any optional DOI lookup.
      try {
        const url = new URL(assertHttpUrl(item.url, 'citations[' + index + '].url'));
        url.hash = '';
        const indexes = urls.get(url.href) ?? [];
        indexes.push(index);
        urls.set(url.href, indexes);
      } catch (err) {
        if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
        throw err;
      }
      return { item, id, sourceMode: 'live_fetch', httpStatus: null, finalUrl: null, bodyText: null, isHtml: false };
    });

    let executed = 0;
    let cacheHits = 0;
    let unsafe: UnsafeTargetError | null = null;
    const cacheable: { key: string; page: SafeFetchResult; index: number }[] = [];
    const queue = urls.entries();
    const worker = async () => {
      for (const [url, indexes] of queue) {
        if (unsafe) return;
        const key = 'cit:' + url;
        const cache = new URL(url).search ? undefined : this.cache;
        let page = cache?.get(key);
        if (page) {
          cacheHits += 1;
        } else {
          executed += 1;
          try {
            page = await this.fetcher(url);
            if (cache && page.status === 200 && !page.truncated && page.bodyText && !new URL(page.finalUrl).search &&
              /^(?:text\/(?:html|plain|markdown)|application\/xhtml\+xml)(?:;|$)/i.test(page.contentType)) {
              cacheable.push({ key, page, index: indexes[0]! });
            }
          } catch (err) {
            if (err instanceof UnsafeTargetError) {
              unsafe = err;
              return;
            }
            for (const i of indexes) evidence[i]!.fetchFailed = true;
            continue;
          }
        }
        for (const i of indexes) {
          const ev = evidence[i]!;
          ev.httpStatus = page.status;
          ev.finalUrl = page.finalUrl;
          ev.bodyText = page.bodyText;
          ev.truncated = page.truncated;
          ev.isHtml = !page.contentType || /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(page.contentType);
          ev.unsupported = !ev.isHtml && !/^text\/(?:plain|markdown)(?:;|$)/i.test(page.contentType);
        }
      }
    };

    const [checks] = await Promise.all([
      lookupDoiChecks([...new Set(dois.values())], this.registryFetcher),
      Promise.all(Array.from({ length: Math.min(MAX_CONCURRENCY, urls.size) }, worker)),
    ]);
    if (unsafe) {
      const err = unsafe as UnsafeTargetError;
      throw new DomainNotFoundError(err.code, err.message, 400);
    }
    for (const [index, doi] of dois) evidence[index]!.doiCheck = checks.get(doi);
    const rows = evidence.map(evaluateCitationRow);
    for (const item of cacheable) {
      const status = rows[item.index]!.status;
      if (status === 'VERIFIED_FRESH' || status === 'DRIFT_DETECTED') this.cache?.set(item.key, item.page);
    }
    const noRegistries = checks.size > 0 && [...checks.values()].every(d => d.crossref === 'UNAVAILABLE' && d.europe_pmc === 'UNAVAILABLE');
    const noLiveContent = urls.size > 0 && rows.every(r => r.source_mode !== 'live_fetch'
      || r.flags.includes('FETCH_ERROR') || r.flags.includes('NO_VISIBLE_CONTENT')
      || (r.http_status !== null && (r.http_status >= 500 || [408, 425, 429].includes(r.http_status))));
    if ((noLiveContent || noRegistries) && rows.every(row =>
      row.status === 'UNVERIFIED' && !['RECHECK_CLAIM', 'REPLACE_SOURCE'].includes(row.action))) {
      throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'No requested citation checks could be completed due to upstream failures.', 503);
    }

    const output = summarizeCitations({
      rows, liveFetchesExecuted: executed, cacheHits, registryRequests: checks.size ? 2 : 0,
      latencyMs: Math.max(0, Date.now() - start),
    });
    return { output, upstreamCostUsd: 0, responseBytes: fitResponse(output, input) };
  }
}
