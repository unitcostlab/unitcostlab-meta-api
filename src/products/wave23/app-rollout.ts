import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { key, money, sourceFields } from './shared.js';
import { stamp } from './research-time.js';

const id = z.string().regex(/^[\w.-]{1,64}$/);
const territory = z.string().regex(/^[A-Z]{3}$/);
const links = sourceFields({ self: z.string().max(1024), next: z.string().nullish() });
const healthRow = sourceFields({
  territory, build_id: id, cohort: id, sessions: z.number().int().min(1).max(1e9),
  crashed_sessions: z.number().int().min(0).max(1e9),
  app_id: id.optional(), release_id: id.optional(), version: key.optional(), start: stamp.optional(), end: stamp.optional(),
}).refine(r => r.crashed_sessions <= r.sessions, 'Count sessions with crashes, not crash events');
const bps = z.number().int().min(0).max(10000);
const phaseType = z.literal('appStoreVersionPhasedReleases');
type AppRelationship = { data?: { id: string; type?: 'apps' } | null };
const appRelationship: z.ZodType<AppRelationship> = sourceFields({
  data: sourceFields({ id, type: z.literal('apps').optional() }).nullish(),
});
const versionParent = sourceFields({
  app: appRelationship.optional(),
  appStoreVersion: sourceFields({ data: sourceFields({ type: z.literal('appStoreVersions'), id }).nullish() }).optional(),
});
const includedAttributes = sourceFields({
  phasedReleaseState: key.optional(), currentDayNumber: z.number().int().nullish(), startDate: stamp.nullish(),
  version: key.optional(), processingState: key.optional(),
});
const sessions = z.string().min(1).max(100000).refine(csv => {
  if (csv.length > 100000) return false;
  const lines = csv.trim().split(/\r?\n/, 1602);
  const position = lines.shift()!.split(',', 10).indexOf('started_at');
  // Missing columns and over-limit exports are handled as evidence gaps.
  return position === -1 || lines.length > 1600 ||
    lines.every(line => stamp.safeParse(line.split(',', 10)[position]).success);
}, 'Invalid started_at in session export');

export const rolloutInput = z.strictObject({
  captured_at: stamp, territories: z.tuple([territory, territory]).optional()
    .describe('Omit if health has exactly two territories. Inferred pairs use alphabetical order.'),
  max_excess_bps: bps.describe('Maximum tolerable increase in crashed-session rate vs concurrent control, in basis points.'),
  advance: z.strictObject({ max_low_star_bps: bps, max_crashed_bps: bps }).optional()
    .describe('Opt in to advice on the next automatic-update stage. Include appStoreVersionPhasedRelease in versions. Ceilings apply to upper bounds in both territories.'),
  versions: sourceFields({
    links, data: boundedArray(sourceFields({
      type: z.literal('appStoreVersions'), id,
      attributes: sourceFields({ platform: key, versionString: key, appStoreState: key.optional(), appVersionState: key.optional(), createdDate: stamp }),
      relationships: sourceFields({
        build: sourceFields({ data: sourceFields({ type: z.literal('builds'), id }).nullish() }).optional(),
        app: appRelationship.optional(),
        appStoreVersionPhasedRelease: sourceFields({ data: sourceFields({ type: phaseType, id }).nullish() }).optional(),
      }).optional(),
    }), 50, 1),
    included: boundedArray(sourceFields({
      type: key, id, attributes: includedAttributes.optional(), relationships: versionParent.optional(),
    }), 100).optional(),
  }).describe('App Store Connect /v1/apps/{id}/appStoreVersions?include=build, including both builds.'),
  reviews: sourceFields({
    links, meta: sourceFields({ paging: sourceFields({ total: z.number().int().nonnegative() }) }),
    data: boundedArray(sourceFields({
      type: z.literal('customerReviews'), id, relationships: versionParent.optional(), attributes: sourceFields({
        rating: z.number().int().min(1).max(5), territory, createdDate: stamp,
      }),
    }), 250),
  }).describe('Complete, unfiltered /v1/appStoreVersions/{id}/customerReviews page. No author or review text needed.'),
  health: z.strictObject({
    app_id: id.optional(), start: stamp, end: stamp, rows: boundedArray(healthRow, 32).optional(),
    sessions_csv: sessions.optional().describe('Up to 1600 de-identified sessions. Unquoted header session_id,app_id,build_id,territory,cohort,started_at,crash_count in any order. Instead of build_id use CFBundleShortVersionString and CFBundleVersion with included ASC builds.'),
  }).refine(h => h.sessions_csv ? !h.rows : !!h.rows && !!h.app_id, 'Supply sessions_csv or aggregate rows with app_id.')
    .optional().describe('First-party crashed sessions grouped by ASC build, territory and rollout cohort for one UTC window [start,end). Include simultaneous previous-build traffic.'),
}).refine(r => !r.territories || r.territories[0] !== r.territories[1], 'Use distinct territories');

