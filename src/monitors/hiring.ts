import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { incomplete } from './contracts.js';
import { defineMonitor } from './types.js';

const instant = z.string().max(40).datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const id = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,95}$/);
const uei = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{12}$/);
const scope = {
  company_id: id.describe('Stable legal entity ID, not the parent group name.'),
  employer_domain: z.string().trim().max(253).toLowerCase().refine(v => normalizePublicDomain(v) === v,
    'Use the canonical employer domain.'),
  region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/)
    .describe('Same geographic filter on every board. For awards use the place of performance.'),
};
const zone = z.string().max(64).refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}, 'Use an IANA time zone.');
const clock = {
  occurred_at: instant.optional().describe('Exact event instant with offset, if known.'),
  occurred_on: z.string().date().optional().describe('Announcement or signing date when the time is unknown. Excludes the entire local event day.'),
  time_zone: zone.optional().describe('Required for date-only events.'),
};
const event = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('funding'), funding_id: id, ...clock, ...scope }),
  z.strictObject({ kind: z.literal('federal_award'), contract_id: id, uei, ...clock, ...scope }),
]).refine(e => e.occurred_at ? !e.occurred_on && !e.time_zone : !!e.occurred_on && !!e.time_zone,
  'Choose occurred_at or occurred_on with time_zone.');
// Keep only the fields used for a join. Never save award documents, applicants or job descriptions.
const usaSpending = z.strictObject({
  kind: z.literal('federal_award'), company_id: scope.company_id, employer_domain: scope.employer_domain,
  time_zone: zone,
  usaspending: z.strictObject({
    piid: id, date_signed: z.string().date(), recipient: z.strictObject({ recipient_uei: uei }),
    place_of_performance: z.strictObject({ location_country_code: z.literal('USA'), state_code: z.string().regex(/^[A-Z]{2}$/) }),
  }).describe('USAspending /api/v2/awards/{id}/ projection. Use the award recipient, not its parent or mailing address.'),
}).transform(({ usaspending: a, ...e }) => ({
  ...e, contract_id: a.piid, occurred_on: a.date_signed, uei: a.recipient.recipient_uei,
  region: 'US-' + a.place_of_performance.state_code,
}));
const rawId = z.union([z.number().int().positive().safe(), id]).transform(String);
const aviato = z.strictObject({
  kind: z.literal('funding'), ...scope,
  aviato: z.strictObject({
    roundId: rawId, announcedUtc: z.number().int().min(1).max(253402300799),
  }).describe('AnyAPI aviato_funding_rounds projection for the verified employer domain. UTC epoch seconds, no investor data.'),
}).transform(({ aviato: round, ...e }) => ({
  ...e, funding_id: round.roundId, occurred_at: new Date(round.announcedUtc * 1000).toISOString(),
}));
const context = {
  department: z.string().trim().min(1).max(60).optional(),
  regions: boundedArray(scope.region, 20, 1).optional()
    .describe('Verified work regions. Omit on every row only if all postings were already filtered to the sample region.'),
};
const board = z.discriminatedUnion('provider', [
  z.strictObject({
    provider: z.literal('greenhouse'), board_id: id, total: z.number().int().nonnegative().safe(),
    award_observation: z.strictObject({
      piid: id, recipient_uei: uei, signed_on: z.string().date(), region: scope.region,
      award_id: z.string().regex(/^CONT_AWD_[A-Za-z0-9._-]{1,231}$/).optional(),
      retrieved_at: instant.optional(),
      cdx_digest: z.string().regex(/^[A-Z2-7]{32}$/).optional(),
      ads: boundedArray(z.strictObject({
        post_id: rawId, first_seen_at: instant, last_seen_at: instant, first_missing_at: instant.optional(),
      }), 500),
    }).optional().describe('Public board and optional authorized ad sightings. First missing is not an unpublish time.'),
    jobs: boundedArray(z.strictObject({
      id: rawId, internal_job_id: rawId.nullable(), first_published: instant.nullish(), ...context,
    }), 1500),
  }).describe('Greenhouse jobs and meta.total for the same query. Use internal_job_id across posts. Null denotes a prospect post.'),
  z.strictObject({
    provider: z.literal('ashby'), board_id: id,
    jobs: boundedArray(z.strictObject({ id: rawId, isListed: z.boolean(), publishedAt: instant.nullish(), ...context }), 1500),
  }).describe('Public Ashby job projection. Only listed posts are counted. PublishedAt may be a republication.'),
]);
// A complete posting audit export can reconstruct the pre-event board. A current
// list with first-publication dates alone cannot say which positions closed.
const history = z.strictObject({
  board_id: id, covered_from: instant, total: z.number().int().min(0).max(500),
  posts: boundedArray(z.strictObject({
    id: rawId, internal_job_id: rawId, listed_at: instant, unlisted_at: instant.nullable(),
    department: context.department, regions: boundedArray(scope.region, 20, 1),
  }), 500),
}).describe('Authorized full listing intervals, including closed and relisted posts and every region. Null end means still listed. No applicant data.');
const sample = z.strictObject({
  observed_at: instant, ...scope, uei: uei.optional(),
  complete: z.boolean().describe('All pages of the same employer board and region were observed.'),
  job_ids: boundedArray(id, 500).optional().describe('Stable scoped IDs, mapped across reposts and migrations. Supply these or board.'),
  board: board.optional(),
  posting_history: history.optional(),
}).superRefine((s, ctx) => {
  if ([s.job_ids, s.board, s.posting_history].filter(Boolean).length !== 1) {
    ctx.addIssue({ code: 'custom', message: 'Supply exactly one of job_ids, board or posting_history.' });
  }
  if (s.board?.provider === 'greenhouse' && s.board.award_observation) {
    for (const ad of s.board.award_observation.ads) {
      const seen = Date.parse(ad.last_seen_at), missing = ad.first_missing_at && Date.parse(ad.first_missing_at);
      if (Date.parse(ad.first_seen_at) > seen || seen > Date.parse(s.observed_at) ||
          (typeof missing === 'number' && (missing <= seen || missing > Date.parse(s.observed_at)))) {
        ctx.addIssue({ code: 'custom', path: ['board', 'award_observation'], message: 'Invalid observation times.' });
        break;
      }
    }
  }
  const h = s.posting_history;
  if (!h) return;
  const until = Date.parse(s.observed_at), start = Date.parse(h.covered_from);
  if (start > until || (s.complete && h.total !== h.posts.length)) {
    ctx.addIssue({ code: 'custom', path: ['posting_history'], message: 'Invalid audit interval or incomplete row count.' });
  }
  const prior = new Map<string, { key: string; end: number }>();
  for (const p of h.posts.toSorted((a, b) => Date.parse(a.listed_at) - Date.parse(b.listed_at))) {
    const from = Date.parse(p.listed_at), to = p.unlisted_at ? Date.parse(p.unlisted_at) : Infinity;
    const last = prior.get(p.id);
    if (from > until || from >= to || (p.unlisted_at && to > until) ||
        (last && (last.key !== p.internal_job_id || last.end > from))) {
      ctx.addIssue({ code: 'custom', path: ['posting_history', 'posts'], message: 'Invalid dates, overlapping post or reassigned post ID.' });
      break;
    }
    prior.set(p.id, { key: p.internal_job_id, end: to });
  }
});
const money = z.number().int().min(0).max(1_000_000_000);
const currency = z.string().regex(/^[A-Z]{3}$/);
const leadOrder = z.strictObject({
  budget_minor: money, currency,
  quote: z.strictObject({
    quote_id: id, board_id: id, ...scope, uei: uei.optional(), event_id: id,
    basis: z.enum(['continuous_listing', 'repeated_observations']).optional()
      .describe('Public snapshots can satisfy only a quote explicitly accepting observed net growth.'),
    issued_at: instant, expires_at: instant, currency, fee_minor: money,
    lines: boundedArray(z.strictObject({ job_id: id, amount_minor: money.min(1) }), 200, 1),
  }),
}).describe('Selectable job-level lead quote, one nonrefundable line per internal role plus one order fee. No contact data.');
const qualification = z.strictObject({
  min_sustained_net: z.number().int().min(1).max(1500),
  department: z.string().trim().min(1).max(60).optional(),
  board_id: id.optional(), lead_order: leadOrder.optional(),
  decision_at: instant.optional().describe('Use a dated decision cutoff for live allocation. Defaults to the matching board time.'),
  max_gap_hours: z.number().int().min(24).max(168).default(48),
}).describe('Minimum sustained new roles after subtracting removed roles, before allocating sales effort.');
const schema = z.strictObject({
  event: z.union([event, usaSpending, aviato]).transform((e): z.output<typeof event> => e),
  qualification: qualification.optional(),
  samples: boundedArray(sample, 64, 1),
});

