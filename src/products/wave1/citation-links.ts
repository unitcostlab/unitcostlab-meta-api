import { z } from 'zod';
import { registryTime, outsideRegistryWindow } from './citation-kyb-time.js';
import { boundedArray } from '../../core/bounded-array.js';
import { classifyCrossref, DOI_RE, stripDoiPrefix } from '../../combos/tools/paper-retraction-audit.js';
import type { publicRecord } from './public-json.js';

export const doi = z.string().trim().max(160).transform(raw => stripDoiPrefix(raw).toLowerCase())
  .pipe(z.string().regex(DOI_RE).refine(s => !s.split('/').some(p => !p || p === '.' || p === '..'), 'Invalid DOI path.'));

export const registrySnapshot = z.strictObject({
  observed_on: z.union([z.string().date(), registryTime])
    .describe('UTC day or exact capture timestamp with timezone. Proof checks require an exact timestamp.'),
  crossref: boundedArray(z.object({ message: z.object({ DOI: doi }).passthrough() }), 32).default([])
    .describe('Unmodified /works/{doi} responses, including any linked notices or versions.'),
  openalex: boundedArray(z.object({ doi, is_retracted: z.boolean() }), 32).default([]),
  europepmc: z.object({
    hitCount: z.number().int().nonnegative().optional(),
    resultList: z.object({ result: boundedArray(z.object({ doi }).passthrough(), 64) }),
  }).optional(),
});

type Row = Record<string, unknown>;
const object = (v: unknown): Row | undefined => v && typeof v === 'object' && !Array.isArray(v) ? v as Row : undefined;
const key = (value: unknown) => typeof value === 'string' && value.length <= 160 ? doi.safeParse(value).data : undefined;
const day = z.string().date();
export const today = () => new Date(Date.now()).toISOString().slice(0, 10);
export const stale = outsideRegistryWindow;

// A reciprocal update-to edge can survive a publisher's correction. Require
// an affirmative notice heading before treating that edge as a full withdrawal.
function fullNotice(title: string | undefined) {
  if (!title || title.length > 2000) return false;
  const value = title.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const heading = /^(?:retraction(?: notice| note)?|notice of retraction)(?=$|[.:–—-]| (?:of|to|for)\b| [:–—-])/i.exec(value);
  if (!heading) return false;
  const rest = value.slice(heading[0].length);
  return !/\b(?:no|not|never|only|in part|partial\w*|limited|cancel\w*|retract\w*|withdraw\w*|resc\w*|reinstat\w*|revers\w*|revok\w*|correction|errat\w*|corrigend\w*|clarification|concern|figure|table|panel)\b|[?？]|撤销|部分撤稿|恢复发表/i.test(rest);
}

// Do not manufacture January 1st for partial Crossref dates.
function published(value: unknown): string | undefined {
  const parts = object(value)?.['date-parts'];
  if (!Array.isArray(parts) || parts.length !== 1 || !Array.isArray(parts[0])) return;
  const first: unknown[] = parts[0];
  if (first.length !== 3 || !first.every(Number.isInteger)) return;
  return day.safeParse(first.map(n => String(n).padStart(2, '0')).join('-')).data;
}

export interface CitationFacts {
  title?: string;
  abstracts: Set<string>;
  trials: Set<string>;
  gaps: Set<string>;
  versions: Set<string>;
  supersededBy: Set<string>;
  published?: string;
  signal?: ReturnType<typeof classifyCrossref>['verdict'] | 'RETRACTION_NOTICE';
  incoming: Map<string, string | undefined>;
  outgoing: Map<string, string | undefined>;
}
export class CitationLinks {
  readonly facts = new Map<string, CitationFacts>();
  readonly observed: string;
  constructor(observed: string) { this.observed = observed; }
  at(id: string) {
    let info = this.facts.get(id);
    if (!info) {
      info = { abstracts: new Set(), trials: new Set(), gaps: new Set(), versions: new Set(), supersededBy: new Set(), incoming: new Map(), outgoing: new Map() };
      this.facts.set(id, info);
    }
    return info;
  }

