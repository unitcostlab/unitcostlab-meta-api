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
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ZodTypeAny } from 'zod';
import type { AppConfig } from '../config.js';
import { getStudioToolCatalog } from '../core/catalog.js';
import { compileMcpDescription, enrichInputJsonSchema } from '../core/discoverability.js';
import { products } from '../products/registry.js';
import {
  RECIPES, buildRecipesOpenApiSpec, compileRecipeMcpDescription,
  recipeInputJsonSchema, recipeOutputJsonSchema,
} from '../recipes/index.js';
import { compactRequired, compactResponseScalar } from './compact-required.js';
import {
  CERT_CLAIM_TYPES,
  CERT_LAB_VERIFY_SEO_METADATA,
  CERT_MARKETPLACES,
  CERT_PRODUCT_SCOPES,
  CertLabVerifyInputBaseSchema,
  FCC_AUTH_TYPES,
} from '../tools/cert-lab-verify/schema.js';
import { ChinaSupplierAuditInputBaseSchema, SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import {
  CITATION_FRESHNESS_SEO_METADATA,
  CitationFreshnessInputBaseSchema,
} from '../tools/citation-freshness-check/schema.js';
import {
  CnUsLandedCostInputBaseSchema,
  type CnUsLandedCostOutput,
  TARGET_AUDIENCES,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA, EntityDomainConsistencyInputBaseSchema } from '../tools/entity-domain-consistency/schema.js';
import {
  JOB_BOARD_VERIFY_SEO_METADATA,
  JobBoardVerifyInputBaseSchema,
} from '../tools/job-board-verify/schema.js';
import {
  LOCAL_HOURS_HOLIDAY_SEO_METADATA,
  LocalHoursHolidayInputBaseSchema,
} from '../tools/local-hours-holiday-check/schema.js';
import {
  OssPackageHealthInputBaseSchema,
  OSS_PACKAGE_HEALTH_SEO_METADATA,
} from '../tools/oss-package-health-audit/schema.js';
import {
  SAAS_PRICING_DIFF_SEO_METADATA,
  SaasPricingDiffInputBaseSchema,
} from '../tools/saas-pricing-diff/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA, ShopifyCatalogDiffInputBaseSchema } from '../tools/shopify-catalog-diff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  COMPLIANCE_MATERIAL_FLAGS,
  FULL_PGA_FIELDS,
  UsComplianceGuardInputSchema,
  SALES_CHANNELS,
} from '../tools/us-compliance-guard/schema.js';

// Discovery clients sample required properties and the first alternative.
// Surface evidence choices already enforced by Zod, preferring offline examples.
const exampleBySlug = new Map(getStudioToolCatalog().map(tool => [tool.slug, tool.inputExample]));
function discoveryInput<T extends Record<string, unknown>>(slug: string, input: T): T {
  type Branch = { required?: string[]; properties?: Record<string, unknown> };
  const exampleFields = exampleBySlug.get(slug)!;
  const schema = enrichInputJsonSchema(slug, input) as T & {
    properties: Record<string, Record<string, unknown>>; anyOf?: Branch[];
  };
  const has = (...required: string[]) => ({ required });
  switch (slug) {
    case 'oss-package-health-audit':
      schema.anyOf = [has('packages'), has('npm_lock')];
      break;
    case 'saas-pricing-diff':
      schema.anyOf = [has('baseline'), {
        ...has('current'), properties: { current: { anyOf: [has('pricing_url'), has('page_html'), has('page_text')] } },
      }];
      break;
    case 'job-board-verify':
      schema.anyOf = [
        ...['official_jobs_snapshot', 'official_page_html', 'listing_excerpt', 'ats_board_token', 'company_careers_url']
          .map(field => has('company_name', 'claimed_title', field)),
        has('placement', 'ats_board_token', 'claimed_job_id'),
      ];
      break;
    case 'local-hours-holiday-check':
      schema.anyOf = ['official_hours', 'map_hours', 'official_special_hours', 'official_page_html', 'official_url',
        'holiday_override_status'].map(key => has(key));
      break;
    case 'eu-global-entity-kyb-graph':
      schema.anyOf = ['gleif_records', 'registry_packet', 'companies_house_record', 'companies_house_profile',
        'vies_record', 'live'].flatMap(field => [has('payee_name', field), has('invoice_xml', field)]);
      break;
    case 'app-market-review-triage':
      schema.anyOf = [has('stores'), has('rollout'), has('live_ios_reviews')];
      break;
    case 'ai-site-readiness-audit':
      schema.anyOf = [has('snapshot'), has('live')];
      break;
    case 'outdoor-event-weather-guard':
      schema.anyOf = [has('observed_at', 'nws_alerts'), has('live_nws')];
      break;
  }
  const matches = (branch: Branch) => branch.required?.every(key => Object.hasOwn(exampleFields, key)) ?? false;
  if (schema.anyOf) {
    schema.anyOf = [...schema.anyOf].sort((a, b) => Number(matches(b)) - Number(matches(a)));
  }
  for (const [key, example] of Object.entries(exampleFields)) {
    const field = schema.properties[key];
    if (!field) continue;
    const annotated = { ...field, example };
    // An empty default is invalid when this branch needs nonempty evidence.
    if (Array.isArray(field.default) && !field.default.length && schema.anyOf?.[0]?.required?.includes(key)) {
      Reflect.deleteProperty(annotated, 'default');
    }
    schema.properties[key] = annotated;
  }
  return schema;
}

// One request definition for REST, WebMCP, x402 discovery and the Monid manifest.
// Cross-field checks still run before the payment gate.
const { $schema: _dialect, ...request } = zodToJsonSchema(CnUsLandedCostInputBaseSchema, {
  $refStrategy: 'none',
  target: 'jsonSchema7',
});
if (!('properties' in request)) throw new Error('Expected landed cost object schema');
export const CN_US_LANDED_COST_INPUT_JSON_SCHEMA = discoveryInput('cn-us-landed-cost', {
  ...request,
  properties: {
    ...request.properties,
    origin_country: { type: 'string', enum: ['CN', 'HK'], default: 'CN' },
    destination_country: { type: 'string', enum: ['US'], default: 'US' },
  },
  anyOf: [{ required: ['hts_code'] }, { required: ['product_description'] }],
  allOf: [
    { if: { required: ['compare_shipping'], properties: { compare_shipping: { const: true } }, not: { required: ['freight_quotes_usd'] } },
      then: { required: ['unit_weight_kg', 'carton_cm', 'units_per_carton'] } },
    { if: { required: ['freight_quotes_usd'] },
      then: { properties: { freight_quotes_usd: { minProperties: 2 }, freight_usd: { type: 'null' }, compare_shipping: { const: true } } } },
    { if: { required: ['units_per_carton'] }, then: { required: ['carton_cm'] } },
  ],
});

// Start from the whole allowed input, then overlay channel-specific constraints
// below. A hand-picked list can silently hide a new optional source document.
function evidenceFields(schema: ZodTypeAny) {
  const json = zodToJsonSchema(schema, { $refStrategy: 'none', target: 'jsonSchema7' });
  if (!('properties' in json)) throw new Error('Expected evidence object schema');
  return json.properties;
}

export const US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA = discoveryInput('us-compliance-guard', {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...evidenceFields(UsComplianceGuardInputSchema),
    product_description: { type: 'string', minLength: 5, maxLength: 400 },
    hts_code: { type: 'string', description: 'Optional 6/8/10-digit USITC HTSUS code.' },
    upc: {
      type: 'string',
      pattern: '^\\d{8,14}$',
      description: '8-14 digit GTIN/UPC string preserving leading zeros.',
    },
    brand: { type: 'string', minLength: 1, maxLength: 80 },
    model: { type: 'string', minLength: 1, maxLength: 80 },
    target_audience: { type: 'string', enum: [...TARGET_AUDIENCES], default: 'general' },
    material_flags: {
      type: 'array',
      items: { type: 'string', enum: [...COMPLIANCE_MATERIAL_FLAGS] },
      maxItems: 9,
      default: [],
    },
    sales_channel: { type: 'string', enum: [...SALES_CHANNELS], default: 'amazon_us' },
    entry_date: { type: 'string', format: 'date', description: 'US consumption entry or withdrawal date. Defaults to current UTC date.' },
    entry_route: { type: 'string', enum: ['standard', 'ftz_withdrawal', 'international_mail', 'domestic'] },
    pga_mode: { type: 'string', enum: ['full', 'reference'], default: 'full' },
    pga_fields: {
      type: 'array', items: { type: 'string', enum: [...FULL_PGA_FIELDS, 'certifier_id', 'version_id'] },
      maxItems: 7, default: [], description: 'Field names already prepared. Do not submit actual contact information.',
    },
    include_cpsc_recalls: { type: 'boolean', default: true },
    listing_title: {
      type: 'string',
      minLength: 1,
      maxLength: 300,
      description: 'Optional Amazon/TikTok/Shopify listing title to lint for EPA FIFRA, FDA disease/approved, UL/FCC/Made-in-USA claim violations.',
    },
    bullet_points: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 600 },
      maxItems: 10,
      description: 'Optional listing bullet points to scan for prohibited claims & adult-collectible toy-keyword leaks.',
    },
    a_plus_text: {
      type: 'string',
      minLength: 1,
      maxLength: 3000,
      description: 'Optional A+ / PDP description text for deterministic copy-compliance linting.',
    },
    bom_materials: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 80 },
      maxItems: 15,
      description: 'Optional BOM materials (e.g. PVC, brass, polyurethane foam) for California Prop 65 2025-2028 named-chemical short-form warning checks.',
    },
    origin_country: {
      type: 'string',
      pattern: '^[A-Z]{2}$',
      default: 'CN',
      description: '2-letter ISO manufacturing origin (triggers FTC Made in USA conflict if non-US origin claims Made in USA).',
    },
    target_states: {
      type: 'array',
      items: { type: 'string', pattern: '^[A-Z]{2}$' },
      maxItems: 10,
      default: ['CA'],
      description: 'Target US destination states (defaults to ["CA"] for Prop 65 enforcement coverage).',
    },
  },
  required: ['product_description'],
});

export const CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA = discoveryInput('china-supplier-audit', {
  type: 'object',
  additionalProperties: false,
  dependentRequired: { beneficiary_uscc: ['beneficiary_name'], exporter_uscc: ['exporter_name'], manufacturer_uscc: ['manufacturer_name'] },
  if: { required: ['verify_registration'], properties: { verify_registration: { const: true } } },
  then: { required: ['uscc'] },
  properties: {
    ...evidenceFields(ChinaSupplierAuditInputBaseSchema),
    supplier_name: { type: 'string', minLength: 2, maxLength: 200 },
    supplier_name_en: { type: 'string', minLength: 2, maxLength: 200 },
    beneficiary_name: { type: 'string', minLength: 2, maxLength: 200, description: 'Corporate payee only. No bank numbers.' },
    exporter_name: { type: 'string', minLength: 2, maxLength: 200 },
    manufacturer_name: { type: 'string', minLength: 2, maxLength: 200 },
    include_trade_signals: {
      type: 'boolean', default: false,
      description: 'Opt in to send only the supplier name to Monid/Tendata for candidate and prior-year import-line counts. Requires configured gateway.',
    },
    uscc: {
      type: 'string',
      pattern: '^[0-9A-Z]{18}$',
      description: '18-character China Unified Social Credit Code (GB 32100-2015).',
    },
    city_or_address: { type: 'string', minLength: 2, maxLength: 240 },
    business_scope: { type: 'string', minLength: 2, maxLength: 800 },
    product_category: { type: 'string', minLength: 2, maxLength: 80 },
    claimed_certifications: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 60 },
      maxItems: 12,
      default: [],
    },
    claimed_direct_us_exports: { type: 'boolean', default: false },
    provided_bol_count: { type: ['integer', 'null'], minimum: 0, maximum: 100000, description: 'Caller assertion only. Never verifies direct exporting.' },
  },
  required: ['supplier_name'],
});

