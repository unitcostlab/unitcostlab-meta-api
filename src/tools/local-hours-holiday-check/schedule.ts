import { extractJsonLdObjects } from '../../core/text-extract.js';
import { isValidIsoDate, subtractDaysFromIsoDate } from '../../core/temporal-rules.js';
import { WEEKDAYS, type DayScheduleInput, type WeekdayKey, type LocalHoursHolidayInput } from './schema.js';
import { normalizeHoursWindow } from './windows.js';
import { US_STATES } from '../job-board-verify/remote.js';

type RecordLike = Record<string, unknown>;
const labels = ['mo mon monday', 'tu tue tues tuesday', 'we wed wednesday', 'th thu thur thurs thursday',
  'fr fri friday', 'sa sat saturday', 'su sun sunday'];
const dayKeys = new Map(labels.flatMap((aliases, index) => aliases.split(' ').map(alias => [alias, WEEKDAYS[index]!] as const)));

export function weekdayFromIsoDate(isoDate: string): WeekdayKey {
  if (!isValidIsoDate(isoDate)) throw new Error('Invalid calendar date');
  return WEEKDAYS[(new Date(isoDate + 'T00:00Z').getUTCDay() + 6) % 7]!;
}

function dayKey(raw: unknown) {
  const value = typeof raw === 'object' && raw ? (raw as RecordLike)['@id'] : raw;
  if (typeof value !== 'string') return;
  return dayKeys.get(value.split('/').at(-1)!.trim().toLowerCase());
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

function append(schedule: DayScheduleInput, day: WeekdayKey, window: string) {
  const old = schedule[day];
  if (old === window || old === 'unresolved') return;
  if (old && (old === 'closed' || window === 'closed')) {
    schedule[day] = 'unresolved';
    return;
  }
  schedule[day] = normalizeHoursWindow(old ? old + ',' + window : window) ?? 'unresolved';
}

function shorthand(value: unknown, schedule: DayScheduleInput) {
  for (const line of list(value).slice(0, 24)) {
    if (typeof line !== 'string' || line.length > 200) continue;
    const match = line.trim().match(/^([a-z]{2,9}(?:\s*[,-]\s*[a-z]{2,9})*)\s+(.+)$/i);
    if (!match) continue;
    const window = normalizeHoursWindow(match[2]);
    if (!window) continue;
    for (const range of match[1]!.split(',')) {
      const [start, end] = range.split('-').map(dayKey);
      if (!start) continue;
      let ix = WEEKDAYS.indexOf(start);
      for (let i = 0; i < WEEKDAYS.length; i++) {
        const key = WEEKDAYS[ix]!;
        append(schedule, key, window);
        if (!end || key === end) break;
        ix = (ix + 1) % 7;
      }
    }
  }
}

export interface PageSchedule {
  weekly: DayScheduleInput | null;
  special?: string;
  previousSpecial?: string;
  problem?: string;
}

function venueKey(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function property(value: unknown) {
  if (value && typeof value === 'object') {
    const obj = value as RecordLike;
    value = obj.value ?? obj.name ?? obj['@id'];
  }
  return typeof value === 'string' ? value.trim() : undefined;
}

function locationProblem(store: RecordLike, source: LocalHoursHolidayInput) {
  const address = store.address as RecordLike | undefined;
  const rawCountry = property(address?.addressCountry)?.toUpperCase();
  const expectedCountry = new Intl.DisplayNames('en', { type: 'region' }).of(source.country_code);
  const country = rawCountry === expectedCountry?.toUpperCase() ? source.country_code :
    rawCountry === 'USA' ? 'US' : rawCountry === 'UK' ? 'GB' : rawCountry;
  const region = property(address?.addressRegion)?.toUpperCase();
  const state = source.subdivision_code?.startsWith('US-') ? US_STATES[source.subdivision_code.slice(3)] : undefined;
  const zone = property(store.timeZone ?? store.timezone);
  if (country && country !== source.country_code) return 'BRANCH_COUNTRY_MISMATCH';
  if (region && source.subdivision_code && region !== state?.toUpperCase() && region !== source.subdivision_code &&
      source.country_code + '-' + region !== source.subdivision_code) return 'BRANCH_REGION_MISMATCH';
  if (source.appointment && (!country || (source.subdivision_code && !region))) return 'BRANCH_ADDRESS_MISSING';
  if (zone && source.time_zone && zone !== source.time_zone) return 'BRANCH_TIME_ZONE_MISMATCH';
}

export function readPageSchedule(html: string, businessName?: string, date?: string, source?: LocalHoursHolidayInput): PageSchedule {
  let stores = extractJsonLdObjects(html).filter(obj =>
    obj.openingHoursSpecification || obj.openingHours || obj.specialOpeningHoursSpecification);
  if (source?.branch_id) {
    stores = stores.filter(obj => [obj.branchCode, ...list(obj.identifier), obj['@id']].some(v => property(v) === source.branch_id));
    if (stores.length !== 1) return { weekly: null, problem: stores.length ? 'AMBIGUOUS_BRANCH' : 'BRANCH_ID_MISMATCH' };
  }
  const same = businessName ? stores.filter(obj => typeof obj.name === 'string' && venueKey(obj.name) === venueKey(businessName)) : [];
  // Never blend another location's hours with the intended branch.
  if (stores.length > 1 && same.length !== 1) return { weekly: null, problem: 'AMBIGUOUS_BRANCH' };
  const store = same[0] ?? stores[0];
  if (!store) return { weekly: null, problem: 'NO_OPENING_HOURS' };
  if (source) {
    const problem = locationProblem(store, source);
    if (problem) return { weekly: null, problem };
  }
  if (businessName && typeof store.name === 'string' && store.name && !same.length) {
    return { weekly: null, problem: 'BUSINESS_NAME_MISMATCH' };
  }
  const weekly: DayScheduleInput = {};
  const dated: DayScheduleInput = {};
  const days = date ? [date, subtractDaysFromIsoDate(date, 1)] : [];
  const priorDay = days[1] && weekdayFromIsoDate(days[1]);
  for (const special of [false, true]) {
    const specs = list(special ? store.specialOpeningHoursSpecification : store.openingHoursSpecification);
    if (specs.length > 128) return { weekly: null, problem: 'SCHEDULE_LIMIT_EXCEEDED' };
    for (const item of specs) {
      if (!item || typeof item !== 'object') continue;
      const spec = item as RecordLike;
      const from = typeof spec.validFrom === 'string' ? spec.validFrom.slice(0, 10) : '';
      const until = typeof spec.validThrough === 'string' ? spec.validThrough.slice(0, 10) : '';
      if ((from && !isValidIsoDate(from)) || (until && !isValidIsoDate(until)) || (until && from && until < from)) {
        return { weekly: null, problem: 'UNCLEAR_SCHEDULE_DATES' };
      }
      const daysRaw = list(spec.dayOfWeek);
      const keys = daysRaw.slice(0, 7).map(dayKey).filter((v): v is WeekdayKey => Boolean(v));
      const window = typeof spec.opens === 'string' && typeof spec.closes === 'string' ?
        normalizeHoursWindow(spec.opens + '-' + spec.closes) : null;
      if (special || (from && until && from === until)) {
        if (!from && !until) continue;
        for (const day of days) {
          if (day < (from || until) || day > (until || from)) continue;
          const key = weekdayFromIsoDate(day);
          if (daysRaw.length && !keys.includes(key)) continue;
          append(dated, key, window ?? 'unresolved');
        }
      } else {
        for (const key of keys) {
          // A shift belongs to the date on which it began, even after midnight.
          const on = key === priorDay ? days[1] : date;
          if ((from || until) && (!on || (from && on < from) || (until && on > until))) continue;
          append(weekly, key, window ?? 'unresolved');
        }
      }
    }
  }
  if (!Object.keys(weekly).length) shorthand(store.openingHours, weekly);
  const special = days[0] ? dated[weekdayFromIsoDate(days[0])] : undefined;
  const previousSpecial = days[1] ? dated[weekdayFromIsoDate(days[1])] : undefined;
  return {
    weekly: Object.keys(weekly).length ? weekly : null, special, previousSpecial,
    problem: special === 'unresolved' ? 'UNCLEAR_SPECIAL_HOURS' : undefined,
  };
}

export function extractScheduleFromHtml(html: string) {
  return readPageSchedule(html).weekly;
}
