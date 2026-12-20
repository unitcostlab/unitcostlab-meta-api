import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';

const key = z.string().regex(/^[a-f0-9]{24}$/);
const instant = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const position = z.union([z.literal(0), z.literal(1)]).describe('Index in the frozen product pair.');
export const trigger = z.enum(['price', 'reliability', 'integration', 'export', 'features', 'support', 'usability', 'other']);
const terminated = z.strictObject({
  subscription: key, workspace: key, product: position, canceled: z.boolean(),
  ended_at: instant.nullable(), feedback: trigger.nullable(),
});
const statement = z.strictObject({
  ticket: key, workspace: key, text_id: key, created_at: instant, from: position,
  status: z.enum(['switched', 'considering', 'complaint']), reason: trigger.nullable(), incentivized: z.boolean(),
});
export const ledger = z.strictObject({
  pair: z.tuple([z.string().max(48), z.string().max(48)]),
  subscriptions: boundedArray(terminated, 96), tickets: boundedArray(statement, 96),
  pending: boundedArray(z.strictObject({ ticket: key, workspace: key, created_at: instant }), 96).optional()
    .describe('Unresolved migration updates. A fresh explicit statement and cancellation must postdate them.'),
  unclassified_tickets: z.number().int().min(0).max(96).optional(),
  unrelated_subscriptions: z.number().int().min(0).max(96).optional(),
}).describe('Latest full anonymized subscription and inbound ticket export. Prepare switch-ledger locally. Repeated workspace IDs identify one case.');
export const experiment = z.strictObject({
  from: position, trigger, min_excess_cases: z.number().int().min(1).max(96),
  currency: z.string().regex(/^[A-Z]{3}$/), spend_minor: z.number().int().positive().safe(), commit_at: instant,
}).describe('Optional buyer threshold. Matched cancellations minus opposing unflagged reports in this sample only.');
type Ledger = z.output<typeof ledger>;
type Statement = z.output<typeof statement>;
type Sample = { observed_at: string; complete?: boolean; ledger?: Ledger };
type Pilot = z.output<typeof experiment>;
const day = 86_400_000;

function group<T extends { workspace: string }>(rows: T[]) {
  const index = new Map<string, T[]>();
  for (const row of rows) {
    const list = index.get(row.workspace) ?? [];
    list.push(row);
    index.set(row.workspace, list);
  }
  return index;
}

