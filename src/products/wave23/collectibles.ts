import { z } from 'zod';
import { quantileSorted } from '../../combos/orchestrator.js';
import { calculateCardBid, CardBidInput } from '../../combos/tools/card-bid-grading-calc.js';
import { ceil, decimal, diff, divide, plus, roundMinor, times, type Ratio } from '../../tools/unit-price-normalize/decimal.js';
import { defineProduct } from '../define.js';
import { amount, day, key, median, money, normalize, rate } from './shared.js';

const Card = CardBidInput.extend({
  type: z.literal('card'), name: key, local_id: key.regex(/^[a-z0-9]+$/i), usd_cny: z.number().positive().max(100),
  selling_fee_pct: rate.max(40), shipping_cost_usd: amount, return_loss_pct: rate.max(60),
  set_total: z.number().int().positive().max(99999).optional().describe('Printed denominator, e.g. 300 in 215/300. Required to resolve mixed numbering.'),
  seller_offer_usd: amount.positive().optional().describe('All-in price requested by the current seller. Never counted as a comparable.'),
}).strict();

// Numbering must agree with the printed fraction, even when a listing also
// contains the target number in a certificate ID or price. Never vote across sets.
function quoteCard(a: z.output<typeof Card>) {
  const number = (s: string) => s.toLowerCase().replace(/^0+(?=.)/, '');
  const target = number(a.local_id);
  const tokens = normalize(a.name).split(' ');
  const totals = new Set<number>();
  type Listing = NonNullable<typeof a.ask_comps>[number] | NonNullable<typeof a.accepted_offers>['output']['data']['items'][number];
  // Do not hide a conflicting title from the transaction check by removing
  // only the row that failed identity matching. Keep sales and asks separate.
  function prepare(rows: Listing[]) {
    const titles = new Map<string, string>();
    const disputes = new Set<string>();
    const checked = rows.map(row => {
      const id = 'itemId' in row ? row.itemId : row.item_id;
      const time = 'itemId' in row ? row.soldUtc && row.soldUtc * 1000 : row.sold_at && Date.parse(row.sold_at);
      const sale = id && JSON.stringify([id, typeof time === 'number' ? Math.floor(time / 86400000) : null]);
      if (sale) {
        const title = row.title.trim().toLowerCase();
        if (titles.has(sale) && titles.get(sale) !== title) disputes.add(sale);
        titles.set(sale, title);
      }
      const label = normalize(row.title);
      const words = new Set(label.split(' '));
      const printed = [...row.title.normalize('NFKC').matchAll(/\b([A-Za-z0-9]+)\s*\/\s*(\d{1,5})\b/g)];
      const reason = !tokens.every(t => t && words.has(t)) ? 'card_name_mismatch' :
        printed.some(m => number(m[1]!) !== target) ? 'card_number_missing' :
        a.set_total && (!printed.length || printed.some(m => Number(m[2]) !== a.set_total)) ? 'set_total_mismatch' : null;
      const fingerprint = id || !('price_usd' in row) ? null : JSON.stringify([label, row.price_usd, row.shipping_usd, time]);
      return { sale, reason, printed, fingerprint };
    });
    for (const item of checked) {
      if (item.sale && disputes.has(item.sale)) item.reason = 'conflicting_sale';
      if (!item.reason && !a.set_total) for (const match of item.printed) totals.add(Number(match[2]));
    }
    const reasons: Record<string, number> = {};
    const unidentified = new Set<string>();
    const keep = (_: Listing, index: number) => {
      const { reason, fingerprint } = checked[index]!;
      const rejection = reason ?? (totals.size > 1 ? 'ambiguous_set_total' :
        fingerprint && unidentified.has(fingerprint) ? 'duplicate_without_id' : null);
      if (rejection) {
        reasons[rejection] = (reasons[rejection] ?? 0) + 1;
        return false;
      }
      if (fingerprint) unidentified.add(fingerprint);
      return true;
    };
    return { keep, reasons };
  }
  const source = a.accepted_offers;
  const sold = prepare(a.sold_comps ?? source!.output.data.items);
  const ask = prepare(a.ask_comps!);
  const quote = calculateCardBid({
    ...a, ask_comps: a.ask_comps!.filter(ask.keep), sold_comps: a.sold_comps?.filter(sold.keep),
    accepted_offers: source && { ...source, output: { ...source.output, data: { items: source.output.data.items.filter(sold.keep) } } },
  }, a.name, a.local_id, a.usd_cny);
  const audit = quote.comps_audit;
  for (const side of ['sold', 'ask'] as const) {
    const counts = audit[`${side}_rejection_reasons`];
    for (const [key, count] of Object.entries(side === 'sold' ? sold.reasons : ask.reasons)) {
      counts[key] = (counts[key] ?? 0) + count;
      audit[`${side}_rejected`] += count;
    }
  }
  if (sold.reasons.ambiguous_set_total || ask.reasons.ambiguous_set_total) {
    quote.refusal_boundary = 'Mixed printed totals. Verify the exact set and supply set_total before quoting.';
  }
  if (a.seller_offer_usd === undefined) return quote;
  const cap = quote.pricing.max_bid_ceiling_usd;
  return { ...quote, negotiation: {
    action: cap === null ? 'GET_MATCHED_SALES' : !cap ? 'PASS' :
      a.seller_offer_usd > cap ? 'COUNTER_AT_OR_BELOW_CEILING' : 'WITHIN_BID_CEILING',
    required_reduction_usd: !cap ? null : money(Math.max(0, a.seller_offer_usd - cap)),
    downside_if_bought_usd: cap === null ? null : money(quote.pricing.net_anchor_usd! - a.seller_offer_usd),
  } };
}
const fees = { selling_fee_pct: rate.max(50), return_loss_pct: rate.max(40), shipping_cost_usd: amount };
const Box = z.object({
  type: z.literal('box'), ...fees, box_cost_usd: amount, unsold_count: z.number().int().min(1).max(1000),
  confirmed_sales_usd: z.array(amount).max(1000),
  planned_each_usd: amount.optional().describe('Proposed gross price per remaining figure, shipped individually. Scenario only.'),
}).strict();