  // Same parser for live and replay. Follow only registered relationships, never
  // an embedded URL, a reference-list DOI or a trial mentioned in an abstract.
  crossref(id: string, data: unknown) {
    const row = object(object(data)?.message);
    const facts = this.at(id);
    if (!row || key(row.DOI) !== id) { facts.gaps.add('CROSSREF_DOI_MISMATCH'); return; }
    const hit = classifyCrossref(data, id);
    const signal = hit.isNotice ? 'RETRACTION_NOTICE' : hit.verdict === 'NO_FLAG' && !hit.title?.trim() ? 'UNAVAILABLE' : hit.verdict;
    if (facts.signal) { facts.gaps.add('DUPLICATE_CROSSREF_DOI'); return; }
    facts.signal = signal;
    facts.title = hit.title ?? undefined;
    // A publisher can keep the original Crossmark deposit while rescinding
    // or limiting the notice in its title. Such a record cannot exclude a paper.
    if (hit.isNotice && (!Array.isArray(row.title) || row.title.length !== 1 || !fullNotice(facts.title))) {
      facts.gaps.add('NOTICE_SCOPE_CONFLICT');
    }
    if (hit.title && /partial(?:ly)?[ -]+retract|retract(?:ion|ed)[ -]+in[ -]+part|reinstat|rescis|rescind|retract(?:ion)? of (?:the )?retraction|withdraw(?:n|al) of (?:the )?retraction|(?:figure|table|panel) [a-z0-9]+ only|部分撤稿|撤销撤稿|恢复发表/i.test(hit.title)) {
      facts.gaps.add('NOTICE_SCOPE_CONFLICT');
    }
    if (typeof row.abstract === 'string') this.abstract(facts, row.abstract);
    const dates = [row['published-online'], row.published, row['published-print']].map(published)
      .filter((v): v is string => !!v).sort();
    facts.published = dates[0];
    if (facts.published && facts.published > this.observed) facts.gaps.add('PUBLICATION_AFTER_OBSERVATION');
    const relations = object(row.relation);
    const list = (raw: unknown, field: string) => {
      if (raw === undefined) return [];
      if (!Array.isArray(raw) || raw.length > 24 || raw.some(r => !object(r))) {
        facts.gaps.add('CHECK_' + field);
        return [];
      }
      return raw as Row[];
    };
    for (const field of ['is-preprint-of', 'has-preprint', 'is-version-of', 'has-version']) {
      for (const rel of list(relations?.[field], 'VERSION_RELATION')) {
        const other = key(rel.id);
        if (!other || other === id || rel['id-type'] !== 'doi') facts.gaps.add('INVALID_VERSION_EDGE');
        else {
          facts.versions.add(other);
          if (field === 'is-preprint-of') facts.supersededBy.add(other);
          if (field === 'has-preprint') this.at(other).supersededBy.add(id);
        }
      }
    }
    for (const item of list(row['clinical-trial-number'], 'TRIAL_ID')) {
      const value = item['clinical-trial-number'];
      if (typeof value === 'string' && /^NCT\d{8}$/i.test(value.trim())) facts.trials.add(value.trim().toUpperCase());
    }
    for (const field of ['updated-by', 'update-to', 'is-retracted-by'] as const) {
      const relation = field === 'is-retracted-by';
      const target = field === 'update-to' ? facts.outgoing : facts.incoming;
      for (const item of list(relation ? relations?.[field] : row[field], 'UPDATE_METADATA')) {
        const other = key(relation ? item.id : item.DOI);
        if (!relation && (item.type !== 'retraction' || item.label !== undefined &&
            (typeof item.label !== 'string' || !fullNotice(item.label)))) {
          facts.gaps.add('CHECK_UPDATE_SCOPE');
          continue;
        }
        if (!other || other === id || (relation && item['id-type'] && item['id-type'] !== 'doi')) {
          facts.gaps.add('INVALID_NOTICE_EDGE');
          continue;
        }
        const date = published(item.updated);
        if (item.updated && !date) facts.gaps.add('UNDATED_UPDATE');
        if (date && (date > this.observed || (target.get(other) && target.get(other) !== date))) facts.gaps.add('UPDATE_DATE_CONFLICT');
        target.set(other, date ?? target.get(other));
      }
    }
    if (facts.incoming.size > 1 || facts.outgoing.size > 1 || (facts.incoming.size && facts.outgoing.size)) {
      facts.gaps.add('MULTIPLE_NOTICE_RELATIONS');
    }
  }

