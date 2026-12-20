import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { enabledSources, pageUsd, type PaidSource } from './data-products.js';
import { readBoundedText } from './safe-http.js';

const endpoints = {
  ios: '/app-store/reviews',
} as const;
export type Page = keyof typeof endpoints;
export const permission: Record<Page, PaidSource> = {
  ios: 'ios',
};
type Query = Record<string, string | number>;
export type ReadPage = (page: Page, parameters: Query) => Promise<unknown>;
export type DataReader = (page: Page, parameters: Query) => Promise<{ value: unknown; usd: number }>;
export interface MonidRunResult {
  ok: boolean;
  status: string;
  output: unknown;
  totalCostUsd: number;
  attempts: {
    unresolved: boolean; provider?: string; endpoint?: string; runId?: string; status?: string;
    costUsd?: number; budgetChargedUsd?: number;
  }[];
  raw?: { cost?: { currency?: string; value?: number } };
}
type Gateway = {
  createBudgetGuard(usd: number): unknown;
  createCircuitBreaker(): unknown;
  runMonidRest(spec: { provider: string; endpoint: string; input: { queryParams: Query };
    tag: string; bucketKey: string; maxCost: number; estimatedCostUsd: number },
    options: Record<string, unknown>): Promise<MonidRunResult>;
};

const origin = 'https://api.monid.ai';

// Do not follow a download link embedded by an upstream, forward credentials
// elsewhere, or let a Retry-After extend a synchronous customer request.
export function limitedFetch(deadline: AbortSignal, maxBytes = 512 * 1024): (url: string, init: RequestInit) => Promise<Response> {
  return async (url: string, init: RequestInit) => {
    const u = new URL(url);
    if (u.origin !== origin || !/^\/v1\/(?:run|runs\/[A-Za-z0-9_-]+)$/.test(u.pathname)) throw Error('Unexpected source');
    const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    const res = await fetch(u, { ...init, redirect: 'error', signal });
    if (!res.ok) { await res.body?.cancel(); throw Error('Search unavailable'); }
    const body = await readBoundedText(res, maxBytes);
    if (body.truncated) throw Error('Oversized search result');
    return new Response(body.text, { status: res.status });
  };
}

// Monid serves some large JSON pages as short-lived sfs links. Only the
// gateway can supply these, and its Authorization header never follows them.
export function dataFetch(deadline: AbortSignal, maxBytes = 512 * 1024): ReturnType<typeof limitedFetch> {
  const api = limitedFetch(deadline, maxBytes);
  return async (url: string, init: RequestInit) => {
    const target = new URL(url);
    if (target.origin !== 'https://sfs.monid.ai') return api(url, init);
    if (target.username || target.password || target.hash || target.href.length > 2048 ||
        init.method !== 'GET' || !/^\/[A-Za-z0-9_-]{32,1024}$/.test(target.pathname))
      throw Error('Invalid Monid document');
    const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    const response = await fetch(target, { method: 'GET', redirect: 'error', credentials: 'omit', signal });
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel();
      throw Error('Unavailable Monid document');
    }
    const body = await readBoundedText(response, maxBytes);
    if (body.truncated) throw Error('Oversized Monid document');
    return new Response(body.text, { headers: { 'content-type': 'application/json' } });
  };
}

// One shared UTC-day guard per service instance. The restricted workspace key
// must also cap spend across processes and restarts. No automatic failover.
export function dataReader(gateway: Gateway, key: string, dailyUsd: number,
  allowed: Record<PaidSource, boolean>): DataReader {
  if (!key.trim() || !Number.isFinite(dailyUsd) || dailyUsd < pageUsd) throw Error('Invalid source configuration.');
  const circuitBreaker = gateway.createCircuitBreaker();
  let active = 0, day = '', guard: unknown, stopped = false;
  return async (page, queryParams) => {
    if (!allowed[permission[page]] || stopped || active >= 6)
      throw Error('Market data is unavailable.');
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) {
      guard = gateway.createBudgetGuard(dailyUsd);
      day = today;
    }
    const endpoint = endpoints[page];
    active++;
    try {
      const result = await gateway.runMonidRest({
        provider: 'litescrape', endpoint, input: { queryParams },
        maxCost: pageUsd, estimatedCostUsd: pageUsd, tag: 'ucl-data-' + permission[page], bucketKey: randomUUID(),
      }, {
        apiKey: key, budgetGuard: guard, circuitBreaker, authorizedMaxCostUsd: pageUsd,
        baseUrl: 'https://api.monid.ai', historyDir: false, fetchImpl: dataFetch(AbortSignal.timeout(17_000)),
        timeoutMs: 14_000, pollTimeoutMs: 14_000, pollIntervalMs: 500, maxPollIntervalMs: 1000,
      });
      const attempt = result.attempts[0];
      const cost = result.raw?.cost;
      if (result.attempts.some(item => item.unresolved)) stopped = true;
      if (!result.ok || result.status !== 'COMPLETED' || result.attempts.length !== 1 ||
          attempt?.unresolved !== false || !attempt.runId || attempt.status !== 'COMPLETED' ||
          attempt.provider !== 'litescrape' || attempt.endpoint !== endpoint ||
          cost?.currency !== 'USD' || typeof cost.value !== 'number' || !Number.isFinite(cost.value) ||
          cost.value < 0 || cost.value > pageUsd || cost.value !== result.totalCostUsd ||
          attempt.costUsd !== cost.value || attempt.budgetChargedUsd !== cost.value) {
        if (result.status === 'COMPLETED') stopped = true;
        throw Error('Unverified market response.');
      }
      return { value: result.output, usd: cost.value };
    } finally {
      active--;
    }
  };
}

// Operators supply a trusted local Monid v3 gateway. No CLI credential lookup
// in the server, environment fallback to supplier keys, or caller-chosen URLs.
export function configuredDataReader(): DataReader | undefined {
  if (!enabledSources.ios) return;
  const path = process.env.INTEL_MONID_GATEWAY_PATH!.trim();
  const key = process.env.INTEL_MONID_API_KEY!.trim();
  const daily = Number(process.env.INTEL_MONID_DAILY_USD);
  let reader: Promise<DataReader> | undefined;
  return async (...args) => {
    reader ??= import(pathToFileURL(path).href).then(module => dataReader(module, key, daily, enabledSources));
    return (await reader)(...args);
  };
}
