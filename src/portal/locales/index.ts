import { webGeo } from '../../../workbench_kit/index.mjs';
import type { MatrixScenarioPreset, StudioToolCatalogEntry } from '../../core/catalog.js';
import { labels } from './labels.js';
import { scenarios } from './scenarios.js';
import { tools } from './tools.js';

export const locales = ['en', 'zh-Hans', 'zh-Hant', 'de'] as const;
export type Locale = typeof locales[number];
const names = { en: 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', de: 'Deutsch' };
const shortNames = { en: 'EN', 'zh-Hans': '简中', 'zh-Hant': '繁中', de: 'DE' };

export function pageLocale(value?: string): Locale {
  switch (value?.toLowerCase()) {
    case 'zh': case 'zh-cn': case 'zh-sg': case 'zh-hans': return 'zh-Hans';
    case 'zh-hk': case 'zh-mo': case 'zh-tw': case 'zh-hant': return 'zh-Hant';
    case 'de': case 'de-de': case 'de-at': case 'de-ch': return 'de';
    default: return 'en';
  }
}

// Only public portal links use this helper. Keep API paths, payloads and payment URLs verbatim.
export function pagePath(path: string, locale: Locale) {
  if (locale === 'en') return path;
  const index = path.indexOf('#');
  const page = index < 0 ? path : path.slice(0, index);
  return page + (page.includes('?') ? '&' : '?') + 'lang=' + locale + (index < 0 ? '' : path.slice(index));
}

export function messages(locale: Locale) {
  const index = locales.indexOf(locale);
  return (id: keyof typeof labels, ...args: (string | number)[]): string => {
    const text = labels[id][index]!;
    // Slots contain numbers, escaped text, or markup provided by the template, never raw form values.
    return args.length ? text.replace(/\{(\d+)\}/g, (_, n) => String(args[Number(n)])) : text;
  };
}

export function toolText(tool: StudioToolCatalogEntry, locale: Locale) {
  return locale === 'en' ? undefined : tools[tool.slug]?.[locale];
}

export function scenarioText(scenario: MatrixScenarioPreset, locale: Locale) {
  const pair = locale !== 'en' && scenarios[scenario.taskSlug]?.[locale];
  return pair ? { title: pair[0], summary: pair[1] } : scenario;
}

export function alternateLanguages(origin: string, path: string) {
  const alternate = (lang: string, url: string) =>
    `<link rel="alternate" hreflang="${lang}" href="${webGeo.escAttr(origin + url)}">`;
  return [...locales.map(lang => alternate(lang, pagePath(path, lang))), alternate('x-default', path)].join('\n  ');
}

export function languageMenu(locale: Locale, path: string) {
  const label = messages(locale)('language');
  const rows = locales.map(lang => {
    const attrs = `lang="${lang}"`;
    return lang === locale
      ? `<span ${attrs} aria-current="true">${names[lang]}<span aria-hidden="true">✓</span></span>`
      : `<a ${attrs} hreflang="${lang}" href="${webGeo.escAttr(pagePath(path, lang))}">${names[lang]}</a>`;
  });
  return `<details class="locale-menu" id="locale-menu">
    <summary aria-label="${label} · ${names[locale]}" title="${label}">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none">
        <circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.4" ry="9.5"/><path d="M2.5 12h19"/>
      </svg><span>${shortNames[locale]}</span>
    </summary>
    <nav aria-label="${label}">${rows.join('')}</nav>
  </details>`;
}
