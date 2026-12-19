export const PORTAL_ASSET_VERSION = '20261220g';

export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">
  <rect width="32" height="32" fill="#211C17"/>
  <rect x="3" y="3" width="26" height="26" fill="none" stroke="#9E8F78" stroke-width="1.5"/>
  <rect x="6" y="6" width="20" height="20" fill="none" stroke="#E88B28" stroke-width="1"/>
  <path d="M9 10h3v10h4V10h3v13H9z" fill="#FAF6EE"/>
  <rect x="21" y="19" width="3" height="4" fill="#A85305"/>
</svg>`;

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

h1, h2, h3, p, ul, ol, dl, dd, pre, figure {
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

h2, h3 {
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

.is-hidden {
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

/* --- Form-7501 Static Charcoal Topbar (0 sticky overlap) --- */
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
  padding: 20px 24px 36px;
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

/* --- Double-Border Customs Ledger Stage ([data-subject]) --- */
.ledger-stage {
  position: relative;
  background-color: var(--bg-sheet);
  border: 2px solid var(--rule-strong);
  padding: 3px;
}

.ledger-inner {
  border: 1px solid var(--rule);
  padding: 20px 22px 22px;
  background-color: var(--bg-sheet);
}

/* Single Controlled Geometric Break: API-7501 Seal biting top seam (-10px) */
.seal-7501 {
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
  padding-bottom: 14px;
  border-bottom: 1px solid var(--rule);
}

.stage-lead {
  margin-top: 8px;
  font-size: var(--fs-body);
  color: var(--ink-muted);
  max-width: 68ch;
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

/* --- Live Deterministic Payload Inspector --- */
.inspector-section {
  margin-top: 16px;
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

.preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.preset-btn {
  min-height: 44px;
  padding: 8px 14px;
  background-color: var(--bg-kraft);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  border-radius: 2px;
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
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
  padding: 16px;
}

.inspector-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 14px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--rule);
}

.inspector-summary {
  margin-top: 8px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

/* 4-cell KPI Readout Strip */
.kpi-strip {
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.kpi-cell {
  background-color: var(--bg-sheet);
  border: 1px solid var(--rule);
  padding: 10px 12px;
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
}

/* Native SVG Stacked Cost Ruler */
.ruler-box {
  margin-top: 12px;
  padding: 10px 12px;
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
  gap: 6px 16px;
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
  margin-top: 12px;
  padding: 10px 12px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule-strong);
  font-size: var(--fs-meta);
  color: var(--ink);
}

.proof-callout strong {
  color: var(--green);
}

.proof-callout.is-alert strong {
  color: var(--claret);
}

.compliance-strip {
  margin-top: 8px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.compliance-strip .flag-tag {
  font-family: var(--font-mono);
  color: var(--claret);
  font-weight: 700;
}

/* Request / Response Split Dark Inspection Slots */
.payload-grid {
  margin-top: 12px;
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  gap: 10px;
  align-items: start;
}

.payload-grid.is-receipt {
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  align-items: start;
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
  white-space: nowrap;
  flex-shrink: 0;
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
  max-height: 250px;
  line-height: 1.45;
  white-space: pre;
}

.dark-slot pre.is-compact {
  max-height: 210px;
}

/* Code Snippet Tabs */
.snippet-block {
  margin-top: 14px;
  border: 1px solid var(--rule-strong);
  background-color: var(--bg-sheet);
  padding: 14px;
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
  transition: background-color 0.14s ease, color 0.14s ease;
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

/* Collapsible Live Key Try-It Form */
.try-panel {
  margin-top: 14px;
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
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.try-body {
  padding: 14px;
  background-color: var(--bg-sheet);
  border-top: 1px solid var(--rule);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

.field input::placeholder {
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

.try-output {
  margin-top: 10px;
}

/* --- Full-Width Asymmetric Meta-API Product Registry Band (65:35 Live vs Planned) --- */
.registry-band {
  margin-top: 20px;
}

.registry-asym-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.7fr);
  gap: 14px;
  align-items: start;
}

.registry-matrix-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  align-items: stretch;
}

.endpoint-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background-color: var(--white);
  border: 2px solid var(--ink);
  padding: 16px;
  min-width: 0;
}

.endpoint-proof {
  margin-top: 10px;
  padding: 8px 10px;
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule-strong);
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.sample-details {
  margin-top: 10px;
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

.planned-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.endpoint-live {
  background-color: var(--white);
  border: 2px solid var(--ink);
  padding: 16px;
}

.endpoint-top {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px 14px;
}

.status-live {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  font-weight: 700;
  color: var(--green);
}

.status-planned {
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  font-weight: 700;
  color: var(--ink-muted);
}

.endpoint-path {
  margin-top: 6px;
  font-family: var(--font-mono);
  font-size: var(--fs-meta);
  color: var(--ink);
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule);
  padding: 6px 10px;
  overflow-x: auto;
}

.endpoint-desc {
  margin-top: 10px;
  font-size: var(--fs-body);
  color: var(--ink);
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

.endpoint-links {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

.endpoint-links a {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  font-size: var(--fs-body);
  font-weight: 600;
}

.planned-grid {
  margin-top: 12px;
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 12px;
}

.endpoint-planned {
  background-color: var(--bg-kraft);
  border: 1px solid var(--rule-strong);
  padding: 14px;
  min-width: 0;
}

.endpoint-planned p {
  margin-top: 6px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

/* --- Right Rail (32%) --- */
.rail-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.rail-card {
  background-color: var(--bg-sheet);
  border: 1px solid var(--rule-strong);
  padding: 16px 18px;
}

.rail-card-head {
  padding-bottom: 10px;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 12px;
}

.rail-card-head p {
  margin-top: 4px;
  font-size: var(--fs-meta);
  color: var(--ink-muted);
}

.pack-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pack-row {
  background-color: var(--white);
  border: 1px solid var(--rule);
  padding: 12px;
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
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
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
  margin-top: 10px;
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
  padding: 10px 12px;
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
  gap: 8px;
  margin-bottom: 12px;
}

.contract-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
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
}

/* --- Tables (Docs & Pricing) --- */
.doc-block {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--rule);
}

.doc-block:first-of-type {
  margin-top: 14px;
  padding-top: 0;
  border-top: 0;
}

.doc-block p {
  margin-top: 6px;
  color: var(--ink-muted);
}

.table-wrap {
  margin-top: 10px;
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
  padding: 9px 10px;
  border-bottom: 1px solid var(--rule-strong);
  white-space: nowrap;
}

.ledger-table td {
  padding: 8px 10px;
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
  margin-top: 14px;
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
  padding: 16px;
  min-width: 0;
}

.pricing-card.is-starter {
  border: 2px solid var(--amber);
}

.pricing-card ul {
  margin: 10px 0 12px;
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
  margin-top: 10px;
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
  padding: 12px 14px;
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

/* --- Site Footer --- */
.site-footer {
  margin-top: 28px;
  border-top: 2px solid var(--rule-strong);
  background-color: var(--bg-kraft);
}

.footer-inner {
  max-width: 1380px;
  margin: 0 auto;
  padding: 16px 24px 24px;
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
  gap: 4px 14px;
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
@media (max-width: 1024px) {
  .layout-grid,
  .registry-asym-grid,
  .registry-matrix-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .pricing-packs-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .channel-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .topbar-inner {
    padding: 6px 14px;
  }
  .shell {
    padding: 14px 14px 28px;
  }
  .ledger-inner {
    padding: 16px 14px 18px;
  }
  .seal-7501 {
    right: 12px;
    top: -10px;
    width: 256px;
    height: 31px;
  }
  .stage-head {
    padding-right: 0;
    padding-top: 24px;
  }
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .payload-grid,
  .payload-grid.is-receipt,
  .planned-grid,
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .footer-inner {
    padding: 14px 14px 20px;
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
    padding: 4px 12px;
    gap: 4px 10px;
  }
  .nav-link {
    padding: 0 6px;
  }
  .shell {
    padding: 12px 10px 24px;
  }
  .ledger-inner {
    padding: 14px 12px 16px;
  }
  .seal-7501 {
    right: 8px;
    top: -10px;
    width: 248px;
    height: 30px;
  }
  .inspector-box,
  .snippet-block,
  .endpoint-live,
  .endpoint-card,
  .rail-card {
    padding: 12px;
  }
  .channel-strip {
    grid-template-columns: minmax(0, 1fr);
  }
  .preset-btn,
  .tab-btn {
    padding: 8px 10px;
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
    () => {
      ac.abort();
      for (const id of timers) clearTimeout(id);
      timers.clear();
    },
    { once: true },
  );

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
  const snippets = payload.snippets || {};

  const panel = document.getElementById('inspector-panel');
  const titleEl = document.getElementById('inspector-title');
  const htsEl = document.getElementById('inspector-hts');
  const summaryEl = document.getElementById('inspector-summary');
  const kpiUnitEl = document.getElementById('kpi-unit-landed');
  const kpiUnitSubEl = document.getElementById('kpi-unit-sub');
  const kpiDutyEl = document.getElementById('kpi-duty-pct');
  const kpiDutySubEl = document.getElementById('kpi-duty-sub');
  const kpiFeesEl = document.getElementById('kpi-cbp-fees');
  const kpiFeesSubEl = document.getElementById('kpi-cbp-sub');
  const kpiFreightEl = document.getElementById('kpi-freight');
  const kpiFreightSubEl = document.getElementById('kpi-freight-sub');
  const calloutEl = document.getElementById('inspector-callout');
  const complianceEl = document.getElementById('inspector-compliance');
  const reqJsonEl = document.getElementById('req-json');
  const resJsonEl = document.getElementById('res-json');
  const bytesEl = document.getElementById('res-bytes');

  const segFob = document.getElementById('seg-fob');
  const segDuty = document.getElementById('seg-duty');
  const segFees = document.getElementById('seg-fees');
  const segFreight = document.getElementById('seg-freight');
  const legFob = document.getElementById('leg-fob');
  const legDuty = document.getElementById('leg-duty');
  const legFees = document.getElementById('leg-fees');
  const legFreight = document.getElementById('leg-freight');
  const rulerSvg = document.getElementById('cost-ruler-svg');

  function fmtUsd(n) {
    return '$' + Number(n || 0).toFixed(2);
  }

  function renderPreset(id) {
    const p = presetsById.get(id);
    if (!p || !panel) return;
    panel.setAttribute('data-preset', p.id);

    document.querySelectorAll('[data-preset-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-preset-btn') === p.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const out = p.output;
    const sum = out.landed_cost_summary;
    const duty = out.duty_stack;
    const cbp = out.customs_clearance;
    const log = out.logistics;
    const comp = out.compliance_red_flags;
    const ub = p.unitBreakdown;

    if (titleEl) titleEl.textContent = p.label;
    if (htsEl) htsEl.textContent = 'HTS ' + out.classification.hts_code + ' · ' + out.meta.execution_mode;
    if (summaryEl) summaryEl.textContent = p.summary;

    if (kpiUnitEl) kpiUnitEl.textContent = fmtUsd(sum.landed_cost_per_unit_usd);
    if (kpiUnitSubEl) {
      kpiUnitSubEl.textContent =
        fmtUsd(sum.total_landed_cost_usd) + ' total (' + sum.landed_multiplier_vs_fob.toFixed(2) + 'x FOB)';
    }

    if (kpiDutyEl) {
      kpiDutyEl.textContent = duty.effective_total_duty_pct.toFixed(1) + '%';
      kpiDutyEl.classList.toggle('is-claret', duty.effective_total_duty_pct >= 25);
    }
    if (kpiDutySubEl) {
      kpiDutySubEl.textContent =
        'MFN ' + duty.mfn_rate_pct + '% + 301 ' + (duty.section_301_list_pct + duty.section_301_forced_labor_pct) + '%';
    }

    if (kpiFeesEl) kpiFeesEl.textContent = fmtUsd(sum.customs_fees_usd);
    if (kpiFeesSubEl) {
      kpiFeesSubEl.textContent =
        'MPF ' + fmtUsd(cbp.mpf_usd) + (cbp.hmf_usd > 0 ? ' + HMF ' + fmtUsd(cbp.hmf_usd) : ' · No HMF');
    }

    if (kpiFreightEl) {
      kpiFreightEl.textContent = log.freight_usd !== null ? fmtUsd(log.freight_usd) : 'Omitted';
    }
    if (kpiFreightSubEl) {
      if (log.chargeable_weight_kg !== null && log.actual_weight_kg !== null) {
        kpiFreightSubEl.textContent =
          log.chargeable_weight_kg + 'kg billed / ' + log.actual_weight_kg + 'kg actual';
      } else {
        kpiFreightSubEl.textContent = log.shipping_mode + ' · ' + log.freight_source;
      }
    }

    const totalW = 640;
    const wFob = Math.max(0, Math.round((ub.fobPct / 100) * totalW));
    const wDuty = Math.max(0, Math.round((ub.dutyPct / 100) * totalW));
    const wFees = Math.max(0, Math.round((ub.feesPct / 100) * totalW));
    const wFreight = Math.max(0, totalW - wFob - wDuty - wFees);

    if (segFob) {
      segFob.setAttribute('x', '0');
      segFob.setAttribute('width', String(wFob));
    }
    if (segDuty) {
      segDuty.setAttribute('x', String(wFob));
      segDuty.setAttribute('width', String(wDuty));
    }
    if (segFees) {
      segFees.setAttribute('x', String(wFob + wDuty));
      segFees.setAttribute('width', String(wFees));
    }
    if (segFreight) {
      segFreight.setAttribute('x', String(wFob + wDuty + wFees));
      segFreight.setAttribute('width', String(wFreight));
    }
    if (rulerSvg) {
      rulerSvg.setAttribute(
        'aria-label',
        'Unit landed cost breakdown for ' +
          p.label +
          ': FOB ' +
          ub.fobPct +
          '%, Duty ' +
          ub.dutyPct +
          '%, CBP Fees ' +
          ub.feesPct +
          '%, Freight ' +
          ub.freightPct +
          '%',
      );
    }

    if (legFob) legFob.textContent = 'FOB ' + fmtUsd(ub.fobPerUnit) + ' (' + ub.fobPct + '%)';
    if (legDuty) legDuty.textContent = 'Duty ' + fmtUsd(ub.dutyPerUnit) + ' (' + ub.dutyPct + '%)';
    if (legFees) legFees.textContent = 'CBP ' + fmtUsd(ub.feesPerUnit) + ' (' + ub.feesPct + '%)';
    if (legFreight) legFreight.textContent = 'Freight ' + fmtUsd(ub.freightPerUnit) + ' (' + ub.freightPct + '%)';

    if (calloutEl) {
      calloutEl.textContent = '';
      const strong = document.createElement('strong');
      if (log.packaging_optimization_hint) {
        calloutEl.classList.remove('is-alert');
        strong.textContent = 'Rate-Card Freight Optimization: ';
        calloutEl.appendChild(strong);
        calloutEl.appendChild(document.createTextNode(log.packaging_optimization_hint));
      } else {
        calloutEl.classList.add('is-alert');
        strong.textContent = '[!] Duty & Hazmat Alert: ';
        calloutEl.appendChild(strong);
        calloutEl.appendChild(
          document.createTextNode(
            duty.effective_total_duty_pct +
              '% stacked duty (' +
              (duty.section_301_list_heading || 'MFN') +
              ' + ' +
              (duty.section_301_forced_labor_heading || '9903.05.31') +
              ') + Ocean HMF ' +
              fmtUsd(cbp.hmf_usd) +
              '.',
          ),
        );
      }
    }

    if (complianceEl) {
      complianceEl.textContent = '';
      const tag = document.createElement('span');
      tag.className = 'flag-tag';
      tag.textContent = '[!] ' + comp.risk_level + ' PGA (' + comp.pga_agencies.join(', ') + '): ';
      complianceEl.appendChild(tag);
      const codes = comp.flags.map((f) => f.code).join(' · ');
      complianceEl.appendChild(document.createTextNode(codes || 'No mandatory PGA flags'));
    }

    if (reqJsonEl) {
      reqJsonEl.textContent = JSON.stringify(p.requestPayload, null, 2);
      reqJsonEl.scrollTop = 0;
      reqJsonEl.scrollLeft = 0;
    }
    if (resJsonEl) {
      resJsonEl.textContent = JSON.stringify(out, null, 2);
      resJsonEl.scrollTop = 0;
      resJsonEl.scrollLeft = 0;
    }
    if (bytesEl) bytesEl.textContent = p.responseBytes + ' B / 3072 B budget';
  }

  document.querySelectorAll('[data-preset-btn]').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        const id = btn.getAttribute('data-preset-btn');
        if (id) renderPreset(id);
      },
      { signal },
    );
  });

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
  const tryStatus = document.getElementById('live-try-status');
  const tryOutWrap = document.getElementById('live-try-output-wrap');
  const tryOutPre = document.getElementById('live-try-output');

  if (tryForm) {
    let activeFetchAc = null;
    tryForm.addEventListener(
      'submit',
      async (ev) => {
        ev.preventDefault();
        if (activeFetchAc) activeFetchAc.abort();
        activeFetchAc = new AbortController();
        const timeoutId = trackTimeout(() => activeFetchAc && activeFetchAc.abort(), 12000);

        const fd = new FormData(tryForm);
        const apiKey = String(fd.get('api_key') || '').trim();
        const htsCode = String(fd.get('hts_code') || '').trim();
        const origin = String(fd.get('origin_country') || 'CN').trim();
        const unitFob = Number(fd.get('unit_fob_usd'));
        const qty = Number.parseInt(String(fd.get('quantity') || '100'), 10);
        const mode = String(fd.get('shipping_mode') || 'express_air').trim();

        const reqBody = {
          hts_code: htsCode || '9503.00.0073',
          origin_country: origin,
          destination_country: 'US',
          unit_fob_usd: Number.isFinite(unitFob) && unitFob > 0 ? unitFob : 2.4,
          quantity: Number.isFinite(qty) && qty >= 1 ? qty : 100,
          shipping_mode: mode,
          include_cpsc_recalls: false,
        };

        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers.Authorization = 'Bearer ' + apiKey;

        if (tryStatus) tryStatus.textContent = 'Sending POST /v1/cn-us-landed-cost ...';
        try {
          const res = await fetch('/v1/cn-us-landed-cost', {
            method: 'POST',
            headers,
            body: JSON.stringify(reqBody),
            signal: activeFetchAc.signal,
          });
          const text = await res.text();
          let formatted = text.slice(0, 16384);
          try {
            formatted = JSON.stringify(JSON.parse(text), null, 2).slice(0, 16384);
          } catch {
            // keep raw bounded text
          }
          const rem = res.headers.get('x-credits-remaining');
          const ch = res.headers.get('x-billing-channel');
          const chargeNote = res.status === 200 ? 'Charged 1 credit' : 'Zero charge ($0.00)';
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
        } catch (err) {
          if (tryStatus) {
            tryStatus.textContent =
              err && err.name === 'AbortError'
                ? 'Request timed out (0 charge).'
                : 'Network error calling /v1/cn-us-landed-cost.';
          }
        } finally {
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
