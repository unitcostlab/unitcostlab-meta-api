import { amountCents, usd } from './money.js';
import { evaluateQuote } from './quote-engine.js';
import type { CbpFeesRules } from './cbp-engine.js';
import type { DutyStackResult } from './duty-engine.js';
import type { CnUsLandedCostInput, CnUsLandedCostOutput, ShippingMode } from './schema.js';

// The v1 breakdown stays on the published snapshot. A booking additionally
// requires a dated bid, an on-time entry and a usable tariff for every contender.
export function assessBooking(
  input: CnUsLandedCostInput, quote: ReturnType<typeof evaluateQuote>, duty: DutyStackResult,
  cbp: CbpFeesRules, fob: number, covers: (day: string) => boolean, warnings: Set<string>,
  selectedEntry?: string,
): CnUsLandedCostOutput['booking'] {
  const book = input.carrier_book;
  const claim = duty.section_301_exclusion;
  const comparison = quote.comparison;
  const late = book?.bids.filter(b => book.enter_by && b.entry > book.enter_by) ?? [];
  const eligible = book?.bids.filter(b => !late.includes(b));
  const unknown = eligible?.filter(b => !covers(b.entry)) ?? [];
  if (unknown.length) warnings.add('SNAPSHOT_NOT_ENTRY_DATE');
  if (claim && (book?.bids.some(b => b.entry > claim.through) || (selectedEntry && selectedEntry > claim.through))) {
    warnings.add('301_CLAIM_EXPIRED');
  }
  if (!book && !claim && !input.freight_quotes_usd) return;
  if (!book && !input.entry_date && input.freight_quotes_usd) warnings.add('CONFIRM_ROUTE_DATES');
  if (eligible && !eligible.length) {
    warnings.add('LATE_ENTRY');
    return { action: 'HOLD_DATES', late_rows: late.map(b => b.row) };
  }
  const costs = comparison?.landed_usd ?? { [input.shipping_mode]: quote.summary.total_landed_cost_usd };
  const modes = (eligible?.map(b => b.mode) ?? Object.keys(costs) as ShippingMode[]).sort((a, b) =>
    costs[a]! - costs[b]! || Number(b === input.shipping_mode) - Number(a === input.shipping_mode) || a.localeCompare(b));
  const [best, second] = modes;
  if (!best) return;
  const bid = eligible?.find(b => b.mode === best);
  const freight = input.freight_quotes_usd?.[best] ?? quote.logistics.freight_usd;
  const landed = amountCents(costs[best]!);
  // A null freight ceiling on one route can become feasible after removing
  // its HMF. Recover the exact signed budget from the pricing engine.
  const limit = quote.budget;
  const cap = freight === null || limit === undefined ? undefined : limit - landed + amountCents(freight);
  const decision: NonNullable<CnUsLandedCostOutput['booking']> = {
    action: !book || warnings.size ? 'VERIFY' : limit !== undefined && landed > limit ? 'REQUOTE' : 'SELECT',
    candidate: best, ...(bid && { row: bid.row, entry: bid.entry }),
    ...(book?.offer_row && { offer_row: book.offer_row }),
    ...(late.length && { late_rows: late.map(b => b.row) }),
    ...(unknown.length && { unpriced_dates: unknown.map(b => b.row) }),
    ...(freight !== null && { freight_usd: freight, landed_usd: usd(landed) }),
    ...(cap !== undefined && { max_freight_usd: cap < 0 ? null : usd(cap) }),
  };
  if (input.freight_quotes_usd && (bid?.cap || warnings.has('SNAPSHOT_NOT_ENTRY_DATE') || warnings.has('301_CLAIM_EXPIRED'))) {
    // At the same FOB and destination only the route's freight and ALL
    // government charges differ. No future HMF, MPF or duty is presumed.
    // T(mode) - T(reference) <= F(reference) - F(mode) - one cent.
    const reference = modes.includes(input.shipping_mode) ? input.shipping_mode : [...modes].sort()[0] ?? best;
    const price = (mode: ShippingMode) => amountCents(input.freight_quotes_usd![mode]!);
    const base = fob + amountCents(input.other_costs_usd ?? 0);
    decision.customs_limits = {
      reference,
      max_delta_to_win_usd: Object.fromEntries(modes.filter(m => m !== reference)
        .map(m => [m, usd(price(reference) - price(m) - 1)])),
      ...(limit !== undefined && { max_total_usd: Object.fromEntries(modes.map(m => {
        const remaining = limit - base - price(m);
        return [m, remaining < 0 ? null : usd(remaining)];
      })) }),
    };
    // Retain the snapshot for reconciliation, never give a booking or a
    // freight-only recommendation based on the expired tariff.
    delete decision.max_freight_usd;
    delete decision.candidate;
    if (bid?.cap && eligible) {
      const [lowest] = eligible.map(b => ({ bid: b, total: base + price(b.mode) + b.cap!.cents }))
        .sort((a, b) => a.total - b.total || Number(b.bid.mode === reference) - Number(a.bid.mode === reference)
          || a.bid.mode.localeCompare(b.bid.mode));
      const { bid: route, total } = lowest!;
      decision.customs_limits.at_caps = { mode: route.mode, freight_row: route.row, broker_row: route.cap!.row,
        cap_usd: usd(route.cap!.cents), landed_usd: usd(total),
        ...(limit !== undefined && { margin_room_usd: usd(limit - total) }) };
      // Don't present a different historical route as the live offer.
      delete decision.row;
      delete decision.entry;
      delete decision.freight_usd;
      delete decision.landed_usd;
    }
  } else if (second && input.freight_quotes_usd) {
    const offer = amountCents(input.freight_quotes_usd[second]!);
    const threshold = Math.min(landed - 1, limit ?? Infinity) - amountCents(costs[second]!) + offer;
    decision.challenger = second;
    decision.undercut_usd = threshold < 0 ? null : usd(threshold);
    decision.cut_usd = threshold < 0 ? null : usd(offer - threshold);
    const challenger = eligible?.find(b => b.mode === second);
    if (challenger && threshold >= 0) {
      const lineCap = threshold - challenger.feesCents;
      decision.challenger_row = challenger.row;
      decision.cap_before_fees_usd = lineCap < 0 ? null : usd(lineCap);
      decision.renegotiate = lineCap < 0 ? ['all_in'] : [
        ...(challenger.baseCents > lineCap ? ['base'] : []),
        ...(challenger.minimumCents > lineCap ? ['minimum'] : []),
      ];
    }
  }
  if (claim && freight !== null && selectedEntry) {
    const risk = evaluateQuote({ ...input, shipping_mode: best, freight_usd: freight, freight_quotes_usd: undefined,
      compare_shipping: false }, { ...duty, section_301_applies: true, adValoremPct: duty.adValoremPct + claim.rate_pct }, cbp, fob);
    decision.without_claim = { landed_usd: risk.summary.total_landed_cost_usd,
      max_freight_usd: risk.pricing?.max_freight_usd, meets_target: risk.pricing?.meets_target };
  }
  return decision;
}
