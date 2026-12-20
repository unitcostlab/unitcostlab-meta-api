import { z } from 'zod';
import { safePublicFetch, type SafeFetchResult } from '../../core/safe-http.js';
import type { DoiCheck } from './schema.js';

export type RegistryFetcher = (url: string) => Promise<SafeFetchResult>;
type Signal = DoiCheck['crossref'];
type RegistryRow = { signal: Signal; notice?: string };
const change = z.object({ type: z.string(), DOI: z.string().optional() });
const crossrefItem = z.object({
  DOI: z.string(), title: z.array(z.string()).optional(),
  'updated-by': z.array(change).optional(), 'update-to': z.array(change).optional(),
  relation: z.object({ 'is-retracted-by': z.array(z.object({ id: z.string() })).optional() }).optional(),
});
const pmcItem = z.object({
  doi: z.string(), pubType: z.string().optional(), isRetracted: z.enum(['Y', 'N']).optional(),
  pubTypeList: z.object({ pubType: z.array(z.string()) }).optional(),
});
const crossrefResponse = z.object({ message: z.object({ items: z.array(z.unknown()).max(10) }) });
const pmcResponse = z.object({ resultList: z.object({ result: z.array(z.unknown()).max(25) }) });

function crossrefSignal(item: z.infer<typeof crossrefItem>): RegistryRow {
  // "updated-by" describes the cited work. "update-to" points from a notice to another work.
  const incoming = item['updated-by'] ?? [];
  const retraction = incoming.find(change => /^retraction$/i.test(change.type));
  const relation = item.relation?.['is-retracted-by']?.[0];
  if (retraction || relation || /^\s*retracted\s*[:—-]/i.test(item.title?.[0] ?? '')) {
    return { signal: 'RETRACTED', notice: retraction?.DOI ?? relation?.id };
  }
  if (item['update-to']?.some(change => /^retraction$/i.test(change.type))) return { signal: 'NOTICE' };
  if (incoming.length || item['update-to']?.length) return { signal: 'UPDATE' };
  return { signal: item.title?.[0]?.trim() ? 'NO_FLAG_SEEN' : 'UNAVAILABLE' };
}

function pmcSignal(item: z.infer<typeof pmcItem>): Signal {
  const types = [item.pubType, ...(item.pubTypeList?.pubType ?? [])].filter(t => t?.trim()).join(';');
  if (item.isRetracted === 'Y' || /\bretracted publication\b/i.test(types)) return 'RETRACTED';
  if (/\bretraction (?:of publication|notice)\b/i.test(types)) return 'NOTICE';
  if (/\b(?:erratum|corrigendum|expression of concern|corrected and republished)\b/i.test(types)) return 'UPDATE';
  return types.trim() || item.isRetracted === 'N' ? 'NO_FLAG_SEEN' : 'UNAVAILABLE';
}

// One vote per source and DOI. An unflagged duplicate cannot erase a warning,
// and a malformed item cannot invalidate another work in the same batch.
const priority: Record<Signal, number> = { RETRACTED: 5, UPDATE: 4, NOTICE: 3, UNAVAILABLE: 2, NO_FLAG_SEEN: 1, NOT_FOUND: 0 };
function registryIndex(rows: unknown[] | undefined, source: 'DOI' | 'doi') {
  const results = new Map<string, RegistryRow>();
  let incomplete = !rows;
  for (const row of rows ?? []) {
    const id = (row as Record<string, unknown> | null)?.[source];
    if (typeof id !== 'string' || !id.trim()) {
      incomplete = true;
      continue;
    }
    const key = id.trim().toLowerCase();
    let entry: RegistryRow = { signal: 'UNAVAILABLE' };
    if (source === 'DOI') {
      const item = crossrefItem.safeParse(row);
      if (item.success) entry = crossrefSignal(item.data);
    } else {
      const item = pmcItem.safeParse(row);
      if (item.success) entry = { signal: pmcSignal(item.data) };
    }
    const prior = results.get(key);
    if (!prior || priority[entry.signal] > priority[prior.signal] ||
      (entry.signal === prior.signal && entry.notice && !prior.notice)) results.set(key, entry);
  }
  return (doi: string): RegistryRow => results.get(doi) ?? { signal: incomplete ? 'UNAVAILABLE' : 'NOT_FOUND' };
}

const fetchRegistry: RegistryFetcher = url => safePublicFetch(url, {
  timeoutMs: 4000, maxBytes: 160 * 1024, maxRedirects: 0, headers: { Accept: 'application/json' },
});

async function readJson(url: URL, fetcher: RegistryFetcher): Promise<unknown> {
  try {
    const raw = await fetcher(url.href);
    if (raw.status !== 200 || raw.truncated || raw.finalUrl !== url.href) return null;
    return JSON.parse(raw.bodyText);
  } catch {
    return null;
  }
}

function combine(crossref: Signal, pmc: Signal): DoiCheck['result'] {
  if (crossref === 'RETRACTED' && pmc === 'RETRACTED') return 'RETRACTED';
  if (crossref === 'RETRACTED' || pmc === 'RETRACTED') return 'VERIFY_RETRACTION';
  if (crossref === 'UPDATE' || pmc === 'UPDATE') return 'REVIEW_UPDATE';
  if ([crossref, pmc].some(signal => signal === 'UNAVAILABLE' || signal === 'NOT_FOUND')) return 'INCOMPLETE';
  if (crossref === 'NOTICE' || pmc === 'NOTICE') return 'NOTICE';
  return 'NO_FLAG_SEEN';
}

// At most ten distinct, validated DOIs. A single list request per registry avoids fan-out.
export async function lookupDoiChecks(ids: string[], fetcher = fetchRegistry): Promise<Map<string, DoiCheck>> {
  const output = new Map<string, DoiCheck>();
  if (!ids.length) return output;
  const cr = new URL('https://api.crossref.org/works');
  cr.searchParams.set('filter', ids.map(id => 'doi:' + id).join(','));
  cr.searchParams.set('rows', String(ids.length));
  cr.searchParams.set('select', 'DOI,title,updated-by,update-to,relation');
  const pm = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  pm.searchParams.set('query', ids.map(id => 'DOI:"' + id + '"').join(' OR '));
  pm.searchParams.set('format', 'json');
  pm.searchParams.set('pageSize', String(ids.length * 2));
  pm.searchParams.set('resultType', 'lite');
  const [crData, pmData] = await Promise.all([readJson(cr, fetcher), readJson(pm, fetcher)]);
  const crossref = registryIndex(crossrefResponse.safeParse(crData).data?.message.items, 'DOI');
  const pmc = registryIndex(pmcResponse.safeParse(pmData).data?.resultList.result, 'doi');
  for (const doi of ids) {
    const crRow = crossref(doi);
    const pmcRow = pmc(doi).signal;
    const notice = crRow.notice?.toLowerCase();
    output.set(doi, {
      doi, result: combine(crRow.signal, pmcRow), crossref: crRow.signal, europe_pmc: pmcRow,
      ...(notice && notice !== doi && /^10\.\d{4,9}\/[-._;()/:a-z0-9]{1,160}$/.test(notice) ? { notice_doi: notice } : {}),
    });
  }
  return output;
}
