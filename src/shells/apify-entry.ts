import {
  AdLandingDriftDecisionSchema,
  CitationFreshnessDecisionSchema,
  CrossPlatformTopicEchoDecisionSchema,
  EntityDomainDecisionSchema,
  JobBoardVerifyDecisionSchema,
  LocalHoursHolidayDecisionSchema,
  MaxFobDecisionSchema,
  OssPackageDecisionSchema,
  SaasPricingDiffDecisionSchema,
  SerpIntentOverlapDecisionSchema,
  ShopifyDecisionSchema,
  UnitPriceNormalizeDecisionSchema,
} from '../core/decision-schemas.js';
import { serve } from '@hono/node-server';
import type { z } from 'zod';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../core/credits.js';
import { logEvent } from '../core/logger.js';
import { createAppRuntime, type AppRuntime } from '../core/runtime.js';
import { products } from '../products/registry.js';
import {
  AD_LANDING_DRIFT_SEO_METADATA,
  AdLandingDriftInputSchema,
} from '../tools/ad-landing-drift/schema.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
  SdkPrivacyDecisionSchema,
  AppSdkPrivacyDiffInputSchema,
} from '../tools/app-sdk-privacy-diff/schema.js';
import {
  CERT_LAB_VERIFY_SEO_METADATA,
  CertLabVerifyInputSchema,
} from '../tools/cert-lab-verify/schema.js';
import {
  ChinaSupplierAuditInputSchema,
  SUPPLIER_AUDIT_SEO_METADATA,
} from '../tools/china-supplier-audit/schema.js';
import {
  CITATION_FRESHNESS_SEO_METADATA,
  CitationFreshnessInputSchema,
} from '../tools/citation-freshness-check/schema.js';
import {
  CnUsLandedCostInputSchema,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import type { LandedFormDefaults } from '../tools/cn-us-landed-cost/service.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import {
  CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA,
  CrossPlatformTopicEchoInputSchema,
} from '../tools/cross-platform-topic-echo/schema.js';
import {
  ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA,
  EntityDomainConsistencyInputSchema,
} from '../tools/entity-domain-consistency/schema.js';
import {
  JOB_BOARD_VERIFY_SEO_METADATA,
  JobBoardVerifyInputSchema,
} from '../tools/job-board-verify/schema.js';
import {
  LOCAL_HOURS_HOLIDAY_SEO_METADATA,
  LocalHoursHolidayInputSchema,
} from '../tools/local-hours-holiday-check/schema.js';
import {
  MAX_FOB_REVERSE_SEO_METADATA,
  MaxFobReverseCalcInputSchema,
} from '../tools/max-fob-reverse-calc/schema.js';
import {
  OSS_PACKAGE_HEALTH_SEO_METADATA,
  OssPackageHealthInputSchema,
} from '../tools/oss-package-health-audit/schema.js';
import {
  PACKAGING_CLIFF_SEO_METADATA,
  PackagingFeeCliffInputSchema,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  PROMO_PRICE_SEO_METADATA,
  PromoPriceDecisionSchema,
  PromoPriceComplianceInputSchema,
} from '../tools/promo-price-compliance/schema.js';
import {
  SAAS_PRICING_DIFF_SEO_METADATA,
  SaasPricingDiffInputSchema,
} from '../tools/saas-pricing-diff/schema.js';
import {
  SERP_INTENT_OVERLAP_SEO_METADATA,
  SerpIntentOverlapInputSchema,
} from '../tools/serp-intent-overlap/schema.js';
import {
  SHOPIFY_CATALOG_DIFF_SEO_METADATA,
  ShopifyCatalogDiffInputSchema,
} from '../tools/shopify-catalog-diff/schema.js';
import {
  UNIT_PRICE_NORMALIZE_SEO_METADATA,
  UnitPriceNormalizeInputSchema,
} from '../tools/unit-price-normalize/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
} from '../tools/us-compliance-guard/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  JobPostingDecisionSchema,
  UsJobPostingComplianceInputSchema,
} from '../tools/us-job-posting-compliance/schema.js';
import { createHttpApp } from './http-server.js';
import { parseEnabledToolsEnv, prepareToolOutput, type McpToolExecutionSummary } from './mcp-server.js';

export interface ApifyChargePayload {
  eventName: string;
  count?: number;
  // Idempotency-Key for this one event. The platform request ID can cover
  // multiple charges (for example, several calls in one MCP batch).
  requestId: string;
  actorRequestId?: string;
  result: {
    output: unknown;
    upstreamCostUsd: number;
    responseBytes: number;
  };
}

type ChargeEvent = (payload: ApifyChargePayload) => Promise<void>;
interface ApifyReservation {
  charge: ChargeEvent;
  release: () => void;
}
export type ApifyPpeCharger = ChargeEvent & {
  reserve?: (count: number) => Promise<ApifyReservation>;
};

