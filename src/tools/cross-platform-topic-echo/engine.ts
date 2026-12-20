import { canonicalizeComparisonUrl, round2 } from '../../core/text-extract.js';
import { isValidIsoDate } from '../../core/temporal-rules.js';
import type {
  CrossPlatformTopicEchoInput, CrossPlatformTopicEchoOutput,
  PlatformContentItem, TopicDefinition, TopicEchoRow,
} from './schema.js';

export const CROSS_PLATFORM_TOPIC_ECHO_RULES_VERSION = '2026-12-cross-platform-topic-echo-v1.2';

const PLATFORM_NAMES = new Map([
  ['twitter', 'x'], ['twitter.com', 'x'], ['x.com', 'x'], ['x/twitter', 'x'], ['twitter/x', 'x'],
  ['mobile.twitter.com', 'x'], ['yt', 'youtube'], ['油管', 'youtube'],
  ['youtube.com', 'youtube'], ['youtu.be', 'youtube'], ['youtube shorts', 'youtube'], ['m.youtube.com', 'youtube'],
  ['reddit.com', 'reddit'], ['old.reddit.com', 'reddit'], ['redd.it', 'reddit'], ['tiktok.com', 'tiktok'],
  ['instagram.com', 'instagram'], ['facebook.com', 'facebook'], ['instagram reels', 'instagram'],
  ['b站', 'bilibili'], ['哔哩哔哩', 'bilibili'], ['bilibili.com', 'bilibili'], ['m.bilibili.com', 'bilibili'],
  ['小红书', 'xiaohongshu'], ['rednote', 'xiaohongshu'], ['xiaohongshu.com', 'xiaohongshu'],
  ['redbook', 'xiaohongshu'], ['little red book', 'xiaohongshu'], ['xhs', 'xiaohongshu'], ['xhslink.com', 'xiaohongshu'],
  ['ig', 'instagram'], ['fb', 'facebook'], ['bsky.app', 'bluesky'],
  ['hacker news', 'hackernews'], ['hn', 'hackernews'], ['news.ycombinator.com', 'hackernews'],
  ['stack overflow', 'stackoverflow'], ['stackoverflow.com', 'stackoverflow'],
  ['微博', 'weibo'], ['weibo.com', 'weibo'], ['知乎', 'zhihu'], ['zhihu.com', 'zhihu'],
  ['微信', 'wechat'], ['微信公众号', 'wechat'], ['mp.weixin.qq.com', 'wechat'],
  ['抖音', 'douyin'], ['douyin.com', 'douyin'], ['快手', 'kuaishou'], ['kuaishou.com', 'kuaishou'],
]);
const STOP_WORDS = new Set([
  'about', 'after', 'best', 'build', 'from', 'guide', 'have', 'here', 'into', 'just', 'like', 'make', 'more', 'most',
  'over', 'really', 'review', 'setup', 'that', 'their', 'there', 'these', 'they', 'this', 'tips', 'using', 'very',
  'what', 'when', 'where', 'which', 'while', 'with', 'your', 'shorts', 'tiktok', 'youtube', 'reddit',
  'also', 'been', 'being', 'could', 'does', 'each', 'either', 'much', 'only', 'other', 'same', 'should',
  'some', 'such', 'than', 'them', 'then', 'were', 'will', 'would', 'youre',
  'actually', 'definitely', 'honestly', 'basically', 'literally', 'probably', 'anyone', 'anybody', 'everyone',
  '这个', '一个', '可以', '就是', '怎么', '如何', '什么', '分享',
]);
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const normalize = (s: string) => s.normalize('NFKC').toLowerCase()
  .replace(/https?:\/\/[^\s]+/gu, ' ')
  .replace(/\bc\+\+(?![a-z])/g, 'cplusplus').replace(/\bc#(?![a-z])/g, 'csharp')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// Spaces around unsegmented scripts let Chinese phrases match within a sentence,
// while ASCII tokens such as "AI" cannot match "retail".
function phrase(s: string) {
  return ' ' + s.replace(/(?<=\p{Script=Han}) +(?=\p{Script=Han})/gu, ' | ')
    .replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu,
    ' $& ').replace(/ +/g, ' ').trim() + ' ';
}

