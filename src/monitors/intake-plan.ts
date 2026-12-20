// Offline, conditional procurement estimate. Never call vendors, buy a report,
// or infer free access from a missing price. All costs are integer micro-USD.
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import { limits, MonitorError, parse } from './contracts.js';
import { monitors } from './registry.js';

type Unit = 'once' | 'round' | 'question' | 'document' | 'pair';
type Profile = { scenario: string; needs: Record<string, Unit> };
const plans: Record<string, Profile> = {
  'openai-responses': { scenario: 'B001', needs: { responses: 'question', rankings: 'question' } },
  cloro: { scenario: 'B001', needs: { answers: 'question', rankings: 'question' } },
  greenhouse: { scenario: 'B009', needs: { event: 'once', jobs: 'round' } },
  'award-postings': { scenario: 'B010', needs: { award: 'once', posting_history: 'round' } },
  'edgar-news': { scenario: 'B067', needs: { submissions: 'round', articles: 'round', issuer_release: 'round' } },
  sec: { scenario: 'B098', needs: { submissions: 'round', forecasts: 'round' } },
  'meta-archive': { scenario: 'B016', needs: { complete_archive: 'round', comments: 'round' } },
  'anyapi-meta': { scenario: 'B016', needs: { all_pages: 'round', creative_labels: 'round' } },
  'cloro-ads': { scenario: 'B091', needs: { text_ads: 'round', authorized_domains: 'once' } },
  'switch-ledger': { scenario: 'B008', needs: { subscriptions: 'round', tickets: 'round' } },
  'anyapi-capterra': { scenario: 'B008', needs: { reviews: 'pair' } },
  'public-originals': { scenario: 'B036', needs: { original: 'document', publication_history: 'document' } },
};
for (const index of ['litescrape', 'serpapi', 'anyapi']) {
  plans[index + '-patents'] = { scenario: 'B036', needs: {
    discovery: 'round', original: 'document', publication_history: 'document',
  } };
}
const instant = z.string().max(40).datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const quote = z.strictObject({
  // A hard all-in ceiling must include fixed fees, variable usage, any
  // minimum, and the largest page. Token rates alone are insufficient.
  valid_from: instant, valid_until: instant,
  max_microusd_per_attempt: z.number().int().min(0).max(1_000_000_000),
  calls_per_unit: z.number().int().min(1).max(64), retries: z.number().int().min(0).max(3),
});
const line = z.strictObject({
  evidence: z.string().regex(/^[a-z_]{1,40}$/),
  on_hand: z.number().int().min(0).max(2048).default(0),
  quotes: boundedArray(quote, 8).default([]),
});
// Distinguish batch exports from the bounded HTTP reads of an explicit
// local --fetch. A hard price per export is not a price per page.
const direct = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('award-postings'), archive: z.boolean().default(false) }),
  z.strictObject({ kind: z.literal('meta-archive'), max_pages: z.number().int().min(1).max(8).default(8),
    with_comments: z.boolean().default(false) }),
  z.strictObject({ kind: z.literal('arxiv'), publication_history: z.boolean().default(false) }),
  z.strictObject({ kind: z.literal('ep'), lookup_date: z.boolean().default(false) }),
]);
const plan = z.strictObject({
  source: z.string().min(1).max(40), as_of: instant, through: instant,
  direct: direct.optional(),
  rounds: z.number().int().min(1).max(limits.max_samples),
  questions: z.number().int().min(1).max(limits.max_samples).optional(),
  originals_per_round: z.number().int().min(1).max(32).optional(),
  with_backlinks: z.literal(true).optional(), with_page_check: z.literal(true).optional(),
  with_counter_reviews: z.literal(true).optional(),
  with_submission: z.literal(true).optional(), discover_release: z.literal(true).optional(),
  max_amendments: z.number().int().min(1).max(4).optional(),
  scenario: z.enum(['B046', 'B067', 'B098']).optional(),
  budget_microusd: z.number().int().nonnegative().safe(), evidence: boundedArray(line, 8).default([]),
});

