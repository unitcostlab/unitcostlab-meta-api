// Only the local projector receives post text, account fields and URLs.
// Replies to a story are not stories, and a link is never an original.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { MonitorError } from './contracts.js';
import { trigger } from './churn-ledger.js';

const seconds = z.number().int().min(1).max(253_402_300_799).transform(s => new Date(s * 1000).toISOString());
const link = z.string().max(2048).nullish();
const text = z.string().max(16_384).nullish();
const title = z.string().max(1024).nullish();
const fullname = z.string().regex(/^t3_[a-z0-9]{1,16}$/);
const post = z.object({
  id: z.string().regex(/^[a-z0-9]{1,16}$/), name: fullname.optional(), permalink: link,
  title, selftext: text, created_utc: seconds, is_self: z.boolean().optional(),
  url: link, url_overridden_by_dest: link, crosspost_parent: fullname.nullish(),
  removed_by_category: z.string().max(128).nullish(), promoted: z.boolean().nullish(),
});
export const reddit = z.object({
  kind: z.literal('Listing'), error: z.never().nullish(),
  data: z.object({ children: boundedArray(z.object({ kind: z.literal('t3'), data: post }), 32) }),
});
const story = z.object({
  id: z.number().int().safe().positive(), time: seconds, type: z.literal('story'),
  title, text, url: link, deleted: z.boolean().optional(), dead: z.boolean().optional(),
});
export const hackerNews = z.union([boundedArray(story, 32), story.transform(row => [row])]);

const key = z.string().regex(/^native\.(?:reddit|hn)\.[a-f0-9]{24}$/);
const movement = z.strictObject({
  from: z.union([z.literal(0), z.literal(1)]), status: z.enum(['complaint', 'considering', 'switched']),
  reason: trigger.nullable(), incentivized: z.boolean(),
});
const item = z.strictObject({
  case_id: key, created_at: z.string().max(40).datetime(), body_id: z.string().regex(/^[a-f0-9]{24}$/),
  move: movement.optional(), origin_id: key.optional(), via: z.enum(['crosspost_parent', 'url']).optional(),
}).refine(r => !!r.via === !!r.origin_id && !(r.origin_id && r.move));
export const discussion = z.strictObject({
  pair: z.tuple([z.string().max(48), z.string().max(48)]), posts: boundedArray(item, 32),
}).describe('Anonymous original posts and explicit repost references projected locally from Reddit listings and Hacker News story exports.');
type Item = z.output<typeof item>;
export type Move = z.output<typeof movement>;
type Batch = z.output<typeof discussion>;
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24);
const identity = (source: 'reddit' | 'hn', id: string | number) => 'native.' + source + '.' + digest([source, String(id)]);

