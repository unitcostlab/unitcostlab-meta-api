import { mcpRoute } from '../core/matrix.js';
import { directoryPath, monitorInfo, monitorRecommendation, monitorRows, productMap, type ProductKind } from './monitor-directory.js';
import { findMonitors, monitorCards, monitorCount, monitorScenarioCount } from './monitor-catalog.js';
import { webGeo } from '../../workbench_kit/index.mjs';
import {
  getStudioToolCatalog,
  type MatrixGroupId,
  type StudioToolCatalogEntry,
} from '../core/catalog.js';
import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { RECIPES, type RecipeDefinition } from '../recipes/index.js';
import { offers } from '../core/data-products.js';
import { recipeSourcePolicy } from '../core/monid-recipes.js';
import { recipeText, sourceState } from './locales/recipes.js';
import { alternateLanguages, languageMenu, messages, pagePath, scenarioText, toolText, type Locale } from './locales/index.js';
import { localizeSample } from './locales/samples.js';
import { clientStrings } from './locales/client.js';
import { BRAND_MARK, PORTAL_ASSET_VERSION } from './assets.js';
import { PORTAL_VERSION, mcpRequest, routingTask, scenarioCount, scenarioInput, scenarioUrl } from './discovery.js';
import { findRecipes, sampleFields, type DirectoryResult, type ScenarioSelection } from './finder.js';
import {
  findWorkbenchPresetForToolSlug,
  releaseGuidance,
  type PortalShowcaseData,
  type WorkbenchPresetView,
} from './presets.js';

const {
  escHtml,
  escAttr,
  safeJsonForScript,
  normalizeOrigin,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  buildWebAppJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  renderJsonLdScript,
} = webGeo;

type ActiveNav = 'home' | 'tools' | 'docs' | 'pricing' | 'checkout';

const GROUP_ORDER: readonly MatrixGroupId[] = [
  'trade-sourcing',
  'compliance-legal',
  'devops-software',
  'ecommerce-intel',
];

const groupMessages = {
  'trade-sourcing': 'trade',
  'compliance-legal': 'compliance',
  'devops-software': 'software',
  'ecommerce-intel': 'commerce',
} as const;

interface ToolPortalCopy {
  displayH1: string;
  cardHeading: string;
  compactAudience: string;
  compactTask?: string;
}

const TOOL_PORTAL_COPY: Record<string, ToolPortalCopy> = {
  'cn-us-landed-cost': {
    displayH1: 'CN-US Landed Cost API',
    cardHeading: '#1 CN-US Landed Cost',
    compactAudience: 'Sourcing agents, ERP pricing & US importers',
    compactTask: 'Estimate US import costs from China or Hong Kong, including duties, fees and freight.',
  },
  'us-compliance-guard': {
    displayH1: 'US Compliance & Linter API',
    cardHeading: '#3 US Compliance Guard',
    compactAudience: 'Catalog QA pipelines, sellers & listing agents',
    compactTask: 'Check US filing fields, certificate changes, listing claims and CPSC recalls by model or lot.',
  },
  'china-supplier-audit': {
    displayH1: 'China Supplier Audit API',
    cardHeading: '#4 China Supplier Audit',
    compactAudience: 'Procurement agents, risk teams & B2B buyers',
    compactTask: 'Check supplier names, company IDs and payees against registration and sanctions records.',
  },
  'cert-lab-verify': {
    displayH1: 'Cert & Lab Forensics API',
    cardHeading: '#5 Cert & Lab Forensics',
    compactAudience: 'Marketplace QA, hardware importers & auditors',
    compactTask: 'Check FDA devices and recall lots, UL scope, FCC evidence and CPSC lab test clauses.',
  },
  'entity-domain-consistency': {
    displayH1: 'Entity & Domain Audit API',
    cardHeading: '#10 Entity & Domain Audit',
    compactAudience: 'B2B buyers, trust & safety & vendor risk ops',
    compactTask: 'Review changed payees or bank instructions against prior records, sanctions and domain evidence.',
  },
  'oss-package-health-audit': {
    displayH1: 'OSS Package Health API',
    cardHeading: '#11 OSS Package Health',
    compactAudience: 'Coding agents, DevSecOps CI & legal reviewers',
    compactTask: 'Check npm and PyPI releases for known vulnerabilities, license conflicts and maintenance risks.',
  },
  'shopify-catalog-diff': {
    displayH1: 'Shopify Catalog Diff API',
    cardHeading: '#12 Shopify Catalog Diff',
    compactAudience: 'DTC brands, pricing agents & store trackers',
    compactTask: 'Separate in-stock price cuts, promotions and stockouts across matched variants. Flag partial feeds.',
  },
  'saas-pricing-diff': {
    displayH1: 'SaaS Pricing Diff API',
    cardHeading: '#13 SaaS Pricing Diff',
    compactAudience: 'FinOps teams, procurement & SaaS trackers',
  },
  'job-board-verify': {
    displayH1: 'Job Board ATS Verify API',
    cardHeading: '#14 Job Board Verify',
    compactAudience: 'Job aggregators, recruiting ops & career agents',
  },
  'citation-freshness-check': {
    displayH1: 'Citation Freshness API',
    cardHeading: '#17 Citation Freshness',
    compactAudience: 'RAG pipelines, AI research & docs maintainers',
  },
  'local-hours-holiday-check': {
    displayH1: 'Store Hours & Holiday API',
    cardHeading: '#18 Store Hours & Holiday',
    compactAudience: 'Travel agents, field ops & local-directory QA',
  },
};

function getToolPortalCopy(tool: StudioToolCatalogEntry, locale: Locale): Required<ToolPortalCopy> {
  const text = toolText(tool, locale);
  if (text) return {
    displayH1: text.name + ' API', cardHeading: text.name,
    compactAudience: text.audience, compactTask: text.task,
  };
  const copy = TOOL_PORTAL_COPY[tool.slug];
  return {
    ...(copy ?? {
      displayH1: `${tool.shortLabel.replace(/^#\d+\s*/, '')} API`,
      cardHeading: tool.shortLabel,
      compactAudience: tool.audience,
    }),
    compactTask: copy?.compactTask ?? `${routingTask(tool)}.`,
  };
}

const TOOL_SEO_TITLES: Record<string, string> = {
  'cn-us-landed-cost': 'CN-US Landed Cost & Tariff API — UnitCostLab',
  'us-compliance-guard': 'US Product Compliance & Linter API — UnitCostLab',
  'china-supplier-audit': 'China Supplier UFLPA & USCC API — UnitCostLab',
  'cert-lab-verify': 'UL, FCC & openFDA Lab Forensics API — UnitCostLab',
  'entity-domain-consistency': 'B2B Entity & Domain RDAP Audit API — UnitCostLab',
  'oss-package-health-audit': 'npm & PyPI OSV License Audit API — UnitCostLab',
  'shopify-catalog-diff': 'Stateless Shopify Catalog Diff API — UnitCostLab',
  'saas-pricing-diff': 'SaaS Pricing & Tier Change Diff API — UnitCostLab',
  'job-board-verify': 'Job Board ATS & Remote Geo Verify API — UnitCostLab',
  'citation-freshness-check': 'Web Citation Link & Quote Drift API — UnitCostLab',
  'local-hours-holiday-check': 'Store Hours & Holiday Conflict API — UnitCostLab',
};

const TOOL_SEO_DESCRIPTIONS: Record<string, string> = {
  'cn-us-landed-cost':
    'POST /v1/cn-us-landed-cost (12 cr / $0.12): Exact USITC HTSUS 2026 tariffs, Sec 301/232, CBP MPF/HMF, AD/CVD flags and margin math. REST/MCP. 400/503=$0.',
  'us-compliance-guard':
    'POST /v1/us-compliance-guard (12 cr / $0.12): Screen US listings for CPSC eFiling, CPC triggers, GTIN/model recalls, FCC/UL flags and claims. 400/503=$0.',
  'china-supplier-audit':
    'POST /v1/china-supplier-audit (24 cr / $0.24): Screen Chinese factories, payees and owners against DHS UFLPA, OFAC SDN, BIS and USCC/GLEIF. 400/503=$0.',
  'cert-lab-verify':
    'POST /v1/cert-lab-verify (24 cr / $0.24): Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs and CPSC test-lab accreditation. 400/503=$0.',
  'entity-domain-consistency':
    'POST /v1/entity-domain-consistency (8 cr / $0.08): Catch BEC payee swaps, free webmail, DHS/OFAC hits and newly registered RDAP/DNS domains. 400/503=$0.',
  'oss-package-health-audit':
    'POST /v1/oss-package-health-audit (4 cr / $0.04): Audit exact npm/PyPI versions for OSV CVEs, SPDX copyleft policy and deps.dev maintenance. 400/503=$0.',
  'shopify-catalog-diff':
    'POST /v1/shopify-catalog-diff (5 cr / $0.05): Stateless Shopify storefront diff detecting SKU launches, in-stock price cuts, promos and stockouts. 400/503=$0.',
};

interface PackView {
  id: 'starter_85' | 'growth_460' | 'scale_2100';
  name: string;
  priceUsd: number;
  credits: number;
  callsAtStandard: number;
  callsAtMin: number;
  href: string;
  external: boolean;
  ctaLabel: string;
  isPrimary: boolean;
  note: string;
}

function resolvePacks(runtime: AppRuntime): PackView[] {
  const { stripeLinks } = runtime.config;
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;

  const mk = (
    id: 'starter_85' | 'growth_460' | 'scale_2100',
    name: string,
    pack: { credits: number; priceUsd: number },
    isPrimary: boolean,
    note: string,
  ): PackView => {
    const link = stripeLinks[id]?.trim() || '';
    const external = /^https?:\/\//i.test(link);
    return {
      id,
      name,
      priceUsd: pack.priceUsd,
      credits: pack.credits,
      callsAtStandard: Math.floor(pack.credits / 12),
      callsAtMin: Math.floor(pack.credits / 3),
      href: external ? link : '/pricing#packs',
      external,
      ctaLabel: `Buy ${name} — $${pack.priceUsd}`,
      isPrimary,
      note,
    };
  };

  return [
    mk('starter_85', 'Starter Pack', starter, true, 'Agent prototyping & CI verification'),
    mk('growth_460', 'Growth Pack', growth, false, 'Production workflows & batch checks'),
    mk('scale_2100', 'Scale Pack', scale, false, 'High-volume ERP & agent fleets'),
  ];
}

function decimal(locale: Locale, amount: number, digits: number) {
  const fixed = amount.toFixed(digits);
  return locale === 'de' ? fixed.replace('.', ',') : fixed;
}

function renderLinkAttrs(href: string, external: boolean): string {
  return external
    ? `href="${escAttr(href)}" target="_blank" rel="noopener noreferrer"`
    : `href="${escAttr(href)}"`;
}

const portalIcons = {
  key: '<circle cx="8" cy="15" r="5"/><path d="M11.5 11.5 20 3l2 2m-5 1 2 2"/>',
  search: '<circle cx="10.7" cy="10.7" r="7.1"/><path d="m16 16 5 5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  external: '<path d="M5 19 19 5M6 5h13v13"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12l9-5M3 7l9 5M7.5 4.5l9 5V13"/>',
  tag: '<path d="M3 4a1 1 0 0 1 1-1h8l9 9a1.6 1.6 0 0 1 0 2l-7 7a1.6 1.6 0 0 1-2 0l-9-9Z"/><circle cx="8" cy="8" r="1.4"/>',
  shield: '<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5l8-3Zm-4 9 3 3 5-5"/>',
  bag: '<path d="M5 7h14l2 14H3L5 7Zm4 2V6a3 3 0 0 1 6 0v3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
  terminal: '<path d="m6 8 4 4-4 4m7 0h5"/><rect x="2" y="4" width="20" height="16" rx="3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  notes: '<path d="M5 3h10l4 4v14H5zM9 9h2m-2 4h6m-6 4h4"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7l10-5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  scales: '<path d="M12 3v17M8 21h8M3 6h18M6 6l-4 9q4 4 8 0L6 6Zm12 0-4 9q4 4 8 0l-4-9Z"/>',
  trend: '<path d="M3 3v17h18M7 14l5-5 3 3 6-7m-5 0h5v5"/>',
};

function icon(name: keyof typeof portalIcons): string {
  return `<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${portalIcons[name]}</svg>`;
}