function utcDay(raw?: string) {
  if (!raw) return null;
  if (isValidIsoDate(raw)) return raw;
  if (!isValidIsoDate(raw.slice(0, 10)) || !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.test(raw)) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}

export function platformName(raw: string) {
  const name = raw.normalize('NFKC').toLowerCase().replace(/^(?:https?:\/\/)?(?:www\.)?/, '').replace(/\/+$/, '');
  return PLATFORM_NAMES.get(name) ?? (name || raw);
}

// Only a recognized content page can use a platform ID instead of the full
// link. A channel, listing, search or short redirect is not a post identifier.
function postKey(raw: string) {
  const page = canonicalizeComparisonUrl(raw);
  if (!page) return;
  const url = new URL(page.canonicalUrl);
  const { host, path } = page;
  const exact = 'url:' + page.canonicalUrl;
  if (url.port) return exact;
  if (host === 'youtube.com' && path === '/watch' && url.searchParams.get('v')) {
    return 'youtube:' + url.searchParams.get('v');
  }
  if (host === 'x.com') {
    const id = path.match(/^\/(?:i\/web|[^/]+)\/status\/(\d+)(?:\/(?:video|photo)\/\d+)?$/)?.[1];
    if (id) return 'x:' + id;
  }
  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    const id = path.match(/^\/(?:@[^/]+\/(?:video|photo)|embed\/v2)\/(\d+)$/)?.[1];
    if (id) return 'tiktok:' + id;
  }
  if (host === 'bilibili.com' || host === 'm.bilibili.com') {
    const id = path.match(/^\/video\/(BV[\w]+|av\d+)$/)?.[1];
    if (id) return 'bilibili:' + id + ':' + (url.searchParams.get('p') || '1');
  }
  if (host === 'xiaohongshu.com') {
    const id = path.match(/^\/(?:explore|discovery\/item)\/([a-f0-9]{24})$/i)?.[1];
    if (id) return 'xiaohongshu:' + id.toLowerCase();
  }
  if (host === 'reddit.com' || host === 'old.reddit.com' || host === 'redd.it') {
    const id = host === 'redd.it' ? path.match(/^\/([a-z0-9]+)$/i)?.[1]
      : path.match(/^\/(?:r\/[^/]+\/)?comments\/([a-z0-9]+)(?:\/[^/]+)?$/i)?.[1];
    if (id && !url.searchParams.has('comment')) return 'reddit:' + id.toLowerCase();
  }
  return exact;
}

