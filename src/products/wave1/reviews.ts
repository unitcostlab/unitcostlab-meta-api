import { z } from 'zod';
import { recentSample } from '../../combos/tools/local-review-inflection.js';
import { boundedArray } from '../../core/bounded-array.js';
import { supportedCurrencies } from '../../core/currency.js';
import { defineProduct } from '../define.js';

const id = z.string().trim().min(1).max(80);
const time = z.string().datetime({ offset: true });
const comparison = z.strictObject({
  item_id: id, portion: id, channel: z.enum(['dine_in', 'pickup', 'delivery']),
  currency: z.string().refine(code => supportedCurrencies.has(code)),
  price_minor: z.number().int().min(0).max(1_000_000_000).describe('Item subtotal in minor units before tips, delivery and service charges.'),
});
const review = z.strictObject({
  review_id: id, rating: z.number().int().min(1).max(5), published_at: time,
  issue: id.optional().describe('Normalized issue code shared by all branches.'),
  receipt: comparison.extend({ purchased_at: time }).optional(),
}).refine(r => !r.receipt || Date.parse(r.receipt.purchased_at) <= Date.parse(r.published_at), 'Receipt postdates review.');
const menu = comparison.extend({ effective_at: time, discontinued_at: time.optional() })
  .refine(r => !r.discontinued_at || Date.parse(r.discontinued_at) > Date.parse(r.effective_at), 'Invalid menu validity window.');
const branch = z.strictObject({
  place_id: id, source_place_id: id, lifetime_rating: z.number().min(1).max(5),
  lifetime_review_count: z.number().int().positive().max(100_000_000),
  reviews: boundedArray(review, 100), menu: boundedArray(menu, 100).default([]),
});
const inputSchema = z.strictObject({
  brand: id, format: id.describe('One comparable operating format per batch.'), as_of: time,
  window_days: z.number().int().min(1).max(365).default(30),
  min_reviews: z.number().int().min(5).max(50).default(8), drop_threshold: z.number().min(0.3).max(3).default(0.7),
  branches: boundedArray(branch, 12, 1),
}).refine(v => new Set(v.branches.map(b => b.place_id)).size === v.branches.length, 'Each place ID may appear once.');
const receiptCheck = z.object({
  review_id: id, item_id: id, verdict: z.enum(['NO_COMPARABLE_MENU', 'AMBIGUOUS_MENU', 'UNAVAILABLE_ITEM', 'REVIEW_PRICE', 'MATCH']),
  difference_minor: z.number().nullable(), currency: z.string(),
});
function menuKey(row: z.infer<typeof comparison>) {
  return JSON.stringify([row.item_id, row.channel, row.portion, row.currency]);
}

function sameRevision(a: z.infer<typeof review>, b: z.infer<typeof review>) {
  if (a.rating !== b.rating || a.issue !== b.issue) return false;
  const x = a.receipt, y = b.receipt;
  if (!x || !y) return x === y;
  return x.price_minor === y.price_minor && menuKey(x) === menuKey(y) && Date.parse(x.purchased_at) === Date.parse(y.purchased_at);
}

const endsAt = (row: z.infer<typeof menu>) => row.discontinued_at ? Date.parse(row.discontinued_at) : Infinity;

function store(place: string, ratings: number[]) {
  return { place_id: place, source_place_id: place, lifetime_rating: 4.6, lifetime_review_count: 1200,
    reviews: ratings.map((rating, i) => ({ review_id: place + i, rating, published_at: '2026-12-1' + i + 'T12:00:00Z',
      ...(rating <= 2 ? { issue: 'late_service' } : {}) })),
  };
}
const sample = { brand: 'Harbor', format: 'cafes', as_of: '2026-12-20T00:00:00Z', branches: [store('east', [1, 2, 3, 2, 5, 3, 2, 1])] };
const latte = { item_id: 'latte', channel: 'pickup', currency: 'USD', portion: '8oz', price_minor: 400 };
const menuPayload = { ...sample, branches: [{
  ...sample.branches[0], menu: [{ ...latte, effective_at: '2026-12-01T00:00:00Z' }],
  reviews: [{ review_id: 'receipt-1', rating: 1, published_at: '2026-12-12T02:00:00Z',
    receipt: { ...latte, price_minor: 525, purchased_at: '2026-12-12T01:30:00Z' } }],
}] };

