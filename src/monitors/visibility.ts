import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { canonicalizeComparisonUrl, round4 } from '../core/text-extract.js';
import { limits } from './contracts.js';
import { defineMonitor } from './types.js';

const domain = z.string().trim().max(253).regex(/^[a-z\d.-]+$/i)
  .refine(value => !!normalizePublicDomain(value), 'Supply a bare public domain.');
const id = z.string().regex(/^[a-z\d][a-z\d._-]{0,63}$/i);
const count = z.number().int().nonnegative().safe();
// Only public page paths, never full answers, signed URLs or tracking strings.
const page = z.string().max(300).regex(/^https?:\/\/[a-z\d.-]+(?:\/[a-z\d._~/-]*)?$/i)
  .refine(value => !!normalizePublicDomain(value), 'Use a de-identified public page URL.');
const pages = boundedArray(page, 20).nullable();
const instant = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const identity = {
  observed_at: instant,
  query_id: id.describe('Stable anonymous ID for the exact question. Never send the prompt or answer.'),
  model: id.describe('Pin model version and search mode. For a hosted search with no model ID, use its surface ID.'),
  market: id.describe('Keep country, language, device and search settings fixed per ID.'),
};
const sample = z.strictObject({
  ...identity,
  available_at: instant.optional().describe('Collector receipt time. Later evidence cannot be used for an earlier decision.'),
  ranked_at: instant.optional().describe('Observation time of the paired rank list.'),
  coverage_complete: z.boolean().optional(),
  capture_id: id.optional().describe('Stable de-identified response ID. A replay is never a second observation.'),
  source_id: id.optional().describe('Pin the collector and route. Samples from different routes never pool.'),
  organic_urls: pages.describe('Organic results in rank order. Use null for missing and [] for a measured empty list.'),
  visible_citations: pages.describe('Only links displayed as citations. Use null for a missing answer or unconfirmed search.'),
  background_links: pages.describe('Retrieved links, independent of displayed citations. Use null if unknown.'),
  unavailable: z.enum(['NO_OVERVIEW', 'SEARCH_NOT_CONFIRMED', 'INCOMPLETE']).optional()
    .describe('Reason for a missing answer. Both citation and background lists must then be null.'),
  backlinks: z.strictObject({
    domain, as_of: z.string().date(), count: count.nullable(), source: id.optional(),
  }).nullish().describe('Same-day live domain backlinks including subdomains. Reuse one authorized total per UTC day.'),
}).refine(s => !s.unavailable || (s.visible_citations === null && s.background_links === null),
  'An unavailable answer cannot supply citation or retrieval evidence.');
type Sample = z.output<typeof sample>;

// The queue persists input before transformation. Whitelist only the de-identified fields
// needed from each provider. Full upstream responses must stay outside the API.
const capture = z.strictObject({
  ...identity,
  coverage_complete: z.boolean().describe('Use false for missing ranks, answers or retrieval lists, including AI Overview.'),
  organic_results: boundedArray(z.strictObject({ position: z.number().int().min(1).max(20), link: page }), 20)
    .nullable().describe('First-page Google organic positions only. Keep the original positions.'),
  answer: z.discriminatedUnion('source', [
    z.strictObject({
      source: z.literal('litescrape'),
      ai_overview: z.strictObject({ references: boundedArray(z.strictObject({ link: page }), 20).nullable() }).nullable(),
    }).describe('Google Search with fast_mode=false. Use the same response for ranks and Overview. No retrieval list is exposed.'),
    z.strictObject({
      source: z.literal('anyapi'), route: z.enum(['bright data', 'dataforseo']),
      webSearchTriggered: z.boolean().nullable(),
      citations: boundedArray(z.strictObject({ url: page }), 20).nullable(),
      searchResults: boundedArray(z.strictObject({ url: page, cited: z.boolean() }), 20).nullable(),
    }).describe('ChatGPT Search. Pin the actual route, retain citation and retrieval lists separately.'),
  ]),
  ahrefs: z.strictObject({
    target: domain, date: z.string().date(), mode: z.literal('subdomains'), protocol: z.literal('both'),
    metrics: z.strictObject({ live: count }).nullable(),
  }).optional().describe('Backlinks Stats. Use live backlinks for this target and date, never all-time or referring domains.'),
});
type Capture = z.output<typeof capture>;

function cleanUrls(urls: string[]) {
  const clean: string[] = [];
  for (const raw of urls) {
    const url = typeof raw === 'string' && raw.length <= 2048 && canonicalizeComparisonUrl(raw)?.canonicalUrl;
    // Reject rather than truncate a signed URL, collapse a content selector, or shift a rank.
    if (!url || !page.safeParse(url).success) return null;
    clean.push(url);
  }
  return clean;
}

// This helper can also be used locally before submitting a normalized snapshot.
export function projectVisibilitySample(capture: Capture): Sample {
  const { query_id, observed_at, model, market, organic_results, answer, ahrefs } = capture;
  const ordered = organic_results && organic_results.length <= 20
    ? [...organic_results].sort((a, b) => a.position - b.position) : null;
  const organic_urls = ordered?.every((item, i) => item.position === i + 1)
    ? cleanUrls(ordered.map(item => item.link)) : null;
  const source_id = answer.source === 'litescrape' ? 'litescrape.google-overview'
    : answer.route === 'bright data' ? 'anyapi.bright-data' : 'anyapi.dataforseo';
  const row: Sample = { query_id, observed_at, model, market, source_id, organic_urls,
    ...(!capture.coverage_complete && { coverage_complete: false }),
    visible_citations: null, background_links: null };
  if (ahrefs?.mode === 'subdomains' && ahrefs.protocol === 'both') {
    row.backlinks = { domain: ahrefs.target, as_of: ahrefs.date, count: ahrefs.metrics?.live ?? null, source: 'ahrefs' };
  }
  if (answer.source === 'litescrape') {
    const refs = answer.ai_overview?.references;
    if (answer.ai_overview === null) row.unavailable = 'NO_OVERVIEW';
    if (Array.isArray(refs) && refs.length <= 20) row.visible_citations = cleanUrls(refs.map(r => r.link));
  } else if (answer.webSearchTriggered !== true) {
    row.unavailable = 'SEARCH_NOT_CONFIRMED';
  } else {
    const { citations, searchResults } = answer;
    if (Array.isArray(citations) && citations.length <= 20) {
      row.visible_citations = cleanUrls(citations.map(c => c.url));
    }
    if (row.visible_citations && Array.isArray(searchResults) && searchResults.length <= 20) {
      const resolved = cleanUrls(searchResults.map(r => r.url));
      const cited = new Set(row.visible_citations);
      if (resolved && searchResults.every((r, i) => r.cited === cited.has(resolved[i]!))
        && row.visible_citations.every(url => resolved.includes(url))) {
        row.background_links = resolved.filter(url => !cited.has(url));
      } else if (searchResults.some((r, i) => r.cited || (resolved && cited.has(resolved[i]!)))) {
        // Conflicting citation inventories cannot prove a page was missed.
        row.visible_citations = null;
      }
    }
  }
  if (!row.visible_citations) row.unavailable ??= 'INCOMPLETE';
  return row;
}

