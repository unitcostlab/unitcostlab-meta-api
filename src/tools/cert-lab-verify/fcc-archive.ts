// Client-side only. Resolve locally saved grants from the documents themselves
// or an authorized index. Neither option authenticates a live FCC response.
import { DocumentReview, isoDay } from './certificate-excerpts.js';
import { canonical, excerptTable, fieldKey, type RecordPairs } from './certificate-tables.js';
import { markEvidence as m } from './mark-documents.js';

const reject = (): never => { throw new Error('prepare_documents.archive_mismatch'); };
const title = /^(?:FCC EQUIPMENT AUTHORIZATION|(?:FCC )?GRANT OF EQUIPMENT AUTHORIZATION)$/;
export const archiveLink = fieldKey('Grant File');

// A single saved detail table or grant text with headings. Unknown lines
// might contain a restriction, so do not extract just the convenient subset.
export function grantPairs(raw: string): RecordPairs {
  if (raw.length > 32768) return reject();
  const rows = excerptTable(raw);
  if (rows) return rows.length === 1 ? rows[0]! : reject();
  const lines = raw.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 120) return reject();
  if (title.test(canonical(lines[0] ?? ''))) lines.shift();
  const pairs: RecordPairs = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const parts = /^([^\t:：=]{1,60})[\t:：=]+\s*(.+)$/.exec(line);
    if (parts) pairs.push([parts[1]!.trim(), parts[2]!.trim()]);
    else {
      const value = lines[++i];
      if (!value || /^[^\t:：=]{1,60}[\t:：=]/.test(value)) return reject();
      pairs.push([line.replace(/[:：]$/, ''), value]);
    }
  }
  return pairs;
}

const aliasGroups = [m.radio, m.application, m.grantDate, m.grantStatus, m.grantee, m.grantRevision,
  m.modularType, m.asOf, m.retrieved, m.models, m.report];
const aliases = new Map(aliasGroups.flatMap(keys => keys.split('|').map(key => [fieldKey(key), keys] as const)));

export async function archivedGrant(
  indexRow: string, readSibling: (file: string) => Promise<string>, allowed: Set<string>, personal: Set<string>,
) {
  const entry = excerptTable(indexRow)?.[0];
  if (!entry) return reject();
  const path = entry.find(([k]) => fieldKey(k) === archiveLink)?.[1];
  if (!path) return reject();
  const source = grantPairs(await readSibling(path));
  return mergeGrant(source, allowed, personal, entry);
}

// Never prefer a newer or affirmative result. A second printed grant, a
// second status or a separate decision for the target requires resolution.
export function folderGrant(
  records: RecordPairs[], target: string, allowed: Set<string>, personal: Set<string>,
) {
  const review = new DocumentReview();
  let grant: RecordPairs | undefined, status: RecordPairs | undefined;
  for (const record of records) {
    const row = review.fields('fcc', record);
    const id = m.id(row.field(m.radio));
    if (review.issues.size || !id) return reject();
    if (id !== target) continue;
    if (row.values(m.modularType).length) {
      if (grant) throw new Error('prepare_documents.ambiguous_record');
      grant = record;
    } else {
      if (status) throw new Error('prepare_documents.ambiguous_record');
      status = record;
    }
  }
  if (!grant) throw new Error('prepare_documents.no_matching_grant');
  if (status) return mergeGrant(grant, allowed, personal, status);
  // A print alone can expose a mismatch but does not establish present validity.
  // Missing status and date are intentionally left absent for the route to hold.
  return projectFields([grant], allowed, personal);
}

function mergeGrant(source: RecordPairs, allowed: Set<string>, personal: Set<string>, entry: RecordPairs) {
  const review = new DocumentReview();
  const index = review.fields('index', entry);
  const page = review.fields('grant', source);
  const day = index.date(m.grantDate);
  const printed = page.field(m.grantDate);
  // A US numeric print date must agree with the independently dated index.
  // Never infer either the grant date or the current status from a file time.
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(printed);
  const printedDate = us ? isoDay([us[3], us[1], us[2]].join('-')) : isoDay(printed);
  if (!day || printedDate !== day || m.id(page.field(m.radio)) !== m.id(index.field(m.radio)) ||
      page.field(m.application, false) !== index.field(m.application, false) ||
      page.field(m.grantRevision, false) !== index.field(m.grantRevision, false) ||
      (index.field(m.models, false) && !page.field(m.models, false)) ||
      !index.date(m.asOf) || !index.field(m.grantStatus) || !page.field(m.grantee) || !page.field(m.modularType)) return reject();
  if (review.issues.size) return reject();
  return projectFields([entry, source], allowed, personal, day);
}

function projectFields(records: RecordPairs[], allowed: Set<string>, personal: Set<string>, day?: string) {
  const projected = new Map<string, { label: string; value: string }>();
  for (const pairs of records) {
    const seen = new Set<string>();
    for (const [label, raw] of pairs) {
      const field = fieldKey(label);
      if ((pairs === records[0] && day && field === archiveLink) || personal.has(field)) continue;
      if (!allowed.has(field) || !raw || /[\r\n]/.test(raw + label)) return reject();
      const key = aliases.get(field) ?? field;
      if (seen.has(key)) return reject();
      seen.add(key);
      const value = key === m.grantDate && day ? day : key === m.radio ? m.id(raw) : raw;
      const prior = projected.get(key);
      if (prior && canonical(prior.value) !== canonical(value)) return reject();
      if (!prior) projected.set(key, { label, value });
    }
  }
  return [...projected.values()].map(item => item.label + ': ' + item.value).join('\n');
}