export const CERT_LAB_VERIFY_INPUT_JSON_SCHEMA = discoveryInput('cert-lab-verify', {
  type: 'object',
  additionalProperties: false,
  dependentRequired: {
    cpsc_scopes: ['cpsc_lab_id'],
    fda_product_code: ['fda_510k_number'],
    fda_udi_di: ['fda_510k_number'],
    fda_lot: ['fda_udi_di'],
  },
  allOf: [{
    if: { required: ['device_record'] },
    then: { required: ['fda_510k_number'], properties: { fda_510k_number: { pattern: '^K[0-9]{6}$' } } },
  }, {
    if: { required: ['product_model'] },
    then: { anyOf: ['fda_510k_number', 'mark_documents', 'ul_file_number', 'fcc_id'].map(k => ({ required: [k] })) },
  }],
  if: { anyOf: [{ required: ['fda_udi_di'] }, { required: ['include_udi_lookup'], properties: { include_udi_lookup: { const: true } } }] },
  then: {
    required: ['fda_510k_number'],
    anyOf: [{ required: ['fda_udi_di'] }, { required: ['product_model'] }],
    properties: { include_live_fda_lookup: { const: true }, include_udi_lookup: { const: true }, fda_510k_number: { pattern: '^(K|DEN|P)[0-9]{6}$' } },
  },
  anyOf: [
    ...['fcc_id', 'ul_file_number', 'ul_standard', 'fda_registration_number', 'fda_510k_number', 'cpsc_lab_id', 'lab_name', 'certificate_holder_name', 'mark_documents']
      .map(k => ({ required: [k] })),
    { required: ['fcc_authorization_type'], properties: { fcc_authorization_type: { enum: ['fcc_id', 'fcc_sdoc'] } } },
  ],
  properties: {
    ...evidenceFields(CertLabVerifyInputBaseSchema),
    fda_product_code: { type: 'string', pattern: '^[A-Z]{3}$' },
    cpsc_scopes: {
      type: 'array', minItems: 1, maxItems: 8, items: { type: 'string', minLength: 2, maxLength: 48 },
      description: 'Exact rules or test clauses for cpsc_lab_id, such as 16 CFR 1501. Returns zero-based indices.',
    },
    product_type: {
      type: 'string',
      minLength: 2,
      maxLength: 200,
      description: 'Product description/category (e.g. 10000mAh portable lithium power bank with Bluetooth tracker).',
    },
    product_scope: {
      type: 'string',
      enum: [...CERT_PRODUCT_SCOPES],
      default: 'end_product',
    },
    has_wireless_rf: { type: 'boolean', default: false },
    claim_type: { type: 'string', enum: [...CERT_CLAIM_TYPES], default: 'unknown' },
    fcc_id: { type: 'string', minLength: 3, maxLength: 40, description: 'FCC ID (3 or 5-char Grantee Code + Product Code).' },
    fcc_authorization_type: { type: 'string', enum: [...FCC_AUTH_TYPES], default: 'unknown' },
    ul_file_number: { type: 'string', minLength: 3, maxLength: 30, description: 'UL File Number (e.g. E123456).' },
    ul_standard: { type: 'string', minLength: 2, maxLength: 40, description: 'Claimed UL standard (e.g. UL 2056, UL 1642, UL 2849).' },
    fda_registration_number: {
      type: 'string',
      pattern: '^\\d{7,12}$',
      description: '7-12 digit FDA Establishment Registration or FEI number (queried live against official openFDA API).',
    },
    fda_510k_number: {
      type: 'string',
      pattern: '^(?:K|DEN|P|BK)\\d{6}$',
      description: '510(k), De Novo or original PMA number. BK requires manual CBER review.',
    },
    cpsc_lab_id: {
      type: 'string',
      pattern: '^\\d{4,5}$',
      description: '4-5 digit official CPSC Accepted Testing Lab ID.',
    },
    lab_name: { type: 'string', minLength: 2, maxLength: 160 },
    lab_country: { type: 'string', pattern: '^[A-Z]{2}$' },
    lab_accreditations: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: 40 },
      maxItems: 8,
      default: [],
    },
    certificate_holder_name: { type: 'string', minLength: 2, maxLength: 200 },
    listing_manufacturer_name: { type: 'string', minLength: 2, maxLength: 200 },
    target_marketplace: { type: 'string', enum: [...CERT_MARKETPLACES], default: 'amazon_us' },
    include_live_fda_lookup: { type: 'boolean', default: true },
  },
  required: ['product_type'],
});

const releaseRequestHeaders = [{
  in: 'header', name: 'Idempotency-Key', required: false,
  schema: { type: 'string' },
  description: 'Prepaid credits only. Reuse on retry of one check across REST and MCP. Use a new key after correcting the input.',
}];

// REST, MCP, WebMCP, Apify, Monid and x402 use the same nested definitions.
function matrixSchema(schema: ZodTypeAny, pipeStrategy: 'input' | 'output' = 'input', productIndex?: number) {
  const { $schema, ...json } = zodToJsonSchema(schema, {
    $refStrategy: 'none', target: 'jsonSchema7', pipeStrategy, applyRegexFlags: true,
    // OpenAPI 3.1 and Bazaar use JSON Schema 2020-12. Draft 7's array-valued
    // items is invalid there. Keep fixed tuple lengths and positional bounds.
    postProcess(node, _def, refs) {
      // Keep top-level required names for generated clients. Nested closed
      // output objects can state the same constraints without a second key list.
      if (pipeStrategy === 'output' && refs.currentPath.length > 1 && node &&
        'properties' in node && node.properties && node.additionalProperties === false) {
        return compactRequired(node) as typeof node;
      }
      if (!node || !('items' in node) || !Array.isArray(node.items)) {
        // These reports carry multiple structured provider records in one
        // quote. Keep the value constraints but avoid duplicate type labels.
        return pipeStrategy === 'output' && productIndex === 26 && node
          ? compactResponseScalar(node) as typeof node : node;
      }
      const { items, ...array } = node;
      // A bounded homogeneous tuple needs just one schema for all positions.
      if (productIndex === 26 && items.length && 'maxItems' in array && array.maxItems === items.length &&
          items.every(item => JSON.stringify(item) === JSON.stringify(items[0]))) {
        return { ...array, items: items[0] };
      }
      if ('additionalItems' in array) {
        const { additionalItems, ...bounds } = array;
        return { ...bounds, prefixItems: items, items: additionalItems };
      }
      return { ...array, prefixItems: items };
    },
  });
  return json;
}

// Zod 3 cannot export superRefine callbacks. Mirror only the decidable
// combinations here. Arithmetic, identity matching, and time ordering still
// run at the gateway before any payment challenge.
function productInput(index: number, schema: ZodTypeAny) {
  const base = matrixSchema(schema, 'input', index);
  const has = (...required: string[]) => ({ required });
  const is = (name: string, value: string | boolean | number) => ({
    required: [name], properties: { [name]: { const: value } },
  });
  const live = is('live', true);
  const withRules = (...rules: Record<string, unknown>[]) => ({ ...base, allOf: rules });
  switch (index) {
    case 23:
      return withRules({ if: has('registry_snapshot'), then: { not: live, properties: { registry_records: { maxItems: 0 } } } },
        { if: live, then: { properties: {
        registry_records: { maxItems: 0 }, works: { items: { properties: { doi: { pattern: '^[^,]+$' } } } },
      } } });
    case 25:
      return withRules({ anyOf: [has('payee_name'), has('invoice_xml')] },
        { not: has('companies_house_profile', 'companies_house_record') }, {
          if: has('registry_packet'),
          then: { not: { anyOf: [live, has('vies_record')] }, properties: { gleif_records: { maxItems: 0 } } },
        }, {
        if: live,
        then: {
          anyOf: [has('lei'), has('vat_id'), has('invoice_xml')], properties: { gleif_records: { maxItems: 0 } },
          not: { anyOf: [has('vies_record'), has('rdap_record')] },
        },
        else: { anyOf: [
          { ...has('gleif_records'), properties: { gleif_records: { minItems: 1 } } },
          has('vies_record'), has('companies_house_record'), has('companies_house_profile'), has('registry_packet'),
        ] },
      }, {
        if: has('vies_record'), then: { anyOf: [has('vat_id'), has('invoice_xml')] },
      }, {
        if: has('expected_parent_lei'), then: { anyOf: [has('lei'), has('invoice_xml')] },
      }, ...Object.entries({
        companies_house_profile: 'uk_company_number', companies_house_record: 'uk_company_number',
        rdap_record: 'website_domain',
      }).map(([field, claim]) => ({ if: has(field), then: has(claim) })));
    case 26: {
      const appleId = { pattern: '^\\s*[1-9][0-9]{4,14}\\s*$' };
      return withRules({
        if: { anyOf: [has('live_ios_reviews'), has('rollout')] },
        then: {
          properties: { app_id: appleId, stores: { maxItems: 0 }, verify_ios_versions: { const: false } },
          if: has('live_ios_reviews'),
          then: { properties: { rollout: false, live_ios_reviews: { uniqueItems: true },
            keywords: { maxItems: 5, items: { maxLength: 40 } } } },
          else: { properties: { review_feed: false, keywords: { maxItems: 0 } } },
        },
        else: { ...has('stores'), properties: { review_feed: false, stores: { minItems: 1 } },
          if: is('verify_ios_versions', true), then: { properties: {
            app_id: appleId, stores: { contains: is('platform', 'ios') },
          } },
        },
      });
    }
    case 32:
      return withRules({ oneOf: [live, has('snapshot')] });
    case 38:
      return withRules({
        if: is('live_nws', true),
        then: { ...is('country', 'US'), not: { anyOf: [has('observed_at'), has('nws_alerts')] } },
        else: has('observed_at', 'nws_alerts'),
      });
    default: return base;
  }
}

interface Lookup {
  source: string;
  fields_sent: string[];
  requires?: string;
  condition?: string;
}
interface DecisionGuide {
  read_first: string[];
  evidence: string;
  limitation: string;
  opt_in?: string;
  additional_opt_in?: string;
  lookups?: Lookup[];
}

