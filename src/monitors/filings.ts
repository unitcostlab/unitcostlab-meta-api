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
  z.strictObject({ filing_accession: accession }).describe('Exact document only. Does not infer a fiscal quarter or event.'),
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
// A direct EDGAR link identifies both the registrant directory and the submission.
// The accession prefix can identify a filing agent, so never derive the CIK from it.
const linkPattern = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d{1,10})\/(\d{10})(\d{2})(\d{6})\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,120}\.html?$/;
const linkedArticle = z.strictObject({
  identifier: id, datePublished: instant.nullish(), isBasedOn: id.optional(),
  citation: z.string().max(240).regex(linkPattern).refine(url => !/^0+$/.test(linkPattern.exec(url)?.[1] ?? '0')),
}).describe('De-identified NewsArticle metadata. Use original datePublished, a direct EDGAR URL and the source story identifier for a copy.');
// Never manufacture an EDGAR reference from a headline or a nearby timestamp.
// These clues are for a separate review queue and cannot enter the wire gate.
const rumor = z.strictObject({
  cik, identifier: id, datePublished: instant.nullish(), isBasedOn: id.optional(),
  issuer_evidence: z.enum(['CIK', 'LEGAL_NAME', 'UNKNOWN']),
  items: boundedArray(z.enum(['1.01', '1.02', '2.01', '2.02', '5.02']), 5),
  revised: z.boolean().optional(),
});
export function candidateFiling(hint: z.output<typeof rumor>, form: string, items: string, accepted?: string | null) {
  if (!hint.datePublished || !accepted || hint.issuer_evidence === 'UNKNOWN' ||
      Math.abs(Date.parse(accepted) - Date.parse(hint.datePublished)) > 7 * 86_400_000) return false;
  const material = items.split(/[,;\s]+/);
  return form === '8-K' ? hint.items.some(item => material.includes(item))
    : ['10-Q', '10-K'].includes(form) && hint.items.includes('2.02');
}
const releaseRecord = z.strictObject({
  cik, accession, identifier: id, datePublished: instant,
  exhibit: z.strictObject({
    type: z.enum(['EX-99.1', 'EX-99.01']), body_id: z.string().regex(/^[a-f0-9]{32}$/),
    file: z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,120}\.html?$/i),
  }).optional(),
}).describe('Issuer release matched to the original filing or exhibit. Use its actual first public timestamp, never the update date.');
const recent = z.strictObject({
  accessionNumber: boundedArray(accession, 128, 1), form: boundedArray(form, 128, 1),
  acceptanceDateTime: boundedArray(instant.nullable(), 128, 1),
  reportDate: boundedArray(z.union([z.string().date(), z.literal(''), z.null()]), 128, 1),
  items: boundedArray(items, 128, 1),
}).refine(r => Object.values(r).every(column => column.length === r.accessionNumber.length)
  && new Set(r.accessionNumber).size === r.accessionNumber.length, 'Unaligned or duplicate SEC rows.');