type Role = { department: string | null; published: number | null };
type Inventory = {
  source: string; roles: Map<string, Role>; outside: Set<string>;
  duplicates: number; notListed: number;
  runs?: Map<string, number>;
};
type Sample = z.output<typeof sample>;
function priceLeads(order: z.output<typeof leadOrder>, event: z.output<typeof schema>['event'],
  board: string, decision: number | null, verified: Set<string>, minimum: number, net: number, blocked: string | null) {
  const q = order.quote;
  const hold = (reason: string) => ({ action: 'HOLD', reason, quote_id: q.quote_id, commit_minor: 0 });
  if (blocked) return hold(blocked);
  if (decision === null) return hold('DECISION_TIME_REQUIRED');
  if (!board.startsWith('history:') && q.basis !== 'repeated_observations') return hold('NEED_CONTINUOUS_LISTING_HISTORY');
  if (board === 'normalized' || board.slice(board.indexOf(':') + 1) !== q.board_id ||
    q.company_id !== event.company_id || q.employer_domain !== event.employer_domain || q.region !== event.region ||
    (event.kind === 'federal_award' ? q.uei !== event.uei || q.event_id !== event.contract_id : q.event_id !== event.funding_id)) {
    return hold('QUOTE_SCOPE_MISMATCH');
  }
  if (q.currency !== order.currency) return hold('QUOTE_CURRENCY_MISMATCH');
  if (Date.parse(q.issued_at) > decision || decision >= Date.parse(q.expires_at)) return hold('QUOTE_OUTSIDE_WINDOW');
  const prices = new Map<string, number>();
  for (const line of q.lines) {
    const prior = prices.get(line.job_id);
    if (prior && prior !== line.amount_minor) return hold('CONFLICTING_QUOTE_LINE');
    prices.set(line.job_id, line.amount_minor);
  }
  const usable = [...prices].filter(([key]) => verified.has(key)).sort(([a, x], [b, y]) => x - y || a.localeCompare(b));
  const cap = Math.max(0, Math.min(usable.length, net));
  if (cap < minimum) return { ...hold('NEED_QUALIFIED_QUOTED_ROLES'), missing_roles: minimum - cap };
  const selected = usable.slice(0, minimum);
  const cost = selected.reduce((sum, [, price]) => sum + price, q.fee_minor);
  const excess = Math.max(0, cost - order.budget_minor);
  return {
    quote_id: q.quote_id, currency: q.currency, expires_at: q.expires_at, minimum_cost_minor: cost,
    action: excess ? 'HOLD' : 'APPROVE_MINIMUM_LEAD_ORDER', reason: excess ? 'OVER_BUDGET' : null,
    commit_minor: excess ? 0 : cost, required_discount_minor: excess, max_justified_units: cap,
    basis: board.startsWith('history:') ? 'LISTING_LEDGER' : 'REPEATED_OBSERVATIONS_ONLY',
    quoted_eligible: usable.length, excluded_lines: q.lines.length - usable.length,
    job_ids: selected.map(([key]) => key),
  };
}

