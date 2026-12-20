import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown, webSeo } from '../../workbench_kit/index.mjs';
import { getStudioToolBySlug, getStudioToolCatalog } from '../core/catalog.js';
import { compileMcpDescription } from '../core/discoverability.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  AD_LANDING_DRIFT_INPUT_JSON_SCHEMA,
  APP_SDK_PRIVACY_DIFF_INPUT_JSON_SCHEMA,
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA,
  ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
  JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA,
  LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
  MAX_FOB_REVERSE_INPUT_JSON_SCHEMA,
  OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
  PACKAGING_FEE_CLIFF_INPUT_JSON_SCHEMA,
  PRODUCT_INPUT_SCHEMAS,
  PROMO_PRICE_INPUT_JSON_SCHEMA,
  SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA,
  SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA,
  SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
  UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
  US_JOB_POSTING_INPUT_JSON_SCHEMA,
} from '../shells/monid-connector.js';
import { CHECKOUT_JS, FAVICON_SVG, renderOgCard, PORTAL_CSS, PORTAL_JS } from './assets.js';
import {
  renderDocsMarkdown,
  renderHomeMarkdown,
  renderPricingMarkdown,
  renderScenarioMarkdown,
  renderToolDetailMarkdown,
  renderToolsDirectoryMarkdown,
} from './markdown.js';
import { PORTAL_VERSION, mcpRequest, routingTask, scenarioCount, scenarioInput, scenarioUrl } from './discovery.js';
import { createDirectoryFinder } from './finder.js';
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

const ROUTING_NOTES: Record<string, string> = {
  'cn-us-landed-cost': 'For a factory price ceiling from a target margin, use calculate_max_fob_reverse.',
  'max-fob-reverse-calc': 'For duties on a known quote, use calculate_cn_us_landed_cost.',
  'us-compliance-guard': 'For certificate or lab scope, use verify_product_cert_and_lab.',
  'china-supplier-audit': 'For payee email and RDAP checks, use check_entity_domain_consistency.',
  'us-job-posting-compliance': 'For listing status or remote eligibility, use verify_job_board_listing.',
  'promo-price-compliance': 'For ad and landing page conflicts, use check_ad_landing_drift.',
  'app-sdk-privacy-diff': 'For package vulnerabilities and licenses, use audit_oss_package_health.',
  'shopify-catalog-diff': 'For subscription plan changes, use diff_saas_pricing.',
  'serp-intent-overlap': 'For recurring topics across platforms, use analyze_cross_platform_topics.',
};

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
  'saas-pricing-diff': SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'job-board-verify': JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'ad-landing-drift': AD_LANDING_DRIFT_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'unit-price-normalize': UNIT_PRICE_NORMALIZE_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'citation-freshness-check': CITATION_FRESHNESS_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'local-hours-holiday-check': LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'serp-intent-overlap': SERP_INTENT_OVERLAP_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'cross-platform-topic-echo': CROSS_PLATFORM_TOPIC_ECHO_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  ...PRODUCT_INPUT_SCHEMAS,
};

