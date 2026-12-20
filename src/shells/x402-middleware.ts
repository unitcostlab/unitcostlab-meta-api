import { HTTPFacilitatorClient, type FacilitatorClient, type RouteConfig, type RoutesConfig } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '../config.js';
import { RECIPES, recipeInputJsonSchema, recipeOutputJsonSchema } from '../recipes/index.js';
import { compactRequired, compactResponseScalar } from './compact-required.js';
import { stripDoiPrefix } from '../combos/tools/paper-retraction-audit.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { CITATION_FRESHNESS_SEO_METADATA } from '../tools/citation-freshness-check/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA } from '../tools/entity-domain-consistency/schema.js';
import { JOB_BOARD_VERIFY_SEO_METADATA } from '../tools/job-board-verify/schema.js';
import { LOCAL_HOURS_HOLIDAY_SEO_METADATA } from '../tools/local-hours-holiday-check/schema.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA } from '../tools/oss-package-health-audit/schema.js';
import { SAAS_PRICING_DIFF_SEO_METADATA } from '../tools/saas-pricing-diff/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA } from '../tools/shopify-catalog-diff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import {
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CERT_LAB_VERIFY_OUTPUT_EXAMPLE,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE,
  CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
  CITATION_FRESHNESS_OUTPUT_EXAMPLE,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_OUTPUT_EXAMPLE,
  ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
  ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE,
  JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA,
  JOB_BOARD_VERIFY_OUTPUT_EXAMPLE,
  LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
  LOCAL_HOURS_HOLIDAY_OUTPUT_EXAMPLE,
  OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
  OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE,
  productContracts,
  SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA,
  SAAS_PRICING_DIFF_OUTPUT_EXAMPLE,
  SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
  SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE,
} from './monid-connector.js';

export interface CreateX402Options {
  facilitatorClient?: FacilitatorClient;
  syncFacilitatorOnStart?: boolean;
}

// The entire Bazaar extension is base64-encoded in one PAYMENT-REQUIRED header.
// Keep the output shape identical to the public contract, apart from prose
// and the date format annotation. Input constraints are compacted separately.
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

const quoteDescriptions: Readonly<Partial<Record<number, string>>> = {
  26: 'Check iOS reviews or supplied rollout data.',
};

// Convert large, locally generated currency lists into exact alternatives, not
// a general three-letter check. Some providers add a redundant length/character
// check to the same list. Prove it accepts every code before sharing a definition.
function compactCodes(value: Record<string, unknown>, codes: unknown[]) {
  if (codes.length < 32 || !codes.every(c => typeof c === 'string' && /^[A-Z]{3}$/.test(c))) return value;
  const { enum: _codes, pattern, minLength, maxLength, ...rest } = value;
  if ((rest.type !== undefined && rest.type !== 'string') ||
    (typeof minLength === 'number' && minLength > 3) || (typeof maxLength === 'number' && maxLength < 3)) return value;
  if (typeof pattern === 'string') {
    const constraint = new RegExp(pattern, 'u');
    if (!codes.every(code => constraint.test(String(code)))) return value;
  }
  return { ...rest, type: 'string', maxLength: 3, pattern: '^(?:' + codes.join('|') + ')$' };
}

// "Not any one of these keys" is exactly an object with a false schema for
// each forbidden key. Including type:object also excludes non-object values,
// for which required would otherwise succeed, so the negation would fail.
function forbiddenKeys(value: Record<string, unknown>, denied: Record<string, unknown>[]) {
  if ('type' in value || 'properties' in value || denied.length < 3 ||
    Object.keys(value.not as object).length !== 1 || !denied.every(rule => rule && Object.keys(rule).length === 1 &&
      Array.isArray(rule.required) && rule.required.length === 1 && typeof rule.required[0] === 'string')) return value;
  const { not: _ignored, ...rest } = value;
  return { ...rest, type: 'object', properties: Object.fromEntries(denied.map(r => [(r.required as string[])[0], false])) };
}

