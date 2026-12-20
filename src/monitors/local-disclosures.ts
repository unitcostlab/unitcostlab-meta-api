// Offline-only projections. No prompt, answer text, article body, raw URL query,
// provider metadata or unselected SEC columns enter the persistent monitor job.
import { createHash } from 'node:crypto';
import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { canonicalizeComparisonUrl, extractCanonicalUrl, extractPageEvidence } from '../core/text-extract.js';
import { US_STATES } from '../tools/job-board-verify/remote.js';
import { limits, MonitorError, parse, snapshot } from './contracts.js';
import { candidateFiling, filings, secEasternTime } from './filings.js';
import { hiring } from './hiring.js';
import type { Prepared } from './source-projections.js';
import { pageCommitment, visibility } from './visibility.js';

const instant = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const label = z.string().trim().min(1).max(2048);
const digest = (raw: string) => createHash('sha256').update(raw).digest('hex').slice(0, 32);
const upstream = z.object({ success: z.literal(true).optional(), error: z.never().nullish(),
  truncated: z.literal(false).optional(), partial: z.literal(false).optional() });
const page = label.transform(raw => {
  const url = canonicalizeComparisonUrl(raw)?.canonicalUrl;
  if (!url || url.includes('?')) throw new MonitorError(400, 'UNSAFE_PAGE');
  return url;
});
const place = z.string().trim().min(1).max(160);
const searchTools = boundedArray(z.object({
  type: label, user_location: z.object({
    country: z.string().regex(/^[a-z]{2}$/i).optional(), city: place.nullish(), region: place.nullish(),
    timezone: place.nullish(),
  }).nullish(),
  search_context_size: z.enum(['low', 'medium', 'high']).optional(), external_web_access: z.boolean().optional(),
  filters: z.strictObject({
    allowed_domains: boundedArray(label, 100).optional(), blocked_domains: boundedArray(label, 100).optional(),
  }).nullish(),
}), 16);
const parameters = z.object({
  q: label, engine: z.literal('google').optional(), gl: z.string().regex(/^[a-z]{2}$/i),
  location: place.optional(), location_requested: place.optional(), location_used: place.optional(),
  hl: z.string().max(12).regex(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i), device: z.enum(['desktop', 'mobile', 'tablet']),
  start: z.union([z.literal('0'), z.literal(0)]).optional(),
  google_domain: z.string().trim().toLowerCase().regex(/^google\.(?:com|cat|[a-z]{2}|(?:com|co)\.[a-z]{2})$/).optional(),
}).catchall(z.union([z.string().max(2048), z.boolean(), z.number().finite(), z.null()]));
const serp = z.strictObject({
  source: z.literal('openai-responses'), site_domain: z.string().max(253), observed_at: instant,
  page_response: upstream.extend({
    observed_at: instant, url: label, final_url: label, status: z.number().int(),
    headers: z.record(z.string().max(80), z.string().max(4096)), body: z.string().max(512_000),
  }).optional(),
  request: z.object({ input: label, tools: searchTools.optional() }),
  ranking: upstream.extend({
    observed_at: instant, search_metadata: z.object({ status: z.literal('Success') }).optional(),
    search_parameters: parameters,
    organic_results: boundedArray(z.object({ position: z.number().int(), link: page }), 20).nullable(),
  }),
  response: upstream.extend({
    id: label.transform(digest), model: label, status: z.literal('completed'), created_at: z.number().int(),
    tools: searchTools.optional(), input: label.optional(),
    output: boundedArray(z.discriminatedUnion('type', [
      z.object({ type: z.literal('web_search_call'), status: z.literal('completed'), action: z.object({
        type: z.literal('search'), sources: boundedArray(z.object({ url: page }), 20).nullish(),
      }) }),
      z.object({ type: z.literal('message'), status: z.literal('completed'), content: boundedArray(z.object({
        type: z.literal('output_text'), annotations: boundedArray(z.object({ type: z.literal('url_citation'), url: page }), 20),
      }), 4, 1) }),
      z.object({ type: z.literal('reasoning') }),
    ]), 16),
  }),
  edit: z.strictObject({
    page: label, question: label, control_question: label.optional(), changed_at: instant.optional(),
    decision_at: instant.optional(), http: z.unknown().optional(), commitment: pageCommitment.optional(),
  }).optional(),
});
const normalize = (v?: string | null) => v?.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() ?? '';
// Match actual elements, not examples in escaped code, script data or comments.
// Keep header and markup separate so an "index" header cannot clear a meta block.
const searchBots = new Set(['robots', '*', 'googlebot', 'oai-searchbot']);
function indexDirective(raw: string) {
  let applies = true, allow: 'index' | 'all' | null = null;
  for (const value of raw.toLowerCase().split(',')) {
    let part = value.trim();
    const prefix = /^([\w*-]+)\s*:/.exec(part);
    if (prefix && !/^(?:max-.+|unavailable_after)$/.test(prefix[1]!)) {
      applies = searchBots.has(prefix[1]!);
      part = part.slice(prefix[0].length).trim();
    }
    if (!applies) continue;
    for (const token of part.split(/\s+/)) {
      if (token === 'none' || token === 'noindex') return token;
      if (token === 'all' || token === 'index') allow = token;
    }
  }
  return allow;
}
function metaNoindex(body: string) {
  let inert = 0, blocked = false;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (inert || ['template', 'noscript', 'textarea', 'iframe', 'svg', 'script', 'style'].includes(tag)) {
        inert++;
      } else if (tag === 'meta' && searchBots.has(normalize(attrs.name))) {
        const directive = indexDirective(attrs.content ?? '');
        if (directive === 'noindex' || directive === 'none') blocked = true;
      }
    },
    onclosetag() { if (inert) inert--; },
  });
  parser.end(body);
  return blocked;
}
function searchScope(tools: z.output<typeof searchTools> | undefined) {
  const search = tools?.filter(t => /^web_search(?:_preview)?(?:_\d{4}_\d\d_\d\d)?$/.test(t.type));
  const tool = search?.[0], loc = tool?.user_location;
  if (search?.length !== 1 || !tool || !loc?.country) throw new MonitorError(400, 'UNCONFIRMED_SEARCH_SCOPE');
  return { country: normalize(loc.country), city: normalize(loc.city), region: normalize(loc.region),
    timezone: normalize(loc.timezone), type: tool.type, domains: tool.filters?.allowed_domains?.map(normalize).sort() ?? [],
    ...(tool.filters?.blocked_domains?.length && { excluded: tool.filters.blocked_domains.map(normalize).sort() }),
    ...(tool.search_context_size && tool.search_context_size !== 'medium' && { context: tool.search_context_size }),
    ...(tool.external_web_access === false && { online: false }) };
}
// Vertical, time-filtered, paged or opaque geocoded lists cannot supply a
// general first-page rank. Pin every remaining search modifier, including
// future scalar filters. Transport and account settings never enter the ID.
const neutral = new Set(['q', 'engine', 'gl', 'hl', 'device', 'location', 'location_requested', 'location_used',
  'start', 'api_key', 'async', 'no_cache', 'output', 'zero_trace']);
