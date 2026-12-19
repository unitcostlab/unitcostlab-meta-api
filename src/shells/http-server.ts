import {
  EntityDomainDecisionSchema, MaxFobDecisionSchema, OssPackageDecisionSchema, ShopifyDecisionSchema,
} from '../core/decision-schemas.js';
import crypto from 'node:crypto';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { FacilitatorClient } from '@x402/core/server';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';
import { getStudioToolCatalog } from '../core/catalog.js';
import { BudgetGuardError } from '../core/cost-guard.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../core/credits.js';
import { logEvent } from '../core/logger.js';
import { ReleaseDecisionSchema } from '../core/release-gate.js';
import type { AppRuntime } from '../core/runtime.js';
import { registerPortalRoutes } from '../portal/routes.js';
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
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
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
import type { ApifyChargePayload } from './apify-entry.js';
import { createStudioMcpServer, InsufficientCreditsError } from './mcp-server.js';
import { buildMonidConnectorManifest, buildOpenApiSpec } from './monid-connector.js';
import { getStripeClaimSealSecret, handleStripeWebhook, STRIPE_CREDIT_PACKS } from './stripe-webhook.js';
import { createX402Middleware } from './x402-middleware.js';

export interface CreateHttpServerOptions {
  x402FacilitatorClient?: FacilitatorClient;
  x402SyncOnStart?: boolean;
  apifyChargeFn?: (params: ApifyChargePayload) => Promise<void>;
}

interface RequestEnv {
  Variables: {
    requestId: string;
    validatedToolInput?: unknown;
    billingChannel?: 'x402' | 'apify' | 'stripe_credit' | 'monid' | 'open_dev';
    stripeRawKey?: string;
    onSettlement?: (status: number, charged: boolean) => void;
  };
}

const MAX_JSON_BODY_BYTES = 32 * 1024;
const MAX_MCP_BODY_BYTES = 64 * 1024;
const releaseTools = [US_JOB_POSTING_SEO_METADATA, PROMO_PRICE_SEO_METADATA, APP_SDK_PRIVACY_DIFF_SEO_METADATA];
const releaseRoutes = new Map<string, string>(releaseTools.map(t => [t.routePath, t.mcpName]));

// The same paid operation may be retried across REST and MCP. Keep the
// operation namespace independent from the compliance-only release schema.
const retryTools = [
  ...releaseTools, MAX_FOB_REVERSE_SEO_METADATA, ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA,
  OSS_PACKAGE_HEALTH_SEO_METADATA, SHOPIFY_CATALOG_DIFF_SEO_METADATA,
];
function prepaidRetryKey(tool: string, raw?: string): string | undefined {
  const key = raw?.trim();
  if (!key) return undefined;
  if (tool === TOOL_SEO_METADATA.routePath || tool === TOOL_SEO_METADATA.mcpName) return key;
  const name = retryTools.find(t => t.routePath === tool || t.mcpName === tool)?.mcpName;
  return name ? `${name}:${key}` : undefined;
}
const MCP_PUBLIC_DISCOVERY_METHODS = new Set([
  'initialize',
  'notifications/initialized',
  'ping',
  'tools/list',
]);

function isPublicMcpDiscoveryPayload(rawBody: string): boolean {
  if (!rawBody || Buffer.byteLength(rawBody, 'utf8') > MAX_MCP_BODY_BYTES) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return false;
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (items.length === 0) return false;
  return items.every(
    (item) =>
      item !== null &&
      typeof item === 'object' &&
      typeof (item as { method?: unknown }).method === 'string' &&
      MCP_PUBLIC_DISCOVERY_METHODS.has((item as { method: string }).method),
  );
}

function extractClientRateKey(c: Context): string {
  const auth = c.req.header('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token.length >= 10) return `key:${token.slice(0, 14)}`;
  }
  // Caddy explicitly sets `header_up X-Real-IP {remote_host}` on all routes.
  // When falling back to X-Forwarded-For, use the right-most hop rather than the spoofable left-most entry.
  const realIp = c.req.header('x-real-ip')?.trim();
  const forwardedHops = (c.req.header('x-forwarded-for') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const forwarded = forwardedHops[forwardedHops.length - 1];
  return `ip:${realIp || forwarded || 'local'}`;
}

function extractBearerKey(c: Context): string | null {
  const auth = c.req.header('authorization');
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(\S+)$/i);
  return match?.[1]?.trim() || null;
}