// Output paths are JSON Pointers to stable fields, including when the engine
// switches to a compact response. Only list lookups the operation can make.
const decisionGuides: Record<number, DecisionGuide> = {
  23: {
    read_first: ['/decision/action', '/decision/citation_index', '/decision/unverified'],
    evidence: 'Supply a registry record per DOI and source, or check up to ten distinct DOIs live. Link trial IDs, endpoints and versions only when documented.',
    limitation: 'A shared trial does not prove a duplicate endpoint. Missing records leave the citation unverified.',
    opt_in: 'live',
    lookups: [
      { source: 'Crossref', fields_sent: ['works[].doi'] },
      { source: 'Europe PMC', fields_sent: ['works[].doi'] },
      { source: 'OpenAlex', fields_sent: ['works[].doi'], condition: 'single_distinct_doi' },
    ],
  },
  25: {
    read_first: ['/decision/action', '/decision/parent_check', '/review_reasons', '/sanctions'],
    evidence: 'Supply the payee and claimed identifiers separately from registry records. Use a UK registry snapshot for a UK number.',
    limitation: 'Parent and domain checks do not prove beneficial ownership or control of a bank account. Verify payment instructions independently.',
    opt_in: 'live',
    lookups: [
      { source: 'GLEIF', fields_sent: ['lei'], requires: 'lei' },
      { source: 'VIES', fields_sent: ['vat_id'], requires: 'vat_id' },
      { source: 'RDAP', fields_sent: ['website_domain'], requires: 'website_domain' },
    ],
  },
  26: {
    read_first: ['/decision/action', '/decision/store', '/comparison'],
    evidence: 'Use live_ios_reviews with a numeric ID or supply versioned review or rollout batches.',
    limitation: 'Reviews sample one recent page per country. A matching version label does not prove binary identity.',
    opt_in: 'verify_ios_versions', additional_opt_in: 'live_ios_reviews',
    lookups: [
      { source: 'Apple Lookup', fields_sent: ['app_id', 'stores[].country'], requires: 'verify_ios_versions', condition: 'ios_only' },
      { source: 'Apple Lookup', fields_sent: ['app_id', 'live_ios_reviews[]'], requires: 'live_ios_reviews' },
      { source: 'Apple RSS', fields_sent: ['app_id', 'live_ios_reviews[]'], requires: 'live_ios_reviews', condition: 'apple_feed' },
      { source: 'App Store reviews via Monid', fields_sent: ['app_id', 'live_ios_reviews[]'], requires: 'live_ios_reviews', condition: 'monid_feed' },
    ],
  },
  32: {
    read_first: ['/review', '/root_access', '/indexing', '/files'],
    evidence: 'Supply a hostname and a snapshot with status and body for each file, or request public checks.',
    limitation: 'Root access, index directives and file availability are separate signals. They cannot guarantee inclusion in search results.',
    opt_in: 'live',
    lookups: [
      { source: 'DNS', fields_sent: ['domain'] }, { source: 'RDAP', fields_sent: ['domain'] },
      { source: 'Website HTTPS', fields_sent: ['domain'], condition: 'public_host_only' },
    ],
  },
  38: {
    read_first: ['/verdict', '/priority', '/unresolved_count', '/observed_at'],
    evidence: 'Use longitude then latitude, offset event times and an IANA time zone. Supply observed_at and an NWS snapshot, or request a current US point lookup.',
    limitation: 'Active alerts do not forecast future hazards. Recheck official updates before opening or resuming an event.',
    opt_in: 'live_nws',
    lookups: [{ source: 'NWS', fields_sent: ['venue'] }],
  },
};

// The catalog also contains buyer presets without roadmap IDs. Materialize
// their complete requests once so callers never merge unrelated examples.
const productPresets = new Map(getStudioToolCatalog().filter(t => t.index >= 21).map(t => [t.slug, t.scenarios]));
export const productContracts = products.map(({ catalog, inputSchema, outputSchema }) => ({
  catalog,
  guide: decisionGuides[catalog.index]!,
  scenarios: productPresets.get(catalog.slug)!.map(({ id, taskSlug, title, summary, payload, inputOverride }) => ({
    ...(id && { id }), task_slug: taskSlug, title, summary, input: payload ?? { ...catalog.inputExample, ...inputOverride },
  })),
  inputSchema: discoveryInput(catalog.slug, productInput(catalog.index, inputSchema)),
  outputSchema: matrixSchema(outputSchema, 'output', catalog.index),
}));
export const PRODUCT_INPUT_SCHEMAS: Record<string, Record<string, unknown>> = Object.fromEntries(
  productContracts.map(({ catalog, inputSchema }) => [catalog.slug, inputSchema]),
);

export const ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA = discoveryInput('entity-domain-consistency', matrixSchema(EntityDomainConsistencyInputBaseSchema));
export const OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA = discoveryInput('oss-package-health-audit', matrixSchema(OssPackageHealthInputBaseSchema));
export const SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA = discoveryInput('shopify-catalog-diff', {
  ...matrixSchema(ShopifyCatalogDiffInputBaseSchema),
  anyOf: [
    { required: ['store_domain'], not: { required: ['current_products'] } },
    { required: ['baseline_products', 'current_products'] },
    { required: ['current_products', 'include_compact_snapshot'], properties: { include_compact_snapshot: { const: true } } },
  ],
});

const ENTITY_DOMAIN_CONSISTENCY_OUTPUT_SCHEMA = matrixSchema(EntityDomainDecisionSchema);
const OSS_PACKAGE_HEALTH_OUTPUT_SCHEMA = matrixSchema(OssPackageDecisionSchema);
const SHOPIFY_CATALOG_DIFF_OUTPUT_SCHEMA = matrixSchema(ShopifyDecisionSchema);

export const SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA = discoveryInput('saas-pricing-diff', matrixSchema(SaasPricingDiffInputBaseSchema));
export const JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA = discoveryInput('job-board-verify', matrixSchema(JobBoardVerifyInputBaseSchema));
export const CITATION_FRESHNESS_INPUT_JSON_SCHEMA = discoveryInput('citation-freshness-check', matrixSchema(CitationFreshnessInputBaseSchema));
export const LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA = discoveryInput('local-hours-holiday-check', matrixSchema(LocalHoursHolidayInputBaseSchema));

const SAAS_PRICING_DIFF_OUTPUT_SCHEMA = matrixSchema(SaasPricingDiffDecisionSchema);
const JOB_BOARD_VERIFY_OUTPUT_SCHEMA = matrixSchema(JobBoardVerifyDecisionSchema);
const CITATION_FRESHNESS_OUTPUT_SCHEMA = matrixSchema(CitationFreshnessDecisionSchema);
const LOCAL_HOURS_HOLIDAY_OUTPUT_SCHEMA = matrixSchema(LocalHoursHolidayDecisionSchema);

export const CN_US_LANDED_COST_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: "1.0",
    tariff_schedule_version: "2026HTSRev24",
    effective_as_of: "2026-12-19",
    execution_mode: "deterministic_hts",
    cache_hit: true,
    latency_ms: 2,
    quote_status: "estimate",
    warnings: []
  },
  classification: {
    hts_code: "9504.40.00.00",
    description_short: "Playing cards",
    confidence: 1,
    alternatives: [],
    disambiguation: {
      needed: false,
      max_duty_delta_pct: 0,
      question: null,
      impact_summary: null
    }
  },
  duty_stack: {
    mfn_rate_pct: 0,
    mfn_raw: "Free",
    section_301_list_pct: 0,
    section_301_list_heading: null,
    section_301_forced_labor_pct: 12.5,
    section_301_forced_labor_heading: "9903.05.31",
    section_232_pct: 0,
    section_232_heading: null,
    ieepa_status: "TERMINATED_2026_02_20",
    effective_total_duty_pct: 12.5,
    specific_duty_note: null
  },
  customs_clearance: {
    de_minimis_eligible: false,
    de_minimis_reason: "US_SECTION_321_SUSPENDED",
    entry_type: "FORMAL_ENTRY",
    entry_type_triggers: [
      "CH99_GT_250"
    ],
    mpf_rate_pct: 0.3464,
    mpf_usd: 34.58,
    mpf_min_floor_triggered: true,
    mpf_max_cap_triggered: false,
    mpf_effective_pct: 2.88,
    hmf_usd: 0
  },
  logistics: {
    shipping_mode: "express_air",
    actual_weight_kg: 40,
    volumetric_weight_kg: 60,
    chargeable_weight_kg: 60,
    volumetric_divisor: 5000,
    is_volumetric_penalized: true,
    freight_usd: 533.75,
    freight_source: "estimated_benchmark",
    packaging_optimization_hint: "Height from 30cm to 20cm: 60kg -> 40kg, $533.75 -> $363.75, save $170.00 / 31.85%."
  },
  landed_cost_summary: {
    customs_value_fob_usd: 1200,
    total_duty_usd: 150,
    customs_fees_usd: 34.58,
    freight_usd: 533.75,
    other_costs_usd: 150,
    total_landed_cost_usd: 2068.33,
    landed_cost_per_unit_usd: 4.14,
    landed_multiplier_vs_fob: 1.72,
    duty_and_fee_pct_of_fob: 15.38
  },
  pricing: {
    sellable_units: 480,
    break_even_price_usd: 8.02,
    target_price_usd: 12.39,
    max_freight_usd: 694.78,
    contribution_usd: 2031.59,
    margin_pct: 32.5826,
    meets_target: true,
    max_unit_fob_usd: 2.68
  },
  shipping_comparison: {
    landed_usd: {
      express_air: 2068.33,
      air_freight: 1915.58,
      ocean_lcl: 1961.08,
      ocean_fcl: 3986.08
    },
    lowest_mode: "air_freight",
    saving_usd: 152.75,
    lowest_meets_target: true,
    lowest_margin_pct: 35.0324,
    lowest_max_unit_fob_usd: 2.95
  },
  compliance_red_flags: {
    risk_level: "MEDIUM",
    pga_agencies: [
      "CPSC"
    ],
    flags: [
      {
        code: "CPSC_GAMES_AGE_CHECK",
        agency: "CPSC",
        severity: "MEDIUM",
        summary: "Check intended age and CPC requirements for children’s games."
      }
    ],
    recall_status: "disabled",
    cpsc_recent_recalls_count: null,
    top_recall_hazards: []
  },
  trade_remedy_radar: {
    risk_level: "LOW",
    ad_cvd_status: "CLEAR_IN_SNAPSHOT",
    matched_cases: [],
    transshipment_risk: "LOW",
    transshipment_note: null,
    uflpa_priority_sector: null
  },
  disclaimer: "USITC + CBP FY2027 estimate. Excludes AD/CVD. Verify classification and special duties with a broker."
} satisfies CnUsLandedCostOutput;

export const US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.1',
    rules_version: '2026-us-compliance-efiling-v3',
    listing_rules_version: '2026-us-listing-compliance-v2',
    effective_as_of: '2026-12-20',
    latency_ms: 30
  },
  cpsc_efiling: {
    entry_route: 'standard',
    mandatory_effective_date: '2026-07-08',
    filing_method: 'full',
    missing_fields: [
      'product_id',
      'citation_codes',
      'manufacture_date',
      'manufacture_place',
      'test_date',
      'testing_lab',
      'contact'
    ],
    status: 'REQUIRED_SINCE_2026_07_08',
    cbp_pga_message_set_required: true,
    summary: 'File seven fields in ACE at entry. Registry optional.'
  },
  decision: {
    action: 'PREPARE_FILING',
    next_step: 'Verify certificate scope and supply missing fields.'
  },
  risk_level: 'HIGH',
  pga_agencies: [
    'CPSC',
    'CBP'
  ]
} as const;

