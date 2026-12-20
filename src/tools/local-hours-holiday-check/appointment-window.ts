import type { LocalHoursHolidayInput, LocalHoursHolidayOutput } from './schema.js';
import { dayClock, parseWindows } from './windows.js';

const minuteMs = 60_000;
type Decision = LocalHoursHolidayOutput['decision'];
type Receipt = NonNullable<NonNullable<LocalHoursHolidayInput['appointment']>['confirmation']>;
const iso = (time: number) => new Date(time).toISOString();

function cancellation(receipt: Receipt, now: number, departure?: number) {
  const cutoff = Date.parse(receipt.free_cancel_before);
  const retained = receipt.late_nonrefundable_minor;
  const lost = now < cutoff ? 0 : retained;
  const terms: NonNullable<Decision['appointment']>['cancellation'] = {
    action: departure !== undefined ? 'KEEP_BOOKING' : lost > 0 ? 'REQUEST_WAIVER' :
      retained ? 'CANCEL_WHILE_FREE' : 'CANCEL_WITHOUT_LOSS',
    currency: receipt.currency, free_cancel_before_utc: iso(cutoff),
    // At the exact cutoff the late fee applies. If the visit can still be
    // made, preserve both choices only until the earlier departure deadline.
    last_choice_utc: iso(Math.min(cutoff - 1, departure ?? Infinity)),
    loss_if_cancel_now_minor: lost, loss_after_cutoff_minor: retained, avoidable_minor: retained - lost,
  };
  return terms;
}

