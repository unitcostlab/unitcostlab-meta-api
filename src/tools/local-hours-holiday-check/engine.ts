import { WEEKDAYS, type DayConflictRow, type DayScheduleInput, type LocalHoursHolidayInput, type LocalHoursHolidayOutput, type WeekdayKey } from './schema.js';
import { weekdayFromIsoDate } from './schedule.js';
import { dayClock, localInstant, normalizeHoursWindow, parseWindows, projectDay, rangeText, type Window } from './windows.js';
import type { CalendarCoverage } from './calendar.js';
import { checkAppointment } from './appointment-window.js';

export { normalizeHoursWindow } from './windows.js';
export { weekdayFromIsoDate, extractScheduleFromHtml } from './schedule.js';
export { lookupBuiltinHoliday } from './calendar.js';
export const LOCAL_HOURS_HOLIDAY_RULES_VERSION = '2026-12-local-hours-holiday-v1.3';

type Output = LocalHoursHolidayOutput;
type Decision = Output['decision'];

function assessVisit(decision: Decision, input: LocalHoursHolidayInput, windows: Window[]) {
  decision.windows = windows.map(rangeText);
  const time = input.target_time;
  const minute = time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null;
  if (!windows.length) {
    decision.action = 'DO_NOT_VISIT';
    decision.status = 'CLOSED';
    decision.reasons.push('CLOSED_FOR_DATE');
    return;
  }
  if (minute === null) {
    decision.action = 'PLAN_VISIT';
    decision.status = 'SCHEDULE_ONLY';
    decision.reasons.push('PUBLISHED_WINDOWS');
    return;
  }
  const clock = dayClock(input.target_date, input.time_zone);
  const arrival = clock.instant(minute);
  if (typeof arrival !== 'number') {
    decision.action = 'CHECK_HOURS';
    decision.reasons.push(arrival === 'GAP' ? 'NONEXISTENT_LOCAL_TIME' : 'AMBIGUOUS_LOCAL_TIME');
    return;
  }
  if (!input.time_zone) decision.reasons.push('LOCAL_CLOCK_ONLY');
  const required = input.visit_minutes ?? 1;
  for (const window of windows) {
    const [start, end] = window;
    if (end <= minute) continue;
    const open = clock.instant(start), close = clock.instant(end);
    if (typeof open !== 'number' || typeof close !== 'number' || close <= open) {
      decision.reasons.push('UNCERTAIN_CLOCK_TRANSITION');
      return;
    }
    const active = start <= minute;
    const from = active ? arrival : open;
    const remaining = (close - from) / 60_000;
    if (active) decision.remaining_minutes = remaining;
    if (remaining < required) {
      if (end === 1440) {
        decision.reasons.push('CHECK_NEXT_DATE');
        return;
      }
      continue;
    }
    if (input.visit_minutes !== undefined) {
      const finish = from + required * 60_000;
      const latest = close - required * 60_000;
      decision.visit_plan = {
        start_local: clock.display(from), finish_local: clock.display(finish), latest_start_local: clock.display(latest),
        wait_minutes: (from - arrival) / 60_000, spare_minutes: remaining - required,
        ...(input.time_zone && { start_utc: new Date(from).toISOString(), finish_utc: new Date(finish).toISOString(),
          latest_start_utc: new Date(latest).toISOString() }),
      };
    }
    if (active) {
      decision.action = 'PLAN_VISIT';
      decision.status = 'IN_WINDOW';
      decision.reasons.push('CONTINUOUS_WINDOW_FITS');
      return;
    }
    decision.next_window = rangeText(window);
    break;
  }
  if (decision.remaining_minutes !== null) {
    decision.status = 'TOO_SHORT';
    decision.reasons.push('INSUFFICIENT_CONTINUOUS_TIME');
  } else {
    decision.status = 'OUTSIDE_WINDOW';
    decision.reasons.push('OUTSIDE_PUBLISHED_HOURS');
  }
  decision.action = decision.next_window ? 'CHANGE_TIME' : 'DO_NOT_VISIT';
}

