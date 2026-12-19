// Offline refresh. Retain only organization names, high-quality aliases, USCCs and listing evidence.
// OFAC's enhanced XML includes original scripts and identifiers omitted from the basic CSV.
import { createHash } from 'node:crypto';
import { copyFile, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SaxesParser } from 'saxes';
import { normalizeEntityName, type SanctionsSnapshotEntry, type SanctionsSnapshotFile } from '../src/tools/china-supplier-audit/sanctions-store.js';

const target = resolve(process.env.UNITCOST_SYNC_STAGE || fileURLToPath(new URL('../rules/', import.meta.url)), 'us_sanctions_snapshot.json');
const dhsUrl = 'https://www.dhs.gov/uflpa-entity-list';
const ofacUrl = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN_ENHANCED.XML';

function cellText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ').trim();
}

// The same entity can appear under multiple statutory subsections. Alias text may
// itself include parentheses (Shanshan) and "and" in the middle of a legal name.
export function parseUflpaHtml(html: string): SanctionsSnapshotEntry[] {
  const companies = new Map<string, SanctionsSnapshotEntry>();
  for (const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
    const [raw, date] = Array.from(row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi), m => cellText(m[1]!));
    if (!raw || !date || !/^[A-Za-z]+ \d{1,2}, \d{4}$/.test(date) || !Number.isFinite(Date.parse(date))) continue;
    const withoutScope = raw.replace(/[, ]+and (?:subsidiaries|its subordinate and affiliated entities)\.?$/i, '');
    const group = withoutScope.match(/\((?:(?:and|including) \w+ alias(?:es)?:|(?:also|formerly) known as)\s*(.*)\)$/i);
    const name = (group ? withoutScope.slice(0, group.index) : withoutScope).replace(/\s*\(XPCC\)$/i, '').trim();
    const aliases = (group?.[1] ?? '').split(/;\s*(?:and\s+)?|\s+and (?=formerly known as )|(?<=Ltd\.) and (?=[A-Z])/)
      .map(a => a.replace(/^(?:formerly|also) known as /i, '').trim()).filter(Boolean);
    if (/\(XPCC\)/.test(raw)) aliases.push('XPCC');
    const key = normalizeEntityName(name);
    if (!key) throw new Error('Missing DHS entity name');
    const item = companies.get(key) ?? {
      id: 'UFLPA-' + createHash('sha256').update(key).digest('hex').slice(0, 12),
      list: 'DHS_UFLPA', name, aliases: [], program: 'UFLPA', effective_date: date, remarks_short: '',
    };
    if (Date.parse(date) < Date.parse(item.effective_date!)) item.effective_date = date;
    item.aliases = [...new Set([...item.aliases, ...aliases])].filter(a => normalizeEntityName(a) !== key);
    companies.set(key, item);
  }
  return [...companies.values()];
}

// SAX parsing keeps the 100+ MB federal source off the request path and never builds a DOM.
export async function parseOfac(stream: AsyncIterable<Uint8Array>) {
  const parser = new SaxesParser();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const entries: SanctionsSnapshotEntry[] = [];
  let asOf = '';
  let entry: SanctionsSnapshotEntry | undefined;
  let isOrganization = false, primary = false, weak = false, original = false;
  let docType = '', docNumber = '', valid = false, text = '';
  const stack: string[] = [];
  parser.on('doctype', () => { throw new Error('Unexpected document type in OFAC feed'); });
  parser.on('opentag', ({ name, attributes }) => {
    text = '';
    stack.push(name);
    if (name === 'entity' && stack.at(-2) === 'entities') {
      if (!/^\d+$/.test(attributes.id ?? '')) throw new Error('Invalid OFAC id');
      entry = { id: 'OFAC-' + attributes.id, list: 'OFAC_SDN', name: '', aliases: [], program: '', effective_date: null, remarks_short: '' };
      isOrganization = false;
    } else if (entry && name === 'sanctionsList') entry.effective_date = attributes.datePublished ?? null;
    else if (name === 'name' && stack.at(-2) === 'names') { primary = false; weak = true; }
    else if (name === 'translation') original = false;
    else if (name === 'identityDocument') { docType = ''; docNumber = ''; valid = false; }
  });
  parser.on('text', s => { text += s; });
  parser.on('closetag', ({ name }) => {
    stack.pop();
    const parent = stack.at(-1);
    const value = text.trim();
    if (name === 'dataAsOf' && parent === 'publicationInfo') asOf = value.slice(0, 10);
    if (!entry) return;
    if (name === 'entityType') isOrganization = value === 'Entity';
    if (name === 'entity') {
      if (isOrganization) {
        if (!entry.name || !entry.program) throw new Error('Incomplete OFAC organization: ' + entry.id);
        entry.aliases = [...new Set(entry.aliases)].filter(a => a !== entry!.name);
        entries.push(entry);
      }
      entry = undefined;
      return;
    }
    if (!isOrganization) return;
    if (name === 'sanctionsProgram') entry.program += (entry.program ? ',' : '') + value;
    if (name === 'isPrimary' && parent === 'name') primary = value === 'true';
    if (name === 'isLowQuality' && parent === 'name') weak = value !== 'false';
    if (name === 'isPrimary' && parent === 'translation') original = value === 'true';
    if (name === 'formattedFullName' && parent === 'translation' && value && !weak) {
      if (primary && original) entry.name = value;
      else entry.aliases.push(value);
    }
    if (parent === 'identityDocument') {
      if (name === 'type') docType = value;
      if (name === 'documentNumber') docNumber = value.toUpperCase().replace(/\s/g, '');
      if (name === 'isValid') valid = value === 'true';
    }
    if (name === 'identityDocument' && valid && docType === 'Unified Social Credit Code (USCC)' && /^[A-Z0-9]{18}$/.test(docNumber)) {
      (entry.usccs ??= []).push(docNumber);
    }
  });
  let size = 0;
  for await (const chunk of stream) {
    if ((size += chunk.length) > 240_000_000) throw new Error('Oversized OFAC feed');
    parser.write(decoder.decode(chunk, { stream: true }));
  }
  parser.write(decoder.decode()).close();
  return { asOf, entries };
}