export interface StudioToolRunResult {
  tool: string;
  route: string;
  creditsPerCall: number;
  priceUsd: number;
  verdict: string;
  latencyMs: number;
  output: unknown;
  upstreamCostUsd: number;
  responseBytes: number;
}

export interface ApifyDatasetItem {
  tool: string;
  route: string;
  verdict: string;
  credits_charged: number;
  price_usd: number;
  latency_ms: number;
  output: unknown;
}

export interface RunApifyStandardTaskOptions {
  runtime?: AppRuntime;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  enabledTools?: ReadonlySet<string>;
}

export class ApifyInputError extends Error {
  readonly code: 'INVALID_INPUT' | 'UNKNOWN_TOOL' | 'TOOL_DISABLED' | 'VALIDATION_ERROR';
  readonly issues?: Array<{ path: string; message: string }>;

  constructor(
    code: 'INVALID_INPUT' | 'UNKNOWN_TOOL' | 'TOOL_DISABLED' | 'VALIDATION_ERROR',
    message: string,
    issues?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApifyInputError';
    this.code = code;
    this.issues = issues;
  }
}

interface StudioToolRunnerEntry<TInput = unknown> {
  mcpName: string;
  routePath: string;
  creditsPerCall: number;
  priceUsd: number;
  schema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
  outputSchema?: z.AnyZodObject;
  execute: (runtime: AppRuntime, input: TInput, defaults?: LandedFormDefaults) => Promise<McpToolExecutionSummary> | McpToolExecutionSummary;
}

