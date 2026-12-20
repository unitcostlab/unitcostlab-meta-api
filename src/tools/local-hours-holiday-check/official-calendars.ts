import { isValidIsoDate, subtractDaysFromIsoDate } from '../../core/temporal-rules.js';
import { stripHtmlToText } from '../../core/text-extract.js';
import type { CalendarResult } from './calendar.js';
import type { LocalHoursHolidayInput } from './schema.js';

type Calendar = Record<string, string>;
type CnNotice = {
  url: string;
  reference: string;
  periods: [name: string, month: number, start: number, duration: number, makeupDays: string[]][];
};

// Inclusive, nationally announced periods, including intervening weekends.
// Makeup dates are separately named workdays, never additional days off.
const china: Record<string, CnNotice> = {
  '2026': {
    url: 'https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm',
    reference: '国办发明电〔2025〕7号',
    periods: [
      ['元旦', 1, 1, 3, ['01-04']], ['春节', 2, 15, 9, ['02-14', '02-28']],
      ['清明节', 4, 4, 3, []], ['劳动节', 5, 1, 5, ['05-09']], ['端午节', 6, 19, 3, []],
      ['中秋节', 9, 25, 3, []], ['国庆节', 10, 1, 7, ['09-20', '10-10']],
    ],
  },
  '2027': {
    url: 'https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm',
    reference: '国办发明电〔2026〕10号',
    periods: [
      ['元旦', 1, 1, 3, []], ['春节', 2, 5, 9, ['01-31', '02-14']],
      ['清明节', 4, 3, 3, []], ['劳动节', 5, 1, 5, ['05-08']], ['端午节', 6, 9, 1, []],
      ['中秋节', 9, 15, 1, []], ['国庆节', 10, 1, 7, ['09-26', '10-09']],
    ],
  },
};
export const UK_CALENDAR_URL = 'https://www.gov.uk/bank-holidays.json';
export const US_CALENDAR_URL = 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/';
const pad = (n: number) => String(n).padStart(2, '0');
export const chinaCalendarUrl = (year: string) => china[year]?.url;

function indexChina(year: string, notice: CnNotice) {
  const dates: Calendar = {};
  for (const [name, month, day, count, workdays] of notice.periods) {
    for (let i = 0; i < count; i++) dates[year + '-' + pad(month) + '-' + pad(day + i)] = name;
    for (const day of workdays) dates['work:' + year + '-' + day] = name;
  }
  return dates;
}
const publishedChina = new Map(Object.entries(china).map(([year, notice]) => [year, indexChina(year, notice)]));
export const chinaCalendar = (year: string) => publishedChina.get(year);

// Live mode verifies the notice number AND every normalized clause against the
// published schedule. A revised, partial or unrelated notice must fail closed.
export function verifyChinaNotice(html: string, year: string): Calendar {
  const notice = china[year];
  if (!notice) throw new Error('Unsupported notice year');
  const text = stripHtmlToText(html, { maxChars: 48_000 }).replace(/\s+/g, '').replace(/（[^（）]{1,48}）/g, '');
  const expected = notice.periods.map(([name, month, first, total, workdays], i) => {
    const until = total > 1 ? '至' + (first + total - 1) + '日' : '';
    const makeup = workdays.map(s => Number(s.slice(0, 2)) + '月' + Number(s.slice(3)) + '日').join('、');
    return '一二三四五六七'[i] + '、' + name + '：' + month + '月' + first + '日' + until +
      (makeup ? '放假调休' : '放假') + '，共' + total + '天。' + (makeup ? makeup + '上班。' : '');
  }).join('');
  const beginning = text.indexOf('一、元旦：');
  const end = text.indexOf('鼓励单位和个人', beginning);
  if (!text.includes('国务院办公厅关于' + year + '年部分节假日安排的通知') || !text.includes(notice.reference) ||
    beginning < 0 || end < 0 || text.slice(beginning, end) !== expected) throw new Error('Notice changed');
  return indexChina(year, notice);
}

const divisions = ['england-and-wales', 'scotland', 'northern-ireland'] as const;
const ukRegion: Record<string, string> = {
  'GB-ENG': divisions[0], 'GB-WLS': divisions[0], 'GB-SCT': divisions[1], 'GB-NIR': divisions[2],
};

export function parseUkBankHolidays(payload: unknown, year: string): Calendar {
  const calendar: Calendar = {};
  const byDate = new Map<string, string[]>();
  for (const division of divisions) {
    const data = (payload as Record<string, { division?: unknown; events?: unknown }> | null)?.[division];
    if (data?.division !== division || !Array.isArray(data.events) || data.events.length > 512) throw new Error('Missing UK division');
    const dates = new Set<string>();
    const titles: string[] = [];
    for (const row of data.events) {
      if (!row || typeof row.date !== 'string' || !isValidIsoDate(row.date) ||
        typeof row.title !== 'string' || !row.title.trim() || row.title.length > 120) throw new Error('Invalid UK holiday');
      if (!row.date.startsWith(year + '-')) continue;
      if (dates.has(row.date)) throw new Error('Duplicate UK holiday');
      dates.add(row.date);
      titles.push(row.title);
      calendar[division + ':' + row.date] = row.title;
      const labels = byDate.get(row.date) ?? [];
      labels.push(row.title);
      byDate.set(row.date, labels);
    }
    const minimum = division === 'england-and-wales' ? 8 : division === 'scotland' ? 9 : 10;
    const anchors = [/new year/i, /good friday/i, /summer bank/i, /christmas/i, /boxing day/i];
    if (division === 'scotland') anchors.push(/st andrew/i);
    else anchors.push(/easter monday/i);
    if (division === 'northern-ireland') anchors.push(/st patrick/i);
    if (division === 'scotland' && year === '2026' && !dates.has('2026-06-15')) throw new Error('Missing Scottish bank holiday');
    if (dates.size < minimum || anchors.some(pattern => !titles.some(name => pattern.test(name)))) throw new Error('Incomplete UK year');
  }
  for (const [date, titles] of byDate) {
    if (titles.length === divisions.length) calendar[date] = titles[0]!;
    else calendar['?' + date] = 'regional';
  }
  return calendar;
}

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const federalDates: Array<[RegExp, string?]> = [
  [/^New Year.s Day$/i, '01-01'], [/Martin Luther King/i], [/Washington.s Birthday/i],
  [/^Memorial Day$/i], [/^Independence Day$/i, '07-04'], [/^Labor Day$/i],
  [/^Columbus Day$/i], [/^Veterans Day$/i, '11-11'], [/^Thanksgiving Day$/i],
  [/^Christmas Day$/i, '12-25'], [/^Juneteenth/i, '06-19'],
];

