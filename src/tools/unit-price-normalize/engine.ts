import { currencyScale } from '../../core/currency.js';
import { round2 } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { fitResponse } from './compact.js';
import { ceil, compare, decimal, diff, divide, plus, roundMinor, times, type Ratio } from './decimal.js';
import {
  defaultTargetUnitForDimension, extractMeasureFromTitle, TARGET_UNIT_FACTORS, UNIT_FACTORS, type Dimension,
} from './measures.js';
import { ECB_FX_NOTICE, type NormalizedUnitPriceRow, type UnitPriceNormalizeInput, type UnitPriceNormalizeOutput } from './schema.js';

export { extractMeasureFromTitle } from './measures.js';
export const UNIT_PRICE_NORMALIZE_RULES_VERSION = '2026-12-unit-price-normalize-v2.1';

function display(r: Ratio): number {
  const ratio = Number(r.n) / Number(r.d);
  if (Number.isFinite(ratio) && (ratio !== 0 || r.n === 0n)) return Number(ratio.toPrecision(14));
  // Cross-products can exceed the native exponent range even for small, finite percentages.
  const n = r.n.toString();
  const d = r.d.toString();
  const exponent = Math.max(0, n.length - 17) - Math.max(0, d.length - 17);
  return Number((Number(n.slice(0, 17)) / Number(d.slice(0, 17)) * 10 ** exponent).toPrecision(14));
}
function money(value: Ratio, scale: number): number {
  const minor = roundMinor(value, scale);
  if (!Number.isSafeInteger(minor) || Math.round((minor / scale) * scale) !== minor) {
    throw new DomainNotFoundError('AMOUNT_TOO_LARGE', 'Lower the order quantity or check the unit, pack size and FX rate.');
  }
  return minor === 0 && value.n > 0n ? display(value) : minor / scale;
}
function savings(best: Ratio, other: Ratio): number {
  return round2(100 * display(divide(diff(other, best), other)));
}

function parseOffer(item: UnitPriceNormalizeInput['items'][number], index: number, input: UnitPriceNormalizeInput,
  fxTable: Record<string, number>, quotes?: Record<string, number>) {
  const id = item.id ?? `item-${index + 1}`;
  const fx = item.currency === input.target_currency ? 1 : fxTable[item.currency];
  if (!fx || !Number.isFinite(fx) || fx < 1e-12 || fx > 1e5) {
    throw new DomainNotFoundError('MISSING_FX_RATE', `A valid ${item.currency} to ${input.target_currency} rate is required.`);
  }
  // Convert from the original pair, not the rounded inverse/cross rate shown in JSON.
  const multiplier = quotes && item.currency !== input.target_currency && input.fx_rates_to_target?.[item.currency] === undefined
    ? divide(decimal(quotes[input.target_currency]!), decimal(quotes[item.currency]!)) : decimal(fx);
  const sticker = times(decimal(item.price), multiplier);
  const goods = times(plus(decimal(item.price), decimal(item.tax_cost)), multiplier);
  const shipping = times(decimal(item.shipping_cost), multiplier);
  const waiverPacks = item.free_shipping_threshold !== undefined && item.shipping_cost > 0
    ? ceil(divide(decimal(item.free_shipping_threshold), decimal(item.price))) : undefined;
  const landed = waiverPacks === 1n ? goods : plus(goods, shipping);
  const measure = extractMeasureFromTitle(item.title);
  const packCount = item.pack_count ?? measure.packCount;
  const name = item.unit_name ?? measure.unitName;
  const factor = name ? UNIT_FACTORS[name] : undefined;
  // Never silently relabel a parsed 500 g as 500 kg, or count the pack twice.
  const conflict = item.unit_name && measure.unitName && item.unit_name !== measure.unitName;
  const qty = item.unit_quantity ?? (conflict ? null : measure.unitQuantity);
  const valid = qty !== null && (name !== 'count' || Number.isInteger(qty));
  const base = factor && valid ? times(times(decimal(qty), decimal(packCount)), decimal(factor.toBase)) : null;
  const dimension: Dimension = factor && base ? factor.dimension : 'unknown';
  return { id, item, fx, sticker, goods, shipping, landed, base, packCount, dimension, waiverPacks };
}
type Offer = ReturnType<typeof parseOffer>;
type Optimization = UnitPriceNormalizeOutput['decision']['shipping_optimization'];
type RankedOffer = { row: NormalizedUnitPriceRow; unit: Ratio; sticker: Ratio; base: Ratio; minimumPacks: number; optimization?: Optimization };

