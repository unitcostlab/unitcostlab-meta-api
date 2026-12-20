import { HTTPFacilitatorClient, type FacilitatorClient, type RouteConfig, type RoutesConfig } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '../config.js';
import { stripDoiPrefix } from '../combos/tools/paper-retraction-audit.js';
import { AD_LANDING_DRIFT_SEO_METADATA } from '../tools/ad-landing-drift/schema.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { CITATION_FRESHNESS_SEO_METADATA } from '../tools/citation-freshness-check/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA } from '../tools/cross-platform-topic-echo/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA } from '../tools/entity-domain-consistency/schema.js';
import { JOB_BOARD_VERIFY_SEO_METADATA } from '../tools/job-board-verify/schema.js';
import { LOCAL_HOURS_HOLIDAY_SEO_METADATA } from '../tools/local-hours-holiday-check/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA } from '../tools/max-fob-reverse-calc/schema.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA } from '../tools/oss-package-health-audit/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../tools/promo-price-compliance/schema.js';
import { SAAS_PRICING_DIFF_SEO_METADATA } from '../tools/saas-pricing-diff/schema.js';
import { SERP_INTENT_OVERLAP_SEO_METADATA } from '../tools/serp-intent-overlap/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA } from '../tools/shopify-catalog-diff/schema.js';
import { ECB_FX_NOTICE, UNIT_PRICE_NORMALIZE_SEO_METADATA } from '../tools/unit-price-normalize/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../tools/us-job-posting-compliance/schema.js';
import {
  AD_LANDING_DRIFT_INPUT_JSON_SCHEMA,
  AD_LANDING_DRIFT_OUTPUT_EXAMPLE,
  APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
  APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE,
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CERT_LAB_VERIFY_OUTPUT_EXAMPLE,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE,
  CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
  CITATION_FRESHNESS_OUTPUT_EXAMPLE,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_OUTPUT_EXAMPLE,
  CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA,
  CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_EXAMPLE,
  ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
  ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE,
  JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA,
  JOB_BOARD_VERIFY_OUTPUT_EXAMPLE,
  LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
  LOCAL_HOURS_HOLIDAY_OUTPUT_EXAMPLE,
  MAX_FOB_REVERSE_INPUT_JSON_SCHEMA,
  MAX_FOB_REVERSE_OUTPUT_EXAMPLE,
  OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
  OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE,
  PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
  PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE,
  productContracts,
  PROMO_PRICE_INPUT_JSON_SCHEMA,
  PROMO_PRICE_OUTPUT_EXAMPLE,
  SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA,
  SAAS_PRICING_DIFF_OUTPUT_EXAMPLE,
  SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA,
  SERP_INTENT_OVERLAP_OUTPUT_EXAMPLE,
  SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
  SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE,
  UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA,
  UNIT_PRICE_NORMALIZE_OUTPUT_EXAMPLE,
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

// The Bazaar validator treats format as metadata. Enforce ISO civil dates
// including 400-year leap cycles for clients without a format plug-in.
const civilDate = /^(?:\d{4}-(?:(?:0[1-9]|1[0-2])-(?:0[1-9]|1\d|2[0-8])|(?:0[13-9]|1[0-2])-(?:29|30)|(?:0[13578]|1[02])-31)|(?:\d\d(?:0[48]|[2468][048]|[13579][26])|(?:[02468][048]|[13579][26])00)-02-29)$/.source;

// Bazaar validates the entire discovery document, so all local references start
// at its root. Fold identical schemas once, including both Storefront connections.
// Keep the original constraints intact. Never change the shared OpenAPI schema.
function decisionHeader(schema: Record<string, unknown>, keepDefaults = false) {
  const body = JSON.parse(JSON.stringify(schema, function (key, value) {
    if (key === 'description' && typeof value === 'string') return undefined;
    if (!keepDefaults && key === 'default' && ('type' in this || 'anyOf' in this)) return undefined;
    if (keepDefaults && key === 'minimum' && typeof value === 'number' &&
      typeof this.exclusiveMinimum === 'number' && this.exclusiveMinimum >= value) {
      return undefined;
    }
    if (keepDefaults && value?.format === 'date' && value.type === 'string' && !value.pattern) {
      const { format: _ignored, ...rest } = value;
      return { ...rest, pattern: civilDate };
    }
    // A literal or an all-string enumeration already enforces the primitive type.
    if (keepDefaults && key === 'type' && (
      (typeof this.const === 'string' && value === 'string') ||
      (typeof this.const === 'boolean' && value === 'boolean') ||
      (typeof this.const === 'number' && value === 'number') ||
      (value === 'string' && Array.isArray(this.enum) && this.enum.every((item: unknown) => typeof item === 'string'))
    )) {
      return undefined;
    }
    return value;
  }));
  const seen = new Map<string, number>();
  const repeated = new Map<string, string>();
  const keyOf = (value: unknown) => {
    if (!value || typeof value !== 'object' || !('type' in value || 'anyOf' in value || 'enum' in value)) return '';
    const key = JSON.stringify(value);
    return key.length > 32 ? key : '';
  };
  JSON.stringify(body, (_, value) => {
    const key = keyOf(value);
    if (!key) return value;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return value;
    // Small bounds (e.g. money and identifiers) save space only after
    // enough occurrences to cover the definition and all references.
    if (!repeated.has(key)) {
      const id = String(repeated.size);
      const refSize = JSON.stringify({ $ref: '#/$defs/' + id }).length;
      if ((count - 1) * key.length > count * refSize + id.length + 4) repeated.set(key, id);
    }
    return undefined; // A repeated parent also shares its descendants.
  });
  if (!repeated.size) return { inputSchema: body };
  const fold = (node: unknown) => JSON.parse(JSON.stringify(node, (field, value) => {
    const id = field && repeated.get(keyOf(value));
    return id ? { $ref: '#/$defs/' + id } : value;
  }));
  const inputDefs = Object.fromEntries([...repeated].map(([key, id]) => [id, fold(JSON.parse(key))]));
  return { inputSchema: fold(body), inputDefs };
}

type ProductContract = typeof productContracts[number];
type QuoteContext = Parameters<NonNullable<RouteConfig['unpaidResponseBody']>>[0];

// Describe only data categories. A quote must never echo identifiers, terms,
// coordinates, or evidence, and must not run a lookup to determine the price.
async function preview(contract: ProductContract, context: QuoteContext) {
  const { catalog, guide } = contract;
  const { opt_in, read_first, limitation } = guide;
  const raw = opt_in || catalog.index === 35 ? await context.adapter.getBody?.() : {};
  const input = raw && typeof raw === 'object' ? raw as Record<string, unknown> : undefined;
  const mode = !input ? 'unknown' : opt_in && input[opt_in] ? 'live_requested' : 'snapshot';
  const lookups = mode === 'snapshot' ? [] : guide.lookups?.filter(lookup => {
    if (!input) return true;
    if (lookup.requires && !input[lookup.requires]) return false;
    if (lookup.condition === 'single_distinct_doi' && Array.isArray(input.works)) {
      return new Set(input.works.map(w => stripDoiPrefix(w.doi).toLowerCase())).size === 1;
    }
    return true;
  }) ?? [];
  return {
    credits_required: catalog.creditsPerCall,
    billing_policy: 'charge_on_200_only',
    charged: false,
    preflight: {
      mode, read_first, limitation, lookups,
      ...(catalog.index === 35 && input?.nhtsa_campaigns === null ? { missing_evidence: ['nhtsa_campaigns'] } : {}),
    },
  };
}

function buildRouteEntry(params: {
  config: AppConfig;
  priceUsd: number;
  serviceName: string;
  description: string;
  tags: readonly string[];
  inputExample: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
  inputDefs?: Record<string, unknown>;
  contract?: ProductContract;
} & ({ outputExample: Record<string, unknown> } | { outputSchema: Record<string, unknown> })) {
  const { config, priceUsd, serviceName, description, tags, inputExample, inputSchema } = params;
  const priceTag = `$${priceUsd.toFixed(2)}`;
  const discoveryExtensions = declareDiscoveryExtension({
    bodyType: 'json',
    input: inputExample,
    inputSchema,
    ...('outputExample' in params ? { output: { example: params.outputExample } } : {}),
  });
  const bazaar = discoveryExtensions.bazaar!;
  if (params.inputDefs) Object.assign(bazaar.schema, { $defs: params.inputDefs });
  if ('outputSchema' in params) {
    // The SDK only emits output.schema when given a truthy example. Describe
    // the optional example in the same slot without inventing a result.
    bazaar.info.output = { type: 'json' };
    bazaar.schema.properties.output = {
      type: 'object',
      properties: { type: { const: 'json' }, example: headerSchema(params.outputSchema) },
      required: ['type'],
    };
  }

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
    unpaidResponseBody: async (context: QuoteContext) => ({
      contentType: 'application/json',
      body: {
        error: 'PAYMENT_REQUIRED',
        message: `Pay ${priceTag} USDC on ${config.x402.network} via x402 PAYMENT-SIGNATURE header, or supply a prepaid Stripe API key via Authorization: Bearer ama_live_...`,
        price_usd: priceUsd,
        network: config.x402.network,
        docs: `${config.publicBaseUrl}/openapi.json`,
        ...(params.contract && await preview(params.contract, context)),
      },
    }),
  };
}

