// Local, authorized Graph exports. IDs come from nested API objects,
// never from a caption, advertiser name or guessed public-page URL.
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { MonitorError, parse } from './contracts.js';

const id = z.string().regex(/^[\w.:/-]{1,48}$/);
const time = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const message = z.string().max(4096).nullish();
const paging = z.object({ next: z.string().max(8192).nullish(), previous: z.string().max(8192).nullish() }).optional();
const summary = z.object({ total_count: z.number().int().nonnegative().safe() }).optional();
const valid = { error: z.never().nullish(), success: z.literal(true).optional(),
  partial: z.literal(false).optional(), truncated: z.literal(false).optional() };
export const graphCreative = z.object({
  id, video_id: id.nullish(), effective_object_story_id: id.nullish(), object_story_id: id.nullish(), body: message,
  object_story_spec: z.object({ page_id: id, video_data: z.object({ video_id: id, message }).nullish(),
    link_data: z.object({ message }).nullish() }).nullish(),
});
type Creative = z.output<typeof graphCreative>;
const adset = z.object({ targeting: z.object({ geo_locations: z.object({ countries: z.tuple([id]) }) }) });
export const accountCreatives = z.object({
  ...valid, paging, summary, data: boundedArray(z.object({
    id, account_id: id.optional(), creative: graphCreative, adset: adset.optional(),
  }), 192),
});
function bodiesOf(c: Creative) {
  return [c.body, c.object_story_spec?.video_data?.message, c.object_story_spec?.link_data?.message]
    .filter((v): v is string => !!v?.trim());
}

// Library and marketing identifiers are not interchangeable. Require an
// exact ID, the same page and market, the original body and a complete
// export before using a Page thread through a separate account export.
export function verifyAccount(batch: z.output<typeof accountCreatives>, region: string) {
  const rows = new Map(batch.data.map(row => [row.id, row]));
  const account = batch.data[0]?.account_id;
  const complete = account && batch.data.every(r => r.account_id === account) &&
    !batch.paging?.next && !batch.paging?.previous && batch.summary?.total_count === rows.size && rows.size === batch.data.length;
  const normalize = (s: string) => s.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  return (ad: { id: string; ad_creative_bodies?: string[] | null }) => {
    const row = rows.get(ad.id);
    if (!complete || !row || row.adset?.targeting.geo_locations.countries[0] !== region) return false;
    const c = row.creative;
    if (!c.object_story_spec && !c.effective_object_story_id && !c.object_story_id) return false;
    const bodies = bodiesOf(c);
    return bodies.length > 0 && ad.ad_creative_bodies?.length === 1 &&
      bodies.every(s => normalize(s) === normalize(ad.ad_creative_bodies![0]!));
  };
}

export function creativeRefs(c: Creative, page: string) {
  const spec = c.object_story_spec;
  const post = c.effective_object_story_id ?? c.object_story_id;
  const video = c.video_id ?? spec?.video_data?.video_id;
  if ((spec && spec.page_id !== page) || (post && !post.startsWith(page + '_'))) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
  if ((c.effective_object_story_id && c.object_story_id && c.object_story_id !== post) ||
      (spec?.video_data && spec.video_data.video_id !== video)) throw new MonitorError(400, 'CREATIVE_CONFLICT');
  return { id: c.id, effective_object_story_id: post, video_id: video };
}

const thread = z.object({
  ...valid, paging, summary,
  data: boundedArray(z.object({
    id: z.string().min(1).max(128), created_time: time, message, object: z.object({ id }).nullish(),
    is_hidden: z.boolean().optional(), parent: z.unknown(),
  }), 96),
});
const object = z.object({
  id, created_time: time, from: z.object({ id }).nullish(), comments: thread.nullish(),
  attachments: z.object({ paging, data: boundedArray(z.object({
    type: z.string().max(48), target: z.object({ id }).nullish(),
  }), 8) }).nullish(),
});
const collection = z.object({ ...valid, data: boundedArray(object, 96), paging });
export const pageExport = z.union([
  z.object({ ...valid, id, posts: collection.optional(), videos: collection.optional() }),
  z.object({ error: z.object({ code: z.number().int() }) }),
]);
export type Binding = { ad_id: string; video_id?: string; via: 'post' | 'video' };
export function bindObject(index: Map<string, Binding | null>, key: string | null | undefined, binding: Binding) {
  if (!key) return;
  const old = index.get(key);
  index.set(key, old === undefined || (old?.ad_id === binding.ad_id && old.via === binding.via) ? binding : null);
}