const unsupported = new Set(['tbm', 'tbs', 'udm', 'page', 'offset', 'page_num', 'uule', 'll', 'lat', 'lon',
  'latitude', 'longitude', 'ludocid', 'si', 'ibp']);
function rankScope(p: z.output<typeof parameters>) {
  const keys = Object.keys(p);
  if (keys.length > 64) throw new MonitorError(400, 'UNSUPPORTED_SERP_SCOPE');
  const parts = [];
  for (const key of keys.sort()) {
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) throw new MonitorError(400, 'UNSUPPORTED_SERP_SCOPE');
    const v = p[key];
    if (neutral.has(key) || v == null || v === '') continue;
    if (unsupported.has(key)) throw new MonitorError(400, 'UNSUPPORTED_SERP_SCOPE');
    parts.push([key, String(v)]);
  }
  return parts;
}
function projectSearch(s: z.output<typeof serp>): Prepared {
  const { site_domain, observed_at, edit } = s;
  const { q, gl, hl, device, location, location_requested, location_used } = s.ranking.search_parameters;
  if (q !== s.request.input || (s.response.input !== undefined && s.response.input !== q)) throw new MonitorError(400, 'WRONG_QUERY');
  const scope = searchScope(s.request.tools);
  if (scope.country !== gl.toLowerCase() || (s.response.tools &&
    JSON.stringify(searchScope(s.response.tools)) !== JSON.stringify(scope))) throw new MonitorError(400, 'WRONG_MARKET');
  const anchors = [scope.city, scope.region].filter(Boolean);
  const places = [location, location_requested, location_used].filter((p): p is string => !!p);
  if (anchors.length && !places.length) throw new MonitorError(400, 'UNCONFIRMED_SEARCH_SCOPE');
  if (places.length) {
    const country = new Intl.DisplayNames('en', { type: 'region' }).of(gl.toUpperCase());
    for (const raw of places) {
      const parts = raw.split(',').map(normalize);
      if ([scope.country, normalize(country)].includes(parts.at(-1)!)) parts.pop();
      if (JSON.stringify(parts) !== JSON.stringify(anchors)) throw new MonitorError(400, 'WRONG_MARKET');
    }
  }
  // Never transmit city names or domain allowlists. A change of any scoped
  // setting must not pool with the earlier geography or search mode.
  const modifiers = rankScope(s.ranking.search_parameters);
  const agreement = modifiers.length ? { ...scope, ranking: modifiers } : scope;
  const market = [gl.toLowerCase(), hl.toLowerCase(), device, digest(JSON.stringify(agreement)).slice(0, 20)].join('-');
  const query_id = digest(q);
  const output = s.response.output.filter(o => o.type !== 'reasoning');
  const calls = output.filter(o => o.type === 'web_search_call');
  const coverage_complete = !!s.ranking.organic_results && !!calls.length && calls.every(c => !!c.action.sources)
    && output.some(o => o.type === 'message');
  const sample = {
    observed_at, market, query_id, coverage_complete,
    response: { id: s.response.id, model: s.response.model, created_at: s.response.created_at, status: s.response.status, output },
    ranking: { query_id, market, source: 'serpapi', observed_at: s.ranking.observed_at, organic_results: s.ranking.organic_results },
  };
  const raw = s.page_response;
  if (raw && edit?.http) throw new MonitorError(400, 'DUPLICATE_PAGE_CHECK');
  const robots = Object.entries(raw?.headers ?? {}).filter(([k]) => k.toLowerCase() === 'x-robots-tag');
  const revisions = Object.entries(raw?.headers ?? {}).filter(([k]) => k.toLowerCase() === 'x-revision');
  if (revisions.length > 1) throw new MonitorError(400, 'CONFLICTING_REVISION_HEADERS');
  if (robots.length > 1) throw new MonitorError(400, 'CONFLICTING_ROBOTS_HEADERS');
  const http = raw ? {
    observed_at: raw.observed_at, url: raw.url, status: raw.status, final_url: raw.final_url,
    canonical: extractCanonicalUrl(raw.body, raw.final_url), x_robots_tag: indexDirective(robots[0]?.[1] ?? ''),
    ...(metaNoindex(raw.body) && { meta_noindex: true }),
    ...(edit?.commitment && revisions.length === 1 && { revision: revisions[0]![1].trim() }),
  } : edit?.http;
  const input = { site_domain, samples: [sample], ...((edit || raw) && { edit: {
    page: edit?.page ?? raw!.url, model: s.response.model, market, source_id: 'openai.serpapi',
    query_id: edit ? digest(edit.question) : query_id, ...(edit?.control_question && { control_query_id: digest(edit.control_question) }),
    changed_at: edit?.changed_at, decision_at: edit?.decision_at, http, commitment: edit?.commitment,
  } }) };
  return { product: visibility.slug, input };
}