export const rolloutOutput = z.object({
  reason: z.string(), release_id: id.optional(), builds: z.array(id).optional(),
  window: z.array(stamp).optional(), max_excess_bps: z.number(),
  phase: z.object({ id, state: key, day: z.number(), next_automatic_pct: z.number().nullable(),
    upper_crashed_bps: z.number(), upper_low_star_bps: z.number().nullable() }).optional()
    .describe('Release-wide automatic updates only. Upper rates are the worse of two territories. No deployment is performed.'),
  cells: z.array(z.object({
    store: z.string(), rows: z.array(z.number()), rates_bps: z.array(z.number()), counts: z.array(z.number()),
    excess_interval_bps: z.array(z.number()), max_crashed_to_clear: z.number().nullable(),
    status: z.enum(['PAUSE', 'UNCERTAIN', 'WITHIN_BUDGET']),
  })).describe('Rows are zero-based [candidate,control], or first CSV data rows. Counts are [candidate crashed,total,control crashed,total]. Clear at the given maximum candidate crash count holding denominators and control fixed.'),
});

// Store reviews are a selected sample. Only a separate session denominator
// can inform the release guardrail. Wilson bounds are approximate.
export function lowStarRange(low: number, n: number, z = 1.96) {
  if (!n) return null;
  const p = low / n, z2 = z * z, scale = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / scale;
  const radius = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n) / scale;
  return [low === 0 ? 0 : Math.max(0, center - radius), low === n ? 1 : Math.min(1, center + radius)] as const;
}

function listing(raw: string, kind: 'apps' | 'appStoreVersions', suffix: string) {
  if (!URL.canParse(raw)) return;
  const u = new URL(raw);
  const [, api, resource, object, endpoint, extra] = u.pathname.split('/');
  if (u.origin !== 'https://api.appstoreconnect.apple.com' || u.password || u.username || u.hash ||
      api !== 'v1' || resource !== kind || endpoint !== suffix || extra !== undefined) return;
  if (kind === 'appStoreVersions' && [...u.searchParams].some(([k, v]) =>
    !['limit', 'sort', 'fields[customerReviews]', 'fields[customerReviewResponses]'].includes(k) &&
    !(k === 'include' && v === 'response'))) return;
  return object;
}

