// Local import only. Upstream objects are intentionally non-strict (strip extra
// fields). Configuration and the final, persistable monitor input are strict.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { canonicalizeComparisonUrl } from '../core/text-extract.js';
import { ads } from './ads.js';
import { churn } from './churn.js';
import { limits, MonitorError, parse, snapshot } from './contracts.js';
import { filings } from './filings.js';
import { hiring } from './hiring.js';
import { patents } from './patents.js';
import type { MonitorDefinition } from './types.js';
import { visibility } from './visibility.js';

// Provider errors can carry empty result arrays or stale payloads. Never
// convert an explicit failure into an observation of zero results.
const upstream = z.object({
  success: z.literal(true).optional(), error: z.never().nullish(),
  partial: z.literal(false).optional(), truncated: z.literal(false).optional(),
});
const observed_at = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const id = z.string().regex(/^[a-zA-Z0-9._-]{1,64}$/);
const rawId = z.union([id, z.number().positive().int().safe()]).transform(String);
const epoch = z.number().int().min(1).max(253402300799).transform(n => new Date(n * 1000).toISOString());
const count = z.number().int().nonnegative().safe();
const url = z.string().min(1).max(2048);
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
function check(condition: unknown, code: string): asserts condition {
  if (!condition) throw new MonitorError(400, code);
}

export const greenhouseRequest = z.strictObject({
  source: z.literal('greenhouse'), event: hiring.schema.shape.event,
  board: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/),
  company_name: z.string().trim().min(1).max(160),
  locations: boundedArray(z.string().trim().min(1).max(300), 96, 1),
});
const greenhouse = greenhouseRequest.extend({
  observed_at,
  response: upstream.extend({
    meta: z.object({ total: count }),
    jobs: boundedArray(z.object({
      id: rawId, internal_job_id: rawId.nullable(), first_published: observed_at.nullish(),
      company_name: z.string().trim().min(1).max(160),
      location: z.object({ name: z.string().trim().min(1).max(300) }),
    }), 5000),
  }),
});

const cik = z.string().regex(/^(?!0+$)\d{1,10}$/).transform(s => s.padStart(10, '0'));
const accession = z.string().regex(/^\d{10}-\d{2}-\d{6}$/);
const subject = z.union([
  z.strictObject({ fiscal_quarter: z.string().regex(/^\d{4}-Q[1-4]$/) }),
  z.strictObject({ event_date: z.string().date(), event_id: id }),
]);
export const secRequest = z.strictObject({
  source: z.literal('sec'), cik, time_zone: filings.schema.shape.time_zone,
  matches: boundedArray(z.strictObject({
    accessionNumber: accession, subject, corrects_accession: accession.optional(),
  }), 32, 1),
  news: boundedArray(z.strictObject({
    cik, subject, article_id: id, origin_id: id, published_at: observed_at.nullish(), accession: accession.optional(),
  }), 32).optional(),
});
const sec = secRequest.extend({
  observed_at,
  response: upstream.extend({ cik, filings: z.object({ recent: z.object({
    accessionNumber: boundedArray(accession, 2000), acceptanceDateTime: boundedArray(observed_at.nullable(), 2000),
    reportDate: boundedArray(z.string().max(10).nullable(), 2000), items: boundedArray(z.string().max(200), 2000),
    form: boundedArray(z.string().max(24), 2000),
  }) }) }),
});

