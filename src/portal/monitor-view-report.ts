import { webGeo } from '../../workbench_kit/index.mjs';
import type { Locale } from './locales/index.js';
import { translate } from './monitor-view-copy.js';

const { escHtml } = webGeo;
type Metric = [name: string, field: string];

// Resolve fields in measured results only. A missing metric is never displayed as zero.
function metric(result: unknown, path: string): string | undefined {
  let value = result;
  for (const key of path.split('.')) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return;
    value = (value as Record<string, unknown>)[key];
  }
  if (typeof value === 'number' || typeof value === 'string') return String(value);
}

function indicators(id: string, t: ReturnType<typeof translate>): Metric[] {
  switch (id) {
    case 'B001': return [
      [t('Days ranked but not cited', '上榜却未被引用的天数', '上榜卻未被引用的天數', 'Tage mit Ranking ohne Zitat'), 'decision.focus.gap_days'],
      [t('Latest rank', '最近排名', '最近排名', 'Letzte Position'), 'decision.focus.last_rank'],
      [t('Question', '问题', '問題', 'Suchanfrage'), 'decision.focus.query_id'],
    ];
    case 'B073': return [
      [t('Questions tested across days', '跨日复测的问题数', '跨日複測的問題數', 'An mehreren Tagen geprüfte Fragen'), 'decision.low_backlink_example.tested_queries'],
      [t('Questions citing this page across days', '跨日引用该页的问题数', '跨日引用該頁的問題數', 'Fragen mit wiederholtem Zitat dieser Seite'), 'decision.low_backlink_example.retested_queries'],
      [t('Backlink limit', '反向链接数上限', '反向連結數上限', 'Backlink-Grenze'), 'low_backlink_max'],
    ];
    case 'B009': case 'B010': return [
      [t('Openings before', '事件前在招岗位', '事件前職缺', 'Offene Stellen vorher'), 'before.postings'],
      [t('Openings after', '事件后在招岗位', '事件後職缺', 'Offene Stellen danach'), 'after.postings'],
      [t('Net change', '岗位净变化', '職缺淨變化', 'Nettoveränderung'), 'net_postings'],
    ];
    case 'B046': case 'B067': return [
      [t('Distinct stories', '去重报道数', '不重複報導數', 'Eigenständige Meldungen'), 'unique_stories'],
      [t('Reposts', '转载数', '轉載數', 'Übernahmen'), 'reposts'],
      [t('Unverified', '待核实', '待查證', 'Unbestätigt'), 'unverified'],
    ];
    case 'B098': return [
      [t('Dates compared', '已比对日期数', '已比對日期數', 'Verglichene Termine'), 'calendar.compared'],
      [t('Initial forecasts on target', '初始预测命中数', '初始預測命中數', 'Treffer der Erstprognose'), 'calendar.initial_date_hits'],
      [t('Latest forecasts on target', '最新预测命中数', '最新預測命中數', 'Treffer der letzten Prognose'), 'calendar.date_hits'],
    ];
    case 'B016': return [
      [t('New selling points', '新增卖点', '新增賣點', 'Neue Verkaufsargumente'), 'added_angles.count'],
      [t('Selling points no longer seen', '未再出现的卖点', '未再出現的賣點', 'Nicht mehr sichtbare Argumente'), 'removed_angles.count'],
      [t('Linked objections', '已关联的异议', '已連結的異議', 'Zugeordnete Einwände'), 'linked_objections.count'],
    ];
    case 'B091': return [
      [t('Recurring advertisers or domains', '反复出现的广告主或域名', '反覆出現的廣告主或網域', 'Wiederkehrende Werber oder Domains'), 'repeated.count'],
      [t('Seen in one window only', '仅在一个时段出现', '僅在一個時段出現', 'Nur in einem Zeitfenster erfasst'), 'single_window_count'],
      [t('Authorized results excluded', '排除的已授权结果', '排除的已授權結果', 'Autorisierte Treffer ausgeschlossen'), 'excluded.authorized'],
    ];
    case 'B008': return [
      [t('Unique cases', '独立案例', '獨立案例', 'Einzelfälle'), 'unique_cases'],
      [t('Reported switches', '明确表示已换用', '明確表示已改用', 'Gemeldete Wechsel'), 'reported_switches'],
      [t('Repeat reports', '重复报告', '重複報告', 'Mehrfachmeldungen'), 'repeat_reports'],
    ];
    case 'B036': return [
      [t('Earliest public date', '最早公开日', '最早公開日', 'Früheste Veröffentlichung'), 'earliest_public_on'],
      [t('Earlier documents', '截止日前的文献', '截止日前的文獻', 'Dokumente vor dem Stichtag'), 'review.earlier_documents'],
      [t('Feature matches', '特征匹配文献', '特徵相符文獻', 'Dokumente mit den Merkmalen'), 'review.matching_documents'],
    ];
    default: return [];
  }
}

function timeline(input: unknown, t: ReturnType<typeof translate>) {
  if (!input || typeof input !== 'object' || !('samples' in input) || !Array.isArray(input.samples)) return '';
  const dates = input.samples.map(s => Date.parse(s?.observed_at)).filter(Number.isFinite).sort((a, b) => a - b);
  if (!dates.length) return '';
  const first = dates[0]!, last = dates.at(-1)!;
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const nodes = [...new Set(dates.map(day))].map(d => {
    const start = +new Date(day(first));
    const range = +new Date(day(last)) - start;
    const x = range ? 14 + 532 * (+new Date(d) - start) / range : 280;
    return `<g transform="translate(${x.toFixed(2)} 18)"><circle r="12" fill="var(--white)" stroke="currentColor" stroke-width="2.5"/><circle r="6" fill="currentColor"/></g>`;
  }).join('');
  return `<figure class="mv-timeline">
    <figcaption>${t('Snapshots', '快照', '快照', 'Aufnahmen')} · ${dates.length} <span>UTC</span></figcaption>
    <svg aria-hidden="true" viewBox="0 0 560 36" fill="none"><path d="M14 15H546 M14 21H546" stroke="currentColor" stroke-width="2"/>${nodes}</svg>
    <div><time>${day(first)}</time><time>${day(last)}</time></div>
  </figure>`;
}

export function reportHighlights(id: string, input: unknown, result: unknown, locale: Locale) {
  const t = translate(locale);
  const rows = indicators(id, t).map(([name, field]) => {
    const value = metric(result, field);
    return value === undefined ? '' : `<div><dt>${name}</dt><dd>${escHtml(value)}</dd></div>`;
  });
  const incomplete = result && typeof result === 'object' && 'coverage_gap' in result && result.coverage_gap === true;
  return `${timeline(input, t)}<dl class="mv-metrics">${rows.join('')}</dl>${incomplete
    ? `<p class="mv-note">${t('Incomplete coverage. Check the missing observations before drawing a conclusion.', '数据覆盖不完整，请先核对缺失的观测记录。', '資料涵蓋不完整，請先核對缺少的觀測紀錄。', 'Daten unvollständig. Fehlende Beobachtungen vor der Auswertung prüfen.')}</p>` : ''}`;
}
