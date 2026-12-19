import { webGeo } from '../../workbench_kit/index.mjs';
import {
  getStudioToolCatalog,
  MATRIX_GROUP_LABELS,
  type MatrixGroupId,
  type StudioToolCatalogEntry,
} from '../core/catalog.js';
import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA } from '../tools/max-fob-reverse-calc/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../tools/promo-price-compliance/schema.js';
import { PORTAL_ASSET_VERSION } from './assets.js';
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

const GROUP_SHORT_TITLE: Record<MatrixGroupId, string> = {
  'trade-sourcing': 'Trade & Sourcing',
  'compliance-legal': 'Cross-Domain Compliance',
  'devops-software': 'DevSecOps & Mobile CI',
  'ecommerce-intel': 'E-Commerce & Risk Intel',
};

interface ToolPortalCopy {
  displayH1: string;
  cardHeading: string;
  compactAudience: string;
  compactTask: string;
}

const TOOL_PORTAL_COPY: Record<string, ToolPortalCopy> = {
  'cn-us-landed-cost': {
    displayH1: 'CN-US Landed Cost API',
    cardHeading: '#1 CN-US Landed Cost',
    compactAudience: 'Sourcing agents, ERP pricing & US importers',
    compactTask: 'USITC HTSUS 2026 tariffs, Sec 301/232, CBP MPF/HMF, AD/CVD radar & carton optimization.',
  },
  'packaging-fee-cliff': {
    displayH1: 'Packaging Fee-Cliff API',
    cardHeading: '#2 Packaging Fee Cliff',
    compactAudience: 'Amazon FBA sellers, 3PLs & carton engineers',
    compactTask: 'Reverse-solves 2026 FBA size-tier and UPS/FedEx AHS/LPS carton trims with 2mm bulge tolerance.',
  },
  'us-compliance-guard': {
    displayH1: 'US Compliance & Linter API',
    cardHeading: '#3 US Compliance Guard',
    compactAudience: 'Catalog QA pipelines, sellers & listing agents',
    compactTask: 'July 2026 CPSC eFiling, CPC/GCC/FCC docs, EPA/FDA/FTC/Prop 65 copy lint & CPSC recalls.',
  },
  'china-supplier-audit': {
    displayH1: 'China Supplier Audit API',
    cardHeading: '#4 China Supplier Audit',
    compactAudience: 'Procurement agents, risk teams & B2B buyers',
    compactTask: '<5ms DHS UFLPA & OFAC screening (10,300+ rows), GB 32100 USCC checksum & R13 export check.',
  },
  'cert-lab-verify': {
    displayH1: 'Cert & Lab Forensics API',
    cardHeading: '#5 Cert & Lab Forensics',
    compactAudience: 'Marketplace QA, hardware importers & auditors',
    compactTask: 'Live openFDA 510(k) lookup, UL cell-vs-end-product fraud, FCC 25-27 bad labs & OEM check.',
  },
  'us-job-posting-compliance': {
    displayH1: 'US Pay Transparency API',
    cardHeading: '#6 US Job Pay Drift',
    compactAudience: 'ATS pipelines, HR ops & job-board syndicators',
    compactTask: 'Check 18 US jurisdictions and identify the exact board fields that differ from ATS pay.',
  },
  'promo-price-compliance': {
    displayH1: 'Promo Price Compliance API',
    cardHeading: '#7 Promo Price Audit',
    compactAudience: 'DTC stores, ERP promo engines & retail agents',
    compactTask: 'Check EU prior prices, correct the sale price or discount, and screen UK and US claims.',
  },
  'app-sdk-privacy-diff': {
    displayH1: 'App SDK Privacy Diff API',
    cardHeading: '#8 App SDK Privacy Diff',
    compactAudience: 'iOS/Android/Flutter CI gates & release leads',
    compactTask: 'Check lockfile changes, PrivacyInfo.xcprivacy reason codes, ATT and Play disclosures.',
  },
  'max-fob-reverse-calc': {
    displayH1: 'Max FOB Reverse Calc API',
    cardHeading: '#9 Max FOB Reverse Calc',
    compactAudience: 'Amazon/Shopify sellers, buyers & ERP margins',
    compactTask: 'Inverts retail price, 2026 tariffs & FBA fees into exact max unit FOB & MOQ negotiation scores.',
  },
  'entity-domain-consistency': {
    displayH1: 'Entity & Domain Audit API',
    cardHeading: '#10 Entity & Domain Audit',
    compactAudience: 'B2B buyers, trust & safety & vendor risk ops',
    compactTask: 'Flags vendor payee mismatches, free webmail, DHS/OFAC hits & live RDAP/DNS domain age gaps.',
  },
  'oss-package-health-audit': {
    displayH1: 'OSS Package Health API',
    cardHeading: '#11 OSS Package Health',
    compactAudience: 'Coding agents, DevSecOps CI & legal reviewers',
    compactTask: 'Pre-install npm/PyPI gate for slopsquatting, Google OSV CVEs, OpenSSF scores & AGPL traps.',
  },
  'shopify-catalog-diff': {
    displayH1: 'Shopify Catalog Diff API',
    cardHeading: '#12 Shopify Catalog Diff',
    compactAudience: 'DTC brands, pricing agents & store trackers',
    compactTask: 'Stateless Shopify snapshot diff catching new SKUs, price cuts, compare-at promos & stockouts.',
  },
};

function getToolPortalCopy(tool: StudioToolCatalogEntry): ToolPortalCopy {
  return (
    TOOL_PORTAL_COPY[tool.slug] ?? {
      displayH1: `${tool.shortLabel.replace(/^#\d+\s*/, '')} API`,
      cardHeading: tool.shortLabel,
      compactAudience: tool.audience,
      compactTask: tool.description.slice(0, 110),
    }
  );
}

const TOOL_SEO_TITLES: Record<string, string> = {
  'cn-us-landed-cost': 'CN-US Landed Cost & Tariff API — UnitCostLab',
  'packaging-fee-cliff': 'FBA & Carrier Packaging Cliff API — UnitCostLab',
  'us-compliance-guard': 'US Product Compliance & Linter API — UnitCostLab',
  'china-supplier-audit': 'China Supplier UFLPA & USCC API — UnitCostLab',
  'cert-lab-verify': 'UL, FCC & openFDA Lab Forensics API — UnitCostLab',
  'us-job-posting-compliance': 'US Job Pay Transparency Audit API — UnitCostLab',
  'promo-price-compliance': 'EU Omnibus & US Promo Price API — UnitCostLab',
  'app-sdk-privacy-diff': 'Mobile App SDK Privacy Diff API — UnitCostLab',
  'max-fob-reverse-calc': 'Max FOB Reverse Margin & MOQ API — UnitCostLab',
  'entity-domain-consistency': 'B2B Entity & Domain RDAP Audit API — UnitCostLab',
  'oss-package-health-audit': 'npm & PyPI OSV License Audit API — UnitCostLab',
  'shopify-catalog-diff': 'Stateless Shopify Catalog Diff API — UnitCostLab',
};

const TOOL_SEO_DESCRIPTIONS: Record<string, string> = {
  'cn-us-landed-cost':
    'POST /v1/cn-us-landed-cost (12 cr / $0.12): compare freight quotes, USITC duties, Section 301/232, CBP fees and target margins. REST & MCP. 400/503 = $0.',
  'packaging-fee-cliff':
    'POST /v1/packaging-fee-cliff (12 cr / $0.12): Reverse-solve 2026 Amazon FBA size-tier and UPS/FedEx AHS/LPS mm carton trims via REST & MCP.',
  'us-compliance-guard':
    'POST /v1/us-compliance-guard (12 cr / $0.12): 2026 CPSC eFiling, CPC/GCC/FCC docs, EPA/FDA/FTC/Prop 65 copy linter & recalls. 400/503 = $0.',
  'china-supplier-audit':
    'POST /v1/china-supplier-audit (24 cr / $0.24): <5ms DHS UFLPA & OFAC screening, GB 32100 USCC checksum, 14 China belts & R13 proxy-export.',
  'cert-lab-verify':
    'POST /v1/cert-lab-verify (24 cr / $0.24): Live openFDA 510(k) lookups, UL cell-vs-end-product fraud, FCC 25-27 lab checks & OEM mismatches.',
  'us-job-posting-compliance':
    'POST /v1/us-job-posting-compliance (12 cr / $0.12): Audit 18 US state/local pay transparency laws & catch ATS-to-job-board salary drift.',
  'promo-price-compliance':
    'POST /v1/promo-price-compliance (12 cr / $0.12). Calculate EU 30-day lows and discount limits. Review UK and US former-price claims.',
  'app-sdk-privacy-diff':
    'POST /v1/app-sdk-privacy-diff (12 cr / $0.12): Diff Podfile, Gradle, pubspec & package.json for Apple PrivacyInfo.xcprivacy & Play Data Safety.',
  'max-fob-reverse-calc':
    'POST /v1/max-fob-reverse-calc (3 cr / $0.03): Invert US retail price, 2026 tariffs & FBA fees into max unit FOB & MOQ negotiation targets.',
  'entity-domain-consistency':
    'POST /v1/entity-domain-consistency (8 cr / $0.08): Cross-check B2B payee mismatch, free webmail, DHS/OFAC & live RDAP/DNS domain age.',
  'oss-package-health-audit':
    'POST /v1/oss-package-health-audit (4 cr / $0.04): Pre-install npm & PyPI gate for typosquatting, OSV CVEs, OpenSSF scores & AGPL licenses.',
  'shopify-catalog-diff':
    'POST /v1/shopify-catalog-diff (5 cr / $0.05): Stateless Shopify catalog diff detecting SKU launches, price cuts, promo shifts & stockouts.',
};

