import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';

const id = z.string().regex(/^[\w.:/-]{1,48}$/);
const market = z.string().regex(/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/);
const currency = z.string().regex(/^[A-Z]{3}$/);
const time = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const lot = z.strictObject({ sku: id, parcels: z.number().int().min(1).max(1_000_000) });
const quote = z.strictObject({
  lane_id: id, region: market, currency, valid_from: time, valid_until: time,
  day_basis: z.enum(['calendar', 'business']), transit_max_days: z.number().int().min(0).max(90),
  capacity: z.number().int().min(0).max(6_000_000),
  extra_minor_per_parcel: z.number().int().min(0).max(100_000_000),
  skus: boundedArray(id, 6, 1),
}).describe('One independent shared pool of incremental slots for named SKUs at commitment. No overlapping pools or fixed fees.');
export const capacityPlan = z.strictObject({
  region: market, currency, commit_at: time, max_extra_minor: z.number().int().nonnegative().safe(),
  lots: boundedArray(lot, 6, 1), quotes: boundedArray(quote, 3),
}).describe('One indivisible lot per SKU. Existing service covers each lot at baseline cost. Quotes change only transit time.');
type Plan = z.output<typeof capacityPlan>;
type Lot = z.output<typeof lot>;
type Service = { sku: string; region: string; valid_from: string; valid_until: string; day_basis: string;
  handling_max_days: number; transit_max_days: number };
type Flight = { ad_id: string; started_at: string; delivery_days?: number };
type Snapshot = { observed_at: string; until: string; region: string; service?: Service[]; ads: Flight[] };
type Choice = Lot & { lane_id: string | null; extra_minor: number; max_days: number };
type Slot = { lane_id: string; extra_parcels: number };
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

// At most (3 carriers + defer)^6 leaves. Track over-capacity leaves solely
// to find a one-lane remedy. Neither those nor over-budget leaves can win.
function allocate(options: Choice[][], lots: Lot[], plan: Plan) {
  const limits = new Map(plan.quotes.map(q => [q.lane_id, q.capacity]));
  const used = new Map<string, number>();
  const current: Choice[] = [];
  let best: Choice[] = [], covered = 0, cost = 0, fullCost = Infinity;
  let slot: Slot | null = null;
  function visit(i: number, parcels: number, extra: number) {
    if (i < lots.length) {
      for (const pick of options[i]!) {
        const lane = pick.lane_id;
        const count = lane ? used.get(lane) ?? 0 : 0;
        if (lane) used.set(lane, count + pick.parcels);
        current.push(pick);
        visit(i + 1, parcels + pick.parcels, extra + pick.extra_minor);
        current.pop();
        if (lane) used.set(lane, count);
      }
      visit(i + 1, parcels, extra);
      return;
    }
    const full = current.length === lots.length;
    let short: Slot | null = null;
    for (const [lane_id, count] of used) {
      const extra_parcels = count - limits.get(lane_id)!;
      if (extra_parcels <= 0) continue;
      if (!full || short || extra > plan.max_extra_minor) return;
      short = { lane_id, extra_parcels };
    }
    if (short) {
      if (!slot || short.extra_parcels < slot.extra_parcels ||
        (short.extra_parcels === slot.extra_parcels && short.lane_id < slot.lane_id)) slot = short;
      return;
    }
    if (full) fullCost = Math.min(fullCost, extra);
    if (extra <= plan.max_extra_minor && (parcels > covered || (parcels === covered && extra < cost))) {
      best = current.slice();
      covered = parcels;
      cost = extra;
    }
  }
  visit(0, 0, 0);
  return {
    action: covered ? 'RECHECK_COURIER_SLOTS' : 'HOLD_CAPACITY',
    block: covered ? null : 'NO_WHOLE_LOT_FITS', currency: plan.currency,
    covered_parcels: covered, extra_minor: cost, allocation: best,
    deferred_skus: lots.filter(l => !best.some(p => p.sku === l.sku)).map(l => l.sku),
    additional_budget_for_all_minor: Number.isFinite(fullCost) ? Math.max(0, fullCost - plan.max_extra_minor) : null,
    next_slot: best.length === lots.length ? null : slot,
  };
}

export function assessCapacity(plan: Plan, sample: Snapshot, gap: string | null, added: string[], split: number) {
  const hold = (block: string, key?: string) => ({ action: 'HOLD_CAPACITY', block, key, allocation: [] });
  if (gap) return hold(gap);
  const until = Date.parse(sample.until), at = Date.parse(plan.commit_at);
  if (at < Date.parse(sample.observed_at) || at - until > 86_400_000) return hold('REFRESH_ARCHIVE_AT_COMMIT');
  if (sample.region !== plan.region) return hold('MATCH_MARKET');
  const claims = added.filter(name => name.startsWith('delivery_'));
  if (claims.length !== 1) return hold('NEED_ONE_NEW_DELIVERY_PROMISE');
  const claim = claims[0]!;
  const ad = sample.ads.filter(a => Date.parse(a.started_at) >= split && Date.parse(a.started_at) < until &&
    a.delivery_days && claim === 'delivery_' + a.delivery_days + 'd').sort((a, b) => compare(a.ad_id, b.ad_id))[0];
  if (!ad?.delivery_days) return hold('CHECK_LAUNCH');
  const due = ad.delivery_days;
  const lots = plan.lots.toSorted((a, b) => compare(a.sku, b.sku));
  const lanes = plan.quotes.toSorted((a, b) => compare(a.lane_id, b.lane_id));
  if (new Set(lots.map(row => row.sku)).size !== lots.length) return hold('DUPLICATE_SKU');
  if (new Set(lanes.map(row => row.lane_id)).size !== lanes.length) return hold('DUPLICATE_LANE');
  const valid = (row: { valid_from: string; valid_until: string }) =>
    Date.parse(row.valid_from) <= at && at < Date.parse(row.valid_until);
  for (const q of lanes) {
    if (q.region !== plan.region || q.currency !== plan.currency || q.day_basis !== 'calendar' || !valid(q)) {
      return hold('VERIFY_QUOTE_SCOPE_AND_VALIDITY', q.lane_id);
    }
  }
  const options: Choice[][] = [];
  for (const row of lots) {
    const service = (sample.service ?? []).filter(s => s.sku === row.sku && s.region === plan.region && valid(s));
    const base = service[0];
    if (!base || service.some(s => s.day_basis !== 'calendar' || s.handling_max_days !== base.handling_max_days ||
        s.transit_max_days !== base.transit_max_days)) return hold('CHECK_SKU_SERVICE_TERMS', row.sku);
    const days = base.handling_max_days + base.transit_max_days;
    if (days <= due) {
      options.push([{ ...row, lane_id: null, extra_minor: 0, max_days: days }]);
    } else {
      options.push(lanes.filter(q => q.skus.includes(row.sku) && base.handling_max_days + q.transit_max_days <= due)
        .map(q => ({ ...row, lane_id: q.lane_id, extra_minor: row.parcels * q.extra_minor_per_parcel,
          max_days: base.handling_max_days + q.transit_max_days })));
    }
  }
  return { claim, ad_id: ad.ad_id, commit_at: plan.commit_at, ...allocate(options, lots, plan) };
}
