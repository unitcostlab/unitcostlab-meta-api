import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limits, snapshot } from '../src/monitors/contracts.js';
import { projectVisibilitySample, visibility } from '../src/monitors/visibility.js';

const site_domain = 'guide.example';
const page = 'https://guide.example/bags';
const sample = {
  observed_at: '2026-06-01T08:00:00Z', query_id: 'q1', model: 'v1', market: 'US-en',
  organic_urls: [page], visible_citations: [page], background_links: [],
};
const metric = { domain: site_domain, as_of: '2026-06-01', count: 0 };

function run(data: unknown) {
  const input = visibility.schema.parse(data);
  const before = structuredClone(input);
  const result = visibility.analyze(input);
  assert.deepEqual(input, before);
  assert.deepEqual(visibility.analyze({ ...input, samples: input.samples.toReversed() }), result);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  const { groups, backlinks } = result;
  assert.ok(Array.isArray(groups) && Array.isArray(backlinks));
  return { result, groups, backlinks };
}

test('Async-1 B001 identifies the repeated background-only page and a cited counterexample', () => {
  assert.equal(visibility.slug, 'geo-vs-seo-visibility-monitor');
  assert.equal(visibility.credits, 12);
  assert.deepEqual(visibility.scenarios.map(s => s.id), ['B001', 'B073']);
  const { groups, result } = run(visibility.scenarios[0]!.input);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].visible, { observed: 3, hits: 0, rate: 0 });
  assert.deepEqual(groups[0].background, { observed: 3, hits: 3, rate: 1 });
  assert.deepEqual(groups[0].cross_day, { measured_days: 2, pairs: 2, agreement: 1, status: 'CONSISTENTLY_UNCITED' });
  assert.deepEqual(groups[0].gap_pages, [{ url: page, best_rank: 2, missed_samples: 3, gap_days: 2, cited_samples: 0 }]);
  assert.equal(groups[1].visible.hits, 1);
  assert.deepEqual(groups[1].gap_pages, []);
  assert.equal((result.decision as Record<string, unknown>).action, 'REVIEW_PAGE');
  assert.deepEqual((result.decision as Record<string, unknown>).focus, {
    query_id: 'carry-on', model: 'answer-v1', market: 'US-en', source_id: 'anyapi.bright-data',
    page, reason: 'RETRIEVED_NOT_CITED', gap_days: 2, last_rank: 2, last_cited: null,
    retrieved_on_gap_days: 2, retrieval_measured_days: 2,
    comparison_page: 'https://shop.example/bags', comparison_days: 2, comparison_domain: 'shop.example',
  });
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 3072);
});

test('Async-1 B073 retests three distinct questions and preserves measured zero', () => {
  const { groups, backlinks, result } = run(visibility.scenarios[1]!.input);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].cross_day.status, 'CONSISTENTLY_CITED');
  assert.equal(groups[0].comparison_basis, 'SEARCH_SURFACE');
  assert.equal(backlinks[0].three_queries_retested, true);
  assert.equal(backlinks[0].retested_queries, 3);
  assert.deepEqual(backlinks[0].daily[0], {
    day: '2026-06-01', status: 'MATCHED', count: 0, samples: 3,
    compared_queries: 3, cited_queries: 2, low_backlink_pages: [page],
  });
  assert.equal(backlinks[0].daily[1].count, 3);
  const decision = result.decision as Record<string, unknown>;
  assert.equal(decision.action, 'STUDY_CITED_PAGE');
  assert.equal(decision.comparison_query_id, 'duffel');
  assert.deepEqual(decision.low_backlink_example, {
    page, model: 'google-overview', market: 'US-en', source_id: 'litescrape.google-overview', source: 'ahrefs',
    retested_queries: 2, tested_queries: 3, query_ids: ['carry-on', 'daypack'], ready: true,
  });
  assert.equal(groups[0].background.hits, null);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 3072);
});

test('question, model and market are independent scopes even at an identical timestamp', () => {
  const { groups, backlinks } = run({ site_domain, samples: [
    sample, { ...sample, query_id: 'q2' }, { ...sample, model: 'v2' }, { ...sample, market: 'CA-en' },
  ].map(s => ({ ...s, backlinks: metric })) });
  assert.equal(groups.length, 4);
  assert.ok(groups.every(g => g.samples === 1 && g.cross_day.agreement === null));
  assert.equal(backlinks.length, 3);
  assert.deepEqual(Object.fromEntries(backlinks.map(g => [g.model + '/' + g.market, g.compared_queries])),
    { 'v1/US-en': 2, 'v2/US-en': 1, 'v1/CA-en': 1 });
  assert.ok(backlinks.every(g => !g.three_queries_retested));
});

