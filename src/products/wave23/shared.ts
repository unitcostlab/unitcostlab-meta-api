import { z } from 'zod';
import { roundNum } from '../../combos/orchestrator.js';

export const key = z.string().trim().min(1).max(128);
export const text = z.string().trim().min(1).max(500);
export const money = (n: number) => roundNum(n, 2);
export const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const unique = <T>(values: T[]) => [...new Set(values)];

// Provider exports may have more fields than we use. Zod's default strip
// mode publishes a closed input in MCP. Publish the actual open source
// record, then retain only its validated projection before business logic.
export function sourceFields<S extends z.ZodRawShape>(shape: S) {
  const keys = Object.keys(shape);
  return z.object(shape).passthrough().transform(row =>
    Object.fromEntries(keys.filter(k => Object.hasOwn(row, k)).map(k => [k, row[k]])) as z.output<z.ZodObject<S>>);
}

export function mentions(body: string, term: string) {
  const token = normalize(term);
  const haystack = normalize(body);
  if (!token) return false;
  return /\p{Script=Han}/u.test(token) ? haystack.includes(token) : (' ' + haystack + ' ').includes(' ' + token + ' ');
}

// Repeat original row identifiers only when the expanded report fits the product budget.
export const fitsResponse = (output: unknown) => Buffer.byteLength(JSON.stringify(output)) <= 3072;
export const rowIndices = z.array(z.number().int().nonnegative());
