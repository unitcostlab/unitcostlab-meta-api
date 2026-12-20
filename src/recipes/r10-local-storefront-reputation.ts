import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { LocalHoursHolidayInputBaseSchema, LocalHoursHolidayInputSchema } from '../tools/local-hours-holiday-check/schema.js';
import { asArray, asRecord, defineRecipe, pickString, RecipeMetaSchema, RecipeSourceReceiptSchema, round2 } from './types.js';

const CAP = 0.005;
const MAX_BYTES = 4096;
const LIMIT = 40;
const fields = LocalHoursHolidayInputBaseSchema.shape;
const inputSchema = z.strictObject({
  place_id: z.string().trim().max(180).regex(/^(?:[A-Za-z0-9_-]{8,180}|0x[\da-fA-F]{1,16}:0x[\da-fA-F]{1,16})$/)
    .describe('Exact Google Maps place ID for one branch, e.g. ChIJN1t_tDeuEmsRUsoyG83frY4. Do not send URLs or names.'),
  yelp_place_id: z.string().trim().regex(/^[A-Za-z0-9_-]{3,128}$/).optional()
    .describe('Encoded Yelp business ID for the same branch. Supply this or the official website, venue name and visit date for a second source.'),
  official_url: z.string().trim().max(500).url().refine(s =>
    /^https:\/\//i.test(s) && !!normalizePublicDomain(s) && !s.includes('#'), 'Use a public HTTPS branch page.').optional()
    .describe('Optional official HTTPS page with JSON-LD hours. Requires business_name and target_date.'),
  business_name: fields.business_name.optional().describe('Exact venue name on the official page. Required with official_url.'),
  branch_id: fields.branch_id.describe('Optional branchCode or JSON-LD identifier to distinguish branches on official_url.'),
  target_date: fields.target_date.optional().describe('Local visit date in YYYY-MM-DD format. Required with official_url.'),
  country_code: fields.country_code.describe('Two-letter ISO venue country for the holiday check. Defaults to US.'),
  subdivision_code: fields.subdivision_code.describe('Optional matching ISO region such as GB-ENG for a regional holiday calendar.'),
}).superRefine((v, ctx) => {
  if (v.official_url && (!v.business_name || !v.target_date))
    ctx.addIssue({ code: 'custom', path: ['official_url'], message: 'Provide business_name and target_date for official hours.' });
  if (!v.official_url && (v.business_name || v.branch_id || v.target_date || v.subdivision_code))
    ctx.addIssue({ code: 'custom', path: ['official_url'], message: 'Provide official_url for a branch hours check.' });
  if (v.subdivision_code && !v.subdivision_code.startsWith(v.country_code + '-'))
    ctx.addIssue({ code: 'custom', path: ['subdivision_code'], message: 'Region must match country_code.' });
});

const windowSchema = z.object({
  first_day: z.string(), last_day: z.string(), count: z.number().int(),
  mean_stars: z.number(), low_star_pct: z.number(), replies_known: z.number().int(), reply_rate_pct: z.number().nullable(),
});
const reputation = z.object({
  place_id: z.string(), reviews: z.number().int(), excluded: z.number().int(), undated: z.number().int(),
  mean_stars: z.number(), low_stars: z.number().int(),
  replies_known: z.number().int(), replies: z.number().int(), reply_rate_pct: z.number().nullable(),
  unanswered_low_stars: z.number().int(),
  complaints: z.object({ service: z.number().int(), wait: z.number().int(), hours: z.number().int(), billing: z.number().int() }),
  recent: windowSchema.nullable(), earlier: windowSchema.nullable(),
  low_star_change_pp: z.number().nullable(),
});
const outputSchema = z.object({
  verdict: z.enum(['REVIEW_SPIKE', 'VERIFY_HOURS', 'MONITOR', 'INSUFFICIENT_DATED_REVIEWS']),
  summary: z.string(), google_maps: reputation, yelp: reputation.nullable(),
  hours: z.object({
    target_date: z.string(), official_window: z.string().nullable(), verdict: z.string(),
    holiday: z.string().nullable(), holiday_risk: z.boolean(), calendar_coverage: z.string(),
    action: z.string(), reasons: z.array(z.string()), calendar_attribution: z.string().optional(),
  }).nullable(),
  data_freshness: z.object({ google_fetched_at: z.string(), yelp_fetched_at: z.string().nullable(),
    calendar_cached: z.boolean().nullable() }),
  limitations: z.array(z.string()).max(10), sources: z.array(RecipeSourceReceiptSchema).max(4), meta: RecipeMetaSchema,
});

type Obj = Record<string, unknown>;
type Review = { rating: number; text: string; day: string | null; replied: boolean | null };
const isoTime = z.string().datetime({ offset: true });

function reviewDay(value: unknown, latest: string): string | null {
  if (typeof value !== 'string' || value.length > 50) return null;
  let day = value.trim();
  const parts = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(day);
  if (parts) {
    const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(parts[1]!) + 1;
    day = [parts[3], String(month).padStart(2, '0'), parts[2]!.padStart(2, '0')].join('-');
  }
  if (isoTime.safeParse(day).success) {
    if (!Number.isFinite(Date.parse(day)) || Date.parse(day) > Date.parse(latest)) return null;
    day = new Date(day).toISOString().slice(0, 10);
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && isValidIsoDate(day) && day <= latest.slice(0, 10) ? day : null;
}

function reply(row: Obj): boolean | null {
  const raw = Object.hasOwn(row, 'owner_reply') ? row.owner_reply : row.owner_response;
  if (raw === null || raw === false || raw === '') return false;
  if (typeof raw === 'string') return !!raw.trim();
  if (raw === true || pickString(asRecord(raw), ['text', 'comment', 'snippet'])) return true;
  return null;
}

function replyStats(rows: Review[]) {
  const known = rows.filter(r => r.replied !== null).length;
  const replied = rows.filter(r => r.replied).length;
  return { replies_known: known, reply_rate_pct: known ? round2(100 * replied / known) : null };
}

function windowStats(rows: Review[]) {
  return { first_day: rows.at(-1)!.day!, last_day: rows[0]!.day!, count: rows.length,
    ...replyStats(rows),
    mean_stars: round2(rows.reduce((sum, r) => sum + r.rating, 0) / rows.length),
    low_star_pct: round2(100 * rows.filter(r => r.rating <= 2).length / rows.length) };
}

function normalizePhoneDigits(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 7) return null;
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function normalizeAddressTokens(raw: string | null) {
  if (!raw) return null;
  const normalized = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(st|str)\b/g, 'street')
    .replace(/\bave\b/g, 'avenue')
    .replace(/\brd\b/g, 'road')
    .replace(/\bblvd\b/g, 'boulevard')
    .replace(/\bdr\b/g, 'drive')
    .replace(/\bln\b/g, 'lane')
    .replace(/\bste\b/g, 'suite')
    .replace(/\s+/g, ' ')
    .trim();
  const words = normalized.split(' ').filter(w => w.length >= 2);
  if (!words.length) return null;
  const numMatch = /^\d{1,6}\b/.exec(normalized);
  const street = /^\d{1,6} (.+? (?:street|avenue|road|boulevard|drive|lane))\b/.exec(normalized)?.[1];
  const city = /^[^,]+,\s*([^,\d]+),\s*[a-z]{2}\b/i.exec(raw)?.[1]?.trim().toLowerCase();
  const postal = /\b[a-z]{2}\s+(\d{5})\b/i.exec(normalized)?.[1];
  const unit = /\b(?:suite|unit)\s+([a-z0-9]+)\b/i.exec(normalized)?.[1];
  return { streetNumber: numMatch?.[0] ?? null, street, city, postal, unit, tokens: new Set(words) };
}

function extractBranchContact(raw: unknown) {
  const root = asRecord(raw);
  const body = asRecord(root?.data) ?? root;
  const containers = [
    asRecord(body?.place_info),
    asRecord(root?.place_info),
    asRecord(body?.business),
    asRecord(root?.business),
    asRecord(body?.location),
    asRecord(root?.location),
    body,
    root,
  ];
  let addressStr: string | null = null;
  let phoneStr: string | null = null;
  let branch: string | null = null;
  let city: string | null = null;
  let postal: string | null = null;
  for (const rec of containers) {
    if (!rec) continue;
    const branchCode = rec.branch_code ?? rec.branchCode ?? rec.store_number ?? rec.branch_number ?? rec.branch_id;
    if (typeof branchCode === 'string' || typeof branchCode === 'number') branch ??= String(branchCode).trim().toLowerCase();
    city ??= pickString(rec, ['city', 'locality', 'addressLocality'])?.toLowerCase() ?? null;
    postal ??= pickString(rec, ['zip_code', 'postal_code', 'postalCode'])?.toLowerCase().split('-')[0] ?? null;
    if (!addressStr) {
      const disp = asArray(rec.display_address).filter((v): v is string => typeof v === 'string');
      if (disp.length > 0) addressStr = disp.join(', ');
      else {
        addressStr = pickString(rec, [
          'formatted_address', 'full_address', 'address', 'street_address', 'address1', 'vicinity',
        ]);
      }
    }
    if (!phoneStr) {
      phoneStr = pickString(rec, [
        'formatted_phone_number', 'international_phone_number', 'display_phone', 'phone', 'telephone',
      ]);
    }
  }
  const address = normalizeAddressTokens(addressStr);
  return { address, phone: normalizePhoneDigits(phoneStr), branch, city: city ?? address?.city, postal: postal ?? address?.postal };
}

function branchIdentityConflicts(
  a: ReturnType<typeof extractBranchContact>,
  b: ReturnType<typeof extractBranchContact>,
): boolean {
  for (const key of ['branch', 'city', 'postal'] as const)
    if (a[key] && b[key] && a[key] !== b[key]) return true;
  if (!a.address || !b.address) return false;
  for (const key of ['streetNumber', 'street', 'unit'] as const)
    if (a.address[key] && b.address[key] && a.address[key] !== b.address[key]) return true;
  if (!a.phone || !b.phone || a.phone === b.phone) return false;
  let overlap = 0;
  for (const tok of a.address.tokens) {
    if (b.address.tokens.has(tok)) overlap += 1;
  }
  const denom = Math.min(a.address.tokens.size, b.address.tokens.size);
  return denom > 0 && overlap / denom < 0.35;
}

function analyze(raw: unknown, id: string, fetchedAt: string, google: boolean) {
  const root = asRecord(raw);
  const body = asRecord(root?.data) ?? root;
  const envelope = [root, body, asRecord(root?.place_info), asRecord(body?.place_info),
    asRecord(root?.search_parameters), asRecord(body?.search_parameters)];
  let anchored = false;
  for (const record of envelope) {
    if (!record) continue;
    if (record.error || record.success === false) return null;
    for (const value of [record.place_id, google ? record.place : record.business_id]) {
      if (value === undefined) continue;
      if (value !== id) return null;
      anchored = true;
    }
    if ((google && record.sort !== undefined && record.sort !== 'newest') ||
      (!google && record.sortby !== undefined && record.sortby !== 'date_desc')) return null;
  }
  // Crawl4AI keeps review rows beside data, which holds recipe metadata.
  const list = asArray(body?.reviews ?? body?.results ?? body?.rows ?? root?.rows ?? root?.data ?? raw);
  const seen = new Map<string, Review | null>();
  for (const item of list.slice(0, LIMIT)) {
    const r = asRecord(item);
    if (!r || (r.place_id !== undefined && r.place_id !== id) ||
      (!google && r.business_id !== undefined && r.business_id !== id) ||
      (google && !anchored && r.place_id !== id)) continue;
    if ((typeof r.rating !== 'number' && typeof r.rating !== 'string') || !/^[1-5]$/.test(String(r.rating))) continue;
    const text = (pickString(r, ['text', 'snippet', 'comment']) ?? '').slice(0, 2048).toLowerCase().replace(/\s+/g, ' ');
    const day = reviewDay(r.iso_date ?? r.date ?? r.review_date, fetchedAt);
    const key = pickString(r, ['review_id', 'id']) ?? (text && JSON.stringify([day, text]));
    if (!key) continue;
    const rating = Number(r.rating), replied = reply(r);
    const prior = seen.get(key);
    if (prior === undefined) seen.set(key, { rating, text, day, replied });
    else if (prior && (prior.rating !== rating || prior.text !== text || prior.day !== day || prior.replied !== replied))
      seen.set(key, null);
  }
  const rows = [...seen.values()].filter((row): row is Review => row !== null);
  if (!rows.length) return null;
  const low = rows.filter(r => r.rating <= 2);
  const mentions = (regex: RegExp) => low.filter(r => regex.test(r.text)).length;
  const dated = rows.filter(r => r.day).sort((a, b) => b.day!.localeCompare(a.day!));
  // Use two equal latest cohorts without assigning a single calendar day to both.
  let n = Math.min(10, Math.floor(dated.length / 2));
  while (n >= 3 && (dated[n - 1]!.day === dated[n]!.day || dated[2 * n - 1]!.day === dated[2 * n]?.day)) n--;
    const recent = n >= 3 ? windowStats(dated.slice(0, n)) : null;
  const earlier = n >= 3 ? windowStats(dated.slice(n, 2 * n)) : null;
  const recentLowCount = n >= 3 ? dated.slice(0, n).filter(r => r.rating <= 2).length : 0;
  return {
    report: {
      place_id: id, reviews: rows.length, excluded: list.length - rows.length, undated: rows.length - dated.length,
      mean_stars: round2(rows.reduce((sum, row) => sum + row.rating, 0) / rows.length), low_stars: low.length,
      ...replyStats(rows), replies: rows.filter(r => r.replied).length,
      unanswered_low_stars: low.filter(r => r.replied === false).length,
      complaints: { service: mentions(/\b(?:service|staff|rude|employee)\b|服务|态度/),
        wait: mentions(/\b(?:wait(?:ed|ing)?|queue|slow|delay)\b|排队|等候/),
        hours: mentions(/\b(?:closed|hours|opening|closing)\b|关门|营业时间/),
        billing: mentions(/\b(?:refund|charge[ds]?|bill|overcharged|price)\b|退款|收费/) },
      recent, earlier, low_star_change_pp: recent && earlier ? round2(recent.low_star_pct - earlier.low_star_pct) : null,
    },
    recentLowCount,
  };
}

export const r10 = defineRecipe({
  id: 'R10', slug: 'local-storefront-reputation', mcpName: 'local_storefront_reputation',
  shortLabel: 'R10 Local Storefront Reputation', title: 'Local Storefront Reputation, Hours & Review Inflection',
  domain: 'Local business operations', audience: 'Branch managers, local search teams and visit planners',
  matrixGroup: 'ecommerce-intel', creditsPerCall: 15, upstreamCostCapUsd: CAP, maxPayloadBytes: MAX_BYTES,
  latencyTarget: '10–18s live',
  tags: ['google-maps', 'yelp', 'reviews', 'reputation', 'business-hours', 'holidays', 'monid-recipe'],
  requiredIngredients: ['google_maps_reviews'], optionalIngredients: ['yelp_reviews'],
  freeSources: ['Official branch website JSON-LD', 'Public holiday calendars via local-hours-holiday-check'],
  description: 'Check a branch for a spike in negative Google Maps reviews and unanswered complaints. Requires matching Yelp feedback or an official website and visit date for a live holiday-hours check.',
  inputExample: { place_id: 'ChIJaXQRs6lZwokRY6EFpJnhNNE', business_name: 'Empire State Building',
    official_url: 'https://www.esbnyc.com/visit', target_date: '2027-01-01', country_code: 'US' }, inputSchema, outputSchema,
  discoverability: {
    slug: 'local-storefront-reputation', mcpName: 'local_storefront_reputation',
    useWhen: 'Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures.',
    minimumInput: 'Supply Google Maps place_id and either yelp_place_id or official_url, business_name and target_date for the same branch.',
    valueAndOutput: 'Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks.',
    scopeBoundary: 'Samples only. No guaranteed opening times or review posting.',
    studioRouting: 'For app release reviews use app_release_review_triage.',
    llmsRoutingTask: 'Google Maps and Yelp branch review spikes, owner replies and holiday opening hours',
    registryTitle: 'Google Maps & Yelp Local Storefront Reputation and Hours | UnitCostLab',
    registryDescription: 'Check low-star review spikes, owner replies and optional holiday hours ($0.15/call).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) throw new RecipeUpstreamError('Live Monid storefront ingredients are unavailable.');
    const started = performance.now();
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: CAP });
    const { place_id, yelp_place_id, ...venue } = input;
    const check = venue.official_url ? LocalHoursHolidayInputSchema.parse({ ...venue, use_live_holiday_api: true }) : null;
    const [maps, yelpResult, visit] = await Promise.all([
      scope.callMonid('google_maps_reviews', { place: place_id, sort: 'newest', limit: LIMIT }, { required: true }),
      yelp_place_id && scope.callMonid('yelp_reviews', { place_id: yelp_place_id, sortby: 'date_desc', num: LIMIT }),
      check ? runtime.localHoursHolidayService.check(check).then(r => r.output, () => null) : null,
    ]);
    const mapsMeta = asRecord(asRecord(asRecord(maps?.value)?.data)?.meta);
    if (mapsMeta?.blocked === true) throw new RecipeUpstreamError('Live Google Maps review retrieval was blocked.');
    const googleAnalyzed = maps && analyze(maps.value, place_id, maps.fetchedAt, true);
    if (!maps || !googleAnalyzed) throw new RecipeUpstreamError('No usable live reviews matched the requested Google Maps place ID.');
    const google = googleAnalyzed.report;
    const googleContact = extractBranchContact(maps.value);
    const yelpContact = yelpResult ? extractBranchContact(yelpResult.value) : null;
    const yelpLocationMismatch = Boolean(yelpContact && branchIdentityConflicts(googleContact, yelpContact));
    const yelpAnalyzed = !yelpLocationMismatch && yelpResult && yelp_place_id
      ? analyze(yelpResult.value, yelp_place_id, yelpResult.fetchedAt, false)
      : null;
    const yelp = yelpAnalyzed?.report ?? null;
    const limitations = [
      'Up to 40 recent reviews per source. Complaint counts use keywords in 1–2 star reviews. Missing reply fields are unknown.',
      'Spike = at least 20 percentage points more low ratings and >=2 recent 1–2 star reviews across two date-ordered groups of 3–10 reviews.',
    ];
    if (mapsMeta?.partial === true) limitations.push('The provider returned a partial Google Maps review sample.');
    if (yelpLocationMismatch) {
      limitations.push('Excluded Yelp branch: address or branch identifiers conflict with Google Maps. A shared phone number cannot resolve the mismatch.');
    } else if (!yelp) {
      limitations.push(yelp_place_id ? 'Yelp unavailable or mismatched. Google Maps only.' : 'No Yelp ID supplied.');
    } else {
      limitations.push('Yelp pairing is caller-supplied. Its reviews stay separate from Google Maps.');
    }
    const isolatedSingleNegative = [googleAnalyzed, yelpAnalyzed].some(
      s => s && (s.report.low_stars === 1 || (s.recentLowCount === 1 && (s.report.low_star_change_pp ?? 0) >= 20)),
    );
    if (isolatedSingleNegative) {
      limitations.push('Single isolated 1–2 star review noted separately; >=2 recent low-star reviews are required to confirm a spike trend.');
    }
    if (!google.recent) limitations.push('Google Maps dates insufficient for two distinct review groups.');
    if (yelp && !yelp.recent) limitations.push('Yelp dates insufficient for two distinct review groups.');
    if (!visit) limitations.push(check ? 'Official hours or calendar unavailable. Verify directly with the branch.'
      : 'Hours not checked. Supply official_url, business_name and target_date.');
    if (check) {
      scope.recordSource({ source: 'Branch JSON-LD', kind: 'public_web', cost_usd: 0,
        status: visit?.target_date_check.official_window ? 'OK' : 'UNAVAILABLE',
        ...(visit && { fetched_at: new Date().toISOString() }) });
      scope.recordSource({ source: visit?.meta.holiday_source ?? 'Holiday calendar',
        kind: visit && !visit.meta.holiday_source.startsWith('live_') ? 'local_rules' : 'official_live', cost_usd: 0,
        status: !visit ? 'UNAVAILABLE' : visit.meta.cache_hit ? 'CACHED' : 'OK',
        ...(visit && !visit.meta.cache_hit && { fetched_at: new Date().toISOString() }) });
    }
    const hours = visit ? { target_date: visit.meta.target_date, official_window: visit.target_date_check.official_window,
      verdict: visit.verdict, holiday: visit.target_date_check.holiday_name, holiday_risk: visit.summary.holiday_risk,
      calendar_coverage: visit.decision.calendar_coverage, calendar_attribution: visit.meta.calendar_attribution,
      action: visit.decision.action, reasons: visit.decision.reasons } : null;
    const spike = [googleAnalyzed, yelpAnalyzed].some(
      s => s != null && s.recentLowCount >= 2 && s.report.low_star_change_pp != null && s.report.low_star_change_pp >= 20,
    );
    const verdict = spike ? 'REVIEW_SPIKE' : check && hours?.verdict !== 'HOURS_CONSISTENT' ? 'VERIFY_HOURS'
      : google.recent || yelp?.recent ? 'MONITOR' : 'INSUFFICIENT_DATED_REVIEWS';
    const sources = scope.receipts.map(r => {
      if (r.note) return { ...r, note: 'Ingredient unavailable.' };
      if (yelpLocationMismatch && r.source === 'litescrape:/yelp/reviews')
        return { ...r, status: 'UNAVAILABLE' as const, note: 'Yelp branch conflicts with Google Maps location.' };
      if (yelpResult && !yelp && r.source === 'litescrape:/yelp/reviews')
        return { ...r, status: 'UNAVAILABLE' as const, note: 'No usable reviews matched the requested Yelp ID.' };
      return r;
    });
    const output = outputSchema.parse({
      verdict, summary: google.low_stars + ' of ' + google.reviews + ' Google reviews gave 1–2 stars. ' +
        google.unanswered_low_stars + ' have an explicit missing reply. ' +
        (spike
          ? 'Investigate the increase in low ratings.'
          : isolatedSingleNegative
            ? 'Single negative review isolated separately from trend alerts.'
            : 'Check the dated samples before drawing conclusions.'),
      google_maps: google, yelp, hours, limitations: limitations.slice(0, 10), sources,
      data_freshness: { google_fetched_at: maps.fetchedAt, yelp_fetched_at: yelp && yelpResult ? yelpResult.fetchedAt : null,
        calendar_cached: visit?.meta.cache_hit ?? null },
      meta: { recipe_id: 'R10', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP, cache_hits: scope.cacheHits + Number(!!visit?.meta.cache_hit),
        sources_succeeded: sources.filter(r => r.status === 'OK' || r.status === 'CACHED').length, sources_total: sources.length },
    });
    const responseBytes = Buffer.byteLength(JSON.stringify(output));
    if (responseBytes > MAX_BYTES) throw new RecipeUpstreamError('Storefront evidence report exceeded its size limit.');
    return { output, responseBytes, upstreamCostUsd: scope.upstreamCostUsd };
  },
});