  private abstract(facts: CitationFacts, value: string) {
    // Literal whole-abstract checks only. Do not strip meaningful markup
    // (negation, superscripts, formulae) or match a substring out of context.
    const plain = value.replace(/<\/?(?:jats:)?(?:abstract|p)>/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!plain.includes('<') && plain.length >= 40 && plain.length <= 600) facts.abstracts.add(plain);
    if (facts.abstracts.size > 1) facts.gaps.add('ABSTRACT_CONFLICT');
  }

  pmc(row: Row) {
    const id = key(row.doi);
    if (!id) return;
    const facts = this.at(id);
    if (typeof row.abstractText === 'string') this.abstract(facts, row.abstractText);
    const db = object(row.dbCrossReferenceList)?.dbCrossReference;
    if (db === undefined) return;
    if (!Array.isArray(db) || db.length > 64) { facts.gaps.add('CHECK_TRIAL_ID'); return; }
    for (const item of db) {
      if (typeof item?.dbName === 'string' && /^ClinicalTrials\.gov$/i.test(item.dbName) && typeof item.dbId === 'string' && /^NCT\d{8}$/i.test(item.dbId)) {
        facts.trials.add(item.dbId.toUpperCase());
      }
    }
  }

  // One cited DOI: at most one related work and one notice. Never traverse
  // a notice's outgoing edge as though it were another version of the paper.
  async follow(id: string, load: typeof publicRecord) {
    const fetchOne = async (target: string) => {
      const result = await load('https://api.crossref.org/works/' + encodeURIComponent(target));
      if (result.status !== 'FOUND') this.at(target).gaps.add('LINK_' + result.status);
      else this.crossref(target, result.data);
    };
    let work = this.at(id);
    if (!work.incoming.size && work.versions.size === 1 && !work.outgoing.size) {
      const other = [...work.versions][0]!;
      await fetchOne(other);
      work = this.at(other);
    }
    if (work.incoming.size === 1) {
      const notice = [...work.incoming.keys()][0]!;
      if (notice === id || work.versions.has(notice)) work.gaps.add('CYCLIC_NOTICE');
      else await fetchOne(notice);
    }
  }

  // A reciprocal deposit is a single evidence chain, not two independent votes.
  notice(id: string) {
    const work = this.at(id);
    const notice = [...work.incoming.keys()].sort()[0];
    if (!notice) return;
    const record = this.facts.get(notice);
    const date = record?.published;
    const problem = !record?.signal ? 'GET_NOTICE' : !record.outgoing.has(id) ? 'NOTICE_TARGET_MISMATCH'
      : record.gaps.has('NOTICE_SCOPE_CONFLICT') ? 'NOTICE_SCOPE_CONFLICT'
      : record.signal !== 'RETRACTION_NOTICE' || record.gaps.size || record.incoming.size ? 'NOTICE_STATUS_CONFLICT'
      : !date || !work.published ? 'CHECK_PUBLICATION_DATES'
      : date < work.published || date > this.observed ||
        [work.incoming.get(notice), record.outgoing.get(id)].some(d => d && d !== date)
        ? 'NOTICE_DATE_CONFLICT' : undefined;
    return { notice, date, problem };
  }
}