// A complete listing event export must include the opening stock. A current
// jobs feed and a nominal expiry date cannot stand in for actual unpublishes.
const jobKey = z.union([z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,95}$/), z.number().int().positive().safe()]).transform(String);
const listed = z.object({
  post_id: jobKey, job_id: jobKey, department: z.string().trim().min(1).max(60).nullish(),
  locations: boundedArray(z.object({ country_code: z.literal('US'), state_code: z.string().regex(/^[A-Z]{2}$/) }), 20, 1),
});
const ats = z.strictObject({
  source: z.literal('award-postings'), observed_at: instant,
  event: z.object({
    kind: z.literal('federal_award'), company_id: jobKey, employer_domain: label, time_zone: label,
    usaspending: z.object({
      piid: jobKey, date_signed: z.string().date(), recipient: z.object({ recipient_uei: label }),
      place_of_performance: z.object({ location_country_code: z.literal('USA'), state_code: label }),
    }),
  }),
  qualification: hiring.schema.shape.qualification,
  response: upstream.extend({
    board_id: jobKey, company_id: jobKey, employer_domain: label, recipient_uei: label,
    covered_from: instant, complete: z.boolean(), total_events: z.number().int().min(0).max(1000),
    opening_inventory: boundedArray(listed.extend({ published_at: instant }), 500),
    events: boundedArray(z.discriminatedUnion('action', [
      listed.extend({ event_id: jobKey, at: instant, action: z.literal('published') }),
      z.object({ event_id: jobKey, at: instant, action: z.literal('unpublished'), post_id: jobKey, job_id: jobKey }),
    ]), 1000),
  }),
});
function projectPostings(s: z.output<typeof ats>): Prepared {
  const { observed_at, response: r, qualification } = s;
  const event = parse(hiring.schema.shape.event, s.event);
  if (event.kind !== 'federal_award' || r.recipient_uei !== event.uei ||
      r.company_id !== event.company_id || r.employer_domain.toLowerCase() !== event.employer_domain) {
    throw new MonitorError(400, 'EMPLOYER_MISMATCH');
  }
  const from = Date.parse(r.covered_from), until = Date.parse(observed_at);
  const unique = new Map<string, typeof r.events[number]>();
  for (const row of r.events) {
    if (Date.parse(row.at) < from || Date.parse(row.at) > until) throw new MonitorError(400, 'EVENT_OUTSIDE_EXPORT');
    const prior = unique.get(row.event_id);
    if (prior && JSON.stringify(row) !== JSON.stringify(prior)) throw new MonitorError(400, 'CONFLICTING_EVENT');
    unique.set(row.event_id, row);
  }
  if (unique.size !== r.total_events) throw new MonitorError(400, 'MISSING_BOARD_EVENTS');
  const build = (row: z.output<typeof listed>, at: string) => ({
    id: row.post_id, internal_job_id: row.job_id, listed_at: at, unlisted_at: null as string | null,
    department: row.department ?? undefined, regions: [...new Set(row.locations.map(p => 'US-' + p.state_code))].sort(),
  });
  const active = new Map<string, ReturnType<typeof build>>();
  const posts: ReturnType<typeof build>[] = [];
  function open(row: z.output<typeof listed>, at: string) {
    if (active.has(row.post_id) || posts.length >= 500) throw new MonitorError(400, 'INVALID_OPEN_INTERVAL');
    const post = build(row, at);
    active.set(post.id, post);
    posts.push(post);
  }
  for (const row of r.opening_inventory) {
    if (Date.parse(row.published_at) > from) throw new MonitorError(400, 'INVALID_OPENING_STOCK');
    open(row, row.published_at);
  }
  const events = [...unique.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) ||
    Number(a.action === 'published') - Number(b.action === 'published') || a.event_id.localeCompare(b.event_id));
  for (const row of events) {
    if (row.action === 'published') open(row, row.at);
    else {
      const old = active.get(row.post_id);
      if (!old || old.internal_job_id !== row.job_id) throw new MonitorError(400, 'UNMATCHED_UNPUBLISH');
      old.unlisted_at = row.at;
      active.delete(row.post_id);
    }
  }
  const sample = { observed_at, complete: r.complete, company_id: r.company_id, employer_domain: r.employer_domain,
    region: event.region, uei: r.recipient_uei, posting_history: {
      board_id: r.board_id, covered_from: r.covered_from, total: posts.length, posts,
    } };
  return { product: hiring.slug, input: { event, qualification, samples: [sample] } };
}

