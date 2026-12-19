import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PROJECT_ROOT } from '../../config.js';
import { formatHtsCode, normalizeHtsDigits } from './schema.js';

export interface NormalizedHtsRow {
  htsno: string;
  hts_digits: string;
  chapter: string;
  heading4: string;
  subheading6: string;
  description: string;
  full_description: string;
  general: string;
  special: string;
  other: string;
  units_json: string;
  footnotes_text: string;
}

export interface SeedSnapshot {
  release_name: string;
  release_date: string;
  source: string;
  records: Array<{
    htsno: string;
    hts_digits: string;
    description: string;
    full_description: string;
    general: string;
    special: string;
    other: string;
    units: string[];
    footnotes: string[];
  }>;
}

export function buildHtsSqlite(params: {
  dbPath: string;
  releaseName: string;
  releaseDate: string;
  sourceLabel: string;
  rows: NormalizedHtsRow[];
}): { count: number; dbPath: string } {
  fs.mkdirSync(path.dirname(params.dbPath), { recursive: true });
  const tmpPath = `${params.dbPath}.tmp.${process.pid}.${Date.now()}`;
  const db = new DatabaseSync(tmpPath);

  try {
    db.exec(`
      PRAGMA journal_mode = DELETE;
      PRAGMA synchronous = OFF;

      CREATE TABLE meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE hts_lines (
        hts_digits TEXT PRIMARY KEY,
        htsno TEXT NOT NULL,
        chapter TEXT NOT NULL,
        heading4 TEXT NOT NULL,
        subheading6 TEXT NOT NULL,
        description TEXT NOT NULL,
        full_description TEXT NOT NULL,
        general TEXT NOT NULL,
        special TEXT NOT NULL,
        other TEXT NOT NULL,
        units_json TEXT NOT NULL,
        footnotes_text TEXT NOT NULL
      );

      CREATE INDEX idx_hts_chapter ON hts_lines(chapter);
      CREATE INDEX idx_hts_heading4 ON hts_lines(heading4);
      CREATE INDEX idx_hts_sub6 ON hts_lines(subheading6);

      CREATE VIRTUAL TABLE hts_fts USING fts5(
        hts_digits UNINDEXED,
        htsno UNINDEXED,
        description,
        full_description,
        tokenize = 'porter unicode61'
      );
    `);

    const insMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    insMeta.run('release_name', params.releaseName);
    insMeta.run('release_date', params.releaseDate);
    insMeta.run('source', params.sourceLabel);
    insMeta.run('built_at', new Date().toISOString());

    const insLine = db.prepare(`
      INSERT OR REPLACE INTO hts_lines (
        hts_digits, htsno, chapter, heading4, subheading6,
        description, full_description, general, special, other, units_json, footnotes_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insFts = db.prepare(`
      INSERT INTO hts_fts (hts_digits, htsno, description, full_description)
      VALUES (?, ?, ?, ?)
    `);

    const dedup = new Map<string, NormalizedHtsRow>();
    for (const r of params.rows) {
      dedup.set(r.hts_digits, r);
    }

    db.exec('BEGIN TRANSACTION');
    for (const r of dedup.values()) {
      insLine.run(
        r.hts_digits,
        r.htsno,
        r.chapter,
        r.heading4,
        r.subheading6,
        r.description,
        r.full_description,
        r.general,
        r.special,
        r.other,
        r.units_json,
        r.footnotes_text,
      );
      insFts.run(r.hts_digits, r.htsno, r.description, r.full_description);
    }
    insMeta.run('record_count', String(dedup.size));
    db.exec('COMMIT');
    db.exec('PRAGMA optimize;');
    db.close();

    fs.renameSync(tmpPath, params.dbPath);
    return { count: dedup.size, dbPath: params.dbPath };
  } catch (err) {
    try {
      db.close();
    } catch {
      // ignore close error during cleanup
    }
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    throw err;
  }
}

export function loadSeedRows(seedPath = path.resolve(PROJECT_ROOT, 'rules/seed_hts_snapshot.json')): {
  snapshot: SeedSnapshot;
  rows: NormalizedHtsRow[];
} {
  const snapshot = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as SeedSnapshot;
  const rows: NormalizedHtsRow[] = snapshot.records.map((r) => {
    const digits = normalizeHtsDigits(r.hts_digits || r.htsno);
    return {
      htsno: formatHtsCode(r.htsno),
      hts_digits: digits,
      chapter: digits.slice(0, 2),
      heading4: digits.slice(0, 4),
      subheading6: digits.slice(0, 6),
      description: r.description,
      full_description: r.full_description,
      general: r.general,
      special: r.special,
      other: r.other,
      units_json: JSON.stringify(r.units ?? []),
      footnotes_text: (r.footnotes ?? []).join(' | '),
    };
  });
  return { snapshot, rows };
}
