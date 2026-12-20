import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { ceil, compare, decimal, diff, divide, plus, roundMinor, times, type Ratio } from '../../tools/unit-price-normalize/decimal.js';
import { roundNum } from '../../combos/orchestrator.js';
import { defineProduct } from '../define.js';
import { amount, day, fitsResponse, key, money, normalize, rowIndices, text } from './shared.js';

const Offer = z.object({
  seller: key, variant: key, pack: z.number().int().positive().max(10000), postcode: key,
  currency: z.string().refine(code => supportedCurrencies.has(code), 'Use an ISO currency'),
  checkout: amount, shipping: amount, member_only: z.boolean().default(false),
  status: z.enum(['deliverable', 'pickup', 'out', 'preorder', 'unknown']),
  delivery_day: day.optional(), compatible: z.boolean().default(false),
}).strict();
const brand = { seller: 'Shopify', variant: 'ink-black', pack: 2, postcode: '78701', currency: 'USD', checkout: 20, shipping: 0, status: 'deliverable' };
const dealer = { ...brand, seller: 'Partner', checkout: 16, shipping: 1 };
const priceSample = { brand, channels: [dealer, { ...dealer, seller: 'Club', member_only: true }] };
export const channels = defineProduct({
  index: 28, slug: 'brand-channel-price-gap', shortLabel: '#28 Channel Gap',
  title: 'Brand vs channel checkout price and availability', domain: 'Channel pricing',
  audience: 'Brand managers and fulfillment operators', matrixGroup: 'ecommerce-intel', creditsPerCall: 5,
  description: 'Choose a public, deliverable offer by total cost for the exact variant and pack. Check both delivery dates before claiming savings. Read decision.action and channel_index. Substitutions require manual review.',
  tags: ['shopify', 'pricing', 'availability'],
  inputSchema: z.object({ brand: Offer, channels: boundedArray(Offer, 200, 1), needed_by: day.optional() }).strict(),
  outputSchema: z.object({
    decision: z.object({
      action: z.enum(['KEEP_BRAND', 'USE_CHANNEL', 'VERIFY_ALTERNATE', 'CHECK_DEADLINE', 'REVIEW_SUBSTITUTE', 'NO_COMPARISON']),
      baseline: z.enum(['PUBLIC', 'PRIVATE', 'UNAVAILABLE', 'MISSING_DATE', 'LATE']),
      channel_index: z.number().int().nullable().describe('Zero-based channel to use or check. Null for brand or no comparison.'),
      delivered_total: z.number().nullable().describe('Checkout plus shipping in the reported currency. Null if no exact choice.'),
    }),
    verdict: z.string(), currency: key, results: z.array(z.object({
      seller: key, variant: key, decision: z.string(), checkout_delta: z.number().nullable(), delivered_delta: z.number().nullable(), gap_pct: z.number().nullable(),
    })).optional(),
    compact: z.object({
      scale: z.number(), unmatched: z.record(rowIndices), deltas: z.string(), decode: z.string(),
    }).describe('Zero-based channels. Deltas for matched rows in original order as signed 40-bit big-endian pairs, checkout first then delivered, in minor currency units.').optional(),
  }),
  inputExample: priceSample,
  scenarios: [
    { id: 'B074', title: 'Compare a Shopify SKU with dealer checkout', summary: 'Separate public and membership prices.', payload: priceSample },
    { id: 'B087', title: 'Find delivery when the brand store is out', summary: 'Do not count pickup-only stock as available for shipping.', payload: {
      brand: { ...brand, status: 'out' }, channels: [dealer, { ...dealer, seller: 'Local', status: 'pickup' }] } },
    { id: 'B051', title: 'Review preorder substitutions before a deadline', summary: 'Return only confirmed compatible alternatives for buyer review.', payload: {
      brand: { ...brand, status: 'preorder' }, channels: [{ ...dealer, variant: 'ink-navy', compatible: true, delivery_day: '2027-01-03' }], needed_by: '2027-01-04' } },
  ],
  run({ brand: base, channels: list, needed_by }) {
    const scale = currencyScale(base.currency);
    const minor = (n: number) => roundMinor(decimal(n), scale);
    const baseline = base.status !== 'deliverable' ? 'UNAVAILABLE' : base.member_only ? 'PRIVATE'
      : needed_by && !base.delivery_day ? 'MISSING_DATE' : needed_by && base.delivery_day! > needed_by ? 'LATE' : 'PUBLIC';
    const price = minor(base.checkout);
    const shipping = minor(base.shipping);
    const totals = list.map(o => minor(o.checkout) + minor(o.shipping));
    const choices: number[] = [];
    const results = list.map((o, i) => {
      const reason = o.currency !== base.currency || o.postcode !== base.postcode || o.pack !== base.pack ? 'DIFFERENT_MARKET_OR_PACK' :
        o.member_only ? 'MEMBERS_ONLY' : o.status !== 'deliverable' ? o.status.toUpperCase() :
        o.variant !== base.variant && !o.compatible ? 'OTHER_VARIANT' :
        needed_by && (!o.delivery_day || o.delivery_day > needed_by) ? 'CHECK_DEADLINE' :
        o.variant !== base.variant ? 'REVIEW_SUBSTITUTE' : baseline === 'PRIVATE' ? 'PRIVATE_BASELINE' :
        baseline !== 'PUBLIC' ? 'ALTERNATE_CHANNEL' : 'MATCHED';
      const valid = reason === 'MATCHED';
      if (valid || reason === 'ALTERNATE_CHANNEL' || reason === 'PRIVATE_BASELINE') choices.push(i);
      const delta = minor(o.checkout) - price;
      const total = totals[i]! - price - shipping;
      return { seller: o.seller, variant: o.variant, decision: reason, checkout_delta: valid ? delta / scale : null,
        delivered_delta: valid ? total / scale : null,
        gap_pct: valid && price ? money(delta * 100 / price) : null };
    });
    const verdict = results.some(o => o.decision === 'MATCHED') ? 'COMPARABLE' :
      results.some(o => ['REVIEW_SUBSTITUTE', 'ALTERNATE_CHANNEL'].includes(o.decision)) ? 'REVIEW_ALTERNATIVES' : 'NO_COMPARABLE_OFFER';
    const best = choices.sort((a, b) => totals[a]! - totals[b]! ||
      (list[a]!.delivery_day ?? '~').localeCompare(list[b]!.delivery_day ?? '~') || a - b)[0];
    const missing = results.findIndex((row, i) => row.decision === 'CHECK_DEADLINE' &&
      row.variant === base.variant && !list[i]!.delivery_day);
    const substitute = results.findIndex(row => row.decision === 'REVIEW_SUBSTITUTE');
    const keepBrand = baseline === 'PUBLIC' && (best === undefined || price + shipping <= totals[best]!);
    const action = best !== undefined ? baseline !== 'PUBLIC' ? 'VERIFY_ALTERNATE' : keepBrand ? 'KEEP_BRAND' : 'USE_CHANNEL'
      : missing >= 0 || baseline === 'MISSING_DATE' ? 'CHECK_DEADLINE'
      : keepBrand ? 'KEEP_BRAND' : substitute >= 0 ? 'REVIEW_SUBSTITUTE' : 'NO_COMPARISON';
    const decision = { action, baseline,
      channel_index: action === 'CHECK_DEADLINE' ? missing < 0 ? null : missing :
        action === 'REVIEW_SUBSTITUTE' ? substitute : keepBrand ? null : best ?? null,
      delivered_total: action === 'KEEP_BRAND' ? (price + shipping) / scale : best !== undefined ? totals[best]! / scale : null };
    const expanded = { verdict, currency: base.currency, decision, results };
    if (fitsResponse(expanded)) return expanded;
    // Even a four-decimal currency and two 10M charges fit in a signed 40-bit integer.
    const deltas = Buffer.alloc(results.length * 10);
    const unmatched: Record<string, number[]> = {};
    let cursor = 0;
    results.forEach((r, i) => {
      if (r.checkout_delta === null || r.delivered_delta === null) {
        (unmatched[r.decision] ??= []).push(i);
        return;
      }
      cursor = deltas.writeIntBE(Math.round(r.checkout_delta * scale), cursor, 5);
      cursor = deltas.writeIntBE(Math.round(r.delivered_delta * scale), cursor, 5);
    });
    return { verdict, currency: base.currency, decision, compact: { scale, unmatched, deltas: deltas.subarray(0, cursor).toString('base64'),
      decode: 'Skip unmatched indexes. Base64 signed int40 BE pairs: checkout and delivered deltas in minor units.' } };
  },
});