test('UTC day boundaries exclude same-day repeats and unknown answers from pair agreement', () => {
  const samples = [
    { ...sample, observed_at: '2026-06-03T08:00:00Z', visible_citations: null },
    { ...sample, observed_at: '2026-06-02T09:00:00Z' },
    { ...sample, observed_at: '2026-06-02T01:00:00+08:00', visible_citations: [] },
    sample,
  ];
  const { result, groups } = run({ site_domain, samples });
  assert.deepEqual(result, run({ site_domain, samples: samples.toReversed() }).result);
  assert.equal(result.as_of, '2026-06-03T08:00:00.000Z');
  assert.deepEqual(groups[0].visible, { observed: 3, hits: 2, rate: 0.6667 });
  assert.deepEqual(groups[0].cross_day, { measured_days: 2, pairs: 2, agreement: 0.5, status: 'MIXED' });
  assert.deepEqual(groups[0].gap_pages, [{ url: page, best_rank: 1, missed_samples: 1, gap_days: 1, cited_samples: 2 }]);
  const oneDay = run({ site_domain, samples: samples.slice(2) }).groups[0];
  assert.equal(oneDay.cross_day.status, 'INSUFFICIENT_DAYS');
  assert.equal(oneDay.cross_day.agreement, null);
});

test('rank uses original positions, exact canonical page matches and domain boundaries', () => {
  const otherPage = 'https://blog.guide.example/size';
  const { groups } = run({ site_domain: 'WWW.GUIDE.EXAMPLE', samples: [{
    ...sample, visible_citations: ['http://www.guide.example/bags/', page],
    organic_urls: ['https://notguide.example/bags', 'https://guide.example.invalid/bags', page, page,
      otherPage, otherPage, ...Array(4).fill('https://another.example/'), 'https://guide.example/eleven'],
  }] });
  assert.equal(groups[0].organic.best_rank, 3);
  assert.equal(groups[0].visible.hits, 1);
  assert.deepEqual(groups[0].gap_pages, [{ url: otherPage, best_rank: 5, missed_samples: 1, gap_days: 1, cited_samples: 0 }]);
});

test('missing evidence cannot become a negative citation, a zero backlink or an SEO gap', () => {
  const { groups, backlinks } = run({ site_domain, samples: [
    { ...sample, visible_citations: null, background_links: [page], backlinks: metric },
    { ...sample, query_id: 'q2', visible_citations: [], background_links: null, organic_urls: null },
  ] });
  assert.deepEqual(groups[0].visible, { observed: 0, hits: null, rate: null });
  assert.equal(groups[0].background.hits, 1);
  assert.equal(groups[1].visible.hits, 0);
  assert.equal(groups[1].background.hits, null);
  assert.deepEqual(groups[1].organic, { observed: 0, hits: null, rate: null, best_rank: null });
  assert.ok(groups.every(g => g.paired === null));
  assert.ok(groups.every(g => g.gap_pages.length === 0));
  assert.equal(backlinks[0].compared_queries, 0);
  assert.ok(backlinks[0].daily.every((d: { cited_queries: unknown }) => d.cited_queries === null));
});

test('domain overlap pairs the two channels within a single measured snapshot', () => {
  const { groups } = run({ site_domain, samples: [
    sample, { ...sample, visible_citations: [] }, { ...sample, organic_urls: [] },
    { ...sample, visible_citations: [], organic_urls: [] },
    { ...sample, visible_citations: null }, { ...sample, organic_urls: null },
  ] });
  assert.deepEqual(groups[0].paired, { organic_only: 1, citation_only: 1, both: 1, neither: 1 });
});

test('B073 joins only same-day target metrics and excludes high counts and stale repeats', () => {
  const rows = [metric, null, { ...metric, count: null }, { ...metric, as_of: '2026-05-31' },
    { ...metric, domain: 'elsewhere.example' }, { ...metric, count: 1 }];
  const { backlinks } = run({ site_domain, low_backlink_max: 0,
    samples: rows.map(backlinks => ({ ...sample, observed_at: '2026-06-02T00:01:00+08:00', backlinks })) });
  const daily = backlinks[0].daily;
  assert.ok(Array.isArray(daily));
  assert.equal(daily.length, 5);
  const zero = daily.find(d => d.count === 0);
  const high = daily.find(d => d.count === 1);
  const missing = daily.find(d => d.status === 'MISSING');
  const stale = daily.find(d => d.status === 'OTHER_DAY');
  const other = daily.find(d => d.status === 'OTHER_DOMAIN');
  assert.equal(backlinks[0].compared_queries, 1);
  assert.equal(backlinks[0].retested_queries, 0);
  assert.deepEqual(zero.low_backlink_pages, [page]);
  assert.deepEqual(high.low_backlink_pages, []);
  assert.deepEqual([missing.status, stale.status, other.status], ['MISSING', 'OTHER_DAY', 'OTHER_DOMAIN']);
  assert.equal(missing.samples, 2);
  for (const excluded of [missing, stale, other]) {
    assert.equal(excluded.count, null);
    assert.equal(excluded.low_backlink_pages, null);
  }
});

