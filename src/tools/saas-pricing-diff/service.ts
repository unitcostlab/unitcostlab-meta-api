import type { BoundedTtlCache } from '../../core/cache.js';
import { normalizePublicDomain, safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { assertHttpUrl } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { diffSaasPricing, extractPlansFromPageText, normalizeStructuredPlan, SAAS_PRICING_DIFF_RULES_VERSION } from './engine.js';
import { stripeRenewal } from './stripe-renewal.js';
import { compareEmailCards } from './email-meter.js';
import type {
  NormalizedSaasPlan,
  SaasPricingDiffInput,
  SaasPricingDiffOutput,
  SaasPricingSnapshotInput,
} from './schema.js';

export type PublicPageFetcher = (url: string) => Promise<SafeFetchResult>;

export interface SaasPricingDiffServiceDeps {
  pageFetcher?: PublicPageFetcher;
  cache?: BoundedTtlCache<SafeFetchResult>;
}

export interface SaasPricingDiffExecutionResult {
  output: SaasPricingDiffOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

function sameProvider(from: URL, to: URL): boolean {
  const host = normalizePublicDomain(from.href);
  return Boolean(host && host === normalizePublicDomain(to.href) && (from.protocol !== 'https:' || to.protocol === 'https:'));
}

function publicAddress(raw?: string): string | null {
  const url = raw ? URL.parse(raw) : null;
  return url && normalizePublicDomain(url.href) ? url.origin + url.pathname : null;
}

function readPage(text: string, html: boolean, side: string, live: boolean): NormalizedSaasPlan[] {
  const plans = extractPlansFromPageText(text, html);
  if (!plans.some(p => !p.capture_warning && (p.contact_sales_only || p.monthly_price_usd !== null || p.annual_price_usd !== null))) {
    throw new DomainNotFoundError(
      'NO_PRICING_EVIDENCE',
      `No usable USD plan or explicit sales quote in ${side}. Provide structured plans or readable page text.`,
      live ? 503 : 400,
    );
  }
  return plans;
}

export class SaasPricingDiffService {
  private readonly pageFetcher: PublicPageFetcher;
  private readonly cache?: BoundedTtlCache<SafeFetchResult>;

  constructor(deps: SaasPricingDiffServiceDeps = {}) {
    this.pageFetcher =
      deps.pageFetcher ??
      ((url) =>
        safePublicFetch(url, {
          timeoutMs: 5000,
          maxBytes: 256 * 1024,
          maxRedirects: 2,
          allowRedirect: sameProvider,
          headers: { Accept: 'text/html, application/xhtml+xml, text/plain;q=0.8, text/markdown;q=0.8' },
        }));
    this.cache = deps.cache;
  }

  private async resolveSnapshot(
    snap: SaasPricingSnapshotInput,
    sideLabel: 'baseline' | 'current',
  ): Promise<{
    plans: NormalizedSaasPlan[];
    source: 'plans' | 'text' | 'html' | 'live_url';
    finalUrl: string | null;
    cacheHit: boolean;
  }> {
    if (snap.plans && snap.plans.length > 0) {
      return {
        plans: snap.plans.map(normalizeStructuredPlan),
        source: 'plans',
        finalUrl: publicAddress(snap.pricing_url),
        cacheHit: false,
      };
    }
    if (snap.page_html) {
      return {
        plans: readPage(snap.page_html, true, sideLabel, false),
        source: 'html',
        finalUrl: publicAddress(snap.pricing_url),
        cacheHit: false,
      };
    }
    if (snap.page_text) {
      return {
        plans: readPage(snap.page_text, false, sideLabel, false),
        source: 'text',
        finalUrl: publicAddress(snap.pricing_url),
        cacheHit: false,
      };
    }
    if (snap.pricing_url) {
      let url: URL;
      try {
        url = new URL(assertHttpUrl(snap.pricing_url, `${sideLabel}.pricing_url`));
      } catch (err) {
        if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, 'Provide a public HTTP(S) pricing URL without credentials.', 400);
        throw err;
      }

      const cache = url.search || url.hash ? undefined : this.cache;
      url.hash = '';
      const cached = cache?.get(`pricing:${url.href}`);
      let fetched: SafeFetchResult;
      let cacheHit = false;
      if (cached) {
        fetched = cached;
        cacheHit = true;
      } else {
        try {
          fetched = await this.pageFetcher(url.href);
        } catch (err) {
          if (err instanceof UnsafeTargetError) {
            throw new DomainNotFoundError(err.code, 'The pricing page or one of its redirects is not a public target.', 400);
          }
          throw new DomainNotFoundError(
            'UPSTREAM_UNAVAILABLE',
            `Could not retrieve ${sideLabel}.pricing_url from the requested provider.`,
            503,
          );
        }
      }

      if (!fetched.ok || fetched.status !== 200 || fetched.truncated) {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Incomplete pricing page. Supply a complete snapshot.', 503);
      }
      const final = URL.parse(fetched.finalUrl);
      if (!final || !sameProvider(url, final)) {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Pricing source changed. Supply the verified provider URL.', 503);
      }
      const contentType = fetched.contentType.split(';')[0]!.trim().toLowerCase();
      const isHtml = contentType === 'text/html' || contentType === 'application/xhtml+xml';
      if (!isHtml && contentType !== 'text/plain' && contentType !== 'text/markdown') {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Supply an HTML or plain text pricing page.', 503);
      }
      const plans = readPage(fetched.bodyText, isHtml, sideLabel, true);
      if (!cacheHit && !final.search && !final.hash) cache?.set(`pricing:${url.href}`, fetched);
      return {
        plans,
        source: 'live_url',
        finalUrl: publicAddress(fetched.finalUrl),
        cacheHit,
      };
    }

    throw new DomainNotFoundError('INVALID_INPUT', `${sideLabel} snapshot has no readable source.`, 400);
  }

  async diff(input: SaasPricingDiffInput): Promise<SaasPricingDiffExecutionResult> {
    const start = Date.now();
    const direct = input.current.stripe_invoice_json || input.current.billing_text
      ? stripeRenewal(input, SAAS_PRICING_DIFF_RULES_VERSION) : compareEmailCards(input);
    if (direct) {
      direct.meta.latency_ms = Math.max(0, Date.now() - start);
      return { output: direct, upstreamCostUsd: 0, responseBytes: Buffer.byteLength(JSON.stringify(direct)) };
    }
    const [baseRes, currRes] = await Promise.all([
      input.baseline ? this.resolveSnapshot(input.baseline, 'baseline') : Promise.resolve(null),
      this.resolveSnapshot(input.current, 'current'),
    ]);

    const output = diffSaasPricing({
      input,
      baselinePlans: baseRes?.plans ?? [],
      currentPlans: currRes.plans,
      baselineSource: baseRes?.source ?? 'none',
      currentSource: currRes.source,
      currentFinalUrl: currRes.finalUrl,
      cacheHit: Boolean(baseRes?.cacheHit || currRes.cacheHit),
      latencyMs: Math.max(0, Date.now() - start),
    });
    output.meta.latency_ms = Math.max(0, Date.now() - start);
    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    if (input.seat_review && input.response_detail === 'auto' && responseBytes > 12288) {
      throw new DomainNotFoundError('RESULT_TOO_LARGE', 'Use response_detail=full for this seat review.', 413);
    }
    return { output, upstreamCostUsd: 0, responseBytes };
  }
}