const cloro = z.strictObject({
  source: z.literal('cloro'), observed_at, site_domain: z.string().max(253),
  low_backlink_max: count.optional(),
  backlinks: z.strictObject({
    domain: z.string().max(253), as_of: z.string().date(), source: id, count: count.nullable(),
  }).optional(),
  model: id, query_id: id, market: id, rank_source: z.enum(['litescrape', 'serpapi']),
  ranking: upstream.extend({ organic_results: boundedArray(z.object({ position: count, link: url }), 20).nullish() }).nullable(),
  response: upstream.extend({ result: z.object({
    sources: boundedArray(z.object({ url, footnote: z.boolean() }), 40).nullish(),
    searchQueries: boundedArray(z.string().max(4096), 64).nullish(),
  }) }).nullable(),
});
const patentQuery = {
  observed_at, topic: z.string().max(100), cutoff_on: z.string().date().optional(),
  required_features: boundedArray(z.string().min(1).max(24), 8, 1).optional(),
};
const litePatents = z.strictObject({
  ...patentQuery, source: z.literal('litescrape-patents'),
  response: upstream.extend({ patents: boundedArray(z.object({ publication_number: id }), 32) }),
});
const serpPatents = z.strictObject({
  ...patentQuery, source: z.literal('serpapi-patents'),
  response: upstream.extend({ organic_results: boundedArray(z.object({
    publication_number: id, publication_date: z.string().date().nullish(),
  }), 32) }),
});
const anyPatents = z.strictObject({
  ...patentQuery, source: z.literal('anyapi-patents'),
  response: upstream.extend({ data: z.object({ results: boundedArray(z.object({
    publicationNumber: id, publishedUtc: z.number().int().min(-62_135_596_800).max(253_402_300_799).nullish(),
  }), 32) }) }),
});

const productId = z.string().regex(/^[1-9]\d{0,17}$/);
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,48}$/);
const capterra = z.strictObject({
  source: z.literal('anyapi-capterra'), observed_at, products: z.tuple([slug, slug]),
  reviewed_id: productId,
  labels: boundedArray(z.strictObject({
    review_id: rawId, triggers: boundedArray(id, 8), origin_id: id.optional(),
  }), 50).default([]),
  response: upstream.extend({ data: z.object({ items: boundedArray(z.object({
    id: rawId, productUrl: url, switchedFrom: boundedArray(z.object({ slug }), 10).nullish(),
    switchingReasons: z.string().max(32768).nullish(), incentivized: z.boolean().nullish(), createdUtc: epoch.nullish(),
  }), 50) }) }),
});
const cursor = z.string().min(1).max(4096).nullable();
const meta = z.strictObject({
  source: z.literal('anyapi-meta'), observed_at, page_id: productId, region: z.string().max(12),
  route: id, status: z.literal('ACTIVE'), scope_id: id,
  labels: boundedArray(z.strictObject({
    ad_id: rawId, creative_id: id.optional(), angles: boundedArray(z.string().max(40), 4),
  }), 32),
  pages: boundedArray(z.strictObject({
    cursor, response: upstream.extend({ data: z.object({
      nextCursor: cursor, totalResults: count.nullable(),
      ads: boundedArray(z.object({ id: rawId, pageId: rawId, active: z.boolean(), startDate: epoch.nullish() }), 32),
    }) }),
  }), 8, 1),
});
// Only explicit Google Search text slots count. Shopping cards often contain
// click redirects. Neither those nor organic results are keyword evidence.
const cloroAds = z.strictObject({
  source: z.literal('cloro-ads'), observed_at, scope_id: id, complete: z.boolean(),
  region: z.string().max(12), keyword: z.string().min(1).max(64),
  owned_domains: boundedArray(z.string().max(253), 16, 1),
  authorized_domains: boundedArray(z.string().max(253), 32).optional(),
  response: upstream.extend({ success: z.literal(true), result: z.object({
    ads: boundedArray(z.discriminatedUnion('type', [
      z.object({
        type: z.literal('RESULT'), page: count, position: count, blockPosition: z.string().max(8),
        domain: z.string().max(253), url,
      }),
      z.object({ type: z.literal('SHOPPING_CARD') }),
    ]), 64),
  }) }),
});
const capture = z.discriminatedUnion('source', [
  greenhouse, sec, cloro, litePatents, serpPatents, anyPatents, capterra, meta, cloroAds,
]);

type Row = Record<string, unknown>;
export interface Prepared {
  product: string;
  input: { samples: Row[] } & Row;
}

