import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { readBoundedText } from './safe-http.js';
import type { PlatformContentItem } from '../tools/cross-platform-topic-echo/schema.js';

const platforms = ['reddit', 'youtube', 'tiktok'] as const;
type Platform = typeof platforms[number];
export interface MarketSamples {
  readonly webSource?: 'TINYFISH_WEB';
  readonly socialSource?: 'monid_sft';
  /** Host-only allowlist for a replacement social adapter. Never read from API requests. */
  readonly socialPlatforms?: readonly string[];
  web(keywords: string[], country: string, language: string): Promise<string[][]>;
  social(query: string): Promise<PlatformContentItem[]>;
}

interface Lookup {
  provider: 'sft' | 'tinyfish';
  endpoint: string;
  input: { body: { query: string; limit: number } } | { queryParams: { query: string; location: string; language: string } };
}

export interface MarketGateway {
  createBudgetGuard(usd: number): unknown;
  createCircuitBreaker(): unknown;
  runMonidRest(spec: Lookup & { maxCost: number; tag: string; bucketKey: string }, options: Record<string, unknown>):
    Promise<{ ok: boolean; status: string; output: unknown; totalCostUsd: number; attempts: {
      unresolved: boolean; provider?: string; endpoint?: string; runId?: string; status?: string;
      costUsd?: number; budgetChargedUsd?: number;
    }[] }>;
}

const hit = z.object({
  id: z.string().trim().min(1).max(120),
  author: z.object({ handle: z.string().max(128).nullish() }).nullish(),
  channel: z.object({ id: z.string().max(128).nullish(), handle: z.string().max(128).nullish() }).nullish(),
  url: z.string().url().max(600).nullish(),
  title: z.string().max(2000).nullish(),
  text: z.string().max(60_000).nullish(),
  postedAt: z.string().max(40).nullish(),
  likes: z.number().finite().nullish(),
  comments: z.number().finite().nullish(),
});
const hits = z.array(hit).max(10);
const forum = z.object({ query: z.string(), posts: hits });
const videos = z.object({ query: z.string(), videos: hits });
const webPage = z.object({
  query: z.string(),
  results: z.array(z.object({ position: z.number().int().positive(), url: z.string().url().max(4096) })).min(1).max(20),
});
const origin = 'https://api.monid.ai';

// Per-response numbering only. Never store usernames, use display names, or
// infer that similar handles across unrelated platforms identify one person.
export function batchAuthorKeys(platform: Platform) {
  const indices = new Map<string, number>();
  return (handle?: string | null, channelId?: string | null) => {
    const identity = channelId?.trim() || handle?.trim().replace(/^@/, '').toLowerCase();
    if (!identity || /^\[(deleted|removed|unknown)\]$/i.test(identity)) return;
    const key = (channelId?.trim() ? 'channel:' : 'handle:') + identity;
    if (!indices.has(key)) indices.set(key, indices.size + 1);
    return platform + ':' + indices.get(key);
  };
}

function parsePosts(platform: Platform, query: string, data: unknown) {
  const sample = platform === 'reddit' ? forum.parse(data) : videos.parse(data);
  if (sample.query !== query) throw Error('Query mismatch');
  const rows = 'posts' in sample ? sample.posts : sample.videos;
  const author = batchAuthorKeys(platform);
  const result = rows.flatMap(item => {
    const heading = item.title?.trim();
    const title = heading || item.text?.trim() || '';
    if (title.length < 2) return [];
    return [{
      platform, id: item.id, title: title.slice(0, 300), url: item.url ?? undefined,
      author_key: platform === 'youtube' ? author(item.channel?.handle, item.channel?.id) : author(item.author?.handle),
      snippet: item.text?.slice(heading ? 0 : 300, heading ? 1000 : 1300),
      published_at: item.postedAt ?? undefined,
      engagement: Math.min(1e9, Math.max(0, (item.likes ?? 0) + (item.comments ?? 0))),
    }];
  });
  if (rows.length && !result.length) throw Error('No usable rows');
  return result;
}

// Do not follow a download link embedded by an upstream, forward credentials
// elsewhere, or let a Retry-After extend a synchronous customer request.
function limitedFetch(deadline: AbortSignal) {
  return async (url: string, init: RequestInit) => {
    const u = new URL(url);
    if (u.origin !== origin || !/^\/v1\/(?:run|runs\/[A-Za-z0-9_-]+)$/.test(u.pathname)) throw Error('Unexpected source');
    const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    const res = await fetch(u, { ...init, redirect: 'error', signal });
    if (!res.ok) { await res.body?.cancel(); throw Error('Search unavailable'); }
    const body = await readBoundedText(res, 512 * 1024);
    if (body.truncated) throw Error('Oversized search result');
    return new Response(body.text, { status: res.status });
  };
}