function renderSealSvg(lineText: string): string {
  return `<svg class="seal-spec" data-look-ignore aria-hidden="true" width="236" height="24" viewBox="0 0 236 24" xmlns="http://www.w3.org/2000/svg">
    <path stroke="currentColor" d="M1 6v12M4 6v12M9 6v12M11 6v12M15 6v12"/>
    <text x="22" y="15.5" fill="currentColor" font-family="ui-monospace, Menlo, monospace" font-size="10">${escHtml(lineText)}</text>
  </svg>`;
}

function purchaseSnippets(base: string, tool: StudioToolCatalogEntry | RecipeDefinition, input: Record<string, unknown>, locale: Locale) {
  const msg = messages(locale);
  const recipe = 'requiredIngredients' in tool;
  const mcp = recipe ? '/mcp/recipes/' + tool.slug : mcpRoute(tool);
  const request = recipe
    ? { jsonrpc: '2.0', id: tool.id, method: 'tools/call', params: { name: tool.mcpName, arguments: input } }
    : mcpRequest(tool, input);
  const manifest = recipe ? '/monid-recipes-connector.json' : '/monid-connector.json';
  const url = base + tool.routePath;
  const body = JSON.stringify(input);
  const label = tool.routePath + ' · ' + msg('credits', tool.creditsPerCall);
  const auth = 'Authorization: Bearer ${UNITCOSTLAB_API_KEY:?Set UNITCOSTLAB_API_KEY}';
  const operation = 'Idempotency-Key: ${UNITCOSTLAB_REQUEST_ID:?Set a unique ID per operation}';
  return {
    curl: {
      title: 'cURL · ' + label,
      code: [
        'curl -sS -X POST ' + url,
        '  -H "' + auth + '"',
        '  -H "' + operation + '"',
        '  -H "Content-Type: application/json"',
        "  --data-raw '" + body.replaceAll("'", "'\\''") + "'",
      ].join(' \\\n'),
    },
    mcp: {
      path: mcp,
      title: 'POST ' + mcp + ' · ' + tool.mcpName,
      code: JSON.stringify(request, null, 2),
    },
    ts: {
      title: 'TypeScript · ' + label,
      code: [
        'const url = ' + JSON.stringify(url) + ';',
        'const key = process.env.UNITCOSTLAB_API_KEY;',
        'const id = process.env.UNITCOSTLAB_REQUEST_ID;',
        'if (!key || !id) throw new Error("Set an API key and a unique ID per operation");',
        'const res = await fetch(url, {',
        '  method: "POST",',
        '  headers: { Authorization: "Bearer " + key, "Idempotency-Key": id, "Content-Type": "application/json" },',
        '  body: JSON.stringify(' + body + '),',
        '});',
        'if (!res.ok) throw new Error(res.status + " " + await res.text());',
        'console.log(await res.json());',
      ].join('\n'),
    },
    monid: {
      title: msg('manifest'),
      path: manifest,
      code: `curl -fsS ${base}${manifest} | jq '.endpoints[] | select(.${recipe ? "mcp_name" : "id"} == "${tool.mcpName}")'`,
    },
  };
}

export function renderShell(params: {
  locale: Locale;
  switchPath?: string;
  filtered?: boolean;
  runtime: AppRuntime;
  title: string;
  description: string;
  canonicalPath: string;
  activeNav: ActiveNav;
  jsonLdScript: string;
  mainHtml: string;
  extraScripts?: string;
  extraStyles?: string;
  showMonitors?: boolean;
  noIndex?: boolean;
}): string {
  const { runtime, title, description, canonicalPath, activeNav, jsonLdScript, mainHtml, extraScripts, noIndex } = params;
  const origin = normalizeOrigin(runtime.config.publicBaseUrl);
  const locale = params.locale;
  const msg = messages(locale);
  const canonicalUrl = origin + pagePath(canonicalPath, locale);
  const languageLinks = noIndex || params.filtered ? '' : alternateLanguages(origin, canonicalPath);
  const ogImageUrl = `${origin}/assets/og-card.svg?v=${PORTAL_VERSION}`;
  const toolCount = RECIPES.length + getStudioToolCatalog(runtime.config).length;
  const navCls = (key: ActiveNav) => (activeNav === key ? 'nav-link is-current' : 'nav-link');

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escAttr(description)}">
  ${
    noIndex
      ? '<meta name="robots" content="noindex, nofollow">'
      : `<link rel="canonical" href="${escAttr(canonicalUrl)}">\n  <link rel="alternate" type="text/markdown" href="${escAttr(origin + canonicalPath)}">\n  ${languageLinks}`
  }
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escAttr(msg('studioTitle'))}">
  <meta property="og:title" content="${escAttr(title)}">
  <meta property="og:description" content="${escAttr(description)}">
  <meta property="og:url" content="${escAttr(canonicalUrl)}">
  <meta property="og:image" content="${escAttr(ogImageUrl)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escAttr(title)}">
  <meta name="twitter:description" content="${escAttr(description)}">
  <meta name="twitter:image" content="${escAttr(ogImageUrl)}">
  <link rel="icon" href="/favicon.ico?v=${escAttr(PORTAL_ASSET_VERSION)}" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/portal.css?v=${escAttr(PORTAL_ASSET_VERSION)}">
  ${params.extraStyles ?? ''}
  ${jsonLdScript}
</head>
<body class="page-${activeNav}">
  <a class="skip-link" href="#main-content">${msg('skip')}</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand-link" href="${escAttr(pagePath('/', locale))}" aria-label="${msg('home')}">${BRAND_MARK}UnitCostLab</a>
      <nav class="top-nav" aria-label="${msg('navigation')}">
        <a class="${navCls('home')}" href="${escAttr(pagePath('/', locale))}"${activeNav === 'home' ? ' aria-current="page"' : ''}>${msg('studio')}</a>
        <a class="${navCls('tools')}" href="${escAttr(pagePath('/tools', locale))}"${activeNav === 'tools' ? ' aria-current="page"' : ''}>${msg('catalog')}</a>
        <a class="${navCls('docs')}" href="${escAttr(pagePath('/docs', locale))}"${activeNav === 'docs' ? ' aria-current="page"' : ''}>${msg('docs')}</a>
        <a class="${navCls('pricing')}" href="${escAttr(pagePath('/pricing', locale))}"${activeNav === 'pricing' ? ' aria-current="page"' : ''}>${msg('pricing')}</a>
      </nav>
      <div class="nav-actions">
        <a class="spec-link" href="/openapi.json" target="_blank" rel="noopener">OpenAPI ${icon('external')}</a>
        ${languageMenu(locale, params.switchPath ?? canonicalPath)}
        ${activeNav === 'pricing' || activeNav === 'checkout'
          ? `<a class="nav-action secondary" href="${escAttr(pagePath('/docs', locale))}">${msg('start')} ${icon('arrow')}</a>`
          : `<a class="nav-action" href="${escAttr(pagePath('/pricing#packs', locale))}">${icon('key')}${msg('getKey')}</a>`}
      </div>
    </div>
  </header>

  <main id="main-content" class="shell">
    ${mainHtml}
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <a class="brand-link" href="${escAttr(pagePath('/', locale))}" aria-label="${msg('home')}">${BRAND_MARK}UnitCostLab</a>
      <nav class="footer-nav" aria-label="${msg('resources')}">
        <a href="${escAttr(pagePath('/recipes', locale))}">${msg('recipeNav', RECIPES.length)}</a>
        <a href="${escAttr(pagePath('/tools', locale))}">${msg('catalog')}</a>
        <a href="${escAttr(pagePath('/docs', locale))}">${msg('docs')}</a>
        <a href="${escAttr(pagePath('/pricing', locale))}">${msg('pricing')}</a>
        ${params.showMonitors === false ? '' : `<a href="${escAttr(pagePath('/monitors', locale))}">${msg('monitorName')}</a>`}
        <a href="/openapi.json">OpenAPI</a>
        <a href="/monid-connector.json">Monid</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="/.well-known/webmcp.json">WebMCP</a>
        <a href="/healthz">${msg('health')}</a>
        <a href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">unitcostlab.com ${icon('external')}</a>
      </nav>
      <p class="footer-note">${msg('footer', PORTAL_VERSION, toolCount)}</p>
    </div>
  </footer>
  <script type="application/json" id="portal-locale">${safeJsonForScript(clientStrings(locale, activeNav))}</script>
  ${extraScripts || `<script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`}
