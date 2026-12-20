import { findMonitors, monitorCards, monitorCount, monitorScenarioCount } from './monitor-catalog.js';
import { monitorLinks, monitorMarkdown, monitorWebTools, scheduleLine } from './monitor-discovery.js';
import { registerMonitorPages, type MonitorDiscovery } from './monitor-routes.js';
import { recipeWebMcpTools, registerRecipePages, renderRecipesLlmsSection } from './recipe-routes.js';
import { monitorRecipe } from '../monitors/recipe.js';
import { offers } from '../core/data-products.js';
import { recipeSourcePolicy } from '../core/monid-recipes.js';
import { sourceState } from './locales/recipes.js';
import { RECIPES } from '../recipes/index.js';
import { pageLocale, type Locale } from './locales/index.js';
import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown, webSeo } from '../../workbench_kit/index.mjs';
import { mcpRoute } from '../core/matrix.js';
import { getStudioToolCatalog } from '../core/catalog.js';
import { compileMcpDescription } from '../core/discoverability.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  CERT_LAB_VERIFY_INPUT_JSON_SCHEMA,
  CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA,
  CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA,
  JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA,
  LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
  OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA,
  PRODUCT_INPUT_SCHEMAS,
  SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA,
  SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA,
  US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA,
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
import { createDirectoryFinder, findRecipes } from './finder.js';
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
  'cn-us-landed-cost': 'For an ASIN with offers, start with the Amazon ASIN recipe at /mcp/recipes.',
  'us-compliance-guard': 'For certificate or lab scope, use verify_product_cert_and_lab.',
  'china-supplier-audit': 'For payee email and RDAP checks, use check_entity_domain_consistency.',
  'shopify-catalog-diff': 'For subscription plan changes, use diff_saas_pricing.',
};

const INPUT_SCHEMAS_BY_SLUG: Record<string, Record<string, unknown>> = {
  'cn-us-landed-cost': CN_US_LANDED_COST_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'us-compliance-guard': US_COMPLIANCE_GUARD_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'china-supplier-audit': CHINA_SUPPLIER_AUDIT_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'cert-lab-verify': CERT_LAB_VERIFY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'entity-domain-consistency': ENTITY_DOMAIN_CONSISTENCY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'oss-package-health-audit': OSS_PACKAGE_HEALTH_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'shopify-catalog-diff': SHOPIFY_CATALOG_DIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'saas-pricing-diff': SAAS_PRICING_DIFF_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'job-board-verify': JOB_BOARD_VERIFY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'citation-freshness-check': CITATION_FRESHNESS_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  'local-hours-holiday-check': LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
  ...PRODUCT_INPUT_SCHEMAS,
};

function webMcpInputSchema(slug: string) {
  const schema = INPUT_SCHEMAS_BY_SLUG[slug];
  if (!schema) throw new Error(`Missing WebMCP input schema for ${slug}`);
  return schema;
}