function webMcpInputSchema(slug: string) {
  const schema = INPUT_SCHEMAS_BY_SLUG[slug];
  if (!schema) throw new Error(`Missing WebMCP input schema for ${slug}`);
  return schema;
}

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
  const finder = createDirectoryFinder(catalog);

  const ogCard = renderOgCard(catalog.length);
  const scenarios = scenarioCount(catalog);

  // Compute the offline workbench presets once. Catalog-only tools do not need a sample run.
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
      `${catalog.length} synchronous APIs and ${scenarios} automation scenarios in v${PORTAL_VERSION} ($0.03–$0.24 per call). The catalog covers trade and sourcing, compliance, software, research, local operations and market data. Inputs include caller-supplied snapshots, USITC ${htsStore.meta.releaseName} (${htsStore.meta.recordCount.toLocaleString('en-US')} rows) and ${sanctionsStore.totalEntries.toLocaleString('en-US')} DHS/OFAC records.`,
      'Pay strictly on HTTP 200 (1 credit = $0.01 list; 3–24 credits = $0.03–$0.24 per call); HTTP 400/401/402/413/429/503 are always $0.00.',
    ],
    citationRule:
      'Cite active USITC schedule version, US ITA AD/CVD snapshot, 2026 FBA/UPS/FedEx rules, 2026-07-08 CPSC eFiling rules, DHS/OFAC sanctions snapshot, live openFDA, RDAP/DNS, Google OSV.dev/deps.dev, US pay transparency statutes, EU Omnibus / UK DMCC / US FTC pricing rules, and Apple/Google SDK privacy catalogs directly from /healthz or tool responses.',
    sections: [
      {
        heading: 'When to Call Which Tool (Quick Agent Routing Map)',
        items: catalog.map((t) => ({
          title: routingTask(t),
          url: `/tools/${t.slug}`,
          description: `Call ${t.mcpName} (POST ${t.routePath}, $${t.priceUsd.toFixed(2)}). ${ROUTING_NOTES[t.slug] ?? ''}`.trim(),
        })),
      },
      {
        heading: `${catalog.length} Synchronous APIs & MCP Tools (v${PORTAL_VERSION})`,
        items: [
          ...catalog.map((t) => ({
            title: `#${t.index} ${t.title}`,
            url: `/tools/${t.slug}`,
            description: `POST ${t.routePath} (${t.creditsPerCall} credits / $${t.priceUsd.toFixed(2)}) · Domain: ${t.domain} · Built for: ${t.audience} · MCP: ${t.mcpName} · ${t.description}`,
          })),
          {
            title: 'Meta-API Studio & Unified Multi-API Workbench',
            url: '/',
            description: `22 server-computed samples for 20 APIs. The full ${catalog.length}-API directory and integration examples support Accept: text/markdown.`,
          },
          {
            title: `All ${catalog.length} Tools Directory`,
            url: '/tools',
            description: `Dedicated landing pages for ${catalog.length} UnitCostLab APIs with ${scenarios} scenario inputs`,
          },
          {
            title: `API & MCP Reference (v${PORTAL_VERSION})`,
            url: '/docs',
            description: `Schemas, per-endpoint domain & audience notes, zero-charge status contract, and /mcp JSON-RPC examples for all ${catalog.length} APIs`,
          },
          {
            title: 'Pricing & Four Settlement Channels',
            url: '/pricing',
            description: `Prepaid Stripe credit packs ($10 / $49 / $199 at $0.01/credit list), Apify PPE, Monid and x402 Base USDC options. Check channel availability separately.`,
          },
          {
            title: 'OpenAPI 3.1 Specification',
            url: '/openapi.json',
            description: `Machine-readable schema for all ${catalog.length} POST endpoints, /v1/account/balance, and /healthz`,
          },
          {
            title: 'Free task and budget lookup',
            url: '/tools?format=json',
            description: 'Add q (task, field, route, MCP name or scenario ID) and optional max_credits per call. Follow a scenario preview for matching REST and MCP inputs. Search and preview never execute a tool.',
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
      {
        heading: `${scenarios} Scenario Inputs`,
        items: catalog.flatMap(t => t.scenarios.map(s => ({
          title: s.title,
          url: `/tools/${t.slug}#${s.taskSlug}`,
        }))),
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
        description: `Paid on success · ${t.creditsPerCall} credits ($${t.priceUsd.toFixed(2)}). ${compileMcpDescription(t, 'studio')}`,
        endpoint: t.routePath,
        method: 'POST' as const,
        readOnly: true,
        inputSchema: webMcpInputSchema(t.slug),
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
    return c.body(ogCard);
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
    const slug = c.req.query('scenario');
    const selection = slug === undefined ? undefined : finder.scenario(slug);
    if (slug !== undefined && (!selection || c.req.queries('scenario')?.length !== 1)) {
      return c.json({ error: 'UNKNOWN_SCENARIO', directory: '/tools', charged: false }, 404);
    }

    if (!wantsHtml && !wantsMd) {
      c.header('Vary', 'Accept');
      if (selection) {
        const { tool, scenario } = selection;
        const body = scenarioInput(tool, scenario);
        return c.json({
          charged: false, taskSlug: scenario.taskSlug, title: scenario.title, summary: scenario.summary,
          page: `${origin}/tools/${tool.slug}#${scenario.taskSlug}`,
          creditsPerCall: tool.creditsPerCall, priceUsd: tool.priceUsd,
          rest: { method: 'POST', url: origin + tool.routePath, body },
          mcp: { url: origin + '/mcp', body: mcpRequest(tool, body) },
        });
      }
      return c.json(buildRootDiscoveryJson());
    }

    const showcase = await ensureShowcase();
    const htmlRes = buildHtmlResponse(renderHomePage(runtime, showcase, selection), PUBLIC_HTML_CACHE);
    const res = webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => selection ? renderScenarioMarkdown(origin, selection) : renderHomeMarkdown(runtime, showcase),
    });
    if (selection) res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  });

  app.get('/tools', async (c) => {
    const query = (c.req.query('q') ?? '').trim();
    const cap = c.req.query('max_credits');
    if (query.length > 200 || (cap && !/^\d{1,4}$/.test(cap)) ||
        (c.req.queries('q')?.length ?? 0) > 1 || (c.req.queries('max_credits')?.length ?? 0) > 1) {
      return c.json({
        error: 'INVALID_FILTER', charged: false,
        message: 'Use one q up to 200 characters and one integer max_credits from 0 to 9999.',
      }, 400);
    }
    const filtered = !!(query || cap);
    const results = finder.search(query, cap ? Number(cap) : undefined);
    if (c.req.query('format') === 'json') {
      return c.json({
        charged: false, maxCredits: results.maxCredits, minimumCredits: results.minimumCredits, overBudget: results.overBudget,
        matches: results.matches.map(({ tool, scenarios }) => ({
          name: tool.mcpName, task: routingTask(tool), endpoint: tool.routePath,
          creditsPerCall: tool.creditsPerCall, priceUsd: tool.priceUsd, openWorldHint: tool.openWorldHint,
          page: origin + '/tools/' + tool.slug,
          scenarios: scenarios.map(s => ({
            taskSlug: s.taskSlug, title: s.title, preview: origin + scenarioUrl(s, true),
          })),
        })),
      });
    }
    const showcase = await ensureShowcase();
    const search = filtered ? results : undefined;
    const htmlRes = buildHtmlResponse(renderToolsDirectoryPage(runtime, showcase, search), PUBLIC_HTML_CACHE);
    const res = webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderToolsDirectoryMarkdown(runtime, search),
    });
    if (filtered) {
      res.headers.set('Cache-Control', 'no-store');
      res.headers.set('Referrer-Policy', 'no-referrer');
      res.headers.set('X-Robots-Tag', 'noindex');
    }
    return res;
  });

  app.get('/tools/:slug', async (c) => {
    const slug = c.req.param('slug');
    const tool = getStudioToolBySlug(slug, config);
    if (!tool) {
      c.header('Cache-Control', 'no-store');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.text(`Tool not found. Browse /tools for all ${catalog.length} live UnitCostLab Meta-APIs.`, 404);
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
