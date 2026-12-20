import { getDomain } from 'tldts';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { canonicalizeComparisonUrl } from '../core/text-extract.js';
import { defineMonitor } from './types.js';
import { archive, archiveChanges, disputedReplies, replyOrigin, supportsAngle } from './ads-archive.js';

const instant = z.string().max(40).datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)));
const id = z.string().trim().regex(/^[\w.:/-]{1,48}$/);
const tag = z.string().trim().toLowerCase().min(1).max(40).regex(/^[^\p{Cc}]+$/u);
const region = z.string().trim().toUpperCase().regex(/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/);
const domain = z.string().trim().max(253).toLowerCase().refine(value => {
  const host = normalizePublicDomain(value);
  return !/[/:?#]/.test(value) && !!host && !!getDomain(host, { allowPrivateDomains: true });
});
const landing = z.string().trim().max(384).refine(value => {
  const link = canonicalizeComparisonUrl(value);
  if (!link || link.canonicalUrl.length > 512 || !normalizePublicDomain(value)) return false;
  if (/(^|\.)(?:adstransparency\.google\.com|googleadservices\.com|doubleclick\.net)$/.test(link.host) ||
      (/^google\.[a-z.]+$/.test(link.host) && /^\/(?:url|aclk|pagead)(?:\/|$)/.test(link.path))) return false;
  return ![...new URL(value).searchParams.keys()].some(k => /^(?:token|signature|sig|access_token|x-amz-signature|email|api_key)$/i.test(k));
}, 'Supply the final public page without click redirects, transparency pages or credentials.');
const observation = {
  observed_at: instant,
  scope_id: id.optional().describe('Freeze source, route, language, location, device and filters under one scope ID. Start another job when any change.'),
  complete: z.boolean().describe('All pages in the configured scope were captured. Mark a missing page false.'),
  truncated: z.boolean().optional().describe('Set true if a cursor remains or a page was capped. Overrides complete.'),
};
const ad = z.strictObject({
  ad_id: id, video_id: id.optional(), landing_url: landing.optional(),
  creative_id: id.optional().describe('Stable asset fingerprint or creative ID shared by exact ad clones.'),
  angles: boundedArray(tag, 4).transform(tags => [...new Set(tags)]),
  status: z.enum(['active', 'inactive', 'stopped']).default('active'),
  started_at: instant.optional(), ended_at: instant.optional(),
});
// A caller can project a company_ads row without posting copy, account data
// or expiring media URLs. Only a verified video supplies video_id.
const epochSeconds = z.number().int().nonnegative().max(253_402_300_799).nullish().describe('Unix seconds.');
const metaAd = z.strictObject({
  id, pageId: id, active: z.boolean(), linkUrl: landing.nullish(),
  startDate: epochSeconds, endDate: epochSeconds,
  angles: ad.shape.angles, video_id: id.optional(), creative_id: id.optional(),
}).transform(a => ({
  pageId: a.pageId, ad_id: a.id, status: a.active ? 'active' as const : 'inactive' as const,
  angles: a.angles, video_id: a.video_id, creative_id: a.creative_id, landing_url: a.linkUrl ?? undefined,
  started_at: a.startDate == null ? undefined : new Date(a.startDate * 1000).toISOString(),
  ended_at: a.endDate == null ? undefined : new Date(a.endDate * 1000).toISOString(),
}));
const comment = z.strictObject({
  comment_id: id, objection: tag,
  object_ref: z.string().regex(/^[a-f0-9]{24}$/).optional(), reply_origin: replyOrigin.optional(),
  ad_id: id.optional(), video_id: id.optional().describe('Exact video ID, including the request ID for a single-video comment page.'),
  landing_url: landing.optional(), posted_at: instant.optional(),
});

// An overlapping page may repeat a record. Conflicting rows have no reliable order.
function consistentIds<T>(rows: T[], key: (row: T) => string) {
  const seen = new Map<string, string>();
  for (const row of rows) {
    const id = key(row);
    const value = JSON.stringify(row);
    if (seen.has(id) && seen.get(id) !== value) return false;
    seen.set(id, value);
  }
  return true;
}

const creativeSample = z.strictObject({
  ...observation, ads: boundedArray(z.union([ad, metaAd]), 32).describe('One advertiser only. Accepts selected AnyAPI facebook.company_ads fields plus angle tags.'),
  comments: boundedArray(comment, 48).default([]),
  native_account: z.literal(true).optional().describe('Authorized Meta account snapshot. Active denotes account status, not delivery.'),
  unconfirmed_comment_ids: boundedArray(z.string().regex(/^[a-f0-9]{24}$/), 48).optional(),
}).refine(s => {
  if (!s.native_account) return !s.unconfirmed_comment_ids && s.comments.every(c => !c.object_ref && !c.reply_origin);
  const ids = [...s.comments.map(c => c.comment_id), ...(s.unconfirmed_comment_ids ?? [])];
  return ids.length <= 48 && ids.length === new Set(ids).size && s.comments.every(c =>
    c.object_ref && c.reply_origin && c.reply_origin[0] !== 'unmatched' && c.posted_at && c.ad_id &&
    (c.reply_origin[0] !== 'video' || c.video_id));
}).refine(s => s.ads.every(a => (!a.started_at || Date.parse(a.started_at) <= Date.parse(s.observed_at)) &&
  (!a.started_at || !a.ended_at || Date.parse(a.started_at) <= Date.parse(a.ended_at)) &&
  (a.status !== 'stopped' || !a.ended_at || Date.parse(a.ended_at) <= Date.parse(s.observed_at))),
  'Check the observed start and stop dates.')
  .refine(s => consistentIds(s.ads, a => a.ad_id) && consistentIds(s.comments, c => c.comment_id),
    'Resolve inconsistent ad or comment IDs within the snapshot.');
const libraryAd = z.strictObject({
  advertiserId: id, creativeId: id, domain, firstShown: z.string().date(), lastShown: z.string().date(),
}).refine(a => a.firstShown <= a.lastShown, 'Invalid library date range.');
const result = z.strictObject({
  placement: z.enum(['sponsored', 'organic']), advertiser_id: id.optional(), landing_url: landing.optional(),
  library_ad: libraryAd.optional().describe('Optional Google Ads Transparency record for comparison only. Never a standalone keyword sighting.'),
}).refine(r => r.advertiser_id || r.landing_url, 'Supply a verifiable advertiser ID or landing URL.');
const slot = z.strictObject({
  page: z.number().int().min(1).max(10), blockPosition: z.enum(['top', 'middle', 'bottom', 'rhs']),
  position: z.number().int().min(1).max(100),
});
// Cloro result.ads[]. A SHOPPING_CARD has a Google click URL and no verified destination.
const cloroTextAd = slot.extend({ type: z.literal('RESULT'), url: landing, domain }).refine(row => {
  const host = normalizePublicDomain(row.url), advertised = normalizePublicDomain(row.domain);
  return host && advertised && (host === advertised || host.endsWith('.' + advertised));
}, 'Ad domain does not match the destination.').transform(({ url, page, blockPosition, position }) => ({
  placement: 'sponsored' as const, landing_url: url, advertiser_id: undefined, library_ad: undefined,
  slot: { page, blockPosition, position },
}));
const standard = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('creative'), platform: z.enum(['meta', 'google']), advertiser_id: id, region,
    samples: boundedArray(creativeSample, 64, 1).refine(samples => {
      const times = samples.filter(s => s.complete && !s.truncated).map(s => Date.parse(s.observed_at));
      return times.length === new Set(times).size;
    }, 'Consolidate pages into one complete snapshot per instant.'),
  }),
  z.strictObject({
    mode: z.literal('brand_search'), keyword: z.string().trim().min(1).max(64), region,
    owned_domains: boundedArray(domain, 16, 1),
    authorized_domains: boundedArray(domain, 32).default([]),
    authorized_advertiser_ids: boundedArray(id, 32).default([]),
    samples: boundedArray(z.strictObject({ ...observation, results: boundedArray(z.union([result, cloroTextAd]), 32)
      .describe('Explicit keyword placements or Cloro result.ads[] text ad fields. Exclude shopping redirects. An advertiser library alone cannot establish a keyword sighting.') }), 64, 1),
  }),
]).refine(({ samples }) => samples.every(s => s.scope_id === samples[0]!.scope_id),
  'Scope changed. Keep the same source, country, device and filters within a job.')
  .refine(input => input.mode !== 'creative' || input.samples.every(s =>
    s.native_account === input.samples[0]!.native_account && (!s.native_account || input.platform === 'meta') &&
    s.ads.every(a => !('pageId' in a) || (input.platform === 'meta' && a.pageId === input.advertiser_id))),
  'Each Meta row must belong to the requested page.');