// All input decimals have power-of-ten denominators. Keep only the largest
// scale when summing up to 1,000 transactions, including fractional cents.
function grossSales(prices: number[]) {
  let total = decimal(0);
  for (const price of prices) {
    const { n, d } = decimal(price);
    if (d > total.d) total = { n: total.n * (d / total.d) + n, d };
    else total.n += n * (total.d / d);
  }
  return total;
}

function signedUsd({ n, d }: Ratio) {
  return n < 0n ? -roundMinor({ n: -n, d }, 100) / 100 : roundMinor({ n, d }, 100) / 100;
}

function boxRecovery(a: z.output<typeof Box>) {
  const pct = decimal(100), shipping = decimal(a.shipping_cost_usd), count = decimal(a.unsold_count);
  const keep = divide(diff(pct, plus(decimal(a.selling_fee_pct), decimal(a.return_loss_pct))), pct);
  const recovered = diff(times(grossSales(a.confirmed_sales_usd), keep), times(shipping, decimal(a.confirmed_sales_usd.length)));
  const short = diff(decimal(a.box_cost_usd), recovered);
  const covered = short.n <= 0n;
  const minimum = covered ? 0 : Number(ceil(times(divide(plus(divide(short, count), shipping), keep), pct))) / 100;
  const box = { recovered_usd: signedUsd(recovered), loss_if_unsold_usd: covered ? 0 : signedUsd(short), minimum_each_usd: minimum };
  const verdict = covered ? 'COST_RECOVERED' : 'UNRECOVERED';
  if (a.planned_each_usd === undefined) return { verdict, box };
  const each = diff(times(decimal(a.planned_each_usd), keep), shipping);
  const units = covered ? 0 : each.n > 0n ? Number(ceil(divide(short, each))) : Infinity;
  const feasible = units <= a.unsold_count;
  return { verdict, box, sell_through: {
    action: each.n <= 0n ? 'REPRICE_OR_BUNDLE' : covered ? 'COST_ALREADY_RECOVERED' :
      feasible ? 'TRACK_REQUIRED_SALES' : 'REPRICE_OR_REDUCE_COST',
    net_each_usd: signedUsd(each), required_units: feasible ? units : null,
    can_remain_unsold: feasible ? a.unsold_count - units : null,
    result_if_all_sold_usd: signedUsd(diff(times(each, count), short)),
  } };
}

