import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canonicalizeComparisonUrl, extractPageEvidence } from '../src/core/text-extract.js';
import { configuredMarketSamples, marketSamples, type MarketGateway } from '../src/core/market-samples.js';
import { SerpIntentOverlapInputSchema as Serp } from '../src/tools/serp-intent-overlap/schema.js';
import { SerpIntentOverlapService } from '../src/tools/serp-intent-overlap/service.js';
import { CrossPlatformTopicEchoInputSchema as Topics } from '../src/tools/cross-platform-topic-echo/schema.js';
import { CrossPlatformTopicEchoService } from '../src/tools/cross-platform-topic-echo/service.js';
import { CrossPlatformTopicEchoDecisionSchema, SerpIntentOverlapDecisionSchema } from '../src/core/decision-schemas.js';

const urls = (keys: string) => [...keys].map(k => 'https://example.org/' + k);
const query = (keyword: string, keys = 'abcde') => ({ keyword, urls: urls(keys) });
const pair = [query('A'), query('B')];
const web = { country_code: 'us', language_code: 'EN' };
const topics = [{ label: 'Stability', aliases: ['wobble', 'shaky'] }];
const post = (platform: string, title: string, author_key?: string) => ({ platform, title, author_key });
const byteLength = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const serp = async (queries: unknown[], extra = {}) => {
  const result = await new SerpIntentOverlapService().analyze(Serp.parse({ queries, ...extra }));
  assert.equal(byteLength(result.output), result.responseBytes);
  assert.equal(result.upstreamCostUsd, 0);
  SerpIntentOverlapDecisionSchema.parse(result.output);
  return result.output;
};
const echo = async (items: unknown[], extra = {}) => {
  const result = await new CrossPlatformTopicEchoService().analyze(Topics.parse({ items, topics, ...extra }));
  assert.equal(byteLength(result.output), result.responseBytes);
  assert.equal(result.upstreamCostUsd, 0);
  CrossPlatformTopicEchoDecisionSchema.parse(result.output);
  return result.output;
};

describe('Page evidence and URL identity', () => {
  it('separates the title, hidden and struck prices, stale templates and malformed JSON-LD', () => {
    const p = extractPageEvidence('<head><title>A&amp;B $4</title><link rel="canonical" href="/p">' +
      '<script type="application/ld+json">{"@graph":[{"price":19}]}</script></head>' +
      '<body><nav>$20</nav><template><script type="application/ld+json">{"price":6}</script></template>' +
      '<!--<script type="application/ld+json">{"price":9}</script>-->' +
      '<div hidden><span>sale $12</span></div><s>$7</s><del>$8</del>' +
      '<span style="color:red; DISPLAY : none!important">old $1</span>' +
      '<p>Price <b>&#36;</b>19</p><footer>contact</footer>' +
      '<script type="application/ld+json">bad</script><script type="application/ld+json">{"price":5}',
      { stripChrome: true, baseUrl: 'https://store.example.org/' });
    assert.equal(p.title, 'A&B $4');
    assert.equal(p.canonicalUrl, 'https://store.example.org/p');
    assert.equal(p.text, 'Price $19');
    assert.deepEqual(p.jsonLd.map(o => o.price).filter(Boolean), [19]);
  });

  it('normalizes share links but preserves business parameters, repeated-key order and non-default ports', () => {
    const canonical = (url: string) => canonicalizeComparisonUrl(url)?.canonicalUrl;
    assert.equal(canonical('https://youtu.be/abc?si=src&t=32'), canonical('https://youtube.com/shorts/abc'));
    assert.equal(canonical('https://twitter.com/alice/status/72?s=1'), canonical('https://x.com/i/status/72'));
    assert.equal(canonical('http://www.example.com/p/?utm_x=foo&gclid=abc#s'), 'https://example.com/p');
    for (const q of ['?s=a', '?ref=a', '?size=a&size=b']) {
      assert.notEqual(canonical('https://example.org/' + q), canonical('https://example.org/' + q.replace('=a', '=b')));
    }
    assert.notEqual(canonical('https://example.org/?size=a&size=b'), canonical('https://example.org/?size=b&size=a'));
    assert.notEqual(canonical('https://example.org:9443'), canonical('https://example.org'));
    assert.equal(canonical('https://secret@example.org/'), undefined);
    assert.equal(canonical('file:///abc'), undefined);
  });
});

