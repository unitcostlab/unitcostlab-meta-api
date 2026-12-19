import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown, webSeo } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import {
  APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
  PROMO_PRICE_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
  US_JOB_POSTING_INPUT_JSON_SCHEMA,
} from '../shells/monid-connector.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../tools/promo-price-compliance/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../tools/us-job-posting-compliance/schema.js';
import { CHECKOUT_JS, FAVICON_SVG, OG_CARD_SVG, PORTAL_CSS, PORTAL_JS } from './assets.js';
import { renderDocsMarkdown, renderHomeMarkdown, renderPricingMarkdown } from './markdown.js';
import { computePortalShowcase, type PortalShowcaseData } from './presets.js';
import {
  renderCheckoutSuccessPage,
  renderDocsPage,
  renderHomePage,
  renderPricingPage,
} from './render.js';

const PORTAL_CSP =
  "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'";

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
const PUBLIC_HTML_CACHE = 'no-cache';

function buildHtmlResponse(
  html: string,
  cacheControl: string,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': cacheControl,
      'Content-Security-Policy': PORTAL_CSP,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...extraHeaders,
    },
  });
}

export function registerPortalRoutes<E extends Env>(
  app: Hono<E>,
  runtime: AppRuntime,
  buildRootDiscoveryJson: () => Record<string, unknown>,
): void {
  const { config, htsStore, sanctionsStore } = runtime;
  const origin = webGeo.normalizeOrigin(config.publicBaseUrl);

  // Precompute deterministic golden presets & 8-endpoint workbench showcase once at startup (zero external I/O)
  let showcaseCache: PortalShowcaseData | null = null;
  let showcaseInFlight: Promise<PortalShowcaseData> | null = null;

  const ensureShowcase = async (): Promise<PortalShowcaseData> => {
    if (showcaseCache) return showcaseCache;
    if (!showcaseInFlight) {
      showcaseInFlight = computePortalShowcase(runtime)
        .then((items) => {
          showcaseCache = items;
          return items;
        })
        .catch((err) => {
          showcaseInFlight = null;
          throw err;
        });
    }
    return showcaseInFlight;
  };

  void ensureShowcase().catch(() => undefined);

  // Single clean User-agent: * group via @website/seo origin/path validation + explicit Allow & Content-Signal
  const baseRobotsLines = webSeo
    .robots(origin, ['/metrics', '/webhooks/', '/checkout/'], {
      sitemaps: ['/sitemap.xml'],
    })
    .trimEnd()
    .split('\n');
  const robotsSitemapLines = baseRobotsLines.filter((line) => line.startsWith('Sitemap:'));
  const robotsRuleLines = baseRobotsLines.filter((line) => !line.startsWith('Sitemap:'));
  const robotsTxt = `${[
    ...robotsRuleLines,
    'Allow: /openapi.json',
    'Allow: /monid-connector.json',
    'Allow: /llms.txt',
    'Allow: /.well-known/webmcp.json',
    'Content-Signal: search=yes, ai-input=yes, ai-train=no',
    ...robotsSitemapLines,
  ].join('\n')}\n`;

  const sitemapXml = webSeo.sitemap(origin, [
    { path: '/', changefreq: 'weekly', priority: 1.0 },
    { path: '/docs', changefreq: 'weekly', priority: 0.9 },
    { path: '/pricing', changefreq: 'weekly', priority: 0.9 },
  ]);

  const llmsTxt = webGeo.renderLlmsTxt({
    origin,
    title: 'UnitCostLab Meta-API Studio',
    summary: [
      'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends sharing one prepaid credit ledger, one Remote MCP gateway (/mcp), and a strict HTTP 400/429/503 = $0.00 zero-charge contract.',
      `Eight live v1.3 production APIs span Cross-Border Trade & Customs (USITC ${htsStore.meta.releaseName}, ${htsStore.meta.recordCount.toLocaleString('en-US')} rows), Parcel Logistics & Fulfillment, Product Safety & Marketplace Compliance, Supply-Chain Due Diligence (${sanctionsStore.totalEntries.toLocaleString('en-US')} DHS/OFAC rows), Quality Assurance & Lab Forensics (live openFDA), HR & Recruiting Compliance, E-Commerce Pricing & Consumer Law, and Mobile Release & App Store Privacy Compliance.`,
      'Pay strictly on HTTP 200 (1 credit = $0.01 list; 12 credits = $0.12 list for #1–#3, #6–#8; 24 credits = $0.24 list for #4–#5); HTTP 400/401/402/413/429/503 are always $0.00.',
    ],
    citationRule:
      'Cite active USITC schedule version, US ITA AD/CVD snapshot, 2026 FBA/UPS/FedEx rules, 2026-07-08 CPSC eFiling rules, DHS/OFAC sanctions snapshot, live openFDA, US pay transparency statutes, EU Omnibus / UK DMCC / US FTC pricing rules, and Apple/Google SDK privacy catalogs directly from /healthz or tool responses.',
    sections: [
      {
        heading: 'Eight Live Production APIs & MCP Tools (v1.3)',
        items: [
          {
            title: '#1 CN-US Landed Cost, Tariff & AD/CVD Radar (v1.2)',
            url: TOOL_SEO_METADATA.routePath,
            description:
              'POST (12 credits / $0.12) · Domain: Cross-Border Trade & Customs · Built for: Sourcing agents, ERP pricing engines & US importers · MCP: calculate_cn_us_landed_cost · 2026 HTSUS + Sec 301/232 + CBP FY2027 MPF/HMF + R03/R04 + US ITA AD/CVD & UFLPA radar.',
          },
          {
            title: '#2 Packaging Fee-Cliff Reverse Optimizer',
            url: PACKAGING_CLIFF_SEO_METADATA.routePath,
            description:
              'POST (12 credits / $0.12) · Domain: Parcel Logistics & Fulfillment · Built for: Amazon FBA sellers, 3PL optimizers & packaging engineers · MCP: check_packaging_fee_cliff · 2026 US FBA size tiers & UPS/FedEx AHS/LPS reverse mm trim with bulge tolerance & weight-lock guard.',
          },
          {
            title: '#3 US Product Compliance, CPSC eFiling & Listing Copy Linter (v1.1)',
            url: COMPLIANCE_GUARD_SEO_METADATA.routePath,
            description:
              'POST (12 credits / $0.12) · Domain: Product Safety & Marketplace Compliance · Built for: Catalog QA pipelines, compliance teams & listing agents · MCP: check_us_product_compliance · 2026-07-08 CPSC eFiling, CPC/GCC/Reese’s Law/FCC/UN38.3/MoCRA docs, EPA FIFRA / FDA / FTC / CA Prop 65 copy linter, Amazon TCG trap & CPSC recalls.',
          },
          {
            title: '#4 China Supplier Audit (UFLPA / OFAC + R13)',
            url: SUPPLIER_AUDIT_SEO_METADATA.routePath,
            description:
              'POST (24 credits / $0.24) · Domain: Supply-Chain Due Diligence · Built for: Procurement agents, risk officers & B2B sourcing platforms · MCP: audit_china_supplier · Official DHS UFLPA & OFAC SDN screening (<5ms), GB 32100 USCC validator, 14 China industrial belts & R13 proxy-export protocol.',
          },
          {
            title: '#5 UL / FCC / FDA / CPSC Certificate & Lab Fraud Verification',
            url: CERT_LAB_VERIFY_SEO_METADATA.routePath,
            description:
              'POST (24 credits / $0.24) · Domain: Quality Assurance & Lab Forensics · Built for: Marketplace gatekeepers, hardware importers & QA auditors · MCP: verify_product_cert_and_lab · Live official openFDA verification, UL cell-vs-end-product scope fraud, FCC SDoC/Covered List/25-27 lab scrutiny, CPSC/CNAS traps & OEM mismatch detection.',
          },
          {
            title: '#6 US Multi-State Job Posting & Pay Transparency Checker',
            url: US_JOB_POSTING_SEO_METADATA.routePath,
            description:
              'POST (12 credits / $0.12) · Domain: HR & Recruiting Compliance · Built for: ATS workflows, HR ops teams & multi-state job-board syndication agents · MCP: check_us_job_posting_compliance · Audits US state/local pay transparency mandates (CA, CO, NY, NYC, WA, DE 2027, etc.) & detects ATS-to-job-board pay/benefits drift without falsely claiming illegality.',
          },
          {
            title: '#7 EU Omnibus / UK DMCC / US FTC Promo Price Checker',
            url: PROMO_PRICE_SEO_METADATA.routePath,
            description:
              'POST (12 credits / $0.12) · Domain: E-Commerce Pricing & Consumer Law · Built for: DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents · MCP: check_promo_price_compliance · Computes per-channel 30-day statutory lowest prior price & max legal discount % under EU Omnibus Art. 6a (Aldi Süd C-330/23), UK DMCC & US FTC/CA § 17501.',
          },
          {
            title: '#8 Mobile App SDK Privacy Manifest & Store Diff',
            url: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
            description:
              'POST (12 credits / $0.12) · Domain: Mobile Release & App Store Privacy Compliance · Built for: iOS/Android/Flutter/React Native CI pipelines & release managers · MCP: check_app_sdk_privacy_diff · Diffs Podfile.lock / Gradle / pubspec.lock / package.json to flag Apple PrivacyInfo.xcprivacy, Required Reason APIs, ATT triggers & Apple vs. Google Play declaration gaps.',
          },
          {
            title: 'Meta-API Studio & Unified Multi-API Workbench',
            url: '/',
            description: '10 live server-computed samples across all 8 endpoints, code snippets & dual-group catalog (supports Accept: text/markdown)',
          },
          {
            title: 'API & MCP Reference (v1.3)',
            url: '/docs',
            description: 'Schemas, per-endpoint domain & audience notes, zero-charge status contract, and /mcp JSON-RPC examples for all 8 APIs',
          },
          {
            title: 'Pricing & Four Settlement Channels',
            url: '/pricing',
            description: 'Prepaid Stripe credit packs ($10 / $49 / $199), Apify PPE, Monid, and x402 Base USDC across all 8 APIs',
          },
          {
            title: 'OpenAPI 3.1 Specification',
            url: '/openapi.json',
            description: 'Machine-readable schema for all 8 POST endpoints, /v1/account/balance, and /health',
          },
          {
            title: 'Monid Provider Connector Manifest',
            url: '/monid-connector.json',
            description: '8-tool agent marketplace manifest with charge_on_200_only billing policy',
          },
          {
            title: 'WebMCP Tool Manifest',
            url: '/.well-known/webmcp.json',
            description: 'Read-only WebMCP tool declarations for all 8 paid tools + balance + health (10 tools)',
          },
        ],
      },
    ],
    optional: [
      {
        title: 'UnitCostLab Human Tariff & Margin Calculator',
        url: 'https://unitcostlab.com/tariff-margin',
        description: 'Interactive browser calculator for human sourcing teams on unitcostlab.com',
      },
    ],
  });

  const webMcpManifest = webGeo.buildWebMcpManifest({
    siteName: 'UnitCostLab Meta-API Studio',
    origin,
    tools: [
      {
        name: TOOL_SEO_METADATA.mcpName,
        description: TOOL_SEO_METADATA.description,
        endpoint: TOOL_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(CN_US_LANDED_COST_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: PACKAGING_CLIFF_SEO_METADATA.mcpName,
        description: PACKAGING_CLIFF_SEO_METADATA.description,
        endpoint: PACKAGING_CLIFF_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
        description: COMPLIANCE_GUARD_SEO_METADATA.description,
        endpoint: COMPLIANCE_GUARD_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
        description: SUPPLIER_AUDIT_SEO_METADATA.description,
        endpoint: SUPPLIER_AUDIT_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
        description: CERT_LAB_VERIFY_SEO_METADATA.description,
        endpoint: CERT_LAB_VERIFY_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(CERT_LAB_VERIFY_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: US_JOB_POSTING_SEO_METADATA.mcpName,
        description: US_JOB_POSTING_SEO_METADATA.description,
        endpoint: US_JOB_POSTING_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(US_JOB_POSTING_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: PROMO_PRICE_SEO_METADATA.mcpName,
        description: PROMO_PRICE_SEO_METADATA.description,
        endpoint: PROMO_PRICE_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(PROMO_PRICE_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
        description: APP_SDK_PRIVACY_DIFF_SEO_METADATA.description,
        endpoint: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
        method: 'POST',
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA)) as Record<string, unknown>,
      },
      {
        name: 'check_account_balance',
        description: 'Check remaining prepaid Stripe API credits using Authorization: Bearer ama_live_... (always free).',
        endpoint: '/v1/account/balance',
        method: 'GET',
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'check_service_health',
        description: 'Inspect service readiness, active USITC HTSUS release metadata, and DHS/OFAC sanctions snapshot count.',
        endpoint: '/healthz',
        method: 'GET',
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
      },
    ],
  });

  // --- Immutable Compiled Static Assets ---
  app.get('/assets/portal.css', (c) => {
    c.header('Content-Type', 'text/css; charset=utf-8');
    c.header('Cache-Control', IMMUTABLE_CACHE);
    return c.body(PORTAL_CSS);
  });

  app.get('/assets/portal.js', (c) => {
    c.header('Content-Type', 'application/javascript; charset=utf-8');
    c.header('Cache-Control', IMMUTABLE_CACHE);
    return c.body(PORTAL_JS);
  });

  app.get('/assets/checkout.js', (c) => {
    c.header('Content-Type', 'application/javascript; charset=utf-8');
    c.header('Cache-Control', IMMUTABLE_CACHE);
    return c.body(CHECKOUT_JS);
  });

  app.get('/assets/og-card.svg', (c) => {
    c.header('Content-Type', 'image/svg+xml; charset=utf-8');
    c.header('Cache-Control', IMMUTABLE_CACHE);
    return c.body(OG_CARD_SVG);
  });

  app.get('/favicon.ico', (c) => {
    c.header('Content-Type', 'image/svg+xml; charset=utf-8');
    c.header('Cache-Control', IMMUTABLE_CACHE);
    return c.body(FAVICON_SVG);
  });

  // --- SEO / GEO / WebMCP Discovery Endpoints ---
  app.get('/robots.txt', (c) => {
    c.header('Content-Type', 'text/plain; charset=utf-8');
    c.header('Cache-Control', PUBLIC_HTML_CACHE);
    return c.body(robotsTxt);
  });

  app.get('/sitemap.xml', (c) => {
    c.header('Content-Type', 'application/xml; charset=utf-8');
    c.header('Cache-Control', PUBLIC_HTML_CACHE);
    return c.body(sitemapXml);
  });

  app.get('/llms.txt', (c) => {
    c.header('Content-Type', 'text/plain; charset=utf-8');
    c.header('Cache-Control', PUBLIC_HTML_CACHE);
    return c.body(llmsTxt);
  });

  app.get('/.well-known/webmcp.json', (c) => {
    c.header('Cache-Control', PUBLIC_HTML_CACHE);
    return c.json(webMcpManifest);
  });

  app.get('/.well-known/mcp-registry-auth', (c) => {
    const record = process.env.MCP_REGISTRY_AUTH_RECORD?.trim();
    if (!record) return c.text('Not Found', 404);
    c.header('Content-Type', 'text/plain; charset=utf-8');
    c.header('Cache-Control', PUBLIC_HTML_CACHE);
    return c.body(record);
  });

  // --- Three-Way Content Negotiation on GET / ---
  app.get('/', async (c) => {
    const forceJson = c.req.query('format') === 'json';
    const accept = c.req.header('accept') || '';
    const wantsMd = !forceJson && webMarkdown.wantsMarkdown(accept);
    const wantsHtml = !forceJson && /\btext\/html\b/i.test(accept);

    if (!wantsHtml && !wantsMd) {
      c.header('Vary', 'Accept');
      return c.json(buildRootDiscoveryJson());
    }

    const showcase = await ensureShowcase();
    const htmlRes = buildHtmlResponse(renderHomePage(runtime, showcase), PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderHomeMarkdown(runtime, showcase),
    });
  });

  app.get('/docs', (c) => {
    const htmlRes = buildHtmlResponse(renderDocsPage(runtime), PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderDocsMarkdown(runtime),
    });
  });

  app.get('/pricing', (c) => {
    const htmlRes = buildHtmlResponse(renderPricingPage(runtime), PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderPricingMarkdown(runtime),
    });
  });

  app.get('/checkout/success', (c) => {
    const sessionId = c.req.query('session_id') || '';
    return buildHtmlResponse(renderCheckoutSuccessPage(runtime, sessionId), 'no-store', {
      'X-Robots-Tag': 'noindex, nofollow',
    });
  });
}