function prepare(items: PlatformContentItem[], input: CrossPlatformTopicEchoInput) {
  let outside = 0, undated = 0;
  const rows = items.flatMap((source, index) => {
    const live = index >= (input.items?.length ?? 0);
    const item = source.author_key
      ? { ...source, author_key: (live ? 'live:' : 'input:') + source.author_key } : source;
    const day = input.window || input.min_distinct_days_per_platform ? utcDay(item.published_at) : null;
    if (input.window || input.min_distinct_days_per_platform) {
      if (!day) { undated++; return []; }
      if (input.window && (day < input.window.from || day > input.window.to)) { outside++; return []; }
    }
    const platform = platformName(item.platform);
    // Do not promote handles or email addresses in provider text to discovered topics.
    const clean = (raw: string) => normalize(live && raw.includes('@')
      ? raw.replace(/(?:^|\s)[^\s@]*@[\p{L}\p{M}\p{N}._-]+/gu, ' ') : raw);
    const title = clean(item.title);
    const snippet = clean(item.snippet ?? '');
    const text = title + ' \n ' + snippet;
    return [{ item, platform, title, text, hay: phrase(title) + '\n' + phrase(snippet), index,
      day: input.min_distinct_days_per_platform ? day : null }];
  });

  // A copy can bridge two identifiers (same id -> alternate URL -> another
  // platform). Resolve the whole component before counting any platform.
  const parent = rows.map((_, i) => i);
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  }
  const keys = new Map<string, number>();
  rows.forEach(({ item, platform, title }, i) => {
    for (const key of [item.id && JSON.stringify([platform, item.id]), item.url && postKey(item.url),
      title && 'title:' + title, item.origin_id && 'origin:' + item.origin_id]) {
      if (!key) continue;
      const existing = keys.get(key);
      if (existing === undefined) keys.set(key, i);
      else parent[root(i)] = root(existing);
    }
  });

  const groups = new Map<number, typeof rows>();
  rows.forEach((row, i) => {
    const k = root(i);
    const list = groups.get(k);
    if (list) list.push(row);
    else groups.set(k, [row]);
  });
  let syndicated = 0, filtered = 0, unknown = 0;
  const anchors = (input.anchor_terms ?? []).map(term => phrase(normalize(term)));
  const eligible: typeof rows = [];
  for (const group of groups.values()) {
    const known = new Set(group.map(row => row.item.author_key).filter(Boolean));
    if (known.size > 1 || group.some(r => r.platform !== group[0]!.platform)) {
      // Origin cannot be assigned to a platform with certainty. Do not give a
      // vote to whichever copy happened to occur first in the request.
      syndicated++;
      continue;
    }
    const candidates = group.filter(r => !anchors.length || anchors.some(a => a.trim() && r.hay.includes(a)));
    if (!candidates.length) { filtered++; continue; }
    candidates.sort((a, b) => (a.day ?? '').localeCompare(b.day ?? '') ||
      b.text.length - a.text.length || a.text.localeCompare(b.text) || b.item.engagement - a.item.engagement);
    const chosen = candidates[0]!;
    // A longer copy without an author key must not erase a confirmed identity.
    if (known.size === 1 && !chosen.item.author_key) {
      chosen.item = { ...chosen.item, author_key: [...known][0] };
    }
    if (input.require_known_authors && !chosen.item.author_key) { unknown++; continue; }
    eligible.push(chosen);
  }
  return { eligible, filtered, outside, undated, syndicated, unknown, deduped: groups.size, duplicates: rows.length - groups.size };
}

type Row = ReturnType<typeof prepare>['eligible'][number];

// Apply the same rule before the automatic top-ten cut and during final scoring.
// A cross-poster cannot vote for either platform. Keep one observation per
// known author on a single platform, independent of the order of the posts.
function independent(matches: Row[]) {
  const authors = new Map<string, Row | null>();
  for (const row of matches) {
    const key = row.item.author_key;
    if (!key) continue;
    const best = authors.get(key);
    if (best === null || (best && best.platform !== row.platform)) authors.set(key, null);
    else if (!best || (row.day && best.day && row.day < best.day) ||
        (row.day === best.day && (row.item.engagement > best.item.engagement ||
          (row.item.engagement === best.item.engagement && row.text < best.text)))) authors.set(key, row);
  }
  const rows = matches.filter(row => !row.item.author_key || authors.get(row.item.author_key) === row);
  return { rows, authors: authors.size, excluded: matches.length - rows.length };
}

// Use the same eligibility rule before the automatic top-ten cut and on the
// final rows. A viral repost on a later date cannot give an author two votes.
function support(rows: Row[], input: CrossPlatformTopicEchoInput) {
  const hits = new Map<string, number>();
  const dates = new Map<string, Set<string>>();
  for (const { platform, day } of rows) {
    hits.set(platform, (hits.get(platform) ?? 0) + 1);
    if (day) {
      if (!dates.has(platform)) dates.set(platform, new Set());
      dates.get(platform)!.add(day);
    }
  }
  const minDays = input.min_distinct_days_per_platform ?? 0;
  const minRows = Math.max(2, input.min_items_per_platform);
  const qualifying: string[] = [];
  let repeated = 0;
  for (const [platform, count] of hits) {
    if ((dates.get(platform)?.size ?? 0) < minDays || count < input.min_items_per_platform) continue;
    qualifying.push(platform);
    if (count >= minRows) repeated++;
  }
  return { hits, qualifying, repeated, dates };
}

