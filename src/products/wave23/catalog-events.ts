import { z } from 'zod';
import { readBoundedText } from '../../core/safe-http.js';
import { defineProduct, UnavailableError } from '../define.js';
import { fitsResponse, key, normalize, rowIndices, unique } from './shared.js';

const isrc = z.string().regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/);
const suppliedIsrc = z.string().trim().regex(/^(?:[A-Za-z]{2}[A-Za-z0-9]{3}\d{7}|[A-Za-z]{2}-[A-Za-z0-9]{3}-\d{2}-\d{5})$/)
  .transform(v => v.replaceAll('-', '').toUpperCase());
const platformKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
const Track = z.object({
  platform: key, track_id: key, title: key, version: key, artist_id: key.optional(), isrc: suppliedIsrc.optional(),
}).strict();
const music = {
  release: { isrc: 'USABC2600001', title: 'River', version: 'Studio', artists: [
    { platform: 'Stream A', artist_id: 'A1' }, { platform: 'Stream B', artist_id: 'B2' },
  ] },
  listings: [
    { platform: 'Stream A', track_id: 't1', title: 'River', version: 'Studio', artist_id: 'A1', isrc: 'USABC2600001' },
    { platform: 'Stream B', track_id: 't2', title: 'River', version: 'Live', artist_id: 'B4', isrc: 'USABC2600001' },
    { platform: 'Stream B', track_id: 't3', title: 'River', version: 'Studio', artist_id: 'B2' },
  ],
};
export const musicAudit = defineProduct({
  index: 37, slug: 'music-catalog-split-audit', shortLabel: '#37 Music Catalog',
  title: 'Music recording identity and artist page audit', domain: 'Music distribution',
  audience: 'Record labels and digital distributors', matrixGroup: 'ecommerce-intel', creditsPerCall: 5,
  tags: ['isrc', 'artist', 'metadata'],
  description: 'Check release delivery by ISRC, track version and platform artist ID. Separate a possible second recording code from a remix, title-only candidate or duplicate delivery.',
  inputSchema: z.object({
    release: z.object({ isrc: suppliedIsrc, title: key, version: key, artists: z.array(z.object({ platform: key, artist_id: key }).strict())
      .min(1).max(40).refine(rows => unique(rows.map(a => platformKey(a.platform))).length === rows.length, 'Duplicate platform mapping') }).strict(),
    listings: z.array(Track).min(1).max(400).refine(rows =>
      unique(rows.map(r => JSON.stringify([platformKey(r.platform), r.track_id]))).length === rows.length, 'Duplicate platform track'),
  }).strict(),
  outputSchema: z.object({
    isrc, verdict: z.string(), unconfirmed_platforms: z.array(key).optional(),
    corrections: z.object({
      action: z.string(), possible_split_rows: z.number(), duplicate_rows: z.number(), artist_conflict_rows: z.number(),
    }).describe('Counts may overlap. Verify the original recording with the distributor before changing an ISRC or merging tracks.'),
    results: z.array(z.object({ platform: key, track_id: key, state: z.string(), flags: z.array(z.string()) })).optional(),
    compact: z.object({
      states: z.array(z.string()), flags: z.array(z.string()), codes: rowIndices, unconfirmed_artist_rows: rowIndices, decode: z.string(),
    }).optional(),
  }),
  inputExample: music,
  scenarios: [{ id: 'B053', title: 'Find misassigned artist pages and recording versions', summary: 'Check one recording against several streaming services using platform-specific identities.', payload: music }],
  run({ release, listings }) {
    const artists = new Map(release.artists.map(a => [platformKey(a.platform), a.artist_id]));
    const counts = new Map<string, number>();
    for (const r of listings) if (r.isrc === release.isrc) {
      const platform = platformKey(r.platform);
      counts.set(platform, (counts.get(platform) ?? 0) + 1);
    }
    const title = normalize(release.title), version = normalize(release.version);
    const results = listings.map(r => {
      const flags: string[] = [];
      const platform = platformKey(r.platform);
      const expected = artists.get(platform);
      const sameTitle = Boolean(title) && normalize(r.title) === title;
      const sameVersion = Boolean(version) && normalize(r.version) === version;
      if (r.isrc === release.isrc) {
        if (!sameTitle) flags.push('TITLE_CONFLICT');
        if (!sameVersion) flags.push('VERSION_CONFLICT');
        if (!expected || !r.artist_id) flags.push('UNVERIFIED_ARTIST');
        else if (r.artist_id !== expected) flags.push('ARTIST_PAGE_CONFLICT');
        if (counts.get(platform)! > 1) flags.push('MULTIPLE_TRACK_IDS');
      } else if (r.isrc && sameTitle && sameVersion && expected && r.artist_id === expected) {
        flags.push('POSSIBLE_ISRC_SPLIT');
      }
      const state = !r.isrc ? sameTitle ? 'TITLE_CANDIDATE' : 'NO_ID_MATCH' :
        r.isrc !== release.isrc ? 'DIFFERENT_ISRC' : flags.length ? 'REVIEW' : 'MATCH';
      return { platform: r.platform, track_id: r.track_id, state, flags };
    });
    const unconfirmed_artist_rows = release.artists.flatMap((a, i) => counts.has(platformKey(a.platform)) ? [] : [i]);
    const unconfirmed_platforms = unconfirmed_artist_rows.map(i => release.artists[i]!.platform);
    const flagged = (flag: string) => results.filter(r => r.flags.includes(flag)).length;
    const possible_split_rows = flagged('POSSIBLE_ISRC_SPLIT');
    const artist_conflict_rows = flagged('ARTIST_PAGE_CONFLICT');
    const duplicate_rows = flagged('MULTIPLE_TRACK_IDS');
    const verdict = possible_split_rows || results.some(r => r.state === 'REVIEW') ? 'REVIEW_METADATA' :
      unconfirmed_platforms.length ? 'INCOMPLETE_MATCH' : 'MATCHED_MANIFEST';
    const corrections = { possible_split_rows, artist_conflict_rows, duplicate_rows,
      action: possible_split_rows ? 'VERIFY_MASTER_RECORDING' : artist_conflict_rows ? 'VERIFY_ARTIST_MAPPING' :
        duplicate_rows ? 'RECONCILE_TRACK_IDS' : verdict === 'REVIEW_METADATA' ? 'VERIFY_RELEASE_METADATA' :
        unconfirmed_platforms.length ? 'REQUEST_DELIVERY_RECEIPT' : 'NO_CONFLICT_OBSERVED' };
    const expanded = { isrc: release.isrc, verdict, corrections, unconfirmed_platforms, results };
    if (fitsResponse(expanded)) return expanded;
    const states = unique(results.map(r => r.state));
    const flags = ['TITLE_CONFLICT', 'VERSION_CONFLICT', 'UNVERIFIED_ARTIST', 'ARTIST_PAGE_CONFLICT', 'MULTIPLE_TRACK_IDS', 'POSSIBLE_ISRC_SPLIT'];
    const codes = results.map(r => states.indexOf(r.state) + (r.flags.reduce((n, f) => n | (1 << flags.indexOf(f)), 0) << 3));
    return { isrc: release.isrc, verdict, corrections, compact: { states, flags, codes, unconfirmed_artist_rows,
      decode: 'For listing i, c=codes[i], state=states[c & 7]. Flag j applies if c & (1 << (j+3)). Artist rows index release.artists. All indices start at zero.' } };
  },
});

