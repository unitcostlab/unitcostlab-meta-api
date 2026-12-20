import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'srsltid',
]);

const SerpInputSchema = z.object({
  query: z.string().min(1).max(200),
  urls: z.array(z.string().min(4).max(2048)).max(50).optional(),
});

const InputBaseSchema = z.object({
  query_a: SerpInputSchema.describe('First keyword + optional caller organic SERP URLs'),
  query_b: SerpInputSchema.describe('Second keyword + optional caller organic SERP URLs'),
  gl: z.string().regex(/^[a-z]{2}$/i).default('us').describe('Country code when fetching live SERPs via Monid'),
  min_valid_urls_per_query: z.number().int().min(3).max(20).default(6),
});

export function canonicalizeSerpUrl(raw: string): { canonical: string; host: string } | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const keptParams: Array<[string, string]> = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const kl = k.toLowerCase();
      if (TRACKING_PARAMS.has(kl) || kl.startsWith('utm_')) continue;
      keptParams.push([k, v]);
    }
    keptParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    const qs = keptParams.length > 0 ? `?${new URLSearchParams(keptParams).toString()}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return { canonical: `${host}${pathname}${qs}`, host };
  } catch {
    return null;
  }
}

function extractUrlsFromMonidSerp(output: unknown): string[] {
  const obj = output as { organic?: Array<{ url?: string; link?: string }>; results?: Array<{ url?: string; link?: string }> } | null;
  const items = (output as { data?: { items?: Array<{ url?: string; link?: string }> } })?.data?.items;
  const rows = Array.isArray(items) ? items : Array.isArray(obj?.organic) ? obj.organic : Array.isArray(obj?.results) ? obj.results : [];
  return rows
    .map((r) => (typeof r.url === 'string' ? r.url : typeof r.link === 'string' ? r.link : ''))
    .filter(Boolean);
}

export const serpIntentOverlapTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'serp-intent-overlap',
  routePath: '/v1/combos/serp-intent-overlap',
  mcpName: 'serp_intent_overlap',
  title: 'Dual-Keyword SERP Intent Overlap & Anti-Cannibalization Judge',
  titleZh: 'SEO 双关键词自然结果意图重合度（合页 vs 拆页防内耗决策）',
  group: 'broad-growth-seo',
  breadth: 'BROAD',
  operator: 'R5_CROSS_PLATFORM_ECHO',
  entityKey: 'domain_web',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.004,
  latencyTarget: '50-1800ms',
  openWorldHint: true,
  description:
    'Normalizes organic SERP URLs for two target keywords (stripping utm/gclid/fbclid while preserving business query parameters), computes URL Jaccard & host overlap, and decides whether to merge into one page or split into separate pages.',
  cognitiveGap:
    'Editorial intuition frequently splits synonyms Google treats as one intent (causing cannibalization) or merges queries with disjoint SERPs.',
  sourcesSummary: ['Caller SERP Snapshots ($0) or Optional Monid litescrape:/google/search ×2 ($0.0003)'],
  tags: ['seo', 'serp', 'keyword-clustering', 'cannibalization', 'intent'],
  searchKeywords: ['seo', 'serp', 'keyword', 'clustering', 'cannibalization', 'intent', 'merge', 'split', '关键词', '聚类', '合页', '拆页', '内耗'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    query_a: {
      query: 'best invoice software for freelancers',
      urls: [
        'https://www.freshbooks.com/invoice-software?utm_source=test',
        'https://waveapps.com/invoicing',
        'https://quickbooks.intuit.com/invoicing/',
        'https://paymoapp.com/invoicing',
        'https://zoho.com/invoice/',
        'https://bonsai.com/invoicing',
      ],
    },
    query_b: {
      query: 'freelancer invoicing app',
      urls: [
        'https://freshbooks.com/invoice-software/',
        'https://waveapps.com/invoicing?gclid=abc',
        'https://quickbooks.intuit.com/invoicing',
        'https://paymoapp.com/invoicing',
        'https://harvest.com/invoicing',
        'https://xero.com/us/accounting-software/invoicing/',
      ],
    },
  },
  outputExample: {
    verdict: 'CONSIDER_ONE_PAGE',
    url_jaccard: 0.5,
    shared_url_count: 4,
  },
  scenarios: [
    {
      taskSlug: 'decide-seo-keyword-merge-or-split',
      title: 'Decide whether two SEO keywords should share one landing page or split',
      searchIntentQuery: 'SEO keyword SERP overlap merge or split landing pages',
      summary: 'Computes tracking-stripped URL Jaccard overlap across two SERPs to prevent keyword cannibalization.',
      payload: {
        query_a: {
          query: 'best invoice software for freelancers',
          urls: [
            'https://www.freshbooks.com/invoice-software?utm_source=test',
            'https://waveapps.com/invoicing',
            'https://quickbooks.intuit.com/invoicing/',
            'https://paymoapp.com/invoicing',
            'https://zoho.com/invoice/',
            'https://bonsai.com/invoicing',
          ],
        },
        query_b: {
          query: 'freelancer invoicing app',
          urls: [
            'https://freshbooks.com/invoice-software/',
            'https://waveapps.com/invoicing?gclid=abc',
            'https://quickbooks.intuit.com/invoicing',
            'https://paymoapp.com/invoicing',
            'https://harvest.com/invoicing',
            'https://xero.com/us/accounting-software/invoicing/',
          ],
        },
      },
    },
  ],
  async execute(input, ctx) {
    const guard = ctx.createCostGuard(this.upstreamCostCapUsd, this.priceUsd);

    let urlsA = input.query_a.urls;
    let urlsB = input.query_b.urls;

    if (!urlsA || !urlsB) {
      if (!ctx.runMonid) {
        throw new ComboUpstreamError(
          'SERP_SNAPSHOT_OR_MONID_REQUIRED',
          'Provide urls for both query_a and query_b ($0 upstream), or configure MONID_API_KEY for live SERP fetch. Zero charge applied.',
        );
      }
      const [resA, resB] = await Promise.all([
        urlsA
          ? Promise.resolve({ ok: true, output: null, costUsd: 0 })
          : ctx.runMonid(
              { provider: 'litescrape', endpoint: '/google/search', input: { q: input.query_a.query, gl: input.gl }, maxCostUsd: 0.001, tag: 'serp_a' },
              guard,
            ),
        urlsB
          ? Promise.resolve({ ok: true, output: null, costUsd: 0 })
          : ctx.runMonid(
              { provider: 'litescrape', endpoint: '/google/search', input: { q: input.query_b.query, gl: input.gl }, maxCostUsd: 0.001, tag: 'serp_b' },
              guard,
            ),
      ]);
      if (!resA.ok || !resB.ok) {
        throw new ComboUpstreamError('MONID_SERP_FETCH_FAILED', 'One or both live Google SERP queries failed. Zero charge applied.');
      }
      if (!urlsA) urlsA = extractUrlsFromMonidSerp(resA.output);
      if (!urlsB) urlsB = extractUrlsFromMonidSerp(resB.output);
      if (!urlsA.length || !urlsB.length) {
        throw new ComboUpstreamError('MONID_SERP_NO_DATA', 'No usable organic URLs in upstream response.');
      }
    }

    const canonA = new Set<string>();
    const hostsA = new Set<string>();
    for (const u of urlsA) {
      const c = canonicalizeSerpUrl(u);
      if (c) {
        canonA.add(c.canonical);
        hostsA.add(c.host);
      }
    }

    const canonB = new Set<string>();
    const hostsB = new Set<string>();
    for (const u of urlsB) {
      const c = canonicalizeSerpUrl(u);
      if (c) {
        canonB.add(c.canonical);
        hostsB.add(c.host);
      }
    }

    const minReq = input.min_valid_urls_per_query;
    const sharedUrls = Array.from(canonA).filter((u) => canonB.has(u));
    const sharedHosts = Array.from(hostsA).filter((h) => hostsB.has(h));
    const unionUrlCount = canonA.size + canonB.size - sharedUrls.length;
    const unionHostCount = hostsA.size + hostsB.size - sharedHosts.length;

    const urlJaccard = unionUrlCount > 0 ? roundNum(sharedUrls.length / unionUrlCount, 3) : 0;
    const hostJaccard = unionHostCount > 0 ? roundNum(sharedHosts.length / unionHostCount, 3) : 0;
    const overlapMinRatio = Math.min(canonA.size, canonB.size) > 0 ? roundNum(sharedUrls.length / Math.min(canonA.size, canonB.size), 3) : 0;

    let verdict:
      | 'REFUSE_INSUFFICIENT_SERP_SAMPLE'
      | 'CONSIDER_ONE_PAGE'
      | 'CONSIDER_SEPARATE_PAGES'
      | 'COMPARE_INTENT_MANUALLY';

    if (canonA.size < minReq || canonB.size < minReq) {
      verdict = 'REFUSE_INSUFFICIENT_SERP_SAMPLE';
    } else if (sharedUrls.length >= 4 || urlJaccard >= 0.4) {
      verdict = 'CONSIDER_ONE_PAGE';
    } else if (sharedUrls.length <= 1 && urlJaccard <= 0.12 && hostJaccard < 0.35) {
      verdict = 'CONSIDER_SEPARATE_PAGES';
    } else {
      verdict = 'COMPARE_INTENT_MANUALLY';
    }

    const output = {
      query_a: input.query_a.query,
      query_b: input.query_b.query,
      verdict,
      valid_urls_a: canonA.size,
      valid_urls_b: canonB.size,
      shared_url_count: sharedUrls.length,
      url_jaccard: urlJaccard,
      overlap_min_ratio: overlapMinRatio,
      shared_host_count: sharedHosts.length,
      host_jaccard: hostJaccard,
      shared_urls: sharedUrls.slice(0, 15),
      shared_hosts: sharedHosts.slice(0, 15),
      refusal_boundary:
        `Refuses merge/split recommendation when either query has fewer than ${minReq} valid canonical organic URLs. SERP snapshots fluctuate by locale and time.`,
      meta: {
        operator: 'R5_CROSS_PLATFORM_ECHO',
        upstream_cost_usd: guard.totalSpentUsd,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: guard.totalSpentUsd,
      responseBytes: measureJsonBytes(output),
    };
  },
};
