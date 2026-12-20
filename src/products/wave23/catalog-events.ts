import { z } from 'zod';
import { freshness, operations, planEvent, planSchema, pointRequestMatches, spans, timestamp, type Exposure } from './weather-operations.js';
import { boundedArray } from '../../core/bounded-array.js';
import { readBoundedText } from '../../core/safe-http.js';
import { defineProduct, UnavailableError } from '../define.js';
import { fitsResponse, key, rowIndices, sourceFields } from './shared.js';

const point = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).describe('[longitude, latitude]');
type Point = z.infer<typeof point>;
const ring = boundedArray(point, 1000, 4).refine(points => {
  const first = points[0], last = points.at(-1);
  return first && last && first[0] === last[0] && first[1] === last[1]
    && Math.abs(points.slice(1).reduce((area, [x, y], i) => {
      const [a, b] = points[i]!;
      return area + (a - first[0]) * (y - first[1]) - (b - first[1]) * (x - first[0]);
    }, 0)) > 1e-12
    && points.every(([x], i) => i === 0 || Math.abs(x - points[i-1]![0]) <= 180);
}, 'Supply closed, nonzero-area rings with no dateline crossing');
const polygon = boundedArray(ring, 10, 1);
const severity = z.enum(['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown']);
const geography = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: polygon }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: boundedArray(polygon, 25, 1) }),
]).nullable();
const Alert = z.object({
  id: key, event: key, severity, onset: timestamp, expires: timestamp, ends: timestamp.nullable().optional(),
  ugc: z.array(key).max(250).default([]),
  geometry: z.preprocess((value, ctx) => {
    if (value !== undefined) return value;
    // Preserve the exact missing row in the array/GeoJSON union. Explicit null is allowed.
    ctx.addIssue({ code: 'custom', message: 'Supply geometry or explicit null for unknown coverage.' });
    return null;
  }, geography),
}).strict().refine(r => Date.parse(r.onset) < Date.parse(r.expires), 'Invalid alert period');
const reference = sourceFields({ identifier: key, sent: timestamp.optional(), sender: key.optional() });
type Notice = z.output<typeof Alert> & { effective?: string; sent?: string; sender?: string;
  messageType?: 'Alert' | 'Update' | 'Cancel'; references?: z.output<typeof reference>[] };

// Only the unfiltered point operation can supply coverage without a polygon.
const activeCollection = sourceFields({
  type: z.literal('FeatureCollection'), updated: timestamp.optional(), truncated: z.literal(false).optional(),
  next: z.null().optional(), total: z.number().int().nonnegative().optional(),
  pagination: sourceFields({ next: z.null().optional() }).optional(),
  features: boundedArray(sourceFields({
    type: z.literal('Feature'), geometry: z.union([
      sourceFields({ type: z.literal('Polygon'), coordinates: polygon }),
      sourceFields({ type: z.literal('MultiPolygon'), coordinates: boundedArray(polygon, 25, 1) }),
    ]).nullish(),
    properties: sourceFields({
      id: key, event: key, severity, effective: timestamp, onset: timestamp.nullable(), expires: timestamp,
      status: z.literal('Actual'), messageType: z.enum(['Alert', 'Update', 'Cancel']), ends: timestamp.nullable().optional(),
      sender: key.optional(), sent: timestamp.optional(), references: boundedArray(reference, 100).optional(),
    }).refine(a => a.messageType === 'Cancel' || Date.parse(a.onset ?? a.effective) < Date.parse(a.expires), 'Invalid active period'),
  }), 100),
}).refine(d => d.total === undefined || d.total === d.features.length, 'Incomplete point response');
const rawPoint = z.object({ request_url: z.string().max(512), response: activeCollection }).strict()
  .describe('NWS active point request URL (status=actual and point=lat,lon) and complete raw GeoJSON response. No additional filters.');
function fromCollection(data: z.output<typeof activeCollection>): Notice[] {
  return data.features.map(({ properties: a, geometry }) => ({
    id: a.id, event: a.event, severity: a.severity, onset: a.onset ?? a.effective, expires: a.expires, ends: a.ends,
    effective: a.effective, sent: a.sent, sender: a.sender, messageType: a.messageType,
    references: a.references, geometry: geometry ?? null, ugc: [],
  }));
}