const projected = capture.transform((data, ctx) => {
  const row = projectVisibilitySample(data);
  if (data.coverage_complete && (!row.organic_urls || !row.visible_citations || !row.background_links)) {
    ctx.addIssue({ code: 'custom', path: ['coverage_complete'], message: 'Missing or conflicting evidence. Use false.' });
  }
  return row;
});

// Whitelist a Responses API search trace, without prompts, answer text, titles or arbitrary metadata.
// The API's action.sources is a consulted-source list, not proof of the model's reasoning.
const trace = z.strictObject({
  observed_at: instant, query_id: id, market: id, coverage_complete: z.boolean(),
  ranking: z.strictObject({
    query_id: id, market: id, observed_at: instant, source: z.enum(['litescrape', 'serpapi']),
    organic_results: capture.shape.organic_results,
  }),
  response: z.strictObject({
    id, model: id, created_at: z.number().int().min(1).max(253402300799),
    status: z.enum(['completed', 'failed', 'incomplete']),
    output: boundedArray(z.discriminatedUnion('type', [
      z.strictObject({
        type: z.literal('web_search_call'), status: z.enum(['completed', 'failed', 'incomplete']),
        action: z.strictObject({
          type: z.literal('search'),
          sources: boundedArray(z.strictObject({ type: z.literal('url').optional(), url: page }), 20).nullish(),
        }),
      }),
      z.strictObject({
        type: z.literal('message'), status: z.literal('completed'),
        content: boundedArray(z.strictObject({
          type: z.literal('output_text'),
          annotations: boundedArray(z.strictObject({ type: z.literal('url_citation'), url: page }), 20),
        }), 4, 1),
      }),
    ]), 8),
  }),
}).describe('Paired SERP and Responses API field projections. Include web_search_call.action.sources. Strip all text.')
  .transform(({ observed_at, ranking, response, query_id, market, coverage_complete }, ctx): Sample => {
    const at = response.created_at * 1000;
    const ranked = Date.parse(ranking.observed_at);
    const time = new Date(at).toISOString();
    if (query_id !== ranking.query_id || market !== ranking.market || Math.max(at, ranked) > Date.parse(observed_at)
      || Math.abs(at - ranked) > 3_600_000 || time.slice(0, 10) !== new Date(ranked).toISOString().slice(0, 10)) {
      ctx.addIssue({ code: 'custom', path: ['ranking'], message: 'Pair one question and market within one hour on the same UTC day.' });
      return z.NEVER;
    }
    const row: Sample = {
      query_id, market, observed_at: time, model: response.model, capture_id: response.id,
      ranked_at: new Date(ranked).toISOString(),
      available_at: new Date(Math.max(at, ranked, Date.parse(observed_at))).toISOString(),
      ...(!coverage_complete && { coverage_complete: false }),
      source_id: 'openai.' + ranking.source, organic_urls: null, visible_citations: null, background_links: null,
    };
    const ranks = ranking.organic_results?.toSorted((a, b) => a.position - b.position);
    if (ranks?.every((r, i) => r.position === i + 1)) row.organic_urls = cleanUrls(ranks.map(r => r.link));
    const calls = response.output.filter(r => r.type === 'web_search_call');
    const messages = response.output.filter(r => r.type === 'message');
    if (response.status === 'completed' && calls.length && calls.every(c => c.status === 'completed') && messages.length === 1) {
      const cited = new Set(cleanUrls(messages[0]!.content.flatMap(c => c.annotations.map(a => a.url))));
      const consulted = new Set(cleanUrls(calls.flatMap(c => (c.action.sources ?? []).map(s => s.url))));
      if (cited.size <= 20) row.visible_citations = [...cited].sort();
      if (calls.every(c => !!c.action.sources) && consulted.size <= 20 && row.visible_citations) {
        if (row.visible_citations.every(u => consulted.has(u))) row.background_links = [...consulted].filter(u => !cited.has(u)).sort();
        else row.visible_citations = null;
      }
    }
    if (!row.visible_citations) row.unavailable = 'INCOMPLETE';
    if (coverage_complete && (!row.organic_urls || !row.background_links || !row.visible_citations)) {
      ctx.addIssue({ code: 'custom', path: ['coverage_complete'], message: 'Incomplete or inconsistent trace.' });
    }
    return row;
  });

const minor = z.number().int().min(0).max(1_000_000_000);
const currency = z.string().regex(/^[A-Z]{3}$/);
// A single-page implementation quote is for retaining the observed revision,
// not for a general redesign or for an unverified increase in sales.
export const pageCommitment = z.strictObject({
  currency, budget_minor: minor, rollback_minutes: z.number().int().min(1).max(1440),
  quote: z.strictObject({
    quote_id: id, page, revision: id, currency, nonrefundable_minor: minor.min(1), issued_at: instant, expires_at: instant,
  }),
  publication_log: z.strictObject({
    page, from: instant, through: instant, complete: z.boolean(), starting_revision: id,
    deployments: boundedArray(z.strictObject({ revision: id, deployed_at: instant }), 32),
  }).optional(),
  rollback: z.strictObject({ page, revision: id, verified_at: instant, expires_at: instant }).optional(),
}).describe('Nonrefundable fee to keep one tested revision. Attach the scoped CMS history and previous-version restore record.');

