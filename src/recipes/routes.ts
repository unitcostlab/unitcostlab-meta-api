import { actorVerifier, relayHeader } from './actor-relay.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ListToolsRequestSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { decodePaymentResponseHeader } from '@x402/core/http';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';
import { BudgetGuardError } from '../core/cost-guard.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import { logEvent } from '../core/logger.js';
import type { RecipeMetric } from '../core/recipe-metrics.js';
import type { AppRuntime } from '../core/runtime.js';
import { API_VERSION } from '../core/version.js';
import type { ApifyPpeCharger } from '../shells/apify-entry.js';
import { applyApifyOpenApiBilling } from '../shells/monid-connector.js';
import {
  InsufficientCreditsError,
  parseEnabledToolsEnv,
  prepareToolOutput,
  type ToolPayment,
} from '../shells/mcp-server.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import {
  buildRecipesCatalogResponse,
  buildRecipesMonidManifest,
  buildRecipesOpenApiSpec,
  compileRecipeMcpDescription,
  compileRecipeMcpInstructions,
  recipeInputJsonSchema,
  recipeOutputJsonSchema,
  RECIPES,
  type RecipeDefinition,
  type RecipeExecutionSummary,
} from './index.js';

const MAX_RECIPE_BODY_BYTES = 32 * 1024;
const MAX_RECIPE_MCP_BYTES = 64 * 1024;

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

export interface RecipeRouteEnv {
  Variables: {
    requestId: string;
    validatedToolInput?: unknown;
    actorRelay?: boolean;
    billingChannel?: 'x402' | 'apify' | 'stripe_credit' | 'monid' | 'rapidapi' | 'zyla' | 'mcpize' | 'open_dev';
    stripeRawKey?: string;
    onSettlement?: (status: number, charged: boolean, paymentResponse?: string | null) => void;
  };
}

export interface RecipeRoutesDeps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rateLimitGuard: MiddlewareHandler<any>;
  x402Middleware: MiddlewareHandler | null;
  liveX402?: boolean;
  isApify: boolean;
  missingPpe: boolean;
  apifyChargeFn?: ApifyPpeCharger;
  beginPrepaid: (
    keyHash: string,
    retryKey: string | undefined,
    canPay: boolean,
  ) => 'pending' | 'paid' | (() => void) | undefined;
  prepareActorPayment: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    c: Context<any>,
    toolName: string,
    count: number,
    rpcId?: string | number,
  ) => Promise<ToolPayment>;
  detectMarketplaceProxyChannel: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    c: Context<any>,
    config: AppRuntime['config'],
  ) => 'rapidapi' | 'zyla' | 'mcpize' | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extractBearerKey: (c: Context<any>) => string | null;
  readGatewayBody: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    c: Context<any>,
    limit: number,
  ) => Promise<{ tooLarge: true } | { tooLarge: false; text: string }>;
}

function recipeRetryKey(mcpName: string, raw?: string): string | undefined {
  const key = raw?.trim();
  return key ? `recipe:${mcpName}:${key}` : undefined;
}

