import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { daysBetweenIsoDates, subtractDaysFromIsoDate } from '../core/temporal-rules.js';
import { defineMonitor } from './types.js';

const instant = z.string().max(40).datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const id = z.string().trim().regex(/^[A-Za-z0-9._-]{1,48}$/);
const cik = z.string().regex(/^(?!0+$)\d{1,10}$/).transform(v => v.padStart(10, '0'));
const accession = z.string().regex(/^\d{10}-\d{2}-\d{6}$/);
const quarter = z.string().regex(/^\d{4}-Q[1-4]$/);
const subject = z.union([
  z.strictObject({ event_id: id, event_date: z.string().date() }),
  z.strictObject({ fiscal_quarter: quarter.nullable().describe('Issuer fiscal year and quarter, or null if unknown.') }),
]);
const form = z.string().trim().toUpperCase().regex(/^[A-Z0-9 ./_-]{1,24}$/);
const items = z.string().max(200);
const identity = {
  cik, subject, corrects_accession: accession.optional().describe('Explicit link to the original accession.'),
};
const filing = z.union([
  z.strictObject({
    ...identity, accession, accepted_at: instant.nullish(), form: form.optional(), items: items.optional(),
    report_date: z.string().date().nullish(),
  }).describe('Supply only verified subject matches. Without form, earnings eligibility is caller-attested.'),
  z.strictObject({
    ...identity, accessionNumber: accession, acceptanceDateTime: instant.nullish(), form,
    items: items.optional(), reportDate: z.string().date().nullish(),
  }).describe('SEC submissions filings.recent projection. Supply issuer CIK and actual fiscal quarter separately.')
    .transform(({ accessionNumber, acceptanceDateTime, reportDate, ...f }) => ({
      ...f, accession: accessionNumber, accepted_at: acceptanceDateTime, report_date: reportDate,
    })),
]).refine(f => f.corrects_accession !== f.accession, 'A filing cannot correct itself.');
const article = z.strictObject({
  cik, subject, article_id: id,
  origin_id: id.describe('ID of the original article, shared by all syndicated copies.'),
  published_at: instant.nullish(), accession: accession.optional(),
});
const peerQuarter = { cik, fiscal_quarter: quarter };
const drift = z.number().int().min(0).max(366).optional();
const estimate = z.union([
  z.strictObject({
    ...peerQuarter, expected_date: z.string().date(), source: z.enum(['issuer', 'calendar', 'model']).optional(), max_drift_days: drift,
  }),
  z.strictObject({
    ...peerQuarter, report_date: z.string().date(), date_status: z.literal('estimated'), max_drift_days: drift,
  }).describe('DefiLlama earnings calendar estimates only. Resolve ticker to verified CIK and fiscal quarter first.')
    .transform(({ cik, fiscal_quarter, report_date, max_drift_days }) => ({
      cik, fiscal_quarter, expected_date: report_date, max_drift_days, source: 'model' as const,
    })),
]);
const sample = z.strictObject({
  observed_at: instant, coverage_complete: z.boolean().optional().describe('False for truncated or missing source coverage.'),
  news: boundedArray(article, 32).default([]),
  filings: boundedArray(filing, 32).default([]),
  calendar: boundedArray(estimate, 32).default([]),
}).refine(s => {
  const at = Date.parse(s.observed_at);
  return s.news.every(n => !n.published_at || Date.parse(n.published_at) <= at) &&
    s.filings.every(f => !f.accepted_at || Date.parse(f.accepted_at) <= at);
}, 'News and SEC acceptance times must not postdate the snapshot.');
const schema = z.strictObject({
  ciks: boundedArray(cik, 32, 1).describe('Issuer or peer group to monitor.'),
  time_zone: z.string().max(64).refine(zone => {
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; }
  }, 'Use an IANA time zone for calendar dates.'),
  freshness_hours: z.number().int().min(1).max(168).default(24),
  samples: boundedArray(sample, 64, 1),
});

type Filing = z.output<typeof filing>;
type Article = z.output<typeof article>;
type Input = z.output<typeof schema>;

function topic({ cik, subject }: Filing | Article) {
  return 'event_date' in subject ? [cik, subject.event_date, subject.event_id].join('/')
    : cik + '/' + subject.fiscal_quarter;
}

