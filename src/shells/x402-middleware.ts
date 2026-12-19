import { HTTPFacilitatorClient, type FacilitatorClient, type RouteConfig, type RoutesConfig } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '../config.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA } from '../tools/entity-domain-consistency/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA } from '../tools/max-fob-reverse-calc/schema.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA } from '../tools/oss-package-health-audit/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../tools/promo-price-compliance/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA } from '../tools/shopify-catalog-diff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../tools/us-job-posting-compliance/schema.js';
import {
  APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
  APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE,
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CERT_LAB_VERIFY_OUTPUT_EXAMPLE,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_OUTPUT_EXAMPLE,
  ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
  ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE,
  MAX_FOB_REVERSE_INPUT_JSON_SCHEMA,
  MAX_FOB_REVERSE_OUTPUT_EXAMPLE,
  OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
  OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE,
  PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
  PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE,
  PROMO_PRICE_INPUT_JSON_SCHEMA,
  PROMO_PRICE_OUTPUT_EXAMPLE,
  SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
  SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE,
  US_JOB_POSTING_INPUT_JSON_SCHEMA,
  US_JOB_POSTING_OUTPUT_EXAMPLE,
} from './monid-connector.js';

export interface CreateX402Options {
  facilitatorClient?: FacilitatorClient;
  syncFacilitatorOnStart?: boolean;
}

// The entire Bazaar extension is base64-encoded in one PAYMENT-REQUIRED header.
// Leave prose in OpenAPI and MCP so the nested ATS schemas fit HTTP clients.
// The date pattern stays here and the server still validates calendar dates.
function headerSchema(schema: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(schema, (key, value) => {
    if (key === 'description' && typeof value === 'string') return undefined;
    if (key === 'format' && value === 'date') return undefined;
    return value;
  }));
}

function buildRouteEntry(params: {
  config: AppConfig;
  priceUsd: number;
  serviceName: string;
  description: string;
  tags: readonly string[];
  inputExample: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
  outputExample: Record<string, unknown>;
}) {
  const { config, priceUsd, serviceName, description, tags, inputExample, inputSchema, outputExample } = params;
  const priceTag = `$${priceUsd.toFixed(2)}`;
  const discoveryExtensions = declareDiscoveryExtension({
    bodyType: 'json',
    input: inputExample,
    inputSchema,
    output: { example: outputExample },
  });

  return {
    accepts: {
      scheme: 'exact' as const,
      price: priceTag,
      network: config.x402.network,
      payTo: config.x402.payTo,
    },
    description,
    mimeType: 'application/json',
    serviceName,
    tags: [...tags],
    extensions: discoveryExtensions,
    unpaidResponseBody: () => ({
      contentType: 'application/json',
      body: {
        error: 'PAYMENT_REQUIRED',
        message: `Pay ${priceTag} USDC on ${config.x402.network} via x402 PAYMENT-SIGNATURE header, or supply a prepaid Stripe API key via Authorization: Bearer ama_live_...`,
        price_usd: priceUsd,
        network: config.x402.network,
        docs: `${config.publicBaseUrl}/openapi.json`,
      },
    }),
  };
}