const schema = z.union([standard, archive]);
type Input = z.output<typeof standard>;
type Ad = z.output<typeof ad>;

// Keep the total even when only a prefix of evidence fits the response.
function preview<T>(all: T[], budget: number) {
  const items: T[] = [];
  for (const item of all) {
    budget -= Buffer.byteLength(JSON.stringify(item)) + 1;
    if (budget < 0) break;
    items.push(item);
  }
  return { count: all.length, items };
}

function differentAsset(a: Ad, b: Ad) {
  return a.video_id !== b.video_id || a.creative_id !== b.creative_id ||
    a.angles.length !== b.angles.length || a.angles.some(angle => !b.angles.includes(angle));
}

function linkComments(active: Ad[], comments: z.output<typeof comment>[], observedAt: string, added: Set<string>,
  priorAsset: Map<string, { last: number; sharedVideo: boolean }>, after: number) {
  const links = new Map<string, { ad_id: string; angles: string[]; objection: string; comments: number }>();
  const matched = new Set<string>();
  const direct = new Set<string>();
  const origins = new Map<string, z.output<typeof comment>>();
  const basis = { direct: 0, landing_only: 0, ambiguous: 0, outside_window: 0, unlinked: 0 };
  const ads = active.map(a => ({ ...a, url: a.landing_url && canonicalizeComparisonUrl(a.landing_url)?.canonicalUrl }));
  for (const c of new Map(comments.map(c => [c.comment_id, c])).values()) {
    const url = c.landing_url && canonicalizeComparisonUrl(c.landing_url)?.canonicalUrl;
    const matches = ads.filter(a => (c.ad_id || c.video_id || url) &&
      (!c.ad_id || a.ad_id === c.ad_id) && (!c.video_id || a.video_id === c.video_id) && (!url || a.url === url));
    if (matches.length !== 1) {
      if (matches.length) basis.ambiguous++;
      else basis.unlinked++;
      continue;
    }
    const { ad_id, angles: claims, started_at } = matches[0]!;
    const angles = c.reply_origin ? claims.filter(claim => supportsAngle(claim, c.objection)) : claims;
    if (c.reply_origin && !angles.length) { basis.unlinked++; continue; }
    const old = priorAsset.get(ad_id);
    // After a creative change, an undated comment needs a video binding
    // that distinguishes the new asset from the old one.
    if (old && !c.posted_at && (!c.video_id || old.sharedVideo)) {
      basis.ambiguous++;
      continue;
    }
    if (c.posted_at && (Date.parse(c.posted_at) > Date.parse(observedAt) ||
        Date.parse(c.posted_at) <= Math.max(after, old?.last ?? -Infinity) ||
        (started_at && Date.parse(c.posted_at) < Date.parse(started_at)))) {
      basis.outside_window++;
      continue;
    }
    const key = ad_id + ' ' + c.objection;
    if (c.ad_id || c.video_id) {
      basis.direct++;
      direct.add(key);
      if (c.reply_origin && (!origins.has(key) || c.comment_id < origins.get(key)!.comment_id)) origins.set(key, c);
    } else basis.landing_only++;
    matched.add(ad_id);
    const link = links.get(key) ?? { ad_id, angles, objection: c.objection, comments: 0 };
    link.comments++;
    links.set(key, link);
  }
  const ranked = [...links.values()].sort((a, b) =>
    Number(b.angles.some(t => added.has(t))) - Number(a.angles.some(t => added.has(t))) ||
    Number(direct.has(b.ad_id + ' ' + b.objection)) - Number(direct.has(a.ad_id + ' ' + a.objection)) ||
    b.comments - a.comments || a.ad_id.localeCompare(b.ad_id) || a.objection.localeCompare(b.objection));
  const lead = ranked[0];
  const source = lead && origins.get(lead.ad_id + ' ' + lead.objection);
  return {
    ...(source && { reply_focus: { ad_id: source.ad_id, video_id: source.video_id ?? null, comment_id: source.comment_id,
      posted_at: source.posted_at, reply_origin: source.reply_origin } }),
    linked_objections: preview(ranked, 740), comment_evidence: basis,
    direct_new_claim_link: !!lead && direct.has(lead.ad_id + ' ' + lead.objection) && lead.angles.some(t => added.has(t)),
    unmatched_comments: basis.ambiguous + basis.unlinked + basis.outside_window,
    ads_without_comments: preview(active.filter(a => !matched.has(a.ad_id)).map(a => a.ad_id).sort(), 120),
  };
}

