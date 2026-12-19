import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BudgetGuardError } from '../core/cost-guard.js';
import { logEvent } from '../core/logger.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  CnUsLandedCostInputBaseSchema,
  CnUsLandedCostInputSchema,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import { DomainNotFoundError, type LandedCostExecutionResult } from '../tools/cn-us-landed-cost/service.js';

export interface CreateMcpServerOptions {
  channel?: 'apify' | 'stripe_credit' | 'open_dev';
  onPostSuccessCharge?: (result: LandedCostExecutionResult) => Promise<void> | void;
}

/**
 * Builds an MCP server exposing the Studio's tools with full Tool-SEO metadata.
 * Billing guarantee: `onPostSuccessCharge` runs ONLY after successful calculation;
 * validation errors (400) and upstream/budget errors (503) return isError=true with ZERO charge.
 */
export function createStudioMcpServer(
  runtime: AppRuntime,
  options: CreateMcpServerOptions = {},
): McpServer {
  const server = new McpServer({
    name: 'agent-meta-api-studio',
    version: '1.0.0',
  });

  const channel = options.channel ?? 'open_dev';

  server.registerTool(
    TOOL_SEO_METADATA.mcpName,
    {
      title: TOOL_SEO_METADATA.title,
      description: TOOL_SEO_METADATA.description,
      inputSchema: CnUsLandedCostInputBaseSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (rawArgs) => {
      const parsed = CnUsLandedCostInputSchema.safeParse(rawArgs);
      if (!parsed.success) {
        runtime.recordMetric({ status: 400, channel, charged: false });
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: 'VALIDATION_ERROR',
                issues: parsed.error.issues.map((i) => ({
                  path: i.path.join('.'),
                  message: i.message,
                })),
              }),
            },
          ],
        };
      }

      try {
        const result = await runtime.landedCostService.calculate(parsed.data);

        if (options.onPostSuccessCharge) {
          await options.onPostSuccessCharge(result);
        }

        runtime.recordMetric({
          status: 200,
          channel,
          charged: Boolean(options.onPostSuccessCharge),
          upstreamCostUsd: result.upstreamCostUsd,
        });

        logEvent({
          level: 'info',
          event: 'mcp_tool_success',
          channel,
          route: `mcp:${TOOL_SEO_METADATA.mcpName}`,
          status: 200,
          charged: Boolean(options.onPostSuccessCharge),
          execution_mode: result.output.meta.execution_mode,
          cache_hit: result.output.meta.cache_hit,
          upstream_cost_usd: result.upstreamCostUsd,
          latency_ms: result.output.meta.latency_ms,
          response_bytes: result.responseBytes,
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result.output),
            },
          ],
          structuredContent: result.output as unknown as Record<string, unknown>,
        };
      } catch (err) {
        if (err instanceof DomainNotFoundError) {
          runtime.recordMetric({ status: err.httpStatus, channel, charged: false });
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({ error: err.code, message: err.message }),
              },
            ],
          };
        }

        const code = err instanceof BudgetGuardError ? err.code : 'UPSTREAM_UNAVAILABLE';
        const message = err instanceof Error ? err.message : 'Calculation failed';
        runtime.recordMetric({ status: 503, channel, charged: false });
        logEvent({
          level: 'error',
          event: 'mcp_tool_error',
          channel,
          route: `mcp:${TOOL_SEO_METADATA.mcpName}`,
          status: 503,
          charged: false,
          error_code: code,
        });

        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: code, message }),
            },
          ],
        };
      }
    },
  );

  return server;
}