function timing(article: Article | undefined, filing: Filing | undefined, hours: number) {
  if (!article?.published_at || !filing?.accepted_at) return 'UNKNOWN';
  const delay = Date.parse(article.published_at) - Date.parse(filing.accepted_at);
  if (delay < 0) return 'BEFORE_FILING';
  return delay > hours * 3_600_000 ? 'STALE_REHASH' : 'FRESH_FILING';
}

// An 8-K on an unrelated item (or a quarterly insider filing) cannot start the earnings clock.
// Never infer a fiscal quarter from the SEC filing date or the calendar quarter.
function eligible(f: Filing) {
  const base = f.form?.replace(/\/A$/, '');
  if ('event_id' in f.subject) {
    return base !== '8-K' || !f.report_date || f.report_date === f.subject.event_date;
  }
  if (!f.subject.fiscal_quarter) return false;
  if (!base) return true;
  if (base === '8-K') return (f.items ?? '').split(/[,;\s]+/).includes('2.02');
  return ['10-Q', '10-K', '20-F', '40-F'].includes(base);
}

function indexFilings(samples: Input['samples'], issuers: Set<string>) {
  const records = new Map<string, Filing>();
  const conflicts = new Set<string>();
  const fiscalPeriods = new Map<string, string>();
  for (const s of samples) for (const f of s.filings) {
    if (!issuers.has(f.cik)) continue;
    const accessionKey = f.cik + '/' + f.accession;
    if ('fiscal_quarter' in f.subject && f.subject.fiscal_quarter) {
      const previous = fiscalPeriods.get(accessionKey);
      if (previous && previous !== f.subject.fiscal_quarter) conflicts.add(accessionKey);
      fiscalPeriods.set(accessionKey, f.subject.fiscal_quarter);
    }
    const key = topic(f) + '/' + f.accession;
    const prior = records.get(key);
    if (prior && ((prior.accepted_at && f.accepted_at && Date.parse(prior.accepted_at) !== Date.parse(f.accepted_at)) ||
        prior.corrects_accession !== f.corrects_accession || (prior.form && f.form && prior.form !== f.form) ||
        (prior.report_date && f.report_date && prior.report_date !== f.report_date) ||
        (prior.items && f.items && prior.items !== f.items))) {
      conflicts.add(accessionKey);
    }
    records.set(key, prior ? {
      ...prior, accepted_at: prior.accepted_at ?? f.accepted_at, form: prior.form ?? f.form,
      items: prior.items || f.items, report_date: prior.report_date ?? f.report_date,
    } : f);
  }
  const originals = new Map<string, Map<string, Filing>>();
  const amendments = new Map<string, Filing>();
  const corrections = new Map<string, Filing>();
  let unlinked = 0, excluded = 0;
  for (const [ref, f] of records) {
    if (conflicts.has(f.cik + '/' + f.accession)) continue;
    if (!eligible(f)) { excluded++; continue; }
    if (f.corrects_accession) {
      amendments.set(ref, f);
    } else if (f.form?.endsWith('/A')) {
      unlinked++;
    } else {
      const key = topic(f);
      const group = originals.get(key) ?? new Map<string, Filing>();
      group.set(f.accession, f);
      originals.set(key, group);
    }
  }
  // Resolve after indexing. Only an explicit, chronological link to the same issuer and topic counts.
  for (const [ref, f] of amendments) {
    const key = topic(f);
    const root = originals.get(key)?.get(f.corrects_accession!);
    if (!root || (root.accepted_at && f.accepted_at && Date.parse(f.accepted_at) < Date.parse(root.accepted_at))) {
      amendments.delete(ref);
      unlinked++;
      continue;
    }
    const link = key + '/' + root.accession;
    const prior = corrections.get(link);
    if (!prior || (f.accepted_at && (!prior.accepted_at || Date.parse(f.accepted_at) > Date.parse(prior.accepted_at)))) {
      corrections.set(link, f);
    }
  }
  const earnings = new Map<string, Filing>();
  const unambiguous = new Set<string>();
  for (const [key, rows] of originals) {
    let typed = true;
    for (const row of rows.values()) {
      if (!row.form || !row.accepted_at) typed = false;
      if (!('fiscal_quarter' in row.subject) || !row.accepted_at) continue;
      const first = earnings.get(key);
      if (!first || Date.parse(row.accepted_at) < Date.parse(first.accepted_at!) ||
          (Date.parse(row.accepted_at) === Date.parse(first.accepted_at!) && row.accession < first.accession)) {
        earnings.set(key, row);
      }
    }
    if (typed && earnings.has(key)) unambiguous.add(key);
  }
  return { originals, amendments, corrections, earnings, unambiguous, unlinked, conflicts: conflicts.size, excluded };
}
type FilingIndex = ReturnType<typeof indexFilings>;

