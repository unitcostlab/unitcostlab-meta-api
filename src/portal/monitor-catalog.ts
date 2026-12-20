import { monitors } from '../monitors/registry.js';
import { monitorRecipe } from '../monitors/recipe.js';
import { locales, type Locale } from './locales/index.js';
import type { Translation } from './locales/labels.js';

export interface MonitorCard {
  slug: string;
  title: string;
  summary: string;
  credits: number;
  scenarios: { id: string; title: string; input: unknown; result: unknown }[];
}

type Copy = { title: Translation; summary: Translation; terms: string; related: string[] };
const copy: Record<string, Copy> = {
  'geo-vs-seo-visibility-monitor': {
    title: ['AI citations & search rankings', 'AI 引用与搜索排名', 'AI 引用與搜尋排名', 'KI-Zitate und Suchrankings'],
    summary: ['Find top search results that AI answers repeatedly omit or cite only in the background.',
      '对比多日搜索排名和 AI 引用，找出排名靠前、却反复未被直接引用的页面。',
      '比較多日搜尋排名與 AI 引用，找出排名靠前、卻反覆未被直接引用的頁面。',
      'Erkennen Sie, welche Top-Suchergebnisse in KI-Antworten wiederholt fehlen oder nur als Hintergrundquelle dienen.'],
    terms: 'GEO SEO SERP LLM AI 搜索引擎 生成式搜索 引用率 可见性 能見度 ChatGPT backlinks Sichtbarkeit',
    related: ['citation-freshness-check', 'ai-site-readiness-audit'],
  },
  'funded-hiring-velocity-monitor': {
    title: ['Hiring after funding or an award', '融资与中标后招聘变化', '融資與得標後的徵才變化', 'Stellen nach Finanzierung oder Zuschlag'],
    summary: ['Compare open positions before and after financing or a public contract, excluding duplicate listings.',
      '比较融资或政府合同中标前后的在招岗位，排除重复职位和不相关的企业。',
      '比較融資或政府合約得標前後的徵才職缺，排除重複職缺與無關的企業。',
      'Vergleichen Sie offene Stellen vor und nach einer Finanzierung oder einem öffentlichen Auftrag, ohne doppelte Anzeigen.'],
    terms: 'fundraising hiring recruitment job jobs 融资后招聘 招聘趋势 聘用 職缺 招聘 融資 招募 徵才 Personalaufbau Recruiting',
    related: ['job-board-verify'],
  },
  'sec-rumor-earnings-clock': {
    title: ['SEC filings & earnings calendar', 'SEC 披露、传闻与财报', 'SEC 揭露、傳聞與財報', 'SEC-Meldungen und Bilanztermine'],
    summary: ['Check rumors and corrections against filing timestamps, reporting periods and revised earnings dates.',
      '核对传闻、更正和 SEC 文件接收时间，识别旧闻、财报日期变更和季度错配。',
      '核對傳聞、更正與 SEC 文件收件時間，辨識舊聞、財報日期異動與季度錯置。',
      'Gleichen Sie Gerüchte und Korrekturen mit SEC-Eingangszeiten, Berichtsquartalen und geänderten Bilanzterminen ab.'],
    terms: 'SEC EDGAR rumor earnings filings stock 财经 财报 信披 新闻 舆情 上市公司 股市 財經 財報 Nachrichten Börse',
    related: ['eu-global-entity-kyb-graph', 'entity-domain-consistency', 'china-supplier-audit'],
  },
  'competitor-ad-angle-tracker': {
    title: ['Competitor ads & brand searches', '竞品广告与品牌搜索', '競品廣告與品牌搜尋', 'Wettbewerberanzeigen und Markensuche'],
    summary: ['Compare selling points across ad snapshots and identify outside domains that recur in brand searches.',
      '对比竞品广告的卖点变化，找出反复出现在品牌词广告中的外部域名。',
      '比較競品廣告的賣點變化，找出反覆出現在品牌關鍵字廣告中的外部網域。',
      'Vergleichen Sie Werbeaussagen und finden Sie fremde Domains, die wiederholt bei der Suche nach einer Marke werben.'],
    terms: 'competitor competitor ads advertising creative tracker Meta Google 竞品 竞争对手 广告 投放 素材 竞争对手广告 競爭對手 廣告 投放 Anzeigen Werbung Konkurrenz',
    related: ['shopify-catalog-diff'],
  },
  'saas-churn-trigger-digest': {
    title: ['SaaS churn & switching reasons', 'SaaS 客户流失与换用原因', 'SaaS 客戶流失與轉用原因', 'SaaS-Kundenabwanderung'],
    summary: ['Separate reported switches between products from complaints and identify recurring reasons for leaving.',
      '区分真实换用记录与一般抱怨，汇总客户从一款软件转向另一款的原因。',
      '區分實際轉用紀錄與一般抱怨，整理客戶從一款軟體轉用另一款的原因。',
      'Unterscheiden Sie gemeldete Produktwechsel von Beschwerden und ermitteln Sie wiederkehrende Wechselgründe.'],
    terms: 'SaaS churn attrition retention switch cancellation 客户流失 用户流失 退订 流失 客戶流失 換用 Kündigung Wechsel Nutzerabwanderung',
    related: ['saas-pricing-diff','app-market-review-triage'],
  },
  'patent-prior-art-timeline': {
    title: ['Patents & prior art', '专利与在先技术时间线', '專利與先前技術時間軸', 'Patente und Stand der Technik'],
    summary: ['Order sources by verified public disclosure date and flag records that still need the original document.',
      '按可核实的公开日期排列专利和文献，标出仍需查阅原件的记录。',
      '依可查證的公開日期排列專利與文獻，標出仍須查閱原件的紀錄。',
      'Ordnen Sie Quellen nach belegtem Veröffentlichungsdatum und erkennen Sie, wo noch Originalbelege fehlen.'],
    terms: 'patent patents prior art invention IP 专利 现有技术 知识产权 发明 專利 智慧財產 發明 Patentrecherche Erfindung',
    related: ['academic-citation-integrity', 'oss-package-health-audit'],
  },
};

