import { createHash } from 'node:crypto';
import type { CitationFreshnessInput, CitationFreshnessOutput } from './schema.js';

type PrintCheck = NonNullable<CitationFreshnessOutput['print_check']>;

// The digest binds the job ticket to the exact draft, including line endings.
// Only the quoted text and the supplied auto-release terms are screened.
export function checkPrintOrder(input: CitationFreshnessInput, publication: CitationFreshnessOutput['publication'],
                                now: number, observations: (number | undefined)[]): PrintCheck {
  const order = input.print_order!;
  const evaluated_at_utc = new Date(now).toISOString(), observed = Date.parse(order.captured_at);
  const lock = Date.parse(order.lock_at), cancel = Date.parse(order.cancel_before);
  const cost = order.units * order.unit_cost_minor + order.setup_minor;
  const verify = (reason: string): PrintCheck => ({ action: 'VERIFY_ORDER', reason, currency: order.currency, evaluated_at_utc });
  if (createHash('sha256').update(input.draft_markdown!, 'utf8').digest('hex') !== order.draft_sha256)
    return verify('DRAFT_VERSION_MISMATCH');
  if (now < observed || now - observed > 86_400_000) return verify('REFRESH_ORDER');
  if (cancel > lock || order.cancel_fee_minor > cost || !cost) return verify('CONFLICTING_PRINT_TERMS');
  if (now >= lock) return verify('LOCK_ALREADY_REACHED');

  const startBy = lock - order.proof_lead_minutes * 60_000;
  const refreshFrom = lock - (input.max_age_hours ?? 24) * 3_600_000;
  const refresh = observations.flatMap((at, i) => at === undefined || at < refreshFrom || at > now ? [i] : []);
  const result: PrintCheck = {
    action: 'CITATIONS_CLEAR_AT_LOCK', reason: 'TEXT_MATCH_AND_AGE_WITHIN_POLICY', evaluated_at_utc,
    currency: order.currency, order_minor: cost, avoidable_minor: now < cancel ? cost - order.cancel_fee_minor : 0,
    start_reproof_by_utc: new Date(startBy).toISOString(), cancel_before_utc: new Date(cancel).toISOString(),
    ...(refresh.length && { refresh_indexes: refresh, refresh_from_utc: new Date(refreshFrom).toISOString() }),
  };
  if (publication.action === 'TEXT_MATCHED_AS_OF' && !refresh.length) return result;
  result.reason = publication.action === 'HOLD' ? 'CLAIM_NOT_CLEARED' : 'SOURCE_EXPIRES_BEFORE_LOCK';
  if (Math.max(now, refresh.length ? refreshFrom : now) <= startBy) {
    result.action = 'REPROOF';
  } else if (result.avoidable_minor! > 0) {
    result.action = 'CANCEL_BEFORE_LOCK';
  } else {
    result.action = 'CONTACT_PRINTER';
  }
  return result;
}
