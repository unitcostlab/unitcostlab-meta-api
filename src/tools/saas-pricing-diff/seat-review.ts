import { z } from 'zod';

const id = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .describe('Stable opaque ID in this export. Remove customer names and contact details.');
const instant = z
  .string()
  .datetime({ offset: true })
  .refine((v) => Number.isFinite(Date.parse(v)), 'Invalid timestamp')
  .describe('ISO 8601 timestamp including UTC offset.');
const count = z.number().int().min(0).max(1000000).describe('Non-negative whole units.');
const units = count.min(1).describe('Positive whole units.');
const note = z.array(z.string());
function deadline(now: string, end?: string) {
  if (!end) return 'VERIFY_DEADLINE';
  return Date.parse(now) >= Date.parse(end) ? 'WINDOW_ENDED' : 'OPEN';
}
const yes = z.boolean().describe('True only with affirmative evidence in the export.');

const seat = z.strictObject({
  id,
  employee: z.enum(['current', 'left', 'unknown']).describe('Employment status from the roster.'),
  activity: z
    .enum(['active', 'inactive', 'unknown'])
    .describe('In-service activity over the reviewed period, excluding login-only inference.'),
  exempt: yes.describe('Protected assignment such as seasonal or service access.'),
  owner_release: yes.describe('Owner explicitly agrees to reclaim an inactive current employee assignment.'),
});

export const SeatReviewInput = z
  .strictObject({
    purchased: units.describe('Paid seat count including active assignments omitted from this list.'),
    minimum: count.describe('Required paid seats at renewal, including contractual commitments.'),
    as_of: instant,
    notify_by: instant.optional().describe('Exclusive cutoff with offset to reduce the renewal quantity.'),
    candidates: z.array(seat).max(500)
      .refine(rows => new Set(rows.map(row => row.id)).size === rows.length, 'Duplicate key in source')
      .describe('One anonymized record per potentially reclaimable seat.'),
  })
  .refine((x) => x.candidates.length <= x.purchased, 'Candidate count exceeds purchased quantity');

export const SeatReviewOutput = z.object({
  reclaimable: note,
  review: note,
  retain: note,
  reduction_limit: count,
  renewal_quantity: count,
  internal_reuse: count,
  deadline: z.string(),
  minimum_increase: count,
});

export function evaluateSeats(x: z.infer<typeof SeatReviewInput>): z.infer<typeof SeatReviewOutput> {
  const reclaimable: string[] = [],
    review: string[] = [],
    retain: string[] = [];
  for (const s of x.candidates) {
    if (s.exempt) retain.push(s.id);
    else if (
      s.employee === 'unknown' ||
      s.activity === 'unknown' ||
      (s.employee === 'left' && s.activity === 'active')
    )
      review.push(s.id);
    else if (s.activity === 'active') retain.push(s.id);
    else if (s.employee === 'left' || s.owner_release) reclaimable.push(s.id);
    else review.push(s.id);
  }
  const window = deadline(x.as_of, x.notify_by);
  const reduction_limit =
    window === 'OPEN' ? Math.min(Math.max(x.purchased - x.minimum, 0), reclaimable.length) : 0;
  return {
    reclaimable,
    review,
    retain,
    reduction_limit,
    deadline: window,
    renewal_quantity: Math.max(x.purchased - reduction_limit, x.minimum),
    internal_reuse: reclaimable.length - reduction_limit,
    minimum_increase: Math.max(0, x.minimum - x.purchased),
  };
}