const Place = z.object({
  source: key, place_id: key.optional(), title: key.optional(), address: text.optional(),
  verified_on: day.optional().describe('Date this stored place ID was last confirmed by the source.'),
  phone: z.string().regex(/^\+?[0-9 ()-]{7,28}$/).optional(),
  lat: z.number().min(-90).max(90).optional(), lon: z.number().min(-180).max(180).optional(),
}).strict().refine(r => (r.lat == null) === (r.lon == null), 'Coordinates must come in pairs');
type Row = z.output<typeof Place>;
const place = { source: 'maps', place_id: 'p1', title: 'Bean', address: 'Suite 2, Pine', phone: '+1 555 000 0001', lat: 30.25, lon: -97.7 };
const placesSample = { baseline: [place], incoming: [place, { source: 'maps', place_id: 'p2' }], detail_cost_usd: 0.09 };
const reviewReasons = ['MISSING_ID', 'POSSIBLE_MOVE', 'VERIFY_SAME_BRANCH', 'AMBIGUOUS_CONTACT', 'CONFLICTING_ID', 'REFRESH_ID'] as const;
const legend = ['DUPLICATE', 'NEW', ...reviewReasons] as const;
type Review = { row: number; reason: typeof reviewReasons[number] };
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const placeCredits = 4;

