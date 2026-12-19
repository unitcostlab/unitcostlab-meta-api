import { webGeo } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { PORTAL_ASSET_VERSION } from './assets.js';
import type { ComputedPortalPreset, PortalShowcaseData } from './presets.js';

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
      title: 'cURL · 4 Live REST Endpoints (1 API Key)',
      code: [
        `# #1 CN-US Landed Cost & Tariff (1 credit / $0.12)`,
        `curl -X POST ${baseUrl}/v1/cn-us-landed-cost \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" -H "Content-Type: application/json" \\`,
        `  -d '{"hts_code":"9503.00.0073","unit_fob_usd":2.4,"quantity":500,"etd_date":"2026-12-20"}'`,
        ``,
        `# #2 Packaging Fee-Cliff Optimizer (1 credit / $0.12)`,
        `curl -X POST ${baseUrl}/v1/packaging-fee-cliff \\`,
        `  -H "Authorization: Bearer ama_live_YOUR_KEY" -H "Content-Type: application/json" \\`,
        `  -d '{"length_cm":44.5,"width_cm":34,"height_cm":20.8,"unit_weight_kg":1.4,"annual_units":12000}'`,
      ].join('\n'),
    },
    mcp: {
      title: 'Remote MCP · All 4 Tools via Streamable HTTP (/mcp)',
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
        `const audit = await fetch('${baseUrl}/v1/china-supplier-audit', {`,
        `  method: 'POST',`,
        `  headers,`,
        `  body: JSON.stringify({`,
        `    supplier_name: 'Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.',`,
        `    city_or_address: 'Dongguan, Guangdong',`,
        `    product_category: 'molding',`,
        `  }),`,
        `}).then((r) => r.json());`,
        `console.log(audit.verdict, audit.sanctions_screening.status);`,
      ].join('\n'),
    },
    monid: {
      title: 'Monid Connector · 4-Tool Discovery & Settlement',
      code: [
        `# 1. Inspect 4-endpoint provider manifest (free)`,
        `curl -s ${baseUrl}/monid-connector.json`,
        ``,
        `# 2. Live Tools (billing_policy: charge_on_200_only):`,
        `# - calculate_cn_us_landed_cost  ($0.12 / 1 credit)`,
        `# - check_packaging_fee_cliff    ($0.12 / 1 credit)`,
        `# - check_us_product_compliance  ($0.12 / 1 credit)`,
        `# - audit_china_supplier         ($0.24 / 2 credits)`,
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
      <p class="footer-note">UnitCostLab Meta-API Studio · 4 Live APIs · USITC ${escHtml(htsMeta.releaseName)} (${escHtml(htsMeta.recordCount.toLocaleString('en-US'))} rows) · ${escHtml(runtime.sanctionsStore.totalEntries.toLocaleString('en-US'))} DHS/OFAC Records · Not a binding CBP ruling.</p>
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

export function renderHomePage(runtime: AppRuntime, showcase: PortalShowcaseData): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const origin = normalizeOrigin(base);
  const packs = resolvePacks(runtime);
  const presets = showcase.presets;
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

  const pkgSample = showcase.matrix.packaging;
  const compSample = showcase.matrix.compliance;
  const supSample = showcase.matrix.supplier;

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
      description:
        'Four deterministic CN/HK to US cross-border commerce Meta-APIs & Remote MCP tools: Landed Cost & Tariff (USITC 2026), Packaging Fee-Cliff Optimizer (2026 FBA/UPS/FedEx), US Product Compliance & CPSC eFiling Guard, and China Supplier Audit (DHS UFLPA / OFAC SDN + R13).',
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
          <p class="pack-meta">${escHtml(pk.credits.toLocaleString('en-US'))} credits · $${escHtml(pk.unitPrice)}/credit</p>
          <a class="${pk.isPrimary ? 'btn-primary' : 'btn-secondary'}" ${renderLinkAttrs(pk.href, pk.external)}>${escHtml(pk.ctaLabel)}</a>
        </div>`,
    )
    .join('\n        ');

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`API-7501 · 4 LIVE APIS · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">CN–US Trade Meta-API Studio</h1>
            <p class="stage-lead">Four deterministic US-China sourcing &amp; fulfillment APIs on one Remote MCP server: Landed Cost (<code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code>), 2026 FBA/UPS/FedEx Packaging Cliffs, July 2026 CPSC eFiling Guard, and China Supplier Sanctions Audit (${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} DHS/OFAC rows). HTTP 400/429/503 always $0.00.</p>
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
            <p>1 credit ($0.12) for #1–#3 · 2 credits ($0.24) for #4 · Instant <code class="inline-code">ama_live_</code> key</p>
          </div>
          <div class="pack-list">
            ${railPacksHtml}
          </div>
          <p class="rail-footnote">One credit balance covers all 4 REST endpoints and <code class="inline-code">/mcp</code>. <code class="inline-code">GET /v1/account/balance</code> is always free.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-mcp-heading">
          <div class="rail-card-head">
            <h2 id="rail-mcp-heading">Remote MCP Server</h2>
            <p>4 live tools on Streamable HTTP for Claude, Cursor &amp; agents</p>
          </div>
          <div class="mcp-url-box">
            <code id="mcp-endpoint-url">${escHtml(base)}/mcp</code>
            <button id="copy-mcp-url" type="button" class="btn-copy-dark" data-copy-btn data-copy="${escAttr(`${base}/mcp`)}" aria-label="Copy Remote MCP endpoint URL">Copy</button>
          </div>
          <p class="inspector-summary">Tools: <code class="inline-code">calculate_cn_us_landed_cost</code> · <code class="inline-code">check_packaging_fee_cliff</code> · <code class="inline-code">check_us_product_compliance</code> · <code class="inline-code">audit_china_supplier</code>.</p>
        </section>

        <section class="rail-card" aria-labelledby="rail-contract-heading">
          <div class="rail-card-head">
            <h2 id="rail-contract-heading">Zero-Charge Contract</h2>
            <p>Pre-validated before auth or payment gates</p>
          </div>
          <div class="contract-list">
            <div class="contract-row">
              <span>#1–#3 HTTP 200 OK</span>
              <span class="contract-ok">1 credit ($0.12)</span>
            </div>
            <div class="contract-row">
              <span>#4 Supplier Audit 200</span>
              <span class="contract-ok">2 credits ($0.24)</span>
            </div>
            <div class="contract-row">
              <span>HTTP 400 / 429 / 503</span>
              <span class="contract-zero">$0.00 (zero debit)</span>
            </div>
          </div>
          <ul class="rail-links">
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1 Spec<span>4 APIs</span></a></li>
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
          <h2 id="registry-heading">Meta-API 4-Flagship Live Product Matrix</h2>
          <span class="mono-meta">4 Live Production APIs · 1 Unified Credit Ledger · 4 Settlement Channels</span>
        </div>

        <div class="registry-matrix-grid">
          <article class="endpoint-card">
            <div>
              <div class="endpoint-top">
                <h3>#1 CN–US Landed Cost &amp; Tariff API</h3>
                <span class="status-live">■ LIVE · v1.1 · 1 credit ($${escHtml(config.endpointPriceUsd.toFixed(2))})</span>
              </div>
              <div class="endpoint-path">POST /v1/cn-us-landed-cost · MCP: calculate_cn_us_landed_cost</div>
              <p class="endpoint-desc">10-digit USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows), stacked MFN + Section 301 Lists 1–4A + Forced Labor <code class="inline-code">9903.05.31</code> + Section 232 (confirming IEEPA terminated), CBP FY2027 MPF/HMF, R03 HTS disambiguation question, and R04 transit tariff window alerts.</p>
              <div class="endpoint-proof">Live proof: 500× $2.40 FOB plush → $${escHtml(sum.landed_cost_per_unit_usd.toFixed(2))}/unit · ${escHtml(duty.effective_total_duty_pct.toFixed(1))}% duty · MPF $${escHtml(cbp.mpf_usd.toFixed(2))}</div>
            </div>
            <div class="endpoint-links">
              <a href="/docs#tool-landed-cost">Schema &amp; R03/R04</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div>
              <div class="endpoint-top">
                <h3>#2 Packaging Fee-Cliff Optimizer</h3>
                <span class="status-live">■ LIVE · v1.0 · 1 credit ($${escHtml(PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2))})</span>
              </div>
              <div class="endpoint-path">POST /v1/packaging-fee-cliff · MCP: check_packaging_fee_cliff</div>
              <p class="endpoint-desc">Detects 2026 US Amazon FBA size-tier jumps and UPS/FedEx Ground AHS ($29.50–$41) &amp; LPS ($205–$295) dimensional cliffs in &lt;50ms. Reverse-calculates exact millimeter carton trims with manufacturing bulge tolerance (default 2mm) and hard-blocks weight-locked false savings.</p>
              <div class="endpoint-proof">Live proof: 44.5×34×20.8 cm (1.4kg) → trim [${escHtml(pkgSample.output.best_action.trim_mm_by_axis?.join(', ') ?? '0')}] mm saves $${escHtml(pkgSample.output.best_action.savings_per_unit_usd.toFixed(2))}/unit ($${escHtml(pkgSample.output.best_action.annual_savings_usd.toLocaleString('en-US'))}/yr)</div>
              <details class="sample-details">
                <summary><span>Inspect Live Sample JSON (#2)</span><span>${escHtml(String(pkgSample.responseBytes))} B</span></summary>
                <div class="sample-details-body">
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/packaging-fee-cliff</span></div>
                    <pre class="is-compact">${escHtml(JSON.stringify(pkgSample.output, null, 2))}</pre>
                  </div>
                </div>
              </details>
            </div>
            <div class="endpoint-links">
              <a href="/docs#tool-packaging-cliff">Schema &amp; Rules</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div>
              <div class="endpoint-top">
                <h3>#3 US Product Compliance &amp; Recall Guard</h3>
                <span class="status-live">■ LIVE · v1.0 · 1 credit ($${escHtml(COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2))})</span>
              </div>
              <div class="endpoint-path">POST /v1/us-compliance-guard · MCP: check_us_product_compliance</div>
              <p class="endpoint-desc">Pre-listing compliance gate for Amazon US, TikTok Shop US, Shopify &amp; CBP import: mandatory July 8, 2026 CPSC eFiling determination, CPC/GCC/Reese’s Law/FCC/UN38.3/MoCRA document checklist with lab cost ranges, Amazon TCG false-positive toy appeal warnings, GTIN leading-zero check, and live CPSC recall screening.</p>
              <div class="endpoint-proof">Live proof: 14+ TCG box + magnets (UPC ${escHtml(compSample.output.upc_validation.normalized_upc ?? '')}) → eFiling ${escHtml(compSample.output.cpsc_efiling.status)} · ${escHtml(String(compSample.output.mandatory_documents.length))} docs · ${escHtml(String(compSample.output.channel_listing_warnings.length))} channel warning</div>
              <details class="sample-details">
                <summary><span>Inspect Live Sample JSON (#3)</span><span>${escHtml(String(compSample.responseBytes))} B</span></summary>
                <div class="sample-details-body">
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/us-compliance-guard</span></div>
                    <pre class="is-compact">${escHtml(JSON.stringify(compSample.output, null, 2))}</pre>
                  </div>
                </div>
              </details>
            </div>
            <div class="endpoint-links">
              <a href="/docs#tool-compliance-guard">Schema &amp; eFiling</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>

          <article class="endpoint-card">
            <div>
              <div class="endpoint-top">
                <h3>#4 China Supplier Sanctions &amp; R13 Audit</h3>
                <span class="status-live">■ LIVE · v1.0 · 2 credits ($${escHtml(config.supplierAudit.priceUsd.toFixed(2))})</span>
              </div>
              <div class="endpoint-path">POST /v1/china-supplier-audit · MCP: audit_china_supplier</div>
              <p class="endpoint-desc">&lt;5ms in-memory screening against ${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} official public-domain U.S. DHS UFLPA &amp; OFAC SDN federal records, GB 32100-2015 18-char USCC validator, factory vs. trader scoring across 14 China industrial belts, and the R13 proxy-export anti-false-negative protocol. Zero fabricated BOL rows.</p>
              <div class="endpoint-proof">Live proof: Dongguan Molding Factory → ${escHtml(supSample.output.sanctions_screening.status)} · USCC ${supSample.output.uscc_verification.checksum_valid ? 'VALID' : 'CHECK'} · ${escHtml(supSample.output.entity_profile.classification)} · R13 ${escHtml(supSample.output.export_verification.status)}</div>
              <details class="sample-details">
                <summary><span>Inspect Live Sample JSON (#4)</span><span>${escHtml(String(supSample.responseBytes))} B</span></summary>
                <div class="sample-details-body">
                  <div class="dark-slot">
                    <div class="dark-slot-bar"><span class="slot-accent">HTTP 200 SAMPLE</span><span>POST /v1/china-supplier-audit</span></div>
                    <pre class="is-compact">${escHtml(JSON.stringify(supSample.output, null, 2))}</pre>
                  </div>
                </div>
              </details>
            </div>
            <div class="endpoint-links">
              <a href="/docs#tool-supplier-audit">Schema &amp; R13</a>
              <a href="/openapi.json">OpenAPI 3.1</a>
            </div>
          </article>
        </div>

        <div class="channel-strip">
          <div class="channel-chip">
            <strong>Stripe Credits</strong>
            <span class="is-live-txt">■ Live ($0.095–$0.118/cr)</span>
          </div>
          <div class="channel-chip">
            <strong>Remote MCP</strong>
            <span class="is-live-txt">■ Live (4 tools on /mcp)</span>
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
    title: 'UnitCostLab Meta-API Studio — 4 US-China Trade, Packaging, Compliance & Supplier APIs',
    description:
      'Four deterministic CN/HK to US cross-border commerce Meta-APIs & Remote MCP tools: Landed Cost & Tariff (USITC 2026), 2026 FBA/UPS/FedEx Packaging Cliff Optimizer, 2026-07 CPSC eFiling Guard, and China Supplier Sanctions Audit.',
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
        name: PACKAGING_CLIFF_SEO_METADATA.mcpName,
        arguments: {
          length_cm: 44.5,
          width_cm: 34.0,
          height_cm: 20.8,
          unit_weight_kg: 1.4,
          annual_units: 12000,
        },
      },
    },
    null,
    2,
  );

  const mainHtml = `<div class="layout-grid">
      <section class="stage-col ledger-stage" data-subject aria-labelledby="page-h1">
        ${renderSealSvg(`API-7501 · 4-API SPEC · v1.1`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Reference (v1.1)</h1>
            <p class="stage-lead">Production reference for all four live REST endpoints, Streamable HTTP <code class="inline-code">/mcp</code>, and <code class="inline-code">GET /v1/account/balance</code>. Active datasets: USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> (${escHtml(htsStore.meta.recordCount.toLocaleString('en-US'))} rows) and federal sanctions <code class="inline-code">${escHtml(sanctionsStore.version)}</code> (${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} records).</p>
          </div>

          <section id="tool-landed-cost" class="doc-block" aria-labelledby="h-t1">
            <h2 id="h-t1">1. POST /v1/cn-us-landed-cost (1 credit · $0.12)</h2>
            <p>MCP: <code class="inline-code">calculate_cn_us_landed_cost</code>. Pass <code class="inline-code">hts_code</code> for instant Mode A local lookup (&lt;150ms) or <code class="inline-code">product_description</code> for Mode B FTS5 + LLM classification. Includes <strong>R03</strong> HTS disambiguation questions (<code class="inline-code">classification.disambiguation</code>) and optional <strong>R04</strong> transit tariff window risk via <code class="inline-code">etd_date</code> / <code class="inline-code">entry_date</code> (<code class="inline-code">YYYY-MM-DD</code>).</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Field">hts_code / product_description</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">6/8/10-digit HTS (Mode A) or 5–400 char description (Mode B)</td></tr>
                  <tr><td data-label="Field">unit_fob_usd / quantity</td><td class="is-half-mobile" data-label="Type">num / int</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">Positive unit FOB USD and integer quantity (1–10M)</td></tr>
                  <tr><td data-label="Field">origin_country / shipping_mode</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">CN | HK → US; express_air | air_freight | ocean_lcl | ocean_fcl</td></tr>
                  <tr><td data-label="Field">unit_weight_kg / carton_cm</td><td class="is-half-mobile" data-label="Type">num / obj</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Enables exact rate-card DIM vs actual weight comparison</td></tr>
                  <tr><td data-label="Field">etd_date / entry_date</td><td class="is-half-mobile" data-label="Type">YYYY-MM-DD</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">R04 19 CFR 141.68 transit tariff cutover &amp; exclusion window alerts</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="tool-packaging-cliff" class="doc-block" aria-labelledby="h-t2">
            <h2 id="h-t2">2. POST /v1/packaging-fee-cliff (1 credit · $0.12)</h2>
            <p>MCP: <code class="inline-code">check_packaging_fee_cliff</code>. Evaluates 2026 US Amazon FBA size tiers (Small Standard → Extra-Large) and 2026 UPS/FedEx Ground AHS/LPS/Over-Max penalties. Reverse-calculates millimeter carton reductions with <code class="inline-code">tolerance_mm</code> bulge safety and hard-guards against weight-locked false savings.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Field">length_cm, width_cm, height_cm</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">Cond.</td><td class="is-block-mobile" data-label="Notes">Or pass imperial length_in, width_in, height_in</td></tr>
                  <tr><td data-label="Field">unit_weight_kg / unit_weight_lb</td><td class="is-half-mobile" data-label="Type">number</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">Actual packaged unit weight; locks out unattainable lighter tiers</td></tr>
                  <tr><td data-label="Field">channels / zone / unit_price_usd</td><td class="is-half-mobile" data-label="Type">array/enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">amazon_fba_us, ups_ground, fedex_ground; zone 2 | 3_4 | 5_6 | 7_8; $25 default</td></tr>
                  <tr><td data-label="Field">tolerance_mm / min_inner_mm</td><td class="is-half-mobile" data-label="Type">num / obj</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Default 2mm bulge margin; optional {length, width, height} physical floor</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="tool-compliance-guard" class="doc-block" aria-labelledby="h-t3">
            <h2 id="h-t3">3. POST /v1/us-compliance-guard (1 credit · $0.12)</h2>
            <p>MCP: <code class="inline-code">check_us_product_compliance</code>. Checks mandatory July 8, 2026 CPSC eFiling Product Registry &amp; CBP PGA Message Set obligations, lists required certificates (CPC, GCC, Reese’s Law 16 CFR 1263, FCC Part 15, UN38.3, FDA Food Contact/MoCRA, Prop 65), detects Amazon TCG adult-collectible false-positive traps, validates GTIN/UPC preserving leading zeros, and screens CPSC recalls.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Field">product_description</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Yes</td><td class="is-block-mobile" data-label="Notes">5–400 chars product title/spec</td></tr>
                  <tr><td data-label="Field">upc / brand / model</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">8–14 digit string preserving leading zeros + GS1 Mod-10 check digit</td></tr>
                  <tr><td data-label="Field">hts_code / material_flags</td><td class="is-half-mobile" data-label="Type">str / arr</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Optional HTS + up to 9 material flags (includes magnets, button_battery, lithium_battery)</td></tr>
                  <tr><td data-label="Field">sales_channel / target_audience</td><td class="is-half-mobile" data-label="Type">enum</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">amazon_us | shopify_us | tiktok_shop_us | general_import</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="tool-supplier-audit" class="doc-block" aria-labelledby="h-t4">
            <h2 id="h-t4">4. POST /v1/china-supplier-audit (2 credits · $0.24)</h2>
            <p>MCP: <code class="inline-code">audit_china_supplier</code>. Performs &lt;5ms screening against official U.S. DHS UFLPA &amp; OFAC SDN snapshots (${escHtml(sanctionsStore.totalEntries.toLocaleString('en-US'))} records), GB 32100-2015 18-char USCC validation, factory vs. trader scoring across 14 China industrial clusters, and the <strong>R13</strong> proxy-export anti-false-negative protocol (zero fabricated BOL rows).</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Field</th><th>Type</th><th>Req</th><th>Default / Constraints</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Field">supplier_name / supplier_name_en</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">Yes / No</td><td class="is-block-mobile" data-label="Notes">Chinese or English legal name; supply English alias for optimal UFLPA/OFAC recall</td></tr>
                  <tr><td data-label="Field">uscc</td><td class="is-half-mobile" data-label="Type">string(18)</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">GB 32100-2015 18-char code; verified with modulo-31 checksum &amp; authority decoder</td></tr>
                  <tr><td data-label="Field">city_or_address / product_category</td><td class="is-half-mobile" data-label="Type">string</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Cross-checked against 14 China manufacturing belts &amp; office vs plant signals</td></tr>
                  <tr><td data-label="Field">provided_bol_count</td><td class="is-half-mobile" data-label="Type">int | null</td><td class="is-half-mobile" data-label="Req">No</td><td class="is-block-mobile" data-label="Notes">Optional caller BOL count; 0 triggers R13 proxy-export guidance instead of false rejection</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="error-contract" class="doc-block" aria-labelledby="h-errors">
            <h2 id="h-errors">5. Zero-Charge Contract &amp; Remote MCP</h2>
            <p>Zod validation runs before auth and payment gates on all four endpoints. Connect any MCP client to <code class="inline-code">${escHtml(base)}/mcp</code> with <code class="inline-code">Authorization: Bearer ama_live_...</code>. <code class="inline-code">tools/list</code> and <code class="inline-code">GET /v1/account/balance</code> are always $0.00.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Status</th><th>Error Codes</th><th>Charge</th><th>Behavior</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Status">200 OK</td><td class="is-block-mobile" data-label="Error Codes">—</td><td data-label="Charge" class="num-col">1 or 2 credits</td><td class="is-block-mobile" data-label="Behavior">Atomic post-computation debit (#1–#3 = 1cr, #4 = 2cr)</td></tr>
                  <tr><td data-label="Status">400 / 401 / 402</td><td class="is-block-mobile" data-label="Error Codes">VALIDATION_ERROR, HTS_NOT_FOUND, AUTH_REQUIRED, INSUFFICIENT_CREDITS</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Rejected before or without credit debit</td></tr>
                  <tr><td data-label="Status">413 / 429 / 503</td><td class="is-block-mobile" data-label="Error Codes">PAYLOAD_TOO_LARGE, RATE_LIMIT_EXCEEDED, BUDGET_GUARD_TRIPPED</td><td data-label="Charge" class="num-col">$0.00</td><td class="is-block-mobile" data-label="Behavior">Zero charge; includes Retry-After on 429</td></tr>
                </tbody>
              </table>
            </div>
            <div class="payload-grid">
              <div class="dark-slot">
                <div class="dark-slot-bar"><span class="slot-accent">POST /mcp · JSON-RPC 2.0</span><span>4 Live Tools</span></div>
                <pre class="is-compact">${escHtml(mcpCallJson)}</pre>
              </div>
              <div class="dark-slot">
                <div class="dark-slot-bar"><span class="slot-accent">GET /v1/account/balance</span><span>Always $0.00</span></div>
                <pre class="is-compact">${escHtml(`curl -s ${base}/v1/account/balance \\\n  -H "Authorization: Bearer ama_live_YOUR_KEY"\n\n# Response:\n{\n  "key_prefix": "ama_live_...",\n  "credits_remaining": 84,\n  "total_purchased": 85,\n  "total_consumed": 1\n}`)}</pre>
              </div>
            </div>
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
            <li><a class="rail-link" href="#tool-landed-cost">1. Landed Cost (v1.1)<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-packaging-cliff">2. Packaging Cliff<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-compliance-guard">3. US Compliance Guard<span>1 cr</span></a></li>
            <li><a class="rail-link" href="#tool-supplier-audit">4. China Supplier Audit<span>2 cr</span></a></li>
            <li><a class="rail-link" href="#error-contract">5. Zero-Charge &amp; MCP<span>/mcp</span></a></li>
          </ul>
        </section>

        <section class="rail-card" aria-labelledby="docs-buy-heading">
          <div class="rail-card-head">
            <h2 id="docs-buy-heading">Get an API Key</h2>
            <p>One key works across all 4 APIs &amp; /mcp</p>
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
            <li><a class="rail-link" href="/openapi.json">OpenAPI 3.1<span>4 APIs</span></a></li>
            <li><a class="rail-link" href="/monid-connector.json">Monid Connector<span>JSON</span></a></li>
            <li><a class="rail-link" href="/.well-known/webmcp.json">WebMCP Manifest<span>6 Tools</span></a></li>
            <li><a class="rail-link" href="/llms.txt">LLMs Index<span>TEXT</span></a></li>
          </ul>
        </section>
      </aside>
    </div>`;

  return renderShell({
    runtime,
    title: 'API Reference — UnitCostLab 4-Tool Meta-API Studio',
    description:
      'Complete REST and Streamable HTTP MCP reference for CN-US Landed Cost, Packaging Fee-Cliff Optimizer, US Product Compliance Guard, and China Supplier Sanctions Audit.',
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
      'No. Input validation runs before auth and payment gates on all four endpoints, and credit debiting is strictly post-200. Every 400, 401, 402, 413, 429, and 503 response costs $0.00.',
  },
  {
    question: 'How many credits does each of the four live endpoints consume?',
    answer:
      'CN-US Landed Cost, Packaging Fee-Cliff Optimizer, and US Product Compliance Guard cost 1 credit ($0.12 list) per HTTP 200 call. China Supplier Sanctions & R13 Audit costs 2 credits ($0.24 list) per HTTP 200 call.',
  },
  {
    question: 'Does one API key work across all 4 REST endpoints and Remote MCP (/mcp)?',
    answer:
      'Yes. Pass Authorization: Bearer ama_live_... to any of the four /v1/* endpoints or to POST /mcp. Checking tools/list and GET /v1/account/balance is always free.',
  },
  {
    question: 'Do prepaid credits expire or require a monthly subscription?',
    answer:
      'No subscription and no forced monthly expiry. Buy a one-time pack ($10 = 85 credits, $49 = 460 credits, or $199 = 2,100 credits) and claim your sealed key immediately at /checkout/success.',
  },
  {
    question: 'What is the status of x402 Base USDC per-call payment?',
    answer:
      'The x402 HTTP 402 middleware (eip155:8453 USDC $0.12 for #1–#3, $0.24 for #4, with Bazaar discovery) is built in and activates automatically whenever X402_ENABLED=true and a Base payout wallet is configured.',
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
            <li>All 4 REST APIs &amp; Remote MCP (<code class="inline-code">/mcp</code>)</li>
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
        ${renderSealSvg(`API-7501 · $0.12/CR · 400/503=$0`)}
        <div class="ledger-inner">
          <div class="stage-head">
            <h1 id="page-h1">Meta-API Pricing</h1>
            <p class="stage-lead">One prepaid credit balance covers all four live cross-border APIs and Remote MCP. Charged strictly on verified <code class="inline-code">HTTP 200</code> results — zero subscriptions, zero hidden seats.</p>
          </div>

          <section id="packs" class="doc-block" aria-labelledby="h-packs">
            <div class="section-bar">
              <h2 id="h-packs">1. Prepaid Credit Packs</h2>
              <span class="mono-meta">List Rate $0.12 / credit · Save up to 21%</span>
            </div>
            <div class="pricing-packs-grid">
              ${packCardsHtml}
            </div>
          </section>

          <section id="endpoint-rates" class="doc-block" aria-labelledby="h-rates">
            <h2 id="h-rates">2. Credit Consumption Across All 4 Live APIs</h2>
            <p>Shared ledger across REST and <code class="inline-code">/mcp</code> backed by USITC <code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code> and official DHS/OFAC snapshots.</p>
            <div class="table-wrap">
              <table class="ledger-table">
                <thead>
                  <tr><th>Endpoint</th><th>MCP Tool</th><th>Credits</th><th>List Rate</th><th>Scale Effective</th></tr>
                </thead>
                <tbody>
                  <tr><td data-label="Endpoint">POST /v1/cn-us-landed-cost</td><td class="is-block-mobile" data-label="MCP Tool">calculate_cn_us_landed_cost</td><td data-label="Credits" class="num-col">1</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml(scaleUnit.toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/packaging-fee-cliff</td><td class="is-block-mobile" data-label="MCP Tool">check_packaging_fee_cliff</td><td data-label="Credits" class="num-col">1</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml(scaleUnit.toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/us-compliance-guard</td><td class="is-block-mobile" data-label="MCP Tool">check_us_product_compliance</td><td data-label="Credits" class="num-col">1</td><td data-label="List Rate" class="num-col">$0.12</td><td data-label="Scale Effective" class="num-col">$${escHtml(scaleUnit.toFixed(4))}</td></tr>
                  <tr><td data-label="Endpoint">POST /v1/china-supplier-audit</td><td class="is-block-mobile" data-label="MCP Tool">audit_china_supplier</td><td data-label="Credits" class="num-col">2</td><td data-label="List Rate" class="num-col">$0.24</td><td data-label="Scale Effective" class="num-col">$${escHtml((scaleUnit * 2).toFixed(4))}</td></tr>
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
                    <td data-label="Credit Rate" class="num-col">$0.0948–$0.1176</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Bearer ama_live_...</td>
                    <td class="is-block-mobile" data-label="Best Fit">Developers, SaaS backends, Claude/Cursor MCP</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Apify Standby PPE</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Credit Rate" class="num-col">$0.1200</td>
                    <td class="is-block-mobile" data-label="Auth / Discovery">Apify Actor Standby</td>
                    <td class="is-block-mobile" data-label="Best Fit">Apify Store workflows &amp; pay-per-event agents</td>
                  </tr>
                  <tr>
                    <td data-label="Channel">Monid Broker</td>
                    <td data-label="Status"><span class="status-live">■ Live</span></td>
                    <td data-label="Credit Rate" class="num-col">$0.1200</td>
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
              <span>#1–#3 (HTTP 200)</span>
              <span class="contract-ok">1 credit</span>
            </div>
            <div class="contract-row">
              <span>#4 Supplier Audit (200)</span>
              <span class="contract-ok">2 credits</span>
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
      'Transparent prepaid Stripe credit packs ($10 / $49 / $199) covering all 4 live US-China trade APIs and Remote MCP with strict zero-charge on errors.',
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
            <p class="stage-lead">Self-serve credential claim for all four UnitCostLab Meta-APIs &amp; Remote MCP (<code class="inline-code">${escHtml(htsStore.meta.releaseName)}</code>). Served with <code class="inline-code">Cache-Control: no-store</code>.</p>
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
            <p>Once claimed, your key is active immediately across all 4 REST endpoints and Streamable HTTP <code class="inline-code">/mcp</code>.</p>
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
                  <span>POST /mcp (4 tools)</span>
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
