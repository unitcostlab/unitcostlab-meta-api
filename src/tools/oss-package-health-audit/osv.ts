import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { requireEvidence, timestamp } from '../internal/evidence-csv.js';
import { readJson, type PackageRef } from './registry.js';
import { canonicalName, isNewerRelease, isRelease } from './schema.js';

export interface OsvVulnItem {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  fixedVersion?: string;
  aliases?: string[];
}

export interface OsvBatchResult {
  status: 'CHECKED' | 'UNAVAILABLE';
  vulnsByIndex: OsvVulnItem[][];
  latestByIndex?: Array<OsvVulnItem[] | undefined>;
}

export type OsvBatchFetcher = (queries: PackageRef[]) => Promise<OsvBatchResult>;

const advisoryId = z.string().max(100).regex(/^[a-z0-9][a-z0-9._:-]*$/i);
const advisory = z.object({
  id: advisoryId,
  modified: timestamp.optional(),
  aliases: boundedArray(advisoryId, 64).optional(),
  database_specific: z.object({ severity: z.string().optional() }).nullish(),
  affected: z.array(z.object({
    package: z.object({ ecosystem: z.string(), name: z.string() }).optional(),
    ranges: z.array(z.object({
      type: z.string(), events: z.array(z.object({
        introduced: z.string().optional(), fixed: z.string().optional(),
      })),
    })).optional(),
  })).optional(),
});
// OSV encodes a successful empty row as {}. An unknown shape or another page is not a clean scan.
const rowSchema = z.object({
  vulns: boundedArray(advisory, 1000).optional(),
  next_page_token: z.literal('').optional(),
  nextPageToken: z.literal('').optional(),
}).strict();
const batchSchema = z.object({ results: boundedArray(rowSchema, 20) }).strict();

function fromRecord(record: z.infer<typeof advisory>, ref: PackageRef): OsvVulnItem {
  const db = record.database_specific?.severity?.toUpperCase();
  const severity = db === 'MODERATE' ? 'MEDIUM'
    : db === 'CRITICAL' || db === 'HIGH' || db === 'MEDIUM' || db === 'LOW' ? db : 'UNKNOWN';
  const candidates = new Set<string>();
  for (const entry of record.affected ?? []) {
    if (entry.package?.ecosystem !== (ref.ecosystem === 'pypi' ? 'PyPI' : 'npm')
      || canonicalName(ref.ecosystem, entry.package.name) !== ref.name) continue;
    for (const range of entry.ranges ?? []) {
      if (range.type !== 'ECOSYSTEM' && range.type !== 'SEMVER') continue;
      // Each introduction opens its own affected interval. A past patch
      // cannot repair a regression, nor can a patch for a later release train.
      let inScope = true;
      for (const { introduced, fixed } of range.events) {
        if (introduced !== undefined) {
          inScope = introduced === '0' || !!ref.version && isRelease(ref.ecosystem, introduced)
            && !isNewerRelease(ref.ecosystem, introduced, ref.version);
        } else if (fixed && inScope && ref.version && isNewerRelease(ref.ecosystem, fixed, ref.version)) {
          candidates.add(fixed);
        }
      }
    }
  }
  // A single advisory can track separate release trains. Never select a branch by list order.
  return {
    id: record.id, severity, aliases: record.aliases,
    ...(candidates.size === 1 && { fixedVersion: [...candidates][0] }),
  };
}

export const severityRank = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, UNKNOWN: 0 };