interface PackView {
  id: 'starter_85' | 'growth_460' | 'scale_2100';
  name: string;
  priceUsd: number;
  credits: number;
  unitPrice: string;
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
      unitPrice: (pack.priceUsd / pack.credits).toFixed(4),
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

function renderLinkAttrs(href: string, external: boolean): string {
  return external
    ? `href="${escAttr(href)}" target="_blank" rel="noopener noreferrer"`
    : `href="${escAttr(href)}"`;
}

function renderSealSvg(lineText: string): string {
  return `<svg class="seal-spec" data-look-ignore aria-hidden="true" width="268" height="32" viewBox="0 0 268 32" xmlns="http://www.w3.org/2000/svg">
  <rect x="0.5" y="0.5" width="267" height="31" fill="#E8DFCF" stroke="#211C17" stroke-width="1"/>
  <rect x="3.5" y="3.5" width="261" height="25" fill="none" stroke="#9E8F78" stroke-width="1"/>
  <rect x="9" y="12" width="8" height="8" fill="#145E41"/>
  <text x="22" y="19.5" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9.6" font-weight="700" letter-spacing="0.12">${escHtml(lineText)}</text>
</svg>`;
}

function buildSnippets(runtime: AppRuntime): Record<string, { title: string; code: string }> {
  const baseUrl = runtime.config.publicBaseUrl;
  const catalog = getStudioToolCatalog(runtime.config);
  return {
    curl: {
      title: `cURL · ${catalog.length} Live REST Endpoints (1 Shared API Key)`,
      code: [
        `# #9 Reverse Max FOB & MOQ Negotiator (${MAX_FOB_REVERSE_SEO_METADATA.creditsPerCall} credits / $0.03)`,
        `curl -X POST ${baseUrl}/v1/max-fob-reverse-calc \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" -H "Content-Type: application/json" \\`,
        `  -d '{"retail_price_usd":44.99,"target_net_margin_pct":22,"hts_code":"9503.00.0073","quantity":1000,"freight_per_unit_usd":0.95}'`,
        ``,
        `# #11 npm / PyPI OSV Vulnerability & License Gate (4 credits / $0.04)`,
        `curl -X POST ${baseUrl}/v1/oss-package-health-audit \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" -H "Content-Type: application/json" \\`,
        `  -d '{"allow_copyleft":false,"packages":[{"ecosystem":"npm","name":"zod"}]}'`,
      ].join('\n'),
    },
    mcp: {
      title: `Remote MCP · All ${catalog.length} Tools via Streamable HTTP (/mcp)`,
      code: JSON.stringify(
        {
          mcpServers: {
            unitcostlab: {
              url: `${baseUrl}/mcp`,
              headers: {
                Authorization: 'Bearer ama_live_YOUR_KEY',
              },
            },
          },
        },
        null,
        2,
      ),
    },
    ts: {
      title: 'TypeScript · Zero-Dependency Fetch Client',
      code: [
        `const headers = {`,
        `  Authorization: 'Bearer ' + process.env.UNITCOSTLAB_API_KEY,`,
        `  'Content-Type': 'application/json',`,
        `};`,
        `const diff = await fetch('${baseUrl}/v1/shopify-catalog-diff', {`,
        `  method: 'POST',`,
        `  headers,`,
        `  body: JSON.stringify({`,
        `    store_domain: 'example-dtc-store.com',`,
        `    include_compact_snapshot: true,`,
        `  }),`,
        `}).then((r) => r.json());`,
        `console.log(diff.summary.current_product_count, diff.summary.price_cuts_count);`,
      ].join('\n'),
    },
    monid: {
      title: `Monid Connector · ${catalog.length}-Tool Discovery & Settlement`,
      code: [
        `# 1. Inspect ${catalog.length}-endpoint provider manifest (free)`,
        `curl -s ${baseUrl}/monid-connector.json`,
        ``,
        `# 2. Live Tools (billing_policy: charge_on_200_only; 1 cr = $0.01 list):`,
        ...catalog.map(
          (t) =>
            `# - ${t.mcpName.padEnd(34)} ($${t.priceUsd.toFixed(2)} / ${String(t.creditsPerCall).padStart(2)} cr)`,
        ),
      ].join('\n'),
    },
  };
}

function renderShell(params: {
  runtime: AppRuntime;
  title: string;
  description: string;
  canonicalPath: string;
  activeNav: ActiveNav;
  jsonLdScript: string;
  mainHtml: string;
  extraScripts?: string;
  noIndex?: boolean;
}): string {
  const { runtime, title, description, canonicalPath, activeNav, jsonLdScript, mainHtml, extraScripts, noIndex } = params;
  const origin = normalizeOrigin(runtime.config.publicBaseUrl);
  const canonicalUrl = `${origin}${canonicalPath === '/' ? '/' : canonicalPath}`;
  const ogImageUrl = `${origin}/assets/og-card.svg`;
  const htsMeta = runtime.htsStore.meta;
  const toolCount = getStudioToolCatalog(runtime.config).length;
  const navCls = (key: ActiveNav) => (activeNav === key ? 'nav-link is-current' : 'nav-link');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escAttr(description)}">
  ${
    noIndex
      ? '<meta name="robots" content="noindex, nofollow">'
      : `<link rel="canonical" href="${escAttr(canonicalUrl)}">\n  <link rel="alternate" type="text/markdown" href="${escAttr(canonicalUrl)}">`
  }
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="UnitCostLab Meta-API Studio">
  <meta property="og:title" content="${escAttr(title)}">
  <meta property="og:description" content="${escAttr(description)}">
  <meta property="og:url" content="${escAttr(canonicalUrl)}">
  <meta property="og:image" content="${escAttr(ogImageUrl)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escAttr(title)}">
  <meta name="twitter:description" content="${escAttr(description)}">
  <meta name="twitter:image" content="${escAttr(ogImageUrl)}">
  <link rel="icon" href="/favicon.ico" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/portal.css?v=${escAttr(PORTAL_ASSET_VERSION)}">
  ${jsonLdScript}
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand-link" href="/">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>UnitCostLab Meta-API</span>
      </a>
      <nav class="top-nav" aria-label="Primary navigation">
        <a class="${navCls('home')}" href="/"${activeNav === 'home' ? ' aria-current="page"' : ''}>Studio</a>
        <a class="${navCls('tools')}" href="/tools"${activeNav === 'tools' ? ' aria-current="page"' : ''}>Tools</a>
        <a class="${navCls('docs')}" href="/docs"${activeNav === 'docs' ? ' aria-current="page"' : ''}>Docs</a>
        <a class="${navCls('pricing')}" href="/pricing"${activeNav === 'pricing' ? ' aria-current="page"' : ''}>Pricing</a>
        <a class="nav-link" href="/openapi.json">OpenAPI</a>
      </nav>
    </div>
  </header>