const edit = z.strictObject({
  page, query_id: id, model: id, market: id, source_id: id,
  control_query_id: id.optional().describe('A different question that cited the same page before the edit.'),
  changed_at: instant.optional().describe('CMS deployment time. Omit before running the single-page test.'),
  decision_at: instant.optional().describe('Decision cutoff. Defaults to the last matched capture, not wall time.'),
  commitment: pageCommitment.optional(),
  http: z.strictObject({
    observed_at: instant, url: page, status: z.number().int().min(100).max(599), final_url: page,
    canonical: page.nullable(), x_robots_tag: z.enum(['noindex', 'none', 'index', 'all']).nullable(),
    meta_noindex: z.boolean().optional(),
    revision: id.optional().describe('Actual deployed revision read from the inspected page response.'),
  }).optional().describe('Direct page response after redirects. Use null for an absent canonical or robots header.'),
}).refine(e => e.control_query_id !== e.query_id, 'The control must be independent.');
const schema = z.strictObject({
  site_domain: domain.describe('Tracked domain including its subdomains.'),
  low_backlink_max: count.optional().describe('Inclusive threshold for highlighting citations, set by the caller.'),
  edit: edit.optional().describe('Check one proposed edit or a deployed canary before expanding it.'),
  samples: boundedArray(z.union([sample, projected, trace]), limits.max_samples, 1),
}).superRefine(({ samples }, ctx) => {
  const captures = new Map<string, string>();
  samples.forEach((s, i) => {
    if (!s.capture_id) return;
    const key = JSON.stringify([s.query_id, s.market, s.model, s.source_id, Date.parse(s.observed_at),
      s.ranked_at, s.organic_urls, s.visible_citations, s.background_links, s.backlinks, s.coverage_complete]);
    if (captures.has(s.capture_id) && captures.get(s.capture_id) !== key) {
      ctx.addIssue({ code: 'custom', path: ['samples', i, 'capture_id'], message: 'Conflicting replay.' });
    }
    captures.set(s.capture_id, key);
  });
});

function availableAt(s: Sample) {
  return Math.max(Date.parse(s.observed_at), Date.parse(s.ranked_at ?? s.observed_at),
    Date.parse(s.available_at ?? s.observed_at));
}

function observe(sample: Sample, site: string) {
  const { query_id, model, market, backlinks, source_id, unavailable } = sample;
  const time = new Date(sample.observed_at).toISOString();
  const day = time.slice(0, 10);
  const alternatives = new Set<string>();
  function matches(urls: string[] | null, collectOthers = false) {
    if (urls === null) return null;
    const ranks = new Map<string, number>();
    urls.forEach((url, i) => {
      const item = canonicalizeComparisonUrl(url);
      if (!item) return;
      if (item.host === site || item.host.endsWith('.' + site)) {
        if (!ranks.has(item.canonicalUrl)) ranks.set(item.canonicalUrl, i + 1);
      } else if (collectOthers) alternatives.add(item.canonicalUrl);
    });
    return ranks;
  }
  const status = backlinks?.count == null ? 'MISSING'
    : normalizePublicDomain(backlinks.domain) !== site ? 'OTHER_DOMAIN'
    : backlinks.as_of !== day ? 'OTHER_DAY' : 'MATCHED';
  return {
    query_id, model, market, source_id, time, day, unavailable, alternatives, capture_id: sample.capture_id,
    available: availableAt(sample), ranked_at: sample.ranked_at ?? time,
    complete: sample.coverage_complete !== false,
    organic: matches(sample.organic_urls), visible: matches(sample.visible_citations, true),
    background: matches(sample.background_links),
    status, backlink_count: status === 'MATCHED' ? backlinks!.count : null, link_source: backlinks?.source,
  };
}
type Row = ReturnType<typeof observe>;

function group(rows: Row[], key: (row: Row) => string) {
  const buckets = new Map<string, Row[]>();
  for (const row of rows) {
    const k = key(row);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(row);
  }
  return [...buckets.values()];
}

function coverage(rows: Row[], field: 'visible' | 'background' | 'organic') {
  const observed = rows.filter(r => r[field] !== null).length;
  const hits = rows.filter(r => r[field]?.size).length;
  return { observed, hits: observed ? hits : null, rate: observed ? round4(hits / observed) : null };
}

const daysIn = (rows: Row[]) => new Set(rows.map(r => r.day)).size;
const scope = ({ model, market, source_id }: Row) => ({ model, market, ...(source_id ? { source_id } : {}) });

// A domain hit can be a different page. Compare exact URLs within answers containing
// at least one citation. Repeated samples within a day are only one day of support.
function reviewPage(url: string, rows: Row[], misses: Row[]) {
  const last = rows.at(-1)!;
  const current = rows.filter(r => r.time === last.time);
  const cited = rows.filter(r => r.visible?.has(url));
  const comparable = misses.filter(r => r.visible!.size || r.alternatives.size);
  const lastCitation = cited.at(-1)?.day;
  const since = comparable.filter(r => !lastCitation || r.day > lastCitation);
  const gapDays = daysIn(since);
  const base = { query_id: last.query_id, ...scope(last), page: url };
  if (current.some(r => !r.visible || !r.organic)) return { hold: 'INCOMPLETE_LATEST' };
  if (current.some(r => r.visible!.has(url))) return { hold: 'CITED_AGAIN' };
  if (current.some(r => (r.organic!.get(url) ?? Infinity) > 10)) return { hold: 'NO_LONGER_TOP_TEN' };
  if (current.some(r => !r.visible!.size && !r.alternatives.size)) return { hold: 'NO_COMPARISON_CITATIONS' };
  if (gapDays < 2) return { hold: cited.length ? 'VARIABLE_CITATIONS' : 'REPEAT_ACROSS_DAYS' };

  const alternatives = new Map<string, Set<string>>();
  const siblings = new Set<string>();
  for (const row of since) {
    for (const link of row.visible!.keys()) siblings.add(link);
    for (const link of [...row.visible!.keys(), ...row.alternatives]) {
      const days = alternatives.get(link) ?? new Set<string>();
      alternatives.set(link, days.add(row.day));
    }
  }
  const [comparison_page, dates] = [...alternatives].sort(([a, x], [b, y]) =>
    y.size - x.size || Number(siblings.has(b)) - Number(siblings.has(a)) || a.localeCompare(b))[0]!;
  const retrieved = daysIn(since.filter(r => r.background?.has(url)));
  const checked = daysIn(since.filter(r => r.background !== null));
  const reason = siblings.has(comparison_page) && dates.size >= 2 ? 'SAME_SITE_ALTERNATIVE'
    : retrieved >= 2 && current.every(r => r.complete && r.background?.has(url)) ? 'RETRIEVED_NOT_CITED'
    : since.every(r => r.background !== null) && !retrieved ? 'NOT_RETRIEVED' : 'COMPARE_CITATIONS';
  return { focus: {
    ...base, reason, gap_days: gapDays, last_rank: Math.max(...current.map(r => r.organic!.get(url)!)),
    last_cited: lastCitation ?? null, retrieved_on_gap_days: retrieved, retrieval_measured_days: checked,
    comparison_page, comparison_days: dates.size, comparison_domain: normalizePublicDomain(comparison_page),
  } };
}