function inventory(s: Sample): Inventory | 'CONFLICT' {
  const roles = new Map<string, Role>();
  const outside = new Set<string>();
  const b = s.board;
  if (!b) {
    const ids = s.job_ids!;
    for (const key of ids) roles.set(key, { department: null, published: null });
    return { roles, source: 'normalized', outside, duplicates: ids.length - roles.size, notListed: 0 };
  }
  const observed = Date.parse(s.observed_at);
  let notListed = 0, duplicates = 0;
  for (const job of b.jobs) {
    if (('isListed' in job && !job.isListed) || ('internal_job_id' in job && !job.internal_job_id)) {
      notListed++;
      continue;
    }
    const key = 'internal_job_id' in job ? job.internal_job_id! : job.id;
    if (job.regions && !job.regions.includes(s.region)) { outside.add(key); continue; }
    const stamp = 'internal_job_id' in job ? job.first_published : job.publishedAt;
    const published = stamp ? Date.parse(stamp) : null;
    if (published !== null && published > observed) return 'CONFLICT';
    const prior = roles.get(key);
    if (prior) {
      duplicates++;
      if (prior.department && job.department && prior.department !== job.department) return 'CONFLICT';
      prior.department ??= job.department ?? null;
      prior.published = prior.published === null || published === null ? null : Math.min(prior.published, published);
    } else roles.set(key, { department: job.department ?? null, published });
  }
  return { roles, source: b.provider + ':' + b.board_id, outside, duplicates, notListed };
}

function sameBoard(a: Inventory, b: Inventory) {
  if (a.source !== b.source || a.roles.size !== b.roles.size || a.outside.size !== b.outside.size) return false;
  for (const [key, role] of a.roles) {
    const other = b.roles.get(key);
    if (!other || role.published !== other.published || role.department !== other.department) return false;
  }
  for (const key of a.outside) if (!b.outside.has(key)) return false;
  return true;
}

// Re-exporting a ledger may close an open interval or append a later posting.
// Its earlier prefix must still reproduce every previously delivered interval.
function auditPrefix(h: z.output<typeof history>, through: number) {
  const rows: string[] = [];
  for (const p of h.posts) {
    const from = Date.parse(p.listed_at);
    if (from > through) continue;
    const end = p.unlisted_at && Date.parse(p.unlisted_at);
    rows.push(JSON.stringify([p.id, p.internal_job_id, from, typeof end === 'number' && end <= through ? end : null,
      p.department, [...new Set(p.regions)].sort()]));
  }
  return JSON.stringify([h.board_id, Date.parse(h.covered_from), rows.sort()]);
}

