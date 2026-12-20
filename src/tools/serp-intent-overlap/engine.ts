import { normalizePublicDomain } from '../../core/safe-http.js';
import { canonicalizeComparisonUrl, round4 } from '../../core/text-extract.js';
import type {
  SerpIntentCluster,
  SerpIntentOverlapInput,
  SerpIntentOverlapOutput,
  SerpPairwiseComparison,
} from './schema.js';

export const SERP_INTENT_OVERLAP_RULES_VERSION = '2026-12-serp-intent-overlap-v1.2';

// Some exports use Google /url links. Decode one explicit landing page
// offline and discard ambiguous wrappers without following any redirect.
export function organicResult(raw: string) {
  const link = URL.parse(raw);
  if (!link || !/^https?:$/.test(link.protocol) || link.username || link.password) return null;
  if (link.port || !/^(?:www\.)?google\.com$/.test(link.hostname) || link.pathname !== '/url') {
    return canonicalizeComparisonUrl(raw);
  }
  const targets = [...link.searchParams.getAll('url'), ...link.searchParams.getAll('q')];
  if (targets.length !== 1 || !/^https?:\/\//i.test(targets[0]!)) return null;
  const page = canonicalizeComparisonUrl(targets[0]!);
  return page?.host === 'google.com' && page.path === '/url' ? null : page;
}

function sample(urls: string[], domain?: string | null) {
  const ranks = new Map<string, number>();
  const external = new Map<string, number>();
  const hosts = new Set<string>();
  let stripped = 0;
  for (const url of urls) {
    const item = organicResult(url);
    if (!item) continue;
    stripped += item.strippedParams.length;
    if (!ranks.has(item.canonicalUrl)) ranks.set(item.canonicalUrl, ranks.size + 1);
    if (domain && item.host !== domain && !item.host.endsWith('.' + domain) && !external.has(item.canonicalUrl)) {
      external.set(item.canonicalUrl, external.size + 1);
    }
    hosts.add(item.host);
  }
  return { ranks, hosts, stripped, external };
}

function vote(a: Map<string, number>, b: Map<string, number>, input: SerpIntentOverlapInput, depth = Infinity) {
  const shared = [...a.keys()].filter(url => a.get(url)! <= depth && b.has(url) && b.get(url)! <= depth);
  const top3 = shared.filter(url => a.get(url)! <= 3 && b.get(url)! <= 3).length;
  // Compare the unrounded fraction. Rounding before a threshold can change the decision.
  const ratio = shared.length / Math.max(1, Math.min(a.size, depth) + Math.min(b.size, depth) - shared.length);
  const enough = Math.min(a.size, b.size) >= input.min_urls_per_query;
  const merge = ratio >= input.merge_threshold;
  const split = ratio <= input.split_threshold;
  const rankConflict = (merge && top3 === 0 && Math.min(a.size, b.size) >= 3) ||
    (split && top3 >= 2);
  const recommendation: SerpPairwiseComparison['recommendation'] =
    !enough ? 'INSUFFICIENT_SAMPLE' : rankConflict ? 'MANUAL_REVIEW_HYBRID_INTENT'
      : merge ? 'MERGE_INTO_ONE_PAGE' : split ? 'SPLIT_SEPARATE_PAGES' : 'MANUAL_REVIEW_HYBRID_INTENT';
  return { shared, top3, ratio, enough, rankConflict, recommendation };
}

// Keep the reported measurements intact. A sensitivity check can only veto a
// decision. It cannot turn ambiguous or insufficient evidence into a go-ahead.
function compare(a: ReturnType<typeof sample>, b: ReturnType<typeof sample>, input: SerpIntentOverlapInput) {
  const result = vote(a.ranks, b.ranks, input);
  let reason: SerpPairwiseComparison['reason'] = result.rankConflict ? 'TOP_RESULTS_DISAGREE' : 'URL_OVERLAP';
  if (result.enough && result.recommendation !== 'MANUAL_REVIEW_HYBRID_INTENT') {
    const depth = Math.min(a.ranks.size, b.ranks.size);
    // An extra tail can dilute the score into a false split. A real shared
    // URL below the cutoff still counts as evidence in favor of one page.
    if (result.recommendation === 'SPLIT_SEPARATE_PAGES' && a.ranks.size !== b.ranks.size &&
        vote(a.ranks, b.ranks, input, depth).recommendation !== result.recommendation) {
      reason = 'DEPTH_SENSITIVE';
      result.recommendation = 'MANUAL_REVIEW_HYBRID_INTENT';
    } else if (input.site_domain && (a.ranks.size !== a.external.size || b.ranks.size !== b.external.size) &&
        Math.min(a.external.size, b.external.size) >= input.min_urls_per_query &&
        vote(a.external, b.external, input).recommendation !== result.recommendation) {
      reason = 'OWN_SITE_SENSITIVE';
      result.recommendation = 'MANUAL_REVIEW_HYBRID_INTENT';
    }
  }
  return { ...result, reason };
}

const bitIndex = (bit: number) => 31 - Math.clz32(bit);

// Exact minimum clique partition for at most 15 keywords. Every keyword on the
// same page must have a merge vote with every other member. Among equally small
// partitions prefer the largest total within-page overlap, then a stable tie.
function partition(neighbors: number[], weights: number[][], mask: number): number[][] {
  const size = 1 << neighbors.length;
  const clique = new Uint8Array(size);
  const support = new Float64Array(size);
  const pages = new Uint8Array(size);
  const best = new Float64Array(size);
  const choice = new Uint16Array(size);
  clique[0] = 1;
  for (let bits = 1; bits <= mask; bits++) {
    if ((bits & mask) !== bits) continue;
    const first = bits & -bits;
    const rest = bits ^ first;
    const i = bitIndex(first);
    if (!clique[rest] || (neighbors[i]! & rest) !== rest) continue;
    clique[bits] = 1;
    let score = support[rest]!;
    for (let left = rest; left; left &= left - 1) score += weights[i]![bitIndex(left & -left)]!;
    support[bits] = score;
  }
  function plan(bits: number): number {
    if (!bits || pages[bits]) return pages[bits]!;
    if (clique[bits]) {
      choice[bits] = bits;
      best[bits] = support[bits]!;
      return pages[bits] = 1;
    }
    const pivot = bits & -bits;
    const pool = bits & neighbors[bitIndex(pivot)]!;
    let minimum = Infinity;
    for (let more = pool; ; more = (more - 1) & pool) {
      const group = pivot | more;
      if (clique[group]) {
        const rest = bits ^ group;
        const count = 1 + plan(rest);
        const score = support[group]! + best[rest]!;
        if (count < minimum || (count === minimum && score > best[bits]! + 1e-10)) {
          minimum = count;
          choice[bits] = group;
          best[bits] = score;
        }
      }
      if (!more) break;
    }
    return pages[bits] = minimum;
  }
  plan(mask);
  const groups: number[][] = [];
  for (let remaining = mask; remaining; remaining ^= choice[remaining]!) {
    const members: number[] = [];
    for (let set = choice[remaining]!; set; set &= set - 1) members.push(bitIndex(set & -set));
    groups.push(members);
  }
  return groups;
}

function siteCandidate(samples: ReturnType<typeof sample>[], domain: string) {
  const ranked = new Map<string, { hits: number; score: number; best: number }>();
  for (const s of samples) {
    for (const [url, rank] of s.ranks) {
      const host = new URL(url).hostname;
      if (host !== domain && !host.endsWith('.' + domain)) continue;
      const row = ranked.get(url) ?? { hits: 0, score: 0, best: rank };
      row.hits++;
      row.score += 1 / rank;
      row.best = Math.min(row.best, rank);
      ranked.set(url, row);
    }
  }
  const [winner, ...others] = [...ranked].sort(([a, x], [b, y]) => y.hits - x.hits ||
    (Math.abs(x.score - y.score) > 1e-10 ? y.score - x.score : a.localeCompare(b, 'en')));
  if (!winner) return;
  return {
    candidate_url: winner[0], keywords_covered: winner[1].hits, best_rank: winner[1].best, competing_urls: others.length,
    selection_tied: others.some(([, r]) => r.hits === winner[1].hits && Math.abs(r.score - winner[1].score) < 1e-10),
    ...(others.length && { competing_pages: others.slice(0, 3).map(([url, r]) =>
      ({ url, keywords_covered: r.hits, best_rank: r.best })) }),
  };
}

type SiteEvidence = NonNullable<SerpIntentOverlapOutput['decision']['site_evidence']>;

function auditTargets(input: SerpIntentOverlapInput, clusters: SerpIntentCluster[], domain: string,
                      comparisons: Map<string, ReturnType<typeof sample>>) {
  const audit: SiteEvidence = { tied_clusters: [], changed_target_clusters: [], shared_target_clusters: [] };
  const targets = new Map<string, string>();
  const owners = new Map<string, number[]>();
  clusters.forEach(({ site_match: first, keywords }, i) => {
    const url = first?.candidate_url;
    if (url) {
      owners.set(url, [...(owners.get(url) ?? []), i]);
      for (const keyword of keywords) targets.set(keyword, url);
    }
    const other = comparisons.size ? siteCandidate(keywords.map(k => comparisons.get(k)!), domain) : undefined;
    if (first?.selection_tied || other?.selection_tied) audit.tied_clusters.push(i);
    if (comparisons.size && url !== other?.candidate_url) {
      audit.changed_target_clusters.push(i);
      if (!input.web_check) {
        let source: number[] | null = null;
        if (other) {
          for (const [q, query] of input.queries.entries()) {
            if (!keywords.includes(query.keyword)) continue;
            const j = query.comparison_urls!.findIndex(raw => organicResult(raw)?.canonicalUrl === other.candidate_url);
            if (j >= 0) { source = [q, j]; break; }
          }
        }
        (audit.comparison_target_rows ??= []).push(source);
      }
    }
  });
  audit.shared_target_clusters = [...owners.values()].filter(list => list.length > 1).flat().sort((a, b) => a - b);
  if (input.queries[0]?.search_performance) {
    const traffic: NonNullable<SiteEvidence['performance']> = {
      target_clicks: [], other_clicks: [], leading_page_indexes: [], conflicting_queries: [], inconclusive_queries: [],
    };
    input.queries.forEach(({ keyword, search_performance: pages }, i) => {
      const url = targets.get(keyword);
      let total = 0, max = 0, leader: number | null = null, target: number | null = null;
      pages!.forEach(({ page, clicks }, j) => {
        if (canonicalizeComparisonUrl(page)!.canonicalUrl === url) target = j;
        total += clicks;
        if (clicks > max) { max = clicks; leader = j; }
        else if (clicks === max) leader = null;
      });
      traffic.leading_page_indexes.push(leader);
      traffic.target_clicks.push(target === null ? null : pages![target]!.clicks);
      traffic.other_clicks.push(!url || !pages!.length ? null : total - (traffic.target_clicks[i] ?? 0));
      // A truncated export can omit the target even if it received clicks.
      if (target === null || leader === null) traffic.inconclusive_queries.push(i);
      else if (leader !== target) traffic.conflicting_queries.push(i);
    });
    audit.performance = traffic;
  }
  return audit;
}

export function analyzeSerpIntentOverlap(input: SerpIntentOverlapInput, latencyMs: number): SerpIntentOverlapOutput {
  const domain = input.site_domain && normalizePublicDomain(input.site_domain);
  const rows = input.queries.map(q => ({
    keyword: q.keyword, current: sample(q.urls, domain), second: q.comparison_urls ? sample(q.comparison_urls, domain) : null,
  }));
  const n = rows.length;
  const sorted = rows.map((r, i) => ({ name: r.keyword, i })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const order = new Map(sorted.map((row, i) => [row.i, i]));
  const neighbors = new Array<number>(n).fill(0);
  const scores = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const pairwise: SerpPairwiseComparison[] = [];
  const uncertain = new Set<string>();
  const held = new Set<string>();
  let eligible = 0;
  let merge = 0, review = 0, split = 0, abstained = 0, unstable = 0;
  rows.forEach((r, i) => {
    if (Math.min(r.current.ranks.size, r.second?.ranks.size ?? Infinity) < input.min_urls_per_query) held.add(r.keyword);
    else eligible |= 1 << order.get(i)!;
  });

  for (let i = 0; i < n; i++) {
    const a = rows[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = rows[j]!;
      const first = compare(a.current, b.current, input);
      const second = a.second && b.second ? compare(a.second, b.second, input) : null;
      let recommendation = first.recommendation;
      let reason: SerpPairwiseComparison['reason'] = first.reason;
      if (!first.enough || second?.enough === false) {
        reason = 'TOO_FEW_URLS';
        recommendation = 'INSUFFICIENT_SAMPLE';
      } else if (second && first.recommendation !== second.recommendation) {
        reason = [first.reason, second.reason].find(r => r === 'DEPTH_SENSITIVE' || r === 'OWN_SITE_SENSITIVE') ?? 'SAMPLE_DISAGREEMENT';
        recommendation = 'MANUAL_REVIEW_HYBRID_INTENT';
        unstable++;
      } else if (second && reason === 'URL_OVERLAP') reason = second.reason;

      if (recommendation === 'MERGE_INTO_ONE_PAGE') {
        merge++;
        const x = order.get(i)!, y = order.get(j)!;
        neighbors[x] = neighbors[x]! | (1 << y);
        neighbors[y] = neighbors[y]! | (1 << x);
        scores[x]![y] = scores[y]![x] = Math.min(first.ratio, second?.ratio ?? 1);
      } else if (recommendation === 'SPLIT_SEPARATE_PAGES') split++;
      else if (recommendation === 'INSUFFICIENT_SAMPLE') abstained++;
      else { review++; uncertain.add(a.keyword); uncertain.add(b.keyword); }

      const hostHits = [...a.current.hosts].filter(h => b.current.hosts.has(h)).length;
      pairwise.push({
        keyword_a: a.keyword, keyword_b: b.keyword,
        valid_urls_a: a.current.ranks.size, valid_urls_b: b.current.ranks.size,
        shared_exact_urls_count: first.shared.length, exact_url_jaccard: round4(first.ratio),
        host_jaccard: round4(hostHits / Math.max(1, a.current.hosts.size + b.current.hosts.size - hostHits)),
        top3_shared: first.top3, ...(second && { comparison_jaccard: round4(second.ratio),
          comparison_shared_exact_urls_count: second.shared.length, comparison_top3_shared: second.top3 }),
        recommendation, reason,
        shared_urls_sample: first.shared.filter(url => url.length <= 160).slice(0, 3),
      });
    }
  }

  const clusters: SerpIntentCluster[] = [];
  let crossCluster = merge;
  for (const members of partition(neighbors, scores, eligible)) {
    const keys = members.map(i => sorted[i]!.name);
    if (members.length === 1 && (uncertain.has(keys[0]!) || neighbors[members[0]!] || abstained === pairwise.length)) {
      held.add(keys[0]!);
      continue;
    }
    let primary = keys[0]!, best = -1, total = 0, weakest = 1;
    const pairs = members.length * (members.length - 1) / 2;
    crossCluster -= pairs;
    for (const i of members) {
      let support = 0;
      for (const j of members) if (i !== j) {
        const value = scores[i]![j]!;
        support += value;
        weakest = Math.min(weakest, value);
      }
      if (support > best) { primary = sorted[i]!.name; best = support; }
      total += support;
    }
    const site = domain && siteCandidate(members.map(i => rows[sorted[i]!.i]!.current), domain);
    clusters.push({
      cluster_id: 'cluster-' + (clusters.length + 1), recommended_primary_keyword: primary, keywords: keys,
      avg_internal_jaccard: pairs ? round4(total / (pairs * 2)) : 1,
      min_internal_jaccard: round4(weakest),
      page_strategy: pairs ? 'SINGLE_CANONICAL_PAGE' : 'DEDICATED_STANDALONE_PAGE',
      ...(site && { site_match: site }),
    });
  }
  const audit = domain ? auditTargets(input, clusters, domain, new Map(rows.flatMap(r =>
    r.second ? [[r.keyword, r.second] as const] : []))) : undefined;
  const needsReview = review > 0 || crossCluster > 0 || Boolean(audit && (audit.tied_clusters.length ||
    audit.changed_target_clusters.length || audit.shared_target_clusters.length ||
    audit.performance?.conflicting_queries.length || audit.performance?.inconclusive_queries.length));
  return {
    meta: {
      rules_version: SERP_INTENT_OVERLAP_RULES_VERSION, latency_ms: latencyMs, merge_threshold: input.merge_threshold,
      split_threshold: input.split_threshold, min_urls_per_query: input.min_urls_per_query,
      valid_urls_by_query: rows.map(r => r.current.ranks.size),
      ...(rows[0]?.second && { comparison_valid_urls_by_query: rows.map(r => r.second!.ranks.size) }),
      tracking_params_stripped_count: rows.reduce((sum, r) => sum + r.current.stripped + (r.second?.stripped ?? 0), 0),
    },
    verdict: abstained === pairwise.length ? 'INSUFFICIENT_SAMPLE' : needsReview ? 'HYBRID_REVIEW_NEEDED' :
      merge ? 'MERGE_OPPORTUNITIES_FOUND' : 'DISTINCT_INTENTS_SPLIT',
    decision: {
      action: abstained ? 'COLLECT_MORE_RESULTS' : needsReview ? 'REVIEW_BOUNDARIES' : merge ? 'CONSOLIDATE' : 'KEEP_SEPARATE',
      held_keywords: [...held].sort(), cross_cluster_merge_pairs: crossCluster,
      unstable_pairs: unstable, comparison_used: Boolean(rows[0]?.second),
      comparison_source: rows[0]?.second ? 'SUPPLIED' : 'NONE',
      ...(audit && { site_evidence: audit }),
    },
    summary: {
      total_keywords: n, total_pairs_compared: pairwise.length, recommended_page_clusters: clusters.length,
      merge_pairs_count: merge, review_pairs_count: review, split_pairs_count: split, abstained_pairs_count: abstained,
    },
    clusters, pairwise_matrix: pairwise,
  };
}
