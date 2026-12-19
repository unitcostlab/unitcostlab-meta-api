import type { AppConfig } from '../config.js';
import {
  APP_PLATFORMS,
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
  LOCKFILE_FORMATS,
} from '../tools/app-sdk-privacy-diff/schema.js';
import {
  CERT_CLAIM_TYPES,
  CERT_LAB_VERIFY_SEO_METADATA,
  CERT_MARKETPLACES,
  CERT_PRODUCT_SCOPES,
  FCC_AUTH_TYPES,
} from '../tools/cert-lab-verify/schema.js';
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
  PROMO_JURISDICTIONS,
  PROMO_OFFER_TYPES,
  PROMO_PRICE_SEO_METADATA,
  PROMO_PRODUCT_TYPES,
} from '../tools/promo-price-compliance/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  COMPLIANCE_MATERIAL_FLAGS,
  FULL_PGA_FIELDS,
  SALES_CHANNELS,
} from '../tools/us-compliance-guard/schema.js';
import {
  PAY_BASES,
  PAY_PERIODS,
  US_JOB_POSTING_SEO_METADATA,
} from '../tools/us-job-posting-compliance/schema.js';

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
    transshipment_country: {
      type: 'string',
      pattern: '^[A-Z]{2}$',
      description: 'Optional 2-letter ISO transshipment country (e.g. VN, MY, TH, MX) for US ITA anti-circumvention & EAPA screening.',
    },
    supplier_name: {
      type: 'string',
      minLength: 2,
      maxLength: 200,
      description: 'Optional factory/supplier name for instant (<2ms) DHS UFLPA & OFAC SDN cross-screening inside the landed-cost response.',
    },
    include_trade_remedy_radar: {
      type: 'boolean',
      default: true,
      description: 'Include US ITA AD/CVD order scope, anti-circumvention corridor & DHS UFLPA sector radar.',
    },
  },
  required: ['unit_fob_usd', 'quantity'],
} as const;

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
  properties: {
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
} as const;

export const CERT_LAB_VERIFY_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  dependentRequired: {
    cpsc_scopes: ['cpsc_lab_id'],
    product_model: ['fda_510k_number'],
    fda_product_code: ['fda_510k_number'],
  },
  anyOf: [
    ...['fcc_id', 'ul_file_number', 'ul_standard', 'fda_registration_number', 'fda_510k_number', 'cpsc_lab_id', 'lab_name', 'certificate_holder_name']
      .map(k => ({ required: [k] })),
    { required: ['fcc_authorization_type'], properties: { fcc_authorization_type: { enum: ['fcc_id', 'fcc_sdoc'] } } },
  ],
  properties: {
    product_model: { type: 'string', minLength: 2, maxLength: 80, description: 'Model to compare against the openFDA premarket record.' },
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

export const US_JOB_POSTING_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    as_of_date: {
      type: 'string',
      pattern: '^\\d{4}-\\d{2}-\\d{2}$',
      description: 'Optional ISO evaluation date (defaults to UTC today; Delaware mandate takes effect 2027-09-26).',
    },
    job_title: { type: 'string', minLength: 2, maxLength: 200 },
    target_jurisdictions: {
      type: 'array',
      items: { type: 'string', pattern: '^[A-Z]{2,3}(?:_[A-Z_]{2,20})?$' },
      minItems: 1,
      maxItems: 25,
      description: 'US state/local codes (e.g. CA, CO, NY, NYC, WA, IL, MD, MA, MN, NJ, NJ_JERSEY_CITY, VT, DC, HI, DE, CT, NV, RI).',
    },
    is_remote: { type: 'boolean', default: false },
    remote_eligible_states: { type: 'array', items: { type: 'string' }, maxItems: 55 },
    employer_headcount_total: { type: 'integer', minimum: 1, maximum: 10000000 },
    employer_headcount_by_state: {
      type: 'object',
      additionalProperties: { type: 'integer', minimum: 0, maximum: 10000000 },
    },
    reports_to_office_state: { type: 'string', description: 'Office/supervisor state for NY (NYLL § 194-b) & IL (HB 3129) reporting nexus.' },
    ny_presence_is_incidental_only: { type: 'boolean', default: false },
    is_internal_promotion: { type: 'boolean', default: false },
    is_authorized_posting: { type: 'boolean', default: true },
    source_job: {
      type: 'object',
      properties: {
        pay_min: { type: ['number', 'null'], minimum: 0 },
        pay_max: { type: ['number', 'null'], minimum: 0 },
        is_fixed_pay: { type: 'boolean', default: false },
        pay_period: { type: 'string', enum: [...PAY_PERIODS], default: 'annual' },
        currency: { type: 'string', minLength: 3, maxLength: 3, default: 'USD' },
        pay_basis: { type: 'string', enum: [...PAY_BASES], default: 'base_only' },
        has_benefits_summary: { type: 'boolean', default: false },
        has_benefits_link: { type: 'boolean', default: false },
        has_application_deadline: { type: 'boolean', default: false },
        has_job_description: { type: 'boolean', default: true },
        canonical_url: { type: 'string', maxLength: 500 },
      },
    },
    published_variants: {
      type: 'array',
      maxItems: 20,
      default: [],
      items: {
        type: 'object',
        required: ['channel'],
        properties: {
          channel: { type: 'string', minLength: 2, maxLength: 60 },
          is_space_limited_ad: { type: 'boolean', default: false },
          is_authorized_by_employer: { type: 'boolean', default: true },
          pay_min: { type: ['number', 'null'], minimum: 0 },
          pay_max: { type: ['number', 'null'], minimum: 0 },
          is_fixed_pay: { type: 'boolean', default: false },
          pay_period: { type: 'string', enum: [...PAY_PERIODS] },
          pay_basis: { type: 'string', enum: [...PAY_BASES] },
          has_benefits_summary: { type: 'boolean' },
          has_benefits_link: { type: 'boolean' },
          has_application_deadline: { type: 'boolean' },
          has_job_description: { type: 'boolean' },
          has_pay_link: { type: 'boolean', default: false },
          url: { type: 'string', maxLength: 500 },
        },
      },
    },
  },
  required: ['job_title', 'target_jurisdictions', 'source_job'],
} as const;