// OSV can return GHSA and PYSEC records for one CVE. Merge only explicit aliases on
// this release, including transitive matches. Never merge "related" issues or similar titles.
export function distinctFindings(items: OsvVulnItem[]): OsvVulnItem[] {
  const parents = items.map((_, i) => i);
  const root = (i: number) => {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]!]!;
      i = parents[i]!;
    }
    return i;
  };
  const labels = new Map<string, number>();
  items.forEach(({ id, aliases }, i) => {
    for (const label of [id, ...(aliases ?? [])]) {
      const other = labels.get(label);
      if (other === undefined) labels.set(label, i);
      else parents[root(other)] = root(i);
    }
  });
  const compare = (a: OsvVulnItem, b: OsvVulnItem) =>
    severityRank[b.severity] - severityRank[a.severity] || a.id.localeCompare(b.id);
  const grouped = new Map<number, OsvVulnItem[]>();
  items.forEach((item, i) => {
    const group = root(i);
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group)!.push(item);
  });
  return Array.from(grouped.values(), group => {
    const primary = group.sort(compare)[0]!;
    const fixes = new Set(group.map(item => item.fixedVersion).filter(Boolean));
    return { ...primary, fixedVersion: fixes.size === 1 ? [...fixes][0] : undefined };
  }).sort(compare);
}

function toQuery({ ecosystem, name, version }: PackageRef) {
  if (!version || !isRelease(ecosystem, version)) throw new Error('Missing exact OSV release');
  return { package: { name: canonicalName(ecosystem, name), ecosystem: ecosystem === 'pypi' ? 'PyPI' : 'npm' }, version };
}

const base = 'https://api.osv.dev/v1/';
const maxDetailQueries = 3;

export function parseQueryBatch(refs: PackageRef[], raw: unknown, capturedAt = Date.now()) {
  const { results } = batchSchema.parse(raw);
  requireEvidence(results.length === refs.length, 'osv_response', 'Incomplete OSV batch');
  return results.map((row, i) => {
    const ref = refs[i]!;
    const list = (row.vulns ?? []).map(record => {
      requireEvidence(!record.modified || Date.parse(record.modified) <= capturedAt, 'osv_response',
        'OSV modification date is later than the observation.');
      if (record.affected?.length) {
        requireEvidence(record.affected.some(a => a.package?.ecosystem === (ref.ecosystem === 'npm' ? 'npm' : 'PyPI') &&
          canonicalName(ref.ecosystem, a.package.name) === ref.name), 'osv_response', 'Advisory identity mismatch.');
      }
      return fromRecord(record, ref);
    });
    requireEvidence(new Set(list.map(item => item.id)).size === list.length, 'osv_response', 'Duplicate OSV advisory');
    return list;
  });
}

export async function readAdvisories(
  refs: PackageRef[], signal: AbortSignal, primaryCount = refs.length,
): Promise<OsvBatchResult> {
  if (!refs.length) return { status: 'CHECKED', vulnsByIndex: [] };
  try {
    const queries = refs.map(toQuery);
    const vulnsByIndex = parseQueryBatch(refs, await readJson(base + 'querybatch', signal, { body: { queries } }));

    // querybatch returns IDs and modification times only. Fetch full records only for affected
    // primary releases, never once per ID. Preserve the authoritative hit list on detail failures.
    const detailRows = vulnsByIndex.map((items, i) => ({ items, i }))
      .filter(({ items, i }) => i < primaryCount && items.some(v => v.severity === 'UNKNOWN'))
      .slice(0, maxDetailQueries);
    await Promise.all(detailRows.map(async ({ items, i }) => {
      try {
        const data = rowSchema.parse(await readJson(base + 'query', signal, { body: queries[i] }));
        const known = new Map((data.vulns ?? []).map(record => [record.id, fromRecord(record, refs[i]!) ]));
        vulnsByIndex[i] = items.map(item => known.get(item.id) ?? item);
      } catch {
        // A missing detail leaves severity UNKNOWN and cannot yield an approval.
      }
    }));
    return { status: 'CHECKED', vulnsByIndex };
  } catch {
    return { status: 'UNAVAILABLE', vulnsByIndex: refs.map(() => []) };
  }
}

export const defaultOsvBatchFetcher: OsvBatchFetcher = queries =>
  readAdvisories(queries, AbortSignal.timeout(4000));
