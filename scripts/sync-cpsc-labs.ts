// Public CPSC "View all laboratories" -> "Download Data". Drop contacts and addresses at ingestion.
// Dry run by default. Pass --write to atomically replace the validated directory after a backup.
import { copyFile, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CpscLabSnapshot } from '../src/tools/cert-lab-verify/cpsc-labs.js';

const source = 'https://www.cpsc.gov/cgi-bin/labsearch/';
const target = resolve(process.env.UNITCOST_SYNC_STAGE || fileURLToPath(new URL('../rules/', import.meta.url)), 'us_cpsc_labs.json');
const countries = new Map(
  'AT BD BE BR KH CA CN CO DK EG AE FR DE GR GT IN ID IL IT JP GB HK KR LK MY MU MX MA PK PE PH PL PT CZ SV SG SK ES US SE CH TW TH TN TR VN'.split(' ')
    .map(code => [new Intl.DisplayNames('en', { type: 'region' }).of(code)!, code]),
);
countries.set('Hong Kong', 'HK');
countries.set('Czech Republic', 'CZ');
countries.set('Turkey', 'TR');
countries.set('United States', 'US');

async function download(url: string, body?: URLSearchParams) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', body, redirect: 'error', signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok || !response.body || (body && !response.headers.get('content-disposition')?.includes('LabSearchResults.htm'))) {
    throw new Error('CPSC download unavailable: HTTP ' + response.status);
  }
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 32 * 1024 * 1024) throw new Error('Oversize CPSC export');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function clean(s: string) {
  return s.replace(/<br\s*\/?>/gi, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&nbsp;', ' ').replace(/\s+/g, ' ').trim();
}

function scopeKey(text: string) {
  // F963 must match both the actual edition and subsection. Do not imply whole-standard coverage.
  const toy = text.match(/(4(?:\.\d+)+(?:\(\d+\))?)\s*\(ASTM F963-(23|16\/F963-17)\)$/i);
  if (toy) return 'F963-' + toy[2] + ' ' + toy[1];
  const cfr = text.match(/16 CFR (?:part )?(\d+(?:\.\d+)?(?:\(a\)\(\d+\))?)/i);
  if (cfr) return '16 CFR ' + cfr[1] + (/HDXRF/i.test(text) ? ' HDXRF' : '');
  if (/Non-Metal/.test(text)) return 'CPSC-CH-E1002';
  if (/Metal Jewelry/.test(text)) return 'CPSC-CH-E1001 JEWELRY';
  if (/Metal Products/.test(text)) return 'CPSC-CH-E1001 PRODUCTS';
  if (/C1001-09\.3/.test(text)) return 'CPSC-CH-C1001-09.3 OR GB/T 22048-2008';
  throw new Error('Unrecognized CPSC scope: ' + text);
}

async function main() {
  const home = await download(source);
  const path = home.match(/href="(SearchResult\.aspx\?ReqId=[\w%+\/=]+)">View all laboratories/i)?.[1];
  if (!path) throw new Error('Missing public directory link');
  const page = await download(source + path);
  const count = Number(page.match(/Lab Search Results:\s*(\d+)/i)?.[1]);
  const body = new URLSearchParams({ __EVENTTARGET: 'ctl00$ContentPlaceHolder1$btnDownload2', __EVENTARGUMENT: '' });
  for (const [, k, v] of page.matchAll(/<input [^>]*name="((?:__|ctl00\$)[^"]+)"[^>]*value="([^"]*)"/g)) body.set(k!, v!);
  const table = await download(source + path, body);
  const cols = Array.from(table.matchAll(/<th [^>]*>(.*?)<\/th>/gi), m => m[1]);
  if (cols.length !== 15 || cols[0] !== 'Lab ID' || cols[1] !== 'Lab Name' || cols[2] !== 'Location' || cols[14] !== 'Approved Testing Scope') {
    throw new Error('CPSC export format changed');
  }
  const snapshot: CpscLabSnapshot = { source, as_of: new Date().toISOString().slice(0, 10), scopes: [], labs: {} };
  const keys = new Map<string,number>();
  let rows = 0;
  for (const row of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    if (!rows && row[1]!.includes('<th ')) continue;
    const cells = Array.from(row[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi), m => m[1]!);
    if (cells.length !== 15) throw new Error('Invalid CPSC export row');
    const id = clean(cells[0]!);
    const name = clean(cells[1]!);
    const location = clean(cells[2]!);
    const country = Array.from(countries).find(([label]) => location.endsWith(label))?.[1];
    if (!/^\d{4,5}$/.test(id) || !name || /[@<>]/.test(name) || !country) throw new Error('Cannot normalize lab ' + id);
    const scope = scopeKey(clean(cells[14]!));
    if (!keys.has(scope)) {
      keys.set(scope, snapshot.scopes.length);
      snapshot.scopes.push(scope);
    }
    const lab = snapshot.labs[id] ??= [name, country, []];
    if (lab[0] !== name || lab[1] !== country) throw new Error('Conflicting lab ID ' + id);
    lab[2].push(keys.get(scope)!);
    rows++;
  }
  if (count !== Object.keys(snapshot.labs).length || count < 500 || rows < 10000 || keys.size < 100) {
    throw new Error('Incomplete CPSC directory, preserving current version');
  }
  const previous = await readFile(target, 'utf8').then(s => JSON.parse(s) as CpscLabSnapshot)
    .catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') return undefined;
      throw err;
    });
  if (previous && (snapshot.as_of < previous.as_of || count < Object.keys(previous.labs).length * 0.8 ||
    keys.size < previous.scopes.length * 0.8 ||
    rows < Object.values(previous.labs).reduce((sum, lab) => sum + lab[2].length, 0) * 0.8)) {
    throw new Error('Older or unexpectedly small CPSC directory, preserving current version');
  }
  console.log({ as_of: snapshot.as_of, count, rows, scopes: keys.size });
  if (!process.argv.includes('--write')) return;
  const tmp = target + '.' + process.pid + '.tmp';
  const text = JSON.stringify(snapshot).replaceAll(/,"(\d{4,5})":\[/g, ',\n"$1":[');
  await writeFile(tmp, text + '\n', { flag: 'wx' });
  try {
    await copyFile(target, target + '.' + Date.now() + '.bak');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  await rename(tmp, target);
}

await main();
