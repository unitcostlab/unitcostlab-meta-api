import { serve } from '@hono/node-server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { Hono } from 'hono';
import { z } from 'zod';
import { COMBO_BLUEPRINT_SEEDS } from './catalog-graph.js';
import {
  BudgetGuardError,
  ComboBadRequestError,
  ComboUpstreamError,
  createComboRuntime,
  UnsafeTargetError,
  type ComboRuntime,
} from './orchestrator.js';
import {
  buildComboApifyManifest,
  buildComboMonidConnectorManifest,
  buildComboOpenApiSpec,
  LAB_HOST,
  LAB_PORT,
  LAB_SCOPE,
  LAB_TOOLS,
  MATRIX_GROUP_META,
  searchLabRecipes,
} from './registry.js';
import { REACTION_OPERATORS, type ComboMatrixGroup, type ReactionOperatorId } from './types.js';

const MAX_BODY_BYTES = 256 * 1024;
const MAX_MCP_BODY_BYTES = 256 * 1024;

const FindComboInputSchema = z.object({
  query: z
    .string()
    .min(1)
    .max(240)
    .describe('Natural-language task, domain, or keyword in English or Chinese (e.g. "ghost jobs", "论文撤稿", "PSA 10", "节假日门店")'),
  live_only: z.boolean().default(false).describe('Only recipes with a local prototype'),
  group: z
    .enum([
      'broad-growth-seo',
      'jobs-hr-intel',
      'commerce-pricing-arb',
      'trust-compliance-risk',
      'dev-research-ops',
      'local-travel-vertical',
    ])
    .optional(),
  limit: z.number().int().min(1).max(20).default(6),
});

function registerComboMcpTools(
  server: McpServer,
  comboRuntime: ComboRuntime,
  options: { enabledTools?: ReadonlySet<string> } = {},
): void {
  const { enabledTools } = options;

  if (!enabledTools || enabledTools.has('find_combo_recipe')) {
    server.registerTool(
      'find_combo_recipe',
      {
        title: 'UnitCostLab Local Combo Recipe Selector',
        description:
          'Search research blueprints and local prototypes in English or Chinese. No production routes or billing.',
        inputSchema: FindComboInputSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (rawArgs: unknown): Promise<CallToolResult> => {
        const parsed = FindComboInputSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            isError: true,
            content: [{ type: 'text', text: JSON.stringify({ error: 'VALIDATION_ERROR', issues: parsed.error.issues }) }],
          };
        }
        const hits = searchLabRecipes(parsed.data.query, {
          liveOnly: parsed.data.live_only,
          group: parsed.data.group,
          limit: parsed.data.limit,
        });
        const payload = {
          ...LAB_SCOPE,
          query: parsed.data.query,
          total_catalog_blueprints: COMBO_BLUEPRINT_SEEDS.length,
          local_prototypes: LAB_TOOLS.length,
          matches: hits,
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(payload) }],
        };
      },
    );
  }

  for (const mod of LAB_TOOLS) {
    if (enabledTools && !enabledTools.has(mod.mcpName)) continue;

    server.registerTool(
      mod.mcpName,
      {
        title: mod.title,
        description: mod.description,
        inputSchema: mod.inputBaseSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: mod.openWorldHint,
        },
      },
      async (rawArgs: unknown): Promise<CallToolResult> => {
        const parsed = mod.inputSchema.safeParse(rawArgs);
        if (!parsed.success) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  error: 'VALIDATION_ERROR',
                  charged: false,
                  issues: parsed.error.issues,
                }),
              },
            ],
          };
        }

        try {
          const result = await mod.execute(parsed.data, comboRuntime.context);
          return {
            content: [{ type: 'text', text: JSON.stringify(result.output) }],
          };
        } catch (err) {
          if (err instanceof ComboBadRequestError || err instanceof UnsafeTargetError) {
            return {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({ error: err.code, message: err.message, charged: false }),
                },
              ],
            };
          }
          if (err instanceof ComboUpstreamError || err instanceof BudgetGuardError) {
            return {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    error: err.code,
                    message: err.message,
                    retryable: err instanceof ComboUpstreamError && err.retryable,
                    charged: false,
                  }),
                },
              ],
            };
          }
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  error: 'INTERNAL_COMBO_ERROR',
                  message: err instanceof Error ? err.message : String(err),
                  charged: false,
                }),
              },
            ],
          };
        }
      },
    );
  }
}

export function createComboMcpServer(
  comboRuntime: ComboRuntime,
  options: { enabledTools?: ReadonlySet<string> } = {},
): McpServer {
  const server = new McpServer({
    name: 'unitcostlab-local-combo-lab',
    version: '1.0.0',
  });
  registerComboMcpTools(server, comboRuntime, options);
  return server;
}