function cleanPage(raw: string) {
  const page = canonicalizeComparisonUrl(raw)?.canonicalUrl;
  check(page && !page.includes('?'), 'UNSAFE_PAGE');
  return page;
}

function ready(product: MonitorDefinition, config: Row, sample: Row): Prepared {
  const input = { ...config, samples: [sample] };
  const envelope = { product: product.slug, input };
  if (Buffer.byteLength(JSON.stringify(envelope)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  snapshot(product, input);
  return envelope;
}

function projectBoard(s: z.output<typeof greenhouse>): Prepared {
  const { event, observed_at, response, company_name } = s;
  const locations = new Set(s.locations);
  const unique = new Set(response.jobs.map(j => j.id));
  const complete = response.meta.total === response.jobs.length && unique.size === response.jobs.length;
  check(!response.jobs.length || response.jobs.some(j => j.company_name === company_name), 'EMPLOYER_MISMATCH');
  // Filter only after checking the entire response. Never guess an ISO region
  // from a multi-location string or silently take the first N jobs.
  const jobs = response.jobs.filter(j => j.company_name === company_name && locations.has(j.location.name))
    .map(({ id, internal_job_id, first_published }) => ({ id, internal_job_id, first_published }));
  const board_id = s.board + '.' + hash([company_name, [...locations].sort()]);
  return ready(hiring, { event }, {
    observed_at, complete, company_id: event.company_id, employer_domain: event.employer_domain,
    region: event.region, ...(event.kind === 'federal_award' && { uei: event.uei }),
    board: { provider: 'greenhouse', board_id, total: jobs.length, jobs },
  });
}

function projectSec(s: z.output<typeof sec>): Prepared {
  check(s.response.cik === s.cik && !s.news?.some(n => n.cik !== s.cik), 'ISSUER_MISMATCH');
  const recent = s.response.filings.recent;
  const indices = new Map(recent.accessionNumber.map((a, i) => [a, i]));
  check(Object.values(recent).every(column => column.length === indices.size), 'AMBIGUOUS_SEC_ROWS');
  check(new Set(s.matches.map(m => m.accessionNumber)).size === s.matches.length, 'DUPLICATE_SEC_MATCH');
  const rows = s.matches.map(m => {
    const i = indices.get(m.accessionNumber);
    check(i !== undefined, 'ACCESSION_NOT_IN_RECENT');
    return {
      ...m, cik: s.cik, form: recent.form[i], items: recent.items[i],
      acceptanceDateTime: recent.acceptanceDateTime[i], reportDate: recent.reportDate[i] || null,
    };
  });
  return ready(filings, { ciks: [s.cik], time_zone: s.time_zone }, {
    observed_at: s.observed_at, filings: rows, news: s.news, coverage_complete: rows.every(r => !!r.acceptanceDateTime),
  });
}

export const cloroSurface = 'chatgpt-consumer-web';
// Verify echoed fields on both envelopes before Zod drops provider extras.
// A receipt can omit the model ID. A changed or explicitly null ID is not
// evidence that two answers used the same version.
export function cloroScope(raw: unknown, market: string, prompt?: string) {
  const fail = () => { throw new MonitorError(400, 'ANSWER_SCOPE_MISMATCH'); };
  const country = market.split('-')[0]!.toUpperCase();
  const key = new Map<string, string>();
  const extract = (data: unknown) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const row = data as Record<string, unknown>;
    const agrees = (k: string, v: unknown) => !Object.hasOwn(row, k) || row[k] === v;
    if (!agrees('country', country) || (prompt !== undefined && !agrees('prompt', prompt)) ||
        !agrees('disableWebSearch', false) || !agrees('webSearchEnabled', true) ||
        !agrees('device', 'desktop') || ['state', 'city', 'region', 'location'].some(k => Object.hasOwn(row, k)) ||
        ('language' in row && (typeof row.language !== 'string' || !row.language ||
          market !== country + '-' + row.language + '-desktop'))) fail();
    if ('include' in row) {
      const fields = row.include as Record<string, unknown>;
      if (!fields || typeof fields !== 'object' || Array.isArray(fields) ||
          Object.entries(fields).some(([k,v]) => k === 'shopping' ? v !== false : k !== 'searchQueries' || v !== true)) fail();
    }
    for (const [field, name] of [['model', 'model'], ['modelVersion', 'version'], ['model_version', 'version']] as const) {
      if (!Object.hasOwn(row, field)) continue;
      const value = row[field];
      if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,127}$/i.test(value) ||
          (key.has(name) && key.get(name) !== value)) return fail();
      key.set(name, value);
    }
  };
  extract(raw);
  extract((raw as { result?: unknown } | null)?.result);
  const versions = [key.get('model'), key.get('version')];
  const suffix = key.size ? '.' + createHash('sha256').update(JSON.stringify(versions)).digest('hex').slice(0, 32) : '';
  return { model: cloroSurface + suffix,
    supplied: key.size === 1 ? versions.find(Boolean) : undefined, explicit: key.size > 0 };
}

