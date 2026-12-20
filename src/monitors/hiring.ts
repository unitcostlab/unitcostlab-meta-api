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
    jobs: boundedArray(z.strictObject({
      id: rawId, internal_job_id: rawId.nullable(), first_published: instant.nullish(), ...context,
    }), 1500),
  }).describe('Greenhouse jobs and meta.total for the same query. Use internal_job_id across posts. Null denotes a prospect post.'),
  z.strictObject({
    provider: z.literal('ashby'), board_id: id,
    jobs: boundedArray(z.strictObject({ id: rawId, isListed: z.boolean(), publishedAt: instant.nullish(), ...context }), 1500),
  }).describe('Public Ashby job projection. Only listed posts are counted. PublishedAt may be a republication.'),
]);
const sample = z.strictObject({
  observed_at: instant, ...scope, uei: uei.optional(),
  complete: z.boolean().describe('All pages of the same employer board and region were observed.'),
  job_ids: boundedArray(id, 500).optional().describe('Stable scoped IDs, mapped across reposts and migrations. Supply these or board.'),
  board: board.optional(),
}).refine(s => !!s.job_ids !== !!s.board, 'Supply exactly one of job_ids and board.');
const schema = z.strictObject({
  event: z.union([event, usaSpending, aviato]).transform((e): z.output<typeof event> => e),
  samples: boundedArray(sample, 64, 1),
});

type Role = { department: string | null; published: number | null };
type Inventory = {
  source: string; roles: Map<string, Role>; outside: Set<string>;
  duplicates: number; notListed: number;
};
type Sample = z.output<typeof sample>;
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

function analyze({ event, samples }: z.output<typeof schema>) {
  const local = event.occurred_on && new Intl.DateTimeFormat('fr-CA', {
    timeZone: event.time_zone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const trigger = event.occurred_at ? Date.parse(event.occurred_at) : 0;
  const side = (at: number) => local ? local.format(at).localeCompare(event.occurred_on!) : at - trigger;
  const excluded = { other_employer: 0, other_region: 0, incomplete: 0, at_event: 0 };
  const boards = new Map<number, Inventory | null>();
  let latestIncomplete = -Infinity, asOf = -Infinity;
  for (const s of samples) {
    const at = Date.parse(s.observed_at);
    asOf = Math.max(asOf, at);
    if (s.company_id !== event.company_id || s.employer_domain !== event.employer_domain ||
        (event.kind === 'federal_award' && s.uei !== event.uei)) {
      excluded.other_employer++;
    } else if (s.region !== event.region) {
      excluded.other_region++;
    } else if (!side(at)) {
      excluded.at_event++;
    } else {
      // The queue and the report must agree on missing pages, duplicated pages and partial region data.
      if (incomplete(s)) {
        latestIncomplete = Math.max(latestIncomplete, at);
        excluded.incomplete++;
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
  const times = [...boards.keys()].sort((a, b) => a - b);
  const pre = times.filter(t => side(t) < 0), post = times.filter(t => side(t) > 0);
  const before = pre.at(-1), after = post.at(-1);
  const baseline = before === undefined ? undefined : boards.get(before);
  const current = after === undefined ? undefined : boards.get(after);
  const summary = (t: number | undefined, board: Inventory | null | undefined) => t === undefined ? null : {
    observed_at: new Date(t).toISOString(), postings: board?.roles.size ?? null, source: board?.source ?? null,
    collapsed_posts: board?.duplicates ?? null, excluded_unlisted: board?.notListed ?? null,
  };
  const evidence = {
    event, as_of: new Date(asOf).toISOString(), excluded,
    coverage_gap: excluded.incomplete > 0 || [...boards.values()].includes(null) || !baseline || !current ||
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
      added: null, removed: null, net_postings: null,
    };
  }
  const added = [...current.roles.keys()].filter(key => !baseline.roles.has(key)).sort();
  const removed = [...baseline.roles.keys()].filter(key => !current.roles.has(key)).sort();
  const net = added.length - removed.length;
  const history = new Set<string>(), elsewhere = new Set<string>();
  const earliest = new Map<string, number>();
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
    if (history.has(key)) counts.returning++;
    else if (elsewhere.has(key)) counts.region_entered++;
    else if (published === undefined || !side(published)) counts.undated++;
    else if (side(published) > 0) { counts.published_after_event++; publishedAfter.add(key); }
    else counts.already_published++;
    change(role.department, 'added');
  }
  for (const key of removed) change(baseline.roles.get(key)!.department, 'removed');

  // Count sustained additions only across comparable observations at least 24 hours apart.
  const firstInRun = new Map<string, number>();
  let peak = -Infinity, firstIncrease: number | undefined;
  for (const t of post) {
    const b = boards.get(t);
    if (!b || b.source !== current.source) { firstInRun.clear(); continue; }
    const delta = b.roles.size - baseline.roles.size;
    peak = Math.max(peak, delta);
    if (delta > 0) firstIncrease ??= t;
    for (const key of firstInRun.keys()) if (!b.roles.has(key)) firstInRun.delete(key);
    for (const key of b.roles.keys()) if (!baseline.roles.has(key) && !firstInRun.has(key)) firstInRun.set(key, t);
  }
  const sustained = [...firstInRun].filter(([, t]) => after! - t >= 86_400_000);
  const sustainedNew = sustained.filter(([key]) => publishedAfter.has(key)).length;
  const stale = latestIncomplete > after!;
  const newlyObserved = added.length - counts.returning - counts.region_entered - counts.already_published;
  return {
    ...evidence, status: stale ? 'LAST_COMPLETE_ONLY' : 'COMPARABLE',
    action: stale ? 'REFRESH_BOARD' : net <= 0 ? 'NO_NET_EXPANSION' : !newlyObserved ? 'REVIEW_RELISTINGS' :
      sustainedNew ? 'REVIEW_EXPANSION' : 'VERIFY_NEW_OPENINGS',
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