  <main id="main-content" class="shell">
    ${mainHtml}
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <p class="footer-note">UnitCostLab Meta-API Studio · Domain-agnostic brand for deterministic agent APIs · ${toolCount} Live APIs (v1.4) · Reference feeds: USITC ${escHtml(htsMeta.releaseName)}, DHS/OFAC (${escHtml(runtime.sanctionsStore.totalEntries.toLocaleString('en-US'))} rows), openFDA, RDAP, OSV/OpenSSF &amp; Shopify Diff · Informational output only; verify regulated filings with counsel.</p>
      <nav class="footer-nav" aria-label="Footer discovery links">
        <a href="/">Studio</a>
        <a href="/tools">Tools</a>
        <a href="/docs">Docs</a>
        <a href="/pricing">Pricing</a>
        <a href="/openapi.json">OpenAPI</a>
        <a href="/monid-connector.json">Monid</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="/.well-known/webmcp.json">WebMCP</a>
        <a href="/healthz">Health</a>
        <a href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">unitcostlab.com</a>
      </nav>
    </div>
  </footer>
  ${extraScripts || ''}
</body>
</html>`;
}

function renderWorkbenchRulerSvg(preset: WorkbenchPresetView): string {
  const segs = preset.rulerSegments;
  const totalW = 640;
  const w0 = Math.max(0, Math.round((segs[0].pct / 100) * totalW));
  const w1 = Math.max(0, Math.round((segs[1].pct / 100) * totalW));
  const w2 = Math.max(0, Math.round((segs[2].pct / 100) * totalW));
  const w3 = Math.max(0, totalW - w0 - w1 - w2);

  return `<svg id="cost-ruler-svg" class="cost-ruler-svg" role="img" aria-label="${escAttr(preset.rulerAriaLabel)}" viewBox="0 0 640 36" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="2" width="640" height="22" fill="#E8DFCF"/>
  <rect id="seg-fob" x="0" y="2" width="${w0}" height="22" fill="#52483D"/>
  <rect id="seg-duty" x="${w0}" y="2" width="${w1}" height="22" fill="#A85305"/>
  <rect id="seg-fees" x="${w0 + w1}" y="2" width="${w2}" height="22" fill="#8D173A"/>
  <rect id="seg-freight" x="${w0 + w1 + w2}" y="2" width="${w3}" height="22" fill="#145E41"/>
  <line x1="0" y1="28" x2="640" y2="28" stroke="#9E8F78" stroke-width="1"/>
  <line x1="0" y1="24" x2="0" y2="34" stroke="#9E8F78" stroke-width="1"/>
  <line x1="160" y1="24" x2="160" y2="32" stroke="#9E8F78" stroke-width="1"/>
  <line x1="320" y1="24" x2="320" y2="34" stroke="#9E8F78" stroke-width="1"/>
  <line x1="480" y1="24" x2="480" y2="32" stroke="#9E8F78" stroke-width="1"/>
  <line x1="639" y1="24" x2="639" y2="34" stroke="#9E8F78" stroke-width="1"/>
</svg>`;
}

function kpiToneClass(tone: 'default' | 'green' | 'claret'): string {
  if (tone === 'green') return ' is-green';
  if (tone === 'claret') return ' is-claret';
  return '';
}

function renderCatalogCard(
  tool: StudioToolCatalogEntry,
  wb: WorkbenchPresetView | undefined,
  isLead: boolean,
): string {
  const copy = getToolPortalCopy(tool);
  const sampleHtml = wb
    ? `<details class="sample-details">
              <summary><span>Live 200 proof (#${tool.index}) · ${escHtml(wb.kpis[0].value)}</span><span>${escHtml(String(wb.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="endpoint-proof">${escHtml(wb.calloutTitle)}${escHtml(wb.calloutText)}</div>
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST ${escHtml(tool.routePath)}</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(wb.responsePayload, null, 2))}</pre>
                </div>
              </div>
            </details>`
    : '';

  return `<article class="endpoint-card${isLead ? ' endpoint-lead' : ''}">
            <div class="endpoint-top">
              <h4>${escHtml(copy.cardHeading)}</h4>
              <span class="status-live">■ ${tool.creditsPerCall} cr ($${escHtml(tool.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path"><span>POST ${escHtml(tool.routePath)}</span><span class="endpoint-mcp">MCP: ${escHtml(tool.mcpName)}</span></div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>${escHtml(tool.domain)}</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>${escHtml(copy.compactAudience)}</dd></div>
              <div class="spec-kv-row"><dt>Task</dt><dd>${escHtml(copy.compactTask)}</dd></div>
            </dl>
            ${sampleHtml}
            <div class="endpoint-links">
              <a href="/tools/${escAttr(tool.slug)}">Tool Page</a>
              <a href="/docs#${escAttr(tool.slug)}">Docs</a>
              <a href="/openapi.json">OpenAPI</a>
            </div>
          </article>`;
}

function quoteNumber(name: string, label: string, value?: number, constraints = 'min="0" step="0.01"'): string {
  return `<div class="field">
    <label for="live-${name}">${escHtml(label)}</label>
    <input id="live-${name}" name="${name}" type="number" ${constraints} value="${value ?? ''}">
  </div>`;
}

const LANDED_COST_GUIDE_HTML = `
            <p><a href="/#shipment" class="btn-secondary btn-inline">Compare carrier quotes →</a></p>
            <p>Use <code class="inline-code">calculate_cn_us_landed_cost</code> with a known HTS code for local lookup. A description returns a candidate to confirm. Check R03 disambiguation, R04 transit alerts, CBP FY2027 fees, ITA AD/CVD and UFLPA flags before ordering.</p>
            <details class="sample-details" open>
              <summary><span>Parameters &amp; Constraints (#1)</span><span>Shipment, freight &amp; pricing</span></summary>
              <div class="table-wrap">
                <table class="ledger-table">
                  <thead>
                    <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                  </thead>
                  <tbody>
                    <tr><td data-label="Field">hts_code / product_description</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">Prefer 10-digit HTS. Short codes with divergent rates return 400. English (5+) or Chinese (2+) descriptions up to 400 characters.</td></tr>
                    <tr><td data-label="Field">unit_fob_usd / quantity</td><td class="is-half-mobile" data-label="Type">num / int</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">Positive unit FOB USD and integer quantity (1–10M)</td></tr>
                    <tr><td data-label="Field">origin_country / shipping_mode</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">CN | HK → US; express_air | air_freight | ocean_lcl | ocean_fcl</td></tr>
                    <tr><td data-label="Field">freight_usd / other_costs_usd</td><td class="is-half-mobile" data-label="Type">USD</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Total carrier quote for the selected mode and other non-dutiable costs for this shipment. Explicit zero means free freight.</td></tr>
                    <tr><td data-label="Field">freight_quotes_usd</td><td class="is-half-mobile" data-label="Type">object</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Compare 2–4 carrier totals by mode. Include the selected mode and omit freight_usd. Ocean HMF is added where applicable.</td></tr>
                    <tr><td data-label="Field">informational_material</td><td class="is-half-mobile" data-label="Type">boolean</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Chapter 49 only. Confirm 9903.05.92 eligibility. Defaults to true for 4901–4905 only.</td></tr>
                    <tr><td data-label="Field">compare_shipping</td><td class="is-half-mobile" data-label="Type">boolean</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Reprice all four modes with applicable HMF. Requires packed unit_weight_kg, carton_cm (length, width, height) and units_per_carton.</td></tr>
                    <tr><td data-label="Field">net_weight_kg / metal_weight_pct</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">Net shipment kg for per-kg rates. Combined weight share of covered metals per article for note 16(c).</td></tr>
                    <tr><td data-label="Field">pricing</td><td class="is-half-mobile" data-label="Type">object</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Set target_margin_pct, selling_fee_pct, fulfillment_per_unit_usd and sellable_units. Add sale_price_usd for contribution, max FOB and freight budget. Apply the two limits separately.</td></tr>
                    <tr><td data-label="Field">target_audience / material_flags</td><td class="is-half-mobile" data-label="Type">str / arr</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Age and hazard screening. include_cpsc_recalls defaults to true. Inspect recall_status before interpreting counts.</td></tr>
                    <tr><td data-label="Field">etd_date / entry_date</td><td class="is-half-mobile" data-label="Type">YYYY-MM-DD</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">R04 19 CFR 141.68 transit tariff cutover &amp; exclusion window alerts</td></tr>
                    <tr><td data-label="Field">transshipment_country / supplier_name</td><td class="is-half-mobile" data-label="Type">ISO2 / str</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Unlocks ITA AD/CVD anti-circumvention corridor &amp; live DHS UFLPA/OFAC supplier cross-screen</td></tr>
                  </tbody>
                </table>
              </div>
            </details>
            <p>Read <code class="inline-code">meta.quote_status</code> first. An <strong>estimate</strong> uses the stated schedule. <strong>Review</strong> means check warnings. A <strong>partial</strong> response excludes freight from its numeric subtotal and is still a paid quote. Individual AD/CVD deposits are excluded.</p>
            <p>For prepaid landed-cost calls on REST or MCP, reuse <code class="inline-code">Idempotency-Key</code> only on retries. A duplicate returns a conflict without a new debit. <code class="inline-code">X-Request-Id</code> only traces calls.</p>
            <p>Use <code class="inline-code">pricing</code> for the selected route. With a sale price, <code class="inline-code">shipping_comparison</code> also reports <code class="inline-code">lowest_margin_pct</code> and <code class="inline-code">lowest_max_unit_fob_usd</code> for the cheapest landed route. Change one cost at a time.</p>
            <p>For compact responses, read <code class="inline-code">additional_flag_codes</code> and <code class="inline-code">additional_alert_codes</code> alongside the detailed items. See <a href="/openapi.json">OpenAPI</a> for a complete pricing example.</p>`;

export function renderHomePage(runtime: AppRuntime, showcase: PortalShowcaseData): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const packs = resolvePacks(runtime);
  const starterPack = packs[0]!;
  const scalePack = packs[2]!;
  const workbenchPresets = showcase.workbenchPresets;
  const example = TOOL_SEO_METADATA.inputExample;
  const firstWb = workbenchPresets[0];
  if (!firstWb) {
    throw new Error('renderHomePage requires at least one computed workbench preset');
  }

  const snippets = buildSnippets(runtime);
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';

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
      name: 'UnitCostLab Meta-API Studio',
      inLanguage: 'en',
    }),
    buildWebAppJsonLd({
      origin,
      pageUrl: '/',
      name: 'UnitCostLab Meta-API Studio',
      description:
        'Domain-agnostic Meta-API studio for AI agents and automated backends on one fine-grained credit ledger ($0.01/credit list) and Remote MCP gateway (/mcp). Twelve live v1.4 APIs ($0.03-$0.24) cover trade tariffs, reverse max FOB, packaging cliffs, compliance linting, supplier sanctions, lab forensics, US pay transparency, EU/UK/US promo pricing, mobile SDK privacy, B2B entity/RDAP audits, npm/PyPI OSV & license checks, and stateless Shopify catalog diffs.',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      inLanguage: 'en',
      isAccessibleForFree: false,
    }),
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: '/',
      items: [{ name: 'Meta-API Studio', path: '/' }],
    }),
  ]);

  const presetButtonsHtml = workbenchPresets
    .map(
      (p, idx) =>
        `<button id="${escAttr(p.buttonId)}" type="button" class="preset-btn${idx === 0 ? ' is-active' : ''}" data-preset-btn="${escAttr(p.id)}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${escHtml(p.shortLabel)}</button>`,
    )
    .join('\n          ');

  const railPacksHtml = packs
    .map(
      (pk) => `<div class="pack-row${pk.isPrimary ? ' is-primary-pack' : ''}">
          <div class="pack-top">
            <span class="pack-name">${escHtml(pk.name)}</span>
            <span class="price-val">$${escHtml(String(pk.priceUsd))}</span>
          </div>
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} cr · $${escHtml(pk.unitPrice)}/cr (up to ${escHtml(pk.callsAtMin.toLocaleString('en-US'))} calls)</p>
          <a class="${pk.isPrimary ? 'btn-primary' : 'btn-secondary'}" ${renderLinkAttrs(pk.href, pk.external)}>${escHtml(pk.ctaLabel)}</a>
        </div>`,
    )
    .join('\n        ');

  const kpiIds: ReadonlyArray<{ val: string; sub: string }> = [
    { val: 'kpi-unit-landed', sub: 'kpi-unit-sub' },
    { val: 'kpi-duty-pct', sub: 'kpi-duty-sub' },
    { val: 'kpi-cbp-fees', sub: 'kpi-cbp-sub' },
    { val: 'kpi-freight', sub: 'kpi-freight-sub' },
  ];

  const kpiStripHtml = firstWb.kpis
    .map((kpi, idx) => {
      const ids = kpiIds[idx]!;
      return `<div class="kpi-cell">
                  <span id="kpi-label-${idx}" class="kpi-label">${escHtml(kpi.label)}</span>
                  <span id="${ids.val}" class="kpi-val${kpiToneClass(kpi.tone)}">${escHtml(kpi.value)}</span>
                  <span id="${ids.sub}" class="kpi-sub">${escHtml(kpi.sub)}</span>
                </div>`;
    })
    .join('\n                ');

  const liveOptionsHtml = catalog
    .map(
      (t, idx) =>
        `<option value="${escAttr(t.routePath)}"${idx === 0 ? ' selected' : ''}>#${t.index} POST ${escHtml(t.routePath)} (${t.creditsPerCall} cr / $${t.priceUsd.toFixed(2)})</option>`,
    )
    .join('\n                        ');

  const liveDefaults: Record<string, { credits: number; payload: Record<string, unknown> }> = {};
  for (const t of catalog) {
    const wb = findWorkbenchPresetForToolSlug(showcase, t.slug);
    liveDefaults[t.routePath] = {
      credits: t.creditsPerCall,
      payload: t.routePath === TOOL_SEO_METADATA.routePath ? example : wb ? wb.requestPayload : t.inputExample,
    };
  }

  const catalogGroupBlocksHtml = GROUP_ORDER.map((groupId, gIdx) => {
    const tools = catalog.filter((t) => t.matrixGroup === groupId);
    const hasOdd = tools.length % 2 === 1;
    const cardsHtml = tools
      .map((t, idx) => renderCatalogCard(t, findWorkbenchPresetForToolSlug(showcase, t.slug), hasOdd && idx === 0))
      .join('\n          ');
    return `<h3 class="catalog-group-heading${gIdx === 0 ? ' is-first' : ''}">${escHtml(GROUP_SHORT_TITLE[groupId])} (${tools.length} APIs)</h3>
        <div class="registry-matrix-grid">
          ${cardsHtml}
        </div>`;
  }).join('\n\n        ');

  const firstCrLabel = firstWb.credits === 1 ? '1 credit' : `${firstWb.credits} credits`;

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · 12 LIVE APIS · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">UnitCostLab Meta-API Studio</h1>
            <p class="stage-lead">Domain-agnostic Meta-API studio for AI agents and automated backends — one fine-grained prepaid ledger (<code class="inline-code">$0.01/cr</code>, calls from <code class="inline-code">$0.03–$0.24</code>), Remote MCP (<code class="inline-code">/mcp</code>), and <code class="inline-code">400/429/503 = $0.00</code> across 12 live APIs.</p>
          </div>

          <div class="inspector-section">
            <div class="section-bar">
              <h2>Unified Multi-API Live Workbench</h2>
              <span id="inspector-endpoint" class="mono-meta">POST ${escHtml(firstWb.endpointPath)} · ${escHtml(firstCrLabel)} ($${escHtml(firstWb.priceUsd.toFixed(2))})</span>
            </div>

            <div class="preset-row" role="group" aria-label="${workbenchPresets.length} server-computed samples across all ${catalog.length} endpoints">
              ${presetButtonsHtml}
            </div>

            <div id="inspector-panel" class="inspector-box" data-preset="${escAttr(firstWb.id)}">
              <div class="inspector-head">
                <h3 id="inspector-title">${escHtml(firstWb.label)}</h3>
                <span id="inspector-hts" class="mono-meta">${escHtml(firstWb.metaRight)}</span>
              </div>
              <p id="inspector-summary" class="inspector-summary">${escHtml(firstWb.summary)}</p>

              <div class="kpi-strip">
                ${kpiStripHtml}
              </div>

              <div class="ruler-box">
                <div class="ruler-head">
                  <span id="ruler-title" class="mono-meta">${escHtml(firstWb.rulerTitle)}</span>
                  <span id="ruler-meta" class="mono-meta">${escHtml(firstWb.rulerMeta)}</span>
                </div>
                ${renderWorkbenchRulerSvg(firstWb)}
                <ul class="ruler-legend">
                  <li><span class="swatch swatch-fob" aria-hidden="true"></span><span id="leg-fob">${escHtml(firstWb.rulerSegments[0].legend)}</span></li>
                  <li><span class="swatch swatch-duty" aria-hidden="true"></span><span id="leg-duty">${escHtml(firstWb.rulerSegments[1].legend)}</span></li>
                  <li><span class="swatch swatch-fees" aria-hidden="true"></span><span id="leg-fees">${escHtml(firstWb.rulerSegments[2].legend)}</span></li>
                  <li><span class="swatch swatch-freight" aria-hidden="true"></span><span id="leg-freight">${escHtml(firstWb.rulerSegments[3].legend)}</span></li>
                </ul>
              </div>

              <div id="inspector-callout" class="proof-callout${firstWb.calloutAlert ? ' is-alert' : ''}">
                <strong>${escHtml(firstWb.calloutTitle)}</strong>${escHtml(firstWb.calloutText)}
              </div>

              <p id="inspector-compliance" class="compliance-strip">
                <span class="flag-tag">${escHtml(firstWb.stripTag)}</span>${escHtml(firstWb.stripText)}
              </p>

              <div class="payload-grid">
                <div class="dark-slot">
                  <div class="dark-slot-bar">
                    <span class="slot-accent">REQUEST JSON</span>
                    <span id="req-endpoint">POST ${escHtml(firstWb.endpointPath)}</span>
                  </div>
                  <pre id="req-json">${escHtml(JSON.stringify(firstWb.requestPayload, null, 2))}</pre>
                </div>
                <div class="dark-slot">
                  <div class="dark-slot-bar">
                    <span class="slot-accent">HTTP 200 RESPONSE</span>
                    <span id="res-bytes">${escHtml(firstWb.responseBudgetLabel)}</span>
                  </div>
                  <pre id="res-json">${escHtml(JSON.stringify(firstWb.responsePayload, null, 2))}</pre>
                </div>
              </div>
            </div>

            <div id="snippet-panel" class="snippet-block" data-tab="curl">
              <div class="tab-bar">
                <div class="tab-group" role="tablist" aria-label="Integration code snippets">
                  <button id="tab-curl" type="button" role="tab" aria-selected="true" class="tab-btn is-active" data-snippet-tab="curl">cURL</button>
                  <button id="tab-mcp" type="button" role="tab" aria-selected="false" class="tab-btn" data-snippet-tab="mcp">MCP</button>
                  <button id="tab-ts" type="button" role="tab" aria-selected="false" class="tab-btn" data-snippet-tab="ts">TypeScript</button>
                  <button id="tab-monid" type="button" role="tab" aria-selected="false" class="tab-btn" data-snippet-tab="monid">Monid</button>
                </div>
                <button id="copy-snippet-btn" type="button" class="btn-copy" data-copy-btn data-copy-target="snippet-code">Copy Snippet</button>
              </div>
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span id="snippet-label" class="slot-accent">${escHtml(snippets.curl!.title)}</span>
                  <span>UTF-8</span>
                </div>
                <pre id="snippet-code" class="is-compact">${escHtml(snippets.curl!.code)}</pre>
              </div>
            </div>

            <details class="try-panel" id="shipment">
              <summary>
                <span>Try a shipment or test an API endpoint</span>
                <span class="mono-meta">Charged on success · 400/401 free</span>
              </summary>
              <div class="try-body">
                <form id="live-try-form" method="post" autocomplete="off">
                  <div class="form-grid">
                    <div class="field">
                      <label for="live-endpoint">Endpoint</label>
                      <select id="live-endpoint" name="endpoint">
                        ${liveOptionsHtml}
                      </select>
                    </div>
                    <div class="field">
                      <label for="live-api-key">Bearer API Key (required in production — ama_live_...)</label>
                      <input id="live-api-key" type="password" autocomplete="off" placeholder="ama_live_..."${config.auth.required ? ' required' : ''}>
                    </div>
                    <div class="field is-wide" id="live-editor-wrap">
                      <label for="live-editor">Input method</label>
                      <select id="live-editor" name="editor">
                        <option value="guide">Shipment form · Card deck example</option>
                        <option value="json">JSON request · All fields</option>
                      </select>
                    </div>
                    <div class="field is-wide is-hidden" id="live-payload-wrap">
                      <label for="live-payload">JSON Request Payload</label>
                      <textarea id="live-payload" name="payload" rows="6" spellcheck="false">${escHtml(JSON.stringify(example, null, 2))}</textarea>
                    </div>
                  </div>
                  <div id="live-quote-fields">
                  <div class="form-grid">
                    <div class="field">
                      <label for="live-hts-code">USITC HTS Code</label>
                      <input id="live-hts-code" name="hts_code" type="text" maxlength="16" value="${example.hts_code}" placeholder="Leave blank to infer from description">
                    </div>
                    <div class="field">
                      <label for="live-origin">Origin country</label>
                      <select id="live-origin" name="origin_country">
                        <option value="CN" selected>CN (China)</option>
                        <option value="HK">HK (Hong Kong)</option>
                      </select>
                    </div>
                    <div class="field is-wide">
                      <label for="live-description">Product description · Needed if HTS is blank</label>
                      <input id="live-description" name="product_description" type="text" maxlength="400" placeholder="Material, use and age grade · English or Chinese">
                    </div>
                    <div class="field">
                      <label for="live-mode">Shipping mode</label>
                      <select id="live-mode" name="shipping_mode">
                        <option value="express_air" selected>express_air</option>
                        <option value="air_freight">air_freight</option>
                        <option value="ocean_lcl">ocean_lcl</option>
                        <option value="ocean_fcl">ocean_fcl</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="live-audience">Intended audience</label>
                      <select id="live-audience" name="target_audience">
                        <option value="general">General use</option>
                        <option value="children_under_12">Children under 12</option>
                        <option value="adult_collectible_14plus" selected>Collectors 14+</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="live-fob">Unit FOB (USD)</label>
                      <input id="live-fob" name="unit_fob_usd" type="number" step="any" min="0" max="1000000" value="${example.unit_fob_usd}" required>
                    </div>
                    <div class="field">
                      <label for="live-qty">Quantity</label>
                      <input id="live-qty" name="quantity" type="number" step="1" min="1" max="10000000" value="${example.quantity}" required>
                    </div>
                    ${quoteNumber('other_costs_usd', 'Other costs / shipment', example.other_costs_usd)}
                    <div class="field">
                      <label for="live-basis">Freight calculation</label>
                      <select id="live-basis" name="basis">
                        <option value="compare">Compare all four modes</option>
                        <option value="quote">One carrier quote</option>
                        <option value="carriers">Compare carrier quotes</option>
                        <option value="partial">Subtotal without freight</option>
                      </select>
                    </div>
                    ${quoteNumber('freight_usd', 'Carrier quote / shipment')}
                    ${quoteNumber('express_air', 'Express quote (USD)')}
                    ${quoteNumber('air_freight', 'Air freight quote (USD)')}
                    ${quoteNumber('ocean_lcl', 'Ocean LCL quote (USD)')}
                    ${quoteNumber('ocean_fcl', 'Ocean FCL quote (USD)')}
                    ${quoteNumber('unit_weight_kg', 'Packed kg / unit', example.unit_weight_kg, 'step="any" min="0" max="10000"')}
                    ${quoteNumber('length', 'Carton length (cm)', example.carton_cm.length, 'step="any" min="0" max="1500"')}
                    ${quoteNumber('width', 'Carton width (cm)', example.carton_cm.width, 'step="any" min="0" max="1500"')}
                    ${quoteNumber('height', 'Carton height (cm)', example.carton_cm.height, 'step="any" min="0" max="1500"')}
                    ${quoteNumber('units_per_carton', 'Units per carton', example.units_per_carton, 'step="1" min="1" max="100000"')}
                    ${quoteNumber('net_weight_kg', 'Net kg / shipment', undefined, 'step="any" min="0"')}
                    ${quoteNumber('metal_weight_pct', 'Applicable metal (%)', undefined, 'step="any" min="0" max="100"')}
                  </div>
                  <p class="inspector-summary" id="freight-note">Leave the carrier quote blank for benchmark rates. A quote applies only to your selected mode.</p>
                  <details class="quote-pricing" open>
                    <summary>Pricing &amp; sellable units</summary>
                    <div class="form-grid">
                      ${quoteNumber('sale_price_usd', 'Sale price / unit', example.pricing.sale_price_usd)}
                      ${quoteNumber('target_margin_pct', 'Target margin (%)', example.pricing.target_margin_pct)}
                      ${quoteNumber('selling_fee_pct', 'Selling fee (%)', example.pricing.selling_fee_pct)}
                      ${quoteNumber('fulfillment_per_unit_usd', 'Fulfillment / sale', example.pricing.fulfillment_per_unit_usd)}
                      ${quoteNumber('sellable_units', 'Sellable units', example.pricing.sellable_units, 'step="1" min="1"')}
                    </div>
                  </details>
                  </div>
                  <div class="try-actions">
                    <button id="live-run" type="submit" class="btn-secondary btn-inline" disabled>Run quote · ${TOOL_SEO_METADATA.creditsPerCall} credits</button>
                    <span id="live-try-status" class="try-status" role="status">Ready · Same-origin POST /v1/cn-us-landed-cost</span>
                  </div>
                </form>
                <div id="live-decision" class="quote-decision" aria-live="polite"></div>
                <div id="live-try-output-wrap" class="try-output dark-slot is-hidden">
                  <div class="dark-slot-bar">
                    <span class="slot-accent">LIVE RESPONSE</span>
                    <span id="live-limit">≤ 3 KB</span>
                  </div>
                  <pre id="live-try-output" class="is-compact"></pre>
                </div>
              </div>
            </details>
          </div>
        </div>
      </section>

      <aside class="rail-col" aria-label="Prepaid credits, MCP endpoint and billing contract">
        <section class="rail-card" aria-labelledby="rail-packs-heading">
          <div class="rail-card-head">
            <h2 id="rail-packs-heading">Prepaid API Credits</h2>
            <p>3–24 cr ($0.03–$0.24) across 12 APIs · Instant <code class="inline-code">ama_live_</code> key</p>
          </div>
          <div class="pack-list">
            ${railPacksHtml}
          </div>
          <p class="rail-footnote">1 credit = $0.01 list ($${escHtml(scalePack.unitPrice)}–$${escHtml(starterPack.unitPrice)} prepaid). Covers all ${catalog.length} APIs &amp; <code class="inline-code">/mcp</code>; <code class="inline-code">/v1/account/balance</code> is free.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-mcp-heading">
          <div class="rail-card-head">
            <h2 id="rail-mcp-heading">Remote MCP Server</h2>
            <p>${catalog.length} live cross-industry tools on Streamable HTTP</p>
          </div>
          <div class="mcp-url-box">
            <code id="mcp-endpoint-url">${escHtml(base)}/mcp</code>
            <button id="copy-mcp-url" type="button" class="btn-copy-dark" data-copy-btn data-copy="${escAttr(`${base}/mcp`)}" aria-label="Copy Remote MCP endpoint URL">Copy</button>
          </div>
          <p class="inspector-summary">Exposes all ${catalog.length} production tools across trade, reverse FOB, compliance, DevSecOps OSV/SDK audits, B2B RDAP checks &amp; Shopify diffs. <code class="inline-code">tools/list</code> is free.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-contract-heading">
          <div class="rail-card-head">
            <h2 id="rail-contract-heading">Zero-Charge Contract</h2>
            <p>Zod validation runs before auth or payment gates</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>#9–#12 Fast Matrix (200)</span>
              <span class="contract-ok">3–8 cr ($0.03–$0.08)</span>
            </div>
            <div class="contract-row">
              <span>#1–#3, #6–#8 Std (200)</span>
              <span class="contract-ok">12 cr ($0.12)</span>
            </div>
            <div class="contract-row">
              <span>#4–#5 Deep Audit (200)</span>
              <span class="contract-ok">24 cr ($0.24)</span>
            </div>
            <div class="contract-row">
              <span>HTTP 400 / 429 / 503</span>
              <span class="contract-zero">$0.00 (zero debit)</span>
            </div>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/tools">All 12 Tools<span>Directory</span></a></li>
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>${catalog.length} APIs</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Spec<span>${catalog.length} Tools</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
            <li><a class="rail-link" href="/healthz">Live Health<span>JSON</span></a></li>
            <li><a class="rail-link" href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">Calculator<span>Web</span></a></li>
          </ul>
        </section>
      </aside>
    </div>

    <section class="ledger-stage registry-band" aria-labelledby="registry-heading">
      <div class="ledger-inner">
        <div class="section-bar">
          <h2 id="registry-heading">Active API Matrix (${catalog.length} Live APIs)</h2>
          <span class="mono-meta">4 Vertical Groups · $0.01/Credit Ledger · Dedicated /tools/&lt;slug&gt; Pages</span>
        </div>

        <p class="geo-summary">UnitCostLab Meta-API Studio operates twelve deterministic REST and Remote MCP (<code class="inline-code">/mcp</code>) endpoints on a unified domain-agnostic prepaid credit ledger ($0.01/credit list; $0.0079–$0.0098 prepaid; calls priced from $0.03 to $0.24) organized across four capability matrices: Trade, Tariffs &amp; Sourcing Economics (5 APIs), Cross-Border, HR &amp; Retail Compliance (3 APIs), DevSecOps &amp; Mobile Release CI Gates (2 APIs), and E-Commerce Catalog &amp; Counterparty Intelligence (2 APIs). Authoritative datasets include USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} HTS rows), ${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} U.S. DHS UFLPA and OFAC SDN records, live openFDA, live RDAP/DNS, Google OSV.dev + deps.dev OpenSSF, and stateless Shopify catalog diffs. Callers settle via Stripe Credits, Apify PPE, Monid Broker, or optional x402 Base USDC. Every endpoint validates input before auth or payment and guarantees <code class="inline-code">$0.00</code> on <code class="inline-code">HTTP 400/401/402/413/429/503</code>.</p>

        ${catalogGroupBlocksHtml}

        <aside class="scope-strip" aria-label="UnitCostLab studio scope and expansion policy">
          <div class="scope-strip-inner">
            <span class="scope-strip-title">STUDIO SCOPE &amp; MATRIX EXPANSION POLICY</span>
            <p class="scope-strip-body">UnitCostLab is a unified, domain-agnostic Meta-API brand. New stateless deterministic APIs across any industry ship in parallel on the same <code class="inline-code">ama_live_</code> credit ledger (<code class="inline-code">$0.01/cr</code>), Remote MCP (<code class="inline-code">/mcp</code>) gateway, dedicated <code class="inline-code">/tools/&lt;slug&gt;</code> pages, and <code class="inline-code">400/429/503 = $0.00</code> contract.</p>
          </div>
        </aside>

        <div class="channel-strip">
          <div class="channel-chip">
            <strong>Stripe Credits</strong>
            <span class="is-live-txt">■ Live ($${escHtml(scalePack.unitPrice)}–$${escHtml(starterPack.unitPrice)}/cr)</span>
          </div>
          <div class="channel-chip">
            <strong>Remote MCP</strong>
            <span class="is-live-txt">■ Live (${catalog.length} tools on /mcp)</span>
          </div>
          <div class="channel-chip">
            <strong>Apify PPE &amp; Monid</strong>
            <span class="is-live-txt">■ Live ($0.03–$0.24)</span>
          </div>
          <div class="channel-chip">
            <strong>x402 Base USDC</strong>
            <span class="${config.x402.enabled ? 'is-live-txt' : ''}">${config.x402.enabled ? '■ ' : ''}${escHtml(x402Status)}</span>
          </div>
        </div>
      </div>
    </section>`;

  const embeddedData = safeJsonForScript({
    presets: workbenchPresets,
    snippets,
    liveDefaults,
  });

  const extraScripts = `<script id="portal-presets-data" type="application/json">${embeddedData}</script>
  <script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`;

  return renderShell({
    runtime,
    title: 'UnitCostLab Meta-API Studio — 12 Live APIs & Remote MCP',
    description:
      'UnitCostLab Meta-API Studio for AI agents: 12 live deterministic REST & Remote MCP APIs ($0.03-$0.24) on one credit ledger with 400/503=$0.',
    canonicalPath: '/',
    activeNav: 'home',
    jsonLdScript,
    mainHtml,
    extraScripts,
  });
}

export function renderToolsDirectoryPage(runtime: AppRuntime, showcase: PortalShowcaseData): string {
  const { config } = runtime;
  const origin = normalizeOrigin(config.publicBaseUrl);
  const catalog = getStudioToolCatalog(config);
  const starter = resolvePacks(runtime)[0]!;

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: 'UnitCostLab Meta-API Studio', inLanguage: 'en' }),
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'UnitCostLab 12-API Directory',
      description:
        'Directory of all 12 deterministic REST and Remote MCP APIs operated by UnitCostLab Meta-API Studio across trade, compliance, DevSecOps, and e-commerce intelligence.',
      url: `${origin}/tools`,
      inLanguage: 'en',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'UnitCostLab 12 Live Meta-APIs',
      url: `${origin}/tools`,
      numberOfItems: catalog.length,
      itemListElement: catalog.map((t, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `#${t.index} ${t.title}`,
        url: `${origin}/tools/${t.slug}`,
      })),
    },
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: '/tools',
      items: [
        { name: 'Meta-API Studio', path: '/' },
        { name: 'All 12 Tools', path: '/tools' },
      ],
    }),
  ]);

  const groupsHtml = GROUP_ORDER.map((groupId, idx) => {
    const meta = MATRIX_GROUP_LABELS[groupId];
    const tools = catalog.filter((t) => t.matrixGroup === groupId);
    const hasOdd = tools.length % 2 === 1;
    const cards = tools
      .map((t, tIdx) => {
        const wb = findWorkbenchPresetForToolSlug(showcase, t.slug);
        const copy = getToolPortalCopy(t);
        const scenariosDetailHtml = `<details class="sample-details">
              <summary><span>Scenarios &amp; Live Proof (#${t.index})</span><span>${escHtml(t.latencyTarget.split('/')[0]!.trim())}</span></summary>
              <div class="sample-details-body">
                ${wb ? `<div class="endpoint-proof">${escHtml(wb.calloutTitle)}${escHtml(wb.calloutText)}</div>` : ''}
                <div class="tool-meta-bar">${t.scenarios.map((s) => `<span class="tag-pill">${escHtml(s.searchIntentQuery)}</span>`).join('')}</div>
              </div>
            </details>`;
        return `<article class="endpoint-card${hasOdd && tIdx === 0 ? ' endpoint-lead' : ''}">
            <div class="endpoint-top">
              <h3>${escHtml(copy.cardHeading)}</h3>
              <span class="status-live">■ ${t.creditsPerCall} cr ($${escHtml(t.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path"><span>POST ${escHtml(t.routePath)}</span><span class="endpoint-mcp">MCP: ${escHtml(t.mcpName)}</span></div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>${escHtml(t.domain)}</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>${escHtml(copy.compactAudience)}</dd></div>
              <div class="spec-kv-row"><dt>Task</dt><dd>${escHtml(copy.compactTask)}</dd></div>
            </dl>
            ${scenariosDetailHtml}
            <div class="endpoint-links">
              <a href="/tools/${escAttr(t.slug)}">Open Tool Page</a>
              <a href="/docs#${escAttr(t.slug)}">API Schema</a>
            </div>
          </article>`;
      })
      .join('\n          ');

    return `<section id="group-${escAttr(groupId)}" class="doc-block" aria-labelledby="h-grp-${idx}">
          <h2 id="h-grp-${idx}">${escHtml(GROUP_SHORT_TITLE[groupId])} (${tools.length} APIs)</h2>
          <p>${escHtml(meta.subtitle)}</p>
          <div class="registry-matrix-grid">
            ${cards}
          </div>
        </section>`;
  }).join('\n\n        ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg('UCL-SPEC · 12-TOOL MATRIX')}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">UnitCostLab 12-API Directory</h1>
            <nav class="breadcrumb-nav" aria-label="Breadcrumb">
              <a href="/">Studio</a>
              <span aria-hidden="true">/</span>
              <span>Tools</span>
            </nav>
            <p class="stage-lead">Every UnitCostLab endpoint has a dedicated landing page with live server-computed JSON samples, cURL + Remote MCP examples, scenario tasks, and <code class="inline-code">Accept: text/markdown</code> negotiation.</p>
          </div>
          ${groupsHtml}
        </div>
      </section>

      <aside class="rail-col" aria-label="Directory groups and quick start">
        <section class="rail-card" aria-labelledby="dir-groups-heading">
          <div class="rail-card-head">
            <h2 id="dir-groups-heading">4 Matrix Groups</h2>
            <p>Jump directly to a vertical group</p>
          </div>
          <ul class="rail-links">
            ${GROUP_ORDER.map((g) => {
              const cnt = catalog.filter((t) => t.matrixGroup === g).length;
              return `<li><a class="rail-link" href="#group-${escAttr(g)}">${escHtml(GROUP_SHORT_TITLE[g])}<span>${cnt} APIs</span></a></li>`;
            }).join('\n            ')}
          </ul>
        </section>

        <section class="rail-card" aria-labelledby="dir-key-heading">
          <div class="rail-card-head">
            <h2 id="dir-key-heading">One Shared Ledger</h2>
            <p>$0.01/credit · 3–24 cr per HTTP 200</p>
          </div>
          <div class="pack-row is-primary-pack">
            <div class="pack-top">
              <span class="pack-name">${escHtml(starter.name)}</span>
              <span class="price-val">$${escHtml(String(starter.priceUsd))}</span>
            </div>
            <p class="pack-meta">${escHtml(starter.credits.toLocaleString('en-US'))} credits · up to ${escHtml(starter.callsAtMin.toLocaleString('en-US'))} calls</p>
            <a class="btn-primary" ${renderLinkAttrs(starter.href, starter.external)}>${escHtml(starter.ctaLabel)}</a>
          </div>
          <a class="btn-secondary" href="/pricing">View All 3 Packs &amp; Rates</a>
        </section>

        <section class="rail-card" aria-labelledby="dir-disc-heading">
          <div class="rail-card-head">
            <h2 id="dir-disc-heading">Machine Discovery</h2>
            <p>Zero-auth specs &amp; Markdown feeds</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>${catalog.length} APIs</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Spec<span>${catalog.length} Tools</span></a></li>
            <li><a class="rail-link" href="/.well-known/webmcp.json">WebMCP<span>${catalog.length + 2} Tools</span></a></li>
            <li><a class="rail-link" href="/sitemap.xml">Sitemap XML<span>${catalog.length + 4} URLs</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: '12 Deterministic Agent APIs — UnitCostLab Matrix',
    description:
      'Browse all 12 UnitCostLab deterministic REST and Remote MCP APIs across trade, compliance, DevSecOps, and e-commerce intelligence ($0.03-$0.24).',
    canonicalPath: '/tools',
    activeNav: 'tools',
    jsonLdScript,
    mainHtml,
  });
}

