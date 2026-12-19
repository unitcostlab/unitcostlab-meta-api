import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, type AppConfig } from '../config.js';
import { webLimiter } from '../kit/workbench.js';
import {
  SanctionsStore,
  type SanctionsSnapshotFile,
} from '../tools/china-supplier-audit/sanctions-store.js';
import {
  ChinaSupplierAuditService,
  type ChinaSupplierRules,
  type ExternalTradeFetcher,
  type ExternalTradeLookupResult,
} from '../tools/china-supplier-audit/service.js';
import type { CbpFeesRules } from '../tools/cn-us-landed-cost/cbp-engine.js';
import type { ClassificationPick, LlmClassifierFn } from '../tools/cn-us-landed-cost/classifier.js';
import type { CpscRecallFetcher, CpscRecallSummary, PgaTriggerRules } from '../tools/cn-us-landed-cost/compliance-engine.js';
import type { Chapter99Rules } from '../tools/cn-us-landed-cost/duty-engine.js';
import { HtsStore } from '../tools/cn-us-landed-cost/hts-store.js';
import { CnUsLandedCostService } from '../tools/cn-us-landed-cost/service.js';
import type { PackagingCliffRules } from '../tools/packaging-fee-cliff/engine.js';
import { PackagingFeeCliffService } from '../tools/packaging-fee-cliff/service.js';
import type { ComplianceEfilingRules, PrecisionRecallFetcher } from '../tools/us-compliance-guard/engine.js';
import type { ListingComplianceRules } from '../tools/us-compliance-guard/listing-linter.js';
import { UsComplianceGuardService } from '../tools/us-compliance-guard/service.js';
import { BoundedTtlCache } from './cache.js';
import { CreditLedger } from './credits.js';

export interface RuntimeMetrics {
  startedAt: string;
  requestsTotal: number;
  success200: number;
  clientErrors4xx: number;
  paymentRequired402: number;
  rateLimited429: number;
  serverErrors5xx: number;
  chargedByChannel: Record<string, number>;
  totalUpstreamCostUsd: number;
}

export interface AppRuntime {
  config: AppConfig;
  htsStore: HtsStore;
  sanctionsStore: SanctionsStore;
  creditLedger: CreditLedger;
  classificationCache: BoundedTtlCache<ClassificationPick>;
  recallCache: BoundedTtlCache<CpscRecallSummary>;
  supplierAuditCache: BoundedTtlCache<ExternalTradeLookupResult>;
  rateLimiter: ReturnType<typeof webLimiter.createBoundedRateLimiter>;
  landedCostService: CnUsLandedCostService;
  packagingCliffService: PackagingFeeCliffService;
  complianceGuardService: UsComplianceGuardService;
  supplierAuditService: ChinaSupplierAuditService;
  metrics: RuntimeMetrics;
  recordMetric(params: {
    status: number;
    channel?: string;
    charged?: boolean;
    upstreamCostUsd?: number;
  }): void;
  close(): void;
}

export interface CreateRuntimeOptions {
  configOverrides?: Partial<AppConfig>;
  classifier?: LlmClassifierFn;
  recallFetcher?: CpscRecallFetcher;
  precisionRecallFetcher?: PrecisionRecallFetcher;
  externalTradeFetcher?: ExternalTradeFetcher;
}