// Keep attribution request-local. A later ingredient or validation can fail
// after an earlier ingredient has already been paid for.
function recipeAttempt(runtime: AppRuntime, recipe: RecipeDefinition, channel: NonNullable<RecipeRouteEnv['Variables']['billingChannel']>) {
  let result: RecipeExecutionSummary | undefined;
  let observedMicro = 0;
  let finished = false;
  const runner = runtime.recipeRunner;
  return {
    async execute(input: unknown) {
      const scoped: AppRuntime = runner ? {
        ...runtime,
        recipeRunner: Object.assign(
          async (id: Parameters<typeof runner>[0], params: Parameters<typeof runner>[1]) => {
            const receipt = await runner(id, params);
            const micro = Math.round(receipt.usd * 1e6);
            if (finished) runtime.creditLedger.recipeMetrics.recordLateCost(recipe.id, micro);
            else if (Number.isSafeInteger(micro) && micro > 0) observedMicro += micro;
            return receipt;
          },
          { enabledIngredients: runner.enabledIngredients },
        ),
      } : runtime;
      result = await recipe.execute(scoped, input);
      return result;
    },
    finish(status: number, charged: boolean | null = false, x402?: RecipeMetric['x402']) {
      finished = true;
      const partialCostUsd = observedMicro / 1e6;
      runtime.recordMetric({
        status, channel, tool: recipe.mcpName, charged: charged ?? undefined,
        upstreamCostUsd: result?.upstreamCostUsd ?? partialCostUsd,
      });
      // Successful credit deliveries are already part of the debit transaction.
      if (channel === 'stripe_credit' && charged) return;
      runtime.creditLedger.recipeMetrics.recordAfterDelivery({
        recipeId: recipe.id, status, channel, result, partialCostUsd, x402, settlementUnknown: charged === null,
      });
    },
  };
}

function settlementReceipt(header?: string | null) {
  if (!header) return undefined;
  try {
    return decodePaymentResponseHeader(header);
  } catch {
    // Malformed receipts cannot substantiate revenue.
    return undefined;
  }
}

function createRecipesMcpServer(
  runtime: AppRuntime,
  recipes: readonly RecipeDefinition[],
  options: {
    channel: 'apify' | 'stripe_credit' | 'mcpize' | 'open_dev';
    discoveryOnly: boolean;
    serverName: string;
    entry: { lists: number; successes: number; charged: number };
    onPreCheckCredits?: (
      creditsPerCall: number,
      toolName: string,
      requestId: string | number,
    ) => void | ToolPayment | Promise<ToolPayment>;
    onPostSuccessCharge?: (info: {
      toolName: string;
      creditsPerCall: number;
      recipeId: string;
      result: RecipeExecutionSummary;
    }) => Promise<void> | void;
  },
): McpServer {
  const isSingle = recipes.length === 1;
  const singleRecipe = isSingle ? recipes[0] : undefined;
  const mountedNames = new Set(recipes.map((r) => r.mcpName));
  const mode: 'bundle' | 'single' = isSingle ? 'single' : 'bundle';

  const server = new McpServer(
    {
      name: options.serverName,
      version: API_VERSION,
    },
    {
      instructions: compileRecipeMcpInstructions(recipes, singleRecipe),
    },
  );

  const wireListTools = recipes.map((recipe) => ({
    name: recipe.mcpName,
    title: recipe.title,
    description: compileRecipeMcpDescription(recipe, mode, mountedNames),
    inputSchema: recipeInputJsonSchema(recipe),
    outputSchema: recipeOutputJsonSchema(recipe),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  }));

  for (const recipe of recipes) {
    const compiledDescription = compileRecipeMcpDescription(recipe, mode, mountedNames);
    server.registerTool(
      recipe.mcpName,
      {
        title: recipe.title,
        description: compiledDescription,
        inputSchema: recipe.inputSchema as z.ZodType<unknown, z.ZodTypeDef, unknown>,
        outputSchema: recipe.outputSchema as z.AnyZodObject,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      async (data: unknown, extra): Promise<CallToolResult> => {
        if (options.discoveryOnly) {
          runtime.recordMetric({ status: 401, channel: options.channel, tool: recipe.mcpName, charged: false });
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  error: 'AUTH_REQUIRED',
                  message:
                    'Provide Authorization: Bearer ama_live_... or complete OAuth 2.1 authorization to execute live-data recipes.',
                  charged: false,
                }),
              },
            ],
          };
        }

        let payment: ToolPayment | undefined;
        const attempt = recipeAttempt(runtime, recipe, options.channel);
        try {
          payment = (await options.onPreCheckCredits?.(recipe.creditsPerCall, recipe.mcpName, extra.requestId)) ?? undefined;
          const result = await attempt.execute(data);
          const { text, output } = prepareToolOutput(result.output, recipe.outputSchema);
          if (payment?.charge) {
            await payment.charge(result);
          } else {
            await options.onPostSuccessCharge?.({
              toolName: recipe.mcpName,
              creditsPerCall: recipe.creditsPerCall,
              recipeId: recipe.id,
              result,
            });
          }

          const charged = options.channel !== 'open_dev';
          attempt.finish(200, charged);
          options.entry.successes += 1;
          if (charged) options.entry.charged += 1;

          logEvent({
            level: 'info',
            event: 'mcp_recipe_completed',
            channel: options.channel,
            route: recipe.routePath,
            status: 200,
            charged,
            upstream_cost_usd: result.upstreamCostUsd,
            response_bytes: result.responseBytes,
            meta: {
              recipe_id: recipe.id,
              tool: recipe.mcpName,
              credits: recipe.creditsPerCall,
            },
          });

          return {
            content: [{ type: 'text', text }],
            structuredContent: output,
          };
        } catch (err) {
          if (err instanceof InsufficientCreditsError) {
            attempt.finish(402);
            return {
              isError: true,
              content: [{ type: 'text', text: JSON.stringify({ error: 'INSUFFICIENT_CREDITS', message: err.message, charged: false }) }],
            };
          }
          if (err instanceof DomainNotFoundError) {
            const charged = err.code === 'APIFY_CHARGE_UNCONFIRMED' ? null : false;
            attempt.finish(err.httpStatus, charged);
            return {
              isError: true,
              content: [{ type: 'text', text: JSON.stringify({ error: err.code, message: err.message, charged }) }],
            };
          }
          if (err instanceof BudgetGuardError) {
            attempt.finish(503);
            return {
              isError: true,
              content: [{ type: 'text', text: JSON.stringify({ error: err.code, message: err.message, charged: false }) }],
            };
          }
          const msg = err instanceof Error ? err.message : 'Recipe execution failed';
          attempt.finish(503);
          return {
            isError: true,
            content: [{ type: 'text', text: JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: msg, charged: false }) }],
          };
        } finally {
          payment?.release?.();
        }
      },
    );
  }

  // Override tools/list so wire JSON Schema matches OpenAPI / WebMCP / Monid 100% identically
  server.server.setRequestHandler(ListToolsRequestSchema, () => {
    options.entry.lists += 1;
    return { tools: wireListTools };
  });

  return server;
}

