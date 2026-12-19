import crypto from 'node:crypto';
import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import { RequestCostGuard, type UpstreamPricingModel } from '../../core/cost-guard.js';
import { normalizeEntityName, type SanctionsStore } from './sanctions-store.js';
import { configuredTradeSignals, type TradeSignalFetcher } from './trade-signals.js';
import type { ChinaSupplierAuditInput, ChinaSupplierAuditOutput, Party, SanctionsHit, TradeSignals } from './schema.js';
import { verifyChinaUscc } from './uscc.js';

export interface SignalRule {
  pattern: string;
  weight: number;
  signal: string;
}

export interface IndustrialBeltRule {
  city_pattern: string;
  province: string;
  categories: string[];
}

export interface ChinaSupplierRules {
  version: string;
  effective_as_of: string;
  uscc_registration_authorities: Record<string, string>;
  uscc_entity_types_amr: Record<string, string>;
  factory_positive_signals: SignalRule[];
  trader_positive_signals: SignalRule[];
  industrial_belts: IndustrialBeltRule[];
  r13_proxy_export_verification_checklist: string[];
}

export interface ExternalTradeLookupResult {
  bolCount: number | null;
  sourceName: string;
  actualCostUsd: number;
  matchedName?: string;
  tradeSignals?: TradeSignals;
}

export type ExternalTradeFetcher = (params: {
  supplierName: string;
  supplierNameEn?: string;
  costGuard: RequestCostGuard;
  timeoutMs: number;
}) => Promise<ExternalTradeLookupResult | null>;

export interface ChinaSupplierAuditServiceDeps {
  config: AppConfig;
  sanctionsStore: SanctionsStore;
  supplierRules: ChinaSupplierRules;
  auditCache: BoundedTtlCache<ExternalTradeLookupResult>;
  externalTradeFetcher?: ExternalTradeFetcher;
  tradeSignalFetcher?: TradeSignalFetcher;
}