function buildToolRunners(): ReadonlyMap<string, StudioToolRunnerEntry<any>> {
  const entries: Array<StudioToolRunnerEntry<any>> = [
    {
      mcpName: TOOL_SEO_METADATA.mcpName,
      routePath: TOOL_SEO_METADATA.routePath,
      creditsPerCall: TOOL_SEO_METADATA.creditsPerCall,
      priceUsd: TOOL_SEO_METADATA.priceUsd,
      schema: CnUsLandedCostInputSchema,
      execute: (rt, data, defaults) => rt.landedCostService.calculate(data, defaults),
    },
    {
      mcpName: PACKAGING_CLIFF_SEO_METADATA.mcpName,
      routePath: PACKAGING_CLIFF_SEO_METADATA.routePath,
      creditsPerCall: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
      priceUsd: PACKAGING_CLIFF_SEO_METADATA.priceUsd,
      schema: PackagingFeeCliffInputSchema,
      execute: (rt, data) => rt.packagingCliffService.evaluate(data),
    },
    {
      mcpName: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
      routePath: COMPLIANCE_GUARD_SEO_METADATA.routePath,
      creditsPerCall: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
      priceUsd: COMPLIANCE_GUARD_SEO_METADATA.priceUsd,
      schema: UsComplianceGuardInputSchema,
      execute: (rt, data) => rt.complianceGuardService.checkForBilling(data),
    },
    {
      mcpName: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
      routePath: SUPPLIER_AUDIT_SEO_METADATA.routePath,
      creditsPerCall: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
      priceUsd: SUPPLIER_AUDIT_SEO_METADATA.priceUsd,
      schema: ChinaSupplierAuditInputSchema,
      execute: (rt, data) => rt.supplierAuditService.audit(data),
    },
    {
      mcpName: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
      routePath: CERT_LAB_VERIFY_SEO_METADATA.routePath,
      creditsPerCall: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
      priceUsd: CERT_LAB_VERIFY_SEO_METADATA.priceUsd,
      schema: CertLabVerifyInputSchema,
      execute: (rt, data) => rt.certLabVerifyService.verify(data),
    },
    {
      mcpName: US_JOB_POSTING_SEO_METADATA.mcpName,
      routePath: US_JOB_POSTING_SEO_METADATA.routePath,
      creditsPerCall: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
      priceUsd: US_JOB_POSTING_SEO_METADATA.priceUsd,
      schema: UsJobPostingComplianceInputSchema,
      outputSchema: JobPostingDecisionSchema,
      execute: (rt, data) => rt.jobPostingComplianceService.evaluate(data),
    },
    {
      mcpName: PROMO_PRICE_SEO_METADATA.mcpName,
      routePath: PROMO_PRICE_SEO_METADATA.routePath,
      creditsPerCall: PROMO_PRICE_SEO_METADATA.creditsPerCall,
      priceUsd: PROMO_PRICE_SEO_METADATA.priceUsd,
      schema: PromoPriceComplianceInputSchema,
      outputSchema: PromoPriceDecisionSchema,
      execute: (rt, data) => rt.promoPriceComplianceService.evaluate(data),
    },
    {
      mcpName: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
      routePath: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
      creditsPerCall: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
      schema: AppSdkPrivacyDiffInputSchema,
      outputSchema: SdkPrivacyDecisionSchema,
      execute: (rt, data) => rt.appSdkPrivacyDiffService.evaluate(data),
    },
    {
      mcpName: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
      routePath: MAX_FOB_REVERSE_SEO_METADATA.routePath,
      creditsPerCall: MAX_FOB_REVERSE_SEO_METADATA.creditsPerCall,
      priceUsd: MAX_FOB_REVERSE_SEO_METADATA.priceUsd,
      schema: MaxFobReverseCalcInputSchema,
      outputSchema: MaxFobDecisionSchema,
      execute: (rt, data) => rt.maxFobReverseCalcService.evaluate(data),
    },
    {
      mcpName: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
      routePath: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath,
      creditsPerCall: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
      priceUsd: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.priceUsd,
      schema: EntityDomainConsistencyInputSchema,
      outputSchema: EntityDomainDecisionSchema,
      execute: (rt, data) => rt.entityDomainConsistencyService.check(data),
    },
    {
      mcpName: OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName,
      routePath: OSS_PACKAGE_HEALTH_SEO_METADATA.routePath,
      creditsPerCall: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
      priceUsd: OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
      schema: OssPackageHealthInputSchema,
      outputSchema: OssPackageDecisionSchema,
      execute: (rt, data) => rt.ossPackageHealthAuditService.audit(data),
    },
    {
      mcpName: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
      routePath: SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath,
      creditsPerCall: SHOPIFY_CATALOG_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: SHOPIFY_CATALOG_DIFF_SEO_METADATA.priceUsd,
      schema: ShopifyCatalogDiffInputSchema,
      outputSchema: ShopifyDecisionSchema,
      execute: (rt, data) => rt.shopifyCatalogDiffService.diff(data),
    },
    {
      mcpName: SAAS_PRICING_DIFF_SEO_METADATA.mcpName,
      routePath: SAAS_PRICING_DIFF_SEO_METADATA.routePath,
      creditsPerCall: SAAS_PRICING_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: SAAS_PRICING_DIFF_SEO_METADATA.priceUsd,
      schema: SaasPricingDiffInputSchema,
      outputSchema: SaasPricingDiffDecisionSchema,
      execute: (rt, data) => rt.saasPricingDiffService.diff(data),
    },
    {
      mcpName: JOB_BOARD_VERIFY_SEO_METADATA.mcpName,
      routePath: JOB_BOARD_VERIFY_SEO_METADATA.routePath,
      creditsPerCall: JOB_BOARD_VERIFY_SEO_METADATA.creditsPerCall,
      priceUsd: JOB_BOARD_VERIFY_SEO_METADATA.priceUsd,
      schema: JobBoardVerifyInputSchema,
      outputSchema: JobBoardVerifyDecisionSchema,
      execute: (rt, data) => rt.jobBoardVerifyService.verify(data),
    },
    {
      mcpName: AD_LANDING_DRIFT_SEO_METADATA.mcpName,
      routePath: AD_LANDING_DRIFT_SEO_METADATA.routePath,
      creditsPerCall: AD_LANDING_DRIFT_SEO_METADATA.creditsPerCall,
      priceUsd: AD_LANDING_DRIFT_SEO_METADATA.priceUsd,
      schema: AdLandingDriftInputSchema,
      outputSchema: AdLandingDriftDecisionSchema,
      execute: (rt, data) => rt.adLandingDriftService.check(data),
    },
    {
      mcpName: UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName,
      routePath: UNIT_PRICE_NORMALIZE_SEO_METADATA.routePath,
      creditsPerCall: UNIT_PRICE_NORMALIZE_SEO_METADATA.creditsPerCall,
      priceUsd: UNIT_PRICE_NORMALIZE_SEO_METADATA.priceUsd,
      schema: UnitPriceNormalizeInputSchema,
      outputSchema: UnitPriceNormalizeDecisionSchema,
      execute: (rt, data) => rt.unitPriceNormalizeService.normalize(data),
    },
    {
      mcpName: CITATION_FRESHNESS_SEO_METADATA.mcpName,
      routePath: CITATION_FRESHNESS_SEO_METADATA.routePath,
      creditsPerCall: CITATION_FRESHNESS_SEO_METADATA.creditsPerCall,
      priceUsd: CITATION_FRESHNESS_SEO_METADATA.priceUsd,
      schema: CitationFreshnessInputSchema,
      outputSchema: CitationFreshnessDecisionSchema,
      execute: (rt, data) => rt.citationFreshnessService.check(data),
    },
    {
      mcpName: LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName,
      routePath: LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath,
      creditsPerCall: LOCAL_HOURS_HOLIDAY_SEO_METADATA.creditsPerCall,
      priceUsd: LOCAL_HOURS_HOLIDAY_SEO_METADATA.priceUsd,
      schema: LocalHoursHolidayInputSchema,
      outputSchema: LocalHoursHolidayDecisionSchema,
      execute: (rt, data) => rt.localHoursHolidayService.check(data),
    },
    {
      mcpName: SERP_INTENT_OVERLAP_SEO_METADATA.mcpName,
      routePath: SERP_INTENT_OVERLAP_SEO_METADATA.routePath,
      creditsPerCall: SERP_INTENT_OVERLAP_SEO_METADATA.creditsPerCall,
      priceUsd: SERP_INTENT_OVERLAP_SEO_METADATA.priceUsd,
      schema: SerpIntentOverlapInputSchema,
      outputSchema: SerpIntentOverlapDecisionSchema,
      execute: (rt, data) => rt.serpIntentOverlapService.analyze(data),
    },
    {
      mcpName: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName,
      routePath: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.routePath,
      creditsPerCall: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.creditsPerCall,
      priceUsd: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.priceUsd,
      schema: CrossPlatformTopicEchoInputSchema,
      outputSchema: CrossPlatformTopicEchoDecisionSchema,
      execute: (rt, data) => rt.crossPlatformTopicEchoService.analyze(data),
    },
    ...products.map(({ catalog, inputSchema, outputSchema, execute }) => ({
      mcpName: catalog.mcpName,
      routePath: catalog.routePath,
      creditsPerCall: catalog.creditsPerCall,
      priceUsd: catalog.priceUsd,
      schema: inputSchema,
      outputSchema,
      execute,
    })),
  ];
  return new Map(entries.map((entry) => [entry.mcpName, entry]));
}

