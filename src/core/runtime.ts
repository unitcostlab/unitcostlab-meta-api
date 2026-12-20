import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, type AppConfig } from '../config.js';
import { webLimiter } from '../kit/workbench.js';
import { AdLandingDriftService, type LandingPageFetcher } from '../tools/internal/landing/service.js';
import { loadEvidence } from './evidence.js';
import { configuredDataReader, type DataReader } from './monid-data.js';
import {
  configuredRecipeRunner,
  recipeSourcePolicy,
  type RecipeCachedPayload,
  type RecipeIngredientRunner,
} from './monid-recipes.js';
import type { safePublicFetch } from './safe-http.js';
import type { CertLabRules } from '../tools/cert-lab-verify/engine.js';
import type {
  OpenFda510kFetcher,
  OpenFdaCacheEntry,
  OpenFdaRegistrationFetcher,
} from '../tools/cert-lab-verify/live-fda.js';
import { CertLabVerifyService } from '../tools/cert-lab-verify/service.js';
import { SanctionsStore } from '../tools/china-supplier-audit/sanctions-store.js';
import {
  ChinaSupplierAuditService,
  type ChinaSupplierRules,
  type ExternalTradeFetcher,
  type ExternalTradeLookupResult,
} from '../tools/china-supplier-audit/service.js';
import type { TradeSignalFetcher } from '../tools/china-supplier-audit/trade-signals.js';
import type { RegistrationFetcher } from '../tools/china-supplier-audit/registration.js';
import { CitationFreshnessService, type CitationPageFetcher } from '../tools/citation-freshness-check/service.js';
import type { RegistryFetcher } from '../tools/citation-freshness-check/doi.js';
import type { CbpFeesRules } from '../tools/cn-us-landed-cost/cbp-engine.js';
import type { ClassificationPick, LlmClassifierFn } from '../tools/cn-us-landed-cost/classifier.js';
import type { CpscRecallFetcher, CpscRecallSummary, PgaTriggerRules } from '../tools/cn-us-landed-cost/compliance-engine.js';
import { compileChapter99Rules, type Chapter99Config, type Chapter99Index } from '../tools/cn-us-landed-cost/duty-engine.js';
import { HtsStore } from '../tools/cn-us-landed-cost/hts-store.js';
import { CnUsLandedCostService } from '../tools/cn-us-landed-cost/service.js';
import type { TradeRemedyRules } from '../tools/cn-us-landed-cost/trade-remedy-engine.js';
import type {
  DnsMailResolver,
  LiveDomainCheckBundle,
  RdapFetcher,
  WebsiteProbeFetcher,
} from '../tools/entity-domain-consistency/engine.js';
import { EntityDomainConsistencyService } from '../tools/entity-domain-consistency/service.js';
import {
  JobBoardVerifyService,
  type AtsBoardFetcher,
  type CachedAtsBoard,
} from '../tools/job-board-verify/service.js';
import {
  LocalHoursHolidayService,
  type HolidayApiFetcher,
} from '../tools/local-hours-holiday-check/service.js';
import { MaxFobReverseCalcService } from '../tools/internal/fob/service.js';
import type {
  OsvBatchFetcher,
  RegistryPackageEvidence,
  RegistryPackageFetcher,
} from '../tools/oss-package-health-audit/engine.js';
import { OssPackageHealthAuditService } from '../tools/oss-package-health-audit/service.js';
import type { PackagingCliffRules } from '../tools/internal/packaging/engine.js';
import { PackagingFeeCliffService } from '../tools/internal/packaging/service.js';
import {
  SaasPricingDiffService,
  type PublicPageFetcher,
} from '../tools/saas-pricing-diff/service.js';
import type { ShopifyCatalogFetcher } from '../tools/shopify-catalog-diff/snapshot.js';
import { ShopifyCatalogDiffService } from '../tools/shopify-catalog-diff/service.js';
import type { ComplianceEfilingRules, PrecisionRecallFetcher } from '../tools/us-compliance-guard/engine.js';
import type { ListingComplianceRules } from '../tools/us-compliance-guard/listing-linter.js';
import { UsComplianceGuardService } from '../tools/us-compliance-guard/service.js';
import { BoundedTtlCache } from './cache.js';
import { CreditLedger } from './credits.js';
import type { SafeFetchResult } from './safe-http.js';
import { createOAuthStores, type OAuthStores } from '../shells/oauth-routes.js';