function discover(items: Row[], input: CrossPlatformTopicEchoInput): Map<string, Row[]> {
  const segmenter = items.some(r => CJK.test(r.text)) ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  const tokens = (text: string) => segmenter && CJK.test(text)
    ? Array.from(segmenter.segment(text), s => s.segment)
    : text.split(' ');
  // Search and anchor words determined which posts entered the sample. Seeing
  // them again is not independent support. Explicit topic aliases bypass this.
  const stop = new Set(STOP_WORDS);
  const hanSeeds = new Set<string>();
  for (const seed of [...(input.anchor_terms ?? []), input.live_social_query, input.live_reddit_query]) {
    if (!seed) continue;
    const normalized = normalize(seed);
    if (/^\p{Script=Han}{2,}$/u.test(normalized)) hanSeeds.add(normalized);
    const words = tokens(normalized).filter(t => t.trim());
    for (const word of [...words, words.join('')]) {
      stop.add(word);
      if (!/^[a-z]{4,}$/.test(word)) continue;
      if (word.endsWith('s')) {
        if (!word.endsWith('ss')) stop.add(word.slice(0, -1));
      } else {
        stop.add(word + 's');
      }
      if (word.endsWith('ing') && word.length >= 7) stop.add(word.slice(0, -3));
    }
  }
  const masks = [...hanSeeds].sort((a, b) => b.length - a.length);
  const terms = new Map<string, Row[]>();
  for (const item of items) {
    const seen = new Set<string>();
    let text = item.text;
    for (const seed of masks) text = text.replaceAll(seed, ' ');
    let prev = '';
    let single = '';
    for (const tok of tokens(text).slice(0, 160)) {
      // ICU sometimes splits an entire word such as 掉漆 into two characters.
      // Preserve actual adjacency. Punctuation and field boundaries are spaces.
      if (/^\p{Script=Han}$/u.test(tok)) {
        if (single && !stop.has(single + tok)) seen.add(single + tok);
        single = tok;
        prev = '';
        continue;
      }
      single = '';
      if (!tok.trim()) {
        if (tok.includes('\n') || CJK.test(prev)) prev = '';
        continue;
      }
      if (tok.length > 48 || tok.length < (CJK.test(tok) ? 2 : 4) || stop.has(tok) || /^\p{N}+$/u.test(tok)) {
        prev = '';
        continue;
      }
      seen.add(tok);
      if (prev && prev.length + tok.length < 60) seen.add(prev + (CJK.test(prev) && CJK.test(tok) ? '' : ' ') + tok);
      prev = tok;
    }
    for (const term of seen) {
      const matches = terms.get(term);
      if (matches) matches.push(item);
      else terms.set(term, [item]);
    }
  }

  const ranked = [...terms].filter(([, matches]) => matches.length >= 2).map(([word, matches]) => {
    const { rows } = independent(matches);
    const { hits, qualifying, repeated } = support(rows, input);
    return [word, { rows, platforms: hits.size, qualifying: qualifying.length, shortlist: repeated >= input.min_platforms_for_echo }] as const;
  }).sort(([x, a], [y, b]) => Number(b.shortlist) - Number(a.shortlist) ||
      b.qualifying - a.qualifying || b.platforms - a.platforms || b.rows.length - a.rows.length ||
      y.length - x.length || x.localeCompare(y));
  // Prefer a repeated two-word issue to its generic component only if it
  // accounts for at least half the independent rows and covers every platform.
  const byWord = new Map(ranked);
  const covered = new Set<string>();
  for (const [word, stat] of ranked) {
    if (!stat.shortlist) continue;
    const parts = tokens(word).filter(t => t.trim());
    if (parts.length !== 2) continue;
    const specific = new Set(stat.rows);
    for (const part of parts) {
      const broad = byWord.get(part);
      if (!broad || stat.qualifying < broad.qualifying || stat.rows.length * 2 < broad.rows.length) continue;
      const shared = broad.rows.filter(row => specific.has(row));
      if (shared.length * 2 >= broad.rows.length && new Set(shared.map(row => row.platform)).size === broad.platforms) {
        covered.add(part);
      }
    }
  }
  const selected: typeof ranked = [];
  for (const [word, stat] of ranked) {
    if (covered.has(word)) continue;
    if (selected.some(([other, s]) => other.includes(word) && stat.rows.length === s.rows.length &&
        s.rows.every((index, i) => stat.rows[i] === index))) continue;
    selected.push([word, stat]);
    if (selected.length === 10) break;
  }
  return new Map(selected.map(([word]) => [word, terms.get(word)!]));
}

