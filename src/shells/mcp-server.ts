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
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ListToolsRequestSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getStudioToolCatalog } from '../core/catalog.js';
import { compileMcpDescription, compileMcpInstructions } from '../core/discoverability.js';
import { buildMonidConnectorManifest } from './monid-connector.js';
import type { z } from 'zod';
import { BudgetGuardError } from '../core/cost-guard.js';
import { logEvent } from '../core/logger.js';
import type { AppRuntime } from '../core/runtime.js';
import { products } from '../products/registry.js';
import { RECIPES, RECIPE_BY_MCP_NAME, compileRecipeMcpDescription, compileRecipeMcpInstructions } from '../recipes/index.js';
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

export interface McpToolExecutionSummary {
  output: unknown;
  upstreamCostUsd: number;
  responseBytes: number;
}

// Validate what will actually travel on the wire, including tools that predate
// output schemas. Reuse this snapshot for the SDK's text and structured copies.
export function prepareToolOutput(value: unknown, schema?: z.AnyZodObject) {
  let text: string;
  let output: Record<string, unknown>;
  try {
    text = JSON.stringify(value);
    output = JSON.parse(text) as Record<string, unknown>;
    if (!output || typeof output !== 'object' || Array.isArray(output) || !Object.keys(output).length) {
      throw new Error('Missing tool report');
    }
  } catch (cause) {
    const error = new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Tool did not produce a valid JSON report.', 503);
    error.cause = cause;
    throw error;
  }
  const checked = schema?.parse(output);
  return { text, output, decision: checked?.release_gate?.decision };
}

export interface McpToolChargeInfo {
  toolName: string;
  creditsPerCall: number;
  result: McpToolExecutionSummary;
}

export interface ToolPayment {
  charge?: (result: McpToolExecutionSummary) => Promise<void>;
  release?: () => void;
}