function buildToolFaqs(tool: StudioToolCatalogEntry, base: string): ReadonlyArray<{ question: string; answer: string }> {
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const scaleEffective = ((scale.priceUsd / scale.credits) * tool.creditsPerCall).toFixed(4);
  return [
    {
      question: `How much does POST ${tool.routePath} cost per call?`,
      answer: `${tool.creditsPerCall} credits ($${tool.priceUsd.toFixed(2)} list at $0.01/credit, or ~$${scaleEffective} effective on the Scale prepaid pack). HTTP 400, 401, 402, 413, 429, and 503 responses are always $0.00.`,
    },
    {
      question: `Can AI agents invoke ${tool.mcpName} over Remote MCP?`,
      answer: `Yes. Connect any Streamable HTTP MCP client to ${base}/mcp with Authorization: Bearer ama_live_... and call tools/call with name "${tool.mcpName}". tools/list and initialize are always free.`,
    },
    {
      question: `What is the latency and billing guarantee for ${tool.shortLabel}?`,
      answer: `Target latency is ${tool.latencyTarget}. Strict Zod validation executes before authentication or credit deduction, and credits are debited atomically only after a verified HTTP 200 payload is built.`,
    },
  ];
}

export function renderToolDetailPage(
  runtime: AppRuntime,
  tool: StudioToolCatalogEntry,
  showcase: PortalShowcaseData,
): string {
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const wb = findWorkbenchPresetForToolSlug(showcase, tool.slug);
  const packs = resolvePacks(runtime);
  const starter = packs[0]!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const scaleEffective = ((scale.priceUsd / scale.credits) * tool.creditsPerCall).toFixed(4);
  const related = catalog.filter((t) => t.matrixGroup === tool.matrixGroup && t.slug !== tool.slug);
  const reqObj = wb ? wb.requestPayload : tool.inputExample;
  const faqs = buildToolFaqs(tool, base);

  const copy = getToolPortalCopy(tool);
  const seoTitle = TOOL_SEO_TITLES[tool.slug] ?? `${tool.shortLabel} API — UnitCostLab Meta-API Studio`;
  const seoDesc =
    TOOL_SEO_DESCRIPTIONS[tool.slug] ??
    `POST ${tool.routePath} (${tool.creditsPerCall} cr / $${tool.priceUsd.toFixed(2)}): Deterministic REST & Remote MCP API for ${tool.domain}. Zero charge on HTTP 400/503.`;

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: 'UnitCostLab Meta-API Studio', inLanguage: 'en' }),
    {
      '@context': 'https://schema.org',
      '@type': 'WebAPI',
      name: `${tool.title} — UnitCostLab API`,
      description: seoDesc,
      url: `${origin}/tools/${tool.slug}`,
      documentation: `${origin}/docs#${tool.slug}`,
      termsOfService: `${origin}/pricing`,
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
        url: `${origin}/pricing`,
      },
    },
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: `/tools/${tool.slug}`,
      items: [
        { name: 'Meta-API Studio', path: '/' },
        { name: 'Tools', path: '/tools' },
        { name: tool.shortLabel, path: `/tools/${tool.slug}` },
      ],
    }),
    buildFaqJsonLd(faqs),
  ]);

  const curlSnippet = [
    `curl -X POST ${base}${tool.routePath} \\`,
    `  -H "Authorization: Bearer ama_live_YOUR_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '${JSON.stringify(reqObj)}'`,
  ].join('\n');

  const mcpSnippet = JSON.stringify(
    {
      jsonrpc: '2.0',
      id: tool.index,
      method: 'tools/call',
      params: {
        name: tool.mcpName,
        arguments: reqObj,
      },
    },
    null,
    2,
  );

  const liveProofHtml = wb
    ? `<section class="doc-block" aria-labelledby="h-live-proof">
          <h2 id="h-live-proof">Live Server-Computed Output</h2>
          <p>${escHtml(wb.summary)}</p>
          <div class="kpi-strip">
            ${wb.kpis
              .map(
                (kpi) => `<div class="kpi-cell">
                <span class="kpi-label">${escHtml(kpi.label)}</span>
                <span class="kpi-val${kpiToneClass(kpi.tone)}">${escHtml(kpi.value)}</span>
                <span class="kpi-sub">${escHtml(kpi.sub)}</span>
              </div>`,
              )
              .join('\n            ')}
          </div>
          <div class="proof-callout${wb.calloutAlert ? ' is-alert' : ''}">
            <strong>${escHtml(wb.calloutTitle)}</strong>${escHtml(wb.calloutText)}
          </div>
          <div class="payload-grid">
            <div class="dark-slot">
              <div class="dark-slot-bar">
                <span class="slot-accent">REQUEST JSON</span>
                <span>POST ${escHtml(tool.routePath)}</span>
              </div>
              <pre>${escHtml(JSON.stringify(wb.requestPayload, null, 2))}</pre>
            </div>
            <div class="dark-slot">
              <div class="dark-slot-bar">
                <span class="slot-accent">HTTP 200 RESPONSE</span>
                <span>${escHtml(wb.responseBudgetLabel)}</span>
              </div>
              <pre>${escHtml(JSON.stringify(wb.responsePayload, null, 2))}</pre>
            </div>
          </div>
        </section>`
    : '';

  const scenariosHtml = tool.scenarios
    .map(
      (s) => `<article class="scenario-card">
            <p class="scenario-title">${escHtml(s.title)}</p>
            <p class="meta-text">${escHtml(s.summary)}</p>
            <div class="scenario-query">Query: ${escHtml(s.searchIntentQuery)}</div>
          </article>`,
    )
    .join('\n          ');

  const faqHtml = faqs
    .map(
      (f) => `<div class="faq-item">
            <dt>${escHtml(f.question)}</dt>
            <dd>${escHtml(f.answer)}</dd>
          </div>`,
    )
    .join('\n          ');

  const topicTagsText = tool.tags
    .slice(0, 4)
    .map((tag) => `#${tag}`)
    .join(' · ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · #${tool.index} · ${tool.creditsPerCall} CR`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">${escHtml(copy.displayH1)}</h1>
            <nav class="breadcrumb-nav" aria-label="Breadcrumb">
              <a href="/">Studio</a>
              <span aria-hidden="true">/</span>
              <a href="/tools">Tools</a>
              <span aria-hidden="true">/</span>
              <span>#${tool.index}</span>
            </nav>
            <p class="stage-lead"><strong>${escHtml(tool.title)}</strong> — ${escHtml(tool.description)}</p>
            <div class="tool-meta-bar">
              <span class="tag-pill">POST ${escHtml(tool.routePath)}</span>
              <span class="tag-pill">MCP: ${escHtml(tool.mcpName)}</span>
              <span class="tag-pill">${tool.creditsPerCall} credits ($${escHtml(tool.priceUsd.toFixed(2))})</span>
              <span class="tag-pill">${escHtml(tool.latencyTarget)}</span>
            </div>
          </div>

          <section class="doc-block" aria-labelledby="h-spec">
            <h2 id="h-spec">Endpoint Specification &amp; Audience</h2>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Property</th><th>Value</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Property">Domain</td><td class="is-block-mobile" data-label="Value">${escHtml(tool.domain)}</td></tr>
                  <tr><td data-label="Property">Built For</td><td class="is-block-mobile" data-label="Value">${escHtml(tool.audience)}</td></tr>
                  <tr><td data-label="Property">Matrix Group</td><td class="is-block-mobile" data-label="Value">${escHtml(GROUP_SHORT_TITLE[tool.matrixGroup])}</td></tr>
                  <tr><td data-label="Property">Pricing</td><td class="is-block-mobile" data-label="Value">${tool.creditsPerCall} credits ($${escHtml(tool.priceUsd.toFixed(2))} list · ~$${escHtml(scaleEffective)} Scale prepaid)</td></tr>
                  <tr><td data-label="Property">Zero-Charge Contract</td><td class="is-block-mobile" data-label="Value">HTTP 400 / 401 / 402 / 413 / 429 / 503 = $0.00 (post-200 debit only)</td></tr>
                  <tr><td data-label="Property">Topics</td><td class="is-block-mobile" data-label="Value">${escHtml(topicTagsText)}</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          ${liveProofHtml}
          ${releaseGuidance(tool.slug).map(line => `<p>${escHtml(line)}</p>`).join('')}
          ${tool.slug === 'cn-us-landed-cost' ? `<section class="doc-block" aria-label="Shipment guide">${LANDED_COST_GUIDE_HTML}</section>` : ''}

          <section class="doc-block" aria-labelledby="h-scenarios">
            <h2 id="h-scenarios">Automation &amp; Search Scenarios</h2>
            <div class="scenario-grid">
              ${scenariosHtml}
            </div>
          </section>

          <section class="doc-block" aria-labelledby="h-code">
            <h2 id="h-code">REST &amp; Remote MCP Integration</h2>
            <div class="payload-grid is-equal">
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span class="slot-accent">cURL REST</span>
                  <span class="slot-copy-row">
                    <span>POST ${escHtml(tool.routePath)}</span>
                    <button type="button" class="btn-copy-dark" data-copy-btn data-copy-target="tool-curl-code">Copy</button>
                  </span>
                </div>
                <pre id="tool-curl-code" class="is-compact">${escHtml(curlSnippet)}</pre>
              </div>
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span class="slot-accent">REMOTE MCP</span>
                  <span class="slot-copy-row">
                    <span>POST /mcp</span>
                    <button type="button" class="btn-copy-dark" data-copy-btn data-copy-target="tool-mcp-code">Copy</button>
                  </span>
                </div>
                <pre id="tool-mcp-code" class="is-compact">${escHtml(mcpSnippet)}</pre>
              </div>
            </div>
          </section>

          <section class="doc-block" aria-labelledby="h-tool-faq">
            <h2 id="h-tool-faq">Frequently Asked Questions</h2>
            <dl class="faq-list">
              ${faqHtml}
            </dl>
          </section>
        </div>
      </section>

      <aside class="rail-col" aria-label="Tool billing, key purchase and related endpoints">
        <section class="rail-card" aria-labelledby="tool-price-heading">
          <div class="rail-card-head">
            <h2 id="tool-price-heading">Call Rate &amp; Guarantee</h2>
            <p>1 credit = $0.01 list · Shared across 12 APIs</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>HTTP 200 Success</span>
              <span class="contract-ok">${tool.creditsPerCall} cr ($${escHtml(tool.priceUsd.toFixed(2))})</span>
            </div>
            <div class="contract-row">
              <span>Scale Pack Effective</span>
              <span class="contract-ok">$${escHtml(scaleEffective)}</span>
            </div>
            <div class="contract-row">
              <span>HTTP 400 / 429 / 503</span>
              <span class="contract-zero">$0.00</span>
            </div>
          </div>
          <a class="btn-primary" ${renderLinkAttrs(starter.href, starter.external)}>${escHtml(starter.ctaLabel)}</a>
          <a class="btn-secondary" href="/pricing">Compare Credit Packs</a>
        </section>

        <section class="rail-card" aria-labelledby="tool-related-heading">
          <div class="rail-card-head">
            <h2 id="tool-related-heading">Related Matrix APIs</h2>
            <p>${escHtml(GROUP_SHORT_TITLE[tool.matrixGroup])}</p>
          </div>
          <ul class="rail-links">
            ${related
              .map(
                (r) =>
                  `<li><a class="rail-link" href="/tools/${escAttr(r.slug)}">${escHtml(r.shortLabel)}<span>${r.creditsPerCall} cr</span></a></li>`,
              )
              .join('\n            ')}
            <li><a class="rail-link" href="/tools">All 12 Tools<span>Directory</span></a></li>
          </ul>
        </section>

        <section class="rail-card" aria-labelledby="tool-links-heading">
          <div class="rail-card-head">
            <h2 id="tool-links-heading">Specs &amp; Formats</h2>
            <p>Markdown via Accept: text/markdown</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/docs#${escAttr(tool.slug)}">Full Reference<span>/docs</span></a></li>
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>JSON</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Spec<span>JSON</span></a></li>
            <li><a class="rail-link" href="/.well-known/webmcp.json">WebMCP<span>JSON</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: seoTitle,
    description: seoDesc,
    canonicalPath: `/tools/${tool.slug}`,
    activeNav: 'tools',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
  });
}