// The MCP envelope includes both text and structuredContent, so keep each copy under 1.4 KB.
// Row order is the original zero-based incoming order. No details are discarded.
function packRows(count: number, added: number[], review: Review[]) {
  const values = new Uint8Array(count);
  for (const index of added) values[index] = 1;
  for (const entry of review) values[entry.row] = legend.indexOf(entry.reason);
  let data = '';
  for (let i = 0; i < count; i += 2) data += alphabet[(values[i]! << 3) | (values[i + 1] ?? 0)];
  return { encoding: 'base64-3bit-msb', data, legend,
    decode: 'Base64 index v: legend[v>>3], legend[v&7]. Ignore pad row.' };
}

const radius = 6371000;
const chord = (metres: number) => 2 * radius * Math.sin(metres / (2 * radius));
function xyz({ lat, lon }: Row) {
  if (lat == null || lon == null) return null;
  const y = lat * Math.PI / 180, x = lon * Math.PI / 180;
  const r = radius * Math.cos(y);
  return [r * Math.cos(x), r * Math.sin(x), radius * Math.sin(y)];
}

function distance(a: Row, b: Row) {
  const p = xyz(a), q = xyz(b);
  if (!p || !q) return null;
  return 2 * radius * Math.asin(Math.min(1, Math.hypot(...p.map((x, i) => x - q[i]!)) / (2 * radius)));
}

// One conservative envelope per ID. Its diagonal bounds every pair, even
// across the dateline. A central first row must not hide a 100 m spread.
type Location = { address?: string; bounds: [number, number][] };
function includeLocation(previous: Location | undefined, row: Row): Location | null {
  const address = row.address && normalize(row.address);
  if (previous?.address && address && address !== previous.address) return null;
  const before = previous?.bounds ?? [];
  const bounds = xyz(row)?.map<[number, number]>((v, i) => {
    const [low, high] = before[i] ?? [v, v];
    return [Math.min(v, low), Math.max(v, high)];
  }) ?? before;
  if (Math.hypot(...bounds.map(([low, high]) => high - low)) > chord(100)) return null;
  return { address: address || previous?.address, bounds };
}