const STUDIO_TOOL_RUNNERS = buildToolRunners();

export function extractVerdictFromOutput(output: unknown): string {
  if (!output || typeof output !== 'object') return 'OK';
  const rec = output as Record<string, unknown>;
  if (typeof rec.verdict === 'string' && rec.verdict) return rec.verdict;
  if (typeof rec.overall_verdict === 'string' && rec.overall_verdict) return rec.overall_verdict;
  if (rec.cpsc_efiling && typeof rec.cpsc_efiling === 'object') {
    const status = (rec.cpsc_efiling as Record<string, unknown>).status;
    if (typeof status === 'string' && status) return status;
  }
  if (typeof rec.current_tier_label === 'string' && rec.current_tier_label) return rec.current_tier_label;
  if (typeof rec.current_tier === 'string' && rec.current_tier) return rec.current_tier;
  if (rec.meta && typeof rec.meta === 'object') {
    const meta = rec.meta as Record<string, unknown>;
    if (typeof meta.mode === 'string' && meta.mode) return meta.mode;
    if (typeof meta.execution_mode === 'string' && meta.execution_mode) return meta.execution_mode;
  }
  return 'OK';
}

/**
 * Validates input strictly with Zod and executes a synchronous UnitCostLab tool.
 * Never performs billing itself; callers charge strictly after execution succeeds.
 */
export async function executeStudioToolByName(
  runtime: AppRuntime,
  toolName: string,
  rawPayload: unknown,
  options: {
    enabledTools?: ReadonlySet<string>;
    formDefaults?: LandedFormDefaults;
    beforeExecute?: (count: number) => Promise<void>;
  } = {},
): Promise<StudioToolRunResult> {
  const runner = STUDIO_TOOL_RUNNERS.get(toolName);
  if (!runner) {
    throw new ApifyInputError(
      'UNKNOWN_TOOL',
      `Unknown tool "${toolName}". Supported tools: ${Array.from(STUDIO_TOOL_RUNNERS.keys()).join(', ')}.`,
    );
  }

  const enabledTools = options.enabledTools;
  if (enabledTools && !enabledTools.has(toolName)) {
    throw new ApifyInputError(
      'TOOL_DISABLED',
      `Tool "${toolName}" is not enabled in this thin-shell Actor build (enabled: ${Array.from(enabledTools).join(', ')}).`,
    );
  }

  const parsed = runner.schema.safeParse(rawPayload);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new ApifyInputError(
      'VALIDATION_ERROR',
      `Invalid input for ${toolName}: ${issues.map((i) => `${i.path || 'root'}: ${i.message}`).join('; ')}`,
      issues,
    );
  }

  await options.beforeExecute?.(runner.creditsPerCall);
  const startedAt = Date.now();
  const result = await runner.execute(runtime, parsed.data, options.formDefaults);
  // Validate before the caller publishes a Dataset item and charges the event.
  const { output } = prepareToolOutput(result.output, runner.outputSchema);
  const latencyMs = Math.max(0, Date.now() - startedAt);
  const priceUsd = Number((runner.creditsPerCall * CREDIT_UNIT_USD).toFixed(2));

  return {
    tool: runner.mcpName,
    route: runner.routePath,
    creditsPerCall: runner.creditsPerCall,
    priceUsd,
    verdict: extractVerdictFromOutput(output),
    latencyMs,
    output,
    upstreamCostUsd: result.upstreamCostUsd,
    responseBytes: result.responseBytes,
  };
}

