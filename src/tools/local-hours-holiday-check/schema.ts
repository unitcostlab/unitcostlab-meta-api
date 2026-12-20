import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';
import { isValidIsoDate } from '../../core/temporal-rules.js';
import { normalizeHoursWindow } from './windows.js';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekdayKey = (typeof WEEKDAYS)[number];

export const DayScheduleSchema = z.strictObject({
  mon: z.string().trim().min(1).max(60).optional(),
  tue: z.string().trim().min(1).max(60).optional(),
  wed: z.string().trim().min(1).max(60).optional(),
  thu: z.string().trim().min(1).max(60).optional(),
  fri: z.string().trim().min(1).max(60).optional(),
  sat: z.string().trim().min(1).max(60).optional(),
  sun: z.string().trim().min(1).max(60).optional(),
});

export const KnownHolidaySchema = z.strictObject({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDate, 'Use a real calendar date'),
  name: z.string().trim().min(1).max(120),
});

const branchKey = z.string().trim().min(1).max(120);
const stamp = z.string().datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)), 'Invalid UTC offset.');
const fee = z.number().int().nonnegative().max(1e10);
const confirmation = z.strictObject({
  booking_id: branchKey, branch_id: branchKey, service_id: branchKey,
  status: z.enum(['confirmed', 'pending', 'cancelled']),
  country_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  time_zone: z.string().trim().min(1).max(64),
  captured_at: stamp, start: stamp, end: stamp,
  free_cancel_before: stamp,
  prepaid_minor: fee, late_nonrefundable_minor: fee,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
});
const appointment = z.strictObject({
  confirmation: confirmation.optional().describe('Existing booking receipt with an exclusive free cancellation cutoff and the deposit retained after cutoff. Supply instead of availability.'),
  service_id: branchKey,
  as_of: stamp.optional().describe('Fixed replay cutoff. Omit to check travel and cancellation at server time after collection.'),
  official_captured_at: stamp.optional(),
  travel_minutes: z.number().int().min(0).max(1440),
  check_in_minutes: z.number().int().min(0).max(180).default(0),
  availability: z.strictObject({
    branch_id: branchKey, service_id: branchKey,
    country_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
    time_zone: z.string().trim().min(1).max(64),
    date: z.string().date(), captured_at: stamp,
    slots: z.array(z.strictObject({
      start: stamp, end: stamp, remaining: z.number().int().nonnegative().max(100000),
      book_until: stamp.optional(),
    })).max(48),
  }).optional(),
});

