import { z } from 'zod';
import { BoundedTtlCache } from '../../core/cache.js';
import { readBoundedText } from '../../core/safe-http.js';
import { normalizeEntityName } from './sanctions-store.js';

export interface RegistrationCheck {
  status: 'MATCHED' | 'NO_RECORD' | 'AMBIGUOUS' | 'NAME_MISMATCH' | 'NAME_UNCONFIRMED' | 'LIMITED' | 'NOT_CURRENT' | 'SKIPPED_STOP';
  as_of?: string;
  lei?: string;
  legal_name?: string;
  entity?: string;
  registration?: string;
  corroboration?: string;
}

const token = z.string().min(1).max(64).regex(/^[A-Z_]+$/);
const legalName = z.string().trim().min(2).max(600).regex(/^[^\p{Cc}]+$/u);
const source = z.object({
  meta: z.object({
    goldenCopy: z.object({ publishDate: z.string().datetime({ offset: true }) }),
    pagination: z.object({ currentPage: z.literal(1), total: z.number().int().nonnegative() }),
  }),
  data: z.array(z.object({
    id: z.string().regex(/^[A-Z0-9]{18}\d{2}$/),
    attributes: z.object({
      entity: z.object({
        legalName: z.object({ name: legalName }),
        otherNames: z.array(z.object({ name: legalName, type: z.string() })).max(80).nullish(),
        registeredAt: z.object({ id: z.string().nullable() }),
        registeredAs: z.string(),
        jurisdiction: z.string(),
        status: token,
      }),
      registration: z.object({
        status: token, corroborationLevel: token.nullish(),
        nextRenewalDate: z.string().datetime({ offset: true }).nullish(),
        validatedAs: z.string().nullish(),
      }),
    }),
  })).max(2),
});

export type RegistrationFetcher = (url: URL, signal: AbortSignal) => Promise<Response>;

async function request(code: string, fetcher: RegistrationFetcher) {
  const url = new URL('https://api.gleif.org/api/v1/lei-records');
  url.searchParams.set('filter[entity.registeredAs]', code);
  url.searchParams.set('page[size]', '2');
  const res = await fetcher(url, AbortSignal.timeout(4000));
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error('GLEIF HTTP error');
  }
  const data = await readBoundedText(res, 128 * 1024);
  if (data.truncated || data.text.includes('\ufffd')) throw new Error('Unreadable LEI data');
  const { meta, data: rows } = source.parse(JSON.parse(data.text));
  const date = Date.parse(meta.goldenCopy.publishDate);
  if (date > Date.now() + 60_000 || date < Date.now() - 7 * 86_400_000 ||
      rows.length !== Math.min(meta.pagination.total, 2)) throw new Error('Stale or incomplete LEI data');
  const as_of = meta.goldenCopy.publishDate.slice(0, 10);
  if (!rows.length) return { as_of, reason: 'NO_RECORD' as const };
  if (rows.length > 1) return { as_of, reason: 'AMBIGUOUS' as const };
  const row = rows[0]!;
  const { entity, registration } = row.attributes;
  if (entity.registeredAs !== code || entity.jurisdiction !== 'CN' || entity.registeredAt.id !== 'RA000092'
      || (registration.validatedAs && registration.validatedAs !== code)) return { as_of, reason: 'LIMITED' as const };
  const names = [...new Set([entity.legalName.name, ...(entity.otherNames ?? [])
    .filter(n => n.type === 'ALTERNATIVE_LANGUAGE_LEGAL_NAME').map(n => n.name)])];
  const evidence = {
    lei: row.id, legal_name: entity.legalName.name, entity: entity.status, registration: registration.status,
    corroboration: registration.corroborationLevel ?? 'UNKNOWN',
  };
  return { as_of, names, evidence, renewal: registration.nextRenewalDate };
}

// Cache only public directory records, never the caller's asserted name, payee
// or our decision. A new request for the same code can have a different outcome.
export class RegistrationLookup {
  private readonly cache = new BoundedTtlCache<Awaited<ReturnType<typeof request>>>({ maxEntries: 256, defaultTtlMs: 900_000 });
  private readonly pending = new Map<string, ReturnType<typeof request>>();

  constructor(private readonly fetcher: RegistrationFetcher = (url, signal) =>
    fetch(url, { signal, redirect: 'error', headers: { accept: 'application/vnd.api+json' } })) {}

  async check(code: string, asserted: string[]): Promise<{ result: RegistrationCheck; names: string[] }> {
    let record = this.cache.get(code);
    if (!record) {
      let loading = this.pending.get(code);
      if (!loading) {
        if (this.pending.size >= 16) throw new Error('Registration service busy. No charge.');
        loading = request(code, this.fetcher).finally(() => this.pending.delete(code));
        this.pending.set(code, loading);
      }
      try { record = await loading; }
      catch { throw new Error('GLEIF registration lookup unavailable. No charge.'); }
      this.cache.set(code, record);
    }
    const { as_of, reason, names, evidence, renewal } = record;
    if (reason) return { result: { status: reason, as_of }, names: [] };
    const normalized = new Set(names.map(normalizeEntityName));
    const matches = asserted.filter(n => normalized.has(normalizeEntityName(n))).length;
    const status = !matches ? 'NAME_MISMATCH' : matches < asserted.length ? 'NAME_UNCONFIRMED'
      : evidence.entity !== 'ACTIVE' || evidence.registration !== 'ISSUED' || (renewal && Date.parse(renewal) < Date.now())
        ? 'NOT_CURRENT' : evidence.corroboration !== 'FULLY_CORROBORATED' || !renewal ? 'LIMITED' : 'MATCHED';
    return { result: { as_of, ...evidence, status }, names };
  }
}
