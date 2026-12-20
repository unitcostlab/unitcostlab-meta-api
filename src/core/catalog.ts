import type { AppConfig } from '../config.js';
import { toPreset } from '../products/define.js';
import { existingScenarios } from '../products/existing.js';
import { purchasePresets } from '../products/purchase-presets.js';
import { products } from '../products/registry.js';
import { verticalPresets } from '../products/vertical-presets.js';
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
import { UNIT_PRICE_NORMALIZE_SEO_METADATA } from '../tools/unit-price-normalize/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../tools/us-job-posting-compliance/schema.js';

export type MatrixGroupId =
  | 'trade-sourcing'
  | 'compliance-legal'
  | 'devops-software'
  | 'ecommerce-intel';

export interface MatrixScenarioPreset {
  /** Original roadmap ID, when this preset came from the 122-item plan. */
  id?: string;
  taskSlug: string;
  title: string;
  searchIntentQuery: string;
  summary: string;
  /** For a different platform or input format, do not inherit unrelated example fields. */
  payload?: Record<string, unknown>;
  inputOverride?: Record<string, unknown>;
}

export interface StudioToolCatalogEntry {
  index: number;
  slug: string;
  routePath: string;
  mcpName: string;
  shortLabel: string;
  title: string;
  domain: string;
  audience: string;
  matrixGroup: MatrixGroupId;
  creditsPerCall: number;
  priceUsd: number;
  upstreamCostCapUsd: number;
  latencyTarget: string;
  maxPayloadBytes: number;
  openWorldHint: boolean;
  description: string;
  tags: readonly string[];
  inputExample: Record<string, unknown>;
  scenarios: readonly MatrixScenarioPreset[];
}

export const MATRIX_GROUP_LABELS: Record<MatrixGroupId, { title: string; subtitle: string }> = {
  'trade-sourcing': {
    title: 'Trade, Tariffs & Sourcing',
    subtitle: 'US tariffs, FBA/parcel cliffs, reverse FOB math, supplier/lab verification & pack unit pricing',
  },
  'compliance-legal': {
    title: 'Compliance, HR & Ad QA',
    subtitle: 'US product/CPSC eFiling, EU/US promo rules, state pay transparency, ATS job verification & ad-landing QA',
  },
  'devops-software': {
    title: 'DevSecOps, Mobile & RAG',
    subtitle: 'iOS/Android SDK privacy manifests, npm/PyPI OSV & license gating, and web citation freshness audits',
  },
  'ecommerce-intel': {
    title: 'Market, Pricing & Content Intel',
    subtitle: 'Shopify catalog diffs, SaaS pricing hikes, B2B vendor RDAP checks, store hours, SERP clustering & topic echo',
  },
};

// Extra buyer decisions are catalog entries only. Leave the product definitions
// and their numbered roadmap scenarios intact for the execution adapters.
const productCatalog = products.map(({ catalog: tool }) => ({
  ...tool,
  scenarios: [
    ...tool.scenarios,
    ...(purchasePresets[tool.index] ?? []),
    ...(verticalPresets[tool.index] ?? []),
  ],
}));

