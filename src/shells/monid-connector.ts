import type { AppConfig } from '../config.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import {
  MATERIAL_FLAGS,
  SHIPPING_MODES,
  TARGET_AUDIENCES,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';
import {
  PACKAGING_CHANNELS,
  PACKAGING_CLIFF_SEO_METADATA,
  US_CARRIER_ZONES,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  COMPLIANCE_MATERIAL_FLAGS,
  SALES_CHANNELS,
} from '../tools/us-compliance-guard/schema.js';

export const CN_US_LANDED_COST_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    hts_code: {
      type: 'string',
      description: '6/8/10-digit USITC HTSUS code (e.g. 9503.00.0073). Preferred for 100% deterministic Mode A (<150ms).',
      example: '9503.00.0073',
    },
    product_description: {
      type: 'string',
      minLength: 5,
      maxLength: 400,
      description: 'Plain-English product description when hts_code is unknown (triggers Mode B FTS5 + LLM classification + R03 disambiguation).',
    },
    origin_country: {
      type: 'string',
      enum: ['CN', 'HK'],
      default: 'CN',
    },
    destination_country: {
      type: 'string',
      enum: ['US'],
      default: 'US',
    },
    unit_fob_usd: {
      type: 'number',
      exclusiveMinimum: 0,
      maximum: 1_000_000,
      description: 'Unit FOB China/HK price in USD.',
    },
    quantity: {
      type: 'integer',
      minimum: 1,
      maximum: 10_000_000,
    },
    shipping_mode: {
      type: 'string',
      enum: [...SHIPPING_MODES],
      default: 'express_air',
    },
    freight_usd: {
      type: ['number', 'null'],
      minimum: 0,
      description: 'Optional user-supplied total freight in USD. Omit to estimate via volumetric/actual weight.',
    },
    unit_weight_kg: {
      type: 'number',
      exclusiveMinimum: 0,
    },
    carton_cm: {
      type: 'object',
      properties: {
        length: { type: 'number', exclusiveMinimum: 0 },
        width: { type: 'number', exclusiveMinimum: 0 },
        height: { type: 'number', exclusiveMinimum: 0 },
      },
      required: ['length', 'width', 'height'],
    },
    units_per_carton: {
      type: 'integer',
      minimum: 1,
    },
    target_audience: {
      type: 'string',
      enum: [...TARGET_AUDIENCES],
      default: 'general',
    },
    material_flags: {
      type: 'array',
      items: { type: 'string', enum: [...MATERIAL_FLAGS] },
      maxItems: 8,
      default: [],
    },
    include_cpsc_recalls: {
      type: 'boolean',
      default: true,
    },
    etd_date: {
      type: 'string',
      pattern: '^\\d{4}-\\d{2}-\\d{2}$',
      description: 'Optional factory departure date (YYYY-MM-DD) for R04 transit tariff window risk analysis.',
    },
    entry_date: {
      type: 'string',
      pattern: '^\\d{4}-\\d{2}-\\d{2}$',
      description: 'Optional estimated US CBP entry date (YYYY-MM-DD) for 19 CFR 141.68 duty-lock window alerts.',
    },
  },
  required: ['unit_fob_usd', 'quantity'],
} as const;

export const PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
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
    unit_price_usd: { type: 'number', exclusiveMinimum: 0, default: 25 },
    zone: { type: 'string', enum: [...US_CARRIER_ZONES], default: '5_6' },
    annual_units: { type: 'integer', minimum: 1, default: 10000 },
    tolerance_mm: { type: 'number', minimum: 0, maximum: 25, default: 2 },
    min_inner_mm: {
      type: 'object',
      properties: {
        length: { type: 'number', exclusiveMinimum: 0 },
        width: { type: 'number', exclusiveMinimum: 0 },
        height: { type: 'number', exclusiveMinimum: 0 },
      },
      required: ['length', 'width', 'height'],
    },
    include_fba_fuel_surcharge: { type: 'boolean', default: true },
    is_peak_season: { type: 'boolean', default: false },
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
    target_audience: { type: 'string', enum: [...TARGET_AUDIENCES], default: 'general' },
    material_flags: {
      type: 'array',
      items: { type: 'string', enum: [...COMPLIANCE_MATERIAL_FLAGS] },
      maxItems: 9,
      default: [],
    },
    sales_channel: { type: 'string', enum: [...SALES_CHANNELS], default: 'amazon_us' },
    include_cpsc_recalls: { type: 'boolean', default: true },
  },
  required: ['product_description'],
} as const;