export const CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-cn-supplier-audit-v3',
    sanctions_snapshot_version: 'us-gov-sanctions-2026-12-19',
    sanctions_records_screened: 10323,
    data_as_of: {
      dhs: '2026-10-28',
      ofac: '2026-12-18',
      synced: '2026-12-19'
    },
    latency_ms: 30
  },
  risk_level: 'MEDIUM',
  verdict: 'PROCEED_WITH_R13_VERIFICATION',
  sanctions_screening: {
    status: 'CLEAR_IN_SNAPSHOT',
    refresh_required: false,
    exact_parties: [],
    review_parties: [],
    uflpa_hit: false,
    ofac_sdn_hit: false,
    hits: []
  },
  trade_controls: {
    status: 'NO_EXACT_MATCH', as_of: '2026-12-19', refresh_required: false, total_hits: 0, hits: [],
  },
  payment_review: {
    action: 'VERIFY_BEFORE_PAYMENT',
    different_names: [],
    next_step: 'Verify registry, ownership, payee and the original B/L before deposit.'
  },
  export_verification: {
    status: 'inconclusive_proxy_export_likely',
    export_records_source: 'caller_provided',
    direct_us_bol_count: 0,
    proxy_export_likelihood: 'HIGH'
  }
} as const;

export const CERT_LAB_VERIFY_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-us-cert-lab-verify-v3',
    data_as_of: '2026-12-20',
    live_fda_cache_hit: false,
    latency_ms: 1
  },
  risk_level: 'CRITICAL',
  verdict: 'HIGH_RISK_SCOPE_OR_MISMATCH',
  ul_verification: {
    checked: true,
    status: 'SCOPE_MISMATCH_DETECTED',
    file_number_valid_format: null,
    scope_mismatch_code: 'UL_POWER_BANK_CELL_VS_END_PRODUCT',
    required_end_product_standards: [
      'UL 2056'
    ],
    summary: 'Check UL 2056 for the finished power bank.'
  },
  fcc_verification: {
    checked: true,
    status: 'SDOC_VS_FCC_ID_SCOPE_VIOLATION',
    fcc_id_valid_format: null,
    grantee_code: null,
    covered_list_hit: false,
    watch_name_match: false,
    china_lab_scrutiny_triggered: true,
    official_lookup: 'MANUAL_REQUIRED',
    summary: 'Grant not supplied.'
  },
  actionable_checklist: [
    'Confirm file, holder and model in UL Product iQ.',
    'Verify FCC lab site, designation, scope, expiry and ownership.',
    'Obtain signed OEM or private-label authorization.'
  ]
} as const;

export const ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-entity-domain-consistency-v2',
    sanctions_snapshot_version: 'us-gov-sanctions-2026-12-19',
    live_checks_status: 'DISABLED',
    live_checked_at: null,
    cache_hit: false,
    latency_ms: 1,
    unchecked_claims: [ 'claimed_country', 'claimed_founded_year' ]
  },
  verdict: 'HIGH_RISK_CONTRADICTION',
  risk_level: 'HIGH',
  normalized_domain: 'brightcore-precision.com',
  payment_review: {
    action: 'HOLD_AND_CALL_BACK',
    payee_match: 'DIFFERENT',
    email_alignment: 'WEBMAIL',
    payee_changed: null,
    domain_changed: null,
    bank_details_changed: null
  },
  sanctions_check: {
    status: 'CLEAR_IN_SNAPSHOT',
    synced_at: '2026-12-19T18:55:03.331Z',
    refresh_required: false,
    source_dates: { dhs: '2026-10-28', ofac: '2026-12-18' },
    exact_parties: [],
    review_parties: [],
    hit_count: 0,
    matched_lists: [],
    top_match: null,
    top_record_id: null
  },
  domain_evidence: {
    checked: false,
    rdap_domain: 'brightcore-precision.com',
    shared_host: false,
    rdap_status: 'SKIPPED',
    registration_date: null,
    domain_age_days: null,
    registrar: null,
    dns_domain: 'brightcore-precision.com',
    dns_status: 'SKIPPED',
    has_mx: null,
    has_spf: null,
    has_dmarc: null,
    null_mx: null,
    spf_minus_all_only: null,
    dmarc_policy: null
  },
  website_probe: {
    checked: false,
    status: 'SKIPPED',
    http_status: null,
    page_title: null,
    entity_mentioned_on_home: null,
    copyright_year: null,
    redirected_off_domain: null
  },
  findings: [
    {
      code: 'THIRD_PARTY_PAYEE_MISMATCH',
      severity: 'HIGH',
      category: 'PAYMENT',
      summary: 'Seller and payee share no distinctive name tokens.'
    },
    {
      code: 'FREE_WEBMAIL_B2B_CONTACT',
      severity: 'MEDIUM',
      category: 'EMAIL',
      summary: 'Consumer mailbox does not establish corporate affiliation.'
    }
  ],
  needs_verification: [
    'Hold payment. Call a previously verified number, never a number from the change request.',
    'Require signed authorization linking the payee to this invoice and bank ownership proof.',
    'Run live domain checks before relying on the site.'
  ],
  disclaimer: 'Organization screening only. No bank ownership, individual, ownership-chain or fraud determination. Never authorizes payment.'
} as const;

export const OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-oss-package-health-v2',
    live_lookup_enabled: false,
    cache_hits: 0,
    latency_ms: 1
  },
  overall_verdict: 'BLOCK_RECOMMENDED',
  summary: {
    total_packages: 2,
    approved: 1,
    review_required: 0,
    blocked: 1,
    unverified: 0,
    total_vulns_found: 1,
    copyleft_violations: 1
  },
  packages: [
    {
      ecosystem: 'npm',
      name: 'synthetic-schema-demo',
      requested_version: '3.24.2',
      resolved_version: '3.24.2',
      latest_version: '3.24.2',
      registry_status: 'PROVIDED_ONLY',
      verdict: 'APPROVED',
      risk_level: 'LOW',
      next_action: 'PIN',
      license: { spdx_or_raw: 'MIT', tier: 'PERMISSIVE', commercial_safe: true },
      maintenance: {
        last_published_date: '2026-02-10',
        days_since_publish: 312,
        is_stale: false,
        deprecated: false,
        maintainer_count: 4,
        bus_factor_risk: false
      },
      security: {
        osv_status: 'PROVIDED',
        vuln_count: 0,
        critical_or_high_count: 0,
        top_vuln_ids: [],
        openssf_score: 7.4
      },
      flags: []
    },
    {
      ecosystem: 'npm',
      name: 'synthetic-legacy-pdf-demo',
      requested_version: '1.0.2',
      resolved_version: '1.0.2',
      latest_version: '1.0.2',
      registry_status: 'PROVIDED_ONLY',
      verdict: 'BLOCK_RECOMMENDED',
      risk_level: 'CRITICAL',
      next_action: 'REPLACE',
      license: { spdx_or_raw: 'AGPL-3.0-only', tier: 'AGPL_OR_SOURCE_AVAILABLE', commercial_safe: false },
      maintenance: {
        last_published_date: '2022-04-15',
        days_since_publish: 1709,
        is_stale: true,
        deprecated: true,
        maintainer_count: 1,
        bus_factor_risk: true
      },
      security: {
        osv_status: 'PROVIDED',
        vuln_count: 1,
        critical_or_high_count: 1,
        top_vuln_ids: [ 'GHSA-demo-9912' ],
        openssf_score: 3.1,
        known_fixes: { 'GHSA-demo-9912': '2.0.0' }
      },
      flags: [
        'PACKAGE_DEPRECATED',
        'KNOWN_HIGH_OR_CRITICAL_VULNS',
        'COPYLEFT_POLICY_CONFLICT:AGPL_OR_SOURCE_AVAILABLE',
        'STALE_MAINTENANCE',
        'SINGLE_MAINTAINER_BUS_FACTOR',
        'LOW_OPENSSF_SCORECARD'
      ]
    }
  ],
  action_checklist: [ 'Replace the deprecated or yanked release npm:synthetic-legacy-pdf-demo@1.0.2.' ],
  disclaimer: 'Caller snapshots only. Direct releases only. Reported fixes require retesting. License policy is not legal advice.'
} as const;

export const SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-shopify-catalog-diff-v2',
    mode: 'SNAPSHOT_DIFF',
    store_domain: null,
    cache_hit: false,
    latency_ms: 1
  },
  verdict: 'CHANGES_DETECTED',
  next_action: 'Review the in-stock price cut on merino-runner-black (v-9) before repricing.',
  current_context: { market: 'US', currency: 'USD', complete: true },
  coverage: {
    scope: 'CALLER_SNAPSHOTS',
    comparable_assortment: true,
    matched_variants: 3,
    fallback_product_matches: 0,
    fallback_variant_matches: 0,
    current_only_unconfirmed: 0,
    baseline_only_unconfirmed: 0,
    unknown_availability: 0,
    omitted_events: 0,
    snapshot_omitted_products: 0
  },
  summary: {
    baseline_product_count: 2,
    current_product_count: 3,
    new_products_count: 1,
    removed_products_count: 0,
    handle_changes_count: 0,
    added_variants_count: 0,
    removed_variants_count: 0,
    price_increases_count: 1,
    price_cuts_count: 1,
    in_stock_price_cuts_count: 1,
    matched_basket_change_pct: -3.57,
    in_stock_basket: { variants: 1, before: 110, after: 95, change_pct: -13.64 },
    discount_changes_count: 1,
    stockouts_count: 1,
    restocks_count: 1,
    current_avg_price: 108.75,
    current_in_stock_variant_ratio_pct: 75
  },
  new_products: [
    {
      handle: 'trail-knit-olive',
      title: 'Trail Knit Waterproof — Olive',
      min_price: 138,
      variant_count: 1
    }
  ],
  removed_products: [],
  price_changes: [
    {
      handle: 'merino-runner-black',
      product_title: 'Merino Runner — Obsidian Black',
      variant_key: 'v-9',
      old_price: 110,
      new_price: 95,
      delta_amount: -15,
      delta_pct: -13.64,
      direction: 'CUT',
      was_available: true,
      available: true
    },
    {
      handle: 'canvas-slip-sand',
      product_title: 'Canvas Slip-On — Sand',
      variant_key: 'v-s9',
      old_price: 88,
      new_price: 92,
      delta_amount: 4,
      delta_pct: 4.55,
      direction: 'INCREASE',
      was_available: false,
      available: true
    }
  ],
  discount_changes: [
    {
      handle: 'merino-runner-black',
      product_title: 'Merino Runner — Obsidian Black',
      variant_key: 'v-9',
      old_compare_at: null,
      new_compare_at: 110,
      new_price: 95,
      old_discount_pct: 0,
      new_discount_pct: 13.64,
      event: 'PROMO_STARTED',
      basis: 'PRICE_AND_REFERENCE'
    }
  ],
  availability_changes: [
    {
      handle: 'merino-runner-black',
      product_title: 'Merino Runner — Obsidian Black',
      variant_key: 'v-10',
      event: 'STOCKOUT'
    },
    {
      handle: 'canvas-slip-sand',
      product_title: 'Canvas Slip-On — Sand',
      variant_key: 'v-s9',
      event: 'RESTOCK'
    }
  ],
  handle_changes: [],
  variant_changes: [],
  disclaimer: 'Storefront observations only. Assumes the same market and currency. Availability does not establish inventory units or sales.'
} as const;

