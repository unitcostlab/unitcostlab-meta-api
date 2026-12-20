import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';

export const feature = z.string().trim().regex(/^[\p{L}\p{N}._-]{1,24}$/u);
export const familyId = z.string().trim().toUpperCase().regex(/^[A-Z0-9._-]{1,48}$/i);
export const publicationId = z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{2,30}$/i);
export const arxivId = z.string().trim().toLowerCase().max(64)
  .regex(/^(?:\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z][a-z.-]*\/\d{7})(?:v[1-9]\d*)?$/i);
export function announcementUrl(reference: string) {
  const url = new URL('https://arxiv.org/search/');
  url.searchParams.set('query', reference.replace(/v1$/, ''));
  url.searchParams.set('searchtype', 'all');
  url.searchParams.set('abstracts', 'hide');
  url.searchParams.set('size', '25');
  return url.href;
}
export const cutoffSource = z.strictObject({
  publication_id: z.string().trim().toUpperCase().regex(/^EP\d{7,8}[AB]\d$/i),
  basis: z.enum(['filing', 'publication']),
}).describe('Use the specified EP original as a date reference only. Select B220 filing or publication explicitly. No priority inference.');
const number = z.number().int().positive().max(9999);
const digest = z.string().regex(/^[a-f0-9]{24}$/);
const unit = z.strictObject({
  number, parent: number.optional(), blocked: z.boolean().optional(),
  hits: boundedArray(z.tuple([feature, z.number().int().nonnegative().max(2_097_152)]), 8),
});
export const extraction = z.strictObject({
  reference: z.string().min(1).max(512), published_on: z.string().date().nullable(),
  profile: digest, body_id: digest, required: boundedArray(feature, 8, 1),
  units: boundedArray(unit, 64),
}).describe('Offline public-originals projection only. Each hit is [feature key, UTF-16 offset in normalized text].')
  .refine(s => new Set(s.units.map(u => u.number)).size === s.units.length &&
    s.units.every(u => (!u.parent || u.parent < u.number) && new Set(u.hits.map(h => h[0])).size === u.hits.length &&
      new Set(u.hits.map(h => h[1])).size === u.hits.length && u.hits.every(h => s.required.includes(h[0]))),
  'Resolve duplicate claims, forward references and conflicting feature locations.');

type Unit = z.output<typeof unit>;
export type Match = { hits: string[]; locator: string | null; proof?: {
  body_id: string; chain: number[]; offsets: [number, number][]; blocked_units: number;
} };

// Evidence can flow from a specific parent to a dependent claim, never
// between siblings, language blocks, unrelated sections or document versions.
export function matchOriginal(source: z.output<typeof extraction>, required: string[], patent: boolean): Match {
  const byId = new Map(source.units.map(u => [u.number, u]));
  let best: Match = { hits: [], locator: null };
  let blocked = 0;
  for (const u of source.units.toSorted((a, b) => a.number - b.number)) {
    const chain: number[] = [];
    const offsets = new Map<string, [number, number]>();
    let part: Unit | undefined = u;
    while (part && !part.blocked && chain.length < 16) {
      chain.push(part.number);
      for (const [key, offset] of part.hits) if (!offsets.has(key)) offsets.set(key, [part.number, offset]);
      if (!part.parent) break;
      part = byId.get(part.parent);
    }
    if (!part || part.blocked || part.parent) { blocked++; continue; }
    const hits = required.filter(key => offsets.has(key));
    if (best.locator && hits.length <= best.hits.length) continue;
    best = {
      hits, locator: (patent ? 'Claim ' : 'Paragraph ') + u.number,
      proof: { body_id: source.body_id, chain, offsets: hits.map(key => offsets.get(key)!), blocked_units: 0 },
    };
  }
  best.proof ??= { body_id: source.body_id, chain: [], offsets: [], blocked_units: 0 };
  best.proof.blocked_units = blocked;
  return best;
}