export function pageFeedback(raw: z.output<typeof pageExport> | undefined, page: string,
  links: Map<string, Binding | null>, observed: string, limit: number) {
  const comments = [];
  if (!raw || 'error' in raw) return [];
  if (raw.id !== page) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
  let row = 0;
  for (const kind of ['post', 'video'] as const) {
    const collection = kind === 'post' ? raw.posts : raw.videos;
    for (const node of collection?.data ?? []) {
      if (++row > 96) throw new MonitorError(413, 'PAGE_OBJECT_LIMIT');
      if ((node.from && node.from.id !== page) || (kind === 'post' && !node.id.startsWith(page + '_'))) {
        throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
      }
      const binding = links.get(node.id);
      const set = node.comments;
      if (!set) continue;
      if (comments.length + set.data.length > limit) throw new MonitorError(413, 'COMMENT_LIMIT');
      const targets = node.attachments?.data ?? [];
      const clip = targets.length === 1 && targets[0]!.type.startsWith('video') ? targets[0]!.target?.id : undefined;
      const matched = binding && binding.via === kind && !node.attachments?.paging?.next && targets.length <= 1 &&
        (!targets.length || !binding.video_id || binding.video_id === clip);
      const complete = !set.paging?.next && !set.paging?.previous && (!set.summary || set.summary.total_count === set.data.length);
      for (const [i, c] of set.data.entries()) {
        if (c.object && c.object.id !== node.id) throw new MonitorError(400, 'COMMENT_OBJECT_CONFLICT');
        const available = complete && matched && !c.parent && !c.is_hidden &&
          Date.parse(node.created_time) <= Date.parse(c.created_time) && Date.parse(c.created_time) <= Date.parse(observed);
        comments.push({ id: c.id, object_id: node.id, ad_id: binding?.ad_id, video_id: binding?.video_id,
          message: available ? c.message?.trim() || null : null, created_time: c.created_time,
          reply_origin: [kind, row, i + 1] as [typeof kind, number, number] });
      }
    }
  }
  return comments;
}

const marketing = z.strictObject({
  source: z.literal('meta-archive'), observed_at: time, page_id: id, region: z.string().regex(/^[A-Z]{2}$/),
  ad_export: z.object({ ...valid, paging, summary, data: boundedArray(z.object({
    id, account_id: id, effective_status: z.literal('ACTIVE'), creative: graphCreative,
    adset,
  }), 32, 1) }),
  page_export: pageExport.optional(),
});

// Marketing API status means enabled in the account. It supplies a point
// observation, not a delivery start time, impression count or launch history.
export function activeExport(value: unknown) {
  const { ad_export: batch, page_export, observed_at, page_id, region } = parse(marketing, value);
  const account = batch.data[0]!.account_id;
  const links = new Map<string, Binding | null>();
  const seen = new Set<string>();
  const ads = batch.data.map(row => {
    const c = row.creative, spec = c.object_story_spec;
    const refs = creativeRefs(c, page_id);
    if (row.account_id !== account || row.adset.targeting.geo_locations.countries[0] !== region ||
      (!spec && !refs.effective_object_story_id)) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
    if (seen.has(row.id)) throw new MonitorError(400, 'CONFLICTING_AD');
    seen.add(row.id);
    const video_id = refs.video_id ?? undefined;
    bindObject(links, refs.effective_object_story_id, { ad_id: row.id, video_id, via: 'post' });
    bindObject(links, video_id, { ad_id: row.id, video_id, via: 'video' });
    return { ad_id: row.id, video_id, creative_id: c.id, bodies: bodiesOf(c) };
  });
  const complete = !batch.paging?.next && !batch.paging?.previous && batch.summary?.total_count === ads.length;
  const comments = pageFeedback(page_export, page_id, links, observed_at, 48);
  return { ads, comments, account, page_id, region, observed_at, complete };
}
