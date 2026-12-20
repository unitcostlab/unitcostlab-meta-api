import { z } from 'zod';

// One row per line from a quote export or copied spreadsheet range. Keep
// provenance as row numbers. Never echo raw cells in errors or responses.
const dateCheck = z.string().date();
export const isoDay = z.string().regex(/^\d{4}-\d\d-\d\d$/).refine(v => dateCheck.safeParse(v).success, 'Invalid calendar date');
export const reference = z.string().trim().min(1).max(48).regex(/^[\p{L}\p{N}_.:/-]+$/u);
export const sheet = z.string().min(1).max(8192);
export const freightBook = z.strictObject({
  sku: reference, lane: z.string().regex(/^(CN|HK)[A-Z0-9]{3}-US[A-Z0-9]{3}$/),
  as_of: isoDay.describe('Quote comparison date. Use actual dates for booking, historical dates for replay.'),
  quotes_csv: sheet.describe('CSV/TSV or labelled FOB freight text. Include SKU, lane, validity, ETD, USD/shipment ex duty and CBP, quote, mode, pcs, CBP entry, base, fuel, local, total.'),
  broker_csv: sheet.optional().describe('Private government charge ceilings for the exact FOB invoices. CSV/TSV: issuer,ref,freight,sku,hts,origin,lane,qty,mode,box,entry,valid_from,valid_to,fob_usd,duty_usd,mpf_usd,hmf_usd,other_usd,total_cap_usd. Use 10-digit HTS and one row per freight ID, omit box only for unboxed quotes.'),
  enter_by: isoDay.optional(),
});

export class QuoteSheetError extends Error {}
export function requireQuote(valid: unknown, field: string, reason: string): asserts valid {
  if (!valid) throw new QuoteSheetError(`${field}: ${reason}`);
}
export function readBook<T>(ctx: z.RefinementCtx, field: string, read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (!(error instanceof QuoteSheetError)) throw error;
    ctx.addIssue({ code: 'custom', fatal: true, path: [field], message: error.message });
    return z.NEVER;
  }
}

function cells(line: string, delimiter: string, ref: string) {
  const fields: string[] = [];
  let cell = '', quoted = false, closed = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (line[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter) {
      requireQuote(fields.length < 31, ref, 'at most 32 columns');
      fields.push(cell.trim());
      cell = ''; closed = false;
    } else if (ch === '"' && !cell && !closed) quoted = true;
    else {
      requireQuote(!closed && ch !== '"', ref, 'invalid quoting');
      cell += ch;
    }
  }
  requireQuote(!quoted, ref, 'unclosed quote');
  fields.push(cell.trim());
  return fields;
}

export type QuoteValues = Record<string, string>;
export function sheetRow(row: number, ref: string, data: QuoteValues) {
  const text = (k: string) => {
    const v = data[k];
    requireQuote(v && v.length <= 96, ref, 'missing or oversized ' + k);
    return v;
  };
  const date = (k: string) => {
    const v = text(k);
    requireQuote(isoDay.safeParse(v).success, ref, 'invalid ' + k);
    return v;
  };
  const num = (k: string, max: number, places = 2, min = 0) => {
    const v = text(k);
    const n = Number(v);
    requireQuote(/^\d{1,14}(?:\.\d{1,8})?$/.test(v) && (v.split('.')[1]?.length ?? 0) <= places &&
      n >= min && n <= max, ref, 'invalid ' + k);
    return n;
  };
  const match = (k: string, expected: string) =>
    requireQuote(text(k) === expected, ref, k + ' mismatch');
  const valid = (from: string, through = from) => {
    requireQuote(date('valid_from') <= from && date('valid_to') >= through, ref, 'not valid through requested date');
  };
  return { row, ref, text, date, num, match, valid, has: (key: string) => Object.hasOwn(data, key) };
}

export type SheetRow = ReturnType<typeof sheetRow>;

export function rows(raw: string, name: string, max: number, required: string, optional = '',
  adapt?: (data: QuoteValues, ref: string) => QuoteValues) {
  requireQuote(raw.length <= 8192 && Buffer.byteLength(raw) <= 8192, name, 'max 8192 bytes');
  const lines = raw.replace(/\r?\n$/, '').split(/\r?\n/, max + 2);
  requireQuote(lines.length > 1 && lines.length <= max + 1, name, `expected 1–${max} rows`);
  const sep = lines[0]!.includes('\t') ? '\t' : ',';
  const headers = cells(lines[0]!.replace(/^\uFEFF/, ''), sep, name)
    .map(k => k.toLowerCase().replace(/ +/g, '_'));
  const allowed = new Set((required + ' ' + optional + ' note').split(' '));
  requireQuote(new Set(headers).size === headers.length && headers.every(Boolean), name, 'duplicate or empty column');
  return lines.slice(1).map((line, i) => {
    const row = i + 2;
    const ref = `${name}[${row}]`;
    const values = cells(line, sep, ref);
    requireQuote(values.length === headers.length, ref, 'column count');
    const data: Record<string, string> = Object.fromEntries(headers.map((k, j) => [k, values[j]!]));
    const fields = adapt ? adapt(data, ref) : data;
    requireQuote(Object.keys(fields).every(k => k && allowed.has(k)), ref, 'unknown column');
    for (const k of required.split(' ')) requireQuote(Object.hasOwn(fields, k), ref, 'missing ' + k);
    return sheetRow(row, ref, fields);
  });
}
