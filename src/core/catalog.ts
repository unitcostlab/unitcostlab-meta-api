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

export type MatrixGroupId =
  | 'trade-sourcing'
  | 'compliance-legal'
  | 'devops-software'
  | 'ecommerce-intel';

export interface MatrixScenarioPreset {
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
    title: 'Trade, Tariffs & Sourcing Economics',
    subtitle: 'USITC tariffs, reverse FOB negotiation, parcel cliffs, supplier & lab forensics',
  },
  'compliance-legal': {
    title: 'Cross-Border, HR & Retail Compliance',
    subtitle: 'CPSC eFiling, listing copy linting, US pay transparency drift & EU Omnibus pricing',
  },
  'devops-software': {
    title: 'DevSecOps & Mobile Release CI Gates',
    subtitle: 'App SDK privacy manifests, npm/PyPI OSV vulnerabilities & commercial license checks',
  },
  'ecommerce-intel': {
    title: 'E-Commerce Catalog & Counterparty Intelligence',
    subtitle: 'Stateless Shopify catalog diffs & B2B entity/payee/RDAP domain consistency audits',
  },
};

export function getStudioToolCatalog(config?: AppConfig): StudioToolCatalogEntry[] {
  const landedPrice = config?.endpointPriceUsd ?? TOOL_SEO_METADATA.priceUsd;
  const supplierPrice = config?.supplierAudit.priceUsd ?? SUPPLIER_AUDIT_SEO_METADATA.priceUsd;
  const certPrice = config?.certVerify.priceUsd ?? CERT_LAB_VERIFY_SEO_METADATA.priceUsd;

  return [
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
          inputOverride: {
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
          summary: 'Detect >30in second-longest-side and cubic-volume AHS/LPS cliffs across US carrier zones.',
          inputOverride: {
            length_in: 33,
            width_in: 30.5,
            height_in: 12,
            unit_weight_lb: 18,
            channels: ['ups_ground', 'fedex_ground'],
            zone: '5_6',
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
          summary: 'Check entry_route and entry_date. Standard imports switch on July 8, 2026, FTZ withdrawals on Jan 8, 2027. Reference needs three IDs, Full PGA needs seven fields.',
          inputOverride: {
            product_description: 'Electric ride on toy for young children', target_audience: 'children_under_12',
            entry_date: '2027-01-08', entry_route: 'ftz_withdrawal', pga_mode: 'reference',
            pga_fields: ['certifier_id', 'product_id'], include_cpsc_recalls: false,
          },
        },
        {
          taskSlug: 'amazon-listing-epa-fda-prop65-linter',
          title: 'Amazon Listing Copy Linter (EPA FIFRA, FDA, FTC & CA Prop 65)',
          searchIntentQuery: 'amazon listing compliance linter epa fifra fda prop 65 api',
          summary: 'Pre-publish deterministic lint catching pesticide, disease, UL, Made-in-USA, and Prop 65 copy traps.',
          inputOverride: {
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
      upstreamCostCapUsd: 0.04,
      latencyTarget: '<50ms local snapshot',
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
          summary: 'Screen the seller, beneficiary_name, exporter_name and manufacturer_name. Check payment_review.action and the dated DHS and OFAC matches before a deposit.',
          inputOverride: { supplier_name: '三河市戎邦光电设备股份有限公司', provided_bol_count: 1 },
        },
        {
          taskSlug: 'china-uscc-factory-vs-trader-verification',
          title: 'China GB 32100 USCC & Factory vs. Trading Company Audit',
          searchIntentQuery: 'china uscc checksum validator factory vs trading company api',
          summary: 'Validate 18-char GB 32100 USCC modulo-31 checksum, 14 industrial belts, and R13 proxy-export rules.',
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
          summary: 'Catch cell-only UL certs used for finished power banks, FCC SDoC RF violations & FCC 25-27 lab risk.',
        },
        {
          taskSlug: 'openfda-510k-establishment-cross-check',
          title: 'Live openFDA 510(k) & Establishment Registration Cross-Check',
          searchIntentQuery: 'openfda 510k registration verification api mcp',
          summary: 'Check registration_link, product code and model together. A registration and a clearance can both exist without being linked.',
          inputOverride: {
            product_type: 'Medical device',
            fda_registration_number: '3013300026',
            fda_510k_number: 'K193632',
            fda_product_code: 'DRF',
            product_model: 'LassoStar',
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
          summary: 'Check the highest whole-cent bid and the cost of going one cent higher. Test an FBA resize including tooling.',
        },
        {
          taskSlug: 'china-supplier-moq-quote-negotiation-benchmark',
          title: 'Supplier MOQ Quote Tier Benchmark & Counter-Offer Calculator',
          searchIntentQuery: 'compare supplier moq fob quotes net margin counter offer api',
          summary: 'Compare tier quotes at their own freight and sell-through assumptions. Check whether a larger MOQ ties up too much cash.',
          payload: {
            retail_price_usd: 44.99, target_net_margin_pct: 22, quantity: 1000, sellable_units: 970,
            duty_rate_pct: 12.5, chapter99_applies: true, fulfillment_fee_usd: 12.93,
            shipping_mode: 'ocean_lcl', freight_quotes_usd: { ocean_lcl: 950, air_freight: 1750, express_air: 2450 },
            supplier_quotes: [
              { moq: 1000, quoted_fob_usd: 5.80, label: 'Planned order' },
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
          summary: 'Compare the new beneficiary with verified records. A bank change warrants a call to a known number.',
          inputOverride: {
            previous_verified_payee_name: 'Shenzhen BrightCore Precision Co., Ltd.',
            previous_verified_domain: 'brightcore-precision.com',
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
      maxPayloadBytes: 16384, // 6 KiB compact target. Preserve per-package evidence for large batches.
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
          summary: 'Check a pinned Python release and a registry default against PyPI, OSV and repository-level OpenSSF evidence.',
          inputOverride: {
            allow_copyleft: false,
            include_live_lookup: true,
            packages: [
              { ecosystem: 'pypi', name: 'pydantic' },
              { ecosystem: 'pypi', name: 'requests', version: '2.32.0' },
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
  ];
}

export function getStudioToolBySlug(slug: string, config?: AppConfig): StudioToolCatalogEntry | undefined {
  const clean = slug.trim().toLowerCase();
  return getStudioToolCatalog(config).find((t) => t.slug === clean);
}

export function getStudioToolByMcpName(mcpName: string, config?: AppConfig): StudioToolCatalogEntry | undefined {
  const clean = mcpName.trim();
  return getStudioToolCatalog(config).find((t) => t.mcpName === clean);
}