/** Isolated app for local replay. Production REST/MCP use the shared product catalog. */
export function createComboStudioApp(comboRuntime: ComboRuntime): Hono {
  const app = new Hono();
  app.use('*', async (c, next) => {
    // MCP returns its own Response, bypassing Hono's prebuilt JSON headers.
    await next();
    c.header('X-Billing-Charged', 'false');
    c.header('X-UnitCostLab-Scope', LAB_SCOPE.scope);
  });

  app.get('/combos/healthz', (c) =>
    c.json({
      ...LAB_SCOPE,
      ok: true,
      service: 'UnitCostLab Local Combo Lab',
      version: '1.0.0',
      // Legacy health field counts in-process executors only.
      live_combo_tools: LAB_TOOLS.length,
      compiled_blueprints: COMBO_BLUEPRINT_SEEDS.length,
      monid_runner_injected: comboRuntime.monidConfigured,
      sanctions_entries_loaded: comboRuntime.sanctionsStore.totalEntries,
      cache: comboRuntime.cache.stats(),
    }),
  );

  app.get('/combos/catalog', (c) =>
    c.json({
      ...LAB_SCOPE,
      brand: 'UnitCostLab',
      local_prototypes: LAB_TOOLS.length,
      total_blueprints_count: COMBO_BLUEPRINT_SEEDS.length,
      groups: MATRIX_GROUP_META,
      operators: REACTION_OPERATORS,
      tools: LAB_TOOLS.map((m) => ({
        slug: m.slug,
        status: 'LOCAL_PROTOTYPE',
        route_path: m.routePath,
        mcp_tool: m.mcpName,
        title: m.title,
        title_zh: m.titleZh,
        group: m.group,
        breadth: m.breadth,
        operator: m.operator,
        entity_key: m.entityKey,
        sources: m.sourcesSummary,
        cognitive_gap: m.cognitiveGap,
      })),
    }),
  );

  app.get('/combos/search', (c) => {
    const q = c.req.query('q') ?? '';
    const liveOnly = c.req.query('live_only') === 'true' || c.req.query('live_only') === '1';
    const group = c.req.query('group') as ComboMatrixGroup | undefined;
    const operator = c.req.query('operator') as ReactionOperatorId | undefined;
    const breadthRaw = c.req.query('breadth');
    const breadth = breadthRaw === 'BROAD' || breadthRaw === 'VERTICAL' ? breadthRaw : undefined;
    const limitRaw = Number.parseInt(c.req.query('limit') ?? '8', 10);
    const limit = Number.isFinite(limitRaw) ? limitRaw : 8;

    const matches = searchLabRecipes(q, { liveOnly, group, operator, breadth, limit });
    return c.json({
      ...LAB_SCOPE,
      query: q,
      total_matches_returned: matches.length,
      total_blueprints_indexed: COMBO_BLUEPRINT_SEEDS.length,
      local_prototypes: LAB_TOOLS.length,
      matches,
    });
  });

  app.get('/combos/openapi.json', (c) => c.json(buildComboOpenApiSpec(c.req.url)));
  app.get('/combos/monid-connector.json', (c) => c.json(buildComboMonidConnectorManifest(c.req.url)));
  app.get('/combos/apify-tasks.json', (c) => c.json(buildComboApifyManifest()));

  for (const mod of LAB_TOOLS) {
    app.post(mod.routePath, async (c) => {
      const contentLen = Number.parseInt(c.req.header('content-length') ?? '0', 10);
      if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
        return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_BODY_BYTES, charged: false }, 413);
      }

      let rawText: string;
      try {
        rawText = await c.req.text();
      } catch {
        return c.json({ error: 'INVALID_BODY', charged: false }, 400);
      }
      if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
        return c.json({ error: 'PAYLOAD_TOO_LARGE', max_bytes: MAX_BODY_BYTES, charged: false }, 413);
      }

      let bodyJson: unknown;
      try {
        bodyJson = JSON.parse(rawText);
      } catch {
        return c.json({ error: 'INVALID_JSON', message: 'Request body must be valid JSON.', charged: false }, 400);
      }

      const parsed = mod.inputSchema.safeParse(bodyJson);
      if (!parsed.success) {
        return c.json(
          {
            error: 'VALIDATION_ERROR',
            charged: false,
            issues: parsed.error.issues,
          },
          400,
        );
      }

      try {
        const result = await mod.execute(parsed.data, comboRuntime.context);
        c.header('X-Combo-Slug', mod.slug);
        c.header('X-Combo-Operator', mod.operator);
        c.header('X-Upstream-Cost-Usd', result.upstreamCostUsd.toFixed(6));
        return c.json(result.output, 200);
      } catch (err) {
        if (err instanceof ComboBadRequestError || err instanceof UnsafeTargetError) {
          return c.json({ error: err.code, message: err.message, charged: false }, 400);
        }
        if (err instanceof ComboUpstreamError || err instanceof BudgetGuardError) {
          const retryable = err instanceof ComboUpstreamError && err.retryable;
          return c.json({ error: err.code, message: err.message, retryable, charged: false }, 503);
        }
        return c.json(
          {
            error: 'INTERNAL_COMBO_ERROR',
            message: err instanceof Error ? err.message : String(err),
            charged: false,
          },
          500,
        );
      }
    });
  }

  // Local, stateless Streamable HTTP transport.
  app.all('/combos/mcp', async (c) => {
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_MCP_BODY_BYTES,
    });
    const mcpServer = createComboMcpServer(comboRuntime);
    await mcpServer.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      await transport.close().catch(() => undefined);
      await mcpServer.close().catch(() => undefined);
    }
  });
  return app;
}

// Direct standalone launch support: `PORT=8799 npx tsx src/combos/server.ts`
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('/src/combos/server.ts') || process.argv[1].endsWith('/dist/combos/server.js'));

if (isDirectRun) {
  const port = Number(process.env.PORT ?? LAB_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid local lab port');
  createComboRuntime()
    .then((runtime) => {
      const app = createComboStudioApp(runtime);
      const server = serve({ fetch: app.fetch, hostname: LAB_HOST, port }, (info) => {
        console.log(
          `[UnitCostLab local lab] http://${info.address}:${info.port} (${LAB_TOOLS.length} prototypes, offline, no billing)`,
        );
      });
      const shutdown = () => {
        runtime.close();
        server.close(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start Combo Studio:', err);
      process.exit(1);
    });
}
