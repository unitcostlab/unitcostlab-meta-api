import { z } from 'zod';
import { quantileSorted, roundNum } from '../../combos/orchestrator.js';

export const key = z.string().trim().min(1).max(128);
export const text = z.string().trim().min(1).max(500);
export const day = z.string().date();
export const amount = z.number().nonnegative().max(1e7);
export const rate = z.number().min(0).max(100);
export const money = (n: number) => roundNum(n, 2);
export const median = (ns: number[]) => ns.length ? quantileSorted([...ns].sort((a, b) => a - b), .5) : null;
export const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const unique = <T>(values: T[]) => [...new Set(values)];

export function mentions(body: string, term: string) {
  const token = normalize(term);
  const haystack = normalize(body);
  if (!token) return false;
  return /\p{Script=Han}/u.test(token) ? haystack.includes(token) : (' ' + haystack + ' ').includes(' ' + token + ' ');
}

// Repeat original row identifiers only when the expanded report fits the product budget.
export const fitsResponse = (output: unknown) => Buffer.byteLength(JSON.stringify(output)) <= 3072;
export const rowIndices = z.array(z.number().int().nonnegative());