export const PROMO_PRICE_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    jurisdiction: { type: 'string', enum: [...PROMO_JURISDICTIONS], default: 'EU_GENERIC' },
    channel_id: { type: 'string', minLength: 1, maxLength: 80, default: 'default_webshop' },
    product_type: { type: 'string', enum: [...PROMO_PRODUCT_TYPES], default: 'tangible_goods' },
    offer_type: { type: 'string', enum: [...PROMO_OFFER_TYPES], default: 'standard_discount' },
    currency: { type: 'string', minLength: 3, maxLength: 3, default: 'EUR' },
    promo_start_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    as_of_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    promo_price: { type: 'number', exclusiveMinimum: 0, maximum: 10000000 },
    claimed_reference_price: { type: 'number', exclusiveMinimum: 0, maximum: 10000000 },
    claimed_discount_pct: { type: 'number', minimum: 0, maximum: 100 },
    claimed_discount_amount: { type: 'number', minimum: 0, maximum: 10000000 },
    price_history: {
      type: 'array',
      maxItems: 200,
      default: [],
      items: {
        type: 'object',
        required: ['date', 'price'],
        properties: {
          date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          price: { type: 'number', exclusiveMinimum: 0 },
          channel_id: { type: 'string', minLength: 1, maxLength: 80 },
          is_promo: { type: 'boolean', default: false },
        },
      },
    },
    product_launch_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    is_progressive_reduction: { type: 'boolean', default: false },
    progressive_campaign_start_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    is_personalized_or_loyalty_only: { type: 'boolean', default: false },
  },
  required: ['promo_start_date', 'promo_price'],
} as const;

export const APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    platform: { type: 'string', enum: [...APP_PLATFORMS], default: 'cross_platform' },
    as_of_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    lockfile_format: { type: 'string', enum: [...LOCKFILE_FORMATS], default: 'auto' },
    old_sdks: {
      type: 'array',
      maxItems: 250,
      items: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 160 },
          version: { type: 'string', maxLength: 64 },
        },
      },
    },
    new_sdks: {
      type: 'array',
      maxItems: 250,
      items: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 160 },
          version: { type: 'string', maxLength: 64 },
        },
      },
    },
    old_lockfile_text: { type: 'string', maxLength: 16000 },
    new_lockfile_text: { type: 'string', maxLength: 16000 },
    ios_privacy_manifest: {
      type: 'object',
      properties: {
        declared_required_reason_apis: { type: 'array', items: { type: 'string' }, maxItems: 40 },
        declared_tracking: { type: 'boolean' },
        declared_collected_data_types: { type: 'array', items: { type: 'string' }, maxItems: 80 },
      },
    },
    current_apple_app_privacy: { type: 'array', items: { type: 'string' }, maxItems: 80, default: [] },
    current_google_play_data_safety: { type: 'array', items: { type: 'string' }, maxItems: 80, default: [] },
  },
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
    rules_version: 'us-pay-transparency-2026.1',
    as_of_date: '2026-12-20',
    latency_ms: 1,
  },
  verdict: 'HIGH_RISK_OMISSION',
  risk_level: 'HIGH',
  channel_diffs: [
    {
      channel: 'greenhouse_api',
      status: 'COMPLIANCE_GAP',
      drifts: [{ code: 'CHANNEL_PAY_DROPPED', severity: 'HIGH' }],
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
    rules_version: 'promo-price-compliance-2026.1',
    as_of_date: '2026-12-20',
    latency_ms: 1,
  },
  verdict: 'NON_COMPLIANT',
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
    can_advertise_price_reduction: true,
    recommended_reference_price: 80,
    recommended_max_discount_pct: 10,
    recommended_max_discount_amount: 8,
  },
} as const;

