import { analyzeSerpIntentOverlap, organicResult } from './engine.js';
import type { MarketSamples } from '../../core/market-samples.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import {
  SerpPairReasonSchema, SerpQuerySetSchema, SerpRecommendationSchema, type SerpIntentOverlapInput, type SerpIntentOverlapOutput,
} from './schema.js';

const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const limit = 12 * 1024;

// In a 15-term batch the same keyword occurs in 14 rows. Store the numeric
// measurements once per pair and reference original queries without renaming them.
function encodeResult(input: SerpIntentOverlapInput, output: SerpIntentOverlapOutput) {
  const bytes = size(output);
  if (bytes <= limit || input.response_detail === 'full') return bytes;
  const index = new Map(input.queries.map((q, i) => [q.keyword, i]));
  const reasons = SerpPairReasonSchema.options;
  const recommendations = SerpRecommendationSchema.options;
  output.compact_pairs = {
    columns: ['query_a_index', 'query_b_index', 'valid_urls_a', 'valid_urls_b', 'shared_exact_urls_count',
      'exact_url_jaccard', 'host_jaccard', 'top3_shared', 'comparison_jaccard', 'recommendation_index', 'reason_index',
      'comparison_shared_exact_urls_count', 'comparison_top3_shared'],
    reasons, recommendations,
    rows: output.pairwise_matrix.map(p => [
      index.get(p.keyword_a)!, index.get(p.keyword_b)!, p.valid_urls_a, p.valid_urls_b, p.shared_exact_urls_count,
      p.exact_url_jaccard, p.host_jaccard, p.top3_shared, p.comparison_jaccard ?? null,
      recommendations.indexOf(p.recommendation), reasons.indexOf(p.reason),
      p.comparison_shared_exact_urls_count ?? null, p.comparison_top3_shared ?? null,
    ]),
  };
  output.pairwise_matrix = [];
  output.meta = { ...output.meta, compacted: true, full_response_bytes: bytes, omitted_fields: ['shared_urls_sample'],
    full_response_hint: 'Set response_detail=full for the expanded pairwise_matrix and URL samples.' };
  const packed = size(output);
  if (packed <= limit) return packed;
  if (output.clusters.some(c => c.site_match?.competing_pages)) {
    output.meta.omitted_fields!.push('site_match.competing_pages');
    for (const group of output.clusters) if (group.site_match) delete group.site_match.competing_pages;
    const withoutSamples = size(output);
    if (withoutSamples <= limit) return withoutSamples;
  }
  output.meta.input_references = true;
  const ref = (name: string) => '#/queries/' + index.get(name) + '/keyword';
  output.decision.held_keywords = output.decision.held_keywords.map(ref);
  for (const group of output.clusters) {
    const site = group.site_match;
    if (site) {
      for (const keyword of group.keywords) {
        const i = index.get(keyword)!;
        const j = input.queries[i]!.urls.findIndex(url => organicResult(url)?.canonicalUrl === site.candidate_url);
        if (j >= 0) {
          site.candidate_url = '#/queries/' + i + '/urls/' + j;
          break;
        }
      }
    }
    group.keywords = group.keywords.map(ref);
    group.recommended_primary_keyword = ref(group.recommended_primary_keyword);
  }
  return size(output);
}

export interface SerpIntentOverlapExecutionResult {
  output: SerpIntentOverlapOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

export class SerpIntentOverlapService {
  constructor(private readonly samples?: Pick<Partial<MarketSamples>, 'web' | 'webSource'>) {}

  async analyze(input: SerpIntentOverlapInput): Promise<SerpIntentOverlapExecutionResult> {
    const start = Date.now();
    if (input.web_check) {
      if (!this.samples?.web) throw new DomainNotFoundError('WEB_CHECK_UNAVAILABLE',
        'Live cross-check is not configured. Provide comparison_urls instead.', 503);
      try {
        const { country_code, language_code } = input.web_check;
        const checks = await this.samples.web(input.queries.map(q => q.keyword), country_code, language_code);
        if (checks.length !== input.queries.length || checks.some(r => !r.length || r.length > 20)) throw Error('Incomplete web comparison');
        input = { ...input, queries: input.queries.map((q, i) =>
          ({ ...q, comparison_urls: SerpQuerySetSchema.shape.urls.parse(checks[i]) })) };
      } catch {
        throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE', 'The requested secondary web sample could not be verified.', 503);
      }
    }
    const output = analyzeSerpIntentOverlap(input, 0);
    if (input.web_check) output.decision.comparison_source = this.samples?.webSource ?? 'HOST_WEB';
    output.meta.latency_ms = Math.max(0, Date.now() - start);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: encodeResult(input, output),
    };
  }
}