export const LocalHoursHolidayInputBaseSchema = z.strictObject({
  branch_id: branchKey.optional().describe('Exact branchCode, identifier or @id in the official JSON-LD.'),
  appointment: appointment.optional().describe('Check fixed service slots against branch-specific dated JSON-LD. At as_of, page age ≤24h and availability age ≤15min. No booking is made.'),
  branches: z.array(z.strictObject({
    branch_id: z.string().trim().min(1).max(48),
    official_hours: DayScheduleSchema,
    map_hours: DayScheduleSchema,
    notices: z.array(z.strictObject({
      date: z.string().date(), hours: z.string().trim().max(96).refine(v => normalizeHoursWindow(v) !== null),
    })).max(16).optional(),
  })).min(1).max(8).optional().describe('Additional branch records for the same local target date. Include only branch-specific official exceptions.'),
  dispatch: z.strictObject({
    ready_at: z.string().datetime({ offset: true }),
    cutoff_local: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
    carrier_status: z.enum(['RUNNING', 'SUSPENDED', 'UNKNOWN']).default('UNKNOWN'),
    nws_alerts: z.array(z.strictObject({
      event: z.string().trim().min(1).max(100),
      effective: z.string().datetime({ offset: true }), ends: z.string().datetime({ offset: true }),
      covers_warehouse: z.boolean(),
    })).max(10).optional().describe('Actual NWS bulletins prefiltered to this US warehouse. Weather warnings do not prove a carrier suspension.'),
  }).optional().describe('Carrier contract and weather observations for this warehouse and dispatch date. Requires time_zone.'),
  business_name: z.string().trim().min(1).max(160).describe('Store, clinic, or venue name.'),
  country_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use 2-letter ISO country code, e.g. US, GB, CA, DE, JP.')
    .default('US'),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use ISO date YYYY-MM-DD')
    .refine(isValidIsoDate, 'Use a real calendar date')
    .describe('Visit date at the venue, YYYY-MM-DD.'),
  target_time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional()
    .describe('Local arrival time HH:mm at the venue. Opening is inclusive, closing exclusive.'),
  time_zone: z.string().trim().min(1).max(64).refine(value => {
    if (value !== 'UTC' && !value.includes('/')) return false;
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
  }, 'Use an IANA time zone, e.g. America/New_York').optional()
    .describe('Venue IANA zone for daylight-saving checks. Omit for local wall-clock comparisons only.'),
  visit_minutes: z.number().int().min(1).max(1440).optional()
    .describe('Minimum continuous minutes needed from target_time. Breaks do not count.'),
  subdivision_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/).optional()
    .describe('ISO 3166-2 region. Use GB-ENG, GB-WLS, GB-SCT or GB-NIR for UK bank holidays. US OPM covers federal dates only.'),
  official_special_hours: z.string().trim().min(1).max(96).refine(value => normalizeHoursWindow(value) !== null, 'Use closed or an explicit time range')
    .optional().describe('Published exception for target_date only, e.g. closed or 10:00-12:00,14:00-16:00. Overrides regular hours.'),
  official_hours: DayScheduleSchema.optional().describe(
    'Weekly hours from the official source. Use closed, 24h, split or overnight ranges such as 09:00-12:00,13:00-18:00 or 20:00-02:00. Omit unknown days.',
  ),
  map_hours: DayScheduleSchema.optional().describe(
    'Weekly hours listed on Google Maps / Apple Maps / third-party directory.',
  ),
  official_page_html: z
    .string()
    .min(20)
    .max(120_000)
    .optional()
    .describe('Optional offline official website HTML containing OpeningHoursSpecification JSON-LD.'),
  official_url: z
    .string()
    .trim()
    .url()
    .max(500)
    .optional()
    .describe('Optional public official website URL (SSRF-guarded live JSON-LD extraction when official_hours omitted).'),
  holiday_override_status: z
    .enum(['none', 'confirmed_open_regular', 'confirmed_open_special', 'confirmed_closed'])
    .optional()
    .default('none')
    .describe('Set only if the merchant published an explicit holiday hours notice for target_date.'),
  known_holidays: z
    .array(KnownHolidaySchema)
    .max(40)
    .optional()
    .describe('Optional caller-provided holiday dates to check deterministically offline.'),
  use_live_holiday_api: z
    .boolean()
    .optional()
    .default(false)
    .describe('Check the official CN 2026/2027, UK or US federal calendar. Other countries need a sponsored Nager.Date adapter. A supplied nonempty known_holidays list takes priority.'),
});

export const LocalHoursHolidayInputSchema = LocalHoursHolidayInputBaseSchema.superRefine((val, ctx) => {
  if (val.appointment?.confirmation && val.appointment.availability)
    ctx.addIssue({ code: 'custom', path: ['appointment'], message: 'Check either an existing booking or unreserved slots.' });
  if (val.appointment && (!val.target_time || !val.visit_minutes || !val.time_zone || !val.branch_id))
    ctx.addIssue({ code: 'custom', path: ['appointment'], message: 'Supply branch_id, time_zone, target_time and visit_minutes.' });
  if (val.branches && new Set(val.branches.map(b => b.branch_id)).size !== val.branches.length)
    ctx.addIssue({ code: 'custom', path: ['branches'], message: 'Use a distinct branch_id per location.' });
  if (val.dispatch && !val.time_zone)
    ctx.addIssue({ code: 'custom', path: ['time_zone'], message: 'Supply the warehouse time zone.' });
  if (val.dispatch?.nws_alerts?.some(a => val.country_code !== 'US' || Date.parse(a.effective) >= Date.parse(a.ends)))
    ctx.addIssue({ code: 'custom', path: ['dispatch', 'nws_alerts'], message: 'Use US warehouse observations with a positive interval.' });
  const hasOfficial = Boolean(val.holiday_override_status === 'confirmed_closed' || val.official_special_hours || val.official_page_html || val.official_url ||
    (val.official_hours && Object.keys(val.official_hours).length));
  if (!hasOfficial && !Object.keys(val.map_hours ?? {}).length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['official_hours'],
      message: 'Provide official hours, a dated exception, a published closure or an alternative schedule source.',
    });
  }
  if (val.visit_minutes !== undefined && !val.target_time) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['target_time'], message: 'Arrival time required for a continuous visit.' });
  }
  if (val.subdivision_code && !val.subdivision_code.startsWith(val.country_code + '-')) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['subdivision_code'], message: 'Region must match country_code.' });
  }
  if (val.official_special_hours && val.holiday_override_status !== 'none' &&
    (val.holiday_override_status === 'confirmed_open_regular' ||
    (normalizeHoursWindow(val.official_special_hours) === 'closed') !== (val.holiday_override_status === 'confirmed_closed'))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['official_special_hours'], message: 'Conflicting merchant notices.' });
  }
});