function budgetUnavailable(cause?: unknown) {
  const error = new DomainNotFoundError('APIFY_BUDGET_UNAVAILABLE', 'Cannot verify the Actor run budget.', 503);
  error.cause = cause;
  return error;
}

// The sole configured event is $0.01. Truncate sub-cent limits without
// rounding up or losing a cent at binary floating-point boundaries (0.29).
function actorCreditLimit(value: unknown): number {
  if (typeof value !== 'string' && typeof value !== 'number') throw budgetUnavailable();
  const raw = String(value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) throw budgetUnavailable();
  const [dollars, fraction = ''] = raw.split('.');
  const units = Number(dollars) * 100 + Number(fraction.slice(0, 2).padEnd(2, '0'));
  if (!Number.isSafeInteger(units)) throw budgetUnavailable();
  return units;
}

// POST /charge itself does not enforce maxTotalChargeUsd. For capped runs,
// synchronize prior usage once, then reserve locally before doing paid work.
function cappedCharger(post: ChargeEvent, cap: string, getRun: () => Promise<Response>): ApifyPpeCharger {
  let ready: Promise<void> | undefined;
  let remaining = 0;
  async function loadBalance(limit: number) {
    try {
      const res = await getRun();
      if (!res.ok) throw new Error(`Actor run lookup failed (HTTP ${res.status})`);
      const { data } = await res.json() as { data: {
        chargedEventCounts: Record<string, number>;
        options?: { maxTotalChargeUsd?: number };
      } };
      const counts = data.chargedEventCounts;
      if (!counts || typeof counts !== 'object' || Array.isArray(counts)) throw budgetUnavailable();
      const used = Object.hasOwn(counts, APIFY_PPE_EVENT_NAME) ? counts[APIFY_PPE_EVENT_NAME]! : 0;
      if (!Number.isSafeInteger(used) || used < 0) throw budgetUnavailable();
      const runCap = data.options?.maxTotalChargeUsd;
      remaining = Math.min(limit, runCap == null ? limit : actorCreditLimit(runCap)) - used;
    } catch (cause) {
      ready = undefined;
      throw budgetUnavailable(cause);
    }
  }
  async function reserve(count: number): Promise<ApifyReservation> {
    const limit = actorCreditLimit(cap);
    if (!Number.isSafeInteger(count) || count < 1) throw budgetUnavailable();
    if (count <= limit) await (ready ??= loadBalance(limit));
    if (count > limit || count > remaining) {
      throw new DomainNotFoundError('APIFY_BUDGET_EXCEEDED', 'Insufficient Actor run budget for this tool.', 402);
    }
    remaining -= count;
    let held = true;
    return {
      async charge(payload) {
        if (!held || payload.eventName !== APIFY_PPE_EVENT_NAME || (payload.count ?? 1) !== count) {
          throw budgetUnavailable();
        }
        held = false;
        try {
          await post(payload);
        } catch (err) {
          // Only a definite rejection restores capacity. A timeout may follow
          // a successful charge. Never issue another debit on that assumption.
          if (err instanceof DomainNotFoundError && err.code === 'APIFY_CHARGE_REJECTED') remaining += count;
          throw err;
        }
      },
      release() {
        if (held) remaining += count;
        held = false;
      },
    };
  }
  const charge: ApifyPpeCharger = async payload => {
    const reservation = await reserve(payload.count ?? 1);
    try { await reservation.charge(payload); } finally { reservation.release(); }
  };
  charge.reserve = reserve;
  return charge;
}

