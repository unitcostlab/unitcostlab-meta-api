import type { BoundedTtlCache } from '../../core/cache.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { normalizeUnitPrices } from './engine.js';
import { fetchReference, injectedReference, type CachedFxTable, type FxRatesFetcher, type ReferenceFetcher } from './fx.js';
import { compatibleTarget } from './measures.js';
import type { UnitPriceNormalizeInput, UnitPriceNormalizeOutput } from './schema.js';

export type { CachedFxTable, FxRatesFetcher } from './fx.js';

export interface UnitPriceNormalizeServiceDeps {
  fxFetcher?: FxRatesFetcher;
  referenceFetcher?: ReferenceFetcher;
  cache?: BoundedTtlCache<CachedFxTable>;
}

export interface UnitPriceNormalizeExecutionResult {
  output: UnitPriceNormalizeOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

export class UnitPriceNormalizeService {
  private readonly fxFetcher?: FxRatesFetcher;
  private readonly referenceFetcher?: ReferenceFetcher;
  private pendingDaily?: Promise<CachedFxTable>;
  private readonly cache?: BoundedTtlCache<CachedFxTable>;

  constructor(deps: UnitPriceNormalizeServiceDeps = {}) {
    this.fxFetcher = deps.fxFetcher;
    this.referenceFetcher = deps.referenceFetcher;
    this.cache = deps.cache;
  }

  private wrap(output: UnitPriceNormalizeOutput, start: number): UnitPriceNormalizeExecutionResult {
    output.meta.latency_ms = Math.max(0, Date.now() - start);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  }

  async normalize(input: UnitPriceNormalizeInput): Promise<UnitPriceNormalizeExecutionResult> {
    const start = Date.now();
    const target = input.target_currency;
    if (!compatibleTarget(input.target_unit, input.purchase_target?.unit)) {
      throw new DomainNotFoundError('INCOMPATIBLE_TARGET', 'purchase_target and target_unit must use the same dimension.');
    }
    const callerFx: Record<string, number> = { ...(input.fx_rates_to_target ?? {}) };
    callerFx[target] = 1;

    const neededCurrencies = [...new Set(input.items.map((i) => i.currency))].filter((c) => c !== target);
    const missingCurrencies = neededCurrencies.filter((c) => !(c in callerFx));

    if (missingCurrencies.length === 0) {
      return this.wrap(normalizeUnitPrices({
        input,
        fxRatesToTarget: callerFx,
        fxSource: neededCurrencies.length ? 'caller_fx' : 'single_currency',
        fxDate: null,
        cacheHit: false,
        latencyMs: 0,
      }), start);
    }

    if (!input.use_live_fx) {
      throw new DomainNotFoundError(
        'MISSING_FX_RATE',
        `Missing FX conversion rate(s) to ${target} for: ${missingCurrencies.join(', ')}. Supply fx_rates_to_target or set use_live_fx=true.`,
        400,
      );
    }

    const cacheKey = this.fxFetcher ? `fx:adapter:${target}` : 'fx:daily:EUR';
    let fxTable = this.cache?.get(cacheKey);
    const cacheHit = Boolean(fxTable);

    if (!fxTable) {
      try {
        if (this.fxFetcher) {
          fxTable = await injectedReference(this.fxFetcher, target);
          this.cache?.set(cacheKey, fxTable);
        } else {
          this.pendingDaily ??= fetchReference(this.referenceFetcher).then(table => {
            this.cache?.set(cacheKey, table, table.source === 'live_ecb_reference' ? 15 * 60_000 : 60_000);
            return table;
          }).finally(() => { this.pendingDaily = undefined; });
          fxTable = await this.pendingDaily;
        }
      } catch {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'No complete, single-date ECB table was available. Supply fx_rates_to_target.', 503);
      }
    }

    const { quotes, source, date } = fxTable;
    const stillMissing = [target, ...missingCurrencies].filter(code => !quotes[code]);
    if (stillMissing.length > 0) {
      throw new DomainNotFoundError(
        'UNSUPPORTED_CURRENCY',
        `Live ECB FX feed does not include currency code(s): ${stillMissing.join(', ')}. Supply fx_rates_to_target explicitly.`,
        400,
      );
    }
    for (const code of missingCurrencies) callerFx[code] = quotes[target]! / quotes[code]!;

    return this.wrap(normalizeUnitPrices({
      input,
      fxRatesToTarget: callerFx,
      fxQuotes: quotes,
      fxSource: source,
      fxDate: date,
      cacheHit,
      latencyMs: 0,
    }), start);
  }
}