export interface RuntimeMetrics {
  startedAt: string;
  requestsTotal: number;
  success200: number;
  clientErrors4xx: number;
  paymentRequired402: number;
  rateLimited429: number;
  serverErrors5xx: number;
  chargedByChannel: Record<string, number>;
  mcpByEntry: Record<string, { lists: number; successes: number; charged: number }>;
  requestsByTool: Record<string, { total: number; success200: number; charged: number }>;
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
  fdaCertCache: BoundedTtlCache<OpenFdaCacheEntry>;
  entityDomainCache: BoundedTtlCache<LiveDomainCheckBundle>;
  ossPackageCache: BoundedTtlCache<RegistryPackageEvidence>;
  webSnapshotCache: BoundedTtlCache<SafeFetchResult>;
  atsBoardCache: BoundedTtlCache<CachedAtsBoard>;
  holidayCalendarCache: BoundedTtlCache<Record<string, string>>;
  recipeCache: BoundedTtlCache<RecipeCachedPayload>;
  oauthStores: OAuthStores;
  rateLimiter: ReturnType<typeof webLimiter.createBoundedRateLimiter>;
  landedCostService: CnUsLandedCostService;
  packagingCliffService: PackagingFeeCliffService;
  complianceGuardService: UsComplianceGuardService;
  supplierAuditService: ChinaSupplierAuditService;
  certLabVerifyService: CertLabVerifyService;
  maxFobReverseCalcService: MaxFobReverseCalcService;
  entityDomainConsistencyService: EntityDomainConsistencyService;
  ossPackageHealthAuditService: OssPackageHealthAuditService;
  shopifyCatalogDiffService: ShopifyCatalogDiffService;
  saasPricingDiffService: SaasPricingDiffService;
  jobBoardVerifyService: JobBoardVerifyService;
  adLandingDriftService: AdLandingDriftService;
  citationFreshnessService: CitationFreshnessService;
  citationRegistryFetcher?: RegistryFetcher;
  iosVersionFetcher?: RegistryFetcher;
  dataReader?: DataReader;
  recipeRunner?: RecipeIngredientRunner;
  recipePublicFetcher?: typeof safePublicFetch;
  localHoursHolidayService: LocalHoursHolidayService;
  metrics: RuntimeMetrics;
  recordMetric(params: {
    status: number;
    channel?: string;
    tool?: string;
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
  tradeSignalFetcher?: TradeSignalFetcher;
  registrationFetcher?: RegistrationFetcher;
  fdaRegFetcher?: OpenFdaRegistrationFetcher;
  fda510kFetcher?: OpenFda510kFetcher;
  rdapFetcher?: RdapFetcher;
  dnsResolver?: DnsMailResolver;
  websiteProbeFetcher?: WebsiteProbeFetcher;
  ossRegistryFetcher?: RegistryPackageFetcher;
  osvBatchFetcher?: OsvBatchFetcher;
  shopifyCatalogFetcher?: ShopifyCatalogFetcher;
  saasPricingPageFetcher?: PublicPageFetcher;
  atsBoardFetcher?: AtsBoardFetcher;
  adLandingPageFetcher?: LandingPageFetcher;
  citationPageFetcher?: CitationPageFetcher;
  citationRegistryFetcher?: RegistryFetcher;
  iosVersionFetcher?: RegistryFetcher;
  holidayApiFetcher?: HolidayApiFetcher;
  officialCalendarFetcher?: HolidayApiFetcher;
  dataReader?: DataReader;
  recipeRunner?: RecipeIngredientRunner;
  recipePublicFetcher?: typeof safePublicFetch;
}

function loadJsonRuleOnce<T>(rulesDir: string, filename: string): T {
  const fullPath = path.join(rulesDir, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

export function createAppRuntime(options: CreateRuntimeOptions = {}): AppRuntime {
  const config = loadConfig(options.configOverrides);

  // Load ALL versioned rule & sanctions snapshot files ONCE at boot (zero sync disk I/O on request path)
  const chapter99Rules = compileChapter99Rules(
    loadJsonRuleOnce<Chapter99Config>(config.rulesDir, 'us_cn_chapter99_2026.json'),
    loadJsonRuleOnce<Chapter99Index>(config.rulesDir, 'hts_ch99_rev24.json'),
  );
  const cbpRules = loadJsonRuleOnce<CbpFeesRules>(config.rulesDir, 'cbp_fees_fy2027.json');
  const pgaRules = loadJsonRuleOnce<PgaTriggerRules>(config.rulesDir, 'pga_triggers.json');
  const packagingRules = loadJsonRuleOnce<PackagingCliffRules>(config.rulesDir, 'us_fba_carrier_cliffs_2026.json');
  const complianceRules = loadJsonRuleOnce<ComplianceEfilingRules>(config.rulesDir, 'us_compliance_efiling_2026.json');
  const listingComplianceRules = loadJsonRuleOnce<ListingComplianceRules>(
    config.rulesDir,
    'us_listing_compliance_2026.json',
  );
  const supplierRules = loadJsonRuleOnce<ChinaSupplierRules>(config.rulesDir, 'cn_supplier_rules_2026.json');
  const { sanctions: sanctionsSnapshot, labs: cpscLabs } = loadEvidence(config.rulesDir);
  const tradeRemedyRules = loadJsonRuleOnce<TradeRemedyRules>(config.rulesDir, 'us_trade_remedy_2026.json');
  const certLabRules = loadJsonRuleOnce<CertLabRules>(config.rulesDir, 'us_cert_lab_rules_2026.json');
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

  const fdaCertCache = new BoundedTtlCache<OpenFdaCacheEntry>({
    maxEntries: 2_000,
    defaultTtlMs: 24 * 60 * 60 * 1000,
  });

  const entityDomainCache = new BoundedTtlCache<LiveDomainCheckBundle>({
    maxEntries: 1_000,
    defaultTtlMs: 6 * 60 * 60 * 1000,
  });

  const ossPackageCache = new BoundedTtlCache<RegistryPackageEvidence>({
    maxEntries: 1_500,
    defaultTtlMs: 6 * 60 * 60 * 1000,
  });

  const webSnapshotCache = new BoundedTtlCache<SafeFetchResult>({
    maxEntries: 512,
    defaultTtlMs: 15 * 60 * 1000,
  });

  const atsBoardCache = new BoundedTtlCache<CachedAtsBoard>({
    maxEntries: 256,
    defaultTtlMs: 15 * 60 * 1000,
  });

  const holidayCalendarCache = new BoundedTtlCache<Record<string, string>>({
    maxEntries: 128,
    defaultTtlMs: 24 * 60 * 60 * 1000,
  });

  const recipePolicy = recipeSourcePolicy();
  const recipeCache = new BoundedTtlCache<RecipeCachedPayload>({
    maxEntries: 512,
    defaultTtlMs: recipePolicy.cacheTtlMs,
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
    tradeRemedyRules,
    sanctionsStore,
    classificationCache,
    recallCache,
    classifier: options.classifier,
    recallFetcher: options.recallFetcher,
  });

  const packagingCliffService = new PackagingFeeCliffService(packagingRules);

  const complianceGuardService = new UsComplianceGuardService({
    config,
    htsStore,
    cpscLabs,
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
    tradeSignalFetcher: options.tradeSignalFetcher,
    registrationFetcher: options.registrationFetcher,
  });

  const certLabVerifyService = new CertLabVerifyService({
    config,
    certLabRules,
    cpscLabs,
    sanctionsStore,
    fdaCache: fdaCertCache,
    fdaRegFetcher: options.fdaRegFetcher,
    fda510kFetcher: options.fda510kFetcher,
  });

  const maxFobReverseCalcService = new MaxFobReverseCalcService({
    htsStore,
    chapter99Rules,
    cbpRules,
    packagingCliffService,
  });
  const entityDomainConsistencyService = new EntityDomainConsistencyService({
    sanctionsStore,
    domainCache: entityDomainCache,
    rdapFetcher: options.rdapFetcher,
    dnsResolver: options.dnsResolver,
    websiteProbeFetcher: options.websiteProbeFetcher,
  });
  const ossPackageHealthAuditService = new OssPackageHealthAuditService({
    packageCache: ossPackageCache,
    registryFetcher: options.ossRegistryFetcher,
    osvFetcher: options.osvBatchFetcher,
  });
  const shopifyCatalogDiffService = new ShopifyCatalogDiffService({
    catalogFetcher: options.shopifyCatalogFetcher,
  });
  const saasPricingDiffService = new SaasPricingDiffService({
    pageFetcher: options.saasPricingPageFetcher,
    cache: webSnapshotCache,
  });
  const jobBoardVerifyService = new JobBoardVerifyService({
    fetcher: options.atsBoardFetcher,
    cache: atsBoardCache,
  });
  const adLandingDriftService = new AdLandingDriftService({
    fetcher: options.adLandingPageFetcher,
    cache: webSnapshotCache,
  });
  const citationFreshnessService = new CitationFreshnessService({
    fetcher: options.citationPageFetcher,
    registryFetcher: options.citationRegistryFetcher,
    cache: webSnapshotCache,
  });
  const localHoursHolidayService = new LocalHoursHolidayService({
    fetcher: options.holidayApiFetcher,
    officialCalendarFetcher: options.officialCalendarFetcher,
    holidayCache: holidayCalendarCache,
  });
  const oauthStores = createOAuthStores();

  const metrics: RuntimeMetrics = {
    startedAt: new Date().toISOString(),
    requestsTotal: 0,
    success200: 0,
    clientErrors4xx: 0,
    paymentRequired402: 0,
    rateLimited429: 0,
    serverErrors5xx: 0,
    chargedByChannel: {},
    mcpByEntry: {},
    requestsByTool: {},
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
    fdaCertCache,
    entityDomainCache,
    ossPackageCache,
    webSnapshotCache,
    atsBoardCache,
    holidayCalendarCache,
    recipeCache,
    oauthStores,
    rateLimiter,
    landedCostService,
    packagingCliffService,
    complianceGuardService,
    supplierAuditService,
    certLabVerifyService,
    maxFobReverseCalcService,
    entityDomainConsistencyService,
    ossPackageHealthAuditService,
    shopifyCatalogDiffService,
    saasPricingDiffService,
    jobBoardVerifyService,
    adLandingDriftService,
    citationFreshnessService,
    citationRegistryFetcher: options.citationRegistryFetcher,
    iosVersionFetcher: options.iosVersionFetcher,
    dataReader: options.dataReader ?? configuredDataReader(),
    recipeRunner: options.recipeRunner ?? configuredRecipeRunner(recipeCache),
    recipePublicFetcher: options.recipePublicFetcher,
    localHoursHolidayService,
    metrics,
    recordMetric({ status, channel, tool, charged, upstreamCostUsd }) {
      metrics.requestsTotal += 1;
      if (status >= 200 && status < 300) metrics.success200 += 1;
      else if (status === 402) metrics.paymentRequired402 += 1;
      else if (status === 429) metrics.rateLimited429 += 1;
      else if (status >= 400 && status < 500) metrics.clientErrors4xx += 1;
      else if (status >= 500) metrics.serverErrors5xx += 1;

      if (charged && channel) {
        metrics.chargedByChannel[channel] = (metrics.chargedByChannel[channel] ?? 0) + 1;
      }
      if (tool && (Object.hasOwn(metrics.requestsByTool, tool) || Object.keys(metrics.requestsByTool).length < 192)) {
        const bucket = metrics.requestsByTool[tool] ?? { total: 0, success200: 0, charged: 0 };
        bucket.total += 1;
        if (status >= 200 && status < 300) bucket.success200 += 1;
        if (charged) bucket.charged += 1;
        metrics.requestsByTool[tool] = bucket;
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
      fdaCertCache.clear();
      entityDomainCache.clear();
      ossPackageCache.clear();
      webSnapshotCache.clear();
      atsBoardCache.clear();
      holidayCalendarCache.clear();
      recipeCache.clear();
      oauthStores.clear();
      rateLimiter.clear();
      htsStore.close();
      creditLedger.close();
    },
  };
}
