import { webGeo } from '../../workbench_kit/index.mjs';
import { RECIPES } from '../recipes/index.js';
import { recipeText } from './locales/recipes.js';
import { createHash } from 'node:crypto';
import { PORTAL_VERSION } from './discovery.js';

import { PRODUCT_CSS } from './monitor-directory.js';
import { PAGES_CSS } from './pages.css.js';

export const BRAND_MARK = `<svg class="brand-mark" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="34" height="34" fill="none">
  <path d="M2 10 18 1l16 9-16 9Z" fill="#FF893D"/>
  <path d="m2 10 16 9v6L2 16Zm0 10 16 9v6L2 26Z" fill="#E45A12"/>
  <path d="m34 10-16 9v6l16-9Zm0 10-16 9v6l16-9Z" fill="#AD3705"/>
  <path d="m12 10 6-3.4 6 3.4-6 3.4Z" fill="#fff"/>
</svg>`;
export const FAVICON_SVG = BRAND_MARK;

export function renderOgCard(toolCount: number): string {
  const cards = RECIPES.slice(0, 12).map((r, i) => {
    const x = 72 + (i % 4) * 268;
    const y = 254 + Math.floor(i / 4) * 90;
    return `<g transform="translate(${x} ${y})">
      <rect width="252" height="78" fill="#FFFFFF" stroke="#9E8F78" stroke-width="1.5"/>
      <text x="12" y="23" fill="#145E41" font-size="14">${r.id} · ${r.creditsPerCall} CR ($${r.priceUsd.toFixed(2)})</text>
      <text x="12" y="52" fill="#1F1A15" font-size="16" font-weight="700">${webGeo.escHtml(recipeText(r, 'en').name)}</text>
    </g>`;
  }).join('');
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
  <text x="782" y="83" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700">UCL-SPEC · ${toolCount} APIS · 400/503=$0</text>
  <text x="72" y="180" fill="#1F1A15" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif" font-size="44" font-weight="700">UnitCostLab Meta-API Studio</text>
  <text x="72" y="218" fill="#52483D" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif" font-size="21">${RECIPES.length} multi-source recipes · ${toolCount - RECIPES.length} official data APIs · REST and Remote MCP</text>
  <line x1="72" y1="238" x2="1128" y2="238" stroke="#CEC3B0" stroke-width="1.5"/>
  <g font-family="ui-sans-serif, sans-serif">${cards}</g>
  <rect x="72" y="528" width="1056" height="44" fill="#E8DFCF" stroke="#9E8F78" stroke-width="1"/>
  <text x="90" y="556" fill="#1F1A15" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700">api.unitcostlab.com  ·  $0.01/Credit · ${toolCount} APIs  ·  Stripe Credits · Remote MCP (/mcp/recipes) · Apify PPE · Monid · x402</text>
</svg>`;
}

export const PORTAL_CSS = `:root {
  --bg-sand: #FAF9F6;
  --bg-sheet: #FFFFFF;
  --bg-kraft: #F4F2ED;
  --bg-ink-bar: #202120;
  --ink: #201F1C;
  --ink-muted: #64615B;
  --amber: #B5430A;
  --amber-deep: #963803;
  --amber-ink: #DE550E;
  --amber-bright: #FF934F;
  --amber-soft: #FFF3EA;
  --green: #11684F;
  --claret: #9C2D39;
  --rule: #E3E0D9;
  --rule-strong: #ABA69D;
  --white: #FFFFFF;
  --code-text: #F6F5F1;
  --code-muted: #C7C6C1;
  --code-line: #40413F;
  --code-key: #9DCEFB;
  --code-string: #B0E4C4;
  --code-number: #FFC78E;
  --code-literal: #D6B9FF;

  --fs-display: 42px;
  --fs-kpi: 24px;
  --fs-sub: 18px;
  --fs-body: 16px;
  --fs-meta: 14px;
  --font-body: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  --font-display: var(--font-body);
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --gutter: clamp(20px, 5vw, 70px);
  --content: 1232px;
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

.inline-code {
  background-color: var(--bg-kraft);
  color: var(--ink);
  padding: 1px 5px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  overflow-wrap: anywhere;
}

.mono-meta {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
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
  border-radius: 8px;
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

/* Single Callout Banner inside Inspector */
.proof-callout {
  margin-top: 10px;
  padding: 9px 12px;
  background-color: var(--bg-kraft);
  border-radius: 8px;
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

.dark-slot {
  background-color: var(--bg-ink-bar);
  color: var(--bg-sheet);
  border: 1px solid var(--ink);
  border-radius: 8px;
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
  scrollbar-color: var(--rule-strong) var(--bg-ink-bar);
  scrollbar-width: thin;
  overflow: auto;
  max-height: 230px;
  line-height: 1.45;
  white-space: pre;
}

.dark-slot pre.is-compact {
  max-height: 195px;
}

.btn-copy {
  min-width: 44px;
  min-height: 44px;
  padding: 8px 14px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--ink);
  border-radius: 8px;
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
  border-radius: 8px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
}

.btn-copy-dark:hover {
  background-color: var(--ink);
  color: var(--bg-sheet);
}

.try-body {
  padding: 14px;
  background-color: var(--bg-sheet);
  border-top: 1px solid var(--rule);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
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
  border-radius: 8px;
  font-size: var(--fs-body);
}

.field textarea {
  width: 100%;
  min-height: 132px;
  padding: 10px 12px;
  background-color: var(--white);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 8px;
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
  border: 1px solid var(--amber);
  border-radius: 8px;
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
  border: 1px solid var(--rule-strong);
  border-radius: 8px;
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
  border: 1px solid var(--amber);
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
  border-radius: 8px;
  font-family: var(--font-mono);
  font-size: var(--fs-body);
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

[hidden], html:not(.has-studio-js) .interactive { display: none !important; }
:where(button, summary, select) { cursor: pointer; }
button { padding: 0; border: 0; background: transparent; }
button:disabled, select:disabled { cursor: not-allowed; opacity: .65; }
:where(h1, h2, h3, h4, p, a, summary, code) { overflow-wrap: anywhere; }
h1 { letter-spacing: -.035em; text-wrap: balance; }
h2, h3 { letter-spacing: -.02em; }
a, button, select, summary { transition: color .14s, background-color .14s, border-color .14s; }
.icon, .brand-mark { flex: none; vertical-align: middle; }
.seal-spec { max-width: 100%; display: block; color: var(--ink-muted); }
.topbar, .site-footer { background: var(--bg-sheet); }
.topbar { border-bottom: 1px solid var(--rule); }
.topbar-inner, .footer-inner, .shell {
  margin-inline: auto;
  width: min(var(--content), 100% - var(--gutter) * 2);
}
.shell { padding-block: 42px 58px; }
.topbar-inner, .brand-link, .top-nav, .nav-link, .nav-actions, .spec-link, .nav-action, .footer-nav, .footer-nav a {
  display: flex;
  align-items: center;
}
.topbar-inner { min-height: 72px; gap: clamp(24px, 5vw, 74px); }
.topbar a, .site-footer a { text-decoration: none; min-height: 44px; }
.brand-link { gap: 9px; color: var(--ink); font-size: var(--fs-kpi); font-weight: 710; letter-spacing: -.04em; }
.top-nav { align-self: stretch; gap: clamp(18px, 2.6vw, 38px); }
.nav-link, .spec-link { color: var(--ink-muted); font-weight: 530; }
.nav-link { align-self: stretch; position: relative; }
.nav-link:hover, .spec-link:hover, .nav-link.is-current, .footer-nav a:hover { color: var(--amber); }
.nav-link.is-current::after, .preset-btn[aria-pressed=true]::after, .viewer-tabs [aria-selected=true]::after {
  content: "";
  position: absolute;
  inset: auto 0 -1px;
  height: 3px;
  background: var(--amber-ink);
  border-radius: 2px;
}
.nav-actions { margin-left: auto; gap: clamp(12px, 1.35vw, 22px); }
.spec-link, .footer-nav a { font-size: var(--fs-meta); gap: 6px; }
.spec-link .icon, .footer-nav .icon { width: 14px; height: 14px; }
.nav-action {
  gap: 9px;
  justify-content: center;
  padding: 0 18px;
  border-radius: 8px;
  font-weight: 620;
  font-size: var(--fs-meta);
  color: var(--white);
  background: var(--amber);
}
.nav-action:hover { color: var(--white); background: var(--amber-deep); }
.nav-action.secondary { color: var(--ink); border: 1px solid var(--rule); background: transparent; }
.nav-action.secondary:hover { background: var(--bg-kraft); }
.site-footer { border-top: 1px solid var(--rule); }
.footer-inner { display: flex; align-items: center; flex-wrap: wrap; gap: 14px 36px; padding-block: 28px; }
.footer-nav { flex-wrap: wrap; gap: 0 22px; }
.footer-nav a { min-width: 44px; color: var(--ink-muted); }
.footer-note { width: 100%; font-size: var(--fs-meta); color: var(--ink-muted); }
.dark-slot :focus-visible, .code-viewer :focus-visible { outline: 2px solid var(--amber-bright); outline-offset: -3px; }
@media (max-width: 960px) {
  .spec-link { display: none; }
  .shell { padding-block: 30px 36px; }
}
@media (max-width: 820px) {
  :root { --fs-display: 32px; --gutter: 20px; }
  .topbar-inner { flex-wrap: wrap; gap: 0 12px; padding-top: 8px; }
  .top-nav { order: 3; width: 100%; gap: 32px; margin-top: 3px; }
  .nav-link { font-size: var(--fs-meta); min-width: 44px; justify-content: center; }
  .brand-link { gap: 6px; font-size: var(--fs-sub); }
  .brand-mark { width: 28px; height: 28px; }
  .nav-action { padding: 0 14px; gap: 6px; }
  .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ledger-table td a { display: inline-flex; align-items: center; min-width: 44px; min-height: 44px; }
}
@media (max-width: 600px) {
  :root { --fs-display: 30px; --fs-kpi: 22px; --gutter: 16px; }
  .top-nav { justify-content: space-between; gap: 0; }
  .shell { padding-top: 24px; }
  .footer-inner { align-items: start; flex-direction: column; }
  .form-grid { grid-template-columns: minmax(0,1fr); }
  .claim-inline input { min-width: 0; }
}
@media (max-width: 359px) {
  :root { --gutter: 12px; --fs-display: 26px; }
  .nav-action { padding-inline: 10px; }
}

/* Studio */
.studio, .studio-directory, .connect-strip { --inset: clamp(20px, 2.4vw, 32px); }
.studio, .studio-directory { font-variant-numeric: tabular-nums; }
.studio-head, .report-heading, .directory-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.studio-head { margin-bottom: 30px; }
.studio-head p { color: var(--ink-muted); margin-top: 10px; }
.studio-search {
  position: relative;
  width: min(32%, 348px);
  flex: none;
}
.studio-search input {
  width: 100%;
  height: 50px;
  border-radius: 10px;
  border: 1px solid var(--rule);
  background: var(--white);
  padding: 0 14px 0 48px;
  font-size: var(--fs-body);
}
.studio-search input:hover { border-color: var(--rule-strong); }
.studio-search input::placeholder { color: var(--ink-muted); opacity: 1; }
.studio-search button {
  position: absolute;
  left: 2px;
  top: 3px;
  width: 44px;
  height: 44px;
  color: var(--ink-muted);
}
.studio-search .icon { width: 21px; height: 21px; }
.studio-search button:hover { color: var(--amber); }
.workbench { border: 1px solid var(--rule); border-radius: 16px; background: var(--white); }
.sample-picker, .preset-quick-group, .preset-btn, .more-samples, .preview-note,
.report-notes summary, .try-panel > summary, .api-group summary, .studio-info summary,
.directory-head a, .connect-strip a, .scenario-brief a, #request-only a {
  display: flex;
  align-items: center;
}
.sample-picker {
  padding: 0 var(--inset);
  min-height: 68px;
  border-bottom: 1px solid var(--rule);
  justify-content: space-between;
  gap: 10px;
}
.preset-quick-group { gap: clamp(16px, 2.8vw, 44px); align-self: stretch; }
.preset-btn, .more-samples {
  position: relative;
  gap: 9px;
  min-height: 44px;
  color: var(--ink-muted);
  font-size: var(--fs-body);
  font-weight: 560;
  letter-spacing: -.015em;
}
.preset-btn { align-self: stretch; }
.preset-btn .icon { width: 20px; height: 20px; }
.preset-btn[aria-pressed=true], .preset-btn:hover { color: var(--amber); }
.preset-btn[aria-pressed=true]::after { height: 3px; }
.more-samples {
  cursor: pointer;
  justify-content: center;
  font-size: var(--fs-meta);
  padding-inline: 14px;
  color: var(--ink);
  border: 1px solid var(--rule);
  border-radius: 8px;
}
.more-samples:hover { background: var(--bg-sand); border-color: var(--rule-strong); }
.more-samples:focus-within { outline: 2px solid var(--amber); outline-offset: 2px; }
.mobile-sample { display: none; }
.more-samples select { position: absolute; inset: -1px; width: calc(100% + 2px); height: calc(100% + 2px); opacity: 0; }
.sample-pair {
  padding: var(--inset);
  display: grid;
  grid-template-columns: minmax(0,1.15fr) minmax(0,1fr);
  align-items: start;
  gap: clamp(24px, 3.5vw, 52px);
}
.sample-pair > * { min-width: 0; }
.sample-report { padding: 4px 0; }
.report-heading h2, .scenario-brief h2, #request-only h2, .directory-head h2, .connect-strip h2 {
  font-size: var(--fs-kpi);
  letter-spacing: -.03em;
}
.preview-note { color: var(--green); gap: 6px; font-size: var(--fs-meta); font-weight: 550; flex: none; }
#inspector-summary, .scenario-brief p, #request-only p { color: var(--ink-muted); margin-top: 7px; }
.scenario-brief { display: grid; gap: 12px; align-content: start; }
.scenario-brief a, #request-only a, .directory-head a, .connect-strip a {
  color: var(--amber);
  gap: 8px;
  min-height: 44px;
  font-weight: 600;
  font-size: var(--fs-meta);
  text-decoration: none;
}
.scenario-brief a:hover, #request-only a:hover, .directory-head a:hover, .connect-strip a:hover { text-decoration: underline; }
#request-only { grid-column: 1 / -1; }
.breakdown {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 41%) minmax(0, 1fr);
  gap: clamp(16px, 2.6vw, 37px);
  margin: 25px 0;
}
.dial { position: relative; max-width: 230px; }
.dial svg { display: block; width: 100%; height: auto; }
.tick { stroke: var(--rule-strong); }
.tick.long { stroke: var(--ink-muted); }
.slice { stroke: currentColor; stroke-width: 25; }
.slice-0 { color: #F57932; }
.slice-1 { color: #F6BD58; }
.slice-2 { color: #8E83BB; }
.slice-3 { color: #40978E; }
.dial .kpi-cell {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 0;
  padding: 0 19%;
  text-align: center;
  gap: 5px;
}
.dial .kpi-val { order: -1; font-size: var(--fs-kpi); letter-spacing: -.04em; }
.dial .kpi-val[data-compact] { font-size: var(--fs-sub); }
.dial .kpi-val[data-number] { font-size: var(--fs-display); }
.dial .kpi-label { line-height: 1.15; }
.breakdown-key { list-style: none; padding: 0; }
.breakdown-key li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto 56px;
  align-items: center;
  gap: 10px;
  padding: 12px 0;
  font-size: var(--fs-meta);
  overflow-wrap: anywhere;
}
.breakdown-key li + li { border-top: 1px solid var(--rule); }
.swatch { width: 11px; height: 11px; background: currentColor; border-radius: 3px; }
.legend-name { font-size: var(--fs-body); }
.legend-share { color: var(--ink-muted); text-align: right; }
.breakdown-key strong { color: var(--ink); font-weight: 640; font-size: var(--fs-body); }
.report-notes summary, .try-panel > summary, .api-group summary, .studio-info summary {
  gap: 10px;
  font-weight: 590;
  list-style: none;
  min-height: 48px;
}
:where(.report-notes, .try-panel, .api-group, .studio-info) > summary::-webkit-details-marker { display: none; }
:is(.report-notes, .try-panel, .api-group, .studio-info) > summary .icon:last-child { margin-left: auto; transition: transform .14s; }
:is(.report-notes, .try-panel, .api-group, .studio-info)[open] > summary .icon:last-child { transform: rotate(180deg); }
:is(.report-notes, .try-panel, .api-group, .studio-info) > summary:hover { color: var(--amber); }
.report-actions { position: relative; border-top: 1px solid var(--rule); padding-top: 6px; }
.report-notes summary { width: fit-content; font-size: var(--fs-meta); color: var(--ink-muted); }
.sample-references summary { min-height: 44px; padding-block: 11px; }
#review-note:empty { display: none; }
#primary-detail { font-weight: 620; margin-top: 6px; }
#report-docs {
  position: absolute;
  top: 6px;
  right: 0;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
  font-size: var(--fs-meta);
  font-weight: 600;
  color: var(--amber);
}
#report-docs:hover { text-decoration: underline; }
.report-notes .kpi-strip { grid-template-columns: repeat(3,minmax(0,1fr)); }
.report-notes .kpi-val { font-size: var(--fs-sub); }
.sample-source, .studio-info p { font-size: var(--fs-meta); color: var(--ink-muted); margin: 8px 0; }

/* Request, response and integration examples share one copy target. */
.code-viewer {
  background: var(--bg-ink-bar);
  color: var(--code-text);
  border-radius: 12px;
  overflow: clip;
  --code-height: 327px;
}
.viewer-bar, .viewer-tabs, .viewer-tabs button, .language-tabs, .copy-code, .response-meta,
.method-line, .viewer-bar h3, #copy-mcp-url {
  display: flex;
  align-items: center;
}
.viewer-bar {
  justify-content: space-between;
  padding: 0 20px;
  gap: 12px;
  min-height: 56px;
  border-bottom: 1px solid var(--code-line);
}
.viewer-bar h3 { font-size: var(--fs-body); color: var(--white); gap: 10px; }
html:not(.has-studio-js) .viewer-bar:not(:has(h3)) { display: none; }
.viewer-tabs { align-self: stretch; gap: 24px; }
.viewer-tabs button, .language-tabs button, .copy-code, #copy-mcp-url {
  font-size: var(--fs-meta);
  font-weight: 540;
  color: var(--code-muted);
  gap: 7px;
  min-width: 44px;
  min-height: 44px;
  justify-content: center;
}
.viewer-tabs button { position: relative; align-self: stretch; }
.viewer-tabs button:hover, .language-tabs button:hover, .viewer-tabs [aria-selected=true], .copy-code:hover { color: var(--white); }
.viewer-tabs [aria-selected=true]::after { background: var(--amber-bright); height: 2px; }
.viewer-tabs .icon, .copy-code .icon { width: 16px; }
.language-tabs { padding-inline: 20px; gap: 16px; }
.language-tabs [aria-selected=true] { color: var(--amber-bright); }
.method-line, .response-meta { gap: 10px; padding: 14px 20px; font-family: var(--font-mono); font-size: var(--fs-meta); }
.method-line { color: var(--code-text); background: #292A29; }
.method-line span, .response-meta strong { color: var(--code-string); font-weight: 650; }
.response-meta, #snippet-label { color: var(--code-muted); }
.code-viewer pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--code-text);
  margin: 0;
  padding: 15px 20px;
  line-height: 1.7;
  color-scheme: dark;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--ink-muted) var(--bg-ink-bar);
  height: var(--code-height);
}
#res-json { height: calc(var(--code-height) - 49px); padding-top: 0; }
#snippet-code { height: calc(var(--code-height) - 88px); padding-top: 4px; }
#snippet-label {
  display: flex;
  align-items: center;
  font-size: var(--fs-meta);
  min-height: 44px;
  padding: 8px 20px;
  border-top: 1px solid var(--code-line);
}
.json-key { color: var(--code-key); }
.json-string { color: var(--code-string); }
.json-number { color: var(--code-number); }
.json-literal { color: var(--code-literal); }