function buildHtmlResponse(
  html: string,
  locale: Locale,
  cacheControl: string,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Language': locale,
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
  discovery?: MonitorDiscovery,
  catalog = getStudioToolCatalog(runtime.config),
  collections: { path: string; title: string; tools: string[] }[] = [],
): void {
  const { config, htsStore, sanctionsStore } = runtime;
  const origin = webGeo.normalizeOrigin(config.publicBaseUrl);
  const finder = createDirectoryFinder(catalog);
  const showMonitors = !!discovery;
  const cards = showMonitors ? monitorCards('en') : [];
  if (discovery) registerMonitorPages(app, runtime, origin, buildHtmlResponse, discovery);
  registerRecipePages(app, runtime, origin, buildHtmlResponse, showMonitors);
  const monitorText = showMonitors ? '\n\n' + monitorMarkdown(origin, cards) : '';

  const syncCount = RECIPES.length + catalog.length;
  const ogCard = renderOgCard(syncCount);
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
    'Allow: /recipes',
    'Allow: /openapi.json',
    'Allow: /openapi/recipes.json',
    'Allow: /openapi/live-data.json',
    'Allow: /monid-connector.json',
    'Allow: /monid-recipes-connector.json',
    'Allow: /llms.txt',
    'Allow: /.well-known/webmcp.json',
    'Content-Signal: search=yes, ai-input=yes, ai-train=no',
    ...robotsSitemapLines,
  ].join('\n')}\n`;

  const sitemapXml = webSeo.sitemap(origin, [
    { path: '/', changefreq: 'weekly', priority: 1.0 },
    { path: '/recipes', changefreq: 'weekly', priority: 0.98 },
    ...RECIPES.map((r) => ({
      path: `/recipes/${r.slug}`,
      changefreq: 'weekly' as const,
      priority: 0.95,
    })),
    { path: '/tools', changefreq: 'weekly', priority: 0.95 },
    { path: '/docs', changefreq: 'weekly', priority: 0.9 },
    { path: '/pricing', changefreq: 'weekly', priority: 0.9 },
    ...(showMonitors ? ['/monitors', ...cards.map(m=>'/monitors/'+m.slug)].map(path => ({
      path, changefreq: 'weekly' as const, priority: 0.9,
    })) : []),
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
      `UnitCostLab v${PORTAL_VERSION} offers ${RECIPES.length} flagship recipes at /mcp/recipes and ${catalog.length} official data APIs at /mcp/pack/data. See /openapi/live-data.json for all ${syncCount} POST routes.`,
      `Use an identifier and optional filters. Inspect /v1/recipes for source configuration. Check coverage and timestamps in the response. Official datasets include USITC ${htsStore.meta.releaseName} and ${sanctionsStore.totalEntries.toLocaleString('en-US')} DHS/OFAC records.`,
      ...(showMonitors ? [`${syncCount+monitorCount} products and ${scenarios+monitorScenarioCount} scenarios. ${monitorCount} monitors support scheduled recipe checks and authorized snapshot comparisons.`] : []),
      'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends. One prepaid credit ledger ($0.01/credit list). Pay only for successful calls. HTTP 400/401/402/409/413/429/503 = $0.00.',
    ],
    citationRule:
      'Cite only the sources, versions and timestamps returned for this request. Disclose missing, cached or partial evidence.',
    sections: [
      renderRecipesLlmsSection(),
      {
        heading: 'Remote MCP collections',
        items: [
          { title: 'Flagship Live-Data Recipes MCP', url: '/mcp/recipes', description: `Streamable HTTP · ${RECIPES.length} multi-source recipes. Check live_ready before use.` },
          { title: 'Recipes and official data OpenAPI', url: '/openapi/live-data.json', description: `${syncCount} POST contracts.` },
          { title: 'Machine-readable tool and family index', url: '/mcp-index.json', description: 'REST and dedicated MCP paths, credits and package membership.' },
          ...collections.map(c => ({ title: c.title, url: c.path, description: 'Streamable HTTP · ' + c.tools.length + ' tools. Use initialize and tools/list before calling.' })),
        ],
      },
      {
        heading: 'When to Call Which Tool (Quick Agent Routing Map)',
        items: catalog.map((t) => ({
          title: routingTask(t),
          url: `/tools/${t.slug}`,
          description: `Call ${t.mcpName} (POST ${t.routePath}, $${t.priceUsd.toFixed(2)}). ${ROUTING_NOTES[t.slug] ?? ''}`.trim(),
        })),
      },
      {
        heading: `${catalog.length} Live Official Data APIs & MCP Tools (v${PORTAL_VERSION})`,
        items: [
          ...catalog.map((t) => ({
            title: `#${t.index} ${t.title}`,
            url: `/tools/${t.slug}`,
            description: `POST ${t.routePath} (${t.creditsPerCall} credits / $${t.priceUsd.toFixed(2)}) · Domain: ${t.domain} · Built for: ${t.audience} · MCP: ${t.mcpName} · ${t.description}`,
          })),
          {
            title: 'Meta-API Studio & Unified Multi-API Workbench',
            url: '/',
            description: `Free recipe previews and offline official-data examples. The full ${syncCount}-API directory and integration examples support Accept: text/markdown.`,
          },
          {
            title: `All ${syncCount} Tools Directory`,
            url: '/tools',
            description: `Dedicated landing pages for ${syncCount} UnitCostLab APIs with ${scenarios} scenario inputs`,
          },
          {
            title: `API & MCP Reference (v${PORTAL_VERSION})`,
            url: '/docs',
            description: `Schemas, per-endpoint domain & audience notes, zero-charge status contract, and /mcp JSON-RPC examples for all ${syncCount} APIs`,
          },
          {
            title: 'Pricing & Four Settlement Channels',
            url: '/pricing',
            description: `Prepaid Stripe credit packs ($10 / $49 / $199 at $0.01/credit list), Apify PPE, Monid and x402 Base USDC options. Check channel availability separately.`,
          },
          {
            title: 'OpenAPI 3.1 Specification',
            url: '/openapi.json',
            description: `Machine-readable schema for all ${syncCount} POST endpoints, /v1/account/balance, and /healthz`,
          },
          {
            title: 'Free task and budget lookup',
            url: '/tools?format=json',
            description: 'Add q (task, field, route, MCP name or scenario ID) and optional max_credits per call. Follow a scenario preview for matching REST and MCP inputs. Search and preview never execute a tool.',
          },
          {
            title: 'Monid Provider Connector Manifest',
            url: '/monid-connector.json',
            description: `${syncCount}-tool agent marketplace manifest with charge_on_200_only billing policy`,
          },
          {
            title: 'WebMCP Tool Manifest',
            url: '/.well-known/webmcp.json',
            description: `WebMCP declarations for ${syncCount} instant APIs, ${cards.length} monitors, balance and health`,
          },
        ],
      },
      ...(showMonitors ? [{
        heading: 'Recipe and snapshot monitoring · prepaid keys only',
        items: [
          {title:'Monitor OpenAPI 3.1',url:'/openapi/monitors.json',description:'Recipe jobs bill each successful run, including unchanged results. Setup, status checks, failed runs and recipe report retrieval are free.'},
          {title:'Monitor catalog and schemas',url:'/v1/monitors',description:'Inspect recipe job inputs and credit budgets. Upload only authorized, de-identified snapshots. MCP: '+origin+'/mcp/monitors'},
          ...cards.map(m=>({title:m.title,url:'/monitors/'+m.slug,description:scheduleLine(m.slug)+' '+m.summary+' '+m.credits+' credits per snapshot analysis or first retrieval of a snapshot report. See /v1/monitors for recipe rates.'})),
          ...cards.flatMap(m=>m.scenarios.map(s=>({title:s.id+' · '+s.title,url:'/monitors/'+m.slug+'?scenario='+s.id,description:'Free example report and workflow templates.'}))),
        ],
      }] : []),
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

  const recipeTools = recipeWebMcpTools();
  const splitRecipes = catalog.length + recipeTools.length > 100;
  const apiTools = [
    ...(splitRecipes ? [] : recipeTools),
    ...catalog.map((t) => ({
        name: t.mcpName,
        description: `Paid on success · ${t.creditsPerCall} credits ($${t.priceUsd.toFixed(2)}). ${compileMcpDescription(t, 'studio')}`,
        endpoint: t.routePath,
        method: 'POST' as const,
        readOnly: true,
        inputSchema: webMcpInputSchema(t.slug),
      })),
  ];
  const serviceTools = [
      ...(splitRecipes ? recipeTools : []),
      ...(showMonitors ? monitorWebTools() : []),
      {
        name: 'check_account_balance',
        description: 'Check remaining prepaid Stripe API credits using Authorization: Bearer ama_live_... (always free).',
        endpoint: '/v1/account/balance',
        method: 'GET' as const,
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'check_service_health',
        description: 'Inspect service readiness, active USITC HTSUS release metadata, and DHS/OFAC sanctions snapshot count.',
        endpoint: '/healthz',
        method: 'GET' as const,
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
      },
    ];
  // Normal public catalogs fit in one WebMCP document.
  const splitServices = apiTools.length + serviceTools.length > 100;
  const servicesPath = '/.well-known/webmcp-services.json';
  const webMcpManifest = webGeo.buildWebMcpManifest({
    siteName: 'UnitCostLab Meta-API Studio', origin,
    tools: splitServices ? apiTools : [...apiTools, ...serviceTools],
  });
  if (splitServices) {
    const services = webGeo.buildWebMcpManifest({
      siteName: 'UnitCostLab supporting services', origin, tools: serviceTools,
    });
    app.get(servicesPath, c => c.json(services));
  }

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
    if (splitServices) c.header('Link', '<' + servicesPath + '>; rel="related"');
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
    // x402scan fetches the HTML title and description with Accept: */*.
    // Use the same homepage as browsers only when it has no media preference.
    const preview = (!accept || accept.trim() === '*/*') && /\bx402scan\//i.test(c.req.header('user-agent') ?? '');
    const wantsHtml = !forceJson && (preview || /\btext\/html\b/i.test(accept));
    const slug = c.req.query('scenario');
    const selection = slug === undefined ? undefined : finder.scenario(slug);
    if (slug !== undefined && (!selection || c.req.queries('scenario')?.length !== 1)) {
      return c.json({ error: 'UNKNOWN_SCENARIO', directory: '/tools', charged: false }, 404);
    }

    if (!wantsHtml && !wantsMd) {
      c.header('Vary', 'Accept, User-Agent');
      if (selection) {
        const { tool, scenario } = selection;
        const body = scenarioInput(tool, scenario);
        return c.json({
          charged: false, taskSlug: scenario.taskSlug, title: scenario.title, summary: scenario.summary,
          page: `${origin}/tools/${tool.slug}#${scenario.taskSlug}`,
          creditsPerCall: tool.creditsPerCall, priceUsd: tool.priceUsd,
          rest: { method: 'POST', url: origin + tool.routePath, body },
          mcp: { url: origin + mcpRoute(tool), body: mcpRequest(tool, body) },
        });
      }
      const root = buildRootDiscoveryJson();
      return c.json(showMonitors ? { ...root, monitoring:monitorLinks(origin), product_count:syncCount+monitorCount, scenario_count:scenarios+monitorScenarioCount } : root);
    }

    const showcase = await ensureShowcase();
    const locale = pageLocale(c.req.query('lang'));
    const sample = c.req.query('sample');
    const initialRecipe = RECIPES.find(r => r.id === sample);
    const htmlRes = buildHtmlResponse(renderHomePage(runtime, showcase, selection, locale, showMonitors, initialRecipe), locale, PUBLIC_HTML_CACHE);
    const res = webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => selection ? renderScenarioMarkdown(origin, selection) : renderHomeMarkdown(runtime, showcase) + monitorText,
    });
    res.headers.append('Vary', 'User-Agent');
    if (selection) res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  });

  app.on('GET', ['/tools', ...(showMonitors ? ['/monitors'] : [])], async (c) => {
    const kind = c.req.path.endsWith('/monitors') ? 'monitors' : c.req.query('kind') === 'sync' ? 'sync' : 'all';
    const query = (c.req.query('q') ?? '').trim();
    const cap = c.req.query('max_credits');
    if ((c.req.queries('kind')?.length ?? 0)>1 || (c.req.query('kind') !== undefined && c.req.query('kind') !== 'sync') || query.length > 200 || (cap && !/^\d{1,4}$/.test(cap)) ||
        (c.req.queries('q')?.length ?? 0) > 1 || (c.req.queries('max_credits')?.length ?? 0) > 1) {
      return c.json({
        error: 'INVALID_FILTER', charged: false,
        message: 'Use one q up to 200 characters and one integer max_credits from 0 to 9999.',
      }, 400);
    }
    const filtered = !!(query || cap);
    const results = finder.search(query, cap ? Number(cap) : undefined);
    const monitorResults = showMonitors && kind !== 'sync' ? findMonitors('en',query,results.maxCredits) : undefined;
    const extra = monitorResults?.cards ?? [];
    const recipeResults = kind === 'all' ? findRecipes(query, results.maxCredits) : undefined;
    const recipes = recipeResults?.matches ?? [];
    const sync = kind === 'monitors' ? [] : results.matches;
    if (c.req.query('format') === 'json') {
      const policy = recipeSourcePolicy();
      const minimums = [recipeResults?.minimumCredits, kind === 'monitors' ? undefined : results.minimumCredits, monitorResults?.minimumCredits]
        .filter((cost): cost is number => cost !== undefined);
      return c.json({
        charged: false, maxCredits: results.maxCredits,
        minimumCredits: !recipes.length && !sync.length && !extra.length && minimums.length ? Math.min(...minimums) : undefined,
        overBudget: (recipeResults?.overBudget ?? 0) + (kind === 'monitors' ? 0 : results.overBudget) + (monitorResults?.overBudget ?? 0),
        totalProducts: recipes.length + sync.length + extra.length,
        recipes: recipes.map(r => ({
          id: r.id, slug: r.slug, name: r.mcpName, endpoint: r.routePath, task: r.discoverability.llmsRoutingTask,
          creditsPerCall: r.creditsPerCall, priceUsd: r.priceUsd, live_ready: sourceState(r, policy, 'en').configured,
          page: origin + '/recipes/' + r.slug, mcp: origin + '/mcp/recipes/' + r.slug,
          preview: origin + '/recipes/' + r.slug + '?format=json',
        })),
        monitors: extra.map(m => {
          const recipe = monitorRecipe(m.slug);
          return {
            slug: m.slug, title: m.title, task: m.summary, creditsPerReport: m.credits,
            recipe: recipe && {
              id: recipe.id, creditsPerRun: recipe.creditsPerCall,
              live_ready: sourceState(recipe, policy, 'en').configured,
            },
            page: origin + '/monitors/' + m.slug, mcp: origin + '/mcp/monitors/' + m.slug,
            scenarios: m.scenarios.map(s => ({ id: s.id, title: s.title, preview: origin + '/monitors/' + m.slug + '?scenario=' + s.id + '&format=json' })),
          };
        }),
        matches: sync.map(({ tool, scenarios }) => ({
          name: tool.mcpName, task: routingTask(tool), endpoint: tool.routePath,
          creditsPerCall: tool.creditsPerCall, priceUsd: tool.priceUsd, openWorldHint: tool.openWorldHint,
          officialData: offers.get('#' + tool.index),
          page: origin + '/tools/' + tool.slug,
          scenarios: scenarios.map(s => ({
            taskSlug: s.taskSlug, title: s.title, preview: origin + scenarioUrl(s, true),
          })),
        })),
      });
    }
    const showcase = await ensureShowcase();
    const search = filtered ? results : undefined;
    const locale = pageLocale(c.req.query('lang'));
    const htmlRes = buildHtmlResponse(renderToolsDirectoryPage(runtime, showcase, search, locale, kind, showMonitors), locale, PUBLIC_HTML_CACHE);
    const res = webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => (kind === 'monitors' ? '' : renderToolsDirectoryMarkdown(runtime, search, recipeResults ?? null)) +
        (extra.length || kind === 'monitors' ? '\n\n' + monitorMarkdown(origin, extra) : ''),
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
    const tool = catalog.find(t => t.slug === slug.trim().toLowerCase());
    if (!tool) {
      c.header('Cache-Control', 'no-store');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.text(`Tool not found. Browse /tools for all ${syncCount} live UnitCostLab Meta-APIs.`, 404);
    }
    const showcase = await ensureShowcase();
    const locale = pageLocale(c.req.query('lang'));
    const htmlRes = buildHtmlResponse(renderToolDetailPage(runtime, tool, showcase, locale, showMonitors), locale, PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderToolDetailMarkdown(runtime, tool, showcase),
    });
  });

  app.get('/docs', (c) => {
    const locale = pageLocale(c.req.query('lang'));
    const htmlRes = buildHtmlResponse(renderDocsPage(runtime, locale, showMonitors), locale, PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderDocsMarkdown(runtime) + monitorText,
    });
  });

  app.get('/pricing', (c) => {
    const locale = pageLocale(c.req.query('lang'));
    const htmlRes = buildHtmlResponse(renderPricingPage(runtime, locale, showMonitors), locale, PUBLIC_HTML_CACHE);
    return webMarkdown.negotiate(c.req.raw, htmlRes, {
      isPublic: true,
      markdown: () => renderPricingMarkdown(runtime) + monitorText,
    });
  });

  app.get('/checkout/success', (c) => {
    const sessionId = c.req.query('session_id') || '';
    const locale = pageLocale(c.req.query('lang'));
    return buildHtmlResponse(renderCheckoutSuccessPage(runtime, sessionId, locale), locale, 'no-store', {
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    });
  });
}