export function createHttpApp(runtime: AppRuntime, options: CreateHttpServerOptions = {}): Hono<RequestEnv> {
  const app = new Hono<RequestEnv>();
  const { config } = runtime;

  const openApiDoc = buildOpenApiSpec(config);
  const monidManifest = buildMonidConnectorManifest(config);

  const x402Middleware: MiddlewareHandler | null = config.x402.enabled
    ? createX402Middleware(config, {
        facilitatorClient: options.x402FacilitatorClient,
        syncFacilitatorOnStart: options.x402SyncOnStart,
      })
    : null;

  // Global request ID + security headers + Apify Standby readiness probe fast-path
  app.use('*', async (c, next) => {
    const requestId = c.req.header('x-request-id')?.trim() || crypto.randomUUID();
    c.set('requestId', requestId);

    // Apify Standby container readiness probe must always return 200 immediately (zero charge)
    if (c.req.header('x-apify-container-server-readiness-probe')) {
      c.header('X-Request-Id', requestId);
      return c.text('ok', 200);
    }

    await next();
    c.header('X-Request-Id', requestId);
    c.header('X-Content-Type-Options', 'nosniff');
    if (!c.res.headers.has('Cache-Control')) {
      c.header('Cache-Control', 'no-store');
    }
  });

  // Rate limiting middleware backed by workbench_kit @website/limiter
  const rateLimitGuard: MiddlewareHandler<RequestEnv> = async (c, next) => {
    const key = extractClientRateKey(c);
    const decision = runtime.rateLimiter.check(key);
    c.header('X-RateLimit-Remaining', String(decision.remaining));
    if (!decision.allowed) {
      const retrySec = Math.max(1, Math.ceil(decision.retryAfterMs / 1000));
      c.header('Retry-After', String(retrySec));
      runtime.recordMetric({ status: 429, charged: false });
      return c.json(
        {
          error: 'RATE_LIMIT_EXCEEDED',
          retry_after_seconds: retrySec,
        },
        429,
      );
    }
    await next();
  };

  // --- Discovery & Ops endpoints (always free) ---
  const studioCatalog = getStudioToolCatalog(config);

  const healthPayload = () => ({
    status: 'ok',
    service: 'agent-meta-api-studio',
    version: '1.4.0',
    public_base_url: config.publicBaseUrl,
    hts_schedule: {
      release_name: runtime.htsStore.meta.releaseName,
      release_date: runtime.htsStore.meta.releaseDate,
      record_count: runtime.htsStore.meta.recordCount,
    },
    sanctions_snapshot: {
      version: runtime.sanctionsStore.version,
      synced_at: runtime.sanctionsStore.syncedAt,
      record_count: runtime.sanctionsStore.totalEntries,
    },
    trade_controls: {
      published_at: runtime.supplierAuditService.controls.published,
      record_count: runtime.supplierAuditService.controls.count,
    },
    cpsc_recall_index: runtime.complianceGuardService.recallEvidence,
    tools_live: studioCatalog.map((tool) => tool.routePath),
    billing: {
      credit_unit_usd: CREDIT_UNIT_USD,
      ledger_unit_version: runtime.creditLedger.getLedgerUnitVersion(),
      apify_ppe_event: APIFY_PPE_EVENT_NAME,
    },
    channels: {
      x402_enabled: config.x402.enabled,
      x402_network: config.x402.network,
      stripe_webhook_configured: Boolean(config.auth.stripeWebhookSecret),
      mcp_streamable_http: '/mcp',
      monid_connector: '/monid-connector.json',
    },
    started_at: runtime.metrics.startedAt,
  });

  const buildRootDiscoveryJson = (): Record<string, unknown> => {
    const packs = Object.entries(STRIPE_CREDIT_PACKS).map(([packId, pack]) => ({
      pack_id: packId,
      credits: pack.credits,
      price_usd: pack.priceUsd,
      unit_price_usd: Number((pack.priceUsd / pack.credits).toFixed(4)),
      checkout_url: config.stripeLinks[packId as keyof typeof config.stripeLinks] || null,
    }));

    return {
      service: 'UnitCostLab Meta-API Studio',
      version: '1.4.0',
      brand_scope:
        'Domain-agnostic Meta-API studio for AI agents and automated backends; each endpoint defines its own domain, target audience, and task.',
      website: 'https://unitcostlab.com',
      docs: {
        portal: `${config.publicBaseUrl}/`,
        tools_directory: `${config.publicBaseUrl}/tools`,
        reference: `${config.publicBaseUrl}/docs`,
        pricing: `${config.publicBaseUrl}/pricing`,
        llms_txt: `${config.publicBaseUrl}/llms.txt`,
        openapi: `${config.publicBaseUrl}/openapi.json`,
        monid_connector: `${config.publicBaseUrl}/monid-connector.json`,
        mcp_streamable_http: `${config.publicBaseUrl}/mcp`,
        account_balance: `${config.publicBaseUrl}/v1/account/balance`,
        checkout_claim: `${config.publicBaseUrl}/checkout/success`,
        health: `${config.publicBaseUrl}/healthz`,
      },
      billing: {
        credit_unit_usd: CREDIT_UNIT_USD,
        x402: {
          enabled: config.x402.enabled,
          network: config.x402.network,
          asset: 'USDC',
          price_usd: config.endpointPriceUsd,
        },
        stripe_prepaid_packs: packs,
      },
      endpoints: studioCatalog.map((tool) => ({
        method: 'POST',
        path: tool.routePath,
        page_url: `${config.publicBaseUrl}/tools/${tool.slug}`,
        mcp_tool: tool.mcpName,
        domain: tool.domain,
        audience: tool.audience,
        matrix_group: tool.matrixGroup,
        credits_per_call: tool.creditsPerCall,
        price_usd: tool.priceUsd,
        billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
      })),
    };
  };

  // --- Portal Website, SEO/GEO/WebMCP Discovery, Markdown Negotiation & Checkout Receipt ---
  registerPortalRoutes(app, runtime, buildRootDiscoveryJson);

  app.get('/health', (c) => c.json(healthPayload()));
  app.get('/healthz', (c) => c.json(healthPayload()));

  app.get('/openapi.json', (c) => c.json(openApiDoc));
  app.get('/monid-connector.json', (c) => c.json(monidManifest));

  app.get('/metrics', (c) => {
    if (config.auth.adminApiToken) {
      const token = extractBearerKey(c);
      if (token !== config.auth.adminApiToken) {
        return c.json({ error: 'UNAUTHORIZED' }, 401);
      }
    } else if (process.env.NODE_ENV === 'production') {
      return c.json({ error: 'ADMIN_TOKEN_UNCONFIGURED' }, 503);
    }
    return c.json({
      metrics: runtime.metrics,
      caches: {
        classification: runtime.classificationCache.stats(),
        cpsc_recalls: runtime.recallCache.stats(),
        supplier_audit: runtime.supplierAuditCache.stats(),
        fda_cert: runtime.fdaCertCache.stats(),
        entity_domain: runtime.entityDomainCache.stats(),
        oss_package: runtime.ossPackageCache.stats(),
        shopify_catalog: { enabled: false, reason: 'live_inventory' },
      },
      hts_records: runtime.htsStore.meta.recordCount,
      sanctions_records: runtime.sanctionsStore.totalEntries,
    });
  });

  // --- Stripe Webhook (workbench_kit @website/payment HMAC verification) ---
  app.post('/webhooks/stripe', (c) => handleStripeWebhook(c, runtime));

  // --- Prepaid Account Balance Check (always free, requires Bearer ama_live_...) ---
  app.get('/v1/account/balance', rateLimitGuard, (c) => {
    const bearer = extractBearerKey(c);
    if (!bearer || !bearer.startsWith('ama_live_')) {
      return c.json({ error: 'AUTH_REQUIRED', message: 'Provide Authorization: Bearer ama_live_...' }, 401);
    }
    const summary = runtime.creditLedger.getAccountSummaryByRawKey(bearer);
    if (!summary) {
      return c.json({ error: 'INVALID_API_KEY' }, 401);
    }
    return c.json({
      key_prefix: summary.keyPrefix,
      label: summary.label,
      credit_unit_usd: CREDIT_UNIT_USD,
      credits_remaining: summary.creditsRemaining,
      total_purchased: summary.totalPurchased,
      total_consumed: summary.totalConsumed,
      updated_at: summary.updatedAt,
    });
  });

  // --- Stripe Self-Serve Key Claim API (called by /checkout/success after Stripe redirect) ---
  app.post('/v1/checkout/claim', rateLimitGuard, async (c) => {
    let sessionId = '';
    try {
      const body = (await c.req.json()) as { session_id?: unknown };
      if (typeof body?.session_id === 'string') {
        sessionId = body.session_id.trim();
      }
    } catch {
      return c.json({ error: 'INVALID_JSON' }, 400);
    }
    if (!/^cs_(?:test|live)_[A-Za-z0-9_]{8,128}$/.test(sessionId)) {
      return c.json({ error: 'INVALID_SESSION_ID', message: 'Expected Stripe Checkout session_id (cs_...)' }, 400);
    }

    const res = runtime.creditLedger.claimStripeSessionKey({
      stripeSessionId: sessionId,
      sealSecret: getStripeClaimSealSecret(runtime),
    });

    if (res.status === 'not_found') {
      return c.json(
        {
          status: 'pending',
          message: 'Payment confirmation is still arriving from Stripe. Retry in 2 seconds.',
        },
        202,
      );
    }
    if (res.status === 'claimed') {
      return c.json({
        status: 'claimed',
        api_key: res.apiKey,
        key_prefix: res.keyPrefix,
        credits: res.credits,
        pack_id: res.packId,
        order_no: res.orderNo,
        claim_grace_until: res.graceUntilIso,
        endpoints: {
          rest: `${config.publicBaseUrl}${TOOL_SEO_METADATA.routePath}`,
          packaging_cliff: `${config.publicBaseUrl}${PACKAGING_CLIFF_SEO_METADATA.routePath}`,
          compliance_guard: `${config.publicBaseUrl}${COMPLIANCE_GUARD_SEO_METADATA.routePath}`,
          supplier_audit: `${config.publicBaseUrl}${SUPPLIER_AUDIT_SEO_METADATA.routePath}`,
          cert_lab_verify: `${config.publicBaseUrl}${CERT_LAB_VERIFY_SEO_METADATA.routePath}`,
          job_posting_compliance: `${config.publicBaseUrl}${US_JOB_POSTING_SEO_METADATA.routePath}`,
          promo_price_compliance: `${config.publicBaseUrl}${PROMO_PRICE_SEO_METADATA.routePath}`,
          app_sdk_privacy_diff: `${config.publicBaseUrl}${APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath}`,
          max_fob_reverse_calc: `${config.publicBaseUrl}${MAX_FOB_REVERSE_SEO_METADATA.routePath}`,
          entity_domain_consistency: `${config.publicBaseUrl}${ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath}`,
          oss_package_health_audit: `${config.publicBaseUrl}${OSS_PACKAGE_HEALTH_SEO_METADATA.routePath}`,
          shopify_catalog_diff: `${config.publicBaseUrl}${SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath}`,
          mcp: `${config.publicBaseUrl}/mcp`,
          balance: `${config.publicBaseUrl}/v1/account/balance`,
        },
      });
    }
    return c.json(
      {
        status: res.status,
        key_prefix: res.keyPrefix,
        credits: res.credits,
        pack_id: res.packId,
        order_no: res.orderNo,
        message:
          'This API key was already revealed or the 24-hour claim window expired. Contact support@unitcostlab.com with your order_no if you need a replacement key.',
      },
      410,
    );
  });

  // --- Reusable 5-Stage Paid Meta-API Route Helper (Strict Zero-Charge on 400/401/402/413/429/503) ---
  function registerPaidToolRoute<
    TInput,
    TResult extends { output: unknown; upstreamCostUsd: number; responseBytes: number },
  >(params: {
    routePath: string;
    toolKey: string;
    creditsPerCall: number;
    maxBodyBytes?: number;
    schema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
    outputSchema?: z.AnyZodObject;
    execute: (input: TInput) => Promise<TResult> | TResult;
    setExtraHeaders?: (c: Context<RequestEnv>, result: TResult) => void;
    extractLogMeta?: (result: TResult) => Record<string, unknown>;
  }) {
    const maxBodyBytes = params.maxBodyBytes ?? MAX_JSON_BODY_BYTES;
    const checksRelease = releaseRoutes.has(params.routePath);
    app.post(
      params.routePath,
      // Stage 1: Rate limit
      rateLimitGuard,
      // Stage 2: Body size + JSON parse + Zod pre-validation BEFORE any 402/auth gate (400 = ZERO CHARGE)
      async (c, next) => {
        const contentLength = Number.parseInt(c.req.header('content-length') || '0', 10);
        if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
          runtime.recordMetric({ status: 413, charged: false });
          return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: maxBodyBytes }, 413);
        }

        let rawJson: unknown;
        try {
          const text = await c.req.text();
          if (Buffer.byteLength(text, 'utf8') > maxBodyBytes) {
            runtime.recordMetric({ status: 413, charged: false });
            return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: maxBodyBytes }, 413);
          }
          rawJson = JSON.parse(text);
        } catch {
          runtime.recordMetric({ status: 400, charged: false });
          return c.json({ error: 'INVALID_JSON', message: 'Request body must be valid JSON' }, 400);
        }

        const parsed = params.schema.safeParse(rawJson);
        if (!parsed.success) {
          runtime.recordMetric({ status: 400, charged: false });
          return c.json(
            {
              error: 'VALIDATION_ERROR',
              issues: parsed.error.issues.map((i) => ({
                path: i.path.join('.'),
                message: i.message,
              })),
            },
            400,
          );
        }

        c.set('validatedToolInput', parsed.data);
        await next();
      },
      // Stage 3: Multi-channel payment / auth gate
      async (c, next) => {
        const bearer = extractBearerKey(c);

        if (bearer && bearer.startsWith('ama_live_')) {
          const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
          if (!bal.exists) {
            runtime.recordMetric({ status: 401, channel: 'stripe_credit', charged: false });
            return c.json({ error: 'INVALID_API_KEY' }, 401);
          }
          const idem = prepaidRetryKey(params.routePath, c.req.header('idempotency-key'));
          if (idem && runtime.creditLedger.hasDebit(bal.keyHash, idem)) {
            runtime.recordMetric({ status: 409, channel: 'stripe_credit', charged: false });
            return c.json({ error: 'DUPLICATE_IDEMPOTENCY_KEY', credits_remaining: bal.creditsRemaining, charged: false }, 409);
          }
          if (bal.creditsRemaining < params.creditsPerCall) {
            runtime.recordMetric({ status: 402, channel: 'stripe_credit', charged: false });
            return c.json(
              {
                error: 'INSUFFICIENT_CREDITS',
                credits_remaining: bal.creditsRemaining,
                credits_required: params.creditsPerCall,
                message: `This endpoint requires ${params.creditsPerCall} credit(s) ($${(params.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)} list). Purchase a prepaid credit pack ($10 = 1,020 credits, $49 = 5,520 credits) or pay per call via x402 Base USDC.`,
              },
              402,
            );
          }
          c.set('billingChannel', 'stripe_credit');
          c.set('stripeRawKey', bearer);
          await next();
          return;
        }

        if (options.apifyChargeFn) {
          c.set('billingChannel', 'apify');
          await next();
          return;
        }

        if (x402Middleware) {
          c.set('billingChannel', 'x402');
          // The SDK may replace a successful calculation with a failed
          // settlement response. Count only the final result.
          const response = await x402Middleware(c, next);
          const final = response ?? c.res;
          c.get('onSettlement')?.(final.status, final.ok && final.headers.has('payment-response'));
          return response;
        }

        if (config.auth.required) {
          runtime.recordMetric({ status: 401, charged: false });
          return c.json(
            {
              error: 'AUTH_REQUIRED',
              message: 'Provide Authorization: Bearer ama_live_... or enable x402 payment',
            },
            401,
          );
        }

        const monidHint = c.req.header('x-monid-request-id');
        c.set('billingChannel', monidHint ? 'monid' : 'open_dev');
        await next();
      },
      // Stage 4 & 5: Execute core tool -> atomic post-200 billing -> compact JSON
      async (c) => {
        const requestId = c.get('requestId');
        const input = c.get('validatedToolInput') as TInput;
        const channel = c.get('billingChannel') ?? 'open_dev';

        try {
          const result = await params.execute(input);
          params.outputSchema?.parse(result.output);
          const decision = checksRelease ? ReleaseDecisionSchema.parse(result.output).release_gate.decision : undefined;

          let charged = false;
          if (channel === 'stripe_credit') {
            const rawKey = c.get('stripeRawKey')!;
            const debit = runtime.creditLedger.debitCreditsByRawKey(
              rawKey,
              params.creditsPerCall,
              requestId,
              `api_debit:${params.toolKey}`,
              prepaidRetryKey(params.routePath, c.req.header('idempotency-key')),
            );
            if (!debit.ok) {
              const status = debit.reason === 'DUPLICATE_IDEMPOTENCY_KEY' ? 409 : 402;
              runtime.recordMetric({ status, channel, charged: false });
              return c.json(
                {
                  error: debit.reason ?? 'INSUFFICIENT_CREDITS',
                  credits_remaining: debit.creditsRemaining,
                  credits_required: params.creditsPerCall,
                  charged: false,
                },
                status,
              );
            }
            charged = true;
            c.header('X-Credits-Remaining', String(debit.creditsRemaining));
            c.header('X-Credits-Charged', String(params.creditsPerCall));
          } else if (channel === 'apify' && options.apifyChargeFn) {
            await options.apifyChargeFn({
              eventName: APIFY_PPE_EVENT_NAME,
              count: params.creditsPerCall,
              requestId,
              result,
            });
            charged = true;
          }

          c.header('X-Upstream-Cost-Usd', result.upstreamCostUsd.toFixed(6));
          if (decision) c.header('X-Release-Decision', decision);
          c.header('X-Billing-Channel', channel);
          if (params.setExtraHeaders) {
            params.setExtraHeaders(c, result);
          }

          const recordOutcome = (status: number, paid: boolean) => {
            runtime.recordMetric({ status, channel, charged: paid, upstreamCostUsd: result.upstreamCostUsd });
            logEvent({
              level: status === 200 ? 'info' : 'warn',
              event: `${params.toolKey}_${status === 200 ? 'success' : 'settlement_failed'}`,
              request_id: requestId,
              channel,
              route: params.routePath,
              status,
              charged: paid,
              upstream_cost_usd: result.upstreamCostUsd,
              response_bytes: result.responseBytes,
              ...(params.extractLogMeta ? params.extractLogMeta(result) : {}),
            });
          };
          // A Monid tracing header alone is not payment confirmation.
          if (channel === 'x402') c.set('onSettlement', recordOutcome);
          else recordOutcome(200, charged);

          return c.json(result.output as Record<string, unknown>, 200);
        } catch (err) {
          if (err instanceof DomainNotFoundError) {
            runtime.recordMetric({ status: err.httpStatus, channel, charged: false });
            logEvent({
              level: 'warn',
              event: `${params.toolKey}_domain_error`,
              request_id: requestId,
              channel,
              route: params.routePath,
              status: err.httpStatus,
              charged: false,
              error_code: err.code,
            });
            return c.json({ error: err.code, message: err.message }, err.httpStatus as 400 | 503);
          }

          const errorCode = err instanceof BudgetGuardError ? err.code : 'UPSTREAM_UNAVAILABLE';
          const message = err instanceof Error ? err.message : 'Service temporarily unavailable';
          runtime.recordMetric({ status: 503, channel, charged: false });
          logEvent({
            level: 'error',
            event: `${params.toolKey}_server_error`,
            request_id: requestId,
            channel,
            route: params.routePath,
            status: 503,
            charged: false,
            error_code: errorCode,
          });
          return c.json(
            {
              error: errorCode,
              message,
              charged: false,
            },
            503,
          );
        }
      },
    );
  }

  // --- #1: POST /v1/cn-us-landed-cost (12 credits / $0.12) ---
  registerPaidToolRoute({
    routePath: TOOL_SEO_METADATA.routePath,
    toolKey: 'landed_cost',
    creditsPerCall: TOOL_SEO_METADATA.creditsPerCall,
    schema: CnUsLandedCostInputSchema,
    execute: (input) => runtime.landedCostService.calculate(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Cache', result.output.meta.cache_hit ? 'HIT' : 'MISS');
      c.header('X-Tariff-Version', result.output.meta.tariff_schedule_version);
      c.header('X-Quote-Status', result.output.meta.quote_status);
    },
    extractLogMeta: (result) => ({
      execution_mode: result.output.meta.execution_mode,
      cache_hit: result.output.meta.cache_hit,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #2: POST /v1/packaging-fee-cliff (12 credits / $0.12) ---
  registerPaidToolRoute({
    routePath: PACKAGING_CLIFF_SEO_METADATA.routePath,
    toolKey: 'packaging_cliff',
    creditsPerCall: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
    schema: PackagingFeeCliffInputSchema,
    execute: (input) => runtime.packagingCliffService.evaluate(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #3: POST /v1/us-compliance-guard (12 credits / $0.12) ---
  registerPaidToolRoute({
    routePath: COMPLIANCE_GUARD_SEO_METADATA.routePath,
    toolKey: 'compliance_guard',
    creditsPerCall: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
    schema: UsComplianceGuardInputSchema,
    execute: (input) => runtime.complianceGuardService.checkForBilling(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #4: POST /v1/china-supplier-audit (24 credits / $0.24) ---
  registerPaidToolRoute({
    routePath: SUPPLIER_AUDIT_SEO_METADATA.routePath,
    toolKey: 'supplier_audit',
    creditsPerCall: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
    schema: ChinaSupplierAuditInputSchema,
    execute: (input) => runtime.supplierAuditService.audit(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Sanctions-Version', result.output.meta.sanctions_snapshot_version);
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Trade-Controls-As-Of', result.output.trade_controls.as_of);
    },
    extractLogMeta: (result) => ({
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #5: POST /v1/cert-lab-verify (24 credits / $0.24) ---
  registerPaidToolRoute({
    routePath: CERT_LAB_VERIFY_SEO_METADATA.routePath,
    toolKey: 'cert_lab_verify',
    creditsPerCall: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
    schema: CertLabVerifyInputSchema,
    execute: (input) => runtime.certLabVerifyService.verify(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      latency_ms: result.output.meta.latency_ms,
      live_fda_cache_hit: result.output.meta.live_fda_cache_hit,
    }),
  });

  // --- #6: POST /v1/us-job-posting-compliance (12 credits / $0.12) ---
  registerPaidToolRoute({
    routePath: US_JOB_POSTING_SEO_METADATA.routePath,
    toolKey: 'us_job_posting_compliance',
    creditsPerCall: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
    schema: UsJobPostingComplianceInputSchema,
    execute: (input) => runtime.jobPostingComplianceService.evaluate(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #7: POST /v1/promo-price-compliance (12 credits / $0.12) ---
  registerPaidToolRoute({
    routePath: PROMO_PRICE_SEO_METADATA.routePath,
    toolKey: 'promo_price_compliance',
    creditsPerCall: PROMO_PRICE_SEO_METADATA.creditsPerCall,
    schema: PromoPriceComplianceInputSchema,
    execute: (input) => runtime.promoPriceComplianceService.evaluate(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #8: POST /v1/app-sdk-privacy-diff (12 credits / $0.12) ---
  registerPaidToolRoute({
    routePath: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
    toolKey: 'app_sdk_privacy_diff',
    // Two lockfiles plus a plist, still bounded before validation and billing.
    maxBodyBytes: 128 * 1024,
    creditsPerCall: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
    schema: AppSdkPrivacyDiffInputSchema,
    execute: (input) => runtime.appSdkPrivacyDiffService.evaluate(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #9: POST /v1/max-fob-reverse-calc (3 credits / $0.03) ---
  registerPaidToolRoute({
    routePath: MAX_FOB_REVERSE_SEO_METADATA.routePath,
    toolKey: 'max_fob_reverse_calc',
    creditsPerCall: MAX_FOB_REVERSE_SEO_METADATA.creditsPerCall,
    schema: MaxFobReverseCalcInputSchema,
    outputSchema: MaxFobDecisionSchema,
    execute: (input) => runtime.maxFobReverseCalcService.evaluate(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Tariff-Version', result.output.meta.tariff_schedule_version);
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #10: POST /v1/entity-domain-consistency (8 credits / $0.08) ---
  registerPaidToolRoute({
    routePath: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath,
    toolKey: 'entity_domain_consistency',
    creditsPerCall: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
    schema: EntityDomainConsistencyInputSchema,
    outputSchema: EntityDomainDecisionSchema,
    execute: (input) => runtime.entityDomainConsistencyService.check(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Cache', result.output.meta.cache_hit ? 'HIT' : 'MISS');
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      live_checks_status: result.output.meta.live_checks_status,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #11: POST /v1/oss-package-health-audit (4 credits / $0.04) ---
  registerPaidToolRoute({
    routePath: OSS_PACKAGE_HEALTH_SEO_METADATA.routePath,
    toolKey: 'oss_package_health_audit',
    creditsPerCall: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
    schema: OssPackageHealthInputSchema,
    outputSchema: OssPackageDecisionSchema,
    execute: (input) => runtime.ossPackageHealthAuditService.audit(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      overall_verdict: result.output.overall_verdict,
      package_count: result.output.summary.total_packages,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #12: POST /v1/shopify-catalog-diff (5 credits / $0.05) ---
  registerPaidToolRoute({
    routePath: SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath,
    toolKey: 'shopify_catalog_diff',
    creditsPerCall: SHOPIFY_CATALOG_DIFF_SEO_METADATA.creditsPerCall,
    maxBodyBytes: 128 * 1024,
    schema: ShopifyCatalogDiffInputSchema,
    outputSchema: ShopifyDecisionSchema,
    execute: (input) => runtime.shopifyCatalogDiffService.diff(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Cache', result.output.meta.cache_hit ? 'HIT' : 'MISS');
    },
    extractLogMeta: (result) => ({
      mode: result.output.meta.mode,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- Stateless Streamable HTTP MCP Endpoint (/mcp) exposing all 12 tools ---
  app.all('/mcp', rateLimitGuard, async (c) => {
    const requestId = c.get('requestId');
    const bearer = extractBearerKey(c);
    const idem = c.req.header('idempotency-key')?.trim();

    let channel: 'apify' | 'stripe_credit' | 'open_dev' = options.apifyChargeFn ? 'apify' : 'open_dev';
    let stripeRawKey: string | undefined;
    let discoveryOnly = false;
    let mcpRequest: Request = c.req.raw;

    if (bearer && bearer.startsWith('ama_live_')) {
      const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
      if (!bal.exists) {
        return c.json({ error: 'INVALID_API_KEY' }, 401);
      }
      // A successful check may have used the last credit. Let the per-tool
      // precheck distinguish a known retry from a new, unfunded operation.
      if (bal.creditsRemaining < 1 && !(idem && releaseTools.some(t =>
        runtime.creditLedger.hasDebit(bal.keyHash, prepaidRetryKey(t.mcpName, idem)!)))) {
        return c.json({ error: 'INSUFFICIENT_CREDITS', credits_remaining: 0 }, 402);
      }
      channel = 'stripe_credit';
      stripeRawKey = bearer;
    } else if (config.auth.required && !options.apifyChargeFn) {
      if (bearer) {
        return c.json({ error: 'INVALID_API_KEY' }, 401);
      }
      if (c.req.method === 'POST') {
        const contentLength = Number.parseInt(c.req.header('content-length') || '0', 10);
        if (Number.isFinite(contentLength) && contentLength > MAX_MCP_BODY_BYTES) {
          return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_MCP_BODY_BYTES }, 413);
        }
        const rawBody = await c.req.text();
        if (isPublicMcpDiscoveryPayload(rawBody)) {
          discoveryOnly = true;
          mcpRequest = new Request(c.req.raw.url, {
            method: c.req.raw.method,
            headers: c.req.raw.headers,
            body: rawBody,
          });
        } else {
          return c.json(
            {
              error: 'AUTH_REQUIRED',
              message:
                'Provide Authorization: Bearer ama_live_... to execute MCP tools. initialize and tools/list are publicly discoverable.',
            },
            401,
          );
        }
      } else {
        return c.json(
          {
            error: 'AUTH_REQUIRED',
            message:
              'Provide Authorization: Bearer ama_live_... to access /mcp. POST initialize and tools/list are publicly discoverable.',
          },
          401,
        );
      }
    }

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_MCP_BODY_BYTES,
    });

    const mcpServer = createStudioMcpServer(runtime, {
      channel,
      discoveryOnly,
      onPreCheckCredits:
        channel === 'stripe_credit' && stripeRawKey
          ? (creditsPerCall, toolName) => {
              const bal = runtime.creditLedger.getBalanceByRawKey(stripeRawKey!);
              const retryKey = prepaidRetryKey(toolName, idem);
              if (retryKey && bal.exists && runtime.creditLedger.hasDebit(bal.keyHash, retryKey)) {
                throw new DomainNotFoundError('DUPLICATE_IDEMPOTENCY_KEY', 'Already charged for this idempotency key. No additional debit.', 409);
              }
              if (!bal.exists || bal.creditsRemaining < creditsPerCall) {
                throw new InsufficientCreditsError(
                  `Requires ${creditsPerCall} credit(s); remaining balance is ${bal.creditsRemaining}.`,
                );
              }
            }
          : undefined,
      onPostSuccessCharge:
        channel === 'stripe_credit' && stripeRawKey
          ? ({ toolName, creditsPerCall }) => {
              const res = runtime.creditLedger.debitCreditsByRawKey(
                stripeRawKey!,
                creditsPerCall,
                requestId,
                `mcp:${toolName}`,
                prepaidRetryKey(toolName, idem),
              );
              if (!res.ok) {
                if (res.reason === 'DUPLICATE_IDEMPOTENCY_KEY') {
                  throw new DomainNotFoundError(res.reason, 'Already charged for this idempotency key. No additional debit.', 409);
                }
                throw new InsufficientCreditsError(
                  `Requires ${creditsPerCall} credit(s); remaining balance is ${res.creditsRemaining}.`,
                );
              }
            }
          : channel === 'apify' && options.apifyChargeFn
            ? async ({ creditsPerCall, result }) => {
                await options.apifyChargeFn!({
                  eventName: APIFY_PPE_EVENT_NAME,
                  count: creditsPerCall,
                  requestId,
                  result,
                });
              }
            : undefined,
    });

    try {
      await mcpServer.connect(transport);
      return await transport.handleRequest(mcpRequest);
    } finally {
      await mcpServer.close().catch(() => undefined);
    }
  });

  return app;
}