const Spread = z.object({
  type: z.literal('spread'), ...fees, comparison: z.enum(['language', 'printing', 'used']),
  source_id: key, target_id: key, same_specs_confirmed: z.boolean(), source_price: amount,
  usd_per_source_unit: z.number().min(0.0000001).max(1e4), inbound_duty_fx_usd: amount, refurbish_usd: amount,
  target_sold_usd: z.array(amount.positive()).max(100),
}).strict();
const Reissue = z.object({
  type: z.literal('reissue'), announcement_day: day, variant: key, control: key,
  sales: z.array(z.object({ id: key, variant: key, date: day, usd: amount.positive() }).strict()).max(500),
  on_hand: z.number().int().min(0).max(100000),
}).strict();

const card = { type: 'card', tcgdex_card_id: 'demo-215', name: 'Aurora', local_id: '215', usd_cny: 7.25,
  selling_fee_pct: 13.25, shipping_cost_usd: 9, return_loss_pct: 2, safety_haircut_pct: 12,
  sold_comps: [1180, 1210, 1250, 1150, 1290].map((price_usd, i) => ({ item_id: String(i), title: 'Aurora 215/300 PSA 10', price_usd })),
  ask_comps: [1380, 1450, 1599].map(price_usd => ({ title: 'Aurora 215/300 PSA 10', price_usd })),
  grading_scenario: { raw_card_cost_usd: 820, grading_and_shipping_fee_usd: 75, psa9_expected_sale_usd: 890 } };
const spread = { type: 'spread', comparison: 'language', source_id: 'JP-155', target_id: 'EN-215', same_specs_confirmed: true,
  selling_fee_pct: 12, shipping_cost_usd: 3, return_loss_pct: 2, inbound_duty_fx_usd: 2, refurbish_usd: 0,
  source_price: 6000, usd_per_source_unit: 0.0065, target_sold_usd: [54, 55, 57] };
const reissue = {
  type: 'reissue', announcement_day: '2026-11-10', variant: 'A-EN-foil', control: 'B-EN-foil', on_hand: 6,
  sales: ['A-EN-foil', 'B-EN-foil'].flatMap((variant, i) => [100, 96, i ? 98 : 74, i ? 96 : 71].map((usd, n) =>
    ({ id: variant + n, variant, usd, date: n < 2 ? '2026-11-01' : '2026-11-15' }))),
};