async function liveAlerts([lon, lat]: Point) {
  try {
    const response = await fetch('https://api.weather.gov/alerts/active?status=actual&point=' + lat + ',' + lon, {
      signal: AbortSignal.timeout(1600), redirect: 'error',
      headers: { Accept: 'application/geo+json', 'User-Agent': 'UnitCostLab (https://api.unitcostlab.com)' },
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error('NWS response failed');
    }
    const { text, truncated } = await readBoundedText(response, 512 * 1024);
    if (truncated) throw new Error('Incomplete NWS response');
    const data = activeCollection.parse(JSON.parse(text));
    const age = response.headers.get('age'), date = response.headers.get('date');
    const ageMs = age === null ? 0 : Number(age) * 1000;
    const generated = date === null ? Date.now() : Date.parse(date);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs >= freshness || !Number.isFinite(generated) ||
        generated > Date.now() + 1000 || Date.now() - generated >= freshness) throw new Error('Stale NWS response');
    return { alerts: fromCollection(data), updated: data.updated, received: Math.min(generated, Date.now() - ageMs) };
  } catch {
    throw new UnavailableError('No complete active NWS point response. Check official updates before making a decision.');
  }
}

function zoneMatch(venue: string[], alert: string[]) {
  const code = (v: string) => v.toUpperCase();
  const valid = (v: string) => /^[A-Z]{2}[CZ]\d{3}$/i.test(v);
  const zones = new Set(venue.filter(valid).map(code));
  if (alert.some(v => zones.has(code(v)))) return 'MATCH';
  // A county (C) and a forecast zone (Z) can cover the same coordinates.
  // Only rule out a match when the venue covers every supplied code type.
  const kinds = new Set([...zones].map(v => v[2]));
  return alert.length && alert.every(v => valid(v) && kinds.has(code(v)[2]))
    ? 'OTHER_ZONE' : 'UNKNOWN';
}