const notes: Record<Decision['action'], string> = {
  PLAN_VISIT: 'Use the published interval as a planning estimate. It does not confirm live access.',
  CHANGE_TIME: 'Move arrival to the next suitable local window shown for this date.',
  DO_NOT_VISIT: 'No suitable published opening remains for this visit on the target date.',
  CALL_FIRST: 'Confirm the specific date and arrival time with the venue before travelling.',
  CHECK_HOURS: 'Obtain usable branch hours and verify the local arrival time before planning.',
};

function branchChecks(input: LocalHoursHolidayInput, day: WeekdayKey, previous: WeekdayKey): Output['branch_checks'] {
  const yesterday = new Date(Date.parse(input.target_date) - 86400000).toISOString().slice(0, 10);
  return input.branches?.map(branch => {
    const hours = (date: string) => new Set(branch.notices?.filter(n => n.date === date).map(n => normalizeHoursWindow(n.hours)!));
    const notices = hours(input.target_date), prior = hours(yesterday);
    const override = notices.values().next().value;
    const disputed = notices.size > 1 || (!override && prior.size > 1);
    const format = (ranges: Window[] | null) => ranges === null ? null : ranges.map(rangeText).join(',') || 'closed';
    const official = disputed ? null : format(projectDay(branch.official_hours[day],
      prior.values().next().value ?? branch.official_hours[previous], override));
    const map = format(projectDay(branch.map_hours[day], branch.map_hours[previous]));
    return { branch_id: branch.branch_id, day, official, map, action: disputed ? 'VERIFY_NOTICE'
      : !map || !official ? 'CHECK_SOURCES' : map === official ? 'MATCH' : 'REVIEW_MAP' };
  });
}

function dispatchCheck(input: LocalHoursHolidayInput, holiday: string | null, matched: number[]): Output['dispatch_check'] {
  const dispatch = input.dispatch!;
  const [h, m] = (dispatch.cutoff_local ?? '00:00').split(':').map(Number);
  const instant = dispatch.cutoff_local && localInstant(input.target_date, input.time_zone!, h! * 60 + m!);
  const cutoff = typeof instant === 'number' ? instant : null;
  const ready = Date.parse(dispatch.ready_at);
  const alerts: string[] = [];
  dispatch.nws_alerts?.forEach((alert, index) => {
    if (alert.covers_warehouse && Date.parse(alert.effective) <= (cutoff ?? ready) &&
      ready < Date.parse(alert.ends) && (cutoff === null || ready < cutoff)) {
      alerts.push(alert.event);
      matched.push(index);
    }
  });
  return { cutoff_utc: cutoff === null ? null : new Date(cutoff).toISOString(), holiday, alerts,
    action: dispatch.carrier_status === 'SUSPENDED' ? 'SUSPENDED'
      : cutoff === null || dispatch.carrier_status === 'UNKNOWN' ? 'CHECK_CARRIER'
      : ready >= cutoff ? 'PAST_CUTOFF' : alerts.length ? 'REVIEW_WEATHER' : 'BEFORE_CUTOFF' };
}

function fitReport(output: Output, matched: number[]) {
  const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
  let excess = bytes(output) - (8 * 1024 - 32);
  if (excess <= 0) return output;
  // The full holiday name is already in target_date_check. Keep one complete
  // branch decision for every ID and reference the source bulletin by index.
  const note = notes[output.decision.action];
  excess -= bytes(output.open_status_note) - bytes(note);
  output.open_status_note = note;
  const dispatch = output.dispatch_check;
  if (excess > 0 && dispatch?.alerts.length) {
    const previous = bytes(dispatch);
    const omitted: number[] = [];
    let required = excess + bytes({ omitted_alert_indexes: matched });
    while (required > 0 && dispatch.alerts.length) {
      required -= bytes(dispatch.alerts.pop());
      omitted.unshift(matched[dispatch.alerts.length]!);
    }
    dispatch.omitted_alert_indexes = omitted;
    excess -= previous - bytes(dispatch);
  }
  if (excess > 0) {
    // Keep the primary day's windows. Secondary evidence may be reconstructed
    // from each supplied branch ID or weekday without dropping the conflict.
    const details = [...(output.branch_checks ?? []), ...output.conflicts.filter(row => row.day !== output.meta.target_weekday)];
    const rows = details.map(row => ({ row, size: bytes(row) })).sort((a, b) => b.size - a.size);
    for (const { row, size } of rows) {
      if (excess <= 0) break;
      const compact = { ...row, official: null, map: null, windows_omitted: true as const };
      const saved = size - bytes(compact);
      if (saved <= 0) continue;
      Object.assign(row, compact);
      excess -= saved;
    }
  }
  return output;
}

