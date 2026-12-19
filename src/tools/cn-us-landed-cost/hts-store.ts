import fs from 'node:fs';
import { productHint } from './sourcing.js';
import { DatabaseSync } from 'node:sqlite';
import { buildHtsSqlite, loadSeedRows } from './hts-builder.js';
import { HTS_PATTERN, normalizeHtsDigits, type TargetAudience } from './schema.js';

export interface HtsRecord {
  hts_digits: string;
  htsno: string;
  chapter: string;
  heading4: string;
  subheading6: string;
  description: string;
  full_description: string;
  general: string;
  special: string;
  other: string;
  units: string[];
  footnotes_text: string;
}

export interface HtsStoreMeta {
  releaseName: string;
  releaseDate: string;
  source: string;
  recordCount: number;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'of', 'with', 'in', 'on', 'to', 'by', 'from', 'set', 'pcs', 'piece', 'pack', 'model', 'new', 'sample', 'product', 'other', 'unknown', 'item', 'sku', 'brand',
]);

function buildFtsQuery(rawText: string): string {
  const tokens = rawText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
    .slice(0, 10);

  if (tokens.length === 0) return '';
  return Array.from(new Set(tokens)).map((t) => `"${t}"*`).join(' AND ');
}

function hydrateRow(row: Record<string, unknown>): HtsRecord {
  let units: string[] = [];
  try {
    const parsed = JSON.parse(String(row.units_json ?? '[]'));
    if (Array.isArray(parsed)) units = parsed.map(String);
  } catch {
    units = [];
  }
  return {
    hts_digits: String(row.hts_digits),
    htsno: String(row.htsno),
    chapter: String(row.chapter),
    heading4: String(row.heading4),
    subheading6: String(row.subheading6),
    description: String(row.description),
    full_description: String(row.full_description),
    general: String(row.general),
    special: String(row.special),
    other: String(row.other),
    units,
    footnotes_text: String(row.footnotes_text ?? ''),
  };
}

/**
 * Read-only SQLite + FTS5 HTSUS store.
 * Bootstraps automatically from curated seed snapshot if the DB file does not yet exist.
 */
export class HtsStore {
  private readonly db: DatabaseSync;
  readonly meta: HtsStoreMeta;

  constructor(dbPath: string, seedPath?: string) {
    if (dbPath !== ':memory:' && !fs.existsSync(dbPath)) {
      const { snapshot, rows } = loadSeedRows(seedPath);
      buildHtsSqlite({
        dbPath,
        releaseName: snapshot.release_name,
        releaseDate: snapshot.release_date,
        sourceLabel: snapshot.source,
        rows,
      });
    }

    this.db = new DatabaseSync(dbPath, { readOnly: dbPath !== ':memory:' });
    if (dbPath === ':memory:') {
      const { snapshot, rows } = loadSeedRows(seedPath);
      this.initInMemory(snapshot, rows);
    }

    const metaRows = this.db.prepare('SELECT key, value FROM meta').all() as Array<{ key: string; value: string }>;
    const map = new Map(metaRows.map((r) => [r.key, r.value]));
    this.meta = {
      releaseName: map.get('release_name') || '2026HTSRev24',
      releaseDate: map.get('release_date') || '2026-12-07',
      source: map.get('source') || 'USITC HTSUS',
      recordCount: Number.parseInt(map.get('record_count') || '0', 10) || 0,
    };
  }

  private initInMemory(
    snapshot: { release_name: string; release_date: string; source: string },
    rows: Array<{
      hts_digits: string;
      htsno: string;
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
    }>,
  ): void {
    this.db.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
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
    const insMeta = this.db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    insMeta.run('release_name', snapshot.release_name);
    insMeta.run('release_date', snapshot.release_date);
    insMeta.run('source', snapshot.source);
    insMeta.run('record_count', String(rows.length));

    const insLine = this.db.prepare(`
      INSERT INTO hts_lines (
        hts_digits, htsno, chapter, heading4, subheading6,
        description, full_description, general, special, other, units_json, footnotes_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insFts = this.db.prepare(
      'INSERT INTO hts_fts (hts_digits, htsno, description, full_description) VALUES (?, ?, ?, ?)',
    );
    for (const r of rows) {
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
  }

  // Earlier mixed indexes injected three discontinued seed codes into Rev. 24.
  // Never return them as current statistical lines, even before a full re-sync.
  private current(digits: string): boolean {
    return this.meta.releaseName !== '2026HTSRev24' ||
      !['3926909985', '8507600020', '9403200081'].includes(digits);
  }

  findByCode(rawCode: string): { record: HtsRecord; exact: boolean } | null {
    if (!HTS_PATTERN.test(rawCode)) return null;
    const digits = normalizeHtsDigits(rawCode);
    if (!this.current(digits)) return null;
    const exact = this.db.prepare('SELECT * FROM hts_lines WHERE hts_digits = ?')
      .get(digits) as Record<string, unknown> | undefined;
    if (exact) return { record: hydrateRow(exact), exact: true };
    if (digits.length === 10) return null;

    const [first] = this.findDescendants(digits);
    return first ? { record: first, exact: false } : null;
  }

  findDescendants(digits: string): HtsRecord[] {
    if (digits.length !== 6 && digits.length !== 8) return [];
    // Index range, bounded even for broad HS6 branches. A 33rd match means
    // the caller must request a more precise code before asserting one rate.
    const rows = this.db.prepare(
      "SELECT * FROM hts_lines WHERE hts_digits > ? AND hts_digits < ? AND length(hts_digits) = 10 ORDER BY hts_digits LIMIT 33",
    ).all(digits, digits + ':') as Record<string, unknown>[];
    return rows.filter((r) => this.current(String(r.hts_digits))).map(hydrateRow);
  }

  searchCandidates(queryText: string, limit = 12, audience: TargetAudience = 'general'): HtsRecord[] {
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(12, Math.floor(limit))) : 12;
    const shortlist = productHint(queryText, audience);
    if (shortlist) {
      const records = shortlist.codes.map((code) => this.findByCode(code)?.record);
      // A seed/partial index cannot turn an alternative into the principal match.
      if (!records[0]) return [];
      return records.filter((r): r is HtsRecord => Boolean(r)).slice(0, safeLimit);
    }
    const ftsExpr = buildFtsQuery(queryText.normalize('NFKC'));
    if (!ftsExpr) return [];

    const rows = this.db.prepare(
      `SELECT l.*, bm25(hts_fts, 0.0, 0.0, 2.0, 1.0) AS rank
       FROM hts_fts JOIN hts_lines l ON l.hts_digits = hts_fts.hts_digits
       WHERE hts_fts MATCH ? AND length(l.hts_digits) = 10
       ORDER BY rank, l.hts_digits LIMIT ?`,
    ).all(ftsExpr, safeLimit) as Record<string, unknown>[];

    const matches = rows.filter((r) => this.current(String(r.hts_digits))).map(hydrateRow);
    return matches.filter((r) => r.heading4 === matches[0]?.heading4);
  }

  close(): void {
    this.db.close();
  }
}