export function assessLedger(samples: Sample[], products: [string, string], lookback: number, join: number) {
  const sorted = samples.toSorted((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
  const latest = sorted.findLast(s => s.ledger);
  if (!latest?.ledger) return;
  const at = Date.parse(latest.observed_at);
  const horizon = { start: at - lookback * day, end: at };
  const fresh = (t: string) => Date.parse(t) >= horizon.start && Date.parse(t) <= horizon.end;
  const batch = latest.ledger;
  const subscriptions = group(batch.subscriptions);
  const tickets = group(latest.ledger.tickets);
  const copied = new Set<string>();
  const owners = new Map<string, string>();
  const conflicts = new Set<string>();
  const unresolved = new Map<string, number>();
  const seen = new Map<string, { workspace: string; value: string }>();
  for (const { ledger } of sorted) {
    if (!ledger) continue;
    for (const row of ledger.pending ?? []) {
      if (fresh(row.created_at)) unresolved.set(row.workspace,
        Math.max(unresolved.get(row.workspace) ?? -Infinity, Date.parse(row.created_at)));
    }
    for (const row of [...ledger.subscriptions, ...ledger.tickets]) {
      // A subscription may transition from active to canceled. Its customer
      // and product are immutable here, as are an ended record and a ticket.
      const key = 'ticket' in row ? 't:' + row.ticket : 's:' + row.subscription;
      const value = 'ticket' in row || row.canceled ? JSON.stringify(row) : String(row.product);
      const previous = seen.get(key);
      if (previous && (previous.workspace !== row.workspace ||
        (previous.value !== value && !('product' in row && previous.value === String(row.product))))) {
        conflicts.add(row.workspace);
        conflicts.add(previous.workspace);
      }
      seen.set(key, { workspace: row.workspace, value });
    }
  }
  for (const t of latest.ledger.tickets) {
    if (t.status !== 'switched' || !fresh(t.created_at)) continue;
    if (owners.has(t.text_id) && owners.get(t.text_id) !== t.workspace) copied.add(t.text_id);
    owners.set(t.text_id, t.workspace);
  }

  type Matched = { ticket: Statement; subscription: Ledger['subscriptions'][number] };
  const verified: Matched[] = [];
  const holds: { workspace: string; need: string }[] = [];
  const reports = [];
  function hold(workspace: string, need: string) {
    holds.push({ workspace, need });
  }
  for (const workspace of new Set([...tickets.keys(), ...unresolved.keys()])) {
    const cutoff = unresolved.get(workspace) ?? -Infinity;
    const rows = tickets.get(workspace) ?? [];
    const active = rows.filter(t => fresh(t.created_at) && Date.parse(t.created_at) > cutoff);
    const switched = active.filter(t => t.status === 'switched');
    if (!switched.length && unresolved.has(workspace)) {
      hold(workspace, 'VERIFY_LATEST_MOVE');
      continue;
    }
    const reasons = new Set(switched.map(t => t.reason).filter(r => r !== null));
    if (conflicts.has(workspace) || new Set(switched.map(t => t.from)).size > 1 || reasons.size > 1) {
      hold(workspace, 'RECONCILE_CONFLICTING_CASE');
      continue;
    }
    for (const t of active) {
      reports.push({ case_id: 'workspace.' + workspace, source: 'other' as const, status: t.status,
        from: products[t.from], to: t.status === 'complaint' ? undefined : products[t.from === 0 ? 1 : 0], incentivized: t.incentivized,
        triggers: t.reason ? [t.reason] : [] });
    }
    if (!switched.length) {
      hold(workspace, active.length ? 'GET_EXPLICIT_COMPLETED_SWITCH' : 'REFRESH_TICKET');
      continue;
    }
    if (switched.some(t => copied.has(t.text_id) || t.incentivized)) {
      hold(workspace, 'CHECK_INCENTIVE_OR_REUSED_TEXT');
      continue;
    }
    const from = switched[0]!.from;
    const plans = subscriptions.get(workspace)?.filter(sub => sub.product === from) ?? [];
    if (plans.some(s => !s.canceled)) {
      hold(workspace, 'CHECK_ACTIVE_OR_REACTIVATED_SUBSCRIPTION');
      continue;
    }
    const ended = plans.filter(s => s.ended_at && fresh(s.ended_at) && Date.parse(s.ended_at) > cutoff)
      .sort((a, b) => Date.parse(b.ended_at!) - Date.parse(a.ended_at!));
    if (!ended.length || plans.some(s => !s.ended_at)) {
      hold(workspace, 'GET_DATED_CANCELLATION_FOR_SOURCE');
      continue;
    }
    // Only the latest cancellation can corroborate the move. A competing
    // cancellation inside any stated move window makes attribution unsafe.
    const near = (sub: typeof ended[number], t: Statement) =>
      Math.abs(Date.parse(t.created_at) - Date.parse(sub.ended_at!)) <= join * day;
    if (ended.slice(1).some(sub => switched.some(t => near(sub, t)))) {
      hold(workspace, 'RESOLVE_MULTIPLE_CANCELLATIONS');
      continue;
    }
    const sub = ended[0]!;
    const ticket = switched.filter(t => t.reason && t.reason === sub.feedback && near(sub, t))
      .sort((a, b) => a.ticket.localeCompare(b.ticket))[0];
    if (!ticket) hold(workspace, !sub.feedback || !reasons.has(sub.feedback) ? 'RECONCILE_CANCELLATION_REASON' : 'CHECK_EVENT_WINDOW');
    else verified.push({ ticket, subscription: sub });
  }
  verified.sort((a, b) => a.ticket.ticket.localeCompare(b.ticket.ticket));
  holds.sort((a, b) => a.workspace.localeCompare(b.workspace));
  function decision(pilot: Pilot | undefined, reverse: number) {
    const target = pilot ? verified.filter(v => v.ticket.from === pilot.from && v.ticket.reason === pilot.trigger) : verified;
    const proof = target[0];
    const complete = latest!.complete === true && at === Date.parse(sorted.at(-1)!.observed_at);
    const facts = {
      complete, lookback_days: lookback, join_days: join, matched_cancellations: verified.length,
      unclassified_tickets: batch.unclassified_tickets ?? 0,
      ...(batch.unrelated_subscriptions && { unrelated_subscriptions: batch.unrelated_subscriptions }),
      withheld: holds.length, check_first: holds[0] ?? null,
      proof: proof ? { workspace: proof.ticket.workspace, ticket: proof.ticket.ticket, subscription: proof.subscription.subscription,
        stated_at: proof.ticket.created_at, ended_at: proof.subscription.ended_at, reason: proof.ticket.reason } : null,
    };
    if (!pilot) return facts;
    const shortfall = Math.max(0, pilot.min_excess_cases + reverse - target.length);
    const commit = Date.parse(pilot.commit_at);
    const block = !complete ? 'REFRESH_BOTH_EXPORTS' : commit < at || commit - at > day ? 'REFRESH_AT_COMMIT'
      : conflicts.size || holds.some(row => row.need === 'RECONCILE_CONFLICTING_CASE') ? 'RECONCILE_CONFLICTING_CASE'
      : shortfall ? 'BELOW_BUYER_THRESHOLD' : null;
    return { ...facts, pilot: {
      from: products[pilot.from], trigger: pilot.trigger, matched: target.length, opposing_reports: reverse,
      min_excess_cases: pilot.min_excess_cases, additional_matches_needed: shortfall,
      currency: pilot.currency, spend_minor: pilot.spend_minor, held_minor: block ? pilot.spend_minor : 0, block,
    } };
  }
  return { reports, decision, horizon };
}