export const reviews = defineProduct({
  index: 24, slug: 'local-review-inflection', shortLabel: '#24 Review Cliff',
  title: 'Branch Review Drop & Menu Price Check', domain: 'Local operations',
  audience: 'Franchise operators and review managers', matrixGroup: 'ecommerce-intel',
  creditsPerCall: 4, tags: ['ratings', 'branches', 'reviews', 'menu', 'reputation'],
  description: 'Prioritize branch visits and chain issues using time-stamped reviews against lifetime and prior-window ratings. Check dated receipts against the applicable menu. Read decision.action and affected branch indexes.',
  inputSchema, inputExample: sample,
  scenarios: [
    { id: 'C13', title: 'Identify a branch rating drop', summary: 'Filter by publication time before checking the sample against lifetime rating.', payload: sample },
    { id: 'B029', title: 'Isolate a recurring chain complaint', summary: 'Compare two branches with repeated delays against a stable third branch.', payload: {
      ...sample, branches: [...sample.branches, store('west', [2, 2, 2, 2, 3, 4, 5, 5]), store('central', [4, 4, 5, 5, 5, 5, 4, 5])],
    } },
    { id: 'B027', title: 'Reconcile a menu price complaint', summary: 'Check a dated receipt for the same serving, item, channel and currency.', payload: menuPayload },
  ],
  outputSchema: z.object({
    decision: z.object({
      action: z.enum(['CHECK_CHAIN', 'INSPECT_BRANCH', 'CHECK_RECEIPTS', 'FIX_PLACE_LINK', 'COLLECT_REVIEWS', 'MONITOR']),
      branch_indexes: z.array(z.number().int()).describe('Zero-based branches for the first action.'),
    }),
    brand: id, format: id, as_of: time, branches: z.array(z.object({
      place_id: id, verdict: z.enum(['IDENTITY_MISMATCH', 'INSUFFICIENT_SAMPLE', 'INSPECT_RECENT_REVIEWS', 'STABLE']),
      recent_count: z.number(), recent_mean: z.number().nullable(), drop_stars: z.number().nullable(), low_ratings: z.number(),
      prior: z.object({
        count: z.number().int(), mean: z.number().nullable(), drop_stars: z.number().nullable(),
      }).optional().describe('Preceding equal window, excluding any review ID also in the current window. An insufficient baseline has no delta.'),
      duplicates: z.number(), conflicting_ids: z.number().int().optional().describe('IDs excluded because the latest revisions disagree at the same instant.'),
      outside_window: z.number(), menu_checks: z.array(receiptCheck), repeated_issues: z.array(id),
    })),
    chain_issues: z.array(z.object({ issue: id, place_ids: z.array(id) })), limitation: z.string(),
  }),
  run(input) {
    const candidates = new Map<string, string[]>();
    const asOf = Date.parse(input.as_of);
    const start = asOf - input.window_days * 86_400_000;
    let comparable = 0;
    const branches = input.branches.map(b => {
      if (b.place_id !== b.source_place_id) return {
        place_id: b.place_id, verdict: 'IDENTITY_MISMATCH', recent_count: 0, recent_mean: null, drop_stars: null,
        low_ratings: 0, duplicates: 0, outside_window: 0, menu_checks: [], repeated_issues: [],
      };
      const { unique, duplicates, conflicts, outside } = recentSample(b.reviews, asOf, input.window_days, sameRevision);
      const previous = recentSample(b.reviews, asOf, 2 * input.window_days, sameRevision).unique
        .filter(r => Date.parse(r.published_at) < start);
      const menus = new Map<string, typeof b.menu>();
      for (const m of b.menu) {
        const list = menus.get(menuKey(m)) ?? [];
        list.push(m);
        menus.set(menuKey(m), list);
      }
      for (const list of menus.values()) list.sort((a, b) => Date.parse(b.effective_at) - Date.parse(a.effective_at));
      const issues = new Map<string, number>();
      const menu_checks = [];
      let total = 0, low = 0;
      for (const r of unique) {
        total += r.rating;
        if (r.rating <= 2) {
          low++;
          if (r.issue) issues.set(r.issue, (issues.get(r.issue) ?? 0) + 1);
        }
        if (r.receipt) {
          const { purchased_at, currency, item_id, price_minor } = r.receipt;
          const date = Date.parse(purchased_at);
          const versions = menus.get(menuKey(r.receipt)) ?? [];
          const m = versions.find(row => Date.parse(row.effective_at) <= date);
          const ambiguous = m && versions.some(v => Date.parse(v.effective_at) === Date.parse(m.effective_at) &&
            (v.price_minor !== m.price_minor || endsAt(v) !== endsAt(m)));
          const inactive = m && endsAt(m) <= date;
          const difference_minor = !m || ambiguous || inactive ? null : price_minor - m.price_minor;
          const verdict = !m ? 'NO_COMPARABLE_MENU' : ambiguous ? 'AMBIGUOUS_MENU' :
            inactive ? 'UNAVAILABLE_ITEM' : difference_minor ? 'REVIEW_PRICE' : 'MATCH';
          menu_checks.push({ review_id: r.review_id, item_id, currency, verdict, difference_minor });
        }
      }
      const enough = unique.length >= input.min_reviews && b.lifetime_review_count >= unique.length + previous.length;
      const repeated_issues = [...issues].filter(([, n]) => n >= 2).map(([issue]) => issue);
      if (enough) {
        comparable++;
        for (const issue of repeated_issues) {
          const places = candidates.get(issue) ?? [];
          places.push(b.place_id);
          candidates.set(issue, places);
        }
      }
      const mean = unique.length ? total / unique.length : null;
      const drop = mean === null ? null : b.lifetime_rating - mean;
      const priorMean = previous.length >= input.min_reviews ? previous.reduce((sum, r) => sum + r.rating, 0) / previous.length : null;
      const change = enough && priorMean !== null ? priorMean - mean! : null;
      const verdict = !enough ? 'INSUFFICIENT_SAMPLE' : low >= 3 && Math.max(drop!, change ?? 0) + 1e-9 >= input.drop_threshold
        ? 'INSPECT_RECENT_REVIEWS' : 'STABLE';
      return { place_id: b.place_id, verdict, recent_count: unique.length, recent_mean: mean === null ? null : Number(mean.toFixed(3)),
        ...(previous.length && { prior: { count: previous.length, mean: priorMean === null ? null : Number(priorMean.toFixed(3)),
          drop_stars: change === null ? null : Number(change.toFixed(3)) } }),
        drop_stars: drop === null ? null : Number(drop.toFixed(3)), low_ratings: low, duplicates, outside_window: outside,
        ...(conflicts && { conflicting_ids: conflicts }), menu_checks, repeated_issues };
    });
    const chain_issues = comparable < 3 ? [] : [...candidates].filter(([, ids]) => ids.length >= 2).map(([issue, place_ids]) => ({ issue, place_ids }));
    const chain = new Set(chain_issues.flatMap(c => c.place_ids));
    const tasks = branches.map(b => chain.has(b.place_id) ? 'CHECK_CHAIN'
      : b.verdict === 'INSPECT_RECENT_REVIEWS' ? 'INSPECT_BRANCH'
      : b.menu_checks.some(c => c.verdict !== 'MATCH') ? 'CHECK_RECEIPTS'
      : b.verdict === 'IDENTITY_MISMATCH' ? 'FIX_PLACE_LINK'
      : b.verdict === 'INSUFFICIENT_SAMPLE' ? 'COLLECT_REVIEWS' : 'MONITOR');
    const action = (['CHECK_CHAIN', 'INSPECT_BRANCH', 'CHECK_RECEIPTS', 'FIX_PLACE_LINK', 'COLLECT_REVIEWS'] as const)
      .find(a => tasks.includes(a)) ?? 'MONITOR';
    return { brand: input.brand, format: input.format, as_of: input.as_of, branches, chain_issues,
      decision: { action, branch_indexes: tasks.flatMap((a, i) => a === action ? [i] : []) },
      limitation: 'Selected reviews can bias averages. Inspect after three low ratings and a threshold drop against either baseline. Chain alerts need two repeated reports at each of two branches and three comparable samples.' };
  },
});