async function download(url: string) {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'UnitCostLab/1.2 (compliance-sync)' },
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok || !r.body) throw new Error(new URL(url).hostname + ' HTTP ' + r.status);
  return r;
}

async function main() {
  const [html, ofac, old] = await Promise.all([
    download(dhsUrl).then(r => r.text()),
    download(ofacUrl).then(r => parseOfac(r.body!)),
    readFile(target, 'utf8').then(s => JSON.parse(s) as SanctionsSnapshotFile).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return undefined;
      throw e;
    }),
  ]);
  const dhs = parseUflpaHtml(html);
  const entries = [...dhs, ...ofac.entries];
  const dhsStamp = html.match(/Last Updated:<\/span>\s*(\d{2})\/(\d{2})\/(\d{4})/);
  const dhsDate = dhsStamp ? [dhsStamp[3], dhsStamp[1], dhsStamp[2]].join('-') : '';
  const sources = [
    { name: 'DHS UFLPA Entity List', url: dhsUrl, count: dhs.length, as_of: dhsDate },
    { name: 'OFAC SDN organizations (Enhanced XML)', url: ofacUrl, count: ofac.entries.length, as_of: ofac.asOf },
  ];
  if (dhs.length < 150 || ofac.entries.length < 3000 || !ofac.entries.some(e => e.usccs?.length)
      || !ofac.entries.some(e => e.aliases.some(a => /\p{Script=Han}/u.test(a)))
      || new Set(entries.map(e => e.id)).size !== entries.length
      || sources.some((s,i) => !Number.isFinite(Date.parse(s.as_of)) || s.as_of < (old?.sources[i]?.as_of ?? '')
          || s.count < 0.8 * (old?.sources[i]?.count ?? 0))) {
    throw new Error('Incomplete, duplicate or older federal data. Retaining prior snapshot.');
  }
  const now = new Date().toISOString();
  const snapshot: SanctionsSnapshotFile = {
    version: 'us-gov-sanctions-' + now.slice(0, 10), synced_at: now, sources, entries,
  };
  const stats = { sources, count: entries.length, withUSCC: entries.filter(e => e.usccs?.length).length,
    withChinese: entries.filter(e => e.aliases.some(a => /\p{Script=Han}/u.test(a))).length };
  if (!process.argv.includes('--write')) {
    console.log(JSON.stringify({ ...stats, written: false }));
    return;
  }
  const stage = target + '.' + process.pid + '.tmp';
  try {
    // One organization per line keeps subsequent federal refresh diffs reviewable.
    await writeFile(stage, JSON.stringify(snapshot).replaceAll('{"id":', '\n{"id":') + '\n', { flag: 'wx' });
    if (old) await copyFile(target, target + '.' + Date.now() + '.bak');
    await rename(stage, target);
  } finally {
    await rm(stage, { force: true });
  }
  console.log(JSON.stringify({ ...stats, written: true }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(err => { console.error(err); process.exitCode = 1; });
}