test('schema bounds snapshots and rejects raw answers, sensitive links and ambiguous clocks', () => {
  const valid = (samples: unknown[]) => visibility.schema.safeParse({ site_domain, samples }).success;
  assert.equal(valid([]), false);
  assert.equal(valid(Array(64).fill(sample)), true);
  assert.equal(valid(Array(65).fill(sample)), false);
  assert.equal(visibility.schema.safeParse({ site_domain, samples: [sample], prompt: 'secret' }).success, false);
  for (const invalid of [
    { observed_at: '2026-06-01T08:00:00' }, { observed_at: '2026-06-01T08:00:00+25:00' },
    { answer: 'sensitive' }, { query_id: 'person@example.org' }, { organic_urls: Array(21).fill(page) },
    { visible_citations: [page + '?auth=secret'] }, { visible_citations: ['https://name:secret@guide.example/'] },
    { background_links: ['https://localhost/private'] }, { background_links: [page + '#token'] },
    { backlinks: { ...metric, count: -1 } }, { backlinks: { ...metric, extra: 'raw answer' } },
  ]) assert.equal(valid([{ ...sample, ...invalid }]), false, JSON.stringify(invalid));
});

test('64 distinct scopes fit the worker report limit and disclose omitted details', () => {
  const samples = Array.from({ length: 64 }, (_, i) => ({
    ...sample, query_id: 'q' + i, model: 'v' + i, visible_citations: [], background_links: [page],
  }));
  const input = { site_domain, samples };
  assert.equal(snapshot(visibility, input).count, 64);
  const { result, groups, backlinks } = run(input);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= limits.max_report_bytes);
  assert.ok(groups.length && backlinks.length);
  assert.equal(result.omitted_groups, 64 - groups.length);
  assert.equal(result.omitted_backlink_scopes, 64 - backlinks.length);
});

const rival = 'https://rival.example/packing';
const tomorrow = '2026-06-02T08:00:00Z';
const third = '2026-06-03T08:00:00Z';
const gaps = [sample.observed_at, tomorrow].map(observed_at => ({
  ...sample, observed_at, visible_citations: [rival], background_links: [page],
}));
function decisionFor(samples: unknown[], low_backlink_max?: number) {
  return run({ site_domain, samples, low_backlink_max }).result.decision as {
    action: string; reason?: string; recurring_gaps: number;
    focus?: { reason: string; page: string; comparison_page: string; gap_days: number; last_cited: string | null };
    low_backlink_example?: { ready: boolean; retested_queries: number; tested_queries: number };
  };
}

test('B001 distinguishes sibling substitution, unseen retrieval and an unknown retrieval list', () => {
  const sibling = 'https://guide.example/compare';
  const sameSite = gaps.map(s => ({ ...s, visible_citations: [sibling] }));
  const { groups } = run({ site_domain, samples: sameSite });
  assert.equal(groups[0].cross_day.status, 'CONSISTENTLY_CITED');
  assert.equal(decisionFor(sameSite).focus?.reason, 'SAME_SITE_ALTERNATIVE');
  assert.equal(decisionFor(sameSite).focus?.comparison_page, sibling);
  assert.equal(decisionFor(gaps.map(s => ({ ...s, background_links: [] }))).focus?.reason, 'NOT_RETRIEVED');
  assert.equal(decisionFor(gaps.map(s => ({ ...s, background_links: null }))).focus?.reason, 'COMPARE_CITATIONS');
  assert.equal(decisionFor(gaps.map(s => ({ ...s, background_links: [sibling] }))).focus?.reason, 'NOT_RETRIEVED');
});

