import crypto from 'node:crypto';
import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import { RequestCostGuard, type UpstreamPricingModel } from '../../core/cost-guard.js';
import type { SanctionsStore } from './sanctions-store.js';
import type { ChinaSupplierAuditInput, ChinaSupplierAuditOutput } from './schema.js';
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

const DISCLAIMER =
  'Pre-PO screening combines official public-domain U.S. DHS UFLPA & U.S. Treasury OFAC SDN snapshots, GB 32100-2015 USCC structural verification, and China industrial-cluster heuristics. Never treats absent direct US Bill of Lading records alone as proof of a fake supplier (R13 protocol); verify live GSXT status and physical factory premises before wiring funds.';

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
    costGuard.assertCanSpendModel(DEFAULT_TRADE_API_MODEL, 'supplier_trade_api');

    const res = await fetch(config.supplierAudit.tradeApiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(config.supplierAudit.tradeApiKey ? { authorization: `Bearer ${config.supplierAudit.tradeApiKey}` } : {}),
      },
      body: JSON.stringify({ supplier_name: supplierName, supplier_name_en: supplierNameEn }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { bol_count?: number; cost_usd?: number };
    const actualCost = typeof data.cost_usd === 'number' && Number.isFinite(data.cost_usd) ? data.cost_usd : 0.01;
    costGuard.recordActual(actualCost);
    return {
      bolCount: typeof data.bol_count === 'number' && Number.isFinite(data.bol_count) ? Math.max(0, Math.floor(data.bol_count)) : null,
      sourceName: 'configured_external_trade_api',
      actualCostUsd: actualCost,
    };
  };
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
    this.externalTradeFetcher = deps.externalTradeFetcher ?? createDefaultExternalTradeFetcher(deps.config);
  }

  async audit(input: ChinaSupplierAuditInput): Promise<ChinaSupplierAuditExecutionResult> {
    const startMs = performance.now();
    const { config, sanctionsStore, auditCache } = this.deps;
    const costGuard = new RequestCostGuard(config.supplierAudit.maxUpstreamCostUsd, config.supplierAudit.priceUsd);

    const redFlags: string[] = [];
    const dataSourcesUsed: string[] = [
      `U.S. DHS UFLPA Entity List + U.S. Treasury OFAC SDN Snapshot (${sanctionsStore.version}, ${sanctionsStore.totalEntries} records)`,
    ];

    // 1. Official federal sanctions screening (<5ms in-memory)
    const screenQueries = [input.supplier_name];
    if (input.supplier_name_en && input.supplier_name_en !== input.supplier_name) {
      screenQueries.push(input.supplier_name_en);
    }
    const sanctionsHits = sanctionsStore.screen(screenQueries);
    const uflpaHit = sanctionsHits.some((h) => h.list === 'DHS_UFLPA');
    const ofacHit = sanctionsHits.some((h) => h.list === 'OFAC_SDN');
    const isSanctioned = sanctionsHits.length > 0;

    if (uflpaHit) {
      redFlags.push('CRITICAL: Matched U.S. DHS UFLPA Entity List — rebuttable presumption of forced labor; US CBP will detain/exclude goods.');
    }
    if (ofacHit) {
      redFlags.push('CRITICAL: Matched U.S. Treasury OFAC SDN List — USD payments and US-person transactions are prohibited.');
    }

    // 2. GB 32100-2015 USCC structural & checksum verification
    const usccResult = verifyChinaUscc(
      input.uscc,
      this.compiled.raw.uscc_registration_authorities,
      this.compiled.raw.uscc_entity_types_amr,
    );
    if (usccResult.provided) {
      dataSourcesUsed.push('GB 32100-2015 China USCC Checksum & Authority Registry Rules');
      if (usccResult.checksum_valid === false) {
        redFlags.push('HIGH: Supplied 18-character USCC failed GB 32100-2015 modulo-31 checksum validation.');
      }
    }

    // 3. Factory vs. Trading Company scoring
    const combinedText = [
      input.supplier_name,
      input.supplier_name_en ?? '',
      input.business_scope ?? '',
      input.city_or_address ?? '',
      input.claimed_certifications.join(' '),
    ].join(' ');

    let factoryScore = 0;
    let traderScore = 0;
    const matchedSignals: string[] = [];

    for (const s of this.compiled.factorySignals) {
      if (s.regex.test(combinedText)) {
        factoryScore += s.weight;
        matchedSignals.push(`FACTORY:${s.signal}`);
      }
    }
    for (const s of this.compiled.traderSignals) {
      if (s.regex.test(combinedText)) {
        traderScore += s.weight;
        matchedSignals.push(`TRADER:${s.signal}`);
      }
    }
    factoryScore = Math.min(100, factoryScore);
    traderScore = Math.min(100, traderScore);

    let classification: ChinaSupplierAuditOutput['entity_profile']['classification'] = 'insufficient_signals';
    if (factoryScore === 0 && traderScore === 0) {
      classification = 'insufficient_signals';
    } else if (factoryScore >= 25 && traderScore >= 24) {
      classification = 'hybrid_factory_trader';
    } else if (factoryScore >= traderScore + 10) {
      classification = 'likely_factory';
    } else if (traderScore >= factoryScore + 10) {
      classification = 'likely_trading_company';
    } else {
      classification = 'hybrid_factory_trader';
    }

    if (matchedSignals.includes('TRADER:OFFICE_ADDRESS_NOT_PLANT') && factoryScore >= 20) {
      redFlags.push('MEDIUM: Registered address looks like a commercial office/CBD suite rather than an industrial plant; confirm factory ownership.');
    }

    // 4. Industrial Belt Alignment across 14 China clusters
    const geoText = `${input.city_or_address ?? ''} ${input.supplier_name} ${input.supplier_name_en ?? ''}`;
    const matchedBelt = this.compiled.industrialBelts.find((b) => b.regex.test(geoText)) ?? null;
    const normCat = normalizeCategoryToken(input.product_category);
    let categoryAligned: boolean | null = null;
    let beltNote = 'Provide city_or_address and product_category to evaluate China industrial-cluster alignment.';

    if (matchedBelt) {
      dataSourcesUsed.push('China 14-Cluster Industrial Belt Alignment Rules');
      if (normCat) {
        categoryAligned = matchedBelt.categories.some(
          (c) => c === normCat || normCat.includes(c) || c.includes(normCat),
        );
        beltNote = categoryAligned
          ? `Supplier location (${matchedBelt.province}) aligns with established China manufacturing cluster for "${input.product_category}".`
          : `Supplier location (${matchedBelt.province}) is not a primary cluster for "${input.product_category}" (primary clusters there: ${matchedBelt.categories.slice(0, 5).join(', ')}); verify whether goods are outsourced.`;
        if (!categoryAligned && matchedBelt.province !== 'Hong Kong SAR') {
          redFlags.push(`MEDIUM: Product category "${input.product_category}" is atypical for ${matchedBelt.province} cluster; confirm direct manufacturing vs brokering.`);
        }
      } else {
        beltNote = `Matched ${matchedBelt.province} industrial belt (key categories: ${matchedBelt.categories.slice(0, 5).join(', ')}).`;
      }
    }

    // 5. Export Records Resolution (Zero Fabrication + Optional R44 Cost-Guarded Paid Trade API)
    let exportSource: ChinaSupplierAuditOutput['export_verification']['export_records_source'] =
      'not_connected_zero_fabrication';
    let directBolCount: number | null = null;

    if (input.provided_bol_count !== undefined && input.provided_bol_count !== null) {
      exportSource = 'caller_provided';
      directBolCount = input.provided_bol_count;
      dataSourcesUsed.push('Caller-Provided US Bill of Lading Count');
    } else if (this.externalTradeFetcher && !isSanctioned) {
      const cacheKey = crypto
        .createHash('sha256')
        .update(`${input.supplier_name.toLowerCase()}|${(input.supplier_name_en ?? '').toLowerCase()}`)
        .digest('hex');
      const cached = auditCache.get(cacheKey);
      if (cached) {
        exportSource = 'external_trade_api';
        directBolCount = cached.bolCount;
        dataSourcesUsed.push(`External Trade API (${cached.sourceName}, cached)`);
      } else {
        const fetched = await this.externalTradeFetcher({
          supplierName: input.supplier_name,
          supplierNameEn: input.supplier_name_en,
          costGuard,
          timeoutMs: config.supplierAudit.tradeApiTimeoutMs,
        });
        if (fetched) {
          auditCache.set(cacheKey, fetched);
          exportSource = 'external_trade_api';
          directBolCount = fetched.bolCount;
          dataSourcesUsed.push(`External Trade API (${fetched.sourceName})`);
        }
      }
    }

    // 6. R13 Proxy-Export Anti-False-Negative Protocol
    let exportStatus: ChinaSupplierAuditOutput['export_verification']['status'];
    let proxyLikelihood: ChinaSupplierAuditOutput['export_verification']['proxy_export_likelihood'];
    let r13Note: string;

    if (isSanctioned) {
      exportStatus = 'sanctioned_block';
      proxyLikelihood = 'NOT_APPLICABLE';
      r13Note = 'Sanctions hit overrides export history review; do not transact or attempt proxy-export workarounds (strictly illegal under UFLPA/OFAC).';
    } else if (directBolCount !== null && directBolCount > 0) {
      exportStatus = 'verified_direct_exporter';
      proxyLikelihood = 'LOW';
      r13Note = `${directBolCount} direct US Bill of Lading record(s) confirmed; entity appears to export under its own shipper name.`;
    } else {
      exportStatus = 'inconclusive_proxy_export_likely';
      proxyLikelihood =
        classification === 'likely_factory' || (matchedBelt !== null && matchedBelt.province !== 'Hong Kong SAR')
          ? 'HIGH'
          : 'MEDIUM';
      r13Note =
        directBolCount === 0
          ? 'R13 Anti-False-Negative: 0 direct US Bill of Lading records does NOT prove a fake factory. Many genuine Chinese tier-2 factories lack self-operated I/E rights and ship via licensed export agents (买单出口/代理出口) or Hong Kong billing entities.'
          : 'R13 Anti-False-Negative: No direct US customs manifest feed connected (zero fabricated trade rows). Do not reject solely for missing US BOL data; verify via VAT invoice, GSXT record, and live factory walkthrough.';
      if (input.claimed_direct_us_exports && directBolCount === 0) {
        redFlags.push('MEDIUM: Supplier claimed direct US export history under its own name, yet 0 direct US BOL records were found; ask which export entity name appears on their commercial invoice & B/L.');
      }
    }

    // 7. Overall risk & verdict synthesis
    let riskLevel: ChinaSupplierAuditOutput['risk_level'];
    let verdict: ChinaSupplierAuditOutput['verdict'];

    if (isSanctioned) {
      riskLevel = 'CRITICAL';
      verdict = 'DO_NOT_TRANSACT_SANCTIONED';
    } else if (usccResult.checksum_valid === false) {
      riskLevel = 'HIGH';
      verdict = 'HIGH_RISK_INVESTIGATE';
    } else if (exportStatus === 'verified_direct_exporter' && redFlags.length === 0) {
      riskLevel = 'LOW';
      verdict = 'LOW_RISK_VERIFIED_SIGNALS';
    } else {
      riskLevel = redFlags.length >= 2 ? 'HIGH' : 'MEDIUM';
      verdict = redFlags.length >= 2 ? 'HIGH_RISK_INVESTIGATE' : 'PROCEED_WITH_R13_VERIFICATION';
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));
    const output: ChinaSupplierAuditOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.compiled.raw.version,
        sanctions_snapshot_version: sanctionsStore.version,
        sanctions_records_screened: sanctionsStore.totalEntries,
        latency_ms: latencyMs,
      },
      risk_level: riskLevel,
      verdict,
      sanctions_screening: {
        status: isSanctioned ? 'SANCTIONED_MATCH_FOUND' : 'CLEAR_IN_SNAPSHOT',
        uflpa_hit: uflpaHit,
        ofac_sdn_hit: ofacHit,
        hits: sanctionsHits,
        screened_queries: screenQueries,
        note: isSanctioned
          ? `Matched ${sanctionsHits.length} official U.S. federal sanctions record(s). Halt onboarding immediately.`
          : `No match across ${sanctionsStore.totalEntries} official U.S. DHS UFLPA & OFAC SDN snapshot records. Pass English legal name (supplier_name_en) when auditing Chinese-character names for optimal sanctions recall.`,
      },
      uscc_verification: usccResult,
      entity_profile: {
        classification,
        factory_score: factoryScore,
        trader_score: traderScore,
        matched_signals: matchedSignals,
        industrial_belt_match: {
          matched: matchedBelt !== null,
          cluster_province: matchedBelt?.province ?? null,
          category_aligned: categoryAligned,
          note: beltNote,
        },
      },
      export_verification: {
        status: exportStatus,
        export_records_source: exportSource,
        direct_us_bol_count: directBolCount,
        proxy_export_likelihood: proxyLikelihood,
        r13_anti_false_negative_note: r13Note,
        r13_verification_checklist: isSanctioned ? [] : this.compiled.raw.r13_proxy_export_verification_checklist,
      },
      data_sources_used: dataSourcesUsed,
      red_flags: redFlags,
      disclaimer: DISCLAIMER,
    };

    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    return {
      output,
      upstreamCostUsd: costGuard.totalSpentUsd,
      responseBytes,
    };
  }
}