export interface ChinaSupplierAuditExecutionResult {
  output: ChinaSupplierAuditOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

interface CompiledSupplierRules {
  raw: ChinaSupplierRules;
  factorySignals: Array<{ regex: RegExp; weight: number; signal: string }>;
  traderSignals: Array<{ regex: RegExp; weight: number; signal: string }>;
  industrialBelts: Array<{ regex: RegExp; province: string; categories: string[] }>;
}

const DISCLAIMER = 'Pre-PO screening only. Verify registration, ownership and bank instructions independently.';

const DEFAULT_TRADE_API_MODEL: UpstreamPricingModel = {
  type: 'PER_RESULT',
  flatFeeUsd: 0.005,
  unitPriceUsd: 0.002,
  maxUnits: 10,
  routingVariancePct: 20,
};

function createDefaultExternalTradeFetcher(config: AppConfig): ExternalTradeFetcher | undefined {
  if (!config.supplierAudit.tradeApiUrl) return undefined;

  return async ({ supplierName, supplierNameEn, costGuard, timeoutMs }) => {
    // R44 mandatory worst-case pre-flight budget check BEFORE calling any paid trade API
    const maxCost = costGuard.assertCanSpendModel(DEFAULT_TRADE_API_MODEL, 'supplier_trade_api');
    const tag = 'unitcostlab-supplier-bol';
    const key = tradeKey([tag, supplierName, supplierNameEn, new Date().toISOString().slice(0, 10)]);

    const res = await fetch(config.supplierAudit.tradeApiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json', 'Idempotency-Key': key,
        ...(config.supplierAudit.tradeApiKey ? { authorization: `Bearer ${config.supplierAudit.tradeApiKey}` } : {}),
      },
      body: JSON.stringify({ supplier_name: supplierName, supplier_name_en: supplierNameEn, maxCost, tag, limit: 10 }),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error('Trade lookup failed');
    const data = (await res.json()) as { bol_count?: number; cost_usd?: number; matched_name?: string };
    if (typeof data.cost_usd !== 'number' || !Number.isFinite(data.cost_usd) || data.cost_usd < 0 || data.cost_usd > maxCost) {
      throw new Error('Invalid trade cost receipt');
    }
    return {
      bolCount: data.bol_count ?? null,
      matchedName: typeof data.matched_name === 'string' ? data.matched_name.slice(0, 200) : undefined,
      sourceName: 'configured_external_trade_api',
      actualCostUsd: data.cost_usd,
    };
  };
}

function tradeKey(parts: unknown[]) {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function normalizeCategoryToken(raw?: string): string {
  return (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export class ChinaSupplierAuditService {
  private readonly deps: ChinaSupplierAuditServiceDeps;
  private readonly compiled: CompiledSupplierRules;
  private readonly externalTradeFetcher?: ExternalTradeFetcher;
  private readonly tradeSignalFetcher?: TradeSignalFetcher;

  constructor(deps: ChinaSupplierAuditServiceDeps) {
    this.deps = deps;
    this.compiled = {
      raw: deps.supplierRules,
      factorySignals: deps.supplierRules.factory_positive_signals.map((s) => ({
        regex: new RegExp(s.pattern, 'i'),
        weight: s.weight,
        signal: s.signal,
      })),
      traderSignals: deps.supplierRules.trader_positive_signals.map((s) => ({
        regex: new RegExp(s.pattern, 'i'),
        weight: s.weight,
        signal: s.signal,
      })),
      industrialBelts: deps.supplierRules.industrial_belts.map((b) => ({
        regex: new RegExp(b.city_pattern, 'i'),
        province: b.province,
        categories: b.categories,
      })),
    };
    this.tradeSignalFetcher = deps.tradeSignalFetcher ?? configuredTradeSignals(deps.config.supplierAudit);
    this.externalTradeFetcher = deps.externalTradeFetcher ?? createDefaultExternalTradeFetcher(deps.config);
  }

  async audit(input: ChinaSupplierAuditInput): Promise<ChinaSupplierAuditExecutionResult> {
    const startMs = performance.now();
    const { config, sanctionsStore } = this.deps;
    const costGuard = new RequestCostGuard(config.supplierAudit.maxUpstreamCostUsd, config.supplierAudit.priceUsd);

    const redFlags: string[] = [];
    const sources = ['DHS UFLPA', 'OFAC SDN organizations'];
    const uscc = verifyChinaUscc(input.uscc, this.compiled.raw.uscc_registration_authorities, this.compiled.raw.uscc_entity_types_amr);
    if (uscc.provided) sources.push('GB 32100');
    const screen = screenParties(input, sanctionsStore);
    const stop = screen.exact_parties.length > 0;
    const possible = screen.review_parties.length > 0;
    const different = otherPartyNames(input);
    const payeeConflict = different.includes('beneficiary');
    const invalid = uscc.checksum_valid === false;
    const limited = screen.status === 'LIMITED_COVERAGE' || screen.refresh_required;

    if (screen.uflpa_hit) redFlags.push('DHS entity match. Hold import and trace the supply chain.');
    if (screen.ofac_sdn_hit) redFlags.push('OFAC name or USCC match. Freeze onboarding for identity review.');
    if (possible) redFlags.push('Possible match only. Compare identifiers, jurisdiction and address.');
    if (invalid) redFlags.push('Invalid USCC. Reconcile license with registry.');
    if (payeeConflict) redFlags.push('Different payee. Confirm authority by independent callback.');
    if (different.includes('exporter') && input.claimed_direct_us_exports) redFlags.push('Different shipper conflicts with direct export claim.');

    const profile = this.profile(input);
    if (profile.industrial_belt_match.matched) sources.push('CN industrial belts');
    if (profile.matched_signals.includes('TRADER:OFFICE_ADDRESS_NOT_PLANT') && profile.factory_score >= 20) {
      redFlags.push('Office address. Verify a separate production site.');
    }
    if (profile.industrial_belt_match.category_aligned === false && profile.industrial_belt_match.cluster_province !== 'Hong Kong SAR') {
      redFlags.push('Atypical cluster. Ask about outsourcing.');
    }

    // Do not send party details or buy enrichment when an identity issue already warrants a hold.
    const blocked = stop || possible || invalid || payeeConflict;
    const trade = await this.resolveTrade(input, costGuard, sources, blocked);
    if (stop) trade.status = 'sanctioned_block';
    const count = trade.direct_us_bol_count;
    if (!stop && input.claimed_direct_us_exports && count === 0) redFlags.push('Direct exports claimed. Request the named shipper and B/L.');
    if (!blocked && (count === 0 || count === null)) {
      trade.proxy_export_likelihood = different.includes('exporter') || profile.classification === 'likely_factory' ? 'HIGH' : 'MEDIUM';
    }
    const highRisk = blocked || redFlags.length >= 2;
    const lowRisk = !highRisk && !limited && !different.length && !redFlags.length && uscc.checksum_valid === true
      && trade.status === 'verified_direct_exporter' && Boolean(input.beneficiary_name);
    let next = 'Verify registry, ownership, payee and the original B/L before deposit.';
    if (different.length) next = 'Obtain a signed agency agreement linking seller, exporter, factory and payee to this invoice.';
    if (limited) next = 'Recheck current lists with English legal names and ownership records.';
    if (payeeConflict) next = 'Hold wire. Confirm payee via a known phone number and obtain a signed collection mandate.';
    if (invalid) next = 'Request a fresh license and validate the USCC in GSXT before payment.';
    if (possible) next = 'Disambiguate list candidates using registered address and government identifiers.';
    if (stop) next = 'Stop onboarding. Resolve listed parties and IDs with a sanctions specialist.';

    const output: ChinaSupplierAuditOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.compiled.raw.version,
        sanctions_snapshot_version: sanctionsStore.version,
        sanctions_records_screened: sanctionsStore.totalEntries,
        data_as_of: {
          dhs: sanctionsStore.sources.find(s => s.name.includes('DHS'))?.as_of ?? null,
          ofac: sanctionsStore.sources.find(s => s.name.includes('OFAC'))?.as_of ?? null,
          synced: sanctionsStore.syncedAt.slice(0, 10),
        },
        latency_ms: Math.max(1, Math.round(performance.now() - startMs)),
      },
      risk_level: stop ? 'CRITICAL' : highRisk ? 'HIGH' : lowRisk ? 'LOW' : 'MEDIUM',
      verdict: stop ? 'DO_NOT_TRANSACT_SANCTIONED' : highRisk ? 'HIGH_RISK_INVESTIGATE'
        : lowRisk ? 'LOW_RISK_VERIFIED_SIGNALS' : 'PROCEED_WITH_R13_VERIFICATION',
      sanctions_screening: screen,
      payment_review: {
        action: stop ? 'STOP' : highRisk || limited || different.length ? 'HOLD' : 'VERIFY_BEFORE_PAYMENT',
        different_names: different, next_step: next,
      },
      uscc_verification: uscc,
      entity_profile: profile,
      export_verification: trade,
      data_sources_used: sources,
      red_flags: redFlags,
      disclaimer: DISCLAIMER,
    };
    const responseBytes = compact(output);
    return { output, upstreamCostUsd: costGuard.totalSpentUsd, responseBytes };
  }

  private profile(input: ChinaSupplierAuditInput): ChinaSupplierAuditOutput['entity_profile'] {
    const names = [input.supplier_name, input.supplier_name_en].join(' ');
    const scope = (input.business_scope ?? '').split(/[;.。；\n]/)
      .filter(s => !/(?:不含|不涉及|不得|禁止|不从事|无生产|非生产|不生产|仅销售|\b(?:not|no|exclude[sd]?|without)\b)/i.test(s)).join(' ');
    const signals: string[] = [];
    const score = (kind: 'FACTORY' | 'TRADER', rules: CompiledSupplierRules['factorySignals']) => {
      let total = 0;
      for (const { regex, signal, weight } of rules) {
        // A certificate or a factory-like word on an address cannot establish production.
        const text = signal.endsWith('LEGAL_NAME') ? names : signal === 'OFFICE_ADDRESS_NOT_PLANT' ? input.city_or_address ?? ''
          : signal === 'FACTORY_AUDIT_CERTIFICATION' ? input.claimed_certifications.join(' ') : scope;
        if (!regex.test(text)) continue;
        if (signal === 'FACTORY_AUDIT_CERTIFICATION' && !total) continue;
        signals.push(kind + ':' + signal);
        total += weight;
      }
      return Math.min(100, total);
    };
    const factory = score('FACTORY', this.compiled.factorySignals);
    const trader = score('TRADER', this.compiled.traderSignals);
    const belt = this.compiled.industrialBelts.find(b => b.regex.test(input.city_or_address ?? ''))
      ?? this.compiled.industrialBelts.find(b => b.regex.test(names));
    const token = normalizeCategoryToken(input.product_category);
    const aligned = belt && token ? belt.categories.some(c => ('_' + token + '_').includes('_' + c + '_')) : null;
    return {
      factory_score: factory, trader_score: trader, matched_signals: signals,
      classification: !factory && !trader ? 'insufficient_signals'
        : factory >= 25 && trader >= 24 ? 'hybrid_factory_trader'
          : factory >= trader + 10 ? 'likely_factory' : trader >= factory + 10 ? 'likely_trading_company' : 'hybrid_factory_trader',
      industrial_belt_match: {
        matched: Boolean(belt), cluster_province: belt?.province ?? null, category_aligned: aligned,
        note: belt ? 'Indicative cluster only. Verify actual site.' : 'No cluster identified.',
      },
    };
  }

  private async resolveTrade(
    input: ChinaSupplierAuditInput, guard: RequestCostGuard, sources: string[], blocked: boolean,
  ): Promise<ChinaSupplierAuditOutput['export_verification']> {
    const { config, auditCache } = this.deps;
    const seller = input.supplier_name_en ?? input.supplier_name;
    let count = input.provided_bol_count ?? null;
    let matched = false;
    let source: ChinaSupplierAuditOutput['export_verification']['export_records_source'] =
      count === null ? 'not_connected_zero_fabrication' : 'caller_provided';
    let signals: TradeSignals | undefined;
    if (count !== null) sources.push('Caller B/L count');
    if (!blocked && input.include_trade_signals) {
      const year = new Date().getUTCFullYear() - 1;
      const key = tradeKey(['tendata', seller, year]);
      if (!this.tradeSignalFetcher) throw new Error('Trade signals not configured. Retry with include_trade_signals=false.');
      signals = auditCache.get(key)?.tradeSignals;
      if (!signals) {
        try {
          signals = await this.tradeSignalFetcher(seller, year);
        } catch {
          throw new Error('Trade signals temporarily unavailable. No charge.');
        }
        auditCache.set(key, { bolCount: null, sourceName: 'Tendata', actualCostUsd: 0, tradeSignals: signals });
      }
      sources.push('Monid/Tendata CHN to USA');
    } else if (!blocked && count === null && this.externalTradeFetcher) {
      const key = tradeKey(['bol', input.supplier_name, input.supplier_name_en]);
      let result = auditCache.get(key);
      if (!result) {
        const fetched = await this.externalTradeFetcher({
          supplierName: input.supplier_name, supplierNameEn: input.supplier_name_en,
          costGuard: guard, timeoutMs: config.supplierAudit.tradeApiTimeoutMs,
        });
        if (!fetched || !Number.isSafeInteger(fetched.bolCount) || fetched.bolCount! < 0
            || !Number.isFinite(fetched.actualCostUsd) || fetched.actualCostUsd < 0) {
          throw new Error('Invalid trade evidence. No charge.');
        }
        // Injected adapters may already have recorded the debit.
        const delta = Math.max(0, fetched.actualCostUsd - guard.totalSpentUsd);
        guard.assertCanSpend(delta, 'supplier_trade_api');
        guard.recordActual(delta);
        result = fetched;
        auditCache.set(key, fetched);
      }
      count = result.bolCount;
      source = 'external_trade_api';
      matched = !!result.matchedName && [input.supplier_name, input.supplier_name_en].some(
        n => n && normalizeEntityName(n) === normalizeEntityName(result.matchedName!));
      sources.push('External B/L lookup');
    }
    const verified = matched && count !== null && count > 0;
    const positive = count !== null && count > 0;
    return {
      status: blocked ? 'identity_review_pending' : verified ? 'verified_direct_exporter'
        : positive ? 'reported_unverified' : 'inconclusive_proxy_export_likely',
      export_records_source: source,
      direct_us_bol_count: count,
      ...(signals ? { trade_signals: signals } : {}),
      proxy_export_likelihood: blocked ? 'NOT_APPLICABLE' : verified ? 'LOW' : 'MEDIUM',
      r13_anti_false_negative_note: blocked ? 'Resolve identity issues first. External lookup skipped.'
        : signals ? 'Fuzzy company and customs-line counts only. Neither proves shipments by this seller.'
        : verified ? 'External B/L name matched. Verify the shipment document.'
        : positive ? 'Count without independent shipper identity. Request original B/L.'
        : 'Missing B/Ls alone do not disprove manufacturing. Check agency exports.',
      r13_verification_checklist: blocked ? [] : [...this.compiled.raw.r13_proxy_export_verification_checklist],
    };
  }
}

const relatedParties = (input: ChinaSupplierAuditInput): [Party, string | undefined][] => [
  ['beneficiary', input.beneficiary_name], ['exporter', input.exporter_name], ['manufacturer', input.manufacturer_name],
];

function otherPartyNames(input: ChinaSupplierAuditInput): Party[] {
  const seller = [input.supplier_name, input.supplier_name_en ?? ''].map(normalizeEntityName);
  return relatedParties(input).filter(([, name]) => name && !seller.includes(normalizeEntityName(name))).map(([role]) => role);
}

function screenParties(input: ChinaSupplierAuditInput, store: SanctionsStore): ChinaSupplierAuditOutput['sanctions_screening'] {
  const seller = [...new Set([input.supplier_name, input.supplier_name_en].filter((s): s is string => !!s))];
  const hits: SanctionsHit[] = [];
  const exact: Party[] = [], review: Party[] = [];
  const queries: string[] = [];
  let limited = false;
  const check = (party: Party, names: string[], uscc?: string) => {
    queries.push(...names);
    if (!names.some(s => /[a-z]{2}/i.test(normalizeEntityName(s)) && !/\p{Script=Han}/u.test(s))) limited = true;
    const records = store.screen(names, uscc);
    if (records.length) {
      if (records.some(r => r.match_type !== 'FUZZY_TOKEN_OVERLAP')) exact.push(party);
      else review.push(party);
      hits.push(...records.map(h => ({ ...h, party })));
    }
  };
  check('supplier', seller, input.uscc);
  for (const [party, name] of relatedParties(input)) if (name) check(party, [name]);
  const age = Date.now() - Date.parse(store.syncedAt);
  const stale = !Number.isFinite(age) || age > 7 * 86400_000 || age < -86400_000;
  hits.sort((a, b) => b.match_score - a.match_score);
  const strong = hits.filter(h => h.match_type !== 'FUZZY_TOKEN_OVERLAP');
  return {
    status: exact.length ? 'SANCTIONED_MATCH_FOUND' : review.length ? 'POSSIBLE_MATCH_REVIEW'
      : limited ? 'LIMITED_COVERAGE' : 'CLEAR_IN_SNAPSHOT',
    refresh_required: stale,
    exact_parties: exact, review_parties: review,
    uflpa_hit: strong.some(h => h.list === 'DHS_UFLPA'),
    ofac_sdn_hit: strong.some(h => h.list === 'OFAC_SDN'),
    hits, screened_queries: [...new Set(queries)],
    note: exact.length ? 'Exact identifier or name hit. Confirm identity before drawing legal conclusions.'
      : review.length ? 'Token similarity only. Identity unresolved.'
      : stale ? 'Snapshot older than seven days or undated. Refresh before relying on it.'
      : limited ? 'Partial native-name coverage. Supply English names for all parties.'
      : 'No listed organization matched. Parent ownership and individuals not checked.',
  };
}

// Preserve actions, affected roles, list flags and at least the strongest record.
// Remove duplicated input and secondary narrative before cutting evidence.
function compact(out: ChinaSupplierAuditOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(out));
  const screen = out.sanctions_screening;
  const profile = out.entity_profile;
  let size = bytes();
  if (size <= 3072) return size;
  out.meta.compacted = true;
  screen.screened_queries = [];
  profile.industrial_belt_match.note = '';
  for (const hit of screen.hits) {
    hit.matched_name = [...hit.matched_name].slice(0, 65).join('');
    hit.remarks_short = '';
  }
  size = bytes();
  while (size > 3072 && screen.hits.length > 1) {
    screen.hits.pop();
    size = bytes();
  }
  if (size > 3072) {
    profile.matched_signals = [];
    out.export_verification.r13_verification_checklist = [];
    size = bytes();
  }
  if (size > 3072) throw new Error('Unable to encode compact supplier evidence. No charge.');
  return size;
}
