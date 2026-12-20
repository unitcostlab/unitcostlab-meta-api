import { z } from 'zod';

// Inline exports only. Keep the original strings on the discovery/MCP shape.
// Parse once at the full-schema gateway, before account debits or execution.
export const csv = (columns: string, chars = 48_000) =>
  z.string().min(1).max(chars).describe('Authorized de-identified CSV/TSV. Header: ' + columns);
export const timestamp = z.string().max(36).datetime({ offset: true })
  .refine(s => Number.isFinite(Date.parse(s)), 'Use a valid time and UTC offset.');

export function requireEvidence(ok: unknown, path: string, message: string): asserts ok {
  if (!ok) throw new z.ZodError([{ code: 'custom', path: path.split('.'), message }]);
}

export function checkedInput<T>(ctx: z.RefinementCtx, convert: () => T): T {
  try {
    return convert();
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    for (const issue of error.issues.slice(0, 6)) ctx.addIssue(issue);
    return z.NEVER;
  }
}

// RFC 4180 quoted fields, escaped quotes, BOM, CRLF and pasted TSV. No
// formula evaluation, coercion of empty cells to zero, or ambiguous headers.
export function rows<S extends z.AnyZodObject>(file: string, raw: string, schema: S, limit: number,
  aliases: Readonly<Record<string, string>> = {}): z.output<S>[] {
  const data = raw.replace(/^\uFEFF/, '');
  const sep = data.split(/[\r\n]/, 1)[0]!.includes('\t') ? '\t' : ',';
  const result: z.output<S>[] = [];
  let headers: string[] = [], cells: string[] = [];
  let field = '', quoted = false, closed = false;
  for (let i = 0; i <= data.length; i++) {
    const c = data[i] ?? '\n';
    if (quoted) {
      if (c !== '"') field += c;
      else if (data[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === sep || c === '\n' || c === '\r') {
      requireEvidence(cells.length < 64, file, 'At most 64 columns.');
      cells.push(field.trim());
      field = ''; closed = false;
      if (c === sep) continue;
      if (c === '\r' && data[i + 1] === '\n') i++;
      const line = cells;
      cells = [];
      if (line.length === 1 && !line[0]) continue;
      if (!headers.length) {
        headers = line.map(s => {
          const name = s.normalize('NFKC').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[ -]+/g, '_');
          return Object.hasOwn(aliases, name) ? aliases[name]! : name;
        });
        requireEvidence(headers.every(Boolean) && new Set(headers).size === headers.length, file, 'Blank or duplicate column.');
        for (const name of Object.keys(schema.shape)) {
          requireEvidence(headers.includes(name) || schema.shape[name].isOptional(), file + '.' + name, 'Column missing.');
        }
        continue;
      }
      const path = file + '.' + (result.length + 2);
      requireEvidence(line.length === headers.length, path, 'Unequal column count.');
      requireEvidence(result.length < limit, file, 'Maximum data rows: ' + limit);
      const parsed = schema.safeParse(Object.fromEntries(headers.map((name, j) => [name, line[j] || undefined])));
      if (!parsed.success) {
        throw new z.ZodError(parsed.error.issues.slice(0, 4).map(issue => ({ ...issue, path: [file, result.length + 2, ...issue.path] })));
      }
      result.push(parsed.data);
    } else if (c === '"') {
      requireEvidence(!field && !closed, file, 'Unexpected quote.');
      quoted = true;
    } else {
      if (closed) requireEvidence(false, file, 'Unexpected text after closing quote.');
      field += c;
    }
  }
  requireEvidence(headers.length && !quoted, file, 'Missing header or unclosed CSV quote.');
  return result;
}
