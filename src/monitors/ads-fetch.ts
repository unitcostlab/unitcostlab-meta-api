// Authorized local import only. Fetch ads, never identities, comments or
// creatives. Any such supporting exports must already be held by the caller.
import { z } from 'zod';
import { safePublicFetch } from '../core/safe-http.js';
import { graphAfter, graphPage, graphSource } from './ads-exports.js';
import { MonitorError, parse } from './contracts.js';
import { archiveOptions, projectLocalEvidence } from './local-evidence.js';
import type { Prepared } from './source-projections.js';

type Network = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;
const request = graphSource.pick({ source: true, creative_export: true, comment_exports: true, page_export: true }).extend({
  ...archiveOptions.shape,
  page_id: z.string().regex(/^[1-9]\d{0,17}$/), region: z.string().regex(/^[A-Z]{2}$/),
  window_days: z.number().int().min(1).max(30).default(7), through: z.string().date().optional(),
  max_pages: z.number().int().min(1).max(8).default(8),
});
const day = 86_400_000;
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const endpoint = 'https://graph.facebook.com/v24.0/ads_archive';

export async function fetchAdsArchive(raw: unknown, network: Network | undefined, token?: string): Promise<Prepared> {
  const { through, max_pages, ...s } = parse(request, raw);
  if (!token || token.length > 4096 || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) throw new MonitorError(400, 'META_TOKEN_REQUIRED');
  const end = through ? Date.parse(through) + day : Math.floor(Date.now() / day) * day;
  if (end > Date.now() || end <= 2 * s.window_days * day) throw new MonitorError(400, 'INVALID_ARCHIVE_WINDOW');
  const scope = {
    ad_active_status: 'ALL', ad_type: 'ALL', ad_reached_countries: [s.region], search_page_ids: [s.page_id],
    ad_delivery_date_min: date(end - 2 * s.window_days * day), ad_delivery_date_max: date(end - day),
    fields: 'id,page_id,ad_delivery_start_time,ad_delivery_stop_time,ad_creative_bodies', limit: 100,
  };
  let after: string | null = null;
  const seen = new Set<string>();
  const pages: z.output<typeof graphPage>[] = [];
  const adIds = new Set<string>();
  // Each page depends on the preceding cursor. Never follow a supplied URL,
  // including a same-host next link that may echo the caller's access token.
  for (let i = 0; i < max_pages; i++) {
    const url = new URL(endpoint);
    for (const [key, value] of Object.entries(scope)) url.searchParams.set(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
    url.searchParams.set('summary', 'true');
    if (after) url.searchParams.set('after', after);
    if (url.href.includes(token)) throw new MonitorError(400, 'UNSAFE_GRAPH_DATA');
    const result = await safePublicFetch(url.href, {
      lookupFn: network?.lookupFn, fetchImpl: network?.fetchImpl,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
      maxBytes: 256 * 1024, maxRedirects: 0, timeoutMs: 4500,
    }).catch(() => { throw new MonitorError(503, 'GRAPH_SOURCE_UNAVAILABLE'); });
    if (result.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    if (result.status !== 200 || result.finalUrl !== url.href) throw new MonitorError(503, 'SOURCE_HTTP_' + result.status);
    if (!/^application\/json(?:\s*;|$)/i.test(result.contentType)) throw new MonitorError(503, 'INVALID_GRAPH_RESPONSE');
    let response: unknown;
    try { response = JSON.parse(result.bodyText); } catch { throw new MonitorError(503, 'INVALID_GRAPH_RESPONSE'); }
    const page = parse(graphPage, { request: { ...scope, after }, response });
    if (!after && page.response.paging?.previous) throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
    for (const ad of page.response.data) {
      if (ad.page_id !== s.page_id) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
      adIds.add(ad.id);
    }
    if (adIds.size > 192) throw new MonitorError(413, 'AD_LIMIT');
    after = graphAfter(page.response.paging);
    if (after && (seen.has(after) || after.includes(token))) throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
    if (after) seen.add(after);
    pages.push(page);
    if (!after || (page.response.summary?.total_count ?? 0) > 192) break;
  }
  const envelope = projectLocalEvidence({ ...s, observed_at: new Date().toISOString(), pages })!;
  if (JSON.stringify(envelope).includes(token)) throw new MonitorError(400, 'UNSAFE_GRAPH_DATA');
  return envelope;
}