export function planIntake(raw: unknown) {
  const p = parse(plan, raw);
  const profile = Object.hasOwn(plans, p.source) ? plans[p.source] : undefined;
  if (!profile) throw new MonitorError(400, 'UNKNOWN_IMPORT_PLAN');
  const start = Date.parse(p.as_of), end = Date.parse(p.through);
  const needs = { ...profile.needs };
  const scenario = p.scenario ?? (p.with_backlinks ? 'B073' : profile.scenario);
  const monitor = monitors.find(m => m.scenarios.some(s => s.id === scenario))!;
  const search = profile.scenario === 'B001';
  if (start > end || end - start > limits.max_retention_days * 86_400_000 ||
      search !== !!p.questions || (profile.scenario === 'B036') !== !!p.originals_per_round ||
      (p.scenario && !((p.source === 'sec' && ['B046', 'B098'].includes(p.scenario)) ||
        (p.source === 'edgar-news' && ['B046', 'B067'].includes(p.scenario)))) ||
      (p.with_submission && p.source !== 'edgar-news') || ((p.discover_release || p.max_amendments) && !p.with_submission) ||
      (p.with_backlinks && p.source !== 'cloro') || (p.with_page_check && p.source !== 'openai-responses') ||
      (p.with_counter_reviews && p.source !== 'switch-ledger')) throw new MonitorError(400, 'INVALID_PLAN_SCOPE');
  if (p.with_backlinks) needs.backlinks = 'round';
  if (p.with_page_check) needs.page = 'once';
  if (p.with_counter_reviews) needs.reviews = 'pair';
  if (p.with_submission) needs.filing_archive = 'round';
  if (p.discover_release) needs.issuer_index = 'round';
  if (scenario === 'B046') {
    delete needs.forecasts;
    needs.articles = 'round';
    needs.fiscal_period = 'once';
  }
  const units: Record<Unit, number> = { once: 1, round: p.rounds, question: p.rounds * (p.questions ?? 1),
    pair: p.rounds * 2, document: p.rounds * (p.originals_per_round ?? 1) };
  let samples = search ? units.question : p.source === 'anyapi-capterra' ? units.pair : p.rounds;
  const fixed = new Map<string, number>();
  if (p.max_amendments) {
    needs.amendment_archive = 'round';
    fixed.set('amendment_archive', p.rounds * p.max_amendments);
  }
  if (p.direct) {
    const d = p.direct;
    const paper = d.kind === 'arxiv' || d.kind === 'ep';
    if (p.source !== (paper ? 'public-originals' : d.kind) || (paper && p.originals_per_round !== 1)) {
      throw new MonitorError(400, 'INVALID_PLAN_SCOPE');
    }
    const reserve = (key: string, perRound = 1) => {
      needs[key] = 'round';
      fixed.set(key, p.rounds * perRound);
    };
    switch (d.kind) {
      case 'award-postings':
        reserve('award');
        reserve('posting_history');
        if (d.archive) {
          reserve('archive_index');
          reserve('archive_replay', 4);
          samples += 4 * p.rounds;
        }
        break;
      case 'meta-archive':
        delete needs.complete_archive;
        reserve('archive_page', d.max_pages);
        if (!d.with_comments) delete needs.comments;
        break;
      case 'arxiv':
        reserve('discovery');
        reserve('original');
        if (d.publication_history) reserve('publication_history');
        break;
      case 'ep':
        if (d.lookup_date) reserve('date_hint');
        reserve('original');
        // The EPO publication XML contains the date. No second purchase.
        delete needs.publication_history;
        break;
    }
  }
  if (samples > limits.max_samples) throw new MonitorError(400, 'SAMPLE_LIMIT');
  const provided = new Map(p.evidence.map(row => [row.evidence, row]));
  if (provided.size !== p.evidence.length || p.evidence.some(r => !Object.hasOwn(needs, r.evidence))) {
    throw new MonitorError(400, 'INVALID_EVIDENCE_LINES');
  }
  let ceiling = 0, calls = 0;
  const missing: string[] = [];
  const lines = Object.entries(needs).map(([evidence, unit]) => {
    const count = fixed.get(evidence) ?? units[unit] * (p.discover_release && evidence === 'issuer_release' ? 3 : 1);
    const row = provided.get(evidence);
    if (fixed.has(evidence) && row && (row.on_hand || row.quotes.some(q => q.calls_per_unit !== 1 || q.retries !== 0))) {
      throw new MonitorError(400, 'DIRECT_FETCH_REQUIRES_PER_REQUEST_QUOTE', { evidence });
    }
    const needed = count - (row?.on_hand ?? 0);
    if (needed < 0) throw new MonitorError(400, 'EXCESS_ARCHIVE_CREDIT', { evidence });
    const base = { evidence, units: count, needed };
    if (!needed) return { ...base, calls: 0, max_microusd: 0 };
    const best = row?.quotes.flatMap((q, quote_index) => {
      if (Date.parse(q.valid_from) > start || Date.parse(q.valid_until) < end) return [];
      const attempts = needed * q.calls_per_unit * (1 + q.retries);
      return [{ calls: attempts, max_microusd: attempts * q.max_microusd_per_attempt, quote_index }];
    }).sort((a, b) => a.max_microusd - b.max_microusd || a.calls - b.calls)[0];
    if (!best) {
      missing.push(evidence);
      return { ...base, calls: null, max_microusd: null };
    }
    calls += best.calls;
    ceiling += best.max_microusd;
    return { ...base, ...best };
  });
  const complete = !missing.length;
  // Related charges are reported separately. A zero-claim period earns no
  // credits. In particular the worker may never spend the caller's estimate.
  const one = Math.round(monitor.credits * CREDIT_UNIT_USD * 1_000_000);
  return {
    product: monitor.slug, scenario, source: p.source,
    ...(p.direct && { direct: p.direct, max_direct_gets: [...fixed.values()].reduce((a, b) => a + b, 0) }),
    action: !complete ? 'NEED_HARD_CAP' : ceiling > p.budget_microusd ? 'OVER_BUDGET' : 'CHECK_COVERAGE',
    samples, lines, missing, max_calls: complete ? calls : null, max_collection_microusd: complete ? ceiling : null,
    shortfall_microusd: complete ? Math.max(0, ceiling - p.budget_microusd) : null,
    one_preview_or_claim_credits: monitor.credits, with_one_at_list_microusd: complete ? ceiling + one : null,
    automatic_spend_microusd: 0, coverage_verified: false,
  };
}
