import { batchAuthorKeys, type MarketSamples } from '../../core/market-samples.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import { safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { evaluateCrossPlatformTopics, platformName } from './engine.js';
import { PlatformContentItemSchema, TopicClassificationSchema } from './schema.js';
import type {
  CrossPlatformTopicEchoInput,
  CrossPlatformTopicEchoOutput,
  PlatformContentItem,
} from './schema.js';

export type RedditSearchFetcher = (url: string) => Promise<SafeFetchResult>;

export interface CrossPlatformTopicEchoServiceDeps {
  samples?: Pick<Partial<MarketSamples>, 'social' | 'socialSource' | 'socialPlatforms'>;
  fetcher?: RedditSearchFetcher;
  redditAccessToken?: string;
  cache?: BoundedTtlCache<PlatformContentItem[]>;
}

export interface CrossPlatformTopicEchoExecutionResult {
  output: CrossPlatformTopicEchoOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const limit = 12 * 1024;

function encodeResult(input: CrossPlatformTopicEchoInput, output: CrossPlatformTopicEchoOutput) {
  const bytes = size(output);
  if (bytes <= limit || input.response_detail === 'full') return bytes;
  output.meta = { ...output.meta, compacted: true, full_response_bytes: bytes,
    omitted_fields: ['sample_titles', 'matched_aliases'],
    full_response_hint: 'Use sample_indexes for original items. Set response_detail=full for expanded topics.' };
  for (const topic of output.topics) {
    topic.sample_titles = [];
    topic.matched_aliases = [];
  }
  const trimmed = size(output);
  if (trimmed <= limit) return trimmed;

  // The same 120 platform labels can otherwise appear twice on each of 20
  // topics. Keep the score, author evidence, sample rows and every count.
  const platforms = output.summary.distinct_platforms;
  const classifications = TopicClassificationSchema.options;
  const order = new Map(input.topics?.map((t, i) => [t.topic_id ?? 'topic-' + (i + 1), i]));
  if (output.topics.length) {
    output.compact_topics = {
      columns: ['topic_index', 'classification_index', 'platform_count', 'qualifying_platforms', 'repeated_platforms',
        'matched_items_count', 'weighted_echo_score', 'distinct_known_authors', 'unknown_author_items', 'shared_author_items_excluded'],
      classifications,
      rows: output.topics.map((t, i) => [
        order.get(t.topic_id) ?? i, classifications.indexOf(t.classification), t.platform_count,
        t.qualifying_platforms, t.repeated_platforms, t.matched_items_count, t.weighted_echo_score,
        t.distinct_known_authors ?? null, t.unknown_author_items ?? null, t.shared_author_items_excluded ?? null,
      ]),
      platform_counts: output.topics.map(t => platforms.map(p =>
        Object.hasOwn(t.per_platform_counts, p) ? t.per_platform_counts[p]! : 0)),
      sample_indexes: output.topics.map(t => t.sample_indexes),
      ...(!input.topics && { discovered_labels: output.topics.map(t => t.label) }),
    };
    output.topics = [];
  }
  const packed = size(output);
  if (packed <= limit) return packed;
  const { decision } = output;
  decision.supporting_platform_indexes = decision.supporting_platforms.map(name => platforms.indexOf(name));
  decision.supporting_platforms = [];
  const byName = new Map(input.items?.map((item, i) => [platformName(item.platform), i]));
  output.summary.distinct_platforms = platforms.map(name => {
    const i = byName.get(name);
    if (i === undefined || size(name) <= 20) return name;
    output.meta.input_references = true;
    return '#/items/' + i + '/platform';
  });
  return size(output);
}

function parseRedditSearchJson(raw: string): PlatformContentItem[] {
  const parsed = JSON.parse(raw) as {
    data?: {
      children?: Array<{
        data?: {
          id?: string;
          author?: string;
          title?: string;
          selftext?: string;
          permalink?: string;
          score?: number;
          num_comments?: number;
          created_utc?: number;
        };
      }>;
    };
  };
  if (!Array.isArray(parsed.data?.children) || parsed.data.children.length > 25) throw Error('Invalid Reddit listing');
  const author = batchAuthorKeys('reddit');
  return parsed.data.children
    .map((c) => c?.data)
    .filter((d): d is NonNullable<typeof d> => Boolean(d && typeof d.title === 'string' && d.title.trim().length > 1))
    .slice(0, 25)
    .map((d) => ({
      platform: 'reddit',
      id: typeof d.id === 'string' ? d.id : undefined,
      author_key: typeof d.author === 'string' ? author(d.author) : undefined,
      title: d.title!.trim().slice(0, 300),
      snippet: typeof d.selftext === 'string' && d.selftext.trim() ? d.selftext.trim().slice(0, 500) : undefined,
      url: typeof d.permalink === 'string' ? `https://www.reddit.com${d.permalink}` : undefined,
      engagement: Math.max(0, (Number.isFinite(d.score) ? d.score! : 0) + (Number.isFinite(d.num_comments) ? d.num_comments! : 0)),
      published_at:
        typeof d.created_utc === 'number' ? new Date(d.created_utc * 1000).toISOString() : undefined,
    }));
}

export class CrossPlatformTopicEchoService {
  private readonly fetcher?: RedditSearchFetcher;
  private readonly redditSource: 'host_reddit' | 'reddit_oauth';
  private readonly cache?: BoundedTtlCache<PlatformContentItem[]>;

