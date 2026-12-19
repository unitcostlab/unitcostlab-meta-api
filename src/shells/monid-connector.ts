import {
  EntityDomainDecisionSchema, MaxFobDecisionSchema, OssPackageDecisionSchema, ShopifyDecisionSchema,
} from '../core/decision-schemas.js';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ZodTypeAny } from 'zod';
import type { AppConfig } from '../config.js';
import { ReleaseDecisionSchema } from '../core/release-gate.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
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
  CnUsLandedCostInputBaseSchema,
  type CnUsLandedCostOutput,
  TARGET_AUDIENCES,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA, EntityDomainConsistencyInputBaseSchema } from '../tools/entity-domain-consistency/schema.js';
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
  PromoPriceComplianceInputBaseSchema,
} from '../tools/promo-price-compliance/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA, ShopifyCatalogDiffInputBaseSchema } from '../tools/shopify-catalog-diff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  COMPLIANCE_MATERIAL_FLAGS,
  FULL_PGA_FIELDS,
  UsComplianceGuardInputSchema,
  SALES_CHANNELS,
} from '../tools/us-compliance-guard/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  UsJobPostingComplianceInputBaseSchema,
} from '../tools/us-job-posting-compliance/schema.js';

// One request definition for REST, WebMCP, x402 discovery and the Monid manifest.
// Cross-field checks still run before the payment gate.
const { $schema: _dialect, ...request } = zodToJsonSchema(CnUsLandedCostInputBaseSchema, {
  $refStrategy: 'none',
  target: 'jsonSchema7',
});
if (!('properties' in request)) throw new Error('Expected landed cost object schema');
export const CN_US_LANDED_COST_INPUT_JSON_SCHEMA = {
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
};

// Derive the multi-party and quote fields from the same schemas MCP validates.
function evidenceFields(schema: ZodTypeAny) {
  const json = zodToJsonSchema(schema, { $refStrategy: 'none', target: 'jsonSchema7' });
  if (!('properties' in json)) throw new Error('Expected evidence object schema');
  return json.properties;
}

export const PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA = {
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
      properties: {
        length: { type: 'number', exclusiveMinimum: 0, maximum: 3000 },
        width: { type: 'number', exclusiveMinimum: 0, maximum: 3000 },
        height: { type: 'number', exclusiveMinimum: 0, maximum: 3000 },
      },
      required: ['length', 'width', 'height'],
    },
    include_fba_fuel_surcharge: { type: 'boolean', default: true },
  },
} as const;

export const US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA = {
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
    ...evidenceFields(UsComplianceGuardInputSchema.pick({ lot_code: true, material_change: true, change_evidence: true })),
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
} as const;

export const CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA = {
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
} as const;

export const CERT_LAB_VERIFY_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  dependentRequired: {
    cpsc_scopes: ['cpsc_lab_id'],
    product_model: ['fda_510k_number'],
    fda_product_code: ['fda_510k_number'],
    fda_udi_di: ['fda_510k_number'],
    fda_lot: ['fda_udi_di'],
  },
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
    ...evidenceFields(CertLabVerifyInputBaseSchema.pick({ product_model: true, fda_udi_di: true, fda_lot: true, include_udi_lookup: true })),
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
} as const;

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

export const US_JOB_POSTING_INPUT_JSON_SCHEMA = complianceSchema(UsJobPostingComplianceInputBaseSchema);
export const PROMO_PRICE_INPUT_JSON_SCHEMA = complianceSchema(PromoPriceComplianceInputBaseSchema);
export const APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA = {
  ...complianceSchema(AppSdkPrivacyDiffInputBaseSchema),
  anyOf: [{ required: ['new_sdks'] }, { required: ['new_lockfile_text'] }],
  not: { required: ['ios_privacy_manifest', 'ios_privacy_manifest_text'] },
};

