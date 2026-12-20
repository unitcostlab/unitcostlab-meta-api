/** Shared reference pages. Keep navigation, expandable examples and tables usable without JS. */
export const PAGES_CSS = `
.recipe-preview { overflow-wrap: anywhere; }
.recipe-preview h2 { margin: 14px 0 8px; }
.recipe-preview p { max-width: 55ch; margin-block: 8px; }
.recipe-preview > a, .recipe-groups a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  gap: 8px;
  color: var(--amber-deep);
  font-weight: 600;
}
.recipe-rate {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 18px;
  margin: 20px 0;
  padding: 15px 0;
  border-block: 1px solid var(--rule);
}
.recipe-rate span, .recipe-preview code { font-size: var(--fs-meta); color: var(--ink-muted); }
.recipe-groups { margin-bottom: 22px; }
.recipe-groups a { justify-content: space-between; border-bottom: 1px solid var(--rule); }
.recipe-groups a .icon { flex-shrink: 0; }
.official-title { margin: 32px 0 12px; }
.guide[data-subject^="recipe-"] pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.guide[data-subject^="recipe-"] .guide-actions { margin-top: 14px; }
.guide[data-subject^="recipe-"] h3 { margin-top: 16px; }
@media (max-width: 600px) {
  .guide .product-nav, .studio .product-nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .recipe-rate { margin: 10px 0; padding: 10px 0; }
  .recipe-row .api-price span { display: block; }
  .guide .recipe-row .guide-title { gap: 8px; }
  .guide .recipe-row h3 a::after { margin-left: 2px; }
}
.guide {
  --gutter: clamp(16px, 2vw, 28px);
  min-width: 0;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.guide :where(section, article, nav, div, summary, details, aside, form, input) { min-width: 0; }
.guide [id] { scroll-margin-top: 24px; }
.guide .seal-spec { display: block; max-width: 100%; margin: 22px 0 0; }
.guide-header { margin: 12px 0 28px; }
.guide-header h1 { text-wrap: balance; }
.guide-header p { max-width: 76ch; margin-top: 10px; color: var(--ink-muted); }
.guide-quick { display: none; }
.guide-columns {
  display: grid;
  grid-template-columns: minmax(212px, 22%) minmax(0,1fr);
  gap: clamp(20px, 3vw, 44px);
  align-items: start;
}
.guide-section + .guide-section { margin-top: 32px; }
.guide-section > h2 { margin-bottom: 12px; font-size: var(--fs-kpi); letter-spacing: -.025em; }
.guide-panel {
  padding: var(--gutter);
  background: var(--bg-sheet);
  border: 1px solid var(--rule);
  border-radius: 14px;
}
.guide-list { padding: 0 var(--gutter); }
.guide-list > * + *, .guide-links > * + * { border-top: 1px solid var(--rule); }
.guide p + p, .guide h2 + p, .guide h3 + p { margin-top: 8px; }
.guide .guide-note, .guide-links span, .guide .guide-group-count {
  color: var(--ink-muted);
  font-size: var(--fs-meta);
}
.guide-nav h2 { margin: 0 0 12px; }
.guide-nav > * + h2 { margin-top: 26px; }
.guide-nav > .guide-note { margin-top: 12px; }
.guide-nav > a, .guide-links > a, .guide-nav details a {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 44px;
  padding: 6px 0;
  color: var(--ink);
  text-decoration: none;
  font-weight: 500;
}
.guide-links > a { justify-content: space-between; }
.guide-links span { white-space: nowrap; }
.guide-nav a:hover, .guide-links a:hover, .guide summary:hover, .guide-title a:hover {
  color: var(--amber);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.guide summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 46px;
  padding-block: 4px;
  cursor: pointer;
  list-style: none;
  font-weight: 600;
}
.guide summary::-webkit-details-marker { display: none; }
.guide summary::after {
  content: '';
  display: block;
  flex: 0 0 8px;
  height: 8px;
  margin: -4px 3px 0 2px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
}
.guide details[open] > summary::after { transform: rotate(225deg); margin-top: 4px; }
.guide .guide-disclosure > summary { padding-block: 14px; }
.guide-disclosure[open] { padding-bottom: 18px; }
.guide-disclosure > p { max-width: 85ch; color: var(--ink-muted); }
.guide-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0 22px; }
.guide-actions > a, .guide-title a, .guide-plain, .scenario-card > a, .guide-quick > a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  min-width: 44px;
  font-weight: 600;
  text-decoration: none;
}
.guide-plain {
  font-size: var(--fs-meta);
  padding: 0;
  color: var(--amber-deep);
  background: transparent;
  border: 0;
  cursor: pointer;
}
.guide-actions > a:hover, .guide-plain:hover, .scenario-card > a:hover, .guide-quick > a:hover { text-decoration: underline; }
.guide .btn-copy-dark { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-meta); }
.guide .dark-slot { margin-top: 16px; border-radius: 12px; overflow: clip; }
.guide .dark-slot-bar { padding: 6px 16px; font-family: var(--font-body); }
.guide .dark-slot pre { max-height: 300px; padding: 16px; white-space: pre-wrap; overflow-wrap: anywhere; }
.guide .table-wrap { border-color: var(--rule); border-radius: 10px; }
.guide .ledger-table { min-width: 0; }
.guide .ledger-table :is(th,td) { padding: 12px 14px; font-family: var(--font-body); }
.guide .ledger-table th { border-color: var(--rule); white-space: normal; }
.guide .ledger-table code, .guide .ledger-table a { overflow-wrap: anywhere; }
.guide .geo-summary { margin: 0; padding: 0; border: 0; background: transparent; line-height: 1.65; }

/* Search and examples */
.guide .task-finder {
  display: grid;
  grid-template-columns: minmax(0,1fr) 190px auto;
  align-items: end;
  gap: 12px 16px;
  margin-bottom: 32px;
}
.guide .task-finder input { min-height: 48px; }
.guide .task-finder .btn-secondary { margin: 0; min-width: 112px; min-height: 48px; gap: 8px; }
.guide .task-finder p { grid-column: 1/-1; }
.guide .catalog-group > summary {
  justify-content: flex-start;
  margin-bottom: 8px;
  padding-block: 10px;
}
.guide .catalog-group > summary h2 { font-size: var(--fs-kpi); letter-spacing: -.025em; }
.guide .guide-group-count { margin-left: auto; white-space: nowrap; font-weight: 500; }
.api-row, .guide .scenario-card { padding: 14px 0 10px; }
.guide-title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px 16px;
}
.guide-title h3 { min-width: 0; }
.guide-title h3 a { color: var(--ink); }
.guide-title h3 a::after {
  content: '';
  width: 8px;
  height: 8px;
  margin: 0 2px 0 10px;
  border: solid var(--amber);
  border-width: 1.5px 1.5px 0 0;
  transform: rotate(45deg);
  flex: none;
}
.api-price { font-weight: 600; text-align: right; white-space: nowrap; }
.api-price span { font-size: var(--fs-meta); color: var(--ink-muted); margin-left: 10px; font-weight: 400; }
.guide .api-examples > summary {
  justify-content: flex-start;
  width: fit-content;
  color: var(--amber-deep);
  font-size: var(--fs-meta);
}
.guide .api-examples[open] { padding-bottom: 8px; }
.api-example {
  display: grid;
  grid-template-columns: minmax(0,1fr) auto;
  align-items: baseline;
  gap: 12px;
  padding-block: 6px;
  border-bottom: 1px solid var(--rule);
}
.api-example a { display: inline-flex; min-height: 44px; align-items: center; font-size: var(--fs-meta); }
.api-example a:last-child { text-decoration: none; font-weight: 600; }
.api-example p { margin-bottom: 8px; }
.guide .scenario-card:target {
  background: var(--bg-kraft);
  margin-inline: calc(-1 * var(--gutter));
  padding-inline: var(--gutter);
  outline: 2px solid var(--amber);
  outline-offset: -2px;
  border-radius: 12px;
}

/* Per-API result and reference */
.guide-detail {
  display: grid;
  grid-template-columns: minmax(0,2.4fr) minmax(268px,1fr);
  gap: clamp(20px, 3vw, 42px);
  align-items: start;
}
.guide-section > .guide-note + .guide-panel,
.guide-detail .guide-nav .guide-note + .guide-links { margin-top: 16px; }
.guide-detail .guide-nav .guide-panel + details { margin-top: 16px; border-bottom: 1px solid var(--rule); }
.call-rate .btn-secondary { width: 100%; margin-block: 18px 8px; }
.call-rate strong { font-size: var(--fs-kpi); letter-spacing: -.03em; }
.guide .sample-output h2 { font-size: var(--fs-sub); }
.guide .sample-output .kpi-strip { margin-block: 22px; gap: 20px; }
.guide .sample-output .kpi-cell { padding: 0; border: 0; }
.guide .sample-output .kpi-val { margin-block: 6px; }
.guide .sample-output .kpi-sub { font-family: var(--font-body); }
.guide .sample-output .proof-callout { border-radius: 8px; padding: 14px; }
.guide .sample-output .guide-disclosure { margin-top: 12px; }
.guide .sample-output .guide-disclosure:not([open]) > summary { padding-bottom: 0; }
.guide .sample-details { margin-top: 12px; }
.guide .scenario-card { display: grid; grid-template-columns: minmax(0,1fr) auto; column-gap: 16px; }
.guide .scenario-card h3 { font-size: var(--fs-body); padding-top: 10px; }
.guide .scenario-card > p { grid-column: 1; }
.guide .scenario-card > a { grid-area: 1/2; align-self: start; font-size: var(--fs-meta); }
.guide .scenario-card > details { grid-column: 1/-1; }
.guide .docs-nav details { border-bottom: 1px solid var(--rule); }
.guide .docs-nav details a { font-size: var(--fs-meta); padding-left: 12px; }
.guide .reference-row > summary code {
  display: block;
  font-weight: 400;
  color: var(--ink-muted);
  margin-top: 3px;
}
.guide .reference-row > div { padding-block: 8px; }
.guide .reference-row > div:target { scroll-margin-top: 100px; }
.guide .reference-row .table-wrap { margin: 14px 0; }
.guide .dark-slot + p { margin-top: 14px; }

/* Pack comparison and private receipt */
.credit-packs { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 18px; }
.guide .starter-pack { border-color: var(--amber); }
.guide .pack-amount {
  font-size: var(--fs-display);
  font-weight: 650;
  letter-spacing: -.04em;
  margin: 20px 0 8px;
  line-height: 1.12;
}
.guide .pack-capacity { border-top: 1px solid var(--rule); padding-top: 16px; margin-block: 18px; }
.credit-pack > a { width: 100%; margin: 0; }
.credit-help {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  align-items: center;
  justify-content: space-between;
  margin: 14px 0 32px;
}
.credit-help > a { display: inline-flex; align-items: center; min-height: 44px; font-size: var(--fs-meta); }
.guide .receipt-status { border: 0; border-radius: 8px; font-family: var(--font-body); }
.guide :is(.key-reveal-box, .receipt-warn, .claim-inline input) { border-radius: 8px; }
.guide .claim-inline .btn-primary { margin: 0; }
#manual-claim-form { margin-top: 18px; }
#manual-claim-form label { font-weight: 600; }
@media (scripting: none) {
  .guide [data-copy-btn], #manual-claim-form { display: none; }
}

@media (min-width: 941px) {
  .guide .catalog-nav { position: sticky; top: 24px; }
}
@media (max-width: 940px) {
  .guide-columns, .guide-detail { grid-template-columns: minmax(0,1fr); }
  .guide-quick { display: flex; flex-wrap: wrap; gap: 0 18px; align-items: center; font-size: var(--fs-meta); }
  .guide-quick span { margin-inline-start: auto; color: var(--ink-muted); }
  .guide-columns > .guide-nav:not(.recipe-sources) { order: 1; }
  .guide-columns > .recipe-sources .guide-links { display: flex; flex-wrap: wrap; gap: 0 16px; }
  .guide-columns > .recipe-sources .guide-links > a { min-width: 44px; border: 0; }
  .guide-columns > .guide-nav:not(.catalog-nav) {
    padding-top: 20px;
    border-top: 1px solid var(--rule);
  }
  .guide .catalog-nav h2:first-child, .catalog-nav .guide-links { display: none; }
  .guide .catalog-nav > * + h2 { margin-top: 0; }
  .credit-packs { gap: 10px; }
  .credit-pack { padding: 16px; }
  .guide .pack-capacity { font-size: var(--fs-meta); }
}
@media (max-width: 820px) {
  .guide .ledger-table :is(th,td) { padding: 10px; }
  .guide .task-finder { grid-template-columns: minmax(0,1fr) auto; }
  .guide .task-finder .field:first-child { grid-column: 1/-1; }
}
@media (max-width: 680px) {
  .guide-header { margin: 8px 0 20px; }
  .guide-section + .guide-section { margin-top: 24px; }
  .guide .catalog-group > summary h2 { font-size: var(--fs-sub); }
  .guide .catalog-group + .catalog-group { margin-top: 6px; }
  .guide .catalog-group + .catalog-group:not([open]) { border-bottom: 1px solid var(--rule); }
  .guide .task-finder { margin-bottom: 14px; gap: 12px 10px; }
  .guide .task-finder .btn-secondary { min-width: 84px; }
  .guide-title { gap: 12px; }
  .guide-title h3 { font-size: var(--fs-body); }
  .api-price, .guide .api-price span { display: block; margin: 0; font-size: var(--fs-meta); }
  .api-row, .guide .scenario-card { padding: 10px 0 6px; }
  .guide .scenario-card > :is(h3,p) { grid-column: 1/-1; }
  .guide .scenario-card > h3 { text-wrap: balance; }
  .guide .scenario-card > details { grid-row: 3; }
  .guide .scenario-card > a { grid-area: 3/2; z-index: 1; }
  .guide .task-finder .btn-secondary { padding-inline: 10px; }
  .api-example { display: block; }
  .guide .sample-output .kpi-strip { gap: 14px; }
  .guide .sample-output .kpi-val { font-size: var(--fs-sub); }
  .credit-packs { grid-template-columns: minmax(0,1fr); }
  .credit-pack { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 4px 12px; align-items: center; }
  .credit-pack > :is(h2,p) { grid-column: 1; margin: 0; }
  .guide .credit-pack p { margin: 0; }
  .guide .pack-amount { grid-column: 2; grid-row: 1 / span 2; text-align: right; }
  .guide .pack-capacity, .credit-pack > a { grid-column: 1/-1; }
  .guide .pack-capacity { padding-block: 8px; margin-top: 6px; }
  .credit-help { margin-block: 12px 20px; }
  .guide .claim-inline .btn-primary { width: 100%; }
}
@media (max-width: 640px) {
  .guide .ledger-table :is(th,td) { padding: 4px 0; }
  .guide .ledger-table tr { display: block; padding: 10px 12px; }
  .guide .ledger-table td { display: block; text-align: left; }
  .guide .ledger-table td::before { display: block; }
  .guide .ledger-table td.is-block-mobile::before { display: block; content: attr(data-label); }
  .guide .ledger-table td.num-col { display: flex; align-items: center; }
}
`;