export function evaluateCrossPlatformTopics(params: {
  input: CrossPlatformTopicEchoInput;
  allItems: PlatformContentItem[];
  liveRedditUsed: boolean;
  cacheHit: boolean;
  latencyMs: number;
}): CrossPlatformTopicEchoOutput {
  const { input, allItems, liveRedditUsed, cacheHit, latencyMs } = params;
  const data = prepare(allItems, input);
  const discovered = input.topics ? undefined : discover(data.eligible, input);
  const definitions: TopicDefinition[] = input.topics ?? Array.from(discovered!.keys(), word =>
    ({ topic_id: 'auto-' + word, label: word, aliases: [word] }));
  const min = input.min_items_per_platform;
  const required = input.min_platforms_for_echo;
  const evidence = new Map<string, Row[]>();
  const rows: TopicEchoRow[] = definitions.map((def, idx) => {
    const id = def.topic_id ?? 'topic-' + (idx + 1);
    const aliases = def.aliases.map(raw => ({ raw, term: phrase(normalize(raw)) })).filter(a => a.term.trim());
    const matches = new Set<string>(discovered ? [def.label] : []);
    const examples = new Map<string, Row>();
    let unknownAuthors = 0;
    let engagement = 0;
    // Score the same observations that produced the candidate, without a
    // second, looser substring search across Chinese punctuation.
    const matching = discovered?.get(def.label) ?? data.eligible.filter(row => {
      let hit = false;
      for (const { raw, term } of aliases) if (row.hay.includes(term)) { matches.add(raw); hit = true; }
      return hit;
    });
    const accepted = independent(matching);
    const { hits, qualifying: supported, repeated } = support(accepted.rows, input);
    for (const row of accepted.rows) {
      if (!row.item.author_key) unknownAuthors++;
      engagement += Math.log10(1 + row.item.engagement);
      // Never republish upstream post text. Samples reference caller-supplied items only.
      if (row.index < (input.items?.length ?? 0)) {
        if (!examples.has(row.platform)) examples.set(row.platform, row);
      }
    }
    const platforms = [...hits.keys()].sort();
    const qualifying = supported.length;
    const matched = accepted.rows.length;
    const classification = qualifying >= required ? 'CROSS_PLATFORM_CONFIRMED' :
      platforms.length > 1 || (!platforms.length && accepted.excluded > 0) ? 'BELOW_THRESHOLD' :
        platforms.length ? 'SINGLE_PLATFORM_ECHO' : 'NO_SIGNAL';
    const sample = [...examples.values()].slice(0, 3);
    evidence.set(id, accepted.rows);
    return {
      topic_id: id, label: def.label, classification,
      platform_count: platforms.length, platforms, qualifying_platforms: qualifying, repeated_platforms: repeated,
      matched_items_count: matched, per_platform_counts: Object.fromEntries(hits),
      // Engagement breaks ties only. One viral post cannot outrank wider support.
      weighted_echo_score: round2(qualifying * 35 + repeated * 10 + Math.min(8, matched) + Math.min(1, engagement / 100)),
      matched_aliases: [...matches], sample_indexes: sample.map(r => r.index),
      sample_titles: sample.map(r => r.item.title.slice(0, 80)),
      distinct_known_authors: accepted.authors, unknown_author_items: unknownAuthors,
      shared_author_items_excluded: accepted.excluded,
    };
  });
  rows.sort((a, b) => Number(b.repeated_platforms >= required) - Number(a.repeated_platforms >= required) ||
    b.qualifying_platforms - a.qualifying_platforms || b.platform_count - a.platform_count ||
    b.weighted_echo_score - a.weighted_echo_score ||
    (b.shared_author_items_excluded ?? 0) - (a.shared_author_items_excluded ?? 0) || a.topic_id.localeCompare(b.topic_id));

  const confirmed = rows.filter(r => r.classification === 'CROSS_PLATFORM_CONFIRMED').length;
  const single = rows.filter(r => r.classification === 'SINGLE_PLATFORM_ECHO').length;
  const top = rows[0];
  const hasMentions = Boolean(top?.matched_items_count || top?.shared_author_items_excluded);
  const lead = top ? evidence.get(top.topic_id)! : [];
  const indexes = lead.filter(row => row.index < (input.items?.length ?? 0)).map(row => row.index);
  const distinct = [...new Set(data.eligible.map(r => r.platform))].sort();
  const { hits, qualifying, dates } = support(lead, input);
  const minDays = input.min_distinct_days_per_platform ?? 0;
  const minRows = Math.max(2, min);
  const gaps = [...hits].map(([p, count]) => Math.max(0, minRows - count, minDays - (dates.get(p)?.size ?? 0)));
  while (gaps.length < required) gaps.push(Math.max(minRows, minDays));
  const noSample = !data.eligible.length && Boolean(data.unknown || data.outside || data.undated || data.filtered);
  const verdict = confirmed ? 'CROSS_PLATFORM_SIGNALS_FOUND' : noSample || rows.some(r => r.classification === 'BELOW_THRESHOLD')
    ? 'INSUFFICIENT_PLATFORM_SUPPORT' : single ? 'SINGLE_PLATFORM_ONLY' : 'NO_RECURRING_SIGNAL';
  return {
    meta: { rules_version: CROSS_PLATFORM_TOPIC_ECHO_RULES_VERSION, latency_ms: latencyMs,
      live_reddit_used: liveRedditUsed, cache_hit: cacheHit },
    verdict,
    decision: {
      action: confirmed ? top!.repeated_platforms >= required ? 'SHORTLIST_FOR_RESEARCH' : 'VERIFY_REPETITION'
        : hasMentions || noSample ? 'EXPAND_SAMPLE' : data.syndicated ? 'REVIEW_SYNDICATION' : 'NO_MATCH',
      topic_id: hasMentions ? top!.topic_id : null,
      ...(indexes.length && { evidence_item_indexes: indexes }),
      supporting_platforms: qualifying.sort(),
      repeated_platforms: top?.repeated_platforms ?? 0, required_platforms: required, required_items_per_platform: min,
      ...(hasMentions && { sample_check: {
        require_known_authors: Boolean(input.require_known_authors), required_distinct_days: minDays,
        ...(minDays > 0 && { distinct_days: distinct.map(p => dates.get(p)?.size ?? 0) }),
        repeated_platforms_with_known_authors: support(lead.filter(r => r.item.author_key), input).repeated,
        minimum_additional_items: gaps.sort((a, b) => a - b).slice(0, required).reduce((a, b) => a + b, 0),
      } }),
    },
    summary: {
      raw_items_count: allItems.length, deduped_items_count: data.deduped, duplicates_removed: data.duplicates,
      anchor_filtered_out: data.filtered, syndicated_groups_excluded: data.syndicated,
      outside_window: data.outside, undated_excluded: data.undated,
      ...(input.require_known_authors && { unknown_author_excluded: data.unknown }),
      distinct_platforms: distinct,
      confirmed_cross_platform_topics: confirmed, single_platform_topics: single,
    },
    topics: rows,
  };
}