const nullable = z.number().nullable();
export const collectibles = defineProduct({
  index: 33, slug: 'collectible-bid-grading-suite', shortLabel: '#33 Collectibles',
  title: 'Collectible net bids, grading hurdles and box recovery',
  domain: 'Collectibles and resale', audience: 'Card dealers, blind-box retailers and used merchandise buyers',
  matrixGroup: 'trade-sourcing', creditsPerCall: 8, tags: ['trading-cards', 'grading', 'blind-box', 'resale'],
  description: 'Use matched realized sales to cap a dealer offer after fees, returns and shipping. Model grading hurdles, sell-through, reissue exposure and verified alternative printings.',
  inputSchema: z.object({ analysis: z.discriminatedUnion('type', [Card, Box, Spread, Reissue]) }).strict().superRefine(({ analysis: a }, ctx) => {
    if (a.type === 'card') {
      if (!a.ask_comps || !!a.sold_comps === !!a.accepted_offers) {
        ctx.addIssue({ code: 'custom', message: 'Supply active asks and exactly one realized-sales snapshot' });
      }
      if (a.grading_scenario && a.target_grade !== 'PSA 10') {
        ctx.addIssue({ code: 'custom', message: 'A PSA 10 grading hurdle requires PSA 10 transactions' });
      }
    }
    if (a.type === 'reissue' && a.variant === a.control) ctx.addIssue({ code: 'custom', message: 'Use a distinct control variant' });
  }),
  outputSchema: z.object({
    verdict: z.string(),
    comps_audit: z.object({ sold_kept: z.number(), sold_rejected: z.number(), ask_kept: z.number(), ask_rejected: z.number(),
      sold_rejection_reasons: z.record(z.number()), ask_rejection_reasons: z.record(z.number()) }).optional(),
    pricing: z.object({
      sold_q25_usd: nullable, sold_median_usd: nullable, ask_min_usd: nullable, ask_median_usd: nullable,
      ask_vs_sold_premium_pct: nullable, safety_haircut_pct: z.number(), selling_fee_pct: z.number(), shipping_cost_usd: z.number(),
      return_loss_pct: z.number(), net_anchor_usd: nullable, max_bid_ceiling_usd: nullable, max_bid_ceiling_cny: nullable,
    }).optional(),
    grading_breakeven_scenario: z.object({
      verdict: z.string(), required_psa10_gem_rate_pct: nullable, raw_unclamped_rate_pct: z.number().optional(),
      total_all_in_cost_usd: z.number().optional(), net_proceeds_psa10_usd: z.number().optional(), net_proceeds_psa9_usd: z.number().optional(),
    }).nullable().optional(),
    refusal_boundary: z.string().optional(),
    negotiation: z.object({
      action: z.string(), required_reduction_usd: nullable,
      downside_if_bought_usd: nullable.describe('Conservative net resale anchor less seller offer, before the dealer safety margin.'),
    }).optional(),
    sell_through: z.object({
      action: z.string(), net_each_usd: z.number(), required_units: nullable, can_remain_unsold: nullable,
      result_if_all_sold_usd: z.number(),
    }).optional(),
    box: z.object({ recovered_usd: z.number(), loss_if_unsold_usd: z.number(), minimum_each_usd: z.number() }).optional(),
    spread: z.object({ purchase_all_in_usd: z.number(), resale_net_usd: nullable, margin_usd: nullable,
      downside_margin_usd: nullable.describe('Net margin at the lower quartile of matched sales.'),
      break_even_sale_usd: z.number() }).optional(),
    reissue: z.object({ change_pct: nullable, control_change_pct: nullable, relative_change_pp: nullable, inventory_delta_usd: nullable,
      conflicting_sale_ids: z.number(), sample_sizes: z.tuple([z.number(), z.number(), z.number(), z.number()])
        .describe('Clean observations before and after the announcement, first for the item and then for the control.') }).optional(),
  }),
  inputExample: { analysis: card },
  scenarios: [
    { id: 'C12', title: 'Estimate a PSA card bid after selling costs', summary: 'Filter grade and language before computing the grading break-even rate.', payload: { analysis: card } },
    { id: 'B038', title: 'Price unsold blind-box pieces', summary: 'Count only confirmed proceeds and show the loss if remaining stock never sells.', payload: { analysis: {
      type: 'box', box_cost_usd: 100, confirmed_sales_usd: [32, 25, 19], unsold_count: 3, selling_fee_pct: 10, return_loss_pct: 2, shipping_cost_usd: 3 } } },
    { id: 'B040', title: 'Normalize card language spreads', summary: 'Use buyer-confirmed artwork matching and deduct import and FX expenses.', payload: { analysis: spread } },
    { id: 'B059', title: 'Review alternate foil printings', summary: 'Withhold a spread while finish and condition are unconfirmed.', payload: { analysis: {
      ...spread, comparison: 'printing', source_id: 'edition1-foil', target_id: 'edition2', same_specs_confirmed: false } } },
    { id: 'B039', title: 'Compare inventory values around a reissue', summary: 'Compare a single variant with a contemporaneous control.', payload: { analysis: reissue } },
    { id: 'B095', title: 'Review refurbished device acquisition economics', summary: 'Subtract the repair and inspection bill from matched used sales.', payload: { analysis: {
      ...spread, comparison: 'used', source_id: '128gb-used', target_id: '128gb-refurbished', source_price: 85, usd_per_source_unit: 1,
      refurbish_usd: 19, target_sold_usd: [100, 123, 125] } } },
  ],
  run({ analysis: a }) {
    if (a.type === 'card') return quoteCard(a);
    if (a.type === 'reissue') {
      const uniqueSales = new Map<string, typeof a.sales[number]>();
      const conflicts = new Set<string>();
      for (const row of a.sales) {
        const prior = uniqueSales.get(row.id);
        if (prior && (prior.variant !== row.variant || prior.usd !== row.usd || prior.date !== row.date)) {
          conflicts.add(row.id);
        } else uniqueSales.set(row.id, row);
      }
      const sales = [...uniqueSales.values()].filter(s => !conflicts.has(s.id));
      const sample_sizes: number[] = [];
      const movement = (variant: string) => {
        const rows = sales.filter(s => s.variant === variant);
        const beforePrices = rows.filter(s => s.date < a.announcement_day).map(s => s.usd);
        const afterPrices = rows.filter(s => s.date >= a.announcement_day).map(s => s.usd);
        sample_sizes.push(beforePrices.length, afterPrices.length);
        const before = median(beforePrices), after = median(afterPrices);
        return before && after ? { pct: (after / before - 1) * 100, diff: after - before } : null;
      };
      const item = movement(a.variant), control = movement(a.control);
      return { verdict: conflicts.size ? 'VERIFY_CONFLICTING_SALES' : item && control ? 'OBSERVED_CHANGE_ONLY' : 'MISSING_WINDOW', reissue: {
        conflicting_sale_ids: conflicts.size, sample_sizes,
        change_pct: item ? money(item.pct) : null, control_change_pct: control ? money(control.pct) : null,
        relative_change_pp: item && control ? money(item.pct - control.pct) : null,
        inventory_delta_usd: item ? money(item.diff * a.on_hand) : null,
      } };
    }
    if (a.type === 'box') return boxRecovery(a);
    const keep = 1 - (a.selling_fee_pct + a.return_loss_pct) / 100;
    const net = (price: number) => price * keep - a.shipping_cost_usd;
    const purchase = money(a.source_price * a.usd_per_source_unit + a.inbound_duty_fx_usd + a.refurbish_usd);
    const sales = [...a.target_sold_usd].sort((x, y) => x - y);
    const resale = a.same_specs_confirmed && sales.length >= 3 ? money(net(quantileSorted(sales, .5))) : null;
    const margin = resale === null ? null : money(resale - purchase);
    const downside = resale === null ? null : money(net(quantileSorted(sales, .25)) - purchase);
    return { verdict: !a.same_specs_confirmed ? 'VERIFY_SPEC_MATCH' : resale === null ? 'INSUFFICIENT_SALES' :
      margin! <= 0 ? 'NO_POSITIVE_SPREAD' : downside! <= 0 ? 'REVIEW_DOWNSIDE' : 'POSITIVE_MODELED_SPREAD',
      spread: { purchase_all_in_usd: purchase, resale_net_usd: resale, margin_usd: margin,
        downside_margin_usd: downside, break_even_sale_usd: Math.ceil((purchase + a.shipping_cost_usd) / keep * 100 - 1e-9) / 100 } };
  },
});
