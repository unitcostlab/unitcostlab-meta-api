import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { canonicalizeComparisonUrl } from '../core/text-extract.js';
import { defineMonitor } from './types.js';
import { announcementUrl, arxivId, cutoffSource, extraction, familyId, feature, matchOriginal, publicationId, type Match } from './patents-claims.js';

const date = z.string().date().refine(isValidIsoDate);
const instant = z.string().max(40).datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)));
const clock = instant.transform(t => new Date(t).toISOString()).optional()
  .describe('Exact timestamp if known. Its UTC calendar day must match the supplied date.');
const officeDate = z.string().regex(/^\d{8}$/).transform(s => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6)).pipe(date);
const evidence = {
  extraction: extraction.optional(),
  features: boundedArray(feature, 8).optional().describe('Features checked in this exact document version only. Never inherit them from the family.'),
  locator: z.string().trim().min(1).max(48).regex(/^[^\p{Cc}]+$/u).optional().describe('Claim, section or page to check in the original.'),
};
const published_on = date.nullish().describe('Document publication, public preprint announcement or original news publication date. Omit if unknown.');
const articleUrl = z.string().trim().max(384).refine(value => {
  const link = canonicalizeComparisonUrl(value);
  return !!link && link.canonicalUrl.length <= 512 && !!normalizePublicDomain(value) &&
    ![...new URL(value).searchParams.keys()].some(k => /^(?:token|signature|sig|access_token|x-amz-signature|email|api_key)$/i.test(k));
}).describe('Use the original article URL for syndicated copies.');
const lead = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('patent'), reference: publicationId, indexed_on: date.optional() }),
  z.strictObject({ kind: z.literal('arxiv'), reference: arxivId.refine(v => /v[1-9]\d*$/.test(v)), submitted_at: instant.optional() }),
  z.strictObject({ kind: z.literal('news'), reference: articleUrl.refine(v => !v.includes('?') && canonicalizeComparisonUrl(v)?.canonicalUrl === v) }),
]);
const record = z.discriminatedUnion('kind', [
  z.strictObject({
    ...evidence, kind: z.literal('patent'), publication_id: publicationId, family_id: familyId.optional(),
    priority_on: date.optional(), filed_on: date.optional(), published_on,
  }),
  z.strictObject({
    ...evidence, kind: z.literal('epo'), family_id: familyId.optional(),
    publication: z.strictObject({
      country: z.literal('EP'), 'doc-number': z.string().regex(/^\d{7,8}$/),
      kind: z.string().regex(/^[AB]\d$/), 'date-publ': officeDate,
    }).describe('EP publication server XML root attributes. Do not use the application id as the publication number.'),
    B220: officeDate.optional().describe('Filing date.'), B320: officeDate.optional().describe('Priority date.'),
  }),
  z.strictObject({
    kind: z.literal('patent_index'), publicationNumber: publicationId,
    publishedUtc: z.number().int().min(-62_135_596_800).max(253_402_300_799).nullish()
      .describe('AnyAPI google.patents Unix seconds. Index lead only. Verify against the published document.'),
  }),
  z.strictObject({
    ...evidence, kind: z.literal('arxiv'),
    arxiv_id: arxivId
      .describe('Include the exact version suffix, e.g. v2, to attribute features to a public date.'),
    submitted_on: date.optional(), published_on, published_at: clock, body_format: z.literal('html').optional(),
    availability: z.strictObject({
      reference: arxivId, body_id: z.string().regex(/^[a-f0-9]{24}$/), captured_at: instant,
      announced_month: z.string().regex(/^(?:19[9]\d|20\d\d)-(?:0[1-9]|1[0-2])$/).optional(),
    }).optional().describe('Upper bound from the unauthenticated exact-version HTML capture, optionally with an official v1 announcement month. Never a submission date.'),
    atom_published_at: instant.optional().describe('Atom entry published is a submission timestamp. Supply published_on only for a verified public announcement.'),
  }),
  z.strictObject({
    ...evidence, kind: z.literal('news'),
    url: articleUrl,
    updated_on: date.optional(), published_on, updated_at: clock, published_at: clock,
    original_verified: z.boolean().optional().describe('For a revised article, confirm the tagged features in the original public copy, not just the latest text.'),
  }),
]).transform(r => r.kind === 'epo' ? {
  kind: 'patent' as const, publication_id: 'EP' + r.publication['doc-number'] + r.publication.kind,
  published_on: r.publication['date-publ'], priority_on: r.B320, filed_on: r.B220, family_id: r.family_id,
  features: r.features, locator: r.locator, extraction: r.extraction, office: true,
} : r);
const schema = z.strictObject({
  topic: z.string().trim().min(1).max(100).regex(/^[^\p{Cc}]+$/u),
  cutoff_on: date.optional().describe('Exclusive research cutoff. Same-day publications require time evidence.'),
  cutoff_source: cutoffSource.optional(),
  required_features: boundedArray(feature, 8, 1).optional().describe('Short IDs to compare within each document.'),
  samples: boundedArray(z.strictObject({
    observed_at: instant,
    leads: boundedArray(lead, 32, 1).optional().describe('Index leads only. Up to 32 distinct references per job. Never proof of publication.'),
    records: boundedArray(record, 32),
  }), 64, 1),
}).superRefine(({ samples, required_features, cutoff_on, cutoff_source }, ctx) => {
  let profile: string | undefined;
  let target: string | undefined;
  const leads = new Set<string>();
  for (const [i, sample] of samples.entries()) {
    for (const row of sample.leads ?? []) leads.add(row.kind + ':' + row.reference);
    if (sample.leads && (!cutoff_on || !required_features || leads.size > 32)) {
      ctx.addIssue({ code: 'custom', path: ['samples', i, 'leads'], message: 'Specify the feature query and cutoff for up to 32 distinct index leads.' });
    }
    const observed = Date.parse(sample.observed_at);
    const observedDay = Number.isFinite(observed) ? new Date(observed).toISOString().slice(0, 10) : '';
    for (const [j, row] of sample.records.entries()) {
      const path = ['samples', i, 'records', j];
      if (row.kind === 'arxiv' && row.availability) {
        const evidence = row.availability;
        if (!row.extraction || row.body_format !== 'html' || row.published_on || row.published_at ||
            evidence.reference !== row.arxiv_id || !/v\d+$/.test(row.arxiv_id) ||
            evidence.body_id !== row.extraction.body_id || Date.parse(evidence.captured_at) > observed ||
            (evidence.announced_month && (!/v1$/.test(row.arxiv_id) || evidence.announced_month > observedDay.slice(0, 7)))) {
          ctx.addIssue({ code: 'custom', path: [...path, 'availability'], message: 'Verify the captured version, body, time and announcement scope.' });
        }
      }
      if (cutoff_source && row.kind === 'patent' && row.publication_id === cutoff_source.publication_id) {
        const selected = cutoff_source.basis === 'filing' ? row.filed_on : row.published_on;
        const signature = JSON.stringify(row);
        if (!('office' in row) || !row.extraction || !selected || selected !== cutoff_on ||
            row.published_on > observedDay ||
            (row.filed_on && row.filed_on > row.published_on) ||
            (row.priority_on && row.priority_on > (row.filed_on ?? row.published_on)) ||
            (target && signature !== target)) {
          ctx.addIssue({ code: 'custom', path, message: 'Resolve the target publication identity, original and dates before using its cutoff.' });
        }
        target = signature;
      }
      if ((row.kind === 'arxiv' || row.kind === 'news') && row.published_at &&
          row.published_at.slice(0, 10) !== row.published_on) {
        ctx.addIssue({ code: 'custom', path: [...path, 'published_at'], message: 'Publication clock and UTC day disagree.' });
      }
      if (row.kind === 'news' && row.updated_at && row.updated_at.slice(0, 10) !== row.updated_on) {
        ctx.addIssue({ code: 'custom', path: [...path, 'updated_at'], message: 'Update clock and UTC day disagree.' });
      }
      if (row.kind === 'patent_index' || !row.extraction) continue;
      const check = row.extraction;
      profile ??= check.profile;
      if (!cutoff_on || row.features || row.locator || (row.kind === 'patent' && !('office' in row)) ||
          check.profile !== profile || JSON.stringify(check.required) !== JSON.stringify(required_features) ||
          check.reference !== referenceOf(row) || check.published_on !== (row.published_on ?? null) ||
          (row.kind !== 'patent' && check.units.some(u => u.parent))) {
        ctx.addIssue({ code: 'custom', path: ['samples', i, 'records', j, 'extraction'], message: 'Check document identity, date and feature profile.' });
      }
    }
  }
  if (cutoff_source && !target) ctx.addIssue({ code: 'custom', path: ['cutoff_source'], message: 'Include the target EP XML projection.' });
});