export const SAAS_PRICING_DIFF_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-saas-pricing-diff-v2.1',
    latency_ms: 0,
    mode: 'SNAPSHOT_DIFF',
    vendor_name: 'CloudMetrics AI',
    baseline_source: 'plans',
    current_source: 'plans',
    current_final_url: null,
    cache_hit: false
  },
  verdict: 'SIGNIFICANT_EFFECTIVE_HIKE',
  decision: {
    action: 'NEGOTIATE',
    plan_name: 'Starter',
    cost_scope: 'SUBSCRIPTION_ONLY',
    reasons: [
      'FLAT_TO_PER_SEAT_SHIFT',
      'USAGE_LIMIT_SHRINKFLATION',
      'INCLUDED_SEATS_CUT',
      'ANNUAL_RATE_CHANGED',
      'EFFECTIVE_PRICE_INCREASE'
    ],
    old_annual_usd: 348,
    new_annual_usd: 1200,
    annual_delta_usd: 852,
    billed_seats: 4,
    required_discount_pct: 71,
    break_even_seats: 1
  },
  next_action: 'Request the indicated all-in discount or keep the previous annual budget as the renewal cap.',
  summary: {
    baseline_plan_count: 3,
    current_plan_count: 3,
    added_plans_count: 1,
    removed_plans_count: 1,
    price_increases_count: 2,
    price_decreases_count: 0,
    billing_unit_shifts_count: 1,
    limit_cuts_count: 3,
    max_effective_hike_pct: 244.83,
    benchmark_seats: 4,
    benchmark_billing_cycle: 'monthly',
    benchmark_plan_name: 'Starter',
    benchmark_old_monthly_usd: 29,
    benchmark_new_monthly_usd: 100,
    benchmark_delta_usd: 71,
    benchmark_delta_pct: 244.83
  },
  detected_signals: [
    'FLAT_TO_PER_SEAT_SHIFT',
    'USAGE_LIMIT_SHRINKFLATION',
    'INCLUDED_SEATS_CUT',
    'ANNUAL_RATE_CHANGED',
    'EFFECTIVE_PRICE_INCREASE',
    'ANNUAL_DISCOUNT_REDUCED',
    'PLAN_ADDED',
    'PLAN_REMOVED',
    'FREE_TIER_REMOVED'
  ],
  plan_diffs: [
    {
      plan_name: 'Starter',
      baseline_plan_name: 'Starter',
      status: 'MODIFIED',
      monthly_price_old_usd: 29,
      monthly_price_new_usd: 25,
      monthly_delta_pct: -13.79,
      annual_price_old_usd: 24,
      annual_price_new_usd: 21,
      annual_delta_pct: -12.5,
      billing_unit_old: 'flat_workspace',
      billing_unit_new: 'per_seat',
      usage_limit_old: 100000,
      usage_limit_new: 50000,
      usage_limit_delta_pct: -50,
      effective_workload_old_usd: 29,
      effective_workload_new_usd: 100,
      effective_workload_delta_pct: 244.83,
      flags: [
        'FLAT_TO_PER_SEAT_SHIFT',
        'USAGE_LIMIT_SHRINKFLATION',
        'INCLUDED_SEATS_CUT',
        'ANNUAL_RATE_CHANGED',
        'EFFECTIVE_PRICE_INCREASE'
      ]
    },
    {
      plan_name: 'Pro',
      baseline_plan_name: 'Pro',
      status: 'MODIFIED',
      monthly_price_old_usd: 99,
      monthly_price_new_usd: 129,
      monthly_delta_pct: 30.3,
      annual_price_old_usd: 82,
      annual_price_new_usd: 115,
      annual_delta_pct: 40.24,
      billing_unit_old: 'flat_workspace',
      billing_unit_new: 'flat_workspace',
      usage_limit_old: 500000,
      usage_limit_new: 400000,
      usage_limit_delta_pct: -20,
      effective_workload_old_usd: 99,
      effective_workload_new_usd: 129,
      effective_workload_delta_pct: 30.3,
      flags: [
        'USAGE_LIMIT_SHRINKFLATION',
        'ANNUAL_DISCOUNT_REDUCED',
        'ANNUAL_RATE_CHANGED',
        'EFFECTIVE_PRICE_INCREASE'
      ]
    },
    {
      plan_name: 'Enterprise',
      baseline_plan_name: null,
      status: 'ADDED',
      monthly_price_old_usd: null,
      monthly_price_new_usd: null,
      monthly_delta_pct: null,
      annual_price_old_usd: null,
      annual_price_new_usd: null,
      annual_delta_pct: null,
      billing_unit_old: null,
      billing_unit_new: 'custom_sales',
      usage_limit_old: null,
      usage_limit_new: null,
      usage_limit_delta_pct: null,
      effective_workload_old_usd: null,
      effective_workload_new_usd: null,
      effective_workload_delta_pct: null,
      flags: [ 'PLAN_ADDED' ]
    },
    {
      plan_name: 'Free',
      baseline_plan_name: 'Free',
      status: 'REMOVED',
      monthly_price_old_usd: 0,
      monthly_price_new_usd: null,
      monthly_delta_pct: null,
      annual_price_old_usd: null,
      annual_price_new_usd: null,
      annual_delta_pct: null,
      billing_unit_old: 'free',
      billing_unit_new: null,
      usage_limit_old: 5000,
      usage_limit_new: null,
      usage_limit_delta_pct: null,
      effective_workload_old_usd: 0,
      effective_workload_new_usd: null,
      effective_workload_delta_pct: null,
      flags: [ 'PLAN_REMOVED', 'FREE_TIER_REMOVED' ]
    }
  ],
  compact_current_snapshot: [
    {
      name: 'Starter',
      monthly_price_usd: 25,
      annual_price_usd: 21,
      billing_unit: 'per_seat',
      included_seats: 1,
      included_usage_limit: 50000,
      usage_metric_label: 'events/mo',
      normalized_key: 'starter',
      contact_sales_only: false
    },
    {
      name: 'Pro',
      monthly_price_usd: 129,
      annual_price_usd: 115,
      billing_unit: 'flat_workspace',
      included_usage_limit: 400000,
      usage_metric_label: 'events/mo',
      normalized_key: 'pro',
      included_seats: null,
      contact_sales_only: false
    },
    {
      name: 'Enterprise',
      monthly_price_usd: null,
      billing_unit: 'custom_sales',
      contact_sales_only: true,
      normalized_key: 'enterprise',
      annual_price_usd: null,
      included_seats: null,
      included_usage_limit: null,
      usage_metric_label: null
    }
  ]
} as const;

export const JOB_BOARD_VERIFY_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-job-board-verify-v1.2',
    latency_ms: 0,
    verification_source: 'offline_snapshot',
    board_complete: true,
    official_jobs_scanned: 2,
    cache_hit: false
  },
  decision: {
    action: 'SKIP_LOCATION',
    match_basis: 'JOB_ID',
    location_fit: 'OUTSIDE_LISTED_AREA',
    as_of_date: '2026-12-19',
    valid_through: null,
    reasons: [
      'REMOTE_SCOPE_NARROWER_ON_OFFICIAL_BOARD',
      'CLAIMED_WORLDWIDE_CONFLICTS_WITH_OFFICIAL_LOCATION',
      'STATE_EXCLUSIONS_PRESENT',
      'WORK_AUTHORIZATION_REQUIRED',
      'CHECK_TIMEZONE_OVERLAP',
      'WORK_LOCATION_OUTSIDE_LIMITS'
    ]
  },
  verdict: 'ACTIVE_WITH_SCOPE_DRIFT',
  listing_status: 'ACTIVE_CONFIRMED',
  next_action: 'The work location falls outside the published limits. Confirm any exception with the employer before applying.',
  matched_official_job: {
    job_id: 'gh-78412',
    title: 'Senior Backend Engineer',
    location: 'Remote - US Only (CA, WA, NY)',
    canonical_apply_url: 'https://boards.greenhouse.io/northstardata/jobs/78412',
    match_score: 1,
    updated_at: '2026-12-15'
  },
  remote_boundaries: {
    work_mode: 'REMOTE_STATE_RESTRICTED',
    allowed_countries: [ 'US' ],
    excluded_countries: [],
    allowed_us_states: [ 'CA', 'WA', 'NY' ],
    excluded_us_states: [ 'CO' ],
    timezone_constraints: [ 'EST', 'PST' ],
    hybrid_days_per_week: null,
    work_authorization_required: true,
    evidence_snippets: [
      'countries:US',
      'states:CA/WA/NY',
      'excluded_states:CO',
      'timezone:EST/PST',
      'work_authorization_required'
    ]
  },
  drift_flags: [
    'REMOTE_SCOPE_NARROWER_ON_OFFICIAL_BOARD',
    'CLAIMED_WORLDWIDE_CONFLICTS_WITH_OFFICIAL_LOCATION',
    'STATE_EXCLUSIONS_PRESENT',
    'WORK_AUTHORIZATION_REQUIRED',
    'CHECK_TIMEZONE_OVERLAP',
    'WORK_LOCATION_OUTSIDE_LIMITS'
  ],
  closest_open_roles: []
} as const;

export const CITATION_FRESHNESS_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-citation-freshness-v2.1',
    latency_ms: 0,
    live_fetches_executed: 0,
    cache_hits: 0,
    registry_requests: 0
  },
  overall_verdict: 'BROKEN_CITATIONS_DETECTED',
  decision: { action: 'REPLACE_SOURCE', priority_order: [ 2, 1 ] },
  publication: { action: 'HOLD', blocked_indexes: [0, 1, 2], unscoped_indexes: [], undated_indexes: [0] },
  next_action: 'Replace broken or retracted sources first, then recheck remaining flagged claims.',
  summary: {
    total_citations: 3,
    verified_fresh: 1,
    drift_detected: 1,
    link_broken: 1,
    access_blocked: 0,
    unverified: 0
  },
  results: [
    {
      id: 'cit-cpsc-rule',
      url: 'https://docs.example.org/cpsc-efiling-2026',
      final_url: 'https://docs.example.org/cpsc-efiling-2026',
      canonical_url: 'https://docs.example.org/cpsc-efiling-2026',
      source_mode: 'offline_snapshot',
      http_status: 200,
      status: 'VERIFIED_FRESH',
      action: 'KEEP',
      title_observed: 'CPSC eFiling 2026 Timeline',
      title_similarity: 1,
      quote_match: 'FOUND',
      missing_numbers: [],
      failed_figure_indexes: [],
      flags: [ 'UNDATED_SNAPSHOT' ]
    },
    {
      id: 'cit-vendor-price',
      url: 'https://vendor.example.com/pricing',
      final_url: 'https://vendor.example.com/pricing',
      canonical_url: null,
      source_mode: 'offline_snapshot',
      http_status: 200,
      status: 'DRIFT_DETECTED',
      action: 'RECHECK_CLAIM',
      title_observed: 'Updated 2026 Enterprise Plans',
      title_similarity: 0,
      quote_match: 'MISSING',
      missing_numbers: [ '$29' ],
      failed_figure_indexes: [ 0 ],
      figure_change: { basis: 'expected_figures', index: 0, observed: '$49', source_line: 1 },
      flags: [
        'RETRACTED_OR_DEPRECATED_NOTICE',
        'TITLE_DRIFTED',
        'EXPECTED_QUOTE_MISSING',
        'EXPECTED_NUMBERS_CHANGED',
        'FIGURE_CONTEXT_MISMATCH'
      ]
    },
    {
      id: 'cit-old-spec',
      url: 'https://spec.example.net/v1-archive',
      final_url: 'https://spec.example.net/v1-archive',
      canonical_url: null,
      source_mode: 'offline_snapshot',
      http_status: 404,
      status: 'LINK_BROKEN',
      action: 'REPLACE_SOURCE',
      title_observed: null,
      title_similarity: null,
      quote_match: 'NOT_CHECKED',
      missing_numbers: [],
      failed_figure_indexes: [],
      flags: [ 'HTTP_404_NOT_FOUND' ]
    }
  ]
} as const;