// Accept only a post permalink, not a comment, a look-alike host, a redirect
// or a mention in prose. Query tracking parameters are never forwarded.
function destination(raw: string, relative = false) {
  if (/\s|\\|#|\/\.\.?\//u.test(raw)) return;
  let u: URL;
  try { u = new URL(raw, relative ? 'https://www.reddit.com/' : undefined); } catch { return; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return;
  const host = u.hostname;
  if (/^(?:www\.|old\.|m\.)?reddit\.com$/.test(host)) {
    const id = /^\/(?:r\/[\w-]{1,48}\/)?comments\/([a-z0-9]{1,16})(?:\/[\w%-]{1,256})?\/?$/.exec(u.pathname)?.[1];
    if (id && !u.searchParams.has('comment')) return identity('reddit', id);
  }
  if (host === 'redd.it' && /^\/[a-z0-9]{1,16}\/?$/.test(u.pathname)) return identity('reddit', u.pathname.split('/')[1]!);
  if (host === 'news.ycombinator.com' && u.pathname === '/item') {
    const ids = u.searchParams.getAll('id');
    if (ids.length === 1 && /^[1-9]\d{0,15}$/.test(ids[0]!)) return identity('hn', ids[0]!);
  }
}

type Raw = { reddit?: z.output<typeof reddit>; hacker_news?: z.output<typeof hackerNews>; products: [string, string] };
export function projectDiscussion(raw: Raw, read: (s: string, pair: [string, string]) => Move | undefined,
  needsReview: (s: string, pair: [string, string]) => boolean): Batch | undefined {
  if (!raw.reddit && !raw.hacker_news) return;
  const posts: Item[] = [];
  const pair = raw.products;
  const originals = raw.reddit?.data.children ?? [], stories = raw.hacker_news ?? [];
  if (originals.length + stories.length > 32) throw new MonitorError(413, 'POST_LIMIT');
  function statement(body?: string | null, subject?: string | null) {
    if (!body?.trim()) return;
    const move = read(body, pair);
    if (!move || !subject) return move;
    if (/\b(?:sponsored|rewarded|incentivized|paid review|gift card)\b|有偿|礼品卡/iu.test(subject)) return;
    if (!needsReview(subject, pair) &&
        !/\b(?:switch|migration|migrate|correction|retraction|not|never|didn't|haven't|return|back|fake)\b|[?？]|没|不|更正|撤回/iu.test(subject)) return move;
    const heading = read(subject, pair);
    if (heading?.status === move.status && heading.from === move.from && (!heading.reason || heading.reason === move.reason)) return move;
  }
  for (const { data: r } of originals) {
    const case_id = identity('reddit', r.id);
    if ((r.name && r.name !== 't3_' + r.id) || (r.permalink && destination(r.permalink, true) !== case_id)) {
      throw new MonitorError(400, 'POST_ID_MISMATCH');
    }
    const row: Item = { case_id, created_at: r.created_utc, body_id: digest([case_id, r.title, r.selftext]) };
    posts.push(row);
    if (!r.permalink || r.removed_by_category || r.promoted || /^\[(?:deleted|removed)\]$/i.test(r.selftext?.trim() ?? '')) continue;
    const parent = r.crosspost_parent && identity('reddit', r.crosspost_parent.slice(3));
    const urls = [r.url, r.url_overridden_by_dest].filter((v): v is string => !!v);
    const links = urls.map(u => destination(u));
    if (links.includes(undefined)) continue;
    const targets = new Set(links.filter(k => k !== case_id));
    if (parent) targets.add(parent);
    if (targets.size > 1) throw new MonitorError(400, 'CONFLICTING_REPOST_ORIGIN');
    const target = [...targets][0];
    if (target) {
      row.origin_id = target;
      row.via = parent ? 'crosspost_parent' : 'url';
    } else if (r.is_self === true && !r.crosspost_parent) row.move = statement(r.selftext, r.title);
  }
  for (const r of stories) {
    const case_id = identity('hn', r.id);
    const row: Item = { case_id, created_at: r.time, body_id: digest([case_id, r.title, r.text]) };
    posts.push(row);
    if (r.deleted || r.dead) continue;
    if (r.url) {
      const parent = destination(r.url);
      if (parent) { row.origin_id = parent; row.via = 'url'; }
    } else if (r.text && !/[<>]/u.test(r.text)) row.move = statement(r.text, r.title);
  }
  return { pair, posts };
}

export function resolveDiscussion(batches: (Batch | undefined)[], pair: [string, string]) {
  if (!batches.some(Boolean)) return;
  const posts = new Map<string, Item>();
  const conflicts = new Set<string>();
  for (const batch of batches) for (const row of batch?.posts ?? []) {
    const old = posts.get(row.case_id);
    if (old && JSON.stringify(old) !== JSON.stringify(row)) conflicts.add(row.case_id);
    posts.set(row.case_id, row);
  }
  let linked_reposts = 0, unresolved_reposts = 0, unclassified_posts = 0;
  let first_link: { copy: string; original: string; via: Item['via'] } | null = null;
  const reports = [];
  for (const row of posts.values()) {
    if (conflicts.has(row.case_id)) continue;
    let root: Item | undefined = row;
    // At most 16 explicit hops. A newer parent, a loop, a missing source
    // or an edit of any intermediate identity cannot prove the move.
    for (let i = 0; i < 16 && root?.origin_id; i++) {
      const parent: Item | undefined = posts.get(root.origin_id);
      if (!parent || conflicts.has(parent.case_id) || Date.parse(parent.created_at) > Date.parse(root.created_at)) { root = undefined; break; }
      root = parent;
    }
    if (!root?.move || root.origin_id) {
      if (row.origin_id) unresolved_reposts++;
      else unclassified_posts++;
      continue;
    }
    const { from, status, reason, incentivized } = root.move;
    if (row.origin_id) {
      linked_reposts++;
      first_link ??= { copy: row.case_id, original: root.case_id, via: row.via };
    }
    reports.push({ case_id: row.case_id, origin_id: row.origin_id ? root.case_id : undefined,
      source: row.case_id.startsWith('native.hn.') ? 'hacker_news' as const : 'reddit' as const,
      created_at: root.created_at, status, from: pair[from], to: status === 'complaint' ? undefined : pair[1 - from],
      triggers: reason ? [reason] : [], incentivized });
  }
  return { reports, check: { unique_posts: posts.size, linked_reposts, unresolved_reposts, unclassified_posts,
    conflicting_posts: conflicts.size, first_link } };
}