/** Apify v2 PPE. Send each charge after preparing the response or publishing the Dataset item. */
export function createApifyPpeCharger(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = globalThis.fetch,
): ApifyPpeCharger | undefined {
  const token = env.APIFY_TOKEN?.trim();
  const runId = env.APIFY_ACTOR_RUN_ID?.trim() || env.ACTOR_RUN_ID?.trim();
  const apiBase = (env.APIFY_API_BASE_URL || 'https://api.apify.com').replace(/\/+$/, '');

  if (!token || !runId) return undefined;

  const runUrl = `${apiBase}/v2/actor-runs/${encodeURIComponent(runId)}`;
  const authorization = `Bearer ${token}`;
  const post: ChargeEvent = async ({ eventName, count = 1, requestId, actorRequestId }) => {
    if (!Number.isSafeInteger(count) || count < 1) throw budgetUnavailable();
    let status: number | undefined;
    try {
      const res = await fetchImpl(runUrl + '/charge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authorization,
          'Idempotency-Key': requestId,
        },
        body: JSON.stringify({ eventName, count, requestId: actorRequestId }),
        signal: AbortSignal.timeout(4000),
      });
      status = res.status;
      if (status !== 200 && status !== 201) throw new Error(`Actor charge returned HTTP ${status}`);
    } catch (cause) {
      const rejected = status !== undefined && status >= 400 && status < 500 && status !== 408;
      const code = rejected ? 'APIFY_CHARGE_REJECTED' : 'APIFY_CHARGE_UNCONFIRMED';
      logEvent({
        level: 'warn',
        event: 'apify_ppe_charge_failed',
        request_id: requestId,
        channel: 'apify',
        status: status ?? 503,
        error_code: code,
      });
      const error = new DomainNotFoundError(code, rejected ? 'Apify rejected the charge.'
        : 'Charge outcome unknown. Check the Actor run before retrying.', 503);
      error.cause = cause;
      throw error;
    }
  };
  const cap = env.ACTOR_MAX_TOTAL_CHARGE_USD;
  if (cap === undefined) return post;
  return cappedCharger(post, cap, () => fetchImpl(runUrl, {
    method: 'GET', headers: { Authorization: authorization }, signal: AbortSignal.timeout(4000),
  }));
}

/**
 * Detects whether the container is running as an Apify Standard Dataset Run (or Public Task)
 * rather than Apify Standby mode or standalone HTTP/MCP server mode.
 */
export function isApifyStandardRunMode(env: NodeJS.ProcessEnv = process.env): boolean {
  const origin = env.APIFY_META_ORIGIN?.trim().toUpperCase();
  if (origin === 'STANDBY') return false;
  // Standby-enabled Actors on Apify still receive ACTOR_STANDBY_PORT during Standard Runs
  // (e.g. APIFY_META_ORIGIN=WEB/API/SCHEDULER). Only treat ACTOR_STANDBY_PORT alone as
  // Standby when APIFY_META_ORIGIN is absent.
  if (!origin && env.ACTOR_STANDBY_PORT?.trim()) return false;
  if (env.APIFY_IS_AT_HOME !== '1') return false;
  const datasetId = env.ACTOR_DEFAULT_DATASET_ID?.trim() || env.APIFY_DEFAULT_DATASET_ID?.trim();
  const kvsId =
    env.ACTOR_DEFAULT_KEY_VALUE_STORE_ID?.trim() || env.APIFY_DEFAULT_KEY_VALUE_STORE_ID?.trim();
  return Boolean(datasetId && kvsId);
}

function resolveStandardTaskPayload(rawInput: unknown, origin?: string): {
  tool: string; payload: Record<string, unknown>; formDefaults?: LandedFormDefaults;
} {
  if (rawInput === null || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw new ApifyInputError('INVALID_INPUT', 'Actor INPUT must be a JSON object.');
  }
  const inputObj = rawInput as Record<string, unknown>;
  // Legacy console defaults can themselves form a billable shipment. Never
  // fall back to those fields when an explicit tool or payload is invalid.
  const selected = inputObj.tool === undefined ? TOOL_SEO_METADATA.mcpName : inputObj.tool;
  if (typeof selected !== 'string' || !selected.trim()) {
    throw new ApifyInputError('INVALID_INPUT', 'Actor tool must be a nonempty MCP tool name.');
  }
  const tool = selected.trim();
  if (inputObj.payload !== undefined) {
    if (!inputObj.payload || typeof inputObj.payload !== 'object' || Array.isArray(inputObj.payload)) {
      throw new ApifyInputError('INVALID_INPUT', 'Actor payload must be a JSON object. Omit it for flat shipment fields.');
    }
    return { tool, payload: inputObj.payload as Record<string, unknown> };
  }

  // Backward-compatible flat input object (legacy landed-cost console fields)
  const flatPayload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(inputObj)) {
    if (key === 'tool' || key === 'payload') continue;
    flatPayload[key] = value;
  }
  // The Console writes false for untouched checkboxes. Only normalize the
  // flat web form. An explicit Chapter 49 denial can change the duty owed.
  // Apify labels runs from the Source tab DEVELOPMENT and other web forms WEB.
  const source = origin?.trim().toUpperCase();
  let formDefaults: LandedFormDefaults | undefined;
  if (tool === TOOL_SEO_METADATA.mcpName && (source === 'WEB' || source === 'DEVELOPMENT')) {
    for (const field of ['hts_code', 'product_description']) {
      const value = flatPayload[field];
      if (typeof value === 'string' && !value.trim()) delete flatPayload[field];
    }
    // A description has no chapter until classification. Preserve an unchecked
    // box for books without classifying twice or weakening explicit payloads.
    if (flatPayload.informational_material === false) {
      formDefaults = { informational_material: false };
      delete flatPayload.informational_material;
    }
    // The benchmark checkbox does not disable a separate set of carrier quotes.
    if (flatPayload.compare_shipping === false && flatPayload.freight_quotes_usd !== undefined) {
      delete flatPayload.compare_shipping;
    }
  }
  return { tool, payload: flatPayload, formDefaults };
}