function summarizeQuery(rows: Row[]) {
  const { query_id } = rows[0]!;
  const visible = coverage(rows, 'visible');
  const measured = rows.filter(r => r.visible !== null);
  const days = daysIn(measured);
  // Compare every pair of answers from different UTC days, excluding unobserved answers.
  let pairs = 0, agreements = 0;
  for (const a of measured) {
    for (const b of measured) {
      if (a.day >= b.day) continue;
      pairs++;
      if (Boolean(a.visible!.size) === Boolean(b.visible!.size)) agreements++;
    }
  }

  const ranks: number[] = [];
  const gaps = new Map<string, Row[]>();
  const paired = { organic_only: 0, citation_only: 0, both: 0, neither: 0 };
  for (const row of rows) {
    if (row.organic && row.visible) {
      const state = row.organic.size ? (row.visible.size ? 'both' : 'organic_only')
        : (row.visible.size ? 'citation_only' : 'neither');
      paired[state]++;
    }
    if (!row.organic?.size) continue;
    ranks.push(Math.min(...row.organic.values()));
    if (!row.visible) continue;
    for (const [url, rank] of row.organic) {
      if (rank > 10 || row.visible.has(url)) continue;
      const gap = gaps.get(url) ?? [];
      gap.push(row);
      gaps.set(url, gap);
    }
  }
  const gapPages = [...gaps].map(([url, gap]) => ({
    url, best_rank: Math.min(...gap.map(r => r.organic!.get(url)!)), missed_samples: gap.length, gap_days: daysIn(gap),
    cited_samples: measured.filter(r => r.visible!.has(url)).length,
  })).sort((a, b) => b.gap_days - a.gap_days || a.best_rank - b.best_rank || a.url.localeCompare(b.url));
  const reviews = gapPages.map(({ url }) => reviewPage(url, rows, gaps.get(url)!));
  const reasons = [...new Set(rows.flatMap(r => r.unavailable ?? []))].sort();
  const surface = ['litescrape.google-overview', 'anyapi.bright-data', 'anyapi.dataforseo'].includes(rows[0]!.source_id ?? '');
  const summary = {
    query_id, ...scope(rows[0]!), samples: rows.length,
    comparison_basis: surface ? 'SEARCH_SURFACE' : 'CALLER_MODEL_ID',
    ...(reasons.length ? { unavailable: reasons } : {}),
    visible, background: coverage(rows, 'background'),
    organic: { ...coverage(rows, 'organic'), best_rank: ranks.length ? Math.min(...ranks) : null },
    paired: Object.values(paired).some(Boolean) ? paired : null,
    cross_day: {
      measured_days: days, pairs, agreement: pairs ? round4(agreements / pairs) : null,
      status: !pairs ? 'INSUFFICIENT_DAYS' : agreements < pairs ? 'MIXED'
        : visible.hits ? 'CONSISTENTLY_CITED' : 'CONSISTENTLY_UNCITED',
    },
    gap_page_count: gapPages.length, gap_pages: gapPages.slice(0, 10),
  };
  return { summary, reviews };
}

// Preserve the raw daily measurements below. For a recommendation require one
// consistent metric per day and repetitions of the same page under the threshold.
function lowLinkEvidence(rows: Row[], limit: number) {
  const conflicts = new Set(group(rows, r => r.day)
    .filter(day => new Set(day.map(r => r.backlink_count)).size > 1).map(day => day[0]!.day));
  const low = rows.filter(r => !conflicts.has(r.day) && r.backlink_count! <= limit && r.visible);
  const repeated = group(low, r => r.query_id).filter(q => daysIn(q) >= 2);
  const support = new Map<string, string[]>();
  for (const question of repeated) {
    for (const page of new Set(question.flatMap(r => [...r.visible!.keys()]))) {
      if (daysIn(question.filter(r => r.visible!.has(page))) < 2) continue;
      const queries = support.get(page) ?? [];
      queries.push(question[0]!.query_id);
      support.set(page, queries);
    }
  }
  const best = [...support].sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))[0];
  const stats = { low_retested_queries: repeated.length, conflicting_days: conflicts.size };
  if (!best) return { stats };
  const [page, ids] = best;
  const citedDays = new Set(low.filter(r => ids.includes(r.query_id) && r.visible!.has(page)).map(r => r.day));
  const control = repeated.find(q => !q.some(r => r.visible!.has(page)) && daysIn(q.filter(r =>
    citedDays.has(r.day) && (r.organic?.get(page) ?? Infinity) <= 10 && (r.visible!.size || r.alternatives.size))) >= 2);
  return { stats, control: control?.[0]?.query_id, example: {
    page, ...scope(rows[0]!), ...(rows[0]!.link_source ? { source: rows[0]!.link_source } : {}),
    retested_queries: ids.length, tested_queries: repeated.length, query_ids: ids.sort().slice(0, 3),
    ready: repeated.length >= 3 && ids.length >= 2,
  } };
}

function summarizeBacklinks(rows: Row[], limit?: number) {
  const matched = rows.filter(r => r.backlink_count !== null && r.visible !== null);
  const queries = group(matched, r => r.query_id);
  const repeated = queries.filter(q => daysIn(q) >= 2).length;
  const evidence = limit == null ? undefined : lowLinkEvidence(rows.filter(r => r.backlink_count !== null), limit);
  // Never fill a missing sample with another query's metric, even on the same day.
  const daily = group(rows, r => JSON.stringify([r.day, r.status, r.backlink_count])).map(bucket => {
    const { day, status, backlink_count } = bucket[0]!;
    const compared = bucket.filter(r => r.visible !== null && backlink_count !== null);
    const pages = !compared.length || limit == null ? null : backlink_count! > limit ? []
      : [...new Set(compared.flatMap(r => [...r.visible!.keys()]))].sort();
    return {
      day, status, count: backlink_count, samples: bucket.length,
      compared_queries: new Set(compared.map(r => r.query_id)).size,
      cited_queries: compared.length ? new Set(compared.filter(r => r.visible!.size).map(r => r.query_id)).size : null,
      low_backlink_pages: pages?.slice(0, 10) ?? null,
      ...(pages && pages.length > 10 ? { low_backlink_page_count: pages.length } : {}),
    };
  });
  const summary = {
    ...scope(rows[0]!), ...(rows[0]!.link_source ? { source: rows[0]!.link_source } : {}),
    compared_queries: queries.length, retested_queries: repeated, ...evidence?.stats,
    three_queries_retested: repeated >= 3, daily_count: daily.length, daily,
  };
  return { summary, example: evidence?.example, control: evidence?.control };
}