function analyzeNews(samples: Input['samples'], issuers: Set<string>, hours: number, index: FilingIndex) {
  const { originals, amendments, corrections, unlinked } = index;
  const stories = new Map<string, Map<string, Article>>();
  const inconsistent = new Set<string>();
  for (const s of samples) for (const n of s.news) {
    if (!issuers.has(n.cik)) continue;
    const key = topic(n) + '/' + n.origin_id;
    const copies = stories.get(key) ?? new Map<string, Article>();
    const prior = copies.get(n.article_id);
    if (prior && ((prior.published_at && n.published_at && Date.parse(prior.published_at) !== Date.parse(n.published_at)) ||
        (prior.accession && n.accession && prior.accession !== n.accession))) inconsistent.add(key);
    copies.set(n.article_id, prior ? {
      ...prior, published_at: prior.published_at ?? n.published_at, accession: prior.accession ?? n.accession,
    } : n);
    stories.set(key, copies);
  }

  let reposts = 0, unverified = 0;
  const reports = [...stories].map(([storyKey, copies]) => {
    const articles = [...copies.values()];
    const conflict = inconsistent.has(storyKey);
    // An undated copy makes the last publication unknowable. Keep the original clock separate.
    const latest = !conflict && articles.every(n => n.published_at) ? articles.reduce((a, b) => {
      const diff = Date.parse(b.published_at!) - Date.parse(a.published_at!);
      return diff > 0 || (!diff && b.article_id < a.article_id) ? b : a;
    }) : undefined;
    const { cik, subject, origin_id } = articles[0]!;
    const origin = conflict ? undefined : copies.get(origin_id);
    const key = topic(articles[0]!);
    const filings = originals.get(key);
    const references = new Set(articles.flatMap(n => n.accession
      ? [amendments.get(key + '/' + n.accession)?.corrects_accession ?? n.accession] : []));
    // Never rescue a mismatched accession by falling back to another filing on the same day.
    let original: Filing | undefined;
    if (references.size === 1) original = filings?.get([...references][0]!);
    else if (!references.size && filings?.size === 1) original = filings.values().next().value;
    else if (!references.size && index.unambiguous.has(key)) {
      // A results 8-K and subsequent 10-Q can both be valid. Only earnings have a first-release clock.
      original = index.earnings.get(key);
    }
    if (conflict) original = undefined;
    const correction = original && corrections.get(key + '/' + original.accession);
    const cited = (n?: Article) => {
      if (!original || !n) return undefined;
      return n.accession ? amendments.get(key + '/' + n.accession) ?? original : original;
    };
    const latestFiling = cited(latest);
    const latestTiming = timing(latest, latestFiling, hours);
    const first = index.earnings.get(key);
    const lag = latest?.published_at && latestFiling?.accepted_at
      ? (Date.parse(latest.published_at) - Date.parse(latestFiling.accepted_at)) / 1000 : null;
    const syndicated = copies.size - Number(copies.has(origin_id));
    const action = conflict ? 'CHECK_CONFLICT' : !original ? 'VERIFY_SOURCE' : correction ? 'REVIEW_CORRECTION'
      : latestTiming === 'UNKNOWN' ? 'CHECK_TIMESTAMPS' : latestTiming === 'BEFORE_FILING' ? 'REVIEW_LATER_DISCLOSURE'
      : latestTiming === 'STALE_REHASH' ? 'SUPPRESS_STALE_ALERT' : latest?.article_id !== origin_id ? 'SUPPRESS_REPOST'
      : first && first.accession !== original.accession ? 'REVIEW_FOLLOW_UP' : 'REVIEW_ORIGINAL';
    reposts += syndicated;
    if (!original) unverified++;
    return {
      cik, subject, origin_id, reposts: syndicated, latest_article_id: latest?.article_id ?? null,
      origin_published_at: origin?.published_at ?? null, origin_timing: timing(origin, cited(origin), hours),
      published_at: latest?.published_at ?? null, timing: latestTiming, lag_seconds: lag, action,
      timing_accession: latestFiling?.accession ?? null,
      disclosure: !original ? 'UNVERIFIED' : correction ? 'CORRECTED' : 'MATCHED',
      accession: original?.accession ?? null, accepted_at: original?.accepted_at ?? null,
      form: original?.form ?? null,
      ...(first && original && first.accession !== original.accession
        ? { first_earnings_accession: first.accession, first_earnings_at: first.accepted_at } : {}),
      correction: correction ? { accession: correction.accession, accepted_at: correction.accepted_at ?? null } : null,
    };
  });
  const priority = reports.length <= 4 ? reports : reports.sort((a, b) =>
    Number(!!b.correction) - Number(!!a.correction) ||
    Date.parse(b.published_at ?? b.accepted_at ?? '1970-01-01') - Date.parse(a.published_at ?? a.accepted_at ?? '1970-01-01') ||
    a.origin_id.localeCompare(b.origin_id));
  return {
    unique_stories: reports.length, reposts, unverified, unlinked_corrections: unlinked, freshness_hours: hours,
    conflicting_stories: inconsistent.size, conflicting_filings: index.conflicts, excluded_filings: index.excluded,
    stories: priority.slice(0, 4), omitted_stories: Math.max(0, reports.length - 4),
  };
}