type Health = z.infer<typeof healthRow>;
function aggregateSessions(csv: string, application: string, start: number, end: number, bundles: Map<string, string>) {
  const lines = csv.trim().split(/\r?\n/, 1602);
  if (lines.length > 1601) return 'SESSION_LIMIT';
  const columns = lines.shift()!.split(',', 10);
  const positions = ['session_id', 'app_id', 'territory', 'cohort', 'started_at', 'crash_count']
    .map(field => columns.indexOf(field));
  const internal = columns.indexOf('build_id');
  const release = columns.indexOf('CFBundleShortVersionString'), number = columns.indexOf('CFBundleVersion');
  if (positions.includes(-1) || (number < 0) !== (release < 0) || (internal < 0 && number < 0) ||
      columns.length !== positions.length + Number(internal >= 0) + (number >= 0 ? 2 : 0)) return 'SESSION_COLUMNS';
  const seen = new Set<string>(), groups = new Map<string, Health & { row: number }>();
  for (const [row, line] of lines.entries()) {
    const fields = line.split(',', 10);
    if (fields.length !== columns.length) return 'INVALID_SESSION';
    const [session, app, region, cohort, time, count] = positions.map(i => fields[i]!);
    const build_id = number < 0 ? fields[internal] : bundles.get(JSON.stringify([fields[release], fields[number]]));
    if (!build_id || (internal >= 0 && fields[internal] !== build_id)) return 'UNKNOWN_HEALTH_BUILD';
    if (!session || !id.safeParse(session).success || !id.safeParse(build_id).success ||
        !region || !territory.safeParse(region).success || !cohort || !id.safeParse(cohort).success ||
        !time || !count || !/^\d{1,9}$/.test(count)) return 'INVALID_SESSION';
    const started = Date.parse(time);
    if (app !== application || !(started >= start && started < end)) return 'SESSION_SCOPE_MISMATCH';
    if (seen.has(session)) return 'DUPLICATE_SESSION';
    seen.add(session);
    const group = [build_id, region, cohort].join('/');
    const cell = groups.get(group) ?? { row, build_id, territory: region, cohort, sessions: 0, crashed_sessions: 0 };
    cell.sessions++;
    if (Number(count) > 0) cell.crashed_sessions++;
    groups.set(group, cell);
    if (groups.size > 32) return 'SESSION_GROUP_LIMIT';
  }
  return [...groups.values()];
}

function compareSessions(candidate: Health, control: Health, budget: number) {
  // Four cells including the two controls. Bonferroni, two-sided 98.75%
  // per cell, at least nominal 95% jointly under the session model.
  const bounds = (n: number, total: number) => lowStarRange(n, total, 2.498)!;
  const [a, b] = bounds(candidate.crashed_sessions, candidate.sessions);
  const [c, d] = bounds(control.crashed_sessions, control.sessions);
  const min = (a - d) * 1e4, max = (b - c) * 1e4;
  // Invert the same rule used to decide. At most 30 bisections for 1e9 sessions.
  let lo = -1, hi = candidate.sessions + 1;
  while (lo + 1 < hi) {
    const mid = Math.floor((hi + lo) / 2);
    if ((bounds(mid, candidate.sessions)[1] - c) * 1e4 <= budget) lo = mid;
    else hi = mid;
  }
  return {
    counts: [candidate.crashed_sessions, candidate.sessions, control.crashed_sessions, control.sessions],
    rates_bps: [candidate, control].map(r => money(r.crashed_sessions * 1e4 / r.sessions)),
    excess_interval_bps: [Math.floor(min * 100) / 100, Math.ceil(max * 100) / 100],
    max_crashed_to_clear: lo < 0 ? null : lo,
    status: min > budget ? 'PAUSE' as const : max <= budget ? 'WITHIN_BUDGET' as const : 'UNCERTAIN' as const,
  };
}

