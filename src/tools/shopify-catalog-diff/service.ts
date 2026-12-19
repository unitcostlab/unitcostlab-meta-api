import { normalizePublicDomain, UnsafeTargetError } from '../../core/safe-http.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { computeShopifyCatalogDiff } from './engine.js';
import { defaultShopifyCatalogFetcher, normalizeProductList, type ShopifyCatalogFetcher } from './snapshot.js';
import type { NormalizedProduct, ShopifyCatalogDiffInput, ShopifyCatalogDiffOutput } from './schema.js';

export interface ShopifyCatalogServiceDeps {
  catalogFetcher?: ShopifyCatalogFetcher;
}

export interface ShopifyCatalogExecutionResult {
  output: ShopifyCatalogDiffOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

export class ShopifyCatalogDiffService {
  private readonly catalogFetcher: ShopifyCatalogFetcher;

  constructor(deps: ShopifyCatalogServiceDeps) {
    this.catalogFetcher = deps.catalogFetcher ?? defaultShopifyCatalogFetcher;
  }

  async diff(input: ShopifyCatalogDiffInput): Promise<ShopifyCatalogExecutionResult> {
    const started = performance.now();
    const baseline = input.baseline_products ? normalizeProductList(input.baseline_products) : null;
    const domain = input.store_domain ?? input.current_context?.store_domain ?? input.baseline_context?.store_domain;
    const storeDomain = domain ? normalizePublicDomain(domain) : null;
    let current: NormalizedProduct[];
    let complete = input.current_context?.complete ?? true;
    let mode: ShopifyCatalogDiffOutput['meta']['mode'] = 'SNAPSHOT_DIFF';

    if (input.current_products) {
      current = normalizeProductList(input.current_products);
      if (!baseline) mode = 'SNAPSHOT_BASELINE';
    } else {
      if (!input.store_domain || !storeDomain) {
        throw new DomainNotFoundError('INVALID_DOMAIN', 'Provide a public store domain.', 400);
      }
      mode = baseline ? 'LIVE_STORE_DIFF' : 'LIVE_SNAPSHOT_BASELINE';
      // Availability is a point-in-time observation. A later comparison needs a fresh read.
      try {
        const fetched = await this.catalogFetcher(storeDomain, input.limit);
        if (fetched.status !== 'OK' || !fetched.products.length || fetched.products.length > input.limit) {
          throw new DomainNotFoundError('SHOPIFY_CATALOG_UNAVAILABLE',
            fetched.errorMessage ?? 'No usable public catalog. Provide two authorized snapshots.', 503);
        }
        current = fetched.products;
        complete = fetched.complete === true;
      } catch (err) {
        if (err instanceof DomainNotFoundError) throw err;
        if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
        throw new DomainNotFoundError('SHOPIFY_CATALOG_UNAVAILABLE', 'Could not verify the public storefront.', 503);
      }
    }

    const output = computeShopifyCatalogDiff({ input, baseline, current, mode, storeDomain, complete });
    if (current.length && output.compact_current_snapshot?.length === 0) {
      throw new DomainNotFoundError('SHOPIFY_SNAPSHOT_TOO_LARGE',
        'No complete product fits the snapshot limit. Submit smaller offline snapshots.', mode.startsWith('LIVE_') ? 503 : 400);
    }
    output.meta.latency_ms = Math.max(1, Math.round(performance.now() - started));
    return { output, upstreamCostUsd: 0, responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8') };
  }
}
