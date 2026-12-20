// Public Trade.gov CSL. Keep party matching keys and citations only. Never mix
// an export control or a non-SDN securities restriction into the SDN index.
import { copyFile, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CSL_FILE, CSL_LISTS, CSL_SOURCE, validControls, type ControlEntry, type ControlSnapshot } from '../src/tools/china-supplier-audit/trade-controls.js';

interface SourceEntry {
  source: string;
  id: string;
  name: string;
  alt_names?: string[] | null;
  start_date?: string;
  end_date?: string;
  federal_register_notice?: string;
  addresses?: Array<{ address: string; city?: string; country?: string }>;
  ids?: Array<{ type: string; number?: string }>;
}
const listFor = (s: string) => CSL_LISTS.find(k => s.includes('(' + k + ')') &&
  s.endsWith(k === 'CMIC' ? ' - Treasury Department' : ' - Bureau of Industry and Security'));

function isoDate(raw?: string) {
  if (!raw?.trim()) return undefined;
  const date = raw.trim();
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  return us ? [us[3], us[1]!.padStart(2, '0'), us[2]!.padStart(2, '0')].join('-') : date;
}

export function selectControl(r: SourceEntry, day: string): ControlEntry | undefined {
  const list = listFor(r.source);
  if (!list) return;
  const end = isoDate(r.end_date);
  if (end && /^\d{4}-\d\d-\d\d$/.test(end) && end < day && Number.isFinite(Date.parse(end))) return;
  const name = r.name.trim();
  if (!name && list === 'EL' && !r.alt_names?.length && !r.addresses?.some(a => a.address?.trim())) return;
  if (!name) throw new Error('Unnamed CSL record');
  const item: ControlEntry = { list, id: r.id, name, start: isoDate(r.start_date), end };
  const notice = r.federal_register_notice?.match(/\b(\d{1,3})\s+F\.?\s*R\.?\s+(\d{1,7})\b/i);
  if (notice) item.notice = notice[1] + ' FR ' + notice[2];
  if (list === 'EL' && /^Address \d+$/i.test(name)) {
    const keys = new Set<string>();
    for (const a of r.addresses ?? []) {
      const line = a.address?.trim();
      if (!line || line.length < 20 || !/\d/.test(line)) continue;
      keys.add(line);
      if (a.city?.trim()) keys.add(line + ', ' + a.city.trim());
    }
    if (!keys.size) throw new Error('Incomplete BIS address entry');
    item.addresses = [...keys];
  } else {
    const aliases = new Set((r.alt_names ?? []).map(a => a.trim()).filter(Boolean));
    // CSL prints "Parent. Affiliated Entity: Child". Compare the named child
    // separately. Do not infer listings for an entire family or strip location names.
    const affiliate = name.match(/\bAffiliated Entity:\s*(.+)$/i)?.[1];
    if (affiliate) aliases.add(affiliate);
    const spelled = (affiliate ?? name).match(/^(.+\b(?:ltd|inc|corp|limited|company|corporation)\.?)\s+\([A-Za-z0-9-]{2,25}\)\.?$/i);
    if (spelled) aliases.add(spelled[1]!);
    if (aliases.size) item.aliases = [...aliases];
  }
  const codes = (r.ids ?? []).filter(id => id.type === 'Unified Social Credit Code (USCC)')
    .map(id => id.number?.trim().toUpperCase() ?? '').filter(n => /^[A-Z0-9]{18}$/.test(n));
  if (codes.length) item.codes = [...new Set(codes)];
  return item;
}

// The first member is a large array, followed by small publication metadata.
// Parse one JSON object at a time, including strings containing quoted braces.
// Reject unexpected separators, incomplete records, pagination, or a partial feed.
export async function parseControls(stream: AsyncIterable<Uint8Array>, now = new Date()): Promise<ControlSnapshot> {
  const entries: ControlEntry[] = [];
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const synced_at = now.toISOString();
  let phase: 'prefix' | 'record' | 'separator' | 'tail' = 'prefix';
  let bytes = 0, depth = 0, rows = 0, quoted = false, escape = false, pending = '';
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > 80 * 1024 * 1024) throw new Error('CSL download too large');
    const text = decoder.decode(chunk, { stream: true });
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i]!;
      if (phase === 'tail') break;
      if (phase === 'prefix') {
        if (c !== '[') continue;
        if (!/^\s*\{\s*"results"\s*:\s*$/.test(pending + text.slice(start, i))) throw new Error('Unexpected CSL header');
        pending = ''; start = i + 1; phase = 'record'; continue;
      }
      if (!depth && /\s/.test(c)) continue;
      if (phase === 'separator') {
        if (c !== ',' && c !== ']') throw new Error('Invalid CSL separator');
        phase = c === ',' ? 'record' : 'tail'; pending = ''; start = i + 1; continue;
      }
      if (!depth && c !== '{') throw new Error('Missing CSL object');
      if (quoted) {
        if (escape) escape = false;
        else if (c === '\\') escape = true;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        const row = JSON.parse(pending + text.slice(start, i + 1)) as SourceEntry;
        const selected = selectControl(row, synced_at.slice(0, 10));
        if (selected) entries.push(selected);
        if (++rows > 80_000 || entries.length > 20_000) throw new Error('Unexpected CSL size');
        start = i + 1; pending = ''; phase = 'separator';
      }
    }
    pending += text.slice(start);
    if (pending.length > 1_048_576) throw new Error('Excessive CSL record');
  }
  pending += decoder.decode();
  if (phase !== 'tail') throw new Error('Truncated CSL feed');
  const meta = JSON.parse('{"results":[]' + pending) as {
    total: number; offset: number; search_performed_at: string;
    sources_used: Array<{ source: string; source_last_updated: string; last_imported: string }>;
  };
  if (meta.total !== rows || meta.offset !== 0) throw new Error('Incomplete CSL results');
  const updated = {} as ControlSnapshot['updated'];
  for (const source of meta.sources_used) {
    const k = listFor(source.source);
    if (k) {
      if (updated[k] || !(Date.parse(source.last_imported) >= now.getTime() - 2 * 86_400_000)) throw new Error('Old or duplicate CSL source');
      updated[k] = source.source_last_updated;
    }
  }
  const snapshot = { source: CSL_SOURCE, published: meta.search_performed_at, synced_at, updated, entries };
  if (!validControls(snapshot) || Date.parse(snapshot.published) < now.getTime() - 2 * 86_400_000) throw new Error('CSL validation failed');
  return snapshot;
}

async function main() {
  const dest = resolve(process.env.UNITCOST_SYNC_STAGE || fileURLToPath(new URL('../rules/', import.meta.url)), CSL_FILE);
  let base: ControlSnapshot | undefined;
  try { base = JSON.parse(await readFile(dest, 'utf8')); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  const response = await fetch(CSL_SOURCE, { signal: AbortSignal.timeout(75_000), redirect: 'error' });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('Trade.gov CSL HTTP ' + response.status);
  }
  const next = await parseControls(response.body);
  if (!validControls(next, base)) throw new Error('Rejecting CSL regression');
  console.log('[CSL]', next.published, Object.fromEntries(CSL_LISTS.map(k => [k, next.entries.filter(r => r.list === k).length])));
  if (!process.argv.includes('--write')) return;
  const tmp = dest + '.' + process.pid + '.tmp';
  try {
    await writeFile(tmp, JSON.stringify(next) + '\n', { flag: 'wx' });
    if (base && !process.env.UNITCOST_SYNC_STAGE) await copyFile(dest, dest + '.previous');
    await rename(tmp, dest);
  } finally { await rm(tmp, { force: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
