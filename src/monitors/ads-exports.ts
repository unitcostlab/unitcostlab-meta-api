// Local import of captured Graph requests and responses. No pagination URL
// is fetched, persisted or exposed. Root post IDs and authors stay local.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { MonitorError, parse } from './contracts.js';
import { accountCreatives, bindObject, creativeRefs, graphCreative as creative, pageExport, pageFeedback,
  verifyAccount, type Binding } from './ads-page.js';

const id = z.string().regex(/^[\w.:/-]{1,48}$/);
const cursor = z.string().min(1).max(2048);
const time = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const upstream = z.object({
  error: z.never().nullish(), success: z.literal(true).optional(),
  partial: z.literal(false).optional(), truncated: z.literal(false).optional(),
});
const request = z.strictObject({
  ad_type: z.literal('ALL'), ad_active_status: z.literal('ALL'),
  ad_reached_countries: z.tuple([z.string().regex(/^[A-Z]{2}$/)]), search_page_ids: z.tuple([id]),
  ad_delivery_date_min: z.string().date(), ad_delivery_date_max: z.string().date(),
  after: cursor.nullish(), fields: z.string().max(1024).optional(), limit: z.number().int().min(1).max(100).optional(),
});
export const graphPage = z.strictObject({
  request,
  response: upstream.extend({
    data: boundedArray(z.object({
      id, page_id: id, ad_delivery_start_time: time, ad_delivery_stop_time: time.nullish(),
      ad_creative_bodies: boundedArray(z.string().max(4096), 8).nullish(),
      video_id: id.nullish(), creative_id: id.nullish(), creative: creative.optional(),
    }), 100),
    summary: z.object({ total_count: z.number().int().nonnegative().safe() }).optional(),
    paging: z.object({
      cursors: z.object({ after: cursor.optional() }).optional(), next: z.string().min(1).max(8192).nullish(),
      previous: z.string().min(1).max(8192).nullish(),
    }).optional(),
  }),
});
export const graphSource = z.strictObject({
  source: z.literal('meta-archive'), observed_at: time, pages: boundedArray(graphPage, 8, 1),
  page_id: id.optional(), region: id.optional(), status: z.literal('ALL').optional(),
  since: time.optional(), until: time.optional(), scope_id: id.optional(),
  window_days: z.number().int().min(1).max(30).optional(), service: z.unknown(), pilot: z.unknown(),
  capacity_plan: z.unknown(),
  page_export: pageExport.optional(),
  creative_export: accountCreatives.optional(),
  comment_exports: boundedArray(z.strictObject({
    object_id: id, response: upstream.extend({
      data: boundedArray(z.object({
        id: z.string().min(1).max(128), message: z.string().max(4096).nullish(), created_time: time,
        object: z.object({ id }).nullish(), ad_id: id.optional(), video_id: id.optional(),
        parent: z.unknown(), is_hidden: z.boolean().optional(),
      }), 96),
    }),
  }), 96).default([]),
});
type Page = z.output<typeof graphPage>;

export function graphAfter(paging: Page['response']['paging']) {
  if (!paging?.next) return null;
  let native: URL;
  try { native = new URL(paging.next); } catch { throw new MonitorError(400, 'BROKEN_PAGE_CHAIN'); }
  const keys = native.searchParams.getAll('after');
  if (native.origin !== 'https://graph.facebook.com' || native.username || native.password || !/^\/(?:v\d+\.\d+\/)?ads_archive\/?$/.test(native.pathname) ||
      keys.length !== 1 || !keys[0] || (paging.cursors?.after && paging.cursors.after !== keys[0])) {
    throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
  }
  return parse(cursor, keys[0]);
}

