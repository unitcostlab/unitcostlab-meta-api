import { webGeo } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PORTAL_ASSET_VERSION } from './assets.js';
import type { ComputedPortalPreset } from './presets.js';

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
    mk('growth_460', 'Growth Pack', growth, false, 'Production sourcing & SKU batches'),
    mk('scale_2100', 'Scale Pack', scale, false, 'High-volume ERP & agent fleets'),
  ];
}

function renderLinkAttrs(href: string, external: boolean): string {
  return external
    ? `href="${escAttr(href)}" target="_blank" rel="noopener noreferrer"`
    : `href="${escAttr(href)}"`;
}

function renderSealSvg(lineText: string): string {
  return `<svg class="seal-7501" data-look-ignore aria-hidden="true" width="268" height="32" viewBox="0 0 268 32" xmlns="http://www.w3.org/2000/svg">
  <rect x="0.5" y="0.5" width="267" height="31" fill="#E8DFCF" stroke="#211C17" stroke-width="1"/>
  <rect x="3.5" y="3.5" width="261" height="25" fill="none" stroke="#9E8F78" stroke-width="1"/>
  <rect x="9" y="12" width="8" height="8" fill="#145E41"/>
  <text x="22" y="19.5" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9.8" font-weight="700" letter-spacing="0.15">${escHtml(lineText)}</text>
</svg>`;
}

