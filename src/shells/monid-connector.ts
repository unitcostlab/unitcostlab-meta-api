import type { AppConfig } from '../config.js';
import {
  MATERIAL_FLAGS,
  SHIPPING_MODES,
  TARGET_AUDIENCES,
  TOOL_SEO_METADATA,
} from '../tools/cn-us-landed-cost/schema.js';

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
      description: 'Plain-English product description when hts_code is unknown (triggers Mode B FTS5 + LLM classification).',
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
  },
  required: ['unit_fob_usd', 'quantity'],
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

export function buildOpenApiSpec(config: AppConfig): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Agent Meta-API Studio — US-China Landed Cost & Tariff Engine',
      version: '1.0.0',
      description: TOOL_SEO_METADATA.description,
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
              description: 'Deterministic 2026 CN/HK->US landed cost breakdown (compact 1-3 KB JSON).',
              content: {
                'application/json': {
                  example: CN_US_LANDED_COST_OUTPUT_EXAMPLE,
                },
              },
            },
            '400': {
              description: 'Validation error or unsupported corridor (zero charge).',
            },
            '402': {
              description: 'Payment required (x402 Base USDC $0.12 or Stripe prepaid credits).',
            },
            '429': {
              description: 'Rate limit exceeded (zero charge).',
            },
            '503': {
              description: 'Upstream dependency or cost guardrail triggered (zero charge).',
            },
          },
        },
      },
      '/health': {
        get: {
          operationId: 'healthCheck',
          summary: 'Service readiness and active USITC schedule metadata',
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
    provider_name: 'US-China Landed Cost & Compliance Meta-API',
    description: TOOL_SEO_METADATA.description,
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
    ],
    compliance: {
      stores_pii: false,
      stateless: true,
    },
  };
}
