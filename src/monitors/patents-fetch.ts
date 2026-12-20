// Explicit local --fetch only. No caller URLs, credentials, retries or
// redirects. One EP or arXiv original and an optional separate date lookup.
import { z } from 'zod';
import { safePublicFetch } from '../core/safe-http.js';
import { limits, MonitorError, parse, snapshot } from './contracts.js';
import { projectLocalEvidence } from './local-evidence.js';
import { epLink, patents } from './patents.js';
import { cutoffSource } from './patents-claims.js';
import { indexLeads } from './patents-index.js';
import { originalsBatch } from './patents-originals.js';
import { paperVersions } from './patents-paper.js';
import { epDateHint, firstAnnouncementMonth } from './patents-history.js';
import type { Prepared } from './source-projections.js';

type Network = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;
const request = originalsBatch.omit({ observed_at: true }).extend({
  fetch_ep: z.strictObject({
    publication_id: cutoffSource.shape.publication_id, published_on: z.string().date().optional(),
    lookup_date: z.literal(true).optional(),
    language: z.enum(['en', 'de', 'fr']).default('en'),
  }),
});
const arxiv = originalsBatch.omit({ observed_at: true, records: true, indexes: true, cutoff_source: true }).extend({
  topic: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u),
  cutoff_on: z.string().date(),
  fetch_arxiv: z.strictObject({ send_topic: z.literal(true), publication_history: z.literal(true).optional() }),
});