// Bazaar validates the entire discovery document, so all local references start
// at its root. Fold identical schemas once, including both Storefront connections.
// Keep the original constraints intact. Never change the shared OpenAPI schema.
function decisionHeader(schema: Record<string, unknown>, keepDefaults = false) {
  // Explicit true or {} evaluates extra keys, which matters only if the
  // contract also uses unevaluatedProperties. Never strip an explicit false.
  const original = JSON.stringify(schema);
  const tracksExtraKeys = original.includes('"unevaluatedProperties"');
  const body = JSON.parse(JSON.stringify(schema, function (key, value) {
    if (key === 'description' && typeof value === 'string') return undefined;
    // Bazaar already carries the full input example. Do not duplicate the
    // OpenAPI field annotations in the size-constrained payment header.
    if (key === 'example' && typeof this.description === 'string') return undefined;
    if (!tracksExtraKeys && key === 'additionalProperties' && this.type === 'object' &&
      (value === true || (value && typeof value === 'object' && !Object.keys(value).length))) return undefined;
    if (Array.isArray(value?.enum) && value.enum.length >= 32) return compactCodes(value, value.enum);
    if (Array.isArray(value?.not?.anyOf)) return forbiddenKeys(value, value.not.anyOf);
    if (!keepDefaults && key === 'default' &&
      (typeof this.type === 'string' || Array.isArray(this.type) || Array.isArray(this.anyOf))) return undefined;
    if (key === 'minimum' && typeof value === 'number' &&
      typeof this.exclusiveMinimum === 'number' && this.exclusiveMinimum >= value) {
      return undefined;
    }
    if (value?.type === 'integer' && value.exclusiveMinimum === 0 &&
      (value.minimum === undefined || value.minimum <= 1)) {
      const { exclusiveMinimum: _ignored, ...rest } = value;
      return { ...rest, minimum: 1 };
    }
    if (keepDefaults && value?.format === 'date' && value.type === 'string' && !value.pattern) {
      const { format: _ignored, ...rest } = value;
      return { ...rest, pattern: civilDate };
    }
    if (value?.type === 'object') return compactRequired(value);
    return value && typeof value === 'object' && !Array.isArray(value) ? compactResponseScalar(value) : value;
  }));
  // Anchor the first occurrence in place. All subsequent references stay
  // within the same Bazaar document. Never rebind a pre-existing reference.
  if (/"\$(?:id|ref|anchor|dynamicRef|dynamicAnchor)":/.test(original)) return { inputSchema: body };
  const names = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const seen = new Map<string, number>();
  const repeated = new Map<string, string>();
  const keys = new WeakMap<object, string>();
  JSON.stringify(body, (field, node) => {
    // Literal objects cannot host anchors. Keep tuple members inline too:
    // the Bazaar validator does not index anchors inside prefixItems.
    if (['default', 'const', 'enum', 'examples', 'prefixItems'].includes(field)) return undefined;
    if (!node || typeof node !== 'object' || (typeof node.type !== 'string' && !Array.isArray(node.type)
      && !Array.isArray(node.anyOf) && !Array.isArray(node.enum))) return node;
    const key = JSON.stringify(node);
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    keys.set(node, key);
    if (count === 1) return node;
    if (!repeated.has(key)) {
      const id = names[repeated.size] ?? 's' + repeated.size.toString(36);
      const ref = JSON.stringify({ $ref: '#' + id }).length;
      const overhead = JSON.stringify({ $anchor: id }).length - 1;
      if ((count - 1) * (Buffer.byteLength(key) - ref) > overhead) repeated.set(key, id);
    }
    return undefined; // Descendants of a shared object are counted only once.
  });
  if (!repeated.size) return { inputSchema: body };
  const defined = new Set<string>();
  const inputSchema = JSON.parse(JSON.stringify(body, (_, value) => {
    const key = keys.get(value);
    const id = key && repeated.get(key);
    if (!id) return value;
    if (defined.has(id)) return { $ref: '#' + id };
    defined.add(id);
    return { ...value, $anchor: id };
  }));
  return { inputSchema };
}

type ProductContract = typeof productContracts[number];
type QuoteContext = Parameters<NonNullable<RouteConfig['unpaidResponseBody']>>[0];