export const APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE = {
  meta: {
    schema_version: '1.0',
    rules_version: 'app-sdk-privacy-2026.1',
    as_of_date: '2026-12-20',
    latency_ms: 1,
  },
  verdict: 'APPLE_MANIFEST_OR_STORE_BLOCKER',
  risk_level: 'CRITICAL',
  apple_manifest_audit: {
    applicable: true,
    missing_required_reason_apis: [
      'NSPrivacyAccessedAPICategoryUserDefaults',
      'NSPrivacyAccessedAPICategorySystemBootTime',
      'NSPrivacyAccessedAPICategoryDiskSpace',
    ],
    att_tracking_review_sdks: ['AppsFlyerFramework'],
  },
} as const;

export function buildOpenApiSpec(config: AppConfig): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'UnitCostLab Meta-API Studio',
      version: '1.3.0',
      description:
        'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends sharing one prepaid credit ledger and Remote MCP gateway. Its 8 live production endpoints cover: (1) CN-US landed cost, tariffs & AD/CVD radar, (2) 2026 FBA & UPS/FedEx packaging fee-cliff optimization, (3) US product compliance, CPSC eFiling & listing copy linting, (4) China supplier sanctions & due diligence, (5) live openFDA + UL/FCC/CPSC certificate & testing-lab fraud verification, (6) US multi-state job posting pay transparency & cross-channel drift audit, (7) EU Omnibus (Aldi Süd C-330/23) & UK/US promotional price compliance math, and (8) cross-platform iOS/Android App SDK privacy manifest & store declaration diff.',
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
              description: 'Deterministic 2026 CN/HK->US landed cost breakdown with R03 disambiguation & R04 transit alerts (12 credits / $0.12).',
              content: { 'application/json': { example: CN_US_LANDED_COST_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error or unsupported corridor (zero charge).' },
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
              description: 'US multi-state pay transparency temporal assessment, cross-channel ATS/job-board drift diff, and missing-facts checklist (1 credit / $0.12).',
              content: { 'application/json': { example: US_JOB_POSTING_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (1 credit / $0.12).' },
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
              description: 'EU Omnibus Art. 6a / CJEU C-330/23 Aldi Süd 30-day lowest price & max legal discount % calculation plus UK/US reference-price checks (1 credit / $0.12).',
              content: { 'application/json': { example: PROMO_PRICE_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (1 credit / $0.12).' },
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
              description: 'Cross-platform mobile SDK dependency diff, Apple mandatory PrivacyInfo.xcprivacy / Required Reason API audit & Apple vs. Google Play declaration deltas (1 credit / $0.12).',
              content: { 'application/json': { example: APP_SDK_PRIVACY_DIFF_OUTPUT_EXAMPLE } },
            },
            '400': { description: 'Validation error (zero charge).' },
            '402': { description: 'Payment required (1 credit / $0.12).' },
            '429': { description: 'Rate limit exceeded (zero charge).' },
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
      'Domain-agnostic Meta-API studio for AI agents with strict charge_on_200_only settlement. Current 8 live endpoints: (1) CN-US Landed Cost, Tariff & AD/CVD Radar, (2) 2026 FBA + UPS/FedEx Packaging Fee-Cliff Optimizer, (3) US Product Compliance, CPSC eFiling & Listing Copy Linter, (4) China Supplier Sanctions & R13 Audit, (5) Live openFDA + UL/FCC/CPSC Certificate & Lab Fraud Verification, (6) US Multi-State Job Posting Pay Transparency & Cross-Channel Drift Audit, (7) EU Omnibus (Aldi Süd C-330/23) & UK/US Promotional Price Compliance Calculator, and (8) Cross-Platform App Release SDK Privacy Manifest & Store Declaration Diff Auditor.',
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
        max_payload_bytes: 4096,
        target_p95_ms: { deterministic: 25 },
        tags: [...US_JOB_POSTING_SEO_METADATA.tags],
        input_schema: US_JOB_POSTING_INPUT_JSON_SCHEMA,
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
        sample_input: PROMO_PRICE_SEO_METADATA.inputExample,
      },
      {
        id: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
        method: 'POST',
        path: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
        price_usd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
        credits_per_call: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
        billing_policy: 'charge_on_200_only',
        max_payload_bytes: 4096,
        target_p95_ms: { deterministic: 25 },
        tags: [...APP_SDK_PRIVACY_DIFF_SEO_METADATA.tags],
        input_schema: APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
        sample_input: APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample,
      },
    ],
    compliance: {
      stores_pii: false,
      stateless: true,
    },
  };
}