export const LOCAL_HOURS_HOLIDAY_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-local-hours-holiday-v1.3',
    latency_ms: 0,
    country_code: 'US',
    target_date: '2026-12-25',
    target_weekday: 'fri',
    official_source: 'structured',
    holiday_source: 'builtin_calendar',
    cache_hit: false
  },
  decision: {
    action: 'CALL_FIRST',
    status: 'UNKNOWN',
    basis: 'OFFICIAL_WEEK',
    calendar_coverage: 'BUILTIN_PARTIAL',
    local_time: '17:45',
    time_zone: 'America/New_York',
    windows: null,
    remaining_minutes: null,
    next_window: null,
    reasons: [ 'HOLIDAY_HOURS_UNCERTAIN' ]
  },
  verdict: 'SCHEDULE_CONFLICT_DETECTED',
  open_status_note: 'Christmas Day. Confirm the specific date and arrival time with the venue before travelling.',
  target_date_check: {
    is_public_holiday: true,
    is_makeup_workday: false,
    holiday_name: 'Christmas Day',
    official_window: '08:00-18:00',
    map_window: '08:00-21:00',
    target_day_conflict: true,
    holiday_override_status: 'none'
  },
  summary: { days_compared: 7, conflict_days_count: 2, holiday_risk: true },
  conflicts: [
    {
      day: 'fri',
      official: '08:00-18:00',
      map: '08:00-21:00',
      conflict_type: 'TIME_WINDOW_MISMATCH'
    },
    { day: 'sun', official: 'closed', map: '10:00-14:00', conflict_type: 'CLOSED_VS_OPEN' }
  ],
  flags: [
    'WEEKLY_HOURS_CONFLICT',
    'PUBLIC_HOLIDAY_DETECTED',
    'HOLIDAY_HOURS_UNCERTAIN',
    'TARGET_DAY_HOURS_CONFLICT'
  ]
} as const;

const apiVersion = API_VERSION;
const studioDescription = 'Start with /mcp/recipes for multi-source checks using an object identifier. '
  + 'Use /mcp for all recipes and official data tools. Live sources require configuration. '
  + 'One credit is $0.01. Only valid reports are billed. Validation and upstream errors, including HTTP 503, cost $0.00.';

const productErrors = {
  400: 'Invalid JSON, input or combination of fields. Correct the request before retrying.',
  401: 'Missing or invalid API key.',
  402: 'Payment required or insufficient prepaid credits.',
  409: 'Idempotency-Key already charged for this prepaid account and operation. No replay or additional debit.',
  413: 'Request exceeds the maximum body size. Reduce the payload.',
  429: 'Rate limit exceeded. Wait for Retry-After before retrying.',
  503: 'Required evidence or service unavailable. Retry later.',
};

function productPath({ catalog: tool, inputSchema, outputSchema, guide, scenarios }: typeof productContracts[number]) {
  const price = `${tool.creditsPerCall} credits / $${tool.priceUsd.toFixed(2)}`;
  const error = (status: keyof typeof productErrors, properties = {}) => ({
    description: `${productErrors[status]} Zero charge.`,
    content: { 'application/json': { schema: {
      type: 'object', required: ['error'],
      properties: { error: { type: 'string' }, message: { type: 'string' }, charged: { const: false }, ...properties },
    } } },
  });
  return { post: {
    operationId: tool.mcpName,
    summary: tool.title,
    description: compileMcpDescription(tool, 'studio'),
    tags: [...tool.tags],
    'x-credits-per-call': tool.creditsPerCall,
    'x-price-usd': tool.priceUsd,
    'x-max-payload-bytes': tool.maxPayloadBytes,
    'x-decision-guide': guide,
    'x-scenarios': scenarios,
    parameters: [
      ...releaseRequestHeaders,
      { in: 'header', name: 'PAYMENT-SIGNATURE', required: false, schema: { type: 'string' },
        description: 'Base64 payment proof in response to a PAYMENT-REQUIRED challenge. Omit for prepaid calls.' },
    ],
    requestBody: {
      required: true,
      content: { 'application/json': { schema: inputSchema, example: tool.inputExample } },
    },
    responses: {
      200: {
        description: `${tool.title} (${price}).`,
        content: { 'application/json': { schema: outputSchema } },
      },
      400: error(400, {
        issues: { type: 'array', items: {
          type: 'object', required: ['path', 'message'], properties: { path: { type: 'string' }, message: { type: 'string' } },
        } },
      }),
      401: error(401),
      402: {
        ...error(402, {
          price_usd: { const: tool.priceUsd }, credits_required: { const: tool.creditsPerCall },
          billing_policy: { const: 'charge_on_200_only' },
          preflight: {
            type: 'object', required: ['mode', 'read_first', 'lookups', 'limitation'],
            properties: {
              mode: { enum: ['snapshot', 'live_requested', 'unknown'] },
              read_first: { const: guide.read_first }, limitation: { type: 'string' },
              lookups: { type: 'array', items: {
                type: 'object', required: ['source', 'fields_sent'],
                properties: {
                  source: { type: 'string' }, fields_sent: { type: 'array', items: { type: 'string' } },
                  requires: { type: 'string' }, condition: { type: 'string' },
                },
              } },
              missing_evidence: { type: 'array', items: { type: 'string' } },
            },
          },
        }),
        description: `${productErrors[402]} ${price}. Zero charge.`,
        headers: { 'PAYMENT-REQUIRED': { schema: { type: 'string' }, description: 'Base64 challenge for pay-per-call requests.' } },
      },
      409: error(409),
      413: error(413, { max_bytes: { const: tool.maxPayloadBytes } }),
      429: {
        ...error(429, { retry_after_seconds: { type: 'integer', minimum: 1 } }),
        headers: { 'Retry-After': { schema: { type: 'integer', minimum: 1 } } },
      },
      503: error(503),
    },
  } };
}