export function evaluateLocalHoursHoliday(params: {
  input: LocalHoursHolidayInput;
  officialHours: DayScheduleInput | null;
  officialSource: Output['meta']['official_source'];
  holidayName: string | null;
  makeupWorkday?: boolean;
  calendarUrl?: string;
  previousHoliday?: boolean;
  holidaySource: Output['meta']['holiday_source'];
  coverage?: CalendarCoverage;
  pageSpecial?: string;
  previousSpecial?: string;
  pageProblem?: string;
  cacheHit: boolean;
  latencyMs: number;
  liveObservedAt?: number;
}): Output {
  const { input, officialHours, officialSource, holidayName, holidaySource, cacheHit, latencyMs } = params;
  const target = weekdayFromIsoDate(input.target_date);
  const previous = WEEKDAYS[(WEEKDAYS.indexOf(target) + 6) % 7]!;
  const flags = new Set<string>();
  const map = input.map_hours;
  const conflicts: DayConflictRow[] = [];
  let compared = 0;
  for (const day of WEEKDAYS) {
    const a = normalizeHoursWindow(officialHours?.[day]);
    const b = normalizeHoursWindow(map?.[day]);
    if (officialHours?.[day] && a === null) flags.add('UNREADABLE_OFFICIAL_HOURS');
    if (map?.[day] && b === null) flags.add('UNREADABLE_MAP_HOURS');
    if (!a && !b) continue;
    if (!map || !officialHours) continue;
    compared++;
    if (a === b) continue;
    conflicts.push({
      day, official: a, map: b,
      conflict_type: !a ? 'MISSING_ON_OFFICIAL' : !b ? 'MISSING_ON_MAP' :
        a === 'closed' || b === 'closed' ? 'CLOSED_VS_OPEN' : 'TIME_WINDOW_MISMATCH',
    });
  }
  if (conflicts.length) flags.add('WEEKLY_HOURS_CONFLICT');
  if (params.pageProblem) flags.add(params.pageProblem);
  const coverage = params.coverage ?? 'BUILTIN_PARTIAL';
  if (coverage === 'COUNTRY_NOT_COVERED') flags.add('NO_COUNTRY_CALENDAR');
  if (coverage === 'REGION_REQUIRED') flags.add('POSSIBLE_REGIONAL_HOLIDAY');
  if (coverage === 'US_FEDERAL_ONLY') flags.add('STATE_AND_LOCAL_HOLIDAYS_NOT_CHECKED');
  if (params.makeupWorkday) flags.add('MAKEUP_WORKDAY');
  if (holidayName) flags.add('PUBLIC_HOLIDAY_DETECTED');

  const notice = input.holiday_override_status;
  const explicit = notice === 'confirmed_closed' ? 'closed' : normalizeHoursWindow(input.official_special_hours);
  const published = normalizeHoursWindow(params.pageSpecial);
  const regular = normalizeHoursWindow(officialHours?.[target]);
  const primaryBranch = input.branches?.find(b => b.branch_id === input.branch_id);
  const branchNotices = new Set(primaryBranch?.notices?.filter(n => n.date === input.target_date)
    .map(n => normalizeHoursWindow(n.hours)!));
  const special = explicit ?? published ?? branchNotices.values().next().value;
  const timedNotice = Boolean(special) || notice === 'confirmed_open_regular';
  const invalidNotice = Boolean(
    branchNotices.size > 1 || (branchNotices.size === 1 && special && !branchNotices.has(special)) ||
    (explicit && published && explicit !== published) ||
    (notice === 'confirmed_open_regular' && (regular === 'closed' || (special && special !== regular))) ||
    (notice === 'confirmed_open_special' && special === 'closed') ||
    params.pageProblem === 'UNCLEAR_SPECIAL_HOURS' || (!special && params.previousSpecial === 'unresolved')
  );
  if (invalidNotice) flags.add('MERCHANT_NOTICE_CONFLICT');
  const missingSpecial = notice === 'confirmed_open_special' && !special;
  if (missingSpecial) flags.add('SPECIAL_HOURS_MISSING');
  if (special) flags.add('DATE_SPECIFIC_HOURS');
  const override: LocalHoursHolidayInput['holiday_override_status'] = invalidNotice ? 'none'
    : special === 'closed' ? 'confirmed_closed' : special ? 'confirmed_open_special' : notice;
  const holidayRisk = Boolean(holidayName || coverage === 'REGION_REQUIRED') && (!timedNotice || invalidNotice);
  if (holidayRisk) flags.add('HOLIDAY_HOURS_UNCERTAIN');

  const previousWindow = params.previousSpecial ?? officialHours?.[previous];
  const official = invalidNotice || missingSpecial ? null : projectDay(officialHours?.[target], previousWindow, special ?? undefined);
  const directory = projectDay(map?.[target], map?.[previous]);
  const projected = (ranges: Window[] | null) => ranges === null ? null : ranges.map(rangeText).join(',') || 'closed';
  const actual = projected(official);
  const listed = projected(directory);
  const dayMismatch = Boolean(actual && listed && actual !== listed);
  const targetConflict = dayMismatch || conflicts.some(c => c.day === target);
  if (targetConflict) flags.add('TARGET_DAY_HOURS_CONFLICT');
  if (dayMismatch && !conflicts.some(c => c.day === target)) {
    conflicts.push({ day: target, official: actual, map: listed,
      conflict_type: actual === 'closed' || listed === 'closed' ? 'CLOSED_VS_OPEN' : 'TIME_WINDOW_MISMATCH' });
    if (!regular) compared++;
  }
  const spill = !special ? parseWindows(previousWindow)?.find(([, end]) => end > 1440) : undefined;
  const hasSpill = Boolean(spill);
  const arrival = input.target_time;
  const spillRisk = Boolean(spill && params.previousHoliday && !params.previousSpecial &&
    (!arrival || Number(arrival.slice(0, 2)) * 60 + Number(arrival.slice(3)) < spill[1] - 1440));
  if (spillRisk) flags.add('PREVIOUS_HOLIDAY_CARRY_UNCONFIRMED');
  if (hasSpill) flags.add('OVERNIGHT_CARRY');
  if (!regular && !special) flags.add('TARGET_DAY_OFFICIAL_HOURS_MISSING');
  if (!official && directory) flags.add('MAP_ONLY_HOURS');

  const decision: Decision = {
    action: 'CALL_FIRST', status: 'UNKNOWN', basis: timedNotice || missingSpecial ? 'DATED_NOTICE' :
      official ? 'OFFICIAL_WEEK' : directory ? 'MAP_ONLY' : 'NONE',
    calendar_coverage: coverage, local_time: input.target_time ?? null, time_zone: input.time_zone ?? null,
    windows: null, remaining_minutes: null, next_window: null, reasons: [],
  };
  let verdict: Output['verdict'];
  if (params.pageProblem && (params.pageProblem.includes('BRANCH') || params.pageProblem === 'BUSINESS_NAME_MISMATCH' ||
    params.pageProblem === 'UNCLEAR_SCHEDULE_DATES' || params.pageProblem === 'SCHEDULE_LIMIT_EXCEEDED')) {
    verdict = 'INSUFFICIENT_EVIDENCE';
    decision.reasons.push(params.pageProblem);
  } else if (invalidNotice) {
    verdict = 'SCHEDULE_CONFLICT_DETECTED';
    decision.reasons.push('MERCHANT_NOTICE_CONFLICT');
  } else if (params.makeupWorkday && !timedNotice) {
    verdict = targetConflict ? 'SCHEDULE_CONFLICT_DETECTED' : 'INSUFFICIENT_EVIDENCE';
    decision.reasons.push('VERIFY_MAKEUP_WORKDAY_HOURS');
  } else if (holidayRisk || spillRisk) {
    verdict = targetConflict ? 'SCHEDULE_CONFLICT_DETECTED' : 'HOLIDAY_VERIFICATION_REQUIRED';
    decision.reasons.push(spillRisk ? 'PREVIOUS_HOLIDAY_CARRY_UNCONFIRMED' :
      coverage === 'REGION_REQUIRED' ? 'VERIFY_HOLIDAY_REGION' : missingSpecial ? 'SPECIAL_HOURS_MISSING' : 'HOLIDAY_HOURS_UNCERTAIN');
  } else if (coverage === 'US_FEDERAL_ONLY' && input.subdivision_code && !timedNotice) {
    verdict = targetConflict ? 'SCHEDULE_CONFLICT_DETECTED' : 'INSUFFICIENT_EVIDENCE';
    decision.reasons.push('VERIFY_STATE_HOLIDAYS');
  } else if (!official || missingSpecial) {
    verdict = 'INSUFFICIENT_EVIDENCE';
    decision.action = directory || missingSpecial ? 'CALL_FIRST' : 'CHECK_HOURS';
    decision.reasons.push(missingSpecial ? 'SPECIAL_HOURS_MISSING' : params.pageProblem ?? 'VERIFY_OFFICIAL_HOURS');
  } else if (dayMismatch && !timedNotice) {
    verdict = 'SCHEDULE_CONFLICT_DETECTED';
    decision.reasons.push('TARGET_DAY_HOURS_CONFLICT');
  } else if (coverage === 'COUNTRY_NOT_COVERED' && !timedNotice) {
    verdict = 'INSUFFICIENT_EVIDENCE';
    decision.reasons.push('NO_COUNTRY_CALENDAR');
  } else {
    if (special) decision.reasons.push('DATE_SPECIFIC_HOURS');
    if (hasSpill) decision.reasons.push('OVERNIGHT_CARRY');
    assessVisit(decision, input, official);
    if (!regular && !special && decision.status !== 'IN_WINDOW') {
      decision.action = 'CHECK_HOURS';
      decision.status = 'UNKNOWN';
      decision.next_window = null;
      delete decision.visit_plan;
      decision.reasons.push('TARGET_DAY_OFFICIAL_HOURS_MISSING');
    }
    verdict = decision.status === 'CLOSED' ? 'CLOSED_ON_TARGET_DATE' :
      decision.status === 'UNKNOWN' ? 'INSUFFICIENT_EVIDENCE' :
      conflicts.length ? 'SCHEDULE_CONFLICT_DETECTED' : 'HOURS_CONSISTENT';
  }

  if (input.appointment) {
    checkAppointment(input, decision, published, params.liveObservedAt);
    if (decision.appointment?.action === 'CHECK_SOURCE' && verdict === 'HOURS_CONSISTENT') verdict = 'INSUFFICIENT_EVIDENCE';
  }
  const alertIndexes: number[] = [];
  const branches = branchChecks(input, target, previous);
  if (branches?.some(b => b.action === 'REVIEW_MAP' || b.action === 'VERIFY_NOTICE')) {
    flags.add('BRANCH_HOURS_CONFLICT');
    if (verdict === 'HOURS_CONSISTENT') verdict = 'SCHEDULE_CONFLICT_DETECTED';
  }
  return fitReport({
    meta: {
      rules_version: LOCAL_HOURS_HOLIDAY_RULES_VERSION, latency_ms: latencyMs, country_code: input.country_code,
      target_date: input.target_date, target_weekday: target, official_source: officialSource, holiday_source: holidaySource, cache_hit: cacheHit,
      ...(params.calendarUrl && { calendar_url: params.calendarUrl }),
      ...(holidaySource === 'live_uk_gov' && {
        calendar_attribution: 'Contains public sector information licensed under the Open Government Licence v3.0. https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
      }),
    },
    decision, verdict,
    open_status_note: (params.makeupWorkday ? 'Scheduled makeup workday. ' : holidayName ? holidayName + '. ' : '') + notes[decision.action],
    target_date_check: {
      is_public_holiday: Boolean(holidayName), is_makeup_workday: Boolean(params.makeupWorkday),
      holiday_name: holidayName, official_window: actual, map_window: listed,
      target_day_conflict: targetConflict, holiday_override_status: override,
    },
    summary: { days_compared: compared, conflict_days_count: conflicts.length, holiday_risk: holidayRisk || spillRisk },
    conflicts, flags: [...flags],
    ...(branches && { branch_checks: branches }),
    ...(input.dispatch && { dispatch_check: dispatchCheck(input, holidayName, alertIndexes) }),
  }, alertIndexes);
}
