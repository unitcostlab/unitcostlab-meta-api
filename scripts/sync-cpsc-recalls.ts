// Dry run by default. --full rebuilds the index. --write publishes a validated local file.
import { copyFile, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CPSC_RECALL_API, CPSC_RECALL_FILE, RECALL_NUMBER, noticeKeys, validSnapshot,
  type CpscNotice, type RecallSnapshot,
} from '../src/tools/us-compliance-guard/recall-index.js';

const bundled = fileURLToPath(new URL('../rules/', import.meta.url));
const target = resolve(process.env.UNITCOST_SYNC_STAGE || bundled, CPSC_RECALL_FILE);

async function priorFile(path: string): Promise<RecallSnapshot | undefined> {
  try {
    const data = JSON.parse(await readFile(path, 'utf8')) as RecallSnapshot;
    if (!validSnapshot(data)) throw new Error('Invalid prior CPSC index: ' + path);
    return data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

// Stream the top-level array. Only a single record, its identifiers and the compact
// output index need to be resident. A truncated or malformed HTTP 200 aborts the job.
async function* notices(url: URL): AsyncGenerator<CpscNotice> {
  const response = await fetch(url, { signal: AbortSignal.timeout(90_000), redirect: 'error' });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('CPSC recall download HTTP ' + response.status);
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, depth = 0;
  let escaped = false, quoted = false;
  let state: 'start' | 'first' | 'item' | 'comma' | 'end' = 'start';
  let record = '';
  for await (const data of response.body) {
    bytes += data.byteLength;
    if (bytes > 64 * 1024 * 1024) throw new Error('Oversize CPSC archive');
    const text = decoder.decode(data, { stream: true });
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]!;
      if (!depth) {
        if (/\s/.test(ch)) continue;
        if (state === 'start' && ch === '[') state = 'first';
        else if ((state === 'first' || state === 'item') && ch === '{') {
          depth = 1;
          start = i;
        } else if (state === 'comma' && ch === ',') state = 'item';
        else if ((state === 'first' || state === 'comma') && ch === ']') state = 'end';
        else throw new Error('Unexpected CPSC archive element');
      } else if (escaped) escaped = false;
      else if (quoted && ch === '\\') escaped = true;
      else if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === '{') depth++;
      else if (!quoted && ch === '}' && --depth === 0) {
        yield JSON.parse(record + text.slice(start, i + 1)) as CpscNotice;
        record = '';
        state = 'comma';
      }
    }
    if (depth) record += text.slice(start);
    if (record.length > 1024 * 1024) throw new Error('Oversize CPSC notice');
  }
  decoder.decode();
  if (state !== 'end' || depth) throw new Error('Incomplete CPSC archive');
}

const active = process.env.UNITCOST_EVIDENCE_DIR;
const prior = await priorFile(target) ??
  (active ? await priorFile(resolve(active, CPSC_RECALL_FILE)) : undefined) ??
  await priorFile(resolve(bundled, CPSC_RECALL_FILE));
const full = !prior || process.argv.includes('--full');
const now = new Date();
const today = now.toISOString().slice(0, 10);
const start = full ? '1970-01-01' : new Date(Date.parse(prior.as_of) - 7 * 86_400_000).toISOString().slice(0, 10);
const url = new URL(CPSC_RECALL_API);
url.searchParams.set('Format', 'json');
url.searchParams.set(full ? 'RecallDateStart' : 'LastPublishDateStart', start);
const records: RecallSnapshot['records'] = full ? {} : { ...prior.records };
const seen = new Set<string>();
let last = '';
for await (const row of notices(url)) {
  const id = row.RecallNumber;
  const day = row.LastPublishDate?.slice(0, 10);
  if (!RECALL_NUMBER.test(id) || seen.has(id) || !day || !Number.isFinite(Date.parse(day)) ||
      day < start || day > today || !Array.isArray(row.Products) || !Array.isArray(row.ProductUPCs) ||
      !Array.isArray(row.Hazards) || !row.Title) throw new Error('Invalid or duplicate CPSC notice: ' + id);
  seen.add(id);
  const keys = [...noticeKeys(row)].sort();
  if (keys.length) records[id] = [day, keys];
  else delete records[id];
  if (day > last) last = day;
}
const snapshot: RecallSnapshot = {
  source: CPSC_RECALL_API, version: 1, synced_at: now.toISOString(),
  as_of: last, last_full_date: full ? today : prior.last_full_date,
  last_full_count: full ? seen.size : prior.last_full_count, records,
};
if (!validSnapshot(snapshot) || (prior && (
  last < prior.as_of ||
  Object.keys(records).length < Object.keys(prior.records).length * 0.95 ||
  (full && seen.size < prior.last_full_count * 0.98) ||
  (!full && Object.entries(prior.records).some(([id, [day]]) => day >= start && !seen.has(id)))
))) throw new Error('Incomplete or regressed CPSC feed. Existing recall index preserved.');

const text = JSON.stringify(snapshot).replaceAll(/,"(\d{4,8}[a-z]?)":\[/g, ',\n"$1":[') + '\n';
const identifiers = new Set(Object.values(records).flatMap(([, keys]) => keys));
console.log({
  full, start, as_of: last, fetched: seen.size, indexed: Object.keys(records).length,
  ...Object.fromEntries(['u:', 'm:', 'l:'].map(prefix => [prefix, [...identifiers].filter(k => k.startsWith(prefix)).length])),
  bytes: Buffer.byteLength(text),
});
if (process.argv.includes('--write')) {
  const tmp = target + '.' + process.pid + '.tmp';
  await writeFile(tmp, text, { flag: 'wx' });
  try {
    await copyFile(target, target + '.' + Date.now() + '.bak').catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    await rename(tmp, target);
  } catch (err) {
    await unlink(tmp);
    throw err;
  }
}