type Document = Exclude<z.infer<typeof record>, { kind: 'patent_index' }>;
type UpperBound = {
  public_by: string; publication_basis: 'PUBLIC_HTML_CAPTURE' | 'ORIGINAL_ANNOUNCEMENT_MONTH';
  captured_at: string; announced_month?: string;
};
// A submission gives a lower bound, a public capture gives an upper bound.
// Keep day and clock comparisons separate so an unknown hour is never
// interpreted as midnight. A dated notice constrains both sides.
type ReleaseRange = {
  key: string; reference: string; family: string; month?: string;
  lower?: string; upper?: string; lowerAt?: string; upperAt?: string;
};
function restrict(range: ReleaseRange, side: 'lower' | 'upper', day: string, instant?: string) {
  if (side === 'lower') {
    if (!range.lower || day > range.lower) range.lower = day;
    if (instant && (!range.lowerAt || instant > range.lowerAt)) range.lowerAt = instant;
  } else {
    if (!range.upper || day < range.upper) range.upper = day;
    if (instant && (!range.upperAt || instant < range.upperAt)) range.upperAt = instant;
  }
}

function verifyReleaseOrder(ranges: Map<string, ReleaseRange>, conflicts: Set<string>) {
  const versions: ReleaseRange[] = [];
  for (const r of ranges.values()) {
    if ((r.lower && r.upper && r.lower > r.upper) || (r.lowerAt && r.upperAt && r.lowerAt > r.upperAt)) conflicts.add(r.key);
    if (!conflicts.has(r.key) && r.family !== r.reference && r.upper) versions.push(r);
  }
  versions.sort((a, b) => a.family.localeCompare(b.family) ||
    a.reference.localeCompare(b.reference, 'en', { numeric: true }));
  // A later version's latest possible date cannot precede an earlier
  // version's earliest possible date. Mark both sides, even if non-adjacent.
  for (const [low, high] of [['lower', 'upper'], ['lowerAt', 'upperAt']] as const) {
    for (const reverse of [false, true]) {
      let family: string | undefined, limit: string | undefined;
      for (const row of reverse ? versions.toReversed() : versions) {
        if (row.family !== family) { family = row.family; limit = undefined; }
        const test = row[reverse ? low : high], next = row[reverse ? high : low];
        if (limit && test && (reverse ? limit < test : limit > test)) conflicts.add(row.key);
        if (next && (!limit || (reverse ? next < limit : next > limit))) limit = next;
      }
    }
  }
}