const submissions = z.strictObject({
  cik, filings: z.strictObject({ recent }),
  header: z.strictObject({
    cik, accession, form, report_date: z.string().date(), acceptance_local: z.string().regex(/^\d{14}$/),
  }).optional().describe('Fields from one original SEC-HEADER. Acceptance is the 14-digit Eastern time.'),
  amendments: boundedArray(z.strictObject({ accessionNumber: accession, corrects_accession: accession }), 32).optional()
    .describe('Only explicit amendment links from the documents. A matching report date alone is insufficient.'),
}).refine(s => {
  const links = s.amendments ?? [];
  return new Set(links.map(l => l.accessionNumber)).size === links.length && links.every(l => {
    const i = s.filings.recent.accessionNumber.indexOf(l.accessionNumber);
    return l.accessionNumber !== l.corrects_accession && !!s.filings.recent.form[i]?.endsWith('/A');
  });
}, 'Expected a unique link from a supplied amendment to another accession.');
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
  edgar: submissions.optional(),
  articles: boundedArray(linkedArticle, 32).optional(),
  unlinked_news: boundedArray(rumor, 32).optional(),
  issuer_releases: boundedArray(releaseRecord, 32).optional(),
}).refine(s => {
  const at = Date.parse(s.observed_at);
  return s.news.every(n => !n.published_at || Date.parse(n.published_at) <= at) &&
    s.filings.every(f => !f.accepted_at || Date.parse(f.accepted_at) <= at) &&
    !s.edgar?.filings.recent.acceptanceDateTime.some(t => t && Date.parse(t) > at) &&
    !s.articles?.some(n => n.datePublished && Date.parse(n.datePublished) > at) &&
    !s.unlinked_news?.some(n => n.datePublished && Date.parse(n.datePublished) > at) &&
    !s.issuer_releases?.some(r => Date.parse(r.datePublished) > at);
}, 'News and SEC acceptance times must not postdate the snapshot.');
const cost = z.number().int().min(0).max(1_000_000_000);
const currency = z.string().regex(/^[A-Z]{3}$/);
const wireOrder = z.strictObject({
  budget_minor: cost, currency, embargo_until: instant.optional(),
  quote: z.strictObject({
    quote_id: id, channel: id, cik, accession, article_id: id, currency, fee_minor: cost.min(1),
    issued_at: instant, expires_at: instant,
  }),
  dispatch_log: z.strictObject({
    channel: id, covered_from: instant, as_of: instant, complete: z.boolean(),
    sent: boundedArray(z.strictObject({ cik, accession, sent_at: instant }), 128),
  }).optional(),
}).describe('Nonrefundable syndication quote and the actual channel log for a single attributed filing notice.');
const schema = z.strictObject({
  ciks: boundedArray(cik, 32, 1).describe('Issuer or peer group to monitor.'),
  time_zone: z.string().max(64).refine(zone => {
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; }
  }, 'Use an IANA time zone for calendar dates.'),
  freshness_hours: z.number().int().min(1).max(168).default(24),
  decision_at: instant.optional().describe('Editorial decision time. Omit for a historical evaluation as of the latest observation.'),
  wire_order: wireOrder.optional(),
  samples: boundedArray(sample, 64, 1),
});

type Filing = z.output<typeof filing>;
type Article = z.output<typeof article>;
type Input = z.output<typeof schema>;

function topic({ cik, subject }: Filing | Article) {
  return 'event_date' in subject ? [cik, subject.event_date, subject.event_id].join('/')
    : 'filing_accession' in subject ? cik + '/filing/' + subject.filing_accession
    : cik + '/' + subject.fiscal_quarter;
}

// Join across uploads by CIK + accession. Keep the entire comparison local.
function expandDocuments(samples: Input['samples']) {
  const links = new Map<string, string>();
  const ambiguous = new Set<string>();
  const parents = new Map<string, string>();
  const references = new Map<string, string>();
  for (const s of samples) {
    for (const a of s.edgar?.amendments ?? []) {
      const key = s.edgar!.cik + '/' + a.accessionNumber;
      if (links.has(key) && links.get(key) !== a.corrects_accession) ambiguous.add(key);
      links.set(key, a.corrects_accession);
    }
    for (const n of s.articles ?? []) {
      const parent = n.isBasedOn ?? n.identifier;
      if (parents.has(n.identifier) && parents.get(n.identifier) !== parent) ambiguous.add('story/' + n.identifier);
      parents.set(n.identifier, parent);
    }
  }
  const rows = samples.map(s => {
    const filings = [...s.filings], news = [...s.news];
    if (s.edgar) {
      const { cik, filings: { recent: r } } = s.edgar;
      r.accessionNumber.forEach((accession, i) => {
        const key = cik + '/' + accession;
        const root = ambiguous.has(key) ? undefined : links.get(key);
        filings.push({ cik, accession, form: r.form[i]!, items: r.items[i]!, accepted_at: r.acceptanceDateTime[i],
          report_date: r.reportDate[i] || null, subject: { filing_accession: root ?? accession },
          ...(root ? { corrects_accession: root } : {}) });
      });
    }
    for (const n of s.articles ?? []) {
      const [, dir, prefix, year, serial] = linkPattern.exec(n.citation)!;
      const cik = dir!.padStart(10, '0'), accession = [prefix, year, serial].join('-');
      const root = links.get(cik + '/' + accession) ?? accession;
      const ref = cik + '/' + root;
      if (references.has(n.identifier) && references.get(n.identifier) !== ref) ambiguous.add('story/' + n.identifier);
      references.set(n.identifier, ref);
      let origin = n.identifier;
      const seen = new Set<string>();
      while (parents.has(origin) && parents.get(origin) !== origin && !seen.has(origin) && seen.size < 32) {
        seen.add(origin);
        origin = parents.get(origin)!;
      }
      if (seen.has(origin) || seen.size >= 32 || [...seen, origin].some(k => ambiguous.has('story/' + k))) {
        ambiguous.add('story/' + n.identifier);
      }
      news.push({ cik, accession, subject: { filing_accession: root }, origin_id: origin, article_id: n.identifier,
        published_at: n.datePublished });
    }
    return { ...s, filings, news };
  });
  return { rows, ambiguous };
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
  if ('filing_accession' in f.subject) return !!base && f.subject.filing_accession === (f.corrects_accession ?? f.accession);
  if ('event_id' in f.subject) {
    return base !== '8-K' || !f.report_date || f.report_date === f.subject.event_date;
  }
  if (!f.subject.fiscal_quarter) return false;
  if (!base) return true;
  if (base === '8-K') return (f.items ?? '').split(/[,;\s]+/).includes('2.02');
  return ['10-Q', '10-K', '20-F', '40-F'].includes(base);
}