function target(input: UnitPriceNormalizeInput, offers: Offer[]): string | null {
  if (input.target_unit !== 'auto') return input.target_unit;
  if (input.purchase_target) return defaultTargetUnitForDimension(UNIT_FACTORS[input.purchase_target.unit]!.dimension);
  const counts = new Map<Exclude<Dimension, 'unknown'>, number>();
  for (const { dimension } of offers) {
    if (dimension !== 'unknown') counts.set(dimension, (counts.get(dimension) ?? 0) + 1);
  }
  const [largest, next] = [...counts].sort((a, b) => b[1] - a[1]);
  return largest && largest[1] !== next?.[1] ? defaultTargetUnitForDimension(largest[0]) : null;
}

function wholePackOrder(offer: Offer, base: Ratio, request: NonNullable<UnitPriceNormalizeInput['purchase_target']>, scale: number,
  notes: string[]): { order: NonNullable<NormalizedUnitPriceRow['order']>; optimization?: Optimization } | { reason: string } {
  const factor = decimal(UNIT_FACTORS[request.unit]!.toBase);
  const need = times(decimal(request.quantity), factor);
  const required = ceil(divide(need, base));
  const { shipping_basis, minimum_packs = 1, maximum_packs } = offer.item;
  if (maximum_packs !== undefined && required > BigInt(maximum_packs)) return { reason: 'ORDER_LIMIT_EXCEEDED' };
  const minimum = Math.max(minimum_packs, Number(required));
  if (!Number.isSafeInteger(minimum)) throw new DomainNotFoundError('QUANTITY_TOO_LARGE', 'Choose a smaller purchase_target or verify pack sizes.');
  const maxQuantity = request.max_excess_quantity === undefined ? undefined
    : plus(need, times(decimal(request.max_excess_quantity), factor));
  const fits = (packs: number) => !maxQuantity || compare(times(base, decimal(packs)), maxQuantity) <= 0;
  if (!fits(minimum)) return { reason: 'EXCESS_LIMIT_EXCEEDED' };
  if (BigInt(minimum_packs) > required) notes.push('MINIMUM_PACKS_APPLIED');

  // Costs increase on either side of the shipping threshold. Only the
  // smallest feasible basket and the first free-shipping basket can win.
  const waiver = offer.waiverPacks;
  const total = (packs: number) => {
    const count = decimal(packs);
    const goods = times(offer.goods, count);
    if (waiver !== undefined && BigInt(packs) >= waiver) return money(goods, scale);
    const shipping = shipping_basis === 'per_pack' ? times(offer.shipping, count) : offer.shipping;
    return money(plus(goods, shipping), scale);
  };
  let packs = minimum;
  let total_target = total(minimum);
  let optimization: Optimization;
  if (waiver !== undefined && waiver > BigInt(minimum) && waiver <= BigInt(maximum_packs ?? Number.MAX_SAFE_INTEGER) &&
      fits(Number(waiver))) {
    const extra = Number(waiver);
    // A distant threshold may be outside the payable amount range. Skip
    // it before converting to money if its goods alone already cost more.
    const goods = times(offer.goods, decimal(extra));
    if (compare(goods, decimal(total_target)) < 0) {
      const alternative = total(extra);
      if (alternative < total_target) {
        optimization = {
          minimum_packs: minimum, minimum_total_target: total_target, extra_packs: extra - minimum,
          savings_target: money(diff(decimal(total_target), decimal(alternative)), scale),
        };
        packs = extra;
        total_target = alternative;
        notes.push('BUY_EXTRA_FOR_FREE_SHIPPING');
      }
    }
  }
  if (waiver !== undefined && BigInt(packs) >= waiver) notes.push('FREE_SHIPPING_APPLIED');
  const excess = divide(diff(times(base, decimal(packs)), need), factor);
  return { order: { packs, total_target, excess_quantity: display(excess), shipping_basis }, optimization };
}

