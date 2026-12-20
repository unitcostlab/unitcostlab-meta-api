import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { assessCapacity, capacityPlan } from './ads-capacity.js';

const day = 86_400_000;
const time = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const id = z.string().regex(/^[\w.:/-]{1,48}$/);
const region = z.string().regex(/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/);
const days = z.number().int().min(0).max(90);
const delivery = z.number().int().min(1).max(30);
const angle = z.enum(['free_shipping', 'discount', 'free_returns', 'bundle']);
const ad = z.strictObject({
  ad_id: id, video_id: id.optional(), creative_id: id.optional(),
  body_id: id.describe('Digest of normalized single-variant copy. Never send the copy.'),
  started_at: time, ended_at: time.optional(), delivery_days: delivery.optional(),
  angles: boundedArray(angle, 4),
});
export const replyOrigin = z.tuple([z.enum(['post', 'video', 'unmatched']),
  z.number().int().min(1).max(96), z.number().int().min(1).max(96)]);
const reply = z.strictObject({
  comment_id: id, ad_id: id.optional(), video_id: id.optional(), posted_at: time,
  object_ref: id.optional(), reply_origin: replyOrigin.optional().describe('Binding, then one-based comment export and row.'),
  objection: z.enum(['late_arrival', 'shipping_fee', 'discount_failed', 'return_fee', 'missing_item']),
});
const pilot = z.strictObject({
  sku: id, region, commit_at: time, currency: z.string().regex(/^[A-Z]{3}$/),
  spend_minor: z.number().int().positive().safe(), delivery_days: delivery.optional(),
}).describe('Optional single-SKU calendar-day delivery test. Check this draft before reserving spend.');
const service = z.strictObject({
  sku: id, region, valid_from: time, valid_until: time, day_basis: z.enum(['calendar', 'business']),
  handling_max_days: days, transit_max_days: days,
}).describe('Applicable service terms inclusive of order cutoffs. Validity interval excludes valid_until.');

const sample = z.strictObject({
  observed_at: time, scope_id: id, page_id: id, region, since: time, until: time, complete: z.boolean(),
  total: z.number().int().nonnegative().safe().nullable(),
  ads: boundedArray(ad, 192), comments: boundedArray(reply, 96),
  unconfirmed_comment_ids: boundedArray(z.string().regex(/^[a-f0-9]{24}$/), 96).optional()
    .describe('Only anonymous IDs of comments without an affirmative objection. Together with comments at most 96 distinct IDs.'),
  service: boundedArray(service, 16).optional(),
  capacity_plan: capacityPlan.optional(),
});
export const archive = z.strictObject({
  mode: z.literal('archive'), platform: z.literal('meta'), advertiser_id: id, region,
  window_days: z.number().int().min(1).max(30), pilot: pilot.optional(),
  samples: boundedArray(sample, 64, 1),
}).describe('Prepare meta-archive locally from an ALL-status ad export covering two equal launch windows, plus dated anonymous replies. No daily sampling.')
  .superRefine((input, ctx) => {
    const times = new Set<number>();
    for (const [i, s] of input.samples.entries()) {
      const at = Date.parse(s.observed_at);
      const invalid = (field: string) => ctx.addIssue({ code: 'custom', path: ['samples', i, field], message: 'Inconsistent archive' });
      if (times.has(at)) invalid('observed_at');
      times.add(at);
      if (s.page_id !== input.advertiser_id || s.scope_id !== input.samples[0]!.scope_id || s.region !== input.region) invalid('scope_id');
      const since = Date.parse(s.since), until = Date.parse(s.until);
      if (until > at || since >= until) invalid('until');
      // An ALL-status delivery query may include older campaigns still
      // running in its range. Both intervals must overlap in this capture.
      if (s.ads.some(a => {
        const launch = Date.parse(a.started_at), end = a.ended_at ? Date.parse(a.ended_at) : Infinity;
        return launch >= until || end <= since || end <= launch;
      })) invalid('ads');
      if (new Set(s.ads.map(a => a.ad_id)).size !== s.ads.length || (s.complete && s.total !== s.ads.length)) invalid('total');
      const ids = [...s.comments.map(c => c.comment_id), ...(s.unconfirmed_comment_ids ?? [])];
      if (ids.length > 96 || new Set(ids).size !== ids.length) invalid('comments');
    }
  });
type Flight = z.output<typeof ad>;
type Input = z.output<typeof archive>;

const relevant = {
  late_arrival: 'delivery', shipping_fee: 'free_shipping', discount_failed: 'discount',
  return_fee: 'free_returns', missing_item: 'bundle',
};
function claims(row: Flight): string[] {
  return row.delivery_days ? ['delivery_' + row.delivery_days + 'd', ...row.angles] : row.angles;
}

