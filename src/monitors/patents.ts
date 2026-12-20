import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { canonicalizeComparisonUrl } from '../core/text-extract.js';
import { defineMonitor } from './types.js';

const date = z.string().date().refine(isValidIsoDate);
const instant = z.string().max(40).datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)));
const officeDate = z.string().regex(/^\d{8}$/).transform(s => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6)).pipe(date);
const familyId = z.string().trim().toUpperCase().regex(/^[A-Z0-9._-]{1,48}$/);
const publicationId = z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{2,30}$/);
const feature = z.string().trim().regex(/^[\p{L}\p{N}._-]{1,24}$/u);
const evidence = {
  features: boundedArray(feature, 8).optional().describe('Features checked in this exact document version only. Never inherit them from the family.'),
  locator: z.string().trim().min(1).max(48).regex(/^[^\p{Cc}]+$/u).optional().describe('Claim, section or page to check in the original.'),
};
const published_on = date.nullish().describe('Document publication, public preprint announcement or original news publication date. Omit if unknown.');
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
    arxiv_id: z.string().trim().toLowerCase().max(64)
      .regex(/^(?:\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z.-]+\/\d{7})(?:v[1-9]\d*)?$/)
      .describe('Include the exact version suffix, e.g. v2, to attribute features to a public date.'),
    submitted_on: date.optional(), published_on,
    atom_published_at: instant.optional().describe('Atom entry published is a submission timestamp. Supply published_on only for a verified public announcement.'),
  }),
  z.strictObject({
    ...evidence, kind: z.literal('news'),
    url: z.string().trim().max(384).refine(value => {
      const link = canonicalizeComparisonUrl(value);
      return !!link && link.canonicalUrl.length <= 512 && !!normalizePublicDomain(value) &&
        ![...new URL(value).searchParams.keys()].some(k => /^(?:token|signature|sig|access_token|x-amz-signature|email|api_key)$/i.test(k));
    }).describe('Use the original article URL for syndicated copies.'),
    updated_on: date.optional(), published_on,
    original_verified: z.boolean().optional().describe('For a revised article, confirm the tagged features in the original public copy, not just the latest text.'),
  }),
]).transform(r => r.kind === 'epo' ? {
  kind: 'patent' as const, publication_id: 'EP' + r.publication['doc-number'] + r.publication.kind,
  published_on: r.publication['date-publ'], priority_on: r.B320, filed_on: r.B220, family_id: r.family_id,
  features: r.features, locator: r.locator, office: true,
} : r);
const schema = z.strictObject({
  topic: z.string().trim().min(1).max(100).regex(/^[^\p{Cc}]+$/u),
  cutoff_on: date.optional().describe('Exclusive research cutoff. Same-day publications require time evidence.'),
  required_features: boundedArray(feature, 8, 1).optional().describe('Short IDs to compare within each document.'),
  samples: boundedArray(z.strictObject({
    observed_at: instant,
    records: boundedArray(record, 32),
  }), 64, 1),
});