describe('#19 page planning with ranked evidence', () => {
  it('holds a target reversal, a tied nomination and one page shared across separate intent groups', async () => {
    const site = { site_domain: 'store.com' };
    const main = 'https://store.com/main';
    const changed = await serp(pair.map(q => ({ ...q, urls: [main, ...q.urls],
      comparison_urls: ['https://store.com/second', ...q.urls] })), site);
    assert.equal(changed.pairwise_matrix[0]!.recommendation, 'MERGE_INTO_ONE_PAGE');
    assert.equal(changed.decision.action, 'REVIEW_BOUNDARIES');
    assert.deepEqual(changed.decision.site_evidence!.changed_target_clusters, [0]);
    assert.deepEqual(changed.decision.site_evidence!.comparison_target_rows, [[0, 0]]);
    const missing = await serp(pair.map(q => ({ ...q, urls: [main, ...q.urls], comparison_urls: q.urls })), site);
    assert.deepEqual(missing.decision.site_evidence?.comparison_target_rows, [null]);
    const tied = await serp([query('A'), query('B', 'bacde')], { site_domain: 'example.org' });
    assert.deepEqual(tied.decision.site_evidence!.tied_clusters, [0]);
    assert.equal(tied.decision.action, 'REVIEW_BOUNDARIES');
    const split = await serp([query('A', 'abcde'), query('B', 'fghij')].map(q => ({ ...q, urls: [...q.urls, main] })), site);
    assert.equal(split.summary.split_pairs_count, 1);
    assert.deepEqual(split.decision.site_evidence!.shared_target_clusters, [0, 1]);
    assert.equal(split.decision.action, 'REVIEW_BOUNDARIES');
  });

  it('uses owned clicks only as a cross-check and exposes the competing row without sending metrics to search', async () => {
    const page = 'https://shop.store.com/primary', alt = 'https://store.com/alternative';
    const sample = (clicks: number) => [{ page: page + '?utm_source=test', clicks, impressions: 50 }, { page: alt, clicks: 12 }];
    const queries = pair.map((q, i) => ({ ...q, urls: [page, ...q.urls], search_performance: sample(i ? 10 : 31) }));
    const input = { site_domain: 'store.com', queries };
    const service = new SerpIntentOverlapService({ web: async (...args) => {
      assert.deepEqual(args, [['A', 'B'], 'US', 'en']);
      return queries.map(q => q.urls);
    } });
    const { output } = await service.analyze(Serp.parse({ ...input, web_check: web }));
    assert.equal(output.decision.action, 'REVIEW_BOUNDARIES');
    assert.deepEqual(output.decision.site_evidence?.performance, {
      target_clicks: [31, 10], other_clicks: [12, 12], leading_page_indexes: [0, 1],
      conflicting_queries: [1], inconclusive_queries: [],
    });
    const stable = await serp(queries.map(q => ({ ...q, search_performance: sample(13) })), { site_domain: 'store.com' });
    assert.equal(stable.decision.action, 'CONSOLIDATE');
    const unclear = await serp(queries.map((q, i) => ({ ...q, search_performance: i ? [] : sample(12) })), { site_domain: 'store.com' });
    assert.equal(unclear.decision.action, 'REVIEW_BOUNDARIES');
    assert.deepEqual(unclear.decision.site_evidence?.performance?.target_clicks, [12, null]);
    assert.deepEqual(unclear.decision.site_evidence?.performance?.inconclusive_queries, [0, 1]);
    const incomplete = await serp(queries.map(q => ({ ...q, search_performance: [{ page: alt, clicks: 90 }] })),
      { site_domain: 'store.com' });
    assert.deepEqual(incomplete.decision.site_evidence?.performance?.target_clicks, [null, null]);
    assert.deepEqual(incomplete.decision.site_evidence?.performance?.conflicting_queries, []);
    assert.deepEqual(incomplete.decision.site_evidence?.performance?.inconclusive_queries, [0, 1]);
    for (const rows of [[{ page, clicks: 2, impressions: 1 }], [...sample(4), { page, clicks: 2 }],
      [{ page: 'https://notstore.com/primary', clicks: 80 }], undefined]) {
      assert.equal(Serp.safeParse({ ...input, queries: [queries[0], { ...queries[1], search_performance: rows }] }).success, false);
    }
    assert.equal(Serp.safeParse({ queries }).success, false);
  });

  it('does not split on unequal depth or consolidate on overlap caused only by the site under review', async () => {
    const diluted = await serp([query('A'), query('B', 'fghdeijklmnopqrstuvw')]);
    assert.equal(diluted.pairwise_matrix[0]!.reason, 'DEPTH_SENSITIVE');
    assert.equal(diluted.decision.action, 'REVIEW_BOUNDARIES');
    const own = Array.from({ length: 6 }, (_, i) => 'https://store.com/' + i);
    const candidates = [query('A'), query('B', 'fghij')].map(q => ({ ...q, urls: [...own, ...q.urls] }));
    assert.equal((await serp(candidates)).decision.action, 'CONSOLIDATE');
    const audited = await serp(candidates, { site_domain: 'store.com' });
    assert.equal(audited.pairwise_matrix[0]!.reason, 'OWN_SITE_SENSITIVE');
    assert.equal(audited.decision.action, 'REVIEW_BOUNDARIES');
    assert.deepEqual(audited.clusters, []);
  });

  it('explains a disagreement even when both URL overlap scores are identical', async () => {
    const input = ['abcdef', 'defabc'].map((second, i) => ({
      ...query('AB'[i]!, 'abcdef'), comparison_urls: urls(second),
    }));
    const output = await serp(input);
    const edge = output.pairwise_matrix[0]!;
    assert.equal(edge.reason, 'SAMPLE_DISAGREEMENT');
    assert.equal(edge.exact_url_jaccard, edge.comparison_jaccard);
    assert.equal(edge.top3_shared, 3);
    assert.equal(edge.comparison_top3_shared, 0);
    assert.equal(edge.comparison_shared_exact_urls_count, 6);
    assert.deepEqual(output.meta.comparison_valid_urls_by_query, [6, 6]);
    assert.deepEqual(output.meta.valid_urls_by_query, [6, 6]);
    const thin = await serp([{ ...input[0], comparison_urls: urls('aab') }, input[1]]);
    assert.deepEqual(thin.meta.comparison_valid_urls_by_query, [2, 6]);
    assert.equal(thin.decision.action, 'COLLECT_MORE_RESULTS');
  });

  it('rejects non-web or credentialed rankings before sending keywords to any provider', () => {
    for (const url of ['file:///x', 'mailto:user@example.org', 'https://name@example.org/']) {
      assert.equal(Serp.safeParse({ queries: [query('A'), { keyword: 'B', urls: [url] }], web_check: web }).success, false);
    }
  });

  it('does not use transitive closure when A and C share no intent', async () => {
    const inputs = [query('A', 'abcde'), query('B', 'afbgch'), query('C', 'fghij')];
    const result = await serp(inputs);
    assert.equal(result.summary.merge_pairs_count, 2);
    assert.equal(result.summary.split_pairs_count, 1);
    assert.equal(result.decision.action, 'REVIEW_BOUNDARIES');
    assert.equal(result.decision.cross_cluster_merge_pairs, 1);
    assert.equal(result.decision.held_keywords.length, 1);
    assert.equal(result.clusters[0]!.keywords.length, 2);
    assert.deepEqual((await serp(inputs.reverse())).clusters, result.clusters);
  });

  it('chooses two consistent pages over the strongest middle pair and two competing pages', async () => {
    const qs = ['abcde', 'abfcg', 'fbgch', 'fghij'].map((s, i) => query('ABCD'[i]!, s));
    const result = await serp(qs);
    assert.deepEqual(result.clusters.map(c => c.keywords), [['A', 'B'], ['C', 'D']]);
    assert.deepEqual(result.decision.held_keywords, []);
    assert.deepEqual((await serp([qs[2], qs[0], qs[3], qs[1]])).clusters, result.clusters);
    assert.ok(result.clusters.every(c => c.min_internal_jaccard >= 0.35));
  });

  it('withholds pages on thin primary and comparison samples including duplicate tracked links', async () => {
    const thin = ['https://host.com/a', 'https://host.com/a?utm_medium=x', ...urls('abc')];
    for (const qs of [[query('A'), { keyword: 'B', urls: thin }],
      pair.map((q, i) => ({ ...q, comparison_urls: i ? thin : q.urls }))]) {
      const result = await serp(qs);
      assert.equal(result.verdict, 'INSUFFICIENT_SAMPLE');
      assert.equal(result.decision.action, 'COLLECT_MORE_RESULTS');
      assert.deepEqual(result.decision.held_keywords, ['A', 'B']);
      assert.deepEqual(result.clusters, []);
      assert.equal(result.pairwise_matrix[0]!.reason, 'TOO_FEW_URLS');
    }
  });

  it('holds opposite rankings and disagreements between dates for manual review', async () => {
    const ranked = await serp([query('A', 'abcdef'), query('B', 'defabc')]);
    assert.equal(ranked.pairwise_matrix[0]!.reason, 'TOP_RESULTS_DISAGREE');
    assert.equal(ranked.pairwise_matrix[0]!.exact_url_jaccard, 1);
    assert.deepEqual(ranked.clusters, []);
    const vote = await serp(pair.map((q, i) => ({ ...q, comparison_urls: i ? urls('fghij') : q.urls })));
    assert.equal(vote.decision.unstable_pairs, 1);
    assert.equal(vote.decision.comparison_source, 'SUPPLIED');
    assert.equal(vote.pairwise_matrix[0]!.reason, 'SAMPLE_DISAGREEMENT');
    assert.equal(vote.pairwise_matrix[0]!.comparison_jaccard, 0);
    assert.deepEqual(vote.clusters, []);
  });

  it('uses exact unrounded thresholds and prefers a page covering both terms on the caller’s domain', async () => {
    const a = query('A', 'abcde'), b = query('B', 'abcfgh');
    const boundary = await serp([a, b], { merge_threshold: 0.37501 });
    assert.equal(boundary.decision.action, 'REVIEW_BOUNDARIES');
    const result = await serp([a, b].map((q, i) => ({ ...q, urls: [
      'https://notstore.com/p', 'https://store.com/' + i, 'https://blog.store.com/guide?utm_source=' + i, ...q.urls,
    ] })), { site_domain: 'store.com' });
    assert.deepEqual(result.clusters[0]!.site_match, {
      candidate_url: 'https://blog.store.com/guide', keywords_covered: 2, competing_urls: 2,
      best_rank: 3, selection_tied: false,
      competing_pages: [0, 1].map(i => ({ url: 'https://store.com/' + i, keywords_covered: 1, best_rank: 2 })),
    });
    const tied = await serp([query('A'), query('B', 'bacde')], { site_domain: 'example.org' });
    assert.equal(tied.clusters[0]!.site_match!.selection_tied, true);
    assert.equal(tied.clusters[0]!.site_match!.competing_urls, 4);
  });

  it('rejects duplicate queries, partial controls, bad thresholds and unbounded live searches', () => {
    for (const data of [
      { queries: [query('ＦＯＯ  b'), query('foo b')] },
      { queries: [{ ...query('A'), comparison_urls: urls('a') }, query('B')] },
      { queries: pair, split_threshold: 0.35 }, { queries: pair, site_domain: 'example.org/a' },
      { queries: [...'abcde'].map(k => query(k)), web_check: web },
      { queries: pair.map(q => ({ ...q, comparison_urls: q.urls })), web_check: web },
    ]) assert.equal(Serp.safeParse(data).success, false);
  });
});

