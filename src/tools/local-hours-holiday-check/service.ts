import type { BoundedTtlCache } from '../../core/cache.js';
import { normalizePublicDomain, safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { assertHttpUrl } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { evaluateLocalHoursHoliday } from './engine.js';
import { localCalendar, lookupNagerCalendar, parseNagerCalendar, type CalendarResult } from './calendar.js';
import {
  chinaCalendarUrl, lookupOfficialCalendar, parseUkBankHolidays, parseUsFederalHolidays,
  UK_CALENDAR_URL, US_CALENDAR_URL, verifyChinaNotice,
} from './official-calendars.js';
import { readPageSchedule, type PageSchedule } from './schedule.js';
import type { LocalHoursHolidayInput, LocalHoursHolidayOutput } from './schema.js';

export type HolidayApiFetcher = (url: string) => Promise<SafeFetchResult>;

export interface LocalHoursHolidayServiceDeps {
  /** Existing host-provided, authorized Nager v3 adapter and venue page fetcher. */
  fetcher?: HolidayApiFetcher;
  /** Optional host transport for official government calendars. */
  officialCalendarFetcher?: HolidayApiFetcher;
  holidayCache?: BoundedTtlCache<Record<string, string>>;
}

export interface LocalHoursHolidayExecutionResult {
  output: LocalHoursHolidayOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

type PageResult = PageSchedule & { source: LocalHoursHolidayOutput['meta']['official_source']; observedAt?: number };
type CalendarRoute = { provider: 'cn-gov' | 'uk-gov' | 'us-opm' | 'nager-v3' | 'nager-v4'; url: string };

export class LocalHoursHolidayService {
  private readonly fetcher: HolidayApiFetcher;
  private readonly officialFetcher: HolidayApiFetcher;
  private readonly injectedNager: boolean;
  private readonly preferOfficial: boolean;
  private readonly holidayCache?: BoundedTtlCache<Record<string, string>>;

  constructor(deps: LocalHoursHolidayServiceDeps = {}) {
    this.fetcher = deps.fetcher ?? (url => safePublicFetch(url, {
      timeoutMs: 4000, maxBytes: 192 * 1024, maxRedirects: 2,
      allowRedirect: (from, to) => normalizePublicDomain(from.hostname) === normalizePublicDomain(to.hostname),
      headers: { Accept: 'application/json, text/html;q=0.8' },
    }));
    this.injectedNager = Boolean(deps.fetcher);
    this.preferOfficial = !deps.fetcher || Boolean(deps.officialCalendarFetcher);
    this.officialFetcher = deps.officialCalendarFetcher ?? (url => safePublicFetch(url, {
      timeoutMs: 4000, maxBytes: 256 * 1024, maxRedirects: 2,
      allowRedirect: (from, to) => from.origin === to.origin,
      headers: { Accept: 'application/json, text/html;q=0.9' },
    }));
    this.holidayCache = deps.holidayCache;
  }

  private async read(url: string, label: string, fetcher = this.fetcher): Promise<SafeFetchResult> {
    try {
      const res = await fetcher(url);
      if (label !== 'Official website' && new URL(res.finalUrl).origin !== new URL(url).origin) {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Calendar response changed origin.', 503);
      }
      if (label === 'Nager.Date' && res.status === 404) {
        throw new DomainNotFoundError('UNSUPPORTED_COUNTRY', 'Calendar unavailable for the requested country and year.', 400);
      }
      if (!res.ok || res.truncated || res.status === 206) {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', label + ' failed or returned an incomplete response (HTTP ' + res.status + ').', 503);
      }
      return res;
    } catch (err) {
      if (err instanceof DomainNotFoundError) throw err;
      if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
      throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', label + ' request failed.', 503);
    }
  }

  private route(input: LocalHoursHolidayInput): CalendarRoute | undefined {
    if (input.known_holidays?.length || !input.use_live_holiday_api) return;
    const year = input.target_date.slice(0, 4);
    if (this.preferOfficial) {
      if (input.country_code === 'CN') {
        const url = chinaCalendarUrl(year);
        if (!url) throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'No verified CN notice for this year. Supply known_holidays.', 503);
        return { provider: 'cn-gov', url };
      }
      if (input.country_code === 'GB') return { provider: 'uk-gov', url: UK_CALENDAR_URL };
      if (input.country_code === 'US') return { provider: 'us-opm', url: US_CALENDAR_URL };
    }
    // Evaluate authorization before cache lookup, even if another runtime has
    // already populated a shared cache. Never silently substitute offline data.
    if (this.injectedNager) return {
      provider: 'nager-v3', url: 'https://date.nager.at/api/v3/PublicHolidays/' + year + '/' + input.country_code,
    };
    if (process.env.INTEL_NAGER_SPONSORED !== 'true') {
      throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'No authorized live calendar for this country. Supply known_holidays.', 503);
    }
    return { provider: 'nager-v4', url: 'https://nagerholidays.com/api/v4/Holidays/' + input.country_code + '/' + year };
  }

  private async calendar(input: LocalHoursHolidayInput, route?: CalendarRoute): Promise<CalendarResult> {
    if (!route) return localCalendar(input);
    const year = input.target_date.slice(0, 4);
    const { provider, url } = route;
    const key = 'hol:v2:' + provider + ':' + input.country_code + ':' + year;
    const isNager = provider === 'nager-v3' || provider === 'nager-v4';
    const evaluate = (calendar: Record<string, string>, hit: boolean): CalendarResult => isNager
      ? { ...lookupNagerCalendar(input, calendar, hit), calendarUrl: url }
      : lookupOfficialCalendar(input, calendar, url, hit);
    const cached = this.holidayCache?.get(key);
    if (cached) return evaluate(cached, true);
    const res = await this.read(url, isNager ? 'Nager.Date' : 'Official calendar',
      provider === 'nager-v3' ? this.fetcher : this.officialFetcher);
    try {
      const calendar = provider === 'cn-gov' ? verifyChinaNotice(res.bodyText, year) :
        provider === 'uk-gov' ? parseUkBankHolidays(JSON.parse(res.bodyText), year) :
        provider === 'us-opm' ? parseUsFederalHolidays(res.bodyText, year) :
        parseNagerCalendar(JSON.parse(res.bodyText), input.country_code, year);
      this.holidayCache?.set(key, calendar);
      return evaluate(calendar, false);
    } catch {
      throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Calendar changed, incomplete or outside published years. Supply known_holidays.', 503);
    }
  }

  private async page(input: LocalHoursHolidayInput, url?: string): Promise<PageResult> {
    let page: PageSchedule = { weekly: null };
    let observedAt: number | undefined;
    if (url || input.official_page_html) {
      const html = url ? (await this.read(url, 'Official website')).bodyText : input.official_page_html!;
      if (url) observedAt = Date.now();
      page = readPageSchedule(html, input.business_name, input.target_date, input);
      if (!page.weekly && !page.special && !page.previousSpecial && url && !page.problem?.includes('BRANCH') &&
        page.problem !== 'BUSINESS_NAME_MISMATCH') {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'No usable hours on the public page. Provide a structured schedule.', 503);
      }
    }
    if (input.official_hours || input.official_special_hours || input.holiday_override_status === 'confirmed_closed') {
      return { ...page, weekly: input.official_hours ?? page.weekly, source: 'structured' };
    }
    return { ...page, observedAt, source: url ? 'live_url' : input.official_page_html ? 'html_jsonld' : 'none' };
  }

  async check(input: LocalHoursHolidayInput): Promise<LocalHoursHolidayExecutionResult> {
    const start = Date.now();
    let url: string | undefined;
    if (!input.official_hours && !input.official_special_hours && !input.official_page_html &&
      input.holiday_override_status !== 'confirmed_closed' && input.official_url) {
      try {
        url = assertHttpUrl(input.official_url, 'official_url');
      } catch (err) {
        if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
        throw err;
      }
    }
    const route = this.route(input);
    const [page, calendar] = await Promise.all([this.page(input, url), this.calendar(input, route)]);
    const output = evaluateLocalHoursHoliday({
      input, officialHours: page.weekly, officialSource: page.source, pageSpecial: page.special,
      previousSpecial: page.previousSpecial, pageProblem: page.problem,
      holidayName: calendar.name, previousHoliday: calendar.previousHoliday, holidaySource: calendar.source, coverage: calendar.coverage,
      makeupWorkday: calendar.makeupWorkday, calendarUrl: calendar.calendarUrl,
      cacheHit: calendar.cacheHit, latencyMs: 0, liveObservedAt: page.observedAt,
    });
    output.meta.latency_ms = Math.max(0, Date.now() - start);
    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    if (responseBytes > 8192) throw new DomainNotFoundError('REPORT_TOO_LARGE', 'Check additional branches separately.', 400);
    return { output, upstreamCostUsd: 0, responseBytes };
  }
}
