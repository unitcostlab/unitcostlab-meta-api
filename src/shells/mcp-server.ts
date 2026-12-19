import {
  EntityDomainDecisionSchema, MaxFobDecisionSchema, OssPackageDecisionSchema, ShopifyDecisionSchema,
} from '../core/decision-schemas.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { z } from 'zod';
import { BudgetGuardError } from '../core/cost-guard.js';
import { logEvent } from '../core/logger.js';
import { ReleaseDecisionSchema } from '../core/release-gate.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
  AppSdkPrivacyDiffInputBaseSchema,
  AppSdkPrivacyDiffInputSchema,
} from '../tools/app-sdk-privacy-diff/schema.js';
import {
  CERT_LAB_VERIFY_SEO_METADATA,
  CertLabVerifyInputBaseSchema,
  CertLabVerifyInputSchema,
} from '../tools/cert-lab-verify/schema.js';
import {
  ChinaSupplierAuditInputBaseSchema,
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
  ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA,
  EntityDomainConsistencyInputBaseSchema,
  EntityDomainConsistencyInputSchema,
} from '../tools/entity-domain-consistency/schema.js';
import {
  MAX_FOB_REVERSE_SEO_METADATA,
  MaxFobReverseCalcInputBaseSchema,
  MaxFobReverseCalcInputSchema,
} from '../tools/max-fob-reverse-calc/schema.js';
import {
  OSS_PACKAGE_HEALTH_SEO_METADATA,
  OssPackageHealthInputBaseSchema,
  OssPackageHealthInputSchema,
} from '../tools/oss-package-health-audit/schema.js';
import {
  PACKAGING_CLIFF_SEO_METADATA,
  PackagingFeeCliffInputBaseSchema,
  PackagingFeeCliffInputSchema,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  PROMO_PRICE_SEO_METADATA,
  PromoPriceComplianceInputBaseSchema,
  PromoPriceComplianceInputSchema,
} from '../tools/promo-price-compliance/schema.js';
import {
  SHOPIFY_CATALOG_DIFF_SEO_METADATA,
  ShopifyCatalogDiffInputBaseSchema,
  ShopifyCatalogDiffInputSchema,
} from '../tools/shopify-catalog-diff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
} from '../tools/us-compliance-guard/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  UsJobPostingComplianceInputBaseSchema,
  UsJobPostingComplianceInputSchema,
} from '../tools/us-job-posting-compliance/schema.js';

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
  enabledTools?: ReadonlySet<string>;
  onPreCheckCredits?: (creditsPerCall: number, toolName: string) => void;
  onPostSuccessCharge?: (info: McpToolChargeInfo) => Promise<void> | void;
}

export function parseEnabledToolsEnv(raw: string | undefined): Set<string> | undefined {
  if (!raw || !raw.trim()) return undefined;
  const parsed = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return parsed.length > 0 ? new Set(parsed) : undefined;
}

