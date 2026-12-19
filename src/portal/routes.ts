import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown, webSeo } from '../../workbench_kit/index.mjs';
import { getStudioToolBySlug, getStudioToolCatalog } from '../core/catalog.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
  MAX_FOB_REVERSE_INPUT_JSON_SCHEMA,
  OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
  PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
  PROMO_PRICE_INPUT_JSON_SCHEMA,
  SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
  US_JOB_POSTING_INPUT_JSON_SCHEMA,
} from '../shells/monid-connector.js';
import { CHECKOUT_JS, FAVICON_SVG, OG_CARD_SVG, PORTAL_CSS, PORTAL_JS } from './assets.js';
import {
  renderDocsMarkdown,
  renderHomeMarkdown,
  renderPricingMarkdown,
  renderToolDetailMarkdown,
  renderToolsDirectoryMarkdown,
} from './markdown.js';
import { computePortalShowcase, type PortalShowcaseData } from './presets.js';
import {
  renderCheckoutSuccessPage,
  renderDocsPage,
  renderHomePage,
  renderPricingPage,
  renderToolDetailPage,
  renderToolsDirectoryPage,
} from './render.js';

const PORTAL_CSP =
  "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'";

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
const PUBLIC_HTML_CACHE = 'no-cache';

const INPUT_SCHEMAS_BY_SLUG: Record<string, Record<string, unknown>> = {
  'cn-us-landed-cost': CN_US_LANDED_COST_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'packaging-fee-cliff': PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'us-compliance-guard': US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'china-supplier-audit': CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'cert-lab-verify': CERT_LAB_VERIFY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'us-job-posting-compliance': US_JOB_POSTING_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'promo-price-compliance': PROMO_PRICE_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'app-sdk-privacy-diff': APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'max-fob-reverse-calc': MAX_FOB_REVERSE_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'entity-domain-consistency': ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'oss-package-health-audit': OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'shopify-catalog-diff': SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
};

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
  const catalog = getStudioToolCatalog(config);

  // Precompute deterministic golden presets & 12-endpoint workbench showcase once at startup (zero external I/O)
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
    'Allow: /tools',
    'Allow: /openapi.json',
    'Allow: /monid-connector.json',
    'Allow: /llms.txt',
    'Allow: /.well-known/webmcp.json',
    'Content-Signal: search=yes, ai-input=yes, ai-train=no',
    ...robotsSitemapLines,
  ].join('\n')}\n`;

  const sitemapXml = webSeo.sitemap(origin, [
    { path: '/', changefreq: 'weekly', priority: 1.0 },
    { path: '/tools', changefreq: 'weekly', priority: 0.95 },
    { path: '/docs', changefreq: 'weekly', priority: 0.9 },
    { path: '/pricing', changefreq: 'weekly', priority: 0.9 },
    ...catalog.map((t) => ({
      path: `/tools/${t.slug}`,
      changefreq: 'weekly' as const,
      priority: 0.85,
    })),
  ]);

  const llmsTxt = webGeo.renderLlmsTxt({
    origin,
    title: 'UnitCostLab Meta-API Studio',
    summary: [
      'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends sharing one fine-grained prepaid credit ledger ($0.01/credit list), one Remote MCP gateway (/mcp), and a strict HTTP 400/429/503 = $0.00 zero-charge contract.',
      `Twelve live v1.4 production APIs ($0.03–$0.24) span Cross-Border Trade & Customs (USITC ${htsStore.meta.releaseName}, ${htsStore.meta.recordCount.toLocaleString('en-US')} rows), Reverse Max FOB Economics, Parcel Logistics, Product Safety Compliance, Supply-Chain Due Diligence (${sanctionsStore.totalEntries.toLocaleString('en-US')} DHS/OFAC rows), Quality Assurance & Lab Forensics (live openFDA), HR Pay Transparency, Retail Promo Pricing Law, Mobile SDK Privacy CI, B2B Entity/RDAP Domain Audits, npm/PyPI OSV & Commercial License Auditing, and Stateless Shopify Catalog Diffing.`,
      'Pay strictly on HTTP 200 (1 credit = $0.01 list; 3–24 credits = $0.03–$0.24 per call); HTTP 400/401/402/413/429/503 are always $0.00.',
    ],
    citationRule:
      'Cite active USITC schedule version, US ITA AD/CVD snapshot, 2026 FBA/UPS/FedEx rules, 2026-07-08 CPSC eFiling rules, DHS/OFAC sanctions snapshot, live openFDA, RDAP/DNS, Google OSV.dev/deps.dev, US pay transparency statutes, EU Omnibus / UK DMCC / US FTC pricing rules, and Apple/Google SDK privacy catalogs directly from /healthz or tool responses.',
    sections: [
      {
        heading: `Twelve Live Production APIs & MCP Tools (v1.4)`,
        items: [
          ...catalog.map((t) => ({
            title: `#${t.index} ${t.title}`,
            url: `/tools/${t.slug}`,
            description: `POST ${t.routePath} (${t.creditsPerCall} credits / $${t.priceUsd.toFixed(2)}) · Domain: ${t.domain} · Built for: ${t.audience} · MCP: ${t.mcpName} · ${t.description}`,
          })),
          {
            title: 'Meta-API Studio & Unified Multi-API Workbench',
            url: '/',
            description: `14 live server-computed samples across all ${catalog.length} endpoints, code snippets & 4-group matrix catalog (supports Accept: text/markdown)`,
          },
          {
            title: `All ${catalog.length} Tools Directory`,
            url: '/tools',
            description: `Dedicated landing pages and automation scenario indexes for all ${catalog.length} UnitCostLab APIs`,
          },
          {
            title: 'API & MCP Reference (v1.4)',
            url: '/docs',
            description: `Schemas, per-endpoint domain & audience notes, zero-charge status contract, and /mcp JSON-RPC examples for all ${catalog.length} APIs`,
          },
          {
            title: 'Pricing & Four Settlement Channels',
            url: '/pricing',
            description: `Prepaid Stripe credit packs ($10 / $49 / $199 at $0.01/credit list), Apify PPE, Monid, and x402 Base USDC across all ${catalog.length} APIs`,
          },
          {
            title: 'OpenAPI 3.1 Specification',
            url: '/openapi.json',
            description: `Machine-readable schema for all ${catalog.length} POST endpoints, /v1/account/balance, and /health`,
          },
          {
            title: 'Monid Provider Connector Manifest',
            url: '/monid-connector.json',
            description: `${catalog.length}-tool agent marketplace manifest with charge_on_200_only billing policy`,
          },
          {
            title: 'WebMCP Tool Manifest',
            url: '/.well-known/webmcp.json',
            description: `Read-only WebMCP tool declarations for all ${catalog.length} paid tools + balance + health (${catalog.length + 2} tools)`,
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
      ...catalog.map((t) => ({
        name: t.mcpName,
        description: t.description,
        endpoint: t.routePath,
        method: 'POST' as const,
        readOnly: true,
        inputSchema: JSON.parse(JSON.stringify(INPUT_SCHEMAS_BY_SLUG[t.slug] ?? { type: 'object' })) as Record<
          string,
          unknown
        >,
      })),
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

  app.get('/tools', async (c) => {
    const showcase = await ensureShowcase();
    const htmlRes = buildHtmlResponse(renderToolsDirectoryPage(runtime, showcase), PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderToolsDirectoryMarkdown(runtime),
    });
  });

  app.get('/tools/:slug', async (c) => {
    const slug = c.req.param('slug');
    const tool = getStudioToolBySlug(slug, config);
    if (!tool) {
      c.header('Cache-Control', 'no-store');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.text('Tool not found. Browse /tools for all 12 live UnitCostLab Meta-APIs.', 404);
    }
    const showcase = await ensureShowcase();
    const htmlRes = buildHtmlResponse(renderToolDetailPage(runtime, tool, showcase), PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderToolDetailMarkdown(runtime, tool, showcase),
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