// An available appointment cannot extend a published opening. A published
// opening cannot create service capacity. All arithmetic is on UTC instants.
export function checkAppointment(input: LocalHoursHolidayInput, decision: Decision, published: string | null,
                                 liveObservedAt?: number) {
  const request = input.appointment!;
  const receipt = request.confirmation;
  const feed = receipt ? {
    ...receipt, date: input.target_date,
    slots: [{ start: receipt.start, end: receipt.end, remaining: 1, book_until: undefined }],
  } : request.availability;
  const now = request.as_of ? Date.parse(request.as_of) : Date.now();
  const timing = {
    ...(!request.as_of && { evaluated_at_utc: iso(now) }),
    ...(liveObservedAt !== undefined && { notice_observed_at_utc: iso(liveObservedAt) }),
  };
  const duration = input.visit_minutes!;
  const checkIn = request.check_in_minutes * minuteMs;
  const travel = request.travel_minutes * minuteMs;
  const pageTime = liveObservedAt ?? (request.official_captured_at && Date.parse(request.official_captured_at));
  const stop = (reason: string) => {
    decision.action = 'CALL_FIRST';
    decision.status = 'UNKNOWN';
    decision.appointment = { action: 'CHECK_SOURCE', ...timing };
    decision.reasons.push(reason);
  };
  delete decision.visit_plan;
  decision.next_window = null;
  decision.reasons = decision.reasons.filter(r => r !== 'CONTINUOUS_WINDOW_FITS');
  if (!published) return stop('NEED_BRANCH_DATED_JSONLD');
  if (typeof pageTime !== 'number' || pageTime > now || now - pageTime > 1440 * minuteMs)
    return stop('VERIFY_NOTICE_CAPTURE_TIME');
  if (!decision.windows || decision.status === 'UNKNOWN') return stop('RESOLVE_BRANCH_HOURS');
  if (decision.status === 'CLOSED' && !receipt) {
    decision.appointment = { action: 'NO_FIT', max_fit_minutes: 0, ...timing };
    return;
  }
  if (!feed) return stop('NEED_SERVICE_AVAILABILITY');
  if (feed.branch_id !== input.branch_id || feed.service_id !== request.service_id)
    return stop('SLOT_BRANCH_OR_SERVICE_MISMATCH');
  if (feed.country_code !== input.country_code || feed.time_zone !== input.time_zone || feed.date !== input.target_date)
    return stop('SLOT_LOCATION_OR_DATE_MISMATCH');
  const age = now - Date.parse(feed.captured_at);
  if (age < 0 || age > (receipt ? 1440 : 15) * minuteMs) return stop(receipt ? 'REFRESH_CONFIRMATION' : 'REFRESH_AVAILABILITY');
  if (receipt && (receipt.status !== 'confirmed' || receipt.late_nonrefundable_minor > receipt.prepaid_minor ||
      Date.parse(receipt.free_cancel_before) > Date.parse(receipt.start) || now >= Date.parse(receipt.start)))
    return stop('VERIFY_BOOKING_TERMS');
  const clock = dayClock(input.target_date, input.time_zone);
  const arrival = clock.instant(Number(input.target_time!.slice(0, 2)) * 60 + Number(input.target_time!.slice(3)));
  const midnight = clock.instant(0), tomorrow = clock.instant(1440);
  if (typeof arrival !== 'number' || typeof midnight !== 'number' || typeof tomorrow !== 'number')
    return stop('UNCERTAIN_APPOINTMENT_CLOCK');
  const windows: [number, number][] = [];
  for (const range of decision.windows) {
    const period = parseWindows(range)?.[0];
    if (!period) return stop('UNCERTAIN_APPOINTMENT_WINDOW');
    const open = clock.instant(period[0]), close = clock.instant(period[1]);
    if (typeof open !== 'number' || typeof close !== 'number') return stop('UNCERTAIN_APPOINTMENT_CLOCK');
    windows.push([open, close]);
  }
  const earliest = Math.max(arrival, now + travel);
  const seen = new Set<number>();
  const rejected: Record<string, number[]> = {};
  const reject = (key: string, i: number) => { (rejected[key] ??= []).push(i); };
  let best: { index: number; start: number; available: number } | undefined;
  let maxFit = 0, earlier = Infinity;
  for (const [i, slot] of feed.slots.entries()) {
    const start = Date.parse(slot.start), end = Date.parse(slot.end);
    if (start < midnight || start >= tomorrow || end <= start || end > tomorrow || start % minuteMs || end % minuteMs)
      return stop('SLOT_DATE_OR_INTERVAL_INVALID');
    if ([slot.start, slot.end].some(time => !/(?:Z|[+-]00:00)$/.test(time) &&
      !(Date.parse(time) === tomorrow && time.slice(11, 16) === '00:00') &&
      (time.slice(0, 10) !== input.target_date || time.slice(11, 16) !== clock.display(Date.parse(time))))) {
      return stop('SLOT_OFFSET_MISMATCH');
    }
    if (seen.has(start)) return stop('DUPLICATE_SLOT_START');
    seen.add(start);
    if (!slot.remaining) { reject('FULL', i); continue; }
    if (slot.book_until && now >= Date.parse(slot.book_until)) { reject('BOOKING_CLOSED', i); continue; }
    const window = windows.find(([a, b]) => a <= start - checkIn && start < b);
    if (!window) { reject('OUTSIDE_HOURS', i); continue; }
    const available = (Math.min(window[1], end) - start) / minuteMs;
    if (start - checkIn < earliest) {
      if (available >= duration) earlier = Math.min(earlier, Math.ceil((earliest - (start - checkIn)) / minuteMs));
      reject('TOO_LATE', i);
      continue;
    }
    maxFit = Math.max(maxFit, available);
    if (available < duration) { reject('TOO_SHORT', i); continue; }
    if (!best || best.start > start) best = { index: i, start, available };
  }
  decision.appointment = { action: best ? 'REQUEST_SLOT' : 'NO_FIT', rejected, max_fit_minutes: maxFit, ...timing };
  if (!best) {
    decision.action = 'DO_NOT_VISIT';
    if (decision.status !== 'CLOSED') decision.status = maxFit > 0 ? 'TOO_SHORT' : 'OUTSIDE_WINDOW';
    if (receipt) decision.appointment.cancellation = cancellation(receipt, now);
    decision.reasons.push('NO_BOOKABLE_VISIT');
    if (maxFit > 0) decision.appointment.minutes_short = duration - maxFit;
    if (Number.isFinite(earlier)) decision.appointment.arrive_earlier_minutes = earlier;
    return;
  }
  const { index, start, available } = best;
  const finish = start + duration * minuteMs;
  const entry = start - checkIn;
  if (receipt) {
    decision.appointment.action = 'KEEP_BOOKING';
    decision.appointment.cancellation = cancellation(receipt, now, entry - travel);
  } else decision.appointment.slot_index = index;
  decision.appointment.check_in_utc = iso(entry);
  decision.appointment.latest_departure_utc = iso(entry - travel);
  decision.action = entry === arrival ? 'PLAN_VISIT' : 'CHANGE_TIME';
  if (entry === arrival) decision.status = 'IN_WINDOW';
  decision.reasons.push(receipt ? 'CONFIRMED_BOOKING_FITS' : 'REQUEST_SLOT_BEFORE_TRAVEL');
  decision.visit_plan = {
    start_local: clock.display(start), finish_local: clock.display(finish), latest_start_local: clock.display(start),
    wait_minutes: (start - arrival) / minuteMs, spare_minutes: available - duration,
    start_utc: iso(start), finish_utc: iso(finish), latest_start_utc: iso(start),
  };
}
