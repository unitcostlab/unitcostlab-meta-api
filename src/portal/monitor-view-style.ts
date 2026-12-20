export const MONITOR_CSS = `
.mv {
  --mv-pad: clamp(18px, 2.25vw, 32px);
  min-width: 0;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.mv :is(div, section, nav, header, pre, label, button, input, dd, dt, a, h2) { min-width: 0; }
.mv:not(.mv-ready) .mv-js { display: none; }
.mv p { color: var(--ink-muted); }
.mv :is(button, a) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  font-size: var(--fs-meta);
  font-weight: 620;
  text-decoration: none;
  text-align: center;
  gap: 7px;
}
.mv a:hover { text-decoration: underline; }
.mv-head, .mv-row, .mv-actions, .mv-toolbar, .mv-toolbar nav, .mv-workflows {
  display: flex; align-items: center; justify-content: space-between;
  flex-wrap: wrap; gap: 10px 20px;
}
.mv-head { align-items: start; margin-bottom: 26px; }
.mv-head > div { flex: 1 1 68%; }
.mv-head p { margin-top: 8px; font-size: var(--fs-sub); max-width: 74ch; }
.mv-board, .mv-workspace { background: var(--bg-sheet); border: 1px solid var(--rule); border-radius: 16px; }
.mv-toolbar { padding: 8px var(--mv-pad); border-bottom: 1px solid var(--rule); }
.mv-toolbar nav { gap: 4px; }
.mv-free { color: var(--green); display: inline-flex; gap: 8px; align-items: center; font-size: var(--fs-meta); }
.mv-choice { padding: 0 12px; border-radius: 8px; color: var(--ink-muted); }
.mv-choice[aria-current] { background: var(--amber-soft); color: var(--amber-deep); }
.mv-panes {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  padding: var(--mv-pad);
  gap: calc(var(--mv-pad) + 12px);
}
.mv-report { padding: 6px 0; }
.mv-report h2 { font-size: var(--fs-kpi); line-height: 1.3; text-wrap: pretty; }
.mv-timeline { padding: 24px 0 22px; }
.mv-timeline figcaption, .mv-timeline div { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.mv-timeline figcaption { font-weight: 620; }
.mv-timeline svg { display: block; width: 100%; margin: 8px 0; color: var(--amber); }
.mv-timeline time, .mv-timeline span { color: var(--ink-muted); font-size: var(--fs-meta); }
.mv-metrics > div {
  display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 0 12px;
  border-top: 1px solid var(--rule); padding: 10px 0;
}
.mv-metrics dd { font-size: var(--fs-sub); font-weight: 700; }
.mv .mv-note { font-size: var(--fs-meta); color: var(--claret); }
.mv-code {
  display: flex; flex-wrap: wrap; align-content: start;
  border-radius: 12px; background: var(--bg-ink-bar); color: var(--code-text);
  padding: 3px 8px 8px;
}
.mv-code label, .mv-code button {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0 10px; min-width: 44px; min-height: 48px;
  color: var(--code-muted); font-size: var(--fs-meta); font-weight: 620; cursor: pointer;
}
.mv-code .mv-copy { margin-left: auto; }
.mv-code input:checked + label { color: var(--white); border-bottom: 3px solid var(--amber-bright); padding-top: 3px; }
.mv-code input:focus-visible + label, .mv-code :focus-visible { outline: 2px solid var(--amber-bright); outline-offset: -2px; }
.mv-code :is(label, button):hover { color: var(--white); }
.mv-panel { display: none; flex-basis: 100%; border-top: 1px solid var(--code-line); }
#mv-tab-input:checked ~ #mv-input, #mv-tab-result:checked ~ #mv-result, #mv-tab-curl:checked ~ #mv-curl { display: block; }
.mv-panel p { color: var(--code-number); padding: 14px 12px 0; font-size: var(--fs-meta); }
.mv-panel pre, #mv-output {
  background: var(--bg-ink-bar); color: var(--code-text);
  white-space: pre-wrap; overflow: auto; overflow-wrap: anywhere; font-size: var(--fs-meta);
  line-height: 1.55; padding: 14px 12px; max-height: 324px; tab-size: 2;
}
#mv-curl pre { max-height: 240px; }
.mv-actions { padding: 16px var(--mv-pad); border-top: 1px solid var(--rule); }
.mv-actions p { flex: 1 1 340px; font-size: var(--fs-meta); }
.mv-workflows { padding: 30px 0 4px; }
.mv-workflows > div:first-child { flex: 1 1 336px; }
.mv-workflows p { margin-top: 4px; }
.mv-workflows a { padding: 0 14px; border: 1px solid var(--rule-strong); border-radius: 8px; }
.mv-refs { margin-top: 14px; justify-content: start; gap: 6px 14px; }
.mv-refs button { color: var(--amber); }
.mv-refs code { min-width: 0; }
.mv-workspace { margin-top: 22px; padding: var(--mv-pad); scroll-margin-top: 24px; }
.mv-workspace :is(label, p) { font-size: var(--fs-meta); }
.mv-workspace label { font-weight: 620; }
.mv-workspace button, .mv .mv-button { padding: 8px 14px; border: 1px solid var(--rule-strong); border-radius: 8px; }
.mv-workspace button:hover { border-color: var(--amber); color: var(--amber-deep); }
.mv .mv-button, .mv .mv-button:hover { color: var(--white); background: var(--amber); border-color: var(--amber); }
.mv .mv-button:hover { background: var(--amber-deep); text-decoration: none; }
.mv-private, .mv-settings { display: grid; gap: 14px; align-items: end; }
.mv-private { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); margin: 14px 0 20px; align-items: center; }
.mv-settings { grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 16px 0; }
.mv-workspace :is(input:not([type=checkbox]), textarea) {
  color: var(--ink); display: block; padding: 10px 12px; margin-top: 6px; width: 100%;
  border: 1px solid var(--rule-strong); border-radius: 8px; min-height: 46px; font-size: var(--fs-body);
}
.mv-workspace :is(input,textarea)::placeholder { color: var(--ink-muted); opacity: 1; }
.mv-workspace textarea { resize: vertical; font-family: var(--font-mono); line-height: 1.45; margin: 10px 0 14px; }
.mv-switch { border-bottom: 1px solid var(--rule); margin-bottom: 16px; justify-content: start; }
.mv-switch button { border: 0; border-bottom: 3px solid transparent; border-radius: 0; color: var(--ink-muted); }
.mv-switch button[aria-pressed=true] { border-color: var(--amber-ink); color: var(--amber-deep); }
.mv-submit { justify-content: start; }
#mv-schedule, #mv-job { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--rule); }
.mv-changes { display: flex; gap: 10px; align-items: center; min-height: 44px; margin-bottom: 12px; cursor: pointer; }
.mv-changes input { width: 44px; height: 44px; flex: none; margin: 0; accent-color: var(--amber); cursor: pointer; }
.mv-workspace summary { padding: 12px 0; min-height: 44px; font-weight: 620; color: var(--amber-deep); }
.mv-workspace #mv-stats { margin: 8px 0 14px; }
#mv-job .mv-row { justify-content: start; }
#mv-job h3 { margin: 15px 0 6px; }
#mv-list, #mv-reports { margin-top: 10px; display: grid; gap: 10px; }
#mv-list button { justify-content: start; text-align: left; }
#mv-list [aria-pressed=true] { color: var(--amber-deep); background: var(--amber-soft); border-color: var(--amber); }
#mv-reports > div { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid var(--rule); }
#mv-confirmation { margin-top: 16px; padding: 16px; background: var(--amber-soft); border-radius: 8px; }
#mv-confirmation .mv-row { margin-top: 12px; justify-content: start; }
#mv-confirm { color: var(--amber-deep); border-color: var(--amber); }
#mv-status:not(:empty) { margin-top: 12px; font-size: var(--fs-body); color: var(--green); font-weight: 600; }
#mv-status[data-error]:not(:empty) { color: var(--claret); }
#mv-output { margin-top: 10px; border-radius: 12px; }
@media (max-width: 920px) {
  .mv-board { display: grid; grid-template-columns: minmax(0, 1fr); }
  .mv-panes { display: contents; }
  .mv-actions { padding-block: 10px; }
  .mv-actions .mv-row { flex: 1 1 auto; }
  .mv-code { order: 1; margin: 0 var(--mv-pad) var(--mv-pad); }
  .mv-report { padding: var(--mv-pad); }
  .mv-head { gap: 6px; margin-bottom: 18px; }
  .mv-head > div { flex: 1 1 100%; }
  .mv-head p { font-size: var(--fs-body); }
  .mv-timeline { padding: 16px 0; }
  .mv-code pre { max-height: 244px; }
  .mv-private { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 600px) {
  .mv { --mv-pad: 15px; }
  .mv-head h1 { font-size: var(--fs-display); }
  .mv-toolbar, .mv-row { gap: 6px 12px; }
  .mv-toolbar nav { gap: 2px; }
  .mv-choice { padding: 0 7px; }
  .mv-settings { grid-template-columns: minmax(0, 1fr); }
  .mv-switch button, .mv-workflows a, .mv-code label, .mv-code button { padding-inline: 7px; }
}
@media (max-width: 370px) {
  .mv-head h1 { font-size: var(--fs-kpi); }
  .mv-code label, .mv-code button { padding-inline: 3px; }
}
`;