/**
 * Registers enabled live-data recipe endpoints:
 * - Free discovery: GET /v1/recipes, GET /openapi/recipes.json, GET /openapi/recipes/:slug.json, GET /monid-recipes-connector.json
 * - Paid REST: POST /v1/recipes/:slug (strict 400/401/402/409/413/429/503 = $0.00)
 * - Remote MCP: ALL /mcp/recipes & ALL /mcp/recipes/:slug (free initialize & tools/list)
 * - OAuth 2.1 RFC 9728 metadata for /mcp/recipes & /mcp/recipes/:slug
 *
 * Must be called BEFORE dynamic wildcard routes (/openapi/:file, /mcp/:slug, /.well-known/oauth-protected-resource/mcp/:slug).
 */
export function registerRecipeRoutes(
  app: Hono<RecipeRouteEnv>,
  runtime: AppRuntime,
  deps: RecipeRoutesDeps,
): void {
  const { config } = runtime;
  const verifyActor = actorVerifier();
  const enabled = parseEnabledToolsEnv(process.env.UNITCOSTLAB_ENABLED_TOOLS);
  const mounted = RECIPES.filter(r => !enabled || enabled.has(r.mcpName));
  if (!mounted.length) return;
  const bySlug = new Map(mounted.map(r => [r.slug, r]));
  const names = new Set(mounted.map(r => r.mcpName));
  function openApi(slug?: string) {
    const doc = buildRecipesOpenApiSpec(config, slug);
    if (enabled && !slug) {
      const paths = doc.paths as Record<string, { post: { description: string } }>;
      doc.paths = Object.fromEntries(mounted.map(r => {
        const entry = paths[r.routePath]!;
        entry.post.description = compileRecipeMcpDescription(r, 'bundle', names);
        return [r.routePath, entry];
      }));
    }
    if (deps.isApify) applyApifyOpenApiBilling(doc);
    return doc;
  }
  const openApiBundle = openApi();
  const monidManifest = buildRecipesMonidManifest(config);
  if (enabled) {
    monidManifest.endpoints = (monidManifest.endpoints as { slug: string }[]).filter(e => bySlug.has(e.slug));
  }
  const singleOpenApiCache = new Map<string, Record<string, unknown>>();

  // --- Free Discovery & Schema Endpoints ($0.00) ---
  app.get('/v1/recipes', (c) => {
    const catalog = buildRecipesCatalogResponse(config);
    if (enabled) {
      catalog.recipes = (catalog.recipes as { slug: string }[]).filter(r => bySlug.has(r.slug));
      catalog.total_recipes = mounted.length;
    }
    return c.json(catalog);
  });
  app.get('/openapi/recipes.json', (c) => c.json(openApiBundle));
  app.get('/openapi/recipes/:file', (c) => {
    const file = c.req.param('file');
    if (!file.endsWith('.json')) return c.json({ error: 'NOT_FOUND' }, 404);
    const slug = file.slice(0, -5);
    if (!bySlug.has(slug)) return c.json({ error: 'RECIPE_NOT_FOUND', slug }, 404);
    let doc = singleOpenApiCache.get(slug);
    if (!doc) {
      doc = openApi(slug);
      singleOpenApiCache.set(slug, doc);
    }
    return c.json(doc);
  });
  app.get('/monid-recipes-connector.json', (c) => c.json(monidManifest));

  // --- OAuth 2.1 Protected Resource Metadata for Recipe MCP endpoints ---
  if (!deps.isApify) {
    const baseUrl = config.publicBaseUrl;
    const protectedDoc = (resourceUrl: string) => ({
      resource: resourceUrl,
      authorization_servers: [baseUrl],
      bearer_methods_supported: ['header'],
      scopes_supported: ['mcp:tools'],
      resource_documentation: `${baseUrl}/recipes`,
    });
    app.get('/.well-known/oauth-protected-resource/mcp/recipes', (c) =>
      c.json(protectedDoc(`${baseUrl}/mcp/recipes`)),
    );
    app.get('/.well-known/oauth-protected-resource/mcp/recipes/:slug', (c) => {
      const slug = c.req.param('slug');
      if (!bySlug.has(slug)) return c.json({ error: 'RECIPE_NOT_FOUND', slug }, 404);
      return c.json(protectedDoc(`${baseUrl}/mcp/recipes/${slug}`));
    });
  }

  // --- Paid REST Routes (POST /v1/recipes/:slug) ---
  for (const recipe of mounted) {
    app.post(
      recipe.routePath,
      deps.rateLimitGuard,
      // Stage 2: Pre-auth JSON + Zod validation (400 / 413 = $0.00)
      async (c, next) => {
        let rawJson: unknown;
        try {
          const body = await deps.readGatewayBody(c, MAX_RECIPE_BODY_BYTES);
          if (body.tooLarge) {
            runtime.recordMetric({ status: 413, tool: recipe.mcpName, charged: false });
            return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_RECIPE_BODY_BYTES, charged: false }, 413);
          }
          rawJson = JSON.parse(body.text);
          const proof = c.req.header(relayHeader);
          if (proof !== undefined) {
            if (deps.isApify || c.req.header('authorization') || c.req.header('payment-signature') ||
                !verifyActor(proof, recipe.routePath, body.text)) {
              return c.json({ error: 'INVALID_ACTOR_PROOF', charged: false }, 401);
            }
            c.set('actorRelay', true);
          }
          if (deps.x402Middleware) c.req.raw = new Request(c.req.raw, { body: body.text });
        } catch {
          runtime.recordMetric({ status: 400, tool: recipe.mcpName, charged: false });
          return c.json({ error: 'INVALID_JSON', message: 'Request body must be valid JSON', charged: false }, 400);
        }

        const parsed = recipe.inputSchema.safeParse(rawJson);
        if (!parsed.success) {
          runtime.recordMetric({ status: 400, tool: recipe.mcpName, charged: false });
          return c.json(
            {
              error: 'VALIDATION_ERROR',
              charged: false,
              issues: parsed.error.issues.map((i: z.ZodIssue) => ({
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
      // Stage 3: Multi-channel Auth & Payment Gate
      async (c, next) => {
        if (c.get('actorRelay')) {
          c.set('billingChannel', 'apify');
          await next();
          return;
        }
        const bearer = deps.extractBearerKey(c);

        if (deps.isApify && bearer?.startsWith('ama_live_')) {
          runtime.recordMetric({ status: 401, channel: 'apify', tool: recipe.mcpName, charged: false });
          return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
        }
        if (deps.missingPpe) {
          runtime.recordMetric({ status: 503, channel: 'apify', tool: recipe.mcpName, charged: false });
          return c.json({ error: 'APIFY_BILLING_UNAVAILABLE', charged: false }, 503);
        }

        if (bearer && bearer.startsWith('ama_live_')) {
          const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
          if (!bal.exists) {
            runtime.recordMetric({ status: 401, channel: 'stripe_credit', tool: recipe.mcpName, charged: false });
            return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
          }
          const idem = recipeRetryKey(recipe.mcpName, c.req.header('idempotency-key'));
          const release = deps.beginPrepaid(bal.keyHash, idem, bal.creditsRemaining >= recipe.creditsPerCall);
          if (typeof release === 'string') {
            runtime.recordMetric({ status: 409, channel: 'stripe_credit', tool: recipe.mcpName, charged: false });
            return c.json(
              {
                error: 'DUPLICATE_IDEMPOTENCY_KEY',
                credits_remaining: bal.creditsRemaining,
                charged: false,
                in_progress: release === 'pending',
              },
              409,
            );
          }
          if (bal.creditsRemaining < recipe.creditsPerCall) {
            runtime.recordMetric({ status: 402, channel: 'stripe_credit', tool: recipe.mcpName, charged: false });
            return c.json(
              {
                error: 'INSUFFICIENT_CREDITS',
                credits_remaining: bal.creditsRemaining,
                credits_required: recipe.creditsPerCall,
                charged: false,
                message: `This recipe requires ${recipe.creditsPerCall} credits ($${(recipe.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)} list).`,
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

        if (deps.apifyChargeFn) {
          c.set('billingChannel', 'apify');
          await next();
          return;
        }

        if (!deps.isApify) {
          const proxyChannel = deps.detectMarketplaceProxyChannel(c, config);
          if (proxyChannel) {
            c.set('billingChannel', proxyChannel);
            await next();
            return;
          }
        }

        if (deps.x402Middleware) {
          c.set('billingChannel', 'x402');
          const response = await deps.x402Middleware(c, next);
          const final = response ?? c.res;
          const onSettlement = c.get('onSettlement');
          if (onSettlement) onSettlement(final.status, final.ok && final.headers.has('payment-response'), final.headers.get('payment-response'));
          else if (final.status === 402) {
            runtime.recordMetric({ status: 402, channel: 'x402', tool: recipe.mcpName, charged: false });
          }
          return response;
        }

        if (config.auth.required) {
          runtime.recordMetric({ status: 401, tool: recipe.mcpName, charged: false });
          return c.json(
            {
              error: 'AUTH_REQUIRED',
              charged: false,
              message: 'Provide Authorization: Bearer ama_live_... or pay via x402 Base Mainnet USDC.',
            },
            401,
          );
        }

        const monidHint = c.req.header('x-monid-request-id');
        c.set('billingChannel', monidHint ? 'monid' : 'open_dev');
        await next();
      },
      // Stage 4 & 5: Execute recipe, validate output, charge strictly on HTTP 200
      async (c) => {
        const requestId = c.get('requestId') as string;
        const input = c.get('validatedToolInput');
        const channel = (c.get('billingChannel') ?? 'open_dev') as
          | 'x402'
          | 'apify'
          | 'stripe_credit'
          | 'monid'
          | 'rapidapi'
          | 'zyla'
          | 'mcpize'
          | 'open_dev';
        let payment: ToolPayment | undefined;
        const attempt = recipeAttempt(runtime, recipe, channel);

        try {
          if (channel === 'apify' && !c.get('actorRelay')) {
            payment = await deps.prepareActorPayment(c, recipe.mcpName, recipe.creditsPerCall);
          }
          const result = await attempt.execute(input);
          const { text } = prepareToolOutput(result.output, recipe.outputSchema);
          const success = c.body(text, 200, { 'Content-Type': 'application/json' });
          success.headers.set('X-Recipe-Id', recipe.id);
          success.headers.set('X-Upstream-Cost-Usd', result.upstreamCostUsd.toFixed(6));
          success.headers.set('X-Billing-Channel', channel);

          let charged = false;
          if (channel === 'stripe_credit') {
            const rawKey = c.get('stripeRawKey') as string;
            const debit = runtime.creditLedger.debitCreditsByRawKey(
              rawKey,
              recipe.creditsPerCall,
              requestId,
              `recipe_debit:${recipe.mcpName}`,
              recipeRetryKey(recipe.mcpName, c.req.header('idempotency-key')),
              { recipeId: recipe.id, result },
            );
            if (!debit.ok) {
              const status = debit.reason === 'DUPLICATE_IDEMPOTENCY_KEY' ? 409 : 402;
              attempt.finish(status);
              return c.json(
                {
                  error: debit.reason ?? 'INSUFFICIENT_CREDITS',
                  credits_remaining: debit.creditsRemaining,
                  credits_required: recipe.creditsPerCall,
                  charged: false,
                },
                status,
              );
            }
            success.headers.set('X-Credits-Charged', String(recipe.creditsPerCall));
            success.headers.set('X-Credits-Remaining', String(debit.creditsRemaining));
            charged = true;
          } else if (channel === 'apify' && !c.get('actorRelay')) {
            await payment?.charge?.(result);
            charged = true;
          } else if (channel === 'rapidapi' || channel === 'zyla' || channel === 'mcpize') {
            charged = true;
          }

          if (channel === 'x402') {
            c.set('onSettlement', (status, settled, header) => {
              const receipt = settled ? settlementReceipt(header) : undefined;
              attempt.finish(status, receipt?.success === true, {
                live: deps.liveX402 === true,
                network: config.x402.network,
                payTo: config.x402.payTo,
                priceUsd: recipe.priceUsd,
                receipt,
              });
            });
          } else {
            attempt.finish(200, charged);
          }

          logEvent({
            level: 'info',
            event: 'recipe_request_completed',
            request_id: requestId,
            channel,
            route: recipe.routePath,
            status: 200,
            charged,
            upstream_cost_usd: result.upstreamCostUsd,
            response_bytes: result.responseBytes,
            meta: {
              recipe_id: recipe.id,
              tool: recipe.mcpName,
              credits: recipe.creditsPerCall,
            },
          });
          return success;
        } catch (err) {
          if (err instanceof DomainNotFoundError) {
            const charged = err.code === 'APIFY_CHARGE_UNCONFIRMED' ? null : false;
            attempt.finish(err.httpStatus, charged);
            return c.json({ error: err.code, message: err.message, charged }, err.httpStatus as 400 | 404 | 409 | 503);
          }
          if (err instanceof BudgetGuardError) {
            attempt.finish(503);
            return c.json({ error: err.code, message: err.message, charged: false }, 503);
          }
          const msg = err instanceof Error ? err.message : 'Live recipe upstream unavailable';
          attempt.finish(503);
          return c.json({ error: 'UPSTREAM_UNAVAILABLE', message: msg, charged: false }, 503);
        } finally {
          payment?.release?.();
        }
      },
    );
  }

  // --- Remote Streamable HTTP MCP Endpoints (/mcp/recipes and /mcp/recipes/:slug) ---
  async function handleRecipeMcp(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    c: Context<any>,
    path: string,
    recipes: readonly RecipeDefinition[],
  ) {
    const requestId = c.get('requestId') as string;
    const bearer = deps.extractBearerKey(c);
    const idem = c.req.header('idempotency-key')?.trim();
    const proxyChannel = !deps.isApify ? deps.detectMarketplaceProxyChannel(c, config) : null;
    const mcpResourceMetadataUrl = `${config.publicBaseUrl}/.well-known/oauth-protected-resource${path}`;

    let channel: 'apify' | 'stripe_credit' | 'mcpize' | 'open_dev' = deps.apifyChargeFn
      ? 'apify'
      : proxyChannel === 'mcpize'
        ? 'mcpize'
        : 'open_dev';
    let stripeRawKey: string | undefined;
    const discoveryOnly =
      deps.missingPpe || (config.auth.required && !deps.apifyChargeFn && channel !== 'mcpize' && !bearer);
    let parsedBody: unknown;
    let exhaustedKeyHash: string | undefined;

    if (bearer && bearer.startsWith('ama_live_')) {
      if (deps.isApify) {
        runtime.recordMetric({ status: 401, channel: 'apify', charged: false });
        return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
      }
      const bal = runtime.creditLedger.getBalanceByRawKey(bearer);
      if (!bal.exists) {
        runtime.recordMetric({ status: 401, charged: false });
        if (!deps.isApify) c.header('WWW-Authenticate', `Bearer resource_metadata="${mcpResourceMetadataUrl}"`);
        return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
      }
      if (bal.creditsRemaining < 1) exhaustedKeyHash = bal.keyHash;
      channel = 'stripe_credit';
      stripeRawKey = bearer;
    } else if (bearer && config.auth.required && !deps.apifyChargeFn && channel !== 'mcpize') {
      runtime.recordMetric({ status: 401, charged: false });
      if (!deps.isApify) c.header('WWW-Authenticate', `Bearer resource_metadata="${mcpResourceMetadataUrl}"`);
      return c.json({ error: 'INVALID_API_KEY', charged: false }, 401);
    }

    if (c.req.method === 'POST') {
      try {
        const body = await deps.readGatewayBody(c, MAX_RECIPE_MCP_BYTES);
        if (body.tooLarge) {
          runtime.recordMetric({ status: 413, channel, charged: false });
          return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_RECIPE_MCP_BYTES, charged: false }, 413);
        }
        parsedBody = JSON.parse(body.text);
      } catch {
        runtime.recordMetric({ status: 400, channel, charged: false });
        return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: Invalid JSON' } }, 400);
      }
    }

    if (discoveryOnly && !isPublicMcpDiscoveryPayload(parsedBody)) {
      if (deps.missingPpe) {
        runtime.recordMetric({ status: 503, channel: 'apify', charged: false });
        return c.json({ error: 'APIFY_BILLING_UNAVAILABLE', charged: false }, 503);
      }
      runtime.recordMetric({ status: 401, charged: false });
      if (!deps.isApify) c.header('WWW-Authenticate', `Bearer resource_metadata="${mcpResourceMetadataUrl}"`);
      return c.json(
        {
          error: 'AUTH_REQUIRED',
          charged: false,
          message:
            'Provide Authorization: Bearer ama_live_... or complete OAuth 2.1 authorization to execute live-data recipes. initialize and tools/list are publicly discoverable.',
        },
        401,
      );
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
      const rpc = parsedBody as { method?: string; params?: { name?: string } } | null;
      const target = rpc?.method === 'tools/call' ? recipes.find((r) => r.mcpName === rpc.params?.name) : undefined;
      const retry = target ? recipeRetryKey(target.mcpName, idem) : undefined;
      if (!retry || !runtime.creditLedger.hasDebit(exhaustedKeyHash, retry)) {
        runtime.recordMetric({ status: 402, channel, charged: false });
        return c.json({ error: 'INSUFFICIENT_CREDITS', credits_remaining: 0, charged: false }, 402);
      }
    }

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_RECIPE_MCP_BYTES,
    });

    const entry = (runtime.metrics.mcpByEntry[path] ??= { lists: 0, successes: 0, charged: 0 });
    const serverName =
      recipes.length === 1 ? `unitcostlab-recipe-${recipes[0]!.slug}` : 'unitcostlab-recipes-studio';

    const mcpServer = createRecipesMcpServer(runtime, recipes, {
      channel,
      discoveryOnly,
      serverName,
      entry,
      onPreCheckCredits:
        channel === 'stripe_credit' && stripeRawKey
          ? (creditsPerCall, toolName) => {
              const bal = runtime.creditLedger.getBalanceByRawKey(stripeRawKey!);
              const retryKey = recipeRetryKey(toolName, idem);
              const release = deps.beginPrepaid(bal.keyHash, retryKey, bal.exists && bal.creditsRemaining >= creditsPerCall);
              if (release === 'pending') {
                throw new DomainNotFoundError(
                  'DUPLICATE_IDEMPOTENCY_KEY',
                  'An operation with this key is still in progress. No additional debit.',
                  409,
                );
              }
              if (release === 'paid') {
                throw new DomainNotFoundError(
                  'DUPLICATE_IDEMPOTENCY_KEY',
                  'Already charged for this idempotency key. No additional debit.',
                  409,
                );
              }
              if (!bal.exists || bal.creditsRemaining < creditsPerCall) {
                throw new InsufficientCreditsError(
                  `Requires ${creditsPerCall} credit(s); remaining balance is ${bal.creditsRemaining}.`,
                );
              }
              return { release };
            }
          : channel === 'apify'
            ? (count, tool, rpcId) => deps.prepareActorPayment(c, tool, count, rpcId)
            : undefined,
      onPostSuccessCharge:
        channel === 'stripe_credit' && stripeRawKey
          ? ({ toolName, creditsPerCall, recipeId, result }) => {
              const res = runtime.creditLedger.debitCreditsByRawKey(
                stripeRawKey!,
                creditsPerCall,
                requestId,
                `mcp_recipe:${toolName}`,
                recipeRetryKey(toolName, idem),
                { recipeId, result },
              );
              if (!res.ok) {
                if (res.reason === 'DUPLICATE_IDEMPOTENCY_KEY') {
                  throw new DomainNotFoundError(
                    res.reason,
                    'Already charged for this idempotency key. No additional debit.',
                    409,
                  );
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

  app.all('/mcp/recipes', deps.rateLimitGuard, (c) => handleRecipeMcp(c, '/mcp/recipes', mounted));
  app.all('/mcp/recipes/:slug', deps.rateLimitGuard, (c) => {
    const slug = c.req.param('slug');
    const recipe = bySlug.get(slug);
    if (!recipe) return c.json({ error: 'RECIPE_NOT_FOUND', slug }, 404);
    return handleRecipeMcp(c, `/mcp/recipes/${recipe.slug}`, [recipe]);
  });
}