// Ray casting in the local lon/lat plane. Keep boundary points in the review set.
function classify([x, y]: Point, points: Point[]) {
  let inside = false;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1]!, [c, d] = points[i]!;
    const cross = (c - a) * (y - b) - (x - a) * (d - b);
    if (Math.abs(cross) < 1e-10 && x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, d) && y <= Math.max(b, d)) return 'edge';
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}
function intersects(venue: Point, rings: Point[][]) {
  const shell = classify(venue, rings[0]!);
  return shell === 'edge' || (shell === 'inside' && !rings.slice(1).some(h => classify(venue, h) === 'inside'));
}
const weather = {
  venue: [-97.75, 30.25], time_zone: 'America/Chicago', country: 'US', starts: '2026-06-01T18:00:00-05:00',
  ends: '2026-06-01T20:00:00-05:00', observed_at: '2026-06-01T17:40:00-05:00',
  nws_alerts: [{ id: 'demo', event: 'Severe Thunderstorm Warning', severity: 'Severe',
    onset: '2026-06-01T23:30:00Z', expires: '2026-06-02T00:30:00Z',
    geometry: { type: 'Polygon', coordinates: [[[-98, 30], [-97, 30], [-97, 31], [-98, 31], [-98, 30]]] } }],
};
export const outdoor = defineProduct({
  index: 38, slug: 'outdoor-event-weather-guard', title: 'Venue weather alert overlap',
  shortLabel: '#38 Event Weather', domain: 'Outdoor event planning', audience: 'US event operators and venue coordinators',
  matrixGroup: 'compliance-legal', creditsPerCall: 4, tags: ['weather', 'nws', 'events'],
  description: 'Check current US NWS notices against admission, clearance, event and departure times. Find a delay within venue hours for review only. No safety clearance.',
  openWorldHint: true,
  maxPayloadBytes: 512 * 1024,
  inputSchema: z.object({
    venue: point, country: z.string().regex(/^[A-Z]{2}$/), ugc: z.array(key).max(15).default([]),
    starts: timestamp, ends: timestamp, observed_at: timestamp.optional(),
    time_zone: key.refine(tz => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }, 'Invalid time zone'),
    operations: operations.optional(),
    nws_alerts: z.union([boundedArray(Alert, 100), rawPoint]).nullable().optional(),
    live_nws: z.boolean().default(false).describe('Send the public US venue point to NWS once. Omit observed_at and nws_alerts. Only current alerts, not a forecast.'),
  }).strict().refine(s => Date.parse(s.starts) < Date.parse(s.ends), 'Invalid event period')
    .refine(s => s.live_nws ? s.country === 'US' && s.observed_at === undefined && s.nws_alerts === undefined
      && Date.parse(s.ends) > Date.now() : !!s.observed_at && s.nws_alerts !== undefined,
    'Supply observed_at and nws_alerts, or use live_nws for a US event that has not ended')
    .transform(({ nws_alerts, ...s }) => {
      const collection = nws_alerts && !Array.isArray(nws_alerts) ? nws_alerts : undefined;
      const rows: Notice[] | null | undefined = !nws_alerts || Array.isArray(nws_alerts) ? nws_alerts : fromCollection(nws_alerts.response);
      return { ...s, nws_alerts: rows, ...(collection ? { point_response:
        { url: collection.request_url, updated: collection.response.updated } } : {}) };
    }),
  outputSchema: z.object({
    plan: planSchema, observed_at: z.string(), local_start: z.string(), local_end: z.string(), verdict: z.string(),
    source: z.enum(['SNAPSHOT', 'NWS_POINT']), hit_count: z.number(), unresolved_count: z.number(),
    priority: z.object({ id: key, severity, from: timestamp, until: timestamp }).nullable()
      .describe('Highest severity first, then earliest overlap in UTC. End excluded. This is the alert window, not a safe reopening time.'),
    hits: z.array(z.object({ id: key, event: key, severity: key, match: z.string() })).optional(), unresolved: z.array(key).optional(), boundary: z.string(),
    compact: z.object({ polygon: rowIndices, zone: rowIndices, unresolved: rowIndices, decode: z.string() }).optional(),
  }),
  inputExample: weather,
  scenarios: [{ id: 'B025', title: 'Review severe weather near a venue', summary: 'Check actual location and event period across UTC midnight.', payload: weather }],
  async run(input) {
    const live = input.live_nws ? await liveAlerts(input.venue) : undefined;
    const alerts = live?.alerts ?? input.nws_alerts;
    const observed_at = live ? new Date(live.received).toISOString() : input.observed_at!;
    const observed = Date.parse(observed_at), now = Date.now();
    const start = Date.parse(input.starts), end = Date.parse(input.ends);
    const formatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'long', timeZone: input.time_zone });
    const hits: { id: string; severity: string; event: string; match: string }[] = [], unresolved: string[] = [];
    const compact = { polygon: [] as number[], zone: [] as number[], unresolved: [] as number[],
      decode: 'Zero-based input indices. For a point response zone indexes the GeoJSON features. Use original event, severity and ID.' };
    const pointQuery = !!live || !!input.point_response;
    const updated = live?.updated ?? input.point_response?.updated;
    const wrongPoint = !!input.point_response && !pointRequestMatches(input.point_response.url, input.venue);
    const stale = observed > now || now - observed >= freshness;
    const { first, last, horizon, lead, hold } = spans(start, end, input.operations);
    let issue = input.country !== 'US' ? 'OUTSIDE_COVERAGE' : !alerts ? 'GET_CURRENT_NWS' :
      wrongPoint ? 'POINT_OR_FILTER_MISMATCH' : input.point_response && !updated ? 'GET_COLLECTION_TIME' :
      updated && (Date.parse(updated) > observed + (live ? 1000 : 0) ||
      now - Date.parse(updated) >= freshness) ? 'STALE_OR_FUTURE_COLLECTION' : '';
    let refresh = updated ? Date.parse(updated) + freshness : Infinity;
    const exposures: Exposure[] = [];
    const ids = new Set(alerts?.map(a => a.id)), seen = new Set<string>(), replaced = new Set<string>();
    let cancelled = false;
    let priority: { id: string; severity: z.output<typeof severity>; from: string; until: string } | null = null;
    if (input.country === 'US' && !wrongPoint) for (const [i, a] of (alerts ?? []).entries()) {
      const onset = Date.parse(a.onset), expires = Date.parse(a.expires);
      const untilHazard = a.ends ? Math.max(expires, Date.parse(a.ends)) : expires;
      const urgent = a.severity === 'Extreme' || a.severity === 'Severe';
      if (seen.has(a.id)) issue ||= 'DUPLICATE_ALERT:' + i;
      if (a.messageType === 'Cancel') {
        // A cancellation is not an all-clear. A new full active point response is required.
        cancelled = true;
        issue ||= 'REFETCH_AFTER_CANCEL:' + i;
        continue;
      }
      if (a.references?.some(r => ids.has(r.identifier))) issue ||= 'SUPERSEDED_ALERT:' + i;
      if (a.messageType === 'Update') {
        if (!a.references?.length || !a.sender || !a.sent) issue ||= 'VERIFY_UPDATE_CHAIN:' + i;
        for (const ref of a.references ?? []) {
          if (!ref.sent || !ref.sender || ref.sender !== a.sender || Date.parse(ref.sent) >= Date.parse(a.sent ?? '') ||
              replaced.has(ref.identifier)) issue ||= 'VERIFY_UPDATE_CHAIN:' + i;
          replaced.add(ref.identifier);
        }
      } else if (a.references?.length) issue ||= 'VERIFY_ALERT_REFERENCES:' + i;
      if (expires <= now && pointQuery || expires <= observed ||
          a.sent && Date.parse(a.sent) > (updated ? Date.parse(updated) : observed) || a.effective && Date.parse(a.effective) > observed ||
          a.ends && Date.parse(a.ends) <= onset) issue ||= 'ALERT_TIME_CONFLICT:' + i;
      refresh = Math.min(refresh, expires, a.ends ? Date.parse(a.ends) : Infinity);
      const duplicate = seen.has(a.id);
      seen.add(a.id);
      if (onset - lead >= Math.max(horizon, last) || untilHazard + hold <= first) continue;
      const zone = zoneMatch(input.ugc, a.ugc);
      if (a.geometry) {
        const polygons = a.geometry.type === 'MultiPolygon' ? a.geometry.coordinates : [a.geometry.coordinates];
        if (!polygons.some(rings => intersects(input.venue, rings))) {
          if (!pointQuery && zone !== 'MATCH') continue;
          issue ||= 'GEOGRAPHY_CONFLICT:' + i;
          unresolved.push(a.id); compact.unresolved.push(i); continue;
        }
      } else if (!pointQuery) {
        if (zone === 'UNKNOWN') { unresolved.push(a.id); compact.unresolved.push(i); continue; }
        if (zone === 'OTHER_ZONE') continue;
      }
      if (a.severity === 'Unknown') issue ||= 'UNKNOWN_SEVERITY:' + i;
      exposures.push({ row: i, onset, until: untilHazard, urgent });
      const from = Math.max(start, onset), until = Math.min(end, expires);
      if (from >= until || duplicate) continue;
      if (!priority || severity.options.indexOf(a.severity) < severity.options.indexOf(priority.severity) ||
          (a.severity === priority.severity && (from < Date.parse(priority.from) ||
          (from === Date.parse(priority.from) && a.id < priority.id)))) {
        priority = { id: a.id, severity: a.severity, from: new Date(from).toISOString(), until: new Date(until).toISOString() };
      }
      (a.geometry && !pointQuery ? compact.polygon : compact.zone).push(i);
      hits.push({ id: a.id, severity: a.severity, event: a.event, match: pointQuery ? 'NWS_POINT' : a.geometry ? 'POLYGON' : 'ZONE' });
    }
    if (unresolved.length) issue ||= 'RESOLVE_GEOGRAPHY:' + compact.unresolved[0];
    if (pointQuery && stale || !pointQuery && !alerts?.length) issue ||= 'REFRESH_POINT_COVERAGE';
    const problem = issue || (stale ? 'REFRESH_SNAPSHOT' : !pointQuery ? 'GET_COMPLETE_POINT_RESPONSE' :
      refresh <= now ? 'REFRESH_EXPIRED_NOTICE' : '');
    const { plan, urgent, conflict } = planEvent(start, end, observed, formatter, exposures, input.operations, problem, refresh);
    if (cancelled && !urgent) plan.action = 'REQUERY_AFTER_CANCELLATION';
    const verdict = input.country !== 'US' ? 'OUTSIDE_COVERAGE' : urgent ? 'URGENT_REVIEW' :
      issue || input.operations && problem ? 'UNKNOWN' : conflict ? 'REVIEW_ALERTS' : 'NO_OVERLAP_IN_SNAPSHOT';
    const summary = { observed_at, local_start: formatter.format(start), local_end: formatter.format(end), plan,
      source: input.live_nws ? 'NWS_POINT' : 'SNAPSHOT', priority, hit_count: hits.length, unresolved_count: unresolved.length,
      verdict, boundary: 'Priority covers public event time. Plan includes venue buffers. Recheck NWS and local conditions before acting. No safety clearance.' };
    if (fitsResponse({ ...summary, hits, unresolved })) return { ...summary, hits, unresolved };
    if (input.live_nws) {
      const brief = { ...summary, hits: hits.filter(h => h.id === priority?.id).slice(0, 1), unresolved: [] as string[],
        boundary: 'Abbreviated report. Recheck the full NWS list and local conditions. No safety clearance.' };
      return fitsResponse(brief) ? brief : { ...brief, hits: [] };
    }
    return { ...summary, compact };
  },
});
