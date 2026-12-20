import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { classifyCrossref, classifyEuropePmc, classifyOpenAlex, stripDoiPrefix } from '../../combos/tools/paper-retraction-audit.js';
import { lookupDoiChecks, type RegistryFetcher } from '../../tools/citation-freshness-check/doi.js';
import { defineProduct, UnavailableError } from '../define.js';
import { publicRecord } from './public-json.js';
import { safePublicFetch } from '../../core/safe-http.js';
import { CitationLinks, doi, registrySnapshot, stale, today } from './citation-links.js';
import { pressDecision, pressGate, proofFiles } from './citation-proof.js';

const source = z.enum(['crossref', 'openalex', 'europepmc', 'pubmed']);
const signal = z.enum(['RETRACTED', 'EXPRESSION_OF_CONCERN', 'CORRECTION_OR_UPDATE', 'RETRACTION_NOTICE', 'NO_FLAG', 'NOT_FOUND', 'UNAVAILABLE']);
const registry = z.strictObject({ doi, source, signal, observed_on: z.string().date().optional() });
type Entry = z.infer<typeof registry>;
const work = z.strictObject({
  doi, version_of: doi.optional().describe('Only supply an explicitly documented version relationship.'),
  trial_id: z.string().trim().toUpperCase().regex(/^NCT\d{8}$/).optional(),
  endpoint: z.string().trim().min(1).max(120).optional(),
}).refine(w => w.version_of !== w.doi, 'A version cannot point to itself.');
const inputSchema = z.strictObject({
  works: z.union([boundedArray(work, 100, 1), proofFiles]),
  registry_records: boundedArray(registry, 400).default([]),
  registry_snapshot: registrySnapshot.optional().describe('Replay registry response bodies captured on one UTC day. Seven-day editorial recheck window.'),
  live: z.boolean().default(false).describe('Send up to ten distinct DOIs to Crossref and Europe PMC. A single DOI also checks OpenAlex and up to two linked records. A quoted JATS replacement may request one full Crossref record.'),
}).transform(input => {
  const proof = Array.isArray(input.works) ? undefined : input.works;
  const works: z.infer<typeof work>[] = Array.isArray(input.works) ? input.works : input.works.dois.map(doi => ({ doi }));
  return { ...input, works, ...(proof && { proof }) };
}).superRefine((input, ctx) => {
  const works = new Map(input.works.map(w => [w.doi, w]));
  if (input.proof && !input.live && !input.registry_snapshot) {
    ctx.addIssue({ code: 'custom', path: ['works'], message: 'A press check requires raw registry_snapshot responses or live=true.' });
  }
  if (input.live && (works.size > 10 || input.registry_records.length || [...works.keys()].some(id => id.includes(',')))) {
    ctx.addIssue({ code: 'custom', path: ['live'], message: 'Supply up to ten distinct live DOIs or use registry snapshots.' });
  }
  const snap = input.registry_snapshot;
  if (snap && (input.live || input.registry_records.length || !(snap.crossref.length || snap.openalex.length || snap.europepmc))) {
    ctx.addIssue({ code: 'custom', path: ['registry_snapshot'], message: 'Use one non-empty registry snapshot or supplied signals or live mode.' });
  }
  if (snap && (new Set(snap.crossref.map(r => r.message.DOI)).size !== snap.crossref.length ||
    new Set(snap.openalex.map(r => r.doi)).size !== snap.openalex.length)) {
    ctx.addIssue({ code: 'custom', path: ['registry_snapshot'], message: 'Resolve duplicate Crossref or OpenAlex DOI records.' });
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
function pmcVerdict(data: unknown, key: string, links?: CitationLinks): Entry['signal'] {
  const rows = (data as { resultList?: { result?: unknown } })?.resultList?.result;
  if (!Array.isArray(rows) || rows.length > 64) return 'UNAVAILABLE';
  const count = (data as { hitCount?: number }).hitCount;
  if (count !== undefined && count !== rows.length) links?.at(key).gaps.add('INCOMPLETE_PMC_PAGE');
  const exact = rows.filter(r => typeof r?.doi === 'string' && stripDoiPrefix(r.doi).toLowerCase() === key);
  if (!exact.length) return 'NOT_FOUND';
  const signals = new Set<Entry['signal']>(exact.map(row => {
    links?.pmc(row);
    const types = row.pubTypeList?.pubType;
    const result = classifyEuropePmc({ resultList: { result: [{ ...row, doi: key }] } }, key);
    if (result.isNotice) return 'RETRACTION_NOTICE';
    const typed = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
    if (result.verdict === 'NO_FLAG' && !typed(row.pubType) &&
        !(Array.isArray(types) && types.some(typed)) && row.isRetracted !== 'N') return 'UNAVAILABLE';
    return result.verdict;
  }));
  if (signals.size > 1) links?.at(key).gaps.add('CONFLICTING_PMC_ROWS');
  return signal.options.find(s => signals.has(s)) ?? 'UNAVAILABLE';
}

export async function fetchCitationRecords(key: string, load = publicRecord, links?: CitationLinks): Promise<Entry[]> {
  const encoded = encodeURIComponent(key);
  const sources = [
    ['crossref', 'https://api.crossref.org/works/' + encoded, classifyCrossref],
    ['openalex', 'https://api.openalex.org/works/https://doi.org/' + encoded + '?select=doi,title,is_retracted', classifyOpenAlex],
    ['europepmc', 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22' + encoded + '%22&format=json&resultType=core', classifyEuropePmc],
  ] as const;
  const records = await Promise.all(sources.map(async ([source, url, classify]) => {
    const result = await load(url);
    if (result.status !== 'FOUND') return { doi: key, source, signal: result.status };
    if (source === 'europepmc') return { doi: key, source, signal: pmcVerdict(result.data, key, links) };
    const record = result.data as { doi?: string; message?: { DOI?: string } };
    if (typeof (source === 'crossref' ? record?.message?.DOI : record?.doi) !== 'string') {
      return { doi: key, source, signal: 'UNAVAILABLE' as const };
    }
    if (source === 'crossref') links?.crossref(key, result.data);
    const check = classify(result.data, key);
    if (check.verdict === 'NOT_FOUND') links?.at(key).gaps.add('IDENTIFIER_MISMATCH');
    if ('isNotice' in check && check.isNotice) return { doi: key, source, signal: 'RETRACTION_NOTICE' as const };
    const verdict = check.verdict;
    return { doi: key, source, signal: source === 'crossref' && verdict === 'NO_FLAG' &&
      !check.title?.trim() ? 'UNAVAILABLE' as const : verdict };
  }));
  if (records.every(r => r.signal === 'UNAVAILABLE')) throw new UnavailableError('All three scholarly registries failed.');
  if (links) await links.follow(key, load);
  return records;
}

function replay(snap: z.infer<typeof registrySnapshot>, links: CitationLinks) {
  const entries: Entry[] = [];
  for (const body of snap.crossref) {
    const doi = body.message.DOI;
    links.crossref(doi, body);
    entries.push({ doi, source: 'crossref', signal: links.at(doi).signal ?? 'UNAVAILABLE' });
  }
  for (const row of snap.openalex) {
    entries.push({ doi: row.doi, source: 'openalex', signal: row.is_retracted ? 'RETRACTED' : 'NO_FLAG' });
  }
  for (const doi of new Set(snap.europepmc?.resultList.result.map(r => r.doi))) {
    entries.push({ doi, source: 'europepmc', signal: pmcVerdict(snap.europepmc, doi, links) });
  }
  return entries;
}

async function fetchBatch(ids: string[], links: CitationLinks, fetcher?: RegistryFetcher, quotedReplacement?: string): Promise<Entry[]> {
  // Reuse #17's two exact-DOI batch requests. Inspect the same bounded
  // envelopes for relations and typed concerns that its generic UPDATE omits.
  const load: RegistryFetcher = fetcher ?? (url => safePublicFetch(url, {
    timeoutMs: 4000, maxBytes: 160 * 1024, maxRedirects: 0, headers: { Accept: 'application/json' },
  }));
  const pmc = new Map<string, Entry['signal']>();
  const batch = lookupDoiChecks(ids, async url => {
    const result = await load(url);
    if (result.status === 200 && !result.truncated && result.finalUrl === url) {
      const data = JSON.parse(result.bodyText);
      if (url.startsWith('https://api.crossref.org/')) {
        const items = data?.message?.items;
        if (Array.isArray(items) && items.length <= 10) {
          for (const row of items) {
            const key = doi.safeParse(row?.DOI).data;
            if (key && ids.includes(key)) links.crossref(key, { message: row });
          }
        }
      } else {
        for (const id of ids) pmc.set(id, pmcVerdict(data, id, links));
      }
    }
    return result;
  });
  // The lite batch omits abstracts. For one changed, verbatim supporting
  // citation, compare a full work record without sending the manuscript.
  const [checks, full] = await Promise.all([batch, quotedReplacement ?
    publicRecord('https://api.crossref.org/works/' + encodeURIComponent(quotedReplacement), fetcher) : null]);
  if (quotedReplacement && full) {
    const facts = links.at(quotedReplacement);
    if (full.status !== 'FOUND') facts.gaps.add('GET_REPLACEMENT_ABSTRACT');
    else {
      const detail = new CitationLinks(links.observed);
      detail.crossref(quotedReplacement, full.data);
      const row = detail.at(quotedReplacement);
      if (row.signal !== 'NO_FLAG' || row.title !== facts.title || row.gaps.size || row.versions.size ||
        [...row.trials].some(nct => !facts.trials.has(nct))) facts.gaps.add('REPLACEMENT_RECORD_CONFLICT');
      else for (const abstract of row.abstracts) facts.abstracts.add(abstract);
      if (facts.abstracts.size > 1) facts.gaps.add('ABSTRACT_CONFLICT');
    }
  }
  const entries: Entry[] = [];
  for (const [doi, check] of checks) {
    for (const [source, result] of [['crossref', check.crossref], ['europepmc', check.europe_pmc]] as const) {
      const flag = result === 'NO_FLAG_SEEN' ? 'NO_FLAG' : result === 'UPDATE' ? 'CORRECTION_OR_UPDATE'
        : result === 'NOTICE' ? 'RETRACTION_NOTICE' : result;
      const specific = source === 'crossref' ? links.at(doi).signal : pmc.get(doi);
      entries.push({ doi, source, signal: flag === 'RETRACTED' || !specific || specific === 'NOT_FOUND' ? flag : specific });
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
  description: 'Audit DOI withdrawals, notices and study overlap. Submit works as DOI rows or JATS proof files. Read press_gate for the exact print handoff deadline and publication for individual holds. Live checks accept up to ten DOIs.',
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
        'REVIEW_LINEAGE', 'CHECK_COVERAGE', 'NO_FLAG_SEEN', 'FIX_BACKGROUND_CITATIONS',
        'HOLD_PUBLICATION', 'LOCK_PASSED_ESCALATE', 'CLEAR_CITATION_GATE']),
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
    press_gate: pressGate.optional().describe('For these exact JATS bytes and the stated lock time only. Checks reference integrity, not the validity of the research.'),
    publication: z.object({
      hold: z.array(z.number().int()), exclude_as_support: z.array(z.number().int()),
      duplicate_rows: z.array(z.number().int()), observed_on: z.string().date().nullable(),
      checks: z.array(z.object({
        index: z.number().int(), action: z.enum(['OMIT_AS_SUPPORT', 'RESOLVE_CONFLICT', 'GET_NOTICE',
          'CHECK_ORIGINAL', 'COMPARE_VERSIONS', 'CHECK_STUDY_OVERLAP', 'COMPARE_UPDATE', 'REFRESH_RECORDS']),
        gaps: z.array(z.string()), notice_doi: z.string().optional(), related_doi: z.string().optional(),
        notice_date: z.string().date().optional(), published: z.string().date().optional(),
        trial_id: z.string().optional(), target_doi: z.string().optional(),
      })),
      omitted_checks: z.number().int().optional(),
    }),
    detail_subset: z.object({ total: z.number(), original_indexes: z.array(z.number()) }).optional(),
  }),
  async run(input, runtime) {
    const startedAt = new Date(Date.now()).toISOString(), snap = input.registry_snapshot;
    const registryAt = input.live ? startedAt : snap?.observed_on.includes('T') ? snap.observed_on : undefined;
    const observed = registryAt ? new Date(registryAt).toISOString().slice(0, 10) : snap?.observed_on;
    const links = new CitationLinks(observed ?? startedAt.slice(0, 10));
    const works = new Map(input.works.map(w => [w.doi, { ...w }]));
    const entries = snap ? replay(snap, links) : !input.live ? input.registry_records : works.size > 1
      ? await fetchBatch([...works.keys()], links, runtime.citationRegistryFetcher, input.proof?.quotedReplacement)
      : await fetchCitationRecords(input.works[0]!.doi, url => publicRecord(url, runtime.citationRegistryFetcher), links);
    const now = today();
    const staleSnapshot = registryAt ? stale(registryAt, Date.now()) : observed && stale(observed, now);
    const byDoi = new Map<string, Entry[]>();
    const referenced = new Set<string>();
    for (const id of works.keys()) {
      const facts = links.at(id);
      for (const peer of facts.versions) {
        referenced.add(peer);
        for (const notice of links.at(peer).incoming.keys()) referenced.add(notice);
      }
      for (const notice of facts.incoming.keys()) referenced.add(notice);
    }
    let unmatched = 0;
    for (const e of entries) {
      if (!works.has(e.doi) && !referenced.has(e.doi)) { unmatched++; continue; }
      const list = byDoi.get(e.doi) ?? [];
      list.push(e);
      byDoi.set(e.doi, list);
    }
    for (const [id, records] of byDoi) {
      const facts = links.at(id);
      if (facts.signal === 'RETRACTION_NOTICE' && records.some(r =>
        ['RETRACTED', 'CORRECTION_OR_UPDATE', 'EXPRESSION_OF_CONCERN'].includes(r.signal))) {
        facts.gaps.add('NOTICE_STATUS_CONFLICT');
      }
      if (referenced.has(id) && records.some(r => r.signal === 'RETRACTED') && records.some(r => r.signal === 'NO_FLAG')) {
        facts.gaps.add('LINKED_STATUS_CONFLICT');
      }
    }
    const adjacent = new Map<string, Set<string>>();
    const trials = new Map<string, typeof input.works>();
    for (const [id, facts] of links.facts) {
      for (const other of facts.versions) {
        if (works.has(other)) links.at(other).versions.add(id);
      }
      for (const target of facts.outgoing.keys()) {
        if (works.has(target) && !links.at(target).incoming.has(id)) links.at(target).gaps.add('UNRECIPROCATED_NOTICE');
      }
    }
    const citations = Array.from(works.values(), item => {
      const facts = links.at(item.doi);
      if (item.trial_id) facts.trials.add(item.trial_id);
      if (facts.trials.size > 1) { facts.gaps.add('TRIAL_CONFLICT'); delete item.trial_id; }
      else item.trial_id = [...facts.trials][0];
      if (item.version_of) {
        if (facts.versions.size && !facts.versions.has(item.version_of)) facts.gaps.add('VERSION_CONFLICT');
        facts.versions.add(item.version_of);
      }
      for (const peer of facts.versions) {
        for (const [a, b] of [[item.doi, peer], [peer, item.doi]] as const) {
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
      const conflict = flags.has('RETRACTED') && (flags.has('NO_FLAG') || flags.has('RETRACTION_NOTICE'));
      const verdict = conflict ? 'CONFLICT_REVIEW' : flags.has('RETRACTED') ? 'RETRACTION_REVIEW'
        : flags.has('EXPRESSION_OF_CONCERN') ? 'CONCERN' : flags.has('RETRACTION_NOTICE') ? 'CHECK_NOTICE'
        : flags.has('CORRECTION_OR_UPDATE') ? 'CHECK_UPDATE'
        : flags.has('NO_FLAG') ? 'NO_FLAG_SEEN' : 'UNVERIFIED';
      return { doi: item.doi, verdict, conflict, signals: records.map(({ source, signal }) => ({ source, signal })) };
    });
    // "version_of" is directed. A closed loop cannot designate an original.
    for (const work of works.values()) {
      const path = new Set<string>();
      let cursor: string | undefined = work.doi;
      while (cursor) {
        if (path.has(cursor)) { links.at(work.doi).gaps.add('VERSION_CYCLE'); break; }
        path.add(cursor);
        cursor = works.get(cursor)?.version_of;
      }
    }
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
      return group.dois.some(id => ['RETRACTED', 'EXPRESSION_OF_CONCERN'].includes(links.at(id).signal ?? '') ||
        byDoi.get(id)?.some(r => r.signal === 'RETRACTED' || r.signal === 'EXPRESSION_OF_CONCERN')) ||
        members.some(highRisk) ? members.filter(i => !highRisk(i)) : [];
    });
    const studyCheck = new Map(shared_trials.map(t => {
      const endpoints = new Set(t.endpoints.map(e => e.toLowerCase()));
      return [t.trial_id, endpoints.has('unspecified') ? 'GET_STUDY_ENDPOINTS'
        : endpoints.size === t.endpoints.length ? 'RETAIN_SEPARATE_ENDPOINTS' : 'CHECK_OVERLAPPING_COHORT'];
    }));
    const duplicate_rows: number[] = [];
    const unique = new Set<string>();
    input.works.forEach(({ doi }, i) => { if (unique.has(doi)) duplicate_rows.push(i); else unique.add(doi); });
    const hold: number[] = [], exclude_as_support: number[] = [];
    const checks = citations.flatMap((c, i) => {
      const facts = links.at(c.doi), gaps = new Set(facts.gaps);
      const records = byDoi.get(c.doi) ?? [];
      if (staleSnapshot || records.some(r => r.observed_on && stale(r.observed_on, now))) {
        gaps.add('STALE_OR_FUTURE_SNAPSHOT');
      }
      if (!input.live && !snap && records.some(r => !r.observed_on)) gaps.add('UNDATED_SIGNALS');
      if (c.conflict) gaps.add('REGISTRY_CONFLICT');
      if (records.some(r => r.signal === 'UNAVAILABLE')) gaps.add('REGISTRY_OUTAGE');
      if (!records.some(r => r.source === 'crossref' && !['NOT_FOUND', 'UNAVAILABLE'].includes(r.signal))) {
        gaps.add('GET_CROSSREF_RECORD');
      }
      if (c.verdict === 'NO_FLAG_SEEN' && (records.filter(r => r.signal === 'NO_FLAG').length < 2 ||
        records.some(r => r.signal === 'NOT_FOUND'))) gaps.add('CHECK_REGISTRY_COVERAGE');
      const trial = works.get(c.doi)?.trial_id;
      const study = trial && studyCheck.get(trial);
      if (study) gaps.add(study);
      const peers = [...(adjacent.get(c.doi) ?? [])].sort();
      const peer = peers.find(id => links.at(id).signal === 'RETRACTED') ?? peers[0];
      if (peer) {
        if (peers.length > 1) gaps.add('MULTIPLE_VERSIONS');
        const other = links.at(peer);
        if (other.signal === 'RETRACTION_NOTICE' || facts.incoming.has(peer) || facts.outgoing.has(peer)) gaps.add('VERSION_ROLE_CONFLICT');
        if (facts.supersededBy.has(peer) && other.supersededBy.has(c.doi)) gaps.add('VERSION_DIRECTION_CONFLICT');
        if (other.signal === 'UNAVAILABLE' || !other.signal && !index.has(peer)) gaps.add('GET_LINKED_VERSION');
        if (linked_to_flag.includes(i)) gaps.add('LINKED_VERSION_FLAG');
        if (trial && other.trials.size && !other.trials.has(trial)) gaps.add('TRIAL_CONFLICT');
        if (other.gaps.has('LINKED_STATUS_CONFLICT')) gaps.add('LINKED_STATUS_CONFLICT');
        if (other.gaps.size) gaps.add('CHECK_LINKED_RECORD');
      }
      const risk = ['RETRACTION_REVIEW', 'CONFLICT_REVIEW'].includes(c.verdict);
      const proofId = !risk && peer && links.at(peer).signal === 'RETRACTED' ? peer : c.doi;
      const proof = links.notice(proofId);
      if (proof?.problem) gaps.add(proof.problem);
      if (risk && !proof) gaps.add('GET_NOTICE');
      if (c.verdict === 'NO_FLAG_SEEN' && !gaps.size && !peer) return [];
      // Only the cited work itself can be excluded. A related preprint never
      // inherits a retraction and a correction never clears a withdrawal.
      const exclude = risk && proof && !gaps.size && facts.signal === 'RETRACTED';
      (exclude ? exclude_as_support : hold).push(i);
      const action = exclude ? 'OMIT_AS_SUPPORT' : c.conflict || proof?.problem?.endsWith('MISMATCH') ||
        [...gaps].some(g => g.includes('CONFLICT')) ? 'RESOLVE_CONFLICT'
        : gaps.has('STALE_OR_FUTURE_SNAPSHOT') || gaps.has('REGISTRY_OUTAGE') && proof && !proof.problem ? 'REFRESH_RECORDS'
        : risk ? 'GET_NOTICE' : c.verdict === 'CHECK_NOTICE' ? 'CHECK_ORIGINAL'
        : c.verdict === 'CHECK_UPDATE' || c.verdict === 'CONCERN' ? 'COMPARE_UPDATE'
        : peer ? 'COMPARE_VERSIONS' : study ? 'CHECK_STUDY_OVERLAP' : 'REFRESH_RECORDS';
      return [{ index: i, action, gaps: [...gaps], ...(peer && { related_doi: peer }),
        ...(proof && { notice_doi: proof.notice, notice_date: proof.date, published: links.at(proofId).published }),
        ...(facts.outgoing.size === 1 && { target_doi: [...facts.outgoing.keys()][0] }),
        ...(trial && { trial_id: trial }) }];
    });
    const priorities = [
      ['CONFLICT_REVIEW', 'REVIEW_RETRACTION'], ['RETRACTION_REVIEW', 'REVIEW_RETRACTION'], ['CONCERN', 'REVIEW_CONCERN'],
      ['CHECK_NOTICE', 'CHECK_NOTICE'], ['CHECK_UPDATE', 'CHECK_UPDATE'], ['UNVERIFIED', 'VERIFY_REFERENCE'],
    ] as const;
    const first = priorities.find(([flag]) => citations.some(c => c.verdict === flag));
    const lineage = linked_versions.length > 0 || shared_trials.length > 0;
    const gate = input.proof && pressDecision(input.proof, links, index, hold, exclude_as_support, registryAt, Date.now());
    const action = gate?.action ?? first?.[1] ?? (lineage ? 'REVIEW_LINEAGE' : hold.length ? 'CHECK_COVERAGE' : 'NO_FLAG_SEEN');
    const focus = gate ? gate.first_affected?.doi_index ?? null
      : first ? citations.findIndex(c => c.verdict === first[0]) : linked_to_flag[0] ?? hold[0] ?? null;
    checks.sort((a, b) => Number(b.index === focus) - Number(a.index === focus));
    const output = { mode: input.live ? 'LIVE' : 'SNAPSHOT', citations, duplicate_dois: duplicate_rows.length,
      decision: { action, linked_to_flag, unverified: citations.filter(c => c.verdict === 'UNVERIFIED').length, citation_index: focus },
      ...(gate && { press_gate: gate }),
      publication: { hold, exclude_as_support, duplicate_rows, checks, observed_on: observed ?? null },
      unmatched_records: unmatched, linked_versions, shared_trials,
      limitation: 'Use as support only. No flag does not validate findings. Shared notices are one chain. Recheck held work before publication.' };
    if (Buffer.byteLength(JSON.stringify(output)) <= 3072) return output;
    // Preserve every disposition and the priority record. All publication
    // indexes still address the full deduplicated input, even on a short page.
    const indexes = [focus ?? 0];
    const compact = { ...output, linked_versions: [], shared_trials: [],
      citations: [citations[indexes[0]!]!], decision: { ...output.decision, citation_index: focus === null ? null : 0 },
      publication: { ...output.publication, checks: checks.slice(0, 1), omitted_checks: Math.max(0, checks.length - 1) },
      detail_subset: { total: citations.length, original_indexes: indexes },
      limitation: 'Detail subset. Hold, exclude, checks and linked indexes refer to unique input DOIs. Replay smaller groups for omitted detail. No flag is not validation.' };
    for (let i = 0; i < citations.length; i++) {
      if (i === indexes[0]) continue;
      indexes.push(i);
      compact.citations.push(citations[i]!);
      if (Buffer.byteLength(JSON.stringify(compact)) > 3072) {
        indexes.pop();
        compact.citations.pop();
        break;
      }
    }
    if (Buffer.byteLength(JSON.stringify(compact)) > 3072) {
      // Keep all row dispositions even if one pathological metadata record
      // exceeds the detail allowance. It must be queried separately.
      compact.publication.omitted_checks += compact.publication.checks.length;
      compact.publication.checks = [];
    }
    return compact;
  },
});