const point = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).describe('[longitude, latitude]');
type Point = z.infer<typeof point>;
const ring = z.array(point).min(4).max(1000).refine(points => {
  const first = points[0], last = points.at(-1);
  return first && last && first[0] === last[0] && first[1] === last[1]
    && Math.abs(points.slice(1).reduce((area, [x, y], i) => {
      const [a, b] = points[i]!;
      return area + (a - first[0]) * (y - first[1]) - (b - first[1]) * (x - first[0]);
    }, 0)) > 1e-12
    && points.every(([x], i) => i === 0 || Math.abs(x - points[i-1]![0]) <= 180);
}, 'Supply closed, nonzero-area rings with no dateline crossing');
const polygon = z.array(ring).min(1).max(10);
const timestamp = z.string().datetime({ offset: true }).refine(s => Number.isFinite(Date.parse(s)));
const severity = z.enum(['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown']);
const Alert = z.object({
  id: key, event: key, severity,
  onset: timestamp, expires: timestamp, ugc: z.array(key).max(250).default([]),
  geometry: z.discriminatedUnion('type', [
    z.object({ type: z.literal('Polygon'), coordinates: polygon }),
    z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(polygon).min(1).max(25) }),
  ]).nullable(),
}).strict().refine(r => Date.parse(r.onset) < Date.parse(r.expires), 'Invalid alert period');

// The official point endpoint applies its own geographic filter, including
// alerts without polygons. A partial page cannot establish negative coverage.
const activeCollection = z.object({
  type: z.literal('FeatureCollection'),
  pagination: z.object({ next: z.null().optional() }).optional(),
  features: z.array(z.object({
    type: z.literal('Feature'),
    properties: z.object({
      id: key, event: key, severity, effective: timestamp, onset: timestamp.nullable(), expires: timestamp,
      status: z.literal('Actual'), messageType: z.enum(['Alert', 'Update']),
    }),
  })).max(100),
});

