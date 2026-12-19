import crypto from 'node:crypto';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { FacilitatorClient } from '@x402/core/server';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';
import { BudgetGuardError } from '../core/cost-guard.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../core/credits.js';
import { logEvent } from '../core/logger.js';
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
  PACKAGING_CLIFF_SEO_METADATA,
  PackagingFeeCliffInputSchema,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  PROMO_PRICE_SEO_METADATA,
  PromoPriceComplianceInputSchema,
} from '../tools/promo-price-compliance/schema.js';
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
  };
}

const MAX_JSON_BODY_BYTES = 32 * 1024;
const MAX_MCP_BODY_BYTES = 64 * 1024;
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
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = c.req.header('x-real-ip')?.trim();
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
  const healthPayload = () => ({
    status: 'ok',
    service: 'agent-meta-api-studio',
    version: '1.3.0',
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
    tools_live: [
      TOOL_SEO_METADATA.routePath,
      PACKAGING_CLIFF_SEO_METADATA.routePath,
      COMPLIANCE_GUARD_SEO_METADATA.routePath,
      SUPPLIER_AUDIT_SEO_METADATA.routePath,
      CERT_LAB_VERIFY_SEO_METADATA.routePath,
      US_JOB_POSTING_SEO_METADATA.routePath,
      PROMO_PRICE_SEO_METADATA.routePath,
      APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
    ],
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
      version: '1.3.0',
      brand_scope:
        'Domain-agnostic Meta-API studio for AI agents and automated backends; each endpoint defines its own domain, target audience, and task.',
      website: 'https://unitcostlab.com',
      docs: {
        portal: `${config.publicBaseUrl}/`,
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
      endpoints: [
        {
          method: 'POST',
          path: TOOL_SEO_METADATA.routePath,
          mcp_tool: TOOL_SEO_METADATA.mcpName,
          domain: 'Cross-Border Trade & Customs',
          audience: 'Sourcing agents, ERP pricing engines & US importers',
          credits_per_call: TOOL_SEO_METADATA.creditsPerCall,
          price_usd: config.endpointPriceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: PACKAGING_CLIFF_SEO_METADATA.routePath,
          mcp_tool: PACKAGING_CLIFF_SEO_METADATA.mcpName,
          domain: 'Parcel Logistics & Fulfillment',
          audience: 'Amazon FBA sellers, 3PL optimizers & packaging engineers',
          credits_per_call: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
          price_usd: PACKAGING_CLIFF_SEO_METADATA.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: COMPLIANCE_GUARD_SEO_METADATA.routePath,
          mcp_tool: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
          domain: 'Product Safety & Marketplace Compliance',
          audience: 'Catalog QA pipelines, compliance teams & listing agents',
          credits_per_call: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
          price_usd: COMPLIANCE_GUARD_SEO_METADATA.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: SUPPLIER_AUDIT_SEO_METADATA.routePath,
          mcp_tool: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
          domain: 'Supply-Chain Due Diligence',
          audience: 'Procurement agents, risk officers & B2B sourcing platforms',
          credits_per_call: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
          price_usd: config.supplierAudit.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: CERT_LAB_VERIFY_SEO_METADATA.routePath,
          mcp_tool: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
          domain: 'Quality Assurance & Lab Forensics',
          audience: 'Marketplace gatekeepers, hardware importers & QA auditors',
          credits_per_call: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
          price_usd: config.certVerify.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: US_JOB_POSTING_SEO_METADATA.routePath,
          mcp_tool: US_JOB_POSTING_SEO_METADATA.mcpName,
          domain: 'HR & Recruiting Compliance',
          audience: 'ATS workflows, HR ops teams & multi-state job-board syndication agents',
          credits_per_call: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
          price_usd: US_JOB_POSTING_SEO_METADATA.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: PROMO_PRICE_SEO_METADATA.routePath,
          mcp_tool: PROMO_PRICE_SEO_METADATA.mcpName,
          domain: 'E-Commerce Pricing & Consumer Law',
          audience: 'DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents',
          credits_per_call: PROMO_PRICE_SEO_METADATA.creditsPerCall,
          price_usd: PROMO_PRICE_SEO_METADATA.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
        {
          method: 'POST',
          path: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
          mcp_tool: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
          domain: 'Mobile Release & App Store Privacy Compliance',
          audience: 'iOS/Android/Flutter/React Native CI pipelines & release managers',
          credits_per_call: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
          price_usd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
          billing: ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
        },
      ],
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
    }
    return c.json({
      metrics: runtime.metrics,
      caches: {
        classification: runtime.classificationCache.stats(),
        cpsc_recalls: runtime.recallCache.stats(),
        supplier_audit: runtime.supplierAuditCache.stats(),
        fda_cert: runtime.fdaCertCache.stats(),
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
    schema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
    execute: (input: TInput) => Promise<TResult> | TResult;
    setExtraHeaders?: (c: Context<RequestEnv>, result: TResult) => void;
    extractLogMeta?: (result: TResult) => Record<string, unknown>;
  }) {
    app.post(
      params.routePath,
      // Stage 1: Rate limit
      rateLimitGuard,
      // Stage 2: Body size + JSON parse + Zod pre-validation BEFORE any 402/auth gate (400 = ZERO CHARGE)
      async (c, next) => {
        const contentLength = Number.parseInt(c.req.header('content-length') || '0', 10);
        if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
          runtime.recordMetric({ status: 413, charged: false });
          return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_JSON_BODY_BYTES }, 413);
        }

        let rawJson: unknown;
        try {
          const text = await c.req.text();
          if (Buffer.byteLength(text, 'utf8') > MAX_JSON_BODY_BYTES) {
            runtime.recordMetric({ status: 413, charged: false });
            return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_JSON_BODY_BYTES }, 413);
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
          return x402Middleware(c, next);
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

          let charged = false;
          if (channel === 'stripe_credit') {
            const rawKey = c.get('stripeRawKey')!;
            const debit = runtime.creditLedger.debitCreditsByRawKey(
              rawKey,
              params.creditsPerCall,
              requestId,
              `api_debit:${params.toolKey}`,
            );
            if (!debit.ok) {
              runtime.recordMetric({ status: 402, channel, charged: false });
              return c.json(
                {
                  error: debit.reason ?? 'INSUFFICIENT_CREDITS',
                  credits_remaining: debit.creditsRemaining,
                  credits_required: params.creditsPerCall,
                },
                402,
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
          } else if (channel === 'x402' || channel === 'monid') {
            charged = true;
          }

          runtime.recordMetric({
            status: 200,
            channel,
            charged,
            upstreamCostUsd: result.upstreamCostUsd,
          });

          c.header('X-Upstream-Cost-Usd', result.upstreamCostUsd.toFixed(6));
          c.header('X-Billing-Channel', channel);
          if (params.setExtraHeaders) {
            params.setExtraHeaders(c, result);
          }

          logEvent({
            level: 'info',
            event: `${params.toolKey}_success`,
            request_id: requestId,
            channel,
            route: params.routePath,
            status: 200,
            charged,
            upstream_cost_usd: result.upstreamCostUsd,
            response_bytes: result.responseBytes,
            ...(params.extractLogMeta ? params.extractLogMeta(result) : {}),
          });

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
    },
    extractLogMeta: (result) => ({
      execution_mode: result.output.meta.execution_mode,
      cache_hit: result.output.meta.cache_hit,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #2: POST /v1/packaging-fee-cliff (1 credit / $0.12) ---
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

  // --- #3: POST /v1/us-compliance-guard (1 credit / $0.12) ---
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

  // --- #4: POST /v1/china-supplier-audit (2 credits / $0.24) ---
  registerPaidToolRoute({
    routePath: SUPPLIER_AUDIT_SEO_METADATA.routePath,
    toolKey: 'supplier_audit',
    creditsPerCall: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
    schema: ChinaSupplierAuditInputSchema,
    execute: (input) => runtime.supplierAuditService.audit(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Sanctions-Version', result.output.meta.sanctions_snapshot_version);
    },
    extractLogMeta: (result) => ({
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #5: POST /v1/cert-lab-verify (2 credits / $0.24) ---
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

  // --- #6: POST /v1/us-job-posting-compliance (1 credit / $0.12) ---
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

  // --- #7: POST /v1/promo-price-compliance (1 credit / $0.12) ---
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

  // --- #8: POST /v1/app-sdk-privacy-diff (1 credit / $0.12) ---
  registerPaidToolRoute({
    routePath: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
    toolKey: 'app_sdk_privacy_diff',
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

  // --- Stateless Streamable HTTP MCP Endpoint (/mcp) exposing all 8 tools ---
  app.all('/mcp', rateLimitGuard, async (c) => {
    const requestId = c.get('requestId');
    const bearer = extractBearerKey(c);

    let channel: 'apify' | 'stripe_credit' | 'open_dev' = options.apifyChargeFn ? 'apify' : 'open_dev';
    let stripeRawKey: string | undefined;
    let discoveryOnly = false;
    let mcpRequest: Request = c.req.raw;

    if (bearer && bearer.startsWith('ama_live_')) {
      const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
      if (!bal.exists) {
        return c.json({ error: 'INVALID_API_KEY' }, 401);
      }
      if (bal.creditsRemaining < 1) {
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
          ? (creditsPerCall) => {
              const bal = runtime.creditLedger.getBalanceByRawKey(stripeRawKey!);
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
              );
              if (!res.ok) {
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
