import { webGeo } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../tools/promo-price-compliance/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../tools/us-job-posting-compliance/schema.js';
import { PORTAL_ASSET_VERSION } from './assets.js';
import type { PortalShowcaseData, WorkbenchPresetView } from './presets.js';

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

type ActiveNav = 'home' | 'docs' | 'pricing' | 'checkout';

interface PackView {
  id: 'starter_85' | 'growth_460' | 'scale_2100';
  name: string;
  priceUsd: number;
  credits: number;
  unitPrice: string;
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
  <text x="22" y="19.5" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9.8" font-weight="700" letter-spacing="0.15">${escHtml(lineText)}</text>
</svg>`;
}

function buildSnippets(baseUrl: string): Record<string, { title: string; code: string }> {
  return {
    curl: {
      title: 'cURL · 8 Live REST Endpoints (1 Shared API Key)',
      code: [
        `# #1 CN-US Landed Cost & Tariff (12 credits / $0.12)`,
        `curl -X POST ${baseUrl}/v1/cn-us-landed-cost \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" -H "Content-Type: application/json" \\`,
        `  -d '{"hts_code":"9503.00.0073","unit_fob_usd":2.4,"quantity":500,"etd_date":"2026-12-20"}'`,
        ``,
        `# #7 EU Omnibus / UK DMCC / US FTC Promo Price Check (12 credits / $0.12)`,
        `curl -X POST ${baseUrl}/v1/promo-price-compliance \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" -H "Content-Type: application/json" \\`,
        `  -d '{"jurisdiction":"EU_DE","channel_id":"de_webshop","promo_start_date":"2026-12-20","promo_price":72,"claimed_reference_price":100,"claimed_discount_pct":28,"price_history":[{"date":"2026-12-02","price":80,"channel_id":"de_webshop"}]}'`,
      ].join('\n'),
    },
    mcp: {
      title: 'Remote MCP · All 8 Tools via Streamable HTTP (/mcp)',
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
        `const diff = await fetch('${baseUrl}/v1/app-sdk-privacy-diff', {`,
        `  method: 'POST',`,
        `  headers,`,
        `  body: JSON.stringify({`,
        `    platform: 'cross_platform',`,
        `    new_sdks: [{ name: 'AppsFlyerFramework', version: '6.14.2' }],`,
        `    ios_privacy_manifest: { declared_tracking: false },`,
        `  }),`,
        `}).then((r) => r.json());`,
        `console.log(diff.verdict, diff.findings.length);`,
      ].join('\n'),
    },
    monid: {
      title: 'Monid Connector · 8-Tool Discovery & Settlement',
      code: [
        `# 1. Inspect 8-endpoint provider manifest (free)`,
        `curl -s ${baseUrl}/monid-connector.json`,
        ``,
        `# 2. Live Tools (billing_policy: charge_on_200_only):`,
        `# - calculate_cn_us_landed_cost      ($0.12 / 1 cr)`,
        `# - check_packaging_fee_cliff        ($0.12 / 1 cr)`,
        `# - check_us_product_compliance      ($0.12 / 1 cr)`,
        `# - audit_china_supplier             ($0.24 / 2 cr)`,
        `# - verify_product_cert_and_lab      ($0.24 / 2 cr)`,
        `# - check_us_job_posting_compliance  ($0.12 / 1 cr)`,
        `# - check_promo_price_compliance     ($0.12 / 1 cr)`,
        `# - check_app_sdk_privacy_diff       ($0.12 / 1 cr)`,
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
      <p class="footer-note">UnitCostLab Meta-API Studio · Domain-agnostic brand for deterministic agent APIs · 8 Live APIs (v1.3) · USITC ${escHtml(htsMeta.releaseName)} &amp; ${escHtml(runtime.sanctionsStore.totalEntries.toLocaleString('en-US'))} DHS/OFAC rows · Informational output only; verify regulated filings with counsel.</p>
      <nav class="footer-nav" aria-label="Footer discovery links">
        <a href="/">Studio</a>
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

export function renderHomePage(runtime: AppRuntime, showcase: PortalShowcaseData): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const packs = resolvePacks(runtime);
  const firstLanded = showcase.presets[0];
  const workbenchPresets = showcase.workbenchPresets;
  const firstWb = workbenchPresets[0];
  if (!firstLanded || !firstWb) {
    throw new Error('renderHomePage requires at least one computed workbench preset');
  }

  const out = firstLanded.output;
  const sum = out.landed_cost_summary;
  const duty = out.duty_stack;
  const cbp = out.customs_clearance;
  const snippets = buildSnippets(base);
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';

  const pkgSample = showcase.matrix.packaging;
  const compSample = showcase.matrix.compliance;
  const supSample = showcase.matrix.supplier;
  const certSample = showcase.matrix.certVerify;
  const jobSample = showcase.matrix.jobPosting;
  const promoSample = showcase.matrix.promoPrice;
  const appSdkSample = showcase.matrix.appSdkPrivacy;

  const jobDriftCount = jobSample.output.channel_diffs.reduce((acc, c) => acc + c.drifts.length, 0);
  const appAppleGaps = appSdkSample.output.store_declaration_deltas.apple_app_privacy_to_verify.filter(
    (d) => !d.already_declared,
  ).length;
  const appPlayGaps = appSdkSample.output.store_declaration_deltas.google_play_data_safety_to_verify.filter(
    (d) => !d.already_declared,
  ).length;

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
        'Domain-agnostic Meta-API studio for AI agents and automated backends on one prepaid credit ledger and Remote MCP gateway (/mcp). Eight live v1.3 APIs cover cross-border landed cost, parcel packaging cliffs, US product compliance & copy linting, China supplier sanctions, cert/lab forensics, US job-posting pay transparency, EU/UK/US promo pricing law, and mobile SDK privacy diffs.',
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
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} credits · $${escHtml(pk.unitPrice)}/credit</p>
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

  const firstCrLabel = firstWb.credits === 1 ? '1 credit' : `${firstWb.credits} credits`;

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · 8 LIVE APIS · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">UnitCostLab Meta-API Studio</h1>
            <p class="stage-lead">Domain-agnostic Meta-API studio for AI agents and automated backends — one prepaid credit ledger, one Remote MCP gateway (<code class="inline-code">/mcp</code>), and <code class="inline-code">HTTP 400/429/503 = $0.00</code>. Eight live v1.3 production APIs span cross-border trade, parcel logistics, US product &amp; supplier compliance, lab forensics, US pay transparency, EU/UK/US promo pricing law, and mobile SDK privacy audits.</p>
          </div>

          <div class="inspector-section">
            <div class="section-bar">
              <h2>Unified Multi-API Live Workbench</h2>
              <span id="inspector-endpoint" class="mono-meta">POST ${escHtml(firstWb.endpointPath)} · ${escHtml(firstCrLabel)} ($${escHtml(firstWb.priceUsd.toFixed(2))})</span>
            </div>

            <div class="preset-row" role="group" aria-label="10 server-computed samples across all 8 endpoints">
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

            <details class="try-panel">
              <summary>
                <span>Live Endpoint Test — Call Any of the 8 /v1/* Endpoints with Your ama_live Key</span>
                <span class="mono-meta">HTTP 400/401 = $0.00</span>
              </summary>
              <div class="try-body">
                <form id="live-try-form">
                  <div class="form-grid">
                    <div class="field">
                      <label for="live-endpoint">Endpoint</label>
                      <select id="live-endpoint" name="endpoint">
                        <option value="/v1/cn-us-landed-cost" selected>#1 POST /v1/cn-us-landed-cost (1 cr)</option>
                        <option value="/v1/packaging-fee-cliff">#2 POST /v1/packaging-fee-cliff (1 cr)</option>
                        <option value="/v1/us-compliance-guard">#3 POST /v1/us-compliance-guard (1 cr)</option>
                        <option value="/v1/china-supplier-audit">#4 POST /v1/china-supplier-audit (2 cr)</option>
                        <option value="/v1/cert-lab-verify">#5 POST /v1/cert-lab-verify (2 cr)</option>
                        <option value="/v1/us-job-posting-compliance">#6 POST /v1/us-job-posting-compliance (1 cr)</option>
                        <option value="/v1/promo-price-compliance">#7 POST /v1/promo-price-compliance (1 cr)</option>
                        <option value="/v1/app-sdk-privacy-diff">#8 POST /v1/app-sdk-privacy-diff (1 cr)</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="live-api-key">Bearer API Key (required in production — ama_live_...)</label>
                      <input id="live-api-key" name="api_key" type="password" autocomplete="off" placeholder="ama_live_...">
                    </div>
                    <div class="field is-wide">
                      <label for="live-payload">JSON Request Payload</label>
                      <textarea id="live-payload" name="payload" rows="6" spellcheck="false">${escHtml(JSON.stringify(firstWb.requestPayload, null, 2))}</textarea>
                    </div>
                  </div>
                  <div class="try-actions">
                    <button type="submit" class="btn-secondary btn-inline">Run Live Request</button>
                    <span id="live-try-status" class="try-status">Ready · Same-origin POST /v1/cn-us-landed-cost</span>
                  </div>
                </form>
                <div id="live-try-output-wrap" class="try-output dark-slot is-hidden">
                  <div class="dark-slot-bar">
                    <span class="slot-accent">LIVE RESPONSE</span>
                    <span>Bounded &lt;= 16 KB</span>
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
            <p>1 cr ($0.12) for #1–#3, #6–#8 · 2 cr ($0.24) for #4–#5 · Instant <code class="inline-code">ama_live_</code> key</p>
          </div>
          <div class="pack-list">
            ${railPacksHtml}
          </div>
          <p class="rail-footnote">One credit balance covers all 8 live REST endpoints, future cross-industry APIs, and <code class="inline-code">/mcp</code>. <code class="inline-code">GET /v1/account/balance</code> is always free.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-mcp-heading">
          <div class="rail-card-head">
            <h2 id="rail-mcp-heading">Remote MCP Server</h2>
            <p>8 live cross-industry tools on Streamable HTTP</p>
          </div>
          <div class="mcp-url-box">
            <code id="mcp-endpoint-url">${escHtml(base)}/mcp</code>
            <button id="copy-mcp-url" type="button" class="btn-copy-dark" data-copy-btn data-copy="${escAttr(`${base}/mcp`)}" aria-label="Copy Remote MCP endpoint URL">Copy</button>
          </div>
          <p class="inspector-summary">Exposes all 8 production tools across trade, packaging, product compliance, suppliers, lab forensics, US pay law, promo pricing &amp; mobile SDK privacy. <code class="inline-code">tools/list</code> is always free.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-contract-heading">
          <div class="rail-card-head">
            <h2 id="rail-contract-heading">Zero-Charge Contract</h2>
            <p>Zod validation runs before auth or payment gates</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>#1–#3, #6–#8 (HTTP 200)</span>
              <span class="contract-ok">12 credits ($0.12)</span>
            </div>
            <div class="contract-row">
              <span>#4–#5 Audit / Verify (200)</span>
              <span class="contract-ok">24 credits ($0.24)</span>
            </div>
            <div class="contract-row">
              <span>HTTP 400 / 429 / 503</span>
              <span class="contract-zero">$0.00 (zero debit)</span>
            </div>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1 Spec<span>8 APIs</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Connector<span>8 Tools</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
            <li><a class="rail-link" href="/healthz">Live Health &amp; Datasets<span>JSON</span></a></li>
            <li><a class="rail-link" href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">Human Calculator<span>unitcostlab.com</span></a></li>
          </ul>
        </section>
      </aside>
    </div>

    <section class="ledger-stage registry-band" aria-labelledby="registry-heading">
      <div class="ledger-inner">
        <div class="section-bar">
          <h2 id="registry-heading">Active API Catalog — 8 Live Production Endpoints (v1.3)</h2>
          <span class="mono-meta">Per-Endpoint Domain &amp; Audience · Shared Credit Ledger · 4 Channels</span>
        </div>

        <p class="geo-summary">UnitCostLab Meta-API Studio operates eight deterministic REST and Remote MCP (<code class="inline-code">/mcp</code>) endpoints on a single domain-agnostic prepaid ledger across two capability tracks: five trade, logistics, compliance, sanctions, and lab forensics APIs plus three cross-industry APIs covering US job-posting pay transparency, EU/UK/US promotional pricing law, and mobile app SDK privacy diffs. Authoritative versioned datasets include USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows), ${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} U.S. DHS UFLPA and OFAC SDN records, live openFDA lookups, 2026 FBA/UPS/FedEx fee cliffs, July 2026 CPSC eFiling rules, EU Omnibus Art. 6a / CJEU Aldi Süd C-330/23 / UK DMCC / US FTC statutes, and Apple PrivacyInfo.xcprivacy / Google Play Data Safety catalogs. Every endpoint runs Zod validation before auth or payment, charges strictly post-<code class="inline-code">HTTP 200</code> (1 credit = $0.01; 12 credits = $0.12; 24 credits = $0.24), and guarantees <code class="inline-code">$0.00</code> on <code class="inline-code">HTTP 400/401/402/413/429/503</code>.</p>

        <h3 class="catalog-group-heading is-first">Cross-Border Trade, Logistics &amp; Supply Chain (5 Live APIs)</h3>
        <div class="registry-matrix-grid">
          <article class="endpoint-card endpoint-lead">
            <div class="endpoint-top">
              <h4>#1 CN–US Landed Cost, Tariff &amp; AD/CVD Radar</h4>
              <span class="status-live">■ LIVE · v1.2 · 12 credits ($${escHtml(config.endpointPriceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/cn-us-landed-cost · MCP: calculate_cn_us_landed_cost</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>Cross-Border Trade &amp; Customs</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>Sourcing agents, ERP pricing engines &amp; US importers</dd></div>
            </dl>
            <p class="endpoint-desc">Calculates 10-digit USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> landed cost, stacked MFN + Section 301/232 + <code class="inline-code">9903.05.31</code> duties (IEEPA terminated), CBP FY2027 MPF/HMF, R03/R04 transit rules, and US ITA AD/CVD + UFLPA radar in &lt;150ms.</p>
            <div class="endpoint-proof">Live proof: 500× $2.40 FOB plush → $${escHtml(sum.landed_cost_per_unit_usd.toFixed(2))}/unit · ${escHtml(duty.effective_total_duty_pct.toFixed(1))}% duty · MPF $${escHtml(cbp.mpf_usd.toFixed(2))} (all 3 golden cases live in workbench)</div>
            <div class="endpoint-links">
              <a href="/docs#tool-landed-cost">Schema &amp; R03/R04</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div class="endpoint-top">
              <h4>#2 Packaging Fee-Cliff Optimizer</h4>
              <span class="status-live">■ LIVE · v1.0 · 12 credits ($${escHtml(PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/packaging-fee-cliff · MCP: check_packaging_fee_cliff</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>Parcel Logistics &amp; Fulfillment</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>Amazon FBA sellers, 3PL optimizers &amp; packaging engineers</dd></div>
            </dl>
            <p class="endpoint-desc">Detects 2026 FBA size-tier jumps and UPS/FedEx Ground AHS ($29.50–$41) &amp; LPS ($205–$295) dimensional cliffs in &lt;50ms, reverse-solving exact millimeter trims with bulge tolerance.</p>
            <div class="endpoint-proof">Live proof: 44.5×34×20.8 cm → trim [${escHtml(pkgSample.output.best_action.trim_mm_by_axis?.join(', ') ?? '0')}] mm saves $${escHtml(pkgSample.output.best_action.savings_per_unit_usd.toFixed(2))}/unit ($${escHtml(pkgSample.output.best_action.annual_savings_usd.toLocaleString('en-US'))}/yr)</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#2)</span><span>${escHtml(String(pkgSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/packaging-fee-cliff</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(pkgSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-packaging-cliff">Schema &amp; Rules</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div class="endpoint-top">
              <h4>#3 US Compliance, CPSC eFiling &amp; Copy Linter</h4>
              <span class="status-live">■ LIVE · v1.1 · 12 credits ($${escHtml(COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/us-compliance-guard · MCP: check_us_product_compliance</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>Product Safety &amp; Marketplace Compliance</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>Catalog QA pipelines, compliance teams &amp; listing agents</dd></div>
            </dl>
            <p class="endpoint-desc">Audits July 8, 2026 CPSC eFiling, CPC/GCC/Reese’s Law/FCC/UN38.3 docs, EPA FIFRA / FDA / FTC / CA Prop 65 (2025–2028) listing claims, GTIN check digits, and CPSC recalls.</p>
            <div class="endpoint-proof">Live proof: 14+ TCG box + copy lint → eFiling ${escHtml(compSample.output.cpsc_efiling.status)} · ${escHtml(String(compSample.output.listing_copy_audit.violation_count))} copy violations · Prop 65 ${escHtml(compSample.output.listing_copy_audit.prop65_exposure.risk_level)}</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#3)</span><span>${escHtml(String(compSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/us-compliance-guard</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(compSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-compliance-guard">Schema &amp; eFiling</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div class="endpoint-top">
              <h4>#4 China Supplier Sanctions &amp; R13 Audit</h4>
              <span class="status-live">■ LIVE · v1.0 · 24 credits ($${escHtml(config.supplierAudit.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/china-supplier-audit · MCP: audit_china_supplier</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>Supply-Chain Due Diligence</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>Procurement agents, risk officers &amp; B2B sourcing platforms</dd></div>
            </dl>
            <p class="endpoint-desc">Screens ${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} official U.S. DHS UFLPA &amp; OFAC SDN rows in &lt;5ms, validates GB 32100 USCC checksums, scores 14 China industrial belts, and applies R13 proxy-export rules.</p>
            <div class="endpoint-proof">Live proof: Dongguan Molding Factory → ${escHtml(supSample.output.sanctions_screening.status)} · USCC ${supSample.output.uscc_verification.checksum_valid ? 'VALID' : 'CHECK'} · ${escHtml(supSample.output.entity_profile.classification)}</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#4)</span><span>${escHtml(String(supSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/china-supplier-audit</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(supSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-supplier-audit">Schema &amp; R13</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div class="endpoint-top">
              <h4>#5 Certificate &amp; Testing Lab Fraud Verification</h4>
              <span class="status-live">■ LIVE · v1.0 · 24 credits ($${escHtml(config.certVerify.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/cert-lab-verify · MCP: verify_product_cert_and_lab</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>Quality Assurance &amp; Lab Forensics</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>Marketplace gatekeepers, hardware importers &amp; QA auditors</dd></div>
            </dl>
            <p class="endpoint-desc">Queries live U.S. <code class="inline-code">api.fda.gov</code> (510(k) &amp; registration) and catches UL cell-vs-end-product scope fraud, FCC SDoC &amp; 25-27 China lab rules, CNAS traps, and OEM mismatches.</p>
            <div class="endpoint-proof">Live proof: Power Bank + UL 1642 + FCC SDoC → ${escHtml(certSample.output.verdict)} · UL ${escHtml(certSample.output.ul_verification.status)} · ${escHtml(String(certSample.output.red_flags.length))} red flags</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#5)</span><span>${escHtml(String(certSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/cert-lab-verify</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(certSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-cert-lab-verify">Schema &amp; Forensics</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>
        </div>

        <h3 class="catalog-group-heading">Cross-Industry Compliance: HR, Retail Pricing &amp; Mobile Privacy (3 Live APIs)</h3>
        <div class="registry-matrix-grid">
          <article class="endpoint-card endpoint-lead">
            <div class="endpoint-top">
              <h4>#6 US Multi-State Job Posting &amp; Pay Transparency Checker</h4>
              <span class="status-live">■ LIVE · v1.0 · 12 credits ($${escHtml(US_JOB_POSTING_SEO_METADATA.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/us-job-posting-compliance · MCP: check_us_job_posting_compliance</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>HR &amp; Recruiting Compliance</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>ATS workflows, HR ops teams &amp; multi-state job-board syndication agents</dd></div>
            </dl>
            <p class="endpoint-desc">Audits US state/local pay transparency mandates (CA, CO, NY, NYC, WA, DE 2027, etc.) &amp; detects ATS-to-job-board pay/benefits drift without falsely claiming illegality.</p>
            <div class="endpoint-proof">Live proof: Remote Sr. Backend (CA/CO/NY/WA/DE) → ${escHtml(jobSample.output.verdict)} · ${escHtml(String(jobDriftCount))} board drifts (Greenhouse pay drop + LinkedIn OTE mix) · DE eff. 2027-09-26</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#6)</span><span>${escHtml(String(jobSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/us-job-posting-compliance</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(jobSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-job-posting">Schema &amp; States</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div class="endpoint-top">
              <h4>#7 EU Omnibus / UK DMCC / US FTC Promo Price Checker</h4>
              <span class="status-live">■ LIVE · v1.0 · 12 credits ($${escHtml(PROMO_PRICE_SEO_METADATA.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/promo-price-compliance · MCP: check_promo_price_compliance</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>E-Commerce Pricing &amp; Consumer Law</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>DTC storefronts, Shopify/ERP campaign schedulers &amp; EU/UK/US merchandising agents</dd></div>
            </dl>
            <p class="endpoint-desc">Computes per-channel 30-day statutory lowest prior price &amp; max legal discount % under EU Omnibus Art. 6a (Aldi Süd C-330/23), UK DMCC &amp; US FTC/CA § 17501.</p>
            <div class="endpoint-proof">Live proof: DE webshop EUR 72 vs claimed EUR 100 (28%) → ${escHtml(promoSample.output.verdict)} · 30d low EUR ${escHtml(String(promoSample.output.price_math.statutory_prior_lowest_price ?? ''))} · max legal ${escHtml(String(promoSample.output.price_math.max_legal_discount_pct ?? 0))}%</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#7)</span><span>${escHtml(String(promoSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/promo-price-compliance</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(promoSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-promo-price">Schema &amp; Regimes</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div class="endpoint-top">
              <h4>#8 Mobile App SDK Privacy Manifest &amp; Store Diff</h4>
              <span class="status-live">■ LIVE · v1.0 · 12 credits ($${escHtml(APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd.toFixed(2))})</span>
            </div>
            <div class="endpoint-path">POST /v1/app-sdk-privacy-diff · MCP: check_app_sdk_privacy_diff</div>
            <dl class="spec-kv">
              <div class="spec-kv-row"><dt>Domain</dt><dd>Mobile Release &amp; App Store Privacy Compliance</dd></div>
              <div class="spec-kv-row"><dt>Built for</dt><dd>iOS/Android/Flutter/React Native CI pipelines &amp; release managers</dd></div>
            </dl>
            <p class="endpoint-desc">Diffs Podfile.lock / Gradle / pubspec.lock / package.json to flag Apple PrivacyInfo.xcprivacy, Required Reason APIs, ATT triggers &amp; Apple vs. Google Play declaration gaps.</p>
            <div class="endpoint-proof">Live proof: Podfile.lock (+AppsFlyer, +Firebase) → ${escHtml(appSdkSample.output.verdict)} · ${escHtml(String(appSdkSample.output.apple_manifest_audit.missing_required_reason_apis.length))} missing APIs · ${escHtml(String(appAppleGaps))} iOS / ${escHtml(String(appPlayGaps))} Play gaps</div>
            <details class="sample-details">
              <summary><span>Inspect Live Sample JSON (#8)</span><span>${escHtml(String(appSdkSample.responseBytes))} B</span></summary>
              <div class="sample-details-body">
                <div class="dark-slot">
                  <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/app-sdk-privacy-diff</span></div>
                  <pre class="is-compact">${escHtml(JSON.stringify(appSdkSample.output, null, 2))}</pre>
                </div>
              </div>
            </details>
            <div class="endpoint-links">
              <a href="/docs#tool-app-sdk-privacy">Schema &amp; Lockfiles</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>
        </div>

        <aside class="scope-strip" aria-label="UnitCostLab studio scope and expansion policy">
          <div class="scope-strip-inner">
            <span class="scope-strip-title">STUDIO SCOPE &amp; EXPANSION POLICY</span>
            <p class="scope-strip-body">UnitCostLab is a unified, domain-agnostic Meta-API brand. Future deterministic APIs across any industry are evaluated independently on real automation demand and ship on the same <code class="inline-code">ama_live_</code> credit ledger, Remote MCP (<code class="inline-code">/mcp</code>) gateway, and <code class="inline-code">400/429/503 = $0.00</code> zero-charge contract.</p>
          </div>
        </aside>

        <div class="channel-strip">
          <div class="channel-chip">
            <strong>Stripe Credits</strong>
            <span class="is-live-txt">■ Live ($0.0079–$0.0098/cr)</span>
          </div>
          <div class="channel-chip">
            <strong>Remote MCP</strong>
            <span class="is-live-txt">■ Live (8 tools on /mcp)</span>
          </div>
          <div class="channel-chip">
            <strong>Apify PPE &amp; Monid</strong>
            <span class="is-live-txt">■ Live ($0.12 / $0.24)</span>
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
    liveDefaults: {
      '/v1/cn-us-landed-cost': { credits: 1, payload: firstLanded.requestPayload },
      '/v1/packaging-fee-cliff': { credits: 1, payload: pkgSample.request },
      '/v1/us-compliance-guard': { credits: 1, payload: compSample.request },
      '/v1/china-supplier-audit': { credits: 2, payload: supSample.request },
      '/v1/cert-lab-verify': { credits: 2, payload: certSample.request },
      '/v1/us-job-posting-compliance': { credits: 1, payload: jobSample.request },
      '/v1/promo-price-compliance': { credits: 1, payload: promoSample.request },
      '/v1/app-sdk-privacy-diff': { credits: 1, payload: appSdkSample.request },
    },
  });

  const extraScripts = `<script id="portal-presets-data" type="application/json">${embeddedData}</script>
  <script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`;

  return renderShell({
    runtime,
    title: 'UnitCostLab Meta-API Studio — 8 Live APIs & Remote MCP',
    description:
      'UnitCostLab is a domain-agnostic Meta-API studio for AI agents: 8 live deterministic REST & Remote MCP APIs on one credit ledger with 400/503=$0.',
    canonicalPath: '/',
    activeNav: 'home',
    jsonLdScript,
    mainHtml,
    extraScripts,
  });
}

export function renderDocsPage(runtime: AppRuntime): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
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

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · 8-API REF · v1.3`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Reference (v1.3)</h1>
            <p class="stage-lead">Production specification for UnitCostLab Meta-API Studio: all eight live cross-industry REST endpoints, Streamable HTTP <code class="inline-code">/mcp</code>, and <code class="inline-code">GET /v1/account/balance</code>.</p>
          </div>

          <p class="geo-summary">Every UnitCostLab Meta-API Studio endpoint executes the same deterministic four-stage pipeline across REST and stateless Streamable HTTP Remote MCP (<code class="inline-code">/mcp</code>). First, strict Zod schema validation runs before authentication or payment gates so malformed requests always return <code class="inline-code">HTTP 400</code> at $0.00. Second, eligible callers authenticate via prepaid Stripe Bearer keys (<code class="inline-code">ama_live_...</code>), Apify Standby PPE, Monid Broker, or optional x402 Base USDC. Third, computation runs against versioned rule snapshots and public datasets: USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows), DHS/OFAC <code class="inline-code">${escHtml(sanctionsStore.version)}</code> (${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} records), live openFDA, US multi-state pay transparency statutes, EU Omnibus / UK DMCC / US FTC pricing rules, and Apple/Google SDK privacy catalogs. Fourth, atomic credit debiting occurs only after verified <code class="inline-code">HTTP 200</code> output (12 credits for #1–#3 and #6–#8; 24 credits for #4–#5; 1 credit = $0.01 list).</p>

          <section id="tool-landed-cost" class="doc-block" aria-labelledby="h-t1">
            <h2 id="h-t1">1. POST /v1/cn-us-landed-cost (12 credits · $0.12)</h2>
            <p class="doc-domain-meta">Domain: Cross-Border Trade &amp; Customs · Built for: Sourcing agents, ERP pricing engines &amp; US importers</p>
            <p>MCP: <code class="inline-code">calculate_cn_us_landed_cost</code>. Mode A 10-digit HTS lookup (&lt;150ms) or Mode B FTS5 + LLM classification with R03 disambiguation, R04 transit window alerts, CBP FY2027 MPF/HMF, and US ITA AD/CVD + UFLPA radar.</p>
            <details class="sample-details" open>
              <summary><span>Parameters &amp; Constraints (#1)</span><span>6 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">hts_code / product_description</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">6/8/10-digit HTS (Mode A) or 5–400 char description (Mode B)</td></tr>
                      <tr><td data-label="Field">unit_fob_usd / quantity</td><td class="is-half-mobile" data-label="Type">num / int</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">Positive unit FOB USD and integer quantity (1–10M)</td></tr>
                      <tr><td data-label="Field">origin_country / shipping_mode</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">CN | HK → US; express_air | air_freight | ocean_lcl | ocean_fcl</td></tr>
                      <tr><td data-label="Field">unit_weight_kg / carton_cm</td><td class="is-half-mobile" data-label="Type">num / obj</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Exact rate-card DIM vs actual weight comparison</td></tr>
                      <tr><td data-label="Field">etd_date / entry_date</td><td class="is-half-mobile" data-label="Type">YYYY-MM-DD</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">R04 19 CFR 141.68 transit tariff cutover alerts</td></tr>
                      <tr><td data-label="Field">transshipment_country / supplier_name</td><td class="is-half-mobile" data-label="Type">ISO2 / str</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Unlocks ITA AD/CVD anti-circumvention &amp; live DHS/OFAC screen</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-packaging-cliff" class="doc-block" aria-labelledby="h-t2">
            <h2 id="h-t2">2. POST /v1/packaging-fee-cliff (12 credits · $0.12)</h2>
            <p class="doc-domain-meta">Domain: Parcel Logistics &amp; Fulfillment · Built for: Amazon FBA sellers, 3PL optimizers &amp; packaging engineers</p>
            <p>MCP: <code class="inline-code">check_packaging_fee_cliff</code>. Evaluates 2026 FBA size tiers and UPS/FedEx Ground AHS/LPS penalties, reverse-solving millimeter carton trims with bulge tolerance and weight-lock guards.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Constraints (#2)</span><span>4 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">length_cm, width_cm, height_cm</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">Or pass imperial length_in, width_in, height_in</td></tr>
                      <tr><td data-label="Field">unit_weight_kg / unit_weight_lb</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">Actual packaged unit weight; locks out unattainable lighter tiers</td></tr>
                      <tr><td data-label="Field">channels / zone / unit_price_usd</td><td class="is-half-mobile" data-label="Type">array/enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">amazon_fba_us, ups_ground, fedex_ground; zone 2 | 3_4 | 5_6 | 7_8</td></tr>
                      <tr><td data-label="Field">tolerance_mm / min_inner_mm</td><td class="is-half-mobile" data-label="Type">num / obj</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Default 2mm bulge margin; optional {length, width, height} floor</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-compliance-guard" class="doc-block" aria-labelledby="h-t3">
            <h2 id="h-t3">3. POST /v1/us-compliance-guard (12 credits · $0.12)</h2>
            <p class="doc-domain-meta">Domain: Product Safety &amp; Marketplace Compliance · Built for: Catalog QA pipelines, compliance teams &amp; listing agents</p>
            <p>MCP: <code class="inline-code">check_us_product_compliance</code>. Checks July 8, 2026 CPSC eFiling, CPC/GCC/Reese’s Law/FCC/UN38.3/MoCRA docs, EPA/FDA/FTC/CA Prop 65 listing copy linter, GTIN leading zeros, and CPSC recalls.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Constraints (#3)</span><span>5 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">product_description</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">5–400 chars product title/spec</td></tr>
                      <tr><td data-label="Field">upc / brand / model</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">8–14 digit string preserving leading zeros + GS1 Mod-10 check</td></tr>
                      <tr><td data-label="Field">hts_code / material_flags</td><td class="is-half-mobile" data-label="Type">str / arr</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Optional HTS + up to 9 flags (magnets, button_battery, lithium_battery)</td></tr>
                      <tr><td data-label="Field">sales_channel / target_audience</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">amazon_us | shopify_us | tiktok_shop_us | general_import</td></tr>
                      <tr><td data-label="Field">listing_title / bullet_points / bom_materials</td><td class="is-half-mobile" data-label="Type">str / arr</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">v1.1 EPA FIFRA, FDA, FTC Made-in-USA &amp; CA Prop 65 2025–2028 linter</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-supplier-audit" class="doc-block" aria-labelledby="h-t4">
            <h2 id="h-t4">4. POST /v1/china-supplier-audit (24 credits · $0.24)</h2>
            <p class="doc-domain-meta">Domain: Supply-Chain Due Diligence · Built for: Procurement agents, risk officers &amp; B2B sourcing platforms</p>
            <p>MCP: <code class="inline-code">audit_china_supplier</code>. &lt;5ms screening against ${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} official U.S. DHS UFLPA &amp; OFAC SDN records, GB 32100 USCC validation, 14 China industrial belts, and the R13 proxy-export protocol.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Constraints (#4)</span><span>4 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">supplier_name / supplier_name_en</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Yes / No</td><td class="is-block-mobile" data-label="Notes">Chinese or English legal name; supply EN alias for optimal recall</td></tr>
                      <tr><td data-label="Field">uscc</td><td class="is-half-mobile" data-label="Type">string(18)</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">GB 32100-2015 18-char code verified with modulo-31 checksum</td></tr>
                      <tr><td data-label="Field">city_or_address / product_category</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Cross-checked against 14 China manufacturing belts</td></tr>
                      <tr><td data-label="Field">provided_bol_count</td><td class="is-half-mobile" data-label="Type">int | null</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">0 triggers R13 proxy-export guidance instead of false rejection</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-cert-lab-verify" class="doc-block" aria-labelledby="h-t5">
            <h2 id="h-t5">5. POST /v1/cert-lab-verify (24 credits · $0.24)</h2>
            <p class="doc-domain-meta">Domain: Quality Assurance &amp; Lab Forensics · Built for: Marketplace gatekeepers, hardware importers &amp; QA auditors</p>
            <p>MCP: <code class="inline-code">verify_product_cert_and_lab</code>. Real-time official U.S. <code class="inline-code">api.fda.gov</code> lookups plus deterministic detection for UL cell-vs-end-product fraud, FCC SDoC/25-27 China lab rules, CNAS traps, and OEM mismatches.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Constraints (#5)</span><span>4 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">product_type / product_scope</td><td class="is-half-mobile" data-label="Type">str / enum</td><td class="is-half-mobile" data-label="Req">Yes / No</td><td class="is-block-mobile" data-label="Notes">end_product | battery_cell_only | power_adapter_only | component_subassembly</td></tr>
                      <tr><td data-label="Field">fda_registration_number / fda_510k_number</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">7–12 digit FEI/Reg # or K/DEN/P/BK + 6 digits; live openFDA lookup</td></tr>
                      <tr><td data-label="Field">ul_standard / ul_file_number / fcc_id</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">UL scope/mark misuse, FCC ID format &amp; SDoC-vs-FCC-ID RF rules</td></tr>
                      <tr><td data-label="Field">lab_name / lab_country / certificate_holder_name</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">FCC Covered List / 25-27 lab scrutiny, CNAS check &amp; DHS/OFAC screen</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-job-posting" class="doc-block" aria-labelledby="h-t6">
            <h2 id="h-t6">6. POST /v1/us-job-posting-compliance (12 credits · $0.12)</h2>
            <p class="doc-domain-meta">Domain: HR &amp; Recruiting Compliance · Built for: ATS workflows, HR ops teams &amp; multi-state job-board syndication agents</p>
            <p>MCP: <code class="inline-code">check_us_job_posting_compliance</code>. Evaluates US state/local pay transparency laws (CA, CO, NY, NYC, WA, IL, MD, MA, MN, NJ, VT, DC, HI, upcoming DE 2027-09-26, CT/NV/RI stage triggers) and audits ATS-to-job-board pay/benefits drift without falsely claiming illegality when employer facts are unverified.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Return Contract (#6)</span><span>5 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">job_title / target_jurisdictions</td><td class="is-half-mobile" data-label="Type">str / arr</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">2–200 char title; 1–25 US codes (e.g. CA, CO, NY, NYC, WA, DE)</td></tr>
                      <tr><td data-label="Field">source_job</td><td class="is-half-mobile" data-label="Type">object</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">Canonical ATS pay_min/pay_max, pay_period, pay_basis, benefits &amp; deadline flags</td></tr>
                      <tr><td data-label="Field">published_variants</td><td class="is-half-mobile" data-label="Type">array</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Up to 20 syndicated boards (Greenhouse, LinkedIn, Indeed) diffed against source_job</td></tr>
                      <tr><td data-label="Field">is_remote / employer_headcount_total</td><td class="is-half-mobile" data-label="Type">bool / int</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Optional remote_eligible_states, employer_headcount_by_state &amp; reports_to_office_state</td></tr>
                      <tr><td data-label="Field">Returns</td><td class="is-half-mobile" data-label="Type">JSON</td><td class="is-half-mobile" data-label="Req">200</td><td class="is-block-mobile" data-label="Notes">verdict, jurisdiction_matrix, source_findings, channel_diffs, missing_facts, action_checklist</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-promo-price" class="doc-block" aria-labelledby="h-t7">
            <h2 id="h-t7">7. POST /v1/promo-price-compliance (12 credits · $0.12)</h2>
            <p class="doc-domain-meta">Domain: E-Commerce Pricing &amp; Consumer Law · Built for: DTC storefronts, Shopify/ERP campaign schedulers &amp; EU/UK/US merchandising agents</p>
            <p>MCP: <code class="inline-code">check_promo_price_compliance</code>. Computes per-channel 30-day statutory lowest prior price, exact maximum legal advertised discount %, CJEU Aldi Süd (C-330/23) compliance, member-state progressive-reduction rules, and ready-to-render display copy under EU Omnibus Art. 6a, UK DMCC Act 2024, and US FTC / CA § 17501.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Return Contract (#7)</span><span>5 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">jurisdiction / channel_id</td><td class="is-half-mobile" data-label="Type">enum / str</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">EU_GENERIC, EU_DE/FR/NL/IT/ES/PL/BE, UK, US_FEDERAL, US_CA, US_NY; isolates per channel</td></tr>
                      <tr><td data-label="Field">promo_start_date / promo_price</td><td class="is-half-mobile" data-label="Type">date / num</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">YYYY-MM-DD launch date and positive promotional sale price</td></tr>
                      <tr><td data-label="Field">claimed_reference_price / claimed_discount_pct</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Optional strikethrough reference price &amp; advertised % off to test for overstatement</td></tr>
                      <tr><td data-label="Field">price_history</td><td class="is-half-mobile" data-label="Type">array</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Up to 200 {date, price, channel_id?, is_promo?} points; other channels auto-isolated</td></tr>
                      <tr><td data-label="Field">Returns</td><td class="is-half-mobile" data-label="Type">JSON</td><td class="is-half-mobile" data-label="Req">200</td><td class="is-block-mobile" data-label="Notes">verdict, regime_summary, channel_audit, price_math, compliant_display_payload, findings</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="tool-app-sdk-privacy" class="doc-block" aria-labelledby="h-t8">
            <h2 id="h-t8">8. POST /v1/app-sdk-privacy-diff (12 credits · $0.12)</h2>
            <p class="doc-domain-meta">Domain: Mobile Release &amp; App Store Privacy Compliance · Built for: iOS/Android/Flutter/React Native CI pipelines &amp; release managers</p>
            <p>MCP: <code class="inline-code">check_app_sdk_privacy_diff</code>. Parses <code class="inline-code">Podfile.lock</code>, <code class="inline-code">Package.resolved</code>, Gradle, <code class="inline-code">pubspec.lock</code>, <code class="inline-code">package.json</code>, or SDK arrays to flag mandatory Apple <code class="inline-code">PrivacyInfo.xcprivacy</code> SDKs, ITMS-91053 missing Required Reason APIs, ATT tracking conflicts, and Apple App Privacy vs. Google Play Data Safety declaration deltas.</p>
            <details class="sample-details">
              <summary><span>Parameters &amp; Return Contract (#8)</span><span>5 fields</span></summary>
              <div class="sample-details-body">
                <div class="table-wrap">
                  <table class="ledger-table">
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                    </thead>
                    <tbody>
                      <tr><td data-label="Field">new_lockfile_text / new_sdks</td><td class="is-half-mobile" data-label="Type">str / arr</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">Provide lockfile text (&lt;=16KB) or structured {name, version} array; optional old_* baseline</td></tr>
                      <tr><td data-label="Field">platform / lockfile_format</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">ios | android | cross_platform; auto | podfile_lock | package_resolved | gradle | pubspec_lock | package_json</td></tr>
                      <tr><td data-label="Field">ios_privacy_manifest</td><td class="is-half-mobile" data-label="Type">object</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">declared_required_reason_apis, declared_tracking, declared_collected_data_types</td></tr>
                      <tr><td data-label="Field">current_apple_app_privacy / current_google_play_data_safety</td><td class="is-half-mobile" data-label="Type">string[]</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Currently declared store labels to compute exact undeclared store deltas</td></tr>
                      <tr><td data-label="Field">Returns</td><td class="is-half-mobile" data-label="Type">JSON</td><td class="is-half-mobile" data-label="Req">200</td><td class="is-block-mobile" data-label="Notes">verdict, dependency_diff, apple_manifest_audit, store_declaration_deltas, findings</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </section>

          <section id="error-contract" class="doc-block" aria-labelledby="h-errors">
            <h2 id="h-errors">9. Zero-Charge Contract &amp; Remote MCP</h2>
            <p>Connect any MCP client to <code class="inline-code">${escHtml(base)}/mcp</code> with <code class="inline-code">Authorization: Bearer ama_live_...</code>. <code class="inline-code">initialize</code>, <code class="inline-code">tools/list</code>, and <code class="inline-code">GET /v1/account/balance</code> are always $0.00.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Status</th><th>Error Codes</th><th>Charge</th><th>Behavior</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Status">200 OK</td><td class="is-block-mobile" data-label="Error Codes">—</td><td data-label="Charge" class="num-col">12 or 24 credits</td><td class="is-block-mobile" data-label="Behavior">Atomic post-200 debit (#1–#3, #6–#8 = 12cr; #4–#5 = 24cr)</td></tr>
                  <tr><td data-label="Status">400 / 401 / 402</td><td class="is-block-mobile" data-label="Error Codes">VALIDATION_ERROR, HTS_NOT_FOUND, AUTH_REQUIRED, INSUFFICIENT_CREDITS</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Rejected before or without credit debit</td></tr>
                  <tr><td data-label="Status">413 / 429 / 503</td><td class="is-block-mobile" data-label="Error Codes">PAYLOAD_TOO_LARGE, RATE_LIMIT_EXCEEDED, BUDGET_GUARD_TRIPPED</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Zero charge; includes Retry-After on 429</td></tr>
                </tbody>
              </table>
            </div>
            <details class="sample-details">
              <summary><span>Inspect /mcp JSON-RPC &amp; Free Balance Examples</span><span>8 Live Tools</span></summary>
              <div class="sample-details-body">
                <div class="payload-grid">
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">POST /mcp · JSON-RPC 2.0</span><span>8 Live Tools</span></div>
                    <pre class="is-compact">${escHtml(mcpCallJson)}</pre>
                  </div>
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">GET /v1/account/balance</span><span>Always $0.00</span></div>
                    <pre class="is-compact">${escHtml(`curl -s ${base}/v1/account/balance \\\n  -H "Authorization: Bearer ama_live_YOUR_KEY"\n\n# Response:\n{\n  "key_prefix": "ama_live_...",\n  "credits_remaining": 84,\n  "total_purchased": 85,\n  "total_consumed": 1\n}`)}</pre>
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
            <li><a class="rail-link" href="#tool-landed-cost">1. Landed Cost (v1.2)<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-packaging-cliff">2. Packaging Cliff<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-compliance-guard">3. US Compliance (v1.1)<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-supplier-audit">4. China Supplier Audit<span>2 cr</span></a></li>
            <li><a class="rail-link" href="#tool-cert-lab-verify">5. Cert &amp; Lab Verify<span>2 cr</span></a></li>
            <li><a class="rail-link" href="#tool-job-posting">6. US Pay Transparency<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-promo-price">7. Promo Price Law<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-app-sdk-privacy">8. App SDK Privacy<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#error-contract">9. Zero-Charge &amp; MCP<span>/mcp</span></a></li>
          </ul>
        </section>

        <section class="rail-card" aria-labelledby="docs-buy-heading">
          <div class="rail-card-head">
            <h2 id="docs-buy-heading">Get an API Key</h2>
            <p>One key works across all 8 APIs &amp; /mcp</p>
          </div>
          <div class="pack-row is-primary-pack">
            <div class="pack-top">
              <span class="pack-name">${escHtml(starter.name)}</span>
              <span class="price-val">$${escHtml(String(starter.priceUsd))}</span>
            </div>
            <p class="pack-meta">${escHtml(String(starter.credits))} credits · $${escHtml(starter.unitPrice)} / credit</p>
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
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>8 APIs</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Connector<span>8 Tools</span></a></li>
            <li><a class="rail-link" href="/.well-known/webmcp.json">WebMCP Manifest<span>10 Tools</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'API Reference (v1.3) — UnitCostLab Meta-API Studio',
    description:
      'REST and Remote MCP reference for UnitCostLab Meta-API Studio: schemas, datasets, zero-charge status codes, and examples across all 8 live APIs.',
    canonicalPath: '/docs',
    activeNav: 'docs',
    jsonLdScript,
    mainHtml,
  });
}

const PRICING_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'Am I ever charged for HTTP 400 validation errors, 429 rate limits, or 503 faults?',
    answer:
      'No. Input validation runs before auth and payment gates on all eight UnitCostLab endpoints, and credit debiting is strictly post-200. Every 400, 401, 402, 413, 429, and 503 response costs $0.00.',
  },
  {
    question: 'How many credits does each of the eight live endpoints consume?',
    answer:
      'Endpoints #1 (Landed Cost), #2 (Packaging Cliff), #3 (US Compliance & Copy Linter), #6 (US Job Posting Pay Transparency), #7 (EU/UK/US Promo Price Compliance), and #8 (Mobile App SDK Privacy Diff) cost 12 credits ($0.12 list) per HTTP 200 call. Endpoints #4 (China Supplier Audit) and #5 (Certificate & Lab Forensics) cost 24 credits ($0.24 list) per HTTP 200 call (1 credit = $0.01 list).',
  },
  {
    question: 'Does one API key work across all 8 cross-industry APIs and Remote MCP (/mcp)?',
    answer:
      'Yes. UnitCostLab is a unified, domain-agnostic Meta-API studio. Pass Authorization: Bearer ama_live_... to any of the eight /v1/* endpoints, future studio APIs, or POST /mcp. Checking initialize, tools/list, and GET /v1/account/balance is always free.',
  },
  {
    question: 'Do prepaid credits expire or require a monthly subscription?',
    answer:
      'No subscription and no forced monthly expiry. Buy a one-time pack ($10 = 1,020 credits, $49 = 5,520 credits, or $199 = 25,200 credits; 1 credit = $0.01 list) and claim your sealed key immediately at /checkout/success.',
  },
  {
    question: 'What is the status of x402 Base USDC per-call payment?',
    answer:
      'The x402 HTTP 402 middleware (eip155:8453 USDC $0.12 for 12-credit endpoints, $0.24 for 24-credit endpoints, with Bazaar discovery) is built in and activates automatically whenever X402_ENABLED=true and a Base payout wallet is configured.',
  },
];

export function renderPricingPage(runtime: AppRuntime): string {
  const { config, htsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const packs = resolvePacks(runtime);
  const scaleUnit = Number((STRIPE_CREDIT_PACKS.scale_2100!.priceUsd / STRIPE_CREDIT_PACKS.scale_2100!.credits).toFixed(4));
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';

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
    buildFaqJsonLd(PRICING_FAQS),
  ]);

  const packCardsHtml = packs
    .map(
      (pk) => `<article class="pricing-card${pk.isPrimary ? ' is-starter' : ''}">
          <div class="pack-top">
            <h3>${escHtml(pk.name)}</h3>
            <span class="price-val">$${escHtml(String(pk.priceUsd))}</span>
          </div>
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} credits · $${escHtml(pk.unitPrice)}/credit</p>
          <ul>
            <li>${escHtml(pk.note)}</li>
            <li>All 8 UnitCostLab REST APIs &amp; Remote MCP (<code class="inline-code">/mcp</code>)</li>
            <li>Instant <code class="inline-code">ama_live_</code> key</li>
            <li>$0.00 on 400 / 429 / 503</li>
          </ul>
          <a class="${pk.isPrimary ? 'btn-primary' : 'btn-secondary'}" ${renderLinkAttrs(pk.href, pk.external)}>${escHtml(`Buy ${pk.name.replace(' Pack', '')} — $${pk.priceUsd}`)}</a>
        </article>`,
    )
    .join('\n        ');

  const faqHtml = PRICING_FAQS.map(
    (item) => `<div class="faq-item">
          <dt>${escHtml(item.question)}</dt>
          <dd>${escHtml(item.answer)}</dd>
        </div>`,
  ).join('\n        ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`UCL-SPEC · $0.01/CR · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Pricing</h1>
            <p class="stage-lead">One prepaid credit balance covers all eight live cross-industry UnitCostLab Meta-APIs, future studio releases, and Remote MCP. Charged strictly on verified <code class="inline-code">HTTP 200</code> results — zero subscriptions, zero seats, and <code class="inline-code">400/429/503 = $0.00</code>.</p>
          </div>

          <p class="geo-summary">UnitCostLab bills deterministically on a unified $0.01 prepaid credit ledger across all eight production endpoints and four settlement channels: Stripe Prepaid Credit Packs ($10 for 1,020 credits = 85 standard $0.12 calls, $49 for 5,520 credits = 460 calls, and $199 for 25,200 credits = 2,100 calls), Apify Standby Pay-Per-Event (unitcost-credit at $0.01/unit), Monid Broker ($0.12/call), and x402 Base USDC HTTP 402 settlement. Six endpoints (#1 Landed Cost, #2 Packaging Cliff, #3 US Compliance &amp; Copy Linter, #6 US Job Posting Pay Transparency, #7 EU/UK/US Promo Price Compliance, and #8 Mobile App SDK Privacy Diff) consume 12 credits ($0.12 list) per HTTP 200 response; two multi-source audit endpoints (#4 China Supplier Audit and #5 Certificate &amp; Lab Verification) consume 24 credits ($0.24 list). Validation errors, auth rejections, rate limits, upstream timeouts, balance checks, and MCP discovery calls are permanently $0.00.</p>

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
            <h2 id="h-rates">2. Credit Consumption Across All 8 Live APIs</h2>
            <p>Shared ledger across REST and <code class="inline-code">/mcp</code> backed by USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code>, DHS/OFAC snapshots, live openFDA, US pay laws, EU/UK/US pricing statutes, and mobile SDK privacy catalogs.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Endpoint</th><th>MCP Tool</th><th>Credits</th><th>List Rate</th><th>Scale Effective</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Endpoint">POST /v1/cn-us-landed-cost</td><td class="is-block-mobile" data-label="MCP Tool">calculate_cn_us_landed_cost</td><td data-label="Credits" class="num-col">12</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 12).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/packaging-fee-cliff</td><td class="is-block-mobile" data-label="MCP Tool">check_packaging_fee_cliff</td><td data-label="Credits" class="num-col">12</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 12).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/us-compliance-guard</td><td class="is-block-mobile" data-label="MCP Tool">check_us_product_compliance</td><td data-label="Credits" class="num-col">12</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 12).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/china-supplier-audit</td><td class="is-block-mobile" data-label="MCP Tool">audit_china_supplier</td><td data-label="Credits" class="num-col">24</td><td data-label="List Rate" class="num-col">$0.24</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 24).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/cert-lab-verify</td><td class="is-block-mobile" data-label="MCP Tool">verify_product_cert_and_lab</td><td data-label="Credits" class="num-col">24</td><td data-label="List Rate" class="num-col">$0.24</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 24).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/us-job-posting-compliance</td><td class="is-block-mobile" data-label="MCP Tool">check_us_job_posting_compliance</td><td data-label="Credits" class="num-col">12</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 12).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/promo-price-compliance</td><td class="is-block-mobile" data-label="MCP Tool">check_promo_price_compliance</td><td data-label="Credits" class="num-col">12</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 12).toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/app-sdk-privacy-diff</td><td class="is-block-mobile" data-label="MCP Tool">check_app_sdk_privacy_diff</td><td data-label="Credits" class="num-col">12</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 12).toFixed(4))}</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="channels" class="doc-block" aria-labelledby="h-channels">
            <h2 id="h-channels">3. Four Settlement Channels</h2>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Channel</th><th>Status</th><th>Credit Rate</th><th>Auth / Discovery</th><th>Best Fit</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td data-label="Channel">Stripe Prepaid Credits</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Credit Rate" class="num-col">$0.0079–$0.0098/cr</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Bearer ama_live_...</td>
                    <td class="is-block-mobile" data-label="Best Fit">Developers, SaaS backends, Claude/Cursor MCP</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Apify Standby PPE</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Credit Rate" class="num-col">$0.01/unit (12/24)</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Apify Actor Standby</td>
                    <td class="is-block-mobile" data-label="Best Fit">Apify Store workflows &amp; pay-per-event agents</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Monid Broker</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Credit Rate" class="num-col">$0.01/unit (12/24)</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">/monid-connector.json</td>
                    <td class="is-block-mobile" data-label="Best Fit">Managed agent tool discovery &amp; settlement</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">x402 Base USDC</td>
                    <td data-label="Status">${config.x402.enabled ? '<span class="status-live">■ Live</span>' : escHtml(x402Status)}</td>
                    <td data-label="Credit Rate" class="num-col">$0.12 / $0.24 USDC</td>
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
              <span>#1–#3, #6–#8 (HTTP 200)</span>
              <span class="contract-ok">12 credits</span>
            </div>
            <div class="contract-row">
              <span>#4–#5 Audit / Verify (200)</span>
              <span class="contract-ok">24 credits</span>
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
            <p>Inspect live payloads or open the browser calculator</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">Tariff &amp; Margin Calc<span>unitcostlab.com</span></a></li>
            <li><a class="rail-link" href="/docs">Full API Docs<span>/docs</span></a></li>
            <li><a class="rail-link" href="/">Multi-API Workbench<span>/</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'Pricing & Credits — UnitCostLab Meta-API Studio',
    description:
      'Prepaid Stripe credit packs ($10/$49/$199), Remote MCP, Apify PPE, Monid, and x402 USDC rates for all 8 UnitCostLab Meta-APIs. 400/429/503 = $0.',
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
    `    "hts_code": "9503.00.0073",`,
    `    "origin_country": "CN",`,
    `    "unit_fob_usd": 2.4,`,
    `    "quantity": 500`,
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
            <p class="stage-lead">Self-serve credential claim for UnitCostLab Meta-API Studio — one prepaid balance works across all 8 live cross-industry REST endpoints and Remote MCP (<code class="inline-code">/mcp</code>). Served with <code class="inline-code">Cache-Control: no-store</code>.</p>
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
            <p>Once claimed, your key is active immediately across all 8 cross-industry UnitCostLab REST endpoints and Streamable HTTP <code class="inline-code">/mcp</code>.</p>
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
                  <span>POST /mcp (8 tools)</span>
                </div>
                <pre id="claim-mcp" class="is-compact">${escHtml(sampleMcp)}</pre>
              </div>
            </div>
          </section>

          <section class="doc-block" aria-labelledby="h-claim-lifecycle">
            <h2 id="h-claim-lifecycle">Claim Lifecycle &amp; Free Balance Check</h2>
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
            <li><a class="rail-link" href="/docs">Full API Reference<span>/docs</span></a></li>
            <li><a class="rail-link" href="/pricing">Buy More Credits<span>/pricing</span></a></li>
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1 Spec<span>8 APIs</span></a></li>
            <li><a class="rail-link" href="/">Back to Studio<span>/</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'Claim API Key — UnitCostLab Meta-API Studio',
    description:
      'Claim your sealed UnitCostLab Meta-API key after Stripe Checkout to access all 8 live cross-industry REST endpoints and Remote MCP tools.',
    canonicalPath: '/checkout/success',
    activeNav: 'checkout',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/checkout.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
    noIndex: true,
  });
}