type Estimate = z.output<typeof estimate>;

// Higher-authority guidance survives a later model estimate. Resolve same-instant conflicts
// before counting changes so changing row order cannot create a revision or a successful prediction.
function forecastHistory(samples: Input['samples'], issuers: Set<string>, index: FilingIndex, day: (ms: number) => string) {
  const ranks = { issuer: 3, calendar: 2, model: 1 };
  type Candidate = { rank: number; entry: Estimate | null };
  const forecasts = new Map<string, Candidate & { initial?: string; revised: boolean }>();
  const ignored = new Set<string>();
  let i = 0;
  while (i < samples.length) {
    const at = Date.parse(samples[i]!.observed_at);
    const batch = new Map<string, Candidate>();
    const observedDay = day(at);
    while (i < samples.length && Date.parse(samples[i]!.observed_at) === at) {
      for (const e of samples[i++]!.calendar) {
        if (!issuers.has(e.cik)) continue;
        const key = e.cik + '/' + e.fiscal_quarter;
        const actual = index.earnings.get(key);
        if ((actual?.accepted_at && at >= Date.parse(actual.accepted_at)) || e.expected_date < observedDay) {
          ignored.add(key);
          continue;
        }
        const rank = ranks[e.source ?? 'calendar'];
        const same = batch.get(key);
        if (!same || rank > same.rank) batch.set(key, { rank, entry: e });
        else if (rank === same.rank && same.entry) {
          if (same.entry.expected_date !== e.expected_date) same.entry = null;
          else if ((e.max_drift_days ?? -1) > (same.entry.max_drift_days ?? -1)) same.entry = e;
        }
      }
    }
    for (const [key, proposal] of batch) {
      const prev = forecasts.get(key);
      if (prev && prev.rank > proposal.rank) continue;
      const initial = prev?.initial ?? proposal.entry?.expected_date;
      const revised = !!prev?.revised || (!!proposal.entry && initial !== proposal.entry.expected_date);
      forecasts.set(key, { ...proposal, initial, revised });
    }
  }
  return { forecasts, ignored: ignored.size };
}

// Sweep interval boundaries, not every day in every model range. Count distinct issuers,
// including when several of one issuer's forecast windows overlap.
function possibleWindows(rows: { cik: string; expected_date: string; earliest?: string; latest?: string }[], today: string) {
  if (!rows.some(r => r.earliest)) return [];
  const edges = new Map<string, { cik: string; delta: number; estimatedRange: boolean }[]>();
  function edge(date: string, cik: string, delta: number, estimatedRange: boolean) {
    const changes = edges.get(date) ?? [];
    changes.push({ cik, delta, estimatedRange });
    edges.set(date, changes);
  }
  for (const row of rows) {
    const start = row.earliest ?? row.expected_date, end = row.latest ?? row.expected_date;
    if (end < today) continue;
    edge(start < today ? today : start, row.cik, 1, !!row.earliest);
    edge(subtractDaysFromIsoDate(end, -1), row.cik, -1, !!row.earliest);
  }
  const active = new Map<string, number>();
  const windows = [];
  let ranges = 0, from = today;
  for (const boundary of [...edges.keys()].sort()) {
    if (ranges && active.size > 1 && boundary > from) {
      windows.push({ from, through: subtractDaysFromIsoDate(boundary, 1),
        issuer_count: active.size, ciks: [...active.keys()].sort().slice(0, 6) });
    }
    for (const { cik, delta, estimatedRange } of edges.get(boundary)!) {
      const count = (active.get(cik) ?? 0) + delta;
      if (count) active.set(cik, count);
      else active.delete(cik);
      if (estimatedRange) ranges += delta;
    }
    from = boundary;
  }
  return windows.sort((a, b) => b.issuer_count - a.issuer_count || a.from.localeCompare(b.from)).slice(0, 3);
}