// Public board captures are observations. Keep the raw ad ID and employer job
// ID distinct. Never feed first/last-seen timestamps to the ATS ledger path.
export const publicAwardDocument = z.strictObject({
  source: z.literal('award-postings'), board: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/),
  observed_at: instant, url: label, http_status: z.literal(200), qualification: hiring.schema.shape.qualification,
  event: ats.shape.event.extend({
    usaspending: ats.shape.event.shape.usaspending.extend({
      category: z.literal('contract').optional(), type: z.enum(['A', 'B', 'C', 'D']).optional(),
      recipient: z.object({ recipient_uei: label, recipient_name: label }),
      generated_unique_award_id: label.optional(),
    }),
  }),
  response: upstream.extend({
    meta: z.object({ total: z.number().int().min(0).max(1500) }),
    jobs: boundedArray(z.object({
      id: jobKey, internal_job_id: jobKey.nullable(), company_name: label, absolute_url: label,
      location: z.object({ name: label }), first_published: instant.nullish(),
      departments: boundedArray(z.object({ name: z.string().trim().min(1).max(60) }), 20).optional(),
    }), 1500),
  }),
  observed_history: upstream.extend({
    metadata: z.object({ total_results: z.number().int().min(0).max(500) }),
    data: boundedArray(z.object({
      company: label, company_object: z.object({ domain: label }), url: label, final_url: label.nullish(),
      first_seen_at: instant, last_seen_at: instant, first_missing_at: instant.nullish(),
    }), 500),
  }).optional(),
});
const byStateName = new Map(Object.entries(US_STATES).map(([code, name]) => [normalize(name), code]));
function workRegion(location: string) {
  // Only unambiguous US job locations. Do not guess from a mailing address,
  // a remote-eligibility paragraph or the first component of multiple cities.
  const parts = location.split(',').map(v => v.trim());
  if (/^(USA?|United States(?: of America)?)$/i.test(parts.at(-1)!)) parts.pop();
  const state = parts.pop() ?? '';
  const code = Object.hasOwn(US_STATES, state) ? state : byStateName.get(normalize(state));
  if (!code || parts.length !== 1 || !/^[\p{L} .'-]+$/u.test(parts[0]!) || /\b(remote|or|hybrid)\b/i.test(parts[0]!)) {
    throw new MonitorError(400, 'UNRESOLVED_REGION');
  }
  return 'US-' + code;
}
function projectPublicBoard(s: z.output<typeof publicAwardDocument>): Prepared {
  const { board, observed_at, qualification, response, observed_history } = s;
  const { recipient, piid, date_signed, place_of_performance, generated_unique_award_id } = s.event.usaspending;
  const event = parse(hiring.schema.shape.event, { ...s.event, usaspending: {
    piid, date_signed, recipient: { recipient_uei: recipient.recipient_uei }, place_of_performance,
  } });
  if (event.kind !== 'federal_award' || !(s.event.usaspending.category || s.event.usaspending.type) ||
      !Object.hasOwn(US_STATES, place_of_performance.state_code) ||
      (generated_unique_award_id && !generated_unique_award_id.startsWith('CONT_AWD_' + event.contract_id + '_'))) {
    throw new MonitorError(400, 'WRONG_AWARD');
  }
  const root = 'https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs';
  if (![root, root + '?content=true', root + '?content=false'].includes(s.url) ||
      (qualification?.board_id && board !== qualification.board_id)) throw new MonitorError(400, 'BOARD_ID_MISMATCH');
  const postId = (url: string) => {
    const link = /^https:\/\/(?:job-boards|boards)\.greenhouse\.io\/([a-zA-Z0-9_-]+)\/jobs\/([1-9]\d*)\/?(?:\?[^#]*)?$/.exec(url);
    if (link?.[1] !== board) throw new MonitorError(400, 'BOARD_ID_MISMATCH');
    return link[2]!;
  };
  const legal = normalize(recipient.recipient_name);
  const jobs = response.jobs.map(j => {
    if (normalize(j.company_name) !== legal) throw new MonitorError(400, 'EMPLOYER_MISMATCH');
    if (j.id !== postId(j.absolute_url)) throw new MonitorError(400, 'POST_ID_MISMATCH');
    return { id: j.id, internal_job_id: j.internal_job_id, first_published: j.first_published,
      ...(j.internal_job_id && { regions: [workRegion(j.location.name)] }),
      ...(j.departments?.length === 1 && { department: j.departments[0]!.name }) };
  });
  const ads = (observed_history?.data ?? []).map(a => {
    if (normalize(a.company) !== legal || normalize(a.company_object.domain) !== event.employer_domain) {
      throw new MonitorError(400, 'EMPLOYER_MISMATCH');
    }
    const last = Date.parse(a.last_seen_at), end = Date.parse(observed_at);
    if (Date.parse(a.first_seen_at) > last || last > end ||
        (a.first_missing_at && (Date.parse(a.first_missing_at) <= last || Date.parse(a.first_missing_at) > end))) {
      throw new MonitorError(400, 'OBSERVATION_CLOCK');
    }
    return { post_id: postId(a.final_url ?? a.url), first_seen_at: a.first_seen_at, last_seen_at: a.last_seen_at,
      first_missing_at: a.first_missing_at ?? undefined };
  });
  const complete = response.meta.total === jobs.length && new Set(jobs.map(j => j.id)).size === jobs.length &&
    (!observed_history || observed_history.metadata.total_results === ads.length);
  const sample = { observed_at, complete, company_id: event.company_id, employer_domain: event.employer_domain,
    region: event.region, uei: event.uei, board: { provider: 'greenhouse', board_id: board, total: response.meta.total, jobs,
      award_observation: { piid: event.contract_id, award_id: generated_unique_award_id,
        signed_on: date_signed, recipient_uei: event.uei, region: event.region, ads } } };
  return { product: hiring.slug, input: { event, qualification, samples: [sample] } };
}

const cik = z.string().regex(/^(?!0+$)\d{1,10}$/).transform(n => n.padStart(10, '0'));
const accession = z.string().regex(/^\d{10}-\d{2}-\d{6}$/);
const column = <T extends z.ZodTypeAny>(cell: T) => boundedArray(cell, 2000, 1);
const wire = filings.schema.shape.wire_order.unwrap();
const evidencePage = upstream.extend({
  observed_at: instant, url: label, status: z.literal(200), html: z.string().min(1).max(512_000),
});
const articleRef = z.union([label, z.object({ url: label }), z.object({ '@id': label })])
  .transform(r => typeof r === 'string' ? r : 'url' in r ? r.url : r['@id']);
const mention = z.object({
  name: label.optional(), identifier: z.object({ propertyID: z.string().max(40), value: label }).optional(),
});
const storyMetadata = z.object({
  identifier: label, citation: articleRef.nullish(), isBasedOn: articleRef.nullish(),
  datePublished: instant.nullish(), dateModified: instant.nullish(), headline: label.optional(), about: mention.optional(),
});
const secPrefix = 'https://www.sec.gov/Archives/edgar/data/';
function originalArticle(raw: unknown) {
  if (!raw || typeof raw !== 'object' || !('html' in raw)) return parse(storyMetadata, raw);
  const page = parse(evidencePage, raw);
  const doc = extractPageEvidence(page.html, { baseUrl: page.url, stripChrome: true, maxChars: 0 });
  const entries = doc.jsonLd.filter(n => ['NewsArticle', 'Article', 'ReportageNewsArticle'].includes(String(n['@type'])));
  if (entries.length !== 1 || !page.url.startsWith('https://') || !normalizePublicDomain(page.url) ||
      (doc.canonicalUrl && doc.canonicalUrl !== page.url)) throw new MonitorError(400, 'AMBIGUOUS_ARTICLE_PAGE');
  const entry = entries[0]!;
  if (entry.url !== page.url && !(entry.url == null && doc.canonicalUrl === page.url)) {
    throw new MonitorError(400, 'ARTICLE_PAGE_MISMATCH');
  }
  const meta = parse(storyMetadata, { ...entry, identifier: entry.identifier ?? page.url });
  if ((meta.datePublished && Date.parse(meta.datePublished) > Date.parse(page.observed_at)) ||
      (meta.dateModified && Date.parse(meta.dateModified) > Date.parse(page.observed_at))) {
    throw new MonitorError(400, 'ARTICLE_CLOCK');
  }
  // Ignore navigation, inert markup and comments. Only an explicit citation
  // can establish a direct filing, never a coincidental same-day hyperlink.
  let inactive = 0, article = 0, cite = 0;
  const links = new Set<string>(), explicit = new Set<string>();
  new Parser({
    onopentag(tag, attrs) {
      if (inactive || ['script', 'style', 'aside', 'template', 'noscript', 'nav', 'footer', 'textarea', 'iframe'].includes(tag) ||
          Object.hasOwn(attrs, 'hidden') || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style ?? '')) {
        inactive++;
        return;
      }
      if (tag === 'article') article++;
      if (tag === 'cite') cite++;
      const href = attrs.href;
      if (!article || tag !== 'a' || !href?.startsWith(secPrefix)) return;
      links.add(href);
      if (links.size > 16) throw new MonitorError(400, 'AMBIGUOUS_ARTICLE_CITATION');
      if (cite || attrs.itemprop?.split(/\s+/).includes('citation')) explicit.add(href);
    },
    onclosetag(tag) {
      if (inactive) { inactive--; return; }
      if (tag === 'article') article--;
      if (tag === 'cite') cite--;
    },
  }).end(page.html);
  if (meta.citation) { links.add(meta.citation); explicit.add(meta.citation); }
  if (meta.isBasedOn?.startsWith(secPrefix)) links.add(meta.isBasedOn);
  if (links.size > 1) throw new MonitorError(400, 'AMBIGUOUS_ARTICLE_CITATION');
  return { ...meta, citation: [...explicit][0], page_observed_at: page.observed_at };
}
const importedStory = z.unknown().transform(raw => {
  const a = originalArticle(raw);
  const filing = a.isBasedOn?.startsWith(secPrefix);
  if (filing && a.citation && a.citation !== a.isBasedOn) throw new MonitorError(400, 'AMBIGUOUS_ARTICLE_CITATION');
  if (a.dateModified && a.datePublished && Date.parse(a.dateModified) < Date.parse(a.datePublished)) {
    throw new MonitorError(400, 'ARTICLE_CLOCK');
  }
  return { identifier: digest(a.identifier), datePublished: a.datePublished,
    ...(a.isBasedOn && !filing && { isBasedOn: digest(a.isBasedOn) }),
    citation: a.citation ?? (filing ? a.isBasedOn! : ''), about: a.about, headline: a.headline,
    revised: !!a.dateModified && (!a.datePublished || Date.parse(a.dateModified) > Date.parse(a.datePublished)),
    available_at: 'page_observed_at' in a ? a.page_observed_at : a.dateModified };
});

const news = z.strictObject({
  source: z.literal('edgar-news'), observed_at: instant, cik, time_zone: filings.schema.shape.time_zone,
  decision_at: instant.optional(), coverage_complete: z.boolean(),
  sec_submission: z.string().min(1).max(1_500_000).optional(),
  issuer_page: evidencePage.optional(),
  wire_order: wire.extend({ quote: wire.shape.quote.extend({ article_id: label.transform(digest) }) }).optional(),
  response: upstream.extend({ cik, name: label.optional(), investorWebsite: z.string().max(2048).nullish(), filings: z.object({ recent: z.object({
    accessionNumber: column(accession), acceptanceDateTime: column(instant.nullable()), form: column(z.string().max(24)),
    reportDate: column(z.string().max(10).nullable()), items: column(z.string().max(200)),
  }) }) }),
  articles: boundedArray(importedStory, 32, 1),
  amendments: boundedArray(z.strictObject({ accessionNumber: accession, corrects_accession: accession }), 32).optional(),
  amendment_submissions: boundedArray(z.string().min(1).max(512_000), 4).optional(),
  issuer_releases: boundedArray(z.object({ cik, accession, identifier: label.transform(digest), datePublished: instant }), 32).optional(),
});
// Parse only the original SGML header, never exhibit text or names. Ambiguous
// multi-registrant submissions cannot authorize a single-issuer wire fee.
function secHeader(text: string) {
  const start = text.indexOf('<SEC-HEADER>'), end = text.indexOf('</SEC-HEADER>');
  if (start < 0 || start > 1024 || end <= start || end - start > 65_536 ||
      text.indexOf('<SEC-HEADER>', start + 1) !== -1) throw new MonitorError(400, 'INVALID_SEC_HEADER');
  const rows = text.slice(start, end).split(/\r?\n/).map(l => l.trim());
  const field = (key: string) => {
    const values = rows.filter(l => l.startsWith(key)).map(l => l.slice(key.length).trim());
    if (values.length !== 1 || !values[0]) throw new MonitorError(400, 'AMBIGUOUS_SEC_HEADER');
    return values[0];
  };
  const period = field('CONFORMED PERIOD OF REPORT:');
  if (!/^\d{8}$/.test(period)) throw new MonitorError(400, 'INVALID_SEC_PERIOD');
  return { cik: field('CENTRAL INDEX KEY:'), accession: field('ACCESSION NUMBER:'), form: field('CONFORMED SUBMISSION TYPE:'),
    report_date: [period.slice(0, 4), period.slice(4, 6), period.slice(6)].join('-'),
    acceptance_local: field('<ACCEPTANCE-DATETIME>') };
}

// Use the primary amendment's own explicit statement. A date match or
// accession in a list of exhibits is insufficient to bind a correction.
function correctionLinks(s: z.output<typeof news>) {
  if (!s.amendment_submissions?.length) return s.amendments;
  const r = s.response.filings.recent;
  const selected = new Map((s.amendments ?? []).map(a => [a.accessionNumber, a.corrects_accession]));
  if (selected.size !== (s.amendments?.length ?? 0)) throw new MonitorError(400, 'AMBIGUOUS_AMENDMENT');
  for (const text of s.amendment_submissions) {
    const h = secHeader(text), index = r.accessionNumber.indexOf(h.accession);
    const timestamp = r.acceptanceDateTime[index];
    if (!text.startsWith('<SEC-DOCUMENT>' + h.accession + '.txt') || !text.trimEnd().endsWith('</SEC-DOCUMENT>') ||
        h.cik.padStart(10, '0') !== s.cik || !timestamp || secEasternTime(Date.parse(timestamp)) !== h.acceptance_local ||
        h.form !== r.form[index] || !h.form.endsWith('/A') || h.report_date !== r.reportDate[index]) {
      throw new MonitorError(400, 'AMENDMENT_HEADER_MISMATCH');
    }
    const primary = text.split('<DOCUMENT>', 3)[1] ?? '';
    const from = primary.indexOf('<TEXT>'), to = primary.indexOf('</TEXT>');
    const head = primary.slice(0, from);
    if (from < 0 || from > 4096 || to < from || primary.indexOf('</DOCUMENT>') < to ||
        /^<TYPE>([^\r\n]+)$/m.exec(head)?.[1]?.trim() !== h.form || !/^<SEQUENCE>1\s*$/m.test(head)) {
      throw new MonitorError(400, 'AMENDMENT_PRIMARY_DOCUMENT');
    }
    const content = extractPageEvidence(primary.slice(from + 6, to), { maxChars: 512_000, maxScripts: 0 }).text;
    const pattern = /\bthis amendment(?: no\.? \d+)? (?:to form (?:8-K|10-Q|10-K) )?(?:amends|corrects) (?:the )?(?:original )?(?:(?:current|quarterly|annual) report on )?form (8-K|10-Q|10-K) \(?(?:sec )?accession(?: (?:number|no\.?))?[ #:\t]+(\d{10}-\d{2}-\d{6})\b/gi;
    const refs = [...content.replace(/\s+/g, ' ').matchAll(pattern)];
    const ref = refs[0]?.[2], original = ref && r.accessionNumber.indexOf(ref);
    if (refs.length !== 1 || !ref || typeof original !== 'number' || original < 0 ||
        refs[0]![1]!.toUpperCase() !== r.form[original] || r.form[original] + '/A' !== h.form ||
        r.reportDate[original] !== h.report_date || !r.acceptanceDateTime[original] ||
        Date.parse(r.acceptanceDateTime[original]!) >= Date.parse(timestamp) ||
        (selected.has(h.accession) && selected.get(h.accession) !== ref)) {
      throw new MonitorError(400, 'AMBIGUOUS_AMENDMENT');
    }
    selected.set(h.accession, ref);
  }
  return [...selected].map(([accessionNumber, corrects_accession]) => ({ accessionNumber, corrects_accession }));
}

function issuerOriginal(s: z.output<typeof news>, h?: ReturnType<typeof secHeader>) {
  const page = s.issuer_page!;
  if (!h || h.cik.padStart(10, '0') !== s.cik || !s.response.filings.recent.accessionNumber.includes(h.accession)) {
    throw new MonitorError(400, 'UNBOUND_EXHIBIT');
  }
  const domain = normalizePublicDomain(s.response.investorWebsite ?? '');
  if (!domain || normalizePublicDomain(page.url) !== domain || !page.url.startsWith('https://') ||
    Date.parse(page.observed_at) > Date.parse(s.observed_at)) throw new MonitorError(400, 'ISSUER_PAGE_MISMATCH');
  const parsed = extractPageEvidence(page.html, { baseUrl: page.url, stripChrome: true, maxChars: 512_000 });
  const releases = parsed.jsonLd.filter(n => ['NewsArticle', 'Article', 'PressRelease'].includes(String(n['@type'])));
  if (releases.length !== 1 || (parsed.canonicalUrl && parsed.canonicalUrl !== page.url)) {
    throw new MonitorError(400, 'AMBIGUOUS_ISSUER_PAGE');
  }
  const meta = parse(z.object({ url: label, datePublished: instant }), releases[0]);
  if (meta.url !== page.url || Date.parse(meta.datePublished) > Date.parse(page.observed_at)) {
    throw new MonitorError(400, 'ISSUER_PAGE_MISMATCH');
  }
  // Compare exact visible bodies, ignoring formatting whitespace. A headline,
  // similar wording or a shared date does not establish document identity.
  const plain = (v: string) => v.normalize('NFC').replace(/\s+/gu, ' ').trim();
  const body = plain(parsed.text);
  const docs = s.sec_submission!.split('<DOCUMENT>', 66).slice(1);
  if (docs.length > 64 || body.length < 80) throw new MonitorError(400, 'EXHIBIT_COVERAGE');
  const matches = [];
  for (const doc of docs) {
    const start = doc.indexOf('<TEXT>'), end = doc.indexOf('</TEXT>');
    if (start < 0 || start > 4096 || end <= start || doc.indexOf('</DOCUMENT>') < end) continue;
    const head = doc.slice(0, start);
    const type = /^<TYPE>(EX-99\.0?1)\s*$/im.exec(head)?.[1];
    const file = /^<FILENAME>([a-zA-Z0-9_-][a-zA-Z0-9._-]{0,120}\.html?)\s*$/im.exec(head)?.[1];
    if (!type || !file || end - start > 512_000) continue;
    const text = extractPageEvidence(doc.slice(start + 6, end), { stripChrome: true, maxChars: 512_000, maxScripts: 0 }).text;
    if (plain(text) === body) matches.push({ type: type.toUpperCase(), file, body_id: digest(body) });
  }
  if (matches.length !== 1) throw new MonitorError(400, 'EXHIBIT_BODY_MISMATCH');
  return { cik: s.cik, accession: h.accession, identifier: digest(page.url), datePublished: meta.datePublished,
    exhibit: matches[0]! };
}
const subjects = [
  ['1.01', /\b(?:definitive|material|merger|supply|licens(?:e|ing)) agreement\b/i],
  ['1.02', /\b(?:terminates?|termination of|cancels?) (?:the |a )?(?:\w+ ){0,3}(?:agreement|contract)\b/i],
  ['2.01', /\b(?:completes?|completed|closes?|closed) (?:the |a )?(?:\w+ ){0,2}(?:acquisition|merger|divestiture)\b/i],
  ['2.02', /\b(?:earnings|quarterly results|financial results|quarter results)\b/i],
  ['5.02', /\b(?:ceo|cfo|chief executive officer|chief financial officer|director) (?:steps down|resigns|appointed|departs)\b/i],
] as const;
function projectNews(s: z.output<typeof news>): Prepared {
  const { cik, time_zone, observed_at, decision_at, coverage_complete, issuer_releases } = s;
  if (cik !== s.response.cik || issuer_releases?.some(r => r.cik !== cik)) throw new MonitorError(400, 'ISSUER_MISMATCH');
  const source = s.response.filings.recent;
  const unique = new Set(source.accessionNumber);
  if (!Object.values(source).every(col => col.length === unique.size)) throw new MonitorError(400, 'AMBIGUOUS_SEC_ROWS');
  const amendments = correctionLinks(s);
  const wanted = new Set((amendments ?? []).flatMap(a => [a.accessionNumber, a.corrects_accession]));
  const articles = [], hints: Parameters<typeof candidateFiling>[0][] = [];
  const words = (t?: string) => normalize(t).replace(/[^\p{N}\p{L}]+/gu, ' ').trim();
  const legal = words(s.response.name);
  for (const n of s.articles) {
    if (n.available_at && Date.parse(n.available_at) > Date.parse(observed_at)) throw new MonitorError(400, 'ARTICLE_CLOCK');
    const entity = n.about?.identifier;
    const declared = normalize(entity?.propertyID) === 'cik' ? entity!.value.padStart(10, '0') : undefined;
    if (declared && declared !== cik) throw new MonitorError(400, 'ISSUER_MISMATCH');
    const info = { identifier: n.identifier, isBasedOn: n.isBasedOn, datePublished: n.datePublished };
    if (n.citation) {
      const link = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d{1,10})\/(\d{10})(\d{2})(\d{6})\//.exec(n.citation);
      if (!link || link[1]!.padStart(10, '0') !== cik) throw new MonitorError(400, 'ISSUER_MISMATCH');
      wanted.add(link.slice(2).join('-'));
      if (!n.revised) { articles.push({ ...info, citation: n.citation }); continue; }
    }
    const named = !!legal && (n.about?.name ? legal === words(n.about.name)
      : legal.length >= 5 && (' ' + words(n.headline) + ' ').includes(' ' + legal + ' '));
    hints.push({ ...info, cik, issuer_evidence: declared ? 'CIK' : named ? 'LEGAL_NAME' : 'UNKNOWN',
      revised: n.revised, items: subjects.filter(([, re]) => re.test(n.headline ?? '')).map(([key]) => key) });
  }
  // Keep all potentially related amendments, including those lacking explicit
  // links. An unrelated recent form must never replace a missing original.
  const keys = source.accessionNumber.flatMap((a, i) => wanted.has(a) || source.form[i]!.endsWith('/A') ||
    hints.some(n => candidateFiling(n, source.form[i]!, source.items[i]!, source.acceptanceDateTime[i])) ? [i] : []);
  if (!keys.length && !hints.length) throw new MonitorError(400, 'ACCESSION_NOT_IN_RECENT');
  if (keys.length > 128) throw new MonitorError(400, 'SEC_ROW_LIMIT');
  const recent = Object.fromEntries(Object.entries(source).map(([key, col]) => [key, keys.map(i => col[i])]));
  const header = s.sec_submission ? secHeader(s.sec_submission) : undefined;
  if (s.issuer_page && !wanted.has(header?.accession ?? '')) throw new MonitorError(400, 'UNBOUND_EXHIBIT');
  const releases = s.issuer_page ? [...(issuer_releases ?? []), issuerOriginal(s, header)] : issuer_releases;
  const sample = { observed_at, coverage_complete, articles, issuer_releases: releases,
    ...(hints.length && { unlinked_news: hints }),
    ...(keys.length && { edgar: { cik, filings: { recent }, amendments, header } }) };
  return { product: filings.slug, input: { ciks: [cik], time_zone, decision_at, wire_order: s.wire_order, samples: [sample] } };
}

export function projectLocalDisclosures(raw: unknown): Prepared | undefined {
  if (!raw || typeof raw !== 'object' || !('source' in raw)) return;
  const prepared = raw.source === 'openai-responses' ? projectSearch(parse(serp, raw))
    : raw.source === 'award-postings' && 'board' in raw ? projectPublicBoard(parse(publicAwardDocument, raw))
    : raw.source === 'award-postings' ? projectPostings(parse(ats, raw))
    : raw.source === 'edgar-news' ? projectNews(parse(news, raw)) : undefined;
  if (!prepared) return;
  if (Buffer.byteLength(JSON.stringify(prepared)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  snapshot(prepared.product === filings.slug ? filings : prepared.product === hiring.slug ? hiring : visibility, prepared.input);
  return prepared;
}

export { news as edgarNewsDocument };
export { indexDirective, metaNoindex };
export const pageResponse = serp.shape.page_response.unwrap();