function buildSnippets(baseUrl: string): Record<string, { title: string; code: string }> {
  return {
    curl: {
      title: 'cURL · Deterministic Mode A (POST /v1/cn-us-landed-cost)',
      code: [
        `curl -X POST ${baseUrl}/v1/cn-us-landed-cost \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" \\`,
        `  -H "Content-Type: application/json" \\`,
        `  -d '{`,
        `    "hts_code": "9503.00.0073",`,
        `    "origin_country": "CN",`,
        `    "unit_fob_usd": 2.4,`,
        `    "quantity": 500,`,
        `    "shipping_mode": "express_air",`,
        `    "unit_weight_kg": 0.08,`,
        `    "carton_cm": { "length": 50, "width": 40, "height": 30 },`,
        `    "units_per_carton": 100`,
        `  }'`,
      ].join('\n'),
    },
    mcp: {
      title: 'Remote MCP · Claude / Cursor / Streamable HTTP (/mcp)',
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
        `const res = await fetch('${baseUrl}/v1/cn-us-landed-cost', {`,
        `  method: 'POST',`,
        `  headers: {`,
        `    Authorization: 'Bearer ' + process.env.UNITCOSTLAB_API_KEY,`,
        `    'Content-Type': 'application/json',`,
        `  },`,
        `  body: JSON.stringify({`,
        `    hts_code: '9503.00.0073',`,
        `    origin_country: 'CN',`,
        `    unit_fob_usd: 3.5,`,
        `    quantity: 100,`,
        `    shipping_mode: 'express_air',`,
        `    unit_weight_kg: 0.056,`,
        `    carton_cm: { length: 50, width: 30, height: 28 },`,
        `    units_per_carton: 100,`,
        `  }),`,
        `});`,
        `const quote = await res.json();`,
        `console.log(quote.landed_cost_summary.landed_cost_per_unit_usd);`,
      ].join('\n'),
    },
    monid: {
      title: 'Monid Connector · Discovery & Tool Invocation',
      code: [
        `# 1. Inspect provider connector manifest (free)`,
        `curl -s ${baseUrl}/monid-connector.json`,
        ``,
        `# 2. Billing policy: charge_on_200_only ($0.12 / call, max 3072 B)`,
        `# Tool ID: calculate_cn_us_landed_cost`,
        `# OpenAPI: ${baseUrl}/openapi.json`,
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
  const htsMeta = runtime.htsStore.meta;
  const navCls = (key: ActiveNav) => (activeNav === key ? 'nav-link is-current' : 'nav-link');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escAttr(description)}">
  ${noIndex ? '<meta name="robots" content="noindex, nofollow">' : `<link rel="canonical" href="${escAttr(canonicalUrl)}">`}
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
      <p class="footer-note">UnitCostLab Meta-API Studio · USITC ${escHtml(htsMeta.releaseName)} (${escHtml(htsMeta.recordCount.toLocaleString('en-US'))} rows) · CBP FY2027 · Deterministic estimate, not a binding CBP ruling.</p>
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

function renderCostRulerSvg(preset: ComputedPortalPreset): string {
  const ub = preset.unitBreakdown;
  const totalW = 640;
  const wFob = Math.max(0, Math.round((ub.fobPct / 100) * totalW));
  const wDuty = Math.max(0, Math.round((ub.dutyPct / 100) * totalW));
  const wFees = Math.max(0, Math.round((ub.feesPct / 100) * totalW));
  const wFreight = Math.max(0, totalW - wFob - wDuty - wFees);
  const ariaLabel = `Unit landed cost breakdown for ${preset.label}: FOB ${ub.fobPct}%, Duty ${ub.dutyPct}%, CBP Fees ${ub.feesPct}%, Freight ${ub.freightPct}%`;

  return `<svg id="cost-ruler-svg" class="cost-ruler-svg" role="img" aria-label="${escAttr(ariaLabel)}" viewBox="0 0 640 36" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="2" width="640" height="22" fill="#E8DFCF"/>
  <rect id="seg-fob" x="0" y="2" width="${wFob}" height="22" fill="#52483D"/>
  <rect id="seg-duty" x="${wFob}" y="2" width="${wDuty}" height="22" fill="#A85305"/>
  <rect id="seg-fees" x="${wFob + wDuty}" y="2" width="${wFees}" height="22" fill="#8D173A"/>
  <rect id="seg-freight" x="${wFob + wDuty + wFees}" y="2" width="${wFreight}" height="22" fill="#145E41"/>
  <line x1="0" y1="28" x2="640" y2="28" stroke="#9E8F78" stroke-width="1"/>
  <line x1="0" y1="24" x2="0" y2="34" stroke="#9E8F78" stroke-width="1"/>
  <line x1="160" y1="24" x2="160" y2="32" stroke="#9E8F78" stroke-width="1"/>
  <line x1="320" y1="24" x2="320" y2="34" stroke="#9E8F78" stroke-width="1"/>
  <line x1="480" y1="24" x2="480" y2="32" stroke="#9E8F78" stroke-width="1"/>
  <line x1="639" y1="24" x2="639" y2="34" stroke="#9E8F78" stroke-width="1"/>
</svg>`;
}

export function renderHomePage(runtime: AppRuntime, presets: readonly ComputedPortalPreset[]): string {
  const { config, htsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const packs = resolvePacks(runtime);
  const first = presets[0];
  if (!first) {
    throw new Error('renderHomePage requires at least one computed preset');
  }

  const out = first.output;
  const sum = out.landed_cost_summary;
  const duty = out.duty_stack;
  const cbp = out.customs_clearance;
  const log = out.logistics;
  const comp = out.compliance_red_flags;
  const ub = first.unitBreakdown;
  const snippets = buildSnippets(base);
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
      name: 'UnitCostLab CN–US Trade Meta-API Studio',
      description: TOOL_SEO_METADATA.description,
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

  const presetButtonsHtml = presets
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
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} calls · $${escHtml(pk.unitPrice)}/call</p>
          <a class="${pk.isPrimary ? 'btn-primary' : 'btn-secondary'}" ${renderLinkAttrs(pk.href, pk.external)}>${escHtml(pk.ctaLabel)}</a>
        </div>`,
    )
    .join('\n        ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`API-7501 · ${htsStore.meta.releaseName} · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">CN–US Trade Meta-API Studio</h1>
            <p class="stage-lead">Deterministic CN/HK → US tariff, CBP FY2027 clearance &amp; CPSC compliance API/MCP backed by live USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows). Compact <code class="inline-code">&lt;= 3 KB</code> JSON · $${escHtml(config.endpointPriceUsd.toFixed(2))}/call list — HTTP 400/429/503 always $0.00.</p>
          </div>

          <div class="inspector-section">
            <div class="section-bar">
              <h2>Live Deterministic Payload Inspector</h2>
              <span class="mono-meta">POST /v1/cn-us-landed-cost · Computed Live</span>
            </div>

            <div class="preset-row" role="group" aria-label="Deterministic golden sample presets">
              ${presetButtonsHtml}
            </div>

            <div id="inspector-panel" class="inspector-box" data-preset="${escAttr(first.id)}">
              <div class="inspector-head">
                <h3 id="inspector-title">${escHtml(first.label)}</h3>
                <span id="inspector-hts" class="mono-meta">HTS ${escHtml(out.classification.hts_code)} · ${escHtml(out.meta.execution_mode)}</span>
              </div>
              <p id="inspector-summary" class="inspector-summary">${escHtml(first.summary)}</p>

              <div class="kpi-strip">
                <div class="kpi-cell">
                  <span class="kpi-label">Landed / Unit</span>
                  <span id="kpi-unit-landed" class="kpi-val">$${escHtml(sum.landed_cost_per_unit_usd.toFixed(2))}</span>
                  <span id="kpi-unit-sub" class="kpi-sub">$${escHtml(sum.total_landed_cost_usd.toFixed(2))} total (${escHtml(sum.landed_multiplier_vs_fob.toFixed(2))}x FOB)</span>
                </div>
                <div class="kpi-cell">
                  <span class="kpi-label">Effective Duty</span>
                  <span id="kpi-duty-pct" class="kpi-val">${escHtml(duty.effective_total_duty_pct.toFixed(1))}%</span>
                  <span id="kpi-duty-sub" class="kpi-sub">MFN ${escHtml(String(duty.mfn_rate_pct))}% + 301 ${escHtml(String(duty.section_301_list_pct + duty.section_301_forced_labor_pct))}%</span>
                </div>
                <div class="kpi-cell">
                  <span class="kpi-label">CBP MPF + HMF</span>
                  <span id="kpi-cbp-fees" class="kpi-val">$${escHtml(sum.customs_fees_usd.toFixed(2))}</span>
                  <span id="kpi-cbp-sub" class="kpi-sub">MPF $${escHtml(cbp.mpf_usd.toFixed(2))}${cbp.hmf_usd > 0 ? ` + HMF $${escHtml(cbp.hmf_usd.toFixed(2))}` : ' · No HMF'}</span>
                </div>
                <div class="kpi-cell">
                  <span class="kpi-label">Freight</span>
                  <span id="kpi-freight" class="kpi-val">${log.freight_usd !== null ? `$${escHtml(log.freight_usd.toFixed(2))}` : 'Omitted'}</span>
                  <span id="kpi-freight-sub" class="kpi-sub">${log.chargeable_weight_kg !== null && log.actual_weight_kg !== null ? `${escHtml(String(log.chargeable_weight_kg))}kg billed / ${escHtml(String(log.actual_weight_kg))}kg actual` : escHtml(log.shipping_mode)}</span>
                </div>
              </div>

              <div class="ruler-box">
                <div class="ruler-head">
                  <span class="mono-meta">Unit Landed Composition (100% Scale)</span>
                  <span class="mono-meta">IEEPA: ${escHtml(duty.ieepa_status)}</span>
                </div>
                ${renderCostRulerSvg(first)}
                <ul class="ruler-legend">
                  <li><span class="swatch swatch-fob" aria-hidden="true"></span><span id="leg-fob">FOB $${escHtml(ub.fobPerUnit.toFixed(2))} (${escHtml(String(ub.fobPct))}%)</span></li>
                  <li><span class="swatch swatch-duty" aria-hidden="true"></span><span id="leg-duty">Duty $${escHtml(ub.dutyPerUnit.toFixed(2))} (${escHtml(String(ub.dutyPct))}%)</span></li>
                  <li><span class="swatch swatch-fees" aria-hidden="true"></span><span id="leg-fees">CBP $${escHtml(ub.feesPerUnit.toFixed(2))} (${escHtml(String(ub.feesPct))}%)</span></li>
                  <li><span class="swatch swatch-freight" aria-hidden="true"></span><span id="leg-freight">Freight $${escHtml(ub.freightPerUnit.toFixed(2))} (${escHtml(String(ub.freightPct))}%)</span></li>
                </ul>
              </div>

              <div id="inspector-callout" class="proof-callout">
                <strong>Rate-Card Freight Optimization: </strong>${escHtml(log.packaging_optimization_hint || 'Deterministic benchmark freight calculated.')}
              </div>

              <p id="inspector-compliance" class="compliance-strip">
                <span class="flag-tag">[!] ${escHtml(comp.risk_level)} PGA (${escHtml(comp.pga_agencies.join(', '))}): </span>${escHtml(comp.flags.map((f) => f.code).join(' · '))}
              </p>

              <div class="payload-grid">
                <div class="dark-slot">
                  <div class="dark-slot-bar">
                    <span class="slot-accent">REQUEST JSON</span>
                    <span>POST /v1/cn-us-landed-cost</span>
                  </div>
                  <pre id="req-json">${escHtml(JSON.stringify(first.requestPayload, null, 2))}</pre>
                </div>
                <div class="dark-slot">
                  <div class="dark-slot-bar">
                    <span class="slot-accent">HTTP 200 RESPONSE</span>
                    <span id="res-bytes">${escHtml(String(first.responseBytes))} B / 3072 B budget</span>
                  </div>
                  <pre id="res-json">${escHtml(JSON.stringify(out, null, 2))}</pre>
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
                <span>Live Endpoint Test — Call POST /v1/cn-us-landed-cost with Your ama_live Key</span>
                <span class="mono-meta">HTTP 400/401 = $0.00</span>
              </summary>
              <div class="try-body">
                <form id="live-try-form">
                  <div class="form-grid">
                    <div class="field is-wide">
                      <label for="live-api-key">Bearer API Key (required in production — ama_live_...)</label>
                      <input id="live-api-key" name="api_key" type="password" autocomplete="off" placeholder="ama_live_...">
                    </div>
                    <div class="field">
                      <label for="live-hts-code">USITC HTS Code</label>
                      <input id="live-hts-code" name="hts_code" type="text" value="9503.00.0073">
                    </div>
                    <div class="field">
                      <label for="live-origin">Origin Country</label>
                      <select id="live-origin" name="origin_country">
                        <option value="CN" selected>CN (China)</option>
                        <option value="HK">HK (Hong Kong)</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="live-mode">Shipping Mode</label>
                      <select id="live-mode" name="shipping_mode">
                        <option value="express_air" selected>express_air</option>
                        <option value="air_freight">air_freight</option>
                        <option value="ocean_lcl">ocean_lcl</option>
                        <option value="ocean_fcl">ocean_fcl</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="live-fob">Unit FOB (USD)</label>
                      <input id="live-fob" name="unit_fob_usd" type="number" step="0.01" min="0.01" value="2.40">
                    </div>
                    <div class="field">
                      <label for="live-qty">Quantity</label>
                      <input id="live-qty" name="quantity" type="number" step="1" min="1" value="500">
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
            <p>List $${escHtml(config.endpointPriceUsd.toFixed(2))}/call · 400/503 = $0.00 · Instant <code class="inline-code">ama_live_</code> key</p>
          </div>
          <div class="pack-list">
            ${railPacksHtml}
          </div>
          <p class="rail-footnote">Credits work across REST and <code class="inline-code">/mcp</code>. Balance lookup at <code class="inline-code">GET /v1/account/balance</code> is always free.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-mcp-heading">
          <div class="rail-card-head">
            <h2 id="rail-mcp-heading">Remote MCP Endpoint</h2>
            <p>Stateless Streamable HTTP for Claude, Cursor &amp; agents</p>
          </div>
          <div class="mcp-url-box">
            <code id="mcp-endpoint-url">${escHtml(base)}/mcp</code>
            <button id="copy-mcp-url" type="button" class="btn-copy-dark" data-copy-btn data-copy="${escAttr(`${base}/mcp`)}" aria-label="Copy Remote MCP endpoint URL">Copy</button>
          </div>
          <p class="inspector-summary">Tool: <code class="inline-code">calculate_cn_us_landed_cost</code> · <code class="inline-code">tools/list</code> is always $0.00.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-contract-heading">
          <div class="rail-card-head">
            <h2 id="rail-contract-heading">Zero-Charge Contract</h2>
            <p>Pre-validated before auth or payment gates</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>HTTP 200 OK</span>
              <span class="contract-ok">$${escHtml(config.endpointPriceUsd.toFixed(2))} (1 credit)</span>
            </div>
            <div class="contract-row">
              <span>HTTP 400 / 429 / 503</span>
              <span class="contract-zero">$0.00 (zero debit)</span>
            </div>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1 Spec<span>JSON</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Connector<span>JSON</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
            <li><a class="rail-link" href="/healthz">Live Health &amp; HTS<span>JSON</span></a></li>
            <li><a class="rail-link" href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">Human Calculator<span>unitcostlab.com</span></a></li>
          </ul>
        </section>
      </aside>
    </div>

    <section class="ledger-stage registry-band" aria-labelledby="registry-heading">
      <div class="ledger-inner">
        <div class="section-bar">
          <h2 id="registry-heading">Meta-API Full Product Registry</h2>
          <span class="mono-meta">1 Live Production API · 2 Planned Roadmap APIs</span>
        </div>

        <div class="registry-asym-grid">
          <article class="endpoint-live">
            <div class="endpoint-top">
              <h3>#1 CN–US Landed Cost &amp; Compliance API</h3>
              <span class="status-live">■ LIVE · v1.0.0 · $${escHtml(config.endpointPriceUsd.toFixed(2))} / call</span>
            </div>
            <div class="endpoint-path">POST /v1/cn-us-landed-cost  ·  MCP: calculate_cn_us_landed_cost  ·  USITC ${escHtml(htsStore.meta.releaseName)} (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows)</div>
            <p class="endpoint-desc">Replaces five fragmented lookups in one deterministic call: 10-digit USITC classification, stacked 2026 MFN + Section 301 Lists 1–4A + July 2026 12.5% Forced Labor (<code class="inline-code">9903.05.31</code>) + Section 232 (confirming IEEPA terminated), CBP FY2027 MPF/HMF, volumetric carton height proof, and mandatory CPSC/FDA/FCC/DOT PGA red flags.</p>
            <div class="channel-strip">
              <div class="channel-chip">
                <strong>Stripe Credits</strong>
                <span class="is-live-txt">■ Live ($0.095–$0.118)</span>
              </div>
              <div class="channel-chip">
                <strong>Remote MCP</strong>
                <span class="is-live-txt">■ Live (/mcp)</span>
              </div>
              <div class="channel-chip">
                <strong>Apify PPE &amp; Monid</strong>
                <span class="is-live-txt">■ Live ($0.12/call)</span>
              </div>
              <div class="channel-chip">
                <strong>x402 Base USDC</strong>
                <span class="${config.x402.enabled ? 'is-live-txt' : ''}">${config.x402.enabled ? '■ ' : ''}${escHtml(x402Status)}</span>
              </div>
            </div>
            <div class="endpoint-links">
              <a href="/docs">Read API Reference</a>
              <a href="/openapi.json">OpenAPI 3.1 Spec</a>
              <a href="/monid-connector.json">Monid Connector JSON</a>
              <a href="/pricing">Pricing &amp; Channels</a>
            </div>
          </article>

          <div class="planned-stack">
            <article class="endpoint-planned">
              <div class="endpoint-top">
                <h3>#2 China Supplier Audit API</h3>
                <span class="status-planned">PLANNED · NEXT</span>
              </div>
              <p><code>POST /v1/china-supplier-audit</code> · Target $0.29–$0.35 / call</p>
              <p>Factory vs. trading-company verification, customs export-record gap detection, U.S. ITA/BIS entity screening &amp; 1688 supplier red flags. Not yet live.</p>
            </article>
            <article class="endpoint-planned">
              <div class="endpoint-top">
                <h3>#3 IP Merch Guard</h3>
                <span class="status-planned">PLANNED · ROADMAP</span>
              </div>
              <p><code>POST /v1/ip-merch-sourcing-guard</code> · Free / Low-fee guard</p>
              <p>Combined tariff + factory risk pre-flight for creator and brand custom merchandise runs with physical bulk order handoff. Not yet live.</p>
            </article>
          </div>
        </div>
      </div>
    </section>`;

  const cleanMainHtml = mainHtml;

  const embeddedData = safeJsonForScript({
    presets: presets.map((p) => ({
      id: p.id,
      label: p.label,
      summary: p.summary,
      requestPayload: p.requestPayload,
      output: p.output,
      responseBytes: p.responseBytes,
      unitBreakdown: p.unitBreakdown,
    })),
    snippets,
  });

  const extraScripts = `<script id="portal-presets-data" type="application/json">${embeddedData}</script>
  <script src="/assets/portal.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`;

  return renderShell({
    runtime,
    title: 'UnitCostLab Meta-API Studio — CN–US Tariff, Landed Cost & Compliance API/MCP',
    description:
      'Deterministic 2026 CN/HK to US landed cost, USITC HTSUS + Section 301 + CBP FY2027 MPF/HMF & CPSC compliance Meta-API and Remote MCP server.',
    canonicalPath: '/',
    activeNav: 'home',
    jsonLdScript,
    mainHtml: cleanMainHtml,
    extraScripts,
  });
}

export function renderDocsPage(runtime: AppRuntime): string {
  const { config, htsStore } = runtime;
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
        name: TOOL_SEO_METADATA.mcpName,
        arguments: {
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
          shipping_mode: 'express_air',
        },
      },
    },
    null,
    2,
  );

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`API-7501 · SPEC · ${htsStore.meta.releaseName}`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Reference</h1>
            <p class="stage-lead">Production specification for <code class="inline-code">POST /v1/cn-us-landed-cost</code>, Streamable HTTP <code class="inline-code">/mcp</code>, and <code class="inline-code">GET /v1/account/balance</code>. Active schedule: <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows).</p>
          </div>

          <section id="request-schema" class="doc-block" aria-labelledby="h-schema">
            <h2 id="h-schema">1. Request Schema</h2>
            <p>Endpoint: <code class="inline-code">POST /v1/cn-us-landed-cost</code>. Provide <code class="inline-code">hts_code</code> for Mode A 100% deterministic local SQLite lookup (&lt;150ms), or <code class="inline-code">product_description</code> for Mode B FTS5 + LLM classification. Max body size: 32 KB.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Type</th>
                    <th>Required</th>
                    <th>Default / Constraints</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td data-label="Field">hts_code</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">6/8/10 digits (e.g. 9503.00.0073); required if product_description omitted</td></tr>
                  <tr><td data-label="Field">product_description</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">5–400 chars plain English; triggers Mode B when hts_code omitted</td></tr>
                  <tr><td data-label="Field">origin_country</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">CN (supports CN or HK only in v1.0)</td></tr>
                  <tr><td data-label="Field">destination_country</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">US (supports US only in v1.0)</td></tr>
                  <tr><td data-label="Field">unit_fob_usd</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">&gt; 0 and &lt;= 1,000,000 USD per unit</td></tr>
                  <tr><td data-label="Field">quantity</td><td class="is-half-mobile" data-label="Type">integer</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">1 to 10,000,000 units</td></tr>
                  <tr><td data-label="Field">shipping_mode</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">express_air (express_air | air_freight | ocean_lcl | ocean_fcl)</td></tr>
                  <tr><td data-label="Field">freight_usd</td><td class="is-half-mobile" data-label="Type">num | null</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Omit to estimate from volumetric/actual weight rate card</td></tr>
                  <tr><td data-label="Field">unit_weight_kg</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">&gt; 0 kg per unit; enables volumetric vs actual comparison</td></tr>
                  <tr><td data-label="Field">carton_cm</td><td class="is-half-mobile" data-label="Type">object</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">{ length, width, height } cm (&gt;0, &lt;=1500)</td></tr>
                  <tr><td data-label="Field">units_per_carton</td><td class="is-half-mobile" data-label="Type">integer</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">&gt;= 1 units per master carton</td></tr>
                  <tr><td data-label="Field">target_audience</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">general | children_under_12 | adult_collectible_14plus</td></tr>
                  <tr><td data-label="Field">material_flags</td><td class="is-half-mobile" data-label="Type">string[]</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Up to 8: steel, aluminum, lithium_battery, button_battery, wireless_rf, food_contact, cosmetic_skin, wood_plant</td></tr>
                  <tr><td data-label="Field">include_cpsc_recalls</td><td class="is-half-mobile" data-label="Type">boolean</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">true (set false to skip live CPSC recall lookup)</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="response-fields" class="doc-block" aria-labelledby="h-response">
            <h2 id="h-response">2. Response Blocks (&lt;= 3 KB)</h2>
            <p>Every <code class="inline-code">HTTP 200</code> response returns seven audited blocks plus <code class="inline-code">X-Tariff-Version</code>, <code class="inline-code">X-Billing-Channel</code>, and <code class="inline-code">X-Credits-Remaining</code> headers.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Block</th>
                    <th>Key Fields</th>
                    <th>Source / Guarantee</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td data-label="Block">meta</td><td class="is-block-mobile" data-label="Key Fields">tariff_schedule_version, execution_mode, cache_hit, latency_ms</td><td class="is-block-mobile" data-label="Source">Live USITC ${escHtml(htsStore.meta.releaseName)} metadata</td></tr>
                  <tr><td data-label="Block">classification</td><td class="is-block-mobile" data-label="Key Fields">hts_code, description_short, confidence, alternatives</td><td class="is-block-mobile" data-label="Source">Exact local SQLite or top-2 FTS5 alternatives</td></tr>
                  <tr><td data-label="Block">duty_stack</td><td class="is-block-mobile" data-label="Key Fields">mfn_rate_pct, section_301_list_pct, section_301_forced_labor_pct (12.5% 9903.05.31), section_232_pct, ieepa_status</td><td class="is-block-mobile" data-label="Source">Explicitly confirms IEEPA TERMINATED_2026_02_20</td></tr>
                  <tr><td data-label="Block">customs_clearance</td><td class="is-block-mobile" data-label="Key Fields">de_minimis_eligible (false), entry_type, mpf_usd ($34.58–$670.86), hmf_usd (0.125% ocean)</td><td class="is-block-mobile" data-label="Source">CBP FY2027 schedule; Section 321 suspended</td></tr>
                  <tr><td data-label="Block">logistics</td><td class="is-block-mobile" data-label="Key Fields">actual_weight_kg, volumetric_weight_kg, chargeable_weight_kg, freight_usd, packaging_optimization_hint</td><td class="is-block-mobile" data-label="Source">Full rate-card recalculation via @website/crossborder</td></tr>
                  <tr><td data-label="Block">landed_cost_summary</td><td class="is-block-mobile" data-label="Key Fields">customs_value_fob_usd, total_duty_usd, customs_fees_usd, total_landed_cost_usd, landed_cost_per_unit_usd</td><td class="is-block-mobile" data-label="Source">Deterministic 2-decimal USD accounting</td></tr>
                  <tr><td data-label="Block">compliance_red_flags</td><td class="is-block-mobile" data-label="Key Fields">risk_level, pga_agencies, flags[], cpsc_recent_recalls_count</td><td class="is-block-mobile" data-label="Source">CPSC, FDA, FCC, DOT/PHMSA &amp; 16 CFR 1200 checks</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="error-contract" class="doc-block" aria-labelledby="h-errors">
            <h2 id="h-errors">3. Zero-Charge Error Contract</h2>
            <p>Zod schema validation runs before auth and payment gates. Only a completed <code class="inline-code">HTTP 200</code> debits 1 credit.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Error Codes</th>
                    <th>Charge</th>
                    <th>Behavior</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td data-label="Status">200 OK</td><td class="is-block-mobile" data-label="Error Codes">—</td><td data-label="Charge" class="num-col">$0.12 / 1 credit</td><td class="is-block-mobile" data-label="Behavior">Atomic post-computation debit</td></tr>
                  <tr><td data-label="Status">400 Bad Request</td><td class="is-block-mobile" data-label="Error Codes">INVALID_JSON, VALIDATION_ERROR, HTS_NOT_FOUND, CLASSIFICATION_NO_MATCH</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Rejected before payment gate</td></tr>
                  <tr><td data-label="Status">401 Unauthorized</td><td class="is-block-mobile" data-label="Error Codes">AUTH_REQUIRED, INVALID_API_KEY</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Supply Bearer ama_live_... header</td></tr>
                  <tr><td data-label="Status">402 Payment Req.</td><td class="is-block-mobile" data-label="Error Codes">INSUFFICIENT_CREDITS / x402 challenge</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Top up prepaid pack or settle x402</td></tr>
                  <tr><td data-label="Status">413 Too Large</td><td class="is-block-mobile" data-label="Error Codes">PAYLOAD_TOO_LARGE</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">JSON body exceeds 32 KB limit</td></tr>
                  <tr><td data-label="Status">429 Rate Limited</td><td class="is-block-mobile" data-label="Error Codes">RATE_LIMIT_EXCEEDED</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Includes Retry-After header</td></tr>
                  <tr><td data-label="Status">503 Unavailable</td><td class="is-block-mobile" data-label="Error Codes">UPSTREAM_UNAVAILABLE / BudgetGuardError</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Upstream cap or transient fault</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="mcp-protocol" class="doc-block" aria-labelledby="h-mcp">
            <h2 id="h-mcp">4. Remote MCP &amp; Balance</h2>
            <p>Connect any MCP client to <code class="inline-code">${escHtml(base)}/mcp</code> with <code class="inline-code">Authorization: Bearer ama_live_...</code>. Listing tools (<code class="inline-code">tools/list</code>) and checking balance are always free.</p>
            <div class="payload-grid">
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span class="slot-accent">POST /mcp · JSON-RPC 2.0</span>
                  <span>Stateless</span>
                </div>
                <pre class="is-compact">${escHtml(mcpCallJson)}</pre>
              </div>
              <div class="dark-slot">
                <div class="dark-slot-bar">
                  <span class="slot-accent">GET /v1/account/balance</span>
                  <span>Always $0.00</span>
                </div>
                <pre class="is-compact">${escHtml(`curl -s ${base}/v1/account/balance \\\n  -H "Authorization: Bearer ama_live_YOUR_KEY"\n\n# Response:\n{\n  "key_prefix": "ama_live_...",\n  "credits_remaining": 84,\n  "total_purchased": 85,\n  "total_consumed": 1\n}`)}</pre>
              </div>
            </div>
          </section>

          <section id="roadmap-scope" class="doc-block" aria-labelledby="h-roadmap">
            <h2 id="h-roadmap">5. v1.0 Scope &amp; v1.1 Roadmap</h2>
            <p>v1.0 covers CN/HK → US imports using published USITC HTSUS + CBP FY2027 rules; it excludes company-specific AD/CVD orders and does not replace a binding CBP ruling. Planned next endpoints (not yet live): <code class="inline-code">POST /v1/china-supplier-audit</code> and <code class="inline-code">POST /v1/ip-merch-sourcing-guard</code>.</p>
          </section>
        </div>
      </section>

      <aside class="rail-col" aria-label="Documentation navigation and quick actions">
        <section class="rail-card" aria-labelledby="docs-toc-heading">
          <div class="rail-card-head">
            <h2 id="docs-toc-heading">On This Page</h2>
            <p>Machine-readable Markdown via <code class="inline-code">Accept: text/markdown</code></p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="#request-schema">1. Request Schema<span>14 fields</span></a></li>
            <li><a class="rail-link" href="#response-fields">2. Response Blocks<span>&lt;= 3 KB</span></a></li>
            <li><a class="rail-link" href="#error-contract">3. Zero-Charge Errors<span>400–503</span></a></li>
            <li><a class="rail-link" href="#mcp-protocol">4. MCP &amp; Balance<span>/mcp</span></a></li>
            <li><a class="rail-link" href="#roadmap-scope">5. Scope &amp; Roadmap<span>v1.1</span></a></li>
          </ul>
        </section>

        <section class="rail-card" aria-labelledby="docs-buy-heading">
          <div class="rail-card-head">
            <h2 id="docs-buy-heading">Get an API Key</h2>
            <p>Instant self-serve key claim after Stripe Checkout</p>
          </div>
          <div class="pack-row is-primary-pack">
            <div class="pack-top">
              <span class="pack-name">${escHtml(starter.name)}</span>
              <span class="price-val">$${escHtml(String(starter.priceUsd))}</span>
            </div>
            <p class="pack-meta">${escHtml(String(starter.credits))} calls · $${escHtml(starter.unitPrice)} / call</p>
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
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>JSON</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Connector<span>JSON</span></a></li>
            <li><a class="rail-link" href="/.well-known/webmcp.json">WebMCP Manifest<span>JSON</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'API Reference — UnitCostLab Meta-API Studio',
    description:
      'Complete REST, Streamable HTTP MCP, Schema, and Zero-Charge Error Contract reference for UnitCostLab CN–US Landed Cost Meta-API.',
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
      'No. Input validation runs before auth and payment gates, and credit debiting is strictly post-200. Every 400, 401, 402, 413, 429, and 503 response costs $0.00.',
  },
  {
    question: 'How do I receive my ama_live_... API key after Stripe Checkout?',
    answer:
      'Stripe redirects straight to /checkout/success?session_id=... where your sealed key is claimed atomically after webhook confirmation and shown with ready-to-paste REST and MCP snippets.',
  },
  {
    question: 'Do prepaid credits expire or require a monthly subscription?',
    answer:
      'No subscription and no forced monthly expiry. Buy a one-time pack ($10, $49, or $199) and consume credits across both POST /v1/cn-us-landed-cost and Remote MCP /mcp.',
  },
  {
    question: 'Does the same API key work for both REST and Remote MCP (/mcp)?',
    answer:
      'Yes. Pass Authorization: Bearer ama_live_... to either POST /v1/cn-us-landed-cost or POST /mcp. Checking tools/list and GET /v1/account/balance is always free.',
  },
  {
    question: 'What is the status of x402 Base USDC per-call payment?',
    answer:
      'The x402 HTTP 402 middleware (eip155:8453 USDC $0.12 with Bazaar discovery) is built in and activates automatically whenever X402_ENABLED=true and a Base payout wallet is configured.',
  },
];

