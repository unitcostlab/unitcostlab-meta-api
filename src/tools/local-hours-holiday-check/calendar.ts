import { isValidIsoDate, subtractDaysFromIsoDate } from '../../core/temporal-rules.js';
import type { LocalHoursHolidayInput, LocalHoursHolidayOutput } from './schema.js';
import { chinaCalendar, chinaCalendarUrl } from './official-calendars.js';

export type CalendarCoverage = LocalHoursHolidayOutput['decision']['calendar_coverage'];
export interface CalendarResult {
  name: string | null;
  previousHoliday: boolean;
  makeupWorkday?: boolean;
  calendarUrl?: string;
  source: LocalHoursHolidayOutput['meta']['holiday_source'];
  coverage: CalendarCoverage;
  cacheHit: boolean;
}

// Partial offline screening for countries without an indexed annual notice.
const FIXED_HOLIDAYS: Record<string, Record<string, string>> = {
  US: {
    '01-01': "New Year's Day",
    '06-19': 'Juneteenth National Independence Day',
    '07-04': 'Independence Day',
    '11-11': 'Veterans Day',
    '12-25': 'Christmas Day',
  },
  GB: {
    '01-01': "New Year's Day",
    '12-25': 'Christmas Day',
    '12-26': 'Boxing Day',
  },
  CA: {
    '01-01': "New Year's Day",
    '07-01': 'Canada Day',
    '12-25': 'Christmas Day',
    '12-26': 'Boxing Day',
  },
  DE: {
    '01-01': 'Neujahr',
    '05-01': 'Tag der Arbeit',
    '10-03': 'Tag der Deutschen Einheit',
    '12-25': 'Erster Weihnachtstag',
    '12-26': 'Zweiter Weihnachtstag',
  },
  AU: {
    '01-01': "New Year's Day",
    '01-26': 'Australia Day',
    '04-25': 'ANZAC Day',
    '12-25': 'Christmas Day',
    '12-26': 'Boxing Day',
  },
  JP: {
    '01-01': 'New Year Day',
    '02-11': 'National Foundation Day',
    '05-03': 'Constitution Memorial Day',
    '11-03': 'Culture Day',
  },
  CN: {
    '01-01': "New Year's Day",
    '05-01': 'Labour Day',
    '10-01': 'National Day',
  },
};