function projectCloro(s: z.output<typeof cloro>): Prepared {
  const { site_domain, model, market, query_id, observed_at, rank_source } = s;
  const ranked = s.ranking?.organic_results?.toSorted((a, b) => a.position - b.position);
  const organic_urls = ranked?.every((r, i) => r.position === i + 1) ? ranked.map(r => cleanPage(r.link)) : null;
  const answer = s.response?.result;
  const sources = answer?.sources;
  const confirmed = sources && (sources.length || answer.searchQueries?.length);
  const pages = new Map<string, boolean>();
  for (const source of sources ?? []) {
    const page = cleanPage(source.url);
    check(!pages.has(page) || pages.get(page) === source.footnote, 'CONFLICTING_CITATION');
    pages.set(page, source.footnote);
  }
  const links = (background: boolean) => confirmed
    ? [...pages].filter(([, flag]) => flag === background).map(([page]) => page) : null;
  return ready(visibility, { site_domain, low_backlink_max: s.low_backlink_max }, {
    observed_at, query_id, model, market, source_id: 'cloro.' + rank_source, organic_urls,
    visible_citations: links(false), background_links: links(true), backlinks: s.backlinks,
    ...(!confirmed && { unavailable: sources ? 'SEARCH_NOT_CONFIRMED' : 'INCOMPLETE' }),
  });
}

