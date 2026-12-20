// Standalone local tool. The HTTP app and scheduler never import this entry point.
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { boundedArray } from '../core/bounded-array.js';
import { safePublicFetch } from '../core/safe-http.js';
import { boardUrl } from '../tools/job-board-verify/boards.js';
import { configurationKey, limits, MonitorError, parse, productBySlug, snapshot } from './contracts.js';
import { projectLocalDisclosures } from './local-disclosures.js';
import { projectLocalEvidence } from './local-evidence.js';
import { planIntake } from './intake-plan.js';
import { fetchDisclosure, secAgent } from './disclosure-fetch.js';
import { fetchPublicOriginals } from './patents-fetch.js';
import { fetchAwardPostings } from './award-fetch.js';
import { fetchAdsArchive } from './ads-fetch.js';
import { monitors } from './registry.js';
import { greenhouseRequest, projectCapture, secRequest, type Prepared } from './source-projections.js';

const maxBytes = 2 * 1024 * 1024;
const official = z.discriminatedUnion('source', [greenhouseRequest, secRequest]);
type Network = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;
function decode(text: string): unknown {
  if (Buffer.byteLength(text) > maxBytes) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  try { return JSON.parse(text); } catch { throw new MonitorError(400, 'INVALID_SOURCE_JSON'); }
}

// A shared scope cannot hold an observation, a coverage claim, or a source
// response. Otherwise a single capture could become a fabricated time series.
const scopeKeys = new Set([
  'source', 'board', 'company_name', 'locations', 'event', 'cik', 'time_zone',
  'site_domain', 'low_backlink_max', 'model', 'query_id', 'market', 'rank_source',
  'topic', 'cutoff_on', 'required_features', 'products', 'reviewed_id',
  'page_id', 'route', 'region', 'status', 'scope_id', 'keyword', 'owned_domains', 'authorized_domains',
  'window_days', 'pilot', 'lookback_days', 'join_days', 'feature_terms', 'edit', 'decision_at',
  'qualification', 'wire_order', 'cutoff_source', 'billing_ids',
]);
const series = z.strictObject({
  scope: z.object({ source: z.string().max(64) }).passthrough(),
  captures: boundedArray(z.object({
    observed_at: z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t))),
  }).passthrough(), limits.max_samples, 1),
});

function projectOffline(raw: unknown): Prepared {
  return projectLocalDisclosures(raw) ?? projectLocalEvidence(raw) ?? projectCapture(raw);
}

// The two authorized logs may arrive in different order. Join before projecting
// away raw prompts. Never infer a missing day or pick "the best" of several ranks.
const clock = z.string().max(40).datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const query = z.string().trim().min(1).max(2048);
const country = z.string().regex(/^[a-z]{2}$/i);
const searchHistory = z.strictObject({
  scope: z.object({ source: z.literal('openai-responses') }).passthrough(),
  traces: boundedArray(z.strictObject({
    observed_at: clock,
    request: z.object({
      input: query, tools: boundedArray(z.object({
        type: z.string().max(128), user_location: z.object({ country: country.optional() }).passthrough().nullish(),
      }).passthrough(), 16, 1),
    }).passthrough(),
    response: z.object({ created_at: z.number().int().min(1).max(253402300799) }).passthrough(),
  }), limits.max_samples, 1),
  rankings: boundedArray(z.object({
    observed_at: clock, search_parameters: z.object({ q: query, gl: country }).passthrough(),
  }).passthrough(), limits.max_samples, 1),
});

function pairSearch(raw: unknown) {
  const { scope, traces, rankings } = parse(searchHistory, raw);
  const key = (q: string, gl: string, time: number) => JSON.stringify([q, gl.toLowerCase(), Math.floor(time / 86_400_000)]);
  const groups = new Map<string, number[]>();
  rankings.forEach(({ observed_at, search_parameters: { q, gl } }, index) => {
    const k = key(q, gl, Date.parse(observed_at));
    const bucket = groups.get(k) ?? [];
    bucket.push(index);
    groups.set(k, bucket);
  });
  const used = new Set<number>();
  const captures = traces.map((trace, trace_index) => {
    const created = trace.response.created_at * 1000;
    const received = Date.parse(trace.observed_at);
    if (received < created) throw new MonitorError(400, 'IMPOSSIBLE_RESPONSE_TIME', { trace_index });
    const searches = trace.request.tools.filter(t => t.type.startsWith('web_search'));
    const gl = searches[0]?.user_location?.country;
    if (!gl || searches.length !== 1) throw new MonitorError(400, 'UNCONFIRMED_SEARCH_SCOPE', { trace_index });
    const candidates = (groups.get(key(trace.request.input, gl, created)) ?? [])
      .filter(i => Math.abs(Date.parse(rankings[i]!.observed_at) - created) <= 3_600_000);
    const index = candidates[0];
    if (index === undefined) throw new MonitorError(400, 'UNPAIRED_SEARCH', { trace_index });
    if (candidates.length > 1) throw new MonitorError(400, 'AMBIGUOUS_SEARCH', { trace_index });
    if (used.has(index)) throw new MonitorError(400, 'REUSED_RANKING', { trace_index });
    used.add(index);
    const ranking = rankings[index]!;
    const observed_at = new Date(Math.max(received, Date.parse(ranking.observed_at))).toISOString();
    return { ...trace, observed_at, ranking };
  });
  if (used.size !== rankings.length) {
    throw new MonitorError(400, 'UNUSED_RANKING', { ranking_index: rankings.findIndex((_, i) => !used.has(i)) });
  }
  return { scope, captures };
}