export function buildOpenApiSpec(config: AppConfig): Record<string, unknown> {
  const catalogByMcpName = new Map(getStudioToolCatalog(config).map((entry) => [entry.mcpName, entry]));
  const compiledDesc = (mcpName: string, fallback: string) => {
    const entry = catalogByMcpName.get(mcpName);
    return entry ? compileMcpDescription(entry, 'studio') : fallback;
  };
  // Keep the recipe compiler's wire contracts. Resolve auth against this document's
  // schemes so a scoped Apify export cannot refer to a missing BearerApiKey.
  const recipes = buildRecipesOpenApiSpec(config).paths as Record<string, { post: Record<string, unknown> }>;
  for (const { post } of Object.values(recipes)) {
    post.security = [{ bearerCreditKey: [] }];
    post.parameters ??= releaseRequestHeaders;
    const responses = post.responses as Record<string, unknown>;
    responses[413] ??= { description: 'Payload too large ($0.00 charged).' };
  }
  const doc = {
    openapi: '3.1.0',
    info: {
      title: 'UnitCostLab Meta-API Studio',
      version: apiVersion,
      description: studioDescription,
    },
    servers: [{ url: config.publicBaseUrl }],
    paths: {
      ...recipes,
      [TOOL_SEO_METADATA.routePath]: {
        post: {
          operationId: TOOL_SEO_METADATA.mcpName,
          summary: TOOL_SEO_METADATA.title,
          description: compiledDesc(TOOL_SEO_METADATA.mcpName, TOOL_SEO_METADATA.description),
          tags: [...TOOL_SEO_METADATA.tags],
          parameters: [{
            in: 'header', name: 'Idempotency-Key', required: false,
            schema: { type: 'string', minLength: 1 },
            description: 'Prepaid retries only. A key already charged to this account returns 409 without another debit. Use a new key per purchase.',
          }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
                example: TOOL_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Estimate with optional pricing and four-mode comparison (12 credits / $0.12). Check meta.quote_status. Partial subtotals exclude freight. Review flags and additional_flag_codes.',
              content: { 'application/json': { example: CN_US_LANDED_COST_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Invalid input, unknown or ambiguous HTS, or missing duty basis (zero charge).' },
            '409': { description: 'Idempotency-Key already charged to this prepaid account. No additional debit or replay.' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Upstream dependency or cost guardrail triggered (zero charge).' },
          },
        },
      },
      [COMPLIANCE_GUARD_SEO_METADATA.routePath]: {
        post: {
          operationId: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
          summary: COMPLIANCE_GUARD_SEO_METADATA.title,
          description: compiledDesc(COMPLIANCE_GUARD_SEO_METADATA.mcpName, COMPLIANCE_GUARD_SEO_METADATA.description),
          tags: [...COMPLIANCE_GUARD_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
                example: COMPLIANCE_GUARD_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'CPSC filing, certificate changes, listing claims and recalls by GTIN, model or lot (12 credits / $0.12).',
              content: { 'application/json': { example: US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unknown HTS code (zero charge).' },
            '503': { description: 'Requested CPSC recall lookup unavailable (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '409': { description: 'This account already paid for this tool and Idempotency-Key. No further debit.' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [SUPPLIER_AUDIT_SEO_METADATA.routePath]: {
        post: {
          operationId: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
          summary: SUPPLIER_AUDIT_SEO_METADATA.title,
          description: compiledDesc(SUPPLIER_AUDIT_SEO_METADATA.mcpName, SUPPLIER_AUDIT_SEO_METADATA.description),
          tags: [...SUPPLIER_AUDIT_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
                example: SUPPLIER_AUDIT_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Payment action, party and owner checks, separate BIS and CMIC review, optional USCC cross-check with GLEIF (24 credits / $0.24).',
              content: { 'application/json': { example: CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (24 credits / $0.24).' },
            '409': { description: 'This account already paid for this tool and Idempotency-Key. No further debit.' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Upstream dependency or R44 cost guardrail triggered (zero charge).' },
          },
        },
      },
      [CERT_LAB_VERIFY_SEO_METADATA.routePath]: {
        post: {
          operationId: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
          summary: CERT_LAB_VERIFY_SEO_METADATA.title,
          description: compiledDesc(CERT_LAB_VERIFY_SEO_METADATA.mcpName, CERT_LAB_VERIFY_SEO_METADATA.description),
          tags: [...CERT_LAB_VERIFY_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
                example: CERT_LAB_VERIFY_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'FDA decision, UDI and lot checks, UL scope, FCC review, CPSC lab clauses and party screening (24 credits / $0.24).',
              content: { 'application/json': { example: CERT_LAB_VERIFY_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (24 credits / $0.24).' },
            '409': { description: 'This account already paid for this tool and Idempotency-Key. No further debit.' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Requested openFDA lookup or lab snapshot unavailable (zero charge).' },
          },
        },
      },
      [ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath]: {
        post: {
          operationId: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
          summary: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.title,
          description: compiledDesc(ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName, ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description),
          tags: [...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
                example: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'B2B entity, beneficiary, email & RDAP/DNS/homepage consistency report with DHS/OFAC screening (8 credits / $0.08).',
              content: { 'application/json': { schema: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_SCHEMA, example: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsafe private/loopback domain (zero charge).' },
            '402': { description: 'Payment required (8 credits / $0.08).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '503': { description: 'Required live evidence unavailable (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [OSS_PACKAGE_HEALTH_SEO_METADATA.routePath]: {
        post: {
          operationId: OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName,
          summary: OSS_PACKAGE_HEALTH_SEO_METADATA.title,
          description: compiledDesc(OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName, OSS_PACKAGE_HEALTH_SEO_METADATA.description),
          tags: [...OSS_PACKAGE_HEALTH_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
                example: OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'npm/PyPI package health, OSV vulnerability, OpenSSF Scorecard & commercial license audit for 1-10 packages (4 credits / $0.04).',
              content: { 'application/json': { schema: OSS_PACKAGE_HEALTH_OUTPUT_SCHEMA, example: OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (4 credits / $0.04).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Required registry or OSV.dev evidence unavailable (zero charge).' },
          },
        },
      },
      [SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath]: {
        post: {
          operationId: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
          summary: SHOPIFY_CATALOG_DIFF_SEO_METADATA.title,
          description: compiledDesc(SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName, SHOPIFY_CATALOG_DIFF_SEO_METADATA.description),
          tags: [...SHOPIFY_CATALOG_DIFF_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
                example: SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Stateless Shopify catalog, variant price, compare-at discount & stockout/restock diff report (5 credits / $0.05).',
              content: { 'application/json': { schema: SHOPIFY_CATALOG_DIFF_OUTPUT_SCHEMA, example: SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsafe private/loopback domain (zero charge).' },
            '402': { description: 'Payment required (5 credits / $0.05).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Target storefront /products.json unavailable or non-Shopify (zero charge).' },
          },
        },
      },
      [SAAS_PRICING_DIFF_SEO_METADATA.routePath]: {
        post: {
          operationId: SAAS_PRICING_DIFF_SEO_METADATA.mcpName,
          summary: SAAS_PRICING_DIFF_SEO_METADATA.title,
          description: compiledDesc(SAAS_PRICING_DIFF_SEO_METADATA.mcpName, SAAS_PRICING_DIFF_SEO_METADATA.description),
          tags: [...SAAS_PRICING_DIFF_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA,
                example: SAAS_PRICING_DIFF_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'SaaS pricing diff, flat-to-seat shift, quota shrinkflation & workload-adjusted cost report (5 credits / $0.05).',
              content: { 'application/json': { schema: SAAS_PRICING_DIFF_OUTPUT_SCHEMA, example: SAAS_PRICING_DIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsafe private/loopback URL (zero charge).' },
            '402': { description: 'Payment required (5 credits / $0.05).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Live pricing_url upstream unavailable (zero charge).' },
          },
        },
      },
      [JOB_BOARD_VERIFY_SEO_METADATA.routePath]: {
        post: {
          operationId: JOB_BOARD_VERIFY_SEO_METADATA.mcpName,
          summary: JOB_BOARD_VERIFY_SEO_METADATA.title,
          description: compiledDesc(JOB_BOARD_VERIFY_SEO_METADATA.mcpName, JOB_BOARD_VERIFY_SEO_METADATA.description),
          tags: [...JOB_BOARD_VERIFY_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA,
                example: JOB_BOARD_VERIFY_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Official ATS job verification, canonical apply URL & remote country/state/timezone boundary report (6 credits / $0.06).',
              content: { 'application/json': { schema: JOB_BOARD_VERIFY_OUTPUT_SCHEMA, example: JOB_BOARD_VERIFY_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsafe careers URL (zero charge).' },
            '402': { description: 'Payment required (6 credits / $0.06).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Official ATS feed or careers page unavailable (zero charge).' },
          },
        },
      },
      [CITATION_FRESHNESS_SEO_METADATA.routePath]: {
        post: {
          operationId: CITATION_FRESHNESS_SEO_METADATA.mcpName,
          summary: CITATION_FRESHNESS_SEO_METADATA.title,
          description: compiledDesc(CITATION_FRESHNESS_SEO_METADATA.mcpName, CITATION_FRESHNESS_SEO_METADATA.description),
          tags: [...CITATION_FRESHNESS_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
                example: CITATION_FRESHNESS_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Batch web citation link-rot, redirect, quote, key-number & deprecation verification for 1-10 URLs (5 credits / $0.05).',
              content: { 'application/json': { schema: CITATION_FRESHNESS_OUTPUT_SCHEMA, example: CITATION_FRESHNESS_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsafe citation URL (zero charge).' },
            '402': { description: 'Payment required (5 credits / $0.05).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Required live sources unavailable and no usable evidence (zero charge).' },
          },
        },
      },
      [LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath]: {
        post: {
          operationId: LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName,
          summary: LOCAL_HOURS_HOLIDAY_SEO_METADATA.title,
          description: compiledDesc(LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName, LOCAL_HOURS_HOLIDAY_SEO_METADATA.description),
          tags: [...LOCAL_HOURS_HOLIDAY_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
                example: LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Visit window, schedule conflicts and holiday uncertainty (3 credits / $0.03).',
              content: { 'application/json': { schema: LOCAL_HOURS_HOLIDAY_OUTPUT_SCHEMA, example: LOCAL_HOURS_HOLIDAY_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error, unsafe URL, or unsupported country code (zero charge).' },
            '402': { description: 'Payment required (3 credits / $0.03).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Requested venue or holiday source unavailable or not authorized. Supply hours and known holidays instead (zero charge).' },
          },
        },
      },
      ...Object.fromEntries(productContracts.map(p => [p.catalog.routePath, productPath(p)])),
      '/v1/account/balance': {
        get: {
          operationId: 'checkAccountBalance',
          ...(config.x402.enabled ? { security: [{ apiKey: [] }] } : {}),
          summary: 'Check remaining prepaid API credits (always free)',
          responses: {
            '200': { description: 'Prepaid account balance summary.' },
            '401': { description: 'Missing or invalid ama_live_ API key.' },
          },
        },
      },
      '/health': {
        get: {
          operationId: 'healthCheck',
          ...(config.x402.enabled ? { security: [] } : {}),
          summary: 'Service readiness, HTSUS schedule, DHS/OFAC, trade controls and CPSC recall index dates',
          responses: {
            '200': { description: 'Healthy' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        ...(config.x402.enabled ? { apiKey: {
          type: 'apiKey', in: 'header', name: 'Authorization',
          description: 'Use Bearer followed by the prepaid API key. The balance lookup is free.',
        } } : {}),
        bearerCreditKey: {
          type: 'http',
          scheme: 'bearer',
          description: 'Prepaid Stripe Credit API key (ama_live_...)',
        },
      },
    },
  };
  const paths = doc.paths as Record<string, { post?: Record<string, unknown> }>;
  for (const tool of catalogByMcpName.values()) {
    const post = paths[tool.routePath]?.post;
    if (post) post['x-unitcostlab-index'] = tool.index;
  }
  if (config.x402.enabled) {
    for (const tool of [...RECIPES, ...catalogByMcpName.values()]) {
      const post = paths[tool.routePath]?.post;
      if (post) post['x-payment-info'] = {
        price: { mode: 'fixed', currency: 'USD', amount: tool.priceUsd.toFixed(2) },
        protocols: [{ x402: {} }],
      };
    }
  }
  return doc;
}

/** Project the same mounted contracts, excluding account, health and monitor metadata. */
export function buildLiveDataOpenApiSpec(config: AppConfig, full = buildOpenApiSpec(config)): Record<string, unknown> {
  const paths = full.paths as Record<string, { post?: unknown }>;
  return {
    openapi: full.openapi,
    info: { ...(full.info as object), title: 'UnitCostLab Live-Data Recipes and Official Data' },
    servers: full.servers,
    paths: Object.fromEntries(Object.entries(paths).filter(([, operation]) => operation.post)),
    components: full.components,
    ...(full.security ? { security: full.security } : {}),
  };
}

/** Apply the Actor's payment contract to a newly built OpenAPI document only. */
export function applyApifyOpenApiBilling(doc: Record<string, unknown>): void {
  type ActorOperation = {
    security?: unknown;
    parameters?: { in: string; name: string }[];
    responses: Record<string, unknown>;
  };
  const paths = doc.paths as Record<string, { post?: ActorOperation }>;
  delete paths['/v1/account/balance'];
  for (const { post } of Object.values(paths)) {
    if (!post) continue;
    delete post.security;
    Reflect.deleteProperty(post, 'x-payment-info');
    const params = post.parameters?.filter(p => p.in !== 'header' ||
      !['payment-signature', 'idempotency-key'].includes(p.name.toLowerCase()));
    if (params?.length) post.parameters = params;
    else delete post.parameters;
    delete post.responses[409];
    post.responses[401] = { description: 'Invalid Apify authorization. No charge.' };
    post.responses[402] = { description: 'Insufficient Actor run budget. No charge.' };
    post.responses[503] = { description: 'No charge for an upstream outage. For an unconfirmed PPE settlement, check the Actor run before retrying.' };
  }
  doc.security = [{ apifyToken: [] }];
  doc.components = {
    ...(doc.components as object),
    securitySchemes: { apifyToken: { type: 'http', scheme: 'bearer', description: 'Apify API token for this Actor' } },
  };
}

export function buildSingleToolOpenApiSpec(
  config: AppConfig,
  slug: string,
  precomputedFullSpec?: Record<string, unknown>,
): Record<string, unknown> | null {
  const catalog = getStudioToolCatalog(config);
  const tool = catalog.find((entry) => entry.slug === slug);
  if (!tool) return null;

  const fullSpec = precomputedFullSpec ?? buildOpenApiSpec(config);
  const fullPaths = (fullSpec.paths ?? {}) as Record<string, unknown>;
  const routeEntry = fullPaths[tool.routePath];
  if (!routeEntry) return null;

  const toolPageUrl = `${config.publicBaseUrl}/tools/${tool.slug}`;
  const mcpUrl = `${config.publicBaseUrl}/mcp/${tool.slug}`;
  const singleDesc = compileMcpDescription(tool, 'single');
  const routeObj = routeEntry as Record<string, unknown>;
  const isolatedRouteEntry =
    routeObj.post && typeof routeObj.post === 'object'
      ? { ...routeObj, post: { ...(routeObj.post as Record<string, unknown>), description: singleDesc } }
      : routeEntry;

  return {
    openapi: '3.1.0',
    info: {
      title: `UnitCostLab — ${tool.title}`,
      version: apiVersion,
      description: `${singleDesc}\n\nTarget audience: ${tool.audience}. Dedicated tool page: ${toolPageUrl} | Dedicated Remote MCP: ${mcpUrl}`,
      contact: {
        name: 'UnitCostLab Support',
        url: 'https://api.unitcostlab.com/docs',
        email: 'support@unitcostlab.com',
      },
      'x-unitcostlab': {
        index: tool.index,
        slug: tool.slug,
        mcp_name: tool.mcpName,
        mcp_url: mcpUrl,
        tool_page_url: toolPageUrl,
        matrix_group: tool.matrixGroup,
        domain: tool.domain,
        audience: tool.audience,
        credits_per_call: tool.creditsPerCall,
        price_usd: tool.priceUsd,
        latency_target: tool.latencyTarget,
      },
    },
    servers: [{ url: config.publicBaseUrl, description: 'UnitCostLab Production Gateway' }],
    paths: {
      [tool.routePath]: isolatedRouteEntry,
    },
    components: fullSpec.components,
    security: fullSpec.security ?? [{ bearerCreditKey: [] }],
  };
}

export function buildMonidConnectorManifest(config: AppConfig): Record<string, unknown> {
  const catalogByMcpName = new Map(getStudioToolCatalog(config).map((entry) => [entry.mcpName, entry]));
  const compiledDesc = (mcpName: string, fallback: string) => {
    const entry = catalogByMcpName.get(mcpName);
    return entry ? compileMcpDescription(entry, 'studio') : fallback;
  };
  return {
    schema_version: '1.0',
    api_version: apiVersion,
    provider_slug: 'cn-us-trade-ops',
    provider_name: 'UnitCostLab Meta-API Studio',
    description: studioDescription,
    base_url: config.publicBaseUrl,
    openapi_url: `${config.publicBaseUrl}/openapi.json`,
    live_data_openapi_url: `${config.publicBaseUrl}/openapi/live-data.json`,
    mcp_endpoint: `${config.publicBaseUrl}/mcp`,
    recommended_mcp_endpoint: `${config.publicBaseUrl}/mcp/recipes`,
    health_url: `${config.publicBaseUrl}/health`,
    auth: {
      type: 'bearer_or_x402',
      header: 'Authorization',
      x402_network: config.x402.network,
    },
    endpoints: [
      ...RECIPES.map(recipe => ({
        id: recipe.mcpName,
        recipe_id: recipe.id,
        title: recipe.title,
        description: compileRecipeMcpDescription(recipe, 'bundle'),
        audience: recipe.audience,
        method: 'POST',
        path: recipe.routePath,
        price_usd: recipe.priceUsd,
        credits_per_call: recipe.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        upstream_cost_cap_usd: recipe.upstreamCostCapUsd,
        max_payload_bytes: recipe.maxPayloadBytes,
        latency_target: recipe.latencyTarget,
        tags: [...recipe.tags],
        input_schema: recipeInputJsonSchema(recipe),
        output_schema: recipeOutputJsonSchema(recipe),
        sample_input: recipe.inputExample,
        errors: productErrors,
      })),
      {
        id: TOOL_SEO_METADATA.mcpName,
        title: TOOL_SEO_METADATA.title,
        description: compiledDesc(TOOL_SEO_METADATA.mcpName, TOOL_SEO_METADATA.description),
        method: 'POST',
        path: TOOL_SEO_METADATA.routePath,
        price_usd: config.endpointPriceUsd,
        credits_per_call: TOOL_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 3072,
        target_p95_ms: {
          deterministic_hts: 150,
          fts_llm_classified: 3000,
        },
        tags: [...TOOL_SEO_METADATA.tags],
        input_schema: CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
        sample_input: TOOL_SEO_METADATA.inputExample,
      },
      {
        id: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
        title: COMPLIANCE_GUARD_SEO_METADATA.title,
        description: compiledDesc(COMPLIANCE_GUARD_SEO_METADATA.mcpName, COMPLIANCE_GUARD_SEO_METADATA.description),
        method: 'POST',
        path: COMPLIANCE_GUARD_SEO_METADATA.routePath,
        price_usd: COMPLIANCE_GUARD_SEO_METADATA.priceUsd,
        credits_per_call: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 3072,
        target_p95_ms: { cached_or_no_recall: 50, live_cpsc_recall: 3500 },
        tags: [...COMPLIANCE_GUARD_SEO_METADATA.tags],
        input_schema: US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
        sample_input: COMPLIANCE_GUARD_SEO_METADATA.inputExample,
      },
      {
        id: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
        title: SUPPLIER_AUDIT_SEO_METADATA.title,
        description: compiledDesc(SUPPLIER_AUDIT_SEO_METADATA.mcpName, SUPPLIER_AUDIT_SEO_METADATA.description),
        method: 'POST',
        path: SUPPLIER_AUDIT_SEO_METADATA.routePath,
        price_usd: config.supplierAudit.priceUsd,
        credits_per_call: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 3072,
        target_p95_ms: { local_sanctions_and_uscc: 50, optional_gleif: 4000, optional_trade_signals: 5000 },
        tags: [...SUPPLIER_AUDIT_SEO_METADATA.tags],
        input_schema: CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
        sample_input: SUPPLIER_AUDIT_SEO_METADATA.inputExample,
      },
      {
        id: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
        title: CERT_LAB_VERIFY_SEO_METADATA.title,
        description: compiledDesc(CERT_LAB_VERIFY_SEO_METADATA.mcpName, CERT_LAB_VERIFY_SEO_METADATA.description),
        method: 'POST',
        path: CERT_LAB_VERIFY_SEO_METADATA.routePath,
        price_usd: config.certVerify.priceUsd,
        credits_per_call: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 3072,
        target_p95_ms: { deterministic_rules: 50, live_openfda: 1500 },
        tags: [...CERT_LAB_VERIFY_SEO_METADATA.tags],
        input_schema: CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
        sample_input: CERT_LAB_VERIFY_SEO_METADATA.inputExample,
      },
      {
        id: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
        title: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.title,
        description: compiledDesc(ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName, ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description),
        method: 'POST',
        path: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath,
        price_usd: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.priceUsd,
        credits_per_call: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 4096,
        target_p95_ms: { offline_or_cached: 30, live_rdap_dns_web: 2500 },
        tags: [...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.tags],
        input_schema: ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
        output_schema: ENTITY_DOMAIN_CONSISTENCY_OUTPUT_SCHEMA,
        sample_input: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample,
      },
      {
        id: OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName,
        title: OSS_PACKAGE_HEALTH_SEO_METADATA.title,
        description: compiledDesc(OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName, OSS_PACKAGE_HEALTH_SEO_METADATA.description),
        method: 'POST',
        path: OSS_PACKAGE_HEALTH_SEO_METADATA.routePath,
        price_usd: OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
        credits_per_call: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 6144,
        extended_report_max_bytes: 16384,
        target_p95_ms: { provided: 25, live_registry_osv: 3000 },
        tags: [...OSS_PACKAGE_HEALTH_SEO_METADATA.tags],
        input_schema: OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
        output_schema: OSS_PACKAGE_HEALTH_OUTPUT_SCHEMA,
        sample_input: OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample,
      },
      {
        id: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
        title: SHOPIFY_CATALOG_DIFF_SEO_METADATA.title,
        description: compiledDesc(SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName, SHOPIFY_CATALOG_DIFF_SEO_METADATA.description),
        method: 'POST',
        path: SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath,
        price_usd: SHOPIFY_CATALOG_DIFF_SEO_METADATA.priceUsd,
        credits_per_call: SHOPIFY_CATALOG_DIFF_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 16384,
        diff_only_max_bytes: 8192,
        target_p95_ms: { offline_snapshot_diff: 25, live_shopify_fetch: 3000 },
        tags: [...SHOPIFY_CATALOG_DIFF_SEO_METADATA.tags],
        input_schema: SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
        output_schema: SHOPIFY_CATALOG_DIFF_OUTPUT_SCHEMA,
        sample_input: SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample,
      },
      {
        id: SAAS_PRICING_DIFF_SEO_METADATA.mcpName,
        title: SAAS_PRICING_DIFF_SEO_METADATA.title,
        description: compiledDesc(SAAS_PRICING_DIFF_SEO_METADATA.mcpName, SAAS_PRICING_DIFF_SEO_METADATA.description),
        method: 'POST',
        path: SAAS_PRICING_DIFF_SEO_METADATA.routePath,
        price_usd: SAAS_PRICING_DIFF_SEO_METADATA.priceUsd,
        credits_per_call: SAAS_PRICING_DIFF_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { offline_snapshot_diff: 25, live_pricing_fetch: 4000 },
        tags: [...SAAS_PRICING_DIFF_SEO_METADATA.tags],
        input_schema: SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA,
        output_schema: SAAS_PRICING_DIFF_OUTPUT_SCHEMA,
        sample_input: SAAS_PRICING_DIFF_SEO_METADATA.inputExample,
      },
      {
        id: JOB_BOARD_VERIFY_SEO_METADATA.mcpName,
        title: JOB_BOARD_VERIFY_SEO_METADATA.title,
        description: compiledDesc(JOB_BOARD_VERIFY_SEO_METADATA.mcpName, JOB_BOARD_VERIFY_SEO_METADATA.description),
        method: 'POST',
        path: JOB_BOARD_VERIFY_SEO_METADATA.routePath,
        price_usd: JOB_BOARD_VERIFY_SEO_METADATA.priceUsd,
        credits_per_call: JOB_BOARD_VERIFY_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { offline_snapshot: 25, live_ats_board: 4000 },
        tags: [...JOB_BOARD_VERIFY_SEO_METADATA.tags],
        input_schema: JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA,
        output_schema: JOB_BOARD_VERIFY_OUTPUT_SCHEMA,
        sample_input: JOB_BOARD_VERIFY_SEO_METADATA.inputExample,
      },
      {
        id: CITATION_FRESHNESS_SEO_METADATA.mcpName,
        title: CITATION_FRESHNESS_SEO_METADATA.title,
        description: compiledDesc(CITATION_FRESHNESS_SEO_METADATA.mcpName, CITATION_FRESHNESS_SEO_METADATA.description),
        method: 'POST',
        path: CITATION_FRESHNESS_SEO_METADATA.routePath,
        price_usd: CITATION_FRESHNESS_SEO_METADATA.priceUsd,
        credits_per_call: CITATION_FRESHNESS_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { offline_batch: 25, live_parallel_batch: 5000 },
        tags: [...CITATION_FRESHNESS_SEO_METADATA.tags],
        input_schema: CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
        output_schema: CITATION_FRESHNESS_OUTPUT_SCHEMA,
        sample_input: CITATION_FRESHNESS_SEO_METADATA.inputExample,
      },
      {
        id: LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName,
        title: LOCAL_HOURS_HOLIDAY_SEO_METADATA.title,
        description: compiledDesc(LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName, LOCAL_HOURS_HOLIDAY_SEO_METADATA.description),
        method: 'POST',
        path: LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath,
        price_usd: LOCAL_HOURS_HOLIDAY_SEO_METADATA.priceUsd,
        credits_per_call: LOCAL_HOURS_HOLIDAY_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 8192,
        target_p95_ms: { offline_schedule: 15, live_holiday_or_url: 3000 },
        tags: [...LOCAL_HOURS_HOLIDAY_SEO_METADATA.tags],
        input_schema: LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
        output_schema: LOCAL_HOURS_HOLIDAY_OUTPUT_SCHEMA,
        sample_input: LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample,
      },
      ...productContracts.map(({ catalog: tool, inputSchema, outputSchema, guide, scenarios }) => ({
        id: tool.mcpName,
        title: tool.title,
        description: compileMcpDescription(tool, 'studio'),
        audience: tool.audience,
        method: 'POST',
        path: tool.routePath,
        price_usd: tool.priceUsd,
        credits_per_call: tool.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: tool.maxPayloadBytes,
        latency_target: tool.latencyTarget,
        tags: [...tool.tags],
        input_schema: inputSchema,
        output_schema: outputSchema,
        sample_input: tool.inputExample,
        decision_guide: guide,
        scenarios,
        retry_policy: {
          idempotency_header: 'Idempotency-Key',
          scope: 'prepaid_account_and_operation',
          duplicate_status: 409,
          retryable_statuses: [429, 503],
        },
        errors: productErrors,
      })),
    ],
    compliance: {
      stores_pii: false,
      stateless: true,
    },
  };
}