export function buildX402RoutesConfig(config: AppConfig): RoutesConfig {
  const fob = MAX_FOB_REVERSE_SEO_METADATA.inputExample;
  const legacy = OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample.packages[1];
  const lamp = (price: number) => [{ id: '1', handle: 'lamp', title: 'Lamp', variants: [{ id: '11', price, available: true }] }];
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
      description: 'Find the highest FOB that meets a US retail margin and compare MOQ, freight and packaging options.',
      tags: MAX_FOB_REVERSE_SEO_METADATA.tags.slice(0, 6),
      inputExample: {
        retail_price_usd: fob.retail_price_usd,
        target_net_margin_pct: fob.target_net_margin_pct,
        quantity: fob.quantity,
        hts_code: fob.hts_code,
        freight_per_unit_usd: fob.freight_per_unit_usd,
        fulfillment_fee_usd: MAX_FOB_REVERSE_OUTPUT_EXAMPLE.unit_economics.fulfillment_fee_usd,
        supplier_quotes: [fob.supplier_quotes[1]],
      },
      ...decisionHeader(MAX_FOB_REVERSE_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: MAX_FOB_REVERSE_OUTPUT_EXAMPLE.verdict,
        max_fob_result: { max_unit_fob_usd: MAX_FOB_REVERSE_OUTPUT_EXAMPLE.max_fob_result.max_unit_fob_usd },
        decision: { action: MAX_FOB_REVERSE_OUTPUT_EXAMPLE.decision.action },
      },
    }),
    [`POST ${ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.priceUsd,
      serviceName: 'B2B Entity, Payee, Email & Domain Age (RDAP/DNS/Sanctions) Consistency Checker',
      description: 'Compare supplier, payee, verified records, domain evidence and sanctions before a wire. Never authorizes payment.',
      tags: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.tags,
      inputExample: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      ...decisionHeader(ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE.verdict,
        payment_review: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE.payment_review,
        needs_verification: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE.needs_verification,
      },
    }),
    [`POST ${OSS_PACKAGE_HEALTH_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
      serviceName: 'npm & PyPI release review',
      description: 'Check direct dependencies, licenses, OSV and upgrade candidates.',
      tags: ['npm-audit', 'pypi-audit', 'osv-vulnerabilities', 'license-compliance', 'openssf-scorecard'],
      // Keep one reproducible blocked release in the payment header. The
      // complete batch example stays in OpenAPI, with the full input schema here.
      inputExample: {
        include_live_lookup: false,
        packages: [{
          ecosystem: legacy.ecosystem, name: legacy.name, version: legacy.version,
          provided_metadata: {
            license: legacy.provided_metadata.license, deprecated: legacy.provided_metadata.deprecated,
            known_vulns: legacy.provided_metadata.known_vulns,
          },
        }],
      },
      ...decisionHeader(OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA),
      outputExample: {
        overall_verdict: OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE.overall_verdict,
        packages: [{ name: legacy.name, resolved_version: legacy.version,
          next_action: OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE.packages[1].next_action }],
      },
    }),
    [`POST ${SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: SHOPIFY_CATALOG_DIFF_SEO_METADATA.priceUsd,
      serviceName: 'Shopify Catalog Diff',
      description: 'Track price cuts, promotions and stock changes across authorized snapshots.',
      tags: SHOPIFY_CATALOG_DIFF_SEO_METADATA.tags.slice(0, 4),
      inputExample: { baseline_products: lamp(49), current_products: lamp(39) },
      ...decisionHeader(SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE.verdict,
        summary: { in_stock_price_cuts_count: 1, matched_basket_change_pct: -20.41 },
      },
    }),
    [`POST ${SAAS_PRICING_DIFF_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: SAAS_PRICING_DIFF_SEO_METADATA.priceUsd,
      serviceName: SAAS_PRICING_DIFF_SEO_METADATA.title,
      description: 'Compare a SaaS renewal at the same seat count and usage. Get annual cost, price changes and a negotiation target.',
      tags: SAAS_PRICING_DIFF_SEO_METADATA.tags,
      inputExample: {
        workload_benchmark: { seats: 4 },
        baseline: { plans: [{ name: 'Starter', monthly_price_usd: 29, billing_unit: 'flat_workspace' }] },
        current: { plans: [{ name: 'Starter', monthly_price_usd: 25, billing_unit: 'per_seat' }] },
      },
      ...decisionHeader(SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: SAAS_PRICING_DIFF_OUTPUT_EXAMPLE.verdict,
        decision: { action: SAAS_PRICING_DIFF_OUTPUT_EXAMPLE.decision.action, annual_delta_usd: SAAS_PRICING_DIFF_OUTPUT_EXAMPLE.decision.annual_delta_usd },
      },
    }),
    [`POST ${JOB_BOARD_VERIFY_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: JOB_BOARD_VERIFY_SEO_METADATA.priceUsd,
      serviceName: JOB_BOARD_VERIFY_SEO_METADATA.title,
      description: 'Verify a vacancy against its official board and check whether location restrictions match the applicant.',
      tags: JOB_BOARD_VERIFY_SEO_METADATA.tags,
      inputExample: JOB_BOARD_VERIFY_SEO_METADATA.inputExample,
      ...decisionHeader(JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: JOB_BOARD_VERIFY_OUTPUT_EXAMPLE.verdict,
        decision: { action: JOB_BOARD_VERIFY_OUTPUT_EXAMPLE.decision.action },
      },
    }),
    [`POST ${AD_LANDING_DRIFT_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: AD_LANDING_DRIFT_SEO_METADATA.priceUsd,
      serviceName: AD_LANDING_DRIFT_SEO_METADATA.title,
      description: 'Check ad claims against the selected offer, visible landing copy and structured price, stock and promotion terms.',
      tags: AD_LANDING_DRIFT_SEO_METADATA.tags,
      inputExample: AD_LANDING_DRIFT_SEO_METADATA.inputExample,
      ...decisionHeader(AD_LANDING_DRIFT_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: AD_LANDING_DRIFT_OUTPUT_EXAMPLE.verdict,
        decision: { action: AD_LANDING_DRIFT_OUTPUT_EXAMPLE.decision.action },
      },
    }),
    [`POST ${UNIT_PRICE_NORMALIZE_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: UNIT_PRICE_NORMALIZE_SEO_METADATA.priceUsd,
      serviceName: UNIT_PRICE_NORMALIZE_SEO_METADATA.title,
      description: 'Compare landed unit and whole-pack prices with optional FX. ' + ECB_FX_NOTICE,
      tags: UNIT_PRICE_NORMALIZE_SEO_METADATA.tags,
      inputExample: UNIT_PRICE_NORMALIZE_SEO_METADATA.inputExample,
      ...decisionHeader(UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: UNIT_PRICE_NORMALIZE_OUTPUT_EXAMPLE.verdict,
        decision: { action: UNIT_PRICE_NORMALIZE_OUTPUT_EXAMPLE.decision.action, total_target: UNIT_PRICE_NORMALIZE_OUTPUT_EXAMPLE.decision.total_target },
      },
    }),
    [`POST ${CITATION_FRESHNESS_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: CITATION_FRESHNESS_SEO_METADATA.priceUsd,
      serviceName: CITATION_FRESHNESS_SEO_METADATA.title,
      description: 'Prioritize repairs for broken or changed citations, unsupported figures and withdrawn papers.',
      tags: CITATION_FRESHNESS_SEO_METADATA.tags,
      inputExample: CITATION_FRESHNESS_SEO_METADATA.inputExample,
      ...decisionHeader(CITATION_FRESHNESS_INPUT_JSON_SCHEMA),
      outputExample: {
        overall_verdict: CITATION_FRESHNESS_OUTPUT_EXAMPLE.overall_verdict,
        decision: { action: CITATION_FRESHNESS_OUTPUT_EXAMPLE.decision.action },
      },
    }),
    [`POST ${LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: LOCAL_HOURS_HOLIDAY_SEO_METADATA.priceUsd,
      serviceName: LOCAL_HOURS_HOLIDAY_SEO_METADATA.title,
      description: 'Compare map and official hours for a visit. Account for holidays, local time and visit duration.',
      tags: LOCAL_HOURS_HOLIDAY_SEO_METADATA.tags,
      inputExample: {
        business_name: 'Harbor Hardware', country_code: 'US', target_date: '2026-12-25', target_time: '17:45', visit_minutes: 30,
        official_hours: { fri: '08:00-18:00' }, map_hours: { fri: '08:00-21:00' },
      },
      ...decisionHeader(LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: LOCAL_HOURS_HOLIDAY_OUTPUT_EXAMPLE.verdict,
        decision: { action: LOCAL_HOURS_HOLIDAY_OUTPUT_EXAMPLE.decision.action },
      },
    }),
    [`POST ${SERP_INTENT_OVERLAP_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: SERP_INTENT_OVERLAP_SEO_METADATA.priceUsd,
      serviceName: SERP_INTENT_OVERLAP_SEO_METADATA.title,
      description: 'Plan SEO pages using ranked URLs, top-three overlap and optional second samples. Hold ambiguous pairs for review.',
      tags: SERP_INTENT_OVERLAP_SEO_METADATA.tags,
      inputExample: SERP_INTENT_OVERLAP_SEO_METADATA.inputExample,
      ...decisionHeader(SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: SERP_INTENT_OVERLAP_OUTPUT_EXAMPLE.verdict,
        decision: { action: SERP_INTENT_OVERLAP_OUTPUT_EXAMPLE.decision.action },
      },
    }),
    [`POST ${CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.priceUsd,
      serviceName: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.title,
      description: 'Separate repeated topics from isolated or syndicated posts across platforms. Optional live search.',
      tags: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.tags,
      inputExample: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.inputExample,
      ...decisionHeader(CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA),
      outputExample: {
        verdict: CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_EXAMPLE.verdict,
        decision: { action: CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_EXAMPLE.decision.action },
      },
    }),
  };
  for (const contract of productContracts) {
    const { catalog, inputSchema, outputSchema } = contract;
    routes[`POST ${catalog.routePath}`] = buildRouteEntry({
      config, contract,
      priceUsd: catalog.priceUsd,
      serviceName: catalog.title,
      description: catalog.description,
      tags: catalog.tags,
      inputExample: catalog.inputExample,
      ...decisionHeader(inputSchema, true),
      outputSchema,
    });
  }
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