function decide(queries: ReturnType<typeof summarizeQuery>[], links: ReturnType<typeof summarizeBacklinks>[]) {
  const reviews = queries.flatMap(q => q.reviews);
  const candidates = reviews.flatMap(r => r.focus ? [r.focus] : []).sort((a, b) =>
    b.gap_days - a.gap_days || a.last_rank - b.last_rank || b.comparison_days - a.comparison_days ||
    a.page.localeCompare(b.page) || a.query_id.localeCompare(b.query_id));
  const focus = candidates[0];
  const winner = links.flatMap(l => l.example ? [{ example: l.example, control: l.control }] : [])
    .sort(({ example: a }, { example: b }) => Number(b.ready) - Number(a.ready)
      || b.retested_queries - a.retested_queries || a.page.localeCompare(b.page))[0];
  const example = winner?.example, control = winner?.control;
  const evidence = {
    recurring_gaps: candidates.length,
    ...(example ? { low_backlink_example: example } : {}),
  };
  if (example?.ready) {
    // A low-link example and its comparison already describe one gap. Keep the
    // strongest independent finding from another page, question or answer surface.
    const independent = candidates.find(c => c.query_id !== control || c.page !== example.page
      || c.model !== example.model || c.market !== example.market || c.source_id !== example.source_id);
    return {
      ...evidence, action: 'STUDY_CITED_PAGE', comparison_query_id: control ?? null,
      ...(independent ? { focus: independent } : {}),
      next: control
        ? 'Compare questions that cite this page with the same-day top-ten miss. Test one edit for that question.'
        : 'Inspect the cited passages across questions. Test one change before copying the format.',
    };
  }
  if (focus) return {
    ...evidence, action: 'REVIEW_PAGE', focus,
    next: focus.reason === 'SAME_SITE_ALTERNATIVE' ? 'Check whether the cited sibling better fits the question before changing either page.'
      : focus.reason === 'NOT_RETRIEVED' ? 'Check indexing, canonical URL and internal links before editing the answer.'
      : focus.reason === 'RETRIEVED_NOT_CITED' ? 'Compare the answer, dated evidence and sources on both pages. Retest the same question after one edit.'
      : 'Compare the two pages against this question. Verify retrieval before diagnosing the gap.',
  };
  const noAnswers = queries.every(q => !q.summary.visible.observed);
  return {
    ...evidence, action: 'RETEST_SAME_QUERY',
    reason: noAnswers ? 'NO_MEASURED_ANSWER' : example ? 'NEED_MORE_LOW_LINK_QUERIES' : reviews[0]?.hold ?? 'NO_REPEATED_GAP',
    next: noAnswers ? 'Confirm an answer was generated and search ran before recording absent citations.'
      : example ? 'Retest three questions on two low-backlink days. Check for repeated citations across questions.'
      : 'Hold edits. Repeat the same question, route, model and market on another UTC day.',
  };
}

// One measured answer can rule out a proposed rewrite or choose the next
// inspection. It cannot establish recurrence, recovery or treatment effect.
function blockedIndex(http: NonNullable<z.output<typeof edit>['http']>) {
  return http.meta_noindex || http.x_robots_tag === 'none' || http.x_robots_tag === 'noindex';
}

function firstLook(rows: Row[], site: string, e?: z.output<typeof edit>) {
  const selected = e ? rows.filter(r => r.query_id === e.query_id && r.model === e.model &&
    r.market === e.market && r.source_id === e.source_id) : rows;
  if (selected.length !== 1) return;
  const r = selected[0]!;
  const url = e ? canonicalizeComparisonUrl(e.page)!.canonicalUrl : r.organic?.keys().next().value;
  const rank = url ? r.organic?.get(url) : undefined;
  const cited = url && r.visible ? r.visible.has(url) : null;
  const consulted = url && r.background ? r.background.has(url) || cited === true : null;
  const sibling = [...(r.visible?.keys() ?? [])].filter(u => u !== url).sort()[0];
  const other = sibling ?? [...r.alternatives].sort()[0];
  const http = e?.http;
  const cutoff = e?.decision_at ? Date.parse(e.decision_at) : Math.max(r.available, http ? Date.parse(http.observed_at) : 0);
  const available = Math.max(r.available, http ? Date.parse(http.observed_at) : 0);
  const host = url && canonicalizeComparisonUrl(url)?.host;
  const evidence = { stage: 'SINGLE_CAPTURE', recurrence_verified: false, paid_rewrite: 'HOLD',
    query_id: r.query_id, ...scope(r), page: url ?? null, capture: r.capture_id ?? r.time,
    evidence_available_at: new Date(available).toISOString() };
  if (available > cutoff) return { ...evidence, action: 'RECAPTURE', reason: 'EVIDENCE_AFTER_CUTOFF' };
  if (cutoff - Math.min(Date.parse(r.time), Date.parse(r.ranked_at), http ? Date.parse(http.observed_at) : cutoff) > 86_400_000) {
    return { ...evidence, action: 'RECAPTURE', reason: 'STALE_OBSERVATION' };
  }
  const observation = { ...evidence, rank: rank ?? null, cited, consulted, comparison_page: other ?? null };
  if (http && (http.url !== e!.page || !host || (host !== site && !host.endsWith('.' + site)))) {
    return { ...observation, action: 'RECAPTURE', reason: 'PAGE_MISMATCH' };
  }
  if (http && (http.status !== 200 || http.final_url !== http.url || (http.canonical &&
      canonicalizeComparisonUrl(http.canonical)?.canonicalUrl !== url) || blockedIndex(http))) {
    return { ...observation, action: 'CHECK_PAGE_BEFORE_COPY', http,
      reason: http.status !== 200 ? 'HTTP_STATUS' : http.final_url !== http.url ? 'REDIRECT'
        : blockedIndex(http) ? 'NOINDEX' : 'CANONICAL_TARGET' };
  }
  if (!rank || rank > 10 || !r.visible) return { ...observation, action: 'RECAPTURE', reason: 'NEED_TOP_TEN_AND_ANSWER' };
  if (cited) return { ...observation, action: 'PRESERVE_CITED_PAGE', reason: 'VISIBLE_CITATION' };
  if (sibling) return { ...observation, action: 'CHECK_SIBLING_FIRST', reason: 'SAME_SITE_SUBSTITUTION' };
  if (!r.complete || consulted === null || !other) return { ...observation, action: 'RECAPTURE',
    reason: !other ? 'NO_COMPARISON_CITATIONS' : 'NEED_COMPLETE_SEARCH_TRACE' };
  return { ...observation, action: consulted ? 'COMPARE_CITED_PASSAGE' : 'CHECK_DISCOVERY_FIRST',
    reason: consulted ? 'CONSULTED_NOT_CITED' : 'ABSENT_FROM_CONSULTED_SOURCES',
    next: consulted ? 'Compare the cited alternative; repeat this exact question before commissioning an edit.'
      : 'Verify crawlability and canonical target before reviewing content.' };
}

