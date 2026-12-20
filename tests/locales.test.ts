import { RECIPES } from '../src/recipes/index.js';
import { findRecipes } from '../src/portal/finder.js';
import { recipeText } from '../src/portal/locales/recipes.js';
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { createDirectoryFinder } from '../src/portal/finder.js';
import { locales, pagePath, type Locale } from '../src/portal/locales/index.js';
import { labels } from '../src/portal/locales/labels.js';
import { clientStrings } from '../src/portal/locales/client.js';
import { scenarios } from '../src/portal/locales/scenarios.js';
import { tools } from '../src/portal/locales/tools.js';
import { releaseGuidance } from '../src/portal/presets.js';

process.env.LOG_SILENT = '1';

describe('Portal language coverage and API boundaries', () => {
  const base = 'https://api.unitcostlab.com';
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', publicBaseUrl: base,
    stripeLinks: { starter_85: 'https://buy.stripe.com/testStarter', growth_460: 'https://buy.stripe.com/testGrowth', scale_2100: 'https://buy.stripe.com/testScale' },
  } });
  after(() => runtime.close());
  const app = createHttpApp(runtime);
  const catalog = getStudioToolCatalog(runtime.config);
  const finder = createDirectoryFinder(catalog);
  const languages = locales.filter(locale => locale !== 'en');
  const request = (path: string, accept = 'text/html') => app.request(path, { headers: { accept } });

  async function html(path: string, locale: Locale) {
    const response = await request(pagePath(path, locale));
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-language'), locale, path);
    assert.doesNotMatch(response.headers.get('content-security-policy')!, /unsafe-inline/);
    const page = await response.text();
    assert.ok(page.includes(`<html lang="${locale}">`));
    assert.equal(page.match(/<h1\b/g)?.length, 1);
    assert.doesNotMatch(page, /undefined credits|\}\s*edits|>undefined<|>NaN</);
    return page;
  }

  it('covers the public inventory, including every guidance item and scenario', () => {
    assert.deepEqual(Object.keys(tools).sort(), catalog.map(t => t.slug).sort());
    assert.deepEqual(Object.keys(scenarios).sort(), catalog.flatMap(t => t.scenarios.map(s => s.taskSlug)).sort());
    for (const locale of languages) {
      for (const t of catalog) {
        const copy = tools[t.slug]![locale];
        for (const value of [copy.name, copy.task, copy.description, copy.audience, copy.topics, ...copy.guidance]) {
          assert.ok(value.trim().length, t.slug);
        }
        assert.equal(copy.guidance.length, releaseGuidance(t.slug).length);
        assert.equal(finder.search(copy.name).matches[0]?.tool.slug, t.slug);
        for (const s of t.scenarios) {
          const [title, summary] = scenarios[s.taskSlug]![locale];
          assert.ok(title && title !== s.title && summary && summary !== s.summary, s.taskSlug);
          assert.equal(finder.search(title).matches[0]?.scenarios[0]?.taskSlug, s.taskSlug);
        }
      }
    }
  });

  it('only recommends registered MCP tools in translated descriptions', () => {
    const names = new Set([...catalog, ...RECIPES].map(t => t.mcpName));
    for (const [slug, translations] of Object.entries(tools)) {
      for (const [locale, { description }] of Object.entries(translations)) {
        const references = description.match(/\b(?:audit|calculate|check|diff|normalize|verify)_[a-z0-9_]+\b/g) ?? [];
        for (const name of references) assert.ok(names.has(name), `${slug} (${locale}) recommends ${name}`);
      }
    }
  });

  it('keeps every interpolation slot, protocol literal and fixed code fragment', () => {
    const slots = (s: string) => s.match(/\{\d+\}/g)?.sort() ?? [];
    const code = (s: string) => s.match(/<code[^>]*>[^<]*<\/code>/g)?.sort() ?? [];
    for (const [name, [english, ...translations]] of Object.entries(labels)) {
      for (const value of translations) {
        assert.ok(value.trim());
        assert.deepEqual(slots(value), slots(english), name);
        assert.deepEqual(code(value), code(english), name);
      }
    }
    for (const lang of languages) for (const area of ['home', 'checkout']) {
      for (const [english, translated] of Object.entries(clientStrings(lang, area))) {
        assert.ok(translated?.trim(), english);
        assert.deepEqual(slots(translated), slots(english));
      }
    }
  });

  it('provides reciprocal language links, localized pages and stable code on every public page', async () => {
    const paths = ['/', '/docs', '/pricing', '/tools', '/recipes', ...RECIPES.map(r => '/recipes/' + r.slug), ...catalog.map(t => '/tools/' + t.slug)];
    const code = (page: string) => Array.from(page.matchAll(/<pre\b[^>]*>(.*?)<\/pre>/gs), m => m[1]);
    for (const path of paths) {
      const original = await html(path, 'en');
      for (const locale of languages) {
        const page = await html(path, locale);
        assert.deepEqual(code(page), code(original), path);
        assert.ok(page.includes(`rel="canonical" href="${base}${pagePath(path, locale)}"`));
        for (const lang of locales) assert.ok(page.includes(`rel="alternate" hreflang="${lang}" href="${base}${pagePath(path, lang)}"`));
        assert.ok(page.includes(`hreflang="x-default" href="${base}${path}"`));
        assert.ok(page.includes(`"inLanguage":"${locale}"`));
        for (const [, href] of page.matchAll(/<a [^>]*href="(\/[^"]*)"/g)) {
          const url = new URL(href!.replaceAll('&amp;', '&'), base);
          if (!/^\/(?:(?:tools|recipes)(?:\/[^/]+)?|pricing|docs|checkout\/success)?$/.test(url.pathname) ||
              url.searchParams.has('format') || url.pathname === path && !url.search) continue;
          assert.ok(url.searchParams.has('lang') || url.href === base + path, href);
        }
      }
    }
  });

  it('preserves requests, live defaults, numeric values and executable snippets for every preview', async () => {
    const read = async (lang: Locale) => JSON.parse((await html('/', lang)).match(/id="portal-presets-data"[^>]*>(.*?)<\/script>/s)![1]!);
    const original = await read('en');
    for (const locale of languages) {
      const page = await read(locale);
      assert.deepEqual(page.liveDefaults, original.liveDefaults);
      assert.equal(page.presets.length, 13);
      assert.equal(page.recipes.length, 50);
      for (const [i, r] of RECIPES.entries()) {
        const copy = recipeText(r, locale);
        assert.notEqual(copy.name, recipeText(r, 'en').name);
        assert.notEqual(copy.task, recipeText(r, 'en').task);
        assert.equal(findRecipes(copy.name).matches[0]?.id, r.id);
        assert.equal(page.recipes[i].task, copy.task);
        assert.equal(page.recipes[i].endpointPath, r.routePath);
        assert.notEqual(page.recipes[i].status, original.recipes[i].status);
      }
      for (const [i, sample] of page.presets.entries()) {
        const en = original.presets[i];
        assert.notEqual(sample.summary, en.summary, en.id);
        assert.notEqual(sample.label, en.label, en.id);
        for (const field of ['endpointPath', 'id', 'priceUsd', 'credits', 'requestPayload', 'responsePayload', 'responseBytes']) {
          assert.deepEqual(sample[field], en[field], en.id);
        }
        for (const [j, part] of sample.breakdown.entries()) {
          const before = en.breakdown[j];
          assert.equal(part.dash, before.dash);
          assert.equal(part.offset, before.offset);
          const digits = (s: string) => s.replace(/[.,]/g, '');
          assert.equal(digits(part.amount), digits(before.amount));
          assert.equal(digits(part.percent), digits(before.percent));
        }
      }
      const snippets = (v: object) => JSON.stringify(v, (k, val) => k === 'title' ? undefined : val);
      for (const key of ['snippets', 'purchaseSnippets', 'presetSnippets']) assert.equal(snippets(page[key]), snippets(original[key]));
    }
  });

  it('preserves filters, scenario selection and free machine-readable discovery', async () => {
    for (const [lang, query] of [['zh-Hans','关税'], ['zh-Hant','關稅'], ['de','Zoll']] as const) {
      const results = await html('/tools?q=' + encodeURIComponent(query) + '&max_credits=12', lang);
      assert.ok(results.includes('/tools/cn-us-landed-cost?lang=' + lang));
      assert.ok(results.includes('max_credits=12'));
      assert.ok(results.includes(`name="lang" value="${lang}"`));
      const slug = catalog[0]!.scenarios[0]!.taskSlug;
      const preview = await html('/?scenario=' + slug, lang);
      assert.ok(preview.includes(scenarios[slug]![lang][0]));
      assert.ok(preview.includes('/?scenario=' + slug + '&amp;lang='));
      assert.doesNotMatch(preview, /id="res-json"/);
      for (const path of ['/?scenario=' + slug + '&format=json', '/tools?format=json&q=invoice']) {
        assert.deepEqual(await (await request(pagePath(path, lang))).json(), await (await request(path)).json());
      }
      const md = await request('/docs?lang=' + lang, 'text/markdown');
      assert.match(md.headers.get('content-type')!, /markdown/);
      assert.equal(await md.text(), await (await request('/docs', 'text/markdown')).text());
    }
    assert.match(await (await request('/?lang=%3Cscript%3E')).text(), /<html lang="en">/);
  });

  it('separates private checkout identifiers, keeps original prices and only links to configured checkout pages', async () => {
    for (const lang of locales) {
      const secret = 'cs_test_PRIVATE_EXAMPLE';
      const res = await request(pagePath('/checkout/success?session_id=' + secret, lang));
      const page = await res.text();
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(page.split(secret).length, 2);
      assert.ok(page.includes(`value="${secret}"`));
      assert.doesNotMatch(page, /<link rel="canonical"|<link rel="alternate"/);
      assert.match(page, /24/);
      assert.match(page, /15/);
      const pricing = await html('/pricing', lang);
      for (const value of Object.values(runtime.config.stripeLinks)) assert.ok(pricing.includes(`href="${value}"`));
      if (lang === 'de') {
        assert.ok(pricing.includes('1.020 Credits'));
        assert.ok(pricing.includes('$0,0098'));
      }
    }
  });
});