export const places = defineProduct({
  index: 30, slug: 'place-dedupe-increment', title: 'Incremental place enrichment and duplicate review',
  shortLabel: '#30 Place IDs', domain: 'Local business data', audience: 'Map data teams and lead researchers',
  matrixGroup: 'ecommerce-intel', creditsPerCall: placeCredits, tags: ['places', 'dedupe', 'enrichment'], maxPayloadBytes: 2 * 1024 * 1024,
  description: 'Compare up to 2,000 places by source and ID, isolate conflicting branches and calculate how many skips recover the lookup cost. Large results pack two statuses per character.',
  inputSchema: z.object({
    baseline: boundedArray(Place, 2000), incoming: boundedArray(Place, 2000, 1), detail_cost_usd: z.number().min(0).max(100),
    refresh_before: day.optional().describe('With this cutoff, older or undated baseline IDs require review before skipping details.'),
  }).strict(),
  outputSchema: z.object({
    incoming_count: z.number(), duplicate_count: z.number(), new_count: z.number(), review_count: z.number(),
    duplicates: z.array(z.number()).optional(), new_rows: z.array(z.number()).optional(),
    review: z.array(z.object({ row: z.number(), reason: z.enum(reviewReasons) })).optional(),
    packed: z.object({
      encoding: z.literal('base64-3bit-msb'), data: z.string().max(1000), legend: z.array(z.enum(legend)), decode: z.string(),
    }).describe('Replaces all three row arrays on large responses. Use the Base64 alphabet index v of data[floor(i/2)] for zero-based incoming row i. Status = legend[i % 2 ? v & 7 : v >> 3]. Read exactly incoming_count rows.').optional(),
    avoided_usd: z.number(), net_savings_after_api_usd: z.number(),
    break_even_duplicates: z.number().int().positive().nullable().describe('Exact skips to cover this call. Null when free or impossible in a 2,000-row batch.'),
  }),
  inputExample: placesSample,
  scenarios: [
    { id: 'C10', title: 'Skip already enriched map IDs', summary: 'Deduct the API call price from the caller’s avoided detail fees.', payload: placesSample },
    { id: 'B026', title: 'Review cross-map branch duplicates', summary: 'Compare address, phone and coordinates. Flag a move separately.', payload: {
      ...placesSample, incoming: [{ ...place, source: 'directory', place_id: '45' }, { ...place, lat: 31.25 }] } },
  ],
  run({ baseline, incoming, detail_cost_usd, refresh_before }) {
    const ids = new Map<string, Location>();
    const contacts = new Map<string, Row | null>();
    const duplicates: number[] = [], new_rows: number[] = [], review: Review[] = [];
    const identity = (p: Row) => p.place_id && JSON.stringify([p.source, p.place_id]);
    const conflicts = new Set<string>();
    const stale = new Set<string>();
    // A reliable baseline takes precedence: score each new location against it.
    // Only compare peers for completely new IDs or within the baseline itself.
    for (const batch of [baseline, incoming]) {
      const observed = batch === baseline ? ids : new Map<string, Location>();
      for (const row of batch) {
        const id = identity(row);
        if (!id || (batch === incoming && ids.has(id))) continue;
        const previous = observed.get(id);
        if (batch === baseline && refresh_before) {
          if (row.verified_on && row.verified_on >= refresh_before) stale.delete(id);
          else if (!previous) stale.add(id);
        }
        const location = includeLocation(previous, row);
        if (!location) conflicts.add(id);
        else observed.set(id, location);
      }
    }
    const contact = (p: Row) => {
      const digits = p.phone?.replace(/\D/g, '');
      const addr = p.address && normalize(p.address);
      return digits && digits.length >= 7 && addr ? digits + ':' + addr : null;
    };
    const add = (r: Row) => {
      const id = identity(r), key = contact(r);
      if (id && !ids.has(id)) ids.set(id, includeLocation(undefined, r)!);
      if (!key) return;
      const prior = contacts.get(key);
      if (id && conflicts.has(id)) contacts.set(key, null);
      else if (prior === undefined) contacts.set(key, r);
      else if (!prior || !id || id !== identity(prior) || (distance(prior, r) ?? 0) > 0) contacts.set(key, null);
      else if (prior.lat == null && r.lat != null) contacts.set(key, r);
    };
    baseline.forEach(add);
    incoming.forEach((r, row) => {
      const id = identity(r), key = contact(r);
      if (id && conflicts.has(id)) {
        review.push({ row, reason: 'CONFLICTING_ID' });
        return;
      }
      const old = id && ids.get(id);
      if (old) {
        if (!includeLocation(old, r)) {
          review.push({ row, reason: 'POSSIBLE_MOVE' });
        } else if (id && stale.has(id)) {
          review.push({ row, reason: 'REFRESH_ID' });
        } else duplicates.push(row);
        return;
      }
      const candidate = key ? contacts.get(key) : undefined;
      if (candidate !== undefined) {
        const meters = candidate && distance(candidate, r);
        review.push({ row, reason: meters != null && meters <= 50 ? 'VERIFY_SAME_BRANCH' : 'AMBIGUOUS_CONTACT' });
      } else if (!id) review.push({ row, reason: 'MISSING_ID' });
      else { new_rows.push(row); add(r); }
    });
    const cost = duplicates.length * detail_cost_usd;
    const threshold = detail_cost_usd ? Number(ceil(divide(decimal(placeCredits / 100), decimal(detail_cost_usd)))) : Infinity;
    const totals = { incoming_count: incoming.length, duplicate_count: duplicates.length, new_count: new_rows.length,
      review_count: review.length, avoided_usd: roundNum(cost, 6), net_savings_after_api_usd: roundNum(cost - placeCredits / 100, 6),
      break_even_duplicates: threshold <= 2000 ? threshold : null };
    const expanded = { ...totals, duplicates, new_rows, review };
    if (incoming.length <= 500 && Buffer.byteLength(JSON.stringify(expanded)) <= 1350) return expanded;
    return { ...totals, packed: packRows(incoming.length, new_rows, review) };
  },
});