  private readonly samples?: CrossPlatformTopicEchoServiceDeps['samples'];

  constructor(deps: CrossPlatformTopicEchoServiceDeps = {}) {
    this.samples = deps.samples;
    this.redditSource = deps.fetcher ? 'host_reddit' : 'reddit_oauth';
    const token = deps.redditAccessToken?.trim();
    this.fetcher = deps.fetcher ?? (token ? url => safePublicFetch(url, {
      timeoutMs: 4000,
      maxBytes: 256 * 1024,
      maxRedirects: 0,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
    }) : undefined);
    // Do not retain OAuth results across requests. An injected source may
    // use a bounded host-managed cache subject to its own retention terms.
    this.cache = deps.fetcher ? deps.cache : undefined;
  }

  async analyze(input: CrossPlatformTopicEchoInput): Promise<CrossPlatformTopicEchoExecutionResult> {
    const start = Date.now();
    const combined: PlatformContentItem[] = [...(input.items ?? [])];
    let liveRedditUsed = false;
    let cacheHit = false;

    let liveCounts: Record<string, number> | undefined;
    if (input.live_social_query) {
      if (!this.samples?.social) throw new DomainNotFoundError('SOCIAL_SEARCH_UNAVAILABLE',
        'Live social search is not configured. Provide items instead.', 503);
      try {
        const names = this.samples.socialSource === 'monid_sft' ? undefined : this.samples.socialPlatforms;
        if (names && (!names.length || names.length > 3 || names.some(p => !p.trim() || p.length > 40))) {
          throw Error('Invalid host source list');
        }
        const allowed = (names ?? ['reddit', 'youtube', 'tiktok']).map(name => platformName(name.trim()));
        if (new Set(allowed).size !== allowed.length || allowed.some(p => p === '__proto__')) throw Error('Ambiguous source');
        const live = await this.samples.social(input.live_social_query);
        if (!live.length || live.length > 30) throw Error('Invalid social sample');
        liveCounts = Object.fromEntries(allowed.map(name => [name, 0]));
        for (const raw of live) {
          const item = PlatformContentItemSchema.parse(raw);
          const name = platformName(item.platform);
          if (!Object.hasOwn(liveCounts, name) || liveCounts[name]! >= 10) throw Error('Unexpected source or size');
          liveCounts[name] = liveCounts[name]! + 1;
          combined.push(item);
        }
        liveRedditUsed = allowed.includes('reddit');
      } catch {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Cannot verify the requested social sample.', 503);
      }
    } else if (input.live_reddit_query) {
      if (!this.fetcher) throw new DomainNotFoundError('REDDIT_SEARCH_UNAVAILABLE',
        'Authorized Reddit search is not configured. Provide items instead.', 503);
      const q = input.live_reddit_query;
      const cacheKey = `reddit:${q}`;
      let posts = this.cache?.get(cacheKey);
      cacheHit = Boolean(posts);
      if (!posts) {
        const url = 'https://oauth.reddit.com/search?' + new URLSearchParams({
          q, limit: '25', sort: 'relevance', t: 'month', raw_json: '1',
        });
        try {
          const res = await this.fetcher(url);
          if (!res.ok || res.truncated) throw Error('Incomplete search response');
          posts = parseRedditSearchJson(res.bodyText);
          if (!posts.length) throw Error('Empty sample');
          this.cache?.set(cacheKey, posts);
        } catch (err) {
          if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
          throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'Cannot verify the requested Reddit sample.', 503);
        }
      }
      combined.push(...posts);
      liveCounts = { reddit: posts.length };
      liveRedditUsed = true;
    }

    const output = evaluateCrossPlatformTopics({
      input,
      allItems: combined,
      liveRedditUsed,
      cacheHit,
      latencyMs: 0,
    });
    if (liveCounts) {
      output.meta.live_counts = liveCounts;
      output.meta.live_source = input.live_social_query ? this.samples?.socialSource ?? 'host_social' : this.redditSource;
    }
    output.meta.latency_ms = Math.max(0, Date.now() - start);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: encodeResult(input, output),
    };
  }
}