export interface CreateMcpServerOptions {
  channel?: 'apify' | 'stripe_credit' | 'mcpize' | 'open_dev';
  discoveryOnly?: boolean;
  enabledTools?: ReadonlySet<string>;
  serverName?: string;
  entry?: { lists: number; successes: number; charged: number };
  onPreCheckCredits?: (creditsPerCall: number, toolName: string, requestId: string | number) =>
    void | ToolPayment | Promise<ToolPayment>;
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
 * Builds an MCP server exposing UnitCostLab Studio tools with full Tool-SEO metadata.
 * Billing guarantee: `onPostSuccessCharge` runs ONLY after successful calculation;
 * validation errors (400) and upstream/budget errors (503) return isError=true with ZERO charge.
 */
export function createStudioMcpServer(
  runtime: AppRuntime,
  options: CreateMcpServerOptions = {},
): McpServer {
  const channel = options.channel ?? 'open_dev';
  const allowed = parseEnabledToolsEnv(process.env.UNITCOSTLAB_ENABLED_TOOLS);
  const enabled = ({ mcpName }: { mcpName: string }) =>
    (!allowed || allowed.has(mcpName)) && (!options.enabledTools || options.enabledTools.has(mcpName));
  const recipes = RECIPES.filter(enabled);
  const catalog = getStudioToolCatalog(runtime.config).filter(enabled);
  const catalogByMcpName = new Map(catalog.map((entry) => [entry.mcpName, entry]));
  const enabledTools = new Set([...recipes.map(r => r.mcpName), ...catalogByMcpName.keys()]);
  const isSingleToolMode = enabledTools.size === 1;
  const singleToolEntry = isSingleToolMode ? catalog[0] : undefined;
  const descriptionMode: 'single' | 'studio' = isSingleToolMode ? 'single' : 'studio';

  const server = new McpServer(
    {
      name: options.serverName ?? 'agent-meta-api-studio',
      version: API_VERSION,
    },
    {
      instructions: [
        ...(recipes.length ? [compileRecipeMcpInstructions(recipes, isSingleToolMode ? recipes[0] : undefined)] : []),
        ...(catalog.length || !recipes.length ? [compileMcpInstructions(catalog, singleToolEntry)] : []),
      ].join('\n\n'),
    },
  );

  const registered = new Map<string, {
    title: string; description: string; openWorldHint: boolean;
  }>();

  function registerStudioTool<TInput>(params: {
    name: string;
    title: string;
    description: string;
    creditsPerCall: number;
    openWorldHint: boolean;
    outputSchema?: z.AnyZodObject;
    schema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
    execute: (input: TInput) => Promise<McpToolExecutionSummary> | McpToolExecutionSummary;
  }) {
    if (!enabledTools.has(params.name)) {
      return;
    }
    const catalogEntry = catalogByMcpName.get(params.name);
    const compiledDescription = catalogEntry
      ? compileMcpDescription(catalogEntry, descriptionMode, enabledTools)
      : params.description;
    registered.set(params.name, {
      title: params.title, description: compiledDescription, openWorldHint: params.openWorldHint,
    });
    server.registerTool(
      params.name,
      {
        title: params.title,
        description: compiledDescription,
        // The SDK passes the parsed value to the callback. Applying another
        // parse loses original receipt states or rejects a converted CSV/XML.
        inputSchema: params.schema,
        outputSchema: params.outputSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: params.openWorldHint,
        },
      },
      async (data, extra): Promise<CallToolResult> => {
        if (options.discoveryOnly) {
          runtime.recordMetric({ status: 401, channel, tool: params.name, charged: false });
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

        let payment: void | ToolPayment = undefined;
        let recipeId: string | undefined;
        let result: McpToolExecutionSummary | undefined;
        try {
          payment = await options.onPreCheckCredits?.(params.creditsPerCall, params.name, extra.requestId);

          recipeId = RECIPE_BY_MCP_NAME.get(params.name)?.id;
          result = await params.execute(data);
          const { text, output: structuredContent } = prepareToolOutput(result.output, params.outputSchema);

          if (payment?.charge) {
            await payment.charge(result);
          } else if (options.onPostSuccessCharge) {
            await options.onPostSuccessCharge({
              toolName: params.name,
              creditsPerCall: params.creditsPerCall,
              result,
            });
          }

          const charged = Boolean(payment?.charge || options.onPostSuccessCharge);
          // Prepaid recipe outcomes are recorded atomically with the ledger debit.
          if (recipeId && channel !== 'stripe_credit') {
            runtime.creditLedger.recipeMetrics.recordAfterDelivery({ recipeId, channel, status: 200, result });
          }
          runtime.recordMetric({
            status: 200,
            channel,
            tool: params.name,
            charged,
            upstreamCostUsd: result.upstreamCostUsd,
          });

          logEvent({
            level: 'info',
            event: 'mcp_tool_success',
            channel,
            route: `mcp:${params.name}`,
            status: 200,
            charged,
            upstream_cost_usd: result.upstreamCostUsd,
            response_bytes: result.responseBytes,
          });

          if (options.entry) {
            options.entry.successes++;
            if (charged) options.entry.charged++;
          }
          return { content: [{ type: 'text', text }], structuredContent };
        } catch (err) {
          if (err instanceof InsufficientCreditsError) {
            runtime.recordMetric({ status: 402, channel, tool: params.name, charged: false });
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

          const status = err instanceof DomainNotFoundError ? err.httpStatus : 503;
          if (recipeId && status === 503) {
            runtime.creditLedger.recipeMetrics.recordAfterDelivery({ recipeId, channel, status, result });
          }
          const code = err instanceof DomainNotFoundError || err instanceof BudgetGuardError ? err.code : 'UPSTREAM_UNAVAILABLE';
          const message = err instanceof Error ? err.message : 'Calculation failed';
          const charged = code === 'APIFY_CHARGE_UNCONFIRMED' ? undefined : false;
          runtime.recordMetric({ status, channel, tool: params.name, charged });
          logEvent({
            level: status >= 500 ? 'error' : 'warn',
            event: 'mcp_tool_error',
            channel,
            route: `mcp:${params.name}`,
            status,
            charged,
            error_code: code,
          });

          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({ error: code, message, charged: charged ?? null }),
              },
            ],
          };
        } finally {
          payment?.release?.();
        }
      },
    );
  }

  // Aggregate HTTP and stdio share validation, payment and release with the official tools.
  for (const recipe of recipes) {
    registerStudioTool({
      name: recipe.mcpName,
      title: recipe.title,
      description: compileRecipeMcpDescription(recipe, isSingleToolMode ? 'single' : 'bundle', enabledTools),
      creditsPerCall: recipe.creditsPerCall,
      openWorldHint: true,
      schema: recipe.inputSchema,
      outputSchema: recipe.outputSchema,
      execute: input => recipe.execute(runtime, input),
    });
  }

  // #1 CN-US Landed Cost & Compliance (v1.2: R03 + R04 + T5, 12 credits / $0.12)
  registerStudioTool({
    name: TOOL_SEO_METADATA.mcpName,
    title: TOOL_SEO_METADATA.title,
    description: TOOL_SEO_METADATA.description,
    creditsPerCall: TOOL_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    schema: CnUsLandedCostInputSchema,
    execute: (data) => runtime.landedCostService.calculate(data),
  });

  // #3 2026-07 CPSC eFiling & US Product Compliance Guard (12 credits / $0.12)
  registerStudioTool({
    name: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
    title: COMPLIANCE_GUARD_SEO_METADATA.title,
    description: COMPLIANCE_GUARD_SEO_METADATA.description,
    creditsPerCall: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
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
    schema: CertLabVerifyInputSchema,
    execute: (data) => runtime.certLabVerifyService.verify(data),
  });

  // #10 B2B Entity, Payee, Email & RDAP/DNS Domain Consistency Checker (8 credits / $0.08)
  registerStudioTool({
    name: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
    title: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.title,
    description: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description,
    creditsPerCall: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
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
    schema: ShopifyCatalogDiffInputSchema,
    outputSchema: ShopifyDecisionSchema,
    execute: (data) => runtime.shopifyCatalogDiffService.diff(data),
  });

  // #13 SaaS Pricing & Plan Packaging Change Detector (5 credits / $0.05)
  registerStudioTool({
    name: SAAS_PRICING_DIFF_SEO_METADATA.mcpName,
    title: SAAS_PRICING_DIFF_SEO_METADATA.title,
    description: SAAS_PRICING_DIFF_SEO_METADATA.description,
    creditsPerCall: SAAS_PRICING_DIFF_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    schema: SaasPricingDiffInputSchema,
    outputSchema: SaasPricingDiffDecisionSchema,
    execute: (data) => runtime.saasPricingDiffService.diff(data),
  });

  // #14 Job Board Official ATS Verification & Remote Geo Boundary Audit (6 credits / $0.06)
  registerStudioTool({
    name: JOB_BOARD_VERIFY_SEO_METADATA.mcpName,
    title: JOB_BOARD_VERIFY_SEO_METADATA.title,
    description: JOB_BOARD_VERIFY_SEO_METADATA.description,
    creditsPerCall: JOB_BOARD_VERIFY_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    schema: JobBoardVerifyInputSchema,
    outputSchema: JobBoardVerifyDecisionSchema,
    execute: (data) => runtime.jobBoardVerifyService.verify(data),
  });

  // #17 Web Citation Link-Rot, Quote & Fact Drift Verifier (5 credits / $0.05)
  registerStudioTool({
    name: CITATION_FRESHNESS_SEO_METADATA.mcpName,
    title: CITATION_FRESHNESS_SEO_METADATA.title,
    description: CITATION_FRESHNESS_SEO_METADATA.description,
    creditsPerCall: CITATION_FRESHNESS_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    schema: CitationFreshnessInputSchema,
    outputSchema: CitationFreshnessDecisionSchema,
    execute: (data) => runtime.citationFreshnessService.check(data),
  });

  // #18 Local Store Hours vs. Map Conflict & Public Holiday Risk Checker (3 credits / $0.03)
  registerStudioTool({
    name: LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName,
    title: LOCAL_HOURS_HOLIDAY_SEO_METADATA.title,
    description: LOCAL_HOURS_HOLIDAY_SEO_METADATA.description,
    creditsPerCall: LOCAL_HOURS_HOLIDAY_SEO_METADATA.creditsPerCall,
    openWorldHint: true,
    schema: LocalHoursHolidayInputSchema,
    outputSchema: LocalHoursHolidayDecisionSchema,
    execute: (data) => runtime.localHoursHolidayService.check(data),
  });

  for (const product of products) {
    const { mcpName, title, description, creditsPerCall, openWorldHint } = product.catalog;
    registerStudioTool({
      name: mcpName,
      title,
      description,
      creditsPerCall,
      openWorldHint,
      schema: product.inputSchema,
      outputSchema: product.outputSchema,
      execute: input => product.execute(runtime, input),
    });
  }

  // The SDK's automatic list omits the shape of schemas wrapped in Zod
  // transforms. Publish the same wire contracts as REST, including cross-field
  // rules, while the SDK validates the full product schema once on tools/call.
  server.server.setRequestHandler(ListToolsRequestSchema, () => {
    const manifest = buildMonidConnectorManifest(runtime.config) as {
      endpoints: { id: string; input_schema: object; output_schema?: object }[];
    };
    const tools = manifest.endpoints.flatMap(({ id, input_schema, output_schema }) => {
      const metadata = registered.get(id);
      if (!metadata) return [];
      return [{
        name: id, title: metadata.title, description: metadata.description,
        inputSchema: input_schema, ...(output_schema && { outputSchema: output_schema }),
        annotations: {
          readOnlyHint: true, destructiveHint: false, idempotentHint: true,
          openWorldHint: metadata.openWorldHint,
        },
      }];
    });
    if (options.entry) options.entry.lists++;
    return { tools };
  });
  return server;
}
