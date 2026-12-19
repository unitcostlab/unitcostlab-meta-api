import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z } from 'zod';
import { BudgetGuardError } from '../core/cost-guard.js';
import { logEvent } from '../core/logger.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  ChinaSupplierAuditInputSchema,
  SUPPLIER_AUDIT_SEO_METADATA,
} from '../tools/china-supplier-audit/schema.js';
import {
  CnUsLandedCostInputBaseSchema,
  CnUsLandedCostInputSchema,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import {
  PACKAGING_CLIFF_SEO_METADATA,
  PackagingFeeCliffInputBaseSchema,
  PackagingFeeCliffInputSchema,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
} from '../tools/us-compliance-guard/schema.js';

export interface McpToolExecutionSummary {
  output: unknown;
  upstreamCostUsd: number;
  responseBytes: number;
}

export interface McpToolChargeInfo {
  toolName: string;
  creditsPerCall: number;
  result: McpToolExecutionSummary;
}

export interface CreateMcpServerOptions {
  channel?: 'apify' | 'stripe_credit' | 'open_dev';
  discoveryOnly?: boolean;
  onPostSuccessCharge?: (info: McpToolChargeInfo) => Promise<void> | void;
}

export class InsufficientCreditsError extends Error {
  readonly code = 'INSUFFICIENT_CREDITS';
  constructor(message = 'INSUFFICIENT_CREDITS') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

/**
 * Builds an MCP server exposing all 4 flagship Studio tools with full Tool-SEO metadata.
 * Billing guarantee: `onPostSuccessCharge` runs ONLY after successful calculation;
 * validation errors (400) and upstream/budget errors (503) return isError=true with ZERO charge.
 */
export function createStudioMcpServer(
  runtime: AppRuntime,
  options: CreateMcpServerOptions = {},
): McpServer {
  const server = new McpServer({
    name: 'agent-meta-api-studio',
    version: '1.1.0',
  });

  const channel = options.channel ?? 'open_dev';

  function registerStudioTool<TInput>(params: {
    name: string;
    title: string;
    description: string;
    creditsPerCall: number;
    openWorldHint: boolean;
    shape: z.ZodRawShape;
    schema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
    execute: (input: TInput) => Promise<McpToolExecutionSummary> | McpToolExecutionSummary;
  }) {
    server.registerTool(
      params.name,
      {
        title: params.title,
        description: params.description,
        inputSchema: params.shape,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: params.openWorldHint,
        },
      },
      async (rawArgs) => {
        if (options.discoveryOnly) {
          runtime.recordMetric({ status: 401, channel, charged: false });
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  error: 'AUTH_REQUIRED',
                  message: 'Provide Authorization: Bearer ama_live_... to execute UnitCostLab MCP tools.',
                }),
              },
            ],
          };
        }

        const parsed = params.schema.safeParse(rawArgs);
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
          const result = await params.execute(parsed.data);

          if (options.onPostSuccessCharge) {
            await options.onPostSuccessCharge({
              toolName: params.name,
              creditsPerCall: params.creditsPerCall,
              result,
            });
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
            route: `mcp:${params.name}`,
            status: 200,
            charged: Boolean(options.onPostSuccessCharge),
            upstream_cost_usd: result.upstreamCostUsd,
            response_bytes: result.responseBytes,
          });

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result.output),
              },
            ],
            structuredContent: result.output as Record<string, unknown>,
          };
        } catch (err) {
          if (err instanceof InsufficientCreditsError) {
            runtime.recordMetric({ status: 402, channel, charged: false });
            return {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    error: err.code,
                    credits_required: params.creditsPerCall,
                    message: err.message,
                  }),
                },
              ],
            };
          }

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
            route: `mcp:${params.name}`,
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
  }

  // #1 CN-US Landed Cost & Compliance (v1.1: R03 + R04, 1 credit / $0.12)
  registerStudioTool({
    name: TOOL_SEO_METADATA.mcpName,
    title: TOOL_SEO_METADATA.title,
    description: TOOL_SEO_METADATA.description,
    creditsPerCall: 1,
    openWorldHint: true,
    shape: CnUsLandedCostInputBaseSchema.shape,
    schema: CnUsLandedCostInputSchema,
    execute: (data) => runtime.landedCostService.calculate(data),
  });

  // #2 2026 FBA + UPS/FedEx Packaging Fee-Cliff Reverse Optimizer (1 credit / $0.12)
  registerStudioTool({
    name: PACKAGING_CLIFF_SEO_METADATA.mcpName,
    title: PACKAGING_CLIFF_SEO_METADATA.title,
    description: PACKAGING_CLIFF_SEO_METADATA.description,
    creditsPerCall: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
    openWorldHint: false,
    shape: PackagingFeeCliffInputBaseSchema.shape,
    schema: PackagingFeeCliffInputSchema,
    execute: (data) => runtime.packagingCliffService.evaluate(data),
  });

  // #3 2026-07 CPSC eFiling & US Product Compliance Guard (1 credit / $0.12)
  registerStudioTool({
    name: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
    title: COMPLIANCE_GUARD_SEO_METADATA.title,
    description: COMPLIANCE_GUARD_SEO_METADATA.description,
    creditsPerCall: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: UsComplianceGuardInputSchema.shape,
    schema: UsComplianceGuardInputSchema,
    execute: (data) => runtime.complianceGuardService.check(data),
  });

  // #4 China Supplier Audit (DHS UFLPA / OFAC SDN + GB 32100 + R13 + R44, 2 credits / $0.24)
  registerStudioTool({
    name: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
    title: SUPPLIER_AUDIT_SEO_METADATA.title,
    description: SUPPLIER_AUDIT_SEO_METADATA.description,
    creditsPerCall: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: ChinaSupplierAuditInputSchema.shape,
    schema: ChinaSupplierAuditInputSchema,
    execute: (data) => runtime.supplierAuditService.audit(data),
  });

  return server;
}