function decisionFor(
  input: UnitPriceNormalizeInput,
  offers: RankedOffer[],
  sticker: string | undefined,
  scale: number,
): UnitPriceNormalizeOutput['decision'] {
  const request = input.purchase_target;
  const blank = {
    selected_id: null, runner_up_id: null, savings_vs_runner_up_pct: null,
    ...(request && { requested_quantity: request.quantity, quantity_unit: request.unit }),
    ...(sticker && { comparable_sticker_id: sticker }),
  };
  if (offers.length < 2) return { ...blank, action: 'CHECK_UNITS' };
  const choices = offers.map(({ row, unit, optimization }) => ({ row, optimization, cost: row.order ? decimal(row.order.total_target) : unit }))
    .sort((a, b) => compare(a.cost, b.cost));
  const best = choices[0]!;
  const second = choices[1]!;
  const tied = choices.filter(choice => compare(choice.cost, best.cost) === 0);
  if (tied.length > 1) return {
    ...blank, action: 'REVIEW_TIE', tied_ids: tied.map(t => t.row.id), savings_vs_runner_up_pct: 0,
  };
  const order = best.row.order;
  return {
    ...blank,
    action: offers.length < input.items.length ? 'REVIEW_EXCLUSIONS' : order ? 'BUY_WHOLE_PACKS' : 'COMPARE_UNITS',
    selected_id: best.row.id,
    runner_up_id: second.row.id,
    savings_vs_runner_up_pct: savings(best.cost, second.cost),
    ...(order && {
      packs: order.packs,
      total_target: order.total_target,
      excess_quantity: order.excess_quantity,
      savings_vs_runner_up_target: money(diff(second.cost, best.cost), scale),
      ...(best.optimization && { shipping_optimization: best.optimization }),
      unit_winner_differs: best.row.landed_unit_rank !== 1,
    }),
  };
}

function historical(input: UnitPriceNormalizeInput, id: string) {
  return id === input.pack_history?.earlier || id === input.price_match?.purchased_id;
}

// Equal one-pack totals can diverge on a second pack. Check availability,
// quantities and all price components before removing any duplicate listing.
function sameCheckout(first: Offer, other: Offer): boolean {
  return first.item.checkout!.purchasable === other.item.checkout!.purchasable &&
    compare(first.sticker, other.sticker) === 0 && compare(first.goods, other.goods) === 0 &&
    compare(first.shipping, other.shipping) === 0 &&
    (first.shipping.n === 0n || first.item.shipping_basis === other.item.shipping_basis) &&
    (first.item.minimum_packs ?? 1) === (other.item.minimum_packs ?? 1) &&
    first.item.maximum_packs === other.item.maximum_packs && first.waiverPacks === other.waiverPacks &&
    first.packCount === other.packCount && first.dimension === other.dimension &&
    first.base !== null && other.base !== null && compare(first.base, other.base) === 0;
}

function exclusions(input: UnitPriceNormalizeInput, offers: Offer[]) {
  const skipped = new Map<string, string>();
  const listings = new Map<string, Offer[]>();
  const filter = input.checkout_filter;
  for (const offer of offers) {
    const { id, item } = offer;
    const c = item.checkout;
    if (item.shipping_unknown) skipped.set(id, 'SHIPPING_UNKNOWN');
    else if (item.member_only) skipped.set(id, 'MEMBER_ONLY');
    else if (!filter && c && !c.purchasable) skipped.set(id, 'NOT_PURCHASABLE');
    else if (filter) {
      if (!c || !item.merchant) skipped.set(id, 'CHECKOUT_UNCONFIRMED');
      else if (c.product_key !== filter.product_key || c.condition !== filter.condition) skipped.set(id, 'VARIANT_OR_CONDITION_MISMATCH');
      else if (c.postal_code !== filter.postal_code) skipped.set(id, 'DELIVERY_AREA_MISMATCH');
      else {
        if (!c.purchasable) skipped.set(id, 'NOT_PURCHASABLE');
        if (historical(input, id)) continue;
        const key = JSON.stringify([item.merchant.toLowerCase(), c.listing_ref]);
        const group = listings.get(key);
        if (group) group.push(offer);
        else listings.set(key, [offer]);
      }
    }
  }
  for (const group of listings.values()) {
    if (group.length < 2) continue;
    const conflict = group.some((offer, i) => i > 0 && !sameCheckout(group[0]!, offer));
    group.forEach(({ id }, i) => {
      if (conflict) skipped.set(id, 'CONFLICTING_CHECKOUT');
      else if (i > 0 && !skipped.has(id)) skipped.set(id, 'DUPLICATE_SELLER_LISTING');
    });
  }
  return skipped;
}