function tableForYear(html: string, year: number) {
  const marker = '<caption>' + year + ' Holiday Schedule</caption>';
  const start = html.indexOf(marker);
  if (start < 0 || html.indexOf(marker, start + 1) !== -1) throw new Error('Missing federal schedule');
  const end = html.indexOf('</table>', start);
  if (end < 0 || end - start > 18_000) throw new Error('Incomplete federal table');
  return html.slice(start, end);
}

function federalTable(html: string, year: number, result: Calendar) {
  const table = tableForYear(html, year);
  const seen = new Set<number>();
  for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1]!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell =>
      stripHtmlToText(cell[1]!, { maxChars: 160 }).replace(/\*/g, '').replace(/\s+/g, ' ').trim());
    if (!cells.length && /<th\b/i.test(row[1]!)) continue;
    if (cells.length !== 2) throw new Error('Invalid OPM row');
    const name = cells[1]!;
    // Inauguration Day is restricted to qualifying DC-area federal employees.
    if (/^Inauguration Day$/i.test(name)) continue;
    const category = federalDates.findIndex(([pattern]) => pattern.test(name));
    const m = cells[0]!.match(/^([A-Za-z]+), ([A-Za-z]+) (\d{1,2})(?:, (\d{4}))?$/);
    if (!m || category < 0 || seen.has(category)) throw new Error('Unexpected federal holiday');
    const month = months.indexOf(m[2]!) + 1;
    // An observed January 1 may occur in the preceding December.
    const calendarYear = category === 0 && month === 12 ? year - 1 : year;
    const date = calendarYear + '-' + pad(month) + '-' + pad(Number(m[3]));
    if ((m[4] && Number(m[4]) !== calendarYear) || !isValidIsoDate(date) ||
      weekdays[new Date(date + 'T00:00Z').getUTCDay()] !== m[1] || result[date]) throw new Error('Inconsistent OPM date');
    const fixed = federalDates[category]![1];
    const statutory = fixed ? year + '-' + fixed : date;
    if (fixed) {
      const weekday = new Date(statutory + 'T00:00Z').getUTCDay();
      const observed = subtractDaysFromIsoDate(statutory, weekday === 6 ? 1 : weekday === 0 ? -1 : 0);
      if (observed !== date) throw new Error('Invalid OPM observance');
    }
    result[date] = date === statutory ? name : name + ' (observed)';
    if (date !== statutory) result[statutory] = name;
    seen.add(category);
  }
  if (seen.size !== (year >= 2021 ? 11 : 10)) throw new Error('Missing OPM holidays');
}

export function parseUsFederalHolidays(html: string, year: string) {
  const calendar: Calendar = {};
  const y = Number(year);
  federalTable(html, y, calendar);
  if (new Date(Date.UTC(y + 1, 0, 1)).getUTCDay() === 6) federalTable(html, y + 1, calendar);
  return calendar;
}

export function lookupOfficialCalendar(input: LocalHoursHolidayInput, calendar: Calendar, url: string, cacheHit: boolean): CalendarResult {
  const date = input.target_date;
  const previous = subtractDaysFromIsoDate(date, 1);
  const outsideYear = previous.slice(0, 4) !== date.slice(0, 4);
  const common = { cacheHit, calendarUrl: url };
  if (input.country_code === 'GB') {
    const division = ukRegion[input.subdivision_code ?? ''];
    const prefix = division ? division + ':' : '';
    const uncertain = !division && calendar['?' + date];
    return {
      ...common, source: 'live_uk_gov', name: calendar[prefix + date] ?? null,
      coverage: uncertain ? 'REGION_REQUIRED' : division ? 'UK_BANK_DIVISION' : 'UK_COMMON_DATES',
      previousHoliday: Boolean(outsideYear || calendar[prefix + previous] || (!division && calendar['?' + previous])),
    };
  }
  const isChina = input.country_code === 'CN';
  return {
    ...common, source: isChina ? 'live_cn_gov' : 'live_us_opm',
    name: calendar[date] ?? null, makeupWorkday: Boolean(calendar['work:' + date]),
    coverage: isChina ? 'CN_NATIONAL_SCHEDULE' : 'US_FEDERAL_ONLY',
    previousHoliday: Boolean(outsideYear || calendar[previous] || calendar['work:' + previous]),
  };
}