/**
 * Executes a single Apify Standard Run / Public Task:
 *   1. Reads INPUT from Apify default Key-Value Store
 *   2. Validates and executes the selected UnitCostLab tool (zero charge on failure)
 *   3. Pushes structured item to Apify default Dataset
 *   4. Charges Apify PPE (`unitcost-credit`) strictly AFTER Dataset push succeeds
 *   5. Writes summary OUTPUT record to Key-Value Store
 */
export async function runApifyStandardTask(
  options: RunApifyStandardTaskOptions = {},
): Promise<ApifyDatasetItem> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const apiBase = (env.APIFY_API_BASE_URL || 'https://api.apify.com').replace(/\/+$/, '');
  const token = env.APIFY_TOKEN?.trim();
  const runId = env.APIFY_ACTOR_RUN_ID?.trim() || env.ACTOR_RUN_ID?.trim() || 'local-run';
  const kvsId =
    env.ACTOR_DEFAULT_KEY_VALUE_STORE_ID?.trim() || env.APIFY_DEFAULT_KEY_VALUE_STORE_ID?.trim();
  const datasetId =
    env.ACTOR_DEFAULT_DATASET_ID?.trim() || env.APIFY_DEFAULT_DATASET_ID?.trim();

  if (!kvsId || !datasetId) {
    throw new ApifyInputError(
      'INVALID_INPUT',
      'Missing Apify storage IDs (ACTOR_DEFAULT_KEY_VALUE_STORE_ID / ACTOR_DEFAULT_DATASET_ID).',
    );
  }

  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const ownsRuntime = !options.runtime;
  const runtime = options.runtime ?? createAppRuntime();
  const enabledTools = options.enabledTools ?? parseEnabledToolsEnv(env.UNITCOSTLAB_ENABLED_TOOLS);
  let selected: StudioToolRunnerEntry | undefined;
  const charger = createApifyPpeCharger(env, fetchImpl);
  let reservation: ApifyReservation | undefined;

  try {
    if (!charger && env.APIFY_IS_AT_HOME === '1') {
      throw new DomainNotFoundError('APIFY_BILLING_UNAVAILABLE', 'Missing Actor billing credentials.', 503);
    }
    // 1. Read INPUT from Apify Key-Value Store
    const inputUrl = `${apiBase}/v2/key-value-stores/${encodeURIComponent(kvsId)}/records/INPUT`;
    const inputRes = await fetchImpl(inputUrl, {
      method: 'GET',
      headers: { Accept: 'application/json', ...authHeaders },
      signal: AbortSignal.timeout(8000),
    });

    let rawInput: unknown = {};
    if (inputRes.status !== 404) {
      if (!inputRes.ok) {
        throw new Error(`Failed to read Apify INPUT record (HTTP ${inputRes.status}).`);
      }
      const text = await inputRes.text();
      if (text.trim().length > 0) {
        try {
          rawInput = JSON.parse(text);
        } catch {
          throw new ApifyInputError('INVALID_INPUT', 'Actor INPUT record is not valid JSON.');
        }
      }
    }

    // 2. Validate & execute tool BEFORE any Dataset push or PPE charge
    const { tool, payload, formDefaults } = resolveStandardTaskPayload(rawInput, env.APIFY_META_ORIGIN);
    selected = STUDIO_TOOL_RUNNERS.get(tool);
    const executed = await executeStudioToolByName(runtime, tool, payload, {
      enabledTools, formDefaults,
      beforeExecute: async count => { reservation = await charger?.reserve?.(count); },
    });

    const datasetItem: ApifyDatasetItem = {
      tool: executed.tool,
      route: executed.route,
      verdict: executed.verdict,
      credits_charged: charger ? executed.creditsPerCall : 0,
      price_usd: executed.priceUsd,
      latency_ms: executed.latencyMs,
      output: executed.output,
    };

    // 3. Push structured item to Apify Dataset
    const datasetUrl = `${apiBase}/v2/datasets/${encodeURIComponent(datasetId)}/items`;
    const datasetRes = await fetchImpl(datasetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify([datasetItem]),
      signal: AbortSignal.timeout(8000),
    });
    if (!datasetRes.ok) {
      throw new Error(`Failed to push item to Apify Dataset (HTTP ${datasetRes.status}).`);
    }

    // 4. Charge Apify PPE strictly AFTER execution & Dataset push succeed
    if (charger) {
      await (reservation?.charge ?? charger)({
        eventName: APIFY_PPE_EVENT_NAME,
        count: executed.creditsPerCall,
        requestId: `apify-std-${runId}-${executed.tool}`,
        result: {
          output: executed.output,
          upstreamCostUsd: executed.upstreamCostUsd,
          responseBytes: executed.responseBytes,
        },
      });
    }

    // 5. Dataset delivery and billing already succeeded. A missing optional
    // summary must not turn a paid run into an apparently free retry.
    const outputUrl = `${apiBase}/v2/key-value-stores/${encodeURIComponent(kvsId)}/records/OUTPUT`;
    const outputRes = await fetchImpl(outputUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({
        ok: true,
        tool: executed.tool,
        route: executed.route,
        verdict: executed.verdict,
        credits_charged: datasetItem.credits_charged,
        price_usd: executed.priceUsd,
        latency_ms: executed.latencyMs,
        dataset_id: datasetId,
      }),
      signal: AbortSignal.timeout(8000),
    }).catch(() => undefined);
    if (!outputRes?.ok) {
      logEvent({
        level: 'warn',
        event: 'apify_output_kvs_write_failed',
        channel: 'apify',
        route: executed.route,
        status: outputRes?.status ?? 503,
      });
    }

    runtime.recordMetric({
      status: 200,
      channel: 'apify',
      tool: executed.tool,
      charged: Boolean(charger),
      upstreamCostUsd: executed.upstreamCostUsd,
    });

    logEvent({
      level: 'info',
      event: 'apify_standard_run_completed',
      channel: 'apify',
      route: executed.route,
      status: 200,
      charged: Boolean(charger),
      upstream_cost_usd: executed.upstreamCostUsd,
      response_bytes: executed.responseBytes,
      meta: {
        tool: executed.tool,
        credits_charged: datasetItem.credits_charged,
        verdict: executed.verdict,
      },
    });

    return datasetItem;
  } catch (err) {
    const status = err instanceof DomainNotFoundError ? err.httpStatus : err instanceof ApifyInputError ? 400 : 503;
    const charged = err instanceof DomainNotFoundError && err.code === 'APIFY_CHARGE_UNCONFIRMED' ? undefined : false;
    runtime.recordMetric({
      status,
      channel: 'apify',
      tool: selected?.mcpName,
      charged,
    });
    logEvent({
      level: 'error',
      event: 'apify_standard_run_failed',
      channel: 'apify',
      route: selected?.routePath,
      status,
      charged,
      error_code: err instanceof ApifyInputError || err instanceof DomainNotFoundError ? err.code : 'STANDARD_RUN_ERROR',
    });
    throw err;
  } finally {
    reservation?.release();
    if (ownsRuntime) {
      runtime.close();
    }
  }
}