// Half-open [listed, unlisted) intervals. Merge concurrent ads for a job but
// reset its tenure on an actual closure, even a short one between observations.
function reconstruct(h: z.output<typeof history>, region: string, at: number, before: number,
  prior: Set<string>, elsewhere: Set<string>, earliest: Map<string, number>, department?: string): Inventory | null {
  const roles = new Map<string, Role>(), outside = new Set<string>(), runs = new Map<string, number>();
  const ends = new Map<string, number>(), firstLocal = new Map<string, number>();
  let duplicates = 0;
  for (const p of h.posts.toSorted((a, b) => Date.parse(a.listed_at) - Date.parse(b.listed_at))) {
    const key = p.internal_job_id;
    const from = Date.parse(p.listed_at), to = p.unlisted_at ? Date.parse(p.unlisted_at) : Infinity;
    if (from > at) break;
    const inside = p.regions.includes(region);
    if (from <= before) (inside ? prior : elsewhere).add(key);
    earliest.set(key, Math.min(earliest.get(key) ?? Infinity, from));
    if (!inside) {
      if (from <= (firstLocal.get(key) ?? Infinity)) elsewhere.add(key);
      if (to > at) outside.add(key);
      continue;
    }
    if (!firstLocal.has(key)) firstLocal.set(key, from);
    if (!department || p.department === department) {
      const end = ends.get(key) ?? -Infinity;
      if (from > end) runs.set(key, Math.max(from, Date.parse(h.covered_from)));
      ends.set(key, Math.max(end, to));
    }
    if (to <= at) continue;
    const other = roles.get(key);
    if (other) {
      if (other.department && p.department && other.department !== p.department) return null;
      other.department ??= p.department ?? null;
      duplicates++;
    } else roles.set(key, { department: p.department ?? null, published: from });
  }
  return { roles, outside, source: 'history:' + h.board_id, duplicates, notListed: 0, runs };
}