describe('#20 independent cross-platform support', () => {
  it('separates a one-day burst from new authors across UTC days, including automatic discovery', async () => {
    const input = { min_distinct_days_per_platform: 2, require_known_authors: true,
      window: { from: '2026-01-01', to: '2026-01-03' } };
    const items = ['rednote', 'xhs', 'B站', 'Bilibili'].map((platform, i) => ({
      ...post(platform, 'thermal throttling ' + i, 'author' + i),
      published_at: i === 3 ? '2026-01-02T02:30:00+08:00' : '2026-01-01',
    }));
    const burst = [...items, { ...post('redbook', 'thermal throttling update', 'author1'), published_at: '2026-01-02', engagement: 1e8 },
      { ...post('B站', 'thermal throttling again'), published_at: '2026-01-02' }];
    for (const definitions of [undefined, [{ label: 'Thermal', aliases: ['thermal throttling'] }]]) {
      const options = { ...input, topics: definitions };
      const out = await echo(burst, options);
      assert.equal(out.decision.action, 'EXPAND_SAMPLE');
      assert.equal(out.summary.unknown_author_excluded, 1);
      assert.deepEqual(out.decision.sample_check?.distinct_days, [1, 1]);
      assert.deepEqual(out.decision.evidence_item_indexes, [0, 1, 2, 3]);
      assert.equal(out.decision.sample_check?.minimum_additional_items, 2);
      const steady = [...burst, ...['B站', 'redbook'].map((p, i) => ({
        ...post(p, 'thermal throttling ' + (i + 5), 'fresh' + i), published_at: '2026-01-03' }))];
      for (const rows of [steady, [...steady].reverse()]) {
        const result = await echo(rows, options);
        assert.equal(result.decision.action, 'SHORTLIST_FOR_RESEARCH');
        assert.deepEqual(result.decision.supporting_platforms, ['bilibili', 'xiaohongshu']);
        assert.equal(result.decision.sample_check?.repeated_platforms_with_known_authors, 2);
        assert.equal(result.decision.sample_check?.minimum_additional_items, 0);
      }
    }
    assert.equal(Topics.safeParse({ items, ...input, min_distinct_days_per_platform: 4 }).success, false);
  });

  it('reports missing evidence instead of treating a fully excluded sample as negative evidence', async () => {
    const items = [post('reddit', 'desk wobble'), post('youtube', 'shaky desk')];
    for (const options of [{ require_known_authors: true }, { min_distinct_days_per_platform: 2 },
      { window: { from: '2026-02-01', to: '2026-02-14' } }, { anchor_terms: ['chair'] }]) {
      const result = await echo(items, options);
      assert.equal(result.verdict, 'INSUFFICIENT_PLATFORM_SUPPORT');
      assert.equal(result.decision.action, 'EXPAND_SAMPLE');
    }
    const ordinary = await echo(items);
    assert.equal(ordinary.decision.sample_check?.minimum_additional_items, 2);
    assert.equal(ordinary.decision.sample_check?.repeated_platforms_with_known_authors, 0);
  });

  it('does not manufacture explicit phrases across fields or between punctuated Han characters', async () => {
    const result = await echo([
      { ...post('x', '卡套磨'), snippet: '损坏了' }, post('小红书', '磨，损坏'), post('B站', '卡套磨损'),
      { ...post('news', 'battery'), snippet: 'swelling' },
    ], { topics: [{ label: '磨损', aliases: ['磨损', 'battery swelling'] }] });
    assert.deepEqual(result.decision.evidence_item_indexes, [2]);
    assert.equal(result.decision.action, 'EXPAND_SAMPLE');
  });

  it('normalizes platform names across languages and keeps distinct networks separate', async () => {
    for (const [a, b] of [['B站', 'bilibili'], ['小红书', 'REDnote'], ['抖音', 'Douyin'],
      ['YouTube', 'YT'], ['知乎', 'https://www.zhihu.com/']] as const) {
      const output = await echo([post(a, 'test wobble'), post(b, 'a shaky desk')]);
      assert.equal(output.verdict, 'SINGLE_PLATFORM_ONLY');
      assert.equal(output.topics[0]!.platform_count, 1);
    }
    const separate = await echo([post('抖音', 'wobble test'), post('TikTok', 'shaky desk')]);
    assert.deepEqual(separate.decision.supporting_platforms, ['douyin', 'tiktok']);
  });

  it('recognizes post identifiers across share URLs, without conflating videos, parts or comments', async () => {
    const linked = (a: string, b: string) => echo([
      { ...post('feed A', 'desk wobble'), url: a }, { ...post('feed B', 'desk feels shaky'), url: b },
    ]);
    for (const [a, b] of [
      ['https://x.com/i/web/status/123', 'https://twitter.com/name/status/123?s=92'],
      ['https://tiktok.com/@a/video/1234?_t=test', 'https://www.tiktok.com/@a/video/1234?share_app_id=1'],
      ['https://www.bilibili.com/video/BV123456/?spm_id_from=1', 'https://m.bilibili.com/video/BV123456?vd_source=2'],
      ['https://youtu.be/video1', 'https://www.youtube.com/watch?v=video1&list=a'],
      ['https://redd.it/abc123', 'https://reddit.com/r/desks/comments/abc123/desk_lift/'],
    ] as const) assert.equal((await linked(a, b)).decision.action, 'REVIEW_SYNDICATION');
    assert.equal((await linked('https://bilibili.com/video/BV12?p=1', 'https://bilibili.com/video/BV12?p=2'))
      .summary.syndicated_groups_excluded, 0);
    assert.equal((await linked('https://redd.it/abc123', 'https://reddit.com/r/desks/comments/abc123/desk_lift/abc456'))
      .summary.syndicated_groups_excluded, 0);
  });

  it('resolves repost chains before voting and never credits the first platform arbitrarily', async () => {
    const items = [
      { ...post('Twitter', 'desk wobble review'), id: 'a' },
      { ...post('X', 'desk wobble test'), id: 'a', url: 'https://example.com/watch' },
      { ...post('youtube', 'shaky table'), url: 'https://example.com/watch?fbclid=1', origin_id: 'rebroadcast' },
      { ...post('tiktok', 'shaky standing desk'), origin_id: 'rebroadcast' },
      post('reddit', 'shaky table measurements'), post('news', 'Shaky table measurements!!'),
    ];
    for (const input of [items, [...items].reverse()]) {
      const o = await echo(input);
      assert.equal(o.summary.syndicated_groups_excluded, 2);
      assert.equal(o.summary.duplicates_removed, 4);
      assert.equal(o.decision.action, 'REVIEW_SYNDICATION');
      assert.deepEqual(o.summary.distinct_platforms, []);
    }
  });

  it('prevents one known author from manufacturing independent or repeated support', async () => {
    const one = await echo([
      post('reddit', 'wobble story', 'x1'), post('youtube', 'shaky post', 'x1'),
      post('reddit', 'wobble follow-up', 'x1'), post('youtube', 'still shaky', 'x1'),
    ]);
    assert.equal(one.topics[0]!.distinct_known_authors, 1);
    assert.equal(one.topics[0]!.shared_author_items_excluded, 4);
    assert.equal(one.topics[0]!.matched_items_count, 0);
    assert.equal(one.topics[0]!.qualifying_platforms, 0);
    assert.equal(one.verdict, 'INSUFFICIENT_PLATFORM_SUPPORT');
    assert.equal(one.decision.action, 'EXPAND_SAMPLE');
    const two = await echo([
      post('reddit', 'wobble test one', 'a'), post('reddit', 'wobble test two', 'a'),
      post('youtube', 'shaky post', 'b'), post('youtube', 'shaky followup', 'b'),
    ]);
    assert.equal(two.verdict, 'CROSS_PLATFORM_SIGNALS_FOUND');
    assert.equal(two.decision.action, 'VERIFY_REPETITION');
    assert.equal(two.decision.repeated_platforms, 0);
    const enriched = await echo([
      { ...post('youtube', 'wobble clip', 'a'), id: 'a' },
      { ...post('youtube', 'much longer title for the same wobble clip'), id: 'a' },
      post('reddit', 'more wobble', 'a'),
    ]);
    assert.equal(enriched.topics[0]!.matched_items_count, 0);
    assert.equal(enriched.topics[0]!.shared_author_items_excluded, 2);
  });

  it('handles Chinese phrases, full-width text, English boundaries, anchor filtering and unknown authors', async () => {
    const o = await echo([post('redbook', '这款卡套磨损了', 'c1'), post('video', '卡套刮花怎么办'),
      post('news', 'retail 卡套价格'), post('x', 'ＡＩ 选卡套'), post('reddit', 'AI for gamers')], {
      anchor_terms: ['卡套'],
      topics: [{ label: '磨损', aliases: ['卡套磨损', '卡套刮花'] }, { label: 'AI', aliases: ['ai'] }],
    });
    assert.equal(o.summary.anchor_filtered_out, 1);
    assert.deepEqual(o.topics.map(t => t.matched_items_count), [2, 1]);
    assert.equal(o.topics[0]!.unknown_author_items, 1);
    assert.deepEqual(o.topics[0]!.sample_indexes, [0, 1]);
  });

  it('uses an inclusive UTC window and rejects bad calendar dates and ambiguous timestamps', async () => {
    const o = await echo(['2026-02-28', '2026-03-01T01:00:00+08:00', '2026-02-29', '2026-03-01',
      '2026-02-28T12:00:00', undefined].map((published_at, i) => ({
      ...post('channel-' + i, 'wobble ' + i), published_at,
    })), { window: { from: '2026-02-28', to: '2026-02-28' } });
    assert.equal(o.summary.outside_window, 1);
    assert.equal(o.summary.undated_excluded, 3);
    assert.equal(o.topics[0]!.matched_items_count, 2);
    assert.equal(Topics.safeParse({ items: [post('x', 'aa')], window: { from: '2026-02-30', to: '2026-03-05' } }).success, false);
  });

  it('does not turn isolated viral reach into a shortlist and honors per-platform repetition', async () => {
    const items = [post('x', 'wobble thread'), post('twitter.com', 'shaky test'), post('reddit', 'wobble returns'),
      { ...post('youtube', 'viral clip'), engagement: 1e9 }];
    const options = { topics: [...topics, { label: 'Hype', aliases: ['viral'] }], min_items_per_platform: 2 };
    const first = await echo(items, options);
    assert.equal(first.decision.action, 'EXPAND_SAMPLE');
    assert.equal(first.topics[0]!.classification, 'BELOW_THRESHOLD');
    const more = await echo([...items, post('reddit', 'shaky again')], options);
    assert.equal(more.decision.action, 'SHORTLIST_FOR_RESEARCH');
    assert.deepEqual(more.decision.supporting_platforms, ['reddit', 'x']);
    assert.deepEqual(more.decision.evidence_item_indexes, [0, 1, 2, 4]);
    assert.equal(more.decision.repeated_platforms, 2);
    assert.equal(more.topics[1]!.classification, 'SINGLE_PLATFORM_ECHO');
  });

  it('finds recurring phrases automatically and rejects competing live modes and topic ID collisions', async () => {
    const results = await echo([post('reddit', 'dock thermal throttling on battery'),
      post('youtube', 'testing thermal throttling in aluminum hubs')], { topics: undefined });
    assert.equal(results.topics[0]!.label, 'thermal throttling');
    for (const data of [
      { live_social_query: 'draft', live_reddit_query: 'draft' },
      { live_social_query: 'draft', topics: [...topics, { ...topics[0], topic_id: 'topic-1' }] },
      { items: [post('x', 'aa')], topics: [{ label: 'bad', aliases: ['--'] }] },
    ]) assert.equal(Topics.safeParse(data).success, false);
  });

  it('does not rediscover the search itself, including joined hashtags and simple plurals', async () => {
    const seed = ['Standing Desk', '#StandingDesk', 'standing desks', 'standing-desk'];
    const posts = seed.map((word, i) => ({
      ...post(i < 2 ? 'reddit' : 'youtube', word + ' ' + i, 'author-' + i), engagement: 1,
    }));
    const service = new CrossPlatformTopicEchoService({ samples: { social: async () => posts } });
    const search = { live_social_query: 'Standing Desk' };
    const automatic = await service.analyze(Topics.parse(search));
    assert.equal(automatic.output.decision.action, 'NO_MATCH');
    assert.deepEqual(automatic.output.topics, []);
    for (const row of posts) row.title += ' motor noise';
    const issue = await service.analyze(Topics.parse(search));
    assert.equal(issue.output.decision.topic_id, 'auto-motor noise');
    assert.equal(issue.output.decision.action, 'SHORTLIST_FOR_RESEARCH');
    assert.deepEqual(issue.output.topics.map(t => t.label), ['motor noise']);
    const explicit = await service.analyze(Topics.parse({
      ...search, topics: [{ label: 'Category', aliases: ['standing desk', 'standingdesk', 'standing desks'] }],
    }));
    assert.equal(explicit.output.topics[0]!.matched_items_count, 4);
  });

  it('keeps the actual Chinese issue while removing the segmented product name from automatic topics', async () => {
    const result = await echo([
      post('小红书', '透明卡套边缘磨损'), post('B站', '透明卡套出现磨损'),
      post('小红书', '透明卡套磨损处理'), post('B站', '透明卡套磨损复测'),
    ], { topics: undefined, anchor_terms: ['透明卡套'] });
    assert.deepEqual(result.topics.map(t => t.label), ['磨损']);
    assert.equal(result.decision.action, 'SHORTLIST_FOR_RESEARCH');
  });

  it('recognizes adjacent Han characters without manufacturing issues across punctuation or fields', async () => {
    for (const [product, issue] of [['手办', '掉漆'], ['卡套', '开裂'], ['升降桌', '晃动']] as const) {
      const items = ['01', '02', '03', '04'].map((n, i) => post(i < 2 ? '小红书' : 'B站', product + issue + ' ' + n));
      const result = await echo([
        ...items, post('抖音', product + issue[0] + '，' + issue[1] + ' 05'),
        { ...post('微博', product + issue[0]), snippet: issue[1] + ' 06' },
      ], { topics: undefined, anchor_terms: [product] });
      assert.deepEqual(result.topics.map(t => t.label), [issue]);
      assert.deepEqual(result.decision.evidence_item_indexes, [0, 1, 2, 3]);
      assert.deepEqual(result.decision.supporting_platforms, ['bilibili', 'xiaohongshu']);
    }
  });

  it('prefers a representative repeated phrase, but keeps the broader topic when the phrase lacks support', async () => {
    const posts = [post('reddit', 'battery swelling in phones'), post('youtube', 'battery swelling near edge'),
      post('reddit', 'battery swelling cases'), post('youtube', 'battery swelling comparison'),
      post('reddit', 'battery swap'), post('youtube', 'battery stock')];
    const specific = await echo(posts, { topics: undefined });
    assert.equal(specific.decision.topic_id, 'auto-battery swelling');
    assert.deepEqual(specific.decision.evidence_item_indexes, [0, 1, 2, 3]);
    assert.equal(specific.topics.some(t => t.label === 'battery'), false);
    const thin = await echo(posts.filter((_, i) => i !== 3), { topics: undefined });
    assert.equal(thin.decision.topic_id, 'auto-battery');
    const wider = await echo([...posts, post('news', 'battery shipment')], { topics: undefined });
    assert.equal(wider.decision.topic_id, 'auto-battery');
  });

  it('discovers repeated independent reports before cutting a list dominated by one prolific author', async () => {
    const noisy = 'camera monitor jacket curtain soundproof sticker waterplant stormcloud dolphins blanket travel mug summer market';
    const items = ['blog', 'reddit', 'youtube'].map((p, i) => post(p, noisy + ' ' + i, 'shared'))
      .concat([post('reddit', 'thermal throttling on battery', 'a'), post('reddit', 'confirm thermal throttling', 'b'),
        post('youtube', 'charging causes thermal throttling', 'c'), post('youtube', 'thermal throttling again', 'd')]);
    const out = await echo(items, { topics: undefined, min_items_per_platform: 2 });
    assert.equal(out.decision.action, 'SHORTLIST_FOR_RESEARCH');
    assert.equal(out.topics[0]!.label, 'thermal throttling');
    assert.equal(out.topics[0]!.matched_items_count, 4);
    assert.deepEqual(out.decision.evidence_item_indexes, [3, 4, 5, 6]);
    const reversed = await echo(items.reverse(), { topics: undefined, min_items_per_platform: 2 });
    assert.equal(reversed.decision.topic_id, out.decision.topic_id);
  });
});

