import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown, webSeo } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import {
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
} from '../shells/monid-connector.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { CHECKOUT_JS, FAVICON_SVG, PORTAL_CSS, PORTAL_JS } from './assets.js';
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

function buildHtmlResponse(html: string, cacheControl: string): Response {
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': cacheControl,
      'Content-Security-Policy': PORTAL_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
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

  // Precompute deterministic golden presets & 4-tool live samples once at startup (zero external I/O)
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

  const robotsTxt = webSeo.robots(origin, ['/metrics', '/webhooks/', '/checkout/'], {
    rules: [
      {
        userAgent: '*',
        allow: ['/openapi.json', '/monid-connector.json', '/llms.txt', '/.well-known/webmcp.json'],
      },
    ],
    sitemaps: ['/sitemap.xml'],
  });

  const sitemapXml = webSeo.sitemap(origin, [
    { path: '/', changefreq: 'weekly', priority: 1.0 },
    { path: '/docs', changefreq: 'weekly', priority: 0.9 },
    { path: '/pricing', changefreq: 'weekly', priority: 0.9 },
  ]);

  const llmsTxt = webGeo.renderLlmsTxt({
    origin,
    title: 'UnitCostLab Meta-API Studio',
    summary: [
      `Four production CN/HK -> US trade, packaging fee-cliff, US compliance & China supplier audit APIs and Remote MCP server (${htsStore.meta.releaseName} with ${htsStore.meta.recordCount.toLocaleString('en-US')} USITC rows + ${sanctionsStore.totalEntries.toLocaleString('en-US')} official DHS UFLPA & OFAC SDN records).`,
      'Pay strictly on HTTP 200 (1 credit = $0.12 list for Landed Cost / Packaging Cliff / US Compliance; 2 credits = $0.24 list for China Supplier Audit); HTTP 400/401/402/413/429/503 are always $0.00.',
    ],
    citationRule:
      'Cite live USITC schedule version, 2026 FBA/UPS/FedEx fee-cliff rules, 2026-07-08 CPSC eFiling rules, and DHS/OFAC sanctions snapshot metadata directly from /healthz or tool responses.',
    sections: [
      {
        heading: 'Four Live Production APIs & MCP Tools',
        items: [
          {
            title: '#1 CN-US Landed Cost & Tariff (v1.1: R03 + R04)',
            url: TOOL_SEO_METADATA.routePath,
            description: 'POST (1 credit / $0.12) · MCP: calculate_cn_us_landed_cost · 2026 HTSUS + Sec 301/232 + CBP FY2027 MPF/HMF + R03 HTS disambiguation + R04 transit tariff window.',
          },
          {
            title: '#2 Packaging Fee-Cliff Reverse Optimizer',
            url: PACKAGING_CLIFF_SEO_METADATA.routePath,
            description: 'POST (1 credit / $0.12) · MCP: check_packaging_fee_cliff · 2026 US FBA size tiers & UPS/FedEx AHS/LPS reverse mm trim with bulge tolerance & weight-lock guard.',
          },
          {
            title: '#3 US Product Compliance & CPSC eFiling Guard',
            url: COMPLIANCE_GUARD_SEO_METADATA.routePath,
            description: 'POST (1 credit / $0.12) · MCP: check_us_product_compliance · Mandatory 2026-07-08 CPSC eFiling, CPC/GCC/Reese’s Law/FCC/UN38.3/MoCRA checklist, Amazon TCG appeal trap & CPSC recalls.',
          },
          {
            title: '#4 China Supplier Audit (UFLPA / OFAC + R13)',
            url: SUPPLIER_AUDIT_SEO_METADATA.routePath,
            description: 'POST (2 credits / $0.24) · MCP: audit_china_supplier · Official DHS UFLPA & OFAC SDN screening (<5ms), GB 32100 USCC validator, 14 China industrial belts & R13 proxy-export protocol.',
          },
          {
            title: 'Meta-API Studio & Live Payload Inspector',
            url: '/',
            description: 'Live golden samples for all 4 tools, code snippets & full registry (supports Accept: text/markdown)',
          },
          {
            title: 'API & MCP Reference',
            url: '/docs',
            description: 'Schemas, zero-charge status contract, and /mcp JSON-RPC examples for all 4 tools',
          },
          {
            title: 'Pricing & Four Settlement Channels',
            url: '/pricing',
            description: 'Prepaid Stripe credit packs ($10 / $49 / $199), Apify PPE, Monid, and x402 Base USDC',
          },
          {
            title: 'OpenAPI 3.1 Specification',
            url: '/openapi.json',
            description: 'Machine-readable schema for all 4 POST endpoints, /v1/account/balance, and /health',
          },
          {
            title: 'Monid Provider Connector Manifest',
            url: '/monid-connector.json',
            description: '4-tool agent marketplace manifest with charge_on_200_only billing policy',
          },
          {
            title: 'WebMCP Tool Manifest',
            url: '/.well-known/webmcp.json',
            description: 'Read-only WebMCP tool declarations for all 4 paid tools + balance + health',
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
    return buildHtmlResponse(renderCheckoutSuccessPage(runtime, sessionId), 'no-store');
  });
}
