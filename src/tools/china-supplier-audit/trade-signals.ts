import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import { normalizeEntityName } from './sanctions-store.js';
import type { TradeSignals } from './schema.js';

export type TradeSignalFetcher = (name: string, year: number) => Promise<TradeSignals>;

interface MonidGateway {
  createBudgetGuard(usd: number): unknown;
  createCircuitBreaker(): unknown;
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

// No raw identities or customs rows leave this adapter. The two free routes are
// independent, time-bounded and cannot escalate to a paid detail call.
export function tendataFetcher(gateway: MonidGateway, apiKey: string): TradeSignalFetcher {
  const circuitBreaker = gateway.createCircuitBreaker();
  return async (name, year) => {
    const opts = {
      apiKey, budgetGuard: gateway.createBudgetGuard(0), authorizedMaxCostUsd: 0, circuitBreaker,
      timeoutMs: 5000, pollTimeoutMs: 5000, historyDir: false,
    };
    const run = async (endpoint: string, input: object) => {
      const result = await gateway.runMonidRest({
        provider: 'tendata', endpoint, input, maxCost: 0, tag: 'unitcostlab-supplier-trade',
        bucketKey: new Date().toISOString().slice(0, 10),
      }, opts);
      if (!result.ok || result.status !== 'COMPLETED' || result.totalCostUsd !== 0 ||
          result.attempts.length !== 1 || result.attempts[0]?.unresolved !== false) {
        throw new Error('Trade signal unavailable');
      }
      return result.output;
    };
    const [candidates, records] = await Promise.all([
      run('/v2/company/list', { queryParams: { name, countryCodes: 'CHN,HKG', pageNo: 1, pageSize: 3 } }),
      run('/v2/trade/row-count', { body: {
        catalog: 'imports', countryOfOriginCode: 'CHN', countryOfDestinationCode: 'USA',
        exporter: name, startDate: year + '-01-01', endDate: year + '-12-31',
      } }),
    ]);
    const sample = companies.parse(candidates);
    if (sample.content.length !== Math.min(3, sample.total)) throw new Error('Incomplete company sample');
    return {
      year, company_candidates: sample.total, us_import_lines: totals.parse(records).total,
      name_match_in_sample: sample.content.some(row => normalizeEntityName(row.name) === normalizeEntityName(name)),
    };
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
