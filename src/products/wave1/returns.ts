import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { defineProduct } from '../define.js';

const id = z.string().trim().min(1).max(72);
const value = z.string().trim().min(1).max(160);
const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
const source = z.enum(['return', 'buyer', 'supplier', 'creator', 'shop']);
const issue = z.enum(['fit', 'material', 'compatibility', 'quantity', 'breakage', 'leak', 'finish', 'packaging', 'delivery', 'other']);
const listing = z.strictObject({
  sku: id, version: id, claims: boundedArray(z.strictObject({ issue, value }), 10),
}).refine(v => new Set(v.claims.map(c => c.issue)).size === v.claims.length, 'Use a single claim per issue.');
const report = z.strictObject({
  id, source, original_id: id.optional().describe('Shared identifier for copies or reposts.'),
  order_ref: id.optional().describe('Opaque per-batch order token shared by the return ticket and buyer feedback. No names or order numbers.'),
  sku: id.optional(), batch: id.optional(), listing_version: id.optional(),
  issue, reason: z.string().trim().min(1).max(360),
  tag_only: z.boolean().default(false), verified_order: z.boolean().default(false),
  expected: value.optional(), observed: value.optional(), inspection_confirmed: z.boolean().default(false),
}).refine(row => !row.verified_order || row.source === 'return' || row.source === 'buyer', 'Only buyers or return tickets can be order-verified.');
const inputSchema = z.strictObject({
  listings: boundedArray(listing, 50), reports: boundedArray(report, 200, 1),
}).refine(v => new Set(v.listings.map(l => JSON.stringify([l.sku, l.version]))).size === v.listings.length,
  'Use a unique SKU and version for each historical listing.');

const ticket = z.object({
  sku: id.nullable(), batch: id.nullable(), issue, report_ids: z.array(id), sources: z.array(source),
  route: z.enum(['REWRITE_LISTING', 'INSPECT_BATCH', 'REVIEW']),
  scope: z.enum(['SHOP', 'SKU', 'BATCH']), reason: z.string(), action: z.string(),
  echoes: z.array(source), verified_reports: z.number().int(),
});
const sample = {
  listings: [{ sku: 'folio', version: 'v2', claims: [{ issue: 'material', value: 'linen' }] }],
  reports: [
    { id: 'r1', source: 'return', sku: 'folio', batch: 'lot1', listing_version: 'v2', verified_order: true,
      issue: 'fit', reason: 'Too small for A4.', expected: 'A4', observed: 'A5' },
    { id: 'r2', source: 'return', sku: 'folio', batch: 'lot1', listing_version: 'v2', verified_order: true,
      issue: 'breakage', reason: 'The ring snapped during opening.', inspection_confirmed: true },
    { id: 'r3', source: 'shop', issue: 'delivery', reason: 'Arrived late.' },
  ],
};

