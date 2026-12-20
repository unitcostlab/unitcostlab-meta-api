import { createHash } from 'node:crypto';
import { PORTAL_VERSION } from './discovery.js';

export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">
  <rect width="32" height="32" fill="#211C17"/>
  <rect x="3" y="3" width="26" height="26" fill="none" stroke="#9E8F78" stroke-width="1.5"/>
  <rect x="6" y="6" width="20" height="20" fill="none" stroke="#E88B28" stroke-width="1"/>
  <path d="M9 10h3v10h4V10h3v13H9z" fill="#FAF6EE"/>
  <rect x="21" y="19" width="3" height="4" fill="#A85305"/>
</svg>`;

export function renderOgCard(toolCount: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#F3EDE2"/>
  <rect x="28" y="28" width="1144" height="574" fill="#FAF6EE" stroke="#211C17" stroke-width="3"/>
  <rect x="38" y="38" width="1124" height="554" fill="none" stroke="#9E8F78" stroke-width="1.5"/>
  <rect x="38" y="38" width="1124" height="82" fill="#211C17"/>
  <rect x="38" y="120" width="1124" height="4" fill="#A85305"/>
  <rect x="72" y="67" width="20" height="20" fill="#A85305" stroke="#E88B28" stroke-width="2"/>
  <text x="108" y="85" fill="#FAF6EE" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif" font-size="24" font-weight="700" letter-spacing="0.5">UNITCOSTLAB META-API STUDIO · v${PORTAL_VERSION}</text>
  <rect x="742" y="57" width="388" height="42" fill="#E8DFCF" stroke="#9E8F78" stroke-width="1.5"/>
  <rect x="758" y="72" width="12" height="12" fill="#145E41"/>
  <text x="782" y="83" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700">UCL-SPEC · ${toolCount} LIVE APIS · 400/503=$0</text>
  <text x="72" y="180" fill="#1F1A15" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif" font-size="44" font-weight="700">UnitCostLab Meta-API Studio</text>
  <text x="72" y="218" fill="#52483D" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif" font-size="21">${toolCount} Deterministic REST &amp; Remote MCP APIs ($0.03–$0.24) · Trade, Compliance, DevSecOps &amp; Web Intel</text>
  <line x1="72" y1="238" x2="1128" y2="238" stroke="#CEC3B0" stroke-width="1.5"/>
  <rect x="72" y="254" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="84" y="278" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#1 · TRADE · 12 CR ($0.12)</text>
  <text x="84" y="302" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/cn-us-landed-cost</text>
  <text x="84" y="322" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">USITC HTSUS &amp; AD/CVD</text>
  <rect x="340" y="254" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="352" y="278" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#2 · LOGISTICS · 12 CR ($0.12)</text>
  <text x="352" y="302" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/packaging-fee-cliff</text>
  <text x="352" y="322" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">FBA / UPS / FedEx Trim</text>
  <rect x="608" y="254" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="620" y="278" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#3 · PRODUCT QA · 12 CR ($0.12)</text>
  <text x="620" y="302" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/us-compliance-guard</text>
  <text x="620" y="322" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">CPSC eFiling &amp; Linter</text>
  <rect x="876" y="254" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="888" y="278" fill="#A85305" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#4 · SUPPLIER · 24 CR ($0.24)</text>
  <text x="888" y="302" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/china-supplier-audit</text>
  <text x="888" y="322" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">UFLPA / OFAC &amp; USCC</text>
  <rect x="72" y="344" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="84" y="368" fill="#A85305" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#5 · LABS · 24 CR ($0.24)</text>
  <text x="84" y="392" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/cert-lab-verify</text>
  <text x="84" y="412" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">openFDA / UL / FCC Lab</text>
  <rect x="340" y="344" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="352" y="368" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#6 · HR LAW · 12 CR ($0.12)</text>
  <text x="352" y="392" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="700">/v1/us-job-posting-compliance</text>
  <text x="352" y="412" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">US Pay Law &amp; Board Drift</text>
  <rect x="608" y="344" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="620" y="368" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#7 · RETAIL · 12 CR ($0.12)</text>
  <text x="620" y="392" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="700">/v1/promo-price-compliance</text>
  <text x="620" y="412" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">EU Omnibus / DMCC / FTC</text>
  <rect x="876" y="344" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="888" y="368" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#8 · MOBILE · 12 CR ($0.12)</text>
  <text x="888" y="392" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/app-sdk-privacy-diff</text>
  <text x="888" y="412" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">iOS xcprivacy &amp; Play Diff</text>
  <rect x="72" y="434" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="84" y="458" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#9 · SOURCING · 3 CR ($0.03)</text>
  <text x="84" y="482" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/max-fob-reverse-calc</text>
  <text x="84" y="502" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">Reverse Max FOB &amp; MOQ</text>
  <rect x="340" y="434" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="352" y="458" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#10 · B2B RISK · 8 CR ($0.08)</text>
  <text x="352" y="482" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="700">/v1/entity-domain-consistency</text>
  <text x="352" y="502" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">RDAP / DNS / Payee Audit</text>
  <rect x="608" y="434" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="620" y="458" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#11 · DEVSECOPS · 4 CR ($0.04)</text>
  <text x="620" y="482" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="700">/v1/oss-package-health-audit</text>
  <text x="620" y="502" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">npm/PyPI OSV &amp; License</text>
  <rect x="876" y="434" width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
  <text x="888" y="458" fill="#145E41" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700">#12 · E-COMM · 5 CR ($0.05)</text>
  <text x="888" y="482" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">/v1/shopify-catalog-diff</text>
  <text x="888" y="502" fill="#52483D" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12">Stateless Storefront Diff</text>
  <rect x="72" y="528" width="1056" height="44" fill="#E8DFCF" stroke="#9E8F78" stroke-width="1"/>
  <text x="90" y="556" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700">api.unitcostlab.com  ·  $0.01/Credit · ${toolCount} Live APIs  ·  Stripe Credits · Remote MCP (/mcp) · Apify PPE · Monid · x402</text>
</svg>`;
}