function analyzeCalendar(samples: Input['samples'], issuers: Set<string>, zone: string, index: FilingIndex) {
  const formatter = new Intl.DateTimeFormat('fr-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const localDay = (ms: number) => formatter.format(ms);
  const { forecasts, ignored } = forecastHistory(samples, issuers, index, localDay);
  const reported = new Map<string, Set<string>>(), projected = new Map<string, Set<string>>();
  const today = localDay(Date.parse(samples.at(-1)!.observed_at));
  const shifts = [], pending = [];
  let compared = 0, hits = 0, initialHits = 0, elapsed = 0, conflicts = 0, revised = 0;
  let withinRange = 0, withRange = 0, errorDays = 0;
  for (const key of new Set([...index.earnings.keys(), ...forecasts.keys()])) {
    const filing = index.earnings.get(key);
    const actual = filing?.accepted_at ? localDay(Date.parse(filing.accepted_at)) : null;
    const plan = forecasts.get(key);
    if (plan && !plan.entry) conflicts++;
    const estimate = plan?.entry;
    const expected = estimate?.expected_date;
    const [cik, fiscal_quarter] = key.split('/') as [string, string];
    if (plan?.revised) {
      revised++;
      shifts.push({ cik, fiscal_quarter, from: plan.initial!, to: expected ?? null, actual });
    }
    if (actual && expected) {
      compared++;
      if (actual === expected) hits++;
      if (actual === plan?.initial) initialHits++;
      const error = Math.abs(daysBetweenIsoDates(expected, actual));
      errorDays += error;
      if (estimate?.max_drift_days !== undefined) {
        withRange++;
        if (error <= estimate.max_drift_days) withinRange++;
      }
    }
    if (!actual && estimate) {
      const drift = estimate.max_drift_days ?? 0;
      const through = subtractDaysFromIsoDate(estimate.expected_date, -drift);
      const expired = through < today;
      if (expired) elapsed++;
      pending.push({
        cik, fiscal_quarter, expected_date: estimate.expected_date, source: estimate.source ?? 'calendar',
        ...(drift ? { earliest: subtractDaysFromIsoDate(estimate.expected_date, drift), latest: through } : {}),
        status: expired ? 'ELAPSED_UNVERIFIED' : estimate.expected_date < today ? 'WITHIN_DRIFT' : 'PENDING',
      });
    }
    const date = actual ?? expected;
    if (!date || (!actual && date < today)) continue;
    const dates = actual ? reported : projected;
    const peers = dates.get(date) ?? new Set<string>();
    peers.add(cik);
    dates.set(date, peers);
  }
  const clusters = (dates: Map<string, Set<string>>) => [...dates]
    .filter(([, group]) => group.size >= 2)
    .sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b))
    .map(([date, group]) => ({ date, issuer_count: group.size, ciks: [...group].sort().slice(0, 6) }));
  const observed = clusters(reported), estimated = clusters(projected);
  pending.sort((a, b) => Number(a.status === 'ELAPSED_UNVERIFIED') - Number(b.status === 'ELAPSED_UNVERIFIED') ||
    a.expected_date.localeCompare(b.expected_date) || a.cik.localeCompare(b.cik));
  return {
    time_zone: zone, reported_quarters: index.earnings.size, estimated_quarters: forecasts.size - conflicts,
    rescheduled_quarters: revised, compared, date_hits: hits, initial_date_hits: initialHits,
    mean_absolute_error_days: compared ? Math.round(errorDays / compared * 100) / 100 : null,
    range_compared: withRange, within_range: withinRange, elapsed_unverified: elapsed,
    conflicting_forecasts: conflicts, late_or_backdated_quarters: ignored,
    changes: shifts.slice(-3), pending: pending.slice(0, 4), omitted_pending: Math.max(0, pending.length - 4),
    possible_windows: possibleWindows(pending, today),
    actual_clusters: observed.slice(0, 3), estimated_clusters: estimated.slice(0, 3),
    omitted_clusters: Math.max(0, observed.length - 3) + Math.max(0, estimated.length - 3),
  };
}