const RELEASE_DECISION_SCHEMA = complianceSchema(ReleaseDecisionSchema);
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
function matrixSchema(schema: ZodTypeAny) {
  const { $schema, ...json } = zodToJsonSchema(schema, {
    $refStrategy: 'none', target: 'jsonSchema7', pipeStrategy: 'input',
  });
  return json;
}
export const MAX_FOB_REVERSE_INPUT_JSON_SCHEMA = {
  ...matrixSchema(MaxFobReverseCalcInputBaseSchema),
  not: { required: ['hts_code', 'duty_rate_pct'] },
};
export const ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA = matrixSchema(EntityDomainConsistencyInputBaseSchema);
export const OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA = matrixSchema(OssPackageHealthInputBaseSchema);
export const SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA = {
  ...matrixSchema(ShopifyCatalogDiffInputBaseSchema),
  anyOf: [
    { required: ['store_domain'], not: { required: ['current_products'] } },
    { required: ['baseline_products', 'current_products'] },
    { required: ['current_products', 'include_compact_snapshot'], properties: { include_compact_snapshot: { const: true } } },
  ],
};

const MAX_FOB_REVERSE_OUTPUT_SCHEMA = matrixSchema(MaxFobDecisionSchema);
const ENTITY_DOMAIN_CONSISTENCY_OUTPUT_SCHEMA = matrixSchema(EntityDomainDecisionSchema);
const OSS_PACKAGE_HEALTH_OUTPUT_SCHEMA = matrixSchema(OssPackageDecisionSchema);
const SHOPIFY_CATALOG_DIFF_OUTPUT_SCHEMA = matrixSchema(ShopifyDecisionSchema);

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
    rules_version: '2026-us-fba-ups-fedex-v2',
    effective_as_of: '2026-12-20',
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
    summary: 'Supply interior limits before ordering.'
  }
} as const;

export const US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.1',
    rules_version: '2026-us-compliance-efiling-v2',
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
    rules_version: '2026-cn-supplier-audit-v2',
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
    rules_version: '2026-us-cert-lab-verify-v2',
    data_as_of: '2026-12-20',
    live_fda_cache_hit: false,
    latency_ms: 1
  },
  risk_level: 'CRITICAL',
  verdict: 'CRITICAL_FRAUD_OR_RESTRICTED_ENTITY',
  ul_verification: {
    checked: true,
    status: 'SCOPE_MISMATCH_DETECTED',
    file_number_valid_format: null,
    scope_mismatch_code: 'UL_POWER_BANK_CELL_VS_END_PRODUCT',
    required_end_product_standards: [
      'UL 2056'
    ],
    summary: 'Request finished-product evidence.'
  },
  fcc_verification: {
    checked: true,
    status: 'SDOC_VS_FCC_ID_SCOPE_VIOLATION',
    fcc_id_valid_format: null,
    grantee_code: null,
    covered_list_hit: false,
    china_lab_scrutiny_triggered: true,
    summary: 'Confirm grant and model in EAS.'
  },
  actionable_checklist: [
    'Confirm file, holder and model in UL Product iQ.',
    'Confirm FCC lab recognition and ownership.',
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
  channel_diffs: [
    {
      channel: 'greenhouse_api',
      status: 'COMPLIANCE_GAP',
      drifts: [{ code: 'CHANNEL_PAY_DROPPED', severity: 'HIGH', path: '/published_variants/0/pay_min' }],
      suggested_pay: { pay_min: 180000, pay_max: 225000, currency: 'USD', pay_period: 'annual', pay_basis: 'base_only' },
    },
    {
      channel: 'linkedin',
      status: 'COMPLIANCE_GAP',
      drifts: [{ code: 'CHANNEL_OTE_MIXED_WITHOUT_BASE', severity: 'HIGH' }],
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
  price_math: {
    currency: 'EUR',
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
  apple_manifest_audit: {
    applicable: true,
    missing_required_reason_apis: [
      'NSPrivacyAccessedAPICategoryUserDefaults',
    ],
    att_tracking_review_sdks: ['AppsFlyerFramework'],
  },
} as const;

export const MAX_FOB_REVERSE_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    tariff_schedule_version: '2026HTSRev24',
    rules_version: '2026-max-fob-reverse-v1',
    latency_ms: 2,
  },
  verdict: 'FEASIBLE',
  unit_economics: {
    retail_price_usd: 44.99,
    target_net_margin_pct: 22,
    target_net_profit_usd: 9.9,
    fulfillment_fee_usd: 9.61,
    max_landed_cost_usd: 10.63,
    break_even_roas: 2.7,
  },
  max_fob_result: {
    max_unit_fob_usd: 8.54,
    max_order_fob_usd: 8540,
  },
  packaging_headroom_opportunity: {
    evaluated: true,
    fba_fee_savings_usd: 2.16,
    unlocked_extra_fob_usd: 1.91,
  },
} as const;

export const ENTITY_DOMAIN_CONSISTENCY_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-entity-domain-consistency-v1',
    sanctions_snapshot_version: 'us-gov-sanctions-2026-12-19',
    live_checks_status: 'DISABLED',
    cache_hit: false,
    latency_ms: 4,
  },
  verdict: 'HIGH_RISK_CONTRADICTION',
  risk_level: 'HIGH',
  normalized_domain: 'brightcore-precision.com',
  sanctions_check: {
    status: 'CLEAR_IN_SNAPSHOT',
    hit_count: 0,
    matched_lists: [],
    top_match: null,
  },
  findings: [
    {
      code: 'THIRD_PARTY_PAYEE_MISMATCH',
      severity: 'HIGH',
      category: 'PAYMENT',
      summary: 'Beneficiary name does not share significant tokens with claimed entity.',
    },
    {
      code: 'FREE_WEBMAIL_B2B_CONTACT',
      severity: 'MEDIUM',
      category: 'EMAIL',
      summary: 'Contact email uses a consumer webmail provider (gmail.com) instead of brightcore-precision.com.',
    },
  ],
} as const;

