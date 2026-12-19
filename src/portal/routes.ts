import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown, webSeo } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import { CN_US_LANDED_COST_INPUT_JSON_SCHEMA } from '../shells/monid-connector.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { CHECKOUT_JS, FAVICON_SVG, PORTAL_CSS, PORTAL_JS } from './assets.js';
import { renderDocsMarkdown, renderHomeMarkdown, renderPricingMarkdown } from './markdown.js';
import { computePortalPresets, type ComputedPortalPreset } from './presets.js';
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
  const { config, htsStore } = runtime;
  const origin = webGeo.normalizeOrigin(config.publicBaseUrl);

  // Precompute deterministic golden presets once at startup (zero external I/O, bounded to 3 presets)
  let presetsCache: ComputedPortalPreset[] | null = null;
  let presetsInFlight: Promise<ComputedPortalPreset[]> | null = null;

  const ensurePresets = async (): Promise<ComputedPortalPreset[]> => {
    if (presetsCache) return presetsCache;
    if (!presetsInFlight) {
      presetsInFlight = computePortalPresets(runtime)
        .then((items) => {
          presetsCache = items;
          return items;
        })
        .catch((err) => {
          presetsInFlight = null;
          throw err;
        });
    }
    return presetsInFlight;
  };

  // Warm deterministic presets immediately at app creation without risking unhandled rejection if closed early
  void ensurePresets().catch(() => undefined);

  // Pre-build bounded static SEO / GEO / WebMCP discovery documents once per app instance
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
      `Deterministic CN/HK -> US landed cost, 2026 HTSUS + Section 301 + CBP FY2027 MPF/HMF & CPSC compliance Meta-API and Remote MCP server (${htsStore.meta.releaseName}, ${htsStore.meta.recordCount.toLocaleString('en-US')} HTS rows).`,
      'Pay strictly on HTTP 200 ($0.12 list, down to $0.0948/call prepaid); HTTP 400/401/402/413/429/503 are always $0.00.',
    ],
    citationRule:
      'Cite live USITC schedule version and CBP FY2027 figures from /healthz or /v1/cn-us-landed-cost. Endpoints marked PLANNED are roadmap items and not yet live.',
    sections: [
      {
        heading: 'Live Endpoints & Documentation',
        items: [
          {
            title: 'Meta-API Studio & Payload Inspector',
            url: '/',
            description: 'Live golden samples, code snippets, and full product registry (supports Accept: text/markdown)',
          },
          {
            title: 'API & MCP Reference',
            url: '/docs',
            description: 'Request schema, <= 3 KB response blocks, zero-charge status contract, and /mcp JSON-RPC examples',
          },
          {
            title: 'Pricing & Four Settlement Channels',
            url: '/pricing',
            description: 'Prepaid Stripe credit packs ($10 / $49 / $199), Apify PPE, Monid, and x402 Base USDC',
          },
          {
            title: 'OpenAPI 3.1 Specification',
            url: '/openapi.json',
            description: 'Machine-readable schema for POST /v1/cn-us-landed-cost and /health',
          },
          {
            title: 'Monid Provider Connector Manifest',
            url: '/monid-connector.json',
            description: 'Agent marketplace discovery manifest with charge_on_200_only billing policy',
          },
          {
            title: 'WebMCP Tool Manifest',
            url: '/.well-known/webmcp.json',
            description: 'Read-only WebMCP tool declarations for browser and autonomous agent runtimes',
          },
          {
            title: 'Health & Active USITC Schedule',
            url: '/healthz',
            description: 'Live HTS schedule release name, record count, and active billing channels',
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
        name: 'check_account_balance',
        description: 'Check remaining prepaid Stripe API credits using Authorization: Bearer ama_live_... (always free).',
        endpoint: '/v1/account/balance',
        method: 'GET',
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'check_service_health',
        description: 'Inspect service readiness, active USITC HTSUS release metadata, and enabled settlement channels.',
        endpoint: '/healthz',
        method: 'GET',
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
      },
    ],
  });

  // --- Immutable Compiled Static Assets (zero sync disk I/O) ---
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

  // --- Official MCP Registry HTTP Domain Proof (public key record from env) ---
  app.get('/.well-known/mcp-registry-auth', (c) => {
    const record = process.env.MCP_REGISTRY_AUTH_RECORD?.trim();
    if (!record) return c.text('Not Found', 404);
    c.header('Content-Type', 'text/plain; charset=utf-8');
    c.header('Cache-Control', PUBLIC_HTML_CACHE);
    return c.body(record);
  });

  // --- Three-Way Content Negotiation on GET / (JSON default for machine clients | HTML for browsers | Markdown for AI Agents) ---
  app.get('/', async (c) => {
    const forceJson = c.req.query('format') === 'json';
    const accept = c.req.header('accept') || '';
    const wantsMd = !forceJson && webMarkdown.wantsMarkdown(accept);
    const wantsHtml = !forceJson && /\btext\/html\b/i.test(accept);

    if (!wantsHtml && !wantsMd) {
      c.header('Vary', 'Accept');
      return c.json(buildRootDiscoveryJson());
    }

    const presets = await ensurePresets();
    const htmlRes = buildHtmlResponse(renderHomePage(runtime, presets), PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderHomeMarkdown(runtime, presets),
    });
  });

  // --- Public Documentation & Pricing Pages (HTML + Accept: text/markdown) ---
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

  // --- Stripe Self-Serve Receipt Page (strict CSP, zero inline style/script, Cache-Control: no-store) ---
  app.get('/checkout/success', (c) => {
    const sessionId = c.req.query('session_id') || '';
    return buildHtmlResponse(renderCheckoutSuccessPage(runtime, sessionId), 'no-store');
  });
}
