import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const VenueSchema = z.object({
  name: z.string().min(1).max(160),
  place_id: z.string().max(120).optional(),
  weekly_hours_text: z.string().max(500).optional().describe('Standard weekday hours string e.g. "Friday: 9:00 AM - 6:00 PM"'),
  explicit_holiday_note: z.string().max(300).optional().describe('Any explicit holiday notice seen on venue website/maps'),
  temporarily_or_permanently_closed: z.boolean().optional(),
});

const InputBaseSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .describe('Target visit date in ISO YYYY-MM-DD format'),
  country_code: z
    .string()
    .regex(/^[A-Z]{2}$/i, 'ISO-2 country code (e.g. US, GB, JP, DE, FR)')
    .describe('ISO-2 country code supported by Nager.Date (110+ countries)'),
  region_code: z
    .string()
    .max(16)
    .optional()
    .describe('Optional ISO-3166-2 subdivision code for regional holidays (e.g. "US-CA", "DE-BY")'),
  venues: z.array(VenueSchema).min(1).max(50).describe('Venues to check against the target date holiday calendar'),
});

interface NagerHoliday {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  global: boolean;
  counties: string[] | null;
  types?: string[];
}

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const holidayVenueRealityTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'holiday-venue-reality',
  routePath: '/v1/combos/holiday-venue-reality',
  mcpName: 'holiday_venue_reality',
  title: 'Public Holiday Venue Opening Reality Check (110+ Countries)',
  titleZh: '全球 110+ 国法定节假日门店真实营业核验',
  group: 'local-travel-vertical',
  breadth: 'BROAD',
  operator: 'R1_TRUTH_VS_CLAIM',
  entityKey: 'local_place',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.005,
  latencyTarget: '300-1200ms',
  openWorldHint: true,
  description:
    'Queries the official Nager.Date public holiday calendar (110+ countries, national + regional subdivisions) and intersects it with venue weekly schedules to stop AI travel planners from sending users to closed venues on public holidays.',
  cognitiveGap:
    'Map listings display normal weekday hours ("Open 9-6") even on Christmas, Thanksgiving, Golden Week, or regional bank holidays.',
  sourcesSummary: ['Nager.Date Public Holiday API ($0)', 'Caller Venue Schedules or Optional Map Listing ($0)'],
  tags: ['holiday', 'opening-hours', 'travel', 'local', 'maps', 'venues'],
  searchKeywords: ['holiday', 'opening hours', 'christmas', 'venue', 'store', 'maps', 'travel', '节假日', '营业时间', '开门', '关门', '门店'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    date: '2026-12-25',
    country_code: 'US',
    venues: [
      { name: 'Downtown Coffee Roasters', weekly_hours_text: 'Friday: 7:00 AM - 6:00 PM' },
      { name: '24h Airport Pharmacy', weekly_hours_text: 'Open 24 hours', explicit_holiday_note: 'Closed Christmas Day' },
    ],
  },
  outputExample: {
    date: '2026-12-25',
    is_public_holiday: true,
    matched_holidays: ['Christmas Day'],
  },
  scenarios: [
    {
      taskSlug: 'check-christmas-venue-hours-reality',
      title: 'Check which venues need holiday confirmation on a US public holiday',
      searchIntentQuery: 'check if stores and restaurants are actually open on public holiday',
      summary: 'Flags venues whose normal weekday hours cannot be trusted on national or regional holidays.',
      payload: {
        date: '2026-12-25',
        country_code: 'US',
        venues: [
          { name: 'Downtown Coffee Roasters', weekly_hours_text: 'Friday: 7:00 AM - 6:00 PM' },
          { name: '24h Airport Pharmacy', weekly_hours_text: 'Open 24 hours', explicit_holiday_note: 'Closed Christmas Day' },
        ],
      },
    },
  ],
  async execute(input, ctx) {
    const cc = input.country_code.toUpperCase();
    const year = input.date.slice(0, 4);
    const regionUpper = input.region_code?.trim().toUpperCase() ?? null;

    const holRes = await ctx.fetchJson(`https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`, {
      cacheKey: `combo:nager:${year}:${cc}`,
      cacheTtlMs: 24 * 60 * 60 * 1000,
    });

    if (!holRes.ok) {
      throw new ComboUpstreamError(
        'NAGER_HOLIDAY_API_UNAVAILABLE',
        `Nager.Date failed for ${year}/${cc} (${holRes.error ?? holRes.status}). Zero charge applied.`,
      );
    }

    const allHolidays = Array.isArray(holRes.data) ? (holRes.data as NagerHoliday[]) : [];
    const matchedHolidays = allHolidays.filter((h) => {
      if (h.date !== input.date) return false;
      if (h.global || !h.counties || h.counties.length === 0) return true;
      if (!regionUpper) return true; // flag regional holiday if caller didn't specify region
      return h.counties.map((c) => c.toUpperCase()).includes(regionUpper);
    });

    const isPublicHoliday = matchedHolidays.length > 0;
    const dayOfWeek = WEEKDAY_NAMES[new Date(`${input.date}T12:00:00Z`).getUTCDay()] ?? 'unknown';

    const venueResults = input.venues.map((v) => {
      const noteLower = (v.explicit_holiday_note ?? '').toLowerCase();
      const hoursLower = (v.weekly_hours_text ?? '').toLowerCase();

      if (v.temporarily_or_permanently_closed) {
        return {
          name: v.name,
          place_id: v.place_id ?? null,
          status: 'CLOSED_SIGNAL' as const,
          reason: 'Listing is explicitly marked temporarily or permanently closed.',
        };
      }
      if (isPublicHoliday && /\b(?:closed|shut|no service|holiday closure)\b|休息|停业|闭店/i.test(noteLower)) {
        return {
          name: v.name,
          place_id: v.place_id ?? null,
          status: 'CLOSED_SIGNAL' as const,
          reason: `Explicit holiday closure signal detected on ${matchedHolidays.map((h) => h.name).join(', ')}.`,
        };
      }
      if (isPublicHoliday) {
        return {
          name: v.name,
          place_id: v.place_id ?? null,
          status: 'CONFIRM_HOLIDAY' as const,
          reason: `${input.date} is ${matchedHolidays.map((h) => h.name).join(' / ')} (${cc}); weekly ${dayOfWeek} hours do not guarantee holiday operation — call or verify official notice.`,
        };
      }
      if (hoursLower && new RegExp(`${dayOfWeek}[^\\n]*closed`, 'i').test(hoursLower)) {
        return {
          name: v.name,
          place_id: v.place_id ?? null,
          status: 'CLOSED_SIGNAL' as const,
          reason: `Standard weekly schedule marks ${dayOfWeek} as closed.`,
        };
      }
      if (hoursLower) {
        return {
          name: v.name,
          place_id: v.place_id ?? null,
          status: 'WEEKLY_ONLY' as const,
          reason: `Not a public holiday in ${cc}; standard ${dayOfWeek} schedule applies (still subject to unannounced closures).`,
        };
      }
      return {
        name: v.name,
        place_id: v.place_id ?? null,
        status: 'UNKNOWN' as const,
        reason: 'No weekly hours or explicit notice provided.',
      };
    });

    const output = {
      date: input.date,
      day_of_week: dayOfWeek,
      country_code: cc,
      region_code: regionUpper,
      is_public_holiday: isPublicHoliday,
      matched_holidays: matchedHolidays.map((h) => ({
        name: h.name,
        local_name: h.localName,
        global: h.global,
        counties: h.counties,
      })),
      summary_counts: {
        closed_signal: venueResults.filter((v) => v.status === 'CLOSED_SIGNAL').length,
        confirm_holiday: venueResults.filter((v) => v.status === 'CONFIRM_HOLIDAY').length,
        weekly_only: venueResults.filter((v) => v.status === 'WEEKLY_ONLY').length,
        unknown: venueResults.filter((v) => v.status === 'UNKNOWN').length,
      },
      venues: venueResults,
      refusal_boundary:
        'Refuses to guarantee any venue is open on a public holiday based solely on standard weekday hours. Regional holidays without region_code are surfaced conservatively as CONFIRM_HOLIDAY.',
      meta: {
        operator: 'R1_TRUTH_VS_CLAIM',
        upstream_cost_usd: 0,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: measureJsonBytes(output),
    };
  },
};
