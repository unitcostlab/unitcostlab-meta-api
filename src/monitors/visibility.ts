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
const identity = {
  observed_at: z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t))),
  query_id: id.describe('Stable anonymous ID for the exact question. Never send the prompt or answer.'),
  model: id.describe('Pin model version and search mode. For a hosted search with no model ID, use its surface ID.'),
  market: id.describe('Keep country, language, device and search settings fixed per ID.'),
};
const sample = z.strictObject({
  ...identity,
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
const schema = z.strictObject({
  site_domain: domain.describe('Tracked domain including its subdomains.'),
  low_backlink_max: count.optional().describe('Inclusive threshold for highlighting citations, set by the caller.'),
  samples: boundedArray(z.union([sample, projected]), limits.max_samples, 1),
});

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
    query_id, model, market, source_id, time, day, unavailable, alternatives,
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
    : retrieved >= 2 ? 'RETRIEVED_NOT_CITED'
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
  analyze({ site_domain, low_backlink_max, samples }) {
    const site = normalizePublicDomain(site_domain)!;
    const rows = samples.map(s => observe(s, site)).sort((a, b) =>
      a.time.localeCompare(b.time) || a.query_id.localeCompare(b.query_id) || a.model.localeCompare(b.model)
      || a.market.localeCompare(b.market) || (a.source_id ?? '').localeCompare(b.source_id ?? '')
      || (a.link_source ?? '').localeCompare(b.link_source ?? '') || a.status.localeCompare(b.status)
      || (a.backlink_count ?? 0) - (b.backlink_count ?? 0));
    const queries = group(rows, r => JSON.stringify([r.query_id, scope(r)])).map(summarizeQuery);
    const links = group(rows, r => JSON.stringify([scope(r), r.link_source])).map(g => summarizeBacklinks(g, low_backlink_max));
    const groups = queries.map(q => q.summary);
    const backlinks = links.map(l => l.summary);
    const report = {
      decision: decide(queries, links),
      site_domain: site, as_of: rows.at(-1)!.time, low_backlink_max: low_backlink_max ?? null,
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