// This gate only checks the proposed delivery statement. An eligible test
// is not permission to spend or evidence of competitor conversion rates.
function testGate(input: Input, s: Input['samples'][number], linked: Set<string>, gap: string | null) {
  const p = input.pilot;
  if (!p) return;
  const commit = Date.parse(p.commit_at);
  const rows = (s.service ?? []).filter(row => row.sku === p.sku && row.region === p.region);
  const valid = rows.filter(r => Date.parse(r.valid_from) <= commit && commit < Date.parse(r.valid_until));
  const bounds = new Set(valid.map(r => r.handling_max_days + r.transit_max_days));
  const scope = p.region === input.region && rows.length > 0;
  const comparable = scope && valid.length > 0 && valid.every(r => r.day_basis === 'calendar') && bounds.size === 1;
  const minimum = comparable ? valid[0]!.handling_max_days + valid[0]!.transit_max_days : null;
  const block = gap ?? (commit < Date.parse(s.observed_at) || commit - Date.parse(s.until) > day ? 'REFRESH_ARCHIVE_AT_COMMIT'
    : !p.delivery_days ? 'USE_ONE_CALENDAR_DAY_PROMISE'
    : !linked.has('delivery_' + p.delivery_days + 'd') ? 'NEED_NEW_MATCHING_DELIVERY_CLAIM_AND_LATE_REPLY'
    : !scope ? 'MATCH_SKU_AND_MARKET' : !valid.length ? 'RENEW_SERVICE_TERMS'
    : !comparable ? 'RESOLVE_DAY_BASIS_OR_CONFLICT'
    : minimum! > p.delivery_days ? 'EXTEND_PROMISE_OR_SHORTEN_FULFILLMENT' : null);
  return {
    sku: p.sku, currency: p.currency, spend_minor: p.spend_minor,
    held_minor: block ? p.spend_minor : 0, block, proposed_days: p.delivery_days ?? null,
    minimum_calendar_days: minimum,
    shorten_fulfillment_by_days: minimum !== null && p.delivery_days ? Math.max(0, minimum - p.delivery_days) : null,
    check: 'Recheck the same SKU and region at commitment. Handling max + transit max must fit the directly disputed promise.',
  };
}

type ReplySet = {
  comments: { comment_id: string; ad_id?: string; video_id?: string; posted_at?: string; objection: string; object_ref?: string }[];
  unconfirmed_comment_ids?: string[];
};
export function disputedReplies(ordered: ReplySet[]) {
  const replies = new Map<string, string | null>();
  const disputed = new Set<string>();
  for (const sample of ordered) {
    for (const c of sample.comments) {
      const key = JSON.stringify([c.ad_id, c.video_id, c.posted_at && Date.parse(c.posted_at), c.objection, c.object_ref]);
      if (replies.has(c.comment_id) && replies.get(c.comment_id) !== key) disputed.add(c.comment_id);
      replies.set(c.comment_id, key);
    }
    for (const id of sample.unconfirmed_comment_ids ?? []) {
      if (replies.get(id)) disputed.add(id);
      replies.set(id, null);
    }
  }
  return disputed;
}

export function supportsAngle(claim: string, objection: string) {
  return claim.startsWith('delivery_') ? objection === 'late_arrival'
    : relevant[objection as keyof typeof relevant] === claim;
}