function nthWeekdayOfMonth(year: number, monthIndex0: number, weekday0Sun: number, nth: number): string {
  const first = new Date(Date.UTC(year, monthIndex0, 1));
  const diff = (weekday0Sun - first.getUTCDay() + 7) % 7;
  const day = 1 + diff + (nth - 1) * 7;
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function lastWeekdayOfMonth(year: number, monthIndex0: number, weekday0Sun: number): string {
  const last = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  const diff = (last.getUTCDay() - weekday0Sun + 7) % 7;
  const day = last.getUTCDate() - diff;
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function lookupBuiltinHoliday(countryCode: string, isoDate: string): string | null {
  const year = Number.parseInt(isoDate.slice(0, 4), 10);
  const mmdd = isoDate.slice(5);
  const cc = countryCode.toUpperCase();
  const notice = cc === 'CN' ? chinaCalendar(isoDate.slice(0, 4)) : undefined;
  if (notice) return notice[isoDate] ?? null;
  const fixed = cc === 'US' && mmdd === '06-19' && year < 2021 ? null : FIXED_HOLIDAYS[cc]?.[mmdd];
  if (fixed) return fixed;

  if (cc === 'US' && Number.isFinite(year)) {
    // US federal weekend observance can cross a calendar year (e.g. Dec 31).
    for (const shift of [-1, 1]) {
      const adjacent = subtractDaysFromIsoDate(isoDate, shift);
      const weekday = new Date(adjacent + 'T00:00Z').getUTCDay();
      const holiday = FIXED_HOLIDAYS.US?.[adjacent.slice(5)];
      if (holiday && ((weekday === 6 && shift === -1) || (weekday === 0 && shift === 1)) &&
        !(adjacent.slice(5) === '06-19' && year < 2021)) return holiday + ' (observed)';
    }
    if (isoDate === nthWeekdayOfMonth(year, 9, 1, 2)) return 'Columbus Day (federal)';
    if (isoDate === nthWeekdayOfMonth(year, 0, 1, 3)) return 'Martin Luther King Jr. Day';
    if (isoDate === nthWeekdayOfMonth(year, 1, 1, 3)) return "Presidents' Day";
    if (isoDate === lastWeekdayOfMonth(year, 4, 1)) return 'Memorial Day';
    if (isoDate === nthWeekdayOfMonth(year, 8, 1, 1)) return 'Labor Day';
    if (isoDate === nthWeekdayOfMonth(year, 10, 4, 4)) return 'Thanksgiving Day';
  }
  return null;
}

export function localCalendar(input: LocalHoursHolidayInput): CalendarResult {
  const prior = subtractDaysFromIsoDate(input.target_date, 1);
  if (input.known_holidays?.length) return {
    name: input.known_holidays.find(h => h.date === input.target_date)?.name ?? null,
    previousHoliday: input.known_holidays.some(h => h.date === prior),
    source: 'caller_list', coverage: 'CALLER_LIST', cacheHit: false,
  };
  const year = input.target_date.slice(0, 4);
  const notice = input.country_code === 'CN' ? chinaCalendar(year) : undefined;
  if (notice) {
    const previous = chinaCalendar(prior.slice(0, 4));
    return {
      name: notice[input.target_date] ?? null, makeupWorkday: Boolean(notice['work:' + input.target_date]),
      previousHoliday: Boolean(!previous || previous[prior] || previous['work:' + prior]),
      source: 'builtin_calendar', calendarUrl: chinaCalendarUrl(year), coverage: 'CN_NATIONAL_SCHEDULE', cacheHit: false,
    };
  }
  return {
    name: lookupBuiltinHoliday(input.country_code, input.target_date),
    previousHoliday: Boolean(lookupBuiltinHoliday(input.country_code, prior)),
    source: 'builtin_calendar', cacheHit: false,
    coverage: Object.hasOwn(FIXED_HOLIDAYS, input.country_code) ? 'BUILTIN_PARTIAL' : 'COUNTRY_NOT_COVERED',
  };
}

// Cache the country/year once. Keep national, regional and unspecified-scope keys
// distinct so a California request can never alter the result for a New York one.
export function parseNagerCalendar(payload: unknown, country: string, year: string) {
  if (!Array.isArray(payload) || !payload.length || payload.length > 512) throw new Error('Expected holiday rows');
  const result: Record<string, string> = {};
  let entries = 0;
  for (const item of payload) {
    const name = item?.name ?? item?.localName;
    const national = item?.nationalHoliday ?? item?.global;
    const regions: unknown[] = item?.subdivisionCodes ?? item?.counties ?? [];
    const types = item?.holidayTypes ?? item?.types;
    if (!item || typeof item.date !== 'string' || !isValidIsoDate(item.date) || item.date.slice(0, 4) !== year ||
      (item.countryCode != null && item.countryCode !== country) || typeof name !== 'string' || !name.trim() ||
      (national != null && typeof national !== 'boolean') ||
      (item.global != null && item.nationalHoliday != null && item.global !== item.nationalHoliday) ||
      (item.counties != null && item.subdivisionCodes != null) || (item.types != null && item.holidayTypes != null) ||
      (types != null && (!Array.isArray(types) || !types.length || types.some(t => typeof t !== 'string')))) {
      throw new Error('Invalid public holiday record');
    }
    if (types && !types.includes('Public')) continue;
    if (!Array.isArray(regions) || regions.length > 160) throw new Error('Invalid holiday regions');
    const label = name.trim().slice(0, 120);
    if (national === false || regions.length) {
      result['?' + item.date] = label;
      if (!regions.length) result['!' + item.date] = label;
      for (const region of regions) {
        if (typeof region !== 'string' || !region.startsWith(country + '-') || region.length > 9 || ++entries > 2048) {
          throw new Error('Invalid holiday subdivision');
        }
        result[region + ':' + item.date] ??= label;
      }
    } else result[item.date] ??= label;
  }
  return result;
}

export function lookupNagerCalendar(input: LocalHoursHolidayInput, calendar: Record<string, string>, cacheHit: boolean): CalendarResult {
  const day = input.target_date;
  const prior = subtractDaysFromIsoDate(day, 1);
  const region = input.subdivision_code;
  const name = calendar[day] ?? (region ? calendar[region + ':' + day] : null) ?? null;
  const uncertain = !name && (calendar['!' + day] || (!region && calendar['?' + day]));
  return {
    name, source: 'live_nager_api', cacheHit,
    previousHoliday: Boolean(prior.slice(0, 4) !== day.slice(0, 4) || calendar[prior] || calendar['!' + prior] ||
      (region ? calendar[region + ':' + prior] : calendar['?' + prior])),
    coverage: uncertain ? 'REGION_REQUIRED' : region ? 'NATIONAL_AND_SUBDIVISION' : 'NATIONAL_ONLY',
  };
}