export function buildX402RoutesConfig(config: AppConfig): RoutesConfig {
  const routes: Record<string, RouteConfig> = {
    [`POST ${TOOL_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: config.endpointPriceUsd,
      serviceName: 'US-China Landed Cost & Tariff Engine',
      description: TOOL_SEO_METADATA.description,
      tags: TOOL_SEO_METADATA.tags,
      inputExample: TOOL_SEO_METADATA.inputExample as Record<string, unknown>,
      inputSchema: CN_US_LANDED_COST_INPUT_JSON_SCHEMA as Record<string, unknown>,
      outputExample: CN_US_LANDED_COST_OUTPUT_EXAMPLE as Record<string, unknown>,
    }),
    [`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: PACKAGING_CLIFF_SEO_METADATA.priceUsd,
      serviceName: '2026 US FBA & UPS/FedEx Packaging Fee-Cliff Optimizer',
      description: PACKAGING_CLIFF_SEO_METADATA.description,
      tags: PACKAGING_CLIFF_SEO_METADATA.tags,
      inputExample: PACKAGING_CLIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: COMPLIANCE_GUARD_SEO_METADATA.priceUsd,
      serviceName: '2026 US Product Compliance & CPSC eFiling Guard',
      description: COMPLIANCE_GUARD_SEO_METADATA.description,
      tags: COMPLIANCE_GUARD_SEO_METADATA.tags,
      inputExample: COMPLIANCE_GUARD_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: config.supplierAudit.priceUsd,
      serviceName: 'China Supplier USCC, OFAC, UFLPA & BIS Screening',
      description: SUPPLIER_AUDIT_SEO_METADATA.description,
      tags: SUPPLIER_AUDIT_SEO_METADATA.tags,
      inputExample: SUPPLIER_AUDIT_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${CERT_LAB_VERIFY_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: config.certVerify.priceUsd,
      serviceName: 'UL / FCC / FDA / CPSC Certificate Scope, UDI & Lab Checks',
      description: CERT_LAB_VERIFY_SEO_METADATA.description,
      tags: CERT_LAB_VERIFY_SEO_METADATA.tags,
      inputExample: CERT_LAB_VERIFY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: CERT_LAB_VERIFY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: CERT_LAB_VERIFY_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${US_JOB_POSTING_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: US_JOB_POSTING_SEO_METADATA.priceUsd,
      serviceName: 'US Multi-State Job Posting Pay Transparency & Cross-Channel Drift Checker',
      description: US_JOB_POSTING_SEO_METADATA.description,
      tags: US_JOB_POSTING_SEO_METADATA.tags,
      inputExample: US_JOB_POSTING_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: headerSchema(US_JOB_POSTING_INPUT_JSON_SCHEMA),
      outputExample: US_JOB_POSTING_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${PROMO_PRICE_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: PROMO_PRICE_SEO_METADATA.priceUsd,
      serviceName: 'EU Omnibus Art. 6a (Aldi Süd C-330/23) & UK/US Promo Price Compliance Calculator',
      description: PROMO_PRICE_SEO_METADATA.description,
      tags: PROMO_PRICE_SEO_METADATA.tags,
      inputExample: PROMO_PRICE_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: headerSchema(PROMO_PRICE_INPUT_JSON_SCHEMA),
      outputExample: PROMO_PRICE_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
      serviceName: 'Cross-Platform App Release SDK Privacy Manifest & Store Declaration Diff Auditor',
      description: APP_SDK_PRIVACY_DIFF_SEO_METADATA.description,
      tags: APP_SDK_PRIVACY_DIFF_SEO_METADATA.tags,
      inputExample: APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: headerSchema(APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA),
      outputExample: APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${MAX_FOB_REVERSE_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: MAX_FOB_REVERSE_SEO_METADATA.priceUsd,
      serviceName: 'Reverse Target-Margin Max FOB & MOQ Quote Negotiator',
      description: MAX_FOB_REVERSE_SEO_METADATA.description,
      tags: MAX_FOB_REVERSE_SEO_METADATA.tags,
      inputExample: MAX_FOB_REVERSE_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: MAX_FOB_REVERSE_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: MAX_FOB_REVERSE_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.priceUsd,
      serviceName: 'B2B Entity, Payee, Email & Domain Age (RDAP/DNS/Sanctions) Consistency Checker',
      description: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description,
      tags: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.tags,
      inputExample: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${OSS_PACKAGE_HEALTH_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
      serviceName: 'Open-Source Package Health, OSV Vulnerability, OpenSSF & Commercial License Auditor',
      description: OSS_PACKAGE_HEALTH_SEO_METADATA.description,
      tags: OSS_PACKAGE_HEALTH_SEO_METADATA.tags,
      inputExample: OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: SHOPIFY_CATALOG_DIFF_SEO_METADATA.priceUsd,
      serviceName: 'Stateless Shopify Storefront Catalog, Price, Discount & Stockout Diff Engine',
      description: SHOPIFY_CATALOG_DIFF_SEO_METADATA.description,
      tags: SHOPIFY_CATALOG_DIFF_SEO_METADATA.tags,
      inputExample: SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      inputSchema: SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      outputExample: SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
  };
  // TLS terminates at the reverse proxy. Never quote an internal origin or a caller-supplied Host.
  for (const [key, route] of Object.entries(routes)) {
    route.resource = config.publicBaseUrl + key.slice(key.indexOf(' ') + 1);
  }
  return routes;
}

/**
 * Builds the real @x402/hono middleware with Base USDC exact scheme + Bazaar discovery extension.
 * Guarantees:
 * - Validation runs BEFORE this middleware (HTTP 400 never triggers 402).
 * - Settlement runs AFTER downstream handler and ONLY when status < 400 (HTTP 503 never settles).
 */
export function createX402Middleware(
  config: AppConfig,
  options: CreateX402Options = {},
): MiddlewareHandler {
  const facilitatorClient =
    options.facilitatorClient ??
    new HTTPFacilitatorClient({
      url: config.x402.facilitatorUrl,
      ...(config.x402.facilitatorApiKey
        ? {
            createAuthHeaders: async () => {
              const auth = { Authorization: `Bearer ${config.x402.facilitatorApiKey}` };
              return { verify: auth, settle: auth, supported: auth };
            },
          }
        : {}),
    });

  const resourceServer = new x402ResourceServer(facilitatorClient)
    .register(config.x402.network, new ExactEvmScheme())
    .registerExtension(bazaarResourceServerExtension);

  const routes = buildX402RoutesConfig(config);
  const syncOnStart = options.syncFacilitatorOnStart ?? true;

  return paymentMiddleware(routes, resourceServer, undefined, undefined, syncOnStart);
}