describe('Batch response budgets', () => {
  it('keeps every vote, both samples and the selected page across 105 comparisons', async () => {
    const queries = Array.from({ length: 15 }, (_, i) => {
      const links = Array.from({ length: 5 }, (_, j) => 'https://shop.example.org/' + i + '/' + j + '商'.repeat(145));
      return { keyword: '关键词' + i + '大'.repeat(145), urls: links, comparison_urls: links };
    });
    const request = { site_domain: 'example.org' };
    const result = await serp(queries, request);
    const expanded = await serp(queries, { ...request, response_detail: 'full' });
    assert.ok(byteLength(result) <= 12288);
    assert.ok(byteLength(expanded) > 12288);
    assert.deepEqual(result.summary, expanded.summary);
    assert.equal(result.meta.input_references, true);
    assert.equal(result.meta.compacted, true);
    const table = result.compact_pairs!;
    assert.equal(table.rows.length, 105);
    assert.equal(expanded.pairwise_matrix.length, 105);
    for (const [i, row] of table.rows.entries()) {
      const observed = expanded.pairwise_matrix[i]!;
      assert.equal(queries[row[0]!]!.keyword, observed.keyword_a);
      assert.equal(queries[row[1]!]!.keyword, observed.keyword_b);
      assert.deepEqual(row.slice(2, 9), [observed.valid_urls_a, observed.valid_urls_b, observed.shared_exact_urls_count,
        observed.exact_url_jaccard, observed.host_jaccard, observed.top3_shared, observed.comparison_jaccard]);
      assert.equal(table.recommendations[row[9]!], observed.recommendation);
      assert.equal(table.reasons[row[10]!], observed.reason);
      assert.deepEqual(row.slice(11), [observed.comparison_shared_exact_urls_count, observed.comparison_top3_shared]);
    }
    for (const group of result.clusters) {
      const i = Number(group.recommended_primary_keyword.split('/')[2]);
      assert.equal(group.site_match!.candidate_url, '#/queries/' + i + '/urls/0');
    }
  });

  it('retains 20 topic decisions and all 2,400 per-platform counts without repeating long labels', async () => {
    const keys = Array.from({ length: 20 }, (_, i) => ({ topic_id: '项'.repeat(45) + i, label: '测'.repeat(90) + i, aliases: ['word' + i] }));
    const items = Array.from({ length: 120 }, (_, i) => ({ platform: '平台'.repeat(17) + i, title: 'case ' + i,
      author_key: 'key' + i, snippet: keys.filter((_, k) => (i + k) % 3 !== 0).map(t => t.aliases[0]).join(' ') }));
    const result = await echo(items, { topics: keys });
    const expanded = await echo(items, { topics: keys, response_detail: 'full' });
    assert.ok(byteLength(result) <= 12288);
    assert.ok(byteLength(expanded) > 12288);
    assert.equal(result.decision.action, expanded.decision.action);
    assert.equal(result.decision.topic_id, expanded.decision.topic_id);
    const table = result.compact_topics!;
    assert.equal(table.rows.length, 20);
    assert.equal(expanded.topics.length, 20);
    assert.deepEqual(result.summary.distinct_platforms.map(name => items[Number(name.split('/')[2])]!.platform),
      expanded.summary.distinct_platforms);
    const labels = expanded.summary.distinct_platforms;
    assert.deepEqual(result.decision.supporting_platform_indexes!.map(i => labels[i]), expanded.decision.supporting_platforms);
    for (const [i, row] of table.rows.entries()) {
      const expected = expanded.topics[i]!;
      assert.equal(keys[row[0]!]!.topic_id, expected.topic_id);
      assert.equal(table.classifications[row[1]!], expected.classification);
      assert.deepEqual(row.slice(2), [expected.platform_count, expected.qualifying_platforms, expected.repeated_platforms,
        expected.matched_items_count, expected.weighted_echo_score, expected.distinct_known_authors, 0, 0]);
      assert.deepEqual(table.sample_indexes[i], expected.sample_indexes);
      assert.deepEqual(table.platform_counts[i], labels.map(p => expected.per_platform_counts[p] ?? 0));
    }
  });
});