export function getStudioToolCatalog(config?: AppConfig): StudioToolCatalogEntry[] {
  const landedPrice = config?.endpointPriceUsd ?? TOOL_SEO_METADATA.priceUsd;
  const supplierPrice = config?.supplierAudit.priceUsd ?? SUPPLIER_AUDIT_SEO_METADATA.priceUsd;
  const certPrice = config?.certVerify.priceUsd ?? CERT_LAB_VERIFY_SEO_METADATA.priceUsd;

  const catalog: StudioToolCatalogEntry[] = [
    {
      index: 1,
      slug: 'cn-us-landed-cost',
      routePath: TOOL_SEO_METADATA.routePath,
      mcpName: TOOL_SEO_METADATA.mcpName,
      shortLabel: '#1 Landed Cost',
      title: TOOL_SEO_METADATA.title,
      domain: 'Cross-Border Trade & Customs',
      audience: 'Sourcing agents, ERP pricing engines & US importers',
      matrixGroup: 'trade-sourcing',
      creditsPerCall: TOOL_SEO_METADATA.creditsPerCall,
      priceUsd: landedPrice,
      upstreamCostCapUsd: Math.min(0.005, config?.maxRequestUpstreamCostUsd ?? 0.005, landedPrice * 0.25),
      latencyTarget: '<150ms deterministic / <3s Mode B',
      maxPayloadBytes: 3072,
      openWorldHint: true,
      description: TOOL_SEO_METADATA.description,
      tags: TOOL_SEO_METADATA.tags,
      inputExample: TOOL_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'cn-us-tariff-plush-toy-hts-9503',
          title: 'China to US Toy Tariff & CPSC Landed Cost (HTS 9503)',
          searchIntentQuery: 'china to us toy tariff landed cost calculator api 2026',
          summary: 'Compute stacked 2026 Section 301 + 9903.05.31 duties, CBP MPF floor & CPSC flags for plush toys.',
          inputOverride: {
            hts_code: '9503.00.0090', product_description: 'Plush toy for adult collectors, age 14+',
            target_audience: 'adult_collectible_14plus',
          },
        },
        {
          taskSlug: 'cn-us-playing-cards-freight-margin',
          title: 'Playing Cards from China — Compare Three Freight Quotes and FOB Limits',
          searchIntentQuery: 'China to US trading card game freight quote landed cost margin calculator',
          summary: 'Compare sample express, air cargo and ocean LCL quotes for 500 decks. Include HMF and check a 30% contribution target on 480 sellable decks.',
          inputOverride: {
            freight_quotes_usd: { express_air: 750, air_freight: 640, ocean_lcl: 639 },
          },
        },
        {
          taskSlug: 'cn-us-lithium-electronics-tariff-adcvd',
          title: 'China Lithium Electronics & Transshipment AD/CVD Tariff Audit',
          searchIntentQuery: 'china lithium battery us tariff section 301 anti circumvention api',
          summary: 'Screen electronics HTS codes, ocean HMF, UN38.3 hazmat flags, and VN/MY anti-circumvention risk.',
          inputOverride: {
            hts_code: '8507.60.0090',
            origin_country: 'CN',
            unit_fob_usd: 11.2,
            quantity: 350,
            shipping_mode: 'ocean_lcl',
            unit_weight_kg: 0.28,
            carton_cm: { length: 45, width: 36, height: 30 },
            units_per_carton: 40,
            target_audience: 'general',
            pricing: {
              sale_price_usd: 39.99, selling_fee_pct: 15, fulfillment_per_unit_usd: 4.25,
              target_margin_pct: 25, sellable_units: 340,
            },
            transshipment_country: 'VN',
            material_flags: ['lithium_battery'],
          },
        },
      ],
    },
    {
      index: 2,
      slug: 'packaging-fee-cliff',
      routePath: PACKAGING_CLIFF_SEO_METADATA.routePath,
      mcpName: PACKAGING_CLIFF_SEO_METADATA.mcpName,
      shortLabel: '#2 Packaging Cliff',
      title: PACKAGING_CLIFF_SEO_METADATA.title,
      domain: 'Parcel Logistics & Fulfillment',
      audience: 'Amazon FBA sellers, 3PL optimizers & packaging engineers',
      matrixGroup: 'trade-sourcing',
      creditsPerCall: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
      priceUsd: PACKAGING_CLIFF_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms deterministic',
      maxPayloadBytes: 3072,
      openWorldHint: false,
      description: PACKAGING_CLIFF_SEO_METADATA.description,
      tags: PACKAGING_CLIFF_SEO_METADATA.tags,
      inputExample: PACKAGING_CLIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'amazon-fba-size-tier-mm-trim-optimizer',
          title: 'Amazon FBA 2026 Size-Tier Millimeter Trim Optimizer',
          searchIntentQuery: 'amazon fba size tier fee cliff packaging optimizer api 2026',
          summary: 'Set wall_thickness_mm and min_inner_mm. Compare factory_outer_mm with max_packed_mm and check first_year_net_usd before tooling.',
          payload: {
            length_in: 8.3, width_in: 17.5, height_in: 13.5, unit_weight_lb: 4,
            channels: ['amazon_fba_us'], min_inner_mm: { length: 197.2, width: 438, height: 335 },
            wall_thickness_mm: 2, tolerance_mm: 2, annual_units: 1000,
            carton_change_usd_per_unit: 0.45, tooling_cost_usd: 320,
          },
        },
        {
          taskSlug: 'ups-fedex-ahs-lps-surcharge-cliff-check',
          title: 'UPS & FedEx Ground 2026 AHS/LPS Surcharge Cliff Detector',
          searchIntentQuery: 'ups fedex additional handling surcharge dimensional cliff calculator api',
          summary: 'Compare Ground rates, handling and large-package fees. Set ground_zone for one zone or merchant_quotes for contract pricing.',
          payload: {
            length_in: 33,
            width_in: 30.5,
            height_in: 12,
            unit_weight_lb: 18,
            channels: ['ups_ground', 'fedex_ground'],
            ground_zone: 5,
            ground_residential: true,
            annual_units: 8000,
          },
        },
      ],
    },
    {
      index: 3,
      slug: 'us-compliance-guard',
      routePath: COMPLIANCE_GUARD_SEO_METADATA.routePath,
      mcpName: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
      shortLabel: '#3 Compliance Guard',
      title: COMPLIANCE_GUARD_SEO_METADATA.title,
      domain: 'Product Safety & Marketplace Compliance',
      audience: 'Catalog QA pipelines, compliance teams & listing agents',
      matrixGroup: 'compliance-legal',
      creditsPerCall: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
      priceUsd: COMPLIANCE_GUARD_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<50ms local / <3s live CPSC recall',
      maxPayloadBytes: 3072,
      openWorldHint: true,
      description: COMPLIANCE_GUARD_SEO_METADATA.description,
      tags: COMPLIANCE_GUARD_SEO_METADATA.tags,
      inputExample: COMPLIANCE_GUARD_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'cpsc-efiling-pga-readiness-audit',
          title: '2026 CPSC eFiling & ACE PGA Field Readiness Audit',
          searchIntentQuery: 'cpsc efiling 2026 pga message set checker api',
          summary: 'Check entry date, route and missing fields. A new manufacturer can require a new CPC and registry version even when all three IDs are present.',
          payload: {
            product_description: 'Electric ride on toy for young children', target_audience: 'children_under_12',
            entry_date: '2027-01-08', entry_route: 'ftz_withdrawal', pga_mode: 'reference',
            pga_fields: ['certifier_id', 'product_id', 'version_id'], material_change: 'manufacturer', include_cpsc_recalls: false,
          },
        },
        {
          taskSlug: 'amazon-listing-epa-fda-prop65-linter',
          title: 'Amazon Listing Copy Linter (EPA FIFRA, FDA, FTC & CA Prop 65)',
          searchIntentQuery: 'amazon listing compliance linter epa fifra fda prop 65 api',
          summary: 'Pre-publish deterministic lint catching pesticide, disease, UL, Made-in-USA, and Prop 65 copy traps.',
          payload: {
            product_description: 'Antibacterial yoga mat with PVC grip sleeve',
            listing_title: 'FDA Approved Antibacterial Yoga Mat — Kills 99.9% Germs — Made in USA',
            bom_materials: ['PVC sleeve'],
            origin_country: 'CN',
            target_states: ['CA'],
            include_cpsc_recalls: false,
          },
        },
      ],
    },
    {
      index: 4,
      slug: 'china-supplier-audit',
      routePath: SUPPLIER_AUDIT_SEO_METADATA.routePath,
      mcpName: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
      shortLabel: '#4 Supplier Audit',
      title: SUPPLIER_AUDIT_SEO_METADATA.title,
      domain: 'Supply-Chain Due Diligence',
      audience: 'Procurement agents, risk officers & B2B sourcing platforms',
      matrixGroup: 'trade-sourcing',
      creditsPerCall: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
      priceUsd: supplierPrice,
      upstreamCostCapUsd: SUPPLIER_AUDIT_SEO_METADATA.upstreamCostCapUsd,
      latencyTarget: '<50ms local / 4s GLEIF timeout',
      maxPayloadBytes: 3072,
      openWorldHint: true,
      description: SUPPLIER_AUDIT_SEO_METADATA.description,
      tags: SUPPLIER_AUDIT_SEO_METADATA.tags,
      inputExample: SUPPLIER_AUDIT_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'dhs-uflpa-ofac-supplier-sanctions-screen',
          title: 'DHS UFLPA & OFAC SDN China Supplier Pre-Deposit Screen',
          searchIntentQuery: 'dhs uflpa ofac china supplier screening api',
          summary: 'Compare seller, payee, exporter, factory and direct owners. Distinguish DHS and OFAC matches from BIS and CMIC review before a deposit.',
          payload: { supplier_name: '三河市戎邦光电设备股份有限公司', provided_bol_count: 1 },
        },
        {
          taskSlug: 'china-uscc-factory-vs-trader-verification',
          title: 'China GB 32100 USCC & Factory vs. Trading Company Audit',
          searchIntentQuery: 'china uscc checksum validator factory vs trading company api',
          summary: 'Compare a seller USCC with GLEIF legal names using verify_registration. Verify factory status, ownership and proxy exports separately.',
        },
      ],
    },
    {
      index: 5,
      slug: 'cert-lab-verify',
      routePath: CERT_LAB_VERIFY_SEO_METADATA.routePath,
      mcpName: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
      shortLabel: '#5 Cert & Lab',
      title: CERT_LAB_VERIFY_SEO_METADATA.title,
      domain: 'Quality Assurance & Lab Forensics',
      audience: 'Marketplace gatekeepers, hardware importers & QA auditors',
      matrixGroup: 'trade-sourcing',
      creditsPerCall: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
      priceUsd: certPrice,
      upstreamCostCapUsd: 0,
      latencyTarget: '<50ms local / <1.5s live openFDA',
      maxPayloadBytes: 3072,
      openWorldHint: true,
      description: CERT_LAB_VERIFY_SEO_METADATA.description,
      tags: CERT_LAB_VERIFY_SEO_METADATA.tags,
      inputExample: CERT_LAB_VERIFY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'ul-fcc-powerbank-cert-scope-fraud-check',
          title: 'UL 1642 vs. UL 2056 & FCC Lab Scope Mismatch Detector',
          searchIntentQuery: 'ul certificate scope fraud fcc bad labs verification api',
          summary: 'Check the UL scope for the finished product. Review FCC grants and the specific test site in the official directories.',
        },
        {
          taskSlug: 'openfda-510k-establishment-cross-check',
          title: 'Live openFDA 510(k) & Establishment Registration Cross-Check',
          searchIntentQuery: 'openfda 510k registration verification api mcp',
          summary: 'Compare establishment and authorization, then verify the exact primary DI, current distribution status and open recall notices.',
          payload: {
            product_type: 'Medical device',
            fda_registration_number: '3013300026',
            fda_510k_number: 'K193632',
            fda_product_code: 'DRF',
            product_model: 'D139001', fda_udi_di: '10846835020236',
            include_live_fda_lookup: true,
          },
        },
      ],
    },
    {
      index: 6,
      slug: 'us-job-posting-compliance',
      routePath: US_JOB_POSTING_SEO_METADATA.routePath,
      mcpName: US_JOB_POSTING_SEO_METADATA.mcpName,
      shortLabel: '#6 Job Pay Drift',
      title: US_JOB_POSTING_SEO_METADATA.title,
      domain: 'HR & Recruiting Compliance',
      audience: 'ATS workflows, HR ops teams & multi-state job-board syndication agents',
      matrixGroup: 'compliance-legal',
      creditsPerCall: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
      priceUsd: US_JOB_POSTING_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms deterministic',
      maxPayloadBytes: 4096,
      openWorldHint: false,
      description: US_JOB_POSTING_SEO_METADATA.description,
      tags: US_JOB_POSTING_SEO_METADATA.tags,
      inputExample: US_JOB_POSTING_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'us-remote-job-pay-transparency-18-states',
          title: 'US Remote Job Posting Pay Transparency Audit (18 Jurisdictions)',
          searchIntentQuery: 'us pay transparency job posting compliance api ca co ny wa',
          summary: 'Separate active posting duties from Delaware’s future effective date and flag missing disclosures by jurisdiction.',
        },
        {
          taskSlug: 'ats-linkedin-greenhouse-salary-drift-diff',
          title: 'Greenhouse vs. Job Board Salary Range Check',
          searchIntentQuery: 'greenhouse linkedin job posting salary range drift checker api',
          summary: 'Compare Greenhouse base pay in cents with a board salary snippet. Catch the change from $160k to $190k.',
          payload: {
            as_of_date: '2026-12-19',
            job_title: 'Infrastructure Engineer',
            target_jurisdictions: ['CA'],
            employer_headcount_total: 50,
            employer_headcount_by_state: { CA: 3 },
            source_job: {
              pay_input_ranges: [{ min_cents: 13000000, max_cents: 16000000, currency_type: 'USD', title: 'Base Salary' }],
              pay_period: 'annual',
            },
            published_variants: [{ channel: 'linkedin', pay_text: '$130k–$190k/year' }],
          },
        },
      ],
    },
    {
      index: 7,
      slug: 'promo-price-compliance',
      routePath: PROMO_PRICE_SEO_METADATA.routePath,
      mcpName: PROMO_PRICE_SEO_METADATA.mcpName,
      shortLabel: '#7 Promo Price',
      title: PROMO_PRICE_SEO_METADATA.title,
      domain: 'E-Commerce Pricing & Consumer Law',
      audience: 'DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents',
      matrixGroup: 'compliance-legal',
      creditsPerCall: PROMO_PRICE_SEO_METADATA.creditsPerCall,
      priceUsd: PROMO_PRICE_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms deterministic',
      maxPayloadBytes: 4096,
      openWorldHint: false,
      description: PROMO_PRICE_SEO_METADATA.description,
      tags: PROMO_PRICE_SEO_METADATA.tags,
      inputExample: PROMO_PRICE_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'eu-omnibus-aldi-sud-30-day-lowest-price',
          title: 'EU Omnibus Art. 6a & CJEU C-330/23 30-Day Lowest Price Calculator',
          searchIntentQuery: 'eu omnibus 30 day lowest price aldi sud discount calculator api',
          summary: 'Check a German promotion against the same channel’s 30-day low. Compare keeping the sale price with keeping the discount.',
        },
        {
          taskSlug: 'uk-dmcc-us-california-17501-promo-audit',
          title: 'California § 17501 Three-Month Former Price Check',
          searchIntentQuery: 'california 17501 uk dmcc fake discount reference price api',
          summary: 'Check evidence for a $99 former price. Two observations at $69 cannot prove a prevailing market price.',
          payload: {
            jurisdiction: 'US_CA',
            channel_id: 'us_webshop',
            currency: 'USD',
            history_mode: 'observations',
            promo_start_date: '2026-12-20',
            promo_price: 59,
            claimed_reference_price: 99,
            claimed_discount_pct: 40,
            price_history: [
              { date: '2026-10-15', price: 69, channel_id: 'us_webshop' },
              { date: '2026-11-20', price: 69, channel_id: 'us_webshop' },
            ],
          },
        },
      ],
    },
    {
      index: 8,
      slug: 'app-sdk-privacy-diff',
      routePath: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
      mcpName: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
      shortLabel: '#8 App SDK Diff',
      title: APP_SDK_PRIVACY_DIFF_SEO_METADATA.title,
      domain: 'Mobile Release & App Store Privacy Compliance',
      audience: 'iOS/Android/Flutter/React Native CI pipelines & release managers',
      matrixGroup: 'devops-software',
      creditsPerCall: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms deterministic',
      maxPayloadBytes: 4096,
      openWorldHint: false,
      description: APP_SDK_PRIVACY_DIFF_SEO_METADATA.description,
      tags: APP_SDK_PRIVACY_DIFF_SEO_METADATA.tags,
      inputExample: APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'ios-privacyinfo-xcprivacy-podfile-ci-gate',
          title: 'Podfile.lock and PrivacyInfo.xcprivacy Release Check',
          searchIntentQuery: 'ios privacyinfo xcprivacy required reason api podfile diff checker',
          summary: 'Compare the app’s reported API use with its privacy manifest, then review tracking and store disclosures separately.',
        },
        {
          taskSlug: 'google-play-data-safety-gradle-sdk-diff',
          title: 'Android Gradle and Google Play Data Safety Diff',
          searchIntentQuery: 'google play data safety sdk privacy diff gradle pubspec api',
          summary: 'Check a new Firebase Analytics dependency against a verified Play disclosure gap. Skip Apple-only requirements.',
          payload: {
            as_of_date: '2026-12-19',
            platform: 'android',
            lockfile_format: 'gradle',
            old_sdks: [],
            new_lockfile_text: 'com.google.firebase:firebase-analytics:22.1.0=releaseRuntimeClasspath',
            current_google_play_data_safety: [],
            verified_google_play_data_types: ['Device or other IDs'],
          },
        },
      ],
    },
    {
      index: 9,
      slug: MAX_FOB_REVERSE_SEO_METADATA.slug,
      routePath: MAX_FOB_REVERSE_SEO_METADATA.routePath,
      mcpName: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
      shortLabel: '#9 Max FOB Calc',
      title: MAX_FOB_REVERSE_SEO_METADATA.title,
      domain: 'Cross-Border Pricing & Sourcing Economics',
      audience: 'Amazon/Shopify sellers, sourcing agents & ERP margin calculators',
      matrixGroup: 'trade-sourcing',
      creditsPerCall: MAX_FOB_REVERSE_SEO_METADATA.creditsPerCall,
      priceUsd: MAX_FOB_REVERSE_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<15ms deterministic',
      maxPayloadBytes: 4096,
      openWorldHint: false,
      description: MAX_FOB_REVERSE_SEO_METADATA.description,
      tags: MAX_FOB_REVERSE_SEO_METADATA.tags,
      inputExample: MAX_FOB_REVERSE_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'amazon-fba-target-margin-max-fob-solver',
          title: 'Amazon FBA Target-Margin Max FOB Price Solver ($0.03)',
          searchIntentQuery: 'reverse calculate max fob price from amazon retail margin api',
          summary: 'Find the maximum bid and minimum sales for each MOQ. Compare a counteroffer, a higher retail price and FBA resizing.',
        },
        {
          taskSlug: 'china-supplier-moq-quote-negotiation-benchmark',
          title: 'Supplier MOQ Quote Tier Benchmark & Counter-Offer Calculator',
          searchIntentQuery: 'compare supplier moq fob quotes net margin counter offer api',
          summary: 'Check whether switching freight meets the target at the same supplier price before taking a larger MOQ.',
          payload: {
            retail_price_usd: 44.99, target_net_margin_pct: 22, quantity: 1000, sellable_units: 970,
            duty_rate_pct: 12.5, chapter99_applies: true, fulfillment_fee_usd: 12.93,
            shipping_mode: 'air_freight', freight_quotes_usd: { ocean_lcl: 950, air_freight: 1750, express_air: 2450 },
            supplier_quotes: [
              { moq: 1000, quoted_fob_usd: 5.35, label: 'Planned order' },
              { moq: 2000, quoted_fob_usd: 5.05, label: 'Larger lot', freight_usd: 1490, sellable_units: 1800 },
            ],
          },
        },
      ],
    },
    {
      index: 10,
      slug: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.slug,
      routePath: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath,
      mcpName: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
      shortLabel: '#10 Entity Domain',
      title: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.title,
      domain: 'Counterparty & Vendor Risk Verification',
      audience: 'B2B buyers, marketplace trust & safety teams, procurement & compliance agents',
      matrixGroup: 'ecommerce-intel',
      creditsPerCall: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
      priceUsd: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<50ms local / <4s live RDAP+DNS',
      maxPayloadBytes: 4096,
      openWorldHint: true,
      description: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.description,
      tags: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.tags,
      inputExample: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'b2b-payee-email-rdap-domain-age-audit',
          title: 'Changed Payment Instructions and Beneficiary Check',
          searchIntentQuery: 'vendor domain age rdap payee mismatch b2b verification api',
          summary: 'Compare the beneficiary and Reply-To domain with vendor records. A bank change warrants a call to a known number.',
          inputOverride: {
            previous_verified_payee_name: 'Shenzhen BrightCore Precision Co., Ltd.',
            previous_verified_domain: 'brightcore-precision.com',
            reply_to_domain: 'brightc0re-precision.com',
            bank_details_changed: true,
          },
        },
        {
          taskSlug: 'vendor-dns-spf-dmarc-sanctions-precheck',
          title: 'Pre-Contract Vendor DNS Mail Posture & DHS/OFAC Sanctions Check',
          searchIntentQuery: 'vendor domain spf dmarc ofac uflpa consistency check api',
          summary: 'Request fresh RDAP, MX, SPF and DMARC results. Stop if required evidence is missing. No payment authorization.',
          payload: {
            website_domain: 'ietf.org', claimed_entity_name: 'Internet Engineering Task Force',
            include_live_checks: true, include_website_probe: false, require_live_evidence: true,
          },
        },
      ],
    },
    {
      index: 11,
      slug: OSS_PACKAGE_HEALTH_SEO_METADATA.slug,
      routePath: OSS_PACKAGE_HEALTH_SEO_METADATA.routePath,
      mcpName: OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName,
      shortLabel: '#11 OSS Health',
      title: OSS_PACKAGE_HEALTH_SEO_METADATA.title,
      domain: 'Software Supply Chain & Dependency Due Diligence',
      audience: 'Coding agents, DevSecOps CI gates, engineering leads & legal reviewers',
      matrixGroup: 'devops-software',
      creditsPerCall: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
      priceUsd: OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms offline / <3s live OSV+registry',
      maxPayloadBytes: 6144, // Extended reports can opt in to a 16 KiB response.
      openWorldHint: true,
      description: OSS_PACKAGE_HEALTH_SEO_METADATA.description,
      tags: OSS_PACKAGE_HEALTH_SEO_METADATA.tags,
      inputExample: OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'coding-agent-npm-slopsquat-osv-license-gate',
          title: 'npm Install Decision from Offline Evidence ($0.04)',
          searchIntentQuery: 'npm package vulnerability osv openssf commercial license audit api',
          summary: 'Compare two synthetic package snapshots against the license policy, reported advisories and maintenance evidence.',
        },
        {
          taskSlug: 'pypi-dependency-cve-copyleft-ci-audit',
          title: 'PyPI Dependency OSV Vulnerability & Copyleft CI Audit',
          searchIntentQuery: 'pypi package health security license compliance api mcp',
          summary: 'Audit installed and candidate releases together. Look for the nearest stable version that passed this check.',
          inputOverride: {
            allow_copyleft: false,
            include_live_lookup: true,
            packages: [
              { ecosystem: 'pypi', name: 'pydantic' },
              { ecosystem: 'pypi', name: 'requests', version: '2.32.0' },
              { ecosystem: 'pypi', name: 'requests', version: '2.33.0' },
            ],
          },
        },
      ],
    },
    {
      index: 12,
      slug: SHOPIFY_CATALOG_DIFF_SEO_METADATA.slug,
      routePath: SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath,
      mcpName: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
      shortLabel: '#12 Shopify Diff',
      title: SHOPIFY_CATALOG_DIFF_SEO_METADATA.title,
      domain: 'E-Commerce Competitive Intelligence & Catalog Monitoring',
      audience: 'DTC brands, pricing agents, merchandising analysts & automated store trackers',
      matrixGroup: 'ecommerce-intel',
      creditsPerCall: SHOPIFY_CATALOG_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: SHOPIFY_CATALOG_DIFF_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms snapshot / <3s live /products.json',
      maxPayloadBytes: 16384, // Includes an optional baseline. A diff alone uses at most 8 KiB.
      openWorldHint: true,
      description: SHOPIFY_CATALOG_DIFF_SEO_METADATA.description,
      tags: SHOPIFY_CATALOG_DIFF_SEO_METADATA.tags,
      inputExample: SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'shopify-competitor-price-promo-stockout-diff',
          title: 'Shopify Competitor Price Drop, Promo & Stockout Diff ($0.05)',
          searchIntentQuery: 'shopify store price change stockout diff api stateless',
          summary: 'Separate in-stock price cuts from reference-only promotions. Compare the same variants across complete snapshots.',
        },
        {
          taskSlug: 'shopify-live-catalog-snapshot-extractor',
          title: 'Shopify Storefront API Baseline for the Next Catalog Diff',
          searchIntentQuery: 'shopify products json catalog price summary api mcp',
          summary: 'Normalize a Storefront API export for replay. For a public page, replace current_products with store_domain.',
          payload: {
            include_compact_snapshot: true,
            current_products: {
              pageInfo: { hasNextPage: true, hasPreviousPage: false },
              nodes: [{
                id: 'gid://shopify/Product/100', handle: 'limited-print', title: 'Limited print',
                variants: {
                  pageInfo: { hasNextPage: false, hasPreviousPage: false },
                  nodes: [{
                    id: 'gid://shopify/ProductVariant/101', title: 'A4', availableForSale: true,
                    price: { amount: '24.00', currencyCode: 'USD' }, compareAtPrice: null,
                  }],
                },
              }],
            },
          },
        },
      ],
    },
    {
      index: 13,
      slug: SAAS_PRICING_DIFF_SEO_METADATA.slug,
      routePath: SAAS_PRICING_DIFF_SEO_METADATA.routePath,
      mcpName: SAAS_PRICING_DIFF_SEO_METADATA.mcpName,
      shortLabel: '#13 SaaS Pricing',
      title: SAAS_PRICING_DIFF_SEO_METADATA.title,
      domain: 'SaaS FinOps & Competitive Pricing Intelligence',
      audience: 'FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents',
      matrixGroup: 'ecommerce-intel',
      creditsPerCall: SAAS_PRICING_DIFF_SEO_METADATA.creditsPerCall,
      priceUsd: SAAS_PRICING_DIFF_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms snapshot / <4s live pricing URL',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: SAAS_PRICING_DIFF_SEO_METADATA.description,
      tags: SAAS_PRICING_DIFF_SEO_METADATA.tags,
      inputExample: SAAS_PRICING_DIFF_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'saas-flat-to-per-seat-hike-shrinkflation-diff',
          title: 'SaaS Flat-to-Seat Pricing Shift & Quota Shrinkflation Diff ($0.05)',
          searchIntentQuery: 'saas pricing page change detector per seat shift shrinkflation api',
          summary: 'Detect a hidden flat-workspace to per-seat shift, removed Free tier, and 50% event quota cut for a 4-seat team.',
        },
        {
          taskSlug: 'saas-html-pricing-table-baseline-extractor',
          title: 'Extract Structured SaaS Pricing Tiers from HTML/Text Snapshot',
          searchIntentQuery: 'parse saas pricing html tiers monthly annual api mcp',
          summary: 'Normalize raw pricing HTML into a structured compact snapshot ready for recurring weekly or monthly diffs.',
          payload: {
            vendor_name: 'StackPulse',
            current: {
              page_html:
                '<section><h2>Starter</h2><p>$29/month per workspace. Includes 50,000 events.</p><h2>Team</h2><p>$19/user/month billed annually ($24/month monthly). Includes 250,000 events.</p><h2>Enterprise</h2><p>Contact sales for custom pricing.</p></section>',
            },
            include_compact_snapshot: true,
          },
        },
      ],
    },
    {
      index: 14,
      slug: JOB_BOARD_VERIFY_SEO_METADATA.slug,
      routePath: JOB_BOARD_VERIFY_SEO_METADATA.routePath,
      mcpName: JOB_BOARD_VERIFY_SEO_METADATA.mcpName,
      shortLabel: '#14 Job ATS Verify',
      title: JOB_BOARD_VERIFY_SEO_METADATA.title,
      domain: 'Recruiting Verification & Remote Eligibility',
      audience: 'Job aggregators, career agents, recruiting ops & market researchers',
      matrixGroup: 'compliance-legal',
      creditsPerCall: JOB_BOARD_VERIFY_SEO_METADATA.creditsPerCall,
      priceUsd: JOB_BOARD_VERIFY_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms offline / <4s live Greenhouse/Lever/Ashby',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: JOB_BOARD_VERIFY_SEO_METADATA.description,
      tags: JOB_BOARD_VERIFY_SEO_METADATA.tags,
      inputExample: JOB_BOARD_VERIFY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'job-board-remote-worldwide-vs-us-state-drift',
          title: 'Verify Third-Party Job Listing & Hidden Remote State Limits ($0.06)',
          searchIntentQuery: 'verify job posting greenhouse lever ashby remote geo restriction api',
          summary: 'Cross-check a Worldwide Remote board claim against official ATS posting data restricting to CA/WA/NY with US work authorization.',
        },
        {
          taskSlug: 'ghost-job-official-board-absence-audit',
          title: 'Ghost-Job Official Board Absence Check Against Complete Snapshot',
          searchIntentQuery: 'ghost job checker verify official careers board api mcp',
          summary: 'Detect a stale or unconfirmed listing missing from a complete official open-roles board and surface closest open roles.',
          payload: {
            company_name: 'Northstar Data Systems',
            as_of_date: '2026-12-19',
            claimed_title: 'Staff Data Platform Architect',
            claimed_location: 'Remote - US',
            claimed_remote_scope: 'remote_country',
            official_board_complete: true,
            official_jobs_snapshot: [
              {
                job_id: 'gh-78412',
                title: 'Senior Backend Engineer',
                location: 'Remote - US Only',
                apply_url: 'https://boards.greenhouse.io/northstardata/jobs/78412',
              },
              {
                job_id: 'gh-78490',
                title: 'Product Designer',
                location: 'Hybrid - Austin, TX (3 days/week)',
                apply_url: 'https://boards.greenhouse.io/northstardata/jobs/78490',
              },
            ],
          },
        },
      ],
    },
    {
      index: 15,
      slug: AD_LANDING_DRIFT_SEO_METADATA.slug,
      routePath: AD_LANDING_DRIFT_SEO_METADATA.routePath,
      mcpName: AD_LANDING_DRIFT_SEO_METADATA.mcpName,
      shortLabel: '#15 Ad Drift',
      title: AD_LANDING_DRIFT_SEO_METADATA.title,
      domain: 'Paid Media QA & Ad-Policy Compliance',
      audience: 'Performance marketing agencies, DTC growth teams & ad-monitoring agents',
      matrixGroup: 'compliance-legal',
      creditsPerCall: AD_LANDING_DRIFT_SEO_METADATA.creditsPerCall,
      priceUsd: AD_LANDING_DRIFT_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms snapshot / <4s live landing URL',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: AD_LANDING_DRIFT_SEO_METADATA.description,
      tags: AD_LANDING_DRIFT_SEO_METADATA.tags,
      inputExample: AD_LANDING_DRIFT_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'meta-ad-price-stockout-expired-promo-audit',
          title: 'Meta/Google Ad Price, Out-of-Stock & Expired Promo Conflict Audit ($0.06)',
          searchIntentQuery: 'ad copy vs landing page price mismatch out of stock checker api',
          summary: 'Flag critical ad waste when a $39 / 40% off ad links to a $64 sold-out landing page with hidden $75 free-shipping minimum.',
        },
        {
          taskSlug: 'ad-landing-aligned-offer-preflight-check',
          title: 'Paid Ad Pre-Launch Offer Alignment Verification',
          searchIntentQuery: 'paid ads landing page promo code alignment qa api mcp',
          summary: 'Verify structured landing snapshot matches ad price, discount, visible promo code, stock status, and free shipping promise.',
          payload: {
            ad_platform: 'google',
            as_of_date: '2026-12-20',
            ad_headline: '$49 Ergonomic Mouse — 25% Off + Free Shipping',
            ad_body: 'Use code SAVE25 through 2026-12-31. In stock now.',
            landing_snapshot: {
              actual_price: 49,
              currency: 'USD',
              availability: 'in_stock',
              displayed_discount_pct: 25,
              visible_promo_codes: ['SAVE25'],
              promo_end_date: '2026-12-31',
              free_shipping_unconditional: true,
            },
          },
        },
      ],
    },
    {
      index: 16,
      slug: UNIT_PRICE_NORMALIZE_SEO_METADATA.slug,
      routePath: UNIT_PRICE_NORMALIZE_SEO_METADATA.routePath,
      mcpName: UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName,
      shortLabel: '#16 Unit Price',
      title: UNIT_PRICE_NORMALIZE_SEO_METADATA.title,
      domain: 'E-Commerce Comparison & Procurement Math',
      audience: 'Shopping agents, grocery/CPG price trackers & B2B procurement workflows',
      matrixGroup: 'trade-sourcing',
      creditsPerCall: UNIT_PRICE_NORMALIZE_SEO_METADATA.creditsPerCall,
      priceUsd: UNIT_PRICE_NORMALIZE_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<15ms deterministic / <2s live ECB FX',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: UNIT_PRICE_NORMALIZE_SEO_METADATA.description,
      tags: UNIT_PRICE_NORMALIZE_SEO_METADATA.tags,
      inputExample: UNIT_PRICE_NORMALIZE_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'grocery-multipack-oz-g-lb-unit-price-rank',
          title: 'Compare Multi-Pack oz / g / lb Coffee Offers by Landed Unit Price ($0.03)',
          searchIntentQuery: 'normalize unit price oz gram pound pack count shipping api',
          summary: 'Convert 12 oz + shipping, 2x500g twin pack, and 2 lb bulk bag into $/100g landed unit prices and detect sticker rank reversal.',
        },
        {
          taskSlug: 'cross-currency-usd-eur-gbp-unit-price-compare',
          title: 'Multi-Currency USD / EUR / GBP Standardized Unit Price Comparison',
          searchIntentQuery: 'multi currency unit price comparison ml fl oz converter api mcp',
          summary: 'Compare beverage bottles quoted in USD, EUR, and GBP across fl oz and liters with explicit FX rates to $/100ml.',
          payload: {
            target_currency: 'USD',
            target_unit: '100ml',
            fx_rates_to_target: { EUR: 1.08, GBP: 1.27 },
            items: [
              { id: 'us-6pk', title: 'Cold Brew Concentrate 6 x 12 fl oz', price: 21.99, currency: 'USD', shipping_cost: 0 },
              { id: 'eu-2l', title: 'Cold Brew Concentrate 2L Bottle', price: 16.5, currency: 'EUR', shipping_cost: 2.5 },
              { id: 'uk-750ml', title: 'Cold Brew Concentrate 750ml', price: 8.9, currency: 'GBP', shipping_cost: 1.0 },
            ],
          },
        },
      ],
    },
    {
      index: 17,
      slug: CITATION_FRESHNESS_SEO_METADATA.slug,
      routePath: CITATION_FRESHNESS_SEO_METADATA.routePath,
      mcpName: CITATION_FRESHNESS_SEO_METADATA.mcpName,
      shortLabel: '#17 Citation Check',
      title: CITATION_FRESHNESS_SEO_METADATA.title,
      domain: 'RAG Knowledge Ops & Fact Verification',
      audience: 'AI research agents, RAG knowledge-base maintainers, editorial & compliance teams',
      matrixGroup: 'devops-software',
      creditsPerCall: CITATION_FRESHNESS_SEO_METADATA.creditsPerCall,
      priceUsd: CITATION_FRESHNESS_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<25ms offline / <5s bounded parallel live fetch',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: CITATION_FRESHNESS_SEO_METADATA.description,
      tags: CITATION_FRESHNESS_SEO_METADATA.tags,
      inputExample: CITATION_FRESHNESS_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'rag-citation-link-rot-quote-number-drift-batch',
          title: 'Batch RAG Citation Link-Rot, Quote & Number Drift Verifier ($0.05)',
          searchIntentQuery: 'rag citation link rot quote fact drift verifier api mcp',
          summary: 'Verify fresh quotes, detect deprecated pricing figures ($29 -> $49), and isolate HTTP 404 dead citations in one call.',
        },
        {
          taskSlug: 'editorial-canonical-redirect-paywall-audit',
          title: 'Detect Paywalled & Cross-Domain Redirected Source Citations',
          searchIntentQuery: 'check citation canonical redirect paywall broken link api',
          summary: 'Flag off-domain redirects and paywall/access blocks before an AI summary or compliance document relies on stale citations.',
          payload: {
            include_live_fetch: false,
            citations: [
              {
                id: 'cit-paywall',
                url: 'https://journal.example.org/2026-report',
                claimed_title: '2026 Annual Market Report',
                expected_quote: 'global shipments grew 14%',
                current_http_status: 403,
              },
              {
                id: 'cit-redirect',
                url: 'https://oldbrand.example.com/policy',
                current_final_url: 'https://acquired.example.net/legal-archive',
                claimed_title: 'OldBrand Refund Policy',
                expected_quote: '30-day no-questions-asked refund',
                current_http_status: 200,
                current_text: 'This policy has been superseded and archived. Contact support for terms.',
              },
            ],
          },
        },
      ],
    },
    {
      index: 18,
      slug: LOCAL_HOURS_HOLIDAY_SEO_METADATA.slug,
      routePath: LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath,
      mcpName: LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName,
      shortLabel: '#18 Store Hours',
      title: LOCAL_HOURS_HOLIDAY_SEO_METADATA.title,
      domain: 'Local Business Operations & Travel Verification',
      audience: 'Local directory QA teams, field logistics dispatchers & travel/concierge agents',
      matrixGroup: 'ecommerce-intel',
      creditsPerCall: LOCAL_HOURS_HOLIDAY_SEO_METADATA.creditsPerCall,
      priceUsd: LOCAL_HOURS_HOLIDAY_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<15ms offline / <3s live venue or official holiday calendar',
      maxPayloadBytes: 8192,
      openWorldHint: true,
      description: LOCAL_HOURS_HOLIDAY_SEO_METADATA.description,
      tags: LOCAL_HOURS_HOLIDAY_SEO_METADATA.tags,
      inputExample: LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'store-hours-google-maps-christmas-holiday-audit',
          title: 'Official Store Hours vs. Map Listing & US Holiday Risk Check ($0.03)',
          searchIntentQuery: 'compare official store hours vs google maps public holiday api',
          summary: 'Catch Friday/Sunday hours conflicts between official website and map listing, plus unconfirmed Christmas Day holiday risk.',
        },
        {
          taskSlug: 'localbusiness-jsonld-schedule-consistency-check',
          title: 'Extract LocalBusiness JSON-LD Hours & Check Regular Weekday',
          searchIntentQuery: 'extract openingHoursSpecification json-ld store hours verify api mcp',
          summary: 'Parse OpeningHoursSpecification JSON-LD directly from official HTML and verify consistency against map hours.',
          payload: {
            business_name: 'Cedar Street Bakery',
            country_code: 'US',
            target_date: '2026-10-14',
            official_page_html:
              '<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Bakery","name":"Cedar Street Bakery","openingHoursSpecification":[{"@type":"OpeningHoursSpecification","dayOfWeek":["Monday","Tuesday","Wednesday","Thursday","Friday"],"opens":"07:00","closes":"17:00"}]}</script></head><body></body></html>',
            map_hours: {
              mon: '07:00-17:00',
              tue: '07:00-17:00',
              wed: '07:00-17:00',
              thu: '07:00-17:00',
              fri: '07:00-17:00',
            },
            use_live_holiday_api: false,
          },
        },
      ],
    },
    {
      index: 19,
      slug: SERP_INTENT_OVERLAP_SEO_METADATA.slug,
      routePath: SERP_INTENT_OVERLAP_SEO_METADATA.routePath,
      mcpName: SERP_INTENT_OVERLAP_SEO_METADATA.mcpName,
      shortLabel: '#19 SERP Overlap',
      title: SERP_INTENT_OVERLAP_SEO_METADATA.title,
      domain: 'SEO Architecture & Content Operations',
      audience: 'SEO platforms, programmatic content pipelines & growth marketing agents',
      matrixGroup: 'ecommerce-intel',
      creditsPerCall: SERP_INTENT_OVERLAP_SEO_METADATA.creditsPerCall,
      priceUsd: SERP_INTENT_OVERLAP_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<15ms offline / optional web comparison subject to provider latency',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: SERP_INTENT_OVERLAP_SEO_METADATA.description,
      tags: SERP_INTENT_OVERLAP_SEO_METADATA.tags,
      inputExample: SERP_INTENT_OVERLAP_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'serp-keyword-merge-vs-split-clustering-matrix',
          title: 'Batch SERP URL Overlap & Merge vs. Split Page Clustering ($0.04)',
          searchIntentQuery: 'serp overlap keyword clustering merge split cannibalization api',
          summary: 'Strip utm/gclid tracking noise, cluster synonymous tariff keywords into one page, and split FBA box limits into a dedicated page.',
        },
        {
          taskSlug: 'serp-small-sample-abstention-guard-check',
          title: 'SERP Clustering with Minimum-Sample Abstention Guard',
          searchIntentQuery: 'serp intent overlap jaccard abstention seo api mcp',
          summary: 'Demonstrate safe INSUFFICIENT_SAMPLE abstention when scraped SERP URL lists fall below min_urls_per_query.',
          payload: {
            merge_threshold: 0.35,
            split_threshold: 0.1,
            min_urls_per_query: 5,
            queries: [
              { keyword: 'b2b vendor audit', urls: ['https://example.com/a', 'https://example.com/b'] },
              { keyword: 'supplier risk check', urls: ['https://example.com/a', 'https://example.com/c'] },
            ],
          },
        },
      ],
    },
    {
      index: 20,
      slug: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.slug,
      routePath: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.routePath,
      mcpName: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName,
      shortLabel: '#20 Topic Echo',
      title: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.title,
      domain: 'Content Research & Social Listening',
      audience: 'Creator workflows, product research teams, social listening & editorial agents',
      matrixGroup: 'ecommerce-intel',
      creditsPerCall: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.creditsPerCall,
      priceUsd: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.priceUsd,
      upstreamCostCapUsd: 0,
      latencyTarget: '<20ms offline / optional social samples subject to provider latency',
      maxPayloadBytes: 12288,
      openWorldHint: true,
      description: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.description,
      tags: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.tags,
      inputExample: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.inputExample as unknown as Record<string, unknown>,
      scenarios: [
        {
          taskSlug: 'cross-platform-reddit-youtube-tiktok-topic-echo',
          title: 'Reddit, YouTube and TikTok Topic Repetition Check ($0.04)',
          searchIntentQuery: 'cross platform topic validation reddit youtube tiktok dedup api',
          summary: 'Remove duplicate threads and check how many platforms have more than one independent mention per topic.',
        },
        {
          taskSlug: 'auto-discover-recurring-multi-platform-topics',
          title: 'Auto-Discover Recurring Multi-Platform Terms Without Predefined Topics',
          searchIntentQuery: 'auto cluster recurring topics across social platforms api mcp',
          summary: 'Pass raw cross-platform titles without predefined topic aliases to surface recurring themes appearing on 2+ platforms.',
          payload: {
            min_platforms_for_echo: 2,
            items: [
              { platform: 'reddit', title: 'USB-C thermal throttling on aluminum docks', engagement: 310 },
              { platform: 'youtube', title: 'Testing USB-C dock thermal throttling under 100W load', engagement: 14000 },
              { platform: 'tiktok', title: 'Minimalist white desk aesthetic tour', engagement: 52000 },
            ],
          },
        },
      ],
    },
  ];

  for (const tool of catalog) {
    const additions = existingScenarios[tool.index];
    if (additions) {
      tool.scenarios = [...tool.scenarios, ...additions.map(s => toPreset(tool.slug, s))];
    }
  }
  return [...catalog, ...productCatalog];
}

export function getStudioToolBySlug(slug: string, config?: AppConfig): StudioToolCatalogEntry | undefined {
  const clean = slug.trim().toLowerCase();
  return getStudioToolCatalog(config).find((t) => t.slug === clean);
}

export function getStudioToolByMcpName(mcpName: string, config?: AppConfig): StudioToolCatalogEntry | undefined {
  const clean = mcpName.trim();
  return getStudioToolCatalog(config).find((t) => t.mcpName === clean);
}