export type DayScheduleInput = z.infer<typeof DayScheduleSchema>;
export type LocalHoursHolidayInput = z.infer<typeof LocalHoursHolidayInputSchema>;

export const HolidaySourceSchema = z.enum([
  'caller_list', 'builtin_calendar', 'live_nager_api', 'live_cn_gov', 'live_uk_gov', 'live_us_opm',
]);

const visitStart = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const VisitPlanSchema = z.strictObject({
  start_local: visitStart.describe('Earliest suitable local arrival at or after the requested time.'),
  finish_local: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/).describe('Finish for that arrival. 24:00 denotes the end of this date.'),
  latest_start_local: visitStart.describe('Last start that fits the same continuous opening.'),
  wait_minutes: z.number().int().nonnegative().describe('Elapsed minutes from requested arrival to suggested start.'),
  spare_minutes: z.number().int().nonnegative().describe('Elapsed minutes from suggested finish to closing or local midnight.'),
  start_utc: z.string().datetime().optional(),
  finish_utc: z.string().datetime().optional(),
  latest_start_utc: z.string().datetime().optional(),
}).describe('Only for a fitting visit_minutes request. With time_zone, use UTC instants to distinguish repeated wall times.');

export const VisitDecisionSchema = z.strictObject({
  appointment: z.strictObject({
    action: z.enum(['CHECK_SOURCE', 'NO_FIT', 'REQUEST_SLOT', 'KEEP_BOOKING']),
    evaluated_at_utc: stamp.optional(), notice_observed_at_utc: stamp.optional(),
    cancellation: z.strictObject({
      action: z.enum(['KEEP_BOOKING', 'CANCEL_WHILE_FREE', 'REQUEST_WAIVER', 'CANCEL_WITHOUT_LOSS']),
      currency: z.string(), free_cancel_before_utc: stamp, last_choice_utc: stamp,
      loss_if_cancel_now_minor: fee, loss_after_cutoff_minor: fee, avoidable_minor: fee,
    }).optional(),
    slot_index: z.number().int().nonnegative().optional(),
    check_in_utc: stamp.optional(), latest_departure_utc: stamp.optional(),
    max_fit_minutes: z.number().int().nonnegative().optional(),
    minutes_short: z.number().int().nonnegative().optional(),
    arrive_earlier_minutes: z.number().int().nonnegative().optional(),
    rejected: z.record(z.array(z.number().int().min(0).max(47))).optional(),
  }).optional(),
  action: z.enum(['PLAN_VISIT', 'CHANGE_TIME', 'DO_NOT_VISIT', 'CALL_FIRST', 'CHECK_HOURS'])
    .describe('Schedule-based advice only. Never a live guarantee of entry.'),
  status: z.enum(['IN_WINDOW', 'OUTSIDE_WINDOW', 'TOO_SHORT', 'CLOSED', 'SCHEDULE_ONLY', 'UNKNOWN']),
  basis: z.enum(['DATED_NOTICE', 'OFFICIAL_WEEK', 'MAP_ONLY', 'NONE']),
  calendar_coverage: z.enum(['BUILTIN_PARTIAL', 'COUNTRY_NOT_COVERED', 'CALLER_LIST', 'NATIONAL_AND_SUBDIVISION',
    'NATIONAL_ONLY', 'REGION_REQUIRED', 'CN_NATIONAL_SCHEDULE', 'UK_BANK_DIVISION', 'UK_COMMON_DATES', 'US_FEDERAL_ONLY']),
  local_time: z.string().nullable(),
  time_zone: z.string().nullable(),
  windows: z.array(z.string()).nullable().describe('Effective local windows for this date. Empty means closed, null means no reliable windows.'),
  remaining_minutes: z.number().int().nonnegative().nullable().describe('Continuous time available at arrival, bounded by the end of this date.'),
  next_window: z.string().nullable().describe('Next suitable window on this local date, when known.'),
  visit_plan: VisitPlanSchema.optional(),
  reasons: z.array(z.string()),
});