type Spec = Parameters<MarketGateway['runMonidRest']>[0];
const complete = (output: unknown, spec: Pick<Spec, 'provider' | 'endpoint'> = { provider: 'tinyfish', endpoint: '/free/search' }) => ({
  ok: true, status: 'COMPLETED', output, totalCostUsd: 0,
  attempts: [{ provider: spec.provider, endpoint: spec.endpoint, status: 'COMPLETED', runId: 'run-1',
    unresolved: false, costUsd: 0, budgetChargedUsd: 0 }],
});
const source = (runMonidRest: MarketGateway['runMonidRest']) => marketSamples({
  createCircuitBreaker: () => ({}),
  createBudgetGuard: usd => { assert.equal(usd, 0); return {}; },
  runMonidRest,
}, 'unit-test-dedicated-key');

describe('Opt-in market sources and failure semantics', () => {
  it('lets the host replace a bundle with separately authorized sources and refuses a platform outside that list', async () => {
    const run = (socialPlatforms: string[]) => new CrossPlatformTopicEchoService({ samples: {
      socialPlatforms, social: async (...args) => {
        assert.deepEqual(args, ['desk']);
        return ['Hacker News', 'bsky.app'].map((platform, i) =>
          ({ ...post(platform, 'private-upstream wobble ' + i, 'key' + i), engagement: 0 }));
      },
    } }).analyze(Topics.parse({ live_social_query: 'desk', topics, items: [post('other', 'private input')] }));
    const { output } = await run(['hn', 'bluesky']);
    assert.equal(output.meta.live_source, 'host_social');
    assert.equal(output.meta.live_reddit_used, false);
    assert.deepEqual(output.meta.live_counts, { hackernews: 1, bluesky: 1 });
    assert.doesNotMatch(JSON.stringify(output), /private-upstream|key0/);
    for (const platforms of [[], ['hn'], ['hn', 'hackernews'], ['hn', 'bluesky', 'x', 'fb']]) {
      await assert.rejects(run(platforms), { httpStatus: 503 });
    }
    assert.equal(Topics.safeParse({ live_social_query: 'desk', socialPlatforms: ['hn'] }).success, false);
  });

  it('rejects ambiguous ranking positions from an otherwise settled search', async () => {
    const samples = source(async () => complete({ query: 'A', results: urls('ab').map(url => ({ position: 1, url })) }));
    await assert.rejects(samples.web(['A'], 'US', 'en'), /Ambiguous ranks/);
  });

  it('activates only the providers the host explicitly selects, independent of API key availability', () => {
    const env = { INTEL_MONID_GATEWAY_PATH: '/host/gateway.mjs', INTEL_MONID_API_KEY: 'test' };
    const configure = (INTEL_MONID_SOURCES: string) => configuredMarketSamples({ ...env, INTEL_MONID_SOURCES });
    assert.equal(configuredMarketSamples(env), undefined);
    assert.equal(configure('unknown'), undefined);
    assert.equal(configure('tinyfish')?.webSource, 'TINYFISH_WEB');
    assert.equal(configure('tinyfish')?.social, undefined);
    assert.equal(configure('sft')?.socialSource, 'monid_sft');
    assert.equal(configure('sft')?.web, undefined);
    const both = configure('tinyfish, sft');
    assert.ok(both?.web && both.social);
    assert.equal(configuredMarketSamples({ ...env, INTEL_MONID_SOURCES: 'sft', INTEL_MONID_GATEWAY_PATH: './unsafe' }), undefined);
  });

  it('distinguishes configured host samples from Monid and bounds the replacement sources', async () => {
    const input = Serp.parse({ queries: pair, web_check: web });
    const webService = (results: string[][]) => new SerpIntentOverlapService({ web: async () => results });
    const webResult = await webService(pair.map(q => q.urls)).analyze(input);
    assert.equal(webResult.output.decision.comparison_source, 'HOST_WEB');
    for (const invalid of [['ftp://example.org/list'], Array(21).fill('https://example.org/item')]) {
      await assert.rejects(webService([invalid, invalid]).analyze(input), { httpStatus: 503 });
    }
    const message = { platform: 'reddit', title: 'wobble in a test', engagement: 1 };
    const social = (n: number) => new CrossPlatformTopicEchoService({ samples: {
      social: async () => Array(n).fill(message),
    } }).analyze(Topics.parse({ live_social_query: 'desk', topics }));
    assert.equal((await social(1)).output.meta.live_source, 'host_social');
    await assert.rejects(social(11), { httpStatus: 503 });
  });

  it('does not trust a zero total when the underlying run reports a different provider, endpoint or debit', async () => {
    const run = complete({ query: 'A', results: [{ position: 1, url: urls('a')[0] }] });
    for (const patch of [{ runId: '' }, { costUsd: 1 }, { budgetChargedUsd: 1 }, { status: 'PROCESSING' },
      { provider: 'sft' as const }, { endpoint: '/other' }]) {
      const wrong = source(async () => ({ ...run, attempts: [{ ...run.attempts[0]!, ...patch }] }));
      await assert.rejects(wrong.web(['A'], 'US', 'en'), /Unverified source/);
    }
  });

  it('never calls an upstream unless requested and fails closed if the host did not configure it', async () => {
    const offline = new SerpIntentOverlapService();
    const social = new CrossPlatformTopicEchoService({ fetcher: async () => { throw Error('unexpected'); } });
    assert.equal((await offline.analyze(Serp.parse({ queries: pair }))).output.decision.comparison_used, false);
    await assert.rejects(offline.analyze(Serp.parse({ queries: pair, web_check: web })), { httpStatus: 503, code: 'WEB_CHECK_UNAVAILABLE' });
    await assert.rejects(social.analyze(Topics.parse({ live_social_query: 'table' })), { httpStatus: 503, code: 'SOCIAL_SEARCH_UNAVAILABLE' });
  });

  it('sends only keyword and locale to the selected web endpoint and sorts results by rank', async () => {
    const sent: Spec[] = [];
    const samples = source(async (spec, options) => {
      sent.push(spec);
      assert.equal(options.authorizedMaxCostUsd, 0);
      assert.equal(options.historyDir, false);
      assert.equal(spec.maxCost, 0);
      if (!('queryParams' in spec.input)) throw Error('unexpected mode');
      return complete({ query: spec.input.queryParams.query,
        results: urls('abcde').map((url, i) => ({ position: i + 1, url })).reverse() });
    });
    const result = await new SerpIntentOverlapService(samples).analyze(Serp.parse({ queries: pair, site_domain: 'private.example', web_check: web }));
    assert.equal(result.output.decision.comparison_source, 'TINYFISH_WEB');
    assert.equal(result.output.pairwise_matrix[0]!.comparison_jaccard, 1);
    assert.equal(sent.length, 2);
    assert.deepEqual(sent.map(s => s.input), ['A', 'B'].map(query => ({ queryParams: { query, location: 'US', language: 'en' } })));
    assert.ok(sent.every(s => s.provider === 'tinyfish' && s.endpoint === '/free/search'));
    assert.deepEqual(await samples.web(['a'], 'US', 'en'), [urls('abcde')]);
  });

  it('bounds a live search to three free calls and never echoes upstream post text or user profiles', async () => {
    const sent: Spec[] = [];
    const samples = source(async (spec, options) => {
      sent.push(spec);
      assert.equal(options.authorizedMaxCostUsd, 0);
      assert.equal(spec.maxCost, 0);
      const name = spec.endpoint.split('/')[2]!;
      return complete({ query: 'desk', [name === 'reddit' ? 'posts' : 'videos']: [
        { id: 'id-1', title: name + ' private-title wobble', text: 'private-text', author: { name: 'private-name' } },
      ] }, spec);
    });
    const result = await new CrossPlatformTopicEchoService({ samples }).analyze(Topics.parse({
      topics, live_social_query: 'desk', items: [post('forum', 'supplied wobble title')],
    }));
    assert.equal(result.upstreamCostUsd, 0);
    assert.deepEqual(sent.map(r => r.endpoint), ['/free/reddit/search', '/free/youtube/search', '/free/tiktok/search']);
    for (const spec of sent) {
      assert.equal(spec.provider, 'sft');
      assert.deepEqual(spec.input, { body: { query: 'desk', limit: 10 } });
    }
    assert.deepEqual(result.output.meta.live_counts, { reddit: 1, youtube: 1, tiktok: 1 });
    assert.equal(result.output.topics[0]!.matched_items_count, 4);
    assert.deepEqual(result.output.topics[0]!.sample_indexes, [0]);
    assert.doesNotMatch(JSON.stringify(result.output), /private-|dedicated-key/);
  });

  it('counts a source account once per platform, keeping caller keys and public sources independent', async () => {
    const samples = source(async spec => {
      const name = spec.endpoint.split('/')[2]!;
      return complete({ query: 'desk', [name === 'reddit' ? 'posts' : 'videos']: [1, 2].map(i => ({
        id: String(i), title: name + ' wobble test ' + i, text: '@privateaccount',
        ...(name === 'youtube' ? { channel: { id: 'private-id', name: 'other' + i } } :
          { author: { handle: i === 1 ? '@PrivateAccount' : 'privateaccount', displayName: 'alias' + i } }),
      })) }, spec);
    });
    const service = new CrossPlatformTopicEchoService({ samples });
    const { output } = await service.analyze(Topics.parse({
      topics, live_social_query: 'desk', items: [post('blog', 'caller wobble case', 'reddit:1')],
    }));
    assert.deepEqual(output.topics[0]!.per_platform_counts, { reddit: 1, tiktok: 1, youtube: 1, blog: 1 });
    assert.equal(output.topics[0]!.shared_author_items_excluded, 3);
    assert.equal(output.topics[0]!.distinct_known_authors, 4);
    assert.equal(output.decision.action, 'VERIFY_REPETITION');
    assert.equal(output.meta.live_source, 'monid_sft');
    assert.doesNotMatch(JSON.stringify(output), /private|alias[12]|other[12]/i);
    const automatic = await service.analyze(Topics.parse({ live_social_query: 'desk' }));
    assert.doesNotMatch(JSON.stringify(automatic.output), /privateaccount/i);
  });

  it('does not infer identities from display names, anonymous placeholders or case-folded channel IDs', async () => {
    const samples = source(async spec => {
      const name = spec.endpoint.split('/')[2]!;
      return complete({ query: 'desk', [name === 'reddit' ? 'posts' : 'videos']: ['A', 'a'].map(i => ({
        id: i, title: name + ' wobble ' + (i === 'A' ? 'first' : 'second'),
        ...(name === 'youtube' ? { channel: { id: 'id-' + i } } :
          { author: { handle: name === 'reddit' ? '[deleted]' : null, displayName: 'Anonymous' } }),
      })) }, spec);
    });
    const { output } = await new CrossPlatformTopicEchoService({ samples }).analyze(Topics.parse({ topics, live_social_query: 'desk' }));
    assert.equal(output.topics[0]!.distinct_known_authors, 2);
    assert.equal(output.topics[0]!.unknown_author_items, 4);
    assert.equal(output.topics[0]!.matched_items_count, 6);
  });

  it('restricts direct Reddit to an authorized source, never forwards a query to another provider', async () => {
    const input = Topics.parse({ topics, live_reddit_query: 'desk &sort=new' });
    let calls = 0;
    const samples = { async social() { calls++; return []; } };
    await assert.rejects(new CrossPlatformTopicEchoService({ samples }).analyze(input),
      { httpStatus: 503, code: 'REDDIT_SEARCH_UNAVAILABLE' });
    const fetcher = async (url: string) => {
      const u = new URL(url);
      assert.equal(u.origin + u.pathname, 'https://oauth.reddit.com/search');
      assert.equal(u.searchParams.get('q'), 'desk &sort=new');
      assert.equal(u.searchParams.get('sort'), 'relevance');
      assert.equal(u.searchParams.get('limit'), '25');
      return { ok: true, status: 200, contentType: 'application/json', truncated: false, finalUrl: url,
        bodyText: JSON.stringify({ data: { children: [1, 2].map(i => ({
          data: { id: 'x' + i, author: 'private', title: 'private wobble ' + i },
        })) } }) };
    };
    const result = await new CrossPlatformTopicEchoService({ samples, fetcher }).analyze(input);
    assert.equal(result.output.meta.live_source, 'host_reddit');
    assert.equal(result.output.topics[0]!.matched_items_count, 1);
    assert.equal(result.output.topics[0]!.shared_author_items_excluded, 1);
    assert.equal(calls, 0);
    assert.doesNotMatch(JSON.stringify(result.output), /private/i);
  });

  it('rejects unknown settlement, billed attempts, extra results, mismatched searches and missing providers without fallback', async () => {
    const webPage = { query: 'A', results: [{ position: 1, url: urls('a')[0] }] };
    for (const run of [
      { ...complete(webPage), attempts: [{ unresolved: true }] },
      { ...complete(webPage), status: 'PROCESSING' },
      { ...complete(webPage), totalCostUsd: 0.001 },
      { ...complete(webPage), attempts: [{ unresolved: false }, { unresolved: false }] },
      complete({ ...webPage, query: 'other' }),
      complete({ ...webPage, results: Array(21).fill(webPage.results[0]) }),
    ]) {
      await assert.rejects(source(async () => run).web(['A'], 'US', 'en'));
    }
    let calls = 0;
    const samples = source(async spec => {
      calls++;
      if (spec.endpoint.includes('youtube')) throw Error('connection lost');
      return complete({ query: 'desk', posts: [{ id: 'a', title: 'wobble' }], videos: [{ id: 'b', title: 'shaky' }] }, spec);
    });
    await assert.rejects(new CrossPlatformTopicEchoService({ samples }).analyze(Topics.parse({
      live_social_query: 'desk', items: [post('caller', 'some wobble')],
    })), { httpStatus: 503, code: 'UPSTREAM_UNAVAILABLE' });
    assert.equal(calls, 3);
  });

  it('limits in-flight requests, releases all slots after failure and rejects cross-origin download links', async () => {
    let release!: () => void;
    const latch = new Promise<void>(resolve => { release = resolve; });
    const samples = source(async (_spec, options) => {
      const fetchImpl = options.fetchImpl as typeof fetch;
      await assert.rejects(fetchImpl('https://untrusted.example.org/payload'), /Unexpected source/);
      await latch;
      return complete({ query: 'desk', posts: [], videos: [] }, _spec);
    });
    const first = Array.from({ length: 4 }, () => samples.social('desk'));
    await assert.rejects(samples.social('desk'), /capacity/);
    release();
    await Promise.all(first);
    await assert.rejects(samples.web(['a', 'b', 'c', 'd', 'e'], 'US', 'en'), /capacity/);
    await assert.rejects(samples.web(['b'], 'US', 'en'));
    assert.deepEqual(await samples.social('desk'), []);
  });
});
