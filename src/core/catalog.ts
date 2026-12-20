import type { AppConfig } from '../config.js';
import { toPreset } from '../products/define.js';
import { existingScenarios } from '../products/existing.js';
import { purchasePresets } from '../products/purchase-presets.js';
import { products } from '../products/registry.js';
import { verticalPresets } from '../products/vertical-presets.js';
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
    subtitle: 'US tariff schedules, import costs, China supplier checks and lab verification',
  },
  'compliance-legal': {
    title: 'Compliance, Identity & Public Alerts',
    subtitle: 'CPSC product checks, VAT and LEI records, employer ATS listings and US weather alerts',
  },
  'devops-software': {
    title: 'Software, Mobile & Research',
    subtitle: 'Package security, App Store reviews, web citations, academic DOIs and AI crawler access',
  },
  'ecommerce-intel': {
    title: 'Market, Pricing & Business Identity',
    subtitle: 'Shopify catalogs, SaaS pricing, vendor domains and store hours',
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
