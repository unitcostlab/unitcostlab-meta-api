import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT_ROOT } from '../config.js';
import {
  buildHtsSqlite,
  loadSeedRows,
  type NormalizedHtsRow,
} from '../tools/cn-us-landed-cost/hts-builder.js';
import { formatHtsCode, normalizeHtsDigits } from '../tools/cn-us-landed-cost/schema.js';

interface RawUsitcRow {
  htsno?: string | null;
  indent?: string | number | null;
  description?: string | null;
  units?: string[] | null;
  general?: string | null;
  special?: string | null;
  other?: string | null;
  footnotes?: Array<{ value?: string; type?: string }> | null;
  additionalDuties?: string | null;
}

export function flattenUsitcHierarchy(rawRows: RawUsitcRow[]): NormalizedHtsRow[] {
  const out: NormalizedHtsRow[] = [];
  const descStack: string[] = [];
  const rateStack: Array<{ general: string; special: string; other: string; notes: string[]; subheading?: string }> = [];
  const ratesBySubheading = new Map<string, (typeof rateStack)[number]>();

  for (const row of rawRows) {
    const indent = Math.max(0, Math.min(12, Number.parseInt(String(row.indent ?? 0), 10) || 0));
    const desc = String(row.description ?? '').trim();
    const rawGeneral = String(row.general ?? '').trim();
    const rawSpecial = String(row.special ?? '').trim();
    const rawOther = String(row.other ?? '').trim();

    descStack.length = indent;
    descStack[indent] = desc;

    const rawCode = String(row.htsno ?? '').trim();
    const digits = normalizeHtsDigits(rawCode);
    // USITC sometimes jumps two indentation levels (e.g. 4420.11.00.10).
    // A statistical line inherits its legal eight-digit rate even in that case.
    const group = indent > 0 ? rateStack[indent - 1] : undefined;
    const legal = digits.length === 10 ? ratesBySubheading.get(digits.slice(0, 8)) : undefined;
    const parentRate = legal ?? group;
    const resolvedGeneral = rawGeneral || parentRate?.general || '';
    const resolvedSpecial = rawSpecial || parentRate?.special || '';
    const resolvedOther = rawOther || parentRate?.other || '';

    const notes = (row.footnotes ?? []).map((f) => String(f?.value ?? '').trim()).filter(Boolean);
    if (row.additionalDuties) notes.push(row.additionalDuties.trim());
    // Only inherit intermediate statistical notes within this legal subheading.
    const noteParent = legal && legal.subheading !== group?.subheading ? legal : group;
    const inherited = rawGeneral ? [] : noteParent?.notes ?? [];
    const footnotes = [...new Set([...inherited, ...notes])];
    rateStack.length = indent;
    rateStack[indent] = {
      general: resolvedGeneral,
      special: resolvedSpecial,
      other: resolvedOther,
      notes: footnotes,
      subheading: digits.length >= 8 ? digits.slice(0, 8) : group?.subheading,
    };

    if (digits.length === 8 && resolvedGeneral) ratesBySubheading.set(digits, rateStack[indent]!);
    if (![6, 8, 10].includes(digits.length) || !resolvedGeneral) continue;

    const hierarchy = descStack.filter(Boolean).join(' > ');
    const fullDesc = hierarchy.length <= 600 ? hierarchy : hierarchy.slice(0, 276) + ' … ' + hierarchy.slice(-321);

    out.push({
      htsno: formatHtsCode(rawCode),
      hts_digits: digits,
      chapter: digits.slice(0, 2),
      heading4: digits.slice(0, 4),
      subheading6: digits.slice(0, 6),
      description: desc || fullDesc,
      full_description: fullDesc,
      general: resolvedGeneral,
      special: resolvedSpecial,
      other: resolvedOther,
      units_json: JSON.stringify(Array.isArray(row.units) ? row.units : []),
      footnotes_text: footnotes.join(' | '),
    });
  }

  return out;
}

async function fetchJson<T>(url: string, timeoutMs = 20_000): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'unitcostlab-hts-sync/1.0' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`USITC HTTP ${res.status} for ${url}`);
  }
  return (await res.json()) as T;
}

async function fetchCurrentReleaseMeta(): Promise<{ name: string; releaseStartDate: string }> {
  const releases = await fetchJson<Array<{ name?: string; status?: string; releaseStartDate?: string; date?: string }>>(
    'https://hts.usitc.gov/reststop/releaseList',
    12_000,
  );
  const current = releases.find((r) => r.status === 'current');
  const date = current?.releaseStartDate || current?.date;
  if (!current?.name || !date) throw new Error('No current USITC release metadata');
  return { name: current.name, releaseStartDate: date };
}

async function fetchChapterRows(chapters: string[]): Promise<NormalizedHtsRow[]> {
  const url = `https://hts.usitc.gov/reststop/exportList?from=${chapters[0]}00&to=${chapters.at(-1)}99&format=JSON&styles=false`;
  const raw = await fetchJson<RawUsitcRow[]>(url, 35_000);
  if (!Array.isArray(raw)) throw new Error('Unexpected USITC response');
  const rows = flattenUsitcHierarchy(raw).filter((r) => chapters.includes(r.chapter));
  for (const ch of chapters) {
    if (!rows.some((r) => r.chapter === ch && r.hts_digits.length === 10)) {
      throw new Error(`USITC chapter ${ch} is incomplete. Preserving the existing index.`);
    }
  }
  return rows;
}

