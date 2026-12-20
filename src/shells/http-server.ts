import { API_VERSION } from '../core/version.js';
import {
  CitationFreshnessDecisionSchema,
  EntityDomainDecisionSchema,
  JobBoardVerifyDecisionSchema,
  LocalHoursHolidayDecisionSchema,
  OssPackageDecisionSchema,
  SaasPricingDiffDecisionSchema,
  ShopifyDecisionSchema,
} from '../core/decision-schemas.js';
import crypto from 'node:crypto';
import { readRequestBody } from '@modelcontextprotocol/sdk/server/requestBody.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { FacilitatorClient } from '@x402/core/server';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import type { z } from 'zod';
import { buildMcpCollections, publicMatrix } from '../core/matrix.js';
import { getStudioToolCatalog } from '../core/catalog.js';
import { BudgetGuardError } from '../core/cost-guard.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../core/credits.js';
import { compileMcpDescription } from '../core/discoverability.js';
import { logEvent } from '../core/logger.js';
import type { AppRuntime } from '../core/runtime.js';
import { registerMonitorRoutes } from '../monitors/routes.js';
import { registerPortalRoutes } from '../portal/routes.js';
import { buildMcpServerCard } from '../portal/discovery.js';
import { RECIPES, RECIPE_BY_MCP_NAME, compileRecipeMcpDescription } from '../recipes/index.js';
import { relayHeader } from '../recipes/actor-relay.js';
import { webLimiter } from '../kit/workbench.js';
import { registerRecipeRoutes } from '../recipes/routes.js';
import { products } from '../products/registry.js';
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
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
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
  OSS_PACKAGE_HEALTH_SEO_METADATA,
  OssPackageHealthInputSchema,
} from '../tools/oss-package-health-audit/schema.js';
import {
  SAAS_PRICING_DIFF_SEO_METADATA,
  SaasPricingDiffInputSchema,
} from '../tools/saas-pricing-diff/schema.js';
import {
  SHOPIFY_CATALOG_DIFF_SEO_METADATA,
  ShopifyCatalogDiffInputSchema,
} from '../tools/shopify-catalog-diff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
} from '../tools/us-compliance-guard/schema.js';
import type { ApifyPpeCharger } from './apify-entry.js';
import {
  createStudioMcpServer, InsufficientCreditsError, parseEnabledToolsEnv, prepareToolOutput, type ToolPayment,
} from './mcp-server.js';
import {
  applyApifyOpenApiBilling, buildLiveDataOpenApiSpec, buildMonidConnectorManifest,
  buildOpenApiSpec, buildSingleToolOpenApiSpec,
} from './monid-connector.js';
import { registerMcpOAuthRoutes } from './oauth-routes.js';
import { getStripeClaimSealSecret, handleStripeWebhook, STRIPE_CREDIT_PACKS } from './stripe-webhook.js';
import { createX402Middleware } from './x402-middleware.js';

export interface CreateHttpServerOptions {
  x402FacilitatorClient?: FacilitatorClient;
  x402SyncOnStart?: boolean;
  apifyChargeFn?: ApifyPpeCharger;
}

interface RequestEnv {
  Variables: {
    requestId: string;
    validatedToolInput?: unknown;
    billingChannel?: 'x402' | 'apify' | 'stripe_credit' | 'monid' | 'rapidapi' | 'zyla' | 'mcpize' | 'open_dev';
    stripeRawKey?: string;
    onSettlement?: (status: number, charged: boolean) => void;
  };
}

const MAX_JSON_BODY_BYTES = 32 * 1024;
const MAX_MCP_BODY_BYTES = 64 * 1024;
const MCP_ENVELOPE_BYTES = 4096;
const mcpPayloadLimits = new Map(products.map(({ catalog }) => [catalog.mcpName, catalog.maxPayloadBytes]));
const MAX_MCP_CALL_BYTES = Math.max(MAX_MCP_BODY_BYTES, ...mcpPayloadLimits.values()) + MCP_ENVELOPE_BYTES;

// The SDK releases its reader on overflow. Finish the same Web stream before
// replying 413: otherwise the Node adapter can close a reused socket while it
// is still trying to drain the previous request. Never buffer the excess.
async function readGatewayBody(c: Context, limit: number) {
  const body = await readRequestBody(c.req.raw, limit);
  if (!body.tooLarge || !c.req.raw.body) return body;

  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 2_000);
  timer.unref();
  let remaining = 4 * 1024 * 1024;
  try {
    await c.req.raw.body.pipeTo(new WritableStream<Uint8Array>({
      write(chunk) {
        remaining -= chunk.byteLength;
        if (remaining < 0) stop.abort();
      },
    }), { signal: stop.signal, preventCancel: true });
  } catch (error) {
    if (!stop.signal.aborted || error !== stop.signal.reason) throw error;
    // A slow or still larger upload must not keep this connection reusable.
    c.header('Connection', 'close');
  } finally {
    clearTimeout(timer);
  }
  return body;
}

// Share the MCP operation name across transports. Preserve pre-existing #1 debits.
function prepaidRetryKey(mcpName: string, raw?: string): string | undefined {
  const key = raw?.trim();
  if (!key) return undefined;
  // Match /v1/recipes/* and /mcp/recipes{,/:slug} even when a retry changes transport.
  if (RECIPE_BY_MCP_NAME.has(mcpName)) return `recipe:${mcpName}:${key}`;
  return mcpName === TOOL_SEO_METADATA.mcpName ? key : `${mcpName}:${key}`;
}
const MCP_PUBLIC_DISCOVERY_METHODS = new Set([
  'initialize',
  'notifications/initialized',
  'ping',
  'tools/list',
]);