export function renderDocsPage(runtime: AppRuntime): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const starter = resolvePacks(runtime)[0]!;

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: 'UnitCostLab Meta-API Studio', inLanguage: 'en' }),
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: '/docs',
      items: [
        { name: 'Meta-API Studio', path: '/' },
        { name: 'API Reference', path: '/docs' },
      ],
    }),
  ]);

  const mcpCallJson = JSON.stringify(
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: PROMO_PRICE_SEO_METADATA.mcpName,
        arguments: {
          jurisdiction: 'EU_DE',
          channel_id: 'de_webshop',
          promo_start_date: '2026-12-20',
          promo_price: 72,
          claimed_reference_price: 100,
          claimed_discount_pct: 28,
          price_history: [{ date: '2026-12-02', price: 80, channel_id: 'de_webshop' }],
        },
      },
    },
    null,
    2,
  );

  const toolSectionsHtml = catalog
    .map((t) => {
      const copy = getToolPortalCopy(t);
      const exampleKeys = Object.entries(t.inputExample).slice(0, 6);
      const paramRows = exampleKeys
        .map(([k, v]) => {
          const valType = Array.isArray(v) ? 'array' : typeof v;
          const preview =
            typeof v === 'object' && v !== null ? JSON.stringify(v).slice(0, 88) : String(v).slice(0, 88);
          return `<tr><td data-label="Field">${escHtml(k)}</td><td class="is-half-mobile" data-label="Type">${escHtml(valType)}</td><td class="is-block-mobile" data-label="Example">${escHtml(preview)}</td></tr>`;
        })
        .join('\n                      ');

      return `<section id="${escAttr(t.slug)}" class="doc-block" aria-labelledby="tool-${escAttr(t.slug)}">
            <h2 id="tool-${escAttr(t.slug)}">${t.index}. ${escHtml(copy.cardHeading.replace(/^#\d+\s*/, ''))} (${t.creditsPerCall} cr)</h2>
            <p class="doc-domain-meta">POST ${escHtml(t.routePath)} · ${t.creditsPerCall} cr ($${escHtml(t.priceUsd.toFixed(2))}) · ${escHtml(t.domain)} · MCP: ${escHtml(t.mcpName)}</p>
            <p>${escHtml(copy.compactTask)} <a href="/tools/${escAttr(t.slug)}">Tool page</a></p>
            <details class="sample-details">
              <summary><span>Schema Fields &amp; Notes (#${t.index})</span><span>${escHtml(t.latencyTarget.split('/')[0]!.trim())}</span></summary>
              <div class="sample-details-body">
                <p class="meta-text">${escHtml(t.description)}</p>
                ${releaseGuidance(t.slug).map(line => `<p>${escHtml(line)}</p>`).join('')}
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Golden Example</th></tr>
                    </thead>
                    <tbody>
                      ${paramRows}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
            ${t.slug === 'cn-us-landed-cost' ? LANDED_COST_GUIDE_HTML : ''}
          </section>`;
    })
    .join('\n\n          ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · 12-API REF · v1.4`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Reference (v1.4)</h1>
            <p class="stage-lead">Production specification for all twelve live UnitCostLab REST endpoints, Streamable HTTP <code class="inline-code">/mcp</code>, and <code class="inline-code">GET /v1/account/balance</code> ($0.01/credit list; calls priced $0.03–$0.24).</p>
          </div>

          <p class="geo-summary">Every UnitCostLab Meta-API Studio endpoint executes the same deterministic four-stage pipeline across REST and stateless Streamable HTTP Remote MCP (<code class="inline-code">/mcp</code>). First, strict Zod schema validation runs before authentication or payment gates so malformed requests always return <code class="inline-code">HTTP 400</code> at $0.00. Second, eligible callers authenticate via prepaid Stripe Bearer keys (<code class="inline-code">ama_live_...</code>), Apify Standby &amp; Dataset PPE, Monid Broker, or optional x402 Base USDC. Third, computation runs against versioned rule snapshots and $0 public datasets: USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows), DHS/OFAC <code class="inline-code">${escHtml(sanctionsStore.version)}</code> (${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} records), live openFDA, live RDAP/DNS, Google OSV.dev + deps.dev OpenSSF, and stateless Shopify catalog diffs. Fourth, atomic credit debiting occurs only after verified <code class="inline-code">HTTP 200</code> output (3–24 credits = $0.03–$0.24), while <code class="inline-code">/healthz</code>, <code class="inline-code">/openapi.json</code>, <code class="inline-code">/v1/account/balance</code>, and MCP <code class="inline-code">tools/list</code> remain permanently free.</p>

          ${toolSectionsHtml}

          <section id="error-contract" class="doc-block" aria-labelledby="h-errors">
            <h2 id="h-errors">13. Zero-Charge Contract &amp; MCP</h2>
            <p>Connect any MCP client to <code class="inline-code">${escHtml(base)}/mcp</code> with <code class="inline-code">Authorization: Bearer ama_live_...</code>. <code class="inline-code">initialize</code>, <code class="inline-code">tools/list</code>, and <code class="inline-code">GET /v1/account/balance</code> are always $0.00.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Status</th><th>Error Codes</th><th>Charge</th><th>Behavior</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Status">200 OK</td><td class="is-block-mobile" data-label="Error Codes">—</td><td data-label="Charge" class="num-col">3–24 cr</td><td class="is-block-mobile" data-label="Behavior">Post-200 debit ($0.03–$0.24 at $0.01/credit list)</td></tr>
                  <tr><td data-label="Status">400 / 401 / 402</td><td class="is-block-mobile" data-label="Error Codes">VALIDATION_ERROR, HTS_NOT_FOUND, AUTH_REQUIRED, INSUFFICIENT_CREDITS</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Rejected before or without credit debit</td></tr>
                  <tr><td data-label="Status">413 / 429 / 503</td><td class="is-block-mobile" data-label="Error Codes">PAYLOAD_TOO_LARGE, RATE_LIMIT_EXCEEDED, UPSTREAM_UNAVAILABLE</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Zero charge; includes Retry-After on 429</td></tr>
                </tbody>
              </table>
            </div>
            <details class="sample-details">
              <summary><span>Inspect /mcp JSON-RPC &amp; Free Balance Examples</span><span>${catalog.length} Live Tools</span></summary>
              <div class="sample-details-body">
                <div class="payload-grid">
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">POST /mcp · JSON-RPC 2.0</span><span>${catalog.length} Live Tools</span></div>
                    <pre class="is-compact">${escHtml(mcpCallJson)}</pre>
                  </div>
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">GET /v1/account/balance</span><span>Always $0.00</span></div>
                    <pre class="is-compact">${escHtml(`curl -s ${base}/v1/account/balance \\\n  -H "Authorization: Bearer ama_live_YOUR_KEY"\n\n# Response:\n{\n  "key_prefix": "ama_live_...",\n  "credits_remaining": ${starter.credits - 3},\n  "total_purchased": ${starter.credits},\n  "total_consumed": 3\n}`)}</pre>
                  </div>
                </div>
              </div>
            </details>
          </section>
        </div>
      </section>

      <aside class="rail-col" aria-label="Documentation navigation and quick actions">
        <section class="rail-card" aria-labelledby="docs-toc-heading">
          <div class="rail-card-head">
            <h2 id="docs-toc-heading">On This Page</h2>
            <p>Markdown via <code class="inline-code">Accept: text/markdown</code></p>
          </div>
          <ul class="rail-links">
            ${catalog
              .map(
                (t) =>
                  `<li><a class="rail-link" href="#${escAttr(t.slug)}">${escHtml(t.shortLabel)}<span>${t.creditsPerCall} cr</span></a></li>`,
              )
              .join('\n            ')}
            <li><a class="rail-link" href="#error-contract">13. Zero-Charge<span>/mcp</span></a></li>
          </ul>
        </section>

        <section class="rail-card" aria-labelledby="docs-buy-heading">
          <div class="rail-card-head">
            <h2 id="docs-buy-heading">Get an API Key</h2>
            <p>One key works across all ${catalog.length} APIs &amp; /mcp</p>
          </div>
          <div class="pack-row is-primary-pack">
            <div class="pack-top">
              <span class="pack-name">${escHtml(starter.name)}</span>
              <span class="price-val">$${escHtml(String(starter.priceUsd))}</span>
            </div>
            <p class="pack-meta">${escHtml(starter.credits.toLocaleString('en-US'))} credits · $${escHtml(starter.unitPrice)}/cr (up to ${escHtml(starter.callsAtMin.toLocaleString('en-US'))} calls)</p>
            <a class="btn-primary" ${renderLinkAttrs(starter.href, starter.external)}>${escHtml(starter.ctaLabel)}</a>
          </div>
          <a class="btn-secondary" href="/pricing">Compare All 3 Credit Packs</a>
        </section>

        <section class="rail-card" aria-labelledby="docs-specs-heading">
          <div class="rail-card-head">
            <h2 id="docs-specs-heading">Machine Specs</h2>
            <p>Always free, zero auth required</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/tools">All 12 Tools<span>Pages</span></a></li>
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>${catalog.length} APIs</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Spec<span>${catalog.length} Tools</span></a></li>
            <li><a class="rail-link" href="/.well-known/webmcp.json">WebMCP<span>${catalog.length + 2} Tools</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'API Reference (v1.4) — UnitCostLab Meta-API Studio',
    description:
      'REST and Remote MCP reference for UnitCostLab Meta-API Studio: schemas, datasets, zero-charge status codes, and examples across all 12 live APIs.',
    canonicalPath: '/docs',
    activeNav: 'docs',
    jsonLdScript,
    mainHtml,
  });
}