export const PORTAL_CSS = `:root {
  --bg-sand: #F3EDE2;
  --bg-sheet: #FAF6EE;
  --bg-kraft: #E8DFCF;
  --bg-ink-bar: #211C17;
  --ink: #1F1A15;
  --ink-muted: #52483D;
  --amber: #A85305;
  --amber-deep: #8C4303;
  --amber-ink: #D97706;
  --amber-bright: #E88B28;
  --green: #145E41;
  --claret: #8D173A;
  --rule: #CEC3B0;
  --rule-strong: #9E8F78;
  --white: #FFFFFF;

  --fs-display: 30px;
  --fs-kpi: 22px;
  --fs-sub: 18px;
  --fs-body: 16px;
  --fs-meta: 13px;

  --font-display: "DIN Alternate", "Bahnschrift", ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif;
  --font-body: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  overflow-x: clip;
  background-color: var(--bg-sand);
  color: var(--ink);
  font-family: var(--font-body);
  font-size: var(--fs-body);
  line-height: 1.5;
  -webkit-text-size-adjust: 100%;
}

a {
  color: var(--amber-deep);
  text-decoration: underline;
  text-underline-offset: 2px;
}

a:hover {
  color: var(--ink);
}

a:focus-visible,
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
summary:focus-visible {
  outline: 2px solid var(--amber);
  outline-offset: 2px;
}

h1, h2, h3, h4, p, ul, ol, dl, dd, pre, figure {
  margin: 0;
}

dd {
  margin-inline-start: 0;
}

details:not([open]) > :not(summary) {
  display: none;
}

h1 {
  font-family: var(--font-display);
  font-size: var(--fs-display);
  line-height: 1.16;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--ink);
}

h2, h3, h4 {
  font-family: var(--font-body);
  font-size: var(--fs-sub);
  line-height: 1.3;
  font-weight: 700;
  color: var(--ink);
}

p, li, dt, dd, label, summary {
  font-size: var(--fs-body);
  color: var(--ink);
}

code, pre, table, th, td {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  font-variant-numeric: tabular-nums;
}

button, input, select, textarea {
  font-family: var(--font-body);
  font-size: var(--fs-body);
  color: var(--ink);
}

.is-hidden,
.field.is-hidden {
  display: none;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  padding: 10px 14px;
  font-size: var(--fs-body);
  text-decoration: none;
  z-index: 20;
}

.skip-link:focus {
  left: 12px;
  top: 8px;
  outline: 2px solid var(--amber-bright);
  outline-offset: 2px;
}

/* --- Static Charcoal Specification Topbar (0 sticky overlap) --- */
.topbar {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border-bottom: 2px solid var(--amber);
}

.topbar-inner {
  max-width: 1380px;
  margin: 0 auto;
  padding: 6px 24px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  color: var(--bg-sheet);
  text-decoration: none;
  font-size: var(--fs-body);
  font-weight: 700;
  letter-spacing: 0.01em;
}

.brand-link:hover {
  color: var(--amber-bright);
}

.brand-mark {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 2px solid var(--amber-bright);
  background-color: var(--amber);
  flex-shrink: 0;
}

.top-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  color: var(--bg-kraft);
  text-decoration: none;
  font-size: var(--fs-body);
  font-weight: 500;
  border-bottom: 2px solid transparent;
  transition: color 0.14s ease, border-color 0.14s ease;
}

.nav-link:hover {
  color: var(--bg-sheet);
  border-bottom-color: var(--amber-bright);
}

.nav-link.is-current {
  color: var(--bg-sheet);
  font-weight: 700;
  border-bottom-color: var(--amber-bright);
}

.topbar a:focus-visible,
.dark-slot a:focus-visible,
.dark-slot button:focus-visible {
  outline: 2px solid var(--amber-bright);
  outline-offset: 2px;
}

/* --- Main Orthogonal 68:32 Shell --- */
.shell {
  max-width: 1380px;
  margin: 0 auto;
  padding: 18px 24px 30px;
}

.layout-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 0.8fr);
  gap: 20px;
  align-items: start;
}

.stage-col,
.rail-col {
  min-width: 0;
}

/* --- Double-Border Engineering Specification Stage ([data-subject]) --- */
.ledger-stage {
  position: relative;
  background-color: var(--bg-sheet);
  border: 2px solid var(--rule-strong);
  padding: 3px;
}

.ledger-inner {
  border: 1px solid var(--rule);
  padding: 18px 22px 20px;
  background-color: var(--bg-sheet);
}

/* Single Controlled Geometric Break: UCL-SPEC Seal biting top seam (-10px) */
.seal-spec {
  position: absolute;
  top: -10px;
  right: 18px;
  width: 268px;
  height: 32px;
  pointer-events: none;
  display: block;
}

.stage-head {
  padding-right: 282px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--rule);
}

.stage-lead {
  margin-top: 8px;
  font-size: var(--fs-body);
  color: var(--ink-muted);
  max-width: 74ch;
}

.inline-code {
  background-color: var(--bg-kraft);
  color: var(--ink);
  padding: 1px 5px;
  border: 1px solid var(--rule);
  border-radius: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  overflow-wrap: anywhere;
}

/* --- Unified Multi-API Live Workbench --- */
.inspector-section {
  margin-top: 14px;
}

.section-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
  margin-bottom: 10px;
}

.meta-text {
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.mono-meta {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.preset-picker-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.preset-quick-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-select-wrap {
  flex: 1 1 220px;
  min-width: 0;
}

.preset-select {
  width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
}

.preset-select:hover {
  border-color: var(--ink);
}

.preset-btn {
  min-height: 44px;
  padding: 7px 11px;
  background-color: var(--bg-kraft);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease;
}

.preset-btn:hover {
  border-color: var(--ink);
  background-color: var(--bg-sand);
}

.preset-btn.is-active {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border-color: var(--bg-ink-bar);
}

.inspector-box {
  border: 1px solid var(--rule-strong);
  background-color: var(--white);
  padding: 14px 16px;
}

.inspector-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 14px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--rule);
}

.inspector-summary {
  margin-top: 8px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

/* 4-cell KPI Readout Strip */
.kpi-strip {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.kpi-cell {
  background-color: var(--bg-sheet);
  border: 1px solid var(--rule);
  padding: 9px 11px;
  min-width: 0;
}

.kpi-label {
  display: block;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  margin-bottom: 2px;
}

.kpi-val {
  display: block;
  font-family: var(--font-display);
  font-size: var(--fs-kpi);
  line-height: 1.15;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.kpi-val.is-green {
  color: var(--green);
}

.kpi-val.is-claret {
  color: var(--claret);
}

.kpi-sub {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

/* Native SVG Stacked Composition Ruler */
.ruler-box {
  margin-top: 10px;
  padding: 9px 12px;
  background-color: var(--bg-sheet);
  border: 1px solid var(--rule);
}

.ruler-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  margin-bottom: 6px;
}

.cost-ruler-svg {
  display: block;
  width: 100%;
  height: 36px;
}

.ruler-legend {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  list-style: none;
  padding: 0;
}

.ruler-legend li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  flex-shrink: 0;
}

.swatch-fob { background-color: var(--ink-muted); }
.swatch-duty { background-color: var(--amber); }
.swatch-fees { background-color: var(--claret); }
.swatch-freight { background-color: var(--green); }

/* Single Callout Banner inside Inspector */
.proof-callout {
  margin-top: 10px;
  padding: 9px 12px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule-strong);
  border-left: 3px solid var(--green);
  font-size: var(--fs-meta);
  color: var(--ink);
}

.proof-callout strong {
  color: var(--green);
}

.proof-callout.is-alert {
  border-left-color: var(--claret);
}

.proof-callout.is-alert strong {
  color: var(--claret);
}

.compliance-strip {
  margin-top: 8px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  overflow-wrap: anywhere;
}

.compliance-strip .flag-tag {
  font-family: var(--font-mono);
  color: var(--claret);
  font-weight: 700;
}

/* Request / Response Split Dark Inspection Slots */
.payload-grid {
  margin-top: 10px;
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  gap: 10px;
  align-items: start;
}

.payload-grid.is-receipt {
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  align-items: start;
}

.payload-grid.is-equal {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
}

.payload-grid.is-equal .dark-slot {
  display: flex;
  flex-direction: column;
}

.payload-grid.is-equal .dark-slot pre {
  flex: 1 1 auto;
}

.dark-slot {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border: 1px solid var(--ink);
  border-radius: 2px;
  min-width: 0;
}

.dark-slot-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--ink-muted);
  color: var(--bg-kraft);
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
}

.dark-slot-bar > span:last-child {
  max-width: 100%;
  overflow-wrap: anywhere;
}

.dark-slot-bar .slot-accent {
  color: var(--amber-bright);
  font-weight: 700;
}

.dark-slot pre {
  margin: 0;
  padding: 10px 12px;
  color: var(--bg-sheet);
  background-color: var(--bg-ink-bar);
  color-scheme: dark;
  scrollbar-color: #9E8F78 #211C17;
  scrollbar-width: thin;
  overflow: auto;
  max-height: 230px;
  line-height: 1.45;
  white-space: pre;
}

.dark-slot pre.is-compact {
  max-height: 195px;
}

/* Code Snippet Tabs */
.snippet-block {
  margin-top: 12px;
  border: 1px solid var(--rule-strong);
  background-color: var(--bg-sheet);
  padding: 12px 14px;
}

.tab-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.tab-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tab-btn {
  min-height: 44px;
  min-width: 64px;
  padding: 8px 12px;
  background-color: var(--bg-kraft);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease;
}

.tab-btn:hover {
  background-color: var(--bg-sand);
}

.tab-btn.is-active {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border-color: var(--bg-ink-bar);
}

.btn-copy {
  min-width: 44px;
  min-height: 44px;
  padding: 8px 14px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--ink);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease;
}

.btn-copy:hover {
  background-color: var(--bg-kraft);
}

.btn-copy-dark {
  min-width: 56px;
  min-height: 44px;
  padding: 6px 12px;
  background-color: var(--bg-ink-bar);
  color: var(--amber-bright);
  border: 1px solid var(--amber-bright);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
}

.btn-copy-dark:hover {
  background-color: var(--ink);
  color: var(--bg-sheet);
}

/* Collapsible Multi-Endpoint Live Key Try-It Form */
.try-panel {
  margin-top: 12px;
  border: 1px solid var(--rule-strong);
  background-color: var(--bg-kraft);
}

.try-panel summary {
  min-height: 44px;
  padding: 10px 14px;
  cursor: pointer;
  font-weight: 700;
  color: var(--ink);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.try-body {
  padding: 14px;
  background-color: var(--bg-sheet);
  border-top: 1px solid var(--rule);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.field.is-wide {
  grid-column: 1 / -1;
}

.field label {
  font-size: var(--fs-meta);
  font-weight: 600;
  color: var(--ink-muted);
}

.field input,
.field select {
  width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-size: var(--fs-body);
}

.field textarea {
  width: 100%;
  min-height: 132px;
  padding: 10px 12px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-body);
  line-height: 1.45;
  resize: vertical;
}

.field input::placeholder,
.field textarea::placeholder {
  color: var(--ink-muted);
}

.try-actions {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.try-status {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.quote-pricing {
  border-block: 1px solid var(--rule);
}

.quote-pricing summary {
  padding-inline: 0;
  display: list-item;
}

.quote-pricing .form-grid {
  margin-bottom: 12px;
}

.quote-decision:not(:empty) {
  margin: 10px 0 0;
  padding: 10px 12px;
  border-left: 3px solid var(--green);
  background-color: var(--bg-sheet);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.quote-decision.is-alert {
  border-left-color: var(--claret);
}

.quote-decision strong, .quote-decision small {
  display: block;
}

.quote-decision strong {
  font-size: var(--fs-sub);
  color: var(--green);
}

.quote-decision.is-alert strong {
  color: var(--claret);
}

.quote-decision small {
  margin-top: 6px;
  color: var(--ink-muted);
  font-size: var(--fs-meta);
}

.quote-decision dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, auto);
  gap: 4px 12px;
  padding-top: 8px;
  margin: 8px 0 0;
  border-top: 1px solid var(--rule);
}

.quote-decision dd {
  text-align: right;
  font-weight: 600;
  margin: 0;
}

.quote-decision .package-actions {
  grid-template-columns: minmax(0, 1fr) fit-content(45%);
}

.quote-decision .lowest {
  color: var(--green);
  font-weight: 600;
}

.try-body .field input:disabled {
  background: var(--bg-kraft);
  color: var(--ink-muted);
}

.try-body .field input, .try-body .field select {
  min-width: 0;
  font-size: var(--fs-body);
}

#live-quote-fields {
  margin-top: 10px;
}

#freight-note {
  margin: 10px 0;
}

.try-output {
  margin-top: 10px;
}

/* --- Active API Catalog (Dual Domain Groups · Zero-Orphan Asymmetric Grids) --- */
.registry-band {
  margin-top: 18px;
}

.catalog-group-heading {
  margin-top: 18px;
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--rule);
  font-size: var(--fs-sub);
  color: var(--ink);
}

.catalog-group-heading.is-first {
  margin-top: 6px;
}

.registry-matrix-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}

.endpoint-card {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  background-color: var(--white);
  border: 2px solid var(--ink);
  padding: 14px 16px;
  min-width: 0;
}

.endpoint-lead {
  grid-column: 1 / -1;
  border-left: 4px solid var(--amber);
}

.endpoint-top {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.status-live {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  font-weight: 700;
  color: var(--green);
}

.endpoint-path {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule);
  padding: 5px 10px;
  white-space: normal;
  overflow-wrap: anywhere;
}

.endpoint-mcp {
  color: var(--ink-muted);
}

.endpoint-summary-line {
  margin-top: 8px;
  font-size: var(--fs-meta);
  line-height: 1.45;
  color: var(--ink-muted);
}

.endpoint-foot {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  border-top: 1px solid var(--rule);
}

.endpoint-route {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.endpoint-action {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  font-size: var(--fs-body);
  font-weight: 700;
  white-space: nowrap;
}

.sample-details {
  margin-top: 8px;
  border: 1px solid var(--rule-strong);
  background-color: var(--bg-sheet);
}

.sample-details summary {
  min-height: 44px;
  padding: 8px 12px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  font-weight: 700;
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sample-details-body {
  padding: 10px;
  border-top: 1px solid var(--rule);
  background-color: var(--white);
}

.endpoint-links {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
}

.endpoint-links a {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  font-size: var(--fs-body);
  font-weight: 600;
}

.channel-strip {
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.channel-chip {
  background-color: var(--bg-sheet);
  border: 1px solid var(--rule);
  padding: 8px 10px;
  min-width: 0;
}

.channel-chip strong {
  display: block;
  font-size: var(--fs-meta);
  color: var(--ink);
}

.channel-chip span {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.channel-chip .is-live-txt {
  color: var(--green);
  font-weight: 700;
}

/* --- Right Rail (32%) --- */
.rail-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.rail-card {
  background-color: var(--bg-sheet);
  border: 1px solid var(--rule-strong);
  padding: 14px 16px;
}

.rail-card-head {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 10px;
}

.rail-card-head p {
  margin-top: 4px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.pack-row {
  background-color: var(--white);
  border: 1px solid var(--rule);
  padding: 10px 12px;
}

.pack-row.is-primary-pack {
  border: 2px solid var(--amber);
  background-color: var(--white);
}

.pack-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.pack-name {
  font-size: var(--fs-body);
  font-weight: 700;
  color: var(--ink);
}

.price-val {
  font-family: var(--font-display);
  font-size: var(--fs-kpi);
  line-height: 1.1;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.pack-meta {
  margin-top: 4px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

/* Sole Solid Primary CTA per Screen (#A85305) */
.btn-primary {
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 44px;
  padding: 9px 14px;
  background-color: var(--amber);
  color: var(--white);
  border: 2px solid var(--amber);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.btn-primary:hover {
  background-color: var(--amber-deep);
  border-color: var(--amber-deep);
  color: var(--white);
}

/* Secondary Outline CTA (Growth, Scale, Form Actions) */
.btn-secondary {
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 44px;
  padding: 9px 14px;
  background-color: var(--bg-sheet);
  color: var(--ink);
  border: 2px solid var(--ink);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.btn-secondary:hover {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
}

.btn-inline {
  width: auto;
  margin-top: 0;
  padding: 9px 18px;
}

.mcp-url-box {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border: 1px solid var(--ink);
  padding: 8px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mcp-url-box code {
  color: var(--amber-bright);
  overflow-x: auto;
  white-space: nowrap;
}

.contract-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
  margin-bottom: 10px;
}

.contract-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule);
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
}

.contract-ok {
  color: var(--green);
  font-weight: 700;
}

.contract-zero {
  color: var(--claret);
  font-weight: 700;
}

.rail-links {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rail-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 44px;
  padding: 6px 0;
  border-bottom: 1px solid var(--rule);
  color: var(--amber-deep);
  text-decoration: none;
  font-size: var(--fs-body);
  font-weight: 600;
}

.rail-link:hover {
  color: var(--ink);
}

.rail-link span {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  font-weight: 400;
  flex-shrink: 0;
}

/* --- Tables & Docs Sections (Docs & Pricing) --- */
.doc-block {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--rule);
}

.doc-block:first-of-type {
  margin-top: 12px;
  padding-top: 0;
  border-top: 0;
}

.doc-block p {
  margin-top: 6px;
  color: var(--ink-muted);
}

.doc-domain-meta {
  margin-top: 4px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.geo-summary {
  margin-top: 12px;
  padding: 10px 12px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule);
  font-size: var(--fs-meta);
  line-height: 1.44;
  color: var(--ink);
}

.table-wrap {
  margin-top: 8px;
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--rule-strong);
  background-color: var(--white);
}

.ledger-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  min-width: 540px;
}

.ledger-table th {
  background-color: var(--bg-kraft);
  color: var(--ink);
  font-weight: 700;
  padding: 8px 10px;
  border-bottom: 1px solid var(--rule-strong);
  white-space: nowrap;
}

.ledger-table td {
  padding: 7px 10px;
  border-bottom: 1px solid var(--rule);
  color: var(--ink);
  vertical-align: top;
}

.ledger-table tr:last-child td {
  border-bottom: 0;
}

.num-col {
  text-align: right;
  white-space: nowrap;
}

/* --- Pricing Packs Asymmetric Ledger Grid --- */
.pricing-packs-grid {
  margin-top: 12px;
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.96fr) minmax(0, 0.96fr);
  gap: 12px;
  align-items: stretch;
}

.pricing-card {
  display: flex;
  flex-direction: column;
  background-color: var(--white);
  border: 1px solid var(--rule-strong);
  padding: 14px 16px;
  min-width: 0;
}

.pricing-card.is-starter {
  border: 2px solid var(--amber);
}

.pricing-card ul {
  margin: 8px 0 10px;
  padding-left: 18px;
}

.pricing-card li {
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  margin-bottom: 4px;
}

.pricing-card .btn-primary,
.pricing-card .btn-secondary {
  margin-top: auto;
}

.rail-footnote {
  margin-top: 8px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.faq-list {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.faq-item {
  border: 1px solid var(--rule);
  background-color: var(--white);
  padding: 11px 14px;
  overflow-wrap: anywhere;
}

.faq-item dt {
  font-size: var(--fs-body);
  font-weight: 700;
  color: var(--ink);
}

.faq-item dd {
  margin: 4px 0 0 0;
  margin-inline-start: 0;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

/* --- Checkout Receipt Page --- */
.receipt-status {
  margin-top: 14px;
  padding: 12px 14px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule-strong);
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
}

.receipt-status.is-error {
  border-color: var(--claret);
  color: var(--claret);
}

.receipt-status.is-ok {
  border-color: var(--green);
  color: var(--green);
}

.key-reveal-box {
  margin-top: 14px;
  padding: 14px;
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border: 2px solid var(--amber);
}

.key-reveal-box .mono-meta {
  color: var(--bg-kraft);
}

.key-reveal-row {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.key-reveal-row code {
  flex: 1 1 240px;
  padding: 10px 12px;
  background-color: var(--ink);
  border: 1px solid var(--rule-strong);
  color: var(--amber-bright);
  word-break: break-all;
}

.receipt-warn {
  margin-top: 10px;
  padding: 10px 12px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--claret);
  font-size: var(--fs-meta);
  color: var(--claret);
  font-weight: 600;
}

.claim-form-box {
  margin-top: 14px;
  padding: 14px;
  background-color: var(--white);
  border: 1px solid var(--rule-strong);
}

.claim-inline {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: stretch;
}

.claim-inline input {
  flex: 1 1 260px;
  min-height: 44px;
  padding: 8px 12px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-body);
}

/* --- Dedicated Tool Directory & Detail Landing Pages (/tools, /tools/:slug) --- */
.breadcrumb-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 4px;
  margin-bottom: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.breadcrumb-nav a {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0 4px;
  color: var(--amber-deep);
  text-decoration: none;
}

.breadcrumb-nav a:hover {
  text-decoration: underline;
}

.tool-meta-bar {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.tag-pill {
  display: inline-block;
  padding: 2px 8px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule);
  border-radius: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.task-finder {
  margin: 12px 0;
  padding: 12px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 144px auto;
  align-items: end;
  gap: 8px 12px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule-strong);
}

.task-finder p, .task-finder .field:first-child {
  min-width: 0;
}

.task-finder p { grid-column: 1 / -1; }
.task-finder .btn-secondary { margin: 0; cursor: pointer; }

.catalog-group > summary {
  cursor: pointer;
  min-height: 44px;
  padding: 9px 0;
}

.catalog-group > summary > :is(h2, h3) { display: inline; }
.catalog-group .registry-matrix-grid, .task-finder + .doc-block .registry-matrix-grid { margin-top: 10px; }
.sample-details > summary::after { content: '+'; }
.sample-details[open] > summary::after { content: '−'; }
.task-link + .task-link { border-top: 1px solid var(--rule); }
.task-link { overflow-wrap: anywhere; }
.task-link a {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 5px 0;
  font-weight: 600;
}
.task-link a:last-child { font-size: var(--fs-meta); }
.scenario-card:target { border: 2px solid var(--amber); }

@media (max-width: 680px) {
  .task-finder { grid-template-columns: minmax(0, 1fr) auto; padding: 8px; }
  .task-finder .field:first-child { grid-column: 1 / -1; }
}

.scenario-grid {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.scenario-card {
  border: 1px solid var(--rule-strong);
  background-color: var(--white);
  padding: 12px 14px;
  min-width: 0;
}

.scenario-title {
  font-size: var(--fs-body);
  font-weight: 700;
  line-height: 1.3;
  color: var(--ink);
  margin-bottom: 4px;
}

.scenario-query {
  margin-top: 6px;
  padding: 4px 8px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule);
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.slot-copy-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.slot-copy-row .btn-copy-dark {
  flex-shrink: 0;
}

/* --- Site Footer --- */
.site-footer {
  margin-top: 22px;
  border-top: 2px solid var(--rule-strong);
  background-color: var(--bg-kraft);
}

.footer-inner {
  max-width: 1380px;
  margin: 0 auto;
  padding: 14px 24px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
}

.footer-note {
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.footer-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}

.footer-nav a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  font-size: var(--fs-meta);
  color: var(--amber-deep);
}

/* --- Responsive Breakpoints --- */
@media (min-width: 1025px) {
  .shell:has(.task-finder) + .site-footer { margin-top: 0; }
}

@media (max-width: 1024px) {
  .layout-grid,
  .registry-matrix-grid,
  .pricing-packs-grid,
  .scenario-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .endpoint-lead {
    grid-column: auto;
  }
  .channel-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .ledger-table td a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    padding: 6px 0;
  }
}

@media (max-width: 768px) {
  .topbar-inner {
    padding: 6px 14px;
  }
  .shell {
    padding: 12px 14px 20px;
  }
  .ledger-inner {
    padding: 14px 14px 15px;
  }
  .seal-spec {
    right: 12px;
    top: -10px;
    width: 256px;
    height: 31px;
  }
  .stage-head {
    padding-right: 0;
    padding-top: 24px;
  }
  .preset-picker-bar {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--rule);
  }
  .preset-quick-group {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .preset-select-wrap {
    flex: none;
    width: 100%;
  }
  .preset-btn {
    width: 100%;
    text-align: left;
    white-space: normal;
    line-height: 1.2;
    padding: 6px 8px;
    min-height: 44px;
    font-size: var(--fs-body);
  }
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .dark-slot pre {
    max-height: 150px;
  }
  .dark-slot pre.is-compact {
    max-height: 130px;
  }
  .payload-grid,
  .payload-grid.is-receipt,
  .payload-grid.is-equal,
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .footer-inner {
    padding: 12px 14px 16px;
  }
}

@media (max-width: 640px) {
  .table-wrap {
    overflow-x: visible;
  }
  .ledger-table {
    min-width: 0;
  }
  .ledger-table thead {
    display: none;
  }
  .ledger-table tbody {
    display: block;
  }
  .ledger-table tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1px 10px;
    padding: 5px 10px;
    border-bottom: 1px solid var(--rule-strong);
    line-height: 1.35;
  }
  .ledger-table tr:last-child {
    border-bottom: 0;
  }
  .ledger-table td {
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px;
    border: 0;
    padding: 2px 0;
    text-align: right;
    overflow-wrap: anywhere;
  }
  .ledger-table td.is-half-mobile {
    grid-column: auto;
  }
  .ledger-table td:first-child {
    font-weight: 700;
    padding-bottom: 3px;
    border-bottom: 1px solid var(--rule);
  }
  .ledger-table td.is-block-mobile {
    display: block;
    text-align: left;
    padding-top: 2px;
  }
  .ledger-table td.is-block-mobile::before {
    content: attr(data-label) ": ";
    display: inline;
    margin-right: 2px;
  }
  .ledger-table td::before {
    content: attr(data-label);
    font-weight: 700;
    color: var(--ink-muted);
    text-align: left;
    flex-shrink: 0;
  }
  .num-col {
    white-space: normal;
  }
}

/* Compact Mobile Layout Rhythm (<= 600px) — keeps / & /docs strictly < 6900px at 390px & 320px */
@media (max-width: 600px) {
  .shell {
    padding: 8px 10px 14px;
  }
  .layout-grid {
    gap: 10px;
  }
  .ledger-inner {
    padding: 10px 10px 11px;
  }
  .stage-head {
    padding-top: 22px;
    padding-bottom: 8px;
  }
  .stage-lead {
    margin-top: 5px;
    line-height: 1.38;
  }
  .inspector-section {
    margin-top: 8px;
  }
  .section-bar {
    margin-bottom: 6px;
    gap: 4px 8px;
  }
  .preset-picker-bar {
    margin-bottom: 8px;
    padding-bottom: 4px;
  }
  .inspector-box {
    padding: 9px 10px;
  }
  .inspector-head {
    padding-bottom: 5px;
  }
  .inspector-summary {
    margin-top: 5px;
  }
  .kpi-strip {
    margin-top: 7px;
    gap: 6px;
  }
  .kpi-cell {
    padding: 6px 8px;
  }
  .ruler-box {
    margin-top: 7px;
    padding: 6px 8px;
  }
  .ruler-legend {
    margin-top: 4px;
    gap: 3px 10px;
  }
  .proof-callout {
    margin-top: 7px;
    padding: 6px 8px;
  }
  .compliance-strip {
    margin-top: 5px;
  }
  .payload-grid {
    margin-top: 7px;
    gap: 7px;
  }
  .dark-slot pre {
    padding: 7px 9px;
    max-height: 118px;
    line-height: 1.36;
  }
  .dark-slot pre.is-compact {
    max-height: 104px;
  }
  .snippet-block {
    margin-top: 8px;
    padding: 9px;
  }
  .tab-bar {
    margin-bottom: 7px;
    gap: 6px;
  }
  .try-panel {
    margin-top: 8px;
  }
  .try-panel summary {
    padding: 6px 10px;
  }
  #live-api-key {
    padding-inline: 6px;
  }
  .rail-col {
    gap: 8px;
  }
  .rail-card {
    padding: 9px 10px;
  }
  .rail-card-head {
    padding-bottom: 5px;
    margin-bottom: 6px;
  }
  .pack-row {
    padding: 7px 9px;
  }
  .pack-meta {
    margin-top: 2px;
  }
  .btn-primary,
  .btn-secondary {
    margin-top: 5px;
  }
  .contract-list {
    gap: 4px;
    margin-bottom: 6px;
  }
  .contract-row {
    padding: 5px 8px;
  }
  .rail-links {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 8px;
  }
  .rail-link {
    font-size: var(--fs-meta);
    padding: 3px 0;
  }
  .registry-band {
    margin-top: 10px;
  }
  .geo-summary {
    margin-top: 6px;
    padding: 7px 9px;
    line-height: 1.34;
  }
  .catalog-group-heading {
    margin-top: 10px;
    margin-bottom: 5px;
    padding-bottom: 3px;
  }
  .registry-matrix-grid {
    gap: 6px;
  }
  .endpoint-card {
    padding: 8px 10px;
  }
  .endpoint-path {
    margin-top: 4px;
    padding: 3px 7px;
  }
  .endpoint-summary-line {
    margin-top: 5px;
    line-height: 1.38;
  }
  .endpoint-foot {
    padding-top: 4px;
  }
  .sample-details {
    margin-top: 5px;
  }
  .sample-details summary {
    padding: 4px 10px;
  }
  .endpoint-links {
    margin-top: 0;
    gap: 0 12px;
  }
  .channel-strip {
    margin-top: 7px;
    gap: 6px;
  }
  .channel-chip {
    padding: 5px 8px;
  }
  .doc-block {
    margin-top: 8px;
    padding-top: 8px;
  }
  .doc-block p {
    margin-top: 3px;
    line-height: 1.36;
  }
  .scenario-card {
    padding: 9px 10px;
  }
  .site-footer {
    margin-top: 12px;
  }
  .footer-inner {
    padding: 9px 10px 12px;
    gap: 4px 8px;
  }
  .footer-nav {
    gap: 0 6px;
  }
}

@media (max-width: 480px) {
  .mcp-url-box {
    flex-direction: column;
    align-items: stretch;
  }
  .mcp-url-box code {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .mcp-url-box .btn-copy-dark {
    width: 100%;
    min-height: 44px;
  }
}

@media (max-width: 420px) {
  .topbar-inner {
    padding: 4px 10px;
    gap: 2px 8px;
  }
  .top-nav {
    gap: 0 4px;
  }
  .nav-link {
    padding: 0 5px;
  }
  .seal-spec {
    right: 8px;
    top: -10px;
    width: 248px;
    height: 30px;
  }
  .preset-btn,
  .tab-btn {
    padding: 6px 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;

export const PORTAL_JS = `(() => {
  'use strict';

  const ac = new AbortController();
  const { signal } = ac;
  const timers = new Set();
  let activeFetchAc = null;

  function trackTimeout(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) ac.abort();
      if (activeFetchAc) {
        activeFetchAc.abort();
        activeFetchAc = null;
      }
      for (const id of timers) clearTimeout(id);
      timers.clear();
    },
    { signal },
  );

  const groups = document.querySelectorAll('.catalog-group');
  if (groups.length) {
    const openGroup = () => {
      const group = document.getElementById(location.hash.slice(1));
      if (group?.classList.contains('catalog-group')) group.open = true;
    };
    if (matchMedia('(max-width: 1024px)').matches) {
      groups.forEach((group, i) => { group.open = i === 0 && !location.hash.startsWith('#group-'); });
    }
    openGroup();
    window.addEventListener('hashchange', openGroup, { signal });
  }

  function copyText(text, btn) {
    const prev = btn.textContent || 'Copy';
    const done = () => {
      btn.textContent = 'Copied';
      trackTimeout(() => {
        btn.textContent = prev;
      }, 1500);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        btn.textContent = 'Copy Failed';
      });
    } else {
      btn.textContent = 'Select & Copy';
    }
  }

  document.addEventListener(
    'click',
    (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest('[data-copy-btn]') : null;
      if (!target) return;
      const direct = target.getAttribute('data-copy');
      if (direct) {
        copyText(direct, target);
        return;
      }
      const targetId = target.getAttribute('data-copy-target');
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el && el.textContent) copyText(el.textContent, target);
      }
    },
    { signal },
  );

  const dataEl = document.getElementById('portal-presets-data');
  if (!dataEl || !dataEl.textContent) return;

  let payload;
  try {
    payload = JSON.parse(dataEl.textContent);
  } catch {
    return;
  }

  const presetsById = new Map();
  if (Array.isArray(payload.presets)) {
    for (const p of payload.presets) presetsById.set(p.id, p);
  }
  const purchaseSnippets = payload.purchaseSnippets || {};
  let snippets = payload.snippets || {};
  const liveDefaults = payload.liveDefaults || {};

  const panel = document.getElementById('inspector-panel');
  const endpointEl = document.getElementById('inspector-endpoint');
  const titleEl = document.getElementById('inspector-title');
  const htsEl = document.getElementById('inspector-hts');
  const summaryEl = document.getElementById('inspector-summary');

  const kpiNodes = [
    {
      label: document.getElementById('kpi-label-0'),
      val: document.getElementById('kpi-unit-landed'),
      sub: document.getElementById('kpi-unit-sub'),
    },
    {
      label: document.getElementById('kpi-label-1'),
      val: document.getElementById('kpi-duty-pct'),
      sub: document.getElementById('kpi-duty-sub'),
    },
    {
      label: document.getElementById('kpi-label-2'),
      val: document.getElementById('kpi-cbp-fees'),
      sub: document.getElementById('kpi-cbp-sub'),
    },
    {
      label: document.getElementById('kpi-label-3'),
      val: document.getElementById('kpi-freight'),
      sub: document.getElementById('kpi-freight-sub'),
    },
  ];

  const rulerTitleEl = document.getElementById('ruler-title');
  const rulerMetaEl = document.getElementById('ruler-meta');
  const rulerSvg = document.getElementById('cost-ruler-svg');
  const segEls = [
    document.getElementById('seg-fob'),
    document.getElementById('seg-duty'),
    document.getElementById('seg-fees'),
    document.getElementById('seg-freight'),
  ];
  const legEls = [
    document.getElementById('leg-fob'),
    document.getElementById('leg-duty'),
    document.getElementById('leg-fees'),
    document.getElementById('leg-freight'),
  ];

  const calloutEl = document.getElementById('inspector-callout');
  const complianceEl = document.getElementById('inspector-compliance');
  const reqEndpointEl = document.getElementById('req-endpoint');
  const reqJsonEl = document.getElementById('req-json');
  const resJsonEl = document.getElementById('res-json');
  const bytesEl = document.getElementById('res-bytes');

  const presetSelect = document.getElementById('preset-select');
  const requestOnly = document.getElementById('request-only');
  const requestExamples = document.getElementById('request-examples');

  function syncPicker(id) {
    document.querySelectorAll('[data-preset-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-preset-btn') === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (presetSelect && presetSelect.value !== id) presetSelect.value = id;
  }

  function renderPreset(id) {
    const p = presetsById.get(id);
    if (!p || !panel) return;
    panel.hidden = false;
    panel.setAttribute('data-preset', p.id);
    if (snippetPanel) snippetPanel.hidden = false;
    if (requestOnly) requestOnly.hidden = true;
    syncPicker(p.id);

    if (endpointEl) {
      const crLabel = p.credits === 1 ? '1 credit' : p.credits + ' credits';
      endpointEl.textContent =
        'POST ' + p.endpointPath + ' · ' + crLabel + ' ($' + Number(p.priceUsd || 0).toFixed(2) + ')';
    }
    if (titleEl) titleEl.textContent = p.label;
    if (htsEl) htsEl.textContent = p.metaRight;
    if (summaryEl) summaryEl.textContent = p.summary;

    if (Array.isArray(p.kpis)) {
      for (let i = 0; i < 4; i += 1) {
        const item = p.kpis[i];
        const slot = kpiNodes[i];
        if (!item || !slot) continue;
        if (slot.label) slot.label.textContent = item.label;
        if (slot.val) {
          slot.val.textContent = item.value;
          slot.val.classList.toggle('is-green', item.tone === 'green');
          slot.val.classList.toggle('is-claret', item.tone === 'claret');
        }
        if (slot.sub) slot.sub.textContent = item.sub;
      }
    }

    if (rulerTitleEl) rulerTitleEl.textContent = p.rulerTitle;
    if (rulerMetaEl) rulerMetaEl.textContent = p.rulerMeta;
    if (rulerSvg) rulerSvg.setAttribute('aria-label', p.rulerAriaLabel);

    if (Array.isArray(p.rulerSegments) && p.rulerSegments.length === 4) {
      const totalW = 640;
      let cumulative = 0;
      let start = 0;
      for (let i = 0; i < 4; i += 1) {
        cumulative += Math.max(0, p.rulerSegments[i].pct);
        const end = Math.min(totalW, Math.round(cumulative * totalW / 100));
        if (segEls[i]) {
          segEls[i].setAttribute('x', String(start));
          segEls[i].setAttribute('width', String(end - start));
        }
        start = end;
        if (legEls[i]) {
          legEls[i].textContent = p.rulerSegments[i].legend;
        }
      }
    }

    if (calloutEl) {
      calloutEl.textContent = '';
      calloutEl.classList.toggle('is-alert', Boolean(p.calloutAlert));
      const strong = document.createElement('strong');
      strong.textContent = p.calloutTitle || '';
      calloutEl.appendChild(strong);
      calloutEl.appendChild(document.createTextNode(p.calloutText || ''));
    }

    if (complianceEl) {
      complianceEl.textContent = '';
      const tag = document.createElement('span');
      tag.className = 'flag-tag';
      tag.textContent = p.stripTag || '';
      complianceEl.appendChild(tag);
      complianceEl.appendChild(document.createTextNode(p.stripText || ''));
    }

    if (reqEndpointEl) reqEndpointEl.textContent = 'POST ' + p.endpointPath;
    if (reqJsonEl) {
      reqJsonEl.textContent = JSON.stringify(p.requestPayload, null, 2);
      reqJsonEl.scrollTop = 0;
      reqJsonEl.scrollLeft = 0;
    }
    if (resJsonEl) {
      resJsonEl.textContent = JSON.stringify(p.responsePayload, null, 2);
      resJsonEl.scrollTop = 0;
      resJsonEl.scrollLeft = 0;
    }
    if (bytesEl) bytesEl.textContent = p.responseBudgetLabel || p.responseBytes + ' B';
    snippets = payload.presetSnippets[p.id] || purchaseSnippets[p.endpointPath] || payload.snippets;
    renderTab(snippetPanel?.dataset.tab || 'curl');
    if (tryEndpointEl && !activeFetchAc && tryEndpointEl.value !== p.endpointPath) {
      tryEndpointEl.value = p.endpointPath;
      tryEndpointEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  const snippetPanel = document.getElementById('snippet-panel');
  const snippetCode = document.getElementById('snippet-code');
  const snippetLabel = document.getElementById('snippet-label');

  function renderTab(tabKey) {
    if (!snippetPanel || !snippets[tabKey]) return;
    snippetPanel.setAttribute('data-tab', tabKey);
    document.querySelectorAll('[data-snippet-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-snippet-tab') === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (snippetCode) {
      snippetCode.textContent = snippets[tabKey].code;
      snippetCode.scrollTop = 0;
      snippetCode.scrollLeft = 0;
    }
    if (snippetLabel) snippetLabel.textContent = snippets[tabKey].title;
  }

  document.querySelectorAll('[data-snippet-tab]').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        const tabKey = btn.getAttribute('data-snippet-tab');
        if (tabKey) renderTab(tabKey);
      },
      { signal },
    );
  });

  const tryForm = document.getElementById('live-try-form');
  const tryEndpointEl = document.getElementById('live-endpoint');
  const tryPayloadEl = document.getElementById('live-payload');
  const tryStatus = document.getElementById('live-try-status');
  const tryOutWrap = document.getElementById('live-try-output-wrap');
  const tryOutPre = document.getElementById('live-try-output');

  const liveDecision = document.getElementById('live-decision');

  const fmtUsd = value => '$' + Number(value).toFixed(2);

  function modeLabel(mode) {
    return ({ express_air: 'Express', air_freight: 'Air freight', ocean_lcl: 'Ocean LCL', ocean_fcl: 'Ocean FCL' })[mode] || mode;
  }

  function showDecision(out, endpoint) {
    if (!liveDecision || !out) return;
    const append = (tag, value, parent = liveDecision) => {
      const el = document.createElement(tag);
      if (value) el.textContent = value;
      parent.appendChild(el);
      return el;
    };
    const row = (list, key, value, best) => {
      const label = append('dt', key, list);
      const amount = append('dd', value, list);
      if (best) { label.className = 'lowest'; amount.className = 'lowest'; }
    };
    const action = code => code.replaceAll('_', ' ').toLowerCase();
    if (out.max_fob_result && out.decision) {
      const limit = out.max_fob_result;
      const offer = out.decision;
      const tier = out.quote_tier_comparisons[offer.quote_index];
      const alternative = offer.shipping_option;
      liveDecision.classList.toggle('is-alert', out.meta.status !== 'estimate' || offer.action !== 'SHORTLIST');
      append('strong', 'FOB · ' + action(offer.action) + ' · ' + out.meta.status);
      if (alternative) {
        append('div', modeLabel(alternative.mode) + ' · ' + fmtUsd(alternative.freight_usd) + ' freight keeps the quote at ' +
          alternative.margin_pct.toFixed(2) + '% margin. Verify ' + action(alternative.source) + ' and delivery time.');
        append('small', 'Original mode · Limits below');
      }
      const list = append('dl');
      row(list, 'Unit ceiling', limit.max_unit_fob_usd > 0 ? fmtUsd(limit.max_unit_fob_usd) : 'No whole-cent bid');
      row(list, 'One cent more exceeds budget by', fmtUsd(limit.next_cent_over_budget_usd));
      if (tier && offer.counter_fob_usd != null) {
        row(list, tier.label + ' counteroffer', fmtUsd(offer.counter_fob_usd));
        row(list, 'Required reduction', tier.required_fob_discount_pct + '%');
      }
      if (offer.max_freight_usd != null) row(list, 'Freight cap at quoted FOB', fmtUsd(offer.max_freight_usd));
      if (offer.min_retail_price_usd != null) row(list, 'Retail needed at quoted FOB', fmtUsd(offer.min_retail_price_usd));
      if (offer.min_retail_price_usd === null) append('small', 'No retail price up to $100,000 meets the target at planned sales.');
      for (const quote of out.quote_tier_comparisons) {
        if (quote.min_units_to_sell != null) row(list, quote.label + ' · minimum sales', quote.min_units_to_sell + ' / ' + quote.moq);
      }
      if (tier?.min_units_to_sell === null && !alternative) {
        append('small', 'At the quoted FOB, selling all ' + tier.moq + ' units still misses the target.');
      }
      if (out.meta.warnings.length) append('small', 'Verify · ' + out.meta.warnings.join(' · '));
      return;
    }
    if (out.best_action && out.normalized_package) {
      const best = out.best_action;
      liveDecision.classList.toggle('is-alert', best.decision !== 'PILOT');
      append('strong', 'Carton · ' + action(best.decision) + (best.best_channel ? ' · ' + action(best.best_channel) : ''));
      append('div', best.summary);
      const list = append('dl');
      row(list, 'First-year net', fmtUsd(best.first_year_net_usd), best.first_year_net_usd > 0);
      if (best.break_even_units > 0) row(list, 'Break-even', best.break_even_units + ' units');
      if (best.factory_outer_mm) row(list, 'Factory L × W × H', best.factory_outer_mm.join(' × ') + ' mm');
      if (best.max_packed_mm) row(list, 'Packed limit', best.max_packed_mm.join(' × ') + ' mm');
      return;
    }
    if (out.cpsc_efiling && out.decision && out.recall_screening) {
      const recall = out.recall_screening;
      liveDecision.classList.toggle('is-alert', out.decision.action !== 'NO_FLAGS');
      append('strong', 'Product review · ' + action(out.decision.action));
      append('div', out.decision.next_step);
      append('small', 'CPSC recalls · ' + action(recall.status) + (recall.partial ? ' · Partial coverage' : '') +
        (recall.recall_numbers.length ? ' · ' + recall.recall_numbers.join(', ') : ''));
      const gaps = out.cpsc_efiling.missing_fields.concat(out.material_change_review?.missing || []);
      if (gaps.length) append('small', 'Missing · ' + gaps.map(action).join(', '));
      return;
    }
    if (out.payment_review && out.sanctions_screening && out.trade_controls) {
      const review = out.payment_review;
      liveDecision.classList.toggle('is-alert', review.action !== 'VERIFY_BEFORE_PAYMENT');
      append('strong', 'Supplier · ' + action(review.action));
      append('div', review.next_step);
      if (review.different_names.length) append('small', 'Different names · ' + review.different_names.map(action).join(', '));
      append('small', 'DHS / OFAC · ' + action(out.sanctions_screening.status) + ' · BIS / CMIC · ' + action(out.trade_controls.status));
      if (out.registration_check) append('small', 'GLEIF · ' + action(out.registration_check.status));
      if (out.ownership_review) append('small', 'Direct owners · ' + action(out.ownership_review.status));
      return;
    }
    if (out.fda_verification && out.lab_and_entity_audit) {
      const fda = out.fda_verification;
      const lab = out.lab_and_entity_audit.cpsc;
      liveDecision.classList.toggle('is-alert', out.risk_level !== 'LOW');
      append('strong', 'Certificate review · ' + action(out.risk_level));
      if (fda.recall) append('div', 'FDA recalls · ' + action(fda.recall.status) + (fda.recall.notice ? ' · ' + fda.recall.notice : '') +
        (fda.recall.partial ? ' · Partial coverage' : ''));
      if (lab) append('div', 'CPSC lab · ' + action(lab.status));
      if (out.red_flags[0]) append('div', out.red_flags[0]);
      if (out.actionable_checklist[0]) append('small', out.actionable_checklist[0]);
      return;
    }
    if (out.payment_review && out.needs_verification) {
      liveDecision.classList.toggle('is-alert', out.payment_review.action !== 'STANDARD_DUAL_CONTROL');
      append('strong', 'Payment review · ' + action(out.payment_review.action));
      append('div', out.needs_verification[0] || 'Use normal dual control. No payment authorization.');
      append('small', 'Payee · ' + action(out.payment_review.payee_match) + ' · Live checks · ' + action(out.meta.live_checks_status));
      if (out.payment_review.reply_to_alignment) append('small', 'Reply-To · ' + action(out.payment_review.reply_to_alignment));
      append('small', 'Sanctions · ' + action(out.sanctions_check.status) + (out.sanctions_check.refresh_required ? ' · Refresh required' : ''));
      return;
    }
    if (Array.isArray(out.packages) && out.overall_verdict) {
      liveDecision.classList.toggle('is-alert', out.overall_verdict !== 'APPROVED');
      append('strong', 'Dependencies · ' + action(out.overall_verdict));
      append('small', out.meta.live_lookup_enabled ? 'Direct packages · Registry and OSV' : 'Offline · Caller evidence only');
      const list = append('dl');
      list.className = 'package-actions';
      for (const item of out.packages) {
        const task = item.upgrade_path ? 'test ' + item.upgrade_path.target_version :
          item.flags.includes('CONFLICTING_RELEASE_EVIDENCE') ? 'recheck conflicting evidence' : action(item.next_action);
        row(list, item.name + '@' + (item.resolved_version || item.requested_version || '?'), task);
      }
      append('small', out.action_checklist[0]);
      return;
    }
    if (out.coverage && out.next_action && out.current_context) {
      const summary = out.summary;
      const coverage = out.coverage;
      liveDecision.classList.toggle('is-alert', out.verdict === 'PARTIAL_COVERAGE' || summary.stockouts_count > 0);
      append('strong', 'Catalog · ' + action(out.verdict));
      append('div', out.next_action);
      if (out.verdict !== 'BASELINE_READY') {
        const list = append('dl');
        row(list, 'Same basket · ' + coverage.matched_variants + ' variants',
          summary.matched_basket_change_pct == null ? 'Unavailable' : summary.matched_basket_change_pct + '%');
        const available = summary.in_stock_basket;
        if (available) {
          row(list, 'In stock both times · ' + available.variants, available.change_pct == null
            ? available.before + ' → ' + available.after : available.change_pct + '%');
        } else append('small', 'No matched variant confirmed in stock both times.');
        row(list, 'In-stock price cuts', String(summary.in_stock_price_cuts_count));
        row(list, 'Stockouts / restocks', summary.stockouts_count + ' / ' + summary.restocks_count);
      }
      if (!out.current_context.complete || out.verdict === 'PARTIAL_COVERAGE') append('small', 'Partial coverage · Check pagination before reporting additions or removals.');
      if (coverage.unknown_availability) append('small', 'Unknown availability · ' + coverage.unknown_availability);
      if (coverage.omitted_events) append('small', 'Events outside this preview · ' + coverage.omitted_events);
      if (coverage.snapshot_omitted_products) append('small', 'Products omitted from saved snapshot · ' + coverage.snapshot_omitted_products);
      return;
    }
    if (typeof out.decision?.action === 'string') {
      const d = out.decision;
      const s = out.summary;
      const ok = ['NO_CHANGE', 'USE_OFFICIAL_LINK', 'KEEP_RUNNING', 'BUY_WHOLE_PACKS', 'COMPARE_UNITS',
        'KEEP', 'PLAN_VISIT', 'CONSOLIDATE', 'KEEP_SEPARATE', 'SHORTLIST_FOR_RESEARCH'].includes(d.action);
      liveDecision.classList.toggle('is-alert', !ok);
      append('strong', 'Next step · ' + action(d.action));
      if (out.next_action) append('div', out.next_action);
      if (endpoint === '/v1/saas-pricing-diff') {
        if (d.annual_delta_usd != null) append('div', d.plan_name + ' · Annual change ' + fmtUsd(d.annual_delta_usd));
        if (d.required_discount_pct != null) append('small', 'Discount to keep budget · ' + d.required_discount_pct + '%');
        if (d.cost_scope) append('small', action(d.cost_scope));
      } else if (endpoint === '/v1/job-board-verify') {
        const job = out.matched_official_job;
        if (job) append('div', [job.title, job.location].filter(Boolean).join(' · '));
        append('small', 'Match · ' + action(d.match_basis) + ' · Deadline ' + (d.valid_through || 'not listed'));
      } else if (endpoint === '/v1/ad-landing-drift') {
        const priority = out.conflicts.find(c => c.code === d.priority_code);
        if (d.priority_code) append('div', priority?.summary || action(d.priority_code));
        if (s.price_gap != null) append('small', 'Price gap · ' + s.price_gap_currency + ' ' + s.price_gap);
        if (d.missing_evidence.length) append('small', 'Check · ' + d.missing_evidence.map(action).join(', '));
      } else if (endpoint === '/v1/unit-price-normalize') {
        const currency = out.meta.target_currency + ' ';
        if (d.packs != null) append('div', d.packs + ' × ' + d.selected_id + ' · ' + currency + d.total_target);
        if (d.savings_vs_runner_up_target != null) append('small', 'Savings vs ' + d.runner_up_id + ' · ' + currency + d.savings_vs_runner_up_target);
        if (s.best_value_id) append('small', 'Lowest per ' + out.meta.normalized_unit + ' · ' + s.best_value_id + ' · ' + currency + s.best_landed_unit_price);
        if (d.tied_ids) append('small', 'Tie · ' + d.tied_ids.join(', '));
      } else if (endpoint === '/v1/citation-freshness-check') {
        for (const i of d.priority_order) {
          const r = out.results[i];
          append('small', '#' + (i + 1) + ' ' + (r.sentence_ref || r.id) + ' · ' + action(r.action));
        }
      } else if (endpoint === '/v1/local-hours-holiday-check') {
        append('div', out.open_status_note);
        if (d.remaining_minutes != null) append('small', 'Continuous minutes left · ' + d.remaining_minutes);
        if (d.next_window) append('small', 'Next window · ' + d.next_window);
        if (out.dispatch_check) append('small', 'Dispatch · ' + action(out.dispatch_check.action));
      } else if (endpoint === '/v1/serp-intent-overlap') {
        append('div', s.recommended_page_clusters + ' page groups · ' + d.held_keywords.length + ' keywords on hold');
        append('small', d.comparison_used ? 'Unstable pairs · ' + d.unstable_pairs : 'One sample per keyword');
        if (d.held_keywords.length) append('small', 'On hold · ' + d.held_keywords.join(', '));
      } else if (endpoint === '/v1/cross-platform-topic-echo') {
        if (d.topic_id) append('div', d.topic_id + ' · Platforms with repeat mentions · ' + d.repeated_platforms);
        append('small', 'Mentions alone do not show purchase intent.');
      }
      return;
    }
    if (!out.landed_cost_summary) return;
    const subtotal = out.meta.quote_status === 'partial';
    const sum = out.landed_cost_summary;
    const selected = modeLabel(out.logistics.shipping_mode);
    const p = out.pricing;
    const x = out.shipping_comparison;
    const c = out.classification;
    const verdict = subtotal ? 'Subtotal excluding freight' :
      p?.meets_target === false ? selected + ' misses target' :
      p?.meets_target ? selected + ' meets target' : selected + ' landed estimate';
    liveDecision.classList.toggle('is-alert', out.meta.quote_status !== 'estimate' || p?.meets_target === false);
    append('strong', verdict + (p?.margin_pct != null ? ' · ' + p.margin_pct.toFixed(2) + '%' : ''));
    append('div', fmtUsd(sum.total_landed_cost_usd) + ' total · ' + fmtUsd(sum.landed_cost_per_unit_usd) + ' / imported unit');
    if (x) {
      const source = x.basis === 'carrier_quotes' ? 'Carrier quotes' : x.basis === 'mixed' ? 'Quote vs benchmarks' : 'Freight benchmarks';
      const list = append('dl');
      for (const [mode, value] of Object.entries(x.landed_usd)) {
        row(list, modeLabel(mode), fmtUsd(value), mode === x.lowest_mode);
      }
      append('small', source + ' · ' + (x.saving_usd > 0 ?
        modeLabel(x.lowest_mode) + ' saves ' + fmtUsd(x.saving_usd) + (x.lowest_meets_target && !p?.meets_target ? ' and meets target.' : '.') :
        'Selected mode has the lowest total.'));
      if (x.saving_usd > 0 && x.lowest_margin_pct != null) {
        const best = append('dl');
        row(best, modeLabel(x.lowest_mode) + ' margin', x.lowest_margin_pct.toFixed(2) + '%', x.lowest_meets_target);
        row(best, 'Max FOB with ' + modeLabel(x.lowest_mode),
          x.lowest_max_unit_fob_usd == null ? 'Infeasible' : fmtUsd(x.lowest_max_unit_fob_usd), x.lowest_meets_target);
        append('small', selected + ' · Selected mode');
      }
    }
    const figures = p ? append('dl') : null;
    if (p && !subtotal) {
      row(figures, 'Break-even price', fmtUsd(p.break_even_price_usd));
      row(figures, 'Target price', fmtUsd(p.target_price_usd));
      if (p.margin_pct != null) {
        row(figures, 'Contribution · ' + p.sellable_units + ' sold', fmtUsd(p.contribution_usd));
        row(figures, 'Max FOB / unit', p.max_unit_fob_usd == null ? 'Infeasible' : fmtUsd(p.max_unit_fob_usd));
      }
    }
    if (p && 'max_freight_usd' in p) {
      row(figures, 'Max freight / shipment', p.max_freight_usd == null ? 'Infeasible' : fmtUsd(p.max_freight_usd));
      if (!subtotal) append('small', 'Limits for ' + selected + ' · Change only one cost at a time.');
    }
    append('small', 'HTS ' + c.hts_code + ' · ' + c.description_short);
    if (c.disambiguation?.question) append('small', c.disambiguation.question);
    if (out.duty_stack?.section_301_exclusion) {
      const claim = out.duty_stack.section_301_exclusion;
      append('small', 'Verify ' + claim.heading + ' · ' + fmtUsd(claim.saved_usd) + ' reduction through ' + claim.through);
    }
    if (out.meta.warnings.length) append('small', 'Check · ' + out.meta.warnings.join(' · '));
    if (out.compliance_red_flags?.risk_level === 'HIGH') {
      const risk = out.compliance_red_flags;
      append('small', 'High compliance risk · ' + risk.pga_agencies.join(', ') + ' · Review flags before ordering.');
    }
    if (out.trade_remedy_radar && out.trade_remedy_radar.risk_level !== 'LOW') {
      append('small', 'Trade remedy risk · ' + out.trade_remedy_radar.risk_level + ' · AD/CVD excluded from total');
    }
  }

  if (tryForm && tryEndpointEl && tryPayloadEl) {
    const landed = '/v1/cn-us-landed-cost';
    const submit = document.getElementById('live-run');
    const fields = document.getElementById('live-quote-fields');
    const field = (name) => tryForm.elements.namedItem(name);
    const drafts = new Map();
    const dimensions = ['unit_weight_kg', 'length', 'width', 'height', 'units_per_carton'];
    const carriers = ['express_air', 'air_freight', 'ocean_lcl', 'ocean_fcl'];
    const money = ['sale_price_usd', 'target_margin_pct', 'selling_fee_pct', 'fulfillment_per_unit_usd', 'sellable_units'];
    // One unresolved operation per retryable route, scoped to this page. Never store API keys.
    const retries = new Map();
    let manualJson = false;
    let endpoint = tryEndpointEl.value;
    function selectSample(id) {
      if (!presetsById.has(id) || activeFetchAc) return;
      renderPreset(id);
      // A shipment sample can change the input while keeping the same route.
      // Leave independently edited form fields and JSON drafts intact.
      if (endpoint !== landed) return;
      field('editor').value = 'json';
      if (!manualJson) tryPayloadEl.value = JSON.stringify(presetsById.get(id).requestPayload, null, 2);
      tryOutWrap.classList.add('is-hidden');
      tryOutPre.textContent = '';
      liveDecision.textContent = '';
      showEditor();
      if (manualJson) tryStatus.textContent = 'Kept your edited JSON · Review before sending';
    }
    document.querySelectorAll('[data-preset-btn]').forEach(btn => {
      btn.addEventListener('click', () => selectSample(btn.dataset.presetBtn), { signal });
    });
    presetSelect?.addEventListener('change', () => selectSample(presetSelect.value), { signal });
    function guided() {
      return endpoint === landed && field('editor').value === 'guide';
    }
    function updateBasis() {
      const basis = field('basis').value;
      function toggle(name, visible, required) {
        const control = field(name);
        control.disabled = !visible;
        control.required = visible && required;
        control.closest('.field').classList.toggle('is-hidden', !visible);
      }
      dimensions.forEach(name => toggle(name, basis === 'compare', true));
      carriers.forEach(name => toggle(name, basis === 'carriers', name === field('shipping_mode').value));
      toggle('freight_usd', basis === 'compare' || basis === 'quote', basis === 'quote');
      document.getElementById('freight-note').textContent = basis === 'partial'
        ? 'This paid subtotal excludes freight. Add a sale price to see your freight budget.'
        : basis === 'quote' ? 'Enter the shipment total. Zero means explicitly free.'
        : basis === 'carriers' ? 'Enter at least two comparable freight totals, including the selected mode. Omit unused modes. Exclude duties and CBP fees.'
        : 'Leave the carrier quote blank for four benchmark rates. A quote overrides the selected mode only.';
    }
    function showEditor() {
      const guide = guided();
      document.getElementById('live-editor-wrap')?.classList.toggle('is-hidden', endpoint !== landed);
      document.getElementById('live-payload-wrap').classList.toggle('is-hidden', guide);
      tryPayloadEl.disabled = guide;
      fields?.classList.toggle('is-hidden', !guide);
      fields?.querySelectorAll('input, select').forEach(el => { el.disabled = !guide; });
      if (guide) updateBasis();
      const credits = liveDefaults[endpoint].credits;
      submit.textContent = (guide ? 'Run quote' : 'Send request') + ' · ' + credits + (credits === 1 ? ' credit' : ' credits');
      tryStatus.textContent = guide ? 'Ready · Live recall lookup off' : 'Ready · POST ' + endpoint;
    }
    tryEndpointEl.addEventListener('change', () => {
      const next = tryEndpointEl.value;
      if (!Object.prototype.hasOwnProperty.call(liveDefaults, next)) return;
      drafts.set(endpoint, tryPayloadEl.value);
      endpoint = next;
      const sample = JSON.stringify(liveDefaults[endpoint].payload, null, 2);
      tryPayloadEl.value = drafts.get(endpoint) ?? sample;
      tryOutWrap.classList.add('is-hidden');
      tryOutPre.textContent = '';
      liveDecision.textContent = '';
      showEditor();
      // The paid form and sample picker are both entry points. Keep custom JSON in the form only.
      if (presetsById.get(panel?.dataset.preset)?.endpointPath !== endpoint) {
        const preset = payload.presets.find(p => p.endpointPath === endpoint);
        if (preset) renderPreset(preset.id);
        else {
          // A request example is not a computed response. Never carry over the previous tool.
          syncPicker('');
          if (panel) {
            panel.hidden = true;
            panel.removeAttribute('data-preset');
          }
          if (snippetPanel) snippetPanel.hidden = true;
          if (endpointEl) endpointEl.textContent = 'POST ' + endpoint;
          if (requestExamples) requestExamples.href = endpoint.replace('/v1/', '/tools/');
          if (requestOnly) requestOnly.hidden = false;
        }
      }
      if (!guided() && tryPayloadEl.value !== sample) {
        tryStatus.textContent = 'Restored your edited JSON · Review before sending';
      }
    }, { signal });
    tryPayloadEl.addEventListener('input', () => {
      if (endpoint === landed) manualJson = true;
    }, { signal });
    field('editor').addEventListener('change', () => {
      if (endpoint === landed && !guided() && !manualJson) {
        try {
          tryPayloadEl.value = JSON.stringify(buildShipment(), null, 2);
        } catch (err) {
          field('editor').value = 'guide';
          tryStatus.textContent = err.message + ' No request sent.';
          return;
        }
      }
      showEditor();
      if (!guided() && manualJson) tryStatus.textContent = 'Restored your edited JSON · Check the shipment before sending';
    }, { signal });
    for (const name of ['basis', 'shipping_mode']) field(name)?.addEventListener('change', updateBasis, { signal });
    field('quantity')?.addEventListener('input', () => {
      field('sellable_units').value = '';
      field('sellable_units').placeholder = 'All imported units';
    }, { signal });
    tryForm.addEventListener('input', () => {
      tryOutWrap.classList.add('is-hidden');
      tryOutPre.textContent = '';
      liveDecision.textContent = '';
      tryStatus.textContent = 'Inputs changed · Run again to update';
    }, { signal });
    showEditor();
    submit.disabled = false;
    if (location.hash === '#shipment') document.getElementById('shipment').open = true;

    function buildShipment() {
      const fd = new FormData(tryForm);
      const numbers = (names) => Object.fromEntries(names.filter(n => fd.has(n) && fd.get(n) !== '')
        .map(n => [n, Number(fd.get(n))]));
      const order = {
        origin_country: fd.get('origin_country'), destination_country: 'US',
        target_audience: fd.get('target_audience'),
        shipping_mode: fd.get('shipping_mode'), include_cpsc_recalls: false,
        ...numbers(['unit_fob_usd', 'quantity', 'freight_usd', 'other_costs_usd', 'metal_weight_pct', 'net_weight_kg']),
      };
      for (const name of ['hts_code', 'product_description']) {
        const value = String(fd.get(name) || '').trim();
        if (value) order[name] = value;
      }
      if (!order.hts_code && !order.product_description) throw new Error('Enter HTS or a product description.');
      if (fd.get('basis') === 'compare') {
        order.compare_shipping = true;
        order.carton_cm = numbers(['length', 'width', 'height']);
        Object.assign(order, numbers(['unit_weight_kg', 'units_per_carton']));
      } else if (fd.get('basis') === 'carriers') {
        order.freight_quotes_usd = numbers(carriers);
        if (Object.keys(order.freight_quotes_usd).length < 2) throw new Error('Enter quotes for at least two modes.');
      }
      const pricing = numbers(money);
      if (Object.keys(pricing).length) order.pricing = pricing;
      if (pricing.sellable_units > order.quantity || (pricing.selling_fee_pct || 0) + (pricing.target_margin_pct || 0) >= 100) {
        throw new Error('Check sellable quantity and keep fees plus target below 100%.');
      }
      return order;
    }
    tryForm.addEventListener(
      'submit',
      async (ev) => {
        ev.preventDefault();
        if (activeFetchAc) return;
        const apiKey = document.getElementById('live-api-key').value.trim();
        let body;
        try {
          body = JSON.stringify(guided() ? buildShipment() : JSON.parse(tryPayloadEl.value));
        } catch (err) {
          tryStatus.textContent = (guided() ? err.message : 'Invalid JSON syntax.') + ' No request sent.';
          return;
        }
        const requestId = crypto.randomUUID();
        const headers = { 'Content-Type': 'application/json', 'X-Request-Id': requestId };
        if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
        const retry = retries.get(endpoint);
        headers['Idempotency-Key'] = retry?.body === body ? retry.id : requestId;
        activeFetchAc = new AbortController();
        const currentAc = activeFetchAc;
        // Leave time for a 12-second optional search plus the gateway round trip.
        const search = endpoint === '/v1/serp-intent-overlap' || endpoint === '/v1/cross-platform-topic-echo';
        const timeoutId = trackTimeout(() => currentAc.abort(), search ? 16000 : 12000);
        // A sample change during a paid request must not detach the response from its tool.
        const controls = [...tryForm.elements, ...document.querySelectorAll('[data-preset-btn], #preset-select')]
          .filter(el => !el.disabled);
        controls.forEach(el => { el.disabled = true; });
        liveDecision.textContent = '';
        tryOutWrap.classList.add('is-hidden');
        tryStatus.textContent = 'Sending POST ' + endpoint + '…';
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers,
            body,
            signal: currentAc.signal,
          });
          const text = await res.text();
          document.getElementById('live-limit').textContent = endpoint === landed ? '≤ 3 KB' : '≤ 16 KB shown';
          let formatted = text.slice(0, 16384);
          let output = null;
          try {
            output = JSON.parse(text);
            const pretty = JSON.stringify(output, null, 2);
            formatted = res.ok && pretty.length > 16384 ? JSON.stringify(output) : pretty.slice(0, 16384);
            if (res.ok) {
              document.getElementById('live-limit').textContent = new TextEncoder().encode(text).length + ' B · full result';
            }
          } catch {
            // keep raw bounded text
          }
          // A concurrent retry can conflict before the first call settles.
          const duplicate = res.status === 409 && output?.error === 'DUPLICATE_IDEMPOTENCY_KEY';
          const pending = duplicate && output.in_progress === true;
          const paid = duplicate && output.in_progress === false;
          if (res.status >= 500 || (res.status === 409 && !paid)) {
            retries.set(endpoint, { body, id: headers['Idempotency-Key'] });
          } else if ((res.ok || paid) && retry?.body === body) {
            retries.delete(endpoint);
          }
          const rem = res.headers.get('x-credits-remaining');
          const ch = res.headers.get('x-billing-channel') || '';
          const chargedHdr = res.headers.get('x-credits-charged');
          const defaultCr = (liveDefaults[endpoint] && liveDefaults[endpoint].credits) || 12;
          let chargeNote = res.ok ? 'Check balance for settlement' : 'Zero charge ($0.00)';
          if (res.status === 200) {
            if (ch === 'stripe_credit') {
              const n = Number(chargedHdr || defaultCr);
              chargeNote = 'Charged ' + n + (n === 1 ? ' credit' : ' credits');
            } else if (ch === 'open_dev') {
              chargeNote = 'Open Dev ($0.00)';
            } else if (ch) {
              chargeNote = 'Settled via ' + ch;
            }
          }
          if (res.status === 409) chargeNote = duplicate ? 'Duplicate request · no new debit' : 'Check balance for settlement';
          if (res.status >= 500) chargeNote = 'Check request ' + requestId;
          if (res.ok) {
            try {
              showDecision(output, endpoint);
            } catch (error) {
              // The response was received. A display problem is never a transport failure.
              console.error('Decision summary unavailable', error);
              liveDecision.textContent = 'Result received. Read the JSON below. Do not resubmit.';
            }
          } else if (pending) {
            liveDecision.textContent = 'The earlier request is still in progress. Wait before retrying. This page keeps the same key for an unchanged request.';
          } else if (paid) {
            liveDecision.textContent = 'The earlier request was charged. Its result cannot be replayed. Sending again starts a new paid check.';
          } else if (res.status === 409) {
            liveDecision.textContent = 'The earlier payment status is unknown. Check your balance before retrying.';
          } else if (output) liveDecision.textContent = output.message || output.issues?.[0]?.message || output.error;
          if (tryStatus) {
            tryStatus.textContent =
              'HTTP ' +
              res.status +
              ' · ' +
              chargeNote +
              (ch ? ' · ' + ch : '') +
              (rem ? ' · Credits left: ' + rem : '');
          }
          if (tryOutPre) tryOutPre.textContent = formatted;
          if (tryOutWrap) tryOutWrap.classList.remove('is-hidden');
        } catch {
          retries.set(endpoint, { body, id: headers['Idempotency-Key'] });
          tryStatus.textContent = 'Response interrupted. Check balance before retrying. Request ' + requestId;
        } finally {
          activeFetchAc = null;
          controls.forEach(el => { el.disabled = false; });
          clearTimeout(timeoutId);
          timers.delete(timeoutId);
        }
      },
      { signal },
    );
  }
})();
`;

// Immutable asset URLs must change even when a portal fix ships within one API version.
export const PORTAL_ASSET_VERSION = PORTAL_VERSION + '-' +
  createHash('sha256').update(PORTAL_CSS).update(PORTAL_JS).digest('hex').slice(0, 12);

export const CHECKOUT_JS = `(() => {
  'use strict';

  const root = document.getElementById('checkout-claim-root');
  if (!root) return;

  const claimUrl = root.getAttribute('data-claim-url') || '/v1/checkout/claim';
  const baseUrl = (root.getAttribute('data-base-url') || window.location.origin).replace(/\\/+$/, '');
  const statusEl = document.getElementById('claim-status');
  const resultEl = document.getElementById('claim-result');
  const metaEl = document.getElementById('claim-meta');
  const keyEl = document.getElementById('claim-apikey');
  const copyBtn = document.getElementById('claim-copy-btn');
  const curlEl = document.getElementById('claim-curl');
  const mcpEl = document.getElementById('claim-mcp');
  const manualForm = document.getElementById('manual-claim-form');
  const manualInput = document.getElementById('manual-session-id');

  const ac = new AbortController();
  const { signal } = ac;
  let activeTimer = null;

  function clearPoll() {
    if (activeTimer !== null) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
  }

  window.addEventListener(
    'pagehide',
    () => {
      clearPoll();
      ac.abort();
    },
    { once: true },
  );

  function setStatus(text, tone) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.remove('is-error', 'is-ok');
    if (tone === 'error') statusEl.classList.add('is-error');
    if (tone === 'ok') statusEl.classList.add('is-ok');
  }

  function revealKey(data) {
    setStatus('API key issued for order ' + data.order_no + ' (' + data.credits + ' credits ready).', 'ok');
    if (resultEl) resultEl.classList.remove('is-hidden');
    if (manualForm) manualForm.classList.add('is-hidden');
    if (metaEl) {
      metaEl.textContent =
        'Order: ' + data.order_no + '  |  Pack: ' + data.pack_id + '  |  Credits: ' + data.credits;
    }
    if (keyEl) keyEl.textContent = data.api_key;
    if (curlEl) {
      const sampleBody = JSON.stringify(
        {
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
        },
        null,
        2,
      );
      curlEl.textContent = [
        'curl -X POST ' + baseUrl + '/v1/cn-us-landed-cost \\\\',
        '  -H "Authorization: Bearer ' + data.api_key + '" \\\\',
        '  -H "Content-Type: application/json" \\\\',
        "  -d '" + sampleBody + "'",
      ].join('\\n');
    }
    if (mcpEl) {
      mcpEl.textContent = JSON.stringify(
        {
          mcpServers: {
            unitcostlab: {
              url: baseUrl + '/mcp',
              headers: { Authorization: 'Bearer ' + data.api_key },
            },
          },
        },
        null,
        2,
      );
    }
    if (copyBtn) {
      copyBtn.setAttribute('data-key', data.api_key);
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener(
      'click',
      () => {
        const key = copyBtn.getAttribute('data-key') || (keyEl && keyEl.textContent) || '';
        if (!key) return;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard
            .writeText(key)
            .then(() => {
              copyBtn.textContent = 'Copied';
            })
            .catch(() => {
              copyBtn.textContent = 'Copy Failed';
            });
        }
      },
      { signal },
    );
  }

  async function runClaim(sessionId, attempt) {
    clearPoll();
    const clean = String(sessionId || '').trim();
    if (!/^cs_(?:test|live)_[A-Za-z0-9_]{8,128}$/.test(clean)) {
      setStatus('Enter a valid Stripe Checkout session_id (starts with cs_live_ or cs_test_).', 'error');
      return;
    }
    setStatus('Confirming Stripe Checkout session (' + attempt + '/6)...', 'info');
    try {
      const res = await fetch(claimUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: clean }),
        signal,
      });
      const data = await res.json();
      if (res.status === 202) {
        if (attempt < 6) {
          setStatus('Waiting for Stripe webhook confirmation (' + attempt + '/6)...', 'info');
          activeTimer = setTimeout(() => {
            void runClaim(clean, attempt + 1);
          }, 2000);
          return;
        }
        setStatus('Stripe webhook is still settling. Wait 10 seconds and submit again.', 'error');
        return;
      }
      if (!res.ok) {
        setStatus(data.message || data.error || 'Unable to claim key (HTTP ' + res.status + ').', 'error');
        return;
      }
      revealKey(data);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      setStatus('Network error while contacting ' + claimUrl + '. Refresh and try again.', 'error');
    }
  }

  if (manualForm) {
    manualForm.addEventListener(
      'submit',
      (ev) => {
        ev.preventDefault();
        const val = manualInput ? manualInput.value : '';
        void runClaim(val, 1);
      },
      { signal },
    );
  }

  const params = new URLSearchParams(window.location.search);
  const urlSession = (params.get('session_id') || '').trim();
  if (urlSession) {
    if (manualInput) manualInput.value = urlSession;
    void runClaim(urlSession, 1);
  }
})();
`;
