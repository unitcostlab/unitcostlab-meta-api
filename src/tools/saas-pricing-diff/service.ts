import type { BoundedTtlCache } from '../../core/cache.js';
import { safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { assertHttpUrl } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { diffSaasPricing, extractPlansFromPageText, normalizeStructuredPlan } from './engine.js';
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
          headers: { Accept: 'text/html, text/plain;q=0.8, */*;q=0.5' },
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
        finalUrl: snap.pricing_url ?? null,
        cacheHit: false,
      };
    }
    if (snap.page_html) {
      return {
        plans: extractPlansFromPageText(snap.page_html, true),
        source: 'html',
        finalUrl: snap.pricing_url ?? null,
        cacheHit: false,
      };
    }
    if (snap.page_text) {
      return {
        plans: extractPlansFromPageText(snap.page_text, false),
        source: 'text',
        finalUrl: snap.pricing_url ?? null,
        cacheHit: false,
      };
    }
    if (snap.pricing_url) {
      let cleanUrl: string;
      try {
        cleanUrl = assertHttpUrl(snap.pricing_url, `${sideLabel}.pricing_url`);
      } catch (err) {
        if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
        throw err;
      }

      const cached = this.cache?.get(`pricing:${cleanUrl}`);
      let fetched: SafeFetchResult;
      let cacheHit = false;
      if (cached) {
        fetched = cached;
        cacheHit = true;
      } else {
        try {
          fetched = await this.pageFetcher(cleanUrl);
        } catch (err) {
          if (err instanceof UnsafeTargetError) {
            throw new DomainNotFoundError(err.code, err.message, 400);
          }
          throw new DomainNotFoundError(
            'UPSTREAM_UNAVAILABLE',
            `Failed to fetch ${sideLabel}.pricing_url: ${err instanceof Error ? err.message : 'network error'}`,
            503,
          );
        }
        if (!fetched.ok) {
          throw new DomainNotFoundError(
            'UPSTREAM_UNAVAILABLE',
            `Target pricing page returned HTTP ${fetched.status} (${fetched.finalUrl}).`,
            503,
          );
        }
        this.cache?.set(`pricing:${cleanUrl}`, fetched);
      }

      const isHtml = !fetched.contentType || /html|xml/i.test(fetched.contentType);
      return {
        plans: extractPlansFromPageText(fetched.bodyText, isHtml),
        source: 'live_url',
        finalUrl: fetched.finalUrl,
        cacheHit,
      };
    }

    throw new DomainNotFoundError('INVALID_INPUT', `${sideLabel} snapshot has no readable source.`, 400);
  }

  async diff(input: SaasPricingDiffInput): Promise<SaasPricingDiffOutput> {
    const start = Date.now();
    const [baseRes, currRes] = await Promise.all([
      input.baseline ? this.resolveSnapshot(input.baseline, 'baseline') : Promise.resolve(null),
      this.resolveSnapshot(input.current, 'current'),
    ]);

    return diffSaasPricing({
      input,
      baselinePlans: baseRes?.plans ?? [],
      currentPlans: currRes.plans,
      baselineSource: baseRes?.source ?? 'none',
      currentSource: currRes.source,
      currentFinalUrl: currRes.finalUrl,
      cacheHit: Boolean(baseRes?.cacheHit || currRes.cacheHit),
      latencyMs: Math.max(0, Date.now() - start),
    });
  }
}
