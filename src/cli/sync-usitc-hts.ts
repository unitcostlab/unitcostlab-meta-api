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

const DEFAULT_LIVE_CHAPTERS = [
  '39', '42', '48', '49', '61', '62', '63', '64',
  '69', '71', '73', '76', '82', '83', '84', '85',
  '91', '94', '95', '96',
];

function flattenUsitcHierarchy(rawRows: RawUsitcRow[]): NormalizedHtsRow[] {
  const out: NormalizedHtsRow[] = [];
  const descStack: string[] = [];
  const rateStack: Array<{ general: string; special: string; other: string }> = [];

  for (const row of rawRows) {
    const indent = Math.max(0, Math.min(12, Number.parseInt(String(row.indent ?? 0), 10) || 0));
    const desc = String(row.description ?? '').trim();
    const rawGeneral = String(row.general ?? '').trim();
    const rawSpecial = String(row.special ?? '').trim();
    const rawOther = String(row.other ?? '').trim();

    descStack.length = indent;
    descStack[indent] = desc;

    const parentRate = indent > 0 ? rateStack[indent - 1] : undefined;
    const resolvedGeneral = rawGeneral || parentRate?.general || '';
    const resolvedSpecial = rawSpecial || parentRate?.special || '';
    const resolvedOther = rawOther || parentRate?.other || '';

    rateStack.length = indent;
    rateStack[indent] = {
      general: resolvedGeneral,
      special: resolvedSpecial,
      other: resolvedOther,
    };

    const rawCode = String(row.htsno ?? '').trim();
    const digits = normalizeHtsDigits(rawCode);
    if (digits.length < 6 || !resolvedGeneral) continue;

    const fullDesc = descStack
      .filter((s) => Boolean(s))
      .join(' > ')
      .slice(0, 600);

    const footnotesArr = Array.isArray(row.footnotes)
      ? row.footnotes.map((f) => String(f?.value ?? '').trim()).filter(Boolean)
      : [];
    if (row.additionalDuties) footnotesArr.push(String(row.additionalDuties).trim());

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
      footnotes_text: footnotesArr.join(' | '),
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
  const current = releases.find((r) => r.status === 'current') ?? releases[0];
  return {
    name: current?.name || '2026HTSRev24',
    releaseStartDate: current?.releaseStartDate || current?.date || new Date().toISOString().slice(0, 10),
  };
}

async function fetchChapterRows(chapter: string): Promise<NormalizedHtsRow[]> {
  const ch = chapter.padStart(2, '0');
  const url = `https://hts.usitc.gov/reststop/exportList?from=${ch}00&to=${ch}99&format=JSON&styles=false`;
  const raw = await fetchJson<RawUsitcRow[]>(url, 25_000);
  if (!Array.isArray(raw)) return [];
  return flattenUsitcHierarchy(raw);
}

export async function runHtsSyncCli(args = process.argv.slice(2)): Promise<void> {
  const seedOnly = args.includes('--seed-only');
  const full = args.includes('--full');
  const chaptersFlagIdx = args.indexOf('--chapters');
  const outIdx = args.indexOf('--out');

  const rawOut =
    outIdx >= 0 && args[outIdx + 1]
      ? args[outIdx + 1]!
      : process.env.HTS_DB_PATH || 'data/htsus.sqlite';
  const dbPath = path.isAbsolute(rawOut) ? rawOut : path.resolve(PROJECT_ROOT, rawOut);

  const { snapshot, rows: seedRows } = loadSeedRows();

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
    chapters = Array.from({ length: 97 }, (_, i) => String(i + 1).padStart(2, '0'));
  } else if (chaptersFlagIdx >= 0 && args[chaptersFlagIdx + 1]) {
    chapters = args[chaptersFlagIdx + 1]!.split(',').map((c) => c.trim().padStart(2, '0'));
  } else {
    chapters = DEFAULT_LIVE_CHAPTERS;
  }

  console.log('[sync:hts] Fetching USITC official release metadata...');
  const release = await fetchCurrentReleaseMeta();
  console.log(
    `[sync:hts] Active release: ${release.name} (effective ${release.releaseStartDate}), syncing ${chapters.length} chapters...`,
  );

  const liveByDigits = new Map<string, NormalizedHtsRow>();
  let liveCount = 0;
  const CONCURRENCY = 4;
  for (let i = 0; i < chapters.length; i += CONCURRENCY) {
    const batch = chapters.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      batch.map(async (ch) => {
        try {
          const rows = await fetchChapterRows(ch);
          return { ch, rows };
        } catch (err) {
          console.warn(`[sync:hts] Chapter ${ch} skipped: ${err instanceof Error ? err.message : String(err)}`);
          return { ch, rows: [] as NormalizedHtsRow[] };
        }
      }),
    );
    for (const item of settled) {
      for (const row of item.rows) {
        liveByDigits.set(row.hts_digits, row);
        liveCount += 1;
      }
    }
  }

  for (const s of seedRows) {
    const existing = liveByDigits.get(s.hts_digits);
    if (!existing) {
      liveByDigits.set(s.hts_digits, s);
    } else {
      liveByDigits.set(s.hts_digits, {
        ...existing,
        full_description: `${existing.full_description} | ${s.description}`.slice(0, 700),
      });
    }
  }

  const res = buildHtsSqlite({
    dbPath,
    releaseName: release.name,
    releaseDate: release.releaseStartDate,
    sourceLabel: `USITC Live (${chapters.length} chapters) + Curated Synonyms`,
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