const tasks: Record<string, readonly [string, string, string]> = {
  B001: ['哪些排名靠前的页面反复只作为背景链接出现？','哪些高排名頁面反覆只出現在背景連結？','Welche Top-Treffer erscheinen immer wieder nur als Hintergrundlink?'],
  B073: ['哪些页面外链很少，却被 AI 直接引用？','哪些頁面反向連結少，卻被 AI 直接引用？','Welche Seiten werden trotz weniger Backlinks direkt zitiert?'],
  B009: ['融资后新增了多少在招岗位？排除重复职位和子公司','融資後的職缺變化，排除重複職缺與子公司','Offene Stellen nach der Finanzierung vergleichen, ohne Dubletten und Tochterfirmen'],
  B010: ['核对中标企业在合同履行地的在招岗位','查核得標企業在履約地區的職缺','Stellen des Auftragnehmers am Leistungsort prüfen'],
  B067: ['追溯转载报道、正式更正和未证实事件','追溯轉載報導、正式更正與未證實事件','Weiterverbreitete Meldungen, Korrekturen und unbestätigte Ereignisse zuordnen'],
  B046: ['区分跨日财报提醒、旧闻和季度错配','區分跨日財報提醒、舊聞與季度錯置','Meldungen über Mitternacht, alte Rückblicke und falsche Quartale unterscheiden'],
  B098: ['按纽约时间对比修订后的同行财报日历与 SEC 收件日期','依紐約時間比較修訂後的同業財報日曆與 SEC 收件日期','Geänderte Bilanztermine und SEC-Eingangsdaten in New Yorker Zeit abgleichen'],
  B016: ['哪些广告卖点变了？哪些评论能与广告对应？','哪些廣告賣點變了？哪些留言可對應到廣告？','Welche Werbeaussagen haben sich geändert und welche Kommentare lassen sich zuordnen?'],
  B091: ['排除自有和授权合作方后，哪些域名反复出现？','排除自有與授權夥伴後，哪些網域反覆出現？','Welche fremden Domains tauchen nach Ausschluss autorisierter Partner wiederholt auf?'],
  B008: ['用户因哪些问题从一款工具转向另一款？','使用者因哪些問題從一款工具轉用另一款？','Welche Probleme führten laut Nutzern zu einem Wechsel zwischen zwei Tools?'],
  B036: ['与原型相关的哪份文献最早公开？','哪份與原型有關的文獻最早公開？','Welches Dokument zum Prototyp wurde zuerst veröffentlicht?'],
};

export const monitorCount = monitors.length;
export const monitorScenarioCount = monitors.reduce((n, m) => n + m.scenarios.length, 0);
export const relatedMonitor = (slug: string) => monitors.find(m =>
  monitorRecipe(m.slug)?.slug === slug || copy[m.slug]?.related.includes(slug))?.slug;

// Analyze only the finite public fixtures. Request data never enters this cache or triggers a charge.
const reports = new Map<string, unknown>();
export function monitorCards(locale: Locale): MonitorCard[] {
  const i = locales.indexOf(locale);
  return monitors.map(m => {
    const info = copy[m.slug]!;
    return {
      slug: m.slug, credits: m.credits, title: info.title[i]!, summary: info.summary[i]!,
      scenarios: m.scenarios.map(({id, title, input}) => ({
        id, input, title: i ? tasks[id]![i - 1]! : title,
        get result() {
          if (!reports.has(id)) reports.set(id, m.analyze(m.schema.parse(input)));
          return reports.get(id);
        },
      })),
    };
  });
}

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}]+/gu, ' ').trim();
const index = monitors.map(m => {
  const c = copy[m.slug]!;
  const recipe = monitorRecipe(m.slug);
  return norm([m.slug, c.terms, ...c.title, ...c.summary, m.title, m.audience, recipe?.id, recipe?.title, recipe?.slug,
    ...m.scenarios.flatMap(s => [s.id,s.title,...tasks[s.id]!]), 'monitors monitoring monitor 监测 持续监测 监控 監測 持續監測 監控 Monitoring'].join(' '));
});
export function findMonitors(locale: Locale, query = '', cap?: number) {
  const term = norm(query);
  const words = term.split(' ').filter(Boolean);
  const cards = monitorCards(locale).filter((m,i) => {
    if (!query.trim()) return true;
    if (!term) return false;
    if (index[i]!.includes(term)) return true;
    const short = term.replace(/(持续|定期|追踪|监测|监控|持續|監測|監控|追蹤)/g,'').trim();
    if (short.length >= 2 && /\p{Script=Han}/u.test(short) && index[i]!.includes(short)) return true;
    return words.every(w => w.length > 1 && (w.length > 2 || /\p{Script=Han}/u.test(w)
      ? index[i]!.includes(w) : index[i]!.split(' ').includes(w)));
  });
  const filtered = cap === undefined ? cards : cards.filter(m => m.credits <= cap);
  return { cards: filtered, overBudget: cards.length - filtered.length,
    minimumCredits: cards.length ? Math.min(...cards.map(m => m.credits)) : undefined };
}