type Disclosure = {
  kind: Document['kind'];
  reference: string;
  published_on: string;
  published_at?: string;
  body_format?: 'html';
  bound?: UpperBound;
  family_id?: string;
  priority_on?: string;
  filed_on?: string;
};

function referenceOf(row: Document): string {
  if (row.kind === 'patent') return row.publication_id;
  if (row.kind === 'arxiv') return row.arxiv_id;
  return canonicalizeComparisonUrl(row.url)!.canonicalUrl;
}

function groupKey(item: Disclosure): string {
  if (item.kind === 'patent' && item.family_id) return 'family:' + item.family_id;
  if (item.kind === 'arxiv') return 'arxiv:' + item.reference.replace(/v\d+$/, '');
  return item.kind + ':' + item.reference;
}

export function epLink(reference: string, day: string) {
  return 'https://data.epo.org/publication-server/rest/v1.2/publication-dates/' + day.replaceAll('-', '') +
    '/patents/' + reference.slice(0, -2) + 'NW' + reference.slice(-2) + '/document.xml';
}

function review(candidates: Disclosure[], matches: Map<Disclosure, Match>, office: Set<string>,
  required: string[], cutoff?: string) {
  // Rank individual publications before collapsing families. An earlier family
  // member cannot lend its date to a later claim or a revised preprint.
  const earlier = candidates.filter(doc => !cutoff || doc.published_on < cutoff);
  const sameDay = candidates.filter(doc => doc.published_on === cutoff);
  const score = (doc: Disclosure) => matches.get(doc)?.hits.length ?? 0;
  const full = (doc: Disclosure) => score(doc) === required.length;
  const first = earlier.find(d => !d.bound && full(d)) ?? earlier.find(full);
  const tied = sameDay.find(full);
  const closest = earlier.reduce<Disclosure | undefined>((best, d) => !best || score(d) > score(best) ? d : best, undefined);
  const lead = first ?? tied ?? closest ?? candidates[0];
  const action = !lead ? 'GET_PUBLIC_DATE' : first?.bound ? 'VERIFY_PUBLIC_UPPER_BOUND'
    : first ? (cutoff ? 'COMPARE_EARLIER_DISCLOSURE' : 'CHECK_EARLIEST_COPY')
    : tied ? 'VERIFY_SAME_DAY_TIME' : closest ? 'CHECK_MISSING_FEATURES' : 'EXPAND_SEARCH';
  const screening = {
    action, cutoff_on: cutoff ?? null, earlier_documents: cutoff ? earlier.length : null,
    same_day_documents: cutoff ? sameDay.length : null, matching_documents: earlier.filter(full).length,
  };
  if (!lead) return { ...screening, focus: null };
  const match = matches.get(lead);
  const ep = office.has(lead.reference) && lead.reference.match(/^EP(\d+)([AB]\d)$/);
  const verify_url = lead.kind === 'news' ? lead.reference : lead.kind === 'arxiv' ? 'https://arxiv.org/abs/' + lead.reference
    : ep ? epLink(lead.reference, lead.published_on)
      : 'https://patents.google.com/patent/' + lead.reference;
  return {
    ...screening, focus: {
      kind: lead.kind, published_on: lead.bound ? null : lead.published_on, ...(lead.published_at && { published_at: lead.published_at }),
      ...(lead.bound && { ...lead.bound,
        ...(lead.bound.announced_month && { announcement_url: announcementUrl(lead.reference) }),
        ...(cutoff && first && { minimum_days_before_cutoff: (Date.parse(cutoff) - Date.parse(lead.bound.public_by)) / 86_400_000 }) }),
      ...(match?.proof && cutoff && first && !lead.bound && { days_before_cutoff: (Date.parse(cutoff) - Date.parse(lead.published_on)) / 86_400_000 }),
      verify_url, locator: match?.locator ?? null,
      ...(lead.body_format === 'html' && { original_url: 'https://arxiv.org/html/' + lead.reference }),
      matched_features: match?.hits ?? [], missing_features: required.filter(f => !match?.hits.includes(f)),
      ...(match?.proof && { proof: match.proof }),
    },
  };
}

