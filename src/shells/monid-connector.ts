import {
  AdLandingDriftDecisionSchema,
  CitationFreshnessDecisionSchema,
  CrossPlatformTopicEchoDecisionSchema,
  EntityDomainDecisionSchema,
  JobBoardVerifyDecisionSchema,
  LocalHoursHolidayDecisionSchema,
  MaxFobDecisionSchema,
  OssPackageDecisionSchema,
  SaasPricingDiffDecisionSchema,
  SerpIntentOverlapDecisionSchema,
  ShopifyDecisionSchema,
  UnitPriceNormalizeDecisionSchema,
} from '../core/decision-schemas.js';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ZodTypeAny } from 'zod';
import type { AppConfig } from '../config.js';
import { getStudioToolCatalog } from '../core/catalog.js';
import { supportedCurrencies } from '../core/currency.js';
import { compileMcpDescription, enrichInputJsonSchema } from '../core/discoverability.js';
import { products } from '../products/registry.js';
import {
  AD_LANDING_DRIFT_SEO_METADATA,
  AdLandingDriftInputBaseSchema,
} from '../tools/ad-landing-drift/schema.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
  SdkPrivacyDecisionSchema,
  AppSdkPrivacyDiffInputBaseSchema,
} from '../tools/app-sdk-privacy-diff/schema.js';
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
import {
  CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA,
  CrossPlatformTopicEchoInputBaseSchema,
} from '../tools/cross-platform-topic-echo/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA, EntityDomainConsistencyInputBaseSchema } from '../tools/entity-domain-consistency/schema.js';
import {
  JOB_BOARD_VERIFY_SEO_METADATA,
  JobBoardVerifyInputBaseSchema,
} from '../tools/job-board-verify/schema.js';
import {
  LOCAL_HOURS_HOLIDAY_SEO_METADATA,
  LocalHoursHolidayInputBaseSchema,
} from '../tools/local-hours-holiday-check/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA, MaxFobReverseCalcInputBaseSchema } from '../tools/max-fob-reverse-calc/schema.js';
import {
  OssPackageHealthInputBaseSchema,
  OSS_PACKAGE_HEALTH_SEO_METADATA,
} from '../tools/oss-package-health-audit/schema.js';
import {
  PACKAGING_CHANNELS,
  PACKAGING_CLIFF_SEO_METADATA,
  PackagingFeeCliffInputBaseSchema,
  US_CARRIER_ZONES,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  PROMO_PRICE_SEO_METADATA,
  PromoPriceDecisionSchema,
  PromoPriceComplianceInputBaseSchema,
} from '../tools/promo-price-compliance/schema.js';
import {
  SAAS_PRICING_DIFF_SEO_METADATA,
  SaasPricingDiffInputBaseSchema,
} from '../tools/saas-pricing-diff/schema.js';
import {
  SERP_INTENT_OVERLAP_SEO_METADATA,
  SerpIntentOverlapInputBaseSchema,
} from '../tools/serp-intent-overlap/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA, ShopifyCatalogDiffInputBaseSchema } from '../tools/shopify-catalog-diff/schema.js';
import {
  UNIT_PRICE_NORMALIZE_SEO_METADATA,
  UnitPriceNormalizeInputBaseSchema,
} from '../tools/unit-price-normalize/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  COMPLIANCE_MATERIAL_FLAGS,
  FULL_PGA_FIELDS,
  UsComplianceGuardInputSchema,
  SALES_CHANNELS,
} from '../tools/us-compliance-guard/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  JobPostingDecisionSchema,
  UsJobPostingComplianceInputBaseSchema,
} from '../tools/us-job-posting-compliance/schema.js';