function isPublicMcpDiscoveryPayload(parsed: unknown): boolean {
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

function safeSecretEqual(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(provided.trim(), 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function detectMarketplaceProxyChannel(
  c: Context,
  config: AppRuntime['config'],
): 'rapidapi' | 'zyla' | 'mcpize' | null {
  if (
    safeSecretEqual(c.req.header('x-rapidapi-proxy-secret'), config.auth.rapidApiProxySecret) ||
    safeSecretEqual(c.req.header('x-unitcostlab-rapidapi-secret'), config.auth.rapidApiProxySecret)
  ) {
    return 'rapidapi';
  }
  if (safeSecretEqual(c.req.header('x-zyla-proxy-secret'), config.auth.zylaProxySecret)) {
    return 'zyla';
  }
  if (safeSecretEqual(c.req.header('x-mcpize-proxy-secret'), config.auth.mcpizeProxySecret)) {
    return 'mcpize';
  }
  return null;
}

export function createHttpApp(runtime: AppRuntime, options: CreateHttpServerOptions = {}): Hono<RequestEnv> {
  const app = new Hono<RequestEnv>();
  const { config } = runtime;

  // Keep only fixed-size identifiers for active calls. SQLite remains the
  // authority for completed debits, including those from other processes.
  const executing = new Set<string>();
  function beginPrepaid(keyHash: string, retryKey: string | undefined, canPay: boolean) {
    if (!retryKey) return;
    const id = crypto.createHash('sha256').update(keyHash).update(retryKey).digest('hex');
    if (executing.has(id)) return 'pending';
    if (runtime.creditLedger.hasDebit(keyHash, retryKey)) return 'paid';
    if (!canPay) return;
    executing.add(id);
    return () => { executing.delete(id); };
  }

  const isApify = Boolean(options.apifyChargeFn || process.env.APIFY_IS_AT_HOME === '1' ||
    process.env.ACTOR_WEB_SERVER_PORT || process.env.ACTOR_STANDBY_PORT || process.env.APIFY_CONTAINER_PORT);
  const x402Middleware: MiddlewareHandler | null = !isApify && config.x402.enabled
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
    const decision = checkRate(c, key);
    c.header('X-RateLimit-Remaining', String(decision.remaining));
    if (!decision.allowed) {
      const retrySec = decision.retryAfterSec;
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
  const missingPpe = isApify && !options.apifyChargeFn;
  const enabledTools = parseEnabledToolsEnv(process.env.UNITCOSTLAB_ENABLED_TOOLS);
  const studioCatalog = getStudioToolCatalog(config).filter(t => !enabledTools || enabledTools.has(t.mcpName));
  const recipes = RECIPES.filter(r => !enabledTools || enabledTools.has(r.mcpName));
  // A catalog scan sends an empty POST and a small example to each paid
  // operation. Only unsigned requests that cannot execute a tool qualify.
  // Keep one client-wide bound as well as the normal per-operation ceiling.
  const quotePaths = new Set([...studioCatalog, ...recipes].map(tool => tool.routePath));
  const quoteLimits = x402Middleware && quotePaths.size ? {
    client: webLimiter.createBoundedRateLimiter({
      ...config.rateLimit, maxHits: Math.max(config.rateLimit.maxHits, 2 * quotePaths.size),
    }),
    operation: webLimiter.createBoundedRateLimiter(config.rateLimit),
  } : null;
  const credentialHeaders = ['authorization', 'payment-signature', 'x-payment', relayHeader,
    'x-rapidapi-proxy-secret', 'x-unitcostlab-rapidapi-secret', 'x-zyla-proxy-secret', 'x-mcpize-proxy-secret'];
  function checkRate(c: Context, key: string) {
    const length = Number(c.req.header('content-length') ?? (c.req.raw.body ? Infinity : 0));
    if (!quoteLimits || c.req.method !== 'POST' || !quotePaths.has(c.req.path) ||
        !Number.isSafeInteger(length) || length < 0 || length > 4096 ||
        credentialHeaders.some(name => c.req.header(name) !== undefined)) {
      return runtime.rateLimiter.check(key);
    }
    const client = quoteLimits.client.check(key);
    if (!client.allowed) return client;
    const operation = quoteLimits.operation.check(key + ':' + c.req.path);
    return operation.remaining <= client.remaining ? operation : client;
  }

  const collections = buildMcpCollections(studioCatalog);
  const matrix = publicMatrix(studioCatalog, collections, recipes);
  const studioNames = new Set(matrix.studio_tools);
  const byRoute = new Map(studioCatalog.map(t => [t.routePath, t]));
  const bySlug = new Map(studioCatalog.map(t => [t.slug, t]));
  const singleOpenApiCache = new Map<string, Record<string, unknown>>();
  const openApiDoc = buildOpenApiSpec(config);
  const monidManifest = buildMonidConnectorManifest(config);
  const serverCard = buildMcpServerCard(config.publicBaseUrl, recipes, studioCatalog);
  const descriptions = new Map<string, string>();
  if (enabledTools) {
    // Recompile sibling routing after filtering. A thin Actor may mount just one tool.
    for (const r of recipes) {
      descriptions.set(r.mcpName, compileRecipeMcpDescription(r, studioNames.size === 1 ? 'single' : 'bundle', studioNames));
    }
    for (const t of studioCatalog) {
      descriptions.set(t.mcpName, compileMcpDescription(t, studioNames.size === 1 ? 'single' : 'studio', studioNames));
    }
    const paths = openApiDoc.paths as Record<string, { post?: { operationId: string; description: string } }>;
    for (const [path, { post }] of Object.entries(paths)) {
      if (!post) continue;
      const desc = descriptions.get(post.operationId);
      if (desc) post.description = desc;
      else delete paths[path];
    }
    const endpoints = monidManifest.endpoints as { id: string; description: string }[];
    monidManifest.endpoints = endpoints.filter(e => studioNames.has(e.id))
      .map(e => ({ ...e, description: descriptions.get(e.id)! }));
    monidManifest.recommended_mcp_endpoint = serverCard.endpoint;
  }
  if (isApify) {
    applyApifyOpenApiBilling(openApiDoc);
    monidManifest.auth = { type: 'bearer', header: 'Authorization' };
    for (const endpoint of monidManifest.endpoints as Record<string, unknown>[]) {
      delete endpoint.retry_policy;
      delete endpoint.errors;
    }
  }
  const liveDataDoc = buildLiveDataOpenApiSpec(config, openApiDoc);
  const publicPortal = !isApify && !enabledTools;

  async function prepareActorPayment(c: Context, toolName: string, count: number, rpcId?: string | number) {
    const charger = options.apifyChargeFn!;
    const actorRequestId = c.req.header('x-actor-request-id')?.trim() || undefined;
    // X-Request-Id is caller-controlled tracing data. Only the platform's ID
    // identifies a chargeable request. Preserve the type of the JSON-RPC ID.
    const requestId = actorRequestId
      ? crypto.createHash('sha256').update(JSON.stringify([actorRequestId, toolName, rpcId])).digest('hex')
      : crypto.randomUUID();
    const reserved = await charger.reserve?.(count);
    return {
      release: reserved?.release,
      charge: result => (reserved?.charge ?? charger)({
        eventName: APIFY_PPE_EVENT_NAME, count, requestId, actorRequestId, result,
      }),
    } satisfies ToolPayment;
  }

  const healthPayload = () => ({
    status: 'ok',
    service: 'agent-meta-api-studio',
    version: API_VERSION,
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
    recipes_live: recipes.map((recipe) => recipe.routePath),
    billing: {
      credit_unit_usd: CREDIT_UNIT_USD,
      ledger_unit_version: runtime.creditLedger.getLedgerUnitVersion(),
      apify_ppe_event: APIFY_PPE_EVENT_NAME,
    },
    channels: {
      x402_enabled: Boolean(x402Middleware),
      x402_network: config.x402.network,
      stripe_webhook_configured: !isApify && Boolean(config.auth.stripeWebhookSecret),
      apify_ppe_enabled: Boolean(options.apifyChargeFn),
      ...(recipes.length && { mcp_recipes: '/mcp/recipes', recipes: '/v1/recipes' }),
      mcp_streamable_http: '/mcp',
      mcp_server_card: '/.well-known/mcp/server-card.json',
      live_data_openapi: '/openapi/live-data.json',
      mcp_index: '/mcp-index.json',
      monid_connector: '/monid-connector.json',
      ...(publicPortal && { monitors: '/v1/monitors' }),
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
      version: API_VERSION,
      brand_scope:
        'Domain-agnostic Meta-API studio for AI agents and automated backends; each endpoint defines its own domain, target audience, and task.',
      website: 'https://unitcostlab.com',
      docs: {
        ...(recipes.length && {
          mcp_recipes: `${config.publicBaseUrl}/mcp/recipes`,
          recipes_catalog: `${config.publicBaseUrl}/v1/recipes`,
          recipes_openapi: `${config.publicBaseUrl}/openapi/recipes.json`,
          recipes_monid_connector: `${config.publicBaseUrl}/monid-recipes-connector.json`,
        }),
        ...(publicPortal && {
          portal: `${config.publicBaseUrl}/`,
          recipes_directory: `${config.publicBaseUrl}/recipes`,
          tools_directory: `${config.publicBaseUrl}/tools`,
          reference: `${config.publicBaseUrl}/docs`,
          pricing: `${config.publicBaseUrl}/pricing`,
        }),
        mcp_server_card: `${config.publicBaseUrl}/.well-known/mcp/server-card.json`,
        live_data_openapi: `${config.publicBaseUrl}/openapi/live-data.json`,
        llms_txt: `${config.publicBaseUrl}/llms.txt`,
        openapi: `${config.publicBaseUrl}/openapi.json`,
        monid_connector: `${config.publicBaseUrl}/monid-connector.json`,
        mcp_streamable_http: `${config.publicBaseUrl}/mcp`,
        mcp_index: `${config.publicBaseUrl}/mcp-index.json`,
        mcp_collections: matrix.collections,
        ...(!isApify && {
          ...(publicPortal && { monitors: `${config.publicBaseUrl}/v1/monitors` }),
          account_balance: `${config.publicBaseUrl}/v1/account/balance`,
          ...(publicPortal && { checkout_claim: `${config.publicBaseUrl}/checkout/success` }),
        }),
        health: `${config.publicBaseUrl}/healthz`,
      },
      billing: isApify ? {
        credit_unit_usd: CREDIT_UNIT_USD,
        apify_ppe_event: APIFY_PPE_EVENT_NAME,
        enabled: Boolean(options.apifyChargeFn),
      } : {
        credit_unit_usd: CREDIT_UNIT_USD,
        x402: {
          enabled: config.x402.enabled,
          network: config.x402.network,
          asset: 'USDC',
          pricing: 'per_operation',
        },
        stripe_prepaid_packs: packs,
      },
      recipes: recipes.map((recipe) => ({
        id: recipe.id,
        method: 'POST',
        path: recipe.routePath,
        ...(publicPortal && { page_url: `${config.publicBaseUrl}/recipes/${recipe.slug}` }),
        openapi_url: `${config.publicBaseUrl}/openapi/recipes/${recipe.slug}.json`,
        mcp_url: `${config.publicBaseUrl}/mcp/recipes/${recipe.slug}`,
        mcp_tool: recipe.mcpName,
        title: recipe.title,
        description: descriptions.get(recipe.mcpName) ?? recipe.description,
        credits_per_call: recipe.creditsPerCall,
        price_usd: recipe.priceUsd,
        upstream_cost_cap_usd: recipe.upstreamCostCapUsd,
        required_ingredients: [...recipe.requiredIngredients],
        optional_ingredients: [...recipe.optionalIngredients],
        free_sources: [...recipe.freeSources],
        billing: isApify ? ['apify_ppe'] : ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
      })),
      endpoints: studioCatalog.map((tool) => ({
        index: tool.index,
        method: 'POST',
        path: tool.routePath,
        ...(publicPortal && { page_url: `${config.publicBaseUrl}/tools/${tool.slug}` }),
        openapi_url: `${config.publicBaseUrl}/openapi/${tool.slug}.json`,
        mcp_url: `${config.publicBaseUrl}/mcp/${tool.slug}`,
        mcp_tool: tool.mcpName,
        title: tool.title,
        description: descriptions.get(tool.mcpName) ?? tool.description,
        tags: [...tool.tags],
        domain: tool.domain,
        audience: tool.audience,
        matrix_group: tool.matrixGroup,
        credits_per_call: tool.creditsPerCall,
        price_usd: tool.priceUsd,
        billing: isApify ? ['apify_ppe'] : ['x402_base_usdc', 'stripe_prepaid_credits', 'apify_ppe', 'monid'],
      })),
    };
  };

  // --- Portal Website, SEO/GEO/WebMCP Discovery, Markdown Negotiation & Checkout Receipt ---
  app.get('/mcp-index.json', c => c.json(matrix));
  app.get('/.well-known/mcp/server-card.json', c => c.json(serverCard));
  if (publicPortal) {
    registerPortalRoutes(app, runtime, buildRootDiscoveryJson, { openApiDoc, monidManifest }, studioCatalog, matrix.collections);
  } else {
    // A scoped deployment cannot advertise unmounted tools through the full website.
    app.get('/', c => c.json(buildRootDiscoveryJson()));
    app.get('/llms.txt', c => c.text([
      '# UnitCostLab',
      ...serverCard.remotes.map(remote => '- MCP: ' + remote.url),
      '- OpenAPI: ' + serverCard.openapi,
      ...[...recipes, ...studioCatalog].map(t => `- ${t.mcpName}: ${t.title} (POST ${t.routePath}, $${t.priceUsd.toFixed(2)})`),
    ].join('\n')));
  }

  app.get('/health', (c) => c.json(healthPayload()));
  app.get('/healthz', (c) => c.json(healthPayload()));

  // Mount recipes before wildcard /openapi/:file, /mcp/:slug and OAuth /:slug routes.
  if (recipes.length) registerRecipeRoutes(app, runtime, {
    liveX402: !options.x402FacilitatorClient && config.nodeEnv === 'production',
    rateLimitGuard,
    x402Middleware,
    isApify,
    missingPpe,
    apifyChargeFn: options.apifyChargeFn,
    beginPrepaid,
    prepareActorPayment,
    detectMarketplaceProxyChannel,
    extractBearerKey,
    readGatewayBody,
  });

  app.get('/openapi.json', (c) => c.json(openApiDoc));
  app.get('/openapi/live-data.json', (c) => c.json(liveDataDoc));
  app.get('/openapi/:file', (c) => {
    const file = c.req.param('file');
    if (!file.endsWith('.json')) {
      return c.json({ error: 'NOT_FOUND' }, 404);
    }
    const slug = file.slice(0, -5);
    if (!bySlug.has(slug)) {
      return c.json({ error: 'TOOL_NOT_FOUND', slug }, 404);
    }
    let spec = singleOpenApiCache.get(slug);
    if (!spec) {
      const built = buildSingleToolOpenApiSpec(config, slug, openApiDoc);
      if (!built) return c.json({ error: 'TOOL_NOT_FOUND', slug }, 404);
      singleOpenApiCache.set(slug, built);
      spec = built;
    }
    return c.json(spec);
  });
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
      recipes: runtime.creditLedger.recipeMetrics.snapshot(RECIPES),
      caches: {
        classification: runtime.classificationCache.stats(),
        cpsc_recalls: runtime.recallCache.stats(),
        supplier_audit: runtime.supplierAuditCache.stats(),
        fda_cert: runtime.fdaCertCache.stats(),
        entity_domain: runtime.entityDomainCache.stats(),
        oss_package: runtime.ossPackageCache.stats(),
        shopify_catalog: { enabled: false, reason: 'live_inventory' },
        web_snapshots: runtime.webSnapshotCache.stats(),
        ats_boards: runtime.atsBoardCache.stats(),
        holiday_calendars: runtime.holidayCalendarCache.stats(),
        recipes: runtime.recipeCache.stats(),
      },
      hts_records: runtime.htsStore.meta.recordCount,
      sanctions_records: runtime.sanctionsStore.totalEntries,
    });
  });

  // --- Stripe Webhook (workbench_kit @website/payment HMAC verification) ---
  if (!isApify) app.post('/webhooks/stripe', (c) => handleStripeWebhook(c, runtime));

  // --- Prepaid Account Balance Check (always free, requires Bearer ama_live_...) ---
  if (!isApify) app.get('/v1/account/balance', rateLimitGuard, (c) => {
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
  if (!isApify) app.post('/v1/checkout/claim', rateLimitGuard, async (c) => {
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
          ...(recipes.length && { mcp_recipes: `${config.publicBaseUrl}/mcp/recipes` }),
          live_data_openapi: `${config.publicBaseUrl}/openapi/live-data.json`,
          ...Object.fromEntries(recipes.map(r => [r.mcpName, config.publicBaseUrl + r.routePath])),
          rest: `${config.publicBaseUrl}${TOOL_SEO_METADATA.routePath}`,
          compliance_guard: `${config.publicBaseUrl}${COMPLIANCE_GUARD_SEO_METADATA.routePath}`,
          supplier_audit: `${config.publicBaseUrl}${SUPPLIER_AUDIT_SEO_METADATA.routePath}`,
          cert_lab_verify: `${config.publicBaseUrl}${CERT_LAB_VERIFY_SEO_METADATA.routePath}`,
          entity_domain_consistency: `${config.publicBaseUrl}${ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath}`,
          oss_package_health_audit: `${config.publicBaseUrl}${OSS_PACKAGE_HEALTH_SEO_METADATA.routePath}`,
          shopify_catalog_diff: `${config.publicBaseUrl}${SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath}`,
          saas_pricing_diff: `${config.publicBaseUrl}${SAAS_PRICING_DIFF_SEO_METADATA.routePath}`,
          job_board_verify: `${config.publicBaseUrl}${JOB_BOARD_VERIFY_SEO_METADATA.routePath}`,
          citation_freshness_check: `${config.publicBaseUrl}${CITATION_FRESHNESS_SEO_METADATA.routePath}`,
          local_hours_holiday_check: `${config.publicBaseUrl}${LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath}`,
          ...Object.fromEntries(products.map(({ catalog }) =>
            [catalog.mcpName, config.publicBaseUrl + catalog.routePath])),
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
    setExtraHeaders?: (response: { header(name: string, value: string): void }, result: TResult) => void;
    extractLogMeta?: (result: TResult) => Record<string, unknown>;
  }) {
    const tool = byRoute.get(params.routePath);
    if (!tool) return;
    const maxBodyBytes = params.maxBodyBytes ?? MAX_JSON_BODY_BYTES;
    app.post(
      params.routePath,
      // Stage 1: Rate limit
      rateLimitGuard,
      // Stage 2: Body size + JSON parse + Zod pre-validation BEFORE any 402/auth gate (400 = ZERO CHARGE)
      async (c, next) => {
        let rawJson: unknown;
        try {
          const body = await readGatewayBody(c, maxBodyBytes);
          if (body.tooLarge) {
            runtime.recordMetric({ status: 413, tool: params.toolKey, charged: false });
            return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: maxBodyBytes }, 413);
          }
          rawJson = JSON.parse(body.text);
          // The payment adapter may read the validated request again.
          if (x402Middleware) c.req.raw = new Request(c.req.raw, { body: body.text });
        } catch {
          runtime.recordMetric({ status: 400, tool: params.toolKey, charged: false });
          return c.json({ error: 'INVALID_JSON', message: 'Request body must be valid JSON' }, 400);
        }

        const parsed = params.schema.safeParse(rawJson);
        if (!parsed.success) {
          runtime.recordMetric({ status: 400, tool: params.toolKey, charged: false });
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

        if (isApify && bearer?.startsWith('ama_live_')) {
          runtime.recordMetric({ status: 401, channel: 'apify', tool: params.toolKey, charged: false });
          return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
        }
        if (missingPpe) {
          runtime.recordMetric({ status: 503, channel: 'apify', tool: params.toolKey, charged: false });
          return c.json({ error: 'APIFY_BILLING_UNAVAILABLE', charged: false }, 503);
        }
        if (bearer && bearer.startsWith('ama_live_')) {
          const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
          if (!bal.exists) {
            runtime.recordMetric({ status: 401, channel: 'stripe_credit', tool: params.toolKey, charged: false });
            return c.json({ error: 'INVALID_API_KEY' }, 401);
          }
          const idem = prepaidRetryKey(tool.mcpName, c.req.header('idempotency-key'));
          const release = beginPrepaid(bal.keyHash, idem, bal.creditsRemaining >= params.creditsPerCall);
          if (typeof release === 'string') {
            runtime.recordMetric({ status: 409, channel: 'stripe_credit', tool: params.toolKey, charged: false });
            return c.json({
              error: 'DUPLICATE_IDEMPOTENCY_KEY', credits_remaining: bal.creditsRemaining,
              charged: false, in_progress: release === 'pending',
            }, 409);
          }
          if (bal.creditsRemaining < params.creditsPerCall) {
            runtime.recordMetric({ status: 402, channel: 'stripe_credit', tool: params.toolKey, charged: false });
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
          try {
            await next();
          } finally {
            release?.();
          }
          return;
        }

        if (options.apifyChargeFn) {
          c.set('billingChannel', 'apify');
          await next();
          return;
        }

        if (!isApify) {
          const proxyChannel = detectMarketplaceProxyChannel(c, config);
          if (proxyChannel) {
            c.set('billingChannel', proxyChannel);
            await next();
            return;
          }
        }

        if (x402Middleware) {
          c.set('billingChannel', 'x402');
          // The SDK may replace a successful calculation with a failed
          // settlement response. Count only the final result.
          const response = await x402Middleware(c, next);
          const final = response ?? c.res;
          const onSettlement = c.get('onSettlement');
          if (onSettlement) onSettlement(final.status, final.ok && final.headers.has('payment-response'));
          else if (final.status === 402) {
            // An unpaid challenge stops before the execution/settlement callback.
            runtime.recordMetric({ status: 402, channel: 'x402', tool: params.toolKey, charged: false });
          }
          return response;
        }

        if (config.auth.required) {
          runtime.recordMetric({ status: 401, tool: params.toolKey, charged: false });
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
      // Stage 4 & 5: Prepare a deliverable response before committing payment.
      async (c) => {
        const requestId = c.get('requestId');
        const input = c.get('validatedToolInput') as TInput;
        const channel = c.get('billingChannel') ?? 'open_dev';
        let payment: Awaited<ReturnType<typeof prepareActorPayment>> | undefined;

        try {
          if (channel === 'apify') payment = await prepareActorPayment(c, tool.mcpName, params.creditsPerCall);
          const result = await params.execute(input);
          const { text, decision } = prepareToolOutput(result.output, params.outputSchema);
          const logMeta = params.extractLogMeta?.(result);
          const success = c.body(text, 200, { 'Content-Type': 'application/json' });
          success.headers.set('X-Upstream-Cost-Usd', result.upstreamCostUsd.toFixed(6));
          if (decision) success.headers.set('X-Release-Decision', decision);
          success.headers.set('X-Billing-Channel', channel);
          params.setExtraHeaders?.({ header: (name, value) => success.headers.set(name, value) }, result);

          let charged = false;
          if (channel === 'stripe_credit') {
            const rawKey = c.get('stripeRawKey')!;
            const debit = runtime.creditLedger.debitCreditsByRawKey(
              rawKey,
              params.creditsPerCall,
              requestId,
              `api_debit:${params.toolKey}`,
              prepaidRetryKey(tool.mcpName, c.req.header('idempotency-key')),
            );
            if (!debit.ok) {
              const status = debit.reason === 'DUPLICATE_IDEMPOTENCY_KEY' ? 409 : 402;
              runtime.recordMetric({ status, channel, tool: params.toolKey, charged: false });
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
            success.headers.set('X-Credits-Remaining', String(debit.creditsRemaining));
            success.headers.set('X-Credits-Charged', String(params.creditsPerCall));
          } else if (payment) {
            await payment.charge(result);
            charged = true;
          } else if (channel === 'rapidapi' || channel === 'zyla' || channel === 'mcpize') {
            charged = true;
          }

          const recordOutcome = (status: number, paid: boolean) => {
            runtime.recordMetric({
              status,
              channel,
              tool: params.toolKey,
              charged: paid,
              upstreamCostUsd: result.upstreamCostUsd,
            });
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
              ...logMeta,
            });
          };
          // A Monid tracing header alone is not payment confirmation.
          if (channel === 'x402') c.set('onSettlement', recordOutcome);
          else recordOutcome(200, charged);

          return success;
        } catch (err) {
          if (err instanceof DomainNotFoundError) {
            const charged = err.code === 'APIFY_CHARGE_UNCONFIRMED' ? undefined : false;
            runtime.recordMetric({ status: err.httpStatus, channel, tool: params.toolKey, charged });
            logEvent({
              level: 'warn',
              event: `${params.toolKey}_domain_error`,
              request_id: requestId,
              channel,
              route: params.routePath,
              status: err.httpStatus,
              charged,
              error_code: err.code,
            });
            return c.json({ error: err.code, message: err.message, charged: charged ?? null }, err.httpStatus as 400 | 402 | 503);
          }

          const errorCode = err instanceof BudgetGuardError ? err.code : 'UPSTREAM_UNAVAILABLE';
          const message = err instanceof Error ? err.message : 'Service temporarily unavailable';
          runtime.recordMetric({ status: 503, channel, tool: params.toolKey, charged: false });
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
        } finally {
          payment?.release?.();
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

  // --- #13: POST /v1/saas-pricing-diff (5 credits / $0.05) ---
  registerPaidToolRoute({
    routePath: SAAS_PRICING_DIFF_SEO_METADATA.routePath,
    toolKey: 'saas_pricing_diff',
    creditsPerCall: SAAS_PRICING_DIFF_SEO_METADATA.creditsPerCall,
    maxBodyBytes: 192 * 1024,
    schema: SaasPricingDiffInputSchema,
    outputSchema: SaasPricingDiffDecisionSchema,
    execute: (input) => runtime.saasPricingDiffService.diff(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Cache', result.output.meta.cache_hit ? 'HIT' : 'MISS');
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      mode: result.output.meta.mode,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #14: POST /v1/job-board-verify (6 credits / $0.06) ---
  registerPaidToolRoute({
    routePath: JOB_BOARD_VERIFY_SEO_METADATA.routePath,
    toolKey: 'job_board_verify',
    creditsPerCall: JOB_BOARD_VERIFY_SEO_METADATA.creditsPerCall,
    maxBodyBytes: 192 * 1024,
    schema: JobBoardVerifyInputSchema,
    outputSchema: JobBoardVerifyDecisionSchema,
    execute: (input) => runtime.jobBoardVerifyService.verify(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Cache', result.output.meta.cache_hit ? 'HIT' : 'MISS');
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      verification_source: result.output.meta.verification_source,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #17: POST /v1/citation-freshness-check (5 credits / $0.05) ---
  registerPaidToolRoute({
    routePath: CITATION_FRESHNESS_SEO_METADATA.routePath,
    toolKey: 'citation_freshness_check',
    creditsPerCall: CITATION_FRESHNESS_SEO_METADATA.creditsPerCall,
    maxBodyBytes: 192 * 1024,
    schema: CitationFreshnessInputSchema,
    outputSchema: CitationFreshnessDecisionSchema,
    execute: (input) => runtime.citationFreshnessService.check(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
    },
    extractLogMeta: (result) => ({
      overall_verdict: result.output.overall_verdict,
      live_fetches: result.output.meta.live_fetches_executed,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  // --- #18: POST /v1/local-hours-holiday-check (3 credits / $0.03) ---
  registerPaidToolRoute({
    routePath: LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath,
    toolKey: 'local_hours_holiday_check',
    creditsPerCall: LOCAL_HOURS_HOLIDAY_SEO_METADATA.creditsPerCall,
    maxBodyBytes: 192 * 1024,
    schema: LocalHoursHolidayInputSchema,
    outputSchema: LocalHoursHolidayDecisionSchema,
    execute: (input) => runtime.localHoursHolidayService.check(input),
    setExtraHeaders: (c, result) => {
      c.header('X-Rules-Version', result.output.meta.rules_version);
      c.header('X-Cache', result.output.meta.cache_hit ? 'HIT' : 'MISS');
    },
    extractLogMeta: (result) => ({
      verdict: result.output.verdict,
      holiday_source: result.output.meta.holiday_source,
      latency_ms: result.output.meta.latency_ms,
    }),
  });

  for (const product of products) {
    const { routePath, mcpName, creditsPerCall, maxPayloadBytes } = product.catalog;
    registerPaidToolRoute({
      routePath,
      toolKey: mcpName,
      creditsPerCall,
      maxBodyBytes: maxPayloadBytes,
      schema: product.inputSchema,
      outputSchema: product.outputSchema,
      execute: input => product.execute(runtime, input),
    });
  }

  // --- Stateless Streamable HTTP MCP Endpoint (/mcp and per-tool /mcp/:slug) ---
  async function handleMcpRequest(c: Context<RequestEnv>, path = '/mcp', scopedEnabledTools = studioNames) {
    const requestId = c.get('requestId');
    const bearer = extractBearerKey(c);
    const idem = c.req.header('idempotency-key')?.trim();
    const proxyChannel = !isApify ? detectMarketplaceProxyChannel(c, config) : null;
    const mcpResourceMetadataUrl = `${config.publicBaseUrl}/.well-known/oauth-protected-resource${path}`;

    let channel: 'apify' | 'stripe_credit' | 'mcpize' | 'open_dev' = options.apifyChargeFn
      ? 'apify'
      : proxyChannel === 'mcpize'
        ? 'mcpize'
        : 'open_dev';
    let stripeRawKey: string | undefined;
    const discoveryOnly =
      missingPpe || (config.auth.required && !options.apifyChargeFn && channel !== 'mcpize' && !bearer);
    let parsedBody: unknown;
    let exhaustedKeyHash: string | undefined;

    if (bearer && bearer.startsWith('ama_live_')) {
      if (isApify) {
        runtime.recordMetric({ status: 401, channel: 'apify', charged: false });
        return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
      }
      const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
      if (!bal.exists) {
        runtime.recordMetric({ status: 401, charged: false });
        if (!isApify) c.header('WWW-Authenticate', `Bearer resource_metadata="${mcpResourceMetadataUrl}"`);
        return c.json({ error: 'INVALID_API_KEY' }, 401);
      }
      if (bal.creditsRemaining < 1) exhaustedKeyHash = bal.keyHash;
      channel = 'stripe_credit';
      stripeRawKey = bearer;
    } else if (bearer && config.auth.required && !options.apifyChargeFn && channel !== 'mcpize') {
      runtime.recordMetric({ status: 401, charged: false });
      if (!isApify) c.header('WWW-Authenticate', `Bearer resource_metadata="${mcpResourceMetadataUrl}"`);
      return c.json({ error: 'INVALID_API_KEY' }, 401);
    }

    // Read once with the SDK's streaming bound. Only a known, single tools/call
    // gets the extra space for its arguments and JSON-RPC envelope.
    const maxRequestBodySize = discoveryOnly ? MAX_MCP_BODY_BYTES : MAX_MCP_CALL_BYTES;
    const tooLarge = (limit: number, tool?: string) => {
      runtime.recordMetric({ status: 413, channel, tool, charged: false });
      return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: limit }, 413);
    };
    if (c.req.method === 'POST') {
      try {
        const body = await readGatewayBody(c, maxRequestBodySize);
        if (body.tooLarge) return tooLarge(maxRequestBodySize);
        parsedBody = JSON.parse(body.text);
        const bytes = Buffer.byteLength(body.text);
        if (bytes > MAX_MCP_BODY_BYTES) {
          const rpc = parsedBody as { method?: string; params?: { name?: string; arguments?: unknown } } | null;
          const name = rpc?.method === 'tools/call' && rpc.params?.name;
          const limit = name && scopedEnabledTools.has(name) && mcpPayloadLimits.get(name);
          if (!name || !limit) return tooLarge(MAX_MCP_BODY_BYTES);
          if (bytes > limit + MCP_ENVELOPE_BYTES || Buffer.byteLength(JSON.stringify(rpc?.params?.arguments ?? {})) > limit) {
            return tooLarge(limit, name);
          }
        }
      } catch {
        runtime.recordMetric({ status: 400, channel, charged: false });
        return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: Invalid JSON' } }, 400);
      }
    }
    if (discoveryOnly && !isPublicMcpDiscoveryPayload(parsedBody)) {
      if (missingPpe) {
        runtime.recordMetric({ status: 503, channel: 'apify', charged: false });
        return c.json({ error: 'APIFY_BILLING_UNAVAILABLE', charged: false }, 503);
      }
      runtime.recordMetric({ status: 401, charged: false });
      if (!isApify) c.header('WWW-Authenticate', `Bearer resource_metadata="${mcpResourceMetadataUrl}"`);
      return c.json({
        error: 'AUTH_REQUIRED',
        message: 'Provide Authorization: Bearer ama_live_... or complete OAuth 2.1 authorization to execute MCP tools. initialize and tools/list are publicly discoverable.',
      }, 401);
    }
    if (Array.isArray(parsedBody)) {
      // The SDK correlates replies by ID. Duplicates would drop a paid reply.
      const ids = new Set<string | number>();
      for (const rpc of parsedBody) {
        if (typeof rpc?.id !== 'string' && typeof rpc?.id !== 'number') continue;
        if (ids.has(rpc.id)) {
          runtime.recordMetric({ status: 400, channel, charged: false });
          return c.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Duplicate request ID in batch' } }, 400);
        }
        ids.add(rpc.id);
      }
    }
    if (exhaustedKeyHash && !isPublicMcpDiscoveryPayload(parsedBody)) {
      // Check only the requested operation. A retry may have consumed the final credit.
      const rpc = parsedBody as { method?: string; params?: { name?: string } } | null;
      const name = rpc?.method === 'tools/call' && rpc.params?.name;
      const retry = name && scopedEnabledTools.has(name) && prepaidRetryKey(name, idem);
      if (!retry || !runtime.creditLedger.hasDebit(exhaustedKeyHash, retry)) {
        runtime.recordMetric({ status: 402, channel, charged: false });
        return c.json({ error: 'INSUFFICIENT_CREDITS', credits_remaining: 0 }, 402);
      }
    }

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize,
    });

    // Only canonical catalog paths reach this handler. Never persist client
    // identifiers, query strings or raw requests in the acquisition counters.
    const entry = runtime.metrics.mcpByEntry[path] ??= { lists: 0, successes: 0, charged: 0 };
    const mcpServer = createStudioMcpServer(runtime, {
      entry,
      channel,
      discoveryOnly,
      enabledTools: scopedEnabledTools,
      serverName: path === '/mcp' ? 'agent-meta-api-studio' : 'unitcostlab-' + path.slice(5).replaceAll('/', '-'),
      onPreCheckCredits:
        channel === 'stripe_credit' && stripeRawKey
          ? (creditsPerCall, toolName) => {
              const bal = runtime.creditLedger.getBalanceByRawKey(stripeRawKey!);
              const retryKey = prepaidRetryKey(toolName, idem);
              const release = beginPrepaid(bal.keyHash, retryKey, bal.exists && bal.creditsRemaining >= creditsPerCall);
              if (release === 'pending') {
                throw new DomainNotFoundError('DUPLICATE_IDEMPOTENCY_KEY', 'An operation with this key is still in progress. No additional debit.', 409);
              }
              if (release === 'paid') {
                throw new DomainNotFoundError('DUPLICATE_IDEMPOTENCY_KEY', 'Already charged for this idempotency key. No additional debit.', 409);
              }
              if (!bal.exists || bal.creditsRemaining < creditsPerCall) {
                throw new InsufficientCreditsError(
                  `Requires ${creditsPerCall} credit(s); remaining balance is ${bal.creditsRemaining}.`,
                );
              }
              return { release };
            }
          : channel === 'apify'
            ? (count, tool, rpcId) => prepareActorPayment(c, tool, count, rpcId)
            : undefined,
      onPostSuccessCharge:
        channel === 'stripe_credit' && stripeRawKey
          ? ({ toolName, creditsPerCall, result }) => {
              const recipe = RECIPE_BY_MCP_NAME.get(toolName);
              const res = runtime.creditLedger.debitCreditsByRawKey(
                stripeRawKey!,
                creditsPerCall,
                requestId,
                recipe ? `mcp_recipe:${toolName}` : `mcp:${toolName}`,
                prepaidRetryKey(toolName, idem),
                recipe ? { recipeId: recipe.id, result } : undefined,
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
          : undefined,
    });

    try {
      await mcpServer.connect(transport);
      return await transport.handleRequest(c.req.raw, { parsedBody });
    } finally {
      await mcpServer.close().catch(() => undefined);
    }
  }

  app.all('/mcp', rateLimitGuard, (c) => handleMcpRequest(c));
  for (const [path, collection] of collections) {
    app.all(path, rateLimitGuard, c => handleMcpRequest(c, path, collection.names));
  }
  app.all('/mcp/:slug', rateLimitGuard, (c) => {
    const slug = c.req.param('slug');
    const tool = bySlug.get(slug);
    if (!tool) {
      return c.json({ error: 'TOOL_NOT_FOUND', slug }, 404);
    }
    return handleMcpRequest(c, '/mcp/' + tool.slug, new Set([tool.mcpName]));
  });

  if (!isApify) {
    registerMcpOAuthRoutes(app, runtime, bySlug, runtime.oauthStores, collections);
    registerMonitorRoutes(app, runtime, rateLimitGuard);
  }
  return app;
}