export const CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    supplier_name: { type: 'string', minLength: 2, maxLength: 200 },
    supplier_name_en: { type: 'string', minLength: 2, maxLength: 200 },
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
      items: { type: 'string' },
      maxItems: 12,
      default: [],
    },
    claimed_direct_us_exports: { type: 'boolean', default: false },
    provided_bol_count: { type: ['integer', 'null'], minimum: 0 },
  },
  required: ['supplier_name'],
} as const;

export const CN_US_LANDED_COST_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    tariff_schedule_version: '2026HTSRev24',
    effective_as_of: '2026-12-19',
    execution_mode: 'deterministic_hts',
    cache_hit: true,
    latency_ms: 4,
  },
  classification: {
    hts_code: '9503.00.00.73',
    description_short: 'Plush toys, stuffed animals and collectible dolls, 14+ years',
    confidence: 1.0,
    alternatives: [],
    disambiguation: {
      needed: false,
      max_duty_delta_pct: 0,
      question: null,
      impact_summary: null,
    },
  },
  duty_stack: {
    mfn_rate_pct: 0,
    mfn_raw: 'Free',
    section_301_list_pct: 0,
    section_301_list_heading: null,
    section_301_forced_labor_pct: 12.5,
    section_301_forced_labor_heading: '9903.05.31',
    section_232_pct: 0,
    section_232_heading: null,
    ieepa_status: 'TERMINATED_2026_02_20',
    effective_total_duty_pct: 12.5,
    specific_duty_note: null,
  },
  customs_clearance: {
    de_minimis_eligible: false,
    de_minimis_reason: 'US_SECTION_321_SUSPENDED',
    entry_type: 'FORMAL_ENTRY',
    entry_type_triggers: ['SECTION_301_APPLIES', 'PGA_CPSC_REQUIRED'],
    mpf_rate_pct: 0.3464,
    mpf_usd: 34.58,
    mpf_min_floor_triggered: true,
    mpf_max_cap_triggered: false,
    mpf_effective_pct: 2.88,
    hmf_usd: 0,
  },
  landed_cost_summary: {
    customs_value_fob_usd: 1200,
    total_duty_usd: 150,
    customs_fees_usd: 34.58,
    freight_usd: 468,
    total_landed_cost_usd: 1852.58,
    landed_cost_per_unit_usd: 3.71,
    landed_multiplier_vs_fob: 1.54,
    duty_and_fee_pct_of_fob: 15.38,
  },
} as const;

export const PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-us-fba-ups-fedex-v1',
    effective_as_of: '2026-12-20',
    latency_ms: 2,
  },
  best_action: {
    has_achievable_savings: true,
    best_channel: 'amazon_fba_us',
    savings_per_unit_usd: 1.79,
    annual_savings_usd: 21480,
    recommended_outer_mm: [445, 340, 201.2],
    trim_mm_by_axis: [0, 0, 6.8],
    summary: 'Trim outer box height by 6.8 mm to drop from Small Bulky to Large Standard-Size.',
  },
} as const;

export const US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-us-compliance-efiling-v1',
    effective_as_of: '2026-12-20',
    latency_ms: 3,
  },
  cpsc_efiling: {
    mandatory_effective_date: '2026-07-08',
    status: 'REQUIRED_SINCE_2026_07_08',
    cbp_pga_message_set_required: true,
  },
  risk_level: 'HIGH',
  pga_agencies: ['CPSC', 'CBP'],
} as const;