export function evaluateRollout(app_id: string, raw: z.infer<typeof rolloutInput>, minimum: number) {
  const { versions, reviews, health, max_excess_bps } = raw;
  const captured = Date.parse(raw.captured_at), age = Date.now() - captured;
  const release = listing(reviews.links.self, 'appStoreVersions', 'customerReviews');
  const stop = (reason: string) => ({
    app_id, comparison: reason, gap_pp: null, higher_low_star_share: null, stores: [],
    decision: { action: 'HOLD_FOR_EVIDENCE', store: null }, rollout: { reason, max_excess_bps, cells: [] },
  });
  if (age < 0 || age > 86400000) return stop('REFRESH_EXPORT');
  // A links-only relationship carries no identifier. Explicit data must
  // agree with the application on every version, build, phase and review.
  const otherApp = (row: { relationships?: { app?: AppRelationship } }) => {
    const linked = row.relationships?.app?.data;
    return linked !== undefined && linked?.id !== app_id;
  };
  if (listing(versions.links.self, 'apps', 'appStoreVersions') !== app_id ||
      versions.data.some(otherApp) || versions.included?.some(otherApp) || reviews.data.some(otherApp))
    return stop('APP_MISMATCH');
  if (!release || reviews.links.next || reviews.meta.paging.total !== reviews.data.length) return stop('REQUIRE_COMPLETE_VERSION_REVIEWS');
  const ios = versions.data.filter(v => v.attributes.platform === 'IOS');
  const target = ios.find(v => v.id === release);
  const build = target?.relationships?.build?.data?.id;
  const published = [target?.attributes.appStoreState, target?.attributes.appVersionState].filter(Boolean);
  if (!target || !build || !published.length || !published.every(s => s === 'READY_FOR_SALE' || s === 'READY_FOR_DISTRIBUTION'))
    return stop('CHECK_PUBLISHED_BUILD');
  const version = target.attributes.versionString;
  const builds = ios.flatMap(v => v.relationships?.build?.data ? [v.relationships.build.data.id] : []);
  if (new Set(ios.map(v => v.id)).size !== ios.length || new Set(builds).size !== builds.length ||
      ios.some(v => v.id !== release && v.attributes.versionString === version)) return stop('AMBIGUOUS_BUILD');
  if (!health) return stop('REQUIRE_CONCURRENT_CONTROL');
  const start = Date.parse(health.start), end = Date.parse(health.end), created = Date.parse(target.attributes.createdDate);
  if (health.app_id && health.app_id !== app_id) return stop('HEALTH_APP_MISMATCH');
  if (start < created || end <= start || end > captured || Date.now() - end > 86400000 || end - start > 14 * 86400000)
    return stop('REFRESH_MATCHED_WINDOW');
  // Bundle build numbers may repeat across marketing versions. Bind both
  // fields to the same ASC build relationship before counting any sessions.
  const included = versions.included?.filter(r => r.type === 'builds') ?? [];
  const byId = new Map(included.map(r => [r.id, r]));
  if (byId.size !== included.length) return stop('AMBIGUOUS_BUILD');
  const bundles = new Map<string, string>();
  for (const v of ios) {
    const id = v.relationships?.build?.data?.id;
    if (!id) continue;
    const number = byId.get(id)?.attributes?.version;
    if (!number) continue;
    const pair = JSON.stringify([v.attributes.versionString, number]);
    if (bundles.has(pair)) return stop('AMBIGUOUS_BUILD');
    bundles.set(pair, id);
  }
  const all = health.sessions_csv ? aggregateSessions(health.sessions_csv, app_id, start, end, bundles) :
    health.rows!.map((r, row) => ({ ...r, row }));
  if (typeof all === 'string') return stop(all);
  const territories = raw.territories ?? [...new Set(all.map(r => r.territory))].sort();
  if (territories.length !== 2) return stop('REQUIRE_TWO_TERRITORIES');
  const rows = all.filter(r => territories.includes(r.territory));
  if (rows.some(r => !builds.includes(r.build_id))) return stop('UNKNOWN_HEALTH_BUILD');
  const controls = new Set(rows.filter(r => r.build_id !== build).map(r => r.build_id));
  const [prior] = controls;
  const prev = ios.find(v => v.relationships?.build?.data?.id === prior);
  const previous = [prev?.attributes.appStoreState, prev?.attributes.appVersionState].filter(Boolean);
  if (controls.size !== 1 || !prev || Date.parse(prev.attributes.createdDate) >= created || !previous.length ||
      !previous.every(s => ['REPLACED_WITH_NEW_VERSION', 'DEVELOPER_REMOVED_FROM_SALE', 'REMOVED_FROM_SALE'].includes(s!)))
    return stop('REQUIRE_ONE_PREVIOUS_BUILD');
  const owners = new Map([[build, release], [prior, prev.id]]);
  for (const record of included) {
    if (owners.has(record.id) && record.attributes?.processingState && record.attributes.processingState !== 'VALID')
      return stop('CHECK_PUBLISHED_BUILD');
    const parent = record.relationships?.appStoreVersion?.data;
    if (parent !== undefined && (owners.has(record.id) || parent?.id === release || parent?.id === prev.id) &&
        parent?.id !== owners.get(record.id)) return stop('BUILD_RELEASE_CONFLICT');
  }
  for (const row of rows) {
    const deployed = row.build_id === build ? target : prev;
    if (row.app_id && row.app_id !== app_id || row.release_id && row.release_id !== deployed.id ||
        row.version && row.version !== deployed.attributes.versionString || row.start && Date.parse(row.start) !== start ||
        row.end && Date.parse(row.end) !== end) return stop('HEALTH_ROW_MISMATCH');
  }
  if (rows.length !== 4 || [build, prior].some(b => {
    const arm = rows.filter(r => r.build_id === b);
    return arm.length !== 2 || new Set(arm.map(r => r.territory)).size !== 2 || arm[0]!.cohort !== arm[1]!.cohort;
  })) return stop('MISSING_OR_MIXED_COHORT');
  const seen = new Set<string>();
  for (const r of reviews.data) {
    if (seen.has(r.id)) return stop('DUPLICATE_REVIEW_ID');
    seen.add(r.id);
    const parent = r.relationships?.appStoreVersion?.data;
    if (parent !== undefined && parent?.id !== release) return stop('REVIEW_RELEASE_CONFLICT');
    const time = Date.parse(r.attributes.createdDate);
    if (time < created || time > captured) return stop('REVIEW_DATE_MISMATCH');
  }
  const cells = territories.map(country => {
    const pair = [build, prior].map(b => rows.find(r => r.build_id === b && r.territory === country)!);
    return { store: 'ios-' + country, rows: pair.map(r => r.row),
      ...compareSessions(pair[0]!, pair[1]!, max_excess_bps) };
  });
  const ranges: ReturnType<typeof lowStarRange>[] = [];
  const stores = territories.map(country => {
    const sample = reviews.data.filter(({ attributes: a }) =>
      a.territory === country && Date.parse(a.createdDate) >= start && Date.parse(a.createdDate) < end);
    const n = sample.length, low = sample.filter(r => r.attributes.rating <= 2).length;
    const range = lowStarRange(low, n);
    ranges.push(range);
    return { store: 'ios-' + country, version, same_version: n, conflicting_ids: 0, reviews_needed: Math.max(0, minimum - n),
      low_star_interval_pct: range?.map(p => money(p * 100)) ?? null,
      low_star_pct: n ? money(low * 100 / n) : null, missing_features: null, complaints: [] };
  });
  const delta = stores.some(s => s.reviews_needed) ? null : money(stores[1]!.low_star_pct! - stores[0]!.low_star_pct!);
  const [left, right] = ranges;
  const higher = delta ? stores[delta > 0 ? 1 : 0]!.store : null;
  const investigate = left && right && (left[1] < right[0] || right[1] < left[0]) ? higher : null;
  const pause = cells.find(c => c.status === 'PAUSE'), uncertain = cells.some(c => c.status === 'UNCERTAIN');
  let reason = pause ? 'EXCESS_CRASHED_SESSIONS' : uncertain ? 'INTERVAL_CROSSES_BUDGET' : 'WITHIN_SESSION_BUDGET';
  let action = pause ? 'PAUSE_ROLLOUT' : uncertain ? 'HOLD_FOR_EVIDENCE' :
    delta === null ? 'COLLECT_REVIEWS' : investigate ? 'INVESTIGATE_STORE' : 'MONITOR';
  const store = pause ? cells.filter(c => c.status === 'PAUSE').length === 1 ? pause.store : null :
    uncertain ? null : investigate;
  let phase: z.infer<typeof rolloutOutput>['phase'];
  const relation = target.relationships?.appStoreVersionPhasedRelease;
  if (raw.advance || relation?.data !== undefined) {
    const ref = relation?.data;
    if (!ref) return stop('REQUIRE_LINKED_PHASE');
    const records = versions.included?.filter(p => p.type === ref.type && p.id === ref.id);
    if (records?.length !== 1) return stop('REQUIRE_LINKED_PHASE');
    const parent = records[0]!.relationships?.appStoreVersion?.data;
    if ((parent !== undefined && parent?.id !== release) ||
        versions.data.some(v => v !== target && v.relationships?.appStoreVersionPhasedRelease?.data?.id === ref.id) ||
        versions.included?.some(p => p.type === ref.type && p.id !== ref.id &&
          p.relationships?.appStoreVersion?.data?.id === release)) return stop('PHASE_RELEASE_CONFLICT');
    const attrs = records[0]!.attributes;
    const state = attrs?.phasedReleaseState, day = attrs?.currentDayNumber;
    if (!attrs || !state || !day || day < 1 || day > 7 || !attrs.startDate ||
        Date.parse(attrs.startDate) < created || Date.parse(attrs.startDate) > start ||
        age > 3600000 || captured - end > 3600000) return stop('REFRESH_PHASE_AND_HEALTH');
    if (state !== 'ACTIVE' && state !== 'PAUSED' && state !== 'COMPLETE') return stop('CHECK_PHASE_STATE');
    if (state !== 'COMPLETE' && (day - 1) * 86400000 > captured - Date.parse(attrs.startDate))
      return stop('PHASE_DAY_CONFLICT');
    const upper_crashed_bps = Math.ceil(1e4 * Math.max(...rows.filter(r => r.build_id === build)
      .map(r => lowStarRange(r.crashed_sessions, r.sessions, 2.498)![1])));
    const upper_low_star_bps = left && right ? Math.ceil(1e4 * Math.max(left[1], right[1])) : null;
    // Apple controls the seven automatic-update stages globally. The next
    // percentage is not a per-country switch or a forecast of adoption.
    phase = { id: ref.id, day, state, upper_crashed_bps, upper_low_star_bps,
      next_automatic_pct: state === 'COMPLETE' ? null : [1, 2, 5, 10, 20, 50, 100][day] ?? null };
    const limits = raw.advance;
    if (state === 'COMPLETE' || day === 7) {
      action = pause ? 'MITIGATE_RELEASE' : 'HOLD_FOR_EVIDENCE';
      reason = 'NO_NEXT_AUTOMATIC_STAGE';
    } else if (pause) {
      action = state === 'PAUSED' ? 'KEEP_PAUSED' : 'PAUSE_ROLLOUT';
    } else if (limits) {
      const stopReason = uncertain ? reason : delta === null ? 'INSUFFICIENT_REVIEWS' :
        upper_crashed_bps > limits.max_crashed_bps ? 'ABSOLUTE_CRASH_CEILING' :
        !upper_low_star_bps || upper_low_star_bps > limits.max_low_star_bps ? 'LOW_STAR_CEILING' :
        investigate ? 'REGIONAL_REVIEW_SPIKE' : null;
      reason = stopReason ?? 'NEXT_STAGE_WITHIN_LIMITS';
      action = stopReason ? state === 'PAUSED' ? 'KEEP_PAUSED' : 'PAUSE_ROLLOUT' :
        state === 'PAUSED' ? 'REVIEW_RESUME' : 'CONTINUE_PHASED_RELEASE';
    }
  }
  return {
    app_id, stores, comparison: delta === null ? 'INSUFFICIENT_REVIEWS' : 'COMPARABLE',
    gap_pp: delta, higher_low_star_share: higher, decision: { action, store },
    rollout: { reason, release_id: release, builds: [build, prior], window: [health.start, health.end], max_excess_bps, cells, phase },
  };
}