const budgetExample = { description: 'playing cards', broad_total: 2300, narrow_total: 73, budget_usd: 2, fee: { unit_usd: 0.5, rows_per_unit: 25 } };
const totalRows = z.number().int().min(0).max(1e8);
const tierCounts = z.object({ tierAUnits: totalRows, tierBUnits: totalRows, tierCUnits: totalRows }).strict();
const rowRate = z.number().min(0.000001).max(1000);
const tierQuote = z.object({
  as_of: day, tier_a_usd: rowRate, tier_b_usd: rowRate, standard_usd: rowRate,
  broad: tierCounts.optional(), narrow: tierCounts.optional(),
}).strict().describe('Tendata per-source quote. Units are by source dataset, not origin or destination. Omit unknown splits to use the highest rate.');

function tierTotal(counts: z.output<typeof tierCounts>) {
  return counts.tierAUnits + counts.tierBUnits + counts.tierCUnits;
}
const rowCost = (units: number, rate: number) => times(decimal(units), decimal(rate));
const quotedUsd = (cost: Ratio) => Number(cost.n) / Number(cost.d);

export const customs = defineProduct({
  index: 31, slug: 'customs-bol-budget-probe', shortLabel: '#31 BOL Budget',
  title: 'Bill of lading search scope and cost preview', domain: 'Trade data procurement',
  audience: 'Import researchers purchasing shipment data', matrixGroup: 'trade-sourcing', creditsPerCall: 4,
  description: 'Use local HTS candidates, result counts and flat or source-tier quotes to size a shipment search, including worst-case record costs. No purchase is made.',
  tags: ['hts', 'usitc', 'bill-of-lading'],
  inputSchema: z.object({
    description: text, broad_total: totalRows, narrow_total: totalRows,
    budget_usd: amount, fee: z.object({ unit_usd: rowRate, rows_per_unit: z.number().int().positive().max(1e5) }).strict().optional(),
    tendata: tierQuote.optional(),
  }).strict().refine(r => r.narrow_total <= r.broad_total, 'Narrow totals must be a subset')
    .refine(r => !(r.fee && r.tendata), 'Supply a flat fee or a source-tier quote, not both')
    .refine(r => {
      const { broad, narrow } = r.tendata ?? {};
      return (!broad || tierTotal(broad) === r.broad_total) && (!narrow || tierTotal(narrow) === r.narrow_total)
        && (!broad || !narrow || (narrow.tierAUnits <= broad.tierAUnits && narrow.tierBUnits <= broad.tierBUnits && narrow.tierCUnits <= broad.tierCUnits));
    }, 'Source units must match the counts and narrow must be a subset in each tier'),
  outputSchema: z.object({
    hts_release: z.string(), candidates: z.array(z.object({ code: z.string(), description: z.string() })),
    excluded_rows: z.number(), queries: z.array(z.object({ scope: z.string(), count: z.number(), units: z.number().nullable(),
      estimated_usd: z.number().nullable(), within_budget: z.boolean().nullable() })),
    purchase_made: z.literal(false),
    plan: z.object({
      action: z.string(), quote_as_of: day.nullable(), basis: z.array(z.string()),
      max_rows_under_budget: z.number().nullable(), max_first_page_rows: z.number().nullable(),
      avoided_usd: z.number().nullable(),
    }).describe('Basis order is broad, narrow. Limits use the most expensive source for admission. A zero-result search buys no leads.'),
  }),
  inputExample: budgetExample,
  scenarios: [{ id: 'B048', title: 'Price shipment details before checkout', summary: 'Estimate the last partial page as a full billing unit.', payload: budgetExample }],
  run(input, { htsStore }) {
    const { fee, tendata } = input;
    const candidates = htsStore.searchCandidates(input.description, 6).map(r => ({ code: r.htsno, description: r.full_description }));
    const ceiling = tendata ? Math.max(tendata.tier_a_usd, tendata.tier_b_usd, tendata.standard_usd) : fee?.unit_usd;
    // Compare exact quote totals before converting them to displayed dollars.
    const budget = decimal(input.budget_usd);
    const priced = [input.broad_total, input.narrow_total].map((count, i) => {
      const mix = i ? tendata?.narrow : tendata?.broad;
      const units = fee ? Math.ceil(count / fee.rows_per_unit) : tendata ? count : null;
      const basis = mix ? 'SOURCE_SPLIT' : tendata ? 'WORST_CASE' : fee ? 'FLAT' : 'MISSING_QUOTE';
      const cost = mix && tendata ? plus(plus(rowCost(mix.tierAUnits, tendata.tier_a_usd),
        rowCost(mix.tierBUnits, tendata.tier_b_usd)), rowCost(mix.tierCUnits, tendata.standard_usd)) :
        units !== null && ceiling ? rowCost(units, ceiling) : null;
      return { cost, basis, query: { scope: i ? 'narrow' : 'broad', count, units,
        estimated_usd: cost ? quotedUsd(cost) : null, within_budget: cost ? compare(cost, budget) <= 0 : null } };
    });
    const queries = priced.map(p => p.query), basis = priced.map(p => p.basis);
    const broad = queries[0]!, narrow = queries[1]!;
    const capacity = ceiling ? divide(budget, decimal(ceiling)) : null;
    const limit = capacity ? Math.min(1e8, Number(capacity.n / capacity.d) * (fee?.rows_per_unit ?? 1)) : null;
    const delta = !basis.includes('WORST_CASE') && priced[0]!.cost && priced[1]!.cost ?
      diff(priced[0]!.cost, priced[1]!.cost) : null;
    const action = !broad.count ? 'REVISE_SEARCH' : !ceiling ? 'REQUEST_QUOTE' :
      limit === 0 ? 'INSUFFICIENT_ADMISSION_BUDGET' : !narrow.count ? broad.within_budget ? 'REOPEN_BROAD' : 'REVISE_FILTERS' :
      !narrow.within_budget ? basis[1] === 'WORST_CASE' ? 'VERIFY_SOURCE_SPLIT' : 'NARROW_FURTHER' :
      delta?.n === 0n ? 'BROAD_AT_SAME_COST' : 'USE_NARROW';
    const selectedRows = action === 'BROAD_AT_SAME_COST' || action === 'REOPEN_BROAD' ? broad.count : narrow.count;
    const plan = { action, basis, quote_as_of: tendata?.as_of ?? null, max_rows_under_budget: limit,
      max_first_page_rows: tendata && limit !== null ? Math.min(limit, selectedRows, 100) : null,
      avoided_usd: delta && (action === 'USE_NARROW' || action === 'BROAD_AT_SAME_COST') ? quotedUsd(delta) : null };
    return { hts_release: htsStore.meta.releaseName, candidates, excluded_rows: input.broad_total - input.narrow_total, queries, plan, purchase_made: false };
  },
});
