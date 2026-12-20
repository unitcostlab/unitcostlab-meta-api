// Quote by default. A one-shot, explicitly authorized local measurement; this
// command never starts a scheduler, stores a prompt or submits a report.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { extractCanonicalUrl } from '../core/text-extract.js';
import { MonitorError, limits, parse, snapshot } from './contracts.js';
import { planIntake } from './intake-plan.js';
import { cloroScope, cloroSurface, projectCapture, type Prepared } from './source-projections.js';
import { localClient, startRound, type IntakeClient } from './search-gateway.js';
import { pageCommitment, visibility, visibilityEdit } from './visibility.js';
import { indexDirective, metaNoindex, pageResponse } from './local-disclosures.js';

const iso = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const cap = z.number().int().positive().max(200_000);
export const searchRequest = z.strictObject({
  site_domain: z.string().max(253).regex(/^[a-z0-9.-]+$/i).refine(v => !!normalizePublicDomain(v)),
  country: z.string().regex(/^[A-Z]{2}$/), language: z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z]{2,8})?$/),
  questions: boundedArray(z.string().trim().min(1).max(2048).regex(/^[^\x00-\x1F\x7F]+$/u), 4, 1),
  days: boundedArray(z.string().date(), 30, 1), authorized_public_queries: z.literal(true).optional(),
  quote: z.strictObject({ valid_from: iso, valid_until: iso, answer_microusd: cap, ranking_microusd: cap }),
  budget_microusd: z.number().int().nonnegative().safe(),
  history: boundedArray(z.record(z.unknown()), limits.max_samples).default([]),
  review: z.strictObject({
    question_index: z.number().int().min(0).max(3), control_index: z.number().int().min(0).max(3).optional(),
    page_response: pageResponse, changed_at: iso.optional(), decision_at: iso.optional(), commitment: pageCommitment.optional(),
  }).optional(),
});
const digest = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 32);
const source = 'cloro.litescrape';
const rank = z.object({
  success: z.literal(true).optional(), error: z.never().nullish(),
  partial: z.literal(false).optional(), truncated: z.literal(false).optional(),
  search_metadata: z.object({ status: z.literal('Success') }).optional(),
  organic_results: boundedArray(z.object({ position: z.number().int(), link: z.string().max(2048) }), 10, 1),
  // Preserve every echoed filter until it has been checked. The run receipt
  // already binds the request, even for providers that omit this field.
  search_parameters: z.record(z.unknown()).optional(),
});
const firstPage = { google_domain: 'google.com', device: 'desktop', start: 0, num: 10 } as const;
function matchesPage(echo: Record<string, unknown>, params: Record<string, string | number>) {
  return Object.entries(echo).every(([key, value]) => {
    if (key === 'engine') return value === 'google';
    if (!Object.hasOwn(params, key)) return false;
    const expected = params[key];
    return value === expected || (typeof expected === 'number' && value === String(expected));
  });
}
const line = (evidence: string, ceiling: number, terms: z.output<typeof searchRequest>['quote']) => ({
  evidence, quotes: [{ valid_from: terms.valid_from, valid_until: terms.valid_until,
    calls_per_unit: 1, retries: 0, max_microusd_per_attempt: ceiling }],
});