function countCreatives(active: Ad[]) {
  const counts = new Map<string, Set<string>>();
  for (const row of active) {
    const key = row.creative_id ? 'asset:' + row.creative_id : row.video_id ? 'video:' + row.video_id : 'ad:' + row.ad_id;
    for (const angle of row.angles) {
      const keys = counts.get(angle) ?? new Set<string>();
      counts.set(angle, keys.add(key));
    }
  }
  return counts;
}

function creativeChanges({ samples, ...scope }: Extract<Input, { mode: 'creative' }>) {
  const ordered = samples.toSorted((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  const full = ordered.filter(s => s.complete && !s.truncated);
  const latest = ordered.at(-1)!;
  const current = full.at(-1);
  const previous = full.at(-2);
  const coverage = {
    ...scope, as_of: latest.observed_at, incomplete_samples: ordered.length - full.length,
    compared_from: previous?.observed_at ?? null, last_complete: current?.observed_at ?? null,
    limitation: latest.native_account
      ? 'Authorized account status and a single target country. No proof of delivery, reach, conversion or a stop. Compare complete exports only.'
      : 'Only complete snapshots are compared. Absence cannot confirm a stop. Comment links require a unique match and do not establish ad performance.',
  };
  if (!current) return { ...coverage, status: 'INSUFFICIENT_EVIDENCE', action: 'RECAPTURE', added_angles: null, removed_angles: null };
  const byId = (sample: typeof current) => new Map(sample.ads.map(a => {
    const stopped = a.status === 'inactive' && a.ended_at && Date.parse(a.ended_at) <= Date.parse(sample.observed_at);
    return [a.ad_id, stopped ? { ...a, status: 'stopped' as const } : a] as const;
  }));
  const before = previous ? byId(previous) : new Map<string, Ad>();
  const now = byId(current);
  const active = [...now.values()].filter(a => a.status === 'active');
  const prior = [...before.values()].filter(a => a.status === 'active');
  const oldAngles = countCreatives(prior);
  const angles = countCreatives(active);
  const seen = new Map<string, Ad>();
  const priorAsset = new Map<string, { last: number; sharedVideo: boolean }>();
  const pastAngles = new Set<string>();
  // Prior to the baseline, even one positive row can disprove novelty.
  // After it, the row can still date an older creative without turning a
  // first sighting in the current window into a reappearance.
  for (const sample of ordered) {
    if (Date.parse(sample.observed_at) >= Date.parse(current.observed_at)) break;
    const historical = previous && Date.parse(sample.observed_at) <= Date.parse(previous.observed_at);
    for (const [id, row] of byId(sample)) {
      if (historical && row.status !== 'inactive') seen.set(id, row);
      if (historical && row.status === 'active') for (const angle of row.angles) pastAngles.add(angle);
      const currentAd = now.get(id);
      if (currentAd && differentAsset(row, currentAd)) {
        priorAsset.set(id, { last: Date.parse(sample.observed_at),
          sharedVideo: row.video_id === currentAd.video_id || !!priorAsset.get(id)?.sharedVideo });
      }
    }
  }
  const added = [...angles.keys()].filter(t => !oldAngles.has(t)).sort();
  const removed = [...oldAngles.keys()].filter(t => !angles.has(t)).sort();
  const movement = [...new Set([...angles.keys(), ...removed])].map(angle => {
    const before = oldAngles.get(angle)?.size ?? 0, now = angles.get(angle)?.size ?? 0;
    return { angle, before, now, change: before === 0 ? (pastAngles.has(angle) ? 'RETURNING' : 'NEW')
      : now === 0 ? 'ABSENT' : now > before ? 'EXPANDED' : 'CONTRACTED' };
  }).filter(row => row.now !== row.before).sort((a, b) =>
    (b.now - b.before) - (a.now - a.before) || a.angle.localeCompare(b.angle));
  const changes = { first_observed: 0, confirmed_new: 0, reappeared: 0, creative_changed: 0,
    not_observed: prior.filter(a => !now.has(a.ad_id)).length,
    confirmed_stopped: [...now.values()].filter(a => a.status === 'stopped' && seen.get(a.ad_id)?.status === 'active').length };
  if (previous) {
    for (const a of active) {
      const old = before.get(a.ad_id);
      if (old?.status === 'active') {
        if (differentAsset(a, old)) changes.creative_changed++;
      } else if (seen.has(a.ad_id)) changes.reappeared++;
      else if (a.started_at && Date.parse(a.started_at) > Date.parse(previous.observed_at)) changes.confirmed_new++;
      else changes.first_observed++;
    }
  }
  const novel = new Set(added.filter(t => !pastAngles.has(t)));
  const disputed = current.native_account ? disputedReplies(ordered) : new Set<string>();
  const comments = current.comments.filter(c => !disputed.has(c.comment_id));
  const feedback = linkComments(active, comments, current.observed_at,
    previous && (!current.native_account || current === latest) ? novel : new Set(), priorAsset,
    current.native_account && previous ? Date.parse(previous.observed_at) : -Infinity);
  const action = latest !== current ? 'RECAPTURE' : !previous ? 'ESTABLISH_BASELINE'
    : feedback.direct_new_claim_link ? 'REVIEW_NEW_CLAIM' : novel.size ? 'COLLECT_FEEDBACK'
      : added.length ? 'RETURNING_ANGLE' : movement.length ? 'REVIEW_CREATIVE_MIX' : 'WATCH';
  return {
    ...coverage, action, status: latest !== current ? 'LAST_COMPLETE_ONLY' : previous ? 'COMPARABLE' : 'BASELINE',
    active_ads: active.length, changes,
    inactive_unconfirmed: [...now.values()].filter(a => a.status === 'inactive').length,
    added_angles: previous ? preview(added, 210) : null,
    removed_angles: previous ? preview(removed, 210) : null,
    creative_counts_by_angle: previous ? preview(movement, 480) : null,
    ...(current.native_account && { conflicting_comment: [...disputed].sort()[0] ?? null }),
    ...feedback,
  };
}

function brandSearch(input: Extract<Input, { mode: 'brand_search' }>) {
  const allowed = new Set(input.authorized_advertiser_ids);
  const owned = input.owned_domains.map(d => normalizePublicDomain(d)!);
  const authorized = input.authorized_domains.map(d => normalizePublicDomain(d)!);
  const matches = (host: string, domains: string[]) => domains.some(d => host === d || host.endsWith('.' + d));
  const observed = new Map<string, { domain: string | null; advertiser_id: string | null; example_url: string | null;
    library_creative_to_check?: string; example_slot?: z.output<typeof slot>;
    hours: Set<number>; days: Set<number>; first_seen: string; last_seen: string }>();
  const hours = new Set<number>(), days = new Set<number>();
  let unmatchedLibrary = 0;
  const excluded = { incomplete_samples: 0, organic: 0, owned: 0, authorized: 0 };
  const ordered = input.samples.toSorted((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  for (const sample of ordered) {
    if (!sample.complete || sample.truncated) { excluded.incomplete_samples++; continue; }
    const hour = Math.floor(Date.parse(sample.observed_at) / 3_600_000);
    const day = Math.floor(hour / 24);
    hours.add(hour);
    days.add(day);
    for (const r of sample.results) {
      if (r.placement === 'organic') { excluded.organic++; continue; }
      const host = r.landing_url ? normalizePublicDomain(r.landing_url) : null;
      if (host && matches(host, owned)) { excluded.owned++; continue; }
      if ((host && matches(host, authorized)) || (r.advertiser_id && allowed.has(r.advertiser_id))) {
        excluded.authorized++;
        continue;
      }
      // Separate sellers on the same marketplace. Never infer an advertiser
      // ID for an anonymous result just because the domains match.
      const key = r.advertiser_id ? 'id:' + r.advertiser_id : 'host:' + host;
      const hit = observed.get(key) ?? {
        domain: host, advertiser_id: r.advertiser_id ?? null, example_url: null,
        hours: new Set<number>(), days: new Set<number>(), first_seen: sample.observed_at, last_seen: sample.observed_at,
      };
      let usePage = !hit.example_url;
      const check = r.library_ad;
      if (check) {
        const date = sample.observed_at.slice(0, 10);
        const destination = normalizePublicDomain(check.domain)!;
        if (r.advertiser_id === check.advertiserId && host && matches(host, [destination]) &&
            check.firstShown <= date && date <= check.lastShown) {
          // Keep the library reference and its actual destination together
          // even if the same advertiser has used several different domains.
          hit.library_creative_to_check = check.creativeId;
          usePage = true;
        } else unmatchedLibrary++;
      }
      hit.hours.add(hour);
      hit.days.add(day);
      if (usePage && r.landing_url) {
        hit.domain = host;
        hit.example_url = canonicalizeComparisonUrl(r.landing_url)!.canonicalUrl;
        if ('slot' in r) hit.example_slot = r.slot;
        else delete hit.example_slot;
      }
      hit.last_seen = sample.observed_at;
      observed.set(key, hit);
    }
  }
  const elapsed = (hit: { first_seen: string; last_seen: string }) => Date.parse(hit.last_seen) - Date.parse(hit.first_seen);
  const recurring = [...observed.values()].filter(hit => hit.hours.size >= 2).sort((a, b) =>
    Number(elapsed(b) >= 86_400_000) - Number(elapsed(a) >= 86_400_000) ||
    b.days.size - a.days.size || b.hours.size - a.hours.size ||
    (a.advertiser_id ?? a.domain!).localeCompare(b.advertiser_id ?? b.domain!));
  const repeated = recurring.map(({ hours, days, ...hit }) => ({ ...hit, distinct_hours: hours.size }));
  const sustained = recurring.filter(r => elapsed(r) >= 86_400_000).length;
  const latest = ordered.at(-1)!;
  return {
    mode: input.mode, region: input.region, keyword: input.keyword, as_of: latest.observed_at, excluded,
    action: !latest.complete || latest.truncated ? 'RECAPTURE' : sustained ? 'CHECK_PARTNER' : 'RESAMPLE_SPONSORED',
    unmatched_library_rows: unmatchedLibrary,
    status: excluded.incomplete_samples === ordered.length ? 'INSUFFICIENT_EVIDENCE' : repeated.length ? 'REVIEW' : 'NO_REPEAT_OBSERVED',
    repeated: preview(repeated, 1750), single_window_count: observed.size - repeated.length,
    coverage: { complete_utc_hours: hours.size, complete_utc_days: days.size,
      spanning_24h: sustained,
      lead_days_seen: recurring[0]?.days.size ?? 0 },
    limitation: 'Group sponsored results by advertiser ID, otherwise by host. A domain is only a lead. Two UTC hours can be minutes apart. No inference of bid terms or infringement.',
  };
}

export const ads = defineMonitor({
  slug: 'competitor-ad-angle-tracker',
  title: 'Competitor ad angles and brand search',
  audience: 'Creative strategists and brand search teams',
  description: 'Compare the last two complete ad inventories by claim and distinct asset (creative, video, then ad ID). Audit linked objections or rank recurring sponsored search results after partner exclusions.',
  credits: 8,
  schema,
  analyze: input => input.mode === 'archive' ? archiveChanges(input) : input.mode === 'creative' ? creativeChanges(input) : brandSearch(input),
  scenarios: [
    { id: 'B016', title: 'Which angles changed and which comments can be linked?', input: {
      mode: 'creative', platform: 'meta', advertiser_id: 'page-7', region: 'US',
      samples: [
        { observed_at: '2026-05-01T12:00:00Z', complete: true, comments: [], ads: [
          { ad_id: 'a', status: 'active', video_id: 'v1', angles: ['free shipping'] },
        ] },
        { observed_at: '2026-05-04T12:00:00Z', complete: false, ads: [], comments: [] },
        { observed_at: '2026-05-08T12:00:00Z', complete: true, ads: [
          { ad_id: 'a', status: 'active', video_id: 'v2', angles: ['two-day delivery'] },
          { ad_id: 'b', status: 'active', landing_url: 'https://shop.example/kit', angles: ['bundle'] },
        ], comments: [
          { comment_id: 'c1', video_id: 'v2', objection: 'late arrival' },
          { comment_id: 'c2', video_id: 'unrelated', objection: 'size' },
        ] },
      ],
    } },
    { id: 'B091', title: 'Which non-owned domains recurred after excluding authorized partners?', input: {
      mode: 'brand_search', keyword: 'Sample Loom', region: 'GB', owned_domains: ['loom.example'],
      authorized_domains: ['dealer.example'], authorized_advertiser_ids: ['agency-12'],
      samples: [
        { observed_at: '2026-05-01T09:00:00Z', complete: true, results: [
          { placement: 'sponsored', landing_url: 'https://shop.loom.example/' },
          { placement: 'sponsored', landing_url: 'https://dealer.example/sale' },
          { placement: 'sponsored', landing_url: 'https://compare.example/loom' },
          { placement: 'sponsored', landing_url: 'https://once.example/' },
        ] },
        { observed_at: '2026-05-02T09:00:00Z', complete: true, results: [
          { placement: 'sponsored', landing_url: 'https://compare.example/new' },
          { placement: 'sponsored', landing_url: 'https://dealer.example/offer' },
          { placement: 'sponsored', advertiser_id: 'agency-12', landing_url: 'https://agency.example/' },
          { placement: 'organic', landing_url: 'https://once.example/' },
        ] },
      ],
    } },
  ],
});
