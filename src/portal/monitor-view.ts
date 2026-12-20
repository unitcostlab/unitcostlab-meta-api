import { webGeo } from '../../workbench_kit/index.mjs';
import { monitorRecipe } from '../monitors/recipe.js';
import { pagePath, type Locale } from './locales/index.js';
import type { MonitorCard } from './monitor-catalog.js';
import { monitorCopy } from './monitor-view-copy.js';
import { reportHighlights } from './monitor-view-report.js';

export { MONITOR_CSS } from './monitor-view-style.js';
export { MONITOR_JS } from './monitor-view-client.js';

const { escHtml, escAttr, safeJsonForScript } = webGeo;

function requestCode(product: string, input: unknown) {
  // Quote the here document delimiter so shell substitutions in sample strings cannot run.
  return [
    'curl -sS https://api.unitcostlab.com/v1/monitors/preview \\',
    '  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY:?}" \\',
    '  -H "Idempotency-Key: ${REQUEST_ID:?}" \\',
    '  -H "Content-Type: application/json" \\',
    "  --data-binary @- <<'UCL_PAYLOAD'",
    JSON.stringify({ product, input }, null, 2),
    'UCL_PAYLOAD',
  ].join('\n');
}

export function renderMonitorView(entry: MonitorCard, locale: Locale, scenarioId?: string): string {
  const { slug, title, summary, credits, scenarios } = entry;
  const sample = scenarios.find(s => s.id === scenarioId) ?? scenarios[0]!;
  const recipe = monitorRecipe(slug);
  const t = monitorCopy(locale, credits, recipe?.creditsPerCall);
  const path = '/monitors/' + encodeURIComponent(slug);
  const links = scenarios.map(s => `<a href="${escAttr(pagePath(path + '?scenario=' + encodeURIComponent(s.id), locale))}" class="mv-choice"${s.id === sample.id ? ' aria-current="page"' : ''} title="${escAttr(s.id + ' · ' + s.title)}">${escHtml(t.topics[s.id] ?? s.id)}</a>`).join('');
  const workflow = (id: string, text: string) =>
    `<a href="${path}/workflows/${id}?scenario=${encodeURIComponent(sample.id)}" download>${text} <span aria-hidden="true">↓</span></a>`;
  const panels = [
    ['input', t.input, JSON.stringify(sample.input, null, 2)],
    ['result', t.result, JSON.stringify(sample.result, null, 2)],
    ['curl', 'cURL', requestCode(slug, sample.input)],
  ] as const;
  return `<article class="mv" data-subject id="monitor-view" data-product="${escAttr(slug)}" data-credits="${credits}">
    <header class="mv-head">
      <div><h1>${escHtml(title)}</h1><p>${escHtml(summary)}</p></div>
      <a href="${escAttr(pagePath('/monitors', locale))}">← ${t.all}</a>
    </header>
    <section class="mv-board" aria-label="${t.example}">
      <div class="mv-toolbar">
        <strong class="mv-free"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" width="18" height="18"><circle cx="10" cy="10" r="8"/><path d="M6 10l3 3 5-6"/></svg>${t.example}</strong>
        <nav aria-label="${t.cases}">${links}</nav>
      </div>
      <div class="mv-panes">
        <div class="mv-report">
          <h2>${escHtml(sample.title)}</h2>
          ${reportHighlights(sample.id, sample.input, sample.result, locale)}
        </div>
        <div class="mv-code">
          ${panels.map(([id, name], i) => `<input type="radio" class="sr-only" id="mv-tab-${id}" name="mv-tab" aria-controls="mv-${id}"${i ? '' : ' checked'}><label for="mv-tab-${id}">${name}</label>`).join('')}
          <button class="mv-copy mv-js" type="button" id="mv-copy" data-copy-btn data-copy-target="mv-source-input"><span aria-live="polite">${t.copy}</span></button>
          ${panels.map(([id, name, text]) => `<div class="mv-panel" id="mv-${id}">${id === 'curl' ? `<p>${t.charge} ${t.shell}</p>` : ''}<pre id="mv-source-${id}" tabindex="0" aria-label="${name}" translate="no">${escHtml(text)}</pre></div>`).join('')}
        </div>
      </div>
      <div class="mv-actions">
        <p>${t.charge}</p>
        <div class="mv-row mv-js">
          <a href="#mv-live" data-mode="jobs">${t.myJobs}</a>
          <a href="#mv-live" data-mode="new">${t.newInput}</a>
          ${recipe ? `<a href="#mv-recipe" class="mv-button" data-mode="recipe">${t.automatic} · ${t.automaticRate} →</a>` : ''}
        </div>
      </div>
    </section>
    ${privateWorkspace(t, credits, recipe)}
    <section class="mv-workflows" id="workflows">
      <div><h2>${t.workflows}</h2><p>${t.automation}</p></div>
      <div class="mv-row">${workflow('python', 'Python')}${workflow('n8n', 'n8n')}${workflow('make', 'Make')}</div>
    </section>
    <div class="mv-refs mv-row">
      <strong>MCP</strong><code id="mv-endpoint" translate="no">https://api.unitcostlab.com/mcp${path}</code>
      <button class="mv-js" type="button" data-copy-btn data-copy-target="mv-endpoint" aria-label="${t.copy} MCP"><span aria-live="polite">${t.copy}</span></button>
      <a href="${path}/openapi.json">OpenAPI ↗</a>
    </div>
    <script type="application/json" id="mv-locale">${safeJsonForScript(t)}</script>
  </article>`;
}

