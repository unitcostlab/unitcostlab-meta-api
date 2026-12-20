import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { defineMonitor } from './types.js';

const product = z.string().trim().toLowerCase().min(1).max(48).regex(/^[^\p{Cc}]+$/u);
const caseId = z.string().trim().regex(/^[\w.-]{1,64}$/);
const triggers = boundedArray(z.enum([
  'price', 'reliability', 'integration', 'export', 'features', 'support', 'usability', 'other',
]), 8);
const provenance = {
  origin_id: caseId.optional().describe('Original anonymous case ID, shared across verified copies. Never infer it from similar wording.'),
  incentivized: z.boolean().nullish(),
};
const report = z.strictObject({
  ...provenance,
  case_id: caseId.describe('Stable anonymous story ID. Reuse it for reposts and later updates.'),
  source: z.enum(['capterra', 'g2', 'reddit', 'hacker_news', 'other']),
  status: z.enum(['complaint', 'considering', 'switched']).describe('Use switched only for an explicit account of a completed move.'),
  from: product,
  to: product.optional(),
  triggers: triggers.default([]),
});
// Keep only the fields needed from G2 / Capterra. A shortlist or a review score
// carries no evidence of a completed move.
const reviewId = z.union([z.string().trim().regex(/^[\w.-]{1,54}$/), z.number().int().nonnegative().safe()]);
const productList = boundedArray(z.strictObject({ slug: product }), 10).nullish();
const review = z.discriminatedUnion('source', [
  z.strictObject({
    ...provenance,
    source: z.literal('capterra'), id: reviewId,
    product: product.describe('Normalized ID of the reviewed destination from the Capterra request.'),
    switchedFrom: productList, alternativesConsidered: productList,
    reason_tags: triggers.optional().describe('Tags derived from switchingReasons only. Do not upload raw text.'),
  }),
  z.strictObject({
    source: z.literal('g2'), id: reviewId, productSlug: product,
    switchedFrom: z.boolean().nullish().describe('A yes/no flag alone cannot identify the previous product.'),
  }),
]);
const schema = z.strictObject({
  products: z.tuple([product, product]).refine(([a, b]) => a !== b, 'Supply two different products.'),
  samples: boundedArray(z.strictObject({
    observed_at: z.string().max(40).datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value))),
    reports: boundedArray(report, 32).optional(),
    reviews: boundedArray(review, 50).optional().describe('Selected fields from G2 or Capterra items. Exclude raw comments and reviewer profiles.'),
  }).refine(s => s.reports || s.reviews, 'Supply reports or reviews.'), 64, 1),
}).refine(({ products, samples }) => samples.every(s => (s.reports ?? []).every(r =>
  products.includes(r.from) && (!r.to || products.includes(r.to)))), 'Reports must belong to the selected product pair.');

type Report = z.infer<typeof report>;

function groupCases({ products, samples }: z.output<typeof schema>) {
  const reports: Report[] = [];
  const unmatched = new Set<string>();
  const unidentified = new Set<string>();
  for (const sample of samples) {
    reports.push(...(sample.reports ?? []));
    for (const r of sample.reviews ?? []) {
      const case_id = r.source + '.' + r.id;
      if (r.source === 'g2') {
        if (r.switchedFrom && products.includes(r.productSlug)) unidentified.add(case_id);
        unmatched.add(case_id);
        continue;
      }
      const former = new Set(r.switchedFrom?.map(p => p.slug));
      const from = former.size === 1 ? former.values().next().value : undefined;
      if (!from || from === r.product || !products.includes(from) || !products.includes(r.product)) {
        unmatched.add(case_id);
        continue;
      }
      reports.push({
        case_id, source: r.source, origin_id: r.origin_id, incentivized: r.incentivized,
        status: 'switched', from, to: r.product, triggers: r.reason_tags ?? [],
      });
    }
  }
  // A later source can identify an earlier post as a copy. Join the complete
  // chain before counting, using a stable representative regardless of order.
  const parents = new Map<string, string>();
  const copies = new Set<string>();
  function root(id: string) {
    while (parents.has(id)) {
      const parent = parents.get(id)!;
      parents.set(id, parents.get(parent) ?? parent);
      id = parent;
    }
    return id;
  }
  for (const row of reports) {
    if (!row.origin_id || row.case_id === row.origin_id) continue;
    copies.add(row.case_id);
    const a = root(row.case_id), b = root(row.origin_id);
    if (a !== b) parents.set(a > b ? a : b, a > b ? b : a);
  }
  const cases = new Map<string, Report[]>();
  for (const row of reports) {
    const id = root(row.case_id);
    const group = cases.get(id) ?? [];
    group.push(row);
    cases.set(id, group);
    unmatched.delete(row.case_id);
    unidentified.delete(row.case_id);
  }
  return { cases, copies, repeat_reports: reports.length - cases.size, reviews_without_pair: unmatched.size,
    g2_switches_without_origin: unidentified.size };
}