const event = { event_id: 'deal-7', event_date: '2026-04-06' };
const issuer = '0001000001', peer = '0001000002', other = '0001000003';
const news = { cik: issuer, origin_id: 'wire-1', article_id: 'wire-1', subject: event };
const original = { cik: issuer, subject: event, accession: '0001000001-26-000021', accepted_at: '2026-04-06T19:00:00Z' };
const earnings = { fiscal_quarter: '2026-Q1' };
const release = { cik: issuer, subject: earnings, accession: '0001000001-26-000023', accepted_at: '2026-04-23T00:05:00Z' };

export const filings = defineMonitor({
  slug: 'sec-rumor-earnings-clock', title: 'SEC disclosure and earnings clock',
  audience: 'Financial news desks, corporate researchers and investor relations teams',
  description: 'Match SEC acceptance times by CIK, event or fiscal quarter. Flag corrections, reposts and stale alerts. Compare issuer guidance and model estimates with first eligible filings.',
  credits: 6, schema,
  scenarios: [
    {
      id: 'B067', title: 'Trace a syndicated report, a formal correction and an unverified event',
      input: {
        ciks: [issuer], time_zone: 'America/New_York',
        samples: [
          { observed_at: '2026-04-06T21:00:00Z', filings: [original], news: [
            { ...news, published_at: '2026-04-06T18:00:00Z' },
            { ...news, subject: { ...event, event_date: '2026-04-05' }, origin_id: 'wire-2', article_id: 'wire-2', published_at: '2026-04-06T17:00:00Z' },
          ] },
          { observed_at: '2026-04-08T21:00:00Z', news: [
            { ...news, article_id: 'copy-1', published_at: '2026-04-07T12:00:00Z' },
          ], filings: [
            { ...original, corrects_accession: original.accession, accession: '0001000001-26-000022', accepted_at: '2026-04-08T16:00:00Z' },
          ] },
        ],
      },
    },
    {
      id: 'B046', title: 'Separate a cross-midnight earnings alert from an old recap and a quarter mismatch',
      input: {
        ciks: [issuer], time_zone: 'America/New_York', freshness_hours: 24,
        samples: [
          { observed_at: '2026-04-23T01:00:00Z', filings: [{
            cik: issuer, subject: earnings, form: '8-K', items: '2.02,9.01', reportDate: '2026-04-22',
            accessionNumber: release.accession, acceptanceDateTime: release.accepted_at,
          }], news: [
            { ...news, subject: earnings, accession: release.accession, published_at: '2026-04-22T20:10:00-04:00' },
          ] },
          { observed_at: '2026-04-26T16:00:00Z', news: [
            { ...news, subject: earnings, origin_id: 'recap', article_id: 'recap', published_at: '2026-04-26T09:00:00Z' },
            { ...news, subject: { fiscal_quarter: '2025-Q4' }, origin_id: 'prior', article_id: 'prior', published_at: '2026-04-26T10:00:00Z' },
          ] },
        ],
      },
    },
    {
      id: 'B098', title: 'Compare a revised peer calendar with SEC acceptance dates in New York',
      input: {
        ciks: [issuer, peer, other], time_zone: 'America/New_York',
        samples: [
          { observed_at: '2026-04-15T12:00:00Z', calendar: [
            { cik: issuer, ...earnings, report_date: '2026-04-21', date_status: 'estimated', max_drift_days: 2 },
            { cik: peer, ...earnings, expected_date: '2026-04-22' },
            { cik: other, ...earnings, expected_date: '2026-04-22' },
          ] },
          { observed_at: '2026-04-20T12:00:00Z', calendar: [{ cik: issuer, ...earnings, expected_date: '2026-04-22' }] },
          { observed_at: '2026-04-24T12:00:00Z', filings: [
            release, { ...release, cik: peer, accession: '0001000002-26-000012', accepted_at: '2026-04-22T17:00:00-04:00' },
          ] },
        ],
      },
    },
  ],
  analyze({ ciks, samples, time_zone, freshness_hours }) {
    const issuers = new Set(ciks);
    const ordered = [...samples].sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
    const index = indexFilings(ordered, issuers);
    return {
      as_of: new Date(ordered.at(-1)!.observed_at).toISOString(),
      coverage_gap: ordered.some(s => s.coverage_complete === false),
      ...analyzeNews(ordered, issuers, freshness_hours, index),
      calendar: analyzeCalendar(ordered, issuers, time_zone, index),
      limitation: 'A subject match cannot prove a claim. Absence cannot establish falsity. SEC acceptance may follow first public release. Estimated dates may move.',
    };
  },
});