export function renderPricingPage(runtime: AppRuntime): string {
  const { config, htsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const packs = resolvePacks(runtime);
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
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} calls · $${escHtml(pk.unitPrice)}/call</p>
          <ul>
            <li>${escHtml(pk.note)}</li>
            <li>REST &amp; Remote MCP (<code class="inline-code">/mcp</code>)</li>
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
        ${renderSealSvg(`API-7501 · $${config.endpointPriceUsd.toFixed(2)}/CALL · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Pricing</h1>
            <p class="stage-lead">One-time prepaid Stripe credit packs or pay-per-call settlement across four agent rails. Charged strictly on verified <code class="inline-code">HTTP 200</code> results — zero subscriptions, zero hidden seats.</p>
          </div>

          <section id="packs" class="doc-block" aria-labelledby="h-packs">
            <div class="section-bar">
              <h2 id="h-packs">1. Prepaid Credit Packs</h2>
              <span class="mono-meta">List Rate $${escHtml(config.endpointPriceUsd.toFixed(2))} / call · Save up to 21%</span>
            </div>
            <div class="pricing-packs-grid">
              ${packCardsHtml}
            </div>
          </section>

          <section id="channels" class="doc-block" aria-labelledby="h-channels">
            <h2 id="h-channels">2. Four Settlement Channels</h2>
            <p>One deterministic engine (<code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code>) exposed through four independent settlement shells.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Status</th>
                    <th>Unit Price</th>
                    <th>Auth / Discovery</th>
                    <th>Best Fit</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td data-label="Channel">Stripe Prepaid Credits</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Unit Price" class="num-col">$0.0948–$0.1176</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Bearer ama_live_...</td>
                    <td class="is-block-mobile" data-label="Best Fit">Developers, SaaS backends, Claude/Cursor MCP</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Apify Standby PPE</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Unit Price" class="num-col">$0.1200</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Apify Actor Standby</td>
                    <td class="is-block-mobile" data-label="Best Fit">Apify Store workflows &amp; pay-per-event agents</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Monid Broker</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Unit Price" class="num-col">$0.1200</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">/monid-connector.json</td>
                    <td class="is-block-mobile" data-label="Best Fit">Managed agent tool discovery &amp; settlement</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">x402 Base USDC</td>
                    <td data-label="Status">${config.x402.enabled ? '<span class="status-live">■ Live</span>' : escHtml(x402Status)}</td>
                    <td data-label="Unit Price" class="num-col">$0.1200 USDC</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">HTTP 402 (${escHtml(config.x402.network)})</td>
                    <td class="is-block-mobile" data-label="Best Fit">Zero-signup autonomous crypto-wallet agents</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="faq" class="doc-block" aria-labelledby="h-faq">
            <h2 id="h-faq">3. Billing &amp; Key Claim FAQ</h2>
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
            <p>Built into server middleware &amp; golden test suite</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>POST /v1/cn-us-landed-cost (200)</span>
              <span class="contract-ok">1 credit</span>
            </div>
            <div class="contract-row">
              <span>400 / 401 / 402 / 429 / 503</span>
              <span class="contract-zero">$0.00</span>
            </div>
            <div class="contract-row">
              <span>GET /v1/account/balance</span>
              <span class="contract-zero">$0.00</span>
            </div>
            <div class="contract-row">
              <span>MCP tools/list &amp; /openapi.json</span>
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
            <h2 id="pricing-human-heading">Manual Browser Tool</h2>
            <p>Prefer an interactive browser calculator?</p>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="https://unitcostlab.com/tariff-margin" target="_blank" rel="noopener noreferrer">Tariff &amp; Margin Calc<span>unitcostlab.com</span></a></li>
            <li><a class="rail-link" href="/docs">Full API Docs<span>/docs</span></a></li>
            <li><a class="rail-link" href="/">Live Payload Inspector<span>/</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'Pricing & Settlement Channels — UnitCostLab Meta-API Studio',
    description:
      'Transparent prepaid Stripe credit packs ($10 / $49 / $199) and four settlement rails (Stripe, Apify PPE, Monid, x402 Base USDC) with strict zero-charge on errors.',
    canonicalPath: '/pricing',
    activeNav: 'pricing',
    jsonLdScript,
    mainHtml,
  });
}

export function renderCheckoutSuccessPage(runtime: AppRuntime, sessionIdParam = ''): string {
  const { config, htsStore } = runtime;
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
        ${renderSealSvg(`API-7501 · RECEIPT · NO-STORE`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">API Key Order Receipt</h1>
            <p class="stage-lead">Self-serve credential claim for UnitCostLab CN/HK → US Landed Cost Meta-API &amp; Remote MCP (<code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code>). Served with <code class="inline-code">Cache-Control: no-store</code>.</p>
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
            <p>Once claimed, your key is active immediately across both REST and Streamable HTTP <code class="inline-code">/mcp</code>.</p>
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
                  <span>POST /mcp</span>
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
                  <tr>
                    <th>Stage</th>
                    <th>HTTP Response</th>
                    <th>What Happens</th>
                  </tr>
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
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1 Spec<span>JSON</span></a></li>
            <li><a class="rail-link" href="/">Back to Studio<span>/</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'UnitCostLab API Key — Order Confirmed',
    description: 'Claim your UnitCostLab Meta-API key after Stripe Checkout.',
    canonicalPath: '/checkout/success',
    activeNav: 'checkout',
    jsonLdScript,
    mainHtml,
    extraScripts: `<script src="/assets/checkout.js?v=${escAttr(PORTAL_ASSET_VERSION)}" defer></script>`,
    noIndex: true,
  });
}