export function graphArchive(value: object) {
  if (!('pages' in value) || !Array.isArray(value.pages) || !value.pages[0]?.request) return value;
  const raw = parse(graphSource, value);
  const first = raw.pages[0]!.request;
  const page_id = first.search_page_ids[0], region = first.ad_reached_countries[0];
  const start = Date.parse(first.ad_delivery_date_min), end = Date.parse(first.ad_delivery_date_max) + 86_400_000;
  if ((raw.page_id && raw.page_id !== page_id) || (raw.region && raw.region !== region) ||
    (raw.since && Date.parse(raw.since) !== start) || (raw.until && Date.parse(raw.until) !== end) ||
    end <= start || end > Date.parse(raw.observed_at)) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
  const byCursor = new Map<string | null, Page>();
  let total: number | null = null;
  for (const page of raw.pages) {
    const q = page.request;
    if (q.ad_delivery_date_min !== first.ad_delivery_date_min || q.ad_delivery_date_max !== first.ad_delivery_date_max ||
        q.search_page_ids[0] !== page_id || q.ad_reached_countries[0] !== region) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
    const key = q.after ?? null;
    if (byCursor.has(key) || (!key && page.response.paging?.previous)) throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
    byCursor.set(key, page);
    total ??= page.response.summary?.total_count ?? null;
  }
  const creatives = new Map<string, ReturnType<typeof creativeRefs>>();
  const verify = raw.page_export && raw.creative_export ? verifyAccount(raw.creative_export, region) : undefined;
  const approved = new Set<string>();
  function attach(ad: string, native: z.output<typeof creative>) {
    const item = creativeRefs(native, page_id);
    if (creatives.has(ad) && JSON.stringify(creatives.get(ad)) !== JSON.stringify(item)) throw new MonitorError(400, 'CREATIVE_CONFLICT');
    creatives.set(ad, item);
  }
  for (const row of raw.creative_export?.data ?? []) attach(row.id, row.creative);
  for (const page of raw.pages) for (const ad of page.response.data) if (ad.creative) attach(ad.id, ad.creative);
  const links = new Map<string, Binding | null>();
  // A creative export can contain older or off-market reuse outside the
  // launch windows. It still prevents uniquely attributing a post response.
  for (const [ad_id, item] of creatives) {
    const video_id = item.video_id ?? undefined;
    bindObject(links, item.effective_object_story_id, { ad_id, video_id, via: 'post' });
    bindObject(links, video_id, { ad_id, video_id, via: 'video' });
  }
  const pages = [];
  let next: string | null = null;
  do {
    const current: Page | undefined = byCursor.get(next);
    if (!current) throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
    const cursor = next;
    byCursor.delete(cursor);
    const { response } = current;
    next = graphAfter(response.paging);
    const data = response.data.map(ad => {
      const usable = !verify || verify(ad);
      if (usable) approved.add(ad.id);
      const item = usable ? creatives.get(ad.id) : undefined;
      if (item && ((item.video_id && ad.video_id && item.video_id !== ad.video_id) ||
        (ad.creative_id && item.id !== ad.creative_id))) throw new MonitorError(400, 'CREATIVE_CONFLICT');
      const video_id = item?.video_id ?? ad.video_id ?? undefined;
      bindObject(links, item?.effective_object_story_id, { ad_id: ad.id, video_id, via: 'post' });
      bindObject(links, video_id, { ad_id: ad.id, video_id, via: 'video' });
      return { ...ad, video_id, creative_id: item?.id ?? ad.creative_id };
    });
    pages.push({ cursor, next_cursor: next, total: response.summary?.total_count ?? total, data });
  } while (byCursor.size && next !== null);
  if (byCursor.size) throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
  if (verify) for (const [key, binding] of links) {
    if (binding && !approved.has(binding.ad_id)) links.set(key, null);
  }
  if (raw.page_export && raw.comment_exports.length) throw new MonitorError(400, 'CHOOSE_ONE_COMMENT_EXPORT');
  const comments = [];
  comments.push(...pageFeedback(raw.page_export, page_id, links, raw.observed_at, 96));
  let size = 0;
  for (const [i, { object_id, response }] of raw.comment_exports.entries()) {
    size += response.data.length;
    if (size > 96) throw new MonitorError(413, 'COMMENT_LIMIT');
    const link = links.get(object_id);
    for (const [j, c] of response.data.entries()) {
      if ((c.object && c.object.id !== object_id) || (c.ad_id && c.ad_id !== link?.ad_id) ||
          (c.video_id && c.video_id !== link?.video_id)) throw new MonitorError(400, 'COMMENT_OBJECT_CONFLICT');
      if (!c.message?.trim() || c.parent || c.is_hidden) continue;
      comments.push({ id: c.id, created_time: c.created_time, message: c.message,
        ad_id: link?.ad_id, video_id: link?.video_id, object_id, reply_origin: [link?.via ?? 'unmatched', i + 1, j + 1] });
    }
  }
  return {
    source: raw.source, observed_at: raw.observed_at, status: 'ALL', page_id, region, pages, comments,
    since: new Date(start).toISOString(), until: new Date(end).toISOString(),
    scope_id: raw.scope_id ?? 'graph.' + createHash('sha256').update(JSON.stringify([page_id, region])).digest('hex').slice(0, 24),
    window_days: raw.window_days ?? (end - start) / (2 * 86_400_000), pilot: raw.pilot, service: raw.service,
    capacity_plan: raw.capacity_plan,
  };
}