function packChange(input: UnitPriceNormalizeInput, offers: RankedOffer[]): UnitPriceNormalizeOutput['pack_change'] {
  const h = input.pack_history!;
  const before = offers.find(o => o.row.id === h.earlier);
  const after = offers.find(o => o.row.id === h.later);
  if (!h.same_product || !before || !after) {
    return { status: 'UNKNOWN', quantity_change_pct: null, shelf_unit_change_pct: null };
  }
  const oldUnit = divide(before.sticker, before.base);
  const newUnit = divide(after.sticker, after.base);
  const change = (current: Ratio, previous: Ratio) => round2(100 * display(divide(diff(current, previous), previous))) || 0;
  return {
    status: compare(after.base, before.base) >= 0 ? 'NO_REDUCTION' : compare(newUnit, oldUnit) > 0 ? 'SHRINKFLATION' : 'SMALLER_PACK',
    quantity_change_pct: change(after.base, before.base),
    shelf_unit_change_pct: change(newUnit, oldUnit),
  };
}

function matchCheck(input: UnitPriceNormalizeInput, offers: RankedOffer[], scale: number): UnitPriceNormalizeOutput['price_match_check'] {
  const p = input.price_match!;
  const paid = offers.find(o => o.row.id === p.purchased_id);
  const other = offers.find(o => o.row.id === p.competitor_id);
  if (paid?.row.landed_total_target == null || other?.row.landed_total_target == null || compare(paid.base, other.base) !== 0 ||
      paid.row.detected_pack_count !== other.row.detected_pack_count ||
      paid.minimumPacks > 1 || other.minimumPacks > 1 ||
      paid.row.merchant?.toLowerCase() === other.row.merchant?.toLowerCase()) {
    return { status: 'INCOMPARABLE', gap_target: null };
  }
  const gap = (Math.round(paid.row.landed_total_target * scale) - Math.round(other.row.landed_total_target * scale)) / scale;
  const days = (Date.parse(p.checked_on) - Date.parse(p.purchased_on)) / 86400000;
  return { gap_target: gap, status: gap <= 0 ? 'NO_SAVINGS' : !p.policy ? 'NEED_POLICY'
    : days > p.policy.window_days ? 'OUTSIDE_WINDOW' : !p.policy.allowed_sellers.some(seller => seller.toLowerCase() === other.row.merchant!.toLowerCase())
      ? 'SELLER_EXCLUDED' : 'REVIEW_CLAIM' };
}