export function secEasternTime(accepted: number) {
  const local = new Intl.DateTimeFormat('en', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(accepted);
  return ['year', 'month', 'day', 'hour', 'minute', 'second'].map(k => local.find(p => p.type === k)!.value).join('');
}

function indexFilings(samples: Input['samples'], issuers: Set<string>, ambiguous: Set<string>) {
  const records = new Map<string, Filing>();
  const conflicts = new Set<string>();
  const uncertain = new Set<string>();
  const possibleAmendments = new Set<string>();
  const amendmentItems = new Map<string, number>();
  const releases = new Map<string, z.output<typeof releaseRecord>>();
  const releaseConflicts = new Set<string>();
  const releaseLinks = new Map<string, string>();
  const headerConflicts = new Set<string>(), unverifiedVersions = new Set<string>();
  const lastCheck = new Map<string, { at: number; complete: boolean }>();
  const check = (key: string, at: number, complete: boolean) => {
    const prior = lastCheck.get(key);
    if (!prior || at > prior.at || (at === prior.at && !complete)) lastCheck.set(key, { at, complete });
  };
  for (const s of samples) {
    const at = Date.parse(s.observed_at);
    for (const story of s.unlinked_news ?? []) unverifiedVersions.add(story.identifier);
    if (s.edgar?.header) {
      const { cik, header: h, filings: { recent: r } } = s.edgar;
      const i = r.accessionNumber.indexOf(h.accession), instant = r.acceptanceDateTime[i];
      if (cik !== h.cik || h.form !== r.form[i] || h.report_date !== r.reportDate[i] ||
          !instant || h.acceptance_local !== secEasternTime(Date.parse(instant))) {
        headerConflicts.add(cik + '/' + h.accession);
      }
    }
    if (s.edgar) check(s.edgar.cik, at, s.coverage_complete === true);
    if (s.coverage_complete === false && !s.edgar && !s.filings.length) {
      for (const cik of issuers) check(cik, at, false);
    }
    for (const f of s.filings) check(f.cik + '/' + f.accession, at, s.coverage_complete === true);
    for (const r of s.issuer_releases ?? []) {
      if (!issuers.has(r.cik)) continue;
      const key = r.cik + '/' + r.accession;
      const prior = releases.get(key);
      const other = releaseLinks.get(r.cik + '/' + r.identifier);
      if (prior && (prior.identifier !== r.identifier || Date.parse(prior.datePublished) !== Date.parse(r.datePublished) ||
          (prior.exhibit && r.exhibit && (prior.exhibit.body_id !== r.exhibit.body_id || prior.exhibit.file !== r.exhibit.file)))) {
        releaseConflicts.add(key);
      }
      if (other && other !== key) { releaseConflicts.add(other); releaseConflicts.add(key); }
      if (!prior?.exhibit || r.exhibit) releases.set(key, r);
      releaseLinks.set(r.cik + '/' + r.identifier, key);
    }
  }
  const fiscalPeriods = new Map<string, string>();
  const documentTimes = new Map<string, number>();
  for (const s of samples) for (const f of s.filings) {
    if (!issuers.has(f.cik)) continue;
    const accessionKey = f.cik + '/' + f.accession;
    if (f.accepted_at) {
      const at = Date.parse(f.accepted_at);
      if (documentTimes.has(accessionKey) && documentTimes.get(accessionKey) !== at) conflicts.add(accessionKey);
      documentTimes.set(accessionKey, at);
    }
    if (ambiguous.has(accessionKey)) conflicts.add(accessionKey);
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
  const unresolved = (f: Filing) => {
    unlinked++;
    uncertain.add(topic(f));
    if (f.form?.endsWith('/A')) possibleAmendments.add([f.cik, f.form.slice(0, -2), f.report_date ?? ''].join('/'));
    // An amendment may itself change the report date. Dates alone cannot
    // clear a later, unlinked 8-K/A on the very same substantive item.
    if (f.form === '8-K/A') for (const item of (f.items ?? '').split(/[,;\s]+/)) {
      if (!item || item === '9.01') continue;
      const key = f.cik + '/' + item;
      amendmentItems.set(key, Math.max(amendmentItems.get(key) ?? -Infinity, f.accepted_at ? Date.parse(f.accepted_at) : Infinity));
    }
  };
  for (const [ref, f] of records) {
    if (conflicts.has(f.cik + '/' + f.accession)) {
      uncertain.add(topic(f));
      if (f.form?.endsWith('/A')) unresolved(f);
      continue;
    }
    if (!eligible(f)) { excluded++; continue; }
    if (f.corrects_accession) {
      amendments.set(ref, f);
    } else if (f.form?.endsWith('/A')) {
      unresolved(f);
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
    if (!root?.accepted_at || !f.accepted_at || Date.parse(f.accepted_at) <= Date.parse(root.accepted_at) ||
        (root.form && f.form && f.form !== root.form + '/A') ||
        (root.report_date && f.report_date && root.report_date !== f.report_date)) {
      amendments.delete(ref);
      unresolved(f);
      continue;
    }
    const link = key + '/' + root.accession;
    const prior = corrections.get(link);
    if (prior && Date.parse(prior.accepted_at!) === Date.parse(f.accepted_at)) uncertain.add(key);
    if (!prior || Date.parse(f.accepted_at) > Date.parse(prior.accepted_at!) ||
        (Date.parse(f.accepted_at) === Date.parse(prior.accepted_at!) && f.accession < prior.accession)) {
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
  return { originals, amendments, corrections, earnings, unambiguous, unlinked, conflicts: conflicts.size, excluded,
    uncertain, possibleAmendments, amendmentItems, releases, releaseConflicts, lastCheck, ambiguous,
    headerConflicts, unverifiedVersions };
}
type FilingIndex = ReturnType<typeof indexFilings>;

function analyzeNews(samples: Input['samples'], issuers: Set<string>, hours: number, index: FilingIndex, decision: number) {
  const { originals, amendments, corrections, unlinked } = index;
  const stories = new Map<string, Map<string, Article>>();
  const inconsistent = new Set<string>();
  const parents = new Map<string, string>();
  const observed = new Map<string, number>();
  for (const s of samples) for (const n of s.news) {
    if (!issuers.has(n.cik)) continue;
    const key = topic(n) + '/' + n.origin_id;
    observed.set(key, Math.max(observed.get(key) ?? -Infinity, Date.parse(s.observed_at)));
    const ident = topic(n) + '/' + n.article_id;
    const other = parents.get(ident);
    if (other && other !== key) { inconsistent.add(key); inconsistent.add(other); }
    parents.set(ident, key);
    if (index.ambiguous.has('story/' + n.article_id)) inconsistent.add(key);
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
    const { cik, subject, origin_id } = articles[0]!;
    const firstTime = copies.get(origin_id)?.published_at;
    if (firstTime && articles.some(n => n.published_at && Date.parse(n.published_at) < Date.parse(firstTime))) {
      inconsistent.add(storyKey);
    }
    const conflict = inconsistent.has(storyKey);
    // An undated copy makes the last publication unknowable. Keep the original clock separate.
    const latest = !conflict && articles.every(n => n.published_at) ? articles.reduce((a, b) => {
      const diff = Date.parse(b.published_at!) - Date.parse(a.published_at!);
      return diff > 0 || (!diff && b.article_id < a.article_id) ? b : a;
    }) : undefined;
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
    const doc = cik + '/' + original?.accession;
    const releaseConflict = index.releaseConflicts.has(doc);
    const priorRelease = !releaseConflict ? index.releases.get(doc) : undefined;
    const released = priorRelease ? Date.parse(priorRelease.datePublished) : null;
    const originAt = origin?.published_at ? Date.parse(origin.published_at) : null;
    const accepted = original?.accepted_at ? Date.parse(original.accepted_at) : null;
    const coverage = index.lastCheck.get(doc);
    const collection = index.lastCheck.get(cik);
    const expires = accepted === null ? null : accepted + hours * 3_600_000;
    const unresolvedItem = original?.form === '8-K' && (original.items ?? '').split(/[,;\s]+/).some(item =>
      (index.amendmentItems.get(cik + '/' + item) ?? -Infinity) > (accepted ?? -Infinity));
    const uncertain = unresolvedItem || index.uncertain.has(key) || (original && (
      index.possibleAmendments.has([cik, original.form, original.report_date ?? ''].join('/')) ||
      index.possibleAmendments.has([cik, original.form, ''].join('/'))));
    // Scope of release: an attributed notice about this exact EDGAR document.
    // An issuer release can predate acceptance. Neither clock verifies a rumor.
    const reason = conflict ? 'ORIGIN_CONFLICT' : !original ? 'MATCH_ACCESSION' : correction ? 'REVIEW_CORRECTION'
      : index.unverifiedVersions.has(origin_id) ? 'VERIFY_ORIGINAL_AND_ACCESSION'
      : index.headerConflicts.has(doc) ? 'HEADER_CONFLICT'
      : uncertain ? 'RESOLVE_AMENDMENT_OR_FILING' : releaseConflict ? 'ISSUER_RELEASE_CONFLICT'
      : !origin || originAt === null || !latest || accepted === null ? 'SUPPLY_ORIGINAL_AND_CLOCKS'
      : decision < Math.max(observed.get(storyKey)!, Date.parse(latest.published_at!), accepted, released ?? -Infinity, coverage?.at ?? -Infinity)
        ? 'EVIDENCE_AFTER_CUTOFF'
      : released !== null && released <= originAt ? 'ISSUER_ALREADY_PUBLIC'
      : latest.article_id !== origin_id ? 'REPOST' : originAt < accepted ? 'BEFORE_ACCEPTANCE'
      : decision > expires! ? 'EXPIRED' : first && first.accession !== original.accession ? 'FOLLOW_UP'
      : !origin.accession || !original.form ? 'REQUIRE_DIRECT_REFERENCE'
      : !coverage?.complete || coverage.at < originAt ||
        (collection && collection.at >= coverage.at && (!collection.complete || collection.at > coverage.at))
        ? 'CONFIRM_CURRENT_SEC_COVERAGE' : null;
    const publication = {
      action: !reason ? 'ALLOW_ATTRIBUTED_FILING_NOTICE'
        : ['REPOST', 'EXPIRED', 'ISSUER_ALREADY_PUBLIC'].includes(reason) ? 'SUPPRESS_DUPLICATE_ALERT' : 'HOLD',
      reason, valid_until: expires === null ? null : new Date(expires).toISOString(),
      issuer_release_id: priorRelease?.identifier ?? null, issuer_published_at: priorRelease?.datePublished ?? null,
      ...(priorRelease?.exhibit && original && { issuer_exhibit: { ...priorRelease.exhibit,
        url: 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' +
          original.accession.replaceAll('-', '') + '/' + priorRelease.exhibit.file } }),
      origin_minus_issuer_seconds: originAt === null || released === null ? null : (originAt - released) / 1000,
      origin_minus_sec_seconds: originAt === null || accepted === null ? null : (originAt - accepted) / 1000,
      reference: original ? 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' +
        original.accession.replaceAll('-', '') + '/' + original.accession + '-index.html' : null,
    };
    reposts += syndicated;
    if (!original) unverified++;
    return {
      cik, subject, origin_id, reposts: syndicated, latest_article_id: latest?.article_id ?? null,
      origin_published_at: origin?.published_at ?? null, origin_timing: timing(origin, cited(origin), hours),
      published_at: latest?.published_at ?? null, timing: latestTiming, lag_seconds: lag, action, publication,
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

function reviewCandidates(samples: Input['samples'], issuers: Set<string>, decision: number) {
  const hints = new Map<string, z.output<typeof rumor>>();
  const conflicts = new Set<string>();
  const clocks = new Map<string, number>();
  for (const s of samples) for (const n of s.unlinked_news ?? []) {
    if (!issuers.has(n.cik)) continue;
    const prior = hints.get(n.identifier);
    if (prior && JSON.stringify(prior) !== JSON.stringify(n)) conflicts.add(n.identifier);
    hints.set(n.identifier, n);
    clocks.set(n.identifier, Math.max(clocks.get(n.identifier) ?? -Infinity, Date.parse(s.observed_at)));
  }
  if (!hints.size) return;
  const list = [...hints.values()].sort((a, b) => a.identifier.localeCompare(b.identifier)).slice(0, 4);
  const stories = list.map(hint => {
    const matches = new Map<string, { accession: string; form: string; accepted_at: string; report_date: string | null;
      origin_minus_sec_seconds: number; reference: string }>();
    const bad = new Set<string>();
    let complete = false;
    for (const s of samples) {
      if (Date.parse(s.observed_at) > decision || s.edgar?.cik !== hint.cik) continue;
      complete = s.coverage_complete === true;
      const r = s.edgar.filings.recent;
      for (const [i, accession] of r.accessionNumber.entries()) {
        const accepted_at = r.acceptanceDateTime[i], form = r.form[i]!;
        if (!accepted_at || !candidateFiling(hint, form, r.items[i]!, accepted_at)) {
          bad.add(accession);
          continue;
        }
        const prior = matches.get(accession);
        if (prior && (prior.accepted_at !== accepted_at || prior.form !== form || prior.report_date !== (r.reportDate[i] || null))) {
          bad.add(accession);
        }
        matches.set(accession, { accession, form, report_date: r.reportDate[i] || null, accepted_at,
          origin_minus_sec_seconds: (Date.parse(hint.datePublished!) - Date.parse(accepted_at)) / 1000,
          reference: 'https://www.sec.gov/Archives/edgar/data/' + Number(hint.cik) + '/' +
            accession.replaceAll('-', '') + '/' + accession + '-index.html' });
      }
    }
    for (const accession of bad) matches.delete(accession);
    const reason = conflicts.has(hint.identifier) ? 'ORIGIN_CONFLICT' : clocks.get(hint.identifier)! > decision ? 'EVIDENCE_AFTER_CUTOFF'
      : hint.isBasedOn ? 'SUPPLY_ORIGINAL_STORY' : hint.revised ? 'CHECK_ORIGINAL_VERSION'
      : hint.issuer_evidence === 'UNKNOWN' ? 'NEED_ISSUER_IDENTITY' : !hint.datePublished ? 'NEED_PUBLICATION_CLOCK'
      : !hint.items.length ? 'NEED_EVENT_EVIDENCE' : !matches.size ? 'NO_COMPARABLE_FILING'
      : !complete ? 'CONFIRM_CURRENT_SEC_COVERAGE' : matches.size > 1 ? 'MULTIPLE_POSSIBLE_FILINGS' : 'VERIFY_DIRECT_REFERENCE';
    const allowed = !['ORIGIN_CONFLICT', 'EVIDENCE_AFTER_CUTOFF', 'SUPPLY_ORIGINAL_STORY'].includes(reason);
    const candidates = allowed ? [...matches.values()].sort((a, b) =>
      Math.abs(a.origin_minus_sec_seconds) - Math.abs(b.origin_minus_sec_seconds) || a.accession.localeCompare(b.accession)) : [];
    return { ...hint, action: 'HOLD', reason, disclosure: 'UNVERIFIED', candidates: candidates.slice(0, 4),
      omitted: Math.max(0, candidates.length - 4) };
  });
  return { window_days_either_side: 7, stories, omitted: hints.size - stories.length };
}

function paidWire(order: z.output<typeof wireOrder>, samples: Input['samples'],
  stories: ReturnType<typeof analyzeNews>['stories'], decision: number | null) {
  const q = order.quote, log = order.dispatch_log;
  const hold = (reason: string) => ({ action: 'HOLD', reason, quote_id: q.quote_id, commit_minor: 0 });
  if (decision === null) return hold('DECISION_TIME_REQUIRED');
  if (samples.some(s => s.unlinked_news?.some(n => n.identifier === q.article_id))) return hold('VERIFY_ORIGINAL_AND_ACCESSION');
  const matches = stories.filter(s => s.origin_id === q.article_id && s.cik === q.cik);
  if (matches.length !== 1) return hold('MATCH_ORIGINAL_ARTICLE');
  const story = matches[0]!;
  if (story.publication.reason) return hold(story.publication.reason);
  if (story.accession !== q.accession || !story.accepted_at || !('filing_accession' in story.subject)) {
    return hold('MATCH_DIRECT_FILING');
  }
  const accepted = Date.parse(story.accepted_at);
  const stamp = secEasternTime(accepted);
  let confirmed = false;
  for (const s of samples) {
    const h = s.edgar?.header;
    if (!h || h.accession !== q.accession) continue;
    const r = s.edgar!.filings.recent, i = r.accessionNumber.indexOf(q.accession);
    if (s.edgar!.cik !== q.cik || h.cik !== q.cik || h.form !== story.form || r.form[i] !== story.form ||
      r.reportDate[i] !== h.report_date || h.acceptance_local !== stamp ||
      !r.acceptanceDateTime[i] || Date.parse(r.acceptanceDateTime[i]!) !== accepted) return hold('HEADER_CONFLICT');
    if (Date.parse(s.observed_at) <= decision && s.coverage_complete) confirmed = true;
  }
  if (!confirmed) return hold('NEED_ORIGINAL_SEC_HEADER');
  if (!log || !log.complete || log.channel !== q.channel || Date.parse(log.covered_from) > accepted ||
      Date.parse(log.as_of) !== decision) return hold('REFRESH_CHANNEL_LOG');
  if (log.sent.some(x => Date.parse(x.sent_at) > decision || Date.parse(x.sent_at) < Date.parse(log.covered_from))) {
    return hold('INVALID_DISPATCH_CLOCK');
  }
  if (log.sent.some(x => x.cik === q.cik && x.accession === q.accession)) return hold('ALREADY_DISTRIBUTED');
  if (q.currency !== order.currency) return hold('QUOTE_CURRENCY_MISMATCH');
  const earliest = Math.max(accepted, Date.parse(story.origin_published_at!), Date.parse(q.issued_at),
    order.embargo_until ? Date.parse(order.embargo_until) : -Infinity);
  const end = Math.min(Date.parse(q.expires_at) - 1, Date.parse(story.publication.valid_until!));
  const discount = Math.max(0, q.fee_minor - order.budget_minor);
  const reason = earliest > end ? 'NO_COMMON_WINDOW' : decision < earliest ? 'WAIT_AND_RECHECK'
    : decision > end ? 'QUOTE_EXPIRED' : discount ? 'OVER_BUDGET' : null;
  return {
    action: reason ? 'HOLD' : 'APPROVE_ATTRIBUTED_WIRE_FEE', reason, quote_id: q.quote_id,
    currency: q.currency, commit_minor: reason ? 0 : q.fee_minor, required_discount_minor: discount,
    channel: q.channel, accession: q.accession, article_id: q.article_id, header_acceptance_et: stamp,
    earliest_at: new Date(earliest).toISOString(), latest_at: new Date(end).toISOString(),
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
        const doc = e.cik + '/' + actual?.accession;
        const release = index.releases.get(doc);
        if (index.releaseConflicts.has(doc) || (release && at >= Date.parse(release.datePublished)) ||
            (actual?.accepted_at && at >= Date.parse(actual.accepted_at)) || e.expected_date < observedDay) {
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
  analyze({ ciks, samples, time_zone, freshness_hours, decision_at, wire_order }) {
    const issuers = new Set(ciks);
    const { rows: ordered, ambiguous } = expandDocuments([...samples].sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at)));
    const index = indexFilings(ordered, issuers, ambiguous);
    const decision = Date.parse(decision_at ?? ordered.at(-1)!.observed_at);
    const news = analyzeNews(ordered, issuers, freshness_hours, index, decision);
    const candidates = reviewCandidates(ordered, issuers, decision);
    return {
      as_of: new Date(ordered.at(-1)!.observed_at).toISOString(),
      coverage_gap: ordered.some(s => s.coverage_complete === false),
      ...news,
      ...(candidates && { event_candidates: candidates }),
      ...(wire_order && { wire_purchase: paidWire(wire_order, ordered, news.stories, decision_at ? decision : null) }),
      calendar: analyzeCalendar(ordered, issuers, time_zone, index),
      limitation: 'A subject match cannot prove a claim. Absence cannot establish falsity. SEC acceptance may follow first public release. Estimated dates may move.',
    };
  },
});