export function archiveChanges(input: Input) {
  const ordered = input.samples.toSorted((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  const s = ordered.at(-1)!;
  const until = Date.parse(s.until);
  const split = until - input.window_days * day, start = split - input.window_days * day;
  const rows = new Map(s.ads.map(a => [a.ad_id, a]));
  const byVideo = new Map<string, Flight[]>();
  const inventory = [new Map<string, Set<string>>(), new Map<string, Set<string>>()] as const;
  const conflicts = new Set<string>();
  const known = new Map<string, { identity: string; end?: number }>();
  let conflictingEnd: { ad_id: string; known_end: string; reported_end: string | null } | undefined;
  const disputed = disputedReplies(ordered);
  for (const sample of ordered) {
    for (const a of sample.ads) {
      const identity = JSON.stringify([Date.parse(a.started_at), a.video_id, a.creative_id, a.body_id, claims(a).toSorted()]);
      const previous = known.get(a.ad_id);
      const end = a.ended_at ? Date.parse(a.ended_at) : undefined;
      // An open flight may acquire a stop. Once observed, never allow a
      // missing or revised timestamp to reopen the comment window.
      const launch = Date.parse(a.started_at);
      if (launch >= start && launch < until) {
        if (!rows.has(a.ad_id) || (previous && previous.identity !== identity)) conflicts.add(a.ad_id);
        if (previous?.end !== undefined && previous.end !== end) {
          conflicts.add(a.ad_id);
          if (!conflictingEnd || a.ad_id < conflictingEnd.ad_id) conflictingEnd = {
            ad_id: a.ad_id, known_end: new Date(previous.end).toISOString(),
            reported_end: end === undefined ? null : new Date(end).toISOString(),
          };
        }
      }
      known.set(a.ad_id, { identity, end: previous?.end ?? end });
    }
  }
  for (const a of rows.values()) {
    if (a.video_id) {
      const group = byVideo.get(a.video_id) ?? [];
      group.push(a);
      byVideo.set(a.video_id, group);
    }
    const launch = Date.parse(a.started_at);
    if (launch < start || launch >= until) continue;
    const counts = inventory[launch < split ? 0 : 1];
    const asset = a.video_id ? 'v:' + a.video_id : a.creative_id ? 'c:' + a.creative_id : 'copy:' + a.body_id;
    for (const claim of claims(a)) counts.set(claim, (counts.get(claim) ?? new Set()).add(asset));
  }
  const [before, now] = inventory;
  const gap = !s.complete || s.total !== rows.size ? 'FINISH_ALL_PAGES'
    : Date.parse(s.since) > start || Date.parse(s.observed_at) - until > day ? 'REFRESH_BOTH_WINDOWS'
    : conflicts.size ? 'RESOLVE_CHANGED_ARCHIVE_ROWS'
    : !before.size || !now.size ? 'NEED_RECOGNIZED_COPY_IN_BOTH_WINDOWS' : null;
  const added = gap ? [] : [...now.keys()].filter(c => !before.has(c)).sort();
  const rejected = { unmatched: 0, ambiguous: 0, outside_flight: 0, unrelated: 0 };
  const links = [];
  let outsideFlight;
  for (const c of s.comments) {
    if (disputed.has(c.comment_id)) { rejected.ambiguous++; continue; }
    const hits = c.video_id ? byVideo.get(c.video_id) : undefined;
    const a = c.ad_id ? rows.get(c.ad_id) : hits?.[0];
    if (!a || c.reply_origin?.[0] === 'unmatched' || (c.video_id && c.video_id !== a.video_id)) { rejected.unmatched++; continue; }
    if (!c.ad_id && hits?.length !== 1) { rejected.ambiguous++; continue; }
    const when = Date.parse(c.posted_at);
    const proof = { ad_id: a.ad_id, video_id: a.video_id ?? null, comment_id: c.comment_id,
      objection: c.objection, started_at: a.started_at, ended_at: a.ended_at ?? null,
      posted_at: c.posted_at, ...(c.reply_origin && { reply_origin: c.reply_origin }) };
    if (Date.parse(a.started_at) < split || when < Date.parse(a.started_at) || when >= until ||
      (a.ended_at && when >= Date.parse(a.ended_at))) {
      rejected.outside_flight++;
      outsideFlight ??= proof;
      continue;
    }
    const claim = claims(a).find(name => added.includes(name) && supportsAngle(name, c.objection));
    if (!claim) { rejected.unrelated++; continue; }
    links.push({ claim, ...proof });
  }
  const target = 'delivery_' + input.pilot?.delivery_days + 'd';
  links.sort((a, b) => Number(b.claim === target) - Number(a.claim === target) || a.comment_id.localeCompare(b.comment_id));
  const gate = testGate(input, s, new Set(links.map(l => l.claim)), gap);
  return {
    mode: 'archive', as_of: s.observed_at, status: gap ? 'INSUFFICIENT_EVIDENCE' : 'COMPARABLE',
    action: gate ? (gate.block ? 'HOLD_TEST_SPEND' : 'DELIVERY_TEST_ELIGIBLE') : gap ? 'RECAPTURE'
      : links.length ? 'REVIEW_NEW_CLAIM' : added.length ? 'COLLECT_FEEDBACK' : 'WATCH',
    advertiser_id: input.advertiser_id, region: input.region, gap,
    from: new Date(start).toISOString(), split: new Date(split).toISOString(), until: s.until,
    conflicting_ad: [...conflicts].sort()[0] ?? null, unique_ads: rows.size,
    ...(conflictingEnd && { conflicting_end: conflictingEnd }),
    conflicting_comment: [...disputed].sort()[0] ?? null,
    added_angles: gap ? null : { count: added.length, items: added.slice(0, 6) },
    direct_new_claim_link: links.length > 0, linked: links.length, focus: links[0] ?? null, rejected,
    ...(outsideFlight && { outside_flight_focus: outsideFlight }),
    movement: gap ? null : [...new Set([...(links[0] ? [links[0].claim] : []), ...added, ...[...before.keys()].sort()])]
      .slice(0, 5).map(claim => ({ claim, before: before.get(claim)?.size ?? 0, now: now.get(claim)?.size ?? 0 })),
    ...(gate && { test: gate }),
    ...(s.capacity_plan && { fulfillment: assessCapacity(s.capacity_plan, s, gap, added, split) }),
    limitation: 'Two half-open launch cohorts, not active inventory. Only recognized single-variant copy. Asset counts fall back to exact copy. No inference of stop, spend, conversion or cause.',
  };
}