export const patents = defineMonitor({
  slug: 'patent-prior-art-timeline',
  title: 'Public disclosure timeline',
  audience: 'R&D and patent search teams',
  description: 'Verify patent index leads against publication records. Compare features in one version before a cutoff, then collapse families, arXiv versions and syndicated news for the timeline.',
  credits: 12,
  schema,
  scenarios: [{
    id: 'B036', title: 'Which public document appeared first for a prototype?',
    input: {
      topic: 'Example optical alignment mechanism', cutoff_on: '2026-03-15', required_features: ['sensor', 'feedback'],
      samples: [
        { observed_at: '2026-04-15T10:00:00Z', records: [
          { kind: 'patent', family_id: 'F1', publication_id: 'US20260000001A1', priority_on: '2023-08-10', filed_on: '2024-08-09', published_on: '2026-04-02' },
          { kind: 'arxiv', arxiv_id: '2602.00001v2', published_on: '2026-03-20', features: ['sensor', 'feedback'] },
          { kind: 'news', url: 'https://press.example/story?utm_source=feed', published_on: '2026-02-21' },
        ] },
        { observed_at: '2026-04-22T10:00:00Z', records: [
          { kind: 'patent', family_id: 'F1', publication_id: 'EP1234567A1', priority_on: '2023-08-10', filed_on: '2024-08-09', published_on: '2026-03-01', features: ['sensor', 'feedback'], locator: 'Claim 2' },
          { kind: 'arxiv', arxiv_id: '2602.00001v1', submitted_on: '2026-02-01', published_on: '2026-02-03', features: ['sensor'] },
          { kind: 'news', url: 'https://press.example/story', published_on: '2026-02-21' },
          { kind: 'patent', family_id: 'F2', publication_id: 'WO2025000001A1', priority_on: '2021-02-01', filed_on: '2022-01-10' },
        ] },
      ],
    },
  }],
  analyze({ topic, samples, required_features, cutoff_on, cutoff_source }) {
    let cutoffEvidence;
    const documents = new Map<string, Disclosure>();
    const families = new Map<string, string>();
    const required = [...new Set(required_features)];
    const matches = new Map<Disclosure, Match>();
    const office = new Set<string>();
    const index = new Map<string, Set<string>>();
    const conflicts = new Set<string>();
    const originals = new Map<string, string>();
    const bounds = new Map<string, { proof: UpperBound; reference: string; source: z.output<typeof extraction> }>();
    const ranges = new Map<string, ReleaseRange>();
    const requests = new Map<string, z.output<typeof lead>[]>();
    for (const sample of samples) {
      for (const lead of sample.leads ?? []) {
        const key = lead.kind + ':' + lead.reference;
        const rows = requests.get(key) ?? [];
        rows.push(lead);
        requests.set(key, rows);
      }
    }
    const originalMode = requests.size > 0 || samples.some(s => s.records.some(r => r.kind !== 'patent_index' && r.extraction));
    const unverifiedFeatures = new Set<Disclosure>();
    let undated = 0, future = 0, eligible = 0;
    // Check exact document identities before collapsing different family members or versions.
    for (const sample of samples) {
      const observed = Date.parse(sample.observed_at);
      const observedDay = new Date(observed).toISOString().slice(0, 10);
      for (const row of sample.records) {
        // The selected target only establishes a bibliographic boundary.
        // Neither its claims nor an index entry for it are comparison leads.
        if (cutoff_source) {
          if (row.kind === 'patent_index' && row.publicationNumber === cutoff_source.publication_id) continue;
          if (row.kind === 'patent' && row.publication_id === cutoff_source.publication_id && 'office' in row) {
            cutoffEvidence = { ...cutoff_source, locator: cutoff_source.basis === 'filing' ? 'B220/date' : '@date-publ',
              published_on: row.published_on, filed_on: row.filed_on, verify_url: epLink(row.publication_id, row.published_on) };
            continue;
          }
        }
        if (row.kind === 'patent_index') {
          if (row.publishedUtc != null && row.publishedUtc * 1000 > observed) { future++; continue; }
          const dates = index.get(row.publicationNumber) ?? new Set<string>();
          if (row.publishedUtc != null) dates.add(new Date(row.publishedUtc * 1000).toISOString().slice(0, 10));
          index.set(row.publicationNumber, dates);
          continue;
        }
        const released = row.kind === 'patent' ? undefined : row.published_at;
        if ((row.published_on && row.published_on > observedDay) || (released && Date.parse(released) > observed) ||
            (row.kind === 'news' && ((row.updated_on && row.updated_on > observedDay) ||
              (row.updated_at && Date.parse(row.updated_at) > observed)))) { future++; continue; }
        const reference = referenceOf(row);
        const key = row.kind + ':' + reference;
        if (row.kind === 'arxiv') {
          const range = ranges.get(key) ?? { key, reference, family: reference.replace(/v\d+$/, '') };
          if (row.submitted_on) restrict(range, 'lower', row.submitted_on);
          if (row.atom_published_at) {
            const at = new Date(row.atom_published_at).toISOString();
            restrict(range, 'lower', at.slice(0, 10), at);
          }
          if (row.published_on) {
            restrict(range, 'lower', row.published_on, released);
            restrict(range, 'upper', row.published_on, released);
          }
          ranges.set(key, range);
        }
        if (row.extraction) {
          // A subsequent announcement may date the identical paper. Compare
          // the version's content here, then reconcile actual dates below.
          const original = JSON.stringify(row.kind === 'arxiv' ? { ...row.extraction, published_on: null } : row.extraction);
          if (originals.has(key) && originals.get(key) !== original) conflicts.add(key);
          originals.set(key, original);
        }
        if (row.kind === 'patent' && row.family_id) {
          const known = families.get(key);
          if (known && known !== row.family_id) conflicts.add(key);
          families.set(key, row.family_id);
        }
        if (row.kind === 'arxiv' && row.availability && row.extraction) {
          const range = ranges.get(key)!;
          const { captured_at, announced_month } = row.availability;
          const captured = new Date(captured_at).toISOString();
          const proof: UpperBound = { public_by: captured.slice(0, 10), publication_basis: 'PUBLIC_HTML_CAPTURE', captured_at: captured };
          restrict(range, 'upper', proof.public_by, captured);
          if (announced_month) {
            // A month has no exact release day or time zone. The UTC day
            // after the final local calendar day is a conservative bound.
            const next = new Date(announced_month + '-01T00:00:00Z');
            if (range.month && range.month !== announced_month) conflicts.add(key);
            range.month = announced_month;
            restrict(range, 'lower', new Date(next.getTime() - 86_400_000).toISOString().slice(0, 10));
            next.setUTCMonth(next.getUTCMonth() + 1);
            const latest = next.toISOString().slice(0, 10);
            restrict(range, 'upper', latest);
            if (latest < proof.public_by) {
              proof.public_by = latest;
              proof.publication_basis = 'ORIGINAL_ANNOUNCEMENT_MONTH';
              proof.announced_month = announced_month;
            }
          }
          const old = bounds.get(key);
          if (!old || proof.public_by < old.proof.public_by ||
            (proof.public_by === old.proof.public_by && proof.captured_at < old.proof.captured_at)) {
            bounds.set(key, { proof, reference, source: row.extraction });
          }
          continue;
        }
        if (!row.published_on) { undated++; continue; }
        eligible++;
        const existing = documents.get(key);
        if (existing && existing.published_on !== row.published_on) conflicts.add(key);
        const doc: Disclosure = existing ?? { kind: row.kind, reference, published_on: row.published_on };
        if (row.kind === 'arxiv' && row.body_format && row.extraction) doc.body_format = row.body_format;
        if (released) {
          if (doc.published_at && doc.published_at !== released) conflicts.add(key);
          doc.published_at = released;
        }
        if (row.kind === 'news' && ((row.updated_on && row.updated_on < doc.published_on) ||
          (row.updated_at && doc.published_at && row.updated_at < doc.published_at))) conflicts.add(key);
        if (row.kind === 'patent') {
          if ('office' in row) office.add(reference);
          if ((row.priority_on && doc.priority_on && row.priority_on !== doc.priority_on) ||
              (row.filed_on && doc.filed_on && row.filed_on !== doc.filed_on)) conflicts.add(key);
          if (row.priority_on) doc.priority_on = row.priority_on;
          if (row.filed_on) doc.filed_on = row.filed_on;
          if ((doc.priority_on && doc.priority_on > (doc.filed_on ?? doc.published_on)) ||
              (doc.filed_on && doc.filed_on > doc.published_on)) conflicts.add(key);
        }
        // Date the original publication even if only revised text is available.
        // A current abstract or edited article cannot establish earlier features.
        const uncertainVersion = (row.kind === 'arxiv' && !/v\d+$/.test(reference)) ||
          (row.kind === 'news' && row.updated_on && (row.updated_on > row.published_on ||
            row.updated_at !== row.published_at) && !row.original_verified);
        const hits = required.filter(f => row.features?.includes(f));
        if (uncertainVersion && hits.length) unverifiedFeatures.add(doc);
        const previous = matches.get(doc);
        const best: Match = uncertainVersion || (originalMode && !row.extraction) ? { hits: [], locator: null }
          : row.extraction ? matchOriginal(row.extraction, required, row.kind === 'patent') : { hits, locator: row.locator ?? null };
        if (!previous || best.hits.length > previous.hits.length || (!!best.proof && !previous.proof) ||
          (best.hits.length === previous.hits.length && !!best.proof === !!previous.proof &&
            JSON.stringify(best) < JSON.stringify(previous))) matches.set(doc, best);
        documents.set(key, doc);
      }
    }
    for (const [key, hints] of requests) {
      const range = ranges.get(key);
      if (!range) continue;
      for (const hint of hints) {
        if (hint.kind !== 'arxiv' || !hint.submitted_at) continue;
        const at = new Date(hint.submitted_at).toISOString();
        restrict(range, 'lower', at.slice(0, 10), at);
      }
    }
    verifyReleaseOrder(ranges, conflicts);
    // Prefer a consistent exact date, use a bound only before the cutoff.
    for (const [key, { proof, reference, source }] of bounds) {
      if (documents.has(key)) continue;
      if (!cutoff_on || proof.public_by >= cutoff_on) { undated++; continue; }
      const doc: Disclosure = { kind: 'arxiv', reference, body_format: 'html', published_on: proof.public_by, bound: proof };
      documents.set(key, doc);
      matches.set(doc, matchOriginal(source, required, false));
      eligible++;
    }
    const candidates: Disclosure[] = [];
    for (const [key, doc] of documents) {
      if (conflicts.has(key) || matches.get(doc)?.hits.length === required.length) unverifiedFeatures.delete(doc);
      if (conflicts.has(key)) continue;
      const family = families.get(key);
      if (family) doc.family_id = family;
      candidates.push(doc);
    }
    candidates.sort((a, b) => a.published_on.localeCompare(b.published_on) || a.reference.localeCompare(b.reference));
    const groups = new Set<string>();
    const timeline: (Disclosure | (UpperBound & { kind: string; reference: string; published_on: null }))[] = [];
    const pending: string[] = [];
    const discrepant: string[] = [];
    for (const [id, dates] of index) {
      const doc = documents.get('patent:' + id);
      if (!doc || conflicts.has('patent:' + id)) pending.push(id);
      else if ([...dates].some(d => doc.published_on !== d)) discrepant.push(id);
    }
    const screening = review(candidates, matches, office, required, cutoff_on);
    // Reconcile every requested identity before family grouping. An unrelated
    // original may be reviewed on its own but cannot close an indexed gap.
    const items = [...requests].map(([key, hints]) => {
      const { reference } = hints[0]!;
      const doc = documents.get(key);
      const status = key === 'patent:' + cutoff_source?.publication_id ? 'CUTOFF_SOURCE'
        : conflicts.has(key) ? 'CONFLICT' : !originals.has(key) ? 'NEED_ORIGINAL'
        : !doc ? 'NEED_PUBLIC_DATE'
        : hints.some(h => h.kind === 'patent' && h.indexed_on && h.indexed_on !== doc.published_on) ? 'RECHECK_INDEX_DATE'
        : !matches.get(doc)?.proof ? 'VERIFY_VERSION'
        : doc.published_on === cutoff_on ? 'SAME_DAY' : cutoff_on && doc.published_on > cutoff_on ? 'AFTER_CUTOFF'
        : matches.get(doc)?.hits.length === required.length ? (doc.bound ? 'EARLIER_BY_BOUND' : 'EARLIER_MATCH') : 'CHECK_FEATURES';
      return { reference, status };
    });
    const missing = items.filter(r => r.status === 'NEED_ORIGINAL' || r.status === 'NEED_PUBLIC_DATE' || r.status === 'VERIFY_VERSION').length;
    const report = {
      topic,
      as_of: new Date(Math.max(...samples.map(s => Date.parse(s.observed_at)))).toISOString(),
      earliest_public_on: candidates.find(d => !d.bound)?.published_on ?? null,
      ...(bounds.size && { upper_bound_documents: candidates.filter(d => d.bound).length }),
      ...(cutoffEvidence && { cutoff_evidence: cutoffEvidence }),
      review: screening,
      ...(originalMode && {
        filing_review: screening.matching_documents ? 'PAUSE_FOR_ORIGINAL_REVIEW'
          : conflicts.size ? 'RECONCILE_ORIGINALS' : screening.action === 'VERIFY_SAME_DAY_TIME' ? 'VERIFY_SAME_DAY_TIME'
            : missing ? 'GET_INDEXED_ORIGINALS' : 'NO_CLEARANCE_EXPAND_SEARCH',
        proof_basis: 'Offsets follow matched_features as [claim or paragraph, UTF-16 offset in normalized text]. Check each position and dependency before filing.',
      }),
      ...(conflicts.size && { first_conflict: [...conflicts].sort()[0]!.slice(0, 96) }),
      ...(unverifiedFeatures.size ? { unverified_feature_records: unverifiedFeatures.size } : {}),
      ...(index.size ? { index_check: {
        pending: pending.length, date_disagreements: discrepant.length,
        check_first: [...discrepant.sort(), ...pending.sort()].slice(0, 3),
      } } : {}),
      timeline,
      unique_disclosures: 0, omitted_later_entries: 0, additional_family_members_or_versions: 0,
      repeated_documents: eligible - documents.size,
      excluded: { undated_records: undated, future_records: future, conflicting_documents: conflicts.size },
      limitation: 'Supplied evidence only. Review counts individual documents, timeline groups families and versions. Same-day order is unknown. No legal conclusion.',
    };
    let bytes = Buffer.byteLength(JSON.stringify(report)) + 12;
    let candidate_check;
    if (items.length) {
      const details = { missing, items };
      candidate_check = bytes + Buffer.byteLength(JSON.stringify(details)) + 20 <= 3072
        ? details : { missing, statuses_in_first_seen_order: items.map(r => r.status) };
      bytes += Buffer.byteLength(JSON.stringify(candidate_check)) + 20;
    }
    for (const doc of candidates) {
      const key = groupKey(doc);
      if (groups.has(key)) continue;
      groups.add(key);
      const entry = doc.bound ? { kind: doc.kind, reference: doc.reference, published_on: null, ...doc.bound } : doc;
      bytes += Buffer.byteLength(JSON.stringify(entry)) + 1;
      if (bytes <= 3072) timeline.push(entry);
    }
    return {
      ...report,
      ...(candidate_check && { candidate_check }),
      unique_disclosures: groups.size,
      omitted_later_entries: groups.size - timeline.length,
      additional_family_members_or_versions: candidates.length - groups.size,
    };
  },
});