test('B001 holds after recovery, rank loss, unlinked answers, missing data or a collection change', () => {
  for (const samples of [
    [...gaps, { ...sample, observed_at: third }],
    [...gaps, { ...gaps[0], observed_at: third, organic_urls: [] }],
    [...gaps, { ...gaps[0], observed_at: third, visible_citations: null }],
    [...gaps, { ...gaps[0], observed_at: third, organic_urls: null }],
    gaps.map(s => ({ ...s, visible_citations: [] })),
    gaps.map((s, i) => ({ ...s, source_id: 'collector-' + i })),
    gaps.map((s, i) => ({ ...s, observed_at: i ? '2026-06-01T23:59:00Z' : sample.observed_at })),
    [gaps[0], gaps[1], { ...sample, observed_at: tomorrow }],
  ]) {
    const d = decisionFor(samples);
    assert.equal(d.action, 'RETEST_SAME_QUERY');
    assert.equal(d.recurring_gaps, 0);
    assert.equal(d.focus, undefined);
  }
});

test('B001 a fresh loss requires two new comparison days after the last citation', () => {
  const loss = { ...gaps[0], observed_at: third };
  const start = [gaps[0], { ...sample, observed_at: tomorrow }, loss];
  assert.equal(decisionFor(start).action, 'RETEST_SAME_QUERY');
  const d = decisionFor([...start, { ...loss, observed_at: '2026-06-04T08:00:00Z' }]);
  assert.equal(d.focus?.last_cited, '2026-06-02');
  assert.equal(d.focus?.gap_days, 2);
});

const capture = {
  observed_at: sample.observed_at, model: sample.model, market: sample.market, query_id: sample.query_id,
  coverage_complete: true, organic_results: [{ position: 2, link: page }, { position: 1, link: rival }],
  answer: {
    source: 'anyapi', route: 'bright data', webSearchTriggered: true, citations: [{ url: rival }],
    searchResults: [{ url: rival, cited: true }, { url: page, cited: false }],
  },
} satisfies Parameters<typeof projectVisibilitySample>[0];

test('provider projections use actual positions and route, and separate cited from background links', () => {
  const normalized = projectVisibilitySample(capture);
  assert.deepEqual(normalized.organic_urls, [rival, page]);
  assert.deepEqual(normalized.visible_citations, [rival]);
  assert.deepEqual(normalized.background_links, [page]);
  const input = { site_domain, samples: [capture, { ...capture, observed_at: tomorrow }] };
  const { result, groups } = run(input);
  assert.equal(groups[0].organic.best_rank, 2);
  assert.equal(groups[0].source_id, 'anyapi.bright-data');
  assert.deepEqual(result, run({ site_domain, samples: [normalized, { ...normalized, observed_at: tomorrow }] }).result);
  const switched = { ...capture, observed_at: tomorrow, answer: { ...capture.answer, route: 'dataforseo' } };
  assert.equal(decisionFor([capture, switched]).action, 'RETEST_SAME_QUERY');
  const incomplete = { ...capture, coverage_complete: false, organic_results: [capture.organic_results[0]] };
  assert.equal(run({ site_domain, samples: [incomplete] }).groups[0].organic.observed, 0);
});

test('no Overview, search not triggered, and inconsistent inventories are unknown, never a miss', () => {
  for (const answer of [
    { source: 'litescrape', ai_overview: null },
    { source: 'litescrape', ai_overview: { references: null } },
    { ...capture.answer, webSearchTriggered: false },
    { ...capture.answer, webSearchTriggered: null },
    { ...capture.answer, citations: [] },
    { ...capture.answer, searchResults: [{ url: rival, cited: false }] },
  ]) {
    const row = { ...capture, answer, coverage_complete: false };
    const { result, groups } = run({ site_domain, samples: [row] });
    assert.equal((result.decision as Record<string, unknown>).reason, 'NO_MEASURED_ANSWER');
    assert.equal(groups[0].visible.observed, 0);
    assert.equal(groups[0].background.hits, null);
    assert.equal(groups[0].gap_page_count, 0);
    assert.equal(groups[0].unavailable.length, 1);
    assert.equal(snapshot(visibility, { site_domain, samples: [row] }).complete, false);
    assert.equal(visibility.schema.safeParse({ site_domain, samples: [{ ...row, coverage_complete: true }] }).success, false);
  }
});