function buildPricingFaqs(): ReadonlyArray<{ question: string; answer: string }> {
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  return [
    {
      question: 'Am I ever charged for HTTP 400 validation errors, 429 rate limits, or 503 faults?',
      answer:
        'No. Input validation runs before auth and payment gates on all twelve UnitCostLab endpoints, and credit debiting is strictly post-200. Every 400, 401, 402, 413, 429, and 503 response costs $0.00.',
    },
    {
      question: 'How many credits does each of the twelve live endpoints consume?',
      answer:
        'At $0.01/credit list pricing: #9 Max FOB Calc = 3 credits ($0.03), #11 OSS Package Health = 4 credits ($0.04), #12 Shopify Catalog Diff = 5 credits ($0.05), #10 Entity & Domain Audit = 8 credits ($0.08), #1–#3 & #6–#8 = 12 credits ($0.12), and #4–#5 Deep Audits = 24 credits ($0.24).',
    },
    {
      question: 'Does one API key work across all 12 cross-industry APIs and Remote MCP (/mcp)?',
      answer:
        'Yes. UnitCostLab is a unified, domain-agnostic Meta-API studio. Pass Authorization: Bearer ama_live_... to any of the twelve /v1/* endpoints, future studio APIs, or POST /mcp. Checking initialize, tools/list, and GET /v1/account/balance is always free.',
    },
    {
      question: 'Do prepaid credits expire or require a monthly subscription?',
      answer: `No subscription and no forced monthly expiry. Buy a one-time pack ($${starter.priceUsd} = ${starter.credits.toLocaleString('en-US')} credits, $${growth.priceUsd} = ${growth.credits.toLocaleString('en-US')} credits, or $${scale.priceUsd} = ${scale.credits.toLocaleString('en-US')} credits) and claim your sealed key immediately at /checkout/success.`,
    },
    {
      question: 'What is the status of x402 Base USDC per-call payment?',
      answer:
        'The x402 HTTP 402 middleware (eip155:8453 USDC $0.03–$0.24 per endpoint with Bazaar discovery) is built in and activates automatically whenever X402_ENABLED=true and a Base payout wallet is configured.',
    },
  ];
}