function bindReview(review: NonNullable<z.output<typeof searchRequest>['review']>, ids: string[], market: string, model: string) {
  const page = review.page_response;
  const header = (key: string) => {
    const values = Object.entries(page.headers).filter(([k]) => k.toLowerCase() === key);
    if (values.length > 1) throw new MonitorError(400, 'DUPLICATE_PAGE_HEADER');
    return values[0]?.[1].trim();
  };
  if (review.question_index >= ids.length || (review.control_index !== undefined && review.control_index >= ids.length)) {
    throw new MonitorError(400, 'UNKNOWN_QUESTION');
  }
  if (Date.parse(page.observed_at) > Date.now() || (review.decision_at && Date.parse(review.decision_at) > Date.now())) {
    throw new MonitorError(400, 'FUTURE_CAPTURE');
  }
  return parse(visibilityEdit, {
    model, market, source_id: source, page: page.url, query_id: ids[review.question_index],
    ...(review.control_index !== undefined && { control_query_id: ids[review.control_index] }),
    changed_at: review.changed_at, decision_at: review.decision_at, commitment: review.commitment,
    http: { observed_at: page.observed_at, url: page.url, status: page.status, final_url: page.final_url,
      canonical: extractCanonicalUrl(page.body, page.final_url),
      x_robots_tag: indexDirective(header('x-robots-tag') ?? ''), meta_noindex: metaNoindex(page.body),
      ...(review.commitment && { revision: header('x-revision') }) },
  });
}