function projectCapterra(s: z.output<typeof capterra>): Prepared {
  const labels = new Map(s.labels.map(t => [t.review_id, t]));
  const items = s.response.data.items;
  check(labels.size === s.labels.length && new Set(items.map(r => r.id)).size === items.length, 'DUPLICATE_REVIEW_ID');
  let destination: string | undefined;
  const reviews = items.map(r => {
    const identity = /^https:\/\/(?:www\.)?capterra\.com\/p\/(\d+)\/([\w-]+)(?:[/?#]|$)/i.exec(r.productUrl);
    const product = identity?.[2]?.toLowerCase();
    check(identity?.[1] === s.reviewed_id && product && s.products.includes(product) &&
      (!destination || destination === product), 'PRODUCT_MISMATCH');
    destination = product;
    check(!r.createdUtc || Date.parse(r.createdUtc) <= Date.parse(s.observed_at), 'FUTURE_REVIEW');
    const label = labels.get(r.id);
    labels.delete(r.id);
    const from = r.switchedFrom?.length === 1 ? r.switchedFrom[0]!.slug : null;
    if (label?.triggers.length) {
      check(from && from !== product && s.products.includes(from) &&
        r.switchingReasons?.trim(), 'UNSUPPORTED_SWITCH_REASON');
    }
    return {
      source: 'capterra', product, id: hash(['capterra', s.reviewed_id, r.id]), switchedFrom: r.switchedFrom,
      origin_id: label?.origin_id, incentivized: r.incentivized, reason_tags: label?.triggers,
    };
  });
  check(!labels.size, 'UNMATCHED_REVIEW_LABEL');
  return ready(churn, { products: s.products }, { observed_at: s.observed_at, reviews });
}

function projectMeta(s: z.output<typeof meta>): Prepared {
  const labels = new Map(s.labels.map(t => [t.ad_id, t]));
  check(labels.size === s.labels.length, 'DUPLICATE_AD_LABEL');
  const adsById = new Map<string, string | null>();
  const cursors = new Set<string | null>();
  const total = s.pages[0]!.response.data.totalResults;
  let expected: string | null = null;
  let consistent = total !== null;
  for (const page of s.pages) {
    check(page.cursor === expected && !cursors.has(expected), 'BROKEN_PAGE_CHAIN');
    cursors.add(expected);
    const { data } = page.response;
    expected = data.nextCursor;
    consistent &&= total === data.totalResults;
    for (const ad of data.ads) {
      check(ad.pageId === s.page_id && ad.active, 'AD_SCOPE_MISMATCH');
      const started = ad.startDate ?? null;
      check(!adsById.has(ad.id) || adsById.get(ad.id) === started, 'CONFLICTING_AD');
      adsById.set(ad.id, started);
    }
  }
  const complete = consistent && expected === null && adsById.size === total;
  check(labels.size === adsById.size, 'UNMATCHED_AD_LABEL');
  const rows = [...adsById].map(([id, started]) => {
    const label = labels.get(id);
    check(label, 'UNMATCHED_AD_LABEL');
    return { ...label, status: 'active', started_at: started ?? undefined };
  });
  return ready(ads, { mode: 'creative', platform: 'meta', advertiser_id: s.page_id, region: s.region }, {
    observed_at: s.observed_at, scope_id: 'meta.' + hash([s.route, s.page_id, s.region, s.scope_id]),
    complete, truncated: expected !== null, ads: rows,
  });
}

export function projectCapture(raw: unknown): Prepared {
  const s = parse(capture, raw);
  switch (s.source) {
    case 'greenhouse': return projectBoard(s);
    case 'sec': return projectSec(s);
    case 'cloro': {
      const scope = cloroScope((raw as { response: unknown }).response, s.market);
      check(!scope.explicit || s.model === scope.supplied || s.model === scope.model, 'ANSWER_SCOPE_MISMATCH');
      return projectCloro(s);
    }
    case 'anyapi-capterra': return projectCapterra(s);
    case 'anyapi-meta': return projectMeta(s);
    case 'cloro-ads': {
      const { keyword, region, owned_domains, authorized_domains, observed_at, complete } = s;
      const results = s.response.result.ads.filter(a => a.type === 'RESULT').map(r => ({ ...r, url: cleanPage(r.url) }));
      const slots = new Set(results.map(r => [r.page, r.blockPosition, r.position].join('/')));
      check(slots.size === results.length, 'DUPLICATE_AD_SLOT');
      return ready(ads, { mode: 'brand_search', keyword, region, owned_domains, authorized_domains }, {
        observed_at, complete, scope_id: 'cloro.' + hash([s.scope_id, keyword, region]), results,
      });
    }
    case 'litescrape-patents':
    case 'serpapi-patents':
    case 'anyapi-patents': {
      const { topic, cutoff_on, required_features, observed_at } = s;
      const leads = s.source === 'anyapi-patents' ? s.response.data.results
        : s.source === 'litescrape-patents' ? s.response.patents.map(r => ({ publicationNumber: r.publication_number }))
        : s.response.organic_results.map(r => ({
          publicationNumber: r.publication_number,
          publishedUtc: r.publication_date ? Date.parse(r.publication_date) / 1000 : null,
        }));
      // Search indexes generate a verification queue, never a confirmed public date.
      return ready(patents, { topic, cutoff_on, required_features }, {
        observed_at, records: leads.map(r => ({ kind: 'patent_index', ...r })),
      });
    }
  }
}