/* Live requests are always separate from the free previews. */
.try-panel { border-top: 1px solid var(--rule); }
.try-panel > summary { gap: 12px; min-height: 68px; padding: 10px var(--inset); }
.try-panel > summary .icon:first-child { width: 22px; height: 22px; color: var(--amber); }
#live-price { color: var(--ink-muted); font-size: var(--fs-meta); font-weight: 450; }
.try-body { padding: var(--inset); border-radius: 0 0 16px 16px; }
.live-note { color: var(--ink-muted); margin-bottom: 20px; }
.live-note a { display: inline-flex; align-items: center; min-height: 44px; }
.quote-pricing summary { padding-block: 14px; }
#live-run { background: var(--amber); color: var(--white); border-color: var(--amber); }
#live-run:hover { background: var(--amber-deep); }
#live-try-output { white-space: pre-wrap; overflow-wrap: anywhere; }
.workbench noscript p { padding: 0 var(--inset) 20px; }
.workbench noscript a { display: inline-flex; align-items: center; min-height: 44px; }
.studio-directory { margin-top: 36px; }
.directory-head { margin-bottom: 12px; }
.api-groups, .connect-strip {
  display: grid;
  grid-template-columns: repeat(2, minmax(0,1fr));
  gap: 0 36px;
}
.api-group { border-block-start: 1px solid var(--rule); }
.api-group summary { min-height: 68px; gap: 14px; }
.api-group summary .icon:first-child { color: var(--ink-muted); width: 22px; height: 22px; }
.api-group a {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px;
  min-height: 48px;
  gap: 16px;
  font-size: var(--fs-meta);
  text-decoration: none;
  color: var(--ink);
  border-radius: 8px;
}
.api-group a span:last-child { flex: none; color: var(--ink-muted); }
.api-group a .icon { margin-left: 8px; }
.api-group a:hover { color: var(--amber); background: var(--amber-soft); }
.connect-strip {
  margin: 32px 0 14px;
  padding: var(--inset);
  align-items: center;
  border-radius: 14px;
  background: var(--bg-kraft);
}
.connect-strip p { color: var(--ink-muted); margin-top: 9px; }
.connect-strip a { width: fit-content; margin-top: 6px; }
.server-url {
  margin-top: 10px;
  display: flex;
  align-items: center;
  border: 1px solid var(--rule);
  background: var(--white);
  border-radius: 8px;
  padding: 5px 14px;
  gap: 10px;
  justify-content: space-between;
}
#copy-mcp-url { color: var(--amber); flex: none; }
.studio-info summary { font-size: var(--fs-meta); color: var(--ink-muted); }
.studio-info p { max-width: 90ch; line-height: 1.7; }
@media (max-width: 1180px) {
  .sample-pair { gap: 24px; }
  .breakdown { gap: 18px; }
  .breakdown-key li { gap: 8px; }
  .legend-name, .breakdown-key strong, .preset-btn { font-size: var(--fs-meta); }
  .dial .kpi-val[data-number] { font-size: var(--fs-kpi); }
  .studio-search { width: 298px; }
  .viewer-tabs { gap: 16px; }
}
@media (max-width: 1040px) {
  .studio-head { align-items: start; flex-direction: column; }
  .studio-search { width: 100%; }
  .sample-pair { grid-template-columns: minmax(0,1fr); }
  .preset-quick-group { gap: 16px; }
  .breakdown { grid-template-columns: minmax(0, 38%) minmax(0, 1fr); gap: 36px; max-width: 640px; margin: 20px auto; }
  .dial .kpi-val[data-number] { font-size: var(--fs-display); }
  .legend-name, .breakdown-key strong { font-size: var(--fs-body); }
  .code-viewer { --code-height: 275px; }
}
@media (max-width: 900px) {
  .preset-btn { gap: 6px; }
  .preset-btn .icon { width: 17px; }
  .more-samples { padding-inline: 10px; gap: 5px; }
  .api-groups, .connect-strip { grid-template-columns: minmax(0, 1fr); }
  .connect-strip { gap: 16px; }
}
@media (max-width: 820px) {
  .studio-head { margin-bottom: 20px; }
  .sample-picker { min-height: 60px; padding: 7px 10px; }
  .preset-quick-group, .all-label { display: none; }
  .mobile-sample { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .mobile-sample .icon { color: var(--amber); }
  .mobile-sample strong { font-weight: 640; color: var(--ink); }
  .more-samples { width: 100%; justify-content: space-between; color: var(--ink-muted); background: var(--bg-sand); }
  .sample-pair { gap: 16px; }
  .report-notes .kpi-strip { grid-template-columns: minmax(0,1fr); }
}
@media (max-width: 600px) {
  .studio, .studio-directory, .connect-strip { --inset: 16px; }
  .studio h1 { font-size: var(--fs-kpi); }
  .studio-head p { font-size: var(--fs-meta); margin-top: 6px; }
  .studio-head { gap: 12px; }
  .report-heading { gap: 8px; flex-wrap: wrap; }
  .report-heading h2 { font-size: var(--fs-sub); }
  .preview-note { gap: 4px; }
  .preview-note .icon { width: 16px; }
  #inspector-summary { font-size: var(--fs-meta); }
  .breakdown { grid-template-columns: minmax(0,1fr); margin: 20px 0 12px; gap: 12px; }
  .dial { width: 190px; margin-inline: auto; }
  .breakdown-key li { padding: 7px 0; }
  .breakdown-key strong, .legend-name { font-size: var(--fs-meta); }
  .report-actions { padding-top: 0; }
  #report-docs { top: 0; }
  .sample-pair { gap: 4px; }
  .scenario-brief { margin-bottom: 14px; gap: 6px; }
  .viewer-bar, .method-line, .language-tabs, .response-meta, .code-viewer pre, #snippet-label { padding-inline: 12px; }
  .code-viewer { --code-height: 280px; }
  .viewer-bar { gap: 6px; }
  .viewer-tabs { gap: 12px; }
  .viewer-tabs .icon { display: none; }
  .copy-code { gap: 4px; }
  .try-panel > summary { display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: 2px 8px; }
  #live-price { grid-area: 2/2/3/-1; }
  .try-panel > summary .icon:last-child { grid-area: 1/3; }
  .studio-directory, .connect-strip { margin-top: 24px; }
  .api-group summary { font-size: var(--fs-meta); gap: 8px; }
  .server-url { padding-inline: 8px; }
}
@media (max-width: 409px) {
  .copy-code .icon { display: none; }
  .viewer-tabs, .language-tabs { gap: 9px; }
}
@media (max-width: 375px) {
  .report-notes summary { gap: 5px; }
  .sample-pair { padding: 12px 8px; }
  .report-heading { flex-direction: column; align-items: start; }
  .sample-report, .scenario-brief { padding: 4px; }
  .viewer-bar { flex-wrap: wrap; padding: 0 8px; }
  .viewer-tabs { gap: 8px; }
  .directory-head { gap: 8px; flex-wrap: wrap; }
}

${PAGES_CSS}
${PRODUCT_CSS}
.locale-menu { position: relative; flex: 0 0 auto; color: var(--ink-muted); font-size: var(--fs-meta); }
.locale-menu summary {
  display: inline-flex; min-height: 44px; min-width: 44px; gap: 6px; padding-inline: 4px;
  font-weight: 600; align-items: center; justify-content: center; list-style: none; cursor: pointer;
}
.locale-menu summary::-webkit-details-marker { display: none; }
.locale-menu summary:hover, .locale-menu[open] summary { color: var(--amber); }
.locale-menu nav {
  position: absolute; top: calc(100% + 3px); right: 0; z-index: 20; min-width: 154px;
  border: 1px solid var(--rule); border-radius: 10px; padding: 5px; background: var(--bg-sheet);
}
.locale-menu nav > * {
  display: flex; padding: 0 12px; align-items: center; justify-content: space-between;
  border-radius: 6px; min-height: 44px; color: var(--ink);
}
.locale-menu nav > a:hover, .locale-menu nav > [aria-current] { background: var(--bg-kraft); color: var(--amber); }
.locale-menu nav > [aria-current] { font-weight: 650; }
:lang(zh) .nav-link, :lang(zh) .brand-link, :lang(zh) h1, :lang(zh) h2 { letter-spacing: normal; }
:lang(de) .sample-report, :lang(de) .studio-directory, :lang(de) .guide { hyphens: auto; overflow-wrap: anywhere; }
:lang(de) .report-heading { flex-wrap: wrap; }
:lang(de) .viewer-bar { flex-wrap: wrap; }
:lang(de) .dial .kpi-label { font-size: var(--fs-meta); line-height: 1.2; }
:lang(de) .guide code, :lang(de) pre, :lang(de) input { hyphens: none; }
@media (max-width: 1100px) {
  .topbar-inner { column-gap: 22px; }
  .spec-link { display: none; }
  .top-nav { gap: 18px; }
  .preset-quick-group { gap: 14px; }
  :lang(de) .preset-btn { font-size: var(--fs-meta); gap: 4px; }
  :lang(de) .all-label { white-space: nowrap; }
}
@media (max-width: 820px) {
  .topbar-inner { column-gap: 10px; }
  .top-nav { gap: 12px; }
  .nav-actions { gap: 8px; }
  :lang(zh) .viewer-tabs button { min-width: 44px; justify-content: center; }
  :lang(zh) .viewer-tabs { gap: 6px; }
  :lang(zh) .top-nav { justify-content: space-between; }
}
@media (max-width: 600px) {
  .top-nav { gap: 0; }
  .locale-menu nav { right: -14px; }
  .nav-action { padding-inline: 10px; white-space: nowrap; }
  :lang(de) .nav-action .icon { display: none; }
  :lang(de) .viewer-tabs { gap: 8px; }
  :lang(de) .viewer-bar { padding-inline: 8px; gap: 4px; }
  :lang(de) .copy-code .icon { display: none; }
}
@media (max-width: 380px) {
  .nav-action .icon, .locale-menu summary > span { display: none; }
  .nav-actions { gap: 2px; }
  .brand-link { font-size: var(--fs-body); }
  .brand-mark { width: 23px; height: 23px; }
  .topbar-inner { column-gap: 4px; }
  .nav-action { padding-inline: 8px; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;

// Links are functional without JS. Add the current fragment and public sample
// only. Never pass credentials, drafts or checkout IDs between language URLs.
const LOCALE_JS = String.raw`
  const localized = JSON.parse(document.getElementById('portal-locale')?.textContent || '{}');
  function tr(key, ...args) {
    const message = Object.hasOwn(localized, key) ? localized[key] : key;
    return args.length ? message.replace(/\{(\d+)\}/g, (_, n) => String(args[Number(n)])) : message;
  }
  function wireLocaleMenu(signal) {
    const menu = document.getElementById('locale-menu');
    if (!menu) return;
    const form = document.getElementById('live-try-form');
    const session = document.getElementById('manual-session-id');
    const summary = menu.querySelector('summary');
    const links = [...menu.querySelectorAll('a')];
    // Leave any pending operation, its retry key, or a displayed API key on
    // its original page. The translated tab starts without private data.
    const preserve = () => {
      for (const link of links) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    };
    if (session?.value) preserve();
    session?.addEventListener('input', preserve, { signal, once: true });
    form?.addEventListener('input', preserve, { signal, once: true });
    form?.addEventListener('submit', preserve, { signal, once: true });
    menu.addEventListener('toggle', () => {
      if (!menu.open) return;
      const picker = document.getElementById('preset-select');
      for (const link of links) {
        const url = new URL(link.href);
        if (picker?.value && picker.value !== 'plush-toy') url.searchParams.set('sample', picker.value);
        else url.searchParams.delete('sample');
        if (!session && document.getElementById(location.hash.slice(1))) url.hash = location.hash;
        else url.hash = '';
        link.href = url.href;
      }
    }, { signal });
    document.addEventListener('click', event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    }, { signal });
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        summary.focus();
      }
    }, { signal });
  }
`;

export const PORTAL_JS = `(() => {
  'use strict';
  ${LOCALE_JS}

  const ac = new AbortController();
  const { signal } = ac;
  wireLocaleMenu(signal);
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

  // Keep the original button label and SVG even on repeated clicks or a rejected write.
  const copyTimers = new WeakMap();
  function resetCopy(btn) {
    const previous = copyTimers.get(btn);
    if (!previous) return;
    clearTimeout(previous.timer);
    timers.delete(previous.timer);
    previous.label.textContent = previous.text;
    copyTimers.delete(btn);
  }

  async function copyText(text, btn) {
    resetCopy(btn);
    const label = btn.querySelector('span') || btn;
    const state = { label, text: label.textContent, timer: null };
    copyTimers.set(btn, state);
    try {
      await navigator.clipboard.writeText(text);
      if (copyTimers.get(btn) !== state || signal.aborted) return;
      label.textContent = tr('Copied');
    } catch {
      if (copyTimers.get(btn) !== state || signal.aborted) return;
      label.textContent = tr('Select to copy');
      const target = document.getElementById(btn.getAttribute('data-copy-target'));
      if (target) window.getSelection()?.selectAllChildren(target);
    }
    state.timer = trackTimeout(() => resetCopy(btn), 1800);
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

  const lang = document.documentElement?.lang || 'en';
  const toolPage = endpoint => endpoint.replace('/v1/', '/tools/') + (lang === 'en' ? '' : '?lang=' + encodeURIComponent(lang));
  const recipes = new Map((payload.recipes || []).map(r => [r.endpointPath, r]));
  const recipePanel = document.getElementById('recipe-preview');
  const responseTab = document.getElementById('view-response');
  const presetsById = new Map();
  if (Array.isArray(payload.presets)) {
    for (const p of payload.presets) presetsById.set(p.id, p);
  }
  const purchaseSnippets = payload.purchaseSnippets || {};
  let snippets = payload.snippets || {};
  const liveDefaults = payload.liveDefaults || {};

  const panel = document.getElementById('inspector-panel');
  const endpointEl = document.getElementById('inspector-endpoint');
  const methodEl = document.getElementById('inspector-method');
  let apiPath = endpointEl?.textContent;
  const titleEl = document.getElementById('inspector-title');
  const htsEl = document.getElementById('inspector-hts');
  const summaryEl = document.getElementById('inspector-summary');

  const kpiNodes = Array.from(document.querySelectorAll('#inspector-panel .kpi-cell'), node => ({
    label: node.querySelector('.kpi-label'),
    val: node.querySelector('.kpi-val'),
    sub: node.querySelector('.kpi-sub'),
  }));

  const rulerTitleEl = document.getElementById('ruler-title');
  const rulerMetaEl = document.getElementById('ruler-meta');
  const rulerSvg = document.getElementById('cost-ruler-svg');
  const slices = document.querySelectorAll('#cost-ruler-svg .slice');
  const legend = document.querySelectorAll('.breakdown-key li');

  const calloutEl = document.getElementById('inspector-callout');
  const complianceEl = document.getElementById('inspector-compliance');
  const reqJsonEl = document.getElementById('req-json');
  const resJsonEl = document.getElementById('res-json');
  const bytesEl = document.getElementById('res-bytes');

  const presetSelect = document.getElementById('preset-select');
  const requestOnly = document.getElementById('request-only');
  const requestExamples = document.getElementById('request-examples');
  const choice = document.getElementById('sample-choice');
  function showMonitor(id, endpoint) {
    const el = document.getElementById(id);
    if (!el) return;
    const target = payload.monitorSuggestions?.[endpoint];
    el.hidden = !target;
    const link = el.querySelector('a');
    if (!target || !link) return;
    link.href = target.path;
    link.textContent = target.text;
  }
  const reportDocs = document.getElementById('report-docs');

  function syncPicker(id) {
    let label = payload.recipes?.find(r => r.id === id)?.shortLabel || presetsById.get(id)?.shortLabel.replace(/^#\\d+\\s*/, '') || tr('Choose a sample');
    document.querySelectorAll('[data-preset-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-preset-btn') === id;
      if (active) label = btn.textContent.trim();
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (choice) choice.textContent = label;
    if (presetSelect && presetSelect.value !== id) presetSelect.value = id;
  }

  function renderRecipe(recipe) {
    panel.hidden = true;
    panel.removeAttribute('data-preset');
    requestOnly.hidden = true;
    snippetPanel.hidden = false;
    recipePanel.hidden = false;
    apiPath = recipe.endpointPath;
    syncPicker(recipe.id);
    showMonitor('sample-monitor', '');
    document.getElementById('recipe-title').textContent = recipe.id + ' · ' + recipe.shortLabel;
    for (const field of ['task', 'price', 'status', 'sources']) {
      document.getElementById('recipe-' + field).textContent = recipe[field];
    }
    document.getElementById('recipe-link').href = recipe.page;
    showJson(reqJsonEl, JSON.stringify(liveDefaults[apiPath].payload, null, 2));
    resJsonEl.textContent = '';
    bytesEl.textContent = '';
    responseTab.hidden = true;
    if (responseTab.getAttribute('aria-selected') === 'true') document.getElementById('view-request').click();
    snippets = purchaseSnippets[apiPath] || payload.snippets;
    renderTab(snippetPanel.dataset.tab);
  }

  function renderPreset(id) {
    const p = presetsById.get(id);
    if (!p || !panel) return;
    recipePanel.hidden = true;
    responseTab.hidden = false;
    panel.hidden = false;
    panel.setAttribute('data-preset', p.id);
    if (snippetPanel) snippetPanel.hidden = false;
    if (requestOnly) requestOnly.hidden = true;
    syncPicker(p.id);

    apiPath = p.endpointPath;
    showMonitor('sample-monitor', p.endpointPath);
    if (reportDocs) reportDocs.href = toolPage(p.endpointPath);
    document.getElementById('primary-detail').textContent = p.kpis[0].sub;
    document.getElementById('review-note').textContent = p.review;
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
          if (i === 0) {
            slot.val.toggleAttribute('data-number', item.value.startsWith('$') && item.value.length <= 6);
            slot.val.toggleAttribute('data-compact', item.value.length > 8);
          }
          slot.val.classList.toggle('is-green', item.tone === 'green');
          slot.val.classList.toggle('is-claret', item.tone === 'claret');
        }
        if (slot.sub) slot.sub.textContent = item.sub;
      }
    }

    if (rulerTitleEl) rulerTitleEl.textContent = p.rulerTitle;
    if (rulerMetaEl) rulerMetaEl.textContent = p.rulerMeta;
    if (rulerSvg) rulerSvg.setAttribute('aria-label', p.rulerAriaLabel);

    p.breakdown.forEach((item, i) => {
      slices[i].setAttribute('stroke-dasharray', item.dash);
      slices[i].setAttribute('stroke-dashoffset', item.offset);
      legend[i].querySelector('.legend-name').textContent = item.name;
      legend[i].querySelector('strong').textContent = item.amount;
      legend[i].querySelector('.legend-share').textContent = item.percent;
    });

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

    showJson(reqJsonEl, JSON.stringify(p.requestPayload, null, 2));
    showJson(resJsonEl, JSON.stringify(p.responsePayload, null, 2));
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
  const copyBtn = document.getElementById('copy-snippet-btn');
  const codePane = document.getElementById('pane-code');

  function syncMethod() {
    const language = codePane.hidden ? '' : snippetPanel.dataset.tab;
    methodEl.textContent = language === 'monid' ? 'GET' : 'POST';
    endpointEl.textContent = language === 'monid' ? snippets.monid.path
      : language === 'mcp' ? snippets.mcp.path : apiPath;
  }

  // Only tokenise the two read-only JSON samples. The DOM text is the exact
  // clipboard payload, including indentation. Never interpret it as markup.
  function showJson(el, text) {
    if (!el) return;
    const tokens = /"(?:[^"\\\\]|\\\\.)*"|-?\\d+(?:\\.\\d+)?(?:[Ee][+-]?\\d+)?|true|false|null/g;
    const content = document.createDocumentFragment();
    let last = 0;
    for (const token of text.matchAll(tokens)) {
      const value = token[0];
      content.append(text.slice(last, token.index));
      last = token.index + value.length;
      const span = document.createElement('span');
      span.className = value[0] === '"' ? (text[last] === ':' ? 'json-key' : 'json-string')
        : /[-0-9]/.test(value[0]) ? 'json-number' : 'json-literal';
      span.textContent = value;
      content.append(span);
    }
    content.append(text.slice(last));
    el.replaceChildren(content);
    el.scrollTop = el.scrollLeft = 0;
  }

  function wireTabs(selector, select) {
    const buttons = Array.from(document.querySelectorAll(selector));
    const activate = (btn) => {
      for (const tab of buttons) {
        tab.tabIndex = tab === btn ? 0 : -1;
        tab.setAttribute('aria-selected', String(tab === btn));
      }
      resetCopy(copyBtn);
      select(btn);
    };
    buttons.forEach(btn => {
      btn.addEventListener('click', () => activate(btn), { signal });
      btn.addEventListener('keydown', event => {
        const visible = buttons.filter(tab => !tab.hidden);
        const n = visible.length;
        const pos = visible.indexOf(btn);
        const next = { ArrowRight: (pos + 1) % n, ArrowLeft: (pos + n - 1) % n, Home: 0, End: n - 1 }[event.key];
        if (!Number.isInteger(next)) return;
        event.preventDefault();
        activate(visible[next]);
        visible[next].focus();
      }, { signal });
    });
    if (buttons.length) activate(buttons[0]);
  }

  function renderTab(tabKey) {
    if (!snippetPanel || !snippets[tabKey]) return;
    resetCopy(copyBtn);
    snippetPanel.dataset.tab = tabKey;
    syncMethod();
    if (snippetCode) {
      snippetCode.textContent = snippets[tabKey].code;
      snippetCode.setAttribute('aria-labelledby', 'tab-' + tabKey);
      snippetCode.scrollTop = snippetCode.scrollLeft = 0;
    }
    if (snippetLabel) snippetLabel.textContent = snippets[tabKey].title;
  }

  if (snippetPanel) {
    if (reqJsonEl) showJson(reqJsonEl, reqJsonEl.textContent);
    if (resJsonEl) showJson(resJsonEl, resJsonEl.textContent);
    wireTabs('[data-view]', btn => {
      const view = btn.dataset.view;
      const targets = { request: 'req-json', response: 'res-json', code: 'snippet-code' };
      for (const key of Object.keys(targets)) {
        document.getElementById('pane-' + key).hidden = key !== view;
      }
      copyBtn.dataset.copyTarget = targets[view];
      syncMethod();
    });
    wireTabs('[data-snippet-tab]', btn => renderTab(btn.dataset.snippetTab));
    document.documentElement.classList.add('has-studio-js');
  }

  const tryForm = document.getElementById('live-try-form');
  const tryEndpointEl = document.getElementById('live-endpoint');
  const tryPayloadEl = document.getElementById('live-payload');
  const tryStatus = document.getElementById('live-try-status');
  const tryOutWrap = document.getElementById('live-try-output-wrap');
  const tryOutPre = document.getElementById('live-try-output');

  const liveDecision = document.getElementById('live-decision');

  const cents = value => Number(value).toFixed(2).replace('.', lang === 'de' ? ',' : '.');
  const fmtUsd = value => '$' + cents(value);

  function modeLabel(mode) {
    return ({ express_air: tr('Express'), air_freight: tr('Air freight'), ocean_lcl: tr('Ocean LCL'), ocean_fcl: tr('Ocean FCL') })[mode] || mode;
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
    const action = code => lang === 'en' ? code.replaceAll('_', ' ').toLowerCase() : code;
    if (recipes.has(endpoint)) {
      const verdict = out.verdict ?? out.decision?.action ?? out.decision;
      if (typeof verdict === 'string') append('strong', action(verdict));
      if (typeof out.next_action === 'string') append('div', out.next_action);
      return;
    }
    if (out.cpsc_efiling && out.decision && out.recall_screening) {
      const recall = out.recall_screening;
      liveDecision.classList.toggle('is-alert', out.decision.action !== 'NO_FLAGS');
      append('strong', tr('Product review · ') + action(out.decision.action));
      append('div', out.decision.next_step);
      append('small', tr('CPSC recalls · ') + action(recall.status) + (recall.partial ? tr(' · Partial coverage') : '') +
        (recall.recall_numbers.length ? ' · ' + recall.recall_numbers.join(', ') : ''));
      const gaps = out.cpsc_efiling.missing_fields.concat(out.material_change_review?.missing || []);
      if (gaps.length) append('small', tr('Missing · ') + gaps.map(action).join(', '));
      return;
    }
    if (out.payment_review && out.sanctions_screening && out.trade_controls) {
      const review = out.payment_review;
      liveDecision.classList.toggle('is-alert', review.action !== 'VERIFY_BEFORE_PAYMENT');
      append('strong', tr('Supplier · ') + action(review.action));
      append('div', review.next_step);
      if (review.different_names.length) append('small', tr('Different names · ') + review.different_names.map(action).join(', '));
      append('small', 'DHS / OFAC · ' + action(out.sanctions_screening.status) + ' · BIS / CMIC · ' + action(out.trade_controls.status));
      if (out.registration_check) append('small', 'GLEIF · ' + action(out.registration_check.status));
      if (out.ownership_review) append('small', tr('Direct owners · ') + action(out.ownership_review.status));
      return;
    }
    if (out.fda_verification && out.lab_and_entity_audit) {
      const fda = out.fda_verification;
      const lab = out.lab_and_entity_audit.cpsc;
      liveDecision.classList.toggle('is-alert', out.risk_level !== 'LOW');
      append('strong', tr('Certificate review · ') + action(out.risk_level));
      if (fda.recall) append('div', tr('FDA recalls · ') + action(fda.recall.status) + (fda.recall.notice ? ' · ' + fda.recall.notice : '') +
        (fda.recall.partial ? tr(' · Partial coverage') : ''));
      if (lab) append('div', tr('CPSC lab · ') + action(lab.status));
      if (out.red_flags[0]) append('div', out.red_flags[0]);
      if (out.actionable_checklist[0]) append('small', out.actionable_checklist[0]);
      return;
    }
    if (out.payment_review && out.needs_verification) {
      liveDecision.classList.toggle('is-alert', out.payment_review.action !== 'STANDARD_DUAL_CONTROL');
      append('strong', tr('Payment review · ') + action(out.payment_review.action));
      append('div', out.needs_verification[0] || tr('Use normal dual control. No payment authorization.'));
      append('small', tr('Payee · ') + action(out.payment_review.payee_match) + tr(' · Live checks · ') + action(out.meta.live_checks_status));
      if (out.payment_review.reply_to_alignment) append('small', 'Reply-To · ' + action(out.payment_review.reply_to_alignment));
      append('small', tr('Sanctions · ') + action(out.sanctions_check.status) + (out.sanctions_check.refresh_required ? tr(' · Refresh required') : ''));
      return;
    }
    if (Array.isArray(out.packages) && out.overall_verdict) {
      liveDecision.classList.toggle('is-alert', out.overall_verdict !== 'APPROVED');
      append('strong', tr('Dependencies · ') + action(out.overall_verdict));
      append('small', out.meta.live_lookup_enabled ? tr('Direct packages · Registry and OSV') : tr('Offline · Caller evidence only'));
      const list = append('dl');
      list.className = 'package-actions';
      for (const item of out.packages) {
        const task = item.upgrade_path ? tr('test ') + item.upgrade_path.target_version :
          item.flags.includes('CONFLICTING_RELEASE_EVIDENCE') ? tr('recheck conflicting evidence') : action(item.next_action);
        row(list, item.name + '@' + (item.resolved_version || item.requested_version || '?'), task);
      }
      append('small', out.action_checklist[0]);
      return;
    }
    if (out.coverage && out.next_action && out.current_context) {
      const summary = out.summary;
      const coverage = out.coverage;
      liveDecision.classList.toggle('is-alert', out.verdict === 'PARTIAL_COVERAGE' || summary.stockouts_count > 0);
      append('strong', tr('Catalog · ') + action(out.verdict));
      append('div', out.next_action);
      if (out.verdict !== 'BASELINE_READY') {
        const list = append('dl');
        row(list, tr('Same basket · ') + coverage.matched_variants + tr(' variants'),
          summary.matched_basket_change_pct == null ? tr('Unavailable') : summary.matched_basket_change_pct + '%');
        const available = summary.in_stock_basket;
        if (available) {
          row(list, tr('In stock both times · ') + available.variants, available.change_pct == null
            ? available.before + ' → ' + available.after : available.change_pct + '%');
        } else append('small', tr('No matched variant confirmed in stock both times.'));
        row(list, tr('In-stock price cuts'), String(summary.in_stock_price_cuts_count));
        row(list, tr('Stockouts / restocks'), summary.stockouts_count + ' / ' + summary.restocks_count);
      }
      if (!out.current_context.complete || out.verdict === 'PARTIAL_COVERAGE') append('small', tr('Partial coverage · Check pagination before reporting additions or removals.'));
      if (coverage.unknown_availability) append('small', tr('Unknown availability · ') + coverage.unknown_availability);
      if (coverage.omitted_events) append('small', tr('Events outside this preview · ') + coverage.omitted_events);
      if (coverage.snapshot_omitted_products) append('small', tr('Products omitted from saved snapshot · ') + coverage.snapshot_omitted_products);
      return;
    }
    if (typeof out.decision?.action === 'string') {
      const d = out.decision;
      const ok = ['NO_CHANGE', 'USE_OFFICIAL_LINK',
        'KEEP', 'PLAN_VISIT'].includes(d.action);
      liveDecision.classList.toggle('is-alert', !ok);
      append('strong', tr('Next step · ') + action(d.action));
      if (out.next_action) append('div', out.next_action);
      if (endpoint === '/v1/saas-pricing-diff') {
        if (d.annual_delta_usd != null) append('div', d.plan_name + tr(' · Annual change ') + fmtUsd(d.annual_delta_usd));
        if (d.required_discount_pct != null) append('small', tr('Discount to keep budget · ') + d.required_discount_pct + '%');
        if (d.cost_scope) append('small', action(d.cost_scope));
      } else if (endpoint === '/v1/job-board-verify') {
        const job = out.matched_official_job;
        if (job) append('div', [job.title, job.location].filter(Boolean).join(' · '));
        append('small', tr('Match · ') + action(d.match_basis) + tr(' · Deadline ') + (d.valid_through || tr('not listed')));
      } else if (endpoint === '/v1/citation-freshness-check') {
        for (const i of d.priority_order) {
          const r = out.results[i];
          append('small', '#' + (i + 1) + ' ' + (r.sentence_ref || r.id) + ' · ' + action(r.action));
        }
      } else if (endpoint === '/v1/local-hours-holiday-check') {
        append('div', out.open_status_note);
        if (d.remaining_minutes != null) append('small', tr('Continuous minutes left · ') + d.remaining_minutes);
        if (d.next_window) append('small', tr('Next window · ') + d.next_window);
        if (out.dispatch_check) append('small', tr('Dispatch · ') + action(out.dispatch_check.action));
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
    const verdict = subtotal ? tr('Subtotal excluding freight') :
      p?.meets_target === false ? selected + tr(' misses target') :
      p?.meets_target ? selected + tr(' meets target') : selected + tr(' landed estimate');
    liveDecision.classList.toggle('is-alert', out.meta.quote_status !== 'estimate' || p?.meets_target === false);
    append('strong', verdict + (p?.margin_pct != null ? ' · ' + p.margin_pct.toFixed(2) + '%' : ''));
    append('div', tr('{0} total · {1} / imported unit', fmtUsd(sum.total_landed_cost_usd), fmtUsd(sum.landed_cost_per_unit_usd)));
    if (x) {
      const source = x.basis === 'carrier_quotes' ? tr('Carrier quotes') : x.basis === 'mixed' ? tr('Quote vs benchmarks') : tr('Freight benchmarks');
      const list = append('dl');
      for (const [mode, value] of Object.entries(x.landed_usd)) {
        row(list, modeLabel(mode), fmtUsd(value), mode === x.lowest_mode);
      }
      append('small', source + ' · ' + (x.saving_usd > 0 ?
        modeLabel(x.lowest_mode) + tr(' saves ') + fmtUsd(x.saving_usd) + (x.lowest_meets_target && !p?.meets_target ? tr(' and meets target.') : '.') :
        tr('Selected mode has the lowest total.')));
      if (x.saving_usd > 0 && x.lowest_margin_pct != null) {
        const best = append('dl');
        row(best, modeLabel(x.lowest_mode) + tr(' margin'), x.lowest_margin_pct.toFixed(2) + '%', x.lowest_meets_target);
        row(best, tr('Max FOB with ') + modeLabel(x.lowest_mode),
          x.lowest_max_unit_fob_usd == null ? tr('Infeasible') : fmtUsd(x.lowest_max_unit_fob_usd), x.lowest_meets_target);
        append('small', selected + tr(' · Selected mode'));
      }
    }
    const figures = p ? append('dl') : null;
    if (p && !subtotal) {
      row(figures, tr('Break-even price'), fmtUsd(p.break_even_price_usd));
      row(figures, tr('Target price'), fmtUsd(p.target_price_usd));
      if (p.margin_pct != null) {
        row(figures, tr('Contribution · {0} sold', p.sellable_units), fmtUsd(p.contribution_usd));
        row(figures, tr('Max FOB / unit'), p.max_unit_fob_usd == null ? tr('Infeasible') : fmtUsd(p.max_unit_fob_usd));
      }
    }
    if (p && 'max_freight_usd' in p) {
      row(figures, tr('Max freight / shipment'), p.max_freight_usd == null ? tr('Infeasible') : fmtUsd(p.max_freight_usd));
      if (!subtotal) append('small', tr('Limits for ') + selected + tr(' · Change only one cost at a time.'));
    }
    append('small', 'HTS ' + c.hts_code + ' · ' + c.description_short);
    if (c.disambiguation?.question) append('small', c.disambiguation.question);
    if (out.duty_stack?.section_301_exclusion) {
      const claim = out.duty_stack.section_301_exclusion;
      append('small', tr('Verify {0} · {1} reduction through {2}', claim.heading, fmtUsd(claim.saved_usd), claim.through));
    }
    if (out.meta.warnings.length) append('small', tr('Check · ') + out.meta.warnings.join(' · '));
    if (out.compliance_red_flags?.risk_level === 'HIGH') {
      const risk = out.compliance_red_flags;
      append('small', tr('High compliance risk · ') + risk.pga_agencies.join(', ') + tr(' · Review flags before ordering.'));
    }
    if (out.trade_remedy_radar && out.trade_remedy_radar.risk_level !== 'LOW') {
      append('small', tr('Trade remedy risk · ') + out.trade_remedy_radar.risk_level + tr(' · AD/CVD excluded from total'));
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
      if (activeFetchAc) return;
      const recipe = payload.recipes?.find(r => r.id === id);
      if (recipe) {
        if (endpoint !== recipe.endpointPath) {
          tryEndpointEl.value = recipe.endpointPath;
          tryEndpointEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
      if (!presetsById.has(id)) return;
      renderPreset(id);
      // A shipment sample can change the input while keeping the same route.
      // Leave independently edited form fields and JSON drafts intact.
      if (endpoint !== landed) return;
      field('editor').value = 'json';
      if (!manualJson) tryPayloadEl.value = JSON.stringify(presetsById.get(id).requestPayload, null, 2);
      tryOutWrap.classList.add('is-hidden'); showMonitor('live-monitor', '');
      tryOutPre.textContent = '';
      liveDecision.textContent = '';
      showEditor();
      if (manualJson) tryStatus.textContent = tr('Kept your edited JSON · Review before sending');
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
        ? tr('This paid subtotal excludes freight. Add a sale price to see your freight budget.')
        : basis === 'quote' ? tr('Enter the shipment total. Zero means explicitly free.')
        : basis === 'carriers' ? tr('Enter at least two comparable freight totals, including the selected mode. Omit unused modes. Exclude duties and CBP fees.')
        : tr('Leave the carrier quote blank for four benchmark rates. A quote overrides the selected mode only.');
    }
    function showEditor() {
      const guide = guided();
      document.getElementById('live-editor-wrap')?.classList.toggle('is-hidden', endpoint !== landed);
      document.getElementById('live-payload-wrap').classList.toggle('is-hidden', guide);
      tryPayloadEl.disabled = guide;
      fields?.classList.toggle('is-hidden', !guide);
      fields?.querySelectorAll('input, select').forEach(el => { el.disabled = !guide; });
      if (guide) updateBasis();
      const recipe = recipes.get(endpoint);
      submit.disabled = !!recipe && !recipe.configured;
      const credits = liveDefaults[endpoint].credits;
      const price = document.getElementById('live-price');
      if (price) price.textContent = tr('{0} credits (\${1}) per success', credits, cents(credits / 100));
      submit.textContent = (guide ? tr('Run quote') : tr('Send request')) + ' · ' + credits + (credits === 1 ? tr(' credit') : tr(' credits'));
      tryStatus.textContent = submit.disabled ? recipe.status : guide ? tr('Ready · Live recall lookup off') : tr('Ready · POST ') + endpoint;
    }
    tryEndpointEl.addEventListener('change', () => {
      const next = tryEndpointEl.value;
      if (!Object.prototype.hasOwnProperty.call(liveDefaults, next)) return;
      drafts.set(endpoint, tryPayloadEl.value);
      endpoint = next;
      const mcp = document.getElementById('mcp-endpoint-url');
      if (mcp) mcp.textContent = payload.mcpBase + (recipes.has(endpoint) ? '/mcp/recipes' : '/mcp/pack/data');
      const sample = JSON.stringify(liveDefaults[endpoint].payload, null, 2);
      tryPayloadEl.value = drafts.get(endpoint) ?? sample;
      tryOutWrap.classList.add('is-hidden'); showMonitor('live-monitor', '');
      tryOutPre.textContent = '';
      liveDecision.textContent = '';
      showEditor();
      // The paid form and sample picker are both entry points. Keep custom JSON in the form only.
      const recipe = recipes.get(endpoint);
      if (recipe) renderRecipe(recipe);
      else if (presetsById.get(panel?.dataset.preset)?.endpointPath !== endpoint) {
        const preset = payload.presets.find(p => p.endpointPath === endpoint);
        if (preset) renderPreset(preset.id);
        else {
          // A request example is not a computed response. Never carry over the previous tool.
          syncPicker('');
          if (recipePanel) recipePanel.hidden = true;
          showMonitor('sample-monitor', '');
          if (panel) {
            panel.hidden = true;
            panel.removeAttribute('data-preset');
          }
          if (snippetPanel) snippetPanel.hidden = true;
          if (requestExamples) requestExamples.href = toolPage(endpoint);
          if (requestOnly) requestOnly.hidden = false;
        }
      }
      if (!guided() && tryPayloadEl.value !== sample) {
        tryStatus.textContent = tr('Restored your edited JSON · Review before sending');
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
          tryStatus.textContent = err.message + tr(' No request sent.');
          return;
        }
      }
      showEditor();
      if (!guided() && manualJson) tryStatus.textContent = tr('Restored your edited JSON · Check the shipment before sending');
    }, { signal });
    for (const name of ['basis', 'shipping_mode']) field(name)?.addEventListener('change', updateBasis, { signal });
    field('quantity')?.addEventListener('input', () => {
      field('sellable_units').value = '';
      field('sellable_units').placeholder = tr('All imported units');
    }, { signal });
    tryForm.addEventListener('input', () => {
      tryOutWrap.classList.add('is-hidden'); showMonitor('live-monitor', '');
      tryOutPre.textContent = '';
      liveDecision.textContent = '';
      tryStatus.textContent = tr('Inputs changed · Run again to update');
    }, { signal });
    // A direct link to the shipment calculator opens the guided form. From
    // the studio, start with the payload actually shown in the free preview.
    const initialSample = presetsById.get(panel?.dataset.preset);
    if (initialSample && location.hash !== '#shipment' && endpoint === landed) {
      field('editor').value = 'json';
      tryPayloadEl.value = JSON.stringify(initialSample.requestPayload, null, 2);
    }
    showEditor();
    const requestedSample = new URLSearchParams(location.search).get('sample');
    if (requestedSample && presetsById.has(requestedSample)) selectSample(requestedSample);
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
      if (!order.hts_code && !order.product_description) throw new Error(tr('Enter HTS or a product description.'));
      if (fd.get('basis') === 'compare') {
        order.compare_shipping = true;
        order.carton_cm = numbers(['length', 'width', 'height']);
        Object.assign(order, numbers(['unit_weight_kg', 'units_per_carton']));
      } else if (fd.get('basis') === 'carriers') {
        order.freight_quotes_usd = numbers(carriers);
        if (Object.keys(order.freight_quotes_usd).length < 2) throw new Error(tr('Enter quotes for at least two modes.'));
      }
      const pricing = numbers(money);
      if (Object.keys(pricing).length) order.pricing = pricing;
      if (pricing.sellable_units > order.quantity || (pricing.selling_fee_pct || 0) + (pricing.target_margin_pct || 0) >= 100) {
        throw new Error(tr('Check sellable quantity and keep fees plus target below 100%.'));
      }
      return order;
    }
    tryForm.addEventListener(
      'submit',
      async (ev) => {
        ev.preventDefault();
        if (activeFetchAc || submit.disabled) return;
        const apiKey = document.getElementById('live-api-key').value.trim();
        let body;
        try {
          body = JSON.stringify(guided() ? buildShipment() : JSON.parse(tryPayloadEl.value));
        } catch (err) {
          tryStatus.textContent = (guided() ? err.message : tr('Invalid JSON syntax.')) + tr(' No request sent.');
          return;
        }
        const requestId = crypto.randomUUID();
        const headers = { 'Content-Type': 'application/json', 'X-Request-Id': requestId };
        if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
        const retry = retries.get(endpoint);
        headers['Idempotency-Key'] = retry?.body === body ? retry.id : requestId;
        activeFetchAc = new AbortController();
        const currentAc = activeFetchAc;
        const timeoutId = trackTimeout(() => currentAc.abort(), endpoint.startsWith('/v1/recipes/') ? 30000 : 12000);
        // A sample change during a paid request must not detach the response from its tool.
        const controls = [...tryForm.elements, ...document.querySelectorAll('[data-preset-btn], #preset-select')]
          .filter(el => !el.disabled);
        controls.forEach(el => { el.disabled = true; });
        liveDecision.textContent = '';
        tryOutWrap.classList.add('is-hidden'); showMonitor('live-monitor', '');
        tryStatus.textContent = tr('Sending POST ') + endpoint + '…';
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers,
            body,
            signal: currentAc.signal,
          });
          const text = await res.text();
          document.getElementById('live-limit').textContent = endpoint === landed ? '≤ 3 KB' : tr('≤ 16 KB shown');
          let formatted = text.slice(0, 16384);
          let output = null;
          try {
            output = JSON.parse(text);
            const pretty = JSON.stringify(output, null, 2);
            formatted = res.ok && pretty.length > 16384 ? JSON.stringify(output) : pretty.slice(0, 16384);
            if (res.ok) {
              document.getElementById('live-limit').textContent = new TextEncoder().encode(text).length + tr(' B · full result');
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
          let chargeNote = res.ok ? tr('Check balance for settlement') : tr('Zero charge ($0.00)');
          if (res.status === 200) {
            if (ch === 'stripe_credit') {
              const n = Number(chargedHdr || defaultCr);
              chargeNote = tr('Charged ') + n + (n === 1 ? tr(' credit') : tr(' credits'));
            } else if (ch === 'open_dev') {
              chargeNote = tr('Open Dev ($0.00)');
            } else if (ch) {
              chargeNote = tr('Settled via ') + ch;
            }
          }
          if (res.status === 409) chargeNote = duplicate ? tr('Duplicate request · no new debit') : tr('Check balance for settlement');
          if (res.status >= 500) chargeNote = tr('Check request ') + requestId;
          if (res.ok) {
            try {
              showDecision(output, endpoint);
              showMonitor('live-monitor', endpoint);
            } catch (error) {
              // The response was received. A display problem is never a transport failure.
              console.error('Decision summary unavailable', error);
              liveDecision.textContent = tr('Result received. Read the JSON below. Do not resubmit.');
            }
          } else if (pending) {
            liveDecision.textContent = tr('The earlier request is still in progress. Wait before retrying. This page keeps the same key for an unchanged request.');
          } else if (paid) {
            liveDecision.textContent = tr('The earlier request was charged. Its result cannot be replayed. Sending again starts a new paid check.');
          } else if (res.status === 409) {
            liveDecision.textContent = tr('Payment for the earlier request is unconfirmed. Check your balance before retrying.');
          } else if (output) liveDecision.textContent = output.message || output.issues?.[0]?.message || output.error;
          if (tryStatus) {
            tryStatus.textContent =
              'HTTP ' +
              res.status +
              ' · ' +
              chargeNote +
              (ch ? ' · ' + ch : '') +
              (rem ? tr(' · Credits left: ') + rem : '');
          }
          if (tryOutPre) tryOutPre.textContent = formatted;
          if (tryOutWrap) tryOutWrap.classList.remove('is-hidden');
        } catch {
          retries.set(endpoint, { body, id: headers['Idempotency-Key'] });
          tryStatus.textContent = tr('Response interrupted. Check balance before retrying. Request ') + requestId;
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

export const CHECKOUT_JS = `(() => {
  'use strict';
  ${LOCALE_JS}

  const root = document.getElementById('checkout-claim-root');
  if (!root) return;

  const claimUrl = root.getAttribute('data-claim-url') || '/v1/checkout/claim';
  const statusEl = document.getElementById('claim-status');
  const resultEl = document.getElementById('claim-result');
  const metaEl = document.getElementById('claim-meta');
  const keyEl = document.getElementById('claim-apikey');
  const copyBtn = document.getElementById('claim-copy-btn');
  const manualForm = document.getElementById('manual-claim-form');
  const manualInput = document.getElementById('manual-session-id');

  const ac = new AbortController();
  const { signal } = ac;
  wireLocaleMenu(signal);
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
    setStatus(tr('API key issued for order {0} ({1} credits ready).', data.order_no, data.credits), 'ok');
    if (resultEl) resultEl.classList.remove('is-hidden');
    if (manualForm) manualForm.classList.add('is-hidden');
    if (metaEl) {
      metaEl.textContent =
        tr('Order: {0}  |  Pack: {1}  |  Credits: {2}', data.order_no, data.pack_id, data.credits);
    }
    if (keyEl) keyEl.textContent = data.api_key;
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
              copyBtn.textContent = tr('Copied');
            })
            .catch(() => {
              copyBtn.textContent = tr('Copy Failed');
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
      setStatus(tr('Enter a valid Stripe Checkout session_id (starts with cs_live_ or cs_test_).'), 'error');
      return;
    }
    setStatus(tr('Confirming Stripe Checkout session ({0}/6)...', attempt), 'info');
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
          setStatus(tr('Waiting for Stripe webhook confirmation ({0}/6)...', attempt), 'info');
          activeTimer = setTimeout(() => {
            void runClaim(clean, attempt + 1);
          }, 2000);
          return;
        }
        setStatus(tr('Stripe webhook is still settling. Wait 10 seconds and submit again.'), 'error');
        return;
      }
      if (!res.ok) {
        const note = data.message || data.error;
        const lead = tr('Unable to claim key (HTTP {0}).', res.status);
        setStatus(note ? lead + ' ' + tr(note) : lead, 'error');
        return;
      }
      revealKey(data);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      setStatus(tr('Network error while contacting {0}. Refresh and try again.', claimUrl), 'error');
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

// Immutable asset URLs must change even when a portal fix ships within one API version.
export const PORTAL_ASSET_VERSION = PORTAL_VERSION + '-' +
  createHash('sha256').update(PORTAL_CSS).update(PORTAL_JS).update(CHECKOUT_JS).update(FAVICON_SVG).digest('hex').slice(0, 12);