async function fetchPaper(value: unknown, network?: Network): Promise<Prepared> {
  const { fetch_arxiv, ...s } = parse(arxiv, value);
  const end = s.cutoff_on.replaceAll('-', '') + '2359';
  if (end < '199101010000') throw new MonitorError(400, 'INVALID_ARXIV_SEARCH_WINDOW');
  const query = new URL('https://export.arxiv.org/api/query');
  // Submission is a retrieval filter only. The dated announcement decides
  // eligibility, even if Atom "published" predates the buyer's cutoff.
  query.searchParams.set('search_query', 'all:"' + s.topic + '" AND submittedDate:[199101010000 TO ' + end + ']');
  query.searchParams.set('start', '0');
  query.searchParams.set('max_results', '3');
  query.searchParams.set('sortBy', 'relevance');
  const get = (url: string, accept: string, bytes: number) => safePublicFetch(url, {
    lookupFn: network?.lookupFn, fetchImpl: network?.fetchImpl, headers: { Accept: accept },
    maxBytes: bytes, timeoutMs: 12_000, maxRedirects: 0,
  }).catch(() => { throw new MonitorError(503, 'ARXIV_SOURCE_UNAVAILABLE'); });
  const feed = await get(query.href, 'application/atom+xml', 256 * 1024);
  if (feed.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  if (feed.status !== 200 || feed.finalUrl !== query.href || !/^(application\/(?:atom\+)?xml|text\/xml)(?:\s*;|$)/i.test(feed.contentType)) {
    throw new MonitorError(503, 'INVALID_ARXIV_RESPONSE');
  }
  const indexes = [{ source: 'arxiv-atom' as const, xml: feed.bodyText }];
  const leads = indexLeads(indexes, new Date().toISOString(), s.topic);
  if (leads.length > 3) throw new MonitorError(413, 'INDEX_LIMIT');
  const notices = new Set(s.announcements?.flatMap(paperVersions));
  // Never rewrite a listed v2 as v1. Where only an original announcement
  // month is available, prefer a listed v1 and leave other entries pending.
  const historical = fetch_arxiv.publication_history && new Date().toISOString().slice(0, 10) >= s.cutoff_on;
  const selected = leads.find(row => notices.has(row.reference)) ??
    (historical ? leads.find(row => /v1$/.test(row.reference)) : undefined) ?? leads[0]!;
  const url = 'https://arxiv.org/html/' + selected.reference;
  const page = await get(url, 'text/html', 512 * 1024);
  if (page.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  const records = [];
  if (page.status !== 404) {
    if (page.status !== 200 || page.finalUrl !== url || !/^text\/html(?:\s*;|$)/i.test(page.contentType) ||
        page.bodyText.includes('\ufffd')) throw new MonitorError(503, 'INVALID_ARXIV_RESPONSE');
    records.push({ html: page.bodyText, expected_id: selected.reference });
  }
  const captured_at = new Date().toISOString();
  const result = projectLocalEvidence({ ...s, observed_at: captured_at, indexes, records })!;
  const sample = result.input.samples[0]!;
  const original = (sample.records as { extraction: { body_id: string }; published_on?: string | null; availability?: unknown }[])[0];
  if (original && !original.published_on) {
    const reference = selected.reference;
    // Fetching the versioned HTML over a public, unauthenticated URL proves
    // availability by this observation, not when it was first released.
    const needHistory = captured_at.slice(0, 10) >= s.cutoff_on && fetch_arxiv.publication_history && /v1$/.test(reference);
    const announced_month = needHistory ? await firstAnnouncementMonth(reference, network) : undefined;
    if (announced_month || captured_at.slice(0, 10) < s.cutoff_on) {
      original.availability = { reference, body_id: original.extraction.body_id, captured_at, announced_month };
      sample.observed_at = new Date().toISOString();
      snapshot(patents, result.input);
      if (Buffer.byteLength(JSON.stringify(result)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
    }
  }
  return result;
}

export async function fetchPublicOriginals(value: unknown, network?: Network): Promise<Prepared> {
  if (value && typeof value === 'object' && 'fetch_arxiv' in value) return fetchPaper(value, network);
  const { fetch_ep, ...s } = parse(request, value);
  if (!s.cutoff_on && !s.cutoff_source) throw new MonitorError(400, 'MISSING_CUTOFF_SOURCE');
  if (s.records.length >= 32) throw new MonitorError(413, 'ORIGINAL_LIMIT');
  const now = new Date().toISOString();
  const id = fetch_ep.publication_id;
  const indexed = s.indexes && indexLeads(s.indexes, now, s.topic).find(row => row.kind === 'patent' && row.reference === id);
  if (s.indexes && !indexed && s.cutoff_source?.publication_id !== id) throw new MonitorError(400, 'UNLISTED_EP_PUBLICATION');
  const published = fetch_ep.published_on ?? indexed?.indexed_on ??
    (fetch_ep.lookup_date ? await epDateHint(id, network) : undefined);
  if (!published || published > now.slice(0, 10) || (indexed?.indexed_on && published !== indexed.indexed_on)) {
    throw new MonitorError(400, 'CHECK_EP_PUBLICATION_DATE');
  }
  const url = epLink(id, published);
  const response = await safePublicFetch(url, {
    lookupFn: network?.lookupFn, fetchImpl: network?.fetchImpl, headers: { Accept: 'application/xml, text/xml' },
    maxBytes: 512 * 1024, maxRedirects: 0, timeoutMs: 12_000,
  }).catch(() => { throw new MonitorError(503, 'EP_SOURCE_UNAVAILABLE'); });
  if (response.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  if (response.status !== 200 || response.finalUrl !== url) throw new MonitorError(503, 'SOURCE_HTTP_' + response.status);
  if (!/^(?:text|application)\/xml(?:\s*;|$)/i.test(response.contentType) || response.bodyText.includes('\ufffd')) {
    throw new MonitorError(503, 'INVALID_EP_RESPONSE');
  }
  const fetched = { kind: 'epo_xml', expected_id: id, language: fetch_ep.language, xml: response.bodyText };
  const result = projectLocalEvidence({ ...s, observed_at: new Date().toISOString(), records: [...s.records, fetched] })!;
  const rows = result.input.samples[0]!.records as { publication?: { 'date-publ': string } }[];
  if (rows.at(-1)?.publication?.['date-publ'] !== published.replaceAll('-', '')) {
    throw new MonitorError(400, 'EP_PUBLICATION_DATE_CONFLICT');
  }
  return result;
}
