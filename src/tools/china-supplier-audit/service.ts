import crypto from 'node:crypto';
import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import { RequestCostGuard, type UpstreamPricingModel } from '../../core/cost-guard.js';
import { readBoundedText } from '../../core/safe-http.js';
import { checkPaymentDocuments, type PaymentParties } from './payment-documents.js';
import { normalizeEntityName, type SanctionsStore } from './sanctions-store.js';
import { configuredTradeSignals, UnconfirmedCompanyPage, type TradeSignalFetcher } from './trade-signals.js';
import { RegistrationLookup, type RegistrationCheck, type RegistrationFetcher } from './registration.js';
import { loadControls, TradeControlIndex, type PartyEvidence } from './trade-controls.js';
import { SUPPLIER_AUDIT_SEO_METADATA, type ChinaSupplierAuditInput, type ChinaSupplierAuditOutput, type OwnerRole, type Party, type SanctionsHit, type TradeSignals } from './schema.js';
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
  registrationFetcher?: RegistrationFetcher;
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
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error('Trade lookup failed');
    }
    const receipt = await readBoundedText(res, 64 * 1024);
    if (receipt.truncated || receipt.text.includes('\ufffd')) throw new Error('Invalid trade receipt. No charge.');
    const data = JSON.parse(receipt.text) as { bol_count?: number; cost_usd?: number; matched_name?: string };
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
  private readonly pendingSignals = new Map<string, Promise<TradeSignals>>();
  private readonly registration: RegistrationLookup;
  readonly controls: TradeControlIndex;

  constructor(deps: ChinaSupplierAuditServiceDeps) {
    this.deps = deps;
    this.registration = new RegistrationLookup(deps.registrationFetcher);
    this.controls = new TradeControlIndex(loadControls(deps.config.rulesDir));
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
    // 24 credits at the lowest current pack price ($199 / 25,200 credits).
    const packCeiling = Math.floor(24 * 199 / 25200 * 0.25 * 1e6) / 1e6;
    const costGuard = new RequestCostGuard(Math.min(packCeiling, SUPPLIER_AUDIT_SEO_METADATA.upstreamCostCapUsd,
      config.supplierAudit.maxUpstreamCostUsd), config.supplierAudit.priceUsd);

    const redFlags: string[] = [];
    const sources = ['DHS UFLPA', 'OFAC SDN organizations', 'Trade.gov EL/MEU/UVL/DPL/CMIC'];
    const packet = checkPaymentDocuments(input);
    const documents = packet?.result;
    const parties = purchaseParties(input, packet?.parties);
    const seller = parties[0]!;
    const uscc = verifyChinaUscc(seller.uscc, this.compiled.raw.uscc_registration_authorities, this.compiled.raw.uscc_entity_types_amr);
    if (uscc.provided) sources.push('GB 32100');
    if (documents) sources.push('Caller payment excerpts');
    let screen = screenParties(parties, sanctionsStore);
    let registration: RegistrationCheck | undefined;
    if (input.verify_registration && input.uscc) {
      if (screen.exact_parties.length) registration = { status: 'SKIPPED_STOP' };
      else {
        const check = await this.registration.check(input.uscc, seller.names);
        registration = check.result;
        sources.push('GLEIF LEI');
        // Screen both the submitted party and the subject of the submitted ID.
        // Never replace an asserted name or treat a translation as proof of ownership.
        seller.names = [...new Set([...seller.names, ...check.names])];
        screen = screenParties(parties, sanctionsStore);
      }
    }
    const registrationIssue = registration && registration.status !== 'MATCHED' && registration.status !== 'SKIPPED_STOP';
    const ownership = screenOwners(input.owners, sanctionsStore);
    const ownerIssue = !!ownership && ownership.status !== 'NO_DIRECT_HIT';
    const owners: PartyEvidence[] = (input.owners ?? []).map((o, i) => ({ role: `owner_${i + 1}`, names: [o.name], uscc: o.uscc }));
    const controls = this.controls.screen([...parties, ...owners], input.city_or_address);
    const controlHit = controls.status === 'REVIEW';
    const stop = screen.exact_parties.length > 0;
    const listConflicts = [...new Set(screen.hits.flatMap(h => h.different_listed_uscc && h.party ? [h.party] : []))];
    const possible = screen.review_parties.length > 0;
    const verifiedNames = registration?.status === 'MATCHED' ? seller.names : [input.supplier_name, input.supplier_name_en ?? ''];
    const different = parties.slice(1).filter(p => p.names.length && !verifiedNames.some(n =>
      normalizeEntityName(n) === normalizeEntityName(p.names[0]!))).map(p => p.role);
    const conflicts = conflictingIds(parties, different);
    const agentLinked = documents?.status === 'ALIGNED_FOR_CALLBACK' && documents.mode === 'AGENT';
    const unresolved = different.filter(role => role !== 'beneficiary' || !agentLinked);
    const payeeConflict = unresolved.includes('beneficiary');
    const documentaryHold = documents?.status === 'HOLD';
    if (documents) screen.screened_queries = []; // Never echo submitted bank or contract text.
    const invalid = uscc.checksum_valid === false;
    const limited = screen.status === 'LIMITED_COVERAGE' || screen.refresh_required || controls.refresh_required
      || controls.status === 'LIMITED_COVERAGE';

    if (screen.uflpa_hit) redFlags.push('DHS entity match. Hold import and trace the supply chain.');
    if (screen.ofac_sdn_hit) redFlags.push('OFAC name or USCC match. Freeze onboarding for identity review.');
    if (possible) redFlags.push('Possible match only. Compare identifiers, jurisdiction and address.');
    if (invalid) redFlags.push('Invalid USCC. Reconcile license with registry.');
    if (conflicts.length) redFlags.push('Role ID invalid or inconsistent with the stated legal names.');
    if (registrationIssue) redFlags.push('LEI evidence does not confirm every stated seller name. Check GSXT.');
    if (ownership?.status === 'POTENTIAL_50_PERCENT') redFlags.push('Possible aggregate OFAC 50% exposure. Confirm ownership and blocked status.');
    else if (ownerIssue) redFlags.push('Resolve corporate owners and indirect interests before payment.');
    if (controls.hits.some(h => h.list !== 'CMIC')) redFlags.push('BIS match. Check identity, EAR scope, end user and license conditions.');
    if (controls.hits.some(h => h.list === 'CMIC')) redFlags.push('Non-SDN CMIC securities restriction. Review transaction scope separately.');
    if (controls.refresh_required) redFlags.push('Refresh Trade.gov lists before relying on results.');
    if (payeeConflict) redFlags.push('Different payee. Confirm authority by independent callback.');
    if (documentaryHold) redFlags.push('Resolve mismatched or missing payment documents.');
    if (different.includes('exporter') && input.claimed_direct_us_exports) redFlags.push('Different shipper conflicts with direct export claim.');

    const profile = this.profile(input);
    if (profile.industrial_belt_match.matched) sources.push('CN industrial belts');
    if (profile.matched_signals.includes('TRADER:OFFICE_ADDRESS_NOT_PLANT') && profile.factory_score >= 20) {
      redFlags.push('Office address. Verify a separate production site.');
    }
    if (profile.industrial_belt_match.category_aligned === false && profile.industrial_belt_match.cluster_province !== 'Hong Kong SAR') {
      redFlags.push('Atypical cluster. Ask about outsourcing.');
    }

    // Use the payment decision before either trade lookup, even for a cache hit.
    // Limited coverage or a different factory need not imply fraud.
    const blocked = stop || possible || invalid || payeeConflict || documentaryHold || !!conflicts.length || !!registrationIssue || ownerIssue || controlHit;
    const exportConflict = 'Direct exports claimed. Request the named shipper and B/L.';
    const checkClaim = !stop && input.claimed_direct_us_exports;
    if (checkClaim && input.provided_bol_count === 0) redFlags.push(exportConflict);
    const hold = () => blocked || limited || unresolved.length > 0 || redFlags.length >= 2;
    const trade = await this.resolveTrade(input, costGuard, sources, blocked, hold());
    if (stop) trade.status = 'sanctioned_block';
    const count = trade.direct_us_bol_count;
    if (checkClaim && input.provided_bol_count == null && count === 0) redFlags.push(exportConflict);
    if (trade.status === 'inconclusive_proxy_export_likely') {
      trade.proxy_export_likelihood = different.includes('exporter') || profile.classification === 'likely_factory' ? 'HIGH' : 'MEDIUM';
    }
    const highRisk = blocked || redFlags.length >= 2;
    const lowRisk = !highRisk && !limited && !different.length && !redFlags.length && uscc.checksum_valid === true
      && trade.status === 'verified_direct_exporter' && Boolean(input.beneficiary_name);
    let next = 'Verify registry, ownership, payee and the original B/L before deposit.';
    const signal = trade.trade_signals;
    if (signal) next = !signal.us_import_lines
      ? 'No lines found for this name and year. Check the actual shipper and any agency agreement.'
      : !signal.name_match_in_sample
        ? 'No exact name in the sample. Verify the legal shipper and agency mandate against the original B/L.'
        : 'Name and customs lines are leads only. Match the shipper and shipment on the original B/L.';
    if (redFlags.length >= 2) next = 'Resolve the red flags and verify the plant and shipper independently before payment.';
    if (documents?.status === 'ALIGNED_FOR_CALLBACK') {
      next = 'Reconcile posted and pending wires. Call the known seller and bank independently to confirm signatures, account and deposit.';
    }
    if (unresolved.length) next = 'Obtain a signed agency agreement linking seller, exporter, factory and payee to this invoice.';
    if (limited) next = 'Recheck current lists with English legal names and ownership records.';
    if (controlHit) next = controls.review?.some(s => !s.endsWith(':CMIC'))
      ? 'Review BIS entries, item jurisdiction, destination, end use and any license or statement required.'
      : 'Review the non-SDN securities restriction separately from the goods purchase.';
    if (registrationIssue) next = 'Obtain a current GSXT extract and reconcile both legal names and USCC. LEI coverage is partial.';
    if (ownerIssue) next = 'Confirm each owner, aggregate direct and indirect blocked interests, and review with sanctions counsel.';
    if (payeeConflict) next = 'Hold wire. Confirm payee via a known phone number and obtain a signed collection mandate.';
    if (documentaryHold) next = documents.gaps.includes('invoice.deposit_already_paid')
      ? 'Do not pay again. Reconcile the receipt with the bank and invoice.'
      : documents.gaps.some(gap => gap.startsWith('payables.') || gap === 'invoice.paid_amount_required')
      ? 'Hold wire. Reconcile all posted and pending transfers by invoice revision, payee and bank before redrafting.'
      : documents.gaps.includes('mandate.limit_below_deposit')
      ? 'Hold wire. Obtain authority covering the exact deposit for this invoice. Do not split the payment.'
      : documents.gaps.includes('wire.deposit.conflict') ? 'Correct the draft to the invoice deposit and verify the beneficiary independently.'
      : 'Hold wire. Reconcile the listed fields against originals and rerun before callback.';
    if (conflicts.length) next = 'Hold wire. Compare licenses, contract and payee IDs via an independent callback.';
    if (invalid) next = 'Request a fresh license and validate the USCC in GSXT before payment.';
    if (possible) next = 'Disambiguate list candidates using registered address and government identifiers.';
    if (stop) next = 'Stop onboarding. Resolve listed parties and IDs with a sanctions specialist.';
    if (listConflicts.length) next = 'Stop. Listed name has a different USCC. Reconcile both original registry IDs with sanctions counsel.';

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
      trade_controls: controls,
      ...(registration ? { registration_check: registration } : {}),
      ...(ownership ? { ownership_review: ownership } : {}),
      payment_review: {
        action: stop ? 'STOP' : hold() ? 'HOLD' : 'VERIFY_BEFORE_PAYMENT',
        ...(listConflicts.length && { list_id_conflicts: listConflicts }),
        ...(documents && { documents }),
        different_names: different, ...(conflicts.length ? { conflicting_ids: conflicts } : {}), next_step: next,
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

  private async lookupSignals(seller: string): Promise<TradeSignals> {
    if (!this.tradeSignalFetcher) throw new Error('Trade signals not configured. Retry with include_trade_signals=false.');
    const year = new Date().getUTCFullYear() - 1;
    const key = tradeKey(['tendata', seller, year]);
    const cached = this.deps.auditCache.get(key)?.tradeSignals;
    if (cached) return cached;
    let pending = this.pendingSignals.get(key);
    if (!pending) {
      if (this.pendingSignals.size >= 16) throw new Error('Trade signals busy. No charge.');
      const fetchSignals = this.tradeSignalFetcher;
      pending = Promise.resolve().then(() => fetchSignals(seller, year)).then(signals => {
        this.deps.auditCache.set(key, { bolCount: null, sourceName: 'Tendata', actualCostUsd: 0, tradeSignals: signals });
        return signals;
      }).finally(() => this.pendingSignals.delete(key));
      this.pendingSignals.set(key, pending);
    }
    try { return await pending; }
    catch (err) {
      if (err instanceof UnconfirmedCompanyPage) throw new UnconfirmedCompanyPage();
      throw new Error('Trade signals temporarily unavailable. No charge.');
    }
  }

  private async resolveTrade(
    input: ChinaSupplierAuditInput, guard: RequestCostGuard, sources: string[], blocked: boolean, skipLookup: boolean,
  ): Promise<ChinaSupplierAuditOutput['export_verification']> {
    const { config, auditCache } = this.deps;
    const seller = input.supplier_name_en ?? input.supplier_name;
    let count = input.provided_bol_count ?? null;
    let matched = false;
    let source: ChinaSupplierAuditOutput['export_verification']['export_records_source'] =
      count === null ? 'not_connected_zero_fabrication' : 'caller_provided';
    let signals: TradeSignals | undefined;
    if (count !== null) sources.push('Caller B/L count');
    if (!skipLookup && input.include_trade_signals) {
      signals = { ...await this.lookupSignals(seller) };
      sources.push('Monid/Tendata CHN to USA');
    } else if (!skipLookup && count === null && this.externalTradeFetcher) {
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
    const pending = blocked || (skipLookup && !positive);
    return {
      status: pending ? 'identity_review_pending' : verified ? 'verified_direct_exporter'
        : positive ? 'reported_unverified' : 'inconclusive_proxy_export_likely',
      export_records_source: source,
      direct_us_bol_count: count,
      ...(signals ? { trade_signals: signals } : {}),
      proxy_export_likelihood: pending ? 'NOT_APPLICABLE' : verified ? 'LOW' : 'MEDIUM',
      r13_anti_false_negative_note: skipLookup ? 'Payment on hold. External trade lookup skipped. Caller counts are unverified.'
        : signals ? 'Fuzzy company and customs-line counts only. Neither proves shipments by this seller.'
        : verified ? 'External B/L name matched. Verify the shipment document.'
        : positive ? 'Count without independent shipper identity. Request original B/L.'
        : 'Missing B/Ls alone do not disprove manufacturing. Check agency exports.',
      r13_verification_checklist: pending ? [] : [...this.compiled.raw.r13_proxy_export_verification_checklist],
    };
  }
}

type PurchaseParty = PartyEvidence & { role: Party };

function purchaseParties(input: ChinaSupplierAuditInput, documents?: Map<Party, PaymentParties>): PurchaseParty[] {
  const names = [...new Set([input.supplier_name, input.supplier_name_en].filter((s): s is string => !!s))];
  const parties: PurchaseParty[] = [{ role: 'supplier', names, uscc: input.uscc }];
  for (const role of ['beneficiary', 'exporter', 'manufacturer'] as const) {
    const name = input[`${role}_name`];
    if (name) parties.push({ role, names: [name], uscc: input[`${role}_uscc`] });
  }
  for (const [role, data] of documents ?? []) {
    let item = parties.find(p => p.role === role);
    if (!item) {
      item = { role, names: [] };
      parties.push(item);
    }
    item.names = [...new Set([...item.names, ...data.names])];
    const codes = [...data.codes];
    item.uscc ??= codes[0];
    item.otherCodes = codes.filter(id => id !== item.uscc);
  }
  return parties;
}

// Reconcile each pair, even when the seller has not supplied a code. Never
// silently treat an ID as authoritative if a different ID appears on the wire.
function conflictingIds(parties: PurchaseParty[], different: Party[]) {
  const conflicts = new Set<Party>();
  const [seller, ...others] = parties;
  if (seller?.otherCodes?.length) conflicts.add('supplier');
  for (const [i, party] of others.entries()) {
    if (!party.uscc) continue;
    if (party.otherCodes?.length || !verifyChinaUscc(party.uscc, {}, {}).checksum_valid ||
        (seller?.uscc && (party.uscc === seller.uscc) === different.includes(party.role))) conflicts.add(party.role);
    for (const earlier of others.slice(0, i)) {
      if (!earlier.uscc) continue;
      const sameName = earlier.names.some(a => party.names.some(b => normalizeEntityName(a) === normalizeEntityName(b)));
      if (sameName !== (earlier.uscc === party.uscc)) {
        conflicts.add(earlier.role);
        conflicts.add(party.role);
      }
    }
  }
  return parties.filter(p => conflicts.has(p.role)).map(p => p.role);
}

// OFAC FAQ 398/401. Only exact SDN organization candidates count. Names alone
// cannot establish identity. With ambiguous aliases do not publish a false sum.
function screenOwners(owners: ChinaSupplierAuditInput['owners'], store: SanctionsStore): ChinaSupplierAuditOutput['ownership_review'] {
  if (!owners) return;
  const candidates: NonNullable<ChinaSupplierAuditOutput['ownership_review']>['candidates'] = [];
  let disclosed = 0, potential = 0, ambiguous = false, limited = false;
  const seen = new Set<string>();
  owners.forEach((owner, i) => {
    const party: OwnerRole = ('owner_' + (i + 1)) as OwnerRole;
    const share = Math.round(owner.share_pct * 100);
    disclosed += share;
    const records = store.screen([owner.name], owner.uscc);
    const exact = records.filter(h => h.list === 'OFAC_SDN' && h.match_type !== 'FUZZY_TOKEN_OVERLAP');
    if (!/[a-z]{2}/i.test(owner.name) || /\p{Script=Han}/u.test(owner.name)) limited = true;
    const first = exact[0] ?? records[0];
    if (first) candidates.push({ party, id: first.id, basis: first.match_type });
    if (!exact.length) return;
    if (exact.length > 1 || exact[0]!.different_listed_uscc || seen.has(exact[0]!.id)) ambiguous = true;
    seen.add(exact[0]!.id);
    potential += share;
  });
  return {
    status: !ambiguous && potential >= 5000 ? 'POTENTIAL_50_PERCENT'
      : candidates.length ? 'REVIEW' : limited || disclosed < 10_000 ? 'LIMITED_COVERAGE' : 'NO_DIRECT_HIT',
    disclosed_pct: disclosed / 100, potential_sdn_pct: ambiguous ? null : potential / 100, candidates,
    scope: 'Direct companies only. Verify identities, individuals and indirect interests.',
  };
}

function screenParties(parties: PurchaseParty[], store: SanctionsStore): ChinaSupplierAuditOutput['sanctions_screening'] {
  const hits: SanctionsHit[] = [];
  const exact: Party[] = [], review: Party[] = [];
  const queries: string[] = [];
  let limited = false;
  const check = (party: Party, names: string[], uscc?: string, otherCodes?: string[]) => {
    queries.push(...names);
    if (!names.some(s => /[a-z]{2}/i.test(normalizeEntityName(s)) && !/\p{Script=Han}/u.test(s))) limited = true;
    const records = store.screen(names, uscc, otherCodes);
    if (records.length) {
      if (records.some(r => r.match_type !== 'FUZZY_TOKEN_OVERLAP')) exact.push(party);
      else review.push(party);
      hits.push(...records.map(h => ({ ...h, party })));
    }
  };
  for (const { role, names, uscc, otherCodes } of parties) check(role, names, uscc, otherCodes);
  const age = Date.now() - Date.parse(store.syncedAt);
  const stale = !store.complete || !Number.isFinite(age) || age > 7 * 86400_000 || age < -60_000;
  hits.sort((a, b) => b.match_score - a.match_score);
  const strong = hits.filter(h => h.match_type !== 'FUZZY_TOKEN_OVERLAP');
  return {
    status: exact.length ? 'SANCTIONED_MATCH_FOUND' : review.length ? 'POSSIBLE_MATCH_REVIEW'
      : limited || stale ? 'LIMITED_COVERAGE' : 'CLEAR_IN_SNAPSHOT',
    refresh_required: stale,
    exact_parties: exact, review_parties: review,
    uflpa_hit: strong.some(h => h.list === 'DHS_UFLPA'),
    ofac_sdn_hit: strong.some(h => h.list === 'OFAC_SDN'),
    hits, screened_queries: [...new Set(queries)],
    note: exact.length ? 'Exact identifier or name hit. Confirm identity before drawing legal conclusions.'
      : review.length ? 'Token similarity only. Identity unresolved.'
      : stale ? 'Snapshot stale or incomplete. Refresh both lists.'
      : limited ? 'Partial native-name coverage. Supply English names for all parties.'
      : 'No direct party match. Indirect ownership and individuals not checked.',
  };
}

// Preserve actions, affected roles, list flags and at least the strongest record.
// Remove duplicated input and secondary narrative before cutting evidence.
function compact(out: ChinaSupplierAuditOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(out));
  const screen = out.sanctions_screening, controls = out.trade_controls;
  const owners = out.ownership_review, trade = out.export_verification;
  let size = bytes();
  if (size <= 3072) return size;
  out.meta.compacted = true;
  screen.screened_queries = [];
  out.entity_profile.industrial_belt_match.note = '';
  for (const hit of screen.hits) {
    hit.matched_name = [...hit.matched_name].slice(0, 65).join('');
    hit.remarks_short = '';
  }
  for (const hit of controls.hits) delete hit.name;
  size = bytes();
  if (size > 3072) {
    // Summarize each affected role before trimming duplicated citations.
    if (screen.hits.length > 1) {
      const first = new Map<string, string>();
      for (const h of screen.hits) {
        const role = h.party + ':' + h.list;
        if (!first.has(role)) first.set(role, h.party + ':' + h.id);
      }
      screen.matched_refs = [...first.values()];
      screen.hits.length = 1;
    }
    if (controls.hits.length > 1) controls.hits.length = 1;
    trade.r13_verification_checklist = trade.r13_verification_checklist.slice(0, 3);
    screen.note = screen.exact_parties.length ? 'Confirm listed identities.' : 'Confirm all names and ownership.';
    out.uscc_verification.note = 'Structural check only.';
    out.disclaimer = 'Screening only. Verify independently.';
    size = bytes();
  }
  if (size > 3072) {
    out.entity_profile.matched_signals = [];
    trade.r13_verification_checklist = [];
    trade.r13_anti_false_negative_note = trade.status === 'identity_review_pending' || trade.status === 'sanctioned_block'
      ? 'Resolve parties first.' : 'Check original B/L.';
    if (owners) {
      owners.scope = 'Direct companies only.';
      if (owners.candidates.length > 1) {
        owners.candidate_refs = owners.candidates.map(h => h.party.slice(6) + ':' + h.id + ':' + h.basis.replace('EXACT_', ''));
        owners.candidates = [];
      }
    }
    out.red_flags = out.red_flags.slice(0, 2);
    size = bytes();
  }
  if (size > 3072) {
    if (out.registration_check) delete out.registration_check.legal_name;
    if (screen.hits[0]) screen.hits[0].matched_name = [...screen.hits[0].matched_name].slice(0, 24).join('');
    out.data_sources_used = ['DHS/OFAC/CSL', ...(out.registration_check?.as_of ? ['GLEIF'] : [])];
    if (owners?.candidate_refs) owners.candidate_refs = owners.candidate_refs.map(x => x.split(':', 2).join(':'));
    out.red_flags = [out.payment_review.action === 'STOP' ? 'Resolve listed parties first.' : 'Review flags before payment.'];
    size = bytes();
  }
  if (size > 3072) {
    out.uscc_verification.entity_type = null;
    out.uscc_verification.registration_authority = null;
    if (screen.hits[0]) {
      screen.hits[0].matched_name = '';
      screen.hits[0].program = screen.hits[0].program.slice(0, 24);
    }
    screen.note = '';
    trade.r13_anti_false_negative_note = '';
    size = bytes();
  }
  if (size > 3072) throw new Error('Unable to encode compact supplier evidence. No charge.');
  return size;
}