</body>
</html>`;
}

function kpiToneClass(tone: 'default' | 'green' | 'claret'): string {
  if (tone === 'green') return ' is-green';
  if (tone === 'claret') return ' is-claret';
  return '';
}

function sampleIntro(sample: WorkbenchPresetView): string {
  const input = sample.requestPayload;
  switch (sample.id) {
    case 'plush-toy':
      return `${input.quantity} units from China to the US by express air · $${Number(input.unit_fob_usd).toFixed(2)} FOB each`;
    case 'carton-r01':
      return 'Compare freight charges before and after reducing the carton height from 28 cm to 20 cm.';
    case 'oss-health':
      return 'Check two sample packages for license conflicts, security advisories and maintenance risks.';
    case 'shopify-diff':
      return 'Compare two store snapshots for new products, price changes, promotions and stockouts.';
    case 'entity-domain':
      return 'Compare the supplier’s registered name, payment recipient and email domain before wiring funds.';
    default:
      return sample.summary;
  }
}

const sampleReviewNotes: Partial<Record<WorkbenchPresetView['id'], string>> = {
  'plush-toy': 'Check the age classification and US toy safety requirements before ordering.',
  'carton-r01': 'Check which US toy safety rules apply before shipping.',
  'lithium-bank': 'Confirm the battery test report, carrier acceptance and any battery surcharges.',
  'compliance-guard': 'Check the product certificate, filing requirements and the claims made in the listing.',
  'entity-domain': 'Verify who can collect the payment through a trusted contact before sending funds.',
  'oss-health': 'Review the security advisory, license terms and maintenance status before installing.',
};

// Derive both the visible key and the SVG geometry from the same sample. The
// percentages are rounded upstream, so keep the separating gaps inside each arc.
function studioSample(sample: WorkbenchPresetView) {
  let offset = 0;
  const breakdown = sample.rulerSegments.map((item) => {
    const share = Math.max(0, Math.min(item.pct, 100 - offset));
    const gap = Math.min(0.65, share * 0.3);
    const start = offset + gap / 2;
    offset += share;
    const text = item.legend.replace(/\s*\([\d.]+%\)$/, '');
    const parts = text.match(/^(.+?)\s+((?:[A-Z]{3} )?\$?[\d,.]+)$/);
    const title = parts?.[1] ?? text;
    return {
      name: title === 'FOB' ? 'Goods (FOB)' : title === 'CBP' ? 'Customs fees' : title,
      amount: parts?.[2] ?? '',
      percent: item.pct + '%',
      dash: `${share - gap} ${100 - share + gap}`,
      offset: String(-start),
    };
  });
  const titles: Partial<Record<WorkbenchPresetView['id'], string>> = {
    'plush-toy': 'Plush toy keychain',
    'oss-health': 'npm and PyPI packages',
    'shopify-diff': 'Shopify catalog changes',
    'carton-r01': 'Carton height and shipping costs',
  };
  const [primary, ...others] = sample.kpis;
  const kpis: WorkbenchPresetView['kpis'] = primary.label === 'Landed / Unit'
    ? [{ ...primary, label: 'Cost per unit' }, ...others]
    : sample.kpis;
  const review = sampleReviewNotes[sample.id] ?? '';
  const rounding = sample.endpointPath === TOOL_SEO_METADATA.routePath
    ? ' Individual costs are rounded separately and may differ from the total by a cent.' : '';
  return {
    ...sample, kpis, label: titles[sample.id] ?? sample.label, summary: sampleIntro(sample),
    breakdown, review: review + rounding,
  };
}

function renderInspector(sample: ReturnType<typeof studioSample>, locale: Locale): string {
  const msg = messages(locale);
  const segments = sample.breakdown.map((item, i) =>
    `<circle class="slice slice-${i}" cx="110" cy="110" r="87" pathLength="100" stroke-dasharray="${item.dash}" stroke-dashoffset="${item.offset}"/>`
  ).join('');
  const legend = sample.breakdown.map((item, i) =>
    `<li><span class="swatch slice-${i}" aria-hidden="true"></span><span class="legend-name">${escHtml(item.name)}</span><strong>${escHtml(item.amount)}</strong><span class="legend-share">${escHtml(item.percent)}</span></li>`
  ).join('');
  const kpiIds = ['unit-landed', 'duty-pct', 'cbp-fees', 'freight'];
  const kpis = sample.kpis.map((kpi, i) =>
    `<div class="kpi-cell">
      <span id="kpi-label-${i}" class="kpi-label">${escHtml(kpi.label)}</span>
      <span id="kpi-${kpiIds[i]}" class="kpi-val${kpiToneClass(kpi.tone)}"${i === 0 ? ' data-number' : ''}>${escHtml(kpi.value)}</span>
      ${i ? `<span class="kpi-sub">${escHtml(kpi.sub)}</span>` : ''}
    </div>`
  );
  return `<section id="inspector-panel" class="sample-report" hidden aria-labelledby="inspector-title">
    <div class="report-heading">
      <h2 id="inspector-title" aria-live="polite">${escHtml(sample.label)}</h2>
      <span class="preview-note">${icon('check')}${msg('preview')}</span>
    </div>
    <p id="inspector-summary">${escHtml(sample.summary)}</p>
    <figure class="breakdown">
      <div class="dial">
        <svg id="cost-ruler-svg" role="img" aria-label="${escAttr(sample.rulerAriaLabel)}" viewBox="0 0 220 220" width="220" height="220" fill="none">
          <g transform="rotate(-90 110 110)">
            <circle class="tick" cx="110" cy="110" r="105" pathLength="100" stroke-width="4" stroke-dasharray=".14 .86"/>
            <circle class="tick long" cx="110" cy="110" r="105" pathLength="100" stroke-width="8" stroke-dasharray=".19 4.81"/>
            ${segments}
          </g>
        </svg>
        ${kpis[0]}
      </div>
      <ul class="breakdown-key" aria-label="${msg('breakdown')}">${legend}</ul>
    </figure>
    <div class="report-actions">
      <details class="report-notes">
        <summary>${icon('notes')}${msg('resultDetails')} ${icon('down')}</summary>
        <p id="primary-detail">${escHtml(sample.kpis[0].sub)}</p>
        <p id="inspector-callout" class="proof-callout${sample.calloutAlert ? ' is-alert' : ''}"><strong>${escHtml(sample.calloutTitle)}</strong>${escHtml(sample.calloutText)}</p>
        <div class="kpi-strip">${kpis.slice(1).join('')}</div>
        <p id="review-note" class="sample-source">${escHtml(sample.review)}</p>
        <details class="sample-references">
          <summary>${msg('sourceNotes')}</summary>
          <p id="inspector-compliance" class="compliance-strip"><span class="flag-tag">${escHtml(sample.stripTag)}</span>${escHtml(sample.stripText)}</p>
          <p class="sample-source"><span id="inspector-hts">${escHtml(sample.metaRight)}</span> · <span id="ruler-title">${escHtml(sample.rulerTitle)}</span> · <span id="ruler-meta">${escHtml(sample.rulerMeta)}</span></p>
        </details>
      </details>
      <a id="report-docs" href="${escAttr(pagePath(`/tools/${sample.endpointPath.slice('/v1/'.length)}`, locale))}">${msg('apiDetails')} ${icon('arrow')}</a>
    </div>
  </section>`;
}

function renderCodeViewer(
  path: string,
  snippets: ReturnType<typeof purchaseSnippets>,
  locale: Locale,
  preview?: Record<string, unknown>,
): string {
  const msg = messages(locale);
  const defaultTab = preview ? 'request' : 'code';
  const tabs = (['request', 'response', 'code'] as const).map((key) =>
    `<button id="view-${key}" type="button" role="tab" aria-controls="pane-${key}" aria-selected="${key === defaultTab}" tabindex="${key === defaultTab ? '0' : '-1'}" data-view="${key}"${key === 'response' ? ' hidden' : ''}>${key === 'code' ? icon('code') : ''}${msg(key)}</button>`
  ).join('');
  const languages = [['curl', 'cURL'], ['ts', 'TypeScript'], ['mcp', 'MCP'], ['monid', 'Monid']].map(([key, label]) =>
    `<button id="tab-${key}" type="button" role="tab" aria-controls="snippet-code" aria-selected="${key === 'curl'}" tabindex="${key === 'curl' ? '0' : '-1'}" data-snippet-tab="${key}">${label}</button>`
  ).join('');
  return `<section class="code-viewer" id="snippet-panel" data-tab="curl" aria-label="${msg('requestCode')}">
    <div class="viewer-bar">
      ${preview ? `<div class="viewer-tabs interactive" role="tablist" aria-label="${msg('sampleData')}">${tabs}</div>` : `<h3>${icon('code')}${msg('integration')}</h3>`}
      <button id="copy-snippet-btn" type="button" class="copy-code interactive" data-copy-btn data-copy-target="${preview ? 'req-json' : 'snippet-code'}">${icon('copy')}<span aria-live="polite">${msg('copy')}</span></button>
    </div>
    <div class="method-line"><span id="inspector-method">POST</span> <code id="inspector-endpoint">${escHtml(path)}</code></div>
    ${preview ? `<div id="pane-request" role="tabpanel" aria-labelledby="view-request">
      <pre id="req-json" tabindex="0" aria-label="${msg('requestJson')}">${escHtml(JSON.stringify(preview, null, 2))}</pre>
    </div>
    <div id="pane-response" hidden role="tabpanel" aria-labelledby="view-response">
      <div class="response-meta"><strong>200 OK</strong><span id="res-bytes"></span></div>
      <pre id="res-json" tabindex="0" aria-label="${msg('responseJson')}"></pre>
    </div>` : ''}
    <div id="pane-code"${preview ? ' role="tabpanel" aria-labelledby="view-code"' : ''}>
      <div class="language-tabs interactive" role="tablist" aria-label="${msg('codeFormat')}">${languages}</div>
      <pre id="snippet-code" role="tabpanel" tabindex="0" aria-labelledby="tab-curl">${escHtml(snippets.curl.code)}</pre>
      <p id="snippet-label">${escHtml(snippets.curl.title)}</p>
    </div>
  </section>`;
}

function quoteNumber(name: string, label: string, value?: number, constraints = 'min="0" step="0.01"'): string {
  return `<div class="field">
    <label for="live-${name}">${escHtml(label)}</label>
    <input id="live-${name}" name="${name}" type="number" ${constraints} value="${value ?? ''}">
  </div>`;
}

function landedCostGuide(locale: Locale) {
  const msg = messages(locale);
  return `
            <p><a href="${escAttr(pagePath('/#shipment', locale))}" class="btn-secondary btn-inline">${msg('compareCarrier')}</a></p>
            <p>${msg('lookup')}</p>
            <details class="sample-details" open>
              <summary><span>${msg('parameters')}</span><span>${msg('pricingGuide')}</span></summary>
              <div class="table-wrap">
                <table class="ledger-table">
                  <thead>
                    <tr><th>${msg('field')}</th><th>${msg('type')}</th><th>${msg('req')}</th><th>${msg('defaults')}</th></tr>
                  </thead>
                  <tbody>
                    <tr><td data-label="${msg('field')}">hts_code / product_description</td><td class="is-half-mobile" data-label="${msg('type')}">string</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('conditional')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('htsRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">unit_fob_usd / quantity</td><td class="is-half-mobile" data-label="${msg('type')}">num / int</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('yes')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('fobRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">origin_country / shipping_mode</td><td class="is-half-mobile" data-label="${msg('type')}">enum</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">CN | HK → US; express_air | air_freight | ocean_lcl | ocean_fcl</td></tr>
                    <tr><td data-label="${msg('field')}">freight_usd / other_costs_usd</td><td class="is-half-mobile" data-label="${msg('type')}">USD</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('freightRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">freight_quotes_usd</td><td class="is-half-mobile" data-label="${msg('type')}">object</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('comparisonRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">informational_material</td><td class="is-half-mobile" data-label="${msg('type')}">boolean</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('chapter')}</td></tr>
                    <tr><td data-label="${msg('field')}">compare_shipping</td><td class="is-half-mobile" data-label="${msg('type')}">boolean</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('reprice')}</td></tr>
                    <tr><td data-label="${msg('field')}">net_weight_kg / metal_weight_pct</td><td class="is-half-mobile" data-label="${msg('type')}">number</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('conditional')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('netRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">pricing</td><td class="is-half-mobile" data-label="${msg('type')}">object</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('marginRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">target_audience / material_flags</td><td class="is-half-mobile" data-label="${msg('type')}">str / arr</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('ageRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">etd_date / entry_date</td><td class="is-half-mobile" data-label="${msg('type')}">YYYY-MM-DD</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('transitRule')}</td></tr>
                    <tr><td data-label="${msg('field')}">transshipment_country / supplier_name</td><td class="is-half-mobile" data-label="${msg('type')}">ISO2 / str</td><td class="is-half-mobile" data-label="${msg('req')}">${msg('no')}</td><td class="is-block-mobile" data-label="${msg('notes')}">${msg('supplierRule')}</td></tr>
                  </tbody>
                </table>
              </div>
            </details>
            <p>${msg('quoteStatus')}</p>
            <p>${msg('idemRule')}</p>
            <p>${msg('pricingRule')}</p>
            <p>${msg('compactRule')}</p>`;
}

export function recipeNav(locale: Locale, count: number, showMonitors: boolean, current: ProductKind | 'recipes', search?: DirectoryResult) {
  const msg = messages(locale);
  const links: [string, string, string][] = [
    ['recipes', '/recipes', msg('recipeNav', RECIPES.length)],
    ['all', directoryPath('all', search?.query, search?.maxCredits), msg('products', RECIPES.length + count + (showMonitors ? monitorCount : 0))],
    ['sync', directoryPath('sync', search?.query, search?.maxCredits), msg('officialNav', count)],
  ];
  if (showMonitors) links.push(['monitors', directoryPath('monitors', search?.query, search?.maxCredits), msg('monitorTab', monitorCount)]);
  return `<nav class="product-nav" aria-label="${msg('productsHeading')}">${links.map(([kind, path, label]) =>
    `<a href="${escAttr(pagePath(path, locale))}"${kind === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}

export function recipeRows(recipes: readonly RecipeDefinition[], locale: Locale) {
  const policy = recipeSourcePolicy();
  const msg = messages(locale);
  return `<div class="guide-panel guide-list">${recipes.map(recipe => {
    const copy = recipeText(recipe, locale);
    const state = sourceState(recipe, policy, locale);
    return `<article class="api-row recipe-row">
      <div class="guide-title"><h3><a href="${escAttr(pagePath('/recipes/' + recipe.slug, locale))}">${recipe.id} · ${escHtml(copy.name)}</a></h3>
        <div class="api-price">$${decimal(locale, recipe.priceUsd, 2)} <span>${msg('creditShort', recipe.creditsPerCall)}</span></div>
      </div>
      <p>${escHtml(copy.task)}</p>
      <div class="guide-actions"><span class="guide-note">${state.label}</span>
        <a href="${escAttr(pagePath('/?sample=' + recipe.id, locale))}">${msg('recipePreview')} →</a></div>
      <details class="api-examples"><summary>${msg('recipeLink')}</summary>
        <p><code>POST ${escHtml(recipe.routePath)}</code> · MCP <code>${escHtml(recipe.mcpName)}</code></p>
        <p class="guide-note">${msg('requiredSources')} · ${escHtml(recipe.requiredIngredients.join(', '))}</p>
        <p class="guide-note">${msg('otherSources')} · ${escHtml(recipe.freeSources.join(' · '))}</p>
      </details>
    </article>`;
  }).join('')}</div>`;
}

export function renderHomePage(runtime: AppRuntime, showcase: PortalShowcaseData, selection?: ScenarioSelection, locale: Locale = 'en', showMonitors = true, initialRecipe = RECIPES[0]!): string {
  const msg = messages(locale);
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const packs = resolvePacks(runtime);
  const starterPack = packs[0]!;
  const scalePack = packs[2]!;
  const workbenchPresets = showcase.workbenchPresets.map(sample => {
    const view = studioSample(sample);
    return locale === 'en' ? view : localizeSample(view, locale);
  });
  const sampledTools = new Set(workbenchPresets.map(p => p.endpointPath)).size;
  const example = TOOL_SEO_METADATA.inputExample;
  const firstWb = workbenchPresets[0];
  if (!firstWb) {
    throw new Error('renderHomePage requires at least one computed workbench preset');
  }

  const policy = recipeSourcePolicy();
  const recipes = RECIPES.map(recipe => {
    const state = sourceState(recipe, policy, locale);
    const { name, task } = recipeText(recipe, locale);
    return {
      id: recipe.id, endpointPath: recipe.routePath, shortLabel: name, task,
      status: state.label, configured: state.configured, sources: recipe.requiredIngredients.join(' · '),
      price: msg('rate', msg('credits', recipe.creditsPerCall), decimal(locale, recipe.priceUsd, 2)),
      page: pagePath('/recipes/' + recipe.slug, locale),
    };
  });
  const current = recipes.find(r => r.id === initialRecipe.id)!;
  const selectedTool = selection?.tool ?? initialRecipe;
  const selectedInput = selection ? scenarioInput(selection.tool, selection.scenario) : selectedTool.inputExample;
  const snippets = purchaseSnippets(base, selectedTool, selectedInput, locale);
  const x402Status = config.x402.enabled ? msg('enabled', config.x402.network) : msg('wallet');

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({
      origin,
      name: 'UnitCostLab',
      alternateName: 'UnitCostLab Meta-API Studio',
      email: 'support@unitcostlab.com',
      sameAs: ['https://unitcostlab.com'],
    }),
    buildWebSiteJsonLd({
      origin,
      name: msg('studioTitle'),
      inLanguage: locale,
    }),
    buildWebAppJsonLd({
      origin,
      pageUrl: pagePath('/', locale),
      name: msg('studioTitle'),
      description: msg('recipeDescription', RECIPES.length, catalog.length),
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      inLanguage: locale,
      isAccessibleForFree: false,
    }),
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: pagePath('/', locale),
      items: [{ name: locale === 'en' ? 'Meta-API Studio' : msg('studio'), path: pagePath('/', locale) }],
    }),
  ]);

  const quickPresetButtonsHtml = recipes.slice(0, 3).map(r =>
    `<button id="preset-${r.id}" type="button" class="preset-btn" data-preset-btn="${r.id}" aria-pressed="${r.id === current.id}">${r.id} · ${escHtml(r.shortLabel)}</button>`
  ).join('');

  const routeToGroup = new Map(catalog.map((t) => [t.routePath, t.matrixGroup]));
  const presetOptGroupsHtml = GROUP_ORDER.map((groupId) => {
    const items = workbenchPresets.filter((p) => routeToGroup.get(p.endpointPath) === groupId);
    const options = items
      .map(
        (p) =>
          `<option value="${escAttr(p.id)}">${escHtml(p.label)}</option>`,
      )
      .join('\n                  ');
    return `<optgroup label="${escAttr(`${msg(groupMessages[groupId])} (${items.length})`)}">\n                  ${options}\n                </optgroup>`;
  }).join('\n                ');

  const availableTools = selection ? [selection.tool] : [...RECIPES, ...catalog];
  const liveOptionsHtml = availableTools
    .map(
      (t) =>
        `<option value="${escAttr(t.routePath)}"${t.routePath === selectedTool.routePath ? ' selected' : ''}>${escHtml('requiredIngredients' in t ? t.id + ' · ' + recipeText(t, locale).name : getToolPortalCopy(t, locale).cardHeading.replace(/^#\d+\s*/, ''))}</option>`,
    )
    .join('\n                        ');

  const liveDefaults: Record<string, { credits: number; payload: Record<string, unknown> }> = {};
  for (const t of availableTools) {
    const wb = 'requiredIngredients' in t ? undefined : findWorkbenchPresetForToolSlug(showcase, t.slug);
    liveDefaults[t.routePath] = {
      credits: t.creditsPerCall,
      payload: selection ? selectedInput : t.routePath === TOOL_SEO_METADATA.routePath ? example : wb ? wb.requestPayload : t.inputExample,
    };
  }

  const groupIcons = ['box', 'scales', 'code', 'trend'] as const;
  const catalogGroupBlocksHtml = GROUP_ORDER.map((groupId, i) => {
    const tools = catalog.filter(t => t.matrixGroup === groupId);
    const links = tools.map(t =>
      `<a href="${escAttr(pagePath(`/tools/${t.slug}`, locale))}"><span>${escHtml(getToolPortalCopy(t, locale).cardHeading.replace(/^#\d+\s*/, ''))}</span><span>$${decimal(locale, t.priceUsd, 2)} ${icon('arrow')}</span></a>`
    ).join('');
    return `<details class="api-group">
      <summary>${icon(groupIcons[i]!)}<span>${escHtml(msg(groupMessages[groupId]))} (${msg('apiCount', tools.length)})</span>${icon('down')}</summary>
      <div>${links}</div>
    </details>`;
  }).join('');

  const firstCrLabel = selectedTool.creditsPerCall === 1 ? msg('credit') : msg('credits', selectedTool.creditsPerCall);
  const mainHtml = `<div class="studio" data-subject>
    <div class="studio-head">
      <div>
        <h1 id="page-h1">${msg(selection ? 'studioTitle' : 'flagship')}</h1>
        <p>${selection ? msg('requestPreview') : msg('recipeLead')}</p>
      </div>
      <form class="studio-search" role="search" action="/tools" method="get">${locale === 'en' ? '' : `<input type="hidden" name="lang" value="${locale}">`}
        <input id="studio-query" name="q" type="search" placeholder="${showMonitors ? msg('searchProducts') : msg('searchPlaceholder', catalog.length, scenarioCount(catalog))}" maxlength="200" aria-label="${msg('searchApis')}">
        <button type="submit" aria-label="${msg('search')}">${icon('search')}</button>
      </form>
    </div>

    ${recipeNav(locale, catalog.length, showMonitors, selection ? 'sync' : 'recipes')}
    <div class="workbench">
      ${selection ? '' : `<div class="sample-picker interactive">
        <div class="preset-quick-group" role="group" aria-label="${msg('featured')}">${quickPresetButtonsHtml}</div>
        <label class="more-samples" for="preset-select">
          <span class="all-label">${msg('recipeSamples', workbenchPresets.length + recipes.length)}</span>
          <span class="mobile-sample">${icon('grid')}${msg('sample')} <strong id="sample-choice">${escHtml(current.shortLabel)}</strong></span>
          ${icon('down')}
          <select id="preset-select" aria-label="${msg('recipeSamples', workbenchPresets.length + recipes.length)}">
            <optgroup label="${msg('flagship')}">${recipes.map(r =>
              `<option value="${r.id}"${r.id === current.id ? ' selected' : ''}>${r.id} · ${escHtml(r.shortLabel)}</option>`).join('')}</optgroup>
            ${presetOptGroupsHtml}
          </select>
        </label>
      </div>`}
      <div class="sample-pair">
        ${selection ? `<section class="scenario-brief">
          <span class="preview-note">${icon('check')}${msg('requestPreview')}</span>
          <h2>${escHtml(scenarioText(selection.scenario, locale).title)}</h2>
          <p>${escHtml(scenarioText(selection.scenario, locale).summary)}</p>
          <p>${msg('unsent')}</p>
          <a href="${escAttr(pagePath(`/tools/${selectedTool.slug}#${escAttr(selection.scenario.taskSlug)}`, locale))}">${msg('scenario')} ${icon('arrow')}</a>
          <a href="${escAttr(scenarioUrl(selection.scenario, true))}">${msg('requestJson')} ${icon('arrow')}</a>
        </section>` : `<section id="recipe-preview" class="sample-report recipe-preview" aria-labelledby="recipe-title">
            <span class="preview-note">${icon('check')}${msg('requestPreview')}</span>
            <h2 id="recipe-title" aria-live="polite">${current.id} · ${escHtml(current.shortLabel)}</h2>
            <p id="recipe-task">${escHtml(current.task)}</p>
            <div class="recipe-rate"><strong id="recipe-price">${current.price}</strong>
              <span>${msg('sourceCount', recipes.filter(r => r.configured).length, recipes.length)}</span></div>
            <strong id="recipe-status">${current.status}</strong>
            <p>${msg('requiredSources')} · <code id="recipe-sources">${escHtml(current.sources)}</code></p>
            <p class="sample-source">${msg('sourceNote')}</p>
            <a id="recipe-link" href="${escAttr(current.page)}">${msg('recipeLink')} ${icon('arrow')}</a>
          </section>
          ${renderInspector(firstWb, locale)}
          <div id="request-only" hidden>
            <h2>${msg('only')}</h2>
            <p>${msg('noResult')}</p>
            <a id="request-examples" href="${escAttr(pagePath('/tools', locale))}">${msg('apiExamples')} ${icon('arrow')}</a>
          </div>`}
        ${renderCodeViewer(selectedTool.routePath, snippets, locale, selection ? undefined : selectedInput)}
      </div>
      <noscript><p>${msg('noJs')} <a href="${escAttr(pagePath('/tools', locale))}">${msg('browse')}</a></p></noscript>
      <details class="try-panel" id="shipment"${selection ? ' open' : ''}>
        <summary>
          ${icon('terminal')}<strong>${msg('setup')}</strong>
          <span id="live-price">${msg('rate', escHtml(firstCrLabel), decimal(locale, selectedTool.priceUsd, 2))}</span>
          ${icon('down')}
        </summary>
        <div class="try-body">
          <p class="live-note">${msg('reviewRequest')} <a href="${escAttr(pagePath('/pricing#packs', locale))}">${msg('getApiKey')}</a></p>
          <form id="live-try-form" method="post" autocomplete="off">
            <div class="form-grid">
              <div class="field">
                <label for="live-endpoint">${msg('endpoint')}</label>
                <select id="live-endpoint" name="endpoint">
                  ${liveOptionsHtml}
                </select>
              </div>
              <div class="field">
                <label for="live-api-key">${msg('key')}</label>
                <input id="live-api-key" type="password" autocomplete="off" placeholder="ama_live_..."${config.auth.required ? ' required' : ''}>
              </div>
              ${selection ? '<input type="hidden" name="editor" value="json">' : `<div class="field is-wide is-hidden" id="live-editor-wrap">
                <label for="live-editor">${msg('input')}</label>
                <select id="live-editor" name="editor">
                  <option value="guide">${msg('form')}</option>
                  <option value="json">${msg('edit')}</option>
                </select>
              </div>`}
              <div class="field is-wide" id="live-payload-wrap">
                <label for="live-payload">${msg('editOnly')}</label>
                <textarea id="live-payload" name="payload" rows="6" spellcheck="false">${escHtml(JSON.stringify(selectedInput, null, 2))}</textarea>
              </div>
            </div>
            ${selection ? '' : `<div id="live-quote-fields" class="is-hidden">
            <div class="form-grid">
              <div class="field">
                <label for="live-hts-code">${msg('hts')}</label>
                <input id="live-hts-code" name="hts_code" type="text" maxlength="16" value="${example.hts_code}" placeholder="${msg('infer')}">
              </div>
              <div class="field">
                <label for="live-origin">${msg('origin')}</label>
                <select id="live-origin" name="origin_country">
                  <option value="CN" selected>${msg('china')}</option>
                  <option value="HK">${msg('hongKong')}</option>
                </select>
              </div>
              <div class="field is-wide">
                <label for="live-description">${msg('product')}</label>
                <input id="live-description" name="product_description" type="text" maxlength="400" placeholder="${msg('material')}">
              </div>
              <div class="field">
                <label for="live-mode">${msg('mode')}</label>
                <select id="live-mode" name="shipping_mode">
                  <option value="express_air" selected>${msg('expressAir')}</option>
                  <option value="air_freight">${msg('airFreight')}</option>
                  <option value="ocean_lcl">${msg('oceanLcl')}</option>
                  <option value="ocean_fcl">${msg('oceanFcl')}</option>
                </select>
              </div>
              <div class="field">
                <label for="live-audience">${msg('intended')}</label>
                <select id="live-audience" name="target_audience">
                  <option value="general">${msg('general')}</option>
                  <option value="children_under_12">${msg('children')}</option>
                  <option value="adult_collectible_14plus" selected>${msg('collectors')}</option>
                </select>
              </div>
              <div class="field">
                <label for="live-fob">${msg('unitFob')}</label>
                <input id="live-fob" name="unit_fob_usd" type="number" step="any" min="0" max="1000000" value="${example.unit_fob_usd}" required>
              </div>
              <div class="field">
                <label for="live-qty">${msg('qty')}</label>
                <input id="live-qty" name="quantity" type="number" step="1" min="1" max="10000000" value="${example.quantity}" required>
              </div>
              ${quoteNumber('other_costs_usd', msg('otherCost'), example.other_costs_usd)}
              <div class="field">
                <label for="live-basis">${msg('basis')}</label>
                <select id="live-basis" name="basis">
                  <option value="compare">${msg('compareFour')}</option>
                  <option value="quote">${msg('singleQuote')}</option>
                  <option value="carriers">${msg('compareQuotes')}</option>
                  <option value="partial">${msg('subtotal')}</option>
                </select>
              </div>
              ${quoteNumber('freight_usd', msg('freight'))}
              ${quoteNumber('express_air', msg('express'))}
              ${quoteNumber('air_freight', msg('air'))}
              ${quoteNumber('ocean_lcl', msg('lcl'))}
              ${quoteNumber('ocean_fcl', msg('fcl'))}
              ${quoteNumber('unit_weight_kg', msg('weight'), example.unit_weight_kg, 'step="any" min="0" max="10000"')}
              ${quoteNumber('length', msg('length'), example.carton_cm.length, 'step="any" min="0" max="1500"')}
              ${quoteNumber('width', msg('width'), example.carton_cm.width, 'step="any" min="0" max="1500"')}
              ${quoteNumber('height', msg('height'), example.carton_cm.height, 'step="any" min="0" max="1500"')}
              ${quoteNumber('units_per_carton', msg('perCarton'), example.units_per_carton, 'step="1" min="1" max="100000"')}
              ${quoteNumber('net_weight_kg', msg('net'), undefined, 'step="any" min="0"')}
              ${quoteNumber('metal_weight_pct', msg('metal'), undefined, 'step="any" min="0" max="100"')}
            </div>
            <p class="inspector-summary" id="freight-note">${msg('freightNote')}</p>
            <details class="quote-pricing" open>
              <summary>${msg('sale')}</summary>
              <div class="form-grid">
                ${quoteNumber('sale_price_usd', msg('salePrice'), example.pricing.sale_price_usd)}
                ${quoteNumber('target_margin_pct', msg('margin'), example.pricing.target_margin_pct)}
                ${quoteNumber('selling_fee_pct', msg('fee'), example.pricing.selling_fee_pct)}
                ${quoteNumber('fulfillment_per_unit_usd', msg('fulfillment'), example.pricing.fulfillment_per_unit_usd)}
                ${quoteNumber('sellable_units', msg('sellable'), example.pricing.sellable_units, 'step="1" min="1"')}
              </div>
            </details>
            </div>`}
            <div class="try-actions">
              <button id="live-run" type="submit" class="btn-secondary btn-inline" disabled>${selection ? msg('send') : msg('quote')} · ${escHtml(firstCrLabel)}</button>
              <span id="live-try-status" class="try-status" role="status">${msg('ready')} ${escHtml(selectedTool.routePath)}</span>
            </div>
          </form>
          <div id="live-decision" class="quote-decision" aria-live="polite"></div>
          <p class="monitor-next" id="live-monitor" hidden><a></a></p>
          <div id="live-try-output-wrap" class="try-output dark-slot is-hidden">
            <div class="dark-slot-bar">
              <span class="slot-accent">${msg('live')}</span>
              <span id="live-limit">≤ 3 KB</span>
            </div>
            <pre id="live-try-output" class="is-compact"></pre>
          </div>
        </div>
      </details>
    </div>
  </div>

  <section class="studio-directory" aria-labelledby="registry-heading">
    ${showMonitors ? `<p id="sample-monitor" class="monitor-next" hidden><a></a></p>` : ''}
    <div class="directory-head">
      <h2 id="registry-heading">${msg('catalog')}</h2>
      <a href="${escAttr(pagePath('/tools', locale))}">${msg('browseCount', RECIPES.length + catalog.length)} ${icon('arrow')}</a>
    </div>
    <div class="api-groups recipe-groups">${recipes.map(r =>
      `<a href="${escAttr(r.page)}"><span>${r.id} · ${escHtml(r.shortLabel)}</span>${icon('arrow')}</a>`).join('')}</div>
    <h3>${msg('official')}</h3>
    <div class="api-groups">${catalogGroupBlocksHtml}</div>
  </section>

  <section class="connect-strip" aria-labelledby="connect-heading">
    <div>
      <h2 id="connect-heading">${msg('sharedKey')}</h2>
      <p>${msg('packRange', starterPack.credits.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'), starterPack.priceUsd)}</p>
      <a ${renderLinkAttrs(starterPack.external ? starterPack.href : pagePath(starterPack.href, locale), starterPack.external)}>${starterPack.external ? `${msg('buyStarter', starterPack.priceUsd)} ${icon('external')}` : `${msg('compare')} ${icon('arrow')}`}</a>
    </div>
    <div>
      <h3>${msg('remote')}</h3>
      <div class="server-url">
        <code id="mcp-endpoint-url">${escHtml(base + (selection ? mcpRoute(selection.tool) : '/mcp/recipes'))}</code>
        <button id="copy-mcp-url" type="button" class="interactive" data-copy-btn data-copy-target="mcp-endpoint-url" aria-label="${msg('copyMcp')}">${icon('copy')}<span aria-live="polite">${msg('copy')}</span></button>
      </div>
    </div>
  </section>
  <details class="studio-info">
    <summary>${msg('scope')} ${icon('down')}</summary>
    <p class="geo-summary">${msg('homeOverview', RECIPES.length + catalog.length, scenarioCount(catalog), workbenchPresets.length, sampledTools, escHtml(htsStore.meta.releaseName), sanctionsStore.totalEntries.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'), decimal(locale, scalePack.priceUsd / scalePack.credits, 4), decimal(locale, starterPack.priceUsd / starterPack.credits, 4))}</p>
    <p>${msg('availability', escHtml(x402Status))}</p>
    ${renderSealSvg(`UCL-SPEC · ${RECIPES.length + catalog.length} APIS · 400/503=$0`)}
  </details>`;

  const embeddedData = safeJsonForScript({
    monitorSuggestions: showMonitors ? productMap(locale, catalog.map(t => t.slug)) : {},
    mcpBase: base,
    presets: selection ? [] : workbenchPresets,
    snippets,
    recipes: selection ? [] : recipes,
    presetSnippets: selection ? {} : Object.fromEntries(workbenchPresets.map(p =>
      [p.id, purchaseSnippets(base, catalog.find(t => t.routePath === p.endpointPath)!, p.requestPayload, locale)])),
    purchaseSnippets: selection ? {} : Object.fromEntries(RECIPES.filter(r => r !== initialRecipe)
      .map(r => [r.routePath, purchaseSnippets(base, r, r.inputExample, locale)])),
    liveDefaults,
  });

  const extraScripts = `<script id="portal-presets-data" type="application/json">${embeddedData}</script>
  <script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`;

  return renderShell({
    showMonitors,
    runtime, locale,
    title: msg('flagship') + ' · UnitCostLab',
    description: msg('recipeDescription', RECIPES.length, catalog.length),
    switchPath: selection ? scenarioUrl(selection.scenario) : initialRecipe === RECIPES[0] ? '/' : '/?sample=' + initialRecipe.id,
    filtered: !!selection,
    canonicalPath: selection ? scenarioUrl(selection.scenario) : '/',
    activeNav: 'home',
    jsonLdScript,
    mainHtml,
    extraScripts,
  });
}

export function renderToolsDirectoryPage(runtime: AppRuntime, showcase: PortalShowcaseData, search?: DirectoryResult, locale: Locale = 'en', kind: ProductKind = 'all', showMonitors = true): string {
  const msg = messages(locale);
  const { config } = runtime;
  const origin = normalizeOrigin(config.publicBaseUrl);
  const catalog = getStudioToolCatalog(config);
  const isMonitor = kind === 'monitors';
  const include = showMonitors && kind !== 'sync';
  const path = isMonitor ? '/monitors' : '/tools';
  const monitorHits = findMonitors(locale, search?.query, search?.maxCredits);
  const cards = include ? monitorHits.cards : [];
  const recipes = kind === 'all' ? findRecipes(search?.query, search?.maxCredits) : undefined;
  const recipeCount = recipes ? RECIPES.length : 0;
  const count = recipeCount + (isMonitor ? 0 : catalog.length) + (include ? monitorCount : 0);
  const heading = isMonitor ? msg('monitorName') : recipes ? msg('productsHeading') : msg('official');
  const intro = isMonitor ? msg('monitorLead') : recipes ? msg('recipeLead') : msg('catalogIntro', catalog.length, scenarioCount(catalog));
  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: msg('studioTitle'), inLanguage: locale }),
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: heading,
      description: intro,
      url: origin + pagePath(path, locale),
      inLanguage: locale,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: heading,
      url: origin + pagePath(path, locale),
      numberOfItems: count,
      itemListElement: [...(recipes ? RECIPES : []).map((r, idx) => ({
        '@type': 'ListItem', position: idx + 1, name: recipeText(r, locale).name,
        url: origin + pagePath('/recipes/' + r.slug, locale),
      })), ...(isMonitor ? [] : catalog).map((t, idx) => ({
        '@type': 'ListItem',
        position: recipeCount + idx + 1,
        name: `#${t.index} ${toolText(t, locale)?.name ?? t.title}`,
        url: origin + pagePath(`/tools/${t.slug}`, locale),
      })), ...(include ? monitorCards(locale) : []).map((m,i) => ({
        '@type':'ListItem', position:recipeCount+(isMonitor ? 0 : catalog.length)+i+1, name:m.title,
        url:origin+pagePath('/monitors/'+m.slug,locale),
      }))],
    },
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: pagePath(path, locale),
      items: [
        { name: locale === 'en' ? 'Meta-API Studio' : msg('studio'), path: pagePath('/', locale) },
        { name: heading, path: pagePath(path, locale) },
      ],
    }),
  ]);

  const samples = showcase.workbenchPresets;
  const sampledTools = new Set(samples.map(p => p.endpointPath)).size;

  function renderRows(matches: DirectoryResult['matches']) {
    return matches.map(({ tool: t, scenarios }) => {
      const copy = getToolPortalCopy(t, locale);
      const source = offers.get('#' + t.index);
      const sample = scenarios[0];
      const fields = sample && search?.query ? sampleFields(scenarioInput(t, sample)) : [];
      const query = search?.query.toLowerCase() ?? '';
      if (fields.includes(query)) fields.unshift(query);
      const inputs = [...new Set(fields)].slice(0, 5).map(key => escHtml(key)).join(', ');
      const label = copy.cardHeading.replace(/^#\d+\s*/, '');
      return `<article class="api-row">
          <div class="guide-title">
            <h3><a href="${escAttr(pagePath(`/tools/${t.slug}`, locale))}">${escHtml(label)}</a></h3>
            <div class="api-price">$${decimal(locale, t.priceUsd, 2)} <span>${msg('creditShort', t.creditsPerCall)}</span></div>
          </div>
          <p class="guide-note">${escHtml(copy.compactTask)}</p>
          <details class="api-examples"${search?.query && matches.length <= 3 ? ' open' : ''}>
            <summary>${scenarios.length === 1 ? msg('reqOne') : msg('reqMany', scenarios.length)}</summary>
            ${source ? `<p class="guide-note" lang="en">${escHtml(source.source)} · ${escHtml(source.input)}. ${escHtml(source.coverage)}</p>` : ''}
            <p class="guide-note">${msg('for', escHtml(copy.compactAudience))} <code>POST ${escHtml(t.routePath)}</code> · MCP <code>${escHtml(t.mcpName)}</code></p>
            ${scenarios.map((s, i) => `<div class="api-example">
              <div>
                <a href="${escAttr(pagePath(`/tools/${t.slug}#${escAttr(s.taskSlug)}`, locale))}">${escHtml(scenarioText(s, locale).title)}</a>
                ${i === 0 && inputs ? `<p class="guide-note">${escHtml(scenarioText(s, locale).summary)}</p>
                <p class="guide-note">${msg('fields')} <code>${inputs}</code></p>` : ''}
              </div>
              <a href="${escAttr(pagePath(scenarioUrl(s), locale))}" aria-label="${msg('previewFor', escAttr(scenarioText(s, locale).title))}">${msg('openPreview')}</a>
            </div>`).join('')}
            <div class="guide-actions">
              <a href="${escAttr(pagePath(`/tools/${t.slug}`, locale))}">${msg('apiDetails')}</a>
              <a href="${escAttr(pagePath(`/docs#${t.slug}`, locale))}">${msg('requestFields')}</a>
            </div>
          </details>
        </article>`;
    }).join('\n');
  }

  const groups = GROUP_ORDER.map((id) => ({
    id, name: msg(groupMessages[id]), tools: catalog.filter(t => t.matrixGroup === id),
  }));
  const recipeList = !recipes || (!recipes.matches.length && !recipes.overBudget) ? '' : `
    <section class="guide-section" id="recipe-results">
      <h2>${search ? msg('recipeMatches', recipes.matches.length) : msg('flagship')}${recipes.overBudget ? msg('over', recipes.overBudget) : ''}</h2>
      ${recipes.matches.length ? recipeRows(recipes.matches, locale) :
        `<p class="guide-panel">${msg('recipeBudget', recipes.minimumCredits!)}</p>`}
    </section>`;
  const noSync = isMonitor || (search && !search.matches.length && !search.overBudget && (cards.length > 0 || recipeList));
  const monitorList = !include || (!isMonitor && !cards.length && !monitorHits.overBudget) ? '' : `
    <section class="guide-section" id="monitor-results">
      <h2>${search ? msg('monitorResults',cards.length) : msg(isMonitor ? 'monitorCases' : 'monitorName')}</h2>
      ${cards.length ? monitorRows(locale,cards) :
        `<p class="guide-panel">${monitorHits.minimumCredits ? msg('monitorBudget',monitorHits.minimumCredits) : msg('none')}</p>`}
    </section>`;
  const groupsHtml = noSync ? '' : search ? `<section class="guide-section" aria-labelledby="match-heading">
        <h2 id="match-heading">${search.matches.length === 1 ? msg('matchOne') : msg('matchMany', search.matches.length)}${search.overBudget ? msg('over', search.overBudget) : ''}</h2>
        ${search.matches.length ? `<div class="guide-panel guide-list">${renderRows(search.matches)}</div>` : `
          <div class="guide-panel">
            <p>${search.minimumCredits !== undefined
              ? msg('budget', search.minimumCredits)
              : msg('none')}</p>
            <div class="guide-actions">
              ${search.minimumCredits !== undefined ? `<a href="${escAttr(pagePath('/tools?q=' + encodeURIComponent(search.query), locale))}">${msg('remove')}</a>` : ''}
              <a href="${escAttr(pagePath('/tools', locale))}">${msg('browseCount', RECIPES.length + catalog.length)}</a>
            </div>
          </div>`}
      </section>` : groups.map(({ id, name, tools }) => `
        <details id="group-${escAttr(id)}" class="catalog-group guide-section"${recipes ? '' : ' open'}>
          <summary><h2>${escHtml(name)}</h2><span class="guide-group-count">${msg('apiCount', tools.length)}</span></summary>
          <div class="guide-panel guide-list">
            ${renderRows(tools.map(tool => ({ tool, scenarios: tool.scenarios })))}
          </div>
        </details>`).join('');

  const mainHtml = `<section class="guide" data-subject aria-labelledby="page-h1">
      <header class="guide-header">
        <h1 id="page-h1">${heading}</h1>
        <p>${intro}</p>
      </header>
      ${recipeNav(locale, catalog.length, showMonitors, kind, search)}
      <form class="guide-panel task-finder" role="search" action="${path}" method="get">${kind === 'sync' ? '<input type="hidden" name="kind" value="sync">' : ''}${locale === 'en' ? '' : `<input type="hidden" name="lang" value="${locale}">`}
        <div class="field">
          <label for="task-query">${msg('task')}</label>
          <input id="task-query" type="search" name="q" maxlength="200" value="${escAttr(search?.query ?? '')}" placeholder="${msg(isMonitor ? 'monitorTry' : 'try')}" autocomplete="off">
        </div>
        <div class="field">
          <label for="credit-limit">${msg('max')}</label>
          <input id="credit-limit" type="number" name="max_credits" inputmode="numeric" min="0" max="9999" placeholder="${msg('any')}" value="${search?.maxCredits ?? ''}">
        </div>
        <button class="btn-secondary" type="submit">${icon('search')}${msg('search')}</button>
        <p class="guide-note">${msg('searchHelp')} ${search ? `<a href="${escAttr(pagePath(directoryPath(kind), locale))}">${msg('clear')}</a>` : ''}</p>
      </form>
      <div class="guide-columns">
        <nav class="guide-nav catalog-nav" aria-label="${msg('browseBy')}">
          ${isMonitor ? `<h2>${msg('monitorConnect')}</h2>
          <p class="guide-note">${msg('monitorData')}</p>
          <p class="guide-note">${msg('monitorBilling')}</p>
          <div class="guide-links">
            <a href="${escAttr(pagePath('/docs#monitors',locale))}">${msg('monitorContract')}</a>
            <a href="${escAttr(pagePath('/pricing#monitors',locale))}">${msg('monitorPrices')}</a>
            <a href="/openapi/monitors.json">OpenAPI</a>
          </div>` : `<h2>${msg('categories')}</h2>
          <div class="guide-links">
            ${recipeList ? `<a href="#recipe-results">${msg('flagship')}<span>${recipes!.matches.length}</span></a>` : ''}
            ${groups.map(({ id, name, tools }) => `<a href="${search ? pagePath('/tools', locale) : ''}#group-${escAttr(id)}">${escHtml(name)}<span>${tools.length}</span></a>`).join('')}
          </div>
          ${include && monitorList ? `<a class="monitor-jump" href="#monitor-results">${msg('monitorTab',cards.length)} ↓</a>` : ''}
          <h2>${msg('perCall')}</h2>
          <p class="guide-note">${msg('listHint')} <a href="${escAttr(pagePath('/pricing#endpoint-rates', locale))}">${msg('compareRates')}</a>.</p>
          <p class="guide-note">${msg('byTool', `<a href="${escAttr(pagePath('/#preset-select', locale))}">${msg('studioLink')}</a>`, samples.length, sampledTools)}</p>`}
        </nav>
        <div>${recipeList}${recipes && !search ? `<h2 class="official-title">${msg('official')}</h2>` : ''}${groupsHtml}${monitorList}</div>
      </div>
      ${renderSealSvg(`UCL-SPEC · ${count}-TOOL MATRIX`)}
    </section>`;

  return renderShell({
    showMonitors,
    runtime, locale,
    title: isMonitor ? heading + ' · UnitCostLab' : recipes ? msg('productsTitle', RECIPES.length)+' · UnitCostLab' : msg('catalogTitle', catalog.length),
    description: isMonitor ? intro : recipes ? msg('recipeDescription', RECIPES.length, catalog.length) : msg('catalogDescription', catalog.length, scenarioCount(catalog)),
    canonicalPath: path,
    filtered: !!search || kind === 'sync',
    switchPath: directoryPath(kind,search?.query,search?.maxCredits),
    activeNav: 'tools',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
  });
}

function guideCode(locale: Locale, id: string, title: string, code: string): string {
  const msg = messages(locale);
  return `<div class="dark-slot">
    <div class="dark-slot-bar">
      <span class="slot-accent">${escHtml(title)}</span>
      <button type="button" class="btn-copy-dark" data-copy-btn data-copy-target="${escAttr(id)}" aria-label="${msg('copy')} ${escAttr(title)}">${icon('copy')}<span aria-live="polite">${msg('copy')}</span></button>
    </div>
    <pre id="${escAttr(id)}">${escHtml(code)}</pre>
  </div>`;
}

function guideFaqs(faqs: ReadonlyArray<{ question: string; answer: string }>): string {
  return `<div class="guide-panel guide-list">${faqs.map(f => `<details class="guide-disclosure">
      <summary>${escHtml(f.question)}</summary>
      <p>${escHtml(f.answer)}</p>
    </details>`).join('')}</div>`;
}

function balanceCommand(base: string): string {
  return `curl -fsS ${base}/v1/account/balance \\\n  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY"`;
}

function buildToolFaqs(tool: StudioToolCatalogEntry, base: string, locale: Locale): ReadonlyArray<{ question: string; answer: string }> {
  const msg = messages(locale);
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const scaleEffective = decimal(locale, (scale.priceUsd / scale.credits) * tool.creditsPerCall, 4);
  return [
    { question: msg('when'), answer: toolText(tool, locale)?.description ?? tool.description },
    {
      question: msg('howMuch'),
      answer: msg('callCost', tool.creditsPerCall, decimal(locale, tool.priceUsd, 2), scaleEffective),
    },
    {
      question: msg('connectClient'),
      answer: msg('clientAnswer', base + mcpRoute(tool), tool.mcpName),
    },
    { question: msg('howLong'), answer: msg('latency', tool.latencyTarget) },
  ];
}

export function renderToolDetailPage(
  runtime: AppRuntime,
  tool: StudioToolCatalogEntry,
  showcase: PortalShowcaseData,
  locale: Locale = 'en',
  showMonitors = true,
): string {
  const msg = messages(locale);
  const text = toolText(tool, locale);
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const source = findWorkbenchPresetForToolSlug(showcase, tool.slug);
  const wb = source && locale !== 'en' ? localizeSample(studioSample(source), locale) : source;
  const related = catalog.filter((t) => t.matrixGroup === tool.matrixGroup && t.slug !== tool.slug);
  const reqObj = wb ? wb.requestPayload : tool.inputExample;
  const faqs = buildToolFaqs(tool, base, locale);

  const copy = getToolPortalCopy(tool, locale);
  const seoTitle = text ? copy.displayH1 + ' — UnitCostLab' : TOOL_SEO_TITLES[tool.slug] ?? `${copy.displayH1} — UnitCostLab Meta-API Studio`;
  const seoDesc = text ? copy.compactTask + ' · ' + msg('perSuccess', decimal(locale, tool.priceUsd, 2)) :
    TOOL_SEO_DESCRIPTIONS[tool.slug] ??
    `POST ${tool.routePath} (${msg('creditShort', tool.creditsPerCall)} / $${decimal(locale, tool.priceUsd, 2)}): ${copy.compactTask} 400/503=$0.`;

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: msg('studioTitle'), inLanguage: locale }),
    {
      '@context': 'https://schema.org',
      '@type': 'WebAPI',
      name: `${text?.name ?? tool.title} — UnitCostLab API`,
      description: seoDesc,
      url: origin + pagePath(`/tools/${tool.slug}`, locale),
      documentation: origin + pagePath(`/docs#${tool.slug}`, locale),
      termsOfService: origin + pagePath(`/pricing`, locale),
      provider: {
        '@type': 'Organization',
        name: 'UnitCostLab',
        url: origin,
      },
      offers: {
        '@type': 'Offer',
        price: tool.priceUsd.toFixed(2),
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
        url: origin + pagePath(`/pricing`, locale),
      },
    },
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: pagePath(`/tools/${tool.slug}`, locale),
      items: [
        { name: locale === 'en' ? 'Meta-API Studio' : msg('studio'), path: pagePath('/', locale) },
        { name: locale === 'en' ? 'Tools' : msg('catalog'), path: pagePath('/tools', locale) },
        { name: text?.name ?? tool.shortLabel, path: pagePath(`/tools/${tool.slug}`, locale) },
      ],
    }),
    buildFaqJsonLd(faqs),
  ]);

  const snippets = purchaseSnippets(base, tool, reqObj, locale);

  const liveProofHtml = wb
    ? `<section class="guide-section guide-panel sample-output" aria-labelledby="h-live-proof">
        <h2 id="h-live-proof">${msg('sampleResult')}</h2>
        <p class="guide-note">${escHtml(locale === 'en' ? sampleIntro(wb) : wb.summary)}</p>
        <div class="kpi-strip">
          ${wb.kpis.map(kpi => `<div class="kpi-cell">
              <span class="kpi-label">${escHtml(kpi.label)}</span>
              <span class="kpi-val${kpiToneClass(kpi.tone)}">${escHtml(kpi.value)}</span>
              <span class="kpi-sub">${escHtml(kpi.sub)}</span>
            </div>`).join('')}
        </div>
        <div class="proof-callout${wb.calloutAlert ? ' is-alert' : ''}">
          <strong>${escHtml(wb.calloutTitle)}</strong> ${escHtml(wb.calloutText)}
        </div>
        <details class="guide-disclosure">
          <summary>${msg('bothJson')}</summary>
          ${guideCode(locale, 'tool-sample-input', msg('body'), JSON.stringify(wb.requestPayload, null, 2))}
          ${guideCode(locale, 'tool-sample-response', `HTTP 200 · ${wb.responseBudgetLabel}`, JSON.stringify(wb.responsePayload, null, 2))}
        </details>
      </section>`
    : '';

  const guidance = text?.guidance ?? releaseGuidance(tool.slug);
  const scenariosHtml = tool.scenarios.map(s => `<article id="${escAttr(s.taskSlug)}" class="scenario-card">
      <h3>${escHtml(scenarioText(s, locale).title)}</h3>
      <p class="guide-note">${escHtml(scenarioText(s, locale).summary)}</p>
      <a href="${escAttr(pagePath(scenarioUrl(s), locale))}" aria-label="${msg('previewEdit', escAttr(scenarioText(s, locale).title))}">${msg('openPreview')} ${icon('arrow')}</a>
      <details class="api-examples">
        <summary>${msg('requestJson')}</summary>
        ${guideCode(locale, `input-${s.taskSlug}`, 'JSON', JSON.stringify(scenarioInput(tool, s), null, 2))}
      </details>
    </article>`).join('');

  const mainHtml = `<section class="guide" data-subject aria-labelledby="page-h1">
      <header class="guide-header">
        <h1 id="page-h1">${escHtml(copy.displayH1)}</h1>
        <p>${escHtml(copy.compactTask)}</p>
        ${showMonitors ? monitorRecommendation(locale,tool.slug) : ''}
        <div class="guide-actions">
          <code>POST ${escHtml(tool.routePath)}</code>
          <button type="button" class="guide-plain" data-copy-btn data-copy="${escAttr(base + tool.routePath)}">${icon('copy')}<span aria-live="polite">${msg('copyUrl')}</span></button>
        </div>
        <nav class="guide-quick" aria-label="${msg('shortcuts')}">
          <a href="#h-scenarios">${msg('examples')}</a>
          <a href="#h-code">${msg('code')}</a>
          <span>${msg('perSuccess', decimal(locale, tool.priceUsd, 2))}</span>
        </nav>
      </header>
      <div class="guide-detail">
        <div>
          ${liveProofHtml}
          <section class="guide-section" aria-labelledby="h-scenarios">
            <h2 id="h-scenarios">${msg('requests')}</h2>
            <p class="guide-note">${msg('requestRate', tool.creditsPerCall)}</p>
            <div class="guide-panel guide-list">
              ${scenariosHtml}
            </div>
          </section>
          <section class="guide-section" aria-labelledby="h-code">
            <h2 id="h-code">${msg('callApi')}</h2>
            <p class="guide-note">${msg('unique')}</p>
            ${guideCode(locale, 'tool-curl-code', 'REST · cURL', snippets.curl.code)}
            <details class="guide-disclosure">
              <summary>${msg('useMcp')}</summary>
              <p>${msg('sendBody', escHtml(base + mcpRoute(tool)))}</p>
              ${guideCode(locale, 'tool-mcp-code', 'MCP · JSON-RPC', snippets.mcp.code)}
            </details>
          </section>
          <section class="guide-section" aria-labelledby="h-spec">
            <h2 id="h-spec">${msg('limits')}</h2>
            <div class="guide-panel guide-list">
              <details class="guide-disclosure">
                <summary>${msg('audience')}</summary>
                <p>${escHtml(text?.audience ?? tool.audience)}</p>
                <p class="guide-note">${escHtml(text?.topics ?? [tool.domain, ...tool.tags.slice(0, 4)].join(' · '))}</p>
              </details>
              ${guidance.length ? `<details class="guide-disclosure">
                <summary>${msg('interpretation')}</summary>
                ${guidance.map(line => `<p>${escHtml(line)}</p>`).join('')}
              </details>` : ''}
              ${tool.slug === 'cn-us-landed-cost' ? `<details class="guide-disclosure"><summary>${msg('shipment')}</summary>${landedCostGuide(locale)}</details>` : ''}
            </div>
          </section>
          <section class="guide-section" aria-labelledby="h-tool-faq">
            <h2 id="h-tool-faq">${msg('faq')}</h2>
            ${guideFaqs(faqs)}
          </section>
        </div>
        <aside class="guide-nav" aria-label="${msg('callPrice')}">
          <div class="guide-panel call-rate">
            <h2>${msg('perCall')}</h2>
            <p><strong>$${decimal(locale, tool.priceUsd, 2)}</strong> · ${msg('credits', tool.creditsPerCall)}</p>
            <p class="guide-note">${msg('listRate')}</p>
            <a class="btn-secondary" href="#h-scenarios">${tool.scenarios.length === 1 ? msg('seeOne') : msg('seeMany', tool.scenarios.length)}</a>
            <div class="guide-links">
              <a href="#h-code">${msg('integration')}</a>
              <a href="${escAttr(pagePath(`/docs#${tool.slug}`, locale))}">${msg('requestFields')}</a>
              <a href="${escAttr(pagePath('/pricing#packs', locale))}">${msg('creditPacks')}</a>
            </div>
          </div>
          <details class="guide-disclosure">
            <summary>${msg('related')}</summary>
            <div class="guide-links">
              ${related.map(r => `<a href="${escAttr(pagePath(`/tools/${r.slug}`, locale))}">${escHtml(toolText(r, locale)?.name ?? r.shortLabel.replace(/^#\d+\s*/, ''))}<span>${msg('creditShort', r.creditsPerCall)}</span></a>`).join('')}
            </div>
          </details>
          <a href="${escAttr(pagePath('/tools', locale))}">${msg('allApis', RECIPES.length + catalog.length)}</a>
        </aside>
      </div>
      ${renderSealSvg(`UCL-SPEC · #${tool.index} · ${tool.creditsPerCall} CR`)}
    </section>`;

  return renderShell({
    showMonitors,
    runtime, locale,
    title: seoTitle,
    description: seoDesc,
    canonicalPath: `/tools/${tool.slug}`,
    activeNav: 'tools',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
  });
}

export function renderDocsPage(runtime: AppRuntime, locale: Locale = 'en', showMonitors = true): string {
  const msg = messages(locale);
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: msg('studioTitle'), inLanguage: locale }),
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: pagePath('/docs', locale),
      items: [
        { name: locale === 'en' ? 'Meta-API Studio' : msg('studio'), path: pagePath('/', locale) },
        { name: locale === 'en' ? 'API Reference' : msg('reference'), path: pagePath('/docs', locale) },
      ],
    }),
  ]);

  const mcpCallJson = JSON.stringify(
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: RECIPES[0]!.mcpName,
        arguments: RECIPES[0]!.inputExample,
      },
    },
    null,
    2,
  );

  const toolSectionsHtml = catalog
    .map((t) => {
      const copy = getToolPortalCopy(t, locale);
      const exampleKeys = Object.entries(t.inputExample).slice(0, 6);
      const paramRows = exampleKeys
        .map(([k, v]) => {
          const valType = Array.isArray(v) ? 'array' : typeof v;
          const value = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
          const preview = value.length > 88 ? value.slice(0, 87) + '…' : value;
          return `<tr><td data-label="${msg('field')}">${escHtml(k)}</td><td class="is-half-mobile" data-label="${msg('type')}">${escHtml(valType)}</td><td class="is-block-mobile" data-label="${msg('example')}">${escHtml(preview)}</td></tr>`;
        })
        .join('\n                      ');

      const name = copy.cardHeading.replace(/^#\d+\s*/, '');
      return `<details class="guide-disclosure reference-row">
          <summary><span>${escHtml(name)}<code>POST ${escHtml(t.routePath)}</code></span><span class="guide-group-count">${msg('creditShort', t.creditsPerCall)}</span></summary>
          <div id="${escAttr(t.slug)}">
            <h3 id="tool-${escAttr(t.slug)}">${escHtml(name)}</h3>
            <p>${escHtml(copy.compactTask)}</p>
            <p class="guide-note">MCP <code>${escHtml(t.mcpName)}</code> ${msg('target', escHtml(t.latencyTarget), decimal(locale, t.priceUsd, 2))}</p>
            <div class="guide-actions">
              <a href="${escAttr(pagePath(`/tools/${t.slug}`, locale))}">${msg('viewExamples')}</a>
              <button type="button" class="guide-plain" data-copy-btn data-copy="${escAttr(base + t.routePath)}">${icon('copy')}<span aria-live="polite">${msg('copyUrl')}</span></button>
            </div>
            <p class="guide-note">${msg('schema')}</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>${msg('field')}</th><th>${msg('type')}</th><th>${msg('example')}</th></tr>
                </thead>
                <tbody>
                  ${paramRows}
                </tbody>
              </table>
            </div>
            ${(toolText(t, locale)?.guidance ?? releaseGuidance(t.slug)).map(line => `<p>${escHtml(line)}</p>`).join('')}
            ${t.slug === 'cn-us-landed-cost' ? landedCostGuide(locale) : ''}
          </div>
        </details>`;
    }).join('');

  const mainHtml = `<section class="guide" data-subject aria-labelledby="page-h1">
      <header class="guide-header">
        <h1 id="page-h1">${msg('reference')}</h1>
        <p>${msg('refIntro', RECIPES.length + catalog.length)}</p>
        <nav class="guide-quick" aria-label="${msg('refLinks')}">
          <a href="#endpoints">${msg('endpoints')}</a>
          <a href="#docs-mcp">MCP</a>
          <a href="#error-contract">${msg('errors')}</a>
        </nav>
      </header>
      <div class="guide-columns">
        <nav class="guide-nav docs-nav" aria-label="${msg('onPage')}">
          <h2>${msg('gettingStarted')}</h2>
          <div class="guide-links">
            <a href="#quick-start">${msg('checkKey')}</a>
            <a href="#docs-mcp">${msg('connect')}</a>
            <a href="#error-contract">${msg('errorsBilling')}</a>
            ${showMonitors ? `<a href="#monitors">${msg('monitorTab',monitorCount)}</a>` : ''}
            <a href="#endpoints">${msg('allEndpoints')}<span>${RECIPES.length + catalog.length}</span></a>
          </div>
          <h2>${msg('find')}</h2>
          ${GROUP_ORDER.map(id => `<details>
            <summary>${escHtml(msg(groupMessages[id]))}</summary>
            ${catalog.filter(t => t.matrixGroup === id).map(t =>
              `<a href="#${escAttr(t.slug)}">${escHtml(toolText(t, locale)?.name ?? t.shortLabel.replace(/^#\d+\s*/, ''))}</a>`).join('')}
          </details>`).join('')}
          <h2>${msg('specs')}</h2>
          <div class="guide-links">
            <a href="/openapi.json">OpenAPI 3.1<span>JSON</span></a>
            <a href="/monid-connector.json">Monid<span>JSON</span></a>
            <a href="/llms.txt">${msg('agents')}<span>TXT</span></a>
          </div>
        </nav>
        <div>
          <section class="guide-section guide-panel" id="quick-start" aria-labelledby="h-check-key">
            <h2 id="h-check-key">${msg('checkFree')}</h2>
            <p>${msg('terminal')}</p>
            ${guideCode(locale, 'docs-balance', 'GET /v1/account/balance', balanceCommand(base))}
            <p class="guide-note">${msg('remaining')}</p>
            <div class="guide-actions">
              <a href="${escAttr(pagePath('/tools', locale))}">${msg('browseRequests')}</a>
              <a href="${escAttr(pagePath('/checkout/success', locale))}">${msg('claimPurchased')}</a>
            </div>
          </section>
          <section class="guide-section" id="docs-mcp" aria-labelledby="h-mcp">
            <h2 id="h-mcp">${msg('connectRemote')}</h2>
            <p>${msg('streamable')}</p>
            <div class="guide-actions">
              <code>${escHtml(base)}/mcp/recipes</code>
              <button type="button" class="guide-plain" data-copy-btn data-copy="${escAttr(base)}/mcp/recipes">${icon('copy')}<span aria-live="polite">${msg('copyUrl')}</span></button>
            </div>
            <details class="guide-disclosure">
              <summary>${msg('mcpExample')}</summary>
              <p>${msg('recipeMcp')}</p>
              ${guideCode(locale, 'docs-mcp-call', 'POST /mcp/recipes · JSON-RPC', mcpCallJson)}
            </details>
          </section>
          <section id="error-contract" class="guide-section" aria-labelledby="h-errors">
            <h2 id="h-errors">${msg('errorsBilling')}</h2>
            <p>${msg('freeErrors')}</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead><tr><th>${msg('status')}</th><th>${msg('next')}</th></tr></thead>
                <tbody>
                  <tr><td data-label="${msg('status')}">400 / 413</td><td data-label="${msg('next')}">${msg('badInput')}</td></tr>
                  <tr><td data-label="${msg('status')}">401 / 402</td><td data-label="${msg('next')}">${msg('badKey')}</td></tr>
                  <tr><td data-label="${msg('status')}">429</td><td data-label="${msg('next')}">${msg('retry')}</td></tr>
                  <tr><td data-label="${msg('status')}">503</td><td data-label="${msg('next')}">${msg('down')}</td></tr>
                </tbody>
              </table>
            </div>
            <details class="guide-disclosure">
              <summary>${msg('validation')}</summary>
              <p class="geo-summary">${msg('checksOverview', escHtml(htsStore.meta.releaseName), escHtml(sanctionsStore.version))}</p>
            </details>
          </section>
          <section class="guide-section" id="endpoints" aria-labelledby="h-endpoints">
            <h2 id="h-endpoints">${msg('endpoints')}</h2>
            <h3>${msg('flagship')}</h3>
            ${recipeRows(RECIPES, locale)}
            <h3 class="official-title">${msg('official')}</h3>
            <div class="guide-panel guide-list">${toolSectionsHtml}</div>
          </section>
          ${showMonitors ? monitorInfo(locale, origin, false) : ''}
        </div>
      </div>
      ${renderSealSvg(`UCL-SPEC · ${RECIPES.length + catalog.length}-API REF · v${PORTAL_VERSION}`)}
    </section>`;

  return renderShell({
    showMonitors,
    runtime, locale,
    title: msg('docsTitle', PORTAL_VERSION),
    description:
      msg('docsDescription', RECIPES.length + catalog.length),
    canonicalPath: '/docs',
    activeNav: 'docs',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
  });
}

function buildPricingFaqs(toolCount: number, x402Enabled: boolean, locale: Locale): ReadonlyArray<{ question: string; answer: string }> {
  const msg = messages(locale);
  return [
    {
      question: msg('freeFAQ'),
      answer: msg('freeAnswer'),
    },
    {
      question: msg('oneFAQ'),
      answer: msg('oneAnswer', toolCount),
    },
    {
      question: msg('subscription'),
      answer: msg('noSub'),
    },
    {
      question: msg('afterPay'),
      answer: msg('keyWindow'),
    },
    {
      question: msg('x402FAQ'),
      answer: x402Enabled ? msg('x402Yes') : msg('x402No'),
    },
  ];
}

export function renderPricingPage(runtime: AppRuntime, locale: Locale = 'en', showMonitors = true): string {
  const msg = messages(locale);
  const { config } = runtime;
  const origin = normalizeOrigin(config.publicBaseUrl);
  const catalog = getStudioToolCatalog(config);
  const packs = resolvePacks(runtime);
  const starterPack = packs[0]!;
  const growthPack = packs[1]!;
  const scalePack = packs[2]!;
  const scalePerCredit = scalePack.priceUsd / scalePack.credits;
  const faqs = buildPricingFaqs(RECIPES.length + catalog.length, config.x402.enabled, locale);

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: msg('studioTitle'), inLanguage: locale }),
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: pagePath('/pricing', locale),
      items: [
        { name: locale === 'en' ? 'Meta-API Studio' : msg('studio'), path: pagePath('/', locale) },
        { name: msg('pricing'), path: pagePath('/pricing', locale) },
      ],
    }),
    buildFaqJsonLd(faqs),
  ]);

  const packCardsHtml = packs.map(pk => {
    const name = pk.name.replace(' Pack', '');
    return `<article class="guide-panel credit-pack${pk.isPrimary ? ' starter-pack' : ''}">
        <h2>${escHtml(name)}</h2>
        <p class="pack-amount">$${pk.priceUsd}</p>
        <p><strong>${msg('credits', pk.credits.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'))}</strong></p>
        <p class="guide-note">${msg('perCredit', decimal(locale, pk.priceUsd / pk.credits, 4))}</p>
        <p class="pack-capacity">${msg('calls', pk.callsAtStandard.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'))}</p>
        ${pk.external
          ? `<a class="${pk.isPrimary ? 'btn-primary' : 'btn-secondary'}" ${renderLinkAttrs(pk.href, true)}>${msg('buy', escHtml(name))}</a>`
          : `<a class="btn-secondary" href="mailto:support@unitcostlab.com?subject=${encodeURIComponent(pk.name)}" aria-label="${msg('contact', escAttr(pk.name))}">${msg('support')}</a>`}
      </article>`;
  }).join('');

  const ratesHtml = [ { label: msg('flagship'), tools: RECIPES },
    ...GROUP_ORDER.map(id => ({ label: msg(groupMessages[id]), tools: catalog.filter(t => t.matrixGroup === id) })),
  ].map(({ label, tools }, index) => {
    return `<details class="guide-disclosure"${index === 0 ? ' open' : ''}>
        <summary>${escHtml(label)}<span class="guide-group-count">${msg('apiCount', tools.length)}</span></summary>
        <div class="table-wrap">
          <table class="ledger-table">
            <thead><tr><th>${msg('rest')}</th><th>${msg('mcp')}</th><th class="num-col">${msg('unit')}</th><th class="num-col">${msg('list')}</th><th class="num-col">${msg('scale')}</th></tr></thead>
            <tbody>
              ${tools.map(t => `<tr>
                  <td data-label="${msg('rest')}"><a href="${escAttr(pagePath(`/${index === 0 ? "recipes" : "tools"}/${t.slug}`, locale))}">${escHtml(t.routePath)}</a></td>
                  <td class="is-block-mobile" data-label="${msg('mcp')}">${escHtml(t.mcpName)}</td>
                  <td data-label="${msg('unit')}" class="num-col">${t.creditsPerCall}</td>
                  <td data-label="${msg('list')}" class="num-col">$${decimal(locale, t.priceUsd, 2)}</td>
                  <td data-label="${msg('scale')}" class="num-col">$${decimal(locale, scalePerCredit * t.creditsPerCall, 4)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </details>`;
  }).join('');

  const mainHtml = `<section class="guide" data-subject aria-labelledby="page-h1">
      <header class="guide-header" id="packs">
        <h1 id="page-h1">${msg('prepaid')}</h1>
        <p>${msg('prepaidIntro', RECIPES.length + catalog.length)} ${showMonitors ? `<a href="#monitors">${msg('monitorPricingNote',monitorCount)}</a>` : ''}</p>
      </header>
      <div class="credit-packs">${packCardsHtml}</div>
      <div class="credit-help">
        <p class="guide-note">${packs.every(pk => pk.external)
          ? msg('stripe')
          : msg('offline')}</p>
        <a href="${escAttr(pagePath('/checkout/success', locale))}">${msg('already')}</a>
      </div>
      <div class="guide-columns">
        <nav class="guide-nav" aria-label="${msg('pricing')}">
          <h2>${msg('billing')}</h2>
          <div class="guide-links">
            <a href="#endpoint-rates">${msg('rates')}</a>
            ${showMonitors ? `<a href="#monitors">${msg('monitorPrices')}</a>` : ''}
            <a href="#channels">${msg('other')}</a>
            <a href="#faq">${msg('faq')}</a>
          </div>
        </nav>
        <div>
          <section id="endpoint-rates" class="guide-section" aria-labelledby="h-rates">
            <h2 id="h-rates">${msg('ratesFull')}</h2>
            <p class="guide-note">${msg('rateInfo')}</p>
            <div class="guide-panel guide-list">${ratesHtml}</div>
          </section>
          ${showMonitors ? monitorInfo(locale, origin, true) : ''}
          <section id="channels" class="guide-section" aria-labelledby="h-channels">
            <h2 id="h-channels">${msg('other')}</h2>
            <div class="guide-panel guide-list">
              <details class="guide-disclosure">
                <summary>${msg('channels')}</summary>
                <p>${msg('apify')}</p>
                <p>${config.x402.enabled ? msg('x402Live', escHtml(config.x402.network)) : msg('x402No')}</p>
              </details>
              <details class="guide-disclosure">
                <summary>${msg('estimate')}</summary>
                <p class="geo-summary">${msg('costOverview', starterPack.credits.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'), starterPack.priceUsd, growthPack.credits.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'), growthPack.priceUsd, scalePack.credits.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US'), scalePack.priceUsd)}</p>
              </details>
            </div>
          </section>
          <section id="faq" class="guide-section" aria-labelledby="h-faq">
            <h2 id="h-faq">${msg('faq')}</h2>
            ${guideFaqs(faqs)}
          </section>
        </div>
      </div>
      ${renderSealSvg('UCL-SPEC · $0.01/CR · 400/503=$0')}
    </section>`;

  return renderShell({
    showMonitors,
    runtime, locale,
    title: msg('pricingTitle'),
    description:
      msg('pricingDescription', RECIPES.length + catalog.length),
    canonicalPath: '/pricing',
    activeNav: 'pricing',
    jsonLdScript,
    mainHtml,
  });
}

export function renderCheckoutSuccessPage(runtime: AppRuntime, sessionIdParam = '', locale: Locale = 'en'): string {
  const msg = messages(locale);
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const toolCount = RECIPES.length + getStudioToolCatalog(config).length;
  const hasSession = Boolean(sessionIdParam.trim());

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
  ]);

  const initialStatus = hasSession
    ? msg('checking')
    : msg('paste');

  const sampleMcp = JSON.stringify(
    {
      mcpServers: {
        unitcostlab: {
          url: `${base}/mcp/recipes`,
          headers: { Authorization: 'Bearer ama_live_YOUR_KEY' },
        },
      },
    },
    null,
    2,
  );

  const mainHtml = `<section id="checkout-claim-root" class="guide" data-subject data-claim-url="/v1/checkout/claim" data-base-url="${escAttr(base)}" aria-labelledby="page-h1">
      <header class="guide-header">
        <h1 id="page-h1">${msg('claim')}</h1>
        <p>${msg('oneKey', toolCount)}</p>
      </header>
      <div class="guide-detail">
        <div>
          <section class="guide-panel guide-section" aria-labelledby="h-claim-payment">
            <h2 id="h-claim-payment">${msg('confirm')}</h2>
            <div id="claim-status" class="receipt-status" role="status" aria-live="polite">${escHtml(initialStatus)}</div>
            <noscript><p>${msg('enable')}</p></noscript>
            <form id="manual-claim-form" method="post" autocomplete="off">
              <label for="manual-session-id">${msg('session')}</label>
              <div class="claim-inline">
                <input id="manual-session-id" type="password" required autocomplete="off" spellcheck="false" value="${escAttr(sessionIdParam.trim())}" placeholder="cs_live_...">
                <button type="submit" class="btn-primary btn-inline">${msg('claimKey')}</button>
              </div>
            </form>
            <div id="claim-result" class="is-hidden">
              <div class="key-reveal-box">
                <div id="claim-meta" class="mono-meta"></div>
                <div class="key-reveal-row">
                  <code id="claim-apikey"></code>
                  <button id="claim-copy-btn" type="button" class="btn-primary btn-inline">${msg('copyKey')}</button>
                </div>
              </div>
              <p class="receipt-warn">${msg('saveNow')}</p>
            </div>
          </section>
          <section class="guide-section" aria-labelledby="h-claim-quick">
            <h2 id="h-claim-quick">${msg('checkBalance')}</h2>
            <p class="guide-note">${msg('serverKey')}</p>
            <div class="dark-slot">
              <div class="dark-slot-bar"><span class="slot-accent">GET /v1/account/balance</span></div>
              <pre id="claim-curl">${escHtml(balanceCommand(base))}</pre>
            </div>
            <details class="guide-disclosure">
              <summary>${msg('mcpConfig')}</summary>
              <p>${msg('replaceKey')}</p>
              <div class="dark-slot"><pre id="claim-mcp">${escHtml(sampleMcp)}</pre></div>
            </details>
          </section>
        </div>
        <aside class="guide-nav" aria-label="${msg('claimHelp')}">
          <h2>${msg('saveKey')}</h2>
          <p>${msg('saveTime')}</p>
          <p class="guide-note">${msg('pending')}</p>
          <div class="guide-links">
            <a href="${escAttr(pagePath('/docs', locale))}">${msg('readDocs')}</a>
            <a href="${escAttr(pagePath('/tools', locale))}">${msg('browseApis')}</a>
          </div>
        </aside>
      </div>
      ${renderSealSvg('UCL-SPEC · RECEIPT · NO-STORE')}
    </section>`;

  return renderShell({
    runtime, locale,
    title: msg('claimTitle'),
    description:
      msg('claimDescription', toolCount),
    canonicalPath: '/checkout/success',
    activeNav: 'checkout',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/checkout.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
    noIndex: true,
  });
}
