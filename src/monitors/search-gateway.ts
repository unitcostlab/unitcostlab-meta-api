// Local operator only. The shared gateway performs reservations, settlement
// and deterministic idempotency. No scheduler or REST product loads a key.
import { isDeepStrictEqual } from 'node:util';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readBoundedText } from '../core/safe-http.js';
import { MonitorError } from './contracts.js';

const gatewayURL = 'https://api.monid.ai';
const tag = 'unitcostlab-visibility';
type Call = {
  provider: 'litescrape' | 'cloro'; endpoint: '/google/search' | '/chatgpt/ask';
  input: object; tag: string; maxCost: number; bucketKey: string;
};
export type Gateway = {
  createBudgetGuard(usd: number): unknown;
  createCircuitBreaker(): unknown;
  runMonidRest(req: Call, opts: Record<string, unknown>): Promise<{
    ok: boolean; status: string; runId: string; totalCostUsd: number;
    attempts: { unresolved: boolean; reused: boolean }[]; output: unknown;
  }>;
};
export type IntakeClient = {
  gateway: Gateway; apiKey: string;
  send?: (url: string, init: RequestInit) => Promise<Response>;
};

export async function localClient(): Promise<IntakeClient> {
  const path = process.env.MONITOR_MONID_GATEWAY_PATH, apiKey = process.env.MONITOR_MONID_API_KEY?.trim();
  if (!path || !isAbsolute(path) || !apiKey) throw new MonitorError(400, 'LOCAL_GATEWAY_REQUIRED');
  return { gateway: await import(pathToFileURL(path).href), apiKey };
}

export function startRound(client: IntakeClient, day: string, limit: number, prior?: ReadonlySet<string>) {
  const { gateway, apiKey, send = fetch } = client;
  if (!apiKey || !Number.isSafeInteger(limit) || limit <= 0) throw new MonitorError(400, 'INVALID_LOCAL_SETUP');
  const guard = gateway.createBudgetGuard(limit / 1_000_000);
  const breaker = gateway.createCircuitBreaker();
  const ids = new Set(prior ?? []);
  let remaining = limit;
  const receipts: { run_id: string; source: string; cost_microusd: number }[] = [];
  const request = async (provider: Call['provider'], input: object, cap: number) => {
    if (new Date().toISOString().slice(0, 10) !== day || !Number.isSafeInteger(cap) || cap <= 0 || cap > remaining) {
      throw new MonitorError(400, 'ROUND_CLOSED');
    }
    remaining -= cap; // Never re-spend savings or release unknown charges.
    const spec: Call = { provider, endpoint: provider === 'cloro' ? '/chatgpt/ask' : '/google/search',
      input, tag, maxCost: cap / 1_000_000, bucketKey: day };
    const { bucketKey, ...expected } = spec;
    const deadline = AbortSignal.timeout(90_000);
    let submitted = false, reads = 0, id = '', settled: number | undefined;
    let original: unknown;
    const fail = (): never => { throw new Error('Invalid or unresolved search receipt'); };
    const transport = async (url: string, init: RequestInit) => {
      deadline.throwIfAborted();
      const h = new Headers(init.headers);
      if (h.get('authorization') !== 'Bearer ' + apiKey) return fail();
      if (init.method === 'POST' && !submitted && url === gatewayURL + '/v1/run' && h.get('idempotency-key')
          && typeof init.body === 'string' && isDeepStrictEqual(JSON.parse(init.body), expected)) {
        submitted = true;
      } else if (init.method !== 'GET' || !id || url !== gatewayURL + '/v1/runs/' + id ||
          init.body != null || ++reads > 32) return fail();
      const res = await send(url, { ...init, redirect: 'error',
        signal: init.signal ? AbortSignal.any([deadline, init.signal]) : deadline });
      if (!res.ok) { await res.body?.cancel(); return fail(); }
      const { text, truncated } = await readBoundedText(res, 384 * 1024);
      if (truncated || text.includes('\ufffd')) return fail();
      const run = JSON.parse(text);
      if (run?.provider !== provider || run.endpoint !== spec.endpoint || typeof run.runId !== 'string' ||
          !/^[0-9A-HJKMNP-TV-Z]{26}$/.test(run.runId) || (id && id !== run.runId) || ids.has(run.runId) ||
          (run.tag != null && run.tag !== tag) || (run.input != null && !isDeepStrictEqual(run.input, input))) return fail();
      id = run.runId;
      if (run.status === 'COMPLETED') {
        if (original !== undefined && run.output !== undefined && !isDeepStrictEqual(original, run.output)) return fail();
        original ??= run.output;
        if (run.cost != null) {
          const fee = run.cost.value;
          if (run.cost.currency !== 'USD' || !Number.isFinite(fee) || fee < 0 || fee > spec.maxCost ||
              Number(fee.toFixed(6)) !== fee || (settled !== undefined && settled !== fee)) return fail();
          settled = fee;
        }
      }
      return new Response(text, { headers: { 'content-type': 'application/json' } });
    };
    try {
      const result = await gateway.runMonidRest(spec, {
        apiKey, baseUrl: gatewayURL, historyDir: false, publicCache: null, budgetGuard: guard, circuitBreaker: breaker,
        timeoutMs: 75_000, pollTimeoutMs: 80_000, pollIntervalMs: 1000, maxPollIntervalMs: 4000,
        authorizedMaxCostUsd: spec.maxCost, fetchImpl: transport,
      });
      deadline.throwIfAborted();
      if (!submitted || !id || result.runId !== id || result.attempts.length !== 1 ||
          result.attempts[0]?.unresolved !== false || result.attempts[0]?.reused !== false ||
          settled === undefined || result.totalCostUsd !== settled || result.status !== 'COMPLETED' || !result.ok ||
          original == null || !isDeepStrictEqual(result.output, original)) return fail();
      ids.add(id);
      receipts.push({ run_id: id, source: provider, cost_microusd: Math.round(settled * 1_000_000) });
      const time = new Date().toISOString();
      if (!time.startsWith(day + 'T')) throw new MonitorError(400, 'CROSSED_UTC_DAY', { receipts });
      return { id, output: original, time };
    } catch (e) {
      if (e instanceof MonitorError) throw e;
      throw new MonitorError(503, 'RECONCILE_BEFORE_RETRY', {
        day: bucketKey, tag, source: provider, submitted, run_id: id || null, reserved_microusd: cap, receipts,
      });
    }
  };
  return { request, receipts };
}