// Lock one target + an independent, already-cited query before comparing a canary.
// Never cherry-pick a good sample on a day that also contains a failure or unknown.
function checkEdit(e: z.output<typeof edit>, site: string, rows: Row[]) {
  const item = canonicalizeComparisonUrl(e.page)!;
  const url = item.canonicalUrl;
  const matches = rows.filter(r => r.market === e.market && r.model === e.model && r.source_id === e.source_id);
  const trialRows = matches.filter(r => r.query_id === e.query_id);
  const cutoff = e.decision_at ? Date.parse(e.decision_at)
    : Math.max(...(matches.length ? matches : rows).map(r => r.available), e.http ? Date.parse(e.http.observed_at) : -Infinity);
  const changed = e.changed_at ? Date.parse(e.changed_at) : undefined;
  const day = 86_400_000;
  const split = changed === undefined ? null : new Date(changed).toISOString().slice(0, 10);
  // Pick a control from the baseline only. A later loss may not cause a switch
  // to a different, better performing question after deployment.
  const dates = new Set([...new Set(trialRows.filter(r => r.available <= (changed ?? cutoff) &&
    (!split || r.day < split)).map(r => r.day))].slice(-2));
  const prior = matches.filter(r => r.query_id !== e.query_id && dates.has(r.day) && r.available <= (changed ?? cutoff));
  const controlId = e.control_query_id ?? group(prior, r => r.query_id)
    .filter(g => daysIn(g) === 2 && g.every(r => r.complete && r.visible?.has(url) &&
      r.background && !r.background.has(url) && (r.organic?.get(url) ?? Infinity) <= 10))
    .map(g => g[0]!.query_id).sort()[0];
  const scope = { page: url, query_id: e.query_id, model: e.model, market: e.market, source_id: e.source_id,
    control_query_id: controlId ?? null, changed_at: e.changed_at ?? null, as_of: new Date(cutoff).toISOString() };
  const hold = (reason: string, required: string) => ({ ...scope, action: 'HOLD', reason, required });
  if (item.host !== site && !item.host.endsWith('.' + site)) return hold('OTHER_SITE', 'Use a page on the monitored site.');
  if (changed !== undefined && changed > cutoff) return hold('FUTURE_EDIT', 'Use the actual deployment instant.');
  const observed = matches.filter(r => r.query_id === e.query_id || r.query_id === controlId);
  const late = observed.find(r => r.available > cutoff ||
    (changed !== undefined && r.day < split! && r.available >= changed));
  if (late) return {
    ...hold(late.available > cutoff ? 'EVIDENCE_AFTER_CUTOFF' : 'BASELINE_RECEIVED_AFTER_EDIT',
      'Use contemporaneous captures. Do not backfill a pre-edit decision from a later export.'),
    capture: late.capture_id ?? late.query_id, response_created_at: late.time, ranked_at: late.ranked_at,
    evidence_available_at: new Date(late.available).toISOString(),
  };
  const probe = e.http;
  if (!probe || probe.url !== e.page || Date.parse(probe.observed_at) > cutoff ||
      cutoff - Date.parse(probe.observed_at) > day || (changed !== undefined && Date.parse(probe.observed_at) < changed)) {
    return hold('NEED_CURRENT_HTTP', 'Supply the target response within 24h of cutoff and after deployment.');
  }
  if (probe.status !== 200 || probe.final_url !== probe.url ||
      (probe.canonical && canonicalizeComparisonUrl(probe.canonical)?.canonicalUrl !== url) ||
      blockedIndex(probe)) {
    return { ...hold('PAGE_CONFLICT', 'Recheck HTTP 200 on this URL, canonical and indexing directives before changing content.'),
      http: probe };
  }
  const byDay = group(observed, r => r.day);
  const before = byDay.filter(g => !split || g[0]!.day < split).slice(-2);
  const after = byDay.filter(g => split && g[0]!.day > split).slice(-2);
  const proof = (batches: Row[][], edge: number) => {
    let rivals: Set<string> | undefined;
    const days = batches.map(batch => {
      const trial = batch.filter(r => r.query_id === e.query_id);
      const control = batch.filter(r => r.query_id === controlId);
      const fresh = (r: Row) => edge - Date.parse(r.time) <= 2 * day;
      const measured = (r: Row) => fresh(r) && r.complete && (r.organic?.get(url) ?? Infinity) <= 10 &&
        !!r.visible && !!r.background && !(r.visible.has(url) && r.background.has(url));
      const state = !trial.length || !trial.every(measured) ? 'NEED_TRIAL'
        : trial.every(r => r.visible!.has(url)) ? 'CITED'
        : trial.some(r => r.visible!.has(url)) ? 'MIXED'
        : trial.some(r => r.visible!.size) ? 'SIBLING'
        : trial.every(r => !r.background!.has(url)) ? 'NOT_RETRIEVED'
        : trial.every(r => r.background!.has(url) && r.alternatives.size) ? 'SKIPPED' : 'MIXED';
      for (const r of trial) {
        if (!rivals) rivals = new Set(r.alternatives);
        else for (const u of rivals) if (!r.alternatives.has(u)) rivals.delete(u);
      }
      const controlState = !control.length || !control.every(measured) ? 'NEED_CONTROL'
        : control.every(r => r.visible!.has(url)) ? 'CITED' : 'LOST';
      return { day: batch[0]!.day, trial: state, control: controlState,
        trial_rank: trial.length && trial.every(measured) ? Math.max(...trial.map(r => r.organic!.get(url)!)) : null,
        captures: batch.slice(0, 4).map(r => r.capture_id ?? r.time), omitted: Math.max(0, batch.length - 4) };
    });
    return { days, comparison: [...(rivals ?? [])].sort()[0] ?? null };
  };
  const baseline = proof(before, changed ?? cutoff);
  const followup = proof(after, cutoff);
  const evidence = { ...scope, http: probe, baseline, followup };
  const blocked = (reason: string, required: string, missing: number | null = null) =>
    ({ ...evidence, action: 'HOLD', reason, required, additional_paired_days: missing });
  const eligible = (p: typeof baseline, goal: string) =>
    p.days.filter(d => d.trial === goal && d.control === 'CITED').length;
  if (baseline.days.some(d => d.trial === 'SIBLING')) {
    return blocked('SAME_SITE_SUBSTITUTION', 'Verify the sibling URL before changing this page.');
  }
  if (baseline.days.some(d => d.trial === 'NOT_RETRIEVED')) {
    return blocked('RETRIEVAL_GAP', 'Recheck discovery of this exact URL on the same search route before editing.');
  }
  if (eligible(baseline, 'SKIPPED') < 2 || !baseline.comparison) {
    return blocked('BASELINE_NOT_ESTABLISHED', 'Use two pre-edit UTC days within 48h. Require ranked, consulted misses to the same rival and a cited control.',
      baseline.comparison ? 2 - eligible(baseline, 'SKIPPED') : null);
  }
  if (changed === undefined) return { ...evidence, action: 'TEST_ONE_PASSAGE', max_pages: 1,
    required: 'Record deployment time. Exclude deployment day. Recheck both queries on two UTC days; retain both exact-page citations.' };
  if (followup.days.some(d => d.control === 'LOST')) {
    return blocked('CONTROL_REGRESSION', 'Hold rollout. Restore the prior cited passage and retest both questions.');
  }
  if (eligible(followup, 'CITED') < 2) return blocked('RETEST_BOTH', 'Require two post-edit UTC days within 48h, both queries citing the same top-ten page.',
    2 - eligible(followup, 'CITED'));
  return { ...evidence, action: 'KEEP_TESTED_EDIT', max_pages: 1,
    required: 'Keep this URL only. The trial does not establish causality or support a site-wide rewrite.' };
}