// Compare public board originals at their actual observation times. A gap is
// bounded by a positive and a negative sighting. Neither is a closing instant.
function publicObservations(rows: Sample[], event: z.output<typeof schema>['event'],
  qualification: z.output<typeof schema>['qualification'], side: (at: number) => number, maxGap: number) {
  const byPost = new Map<string, string>(), prior = new Set<string>(), elsewhere = new Set<string>();
  const seen = new Map<string, number>(), last = new Map<string, number>();
  const absent = new Map<string, { last_seen_at: string; first_absent_at: string }>();
  let issue: string | null = null;
  const ordered = rows.toSorted((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  const publicRows = ordered.filter(s => s.board?.provider === 'greenhouse' && s.board.award_observation);
  const newest = publicRows.at(-1);
  const candidates = new Set<string>();
  const iso = (ms: number) => new Date(ms).toISOString();
  const day = 86_400_000;
  for (const s of ordered) {
    const b = s.board;
    if (b?.provider !== 'greenhouse') continue;
    for (const j of b.jobs) if (j.internal_job_id) {
      const post = JSON.stringify([b.board_id, j.id]);
      if (byPost.has(post) && byPost.get(post) !== j.internal_job_id) issue = 'POST_ID_REASSIGNED';
      byPost.set(post, j.internal_job_id);
    }
  }
  if (!newest) return { issue, prior, elsewhere, report: null };
  const asOf = Date.parse(newest.observed_at), boardId = newest.board!.board_id;
  const retrieval = Math.max(asOf, ...publicRows.map(s => s.board?.provider === 'greenhouse' &&
    s.board.award_observation?.retrieved_at ? Date.parse(s.board.award_observation.retrieved_at) : 0));
  const decision = qualification?.decision_at ? Date.parse(qualification.decision_at) : retrieval;
  const awardIds = new Set<string>(), archive: { observed_at: string; cdx_digest: string }[] = [];
  if (decision < retrieval) issue = 'BOARD_AFTER_CUTOFF';
  if (publicRows.length !== ordered.length || decision < asOf || decision - asOf > maxGap) {
    issue = decision < asOf ? 'BOARD_AFTER_CUTOFF' : decision - asOf > maxGap ? 'REFRESH_BOARD' : 'MIXED_BOARD_EVIDENCE';
  }
  let unmapped = 0, previous: number | undefined;
  for (const s of publicRows) {
    const b = s.board!;
    if (b.provider !== 'greenhouse') continue;
    const at = Date.parse(s.observed_at), proof = b.award_observation!;
    if (proof.award_id) awardIds.add(proof.award_id);
    if (proof.retrieved_at && Date.parse(proof.retrieved_at) < at) issue = 'INVALID_RECEIPT_TIME';
    if (proof.cdx_digest) archive.push({ observed_at: s.observed_at, cdx_digest: proof.cdx_digest });
    if (event.kind !== 'federal_award' || proof.piid !== event.contract_id || proof.signed_on !== event.occurred_on ||
        proof.recipient_uei !== event.uei || proof.region !== event.region || awardIds.size > 1 ||
        (proof.award_id && !proof.award_id.startsWith('CONT_AWD_' + proof.piid + '_'))) issue = 'AWARD_MISMATCH';
    if (b.board_id !== boardId || (qualification?.board_id && qualification.board_id !== boardId)) issue = 'BOARD_ID_MISMATCH';
    if (incomplete(s)) { issue = 'INCOMPLETE_BOARD'; continue; }
    if (previous === at) issue = 'CONFLICTING_SNAPSHOTS';
    const live = new Set<string>();
    const byAd = new Map(b.jobs.map(j => [j.id, j]));
    const localDates = new Map<string, number>(), otherDates = new Map<string, number>();
    for (const j of b.jobs) if (j.internal_job_id) {
      const dates = j.regions?.includes(event.region) ? localDates : otherDates;
      const published = j.first_published ? Date.parse(j.first_published) : -Infinity;
      dates.set(j.internal_job_id, Math.min(published, dates.get(j.internal_job_id) ?? Infinity));
    }
    // A simultaneous multi-state opening is one role. Classify moves before
    // visiting individual ads so provider ordering cannot change the purchase.
    for (const [key, elsewhereAt] of otherDates) {
      if (!last.has(key) && (!Number.isFinite(elsewhereAt) || elsewhereAt < (localDates.get(key) ?? Infinity))) elsewhere.add(key);
    }
    if (previous !== undefined && at - previous > maxGap) seen.clear();
    previous = at;
    for (const job of b.jobs) {
      const key = job.internal_job_id;
      if (!key) continue;
      if (!job.regions?.length) { issue = 'REGION_MISSING'; continue; }
      if (!job.regions.includes(event.region)) continue;
      live.add(key);
      if (side(at) <= 0 || (job.first_published && side(Date.parse(job.first_published)) <= 0)) prior.add(key);
      if (absent.has(key)) { prior.add(key); absent.delete(key); }
      last.set(key, at);
      const published = job.first_published && Date.parse(job.first_published);
      if (typeof published !== 'number' || published > at ||
          (qualification?.department && job.department !== qualification.department)) continue;
      if (!seen.has(key) || published > seen.get(key)!) seen.set(key, at);
      if (s === newest && side(published) > 0) candidates.add(key);
    }
    for (const [key, t] of last) if (!live.has(key) && !absent.has(key)) {
      absent.set(key, { last_seen_at: iso(t), first_absent_at: iso(at) });
      seen.delete(key);
    }
    for (const ad of proof.ads) {
      const key = byPost.get(JSON.stringify([b.board_id, ad.post_id]));
      const from = Date.parse(ad.first_seen_at);
      if (!key) { unmapped++; continue; }
      const post = byAd.get(ad.post_id);
      if (side(from) <= 0 || ad.first_missing_at ||
          (post?.first_published && from < Date.parse(post.first_published))) prior.add(key);
      // Ad sightings can corroborate the very same active ad for review.
      // They never manufacture a full-board snapshot or start a paid net test.
      if (post?.first_published && from >= Date.parse(post.first_published) &&
          (!qualification?.department || qualification.department === post.department) &&
          !ad.first_missing_at && at - from <= maxGap) seen.set(key, Math.min(from, seen.get(key) ?? at));
    }
  }
  if (unmapped) issue = 'UNMAPPED_AD_HISTORY';
  const ids = [...candidates].filter(k => !prior.has(k) && !elsewhere.has(k)).sort();
  const repeated = ids.filter(k => asOf - (seen.get(k) ?? asOf) >= day);
  const report = {
    board_id: boardId, continuous_listing_verified: false, captures: publicRows.length,
    evidence_available_at: iso(retrieval), award_id: [...awardIds][0] ?? null, archive: archive.slice(-4),
    action: !issue && ids.length ? 'VERIFY_CURRENT_POSTS_ONLY' : 'HOLD', issue, unmapped_ads: unmapped,
    candidate_ids: ids.slice(0, 8), repeat_seen_ids: repeated.slice(0, 8),
    departures: [...absent].sort(([a], [b]) => a.localeCompare(b)).slice(0, 8)
      .map(([job_id, interval]) => ({ job_id, ...interval })),
  };
  return { issue, prior, elsewhere, report };
}

function analyze({ event, samples, qualification }: z.output<typeof schema>) {
  const local = event.occurred_on && new Intl.DateTimeFormat('fr-CA', {
    timeZone: event.time_zone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const trigger = event.occurred_at ? Date.parse(event.occurred_at) : 0;
  const side = (at: number) => local ? local.format(at).localeCompare(event.occurred_on!) : at - trigger;
  const day = 86_400_000;
  // Locate the first local instant of the signing day without assuming a fixed UTC offset.
  let boundary = trigger;
  if (local) {
    let low = Date.parse(event.occurred_on!) - day, high = low + 2 * day;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (side(mid) < 0) low = mid;
      else high = mid;
    }
    boundary = high;
  }
  const maxGap = (qualification?.max_gap_hours ?? 168) * 3_600_000;
  const history = new Set<string>(), elsewhere = new Set<string>();
  const earliest = new Map<string, number>();
  const excluded = { other_employer: 0, other_region: 0, incomplete: 0, at_event: 0 };
  const boards = new Map<number, Inventory | null>();
  const gaps = new Set<number>();
  let latestIncomplete = -Infinity, asOf = -Infinity;
  const audits: Sample[] = [];
  const matched: Sample[] = [];
  for (const s of samples) {
    const at = Date.parse(s.observed_at);
    asOf = Math.max(asOf, at);
    if (s.company_id !== event.company_id || s.employer_domain !== event.employer_domain ||
        (event.kind === 'federal_award' && s.uei !== event.uei)) {
      excluded.other_employer++;
    } else if (s.region !== event.region) {
      excluded.other_region++;
    } else if (!side(at)) {
      matched.push(s);
      excluded.at_event++;
    } else {
      matched.push(s);
      // The queue and the report must agree on missing pages, duplicated pages and partial region data.
      if (incomplete(s)) {
        latestIncomplete = Math.max(latestIncomplete, at);
        gaps.add(at);
        excluded.incomplete++;
        continue;
      }
      if (s.posting_history) {
        audits.push(s);
        continue;
      }
      const next = inventory(s);
      const prior = boards.get(at);
      if (next === 'CONFLICT' || prior === null || (prior && !sameBoard(prior, next))) boards.set(at, null);
      else {
        next.duplicates = Math.max(next.duplicates, prior?.duplicates ?? 0);
        next.notListed = Math.max(next.notListed, prior?.notListed ?? 0);
        boards.set(at, next);
      }
    }
  }
  audits.sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  const audit = audits.at(-1);
  if (audit?.posting_history) {
    const h = audit.posting_history, at = Date.parse(audit.observed_at);
    const mixed = audits.some((entry, i) => {
      if (!i) return false;
      const prev = audits[i - 1]!, through = Date.parse(prev.observed_at);
      return auditPrefix(prev.posting_history!, through) !== auditPrefix(entry.posting_history!, through);
    });
    if (boards.size || mixed) {
      // Never mix a reconstructed interval and a different board snapshot.
      boards.clear();
      boards.set(boundary - 1, null);
      boards.set(at, null);
    } else {
      if (Date.parse(h.covered_from) < boundary && at >= boundary) {
        boards.set(boundary - 1, reconstruct(h, event.region, boundary - 1, boundary - 1, history, elsewhere, earliest));
      }
      boards.set(at, reconstruct(h, event.region, at, boundary - 1, history, elsewhere, earliest, qualification?.department));
    }
  }
  const times = [...boards.keys()].sort((a, b) => a - b);
  const pre = times.filter(t => side(t) < 0), post = times.filter(t => side(t) > 0);
  const before = pre.at(-1), after = post.at(-1);
  const baseline = before === undefined ? undefined : boards.get(before);
  const current = after === undefined ? undefined : boards.get(after);
  const observed = publicObservations(matched, event, qualification, side, maxGap);
  for (const key of observed.prior) history.add(key);
  for (const key of observed.elsewhere) elsewhere.add(key);
  const summary = (t: number | undefined, board: Inventory | null | undefined) => t === undefined ? null : {
    observed_at: new Date(t).toISOString(), postings: board?.roles.size ?? null, source: board?.source ?? null,
    collapsed_posts: board?.duplicates ?? null, excluded_unlisted: board?.notListed ?? null,
  };
  const evidence = {
    event, as_of: new Date(asOf).toISOString(), excluded,
    ...(observed.report && { public_observations: observed.report }),
    ...(audit?.posting_history ? { audit: { covered_from: audit.posting_history.covered_from,
      intervals: audit.posting_history.posts.length, baseline: baseline ? 'RECONSTRUCTED_AT_EVENT_START_MINUS_1MS' : null } } : {}),
    coverage_gap: !!observed.issue || excluded.incomplete > 0 || [...boards.values()].includes(null) || !baseline || !current ||
      baseline.source !== current.source,
    before: summary(before, baseline), after: summary(after, current),
    limitation: 'Observed openings only. First publication can be a repost. No inference of hires, a freeze or event causality.',
  };
  if (!baseline || !current || baseline.source !== current.source) {
    const conflict = baseline === null || current === null;
    return {
      ...evidence,
      status: conflict ? 'CONFLICTING_SNAPSHOTS' : baseline && current ? 'BOARD_CHANGED' : 'INSUFFICIENT_EVIDENCE',
      action: conflict ? 'RESOLVE_CONFLICT' : baseline && current ? 'MAP_STABLE_IDS' :
        !baseline ? 'SUPPLY_COMPLETE_BASELINE' : 'REFRESH_BOARD',
      qualification: { action: 'HOLD', qualified_net: null, required: conflict ? 'RESOLVE_CONFLICT' : !baseline
        ? 'FULL_BOARD_BEFORE_EVENT_OR_COMPLETE_POSTING_HISTORY' : !current ? 'FULL_BOARD_AFTER_EVENT' : 'SAME_BOARD' },
      ...(qualification?.lead_order && { lead_purchase: { action: 'HOLD', reason: 'NEED_COMPARABLE_BOARD', commit_minor: 0 } }),
      added: null, removed: null, net_postings: null,
    };
  }
  const added = [...current.roles.keys()].filter(key => !baseline.roles.has(key)).sort();
  const removed = [...baseline.roles.keys()].filter(key => !current.roles.has(key)).sort();
  const net = added.length - removed.length;
  for (const t of times) {
    const b = boards.get(t);
    if (b?.source !== current.source) continue;
    const prior = t <= before!;
    if (prior) for (const key of b.outside) elsewhere.add(key);
    for (const [key, role] of b.roles) {
      if (prior) history.add(key);
      if (role.published !== null) earliest.set(key, Math.min(earliest.get(key) ?? Infinity, role.published));
    }
  }
  const counts = { returning: 0, region_entered: 0, published_after_event: 0, already_published: 0, undated: 0 };
  const publishedAfter = new Set<string>();
  const reasons = new Map<string, string>();
  const departments = new Map<string, { department: string; added: number; removed: number }>();
  function change(department: string | null, type: 'added' | 'removed') {
    if (!department) return;
    const row = departments.get(department) ?? { department, added: 0, removed: 0 };
    row[type]++;
    departments.set(department, row);
  }
  for (const key of added) {
    const role = current.roles.get(key)!;
    const published = earliest.get(key);
    const reason = history.has(key) ? 'returning' : elsewhere.has(key) ? 'region_entered'
      : published === undefined || !side(published) ? 'undated'
      : side(published) > 0 ? 'published_after_event' : 'already_published';
    reasons.set(key, reason);
    counts[reason]++;
    if (reason === 'published_after_event') publishedAfter.add(key);
    change(role.department, 'added');
  }
  for (const key of removed) change(baseline.roles.get(key)!.department, 'removed');

  // Count sustained additions only across comparable observations at least 24 hours apart.
  const firstInRun = new Map<string, number>();
  const priorDepartment = new Map<string, string | null>();
  let peak = -Infinity, firstIncrease: number | undefined, previous: number | undefined;
  for (const t of [...new Set([...post, ...gaps])].sort((a, b) => a - b)) {
    if (t > after! || side(t) <= 0) continue;
    if (gaps.has(t) || (previous !== undefined && t - previous > maxGap)) firstInRun.clear();
    const b = boards.get(t);
    if (!b || b.source !== current.source) { firstInRun.clear(); continue; }
    previous = t;
    const delta = b.roles.size - baseline.roles.size;
    peak = Math.max(peak, delta);
    if (delta > 0) firstIncrease ??= t;
    for (const key of firstInRun.keys()) if (!b.roles.has(key)) firstInRun.delete(key);
    for (const [key, role] of b.roles) if (!baseline.roles.has(key)) {
      const from = firstInRun.get(key);
      // A later publication can represent a relisting. Never backdate its
      // 24-hour observation window to an older, undated or different-department post.
      if (from === undefined || (role.published !== null && role.published > from) ||
          (qualification?.department && priorDepartment.get(key) !== role.department)) {
        firstInRun.set(key, b.runs?.get(key) ?? t);
      }
      priorDepartment.set(key, role.department);
    }
  }
  const sustained = [...firstInRun].filter(([, t]) => after! - t >= day);
  const sustainedNew = sustained.filter(([key]) => publishedAfter.has(key)).length;
  const decision = qualification?.decision_at ? Date.parse(qualification.decision_at) : after!;
  const stale = latestIncomplete >= after! || decision - after! > maxGap || decision < after!;
  const newlyObserved = added.length - counts.returning - counts.region_entered - counts.already_published;
  const dept = qualification?.department;
  const threshold = qualification?.min_sustained_net ?? 1;
  const scoped = (role: Role) => !dept || role.department === dept;
  const missingDepartment = dept && [...baseline.roles.values(), ...current.roles.values()].some(r => !r.department);
  const losses = [...baseline.roles].filter(([k, r]) => scoped(r) &&
    (!current.roles.has(k) || !scoped(current.roles.get(k)!))).map(([key]) => key).sort();
  const verified = new Set(sustained.filter(([key]) => publishedAfter.has(key) && scoped(current.roles.get(key)!))
    .map(([key]) => key).sort());
  // Returning, relocated and undated posts cannot offset a closure when deciding
  // whether observed growth alone meets a spending threshold.
  const qualified = verified.size - losses.length;
  const needed = Math.max(0, threshold - qualified);
  const candidates = added.filter(k => !verified.has(k) && publishedAfter.has(k) && scoped(current.roles.get(k)!))
    .map(k => ({ id: k, at: firstInRun.get(k)! + day })).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const recheck = needed > 0 ? candidates[needed - 1]?.at : undefined;
  const blocked = observed.issue ?? (decision < after! ? 'BOARD_AFTER_CUTOFF' : stale ? 'REFRESH_BOARD'
    : qualification?.board_id && (current.source === 'normalized' ||
      current.source.slice(current.source.indexOf(':') + 1) !== qualification.board_id) ? 'BOARD_ID_MISMATCH'
    : audit?.posting_history && boundary - Date.parse(audit.posting_history.covered_from) < day ? 'NEED_PRIOR_DAY_HISTORY'
    : boundary - before! > maxGap ? 'STALE_BASELINE' : missingDepartment ? 'DEPARTMENT_MISSING'
    : gaps.has(before!) ? 'BASELINE_COVERAGE_CONFLICT' : null);
  const eligible = !blocked && !needed;
  return {
    ...evidence, status: stale ? 'LAST_COMPLETE_ONLY' : 'COMPARABLE',
    ...(qualification?.lead_order && { lead_purchase: priceLeads(qualification.lead_order, event, current.source,
      qualification.decision_at ? decision : null, verified, threshold, qualified, blocked ??
        (qualification.lead_order.quote.basis === 'repeated_observations' && !audit && !observed.report
          ? 'NEED_PUBLIC_BOARD_ORIGINALS' : null)) }),
    action: stale ? 'REFRESH_BOARD' : net <= 0 ? 'NO_NET_EXPANSION' : !newlyObserved ? 'REVIEW_RELISTINGS' :
      eligible ? 'REVIEW_EXPANSION' : 'VERIFY_NEW_OPENINGS',
    qualification: {
      action: eligible ? (qualification ? 'ALLOCATE_ACCOUNT_REVIEW' : 'REVIEW_EVIDENCE') : 'HOLD',
      required: blocked ?? (eligible ? null : recheck ? 'RECHECK_SAME_IDS' : 'MORE_DATED_NET_OPENINGS'),
      threshold, department: dept ?? null, max_gap_hours: maxGap / 3_600_000,
      sustained_dated: verified.size, removed: losses.length, qualified_net: blocked ? null : qualified,
      additional_needed: blocked ? null : needed,
      earliest_recheck_at: !blocked && recheck ? new Date(recheck).toISOString() : null,
      recheck_ids: blocked ? [] : candidates.slice(0, Math.min(needed, 8)).map(c => c.id),
      qualified_ids: [...verified].slice(0, 8), removed_ids: losses.slice(0, 8),
      additions: added.slice(0, 10).map(key => ({
        id: key, reason: reasons.get(key)!, first_listed_at: earliest.has(key) ? new Date(earliest.get(key)!).toISOString() : null,
        run_start: new Date(firstInRun.get(key)!).toISOString(), qualified: !blocked && verified.has(key),
      })), omitted_additions: Math.max(0, added.length - 10),
    },
    added: added.length, removed: removed.length, net_postings: net,
    added_id_examples: added.slice(0, 5), removed_id_examples: removed.slice(0, 5),
    additions: counts, moved_out_of_region: removed.filter(key => current.outside.has(key)).length,
    trend: {
      peak_net_postings: peak, first_increase_at: firstIncrease === undefined ? null : new Date(firstIncrease).toISOString(),
      hours_to_first_observed_increase: firstIncrease === undefined || !event.occurred_at ? null :
        Math.round((firstIncrease - trigger) / 36_000) / 100,
      sustained_additions_24h: sustained.length, sustained_published_after_event: sustainedNew,
      net_change_pct: baseline.roles.size ? Math.round(net * 1000 / baseline.roles.size) / 10 : null,
    },
    department_changes: [...departments.values()].sort((a, b) =>
      (b.added - b.removed) - (a.added - a.removed) || a.department.localeCompare(b.department)).slice(0, 5),
  };
}

const funded = { company_id: 'company-17', employer_domain: 'orbit.example', region: 'US-WA' };
const recipient = { company_id: 'company-32', employer_domain: 'field.example', region: 'US-VA', uei: 'M4NT9Q8J7K2P' };

export const hiring = defineMonitor({
  slug: 'funded-hiring-velocity-monitor', title: 'Post-funding and federal award hiring monitor',
  audience: 'Sales intelligence and government contracting teams',
  description: 'Track net openings, returning roles, regional moves and sustained additions after funding or an award. Supply authorized Greenhouse or Ashby field projections or stable scoped job IDs.',
  credits: 8, schema, analyze,
  scenarios: [
    {
      id: 'B009', title: 'Compare openings after a funding round without counting duplicates or a subsidiary',
      input: {
        event: { ...funded, kind: 'funding', funding_id: 'round-08', occurred_at: '2026-05-03T09:00:00-07:00' },
        samples: [
          { ...funded, observed_at: '2026-05-02T18:00:00Z', complete: true, job_ids: ['R1', 'R2'] },
          { ...funded, observed_at: '2026-05-04T18:00:00Z', complete: false, job_ids: [] },
          { ...funded, observed_at: '2026-05-05T18:00:00Z', complete: true, job_ids: ['R2', 'R2', 'R3', 'R4'] },
          { ...funded, company_id: 'subsidiary-1', observed_at: '2026-05-06T18:00:00Z', complete: true, job_ids: ['S1'] },
        ],
      },
    },
    {
      id: 'B010', title: 'Check award recipient openings in the contract performance region',
      input: {
        event: {
          kind: 'federal_award', company_id: recipient.company_id, employer_domain: recipient.employer_domain,
          time_zone: 'America/New_York', usaspending: {
            piid: 'DEMO-26-04', date_signed: '2026-06-12', recipient: { recipient_uei: recipient.uei },
            place_of_performance: { location_country_code: 'USA', state_code: 'VA' },
          },
        },
        samples: [
          { ...recipient, observed_at: '2026-06-11T18:00:00Z', complete: true, board: {
            provider: 'greenhouse', board_id: 'field', total: 1, jobs: [{ id: 101, internal_job_id: 'A1' }],
          } },
          { ...recipient, observed_at: '2026-06-13T18:00:00Z', complete: true, board: {
            provider: 'greenhouse', board_id: 'field', total: 3, jobs: [
              { id: 101, internal_job_id: 'A1' }, { id: 102, internal_job_id: 'A1' },
              { id: 103, internal_job_id: 'A2', first_published: '2026-06-13T14:00:00Z', department: 'Operations' },
            ],
          } },
          { ...recipient, region: 'US-MD', observed_at: '2026-06-14T18:00:00Z', complete: true, job_ids: ['B1'] },
          { ...recipient, uei: 'N4NT9Q8J7K2P', observed_at: '2026-06-15T18:00:00Z', complete: true, job_ids: [] },
        ],
      },
    },
  ],
});