// Only the named zero-price endpoints may be called. No client-selected route,
// unbounded pagination, fallback, side effects, raw profiles or account cache.
export function marketSamples(gateway: MarketGateway, apiKey: string): MarketSamples {
  const circuitBreaker = gateway.createCircuitBreaker();
  let inFlight = 0;
  async function batch(requests: Lookup[]) {
    if (!apiKey || requests.length > 4 || inFlight + requests.length > 12) throw Error('Search capacity unavailable');
    const options = {
      apiKey, budgetGuard: gateway.createBudgetGuard(0), authorizedMaxCostUsd: 0,
      circuitBreaker, historyDir: false, baseUrl: origin, fetchImpl: limitedFetch(AbortSignal.timeout(12_000)),
      timeoutMs: 11_000, pollTimeoutMs: 10_000, pollIntervalMs: 500, maxPollIntervalMs: 1000,
    };
    const bucketKey = String(Math.floor(Date.now() / 60_000));
    inFlight += requests.length;
    try {
      const results = await Promise.allSettled(requests.map(async request => gateway.runMonidRest({
        ...request, tag: request.provider === 'sft' ? 'unitcostlab-topic' : 'unitcostlab-serp', bucketKey, maxCost: 0,
      }, options)));
      return results.map((result, index) => {
        if (result.status !== 'fulfilled') throw Error('Incomplete search batch');
        const request = requests[index]!;
        const run = result.value;
        const receipt = run.attempts[0];
        if (!run.ok || run.status !== 'COMPLETED' || run.totalCostUsd !== 0 || run.attempts.length !== 1 ||
            receipt?.unresolved !== false || !receipt.runId || receipt.status !== 'COMPLETED' ||
            receipt.provider !== request.provider || receipt.endpoint !== request.endpoint ||
            receipt.costUsd !== 0 || receipt.budgetChargedUsd !== 0) throw Error('Unverified source');
        return run.output;
      });
    } finally {
      inFlight -= requests.length;
    }
  }

  return {
    webSource: 'TINYFISH_WEB', socialSource: 'monid_sft',
    async web(keywords, country, language) {
      const payloads = await batch(keywords.map(query => ({
        provider: 'tinyfish', endpoint: '/free/search', input: { queryParams: { query, location: country, language } },
      })));
      return payloads.map((data, i) => {
        const page = webPage.parse(data);
        if (page.query !== keywords[i]) throw Error('Query mismatch');
        if (new Set(page.results.map(r => r.position)).size !== page.results.length) throw Error('Ambiguous ranks');
        const urls = page.results.sort((a, b) => a.position - b.position).slice(0, 10)
          .map(r => r.url).filter(url => /^https?:\/\//i.test(url) && url.length <= 600);
        if (!urls.length) throw Error('No usable results');
        return urls;
      });
    },
    async social(query) {
      const payloads = await batch(platforms.map(platform => ({
        provider: 'sft', endpoint: '/free/' + platform + '/search', input: { body: { query, limit: 10 } },
      })));
      return payloads.flatMap((data, i) => parsePosts(platforms[i]!, query, data));
    },
  };
}

// The host must explicitly mount a trusted Monid v3 gateway and a separate
// service key. Local CLI credentials and other projects' keys are never used.
export function configuredMarketSamples(env: NodeJS.ProcessEnv = process.env): Partial<MarketSamples> | undefined {
  const modulePath = env.INTEL_MONID_GATEWAY_PATH?.trim();
  const apiKey = env.INTEL_MONID_API_KEY?.trim();
  if (!modulePath || !isAbsolute(modulePath) || !apiKey) return;
  const allowed = new Set(env.INTEL_MONID_SOURCES?.split(',').map(value => value.trim().toLowerCase()));
  if (!allowed.has('tinyfish') && !allowed.has('sft')) return;
  let adapter: Promise<MarketSamples> | undefined;
  const get = () => adapter ??= import(pathToFileURL(modulePath).href).then(g => marketSamples(g, apiKey));
  return {
    ...(allowed.has('tinyfish') && { webSource: 'TINYFISH_WEB', web: async (...args) => (await get()).web(...args) }),
    ...(allowed.has('sft') && { socialSource: 'monid_sft', social: async (...args) => (await get()).social(...args) }),
  };
}
