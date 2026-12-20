import { z } from 'zod';
import { rowIndices } from './shared.js';

export const timestamp = z.string().max(48).datetime({ offset: true }).refine(s => Number.isFinite(Date.parse(s)));
const minutes = z.number().int().min(0).max(1440);
export const operations = z.object({
  ingress_minutes: minutes, clearance_minutes: minutes, egress_minutes: minutes,
  post_alert_minutes: minutes, site_closes: timestamp,
}).strict().describe('Venue plan. Public start minus ingress through end plus egress must avoid every alert including clearance lead and post-alert hold. site_closes is the last departure deadline.');
type Limits = z.output<typeof operations>;
const minute = 60000;
export const freshness = 5 * minute;
const iso = (ms: number) => new Date(ms).toISOString();

export const planSchema = z.object({
  action: z.string(), clearance: z.literal(false), issue: z.string(), recheck_by: z.string().nullable(),
  critical_row: z.number().nullable(), clear_by: z.string().nullable(), start_clearance_by: z.string().nullable(),
  local_clearance_deadline: z.string().nullable(), delay_seconds: z.number().nullable(),
  candidate_start: z.string().nullable(), candidate_end: z.string().nullable(),
  blocking_rows: rowIndices, overrun_seconds: z.number().nullable(),
}).describe('Replanning only. Source rows index the input alerts or GeoJSON features from zero. No reopening approval. Refresh within five minutes and before any movement, even after a delay.');

export function pointRequestMatches(raw: string, [lon, lat]: [number, number]) {
  try {
    const url = new URL(raw), params = url.searchParams;
    if (url.origin !== 'https://api.weather.gov' || url.username || url.password || url.hash ||
      url.pathname !== '/alerts/active' || params.size !== 2 || params.get('status') !== 'actual') return false;
    const pair = params.get('point')?.split(',');
    return pair?.length === 2 && pair.every(v => /^-?\d+(?:\.\d+)?$/.test(v)) &&
      Number(pair[0]) === lat && Number(pair[1]) === lon;
  } catch { return false; }
}

export type Exposure = { row: number; onset: number; until: number; urgent: boolean };
export function spans(start: number, end: number, limits?: Limits) {
  return {
    first: start - (limits?.ingress_minutes ?? 0) * minute,
    last: end + (limits?.egress_minutes ?? 0) * minute,
    horizon: limits ? Date.parse(limits.site_closes) : end,
    lead: (limits?.clearance_minutes ?? 0) * minute,
    hold: (limits?.post_alert_minutes ?? 0) * minute,
  };
}

export function planEvent(start: number, end: number, observed: number, formatter: Intl.DateTimeFormat,
  exposures: Exposure[], limits: Limits | undefined, issue: string, mustRefresh: number) {
  const { first, last, lead, hold, horizon } = spans(start, end, limits);
  const ordered = exposures.toSorted((a, b) => a.onset - b.onset || a.row - b.row);
  const conflicts = ordered.filter(x => x.onset - lead < last && x.until + hold > first);
  const critical = conflicts[0], deadline = critical && critical.onset - lead;
  const recheck = Math.min(observed + freshness, mustRefresh, first, deadline ?? Infinity);
  const plan: z.output<typeof planSchema> = {
    action: 'HOLD_AND_RECHECK', clearance: false, issue, recheck_by: issue || recheck <= Date.now() ? null : iso(recheck),
    critical_row: critical?.row ?? null, clear_by: critical ? iso(critical.onset) : null,
    start_clearance_by: deadline === undefined || !limits ? null : iso(deadline),
    local_clearance_deadline: deadline === undefined || !limits ? null : formatter.format(deadline),
    delay_seconds: null, candidate_start: null, candidate_end: null, blocking_rows: [], overrun_seconds: null,
  };
  const urgent = conflicts.some(c => c.urgent);
  if (issue || !limits) {
    if (!issue) plan.issue = 'GET_VENUE_LIMITS';
    if (urgent) plan.action = 'ESCALATE_AND_RECHECK';
    return { plan, urgent, conflict: !!critical };
  }
  if (first <= Date.now()) {
    plan.action = critical ? 'STOP_ADMISSION_ESCALATE' : 'RECHECK_ON_SITE';
    plan.issue = 'INGRESS_STARTED';
    return { plan, urgent, conflict: !!critical };
  }
  // Each overlapping exclusion interval forces the next possible ingress to its end.
  // Sorted starts mean earlier intervals never need revisiting, even for a chain of delays.
  let delay = 0;
  for (const x of ordered) {
    if (x.onset - lead >= last + delay) break;
    if (x.until + hold <= first + delay) continue;
    delay = x.until + hold - first;
    plan.blocking_rows.push(x.row);
  }
  const overrun = Math.max(0, last + delay - horizon);
  plan.overrun_seconds = overrun / 1000;
  if (overrun) {
    plan.action = 'NO_FULL_SLOT_BEFORE_CLOSE';
  } else {
    plan.action = delay ? 'HOLD_REVIEW_DELAY' : 'RECHECK_BEFORE_ADMISSION';
    plan.delay_seconds = delay / 1000;
    plan.candidate_start = iso(start + delay);
    plan.candidate_end = iso(end + delay);
  }
  return { plan, urgent, conflict: !!critical };
}