export const BranchChecksSchema = z.array(z.strictObject({
  branch_id: z.string(),
  day: z.enum(WEEKDAYS),
  official: z.string().nullable(),
  map: z.string().nullable(),
  action: z.enum(['MATCH', 'VERIFY_NOTICE', 'CHECK_SOURCES', 'REVIEW_MAP']),
  windows_omitted: z.literal(true).optional()
    .describe('When true, inspect the supplied branch for the windows. Branch ID and action are always retained.'),
})).max(8);

export const DispatchCheckSchema = z.strictObject({
  cutoff_utc: z.string().nullable(),
  holiday: z.string().nullable(),
  alerts: z.array(z.string()).max(10),
  omitted_alert_indexes: z.array(z.number().int().min(0).max(9)).max(10).optional()
    .describe('Zero-based indexes in dispatch.nws_alerts for additional matches omitted to stay within 8 KiB.'),
  action: z.enum(['CHECK_CARRIER', 'SUSPENDED', 'PAST_CUTOFF', 'REVIEW_WEATHER', 'BEFORE_CUTOFF']),
});

export interface DayConflictRow {
  day: WeekdayKey;
  official: string | null;
  map: string | null;
  windows_omitted?: true;
  conflict_type: 'CLOSED_VS_OPEN' | 'TIME_WINDOW_MISMATCH' | 'MISSING_ON_MAP' | 'MISSING_ON_OFFICIAL';
}

export interface LocalHoursHolidayOutput {
  branch_checks?: z.infer<typeof BranchChecksSchema>;
  dispatch_check?: z.infer<typeof DispatchCheckSchema>;
  decision: z.infer<typeof VisitDecisionSchema>;
  meta: {
    rules_version: string;
    latency_ms: number;
    country_code: string;
    target_date: string;
    target_weekday: WeekdayKey;
    official_source: 'structured' | 'html_jsonld' | 'live_url' | 'none';
    holiday_source: z.infer<typeof HolidaySourceSchema>;
    calendar_url?: string;
    calendar_attribution?: string;
    cache_hit: boolean;
  };
  verdict:
    | 'HOURS_CONSISTENT'
    | 'HOLIDAY_VERIFICATION_REQUIRED'
    | 'SCHEDULE_CONFLICT_DETECTED'
    | 'INSUFFICIENT_EVIDENCE'
    | 'CLOSED_ON_TARGET_DATE';
  open_status_note: string;
  target_date_check: {
    is_public_holiday: boolean;
    is_makeup_workday: boolean;
    holiday_name: string | null;
    official_window: string | null;
    map_window: string | null;
    target_day_conflict: boolean;
    holiday_override_status: LocalHoursHolidayInput['holiday_override_status'];
  };
  summary: {
    days_compared: number;
    conflict_days_count: number;
    holiday_risk: boolean;
  };
  conflicts: DayConflictRow[];
  flags: string[];
}

export const LOCAL_HOURS_HOLIDAY_SEO_METADATA = {
  slug: 'local-hours-holiday-check',
  routePath: '/v1/local-hours-holiday-check',
  mcpName: 'check_local_hours_holiday',
  title: 'Local Business Hours vs. Map Conflict & Holiday Risk Checker',
  creditsPerCall: 3,
  priceUsd: Number((3 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Plan a visit or dispatch using official hours, LocalBusiness JSON-LD, supplied map hours and optional official calendars for mainland China, UK bank holidays or US federal holidays. Distinguish Chinese holiday periods and makeup workdays. Check split shifts, overnight carry, dated exceptions and local arrival duration. Returns decision.action, remaining minutes, next window, source conflicts and coverage. Supply the venue time zone for DST checks. No live entry guarantee.',
  tags: [
    'local-business',
    'store-hours',
    'opening-hours',
    'holidays',
    'public-holidays',
    'google-maps',
    'local-seo',
    'json-ld',
    'field-dispatch',
    'operations',
    'travel-agents',
  ],
  inputExample: {
    business_name: 'Harbor Hardware & Supply',
    country_code: 'US',
    target_date: '2026-12-25',
    target_time: '17:45',
    visit_minutes: 30,
    time_zone: 'America/New_York',
    official_hours: {
      mon: '08:00-18:00',
      tue: '08:00-18:00',
      wed: '08:00-18:00',
      thu: '08:00-18:00',
      fri: '08:00-18:00',
      sat: '09:00-16:00',
      sun: 'closed',
    },
    map_hours: {
      mon: '08:00-18:00',
      tue: '08:00-18:00',
      wed: '08:00-18:00',
      thu: '08:00-18:00',
      fri: '08:00-21:00',
      sat: '09:00-16:00',
      sun: '10:00-14:00',
    },
    use_live_holiday_api: false,
  },
} as const;
