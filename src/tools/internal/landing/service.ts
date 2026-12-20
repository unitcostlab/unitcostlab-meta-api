import type { BoundedTtlCache } from '../../../core/cache.js';
import { safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../../core/safe-http.js';
import { assertHttpUrl } from '../../../core/text-extract.js';
import { DomainNotFoundError } from '../../cn-us-landed-cost/service.js';
import { evaluateAdLandingDrift } from './engine.js';
import { parseLandingContent, parseLandingSnapshot, type ParsedLandingSignals } from './offer.js';
import type { AdLandingDriftInput, AdLandingDriftOutput } from './schema.js';

export type LandingPageFetcher = (url: string) => Promise<SafeFetchResult>;

export interface AdLandingDriftServiceDeps {
  fetcher?: LandingPageFetcher;
  cache?: BoundedTtlCache<SafeFetchResult>;
}

export interface AdLandingDriftExecutionResult {
  output: AdLandingDriftOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

// Keep each timestamp and finding even for a long localized promo transcript.
// The codes themselves are already present in the input and spoken_checks.
function fitResponse(output: AdLandingDriftOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(output));
  const original = bytes();
  if (original <= 12_288) return original;
  output.meta.compacted = true;
  output.meta.final_url = null;
  output.observed_landing.visible_promo_codes = [];
  for (const finding of output.conflicts) {
    if (finding.code.startsWith('SPOKEN_CODE_')) {
      finding.ad_claim = finding.ad_claim.slice(finding.ad_claim.lastIndexOf('@'));
      finding.summary = 'Review spoken_checks at this timestamp.';
    }
  }
  const reduced = bytes();
  if (reduced <= 12_288) return reduced;
  output.spoken_checks?.forEach((entry, i) => { entry.code = '#/spoken_promos/mentions/' + i + '/code'; });
  return bytes();
}

export class AdLandingDriftService {
  private readonly fetcher: LandingPageFetcher;
  private readonly cache?: BoundedTtlCache<SafeFetchResult>;

  constructor(deps: AdLandingDriftServiceDeps = {}) {
    this.fetcher = deps.fetcher ?? (url => safePublicFetch(url, {
      timeoutMs: 5000, maxBytes: 256 * 1024, maxRedirects: 3,
      headers: { Accept: 'text/html, application/xhtml+xml;q=0.9, text/plain;q=0.8' },
    }));
    this.cache = deps.cache;
  }

  async check(input: AdLandingDriftInput): Promise<AdLandingDriftExecutionResult> {
    const start = Date.now();
    if (input.checkout && !input.target_sku && input.landing_snapshot && 'quantity_available' in input.landing_snapshot)
      input = { ...input, target_sku: input.landing_snapshot.sku };
    const asOf = input.as_of_date ?? new Date(input.checkout?.as_of_at ?? start).toISOString().slice(0, 10);
    let landingSource: AdLandingDriftOutput['meta']['landing_source'];
    let landing: ParsedLandingSignals;
    let finalUrl = input.landing_url ?? null;
    let httpStatus: number | null = 200;
    let cacheHit = false;
    if (input.landing_snapshot) {
      landingSource = 'snapshot';
      httpStatus = null;
      landing = parseLandingSnapshot(input.landing_snapshot, input.target_sku);
    } else if (input.landing_html || input.landing_text) {
      landingSource = input.landing_html ? 'html' : 'text';
      landing = parseLandingContent(input.landing_html ?? input.landing_text!, !!input.landing_html, input.target_sku, asOf);
    } else {
      landingSource = 'live_url';
      let page: SafeFetchResult;
      let key: string;
      let cache: BoundedTtlCache<SafeFetchResult> | undefined;
      try {
        const url = assertHttpUrl(input.landing_url!, 'landing_url');
        key = 'adland:' + url;
        cache = new URL(url).search ? undefined : this.cache;
        const cached = cache?.get(key);
        page = cached ?? await this.fetcher(url);
        cacheHit = !!cached;
      } catch (err) {
        if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Could not fetch the public landing page.', 503);
      }
      httpStatus = page.status;
      finalUrl = page.finalUrl;
      if (page.status >= 500 || [408, 425, 429].includes(page.status)) {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Landing page server returned HTTP ' + page.status + '.', 503);
      }
      const isHtml = !page.contentType || /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(page.contentType);
      const supported = isHtml || /^text\/plain(?:;|$)/i.test(page.contentType);
      if (page.status !== 200 || !supported || page.truncated) {
        landing = { ...parseLandingSnapshot({}), offerMatch: 'UNSPECIFIED' };
        if (page.truncated || page.status === 206) landing.missing.push('INCOMPLETE_BODY');
        else if (!supported) landing.missing.push('UNSUPPORTED_CONTENT_TYPE');
      } else {
        landing = parseLandingContent(page.bodyText, isHtml, input.target_sku, asOf);
        if (!page.bodyText.trim() || landing.missing.includes('NO_VISIBLE_CONTENT')) {
          throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'No public landing page content. Supply a rendered snapshot.', 503);
        }
        if (!cacheHit && !landing.missing.length && !new URL(page.finalUrl).search) cache?.set(key, page);
      }
    }

    const output = evaluateAdLandingDrift({ input: { ...input, as_of_date: asOf,
      landing_market: input.landing_market ?? input.landing_snapshot?.market },
      landing, landingSource, finalUrl, httpStatus, cacheHit, latencyMs: 0 });
    output.meta.latency_ms = Math.max(0, Date.now() - start);
    return { output, upstreamCostUsd: 0, responseBytes: fitResponse(output) };
  }
}