export const churn = defineMonitor({
  slug: 'saas-churn-trigger-digest',
  title: 'SaaS switch triggers',
  audience: 'SaaS product and competitive research teams',
  description: 'Compare switches in both directions. Link reposts to original cases, separate incentives and open intent, and rank reasons supported by distinct moves. Accepts de-identified G2 and Capterra fields.',
  credits: 8,
  schema,
  scenarios: [{
    id: 'B008', title: 'Which issues led to a reported move between two tools?',
    input: {
      products: ['board-a', 'board-b'],
      samples: [
        { observed_at: '2026-05-01T09:00:00Z', reports: [
          { case_id: 'r1', source: 'reddit', status: 'switched', from: 'board-a', to: 'board-b', triggers: ['price'] },
          { case_id: 'r2', source: 'capterra', status: 'complaint', from: 'board-a', triggers: ['support'] },
        ] },
        { observed_at: '2026-05-08T09:00:00Z', reports: [
          { case_id: 'repost', origin_id: 'r1', source: 'hacker_news', status: 'switched', from: 'board-a', to: 'board-b', triggers: ['price'] },
          { case_id: 'r3', source: 'reddit', status: 'considering', from: 'board-a', to: 'board-b', triggers: ['export'] },
        ], reviews: [
          { id: 'r4', source: 'capterra', product: 'board-a', switchedFrom: [{ slug: 'board-b' }], reason_tags: ['integration'], incentivized: true },
          { id: 'r5', source: 'g2', productSlug: 'board-b', switchedFrom: true },
        ] },
      ],
    },
  }],
  analyze(input) {
    const { products, samples } = input;
    const { cases, copies, repeat_reports, reviews_without_pair, g2_switches_without_origin } = groupCases(input);
    const paths = products.map((from, i) => ({
      from, to: products[1 - i]!, cases: 0, triggers: new Map<string, number>(),
      flagged: new Map<string, number>(), pending: new Map<string, number>(),
      channels: new Map<string, Map<string, string>>(),
      sources: new Set<string>(), example_case_ids: [] as string[],
    }));
    let incentivized_switches = 0, switches_without_reason = 0;
    const excluded = { complaints_only: 0, considering: 0, incomplete_switches: 0, conflicting_paths: 0 };
    for (const [id, rows] of cases) {
      const switched = rows.filter(row => row.status === 'switched');
      if (!switched.length) {
        const intent = rows.filter(r => r.status === 'considering');
        if (!intent.length) { excluded.complaints_only++; continue; }
        excluded.considering++;
        for (const path of paths) {
          const attributed = intent.filter(r => r.from === path.from && r.to === path.to);
          for (const reason of new Set(attributed.flatMap(r => r.triggers))) {
            path.pending.set(reason, (path.pending.get(reason) ?? 0) + 1);
          }
        }
        continue;
      }
      // Never infer a missing destination or borrow a reason from an earlier complaint.
      const moves = switched.filter(row => row.to && row.to !== row.from);
      if (!moves.length) { excluded.incomplete_switches++; continue; }
      const from = moves[0]!.from;
      if (switched.some(row => row.from !== from || row.to === row.from)) {
        excluded.conflicting_paths++;
        continue;
      }
      const path = paths.find(p => p.from === from)!;
      path.cases++;
      const originals = moves.filter(row => !copies.has(row.case_id));
      path.example_case_ids.push(originals.map(r => r.case_id).sort()[0] ?? id);
      for (const row of originals) path.sources.add(row.source);
      const flagged = rows.some(r => r.incentivized);
      if (flagged) incentivized_switches++;
      const reasons = new Set((originals.length ? originals : moves).flatMap(row => row.triggers));
      if (!reasons.size) switches_without_reason++;
      for (const trigger of reasons) {
        path.triggers.set(trigger, (path.triggers.get(trigger) ?? 0) + 1);
        if (flagged) {
          path.flagged.set(trigger, (path.flagged.get(trigger) ?? 0) + 1);
          continue;
        }
        // A syndicated report cannot corroborate itself through two channels.
        const evidence = originals.filter(r => r.triggers.includes(trigger));
        const channels = new Set(evidence.map(r => r.source));
        if (channels.size === 1 && !channels.has('other')) {
          const independent = path.channels.get(trigger) ?? new Map<string, string>();
          for (const row of evidence) {
            const prior = independent.get(row.source);
            if (!prior || row.case_id < prior) independent.set(row.source, row.case_id);
          }
          path.channels.set(trigger, independent);
        }
      }
    }
    const priorities = paths.flatMap((path, i) => [...path.triggers].map(([trigger, count]) => {
      const flagged = path.flagged.get(trigger) ?? 0;
      const support = count - flagged;
      return {
        from: path.from, to: path.to, trigger, unflagged_cases: support, incentivized_cases: flagged,
        reverse_cases: paths[1 - i]!.triggers.get(trigger) ?? 0, open_intent_cases: path.pending.get(trigger) ?? 0,
        single_source_channels: path.channels.get(trigger)?.size ?? 0,
        evidence: support > 1 ? 'REPEATED' : support ? 'SINGLE_CASE' : 'INCENTIVIZED_ONLY',
      };
    })).sort((a, b) => b.unflagged_cases - a.unflagged_cases || b.single_source_channels - a.single_source_channels ||
      b.open_intent_cases - a.open_intent_cases ||
      a.trigger.localeCompare(b.trigger) || a.from.localeCompare(b.from));
    const best = priorities[0];
    // Give reviewers one traceable unflagged case per corroborating channel.
    // A path-level example may concern a different reason or an incentive.
    const examples = best && paths.find(p => p.from === best.from)?.channels.get(best.trigger);
    const reverseFlagged = best ? paths.find(p => p.from === best.to)?.flagged.get(best.trigger) ?? 0 : 0;
    const action = !best ? 'VERIFY_SWITCH_REASON' : !best.unflagged_cases ? 'CHECK_INCENTIVES'
      : best.reverse_cases - reverseFlagged >= best.unflagged_cases ? 'COMPARE_DIRECTIONS'
        : best.single_source_channels >= 2 ? 'TEST_MIGRATION_MESSAGE' : 'SEEK_CORROBORATION';
    const digest = {
      action,
      as_of: new Date(Math.max(...samples.map(s => Date.parse(s.observed_at)))).toISOString(),
      unique_cases: cases.size,
      repeat_reports, reviews_without_pair, g2_switches_without_origin, switches_without_reason, incentivized_switches,
      reported_switches: paths.reduce((sum, p) => sum + p.cases, 0),
      priorities: priorities.slice(0, 3),
      top_reason_examples: [...(examples ?? [])].sort(([a], [b]) => a.localeCompare(b)).slice(0, 2)
        .map(([source, case_id]) => ({ source, case_id })),
      ...(reverseFlagged ? { top_reason_reverse_incentivized: reverseFlagged } : {}),
      excluded,
      paths: paths.filter(p => p.cases).map(p => ({
        from: p.from, to: p.to, cases: p.cases,
        triggers: [...p.triggers].sort(([a, n], [b, m]) => m - n || a.localeCompare(b))
          .map(([trigger, cases]) => ({ trigger, cases })),
        sources: [...p.sources].sort(),
        example_case_ids: p.example_case_ids.sort().slice(0, 3),
      })),
      limitation: 'Top reasons by cases without a reported incentive. Unflagged incentives may be unknown. Self-reports cannot establish churn rates.',
    };
    while (digest.priorities.length > 1 && Buffer.byteLength(JSON.stringify(digest)) > 3072) digest.priorities.pop();
    while (digest.top_reason_examples.length && Buffer.byteLength(JSON.stringify(digest)) > 3072) digest.top_reason_examples.pop();
    return digest;
  },
});