export async function measureSearch(raw: unknown, collect = false, injected?: IntakeClient, prior?: ReadonlySet<string>) {
  const s = parse(searchRequest, raw);
  const { site_domain, quote, days, questions, country, language, history } = s;
  const ids = questions.map(digest), market = country + '-' + language + '-desktop';
  if (new Set(questions.map(q => q.normalize('NFKC').toLowerCase().replace(/\s+/g, ' '))).size !== ids.length ||
      days.some((d, i) => i > 0 && d <= days[i - 1]!)) throw new MonitorError(400, 'DUPLICATE_OR_UNORDERED_PLAN');
  const report = planIntake({ source: 'cloro', as_of: days[0] + 'T00:00:00Z', through: days.at(-1) + 'T23:59:59.999Z',
    rounds: days.length, questions: questions.length, budget_microusd: s.budget_microusd, evidence: [
      line('answers', quote.answer_microusd, quote), line('rankings', quote.ranking_microusd, quote),
    ] });
  const day = new Date().toISOString().slice(0, 10);
  const seen = new Set<string>(), captured = new Set<string>();
  let model = cloroSurface;
  if (history.length) {
    snapshot(visibility, { site_domain, samples: history });
    model = String(history[0]!.model);
    if (model !== cloroSurface && !/^chatgpt-consumer-web\.[a-f0-9]{32}$/.test(model)) {
      throw new MonitorError(400, 'INVALID_ROUND_HISTORY');
    }
    for (const sample of history) {
      const date = new Date(String(sample.observed_at)).toISOString().slice(0, 10);
      const k = String(sample.query_id) + ':' + date;
      if (!days.includes(date) || !ids.includes(String(sample.query_id)) || !sample.capture_id ||
          sample.model !== model || sample.market !== market || sample.source_id !== source ||
          seen.has(k) || captured.has(String(sample.capture_id)) || sample.available_at !== sample.observed_at ||
          typeof sample.ranked_at !== 'string' || sample.ranked_at.slice(0, 10) !== date ||
          Date.parse(sample.ranked_at) > Date.parse(String(sample.observed_at)) ||
          Date.parse(String(sample.observed_at)) - Date.parse(sample.ranked_at) > 3_600_000) {
        throw new MonitorError(400, 'INVALID_ROUND_HISTORY');
      }
      seen.add(k);
      captured.add(String(sample.capture_id));
    }
  }
  const gaps = () => days.flatMap(d => ids.flatMap((q, i) =>
    seen.has(q + ':' + d) ? [] : [{ day: d, question_index: i }]));
  const mapping = ids.map((query_id, question_index) => ({ query_id, question_index }));
  const plan = { ...report, market, model, source_id: source, mapping };
  const samples = [...history];
  const edit = s.review && bindReview(s.review, ids, market, model);
  const prepared: Prepared = { product: visibility.slug, input: { site_domain, samples, ...(edit && { edit }) } };
  if (samples.length) {
    snapshot(visibility, prepared.input);
    if (Buffer.byteLength(JSON.stringify(prepared)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  }
  if (!collect) return { plan, pending: gaps(), prepared: samples.length ? prepared : null, receipts: [] };
  if (!s.authorized_public_queries) throw new MonitorError(400, 'PUBLIC_QUERY_CONSENT_REQUIRED');
  if (report.action !== 'CHECK_COVERAGE') throw new MonitorError(400, report.action);
  const due = gaps().filter(g => g.day === day);
  if (!due.length) throw new MonitorError(400, 'NO_MEASUREMENT_DUE');
  const budget = due.length * (quote.ranking_microusd + quote.answer_microusd);
  const { request: send, receipts } = startRound(injected ?? await localClient(), day, budget, prior);
  for (const { question_index } of due) {
    const query_id = ids[question_index]!, q = questions[question_index]!, gl = country.toLowerCase();
    try {
      // Cheap first. A missing first page never justifies buying an answer.
      const queryParams = { q, gl, hl: language, ...firstPage };
      const r = await send('litescrape', { queryParams }, quote.ranking_microusd);
      const ranking = parse(rank, r.output);
      const p = ranking.search_parameters, positions = ranking.organic_results;
      if ((p && !matchesPage(p, queryParams)) ||
          positions.some((row, i) => row.position !== i + 1)) throw new MonitorError(400, 'RANK_SCOPE_MISMATCH');
      const base = { source: 'cloro', site_domain, market, model, query_id, rank_source: 'litescrape', ranking };
      projectCapture({ ...base, observed_at: r.time, response: null });
      const a = await send('cloro', { body: { prompt: q, country, disableWebSearch: false,
        include: { searchQueries: true, shopping: false } } }, quote.answer_microusd);
      const observed_at = a.time;
      const received = cloroScope(a.output, market, q);
      if ((samples.length && received.model !== model) ||
        Date.parse(observed_at) < Date.parse(r.time) || Date.parse(observed_at) - Date.parse(r.time) > 3_600_000) {
        throw new MonitorError(400, 'ANSWER_SCOPE_MISMATCH');
      }
      model = received.model;
      plan.model = model;
      if (edit) edit.model = model;
      const item = projectCapture({ ...base, model, observed_at, response: a.output }).input.samples[0]!;
      const capture_id = digest(a.id);
      if (captured.has(capture_id) || !item.organic_urls || !item.visible_citations || !item.background_links) {
        throw new MonitorError(400, 'UNCONFIRMED_SEARCH');
      }
      const complete = { ...item, available_at: observed_at, ranked_at: r.time, capture_id };
      const next = { ...prepared.input, samples: [...samples, complete] };
      snapshot(visibility, next);
      if (Buffer.byteLength(JSON.stringify({ product: prepared.product, input: next })) > limits.max_body_bytes) {
        throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
      }
      samples.push(complete);
      captured.add(capture_id);
      seen.add(query_id + ':' + day);
    } catch (e) {
      const problem = e instanceof MonitorError ? e : new MonitorError(503, 'SEARCH_INTAKE_FAILED');
      throw new MonitorError(problem.status, problem.message, { ...problem.detail, question_index, receipts, pending: gaps(),
        ...(samples.length && { prepared }) });
    }
  }
  return { plan, pending: gaps(), prepared, receipts,
    settled_microusd: receipts.reduce((sum, r) => sum + r.cost_microusd, 0) };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--collect')) throw new MonitorError(400, 'UNKNOWN_FLAG');
  const chunks: Buffer[] = [];
  let n = 0;
  for await (const part of process.stdin) {
    n += part.length;
    if (n > 2 * 1024 * 1024) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    chunks.push(part);
  }
  const result = await measureSearch(JSON.parse(Buffer.concat(chunks).toString('utf8')), !!args.length);
  console.log(JSON.stringify(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => {
    console.error(JSON.stringify(e instanceof MonitorError ? { error: e.message, ...e.detail } : { error: 'INVALID_SEARCH_REQUEST' }));
    process.exitCode = 1;
  });
}
