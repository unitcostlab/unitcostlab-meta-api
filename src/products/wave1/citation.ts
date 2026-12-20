import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { classifyCrossref, classifyEuropePmc, classifyOpenAlex, DOI_RE, stripDoiPrefix } from '../../combos/tools/paper-retraction-audit.js';
import { lookupDoiChecks, type RegistryFetcher } from '../../tools/citation-freshness-check/doi.js';
import { defineProduct, UnavailableError } from '../define.js';
import { publicRecord } from './public-json.js';

const doi = z.string().trim().max(160).transform(raw => stripDoiPrefix(raw).toLowerCase())
  .pipe(z.string().regex(DOI_RE).refine(s => !s.split('/').some(p => !p || p === '.' || p === '..'), 'Invalid DOI path.'));
const source = z.enum(['crossref', 'openalex', 'europepmc', 'pubmed']);
const signal = z.enum(['RETRACTED', 'EXPRESSION_OF_CONCERN', 'CORRECTION_OR_UPDATE', 'RETRACTION_NOTICE', 'NO_FLAG', 'NOT_FOUND', 'UNAVAILABLE']);
const registry = z.strictObject({ doi, source, signal });
type Entry = z.infer<typeof registry>;
const work = z.strictObject({
  doi, version_of: doi.optional().describe('Only supply an explicitly documented version relationship.'),
  trial_id: z.string().trim().toUpperCase().regex(/^NCT\d{8}$/).optional(),
  endpoint: z.string().trim().min(1).max(120).optional(),
}).refine(w => w.version_of !== w.doi, 'A version cannot point to itself.');
const inputSchema = z.strictObject({
  works: boundedArray(work, 100, 1),
  registry_records: boundedArray(registry, 400).default([]),
  live: z.boolean().default(false).describe('Send up to ten distinct DOIs to Crossref and Europe PMC. A single DOI also checks OpenAlex.'),
}).superRefine((input, ctx) => {
  const works = new Map(input.works.map(w => [w.doi, w]));
  if (input.live && (works.size > 10 || input.registry_records.length || [...works.keys()].some(id => id.includes(',')))) {
    ctx.addIssue({ code: 'custom', path: ['live'], message: 'Supply up to ten distinct live DOIs or use registry snapshots.' });
  }
  const seen = new Set<string>();
  for (const rec of input.registry_records) {
    const key = rec.doi + ' ' + rec.source;
    if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['registry_records'], message: 'Supply one record per DOI and registry.' });
    seen.add(key);
  }
  for (const row of input.works) {
    if (JSON.stringify(row) !== JSON.stringify(works.get(row.doi))) {
      ctx.addIssue({ code: 'custom', path: ['works'], message: 'Resolve inconsistent metadata for repeated DOIs.' });
    }
  }
});

// Multiple indexed records can share a DOI. Never let an unflagged first row
// hide a retraction, and keep a malformed success envelope distinct from a miss.
function pmcVerdict(data: unknown, key: string): Entry['signal'] {
  const rows = (data as { resultList?: { result?: unknown } })?.resultList?.result;
  if (!Array.isArray(rows)) return 'UNAVAILABLE';
  const exact = rows.filter(r => typeof r?.doi === 'string' && stripDoiPrefix(r.doi).toLowerCase() === key);
  if (!exact.length) return 'NOT_FOUND';
  const signals = new Set<Entry['signal']>(exact.map(row => {
    const types = row.pubTypeList?.pubType;
    const result = classifyEuropePmc({ resultList: { result: [{ ...row, doi: key }] } }, key);
    if (result.isNotice) return 'RETRACTION_NOTICE';
    const typed = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
    if (result.verdict === 'NO_FLAG' && !typed(row.pubType) &&
        !(Array.isArray(types) && types.some(typed)) && row.isRetracted !== 'N') return 'UNAVAILABLE';
    return result.verdict;
  }));
  return signal.options.find(s => signals.has(s)) ?? 'UNAVAILABLE';
}