// One request definition for REST, WebMCP, x402 discovery and the Monid manifest.
// Cross-field checks still run before the payment gate.
const { $schema: _dialect, ...request } = zodToJsonSchema(CnUsLandedCostInputBaseSchema, {
  $refStrategy: 'none',
  target: 'jsonSchema7',
});
if (!('properties' in request)) throw new Error('Expected landed cost object schema');
export const CN_US_LANDED_COST_INPUT_JSON_SCHEMA = enrichInputJsonSchema('cn-us-landed-cost', {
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

// Derive the multi-party and quote fields from the same schemas MCP validates.
function evidenceFields(schema: ZodTypeAny) {
  const json = zodToJsonSchema(schema, { $refStrategy: 'none', target: 'jsonSchema7' });
  if (!('properties' in json)) throw new Error('Expected evidence object schema');
  return json.properties;
}

export const PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA = enrichInputJsonSchema('packaging-fee-cliff', {
  type: 'object',
  additionalProperties: false,
  allOf: [
    { oneOf: [
      { required: ['length_cm', 'width_cm', 'height_cm'], not: { anyOf: ['length_in', 'width_in', 'height_in'].map(k => ({ required: [k] })) } },
      { required: ['length_in', 'width_in', 'height_in'], not: { anyOf: ['length_cm', 'width_cm', 'height_cm'].map(k => ({ required: [k] })) } },
    ] },
    { oneOf: [{ required: ['unit_weight_kg'] }, { required: ['unit_weight_lb'] }] },
  ],
  dependentRequired: { wall_thickness_mm: ['min_inner_mm'] },
  properties: {
    length_cm: { type: 'number', exclusiveMinimum: 0, maximum: 350 },
    width_cm: { type: 'number', exclusiveMinimum: 0, maximum: 350 },
    height_cm: { type: 'number', exclusiveMinimum: 0, maximum: 350 },
    length_in: { type: 'number', exclusiveMinimum: 0, maximum: 140 },
    width_in: { type: 'number', exclusiveMinimum: 0, maximum: 140 },
    height_in: { type: 'number', exclusiveMinimum: 0, maximum: 140 },
    unit_weight_kg: { type: 'number', exclusiveMinimum: 0, maximum: 100 },
    unit_weight_lb: { type: 'number', exclusiveMinimum: 0, maximum: 220 },
    channels: {
      type: 'array',
      items: { type: 'string', enum: [...PACKAGING_CHANNELS] },
      minItems: 1,
      maxItems: 3,
      default: ['amazon_fba_us', 'ups_ground', 'fedex_ground'],
    },
    unit_price_usd: { type: 'number', exclusiveMinimum: 0, maximum: 50000, default: 25 },
    zone: { type: 'string', enum: [...US_CARRIER_ZONES], default: '5_6' },
    ...evidenceFields(PackagingFeeCliffInputBaseSchema.pick({ ground_zone: true, ground_residential: true, merchant_quotes: true, is_peak_season: true })),
    annual_units: { type: 'integer', minimum: 1, maximum: 50000000, default: 10000 },
    wall_thickness_mm: { type: 'number', minimum: 0, maximum: 25, description: 'Per side. Supply min_inner_mm in original axis order.' },
    carton_change_usd_per_unit: { type: 'number', minimum: 0, maximum: 50000, default: 0 },
    tooling_cost_usd: { type: 'number', minimum: 0, maximum: 100000000, default: 0 },
    tolerance_mm: { type: 'number', minimum: 0, maximum: 25, default: 2 },
    min_inner_mm: {
      type: 'object',
      additionalProperties: false,
      properties: {
        length: { type: 'number', exclusiveMinimum: 0, maximum: 3000 },
        width: { type: 'number', exclusiveMinimum: 0, maximum: 3000 },
        height: { type: 'number', exclusiveMinimum: 0, maximum: 3000 },
      },
      required: ['length', 'width', 'height'],
    },
    include_fba_fuel_surcharge: { type: 'boolean', default: true },
  },
});

export const US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA = enrichInputJsonSchema('us-compliance-guard', {
  type: 'object',
  additionalProperties: false,
  properties: {
    product_description: { type: 'string', minLength: 5, maxLength: 400 },
    hts_code: { type: 'string', description: 'Optional 6/8/10-digit USITC HTSUS code.' },
    upc: {
      type: 'string',
      pattern: '^\\d{8,14}$',
      description: '8-14 digit GTIN/UPC string preserving leading zeros.',
    },
    brand: { type: 'string', minLength: 1, maxLength: 80 },
    model: { type: 'string', minLength: 1, maxLength: 80 },
    ...evidenceFields(UsComplianceGuardInputSchema.pick({
      lot_code: true, material_change: true, change_evidence: true, recall_watch: true,
    })),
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

export const CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA = enrichInputJsonSchema('china-supplier-audit', {
  type: 'object',
  additionalProperties: false,
  dependentRequired: { beneficiary_uscc: ['beneficiary_name'], exporter_uscc: ['exporter_name'], manufacturer_uscc: ['manufacturer_name'] },
  if: { required: ['verify_registration'], properties: { verify_registration: { const: true } } },
  then: { required: ['uscc'] },
  properties: {
    supplier_name: { type: 'string', minLength: 2, maxLength: 200 },
    supplier_name_en: { type: 'string', minLength: 2, maxLength: 200 },
    beneficiary_name: { type: 'string', minLength: 2, maxLength: 200, description: 'Corporate payee only. No bank numbers.' },
    exporter_name: { type: 'string', minLength: 2, maxLength: 200 },
    manufacturer_name: { type: 'string', minLength: 2, maxLength: 200 },
    ...evidenceFields(ChinaSupplierAuditInputBaseSchema.pick({
      verify_registration: true, beneficiary_uscc: true, exporter_uscc: true, manufacturer_uscc: true, owners: true,
    })),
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

export const CERT_LAB_VERIFY_INPUT_JSON_SCHEMA = enrichInputJsonSchema('cert-lab-verify', {
  type: 'object',
  additionalProperties: false,
  dependentRequired: {
    cpsc_scopes: ['cpsc_lab_id'],
    product_model: ['fda_510k_number'],
    fda_product_code: ['fda_510k_number'],
    fda_udi_di: ['fda_510k_number'],
    fda_lot: ['fda_udi_di'],
  },
  allOf: [{
    if: { required: ['device_record'] },
    then: { required: ['fda_510k_number'], properties: { fda_510k_number: { pattern: '^K[0-9]{6}$' } } },
  }],
  if: { anyOf: [{ required: ['fda_udi_di'] }, { required: ['include_udi_lookup'], properties: { include_udi_lookup: { const: true } } }] },
  then: {
    required: ['fda_510k_number'],
    anyOf: [{ required: ['fda_udi_di'] }, { required: ['product_model'] }],
    properties: { include_live_fda_lookup: { const: true }, include_udi_lookup: { const: true }, fda_510k_number: { pattern: '^(K|DEN|P)[0-9]{6}$' } },
  },
  anyOf: [
    ...['fcc_id', 'ul_file_number', 'ul_standard', 'fda_registration_number', 'fda_510k_number', 'cpsc_lab_id', 'lab_name', 'certificate_holder_name']
      .map(k => ({ required: [k] })),
    { required: ['fcc_authorization_type'], properties: { fcc_authorization_type: { enum: ['fcc_id', 'fcc_sdoc'] } } },
  ],
  properties: {
    ...evidenceFields(CertLabVerifyInputBaseSchema.pick({
      product_model: true, fda_udi_di: true, fda_lot: true, include_udi_lookup: true, device_record: true,
    })),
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

// Generate once, including nested fields and limits. Cross-field checks run in
// the tool schema before any payment gate. Inline references for x402 clients.
function complianceSchema(schema: ZodTypeAny) {
  const { $schema, ...json } = zodToJsonSchema(schema, {
    $refStrategy: 'none',
    pipeStrategy: 'input',
    target: 'jsonSchema7',
    postProcess: (node, _def, refs) => {
      const key = String(refs.currentPath.at(-1));
      if (node && 'type' in node && node.type === 'string' && /^(date|.*_date)$/.test(key)) {
        return { ...node, format: 'date', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
      }
      return node;
    },
  });
  return json;
}

export const US_JOB_POSTING_INPUT_JSON_SCHEMA = enrichInputJsonSchema('us-job-posting-compliance', complianceSchema(UsJobPostingComplianceInputBaseSchema));
export const PROMO_PRICE_INPUT_JSON_SCHEMA = enrichInputJsonSchema('promo-price-compliance', complianceSchema(PromoPriceComplianceInputBaseSchema));
export const APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA = enrichInputJsonSchema('app-sdk-privacy-diff', {
  ...complianceSchema(AppSdkPrivacyDiffInputBaseSchema),
  anyOf: [{ required: ['new_sdks'] }, { required: ['new_lockfile_text'] }],
  not: { required: ['ios_privacy_manifest', 'ios_privacy_manifest_text'] },
});

const US_JOB_POSTING_OUTPUT_SCHEMA = complianceSchema(JobPostingDecisionSchema);
const PROMO_PRICE_OUTPUT_SCHEMA = complianceSchema(PromoPriceDecisionSchema);
const APP_SDK_PRIVACY_DIFF_OUTPUT_SCHEMA = complianceSchema(SdkPrivacyDecisionSchema);
const releaseRequestHeaders = [{
  in: 'header', name: 'Idempotency-Key', required: false,
  schema: { type: 'string' },
  description: 'Prepaid credits only. Reuse on retry of one check across REST and MCP. Use a new key after correcting the input.',
}];
const releaseResponseHeaders = {
  'X-Release-Decision': { schema: { type: 'string', enum: ['PASS', 'REVIEW', 'BLOCK'] } },
  'X-Rules-Version': { schema: { type: 'string' } },
};

// REST, MCP, WebMCP, Apify, Monid and x402 use the same nested definitions.
// Keep ISO timestamps in #11 intact. The release tools use date-only semantics.
function matrixSchema(schema: ZodTypeAny, pipeStrategy: 'input' | 'output' = 'input', productIndex?: number) {
  const { $schema, ...json } = zodToJsonSchema(schema, {
    $refStrategy: 'none', target: 'jsonSchema7', pipeStrategy, applyRegexFlags: true,
    // OpenAPI 3.1 and Bazaar use JSON Schema 2020-12. Draft 7's array-valued
    // items is invalid there. Keep fixed tuple lengths and positional bounds.
    postProcess(node, _def, refs) {
      const field = refs.currentPath.at(-1);
      if (productIndex === 33 && node && 'properties' in node && node.properties) {
        if (field === 'accepted_offers') {
          return { ...node, anyOf: [{ required: ['route'] }, { required: ['source'] }] };
        }
        // Constrain just the card alternative. PSA 10 is the default when
        // target_grade is omitted, including for a grading scenario.
        if ('ask_comps' in node.properties) {
          return {
            ...node, required: [...(node.required ?? []), 'ask_comps'],
            oneOf: [{ required: ['sold_comps'] }, { required: ['accepted_offers'] }],
            if: { required: ['grading_scenario'] }, then: { properties: { target_grade: { const: 'PSA 10' } } },
          };
        }
      }
      // The string refinements share the same ICU set as the calculation.
      if (node && 'type' in node && node.type === 'string') {
        if (productIndex === 21 && field === 'settlement_currency' ||
          (productIndex === 24 || productIndex === 28) && field === 'currency') {
          return { ...node, enum: [...supportedCurrencies] };
        }
        if (productIndex === 36 && (field === 'barcode' || refs.currentPath.at(-2) === 'barcodes')) {
          return { ...node, pattern: '^(?!0+$)(?:[0-9]{8}|[0-9]{12,14})$' };
        }
      }
      if (!node || !('items' in node) || !Array.isArray(node.items)) return node;
      const { items, ...array } = node;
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
    case 21:
      return withRules({
        if: is('market', 'US'), then: has('us_duty_pct', 'us_chapter99'),
        else: { not: { anyOf: [has('us_duty_pct'), has('us_chapter99')] } },
      }, ...['quote', 'settlement'].map(side => ({
        if: is(side + '_currency', 'USD'), then: is('usd_per_' + side + '_currency', 1),
      })));
    case 22:
      return withRules({ properties: { reports: { items: {
        if: is('verified_order', true), then: { properties: { source: { enum: ['return', 'buyer'] } } },
      } } } });
    case 23:
      return withRules({ if: live, then: { properties: {
        registry_records: { maxItems: 0 }, works: { items: { properties: { doi: { pattern: '^[^,]+$' } } } },
      } } });
    case 25:
      return withRules({
        if: live,
        then: {
          anyOf: [has('lei'), has('vat_id')], properties: { gleif_records: { maxItems: 0 } },
          not: { anyOf: [has('vies_record'), has('rdap_record')] },
        },
        else: { anyOf: [
          { ...has('gleif_records'), properties: { gleif_records: { minItems: 1 } } },
          has('vies_record'), has('companies_house_record'),
        ] },
      }, ...Object.entries({
        vies_record: 'vat_id', companies_house_record: 'uk_company_number',
        rdap_record: 'website_domain', expected_parent_lei: 'lei',
      }).map(([field, claim]) => ({ if: has(field), then: has(claim) })));
    case 26:
      return withRules({ if: is('verify_ios_versions', true), then: { properties: {
        app_id: { pattern: '^\\s*[1-9][0-9]{4,14}\\s*$' }, stores: { contains: is('platform', 'ios') },
      } } });
    case 27: {
      const term = { not: { pattern: '@|://|[\\r\\n]' } };
      return withRules({ if: has('web_check'), then: { properties: {
        language: { pattern: '^\\s*[a-z]{2,3}\\s*$' }, request: term, aliases: { items: term }, model: term, version: term,
      } } });
    }
    case 29:
      return withRules({ if: is('verify_npm', true), then: { not: has('registry') } });
    case 30: {
      const paired = { items: { if: has('lat'), then: has('lon'), else: { not: has('lon') } } };
      return withRules({ properties: { baseline: paired, incoming: paired } });
    }
    case 31:
      return withRules({ not: has('fee', 'tendata') });
    case 32:
      return withRules({ oneOf: [live, has('snapshot')] });
    case 37:
      return withRules({ properties: {
        listings: { uniqueItems: true }, release: { properties: { artists: { uniqueItems: true } } },
      } });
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
  lookups?: Lookup[];
}

// Output paths are JSON Pointers to stable fields, including when the engine
// switches to a compact response. Only list lookups the operation can make.
const decisionGuides: Record<number, DecisionGuide> = {
  21: {
    read_first: ['/decision/action', '/decision/tier_index', '/decision/planned_profit_usd'],
    evidence: 'Quote one SKU and pack across MOQ tiers. Include freight, sellable units, fees, conservative sales_cap_units and landed_budget_usd.',
    limitation: 'Unsold units have zero recovery value. Without a sales estimate, verify demand before ordering.',
  },
  22: {
    read_first: ['/decision/action', '/decision/ticket_index', '/tickets'],
    evidence: 'Match each de-identified order to the SKU, lot and listing version at purchase. Link repeated reports by order_ref.',
    limitation: 'A shop review cannot verify a purchase. Confirm defects against retained samples.',
  },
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
  24: {
    read_first: ['/decision/action', '/decision/branch_indexes', '/chain_issues'],
    evidence: 'Match place IDs and operating format. Include dated reviews, historical counts and optional receipt and menu rows in minor currency units.',
    limitation: 'A price comparison needs the same item, portion, channel and currency on the purchase date.',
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
    evidence: 'Supply reviews with stable IDs, release versions and countries, plus device or feature evidence for triage.',
    limitation: 'Apple confirms the current iOS version only. Storefront review samples can be biased.',
    opt_in: 'verify_ios_versions',
    lookups: [{ source: 'Apple Lookup', fields_sent: ['app_id', 'stores[].country'], condition: 'ios_only' }],
  },
  27: {
    read_first: ['/decision/action', '/decision/resource_id', '/verdict'],
    evidence: 'Compare two reviewed searches using aliases, language and model or version. Use pseudonymous author IDs.',
    limitation: 'Public search results are candidates. Read the resource and verify coverage before declaring a gap.',
    opt_in: 'web_check',
    lookups: [{ source: 'Configured web search', fields_sent: ['request', 'aliases[]', 'model', 'version', 'language', 'web_check.country_code'],
      condition: 'only_if_unresolved_up_to_two_queries' }],
  },
  28: {
    read_first: ['/decision/action', '/decision/channel_index', '/decision/delivered_total'],
    evidence: 'Compare the same variant, pack, postcode and currency using final checkout prices, shipping, availability and delivery dates.',
    limitation: 'Pickup, membership and preorder terms can prevent a direct price comparison. Recheck the deadline at checkout.',
  },
  29: {
    read_first: ['/migration/action', '/release', '/migration/retest_patch'],
    evidence: 'Provide exact versions, a release list or public npm verification, reproduced reports, affected ranges and documented signatures.',
    limitation: 'A published patch is a retest candidate. Reproduce the upgrade in your own environment before rollout.',
    opt_in: 'verify_npm',
    lookups: [{ source: 'npm', fields_sent: ['package', 'target'] }],
  },
  30: {
    read_first: ['/new_count', '/review_count', '/net_savings_after_api_usd', '/break_even_duplicates'],
    evidence: 'Keep the source namespace and place ID for each row. Supply paired coordinates, contact details and the actual detail lookup cost.',
    limitation: 'Shared phones and addresses can belong to separate branches. Review ambiguous rows before suppressing lookups.',
  },
  31: {
    read_first: ['/plan/action', '/plan/max_first_page_rows', '/plan/basis', '/purchase_made'],
    evidence: 'Use row counts for a broad query and its subset. Include a flat quote or dated Tendata source rates and budget.',
    limitation: 'Unknown source mix uses the highest quoted rate. The operation never buys trade records.',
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
  33: {
    read_first: ['/verdict'],
    evidence: 'Choose card, box, spread or reissue. For a card include print number, grade, language, fees, asks and one realized-sales source. Include the printed denominator for mixed sets.',
    limitation: 'Asks do not establish realized value. Confirm the exact printing, condition and identity before bidding.',
  },
  34: {
    read_first: ['/verdict', '/demand/signal', '/demand/requests_needed', '/sample'],
    evidence: 'Separate requests from objections by author and market. Include catalog details, sample measurements and licensing evidence where available.',
    limitation: 'Repeated posts and giveaways cannot establish demand. Validate production tolerances and rights with the supplier and rights holder.',
  },
  35: {
    read_first: ['/decision/action', '/decision/priority_campaign_index', '/decision/do_not_drive', '/decision/park_outside'],
    evidence: 'Supply NHTSA model campaigns, an as-of date and any repair receipts. Use independent comparable sources and a realistic ownership period.',
    limitation: 'A null campaign snapshot is unavailable. Consult the manufacturer for VIN-specific remedies before relying on price or energy savings.',
  },
  36: {
    read_first: ['/listing_action', '/recall_action', '/recall_coverage', '/conflicting_claims'],
    evidence: 'Use the current package revision, GTIN, declared allergens, listing text and lot. Distinguish missing openFDA data from a checked empty list.',
    limitation: 'An absent match cannot establish food safety. Verify label and lot against the original notice.',
  },
  37: {
    read_first: ['/corrections/action', '/verdict', '/corrections/possible_split_rows'],
    evidence: 'Compare one master ISRC and version with distinct platform track IDs and one official artist mapping per platform.',
    limitation: 'Title similarity cannot prove recording identity. Check delivery receipts and the original master before reassigning artist pages.',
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
  inputSchema: enrichInputJsonSchema(catalog.slug, productInput(catalog.index, inputSchema)),
  outputSchema: matrixSchema(outputSchema, 'output'),
}));
export const PRODUCT_INPUT_SCHEMAS: Record<string, Record<string, unknown>> = Object.fromEntries(
  productContracts.map(({ catalog, inputSchema }) => [catalog.slug, inputSchema]),
);

export const MAX_FOB_REVERSE_INPUT_JSON_SCHEMA = enrichInputJsonSchema('max-fob-reverse-calc', {
  ...matrixSchema(MaxFobReverseCalcInputBaseSchema),
  not: { required: ['hts_code', 'duty_rate_pct'] },
});
export const ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA = enrichInputJsonSchema('entity-domain-consistency', matrixSchema(EntityDomainConsistencyInputBaseSchema));
export const OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA = enrichInputJsonSchema('oss-package-health-audit', matrixSchema(OssPackageHealthInputBaseSchema));
export const SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA = enrichInputJsonSchema('shopify-catalog-diff', {
  ...matrixSchema(ShopifyCatalogDiffInputBaseSchema),
  anyOf: [
    { required: ['store_domain'], not: { required: ['current_products'] } },
    { required: ['baseline_products', 'current_products'] },
    { required: ['current_products', 'include_compact_snapshot'], properties: { include_compact_snapshot: { const: true } } },
  ],
});

const MAX_FOB_REVERSE_OUTPUT_SCHEMA = matrixSchema(MaxFobDecisionSchema);
const ENTITY_DOMAIN_CONSISTENCY_OUTPUT_SCHEMA = matrixSchema(EntityDomainDecisionSchema);
const OSS_PACKAGE_HEALTH_OUTPUT_SCHEMA = matrixSchema(OssPackageDecisionSchema);
const SHOPIFY_CATALOG_DIFF_OUTPUT_SCHEMA = matrixSchema(ShopifyDecisionSchema);

export const SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA = enrichInputJsonSchema('saas-pricing-diff', matrixSchema(SaasPricingDiffInputBaseSchema));
export const JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA = enrichInputJsonSchema('job-board-verify', matrixSchema(JobBoardVerifyInputBaseSchema));
export const AD_LANDING_DRIFT_INPUT_JSON_SCHEMA = enrichInputJsonSchema('ad-landing-drift', matrixSchema(AdLandingDriftInputBaseSchema));
export const UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA = enrichInputJsonSchema('unit-price-normalize', matrixSchema(UnitPriceNormalizeInputBaseSchema));
export const CITATION_FRESHNESS_INPUT_JSON_SCHEMA = enrichInputJsonSchema('citation-freshness-check', matrixSchema(CitationFreshnessInputBaseSchema));
export const LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA = enrichInputJsonSchema('local-hours-holiday-check', matrixSchema(LocalHoursHolidayInputBaseSchema));
export const SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA = enrichInputJsonSchema('serp-intent-overlap', matrixSchema(SerpIntentOverlapInputBaseSchema));
export const CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA = enrichInputJsonSchema('cross-platform-topic-echo', matrixSchema(CrossPlatformTopicEchoInputBaseSchema));

const SAAS_PRICING_DIFF_OUTPUT_SCHEMA = matrixSchema(SaasPricingDiffDecisionSchema);
const JOB_BOARD_VERIFY_OUTPUT_SCHEMA = matrixSchema(JobBoardVerifyDecisionSchema);
const AD_LANDING_DRIFT_OUTPUT_SCHEMA = matrixSchema(AdLandingDriftDecisionSchema);
const UNIT_PRICE_NORMALIZE_OUTPUT_SCHEMA = matrixSchema(UnitPriceNormalizeDecisionSchema);
const CITATION_FRESHNESS_OUTPUT_SCHEMA = matrixSchema(CitationFreshnessDecisionSchema);
const LOCAL_HOURS_HOLIDAY_OUTPUT_SCHEMA = matrixSchema(LocalHoursHolidayDecisionSchema);
const SERP_INTENT_OVERLAP_OUTPUT_SCHEMA = matrixSchema(SerpIntentOverlapDecisionSchema);
const CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_SCHEMA = matrixSchema(CrossPlatformTopicEchoDecisionSchema);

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

export const PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-us-fba-ground-v3',
    effective_as_of: '2026-12-19',
    rate_period: 'REGULAR',
    latency_ms: 1
  },
  best_action: {
    has_achievable_savings: true,
    best_channel: 'amazon_fba_us',
    savings_per_unit_usd: 2.16,
    annual_savings_usd: 25920,
    recommended_outer_mm: [445, 340, 201.2],
    trim_mm_by_axis: [0, 0, 6.8],
    factory_outer_mm: [445, 340, 201.2],
    max_packed_mm: [447, 342, 203.2],
    break_even_savings_usd_per_unit: 0,
    first_year_net_usd: 25920,
    break_even_units: 0,
    decision: 'CHECK_FIT',
    summary: 'Confirm interior fit.'
  }
} as const;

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

export const US_JOB_POSTING_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: 'us-pay-transparency-2026.2',
    as_of_date: '2026-12-20',
    latency_ms: 1,
  },
  verdict: 'HIGH_RISK_OMISSION',
  release_gate: {
    decision: 'BLOCK',
    reason_codes: [
      'CHANNEL_PAY_DROPPED', 'CHANNEL_BENEFITS_DROPPED', 'CHANNEL_OTE_MIXED_WITHOUT_BASE',
      'CHANNEL_GENERIC_OR_REDIRECTED_URL', 'CHANNEL_PAY_VALUE_DRIFT',
    ],
  },
  risk_level: 'HIGH',
  jurisdiction_matrix: [
    { code: 'CA', temporal_status: 'ACTIVE', coverage_status: 'COVERED' },
    { code: 'CO', temporal_status: 'ACTIVE', coverage_status: 'COVERED' },
    { code: 'NY', temporal_status: 'ACTIVE', coverage_status: 'COVERED' },
    { code: 'WA', temporal_status: 'ACTIVE', coverage_status: 'COVERED' },
    { code: 'DE', temporal_status: 'UPCOMING', coverage_status: 'UPCOMING_NOT_YET_IN_FORCE' },
  ],
  source_findings: [],
  missing_facts: [],
  action_checklist: ['Resolve flagged paths and recheck every authorized copy.'],
  channel_diffs: [
    {
      channel: 'greenhouse_api',
      status: 'COMPLIANCE_GAP',
      drifts: [
        { code: 'CHANNEL_PAY_DROPPED', severity: 'HIGH', path: '/published_variants/0/pay_min' },
        { code: 'CHANNEL_BENEFITS_DROPPED', severity: 'HIGH', path: '/published_variants/0/has_benefits_summary' },
      ],
      suggested_pay: { pay_min: 180000, pay_max: 225000, currency: 'USD', pay_period: 'annual', pay_basis: 'base_only' },
    },
    {
      channel: 'linkedin',
      status: 'COMPLIANCE_GAP',
      drifts: [
        { code: 'CHANNEL_OTE_MIXED_WITHOUT_BASE', severity: 'HIGH', path: '/published_variants/1/pay_basis' },
        { code: 'CHANNEL_GENERIC_OR_REDIRECTED_URL', severity: 'MEDIUM', path: '/published_variants/1/url' },
        { code: 'CHANNEL_PAY_VALUE_DRIFT', severity: 'HIGH', path: '/published_variants/1/pay_max' },
      ],
    },
  ],
} as const;

export const PROMO_PRICE_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: 'promo-price-compliance-2026.2',
    as_of_date: '2026-12-20',
    latency_ms: 1,
  },
  verdict: 'NON_COMPLIANT',
  release_gate: {
    decision: 'BLOCK',
    reason_codes: ['EU_OMNIBUS_PRIOR_PRICE_MISMATCH', 'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION'],
  },
  risk_level: 'CRITICAL',
  channel_audit: {
    channel_id: 'de_webshop', history_mode: 'complete_changes', history_complete: true,
    required_days: 30, covered_days: 30, first_missing_date: null,
  },
  findings: [
    { code: 'CROSS_CHANNEL_PRICES_ISOLATED', severity: 'INFO' },
    { code: 'EU_OMNIBUS_PRIOR_PRICE_MISMATCH', severity: 'CRITICAL' },
    { code: 'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION', severity: 'CRITICAL' },
  ],
  price_math: {
    currency: 'EUR',
    basis: 'ROLLING_LOW',
    promo_price: 72,
    statutory_prior_lowest_price: 80,
    statutory_prior_lowest_date: '2026-12-02',
    max_legal_discount_pct: 10,
    claimed_discount_pct: 28,
    discount_pct_overstatement: 18,
  },
  compliant_display_payload: {
    can_advertise_price_reduction: false,
    recommended_reference_price: 80,
    recommended_max_discount_pct: 10,
    recommended_max_discount_amount: 8,
    keep_price_patch: { claimed_reference_price: 80, claimed_discount_pct: 10, claimed_discount_amount: 8 },
    keep_discount_patch: { promo_price: 57.6, claimed_reference_price: 80, claimed_discount_pct: 28, claimed_discount_amount: 22.4 },
    recheck_if_price_unchanged: { price: 100, on: '2027-01-09', projected_prior_low: 100 },
  },
} as const;

export const APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: 'app-sdk-privacy-2026.2',
    as_of_date: '2026-12-19',
    latency_ms: 1,
  },
  verdict: 'APPLE_MANIFEST_OR_STORE_BLOCKER',
  release_gate: {
    decision: 'BLOCK',
    reason_codes: ['IOS_REQUIRED_REASON_API_GAP', 'APPLE_APP_PRIVACY_DELTA_DETECTED', 'GOOGLE_PLAY_DATA_SAFETY_DELTA_DETECTED'],
  },
  risk_level: 'CRITICAL',
  dependency_diff: { old_count: 3, new_count: 5 },
  findings: [
    { code: 'IOS_REQUIRED_REASON_API_GAP', severity: 'CRITICAL', field: 'ios_privacy_manifest_text' },
    { code: 'APPLE_APP_PRIVACY_DELTA_DETECTED', severity: 'CRITICAL' },
    { code: 'GOOGLE_PLAY_DATA_SAFETY_DELTA_DETECTED', severity: 'CRITICAL' },
  ],
  apple_manifest_audit: {
    applicable: true,
    mandatory_manifest_sdks: [
      { sdk_name: 'Alamofire', signature_required: false, signature_status: 'NOT_REQUIRED', manifest_status: 'UNCHECKED' },
    ],
    reason_repairs: [
      { owner: 'APP', category: 'NSPrivacyAccessedAPICategoryUserDefaults', eligible_codes: ['CA92.1', '1C8F.1', 'AC6B.1'] },
    ],
    missing_required_reason_apis: [
      'NSPrivacyAccessedAPICategoryUserDefaults',
    ],
    att_tracking_review_sdks: ['AppsFlyerFramework'],
  },
  store_declaration_deltas: {
    apple_app_privacy_to_verify: [
      { data_type: 'Identifiers > Device ID', basis: 'VERIFIED', already_declared: false, action: 'ADD_OR_CONFIRM_IN_APP_STORE_CONNECT' },
    ],
    google_play_data_safety_to_verify: [
      { data_type: 'Device or other IDs', basis: 'VERIFIED', already_declared: false, action: 'ADD_OR_CONFIRM_IN_PLAY_CONSOLE' },
    ],
  },
} as const;

export const MAX_FOB_REVERSE_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-max-fob-reverse-v2',
    tariff_schedule_version: '2026HTSRev24',
    effective_as_of: '2026-12-19',
    status: 'review',
    warnings: [ 'FBA_MODELED' ],
    latency_ms: 3
  },
  verdict: 'FEASIBLE',
  unit_economics: {
    retail_price_usd: 44.99,
    target_net_margin_pct: 22,
    target_net_profit_usd: 9.9,
    platform_referral_fee_usd: 6.75,
    fulfillment_fee_usd: 12.93,
    fulfillment_source: 'fba_2026_dims',
    ads_budget_usd: 6.75,
    returns_allowance_usd: 1.35,
    other_variable_cost_usd: 0,
    max_landed_cost_usd: 7.32,
    break_even_roas: 2.71,
    sellable_units: 1000
  },
  duty_and_clearance_basis: {
    hts_code: '9503.00.00.73',
    effective_total_duty_pct: 12.5,
    duty_source: 'usitc_2026_hts',
    chapter99_applies: true,
    headings: [ '9903.05.31' ],
    mpf_per_unit_at_max_fob_usd: 0.03,
    hmf_per_unit_at_max_fob_usd: 0.01,
    freight_per_unit_usd: 0.95,
    freight_source: 'per_unit',
    freight_usd: 950
  },
  max_fob_result: {
    max_unit_fob_usd: 5.62,
    max_order_fob_usd: 5620,
    landed_multiplier_at_max_fob: 1.3,
    total_landed_cost_at_max_fob_usd: 7314.11,
    landed_budget_usd: 7315.5,
    margin_at_max_pct: 22.0031,
    next_cent_over_budget_usd: 9.87,
    entry_at_max: 'FORMAL_ENTRY'
  },
  packaging_headroom_opportunity: {
    evaluated: true,
    current_fba_tier: 'small_bulky',
    target_fba_tier: 'large_standard',
    fba_fee_savings_usd: 2.16,
    unlocked_extra_fob_usd: 1.91,
    max_fob_after_trim_usd: 7.53,
    summary: 'Confirm fit before resizing.',
    rate_period: 'REGULAR',
    fba_rules_version: '2026-us-fba-ground-v3',
    factory_outer_mm: [ 445, 340, 201.2 ],
    max_packed_mm: [ 447, 342, 203.2 ],
    net_order_savings_usd: 2160
  },
  quote_tier_comparisons: [
    {
      label: 'MOQ 500',
      moq: 500,
      quoted_fob_usd: 7.5,
      max_fob_usd: 5.59,
      landed_order_usd: 4733.02,
      projected_landed_unit_usd: 9.47,
      projected_net_profit_usd: 7.75,
      projected_net_margin_pct: 17.22,
      min_units_to_sell: null,
      gap_vs_max_fob_usd: 1.91,
      required_fob_discount_pct: 25.47,
      verdict: 'REJECT'
    },
    {
      label: 'MOQ 1000',
      moq: 1000,
      quoted_fob_usd: 6.15,
      max_fob_usd: 5.62,
      landed_order_usd: 7911.02,
      projected_landed_unit_usd: 7.91,
      projected_net_profit_usd: 9.3,
      projected_net_margin_pct: 20.6763,
      min_units_to_sell: null,
      gap_vs_max_fob_usd: 0.53,
      required_fob_discount_pct: 8.62,
      verdict: 'NEGOTIATE'
    },
    {
      label: 'MOQ 3000',
      moq: 3000,
      quoted_fob_usd: 5.5,
      max_fob_usd: 5.63,
      landed_order_usd: 21490.29,
      projected_landed_unit_usd: 7.16,
      projected_net_profit_usd: 10.05,
      projected_net_margin_pct: 22.338,
      min_units_to_sell: 2938,
      gap_vs_max_fob_usd: -0.13,
      required_fob_discount_pct: 0,
      verdict: 'PASS'
    }
  ],
  decision: {
    action: 'COUNTER',
    quote_index: 1,
    counter_fob_usd: 5.62,
    budget_left_usd: -595.52,
    max_acos_pct: 13.67,
    max_freight_usd: 354.48,
    trim_can_meet_target: true,
    min_retail_price_usd: 46.32
  },
  disclaimer: 'Modeled USD. Verify duty, freight and demand. AD/CVD excluded.'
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

export const AD_LANDING_DRIFT_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-ad-landing-drift-v2.1',
    latency_ms: 0,
    landing_source: 'html',
    final_url: null,
    http_status: 200,
    as_of_date: '2026-12-20',
    cache_hit: false
  },
  verdict: 'CRITICAL_AD_WASTE_STOP',
  recommended_action: 'PAUSE_AD_IMMEDIATELY',
  decision: {
    action: 'PAUSE_AD_IMMEDIATELY',
    priority_code: 'OUT_OF_STOCK_CONFLICT',
    matched_claims: [],
    missing_evidence: [ 'PROMO_CODE_NOT_VISIBLE_ON_LANDING' ],
    source_conflicts: [],
    offer_match: 'SINGLE'
  },
  extracted_ad_claims: {
    price: 39,
    currency: 'USD',
    price_qualifier: 'exact',
    discount_pct: 40,
    discount_qualifier: 'exact',
    promo_code: 'FLASH40',
    free_shipping_claimed: true,
    free_shipping_threshold: null,
    promo_end_date: '2026-12-14',
    in_stock_claimed: true
  },
  observed_landing: {
    price: 64,
    currency: 'USD',
    price_qualifier: 'exact',
    availability: 'out_of_stock',
    displayed_discount_pct: 20,
    discount_qualifier: 'exact',
    visible_promo_codes: [],
    free_shipping_threshold: 75,
    promo_end_date: null,
    fine_print_conditions: [ 'RECURRING_OR_ANNUAL_BILLING_REQUIRED', 'FREE_SHIPPING_MIN_ORDER_75' ]
  },
  summary: {
    conflict_count: 6,
    critical_count: 3,
    high_count: 2,
    price_gap_usd: 25,
    price_gap: 25,
    price_gap_currency: 'USD'
  },
  conflicts: [
    {
      code: 'OUT_OF_STOCK_CONFLICT',
      severity: 'CRITICAL',
      ad_claim: 'Ready to ship',
      landing_observed: 'out_of_stock',
      summary: 'Pause this SKU or direct clicks to an available offer.'
    },
    {
      code: 'PROMO_DATE_EXPIRED',
      severity: 'CRITICAL',
      ad_claim: '2026-12-14',
      landing_observed: 'As of 2026-12-20',
      summary: 'Remove the expired promotion before resuming traffic.'
    },
    {
      code: 'PRICE_HIGHER_ON_LANDING',
      severity: 'CRITICAL',
      ad_claim: 'USD 39',
      landing_observed: 'USD 64',
      summary: 'Honor the advertised price or revise the offer (+64.1%).'
    },
    {
      code: 'DISCOUNT_MISMATCH',
      severity: 'HIGH',
      ad_claim: '40%',
      landing_observed: '20%',
      summary: 'Lower the advertised discount or correct the on-page offer.'
    },
    {
      code: 'FREE_SHIPPING_THRESHOLD_OMITTED_IN_AD',
      severity: 'HIGH',
      ad_claim: 'Free shipping',
      landing_observed: 'USD 75',
      summary: 'State the minimum order in the ad.'
    },
    {
      code: 'UNDISCLOSED_SUBSCRIPTION_OR_ANNUAL_TERM',
      severity: 'MEDIUM',
      ad_claim: 'No term stated',
      landing_observed: 'Recurring or annual billing',
      summary: 'State the billing commitment.'
    }
  ]
} as const;

export const UNIT_PRICE_NORMALIZE_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-unit-price-normalize-v2.1',
    latency_ms: 0,
    target_currency: 'USD',
    normalized_unit: '100g',
    fx_source: 'single_currency',
    fx_date: null,
    cache_hit: false
  },
  verdict: 'RANK_REVERSAL_DETECTED',
  decision: {
    selected_id: 'sku-small-bag',
    runner_up_id: 'sku-twin-pack',
    savings_vs_runner_up_pct: 30.69,
    requested_quantity: 300,
    quantity_unit: 'g',
    comparable_sticker_id: 'sku-small-bag',
    action: 'BUY_WHOLE_PACKS',
    packs: 1,
    total_target: 16.98,
    excess_quantity: 40.1942775,
    savings_vs_runner_up_target: 7.52,
    unit_winner_differs: true
  },
  summary: {
    total_items: 3,
    comparable_items: 3,
    incomparable_items: 0,
    best_value_id: 'sku-twin-pack',
    best_value_title: 'Arabica Whole Bean Coffee 2 x 500g Twin Pack',
    best_landed_unit_price: 2.45,
    cheapest_sticker_id: 'sku-small-bag',
    rank_reversal_vs_sticker: true,
    max_unit_savings_pct: 50.91
  },
  ranked_items: [
    {
      id: 'sku-twin-pack',
      title: 'Arabica Whole Bean Coffee 2 x 500g Twin Pack',
      merchant: 'RoastDirect',
      sticker_rank: 2,
      landed_unit_rank: 1,
      comparable: true,
      dimension: 'mass',
      detected_pack_count: 2,
      total_base_quantity: 1000,
      target_unit: '100g',
      sticker_price_target: 24.5,
      landed_total_target: 24.5,
      shelf_unit_price_target: 2.45,
      landed_unit_price_target: 2.45,
      premium_vs_best_pct: 0,
      notes: [ 'BEST_UNIT_VALUE_DESPITE_HIGHER_STICKER' ],
      order: { packs: 1, total_target: 24.5, excess_quantity: 700, shipping_basis: 'per_order' }
    },
    {
      id: 'sku-bulk-2lb',
      title: 'Arabica Whole Bean Coffee 2 lb Value Bag',
      merchant: 'WarehouseClub',
      sticker_rank: 3,
      landed_unit_rank: 2,
      comparable: true,
      dimension: 'mass',
      detected_pack_count: 1,
      total_base_quantity: 907.18474,
      target_unit: '100g',
      sticker_price_target: 27.99,
      landed_total_target: 27.99,
      shelf_unit_price_target: 3.0853693592774,
      landed_unit_price_target: 3.0853693592774,
      premium_vs_best_pct: 25.93,
      notes: [],
      order: { packs: 1, total_target: 27.99, excess_quantity: 607.18474, shipping_basis: 'per_order' }
    },
    {
      id: 'sku-small-bag',
      title: 'Arabica Whole Bean Coffee 12 oz Bag',
      merchant: 'QuickMart',
      sticker_rank: 1,
      landed_unit_rank: 3,
      comparable: true,
      dimension: 'mass',
      detected_pack_count: 1,
      total_base_quantity: 340.1942775,
      target_unit: '100g',
      sticker_price_target: 11.99,
      landed_total_target: 16.98,
      shelf_unit_price_target: 3.5244566981289,
      landed_unit_price_target: 4.9912656158656,
      premium_vs_best_pct: 103.73,
      notes: [ 'INCLUDES_SHIPPING_4.99' ],
      order: { packs: 1, total_target: 16.98, excess_quantity: 40.1942775, shipping_basis: 'per_order' }
    }
  ]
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
      flags: []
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

export const SERP_INTENT_OVERLAP_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-serp-intent-overlap-v1.2',
    latency_ms: 0,
    merge_threshold: 0.35,
    split_threshold: 0.1,
    min_urls_per_query: 5,
    valid_urls_by_query: [ 6, 6, 6 ],
    tracking_params_stripped_count: 2
  },
  verdict: 'MERGE_OPPORTUNITIES_FOUND',
  decision: {
    action: 'CONSOLIDATE',
    held_keywords: [],
    cross_cluster_merge_pairs: 0,
    unstable_pairs: 0,
    comparison_used: false,
    comparison_source: 'NONE'
  },
  summary: {
    total_keywords: 3,
    total_pairs_compared: 3,
    recommended_page_clusters: 2,
    merge_pairs_count: 1,
    review_pairs_count: 0,
    split_pairs_count: 2,
    abstained_pairs_count: 0
  },
  clusters: [
    {
      cluster_id: 'cluster-1',
      recommended_primary_keyword: 'amazon fba box size limits 2026',
      keywords: [ 'amazon fba box size limits 2026' ],
      avg_internal_jaccard: 1,
      min_internal_jaccard: 1,
      page_strategy: 'DEDICATED_STANDALONE_PAGE'
    },
    {
      cluster_id: 'cluster-2',
      recommended_primary_keyword: 'china to us tariff calculator',
      keywords: [ 'china to us tariff calculator', 'import duty calculator china to usa' ],
      avg_internal_jaccard: 0.5,
      min_internal_jaccard: 0.5,
      page_strategy: 'SINGLE_CANONICAL_PAGE'
    }
  ],
  pairwise_matrix: [
    {
      keyword_a: 'china to us tariff calculator',
      keyword_b: 'import duty calculator china to usa',
      valid_urls_a: 6,
      valid_urls_b: 6,
      shared_exact_urls_count: 4,
      exact_url_jaccard: 0.5,
      host_jaccard: 0.5,
      top3_shared: 3,
      recommendation: 'MERGE_INTO_ONE_PAGE',
      reason: 'URL_OVERLAP',
      shared_urls_sample: [
        'https://hts.usitc.gov/search',
        'https://api.unitcostlab.com/tools/cn-us-landed-cost',
        'https://trade.gov/tariff-tools'
      ]
    },
    {
      keyword_a: 'china to us tariff calculator',
      keyword_b: 'amazon fba box size limits 2026',
      valid_urls_a: 6,
      valid_urls_b: 6,
      shared_exact_urls_count: 0,
      exact_url_jaccard: 0,
      host_jaccard: 0.0909,
      top3_shared: 0,
      recommendation: 'SPLIT_SEPARATE_PAGES',
      reason: 'URL_OVERLAP',
      shared_urls_sample: []
    },
    {
      keyword_a: 'import duty calculator china to usa',
      keyword_b: 'amazon fba box size limits 2026',
      valid_urls_a: 6,
      valid_urls_b: 6,
      shared_exact_urls_count: 0,
      exact_url_jaccard: 0,
      host_jaccard: 0.0909,
      top3_shared: 0,
      recommendation: 'SPLIT_SEPARATE_PAGES',
      reason: 'URL_OVERLAP',
      shared_urls_sample: []
    }
  ]
} as const;

export const CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_EXAMPLE = {
  meta: {
    rules_version: '2026-12-cross-platform-topic-echo-v1.2',
    latency_ms: 0,
    live_reddit_used: false,
    cache_hit: false
  },
  verdict: 'CROSS_PLATFORM_SIGNALS_FOUND',
  decision: {
    action: 'VERIFY_REPETITION',
    topic_id: 'wobble-stability',
    evidence_item_indexes: [ 0, 2, 3 ],
    supporting_platforms: [ 'reddit', 'tiktok', 'youtube' ],
    repeated_platforms: 0,
    required_platforms: 2,
    required_items_per_platform: 1,
    sample_check: {
      require_known_authors: false,
      required_distinct_days: 0,
      repeated_platforms_with_known_authors: 0,
      minimum_additional_items: 2
    }
  },
  summary: {
    raw_items_count: 7,
    deduped_items_count: 6,
    duplicates_removed: 1,
    anchor_filtered_out: 0,
    syndicated_groups_excluded: 0,
    outside_window: 0,
    undated_excluded: 0,
    distinct_platforms: [ 'reddit', 'tiktok', 'youtube' ],
    confirmed_cross_platform_topics: 2,
    single_platform_topics: 1
  },
  topics: [
    {
      topic_id: 'wobble-stability',
      label: 'High-height wobble & stability complaints',
      classification: 'CROSS_PLATFORM_CONFIRMED',
      platform_count: 3,
      platforms: [ 'reddit', 'tiktok', 'youtube' ],
      qualifying_platforms: 3,
      repeated_platforms: 0,
      matched_items_count: 3,
      per_platform_counts: { reddit: 1, youtube: 1, tiktok: 1 },
      weighted_echo_score: 108.11,
      matched_aliases: [ 'wobble', 'stability', 'shaky' ],
      sample_indexes: [ 0, 2, 3 ],
      sample_titles: [
        'Why does every 2-leg standing desk wobble at 45 inches?',
        '4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements',
        'Fixing shaky standing desk monitor wobble in 60 seconds'
      ],
      distinct_known_authors: 0,
      unknown_author_items: 3,
      shared_author_items_excluded: 0
    },
    {
      topic_id: 'cable-management',
      label: 'Under-desk cable management pain',
      classification: 'CROSS_PLATFORM_CONFIRMED',
      platform_count: 2,
      platforms: [ 'reddit', 'youtube' ],
      qualifying_platforms: 2,
      repeated_platforms: 0,
      matched_items_count: 2,
      per_platform_counts: { reddit: 1, youtube: 1 },
      weighted_echo_score: 72.06,
      matched_aliases: [ 'cable tray', 'wire clutter', 'cable management' ],
      sample_indexes: [ 4, 5 ],
      sample_titles: [
        'Best under-desk cable tray for standing desk wire clutter',
        'Clean Standing Desk Cable Management Guide (2026)'
      ],
      distinct_known_authors: 0,
      unknown_author_items: 2,
      shared_author_items_excluded: 0
    },
    {
      topic_id: 'rgb-led-strip',
      label: 'RGB desk lighting aesthetic',
      classification: 'SINGLE_PLATFORM_ECHO',
      platform_count: 1,
      platforms: [ 'tiktok' ],
      qualifying_platforms: 1,
      repeated_platforms: 0,
      matched_items_count: 1,
      per_platform_counts: { tiktok: 1 },
      weighted_echo_score: 36.05,
      matched_aliases: [ 'rgb strip' ],
      sample_indexes: [ 6 ],
      sample_titles: [ 'Cozy RGB strip desk setup glow-up' ],
      distinct_known_authors: 0,
      unknown_author_items: 1,
      shared_author_items_excluded: 0
    }
  ]
} as const;

const apiVersion = '1.6.0';
const studioDescription = `UnitCostLab offers ${20 + productContracts.length} synchronous REST and MCP (/mcp) APIs. `
  + 'Each operation lists its input and price. One credit is $0.01. Only successful HTTP 200 results are billed. '
  + 'Use snapshots or supported public sources to check trade costs, compliance, software, pricing, reviews, '
  + 'research integrity, supply chains, product safety, music catalogs and outdoor event conditions.';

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
  const spec: Record<string, unknown> = {
    openapi: '3.1.0',
    info: {
      title: 'UnitCostLab Meta-API Studio',
      version: apiVersion,
      description: studioDescription,
      contact: {
        name: 'UnitCostLab Support',
        url: `${config.publicBaseUrl}/docs`,
        email: 'support@unitcostlab.com',
      },
      'x-guidance': 'UnitCostLab exposes 38 deterministic JSON Meta-APIs via POST /v1/<slug> and isolated Remote MCP endpoints via POST /mcp/<slug>. Pay autonomously per call with Base USDC (eip155:8453) via x402 PAYMENT-SIGNATURE, or supply a prepaid Stripe API key via Authorization: Bearer ama_live_.... Zero charge on 400/401/402/409/429/503 errors.',
    },
    servers: [{ url: config.publicBaseUrl }],
    paths: {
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
      [PACKAGING_CLIFF_SEO_METADATA.routePath]: {
        post: {
          operationId: PACKAGING_CLIFF_SEO_METADATA.mcpName,
          summary: PACKAGING_CLIFF_SEO_METADATA.title,
          description: compiledDesc(PACKAGING_CLIFF_SEO_METADATA.mcpName, PACKAGING_CLIFF_SEO_METADATA.description),
          tags: [...PACKAGING_CLIFF_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
                example: PACKAGING_CLIFF_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: '2026 US FBA and UPS/FedEx list rates or matched quotes, tolerances and net savings (12 credits / $0.12).',
              content: { 'application/json': { example: PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '409': { description: 'This account already paid for this tool and Idempotency-Key. No further debit.' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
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
      [US_JOB_POSTING_SEO_METADATA.routePath]: {
        post: {
          operationId: US_JOB_POSTING_SEO_METADATA.mcpName,
          summary: US_JOB_POSTING_SEO_METADATA.title,
          description: compiledDesc(US_JOB_POSTING_SEO_METADATA.mcpName, US_JOB_POSTING_SEO_METADATA.description),
          tags: [...US_JOB_POSTING_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: US_JOB_POSTING_INPUT_JSON_SCHEMA,
                example: US_JOB_POSTING_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              headers: releaseResponseHeaders,
              description: 'US multi-state pay transparency temporal assessment, cross-channel ATS/job-board drift diff, and missing-facts checklist (12 credits / $0.12).',
              content: { 'application/json': { schema: US_JOB_POSTING_OUTPUT_SCHEMA, example: US_JOB_POSTING_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '409': { description: 'This prepaid check was already charged. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [PROMO_PRICE_SEO_METADATA.routePath]: {
        post: {
          operationId: PROMO_PRICE_SEO_METADATA.mcpName,
          summary: PROMO_PRICE_SEO_METADATA.title,
          description: compiledDesc(PROMO_PRICE_SEO_METADATA.mcpName, PROMO_PRICE_SEO_METADATA.description),
          tags: [...PROMO_PRICE_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: PROMO_PRICE_INPUT_JSON_SCHEMA,
                example: PROMO_PRICE_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              headers: releaseResponseHeaders,
              description: 'EU Omnibus Art. 6a / CJEU C-330/23 Aldi Süd prior price, claim correction and evidence coverage or UK/US reference-price review (12 credits / $0.12).',
              content: { 'application/json': { schema: PROMO_PRICE_OUTPUT_SCHEMA, example: PROMO_PRICE_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '409': { description: 'This prepaid check was already charged. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath]: {
        post: {
          operationId: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
          summary: APP_SDK_PRIVACY_DIFF_SEO_METADATA.title,
          description: compiledDesc(APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName, APP_SDK_PRIVACY_DIFF_SEO_METADATA.description),
          tags: [...APP_SDK_PRIVACY_DIFF_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
                example: APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              headers: releaseResponseHeaders,
              description: 'Cross-platform mobile SDK dependency diff, Apple mandatory PrivacyInfo.xcprivacy / Required Reason API audit & Apple vs. Google Play declaration deltas (12 credits / $0.12).',
              content: { 'application/json': { schema: APP_SDK_PRIVACY_DIFF_OUTPUT_SCHEMA, example: APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '409': { description: 'This prepaid check was already charged. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [MAX_FOB_REVERSE_SEO_METADATA.routePath]: {
        post: {
          operationId: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
          summary: MAX_FOB_REVERSE_SEO_METADATA.title,
          description: compiledDesc(MAX_FOB_REVERSE_SEO_METADATA.mcpName, MAX_FOB_REVERSE_SEO_METADATA.description),
          tags: [...MAX_FOB_REVERSE_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: MAX_FOB_REVERSE_INPUT_JSON_SCHEMA,
                example: MAX_FOB_REVERSE_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Reverse target-margin max unit FOB USD, 2026 USITC/CBP tariff stack, FBA trim headroom & MOQ counter-offer comparison (3 credits / $0.03).',
              content: { 'application/json': { schema: MAX_FOB_REVERSE_OUTPUT_SCHEMA, example: MAX_FOB_REVERSE_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unknown HTS code (zero charge).' },
            '503': { description: 'Tariff evidence incomplete or inconsistent (zero charge).' },
            '402': { description: 'Payment required (3 credits / $0.03).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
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
      [AD_LANDING_DRIFT_SEO_METADATA.routePath]: {
        post: {
          operationId: AD_LANDING_DRIFT_SEO_METADATA.mcpName,
          summary: AD_LANDING_DRIFT_SEO_METADATA.title,
          description: compiledDesc(AD_LANDING_DRIFT_SEO_METADATA.mcpName, AD_LANDING_DRIFT_SEO_METADATA.description),
          tags: [...AD_LANDING_DRIFT_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: AD_LANDING_DRIFT_INPUT_JSON_SCHEMA,
                example: AD_LANDING_DRIFT_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Ad copy promise vs. landing page price, stock, discount, promo code & fine-print conflict audit (6 credits / $0.06).',
              content: { 'application/json': { schema: AD_LANDING_DRIFT_OUTPUT_SCHEMA, example: AD_LANDING_DRIFT_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsafe landing_url (zero charge).' },
            '402': { description: 'Payment required (6 credits / $0.06).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Live landing_url server error or network outage (zero charge).' },
          },
        },
      },
      [UNIT_PRICE_NORMALIZE_SEO_METADATA.routePath]: {
        post: {
          operationId: UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName,
          summary: UNIT_PRICE_NORMALIZE_SEO_METADATA.title,
          description: compiledDesc(UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName, UNIT_PRICE_NORMALIZE_SEO_METADATA.description),
          tags: [...UNIT_PRICE_NORMALIZE_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA,
                example: UNIT_PRICE_NORMALIZE_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Landed unit prices and optional whole-pack order comparison across 2–30 offers (3 credits / $0.03).',
              content: { 'application/json': { schema: UNIT_PRICE_NORMALIZE_OUTPUT_SCHEMA, example: UNIT_PRICE_NORMALIZE_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or missing FX rate (zero charge).' },
            '402': { description: 'Payment required (3 credits / $0.03).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Requested live ECB FX lookup unavailable (zero charge).' },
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
      [SERP_INTENT_OVERLAP_SEO_METADATA.routePath]: {
        post: {
          operationId: SERP_INTENT_OVERLAP_SEO_METADATA.mcpName,
          summary: SERP_INTENT_OVERLAP_SEO_METADATA.title,
          description: compiledDesc(SERP_INTENT_OVERLAP_SEO_METADATA.mcpName, SERP_INTENT_OVERLAP_SEO_METADATA.description),
          tags: [...SERP_INTENT_OVERLAP_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA,
                example: SERP_INTENT_OVERLAP_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Ranked URL overlap, consistent page clusters and held queries (4 credits / $0.04).',
              content: { 'application/json': { schema: SERP_INTENT_OVERLAP_OUTPUT_SCHEMA, example: SERP_INTENT_OVERLAP_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (4 credits / $0.04).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Requested secondary web sample unavailable or not configured (zero charge).' },
          },
        },
      },
      [CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.routePath]: {
        post: {
          operationId: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName,
          summary: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.title,
          description: compiledDesc(CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName, CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.description),
          tags: [...CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.tags],
          parameters: releaseRequestHeaders,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA,
                example: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.inputExample,
              },
            },
          },
          responses: {
            '200': {
              description: 'Independent cross-platform topic signals and repetition thresholds (4 credits / $0.04).',
              content: { 'application/json': { schema: CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_SCHEMA, example: CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (4 credits / $0.04).' },
            '409': { description: 'Duplicate prepaid request. No additional debit.' },
            '413': { description: 'Payload too large (zero charge).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Requested social search unavailable, incomplete or not configured (zero charge).' },
          },
        },
      },
      ...Object.fromEntries(productContracts.map(p => [p.catalog.routePath, productPath(p)])),
      '/v1/account/balance': {
        get: {
          operationId: 'checkAccountBalance',
          summary: 'Check remaining prepaid API credits (always free)',
          security: [],
          responses: {
            '200': { description: 'Prepaid account balance summary.' },
            '401': { description: 'Missing or invalid ama_live_ API key.' },
          },
        },
      },
      '/health': {
        get: {
          operationId: 'healthCheck',
          summary: 'Service readiness, HTSUS schedule, DHS/OFAC, trade controls and CPSC recall index dates',
          responses: {
            '200': { description: 'Healthy' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerCreditKey: {
          type: 'http',
          scheme: 'bearer',
          description: 'Prepaid Stripe Credit API key (ama_live_...)',
        },
      },
    },
  };
  const pathsObj = spec.paths as Record<string, { post?: Record<string, unknown> }>;
  for (const tool of getStudioToolCatalog(config)) {
    const postOp = pathsObj[tool.routePath]?.post;
    if (!postOp) continue;
    postOp['x-payment-info'] = {
      price: {
        mode: 'fixed',
        currency: 'USD',
        amount: tool.priceUsd.toFixed(6),
      },
      protocols: [{ x402: {} }],
    };
  }
  return spec;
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
    security: [{ bearerCreditKey: [] }],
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
    health_url: `${config.publicBaseUrl}/health`,
    auth: {
      type: 'bearer_or_x402',
      header: 'Authorization',
      x402_network: config.x402.network,
    },
    endpoints: [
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
        id: PACKAGING_CLIFF_SEO_METADATA.mcpName,
        title: PACKAGING_CLIFF_SEO_METADATA.title,
        description: compiledDesc(PACKAGING_CLIFF_SEO_METADATA.mcpName, PACKAGING_CLIFF_SEO_METADATA.description),
        method: 'POST',
        path: PACKAGING_CLIFF_SEO_METADATA.routePath,
        price_usd: PACKAGING_CLIFF_SEO_METADATA.priceUsd,
        credits_per_call: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 3072,
        target_p95_ms: { deterministic: 50 },
        tags: [...PACKAGING_CLIFF_SEO_METADATA.tags],
        input_schema: PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
        sample_input: PACKAGING_CLIFF_SEO_METADATA.inputExample,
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
        id: US_JOB_POSTING_SEO_METADATA.mcpName,
        title: US_JOB_POSTING_SEO_METADATA.title,
        description: compiledDesc(US_JOB_POSTING_SEO_METADATA.mcpName, US_JOB_POSTING_SEO_METADATA.description),
        method: 'POST',
        path: US_JOB_POSTING_SEO_METADATA.routePath,
        price_usd: US_JOB_POSTING_SEO_METADATA.priceUsd,
        credits_per_call: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 8192,
        target_p95_ms: { deterministic: 25 },
        tags: [...US_JOB_POSTING_SEO_METADATA.tags],
        input_schema: US_JOB_POSTING_INPUT_JSON_SCHEMA,
        output_schema: US_JOB_POSTING_OUTPUT_SCHEMA,
        sample_input: US_JOB_POSTING_SEO_METADATA.inputExample,
      },
      {
        id: PROMO_PRICE_SEO_METADATA.mcpName,
        title: PROMO_PRICE_SEO_METADATA.title,
        description: compiledDesc(PROMO_PRICE_SEO_METADATA.mcpName, PROMO_PRICE_SEO_METADATA.description),
        method: 'POST',
        path: PROMO_PRICE_SEO_METADATA.routePath,
        price_usd: PROMO_PRICE_SEO_METADATA.priceUsd,
        credits_per_call: PROMO_PRICE_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 4096,
        target_p95_ms: { deterministic: 25 },
        tags: [...PROMO_PRICE_SEO_METADATA.tags],
        input_schema: PROMO_PRICE_INPUT_JSON_SCHEMA,
        output_schema: PROMO_PRICE_OUTPUT_SCHEMA,
        sample_input: PROMO_PRICE_SEO_METADATA.inputExample,
      },
      {
        id: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
        title: APP_SDK_PRIVACY_DIFF_SEO_METADATA.title,
        description: compiledDesc(APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName, APP_SDK_PRIVACY_DIFF_SEO_METADATA.description),
        method: 'POST',
        path: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
        price_usd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
        credits_per_call: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 8192,
        target_p95_ms: { deterministic: 25 },
        tags: [...APP_SDK_PRIVACY_DIFF_SEO_METADATA.tags],
        input_schema: APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
        output_schema: APP_SDK_PRIVACY_DIFF_OUTPUT_SCHEMA,
        sample_input: APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample,
      },
      {
        id: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
        title: MAX_FOB_REVERSE_SEO_METADATA.title,
        description: compiledDesc(MAX_FOB_REVERSE_SEO_METADATA.mcpName, MAX_FOB_REVERSE_SEO_METADATA.description),
        method: 'POST',
        path: MAX_FOB_REVERSE_SEO_METADATA.routePath,
        price_usd: MAX_FOB_REVERSE_SEO_METADATA.priceUsd,
        credits_per_call: MAX_FOB_REVERSE_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 4096,
        target_p95_ms: { deterministic: 15 },
        tags: [...MAX_FOB_REVERSE_SEO_METADATA.tags],
        input_schema: MAX_FOB_REVERSE_INPUT_JSON_SCHEMA,
        output_schema: MAX_FOB_REVERSE_OUTPUT_SCHEMA,
        sample_input: MAX_FOB_REVERSE_SEO_METADATA.inputExample,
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
        id: AD_LANDING_DRIFT_SEO_METADATA.mcpName,
        title: AD_LANDING_DRIFT_SEO_METADATA.title,
        description: compiledDesc(AD_LANDING_DRIFT_SEO_METADATA.mcpName, AD_LANDING_DRIFT_SEO_METADATA.description),
        method: 'POST',
        path: AD_LANDING_DRIFT_SEO_METADATA.routePath,
        price_usd: AD_LANDING_DRIFT_SEO_METADATA.priceUsd,
        credits_per_call: AD_LANDING_DRIFT_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { offline_snapshot: 25, live_landing_fetch: 4000 },
        tags: [...AD_LANDING_DRIFT_SEO_METADATA.tags],
        input_schema: AD_LANDING_DRIFT_INPUT_JSON_SCHEMA,
        output_schema: AD_LANDING_DRIFT_OUTPUT_SCHEMA,
        sample_input: AD_LANDING_DRIFT_SEO_METADATA.inputExample,
      },
      {
        id: UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName,
        title: UNIT_PRICE_NORMALIZE_SEO_METADATA.title,
        description: compiledDesc(UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName, UNIT_PRICE_NORMALIZE_SEO_METADATA.description),
        method: 'POST',
        path: UNIT_PRICE_NORMALIZE_SEO_METADATA.routePath,
        price_usd: UNIT_PRICE_NORMALIZE_SEO_METADATA.priceUsd,
        credits_per_call: UNIT_PRICE_NORMALIZE_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { deterministic: 15, live_ecb_fx: 2000 },
        tags: [...UNIT_PRICE_NORMALIZE_SEO_METADATA.tags],
        input_schema: UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA,
        output_schema: UNIT_PRICE_NORMALIZE_OUTPUT_SCHEMA,
        sample_input: UNIT_PRICE_NORMALIZE_SEO_METADATA.inputExample,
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
      {
        id: SERP_INTENT_OVERLAP_SEO_METADATA.mcpName,
        title: SERP_INTENT_OVERLAP_SEO_METADATA.title,
        description: compiledDesc(SERP_INTENT_OVERLAP_SEO_METADATA.mcpName, SERP_INTENT_OVERLAP_SEO_METADATA.description),
        method: 'POST',
        path: SERP_INTENT_OVERLAP_SEO_METADATA.routePath,
        price_usd: SERP_INTENT_OVERLAP_SEO_METADATA.priceUsd,
        credits_per_call: SERP_INTENT_OVERLAP_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { deterministic: 15 },
        tags: [...SERP_INTENT_OVERLAP_SEO_METADATA.tags],
        input_schema: SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA,
        output_schema: SERP_INTENT_OVERLAP_OUTPUT_SCHEMA,
        sample_input: SERP_INTENT_OVERLAP_SEO_METADATA.inputExample,
      },
      {
        id: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName,
        title: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.title,
        description: compiledDesc(CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName, CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.description),
        method: 'POST',
        path: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.routePath,
        price_usd: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.priceUsd,
        credits_per_call: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 12288,
        target_p95_ms: { offline_items: 20, live_reddit_search: 3000 },
        tags: [...CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.tags],
        input_schema: CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA,
        output_schema: CROSS_PLATFORM_TOPIC_ECHO_OUTPUT_SCHEMA,
        sample_input: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.inputExample,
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