export function normalizeUnitPrices(params: {
  input: UnitPriceNormalizeInput;
  fxRatesToTarget: Record<string, number>;
  fxQuotes?: Record<string, number>;
  fxSource: UnitPriceNormalizeOutput['meta']['fx_source'];
  fxDate: string | null;
  cacheHit: boolean;
  latencyMs: number;
}): UnitPriceNormalizeOutput {
  const { input, fxRatesToTarget, fxSource, fxDate, cacheHit, latencyMs } = params;
  const scale = currencyScale(input.target_currency);
  const offers = input.items.map((item, i) => parseOffer(item, i, input, fxRatesToTarget, params.fxQuotes));
  const skipped = exclusions(input, offers);
  const targetUnit = target(input, offers.filter(o => !skipped.has(o.id)));
  const spec = targetUnit ? TARGET_UNIT_FACTORS[targetUnit] : undefined;
  const stickerSorted = [...offers].sort((a, b) => compare(a.sticker, b.sticker));
  const ranks = new Map<string, number>();
  let rank = 1;
  stickerSorted.forEach((offer, i) => {
    if (i && compare(offer.sticker, stickerSorted[i - 1]!.sticker) !== 0) rank = i + 1;
    ranks.set(offer.id, rank);
  });
  const comparable: RankedOffer[] = [];
  const evidence: RankedOffer[] = [];
  const excluded: NormalizedUnitPriceRow[] = [];
  for (const offer of offers) {
    const { item, id, fx, packCount, dimension, base, sticker, landed } = offer;
    const row: NormalizedUnitPriceRow = {
      id, title: item.title, merchant: item.merchant ?? null, sticker_rank: ranks.get(id)!,
      landed_unit_rank: null, comparable: false, dimension, detected_pack_count: packCount,
      total_base_quantity: base ? display(base) : null, target_unit: null,
      sticker_price_target: money(sticker, scale), landed_total_target: money(landed, scale),
      shelf_unit_price_target: null, landed_unit_price_target: null, premium_vs_best_pct: null, notes: [],
    };
    if (item.currency !== input.target_currency) {
      row.fx_to_target = fx;
      row.fx_source = input.fx_rates_to_target?.[item.currency] ? 'caller_fx'
        : fxSource === 'live_ecb_reference' ? fxSource : 'live_frankfurter_ecb';
    }
    if (item.shipping_cost && offer.waiverPacks !== 1n) row.notes.push(offer.waiverPacks === undefined
      ? `INCLUDES_SHIPPING_${item.shipping_cost}` : `SINGLE_PACK_SHIPPING_${item.shipping_cost}`);
    const reason = skipped.get(id);
    if (reason) {
      row.notes.push(reason);
      excluded.push(row);
      continue;
    }
    if (!spec || !base || dimension !== spec.dimension) {
      row.notes.push(!base ? 'UNIT_NOT_DETECTED' : !spec ? 'SPECIFY_TARGET_UNIT'
        : `INCOMPARABLE_DIMENSION_${dimension.toUpperCase()}_VS_${spec.dimension.toUpperCase()}`);
      excluded.push(row);
      continue;
    }
    const units = divide(base, decimal(spec.baseUnitsPerTarget));
    const unit = divide(landed, units);
    const entry: RankedOffer = { row, unit, sticker, base, minimumPacks: item.minimum_packs ?? 1 };
    if (input.price_match || input.pack_history) evidence.push(entry);
    if (historical(input, id)) row.notes.push('HISTORICAL_REFERENCE');
    if (input.purchase_target) {
      if (historical(input, id)) {
        excluded.push(row);
        continue;
      }
      const quote = wholePackOrder(offer, base, input.purchase_target, scale, row.notes);
      if ('reason' in quote) {
        row.notes.push(quote.reason);
        excluded.push(row);
        continue;
      }
      row.order = quote.order;
      entry.optimization = quote.optimization;
    } else if (offer.waiverPacks === 1n) row.notes.push('FREE_SHIPPING_APPLIED');
    row.target_unit = targetUnit;
    row.comparable = true;
    row.landed_unit_price_target = display(unit);
    row.shelf_unit_price_target = display(divide(sticker, units));
    comparable.push(entry);
  }

  const cheapest = [...comparable].sort((a, b) => compare(a.sticker, b.sticker))[0];
  comparable.sort((a, b) => compare(a.unit, b.unit));
  const best = comparable.length >= 2 ? comparable[0] : undefined;
  const worst = comparable.at(-1);
  let unitRank = 1;
  comparable.forEach(({ row, unit }, i) => {
    if (i && compare(unit, comparable[i - 1]!.unit) !== 0) unitRank = i + 1;
    row.landed_unit_rank = best ? unitRank : null;
    row.premium_vs_best_pct = best ? round2(100 * display(divide(diff(unit, best.unit), best.unit))) : null;
  });
  const uniqueBest = best && comparable[1]!.row.landed_unit_rank !== 1 ? best : undefined;
  const reversal = Boolean(uniqueBest && cheapest && compare(uniqueBest.sticker, cheapest.sticker) > 0);
  if (reversal) uniqueBest!.row.notes.push('BEST_UNIT_VALUE_DESPITE_HIGHER_STICKER');

  return fitResponse({
    meta: {
      rules_version: UNIT_PRICE_NORMALIZE_RULES_VERSION, latency_ms: latencyMs, target_currency: input.target_currency,
      normalized_unit: targetUnit, fx_source: fxSource, fx_date: fxDate, cache_hit: cacheHit,
      ...(fxSource.startsWith('live_') && { fx_notice: ECB_FX_NOTICE }),
    },
    verdict: !best ? 'INCOMPARABLE_UNITS' : excluded.length ? 'PARTIAL_INCOMPARABLE'
      : reversal ? 'RANK_REVERSAL_DETECTED' : 'COMPARISON_READY',
    decision: decisionFor(input, comparable, cheapest?.row.id, scale),
    ...(input.pack_history && { pack_change: packChange(input, evidence) }),
    ...(input.price_match && { price_match_check: matchCheck(input, evidence, scale) }),
    summary: {
      total_items: offers.length, comparable_items: comparable.length, incomparable_items: excluded.length,
      best_value_id: uniqueBest?.row.id ?? null, best_value_title: uniqueBest?.row.title ?? null,
      best_landed_unit_price: best?.row.landed_unit_price_target ?? null, cheapest_sticker_id: stickerSorted[0]!.id,
      rank_reversal_vs_sticker: reversal, max_unit_savings_pct: best && worst ? savings(best.unit, worst.unit) : null,
    },
    ranked_items: [...comparable.map(c => c.row), ...excluded],
  }, input);
}