function loadJsonRuleOnce<T>(rulesDir: string, filename: string): T {
  const fullPath = path.join(rulesDir, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

export function createAppRuntime(options: CreateRuntimeOptions = {}): AppRuntime {
  const config = loadConfig(options.configOverrides);

  // Load ALL versioned rule & sanctions snapshot files ONCE at boot (zero sync disk I/O on request path)
  const chapter99Rules = loadJsonRuleOnce<Chapter99Rules>(config.rulesDir, 'us_cn_chapter99_2026.json');
  const cbpRules = loadJsonRuleOnce<CbpFeesRules>(config.rulesDir, 'cbp_fees_fy2027.json');
  const pgaRules = loadJsonRuleOnce<PgaTriggerRules>(config.rulesDir, 'pga_triggers.json');
  const packagingRules = loadJsonRuleOnce<PackagingCliffRules>(config.rulesDir, 'us_fba_carrier_cliffs_2026.json');
  const complianceRules = loadJsonRuleOnce<ComplianceEfilingRules>(config.rulesDir, 'us_compliance_efiling_2026.json');
  const listingComplianceRules = loadJsonRuleOnce<ListingComplianceRules>(
    config.rulesDir,
    'us_listing_compliance_2026.json',
  );
  const supplierRules = loadJsonRuleOnce<ChinaSupplierRules>(config.rulesDir, 'cn_supplier_rules_2026.json');
  const sanctionsSnapshot = loadJsonRuleOnce<SanctionsSnapshotFile>(config.rulesDir, 'us_sanctions_snapshot.json');

  const htsStore = new HtsStore(config.htsDbPath);
  const sanctionsStore = new SanctionsStore(sanctionsSnapshot);
  const creditLedger = new CreditLedger(config.ledgerDbPath);

  const classificationCache = new BoundedTtlCache<ClassificationPick>({
    maxEntries: 10_000,
    defaultTtlMs: 7 * 24 * 60 * 60 * 1000,
  });

  const recallCache = new BoundedTtlCache<CpscRecallSummary>({
    maxEntries: 2_000,
    defaultTtlMs: 24 * 60 * 60 * 1000,
  });

  const supplierAuditCache = new BoundedTtlCache<ExternalTradeLookupResult>({
    maxEntries: 2_000,
    defaultTtlMs: 24 * 60 * 60 * 1000,
  });

  // Real runtime wiring of workbench_kit @website/limiter
  const rateLimiter = webLimiter.createBoundedRateLimiter({
    windowMs: config.rateLimit.windowMs,
    maxHits: config.rateLimit.maxHits,
    maxBuckets: config.rateLimit.maxBuckets,
  });

  const landedCostService = new CnUsLandedCostService({
    config,
    htsStore,
    chapter99Rules,
    cbpRules,
    pgaRules,
    classificationCache,
    recallCache,
    classifier: options.classifier,
    recallFetcher: options.recallFetcher,
  });

  const packagingCliffService = new PackagingFeeCliffService(packagingRules);

  const complianceGuardService = new UsComplianceGuardService({
    config,
    htsStore,
    pgaRules,
    complianceRules,
    listingComplianceRules,
    recallCache,
    recallFetcher: options.precisionRecallFetcher,
  });

  const supplierAuditService = new ChinaSupplierAuditService({
    config,
    sanctionsStore,
    supplierRules,
    auditCache: supplierAuditCache,
    externalTradeFetcher: options.externalTradeFetcher,
  });

  const metrics: RuntimeMetrics = {
    startedAt: new Date().toISOString(),
    requestsTotal: 0,
    success200: 0,
    clientErrors4xx: 0,
    paymentRequired402: 0,
    rateLimited429: 0,
    serverErrors5xx: 0,
    chargedByChannel: {},
    totalUpstreamCostUsd: 0,
  };

  let closed = false;

  return {
    config,
    htsStore,
    sanctionsStore,
    creditLedger,
    classificationCache,
    recallCache,
    supplierAuditCache,
    rateLimiter,
    landedCostService,
    packagingCliffService,
    complianceGuardService,
    supplierAuditService,
    metrics,
    recordMetric({ status, channel, charged, upstreamCostUsd }) {
      metrics.requestsTotal += 1;
      if (status >= 200 && status < 300) metrics.success200 += 1;
      else if (status === 402) metrics.paymentRequired402 += 1;
      else if (status === 429) metrics.rateLimited429 += 1;
      else if (status >= 400 && status < 500) metrics.clientErrors4xx += 1;
      else if (status >= 500) metrics.serverErrors5xx += 1;

      if (charged && channel) {
        metrics.chargedByChannel[channel] = (metrics.chargedByChannel[channel] ?? 0) + 1;
      }
      if (typeof upstreamCostUsd === 'number' && Number.isFinite(upstreamCostUsd) && upstreamCostUsd > 0) {
        metrics.totalUpstreamCostUsd = Math.round((metrics.totalUpstreamCostUsd + upstreamCostUsd) * 1e6) / 1e6;
      }
    },
    close() {
      if (closed) return;
      closed = true;
      classificationCache.clear();
      recallCache.clear();
      supplierAuditCache.clear();
      rateLimiter.clear();
      htsStore.close();
      creditLedger.close();
    },
  };
}