async function liveAlerts([lon, lat]: Point): Promise<z.output<typeof Alert>[]> {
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
    return data.features.map(({ properties: a }) => Alert.parse({
      id: a.id, event: a.event, severity: a.severity, onset: a.onset ?? a.effective, expires: a.expires, geometry: null,
    }));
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
  description: 'Find the highest-priority overlap between an event and NWS alerts. Use a supplied snapshot or opt in to an official US point lookup. Missing coverage stays unknown.',
  openWorldHint: true,
  maxPayloadBytes: 512 * 1024,
  inputSchema: z.object({
    venue: point, country: z.string().regex(/^[A-Z]{2}$/), ugc: z.array(key).max(15).default([]),
    starts: timestamp, ends: timestamp, observed_at: timestamp.optional(),
    time_zone: key.refine(tz => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }, 'Invalid time zone'),
    nws_alerts: z.array(Alert).max(100).nullable().optional(),
    live_nws: z.boolean().default(false).describe('Send the public US venue point to NWS once. Omit observed_at and nws_alerts. Only current alerts, not a forecast.'),
  }).strict().refine(s => Date.parse(s.starts) < Date.parse(s.ends), 'Invalid event period')
    .refine(s => s.live_nws ? s.country === 'US' && s.observed_at === undefined && s.nws_alerts === undefined
      && Date.parse(s.ends) > Date.now() : !!s.observed_at && s.nws_alerts !== undefined,
    'Supply observed_at and nws_alerts, or use live_nws for a US event that has not ended'),
  outputSchema: z.object({
    observed_at: z.string(), local_start: z.string(), local_end: z.string(), verdict: z.string(),
    source: z.enum(['SNAPSHOT', 'NWS_POINT']), hit_count: z.number(), unresolved_count: z.number(),
    priority: z.object({ id: key, severity, from: timestamp, until: timestamp }).nullable()
      .describe('Highest severity first, then earliest overlap in UTC. End excluded. This is the alert window, not a safe reopening time.'),
    hits: z.array(z.object({ id: key, event: key, severity: key, match: z.string() })).optional(), unresolved: z.array(key).optional(), boundary: z.string(),
    compact: z.object({ polygon: rowIndices, zone: rowIndices, unresolved: rowIndices, decode: z.string() }).optional(),
  }),
  inputExample: weather,
  scenarios: [{ id: 'B025', title: 'Review severe weather near a venue', summary: 'Check actual location and event period across UTC midnight.', payload: weather }],
  async run(input) {
    const alerts = input.live_nws ? await liveAlerts(input.venue) : input.nws_alerts;
    const observed_at = input.live_nws ? new Date().toISOString() : input.observed_at!;
    const start = Date.parse(input.starts), end = Date.parse(input.ends);
    const formatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'long', timeZone: input.time_zone });
    const hits: { id: string; severity: string; event: string; match: string }[] = [], unresolved: string[] = [];
    const compact = { polygon: [] as number[], zone: [] as number[], unresolved: [] as number[],
      decode: 'Zero-based nws_alerts indices for polygon and zone matches and unknown locations. Use the original severity, event, time and alert ID.' };
    let priority: { id: string; severity: z.output<typeof severity>; from: string; until: string } | null = null;
    if (input.country === 'US') for (const [i, a] of (alerts ?? []).entries()) {
      const from = Math.max(start, Date.parse(a.onset)), until = Math.min(end, Date.parse(a.expires));
      if (from >= until) continue;
      if (a.geometry) {
        const polygons = a.geometry.type === 'MultiPolygon' ? a.geometry.coordinates : [a.geometry.coordinates];
        if (!polygons.some(rings => intersects(input.venue, rings))) continue;
      } else if (!input.live_nws) {
        const zone = zoneMatch(input.ugc, a.ugc);
        if (zone === 'UNKNOWN') { unresolved.push(a.id); compact.unresolved.push(i); continue; }
        if (zone === 'OTHER_ZONE') continue;
      }
      if (!priority || severity.options.indexOf(a.severity) < severity.options.indexOf(priority.severity) ||
          (a.severity === priority.severity && (from < Date.parse(priority.from) ||
          (from === Date.parse(priority.from) && a.id < priority.id)))) {
        priority = { id: a.id, severity: a.severity, from: new Date(from).toISOString(), until: new Date(until).toISOString() };
      }
      (a.geometry ? compact.polygon : compact.zone).push(i);
      hits.push({ id: a.id, severity: a.severity, event: a.event, match: input.live_nws ? 'NWS_POINT' : a.geometry ? 'POLYGON' : 'ZONE' });
    }
    const verdict = input.country !== 'US' ? 'OUTSIDE_COVERAGE' : hits.some(h => ['Extreme', 'Severe'].includes(h.severity)) ?
      'URGENT_REVIEW' : !alerts || unresolved.length ? 'UNKNOWN' : hits.length ? 'REVIEW_ALERTS' : 'NO_OVERLAP_IN_SNAPSHOT';
    const summary = { observed_at, local_start: formatter.format(start), local_end: formatter.format(end),
      source: input.live_nws ? 'NWS_POINT' : 'SNAPSHOT', priority, hit_count: hits.length, unresolved_count: unresolved.length,
      verdict, boundary: 'Only active notices at the observation time. Conditions can change even if no alert matches. Recheck NWS before acting.' };
    if (input.live_nws && !fitsResponse({ ...summary, hits, unresolved })) {
      return { ...summary, hits: hits.filter(h => h.id === priority?.id).slice(0, 1), unresolved,
        boundary: 'Only the priority hit is shown. Check the full active NWS alert list and updates before acting.' };
    }
    return fitsResponse({ ...summary, hits, unresolved }) ? { ...summary, hits, unresolved } : { ...summary, compact };
  },
});