function privateWorkspace(t: ReturnType<typeof monitorCopy>, credits: number, recipe: ReturnType<typeof monitorRecipe>) {
  return `<section id="mv-live" class="mv-workspace mv-js" hidden aria-labelledby="mv-live-title">
    <header class="mv-row">
      <h2 id="mv-live-title" tabindex="-1">${t.useData}</h2>
      <button type="button" id="mv-clear">${t.clear}</button>
    </header>
    <div class="mv-private">
      <label>${t.key}<input type="password" id="mv-key" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="text" placeholder="ama_live_…" maxlength="512"></label>
      <p>${t.policy}</p>
    </div>
    <div class="mv-row mv-switch">
      ${recipe ? `<button type="button" data-mode="recipe" aria-pressed="false">${t.automatic}</button>` : ''}
      <button type="button" data-mode="new" aria-pressed="true">${t.newInput}</button>
      <button type="button" data-mode="jobs" aria-pressed="false" id="mv-jobs">${t.myJobs}</button>
    </div>
    <section id="mv-new">
      ${recipe ? `<div id="mv-recipe" hidden data-price="${recipe.creditsPerCall}">
        <div class="mv-row">
          <label for="mv-target">${t.target} · JSON</label>
          <button type="button" id="mv-example">${t.useSample}</button>
        </div>
        <p>${recipe.id} · ${escHtml(recipe.title)}</p>
        <textarea id="mv-target" rows="5" spellcheck="false" autocomplete="off" translate="no" maxlength="65536"
          placeholder="${escAttr(JSON.stringify(recipe.inputExample, null, 2))}"></textarea>
      </div>` : ''}
      <div id="mv-upload">
      <div class="mv-row">
        <label for="mv-data">${t.input} · JSON</label>
        <button type="button" id="mv-sample">${t.useSample}</button>
      </div>
      <p>${t.format}</p>
      <textarea id="mv-data" rows="8" spellcheck="false" autocorrect="off" autocapitalize="none" autocomplete="off" translate="no" maxlength="65536"></textarea>
      <div class="mv-row mv-submit">
        <button type="button" class="mv-button" id="mv-preview">${t.analyze}</button>
        <button type="button" id="mv-config" aria-expanded="false" aria-controls="mv-schedule">${t.create} +</button>
      </div>
      </div>
      <div id="mv-schedule" hidden>
        <p id="mv-rate">${t.billing}</p>
        <div class="mv-settings">
          <label>${t.budget}<input type="number" id="mv-budget" required min="${credits}" max="1000" value="${credits * 3}"></label>
          <label>${t.interval}<input type="number" id="mv-interval" required min="1" max="168" value="24"></label>
          <label>${t.retention}<input type="number" id="mv-retention" required min="1" max="30" value="14"></label>
        </div>
        <label class="mv-changes"><input type="checkbox" id="mv-changes" checked>${t.changes}</label>
        <button type="button" id="mv-create">${t.start}</button>
      </div>
    </section>
    <section id="mv-existing" hidden>
      <div class="mv-row"><p>${t.jobInfo}</p><button type="button" id="mv-load">${t.load}</button></div>
      <div id="mv-list"></div>
      <section id="mv-job" hidden>
        <h3 id="mv-job-title"></h3>
        <p id="mv-stats"></p>
        <div class="mv-row">
          <button type="button" id="mv-refresh">${t.refresh}</button>
          <button type="button" id="mv-pause"></button>
        </div>
        <details id="mv-more">
          <summary>${t.upload}</summary>
          <p>${t.addInfo}</p>
          <textarea id="mv-add" rows="5" aria-label="${t.upload}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" translate="no" maxlength="65536" placeholder='{ "samples": [ … ] }'></textarea>
          <button type="button" id="mv-append">${t.append}</button>
        </details>
        <h3>${t.reports}</h3>
        <p id="mv-report-rate">${t.billing}</p>
        <div id="mv-reports"></div>
      </section>
    </section>
    <div id="mv-confirmation" hidden>
      <strong id="mv-warning"></strong>
      <div class="mv-row">
        <button type="button" id="mv-cancel">${t.cancel}</button>
        <button type="button" id="mv-confirm">${t.confirm}</button>
      </div>
    </div>
    <p role="status" id="mv-status" tabindex="-1"></p>
    <pre id="mv-output" tabindex="0" aria-label="${t.result}" translate="no" hidden></pre>
  </section>`;
}