function projectHistory(raw: unknown): Prepared {
  const { scope, captures } = parse(series, raw);
  if (Object.keys(scope).some(k => !scopeKeys.has(k))) throw new MonitorError(400, 'INVALID_CAPTURE_SCOPE');
  const now = Date.now();
  const slots = new Map<string, Record<string, unknown>>();
  let envelope: Prepared | undefined;
  let config: string | undefined;
  let bytes = 0;
  for (const [index, row] of captures.entries()) {
    try {
      if (Object.keys(row).some(k => Object.hasOwn(scope, k) ||
          (scopeKeys.has(k) && k !== 'query_id' && k !== 'reviewed_id'))) {
        throw new MonitorError(400, 'CAPTURE_SCOPE_OVERRIDE');
      }
      const time = Date.parse(row.observed_at);
      if (time > now) throw new MonitorError(400, 'FUTURE_CAPTURE');
      const item = projectOffline({ ...scope, ...row, observed_at: new Date(time).toISOString() });
      const key = configurationKey(item.input);
      if (!envelope) {
        envelope = item;
        config = key;
      } else if (item.product !== envelope.product || config !== key) {
        throw new MonitorError(400, 'MONITOR_SCOPE_MISMATCH');
      }
      for (const sample of item.input.samples) {
        const slot = JSON.stringify([time, sample.query_id, row.reviewed_id]);
        const prior = slots.get(slot);
        if (prior) {
          if (!isDeepStrictEqual(prior, sample)) throw new MonitorError(400, 'CONFLICTING_CAPTURE');
          continue;
        }
        bytes += Buffer.byteLength(JSON.stringify(sample));
        if (bytes > limits.max_input_bytes) throw new MonitorError(413, 'SNAPSHOT_TOO_LARGE');
        slots.set(slot, sample);
      }
    } catch (e) {
      if (e instanceof MonitorError) throw new MonitorError(e.status, e.message, { ...e.detail, capture_index: index });
      throw e;
    }
  }
  if (!envelope) throw new MonitorError(400, 'EMPTY_ARCHIVE');
  const input = { ...envelope.input, samples: [...slots.values()].sort((a, b) =>
    Date.parse(String(a.observed_at)) - Date.parse(String(b.observed_at))) };
  const validated = snapshot(productBySlug(monitors, envelope.product), input);
  const result: Prepared = { product: envelope.product, input: JSON.parse(validated.json) };
  if (Buffer.byteLength(JSON.stringify(result)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  return result;
}

export async function prepareMonitor(text: string, options: {
  fetchOfficial?: boolean; secUserAgent?: string; metaToken?: string; network?: Network;
} = {}) {
  const raw = decode(text);
  if (!options.fetchOfficial) {
    if (raw && typeof raw === 'object' && ('traces' in raw || 'rankings' in raw)) return projectHistory(pairSearch(raw));
    if (raw && typeof raw === 'object' && 'captures' in raw) return projectHistory(raw);
    return projectOffline(raw);
  }
  if (raw && typeof raw === 'object' && 'source' in raw) {
    switch (raw.source) {
      case 'edgar-news': return fetchDisclosure(raw, options.secUserAgent, options.network);
      case 'public-originals': return fetchPublicOriginals(raw, options.network);
      case 'award-postings': return fetchAwardPostings(raw, options.network);
      case 'meta-archive': return fetchAdsArchive(raw, options.network, options.metaToken);
    }
  }
  const request = parse(official, raw);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (request.source === 'sec') {
    headers['User-Agent'] = secAgent(options.secUserAgent);
  }
  const url = request.source === 'greenhouse' ? boardUrl('greenhouse', request.board)
    : 'https://data.sec.gov/submissions/CIK' + request.cik + '.json';
  const response = await safePublicFetch(url, {
    ...options.network, headers, timeoutMs: 12_000, maxBytes, maxRedirects: 0,
  });
  if (response.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  if (response.status !== 200) throw new MonitorError(503, 'SOURCE_HTTP_' + response.status);
  return projectCapture({ ...request, observed_at: new Date().toISOString(), response: decode(response.bodyText) });
}

async function main() {
  const args = process.argv.slice(2);
  const planning = args.length === 1 && args[0] === '--plan';
  if (!planning && !args.every(a => a === '--samples' || a === '--fetch')) throw new MonitorError(400, 'UNKNOWN_FLAG');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (planning) {
    console.log(JSON.stringify(planIntake(decode(text))));
    return;
  }
  const envelope = await prepareMonitor(text, {
    fetchOfficial: args.includes('--fetch'), secUserAgent: process.env.SEC_USER_AGENT,
    metaToken: process.env.MONITOR_META_ARCHIVE_TOKEN,
  });
  console.log(JSON.stringify(args.includes('--samples') ? { samples: envelope.input.samples } : envelope));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const detail = error instanceof MonitorError ? { error: error.message, ...error.detail } : { error: 'SOURCE_UNAVAILABLE' };
    console.error(JSON.stringify(detail));
    process.exitCode = 1;
  });
}