function releaseDecision(e: z.output<typeof edit>, check: ReturnType<typeof checkEdit>, rows: Row[]) {
  const order = e.commitment!;
  const { quote: q, publication_log: log, rollback } = order;
  const focus = { quote_id: q.quote_id, page: q.page, revision: q.revision, currency: q.currency,
    max_pages: 1, causal_lift_verified: false };
  const hold = (reason: string) => ({ ...focus, action: 'HOLD', reason,
    commit_minor: 0, paused_minor: q.nonrefundable_minor });
  if (q.page !== e.page) return hold('WRONG_SERVICE_PAGE');
  if (q.currency !== order.currency) return hold('QUOTE_CURRENCY_MISMATCH');
  if (!e.decision_at || !e.changed_at) return hold('NEED_DATED_TRIAL_AND_DECISION');
  if (check.action !== 'KEEP_TESTED_EDIT' || !('followup' in check)) {
    return hold('reason' in check ? check.reason : 'NEED_PAIRED_RETEST');
  }
  const at = Date.parse(e.decision_at), changed = Date.parse(e.changed_at);
  const dates = new Set([...check.baseline.days, ...check.followup.days].map(d => d.day));
  const paired = rows.filter(r => r.market === e.market && r.model === e.model && r.source_id === e.source_id &&
    (r.query_id === e.query_id || r.query_id === check.control_query_id) && dates.has(r.day));
  // Adjacent UTC dates can be only seconds apart. Before paying, demand a
  // full day between the two rounds for each question on each side of the edit.
  const day = 86_400_000;
  for (const phase of [check.baseline, check.followup]) {
    for (const query of [e.query_id, check.control_query_id]) {
      const first = paired.filter(r => r.query_id === query && r.day === phase.days[0]!.day);
      const second = paired.filter(r => r.query_id === query && r.day === phase.days[1]!.day);
      for (const key of ['time', 'ranked_at'] as const) {
        const start = Math.max(...first.map(r => Date.parse(r[key])));
        const end = Math.min(...second.map(r => Date.parse(r[key])));
        if (!first.length || !second.length || end - start < day) return hold('NEED_SEPARATE_OBSERVATIONS');
      }
    }
  }
  const started = Math.min(...paired.map(r => Math.min(Date.parse(r.time), Date.parse(r.ranked_at))));
  const probe = e.http!;
  if (!log || !log.complete || log.page !== e.page || Date.parse(log.from) > started ||
      Date.parse(log.through) !== at) return hold('NEED_COMPLETE_PUBLICATION_LOG');
  const deployed = log.deployments[0];
  if (log.deployments.length !== 1 || !deployed || Date.parse(deployed.deployed_at) !== changed ||
      log.starting_revision === q.revision || deployed.revision !== q.revision || probe.revision !== q.revision) {
    return hold('REVISION_NOT_ISOLATED');
  }
  if (!rollback || rollback.page !== e.page || rollback.revision !== log.starting_revision ||
      Date.parse(rollback.verified_at) < changed || Date.parse(rollback.verified_at) > at) {
    return hold('NEED_VERIFIED_PRIOR_REVISION');
  }
  const latestRestore = Date.parse(rollback.expires_at) - 1 - order.rollback_minutes * 60_000;
  const retested = paired.filter(r => Date.parse(r.time) > changed);
  const lastEvidence = Math.min(...retested.map(r => Math.min(Date.parse(r.time), Date.parse(r.ranked_at)))) + 2 * day;
  const latest = Math.min(Date.parse(q.expires_at) - 1, latestRestore, Date.parse(probe.observed_at) + day, lastEvidence);
  const discount = Math.max(0, q.nonrefundable_minor - order.budget_minor);
  const reason = at < Date.parse(q.issued_at) ? 'QUOTE_NOT_YET_VALID'
    : at >= Date.parse(q.expires_at) ? 'QUOTE_EXPIRED'
    : at > latestRestore ? 'INSUFFICIENT_ROLLBACK_WINDOW' : at > latest ? 'REFRESH_EVIDENCE'
    : discount ? 'OVER_BUDGET' : null;
  return {
    ...focus, action: reason ? 'HOLD' : 'APPROVE_TESTED_REVISION_ONLY', reason,
    commit_minor: reason ? 0 : q.nonrefundable_minor, paused_minor: reason ? q.nonrefundable_minor : 0,
    required_discount_minor: discount, latest_at: new Date(latest).toISOString(),
    seconds_left: Math.max(0, Math.floor((latest + 1 - at) / 1000)),
    restore_revision: rollback.revision, restore_before: rollback.expires_at, rollback_minutes: order.rollback_minutes,
    recheck: 'Revalidate the log at signing. Restore the previous revision if the cited control is lost.',
  };
}