export function startApifyStandbyServer(): void {
  const port = Number.parseInt(
    process.env.ACTOR_WEB_SERVER_PORT ||
      process.env.ACTOR_STANDBY_PORT ||
      process.env.APIFY_CONTAINER_PORT ||
      process.env.PORT ||
      '8787',
    10,
  );
  const runtime = createAppRuntime({
    configOverrides: {
      port: Number.isFinite(port) ? port : 8787,
    },
  });

  const apifyChargeFn = createApifyPpeCharger();
  const app = createHttpApp(runtime, { apifyChargeFn });

  const server = serve({
    fetch: app.fetch,
    hostname: runtime.config.host,
    port: runtime.config.port,
  });

  logEvent({
    level: 'info',
    event: 'apify_standby_started',
    channel: 'apify',
    meta: {
      port: runtime.config.port,
      ppe_enabled: Boolean(apifyChargeFn),
      enabled_tools: process.env.UNITCOSTLAB_ENABLED_TOOLS || 'all',
      hts_release: runtime.htsStore.meta.releaseName,
      hts_records: runtime.htsStore.meta.recordCount,
      sanctions_records: runtime.sanctionsStore.totalEntries,
    },
  });

  const shutdown = () => {
    server.close(() => {
      runtime.close();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

export async function runApifyEntry(): Promise<void> {
  if (isApifyStandardRunMode()) {
    await runApifyStandardTask();
    return;
  }
  startApifyStandbyServer();
}

const isDirectEntry =
  process.argv[1] && (process.argv[1].endsWith('apify-entry.ts') || process.argv[1].endsWith('apify-entry.js'));
if (isDirectEntry) {
  runApifyEntry().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
