import type { CbpFeesRules } from './cbp-engine.js';
import type { Chapter99Rules } from './duty-engine.js';
import type { HtsStoreMeta } from './hts-store.js';
import { isoDay } from './quote-sheet.js';

// Even a caller-supplied duty rate still uses the local MPF and HMF table.
// Its own stated window must fall within the named US federal fiscal year.
export function cbpWindow(cbp: CbpFeesRules) {
  const year = /^FY(\d{4})$/.exec(cbp.fiscal_year)?.[1];
  const { effective_from: from, effective_to: to } = cbp;
  if (!year || !cbp.authority?.trim() || !isoDay.safeParse(from).success || !isoDay.safeParse(to).success ||
    from > to || from < String(+year - 1) + '-10-01' || to > year + '-09-30') return null;
  return (entry: string) => from <= entry && entry <= to;
}

// USITC exports use MM/DD/YYYY, the curated extracts use ISO. Don't parse
// local civil dates in the server timezone or invent a missing effective date.
export function tariffWindow(meta: HtsStoreMeta, chapter: Chapter99Rules, cbp: CbpFeesRules) {
  const start = meta.releaseDate.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2');
  const from = [start, chapter.section_301_forced_labor.effective_from, cbp.effective_from];
  const to = [chapter.as_of_date, cbp.effective_to];
  if (!cbpWindow(cbp) || !meta.source?.trim() || !meta.releaseName || meta.releaseName !== chapter.release ||
      ![...from, ...to, chapter.section_301_exclusions.last_entry].every(v => isoDay.safeParse(v).success) ||
      from.some(day => to.some(end => day > end))) return null;
  return (entry: string) => from.every(day => day <= entry) && to.every(day => entry <= day);
}