const guide = 'https://guide.example/bags';
const other = 'https://shop.example/bags';
const ranking = [{ position: 1, link: other }, { position: 2, link: guide }];

function chatExample(observed_at: string, query_id: string, cited: string | null) {
  return projectVisibilitySample({
    query_id, observed_at, model: 'answer-v1', market: 'US-en', coverage_complete: true, organic_results: ranking,
    answer: {
      source: 'anyapi', route: 'bright data', webSearchTriggered: true,
      citations: cited ? [{ url: cited }] : [],
      searchResults: [...new Set([guide, ...(cited ? [cited] : [])])].map(url => ({ url, cited: url === cited })),
    },
  });
}

export const visibility = defineMonitor({
  slug: 'geo-vs-seo-visibility-monitor',
  title: 'AI citations vs organic search visibility',
  audience: 'SEO agencies, editors and brand growth teams',
  description: 'Find a current top-ten page repeatedly skipped in favor of another source, or a cited page worth studying across low-backlink days. Supply authorized snapshots only.',
  credits: 12,
  schema,
  scenarios: [{
    id: 'B001', title: 'Which high-ranking page repeatedly appears only in background links?',
    input: {
      site_domain: 'guide.example',
      samples: [
        chatExample('2026-06-01T09:00:00Z', 'carry-on', other),
        chatExample('2026-06-01T12:00:00Z', 'carry-on', null),
        chatExample('2026-06-02T09:00:00Z', 'carry-on', other),
        chatExample('2026-06-02T10:00:00Z', 'daypack', guide),
      ],
    },
  }, {
    id: 'B073', title: 'Which pages earn visible citations despite few measured backlinks?',
    input: {
      site_domain: 'guide.example', low_backlink_max: 5,
      samples: ['2026-06-01', '2026-06-02'].flatMap((day, i) =>
        ['carry-on', 'daypack', 'duffel'].map((query_id, j) => ({
          observed_at: day + 'T09:00:00Z', query_id, market: 'US-en', model: 'google-overview',
          coverage_complete: false, organic_results: ranking,
          answer: { source: 'litescrape', ai_overview: { references: [{ link: j === 2 ? other : guide }] } },
          ahrefs: { target: 'guide.example', date: day, mode: 'subdomains', protocol: 'both', metrics: { live: i === 0 ? 0 : 3 } },
        }))),
    },
  }],
  analyze({ site_domain, low_backlink_max, samples, edit }) {
    const site = normalizePublicDomain(site_domain)!;
    const seen = new Set<string>();
    // Re-exports of an identical trace preserve its first actual receipt, independent of upload order.
    const rows = samples.toSorted((a, b) => availableAt(a) - availableAt(b)).filter(s => {
      if (!s.capture_id) return true;
      if (seen.has(s.capture_id)) return false;
      seen.add(s.capture_id);
      return true;
    }).map(s => observe(s, site)).sort((a, b) =>
      a.time.localeCompare(b.time) || a.query_id.localeCompare(b.query_id) || a.model.localeCompare(b.model)
      || a.market.localeCompare(b.market) || (a.source_id ?? '').localeCompare(b.source_id ?? '')
      || (a.link_source ?? '').localeCompare(b.link_source ?? '') || a.status.localeCompare(b.status)
      || (a.backlink_count ?? 0) - (b.backlink_count ?? 0) || (a.capture_id ?? '').localeCompare(b.capture_id ?? ''));
    const queries = group(rows, r => JSON.stringify([r.query_id, scope(r)])).map(summarizeQuery);
    const links = group(rows, r => JSON.stringify([scope(r), r.link_source])).map(g => summarizeBacklinks(g, low_backlink_max));
    const groups = queries.map(q => q.summary);
    const backlinks = links.map(l => l.summary);
    const initial = firstLook(rows, site, edit);
    const checked = edit && checkEdit(edit, site, rows);
    const report = {
      decision: decide(queries, links),
      ...(initial ? { initial_diagnosis: initial } : {}),
      ...(checked && { edit_check: checked }),
      ...(edit?.commitment && checked && { release_decision: releaseDecision(edit, checked, rows) }),
      site_domain: site, as_of: new Date(Math.max(...rows.map(r => r.available))).toISOString(), low_backlink_max: low_backlink_max ?? null,
      groups, omitted_groups: 0, backlinks, omitted_backlink_scopes: 0,
      limitation: 'UTC days. Agreement measures domain presence. Gaps compare exact top-ten pages. Null means unavailable. Samples do not establish causation.',
    };
    // Trim whole records only after scoring all samples. Two counters can grow from 1 to 2 digits.
    let excess = Buffer.byteLength(JSON.stringify(report)) - limits.max_report_bytes + 2;
    const dropFirst = (items: unknown[]) => { excess -= Buffer.byteLength(JSON.stringify(items.shift())) + 1; };
    for (const scope of backlinks) {
      while (excess > 0 && scope.daily.length > 1) dropFirst(scope.daily);
    }
    while (excess > 0 && (groups.length > 1 || backlinks.length > 1)) {
      if (backlinks.length >= groups.length && backlinks.length > 1) {
        dropFirst(backlinks);
        report.omitted_backlink_scopes++;
      } else {
        dropFirst(groups);
        report.omitted_groups++;
      }
    }
    return report;
  },
});

export { edit as visibilityEdit };