test('only a de-identified projection crosses the queue boundary', () => {
  const tracked = {
    ...capture, prompt: 'private', answer: { ...capture.answer, answerMarkdown: 'private' },
    organic_results: [{ position: 1, link: page + '?utm_source=private' }],
  };
  const clean = projectVisibilitySample(tracked);
  assert.deepEqual(clean.organic_urls, [page]);
  assert.ok(!snapshot(visibility, { site_domain, samples: [clean] }).json.includes('private'));
  for (const raw of [
    tracked, { ...capture, answer: tracked.answer }, { ...capture, organic_results: tracked.organic_results },
    { ...capture, answer: { ...capture.answer, citations: [{ url: rival, title: 'private' }] } },
    { ...capture, answer: { ...capture.answer, citations: [{ url: rival + '?key=private' }] } },
    { ...capture, answer: { ...capture.answer, searchResults: Array(21).fill({ url: rival, cited: true }) } },
    { ...sample, unavailable: 'NO_OVERVIEW' },
  ]) assert.throws(() => snapshot(visibility, { site_domain, samples: [raw] }), /VALIDATION_ERROR/);
});

test('B073 only promotes repeat citations on low-count days under one measurement source', () => {
  const input = visibility.schema.parse(visibility.scenarios[1]!.input);
  const rows = input.samples;
  const positive = rows.filter(s => s.query_id !== 'duffel');
  assert.equal(decisionFor(positive, 5).low_backlink_example?.ready, false);
  assert.equal(decisionFor(positive, 5).action, 'RETEST_SAME_QUERY');
  const varied = rows.map(s => s.observed_at.startsWith('2026-06-02') ? { ...s, backlinks: { ...s.backlinks, count: 6 } } : s);
  const { backlinks } = run({ ...input, samples: varied });
  assert.equal(backlinks[0].three_queries_retested, true);
  assert.equal(backlinks[0].low_retested_queries, 0);
  assert.equal(decisionFor(varied, 5).low_backlink_example, undefined);
  const switched = rows.map(s => ({ ...s, backlinks: { ...s.backlinks, source: 'source-' + s.backlinks!.as_of } }));
  assert.equal(decisionFor(switched, 5).low_backlink_example, undefined);
  const conflict = [...rows, { ...rows[0], backlinks: { ...rows[0]!.backlinks, count: 6 } }];
  assert.equal(run({ ...input, samples: conflict }).backlinks[0].conflicting_days, 1);
  assert.equal(decisionFor(conflict, 5).low_backlink_example, undefined);
});

test('B073 comparison needs the same page ranked on two overlapping low-count days with alternative citations', () => {
  const input = visibility.schema.parse(visibility.scenarios[1]!.input);
  for (const change of [{ organic_urls: [] }, { visible_citations: [] }, { organic_urls: null }]) {
    const samples = input.samples.map(s => s.query_id === 'duffel' ? { ...s, ...change } : s);
    const { result } = run({ ...input, samples });
    const decision = result.decision as Record<string, unknown>;
    assert.equal(decision.action, 'STUDY_CITED_PAGE');
    assert.equal(decision.comparison_query_id, null);
  }
});

test('weekly plan separates surfaces, reuses two dated domain snapshots and leaves five days unknown', () => {
  const samples: unknown[] = [];
  for (let i = 1; i <= 7; i++) {
    const day = '2026-06-0' + i;
    const observed_at = day + 'T08:00:00Z';
    const measured = i === 1 || i === 7;
    for (const query_id of ['q1', 'q2', 'q3']) {
      samples.push({
        ...capture, observed_at, query_id, coverage_complete: false,
        answer: { source: 'litescrape', ai_overview: { references: [{ link: query_id === 'q3' ? rival : page }] } },
        ...(measured ? { ahrefs: {
          target: site_domain, date: day, mode: 'subdomains', protocol: 'both', metrics: { live: i - 1 },
        } } : {}),
      });
    }
    if (measured) samples.push({ ...capture, observed_at });
  }
  const input = { site_domain, low_backlink_max: 6, samples };
  const snap = snapshot(visibility, input);
  assert.equal(snap.count, 23);
  assert.equal(snap.complete, false);
  const { result, groups, backlinks } = run(JSON.parse(snap.json));
  assert.equal(groups.length, 4);
  assert.equal(groups.find(g => g.source_id === 'anyapi.bright-data').samples, 2);
  const google = backlinks.filter(b => b.source_id === 'litescrape.google-overview');
  assert.equal(google.find(b => b.source === 'ahrefs').daily_count, 2);
  const unmeasured = google.find(b => !b.source);
  assert.equal(unmeasured.daily_count, 5);
  assert.equal(unmeasured.compared_queries, 0);
  const decision = result.decision as Record<string, unknown>;
  assert.equal(decision.comparison_query_id, 'q3');
  const focus = decision.focus as Record<string, unknown> | undefined;
  assert.equal(focus?.source_id, 'anyapi.bright-data');
  assert.equal(focus?.query_id, 'q1');
  assert.equal(focus?.reason, 'RETRIEVED_NOT_CITED');
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= limits.max_report_bytes);
});