export class InsufficientCreditsError extends Error {
  readonly code = 'INSUFFICIENT_CREDITS';
  constructor(message = 'INSUFFICIENT_CREDITS') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

/**
 * Builds an MCP server exposing all 12 live UnitCostLab Studio tools with full Tool-SEO metadata.
 * Billing guarantee: `onPostSuccessCharge` runs ONLY after successful calculation;
 * validation errors (400) and upstream/budget errors (503) return isError=true with ZERO charge.
 */
export function createStudioMcpServer(
  runtime: AppRuntime,
  options: CreateMcpServerOptions = {},
): McpServer {
  const server = new McpServer({
    name: 'agent-meta-api-studio',
    version: '1.4.0',
  });

  const channel = options.channel ?? 'open_dev';
  const enabledTools = options.enabledTools ?? parseEnabledToolsEnv(process.env.UNITCOSTLAB_ENABLED_TOOLS);

  function registerStudioTool<TInput>(params: {
    name: string;
    title: string;
    description: string;
    creditsPerCall: number;
    openWorldHint: boolean;
    shape: z.ZodRawShape | z.AnyZodObject;
    outputSchema?: z.AnyZodObject;
    schema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
    execute: (input: TInput) => Promise<McpToolExecutionSummary> | McpToolExecutionSummary;
  }) {
    if (enabledTools && !enabledTools.has(params.name)) {
      return;
    }
    server.registerTool(
      params.name,
      {
        title: params.title,
        description: params.description,
        inputSchema: params.shape,
        outputSchema: params.outputSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: params.openWorldHint,
        },
      },
      async (rawArgs: unknown): Promise<CallToolResult> => {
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
          if (options.onPreCheckCredits) {
            options.onPreCheckCredits(params.creditsPerCall, params.name);
          }

          const result = await params.execute(parsed.data);
          // The SDK checks structuredContent after this handler. Fail before charging too.
          if (params.outputSchema) params.outputSchema.parse(result.output);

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

  // #1 CN-US Landed Cost & Compliance (v1.2: R03 + R04 + T5, 12 credits / $0.12)
  registerStudioTool({
    name: TOOL_SEO_METADATA.mcpName,
    title: TOOL_SEO_METADATA.title,
    description: TOOL_SEO_METADATA.description,
    creditsPerCall: TOOL_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    // Passing just .shape makes the SDK silently strip misspelled price fields.
    shape: CnUsLandedCostInputBaseSchema,
    schema: CnUsLandedCostInputSchema,
    execute: (data) => runtime.landedCostService.calculate(data),
  });

  // #2 2026 FBA + UPS/FedEx Packaging Fee-Cliff Reverse Optimizer (12 credits / $0.12)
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

  // #3 2026-07 CPSC eFiling & US Product Compliance Guard (12 credits / $0.12)
  registerStudioTool({
    name: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
    title: COMPLIANCE_GUARD_SEO_METADATA.title,
    description: COMPLIANCE_GUARD_SEO_METADATA.description,
    creditsPerCall: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: UsComplianceGuardInputSchema.shape,
    schema: UsComplianceGuardInputSchema,
    execute: (data) => runtime.complianceGuardService.checkForBilling(data),
  });

  // #4 China Supplier Audit (DHS UFLPA / OFAC SDN + GB 32100 + R13 + R44, 24 credits / $0.24)
  registerStudioTool({
    name: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
    title: SUPPLIER_AUDIT_SEO_METADATA.title,
    description: SUPPLIER_AUDIT_SEO_METADATA.description,
    creditsPerCall: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: ChinaSupplierAuditInputBaseSchema.shape,
    schema: ChinaSupplierAuditInputSchema,
    execute: (data) => runtime.supplierAuditService.audit(data),
  });

  // #5 UL / FCC / FDA / CPSC Product Certificate & Lab Fraud Verification (24 credits / $0.24)
  registerStudioTool({
    name: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
    title: CERT_LAB_VERIFY_SEO_METADATA.title,
    description: CERT_LAB_VERIFY_SEO_METADATA.description,
    creditsPerCall: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: CertLabVerifyInputBaseSchema.shape,
    schema: CertLabVerifyInputSchema,
    execute: (data) => runtime.certLabVerifyService.verify(data),
  });

  // #6 US Multi-State Job Posting Pay Transparency & Cross-Channel Drift Checker (12 credits / $0.12)
  registerStudioTool({
    name: US_JOB_POSTING_SEO_METADATA.mcpName,
    title: US_JOB_POSTING_SEO_METADATA.title,
    description: US_JOB_POSTING_SEO_METADATA.description,
    creditsPerCall: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
    openWorldHint: false,
    shape: UsJobPostingComplianceInputBaseSchema,
    outputSchema: ReleaseDecisionSchema,
    schema: UsJobPostingComplianceInputSchema,
    execute: (data) => runtime.jobPostingComplianceService.evaluate(data),
  });

  // #7 EU Omnibus Art. 6a (Aldi Süd C-330/23) & UK/US Promo Price Compliance Calculator (12 credits / $0.12)
  registerStudioTool({
    name: PROMO_PRICE_SEO_METADATA.mcpName,
    title: PROMO_PRICE_SEO_METADATA.title,
    description: PROMO_PRICE_SEO_METADATA.description,
    creditsPerCall: PROMO_PRICE_SEO_METADATA.creditsPerCall,
    openWorldHint: false,
    shape: PromoPriceComplianceInputBaseSchema,
    outputSchema: ReleaseDecisionSchema,
    schema: PromoPriceComplianceInputSchema,
    execute: (data) => runtime.promoPriceComplianceService.evaluate(data),
  });

  // #8 Cross-Platform App Release SDK Privacy Manifest & Store Declaration Diff Auditor (12 credits / $0.12)
  registerStudioTool({
    name: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
    title: APP_SDK_PRIVACY_DIFF_SEO_METADATA.title,
    description: APP_SDK_PRIVACY_DIFF_SEO_METADATA.description,
    creditsPerCall: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
    openWorldHint: false,
    shape: AppSdkPrivacyDiffInputBaseSchema,
    outputSchema: ReleaseDecisionSchema,
    schema: AppSdkPrivacyDiffInputSchema,
    execute: (data) => runtime.appSdkPrivacyDiffService.evaluate(data),
  });

  // #9 Reverse Target-Margin Max FOB & MOQ Quote Negotiator (3 credits / $0.03)
  registerStudioTool({
    name: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
    title: MAX_FOB_REVERSE_SEO_METADATA.title,
    description: MAX_FOB_REVERSE_SEO_METADATA.description,
    creditsPerCall: MAX_FOB_REVERSE_SEO_METADATA.creditsPerCall,
    openWorldHint: false,
    shape: MaxFobReverseCalcInputBaseSchema,
    schema: MaxFobReverseCalcInputSchema,
    outputSchema: MaxFobDecisionSchema,
    execute: (data) => runtime.maxFobReverseCalcService.evaluate(data),
  });

  // #10 B2B Entity, Payee, Email & RDAP/DNS Domain Consistency Checker (8 credits / $0.08)
  registerStudioTool({
    name: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
    title: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.title,
    description: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description,
    creditsPerCall: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: EntityDomainConsistencyInputBaseSchema,
    schema: EntityDomainConsistencyInputSchema,
    outputSchema: EntityDomainDecisionSchema,
    execute: (data) => runtime.entityDomainConsistencyService.check(data),
  });

  // #11 Open-Source Package Health, OSV Vulnerability, OpenSSF & Commercial License Auditor (4 credits / $0.04)
  registerStudioTool({
    name: OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName,
    title: OSS_PACKAGE_HEALTH_SEO_METADATA.title,
    description: OSS_PACKAGE_HEALTH_SEO_METADATA.description,
    creditsPerCall: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: OssPackageHealthInputBaseSchema,
    schema: OssPackageHealthInputSchema,
    outputSchema: OssPackageDecisionSchema,
    execute: (data) => runtime.ossPackageHealthAuditService.audit(data),
  });

  // #12 Stateless Shopify Storefront Catalog, Price, Discount & Stockout Diff Engine (5 credits / $0.05)
  registerStudioTool({
    name: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
    title: SHOPIFY_CATALOG_DIFF_SEO_METADATA.title,
    description: SHOPIFY_CATALOG_DIFF_SEO_METADATA.description,
    creditsPerCall: SHOPIFY_CATALOG_DIFF_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    shape: ShopifyCatalogDiffInputBaseSchema,
    schema: ShopifyCatalogDiffInputSchema,
    outputSchema: ShopifyDecisionSchema,
    execute: (data) => runtime.shopifyCatalogDiffService.diff(data),
  });

  return server;
}