export async function fetchCitationRecords(key: string, load = publicRecord): Promise<Entry[]> {
  const encoded = encodeURIComponent(key);
  const sources = [
    ['crossref', 'https://api.crossref.org/works/' + encoded, classifyCrossref],
    ['openalex', 'https://api.openalex.org/works/https://doi.org/' + encoded + '?select=doi,title,is_retracted', classifyOpenAlex],
    ['europepmc', 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22' + encoded + '%22&format=json&resultType=core', classifyEuropePmc],
  ] as const;
  const records = await Promise.all(sources.map(async ([source, url, classify]) => {
    const result = await load(url);
    if (result.status !== 'FOUND') return { doi: key, source, signal: result.status };
    if (source === 'europepmc') return { doi: key, source, signal: pmcVerdict(result.data, key) };
    const record = result.data as { doi?: string; message?: { DOI?: string; title?: string[] } };
    if (typeof (source === 'crossref' ? record?.message?.DOI : record?.doi) !== 'string') {
      return { doi: key, source, signal: 'UNAVAILABLE' as const };
    }
    const check = classify(result.data, key);
    if ('isNotice' in check && check.isNotice) return { doi: key, source, signal: 'RETRACTION_NOTICE' as const };
    const verdict = check.verdict;
    return { doi: key, source, signal: source === 'crossref' && verdict === 'NO_FLAG' &&
      !record.message?.title?.[0] ? 'UNAVAILABLE' as const : verdict };
  }));
  if (records.every(r => r.signal === 'UNAVAILABLE')) throw new UnavailableError('All three scholarly registries failed.');
  return records;
}

async function fetchBatch(ids: string[], fetcher?: RegistryFetcher): Promise<Entry[]> {
  const checks = await lookupDoiChecks(ids, fetcher);
  const entries: Entry[] = [];
  for (const [doi, check] of checks) {
    for (const [source, result] of [['crossref', check.crossref], ['europepmc', check.europe_pmc]] as const) {
      const flag = result === 'NO_FLAG_SEEN' ? 'NO_FLAG' : result === 'UPDATE' ? 'CORRECTION_OR_UPDATE'
        : result === 'NOTICE' ? 'RETRACTION_NOTICE' : result;
      entries.push({ doi, source, signal: flag });
    }
  }
  if (entries.every(r => r.signal === 'UNAVAILABLE')) throw new UnavailableError('Both scholarly registry batches failed.');
  return entries;
}

const sample = {
  works: [
    { doi: '10.1234/preprint', version_of: '10.1234/article' },
    { doi: '10.1234/article', trial_id: 'NCT00000001', endpoint: 'primary' },
    { doi: '10.1234/followup', trial_id: 'NCT00000001', endpoint: 'follow-up' },
  ],
  registry_records: [{ doi: '10.1234/article', source: 'crossref', signal: 'NO_FLAG' }],
};
const group = z.object({ dois: z.array(z.string()), trial_id: z.string().optional(), endpoints: z.array(z.string()).optional() });
export const citation = defineProduct({
  index: 23, slug: 'academic-citation-integrity', shortLabel: '#23 Citation Integrity',
  title: 'Academic DOI Retraction & Study Lineage Audit', domain: 'Research integrity',
  audience: 'Review authors, editors and reference managers', matrixGroup: 'devops-software',
  creditsPerCall: 5, openWorldHint: true, tags: ['doi', 'retraction', 'NCT', 'preprint', 'citation'],
  description: 'Prioritize retraction, update and duplicate-study checks. Keep each DOI and trial endpoint separate. Use snapshots or check up to ten distinct DOIs in one live batch. Read decision.action and citation_index first.',
  inputSchema, inputExample: sample,
  scenarios: [
    { id: 'B035', title: 'Group preprints and trial reports', summary: 'Identify linked versions without collapsing different endpoints of the same study.', payload: sample },
    { id: 'C01', title: 'Audit a DOI across three registries', summary: 'Escalate a retraction conflict and disregard a different DOI in the same result set.', payload: {
      works: [{ doi: 'https://doi.org/10.1234/Study' }], registry_records: [
        { doi: '10.1234/study', source: 'crossref', signal: 'RETRACTED' },
        { doi: '10.1234/study', source: 'openalex', signal: 'NO_FLAG' },
        { doi: '10.1234/notice', source: 'europepmc', signal: 'RETRACTED' },
      ],
    } },
  ],
  outputSchema: z.object({
    decision: z.object({
      action: z.enum(['REVIEW_RETRACTION', 'REVIEW_CONCERN', 'CHECK_UPDATE', 'CHECK_NOTICE', 'VERIFY_REFERENCE',
        'REVIEW_LINEAGE', 'CHECK_COVERAGE', 'NO_FLAG_SEEN']),
      citation_index: z.number().int().nullable().describe('Zero-based first priority in the deduplicated citations list.'),
      unverified: z.number().int(), linked_to_flag: z.array(z.number().int())
        .describe('Other citation indexes linked to a flagged version. Review them without transferring its verdict.'),
    }),
    mode: z.enum(['LIVE', 'SNAPSHOT']), duplicate_dois: z.number().int(), unmatched_records: z.number().int(),
    citations: z.array(z.object({
      doi: z.string(), verdict: z.enum(['CONFLICT_REVIEW', 'RETRACTION_REVIEW', 'CONCERN', 'CHECK_NOTICE', 'CHECK_UPDATE', 'NO_FLAG_SEEN', 'UNVERIFIED']),
      signals: z.array(z.object({ source, signal })), conflict: z.boolean(),
    })),
    linked_versions: z.array(group), shared_trials: z.array(group), limitation: z.string(),
  }),
  async run(input, runtime) {
    const works = new Map(input.works.map(w => [w.doi, w]));
    const entries = !input.live ? input.registry_records : works.size > 1
      ? await fetchBatch([...works.keys()], runtime.citationRegistryFetcher)
      : await fetchCitationRecords(input.works[0]!.doi, url => publicRecord(url, runtime.citationRegistryFetcher));
    const byDoi = new Map<string, Entry[]>();
    let unmatched = 0;
    for (const e of entries) {
      if (!works.has(e.doi)) { unmatched++; continue; }
      const list = byDoi.get(e.doi) ?? [];
      list.push(e);
      byDoi.set(e.doi, list);
    }
    const adjacent = new Map<string, Set<string>>();
    const trials = new Map<string, typeof input.works>();
    const citations = Array.from(works.values(), item => {
      if (item.version_of) {
        for (const [a, b] of [[item.doi, item.version_of], [item.version_of, item.doi]] as const) {
          const edges = adjacent.get(a) ?? new Set<string>();
          adjacent.set(a, edges.add(b));
        }
      }
      if (item.trial_id) {
        const trial = trials.get(item.trial_id) ?? [];
        trial.push(item);
        trials.set(item.trial_id, trial);
      }
      const records = byDoi.get(item.doi) ?? [];
      const flags = new Set(records.map(r => r.signal));
      const conflict = flags.has('RETRACTED') && flags.has('NO_FLAG');
      const verdict = conflict ? 'CONFLICT_REVIEW' : flags.has('RETRACTED') ? 'RETRACTION_REVIEW'
        : flags.has('EXPRESSION_OF_CONCERN') ? 'CONCERN' : flags.has('RETRACTION_NOTICE') ? 'CHECK_NOTICE'
        : flags.has('CORRECTION_OR_UPDATE') ? 'CHECK_UPDATE'
        : flags.has('NO_FLAG') ? 'NO_FLAG_SEEN' : 'UNVERIFIED';
      return { doi: item.doi, verdict, conflict, signals: records.map(({ source, signal }) => ({ source, signal })) };
    });
    const linked_versions = [];
    const seen = new Set<string>();
    for (const key of adjacent.keys()) {
      if (seen.has(key)) continue;
      const members = new Set([key]);
      for (const doi of members) {
        seen.add(doi);
        for (const peer of adjacent.get(doi) ?? []) members.add(peer);
      }
      linked_versions.push({ dois: [...members].sort() });
    }
    const shared_trials = Array.from(trials).filter(([, list]) => list.length > 1).map(([trial_id, list]) => ({
      trial_id, dois: list.map(w => w.doi), endpoints: list.map(w => w.endpoint ?? 'UNSPECIFIED'),
    }));
    const index = new Map(citations.map((row, i) => [row.doi, i]));
    const highRisk = (i: number) => ['CONFLICT_REVIEW', 'RETRACTION_REVIEW', 'CONCERN'].includes(citations[i]!.verdict);
    const linked_to_flag = linked_versions.flatMap(group => {
      const members = group.dois.flatMap(id => index.get(id) ?? []);
      return members.some(highRisk) ? members.filter(i => !highRisk(i)) : [];
    });
    const priorities = [
      ['CONFLICT_REVIEW', 'REVIEW_RETRACTION'], ['RETRACTION_REVIEW', 'REVIEW_RETRACTION'], ['CONCERN', 'REVIEW_CONCERN'],
      ['CHECK_NOTICE', 'CHECK_NOTICE'], ['CHECK_UPDATE', 'CHECK_UPDATE'], ['UNVERIFIED', 'VERIFY_REFERENCE'],
    ] as const;
    const first = priorities.find(([flag]) => citations.some(c => c.verdict === flag));
    const incomplete = citations.findIndex(c => c.signals.filter(s => s.signal === 'NO_FLAG').length < 2 ||
      c.signals.some(s => s.signal === 'UNAVAILABLE'));
    const lineage = linked_versions.length > 0 || shared_trials.length > 0;
    const action = first?.[1] ?? (lineage ? 'REVIEW_LINEAGE' : incomplete >= 0 ? 'CHECK_COVERAGE' : 'NO_FLAG_SEEN');
    return { mode: input.live ? 'LIVE' : 'SNAPSHOT', citations, duplicate_dois: input.works.length - works.size,
      decision: { action, linked_to_flag, unverified: citations.filter(c => c.verdict === 'UNVERIFIED').length,
        citation_index: first ? citations.findIndex(c => c.verdict === first[0]) : !lineage && incomplete >= 0 ? incomplete : null },
      unmatched_records: unmatched, linked_versions, shared_trials,
      limitation: 'Sources can share an origin. Review linked versions and endpoints manually. Batch updates include possible concerns. An unflagged paper may still be invalid.' };
  },
});