export function renderPricingPage(runtime: AppRuntime): string {
  const { config, htsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const catalog = getStudioToolCatalog(config);
  const packs = resolvePacks(runtime);
  const starterPack = packs[0]!;
  const growthPack = packs[1]!;
  const scalePack = packs[2]!;
  const scalePerCredit = STRIPE_CREDIT_PACKS.scale_2100!.priceUsd / STRIPE_CREDIT_PACKS.scale_2100!.credits;
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';
  const faqs = buildPricingFaqs();

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
    buildWebSiteJsonLd({ origin, name: 'UnitCostLab Meta-API Studio', inLanguage: 'en' }),
    buildBreadcrumbJsonLd({
      origin,
      pageUrl: '/pricing',
      items: [
        { name: 'Meta-API Studio', path: '/' },
        { name: 'Pricing', path: '/pricing' },
      ],
    }),
    buildFaqJsonLd(faqs),
  ]);

  const packCardsHtml = packs
    .map(
      (pk) => `<article class="pricing-card${pk.isPrimary ? ' is-starter' : ''}">
          <div class="pack-top">
            <h3>${escHtml(pk.name)}</h3>
            <span class="price-val">$${escHtml(String(pk.priceUsd))}</span>
          </div>
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} credits · $${escHtml(pk.unitPrice)}/cr (up to ${escHtml(pk.callsAtMin.toLocaleString('en-US'))} calls)</p>
          <ul>
            <li>${escHtml(pk.note)}</li>
            <li>All ${catalog.length} UnitCostLab REST APIs &amp; Remote MCP (<code class="inline-code">/mcp</code>)</li>
            <li>Instant <code class="inline-code">ama_live_</code> key</li>
            <li>$0.00 on 400 / 429 / 503</li>
          </ul>
          <a class="${pk.isPrimary ? 'btn-primary' : 'btn-secondary'}" ${renderLinkAttrs(pk.href, pk.external)}>${escHtml(`Buy ${pk.name.replace(' Pack', '')} — $${pk.priceUsd}`)}</a>
        </article>`,
    )
    .join('\n        ');

  const rateRowsHtml = catalog
    .map((t) => {
      const scaleEff = (scalePerCredit * t.creditsPerCall).toFixed(4);
      return `<tr><td data-label="Endpoint"><a href="/tools/${escAttr(t.slug)}">POST ${escHtml(t.routePath)}</a></td><td class="is-block-mobile" data-label="MCP Tool">${escHtml(t.mcpName)}</td><td data-label="Credits" class="num-col">${t.creditsPerCall}</td><td data-label="List Rate" class="num-col">$${escHtml(t.priceUsd.toFixed(2))}</td><td data-label="Scale Effective" class="num-col">$${escHtml(scaleEff)}</td></tr>`;
    })
    .join('\n                  ');

  const faqHtml = faqs
    .map(
      (item) => `<div class="faq-item">
          <dt>${escHtml(item.question)}</dt>
          <dd>${escHtml(item.answer)}</dd>
        </div>`,
    )
    .join('\n        ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · $0.01/CR · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Pricing</h1>
            <p class="stage-lead">One fine-grained prepaid credit balance ($0.01/credit list) covers all twelve live cross-industry UnitCostLab Meta-APIs ($0.03–$0.24 per call), future studio releases, and Remote MCP. Zero subscriptions and <code class="inline-code">400/429/503 = $0.00</code>.</p>
          </div>

          <p class="geo-summary">UnitCostLab bills deterministically at $0.01 per credit list price across all twelve production endpoints and four settlement channels: Stripe Prepaid Credit Packs ($${starterPack.priceUsd} for ${starterPack.credits.toLocaleString('en-US')} credits at $${starterPack.unitPrice}/cr, $${growthPack.priceUsd} for ${growthPack.credits.toLocaleString('en-US')} credits at $${growthPack.unitPrice}/cr, and $${scalePack.priceUsd} for ${scalePack.credits.toLocaleString('en-US')} credits at $${scalePack.unitPrice}/cr), Apify Standby &amp; Dataset Pay-Per-Event (unitcost-credit), Monid Broker, and optional x402 Base USDC. Endpoint pricing scales cleanly with workload complexity: 3–8 credits ($0.03–$0.08) for high-frequency stateless checks (#9–#12), 12 credits ($0.12) for standard multi-rule APIs (#1–#3, #6–#8), and 24 credits ($0.24) for deep multi-source forensics (#4–#5). Every prepaid pack issues an instant <code class="inline-code">ama_live_</code> Bearer key with zero monthly subscription, zero forced credit expiry, free <code class="inline-code">/v1/account/balance</code> and MCP <code class="inline-code">tools/list</code> checks, and an enforced <code class="inline-code">$0.00</code> guarantee on HTTP 400, 401, 402, 413, 429, and 503 responses.</p>

          <section id="packs" class="doc-block" aria-labelledby="h-packs">
            <div class="section-bar">
              <h2 id="h-packs">1. Prepaid Credit Packs</h2>
              <span class="mono-meta">List Rate $0.01 / credit · Save up to 21%</span>
            </div>
            <div class="pricing-packs-grid">
              ${packCardsHtml}
            </div>
          </section>

          <section id="endpoint-rates" class="doc-block" aria-labelledby="h-rates">
            <h2 id="h-rates">2. Credit Rates Across All ${catalog.length} APIs</h2>
            <p>Shared ledger across REST and <code class="inline-code">/mcp</code> backed by USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code>, DHS/OFAC snapshots, live openFDA, RDAP/DNS, Google OSV.dev + deps.dev, and stateless Shopify catalog diffs.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Endpoint</th><th>MCP Tool</th><th>Credits</th><th>List Rate</th><th>Scale Effective</th></tr>
                </thead>
                <tbody>
                  ${rateRowsHtml}
                </tbody>
              </table>
            </div>
          </section>

          <section id="channels" class="doc-block" aria-labelledby="h-channels">
            <h2 id="h-channels">3. Four Settlement Channels</h2>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Channel</th><th>Status</th><th>Rate</th><th>Auth / Discovery</th><th>Best Fit</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td data-label="Channel">Stripe Prepaid Credits</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Rate" class="num-col">$${escHtml(scalePack.unitPrice)}–$${escHtml(starterPack.unitPrice)}/cr</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Bearer ama_live_...</td>
                    <td class="is-block-mobile" data-label="Best Fit">Developers, SaaS backends, Claude/Cursor MCP</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Apify Standby &amp; Dataset PPE</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Rate" class="num-col">$0.03–$0.24</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Apify Actor &amp; Public Tasks</td>
                    <td class="is-block-mobile" data-label="Best Fit">Apify Store workflows &amp; pay-per-event agents</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Monid Broker</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Rate" class="num-col">$0.03–$0.24</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">/monid-connector.json</td>
                    <td class="is-block-mobile" data-label="Best Fit">Managed agent tool discovery &amp; settlement</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">x402 Base USDC</td>
                    <td data-label="Status">${config.x402.enabled ? '<span class="status-live">■ Live</span>' : escHtml(x402Status)}</td>
                    <td data-label="Rate" class="num-col">$0.03–$0.24 USDC</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">HTTP 402 (${escHtml(config.x402.network)})</td>
                    <td class="is-block-mobile" data-label="Best Fit">Zero-signup autonomous crypto-wallet agents</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="faq" class="doc-block" aria-labelledby="h-faq">
            <h2 id="h-faq">4. Billing &amp; Key Claim FAQ</h2>
            <dl class="faq-list">
              ${faqHtml}
            </dl>
          </section>
        </div>
      </section>

      <aside class="rail-col" aria-label="Zero-charge policy and free endpoints">
        <section class="rail-card" aria-labelledby="pricing-guarantee-heading">
          <div class="rail-card-head">
            <h2 id="pricing-guarantee-heading">Zero-Charge Guarantee</h2>
            <p>Built into server middleware &amp; test suite</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>#9–#12 Fast Matrix (200)</span>
              <span class="contract-ok">3–8 cr ($0.03–$0.08)</span>
            </div>
            <div class="contract-row">
              <span>#1–#3, #6–#8 Std (200)</span>
              <span class="contract-ok">12 cr ($0.12)</span>
            </div>
            <div class="contract-row">
              <span>#4–#5 Audit / Verify (200)</span>
              <span class="contract-ok">24 cr ($0.24)</span>
            </div>
            <div class="contract-row">
              <span>400 / 401 / 402 / 429 / 503</span>
              <span class="contract-zero">$0.00</span>
            </div>
            <div class="contract-row">
              <span>Balance &amp; MCP tools/list</span>
              <span class="contract-zero">$0.00</span>
            </div>
          </div>
        </section>

        <section class="rail-card" aria-labelledby="pricing-claim-heading">
          <div class="rail-card-head">
            <h2 id="pricing-claim-heading">Already Purchased?</h2>
            <p>Claim or inspect your Stripe Checkout API key</p>
          </div>
          <p class="meta-text">Stripe redirects automatically after payment. You can also open the receipt portal with your <code class="inline-code">cs_live_...</code> session ID within the 15-minute grace window.</p>
          <a class="btn-secondary" href="/checkout/success">Open Key Claim Receipt</a>
        </section>

        <section class="rail-card" aria-labelledby="pricing-human-heading">
          <div class="rail-card-head">
            <h2 id="pricing-human-heading">Explore Studio</h2>
            <p>Inspect live payloads or browse all 12 tool pages</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/tools">All 12 Tools<span>/tools</span></a></li>
            <li><a class="rail-link" href="/docs">Full API Docs<span>/docs</span></a></li>
            <li><a class="rail-link" href="/">Workbench<span>/</span></a></li>
            <li><a class="rail-link" href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">Calculator<span>Web</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'Pricing & Credits — UnitCostLab Meta-API Studio',
    description:
      'Prepaid Stripe credit packs ($10/$49/$199), Remote MCP, Apify PPE, Monid, and x402 USDC rates for all 12 UnitCostLab Meta-APIs. 400/503=$0.',
    canonicalPath: '/pricing',
    activeNav: 'pricing',
    jsonLdScript,
    mainHtml,
  });
}