// Describe only data categories. A quote must never echo identifiers, terms,
// coordinates, or evidence, and must not run a lookup to determine the price.
async function preview(contract: ProductContract, context: QuoteContext) {
  const { catalog, guide } = contract;
  const { opt_in, additional_opt_in, read_first, limitation } = guide;
  const raw = opt_in ? await context.adapter.getBody?.() : {};
  const input = raw && typeof raw === 'object' ? raw as Record<string, unknown> : undefined;
  const mode = !input ? 'unknown' : (opt_in && input[opt_in]) || (additional_opt_in && input[additional_opt_in])
    ? 'live_requested' : 'snapshot';
  const lookups = mode === 'snapshot' ? [] : guide.lookups?.filter(lookup => {
    if (!input) return true;
    if (lookup.requires && !input[lookup.requires]) return false;
    if (lookup.condition === 'apple_feed') return input.review_feed !== 'monid';
    if (lookup.condition === 'monid_feed') return input.review_feed === 'monid';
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

function buildOfficialX402RoutesConfig(config: AppConfig): RoutesConfig {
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
      ...decisionHeader(CN_US_LANDED_COST_INPUT_JSON_SCHEMA, true),
      outputExample: CN_US_LANDED_COST_OUTPUT_EXAMPLE as Record<string, unknown>,
    }),
    [`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: COMPLIANCE_GUARD_SEO_METADATA.priceUsd,
      serviceName: '2026 US Product Compliance & CPSC eFiling Guard',
      description: COMPLIANCE_GUARD_SEO_METADATA.description,
      tags: COMPLIANCE_GUARD_SEO_METADATA.tags,
      inputExample: COMPLIANCE_GUARD_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      ...decisionHeader(US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA, true),
      outputExample: US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: config.supplierAudit.priceUsd,
      serviceName: 'China Supplier USCC, OFAC, UFLPA & BIS Screening',
      description: SUPPLIER_AUDIT_SEO_METADATA.description,
      tags: SUPPLIER_AUDIT_SEO_METADATA.tags,
      inputExample: SUPPLIER_AUDIT_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      ...decisionHeader(CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA, true),
      outputExample: CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
    }),
    [`POST ${CERT_LAB_VERIFY_SEO_METADATA.routePath}`]: buildRouteEntry({
      config,
      priceUsd: config.certVerify.priceUsd,
      serviceName: 'UL / FCC / FDA / CPSC Certificate Scope, UDI & Lab Checks',
      description: CERT_LAB_VERIFY_SEO_METADATA.description,
      tags: CERT_LAB_VERIFY_SEO_METADATA.tags,
      inputExample: CERT_LAB_VERIFY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      ...decisionHeader(CERT_LAB_VERIFY_INPUT_JSON_SCHEMA, true),
      outputExample: CERT_LAB_VERIFY_OUTPUT_EXAMPLE as unknown as Record<string, unknown>,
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
      description: 'Compare prices and stock in authorized snapshots.',
      tags: SHOPIFY_CATALOG_DIFF_SEO_METADATA.tags.slice(0, 4),
      // A matched variant is enough to show a price drop. Do not imply the
      // sample covers all listings or spend the gateway's header budget on it.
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
      description: 'Compare SaaS renewal costs at equal usage.',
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
  };
  for (const contract of productContracts) {
    const { catalog, inputSchema, outputSchema } = contract;
    routes[`POST ${catalog.routePath}`] = buildRouteEntry({
      config, contract,
      priceUsd: catalog.priceUsd,
      serviceName: catalog.title,
      description: quoteDescriptions[catalog.index] ?? catalog.description,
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

/** Dedicated recipe quotes. The middleware mounts these alongside the official data routes. */
export function buildRecipeX402RoutesConfig(config: AppConfig): RoutesConfig {
  const routes: Record<string, RouteConfig> = {};
  for (const recipe of RECIPES) {
    const inputSchema = recipeInputJsonSchema(recipe);
    const outputSchema = recipeOutputJsonSchema(recipe);
    const entry: RouteConfig = buildRouteEntry({
      config,
      priceUsd: recipe.priceUsd,
      serviceName: recipe.discoverability.registryTitle,
      description: recipe.discoverability.registryDescription,
      tags: recipe.tags.slice(0, 6),
      inputExample: recipe.inputExample,
      ...decisionHeader(inputSchema, true),
      outputSchema,
    });
    entry.unpaidResponseBody = async () => ({
      contentType: 'application/json',
      body: {
        error: 'PAYMENT_REQUIRED',
        message: `Pay $${recipe.priceUsd.toFixed(2)} USDC on ${config.x402.network} via x402 PAYMENT-SIGNATURE header, or supply a prepaid Stripe API key via Authorization: Bearer ama_live_...`,
        price_usd: recipe.priceUsd,
        credits_required: recipe.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        charged: false,
        network: config.x402.network,
        docs: `${config.publicBaseUrl}/openapi/recipes/${recipe.slug}.json`,
      },
    });
    entry.resource = config.publicBaseUrl + recipe.routePath;
    routes[`POST ${recipe.routePath}`] = entry;
  }
  return routes;
}

/** The exported quote catalog and the middleware must cover exactly the same operations. */
export function buildX402RoutesConfig(config: AppConfig): RoutesConfig {
  return {
    ...buildRecipeX402RoutesConfig(config),
    ...buildOfficialX402RoutesConfig(config),
  };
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