export const returns = defineProduct({
  index: 22, slug: 'return-vs-rewrite-triage', shortLabel: '#22 Return Triage',
  title: 'Return Ticket, Listing Copy & Batch Inspection Triage',
  domain: 'Retail operations', audience: 'After-sales managers and quality teams',
  matrixGroup: 'ecommerce-intel', creditsPerCall: 6, tags: ['returns', 'Etsy', 'quality', 'SKU', 'claims'],
  description: 'Route de-identified returns to inspection, listing edits or review. Match the version at purchase, count one defect per linked order and keep verified evidence ahead of reposts. Read decision.action and tickets.',
  inputSchema, inputExample: sample,
  scenarios: [
    { id: 'B022', title: 'Sort returns by listing or batch', summary: 'Separate a missing fit claim, a confirmed fault and an unlinked delivery report.', payload: sample },
    { id: 'B021', title: 'Prioritize supplier and buyer defects', summary: 'Link the same lot across a supplier complaint and a verified return.', payload: {
      listings: sample.listings, reports: [{ ...sample.reports[1], inspection_confirmed: false },
        { id: 's1', source: 'supplier', sku: 'folio', batch: 'lot1', issue: 'breakage', reason: 'Ring mount failed after two uses.' }],
    } },
    { id: 'B049', title: 'Deduplicate creator reposts', summary: 'Check whether influencer concerns recur on the same item in verified orders.', payload: {
      listings: [], reports: [{ ...sample.reports[1], inspection_confirmed: false },
        ...['a', 'b'].map(id => ({ id, source: 'creator', original_id: 'post-1', sku: 'folio', batch: 'lot1', issue: 'breakage', reason: 'Fragile rings?' }))],
    } },
    { id: 'B052', title: 'Separate Etsy delivery and SKU complaints', summary: 'Compare an unattributed shop review with an item-specific material mismatch.', payload: {
      listings: sample.listings, reports: [sample.reports[2], { ...sample.reports[0], issue: 'material', expected: 'linen', observed: 'polyester', reason: 'Cover does not match fiber label.' }],
    } },
  ],
  outputSchema: z.object({
    decision: z.object({
      action: ticket.shape.route, ticket_index: z.number().int().describe('First priority ticket, zero-based.'),
      inspect: z.number().int(), rewrite: z.number().int(), review: z.number().int(),
    }),
    tickets: z.array(ticket), duplicates_removed: z.number().int(), limitation: z.string(),
  }),
  run(input) {
    const listings = new Map(input.listings.map(l => [JSON.stringify([l.sku, l.version]), l.claims]));
    const groups = new Map<string, typeof input.reports>();
    type Row = typeof input.reports[number];
    const originals = new Set(input.reports.map(r => r.original_id).filter(Boolean));
    const evidence = new Map<string, Row>();
    const disputed = new Set<string>();
    const groupKey = (r: Row) => JSON.stringify([r.sku, r.sku ? r.batch : null, r.issue]);
    const weight = (r: Row) => r.tag_only ? 0 : !r.verified_order ? 1 :
      2 + Number(!!r.observed) + 2 * Number(r.inspection_confirmed);
    // A linked ticket and a message can have different IDs. Reconcile facts
    // before counting orders, even if the strongest report omits the token.
    const reconcile = (a: Row, b: Row) => {
      if ((a.order_ref && b.order_ref && a.order_ref !== b.order_ref) ||
          (a.observed && b.observed && key(a.observed) !== key(b.observed)) ||
          (a.listing_version && b.listing_version && a.listing_version !== b.listing_version)) {
        disputed.add(groupKey(a));
      }
      return { ...a, order_ref: a.order_ref ?? b.order_ref, observed: a.observed ?? b.observed,
        listing_version: a.listing_version ?? b.listing_version, expected: a.expected ?? b.expected };
    };
    for (const row of input.reports) {
      const group = groupKey(row);
      const origin = row.original_id ?? (originals.has(row.id) ? row.id : null);
      const id = JSON.stringify([group, origin ?? [row.source, row.id]]);
      const previous = evidence.get(id);
      if (previous && previous.verified_order && row.verified_order && !previous.tag_only && !row.tag_only) {
        evidence.set(id, weight(row) > weight(previous) ? reconcile(row, previous) : reconcile(previous, row));
      } else if (!previous || weight(row) > weight(previous)) evidence.set(id, row);
    }
    for (const row of evidence.values()) {
      const group = groupKey(row);
      const list = groups.get(group) ?? [];
      list.push(row);
      groups.set(group, list);
    }
    const tickets = Array.from(groups.values(), rows => {
      const { sku, batch, issue } = rows[0]!;
      const verified = rows.filter(r => r.verified_order && !r.tag_only);
      const orders = new Map<string | Row, Row>();
      for (const row of verified) {
        const ref = row.order_ref ?? row;
        const previous = orders.get(ref);
        orders.set(ref, previous ? reconcile(previous, row) : row);
      }
      const sources = [...new Set(rows.map(r => r.source))];
      const echoes = sku && verified.length ? [...new Set(rows.filter(r => !r.tag_only && !r.verified_order).map(r => r.source))] : [];
      const base = { sku: sku ?? null, batch: sku && batch || null, issue, sources, report_ids: rows.map(r => r.id),
        scope: !sku ? 'SHOP' : batch ? 'BATCH' : 'SKU', echoes, verified_reports: orders.size };
      const review = (reason: string, action: string) => ({ ...base, route: 'REVIEW', reason, action });
      if (!sku || issue === 'delivery') return review('SHOP_FULFILLMENT', 'Check order linkage and carrier records before attributing a product fault.');
      if (!verified.length) return review('NO_VERIFIED_ORDER', 'Request a matching order and the listing version at purchase.');
      if (disputed.has(groupKey(rows[0]!))) return review('CONFLICTING_REPORTS', 'Reconcile the original order observations before assigning work.');
      let rewrite = false, mismatch = false, missing = false;
      for (const v of verified) {
        const claims = listings.get(JSON.stringify([sku, v.listing_version]));
        if (!claims || !v.observed) { missing = true; continue; }
        const claim = claims.find(c => c.issue === issue);
        if (claim && key(claim.value) !== key(v.observed)) mismatch = true;
        else if (v.expected && key(v.expected) !== key(v.observed)) rewrite = true;
      }
      const physical = ['breakage', 'leak', 'finish', 'packaging'].includes(issue);
      const confirmed = verified.some(r => r.inspection_confirmed);
      if (batch && (confirmed || mismatch || physical && (orders.size >= 2 || echoes.includes('supplier')))) {
        return { ...base, route: 'INSPECT_BATCH', reason: confirmed ? 'CONFIRMED_FAULT' : mismatch ? 'BROKEN_PROMISE' : 'REPEATED_DEFECT',
          action: 'Inspect retained units for ' + issue + ' and compare them with the approved sample.' };
      }
      if (rewrite && !missing && !mismatch && !physical && !confirmed && issue !== 'other') {
        return { ...base, route: 'REWRITE_LISTING', reason: 'UNSTATED_OR_MISUNDERSTOOD_SPEC', action: 'Clarify ' + issue + ' on the referenced listing and recheck future returns.' };
      }
      return review(!batch ? 'BATCH_UNKNOWN' : 'INSUFFICIENT_EVIDENCE', 'Verify batch, listing version and observed condition before directing work.');
    });
    const inspect = tickets.filter(t => t.route === 'INSPECT_BATCH').length;
    const rewrite = tickets.filter(t => t.route === 'REWRITE_LISTING').length;
    const action = inspect ? 'INSPECT_BATCH' : rewrite ? 'REWRITE_LISTING' : 'REVIEW';
    return { tickets, duplicates_removed: input.reports.length - evidence.size,
      decision: { action, ticket_index: tickets.findIndex(t => t.route === action), inspect, rewrite, review: tickets.length - inspect - rewrite },
      limitation: 'Verified reports count distinct order tokens where supplied. Without linkage, separate tickets may concern one order. Inspect before authorizing rework.' };
  },
});