type Document = Exclude<z.infer<typeof record>, { kind: 'patent_index' }>;
type Disclosure = {
  kind: Document['kind'];
  reference: string;
  published_on: string;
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

type Match = { hits: string[]; locator: string | null };
function review(candidates: Disclosure[], matches: Map<Disclosure, Match>, office: Set<string>,
  required: string[], cutoff?: string) {
  // Rank individual publications before collapsing families. An earlier family
  // member cannot lend its date to a later claim or a revised preprint.
  const earlier = candidates.filter(doc => !cutoff || doc.published_on < cutoff);
  const sameDay = candidates.filter(doc => doc.published_on === cutoff);
  const score = (doc: Disclosure) => matches.get(doc)?.hits.length ?? 0;
  const full = (doc: Disclosure) => score(doc) === required.length;
  const first = earlier.find(full);
  const tied = sameDay.find(full);
  const closest = earlier.reduce<Disclosure | undefined>((best, d) => !best || score(d) > score(best) ? d : best, undefined);
  const lead = first ?? tied ?? closest ?? candidates[0];
  const action = !lead ? 'GET_PUBLIC_DATE' : first ? (cutoff ? 'COMPARE_EARLIER_DISCLOSURE' : 'CHECK_EARLIEST_COPY')
    : tied ? 'VERIFY_SAME_DAY_TIME' : closest ? 'CHECK_MISSING_FEATURES' : 'EXPAND_SEARCH';
  const screening = {
    action, cutoff_on: cutoff ?? null, earlier_documents: cutoff ? earlier.length : null,
    same_day_documents: cutoff ? sameDay.length : null, matching_documents: earlier.filter(full).length,
  };
  if (!lead) return { ...screening, focus: null };
  const match = matches.get(lead);
  const ep = office.has(lead.reference) && lead.reference.match(/^EP(\d+)([AB]\d)$/);
  const verify_url = lead.kind === 'news' ? lead.reference : lead.kind === 'arxiv' ? 'https://arxiv.org/abs/' + lead.reference
    : ep ? 'https://data.epo.org/publication-server/rest/v1.2/publication-dates/' + lead.published_on.replaceAll('-', '') +
      '/patents/EP' + ep[1] + 'NW' + ep[2] + '/document.xml'
      : 'https://patents.google.com/patent/' + lead.reference;
  return {
    ...screening, focus: {
      kind: lead.kind, published_on: lead.published_on, verify_url, locator: match?.locator ?? null,
      matched_features: match?.hits ?? [], missing_features: required.filter(f => !match?.hits.includes(f)),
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
  analyze({ topic, samples, required_features, cutoff_on }) {
    const documents = new Map<string, Disclosure>();
    const families = new Map<string, string>();
    const required = [...new Set(required_features)];
    const matches = new Map<Disclosure, Match>();
    const office = new Set<string>();
    const index = new Map<string, Set<string>>();
    const conflicts = new Set<string>();
    const unverifiedFeatures = new Set<Disclosure>();
    let undated = 0, future = 0, eligible = 0;
    // Check exact document identities before collapsing different family members or versions.
    for (const sample of samples) {
      for (const row of sample.records) {
        if (row.kind === 'patent_index') {
          const dates = index.get(row.publicationNumber) ?? new Set<string>();
          if (row.publishedUtc != null) dates.add(new Date(row.publishedUtc * 1000).toISOString().slice(0, 10));
          index.set(row.publicationNumber, dates);
          continue;
        }
        const reference = referenceOf(row);
        const key = row.kind + ':' + reference;
        if (row.kind === 'patent' && row.family_id) {
          const known = families.get(key);
          if (known && known !== row.family_id) conflicts.add(key);
          families.set(key, row.family_id);
        }
        if (!row.published_on) { undated++; continue; }
        if (row.published_on > sample.observed_at.slice(0, 10)) { future++; continue; }
        eligible++;
        const existing = documents.get(key);
        if (existing && existing.published_on !== row.published_on) conflicts.add(key);
        const doc: Disclosure = existing ?? { kind: row.kind, reference, published_on: row.published_on };
        if (row.kind === 'arxiv' && ((row.submitted_on && row.submitted_on > doc.published_on) ||
            (row.atom_published_at && row.atom_published_at.slice(0, 10) > doc.published_on))) conflicts.add(key);
        if (row.kind === 'news' && row.updated_on && row.updated_on < doc.published_on) conflicts.add(key);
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
          (row.kind === 'news' && row.updated_on && row.updated_on > row.published_on && !row.original_verified);
        const hits = required.filter(f => row.features?.includes(f));
        if (uncertainVersion && hits.length) unverifiedFeatures.add(doc);
        const previous = matches.get(doc);
        const best = uncertainVersion ? { hits: [], locator: null } : { hits, locator: row.locator ?? null };
        if (!previous || best.hits.length > previous.hits.length || (best.hits.length === previous.hits.length &&
            JSON.stringify(best) < JSON.stringify(previous))) matches.set(doc, best);
        documents.set(key, doc);
      }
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
    const timeline: Disclosure[] = [];
    const pending: string[] = [];
    const discrepant: string[] = [];
    for (const [id, dates] of index) {
      const doc = documents.get('patent:' + id);
      if (!doc || conflicts.has('patent:' + id)) pending.push(id);
      else if ([...dates].some(d => doc.published_on !== d)) discrepant.push(id);
    }
    const report = {
      topic,
      as_of: new Date(Math.max(...samples.map(s => Date.parse(s.observed_at)))).toISOString(),
      earliest_public_on: candidates[0]?.published_on ?? null,
      review: review(candidates, matches, office, required, cutoff_on),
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
    for (const doc of candidates) {
      const key = groupKey(doc);
      if (groups.has(key)) continue;
      groups.add(key);
      bytes += Buffer.byteLength(JSON.stringify(doc)) + 1;
      if (bytes <= 3072) timeline.push(doc);
    }
    return {
      ...report,
      unique_disclosures: groups.size,
      omitted_later_entries: groups.size - timeline.length,
      additional_family_members_or_versions: candidates.length - groups.size,
    };
  },
});
