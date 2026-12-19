import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Archive entries are routing hints only. No notice text, addresses or contact details
// are copied to the index. All reportable hits require current SaferProducts evidence.
export const CPSC_RECALL_API = 'https://www.saferproducts.gov/RestWebServices/Recall';
export const CPSC_RECALL_FILE = 'us_cpsc_recall_index.json';
export const RECALL_NUMBER = /^\d{4,8}[a-z]?$/i;

export interface CpscNotice {
  RecallNumber: string;
  RecallDate?: string;
  LastPublishDate?: string;
  Title?: string;
  Description?: string;
  Products: { Name?: string; Model?: string }[];
  ProductUPCs?: { UPC?: string }[];
  Hazards?: { Name?: string }[];
  Manufacturers?: { Name?: string }[];
}

export interface RecallSnapshot {
  source: typeof CPSC_RECALL_API;
  version: 1;
  as_of: string;
  synced_at: string;
  last_full_count: number;
  last_full_date: string;
  // [official LastPublishDate, normalized identifiers prefixed by kind]
  records: Record<string, [string, string[]]>;
}

export function productKey(raw: string): string {
  return raw.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]+/g, '');
}

export function gtin(raw: string): string | undefined {
  const value = raw.replace(/[\s-]+/g, '');
  if (!/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return;
  let sum = 0;
  for (let i = value.length - 1; i >= 0; i--) {
    sum += Number(value[i]) * ((value.length - i) % 2 ? 1 : 3);
  }
  if (sum % 10 === 0) return value.padStart(14, '0');
}

export function noticeKeys(row: CpscNotice): Set<string> {
  const keys = new Set<string>();
  const addGtin = (raw: string) => {
    const digits = gtin(raw);
    if (digits) keys.add('u:' + digits);
  };
  for (const entry of row.ProductUPCs ?? []) addGtin(String(entry?.UPC ?? ''));
  const body = String(row.Description ?? '').normalize('NFKC').replace(/[‐‑‒–—]/g, '-');
  for (const match of body.matchAll(/\bUPC(?:\s+(?:code|number|is))?\s*[:#-]?\s*((?:\d[ -]?){7,13}\d)(?!\d)/gi)) {
    addGtin(match[1]!);
  }

  // A size, date, voltage or other bare number in the description is not a model.
  const addCode = (kind: 'm:' | 'l:', raw: string) => {
    const key = productKey(raw);
    if (key.length < 3 || key.length > 60 || !/\d/.test(key)) return;
    if (kind === 'm:' && /^(?:19|20)\d\d$/.test(key)) return;
    keys.add(kind + key);
  };
  for (const part of row.Products ?? []) if (part?.Model) addCode('m:', String(part.Model));
  // Permit short lists only directly after a labelled identifier. Validate each
  // candidate separately to avoid indexing product prose adjacent to a number.
  for (const match of body.matchAll(/\b(models?|item|style|product|batch|lot)\s*(?:numbers?|nos?\.?|#|codes?|id)?\s*(?:is |are |: ?|# ?)?["“]?([a-z\d][a-z\d_./-]{2,59})\b/gi)) {
    const kind = /^(?:lot|batch)$/i.test(match[1]!) ? 'l:' : 'm:';
    if (!/\d/.test(match[2]!)) continue;
    addCode(kind, match[2]!);
    let tail = body.slice(match.index + match[0].length, match.index + match[0].length + 440);
    for (let i = 0; i < 12; i++) {
      const another = tail.match(/^["”]?\s*(?:,\s*(?:and\s+)?|(?:or|and)\s+)["“]?([a-z\d][a-z\d_./-]{2,59})\b/i);
      if (!another || !/\d/.test(another[1]!)) break;
      addCode(kind, another[1]!);
      tail = tail.slice(another[0].length);
    }
  }
  return keys;
}

export function validSnapshot(snapshot: RecallSnapshot, now = Date.now()): boolean {
  const day = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Date.parse(s) <= now;
  if (snapshot?.source !== CPSC_RECALL_API || snapshot.version !== 1 || !day(snapshot.as_of) ||
      !day(snapshot.last_full_date) || !(Date.parse(snapshot.synced_at) <= now + 60_000) ||
      !Number.isInteger(snapshot.last_full_count) || snapshot.last_full_count < 9_000) return false;
  const records = Object.entries(snapshot.records ?? {});
  return records.length >= 2500 && records.length <= 50_000 && records.every(([id, row]) =>
    RECALL_NUMBER.test(id) && Array.isArray(row) && day(row[0]) && row[0] <= snapshot.as_of &&
    Array.isArray(row[1]) && row[1].length > 0 && row[1].length <= 2048 &&
    row[1].every(key => /^(?:u:\d{14}|[ml]:[A-Z0-9]{3,60})$/.test(key)));
}

// Startup only. A damaged or older refresh cannot mask live results or replace a
// newer bundled directory. Local data is never sufficient to clear an item.
export function loadRecallSnapshot(rulesDir: string): RecallSnapshot | undefined {
  let best: RecallSnapshot | undefined;
  for (const root of new Set([rulesDir, process.env.UNITCOST_EVIDENCE_DIR])) {
    if (!root) continue;
    try {
      const file = join(root, CPSC_RECALL_FILE);
      if (statSync(file).size > 4 * 1024 * 1024) throw new Error('Oversize CPSC index');
      const snapshot = JSON.parse(readFileSync(file, 'utf8')) as RecallSnapshot;
      if (!validSnapshot(snapshot)) throw new Error('Invalid CPSC index');
      if (!best || (snapshot.as_of >= best.as_of && snapshot.synced_at >= best.synced_at &&
        Object.keys(snapshot.records).length >= Object.keys(best.records).length * .95)) best = snapshot;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[CPSC] Ignoring invalid recall index');
    }
  }
  return best;
}

export class RecallIndex {
  readonly asOf: string;
  readonly count: number;
  private readonly refs = new Map<string, string[]>();
  constructor(snapshot: RecallSnapshot) {
    this.asOf = snapshot.as_of;
    const rows = Object.entries(snapshot.records).sort(([a, x], [b, y]) =>
      y[0].localeCompare(x[0]) || b.localeCompare(a));
    this.count = rows.length;
    for (const [number, [, keys]] of rows) for (const key of keys) {
      const ids = this.refs.get(key);
      if (ids) ids.push(number);
      else this.refs.set(key, [number]);
    }
  }

  find(upc?: string, model?: string, lot?: string): string[] {
    const keys = [upc && 'u:' + gtin(upc), lot && 'l:' + productKey(lot), model && 'm:' + productKey(model)];
    const scores = new Map<string, number>();
    for (const [i, key] of keys.entries()) {
      if (!key) continue;
      for (const id of this.refs.get(key) ?? []) scores.set(id, (scores.get(id) ?? 0) + (4 >> i));
    }
    return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }
}
