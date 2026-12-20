import { webGeo } from '../../workbench_kit/index.mjs';
import { monitorRecipe } from '../monitors/recipe.js';
import { translate } from './monitor-view-copy.js';
import { messages, pagePath, type Locale } from './locales/index.js';
import { monitorCards, monitorCount, relatedMonitor, type MonitorCard } from './monitor-catalog.js';

const { escHtml, escAttr } = webGeo;
export type ProductKind = 'all' | 'sync' | 'monitors';

export function directoryPath(kind: ProductKind, query = '', cap?: number) {
  const path = kind === 'monitors' ? '/monitors' : '/tools';
  const params = new URLSearchParams();
  if (kind === 'sync') params.set('kind', 'sync');
  if (query) params.set('q', query);
  if (cap !== undefined) params.set('max_credits', String(cap));
  return path + (params.size ? '?' + params : '');
}

export function productNav(locale: Locale, syncCount: number, current?: ProductKind, query?: string, cap?: number) {
  const msg = messages(locale);
  const links: [ProductKind,string][] = [
    ['all', msg('products', syncCount + monitorCount)], ['sync', msg('immediate', syncCount)], ['monitors', msg('monitorTab', monitorCount)],
  ];
  return `<nav class="product-nav" aria-label="${msg('productsHeading')}">${links.map(([kind,label]) =>
    `<a href="${escAttr(pagePath(directoryPath(kind,query,cap),locale))}"${current === kind ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}

export function monitorRows(locale: Locale, cards: MonitorCard[], showPrice = false) {
  const msg = messages(locale);
  return `<div class="guide-panel guide-list">${cards.map(m => {
    const base = '/monitors/' + m.slug;
    const link = escAttr(pagePath(base, locale));
    const recipe = monitorRecipe(m.slug);
    const price = (recipe?.priceUsd ?? m.credits / 100).toFixed(2).replace('.', locale === 'de' ? ',' : '.');
    const check = translate(locale)('per check', '每次监测', '每次監測', 'pro Prüfung');
    return `<article class="monitor-row">
      <div class="guide-title">
        <h3><a href="${link}">${escHtml(m.title)}</a></h3>
        <div class="api-price">$${price}<span>${recipe ? check + ' · ' : ''}${msg('creditShort',recipe?.creditsPerCall ?? m.credits)}</span></div>
      </div>
      <p class="guide-note">${!showPrice && recipe ? escHtml(m.summary) + ' · ' : ''}${msg('monitorRate',m.credits)}</p>
      ${showPrice ? '' : `<div class="guide-actions">
        ${recipe ? `<a href="${link}#mv-recipe">${recipe.id} · ${translate(locale)('Schedule checks','定时监测','定時監測','Prüfungen planen')} →</a>` : ''}
        <a href="${link}">${msg('monitorSample')} →</a>
        <a href="${link}#workflows">${msg('monitorSamples')}</a></div>
        <details class="api-examples"><summary>${msg('examples')} (${m.scenarios.length})</summary>
        ${m.scenarios.map(s=>`<div class="api-example"><a href="${escAttr(pagePath(base+'?scenario='+s.id,locale))}">${s.id} · ${escHtml(s.title)}</a></div>`).join('')}</details>`}
    </article>`;
  }).join('')}</div>`;
}

export function monitorInfo(locale: Locale, origin: string, pricing: boolean) {
  const msg = messages(locale);
  const path = escAttr(pagePath('/monitors',locale));
  return `<section class="guide-section" id="monitors">
    <h2>${msg(pricing ? 'monitorPrices' : 'monitorConnect')}</h2>
    <div class="guide-panel">
      <p>${msg('monitorBilling')}</p>
      <p class="guide-note">${msg('monitorData')}</p>
      ${pricing ? '' : `<p>${msg('monitorDocs')}</p><p>MCP <code>${escHtml(origin)}/mcp/monitors</code></p>
      <p><code>GET /v1/monitors</code> · <code>POST /v1/monitors/jobs</code> · <code>POST /v1/monitors/preview</code></p>`}
      <div class="guide-actions"><a href="${path}">${msg('monitorSamples')} →</a>
        <a href="/openapi/monitors.json">${msg('monitorContract')}</a>
        <a href="/v1/monitors">JSON</a></div>
    </div>
    ${pricing ? monitorRows(locale, monitorCards(locale), true) : ''}
  </section>`;
}

export function monitorRecommendation(locale: Locale, slug: string) {
  const m = monitorCards(locale).find(entry => entry.slug === relatedMonitor(slug));
  if (!m) return '';
  const msg = messages(locale);
  return `<p class="monitor-next"><a href="${escAttr(pagePath('/monitors/'+m.slug,locale))}">${msg('monitorNext')} · ${escHtml(m.title)} →</a></p>`;
}

export function productMap(locale: Locale, slugs: string[]) {
  const msg = messages(locale);
  const cards = monitorCards(locale);
  return Object.fromEntries(slugs.flatMap(slug => {
    const m = cards.find(entry => entry.slug === relatedMonitor(slug));
    return m ? [['/v1/'+slug, { path: pagePath('/monitors/'+m.slug,locale), text: msg('monitorNext')+' · '+m.title+' →' }]] : [];
  }));
}

export const PRODUCT_CSS = `
.product-nav {
  display:flex; align-items:stretch; flex-wrap:wrap; gap: 0 20px;
  border-bottom: 1px solid var(--rule); margin-bottom: 20px;
}
.product-nav a, .monitor-next a {
  display:inline-flex; align-items:center; min-height:44px; color:var(--ink-muted);
  font-size:var(--fs-meta); font-weight:650; text-decoration:none;
}
.product-nav a { min-width:44px; justify-content:center; border-bottom:3px solid transparent; margin-bottom:-1px; }
.product-nav a[aria-current], .product-nav a:hover, .monitor-next a { color: #B5430A; }
.product-nav a[aria-current], .product-nav a:hover { border-color: #DE550E; }
.monitor-next a:hover { text-decoration:underline; }
.studio .product-nav { margin:-10px 0 16px; }
.monitor-row { padding:18px 0; }
.monitor-row .api-price { white-space:nowrap; text-align:right; }
.monitor-row .api-price span { display:block; }
.monitor-row .guide-actions { margin:4px 0 0; }
.monitor-row .api-example { display:block; }
.monitor-jump { display:inline-flex; align-items:center; min-height:44px; color:#B5430A; }
.guide-header .monitor-next { margin:0; }
#monitors .guide-panel + .guide-panel { margin-top:14px; }
.product-nav a:focus-visible, .monitor-next a:focus-visible { outline: 2px solid currentColor; outline-offset:2px; }
@media(max-width:600px) {
  .guide .task-finder .field:first-of-type { grid-column:1/-1; }
  .guide .task-finder .btn-secondary { white-space:nowrap; hyphens:none; }
  .guide .task-finder input[type=search] { font-size:var(--fs-body); }
  .product-nav { gap:0 8px; justify-content:space-between; }
  .studio .product-nav { margin:-4px 0 14px; }
  .product-nav a { letter-spacing:-.02em; }
}
`;