export const CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: '2026-cn-supplier-audit-v1',
    sanctions_snapshot_version: 'us-gov-sanctions-2026-12-19',
    sanctions_records_screened: 3269,
    latency_ms: 2,
  },
  risk_level: 'MEDIUM',
  verdict: 'PROCEED_WITH_R13_VERIFICATION',
  sanctions_screening: {
    status: 'CLEAR_IN_SNAPSHOT',
    uflpa_hit: false,
    ofac_sdn_hit: false,
    hits: [],
  },
  export_verification: {
    status: 'inconclusive_proxy_export_likely',
    export_records_source: 'caller_provided',
    direct_us_bol_count: 0,
    proxy_export_likelihood: 'HIGH',
  },
} as const;

export function buildOpenApiSpec(config: AppConfig): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'UnitCostLab Meta-API Studio — 4-Tool US-China Trade, Packaging, Compliance & Supplier Audit Suite',
      version: '1.1.0',
      description:
        'Four deterministic US-China cross-border commerce APIs & Remote MCP tools backed by live USITC 2026 HTSUS, 2026 US FBA/UPS/FedEx fee-cliff tables, 2026-07 CPSC eFiling rules, and official U.S. DHS UFLPA & OFAC SDN federal sanctions snapshots.',
    },
    servers: [{ url: config.publicBaseUrl }],
    paths: {
      [TOOL_SEO_METADATA.routePath]: {
        post: {
          operationId: TOOL_SEO_METADATA.mcpName,
          summary: TOOL_SEO_METADATA.title,
          description: TOOL_SEO_METADATA.description,
          tags: [...TOOL_SEO_METADATA.tags],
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
              description: 'Deterministic 2026 CN/HK->US landed cost breakdown with R03 disambiguation & R04 transit alerts (1 credit / $0.12).',
              content: { 'application/json': { example: CN_US_LANDED_COST_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsupported corridor (zero charge).' },
            '402': { description: 'Payment required (1 credit / $0.12).' },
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
              description: '2026 US FBA + UPS/FedEx Ground dimensional fee-cliff & reverse-tolerance mm trim plan (1 credit / $0.12).',
              content: { 'application/json': { example: PACKAGING_FEE_CLIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (1 credit / $0.12).' },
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
              description: '2026-07 CPSC eFiling determination, mandatory lab/cert checklist, TCG false-positive alert & live CPSC recall check (1 credit / $0.12).',
              content: { 'application/json': { example: US_COMPLIANCE_GUARD_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unknown HTS code (zero charge).' },
            '402': { description: 'Payment required (1 credit / $0.12).' },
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
              description: 'DHS UFLPA / OFAC SDN screening, GB 32100 USCC verification, factory-vs-trader profile & R13 proxy-export audit (2 credits / $0.24).',
              content: { 'application/json': { example: CHINA_SUPPLIER_AUDIT_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (2 credits / $0.24).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
            '503': { description: 'Upstream dependency or R44 cost guardrail triggered (zero charge).' },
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
    provider_name: 'UnitCostLab US-China Trade, Packaging, Compliance & Supplier Audit Meta-API',
    description:
      'Four deterministic cross-border commerce Meta-APIs: (1) CN-US Landed Cost & Tariff (USITC 2026 + R03/R04), (2) 2026 FBA + UPS/FedEx Packaging Fee-Cliff Optimizer, (3) 2026-07 CPSC eFiling & US Product Compliance Guard, and (4) China Supplier Due Diligence (DHS UFLPA / OFAC SDN + GB 32100 + R13).',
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
        credits_per_call: 1,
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
        max_payload_bytes: 4096,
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
        max_payload_bytes: 6144,
        target_p95_ms: { cached_or_no_recall: 50, live_cpsc_recall: 1500 },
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
        max_payload_bytes: 6144,
        target_p95_ms: { local_sanctions_and_uscc: 50 },
        tags: [...SUPPLIER_AUDIT_SEO_METADATA.tags],
        input_schema: CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
        sample_input: SUPPLIER_AUDIT_SEO_METADATA.inputExample,
      },
    ],
    compliance: {
      stores_pii: false,
      stateless: true,
    },
  };
}
