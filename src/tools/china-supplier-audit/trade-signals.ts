import { isAbsolute } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import { readBoundedText } from '../../core/safe-http.js';
import { normalizeEntityName } from './sanctions-store.js';
import type { TradeSignals } from './schema.js';

export type TradeSignalFetcher = (name: string, year: number) => Promise<TradeSignals>;

interface MonidGateway {
  createBudgetGuard(usd: number): unknown;
  createCircuitBreaker(): {
    isOpen(key: string): boolean;
    recordSuccess(key: string): void;
    recordFailure(key: string): void;
  };
  runMonidRest(
    spec: { provider: string; endpoint: string; input: object; maxCost: number; tag: string; bucketKey: string },
    options: Record<string, unknown>,
  ): Promise<{
    ok: boolean; status: string; output: unknown; totalCostUsd: number;
    attempts: { unresolved: boolean }[];
  }>;
}
const totals = z.object({ total: z.number().int().nonnegative().safe() });
const companies = totals.extend({
  content: z.array(z.object({ name: z.string().min(1), country: z.enum(['CHN', 'HKG']) })).max(3),
});
// A completed name search can return this exact envelope. There is no
// documented count here, even when the separate customs query reports zero.
const blankPage = z.strictObject({ page: z.null(), size: z.null(), total: z.null(), content: z.null(), stats: z.null() });
export class UnconfirmedCompanyPage extends Error {
  constructor() {
    super('No usable company page. Verify the English legal name or retry with include_trade_signals=false. No charge.');
  }
}
const baseUrl = 'https://api.monid.ai';
const tag = 'unitcostlab-supplier-trade';
type Route = '/v2/company/list' | '/v2/trade/row-count';

// A dedicated transport for one submission and its own receipt. Never follow a
// provider's download link, redirects or automatic retries of a throttled POST.
function transport(endpoint: Route, input: object, deadline: AbortSignal) {
  const expected = { provider: 'tendata', endpoint, maxCost: 0, tag, input };
  let submitted = false;
  let receipt = '';
  const request = async (url: string, init: RequestInit, reconcile = true): Promise<Response> => {
    deadline.throwIfAborted();
    const headers = new Headers(init.headers);
    if (!headers.has('authorization')) throw new Error('Missing gateway authorization');
    if (init.method === 'POST' && !submitted && url === baseUrl + '/v1/run' && headers.has('idempotency-key')
        && typeof init.body === 'string' && isDeepStrictEqual(JSON.parse(init.body), expected)) {
      submitted = true;
    } else if (init.method !== 'GET' || !receipt || url !== receipt || init.body != null) {
      throw new Error('Unexpected trade request');
    }
    const signal = init.signal ? AbortSignal.any([deadline, init.signal]) : deadline;
    const response = await fetch(url, { ...init, redirect: 'error', signal });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Trade service unavailable');
    }
    const { text, truncated } = await readBoundedText(response, 128 * 1024);
    if (truncated || text.includes('\ufffd')) throw new Error('Unreadable trade receipt');
    const run = JSON.parse(text);
    if (run?.provider !== expected.provider || run.endpoint !== endpoint || typeof run.runId !== 'string'
        || !/^[0-9A-HJKMNP-TV-Z]{26}$/.test(run.runId) || run.output?.data?.download_link != null) {
      throw new Error('Invalid trade receipt');
    }
    const current = baseUrl + '/v1/runs/' + run.runId;
    if (receipt && current !== receipt) throw new Error('Trade receipt mismatch');
    receipt = current;
    if (run.status === 'COMPLETED') {
      if (run.cost == null && reconcile) {
        await wait(300, undefined, { signal: deadline });
        return request(receipt, { method: 'GET', headers: { authorization: headers.get('authorization')! } }, false);
      }
      if (run.cost?.value !== 0 || run.cost.currency !== 'USD') throw new Error('Unconfirmed free trade receipt');
    }
    return new Response(text, { status: response.status, headers: { 'content-type': 'application/json' } });
  };
  return request;
}

// No raw identities or customs rows leave this adapter. The two free routes are
// independent, time-bounded and cannot escalate to a paid detail call.
export function tendataFetcher(gateway: MonidGateway, apiKey: string): TradeSignalFetcher {
  const circuitBreaker = gateway.createCircuitBreaker();
  return async (name, year) => {
    if (circuitBreaker.isOpen(tag)) throw new Error('Trade service unavailable');
    const controller = new AbortController();
    const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    const opts = {
      apiKey, baseUrl, budgetGuard: gateway.createBudgetGuard(0), authorizedMaxCostUsd: 0,
      timeoutMs: 5000, pollTimeoutMs: 5000, pollIntervalMs: 500, maxPollIntervalMs: 1000, historyDir: false,
    };
    const run = async (endpoint: Route, input: object) => {
      const result = await gateway.runMonidRest({
        provider: 'tendata', endpoint, input, maxCost: 0, tag,
        bucketKey: new Date().toISOString().slice(0, 10),
      }, { ...opts, fetchImpl: transport(endpoint, input, deadline) });
      if (!result.ok || result.status !== 'COMPLETED' || result.totalCostUsd !== 0 ||
          result.attempts.length !== 1 || result.attempts[0]?.unresolved !== false) {
        throw new Error('Trade signal unavailable');
      }
      return result.output;
    };
    try {
      const [candidates, records] = await Promise.all([
        run('/v2/company/list', { queryParams: { name, countryCodes: 'CHN,HKG', pageNo: 1, pageSize: 3 } }),
        run('/v2/trade/row-count', { body: {
          catalog: 'imports', countryOfOriginCode: 'CHN', countryOfDestinationCode: 'USA',
          exporter: name, startDate: year + '-01-01', endDate: year + '-12-31',
        } }),
      ]);
      const lines = totals.parse(records).total;
      if (blankPage.safeParse(candidates).success) throw new UnconfirmedCompanyPage();
      const sample = companies.parse(candidates);
      if (sample.content.length !== Math.min(3, sample.total)) throw new Error('Incomplete company sample');
      const result = {
        year, company_candidates: sample.total, us_import_lines: lines,
        name_match_in_sample: sample.content.some(row => normalizeEntityName(row.name) === normalizeEntityName(name)),
      };
      deadline.throwIfAborted();
      circuitBreaker.recordSuccess(tag);
      return result;
    } catch (err) {
      // An inconclusive name must not trip or reset the breaker for other sellers.
      if (!(err instanceof UnconfirmedCompanyPage)) circuitBreaker.recordFailure(tag);
      throw err;
    } finally {
      controller.abort();
    }
  };
}

// The v3 gateway is an operator-provided, read-only local module. Never fall back
// to the operator's personal CLI credentials or accept a module path in a request.
export function configuredTradeSignals(config: AppConfig['supplierAudit']): TradeSignalFetcher | undefined {
  const { monidGatewayPath, monidApiKey } = config;
  if (!monidGatewayPath || !isAbsolute(monidGatewayPath) || !monidApiKey) return undefined;
  let adapter: Promise<TradeSignalFetcher> | undefined;
  return async (name, year) => {
    adapter ??= import(pathToFileURL(monidGatewayPath).href).then(g => tendataFetcher(g, monidApiKey));
    return (await adapter)(name, year);
  };
}
