import { daysBetweenIsoDates, subtractDaysFromIsoDate } from '../../core/temporal-rules.js';
import type { PromoPriceComplianceInput as Input } from './schema.js';

type Point = Input['price_history'][number];

export function shiftMonths(date: string, months: number): string {
  const target = new Date(date + 'T00:00:00Z');
  const day = target.getUTCDate();
  target.setUTCMonth(target.getUTCMonth() + months, 1);
  const end = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
  target.setUTCDate(Math.min(day, end.getUTCDate()));
  return target.toISOString().slice(0, 10);
}

/** A dimension may be omitted for an entire single-scope feed, never guessed in a mixed feed. */
export function selectHistory(input: Input, asOf: string) {
  const rows: Point[] = [];
  const source = input.price_history;
  const usesChannel = source.some(row => row.channel_id);
  const usesSeller = source.some(row => row.seller_id);
  const usesSku = source.some(row => row.sku);
  const usesCurrency = source.some(row => row.currency);
  const target = input.channel_id.toLowerCase();
  const counts = {
    total_history_points: source.length,
    matching_channel_points: 0,
    ignored_other_channel_points: 0,
    ignored_other_sku_points: 0,
    ignored_other_currency_points: 0,
    ambiguous_points: 0,
  };
  let otherSellers = 0;
  for (const point of source) {
    if (point.channel_id && point.channel_id.toLowerCase() !== target) {
      counts.ignored_other_channel_points++;
      continue;
    }
    if (point.channel_id || !usesChannel) counts.matching_channel_points++;
    if (point.seller_id && point.seller_id !== input.seller_id) {
      otherSellers++;
      continue;
    }
    if (point.sku && point.sku !== input.sku) {
      counts.ignored_other_sku_points++;
      continue;
    }
    if (point.currency && point.currency !== input.currency) {
      counts.ignored_other_currency_points++;
      continue;
    }
    if (point.date >= input.promo_start_date || point.date > asOf ||
        (input.product_launch_date && point.date < input.product_launch_date)) continue;
    if ((usesSeller && !point.seller_id) || (usesChannel && !point.channel_id) ||
        (usesSku && !point.sku) || (usesCurrency && !point.currency)) {
      counts.ambiguous_points++;
      continue;
    }
    rows.push(point);
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.price - b.price);
  return { rows, counts: {
    ...counts,
    ...(input.seller_id ? { seller_id: input.seller_id, ignored_other_seller_points: otherSellers } : {}),
  } };
}

/** The loop covers only the statutory or screening window (max 3 months), never the age of the feed. */
export function priceWindow(
  input: Input,
  selected: ReturnType<typeof selectHistory>,
  start: string,
  end: string,
  asOf: string,
) {
  const { rows, counts } = selected;
  const changes = input.history_mode === 'complete_changes';
  const byDate = new Map<string, Point>();
  const excluded = (point: Point) => input.jurisdiction === 'EU_ES' && point.is_expiry_clearance;
  let carry: Point | undefined;
  let points = 0;
  let highest: number | null = null;
  for (const point of rows) {
    if (point.date > end) break;
    if (point.date < start) {
      if (changes) carry = point;
      continue;
    }
    const first = byDate.get(point.date);
    if (!first || (excluded(first) && !excluded(point))) byDate.set(point.date, point);
    if (!excluded(point)) {
      points++;
      highest = Math.max(highest ?? 0, point.price);
    }
  }

  const required = Math.max(0, daysBetweenIsoDates(start, end) + 1);
  const prices: number[] = [];
  const carriedFrom = carry && !byDate.has(start) ? carry.date : null;
  let current = carry;
  let low: number | null = null;
  let lowDate: string | null = null;
  let missing: string | null = null;
  let covered = 0;
  let excludedDays = 0;
  for (let i = 0; i < required; i++) {
    const date = subtractDaysFromIsoDate(start, -i);
    current = byDate.get(date) ?? (changes ? current : undefined);
    if (!current || date > asOf) {
      missing ??= date;
      continue;
    }
    covered++;
    if (excluded(current)) {
      excludedDays++;
      continue;
    }
    prices.push(current.price);
    if (low === null || current.price < low) {
      low = current.price;
      lowDate = date;
    }
    highest = Math.max(highest ?? 0, current.price);
  }
  return {
    low, lowDate, highest, prices, excludedDays,
    audit: {
      channel_id: input.channel_id,
      ...(input.sku ? { sku: input.sku } : {}),
      history_mode: input.history_mode,
      ...counts,
      window_start_date: start,
      window_end_date: end,
      points_in_window: points,
      required_days: required,
      covered_days: covered,
      first_missing_date: missing,
      carried_from: carriedFrom,
      history_complete: input.history_mode !== 'observations' && required > 0 && required === covered &&
        !counts.ambiguous_points,
    },
  };
}

/** A forecast only: hold yesterday's price, withhold the proposed discount, then re-run with actual history. */
export function firstRecheck(
  input: Input, prices: number[], accepts: (base: number) => boolean,
) {
  const last = prices.at(-1);
  if (!last || prices.length !== 30 || input.history_mode !== 'complete_changes') return;
  let low = last;
  let first: number | null = null;
  for (let i = prices.length - 1; i > 0; i--) {
    low = Math.min(low, prices[i]!);
    if (accepts(low)) first = i;
  }
  if (first === null) return;
  const on = subtractDaysFromIsoDate(input.promo_start_date, -first);
  if (on.startsWith('+')) return;
  return { price: last, on, projected_prior_low: Math.min(last, ...prices.slice(first)) };
}