export function renderCheckoutSuccessPage(runtime: AppRuntime, sessionIdParam = ''): string {
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const toolCount = getStudioToolCatalog(config).length;
  const hasSession = Boolean(sessionIdParam.trim());

  const jsonLdScript = renderJsonLdScript([
    buildOrganizationJsonLd({ origin, name: 'UnitCostLab', email: 'support@unitcostlab.com' }),
  ]);

  const initialStatus = hasSession
    ? 'Confirming your Stripe Checkout session and retrieving your sealed API key...'
    : 'Enter your Stripe Checkout session_id (cs_live_... or cs_test_...) from your confirmation redirect to claim your API key.';

  const sampleCurl = [
    `curl -X POST ${base}/v1/cn-us-landed-cost \\`,
    `  -H "Authorization: Bearer ama_live_YOUR_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{`,
    `    "hts_code": "9504.40.0000",`,
    `    "origin_country": "CN",`,
    `    "unit_fob_usd": 2.4,`,
    `    "quantity": 500,`,
    `    "freight_usd": 381,`,
    `    "include_cpsc_recalls": false`,
    `  }'`,
  ].join('\n');

  const sampleMcp = JSON.stringify(
    {
      mcpServers: {
        unitcostlab: {
          url: `${base}/mcp`,
          headers: { Authorization: 'Bearer ama_live_YOUR_KEY' },
        },
      },
    },
    null,
    2,
  );

  const mainHtml = `<div class="layout-grid">
      <section id="checkout-claim-root" class="stage-col ledger-stage" data-subject data-claim-url="/v1/checkout/claim" data-base-url="${escAttr(base)}" aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · RECEIPT · NO-STORE`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">API Key Order Receipt</h1>
            <p class="stage-lead">Self-serve credential claim for UnitCostLab Meta-API Studio — one prepaid balance works across all ${toolCount} live cross-industry REST endpoints and Remote MCP (<code class="inline-code">/mcp</code>). Served with <code class="inline-code">Cache-Control: no-store</code>.</p>
          </div>

          <div id="claim-status" class="receipt-status" role="status" aria-live="polite">${escHtml(initialStatus)}</div>

          <form id="manual-claim-form" class="claim-form-box">
            <label for="manual-session-id">Stripe Checkout Session ID</label>
            <div class="claim-inline">
              <input id="manual-session-id" name="session_id" type="text" autocomplete="off" value="${escAttr(sessionIdParam.trim())}" placeholder="cs_live_...">
              <button type="submit" class="btn-primary btn-inline">Claim API Key</button>
            </div>
          </form>

          <div id="claim-result" class="is-hidden">
            <div class="key-reveal-box">
              <div id="claim-meta" class="mono-meta"></div>
              <div class="key-reveal-row">
                <code id="claim-apikey"></code>
                <button id="claim-copy-btn" type="button" class="btn-primary btn-inline">Copy API Key</button>
              </div>
            </div>
            <div class="receipt-warn">[!] Save this API key now. For security, the sealed claim is permanently wiped after the 15-minute grace window closes.</div>
          </div>

          <section class="doc-block" aria-labelledby="h-claim-quick">
            <h2 id="h-claim-quick">Immediate Verification Commands</h2>
            <p>Once claimed, your key is active immediately across all ${toolCount} cross-industry UnitCostLab REST endpoints and Streamable HTTP <code class="inline-code">/mcp</code>.</p>
            <div class="payload-grid is-receipt">
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span class="slot-accent">REST QUICK TEST</span>
                  <span>/v1/cn-us-landed-cost</span>
                </div>
                <pre id="claim-curl" class="is-compact">${escHtml(sampleCurl)}</pre>
              </div>
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span class="slot-accent">REMOTE MCP CONFIG</span>
                  <span>POST /mcp (${toolCount} tools)</span>
                </div>
                <pre id="claim-mcp" class="is-compact">${escHtml(sampleMcp)}</pre>
              </div>
            </div>
          </section>

          <section class="doc-block" aria-labelledby="h-claim-lifecycle">
            <h2 id="h-claim-lifecycle">Claim Lifecycle &amp; Free Balance</h2>
            <p>Verify remaining credits at any time with <code class="inline-code">GET ${escHtml(base)}/v1/account/balance</code> ($0.00 charge).</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Stage</th><th>HTTP Response</th><th>What Happens</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Stage">1. Webhook Settling</td><td data-label="HTTP Response">202 pending</td><td class="is-block-mobile" data-label="What Happens">Page automatically retries POST /v1/checkout/claim up to 6 times</td></tr>
                  <tr><td data-label="Stage">2. Sealed Reveal</td><td data-label="HTTP Response">200 claimed</td><td class="is-block-mobile" data-label="What Happens">Returns your ama_live_... key once; grace window stays open 15 minutes</td></tr>
                  <tr><td data-label="Stage">3. Post-Grace Wipe</td><td data-label="HTTP Response">410 already_claimed</td><td class="is-block-mobile" data-label="What Happens">Plaintext seal is purged from SQLite; only SHA-256 hash remains</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </section>

      <aside class="rail-col" aria-label="Credential security and support">
        <section class="rail-card" aria-labelledby="receipt-sec-heading">
          <div class="rail-card-head">
            <h2 id="receipt-sec-heading">Credential Security</h2>
            <p>Sealed delivery with strict CSP &amp; zero browser storage</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>Claim Grace Window</span>
              <span class="contract-ok">15 minutes</span>
            </div>
            <div class="contract-row">
              <span>Cache Policy</span>
              <span class="contract-zero">no-store</span>
            </div>
          </div>
          <p class="meta-text">Lost your key after the grace window expired? Email <a href="mailto:support@unitcostlab.com">support@unitcostlab.com</a> with your <code class="inline-code">order_no</code> for a key rotation.</p>
        </section>

        <section class="rail-card" aria-labelledby="receipt-next-heading">
          <div class="rail-card-head">
            <h2 id="receipt-next-heading">Next Steps</h2>
            <p>Check balance free anytime</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/tools">All ${toolCount} Tools<span>/tools</span></a></li>
            <li><a class="rail-link" href="/docs">Full API Docs<span>/docs</span></a></li>
            <li><a class="rail-link" href="/pricing">Buy Credits<span>/pricing</span></a></li>
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>${toolCount} APIs</span></a></li>
            <li><a class="rail-link" href="/">Back to Studio<span>/</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'Claim API Key — UnitCostLab Meta-API Studio',
    description:
      'Claim your sealed UnitCostLab Meta-API key after Stripe Checkout to access all 12 live cross-industry REST endpoints and Remote MCP tools.',
    canonicalPath: '/checkout/success',
    activeNav: 'checkout',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/checkout.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
    noIndex: true,
  });
}