export const OSS_PACKAGE_HEALTH_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-oss-package-health-v1',
    live_lookup_enabled: false,
    cache_hits: 0,
    latency_ms: 1,
  },
  overall_verdict: 'BLOCK_RECOMMENDED',
  summary: {
    total_packages: 2,
    approved: 1,
    review_required: 0,
    blocked: 1,
    unverified: 0,
    total_vulns_found: 1,
    copyleft_violations: 1,
  },
} as const;

export const SHOPIFY_CATALOG_DIFF_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-shopify-catalog-diff-v1',
    mode: 'SNAPSHOT_DIFF',
    store_domain: null,
    cache_hit: false,
    latency_ms: 1,
  },
  summary: {
    baseline_product_count: 2,
    current_product_count: 3,
    new_products_count: 1,
    removed_products_count: 0,
    price_increases_count: 1,
    price_cuts_count: 1,
    discount_changes_count: 1,
    stockouts_count: 1,
    restocks_count: 1,
    current_avg_price: 108.75,
    current_in_stock_variant_ratio_pct: 75,
  },
} as const;

export function buildOpenApiSpec(config: AppConfig): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'UnitCostLab Meta-API Studio',
      version: '1.4.0',
      description:
        'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends sharing one fine-grained prepaid credit ledger ($0.01/credit) and Remote MCP gateway. Its 12 live production endpoints cover: (1) CN-US landed cost, tariffs & AD/CVD radar, (2) 2026 FBA & UPS/FedEx packaging fee-cliff optimization, (3) US product compliance, CPSC eFiling & listing copy linting, (4) China supplier sanctions & due diligence, (5) live openFDA + UL/FCC/CPSC certificate & testing-lab fraud verification, (6) US multi-state job posting pay transparency & cross-channel drift audit, (7) EU Omnibus (Aldi Süd C-330/23) & UK/US promotional price compliance math, (8) cross-platform iOS/Android App SDK privacy manifest & store declaration diff, (9) reverse target-margin max FOB & MOQ quote negotiator, (10) B2B entity, payee, email & RDAP/DNS domain consistency checker, (11) npm/PyPI OSS package health, OSV vulnerability & commercial license auditor, and (12) stateless Shopify storefront catalog, price, discount & stockout diff engine.',
    },
    servers: [{ url: config.publicBaseUrl }],
    paths: {
      [TOOL_SEO_METADATA.routePath]: {
        post: {
          operationId: TOOL_SEO_METADATA.mcpName,
          summary: TOOL_SEO_METADATA.title,
          description: TOOL_SEO_METADATA.description,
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
          description: PACKAGING_CLIFF_SEO_METADATA.description,
          tags: [...PACKAGING_CLIFF_SEO_METADATA.tags],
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
              description: '2026 US FBA + UPS/FedEx Ground dimensional fee-cliff & reverse-tolerance mm trim plan (12 credits / $0.12).',
              content: { 'application/json': { example: PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [COMPLIANCE_GUARD_SEO_METADATA.routePath]: {
        post: {
          operationId: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
          summary: COMPLIANCE_GUARD_SEO_METADATA.title,
          description: COMPLIANCE_GUARD_SEO_METADATA.description,
          tags: [...COMPLIANCE_GUARD_SEO_METADATA.tags],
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
              description: '2026-07 CPSC eFiling determination, mandatory lab/cert checklist, TCG false-positive alert & live CPSC recall check (12 credits / $0.12).',
              content: { 'application/json': { example: US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unknown HTS code (zero charge).' },
            '503': { description: 'Requested CPSC recall lookup unavailable (zero charge).' },
            '402': { description: 'Payment required (12 credits / $0.12).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
          },
        },
      },
      [SUPPLIER_AUDIT_SEO_METADATA.routePath]: {
        post: {
          operationId: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
          summary: SUPPLIER_AUDIT_SEO_METADATA.title,
          description: SUPPLIER_AUDIT_SEO_METADATA.description,
          tags: [...SUPPLIER_AUDIT_SEO_METADATA.tags],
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
              description: 'DHS UFLPA / OFAC SDN screening, GB 32100 USCC verification, factory-vs-trader profile & R13 proxy-export audit (24 credits / $0.24).',
              content: { 'application/json': { example: CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (24 credits / $0.24).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Upstream dependency or R44 cost guardrail triggered (zero charge).' },
          },
        },
      },
      [CERT_LAB_VERIFY_SEO_METADATA.routePath]: {
        post: {
          operationId: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
          summary: CERT_LAB_VERIFY_SEO_METADATA.title,
          description: CERT_LAB_VERIFY_SEO_METADATA.description,
          tags: [...CERT_LAB_VERIFY_SEO_METADATA.tags],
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
              description: 'Real-time openFDA + deterministic UL/FCC/CPSC certificate scope, FCC 25-27 lab, manufacturer-mismatch & DHS/OFAC verification (24 credits / $0.24).',
              content: { 'application/json': { example: CERT_LAB_VERIFY_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (24 credits / $0.24).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Requested openFDA lookup or lab snapshot unavailable (zero charge).' },
          },
        },
      },
      [US_JOB_POSTING_SEO_METADATA.routePath]: {
        post: {
          operationId: US_JOB_POSTING_SEO_METADATA.mcpName,
          summary: US_JOB_POSTING_SEO_METADATA.title,
          description: US_JOB_POSTING_SEO_METADATA.description,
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
              content: { 'application/json': { schema: RELEASE_DECISION_SCHEMA, example: US_JOB_POSTING_OUTPUT_EXAMPLE } },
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
          description: PROMO_PRICE_SEO_METADATA.description,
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
              content: { 'application/json': { schema: RELEASE_DECISION_SCHEMA, example: PROMO_PRICE_OUTPUT_EXAMPLE } },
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
          description: APP_SDK_PRIVACY_DIFF_SEO_METADATA.description,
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
              content: { 'application/json': { schema: RELEASE_DECISION_SCHEMA, example: APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE } },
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
          description: MAX_FOB_REVERSE_SEO_METADATA.description,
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
          description: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description,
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
          description: OSS_PACKAGE_HEALTH_SEO_METADATA.description,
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
          description: SHOPIFY_CATALOG_DIFF_SEO_METADATA.description,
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
      '/v1/account/balance': {
        get: {
          operationId: 'checkAccountBalance',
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
          summary: 'Service readiness, active USITC HTSUS schedule, and DHS/OFAC sanctions snapshot metadata',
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
}

export function buildMonidConnectorManifest(config: AppConfig): Record<string, unknown> {
  return {
    schema_version: '1.0',
    provider_slug: 'cn-us-trade-ops',
    provider_name: 'UnitCostLab Meta-API Studio',
    description:
      'Domain-agnostic Meta-API studio for AI agents with fine-grained $0.01 credits and strict charge_on_200_only settlement. Current 12 live endpoints: (1) CN-US Landed Cost, Tariff & AD/CVD Radar, (2) 2026 FBA + UPS/FedEx Packaging Fee-Cliff Optimizer, (3) US Product Compliance, CPSC eFiling & Listing Copy Linter, (4) China Supplier Sanctions & R13 Audit, (5) Live openFDA + UL/FCC/CPSC Certificate & Lab Fraud Verification, (6) US Multi-State Job Posting Pay Transparency & Cross-Channel Drift Audit, (7) EU Omnibus (Aldi Süd C-330/23) & UK/US Promotional Price Compliance Calculator, (8) Cross-Platform App Release SDK Privacy Manifest & Store Declaration Diff Auditor, (9) Reverse Target-Margin Max FOB & MOQ Quote Negotiator, (10) B2B Entity, Payee, Email & RDAP/DNS Domain Consistency Checker, (11) Open-Source Package Health, OSV Vulnerability & License Auditor, and (12) Stateless Shopify Storefront Catalog & Price Diff Engine.',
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
        method: 'POST',
        path: SUPPLIER_AUDIT_SEO_METADATA.routePath,
        price_usd: config.supplierAudit.priceUsd,
        credits_per_call: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 3072,
        target_p95_ms: { local_sanctions_and_uscc: 50, optional_trade_signals: 5000 },
        tags: [...SUPPLIER_AUDIT_SEO_METADATA.tags],
        input_schema: CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
        sample_input: SUPPLIER_AUDIT_SEO_METADATA.inputExample,
      },
      {
        id: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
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
        method: 'POST',
        path: US_JOB_POSTING_SEO_METADATA.routePath,
        price_usd: US_JOB_POSTING_SEO_METADATA.priceUsd,
        credits_per_call: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 8192,
        target_p95_ms: { deterministic: 25 },
        tags: [...US_JOB_POSTING_SEO_METADATA.tags],
        input_schema: US_JOB_POSTING_INPUT_JSON_SCHEMA,
        output_schema: RELEASE_DECISION_SCHEMA,
        sample_input: US_JOB_POSTING_SEO_METADATA.inputExample,
      },
      {
        id: PROMO_PRICE_SEO_METADATA.mcpName,
        method: 'POST',
        path: PROMO_PRICE_SEO_METADATA.routePath,
        price_usd: PROMO_PRICE_SEO_METADATA.priceUsd,
        credits_per_call: PROMO_PRICE_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 4096,
        target_p95_ms: { deterministic: 25 },
        tags: [...PROMO_PRICE_SEO_METADATA.tags],
        input_schema: PROMO_PRICE_INPUT_JSON_SCHEMA,
        output_schema: RELEASE_DECISION_SCHEMA,
        sample_input: PROMO_PRICE_SEO_METADATA.inputExample,
      },
      {
        id: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
        method: 'POST',
        path: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
        price_usd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
        credits_per_call: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 8192,
        target_p95_ms: { deterministic: 25 },
        tags: [...APP_SDK_PRIVACY_DIFF_SEO_METADATA.tags],
        input_schema: APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
        output_schema: RELEASE_DECISION_SCHEMA,
        sample_input: APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample,
      },
      {
        id: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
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
        method: 'POST',
        path: OSS_PACKAGE_HEALTH_SEO_METADATA.routePath,
        price_usd: OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
        credits_per_call: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 16384,
        compact_target_bytes: 6144,
        target_p95_ms: { provided: 25, live_registry_osv: 3000 },
        tags: [...OSS_PACKAGE_HEALTH_SEO_METADATA.tags],
        input_schema: OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
        output_schema: OSS_PACKAGE_HEALTH_OUTPUT_SCHEMA,
        sample_input: OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample,
      },
      {
        id: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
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
    ],
    compliance: {
      stores_pii: false,
      stateless: true,
    },
  };
}