export async function runHtsSyncCli(args = process.argv.slice(2)): Promise<void> {
  const seedOnly = args.includes('--seed-only');
  const chaptersFlagIdx = args.indexOf('--chapters');
  const full = chaptersFlagIdx < 0;
  const outIdx = args.indexOf('--out');
  if (outIdx >= 0 && (!args[outIdx + 1] || args[outIdx + 1]!.startsWith('--'))) throw new Error('Missing --out path');
  if (!full && (seedOnly || args.includes('--full'))) throw new Error('Conflicting chapter selection');

  const rawOut =
    outIdx >= 0 && args[outIdx + 1]
      ? args[outIdx + 1]!
      : process.env.HTS_DB_PATH || 'data/htsus.sqlite';
  const dbPath = path.isAbsolute(rawOut) ? rawOut : path.resolve(PROJECT_ROOT, rawOut);

  const { snapshot, rows: seedRows } = loadSeedRows();
  if ((!full || seedOnly) && fs.existsSync(dbPath)) {
    throw new Error('Refusing to replace an existing schedule with a subset. Choose a new --out path.');
  }

  if (seedOnly) {
    const res = buildHtsSqlite({
      dbPath,
      releaseName: snapshot.release_name,
      releaseDate: snapshot.release_date,
      sourceLabel: snapshot.source,
      rows: seedRows,
    });
    console.log(`[sync:hts] Seed-only build complete: ${res.count} lines -> ${res.dbPath}`);
    return;
  }

  let chapters: string[];
  if (full) {
    // Chapter 77 is reserved. Chapters 98 and 99 are special provisions, not commodity codes.
    chapters = Array.from({ length: 97 }, (_, i) => String(i + 1).padStart(2, '0')).filter((ch) => ch !== '77');
  } else {
    const requested = args[chaptersFlagIdx + 1]?.split(',').map((c) => c.trim()) ?? [];
    if (!requested.length || requested.some((c) => !/^\d{1,2}$/.test(c) || +c < 1 || +c > 97 || +c === 77)) {
      throw new Error('Use commodity chapters 01–97 excluding 77');
    }
    chapters = [...new Set(requested.map((c) => c.padStart(2, '0')))].sort();
  }

  console.log('[sync:hts] Fetching USITC official release metadata...');
  const release = await fetchCurrentReleaseMeta();
  const chapter99 = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'rules/us_cn_chapter99_2026.json'), 'utf8'));
  if (release.name !== chapter99.release) {
    throw new Error(`Review Chapter 99 for ${release.name} before replacing ${chapter99.release}`);
  }
  console.log(
    `[sync:hts] Active release: ${release.name} (effective ${release.releaseStartDate}), syncing ${chapters.length} chapters...`,
  );

  const liveByDigits = new Map<string, NormalizedHtsRow>();
  let liveCount = 0;
  const ranges: string[][] = [];
  for (const chapter of chapters) {
    const last = ranges.at(-1);
    if (last && last.length < 5 && Number(last.at(-1)) + 1 === Number(chapter)) last.push(chapter);
    else ranges.push([chapter]);
  }
  const CONCURRENCY = 3;
  for (let i = 0; i < ranges.length; i += CONCURRENCY) {
    const batch = await Promise.all(ranges.slice(i, i + CONCURRENCY).map(fetchChapterRows));
    for (const rows of batch) {
      for (const row of rows) {
        liveByDigits.set(row.hts_digits, row);
        liveCount += 1;
      }
    }
  }

  for (const s of seedRows) {
    const existing = liveByDigits.get(s.hts_digits);
    if (existing) {
      liveByDigits.set(s.hts_digits, {
        ...existing,
        full_description: `${existing.full_description} | ${s.description}`.slice(0, 700),
      });
    }
  }

  const check = await fetchCurrentReleaseMeta();
  if (check.name !== release.name || check.releaseStartDate !== release.releaseStartDate) {
    throw new Error('USITC revision changed during sync. Preserving the existing index.');
  }
  if (full) {
    const digest = createHash('sha256');
    for (const code of Array.from(liveByDigits.keys()).sort()) {
      digest.update(`${code}=${liveByDigits.get(code)!.general}\n`);
    }
    if (liveCount !== liveByDigits.size || liveByDigits.size !== chapter99.schedule_count ||
        digest.digest('hex') !== chapter99.schedule_sha256) {
      throw new Error('Incomplete or changed HTSUS rates. Review the full export before replacing the index.');
    }
    for (const { hts_digits, general } of seedRows) {
      if (liveByDigits.get(hts_digits)?.general !== general) {
        throw new Error(`Review the rate or synonym for ${hts_digits}. Preserving the existing index.`);
      }
    }
  }
  const res = buildHtsSqlite({
    dbPath,
    releaseName: release.name,
    releaseDate: release.releaseStartDate,
    sourceLabel: `USITC official (${chapters.length} chapters) + matching synonyms`,
    rows: Array.from(liveByDigits.values()),
  });

  console.log(`[sync:hts] Live build complete: ${res.count} HTS lines (${liveCount} raw live rows) -> ${res.dbPath}`);
}

const entryArg = process.argv[1];
const isEntry =
  entryArg !== undefined &&
  fs.realpathSync(path.resolve(entryArg)) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isEntry) {
  runHtsSyncCli().catch((err) => {
    console.error('[sync:hts] Failed:', err);
    process.exit(1);
  });
}
