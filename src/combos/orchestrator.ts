import fs from 'node:fs/promises';
import path from 'node:path';
import { BoundedTtlCache } from '../core/cache.js';
import { BudgetGuardError, RequestCostGuard } from '../core/cost-guard.js';
import { UnsafeTargetError, type SafeFetchResult } from '../core/safe-http.js';
import {
  SanctionsStore,
  type SanctionsSnapshotFile,
} from '../tools/china-supplier-audit/sanctions-store.js';
import { REALIZED_CREDIT_DISCOUNT_FACTOR } from './catalog-graph.js';
import type { ComboExecutionContext } from './types.js';

export class ComboBadRequestError extends Error {
  readonly code: string;
  readonly httpStatus = 400;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ComboBadRequestError';
    this.code = code;
    this.details = details;
  }
}

// Older tools still suggest enabling a gateway. The lab only accepts fixtures.
const missingInputs = new Map([
  ['MONID_GATEWAY_NOT_CONFIGURED', 'aggregated_postings'],
  ['SERP_SNAPSHOT_OR_MONID_REQUIRED', 'urls in both query_a and query_b'],
  ['MAP_BATCH_OR_MONID_REQUIRED', 'rows in both batch_a and batch_b'],
  ['PLATFORM_BATCHES_OR_MONID_REQUIRED', 'platform_batches'],
]);

export class ComboUpstreamError extends Error {
  readonly code: string;
  readonly httpStatus = 503;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    const missing = missingInputs.get(code);
    super(missing ? `Supply ${missing}. Monid is disabled in the local lab.` : message);
    this.name = 'ComboUpstreamError';
    this.code = code;
    this.retryable = !missing;
    this.details = details;
  }
}

export interface CreateComboRuntimeOptions {
  cacheMaxEntries?: number;
  cacheDefaultTtlMs?: number;
  sanctionsSnapshotPath?: string;
  sanctionsSnapshot?: SanctionsSnapshotFile;
  fetchImpl?: (url: string, options?: { timeoutMs?: number; maxBytes?: number; headers?: Record<string, string> }) => Promise<SafeFetchResult>;
  /** Test injection only. Neither credentials nor a gateway are loaded by this runtime. */
  runMonid?: ComboExecutionContext['runMonid'];
  /** @deprecated Kept for callers explicitly disabling the old runner. */
  monidApiKey?: '';
  nowIso?: () => string;
}

export interface ComboRuntime {
  readonly context: ComboExecutionContext;
  readonly cache: BoundedTtlCache<unknown>;
  readonly sanctionsStore: SanctionsStore;
  readonly monidConfigured: boolean;
  close(): void;
}

const EMPTY_SANCTIONS_SNAPSHOT: SanctionsSnapshotFile = {
  version: 'empty-fallback',
  synced_at: '1970-01-01T00:00:00Z',
  sources: [],
  entries: [],
};

async function loadSanctionsSnapshot(customPath?: string): Promise<SanctionsSnapshotFile> {
  const targetPath = customPath ?? path.resolve(process.cwd(), 'rules/us_sanctions_snapshot.json');
  try {
    const raw = await fs.readFile(targetPath, 'utf8');
    const parsed = JSON.parse(raw) as SanctionsSnapshotFile;
    if (Array.isArray(parsed.entries)) {
      return parsed;
    }
    return EMPTY_SANCTIONS_SNAPSHOT;
  } catch {
    return EMPTY_SANCTIONS_SNAPSHOT;
  }
}

/** Offline by default. Only tests and the explicit public smoke script supply transports. */
export async function createComboRuntime(
  options: CreateComboRuntimeOptions = {},
): Promise<ComboRuntime> {
  const cache = new BoundedTtlCache<unknown>({
    maxEntries: options.cacheMaxEntries ?? 2_000,
    defaultTtlMs: options.cacheDefaultTtlMs ?? 60 * 60 * 1000,
  });

  const snapshot =
    options.sanctionsSnapshot ?? (await loadSanctionsSnapshot(options.sanctionsSnapshotPath));
  const sanctionsStore = new SanctionsStore(snapshot);

  const { runMonid, fetchImpl } = options;

  const fetchJson: ComboExecutionContext['fetchJson'] = async (url, reqOpts) => {
    const cacheKey = reqOpts?.cacheKey;
    if (cacheKey) {
      const hit = cache.get(cacheKey);
      if (hit !== undefined) {
        return { ok: true, status: 200, data: hit, fromCache: true };
      }
    }

    if (!fetchImpl) {
      return { ok: false, status: 503, data: null, fromCache: false, error: 'OFFLINE_FIXTURE_REQUIRED' };
    }
    try {
      const res = await fetchImpl(url, {
        timeoutMs: Math.min(reqOpts?.timeoutMs ?? 6_500, 12_000),
        maxBytes: Math.min(reqOpts?.maxBytes ?? 512 * 1024, 2 * 1024 * 1024),
        headers: reqOpts?.headers,
      });

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          data: null,
          fromCache: false,
          error: `HTTP_${res.status}`,
        };
      }
      if (res.truncated) {
        return {
          ok: false,
          status: 502,
          data: null,
          fromCache: false,
          error: 'RESPONSE_TRUNCATED_AT_BYTE_CAP',
        };
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(res.bodyText);
      } catch {
        return {
          ok: false,
          status: 502,
          data: null,
          fromCache: false,
          error: 'INVALID_JSON_PAYLOAD',
        };
      }

      if (cacheKey) {
        cache.set(cacheKey, parsed, reqOpts?.cacheTtlMs);
      }
      return { ok: true, status: res.status, data: parsed, fromCache: false };
    } catch (err) {
      if (err instanceof UnsafeTargetError) {
        throw new ComboBadRequestError('UNSAFE_TARGET_HOST', err.message);
      }
      return {
        ok: false,
        status: 503,
        data: null,
        fromCache: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const createCostGuard: ComboExecutionContext['createCostGuard'] = (maxUsd, priceUsd) => {
    const realizedQuarterCap = Math.floor(priceUsd * REALIZED_CREDIT_DISCOUNT_FACTOR * 0.25 * 1e6) / 1e6;
    const effectiveCap = Math.min(maxUsd, realizedQuarterCap);
    return new RequestCostGuard(effectiveCap, priceUsd);
  };

  const context: ComboExecutionContext = {
    cache,
    sanctionsStore,
    fetchJson,
    runMonid,
    createCostGuard,
    nowIso: options.nowIso ?? (() => new Date().toISOString()),
  };

  return {
    context,
    cache,
    sanctionsStore,
    monidConfigured: Boolean(runMonid),
    close() {
      cache.clear();
    },
  };
}

export function measureJsonBytes(payload: unknown): number {
  return Buffer.byteLength(JSON.stringify(payload), 'utf8');
}

export function roundNum(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function quantileSorted(sortedAsc: readonly number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0]!;
  const pos = (sortedAsc.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const lower = sortedAsc[base]!;
  const upper = sortedAsc[Math.min(base + 1, sortedAsc.length - 1)]!;
  return lower + rest * (upper - lower);
}

export { BudgetGuardError, UnsafeTargetError };
