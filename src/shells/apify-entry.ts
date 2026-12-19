import {
  EntityDomainDecisionSchema, MaxFobDecisionSchema, OssPackageDecisionSchema, ShopifyDecisionSchema,
} from '../core/decision-schemas.js';
import { serve } from '@hono/node-server';
import type { z } from 'zod';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../core/credits.js';
import { logEvent } from '../core/logger.js';
import { ReleaseDecisionSchema } from '../core/release-gate.js';
import { createAppRuntime, type AppRuntime } from '../core/runtime.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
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
  CnUsLandedCostInputSchema,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import type { LandedFormDefaults } from '../tools/cn-us-landed-cost/service.js';
import {
  ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA,
  EntityDomainConsistencyInputSchema,
} from '../tools/entity-domain-consistency/schema.js';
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
  PromoPriceComplianceInputSchema,
} from '../tools/promo-price-compliance/schema.js';
import {
  SHOPIFY_CATALOG_DIFF_SEO_METADATA,
  ShopifyCatalogDiffInputSchema,
} from '../tools/shopify-catalog-diff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
} from '../tools/us-compliance-guard/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  UsJobPostingComplianceInputSchema,
} from '../tools/us-job-posting-compliance/schema.js';
import { createHttpApp } from './http-server.js';
import { parseEnabledToolsEnv, type McpToolExecutionSummary } from './mcp-server.js';

export interface ApifyChargePayload {
  eventName: string;
  count?: number;
  requestId: string;
  result: {
    output: unknown;
    upstreamCostUsd: number;
    responseBytes: number;
  };
}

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
      outputSchema: ReleaseDecisionSchema,
      execute: (rt, data) => rt.jobPostingComplianceService.evaluate(data),
    },
    {
      mcpName: PROMO_PRICE_SEO_METADATA.mcpName,
      routePath: PROMO_PRICE_SEO_METADATA.routePath,
      creditsPerCall: PROMO_PRICE_SEO_METADATA.creditsPerCall,
      priceUsd: PROMO_PRICE_SEO_METADATA.priceUsd,
      schema: PromoPriceComplianceInputSchema,
      outputSchema: ReleaseDecisionSchema,
      execute: (rt, data) => rt.promoPriceComplianceService.evaluate(data),
    },
    {
      mcpName: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
      routePath: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
      creditsPerCall: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
      schema: AppSdkPrivacyDiffInputSchema,
      outputSchema: ReleaseDecisionSchema,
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
 * Validates input strictly with Zod and executes any of the 12 UnitCostLab MCP tools.
 * Never performs billing itself; callers charge strictly after execution succeeds.
 */
export async function executeStudioToolByName(
  runtime: AppRuntime,
  toolName: string,
  rawPayload: unknown,
  options: { enabledTools?: ReadonlySet<string>; formDefaults?: LandedFormDefaults } = {},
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

  const startedAt = Date.now();
  const result = await runner.execute(runtime, parsed.data, options.formDefaults);
  // Validate before the caller publishes a Dataset item and charges the event.
  runner.outputSchema?.parse(result.output);
  const latencyMs = Math.max(0, Date.now() - startedAt);
  const priceUsd = Number((runner.creditsPerCall * CREDIT_UNIT_USD).toFixed(2));

  return {
    tool: runner.mcpName,
    route: runner.routePath,
    creditsPerCall: runner.creditsPerCall,
    priceUsd,
    verdict: extractVerdictFromOutput(result.output),
    latencyMs,
    output: result.output,
    upstreamCostUsd: result.upstreamCostUsd,
    responseBytes: result.responseBytes,
  };
}

/**
 * Lightweight Apify Pay-Per-Event (PPE) charging client using Apify's official v2 Run Charge REST endpoint.
 * Runs ONLY after HTTP 200 / MCP tool / Dataset push success. Never charges on 400/429/503.
 * Each unitcost-credit event unit is worth $0.01. Use the tool's declared credit count.
 */
export function createApifyPpeCharger(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = globalThis.fetch,
): ((payload: ApifyChargePayload) => Promise<void>) | undefined {
  const token = env.APIFY_TOKEN?.trim();
  const runId = env.APIFY_ACTOR_RUN_ID?.trim() || env.ACTOR_RUN_ID?.trim();
  const apiBase = (env.APIFY_API_BASE_URL || 'https://api.apify.com').replace(/\/+$/, '');

  if (!token || !runId) return undefined;

  return async ({ eventName, count, requestId }) => {
    const safeCount = Math.max(1, Math.floor(count ?? 1));
    const url = `${apiBase}/v2/actor-runs/${encodeURIComponent(runId)}/charge`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': requestId,
      },
      body: JSON.stringify({ eventName, count: safeCount }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      logEvent({
        level: 'warn',
        event: 'apify_ppe_charge_failed',
        request_id: requestId,
        channel: 'apify',
        status: res.status,
        error_code: `APIFY_HTTP_${res.status}`,
      });
      throw new Error(`APIFY_CHARGE_REJECTED_${res.status}`);
    }
  };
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

  try {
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
    const executed = await executeStudioToolByName(runtime, tool, payload, { enabledTools, formDefaults });

    const datasetItem: ApifyDatasetItem = {
      tool: executed.tool,
      route: executed.route,
      verdict: executed.verdict,
      credits_charged: executed.creditsPerCall,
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
    const charger = createApifyPpeCharger(env, fetchImpl);
    if (charger) {
      await charger({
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

    // 5. Write summary OUTPUT record to Key-Value Store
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
        credits_charged: executed.creditsPerCall,
        price_usd: executed.priceUsd,
        latency_ms: executed.latencyMs,
        dataset_id: datasetId,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!outputRes.ok) {
      logEvent({
        level: 'warn',
        event: 'apify_output_kvs_write_failed',
        channel: 'apify',
        route: executed.route,
        status: outputRes.status,
      });
    }

    runtime.recordMetric({
      status: 200,
      channel: 'apify',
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
        credits_charged: executed.creditsPerCall,
        verdict: executed.verdict,
      },
    });

    return datasetItem;
  } catch (err) {
    runtime.recordMetric({
      status: err instanceof ApifyInputError ? 400 : 503,
      channel: 'apify',
      charged: false,
    });
    logEvent({
      level: 'error',
      event: 'apify_standard_run_failed',
      channel: 'apify',
      status: err instanceof ApifyInputError ? 400 : 503,
      charged: false,
      error_code: err instanceof ApifyInputError ? err.code : 'STANDARD_RUN_ERROR',
      meta: {
        message: err instanceof Error ? err.message : String(err),
      },
    });
    throw err;
  } finally {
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
