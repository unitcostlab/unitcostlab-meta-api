import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError, type RecipeCallScope } from '../core/monid-recipes.js';
import type { AppRuntime } from '../core/runtime.js';
import { safePublicFetch } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { amountCents } from '../tools/cn-us-landed-cost/money.js';
import { decimalInput } from '../tools/cn-us-landed-cost/schema.js';
import { productHint } from '../tools/cn-us-landed-cost/sourcing.js';
import { extractMeasureFromTitle, UNIT_FACTORS } from '../tools/internal/measures.js';
import {
  asArray, asRecord, defineRecipe, parseUsdNumber, pickString, RecipeMetaSchema,
  RecipeSourceReceiptSchema, round2, truncateStr,
} from './types.js';

const CAP = 0.010;
const MAX_BYTES = 4096;
const US = { amazon_domain: 'amazon.com', shipping_location: 'US', delivery_zip: '10001' };
const OFFER = /^https:\/\/(?:detail|m)\.1688\.com\/offer\/(\d{6,20})\.html$/;
const FX = 'https://api.frankfurter.dev/v2/rate/USD/CNY?providers=ECB';
const GTIN = /^(?:\d{8}|\d{12,14})$/;

function validId(id: string) {
  if (!/^\d+$/.test(id)) return /[a-z]/i.test(id) && /\d/.test(id);
  return GTIN.test(id) && !/^0+$/.test(id) &&
    [...id].reverse().reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

const inputSchema = z.strictObject({
  upc_or_model: z.string().trim().min(4).max(64).regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*[A-Za-z0-9]$/)
    .refine(validId, 'Use a valid GTIN or an exact model containing letters and digits.')
    .describe('One UPC/GTIN including check digit or exact alphanumeric model, e.g. fx-991CW. US retail only.'),
  hts_code: z.string().trim().regex(/^\d{4}(?:\.?\d{2}){3}$/).optional()
    .describe('Optional 10-digit US HTS for a China-origin scenario. Otherwise only unique local product hints qualify.'),
  quantity: z.number().int().min(1).max(100_000).default(500)
    .describe('Number of individual items to import for 1688 tiers and US customs fees. Defaults to 500.'),
  freight_usd: decimalInput(0, 5_000_000, 2).optional()
    .describe('Total ocean LCL freight in USD for the order. Required for a conditional FOB ceiling.'),
  target_margin_pct: decimalInput(0, 65, 2).default(25)
    .describe('Target contribution as a percentage of the lowest matched unit ask. Defaults to 25%.'),
  selling_fee_pct: decimalInput(0, 34, 2).default(15)
    .describe('Selling and payment fees as a percentage of revenue. Defaults to 15%.'),
  fulfillment_per_unit_usd: decimalInput(0, 100_000, 2).default(0)
    .describe('USD fulfillment and other non-import costs per unit. Defaults to zero, so omitted costs reduce headroom.'),
  alibaba_1688_url: z.string().trim().max(80).regex(OFFER).optional()
    .describe('Optional canonical https://detail.1688.com/offer/123456789.html product URL without query or fragment.'),
});

const offerSchema = z.object({
  channel: z.enum(['amazon', 'walmart', 'google_shopping']),
  merchant: z.string(), listing_id: z.string().nullable(), title: z.string(),
  pack: z.number().int().positive(), price_usd: z.number().positive(), unit_usd: z.number().positive(),
  shipping_usd: z.number().nonnegative().optional(),
  unit_with_shipping_usd: z.number().positive(),
});
const supplierSchema = z.object({
  offer_id: z.string(), min_quantity: z.number().int().positive(),
  unit_price: z.number().positive(), currency: z.enum(['USD', 'CNY']),
  unit_usd: z.number().positive().nullable(), cny_per_usd: z.number().positive().nullable(),
  fx_date: z.string().nullable(),
});
const tariffSchema = z.object({
  hts_code: z.string(), basis: z.enum(['caller', 'title_hint']), schedule: z.string(),
  as_of: z.string(), duty_pct: z.number().nonnegative().nullable(),
  max_unit_fob_usd: z.number().positive().nullable(),
});
const outputSchema = z.object({
  verdict: z.enum(['SPREAD_OBSERVED', 'NO_SPREAD']), summary: z.string(), upc_or_model: z.string(),
  offers: z.array(offerSchema).min(2).max(3),
  retail_band: z.object({
    low_unit_usd: z.number(), high_unit_usd: z.number(), spread_usd: z.number(), spread_pct_of_low: z.number(),
  }),
  economics: z.object({
    quantity: z.number(), selling_fee_pct: z.number(), target_margin_pct: z.number(),
    fulfillment_per_unit_usd: z.number(), freight_usd: z.number().nullable(),
    max_landed_unit_usd: z.number().nonnegative(), cn_to_us: tariffSchema.nullable(),
    supplier: supplierSchema.nullable(), headroom_vs_fob_ceiling_usd: z.number().nullable(),
    net_spread_after_shipping_usd: z.number().optional(),
    net_spread_after_selling_fee_usd: z.number(),
  }),
  data_freshness: z.object({ oldest_retail_fetch: z.string(), cached_sources: z.number() }),
  limitations: z.array(z.string()).max(12), sources: z.array(RecipeSourceReceiptSchema).max(7),
  meta: RecipeMetaSchema,
});

type Input = z.output<typeof inputSchema>;
type Row = Record<string, unknown>;
type Offer = z.output<typeof offerSchema>;
type Supplier = z.output<typeof supplierSchema>;
const upper = (s: string) => s.normalize('NFKC').toUpperCase();
const productCode = (s: string) => upper(s).replace(/[^A-Z0-9]/g, '');
const text = (obj: Row, keys: string[]) => pickString(obj, keys)?.slice(0, 512) ?? '';
const stringId = (v: unknown) => typeof v === 'string' ? v.trim() : Number.isSafeInteger(v) ? String(v) : '';

function root(raw: unknown): Row {
  const outer = asRecord(raw);
  return asRecord(outer?.data) ?? outer ?? {};
}

function matches(row: Row, title: string, id: string) {
  if (!title || /\b(?:used|renewed|refurbished|pre[- ]?owned|like new|open[- ]box|bundle|replacement|compatible|fits|for|accessor(?:y|ies)|protective (?:cover|case)|screen protector|out[-_ ]?of[-_ ]?stock|unavailable|sold[-_ ]?out|temporarily out of stock|currently unavailable)\b|OutOfStock|SoldOut|适用|二手|翻新|替换|套装/i
    .test([
      title,
      text(row, ['condition']),
      text(row, ['availability', 'availability_status', 'stock_status', 'delivery_status']),
    ].join(' ')) ||
    row.available === false || row.in_stock === false || row.is_out_of_stock === true ||
    row.availability === false || row.stock === 0 || row.stock === '0') return false;
  if (GTIN.test(id)) {
    const codes = [row.upc, row.gtin, row.ean].filter(v => v != null);
    if (codes.length) return codes.every(code => {
      const value = stringId(code);
      return GTIN.test(value) && value.padStart(14, '0') === id.padStart(14, '0');
    });
    return title.split(/\D+/).includes(id);
  }
  const model = text(row, ['model', 'model_number', 'mpn']);
  const code = productCode(id);
  if (model && productCode(model) !== code) return false;
  const words = upper(title).split(/[^A-Z0-9]+/).filter(Boolean);
  // Match complete tokens only, allowing e.g. fx-991CW and FX991CW.
  for (let i = 0; i < words.length; i++) {
    let candidate = '';
    for (let j = i; j < words.length && candidate.length < code.length; j++) {
      candidate += words[j];
      if (candidate === code) return true;
    }
  }
  return Boolean(model);
}

function spec(row: Row, title: string) {
  const label = text(row, ['size']);
  const color = upper(text(row, ['color', 'colour'])).replace('GREY', 'GRAY');
  const raw = [title, label && !upper(title).includes(upper(label)) ? label : '', color].join(' ');
  const { packCount, unitName, unitQuantity } = extractMeasureFromTitle(raw);
  const pack = unitName === 'count' ? packCount * (unitQuantity ?? 1) : packCount;
  const explicit = row.pack_count ?? row.pack_size ?? row.number_of_items;
  if (explicit != null && !/^[1-9]\d{0,3}$/.test(stringId(explicit))) return null;
  const hasPack = /\b(?:pack|pk|count|ct|pcs?|pieces?|multipack|lot|set)\b|\d\s*[x×]\s*\d/i.test(raw);
  if (!unitName && (hasPack || /\d\s*(?:kg|g|ml|oz|lb|inch|cm|liters?)\b/i.test(raw))) return null;
  if (pack > 9999 || (explicit != null && (hasPack || pack !== 1) && pack !== Number(explicit))) return null;
  const measure = unitName && unitName !== 'count' ? UNIT_FACTORS[unitName] : null;
  const size = measure ? measure.dimension + ':' + Number((measure.toBase * unitQuantity!).toPrecision(8)) : '';
  const variants = upper(raw).match(/\b(?:BLACK|WHITE|BLUE|RED|GREEN|YELLOW|PINK|GREY|GRAY|SILVER|GOLD|PURPLE|PRO|PLUS|MAX|MINI|XL|LITE|ULTRA|\d+(?:\.\d+)?\s*(?:GB|TB|MB|MAH|W|V|MM))\b/g) ?? [];
  return { pack: Number(explicit ?? pack), size, color, sizeLabel: measure ? '' : upper(label),
    variants: [...new Set(variants.map(v => v.replace(/\s/g, '').replace('GREY', 'GRAY')))].sort().join(' '),
    brand: productCode(text(row, ['brand'])), gtin: stringId(row.upc ?? row.gtin ?? row.ean).padStart(14, '0') };
}

type Spec = NonNullable<ReturnType<typeof spec>>;
function comparable(a: Spec, b: Spec) {
  return a.pack === b.pack && a.size === b.size && a.variants === b.variants &&
    (!a.color || !b.color || a.color === b.color) &&
    (!a.sizeLabel || !b.sizeLabel || a.sizeLabel === b.sizeLabel) &&
    (!a.brand || !b.brand || a.brand === b.brand) &&
    (a.gtin === '00000000000000' || b.gtin === '00000000000000' || a.gtin === b.gtin);
}

function usdCurrency(rec: Row | null) {
  return !rec || [rec.currency, rec.currency_code, rec.currencyCode].every(v =>
    v == null || (typeof v === 'string' && /^(?:USD|US\s*\$|\$)$/i.test(v.trim())));
}

function rows(raw: unknown, key: string, query: string, id: string) {
  const page = root(raw);
  const params = asRecord(page.search_parameters);
  if (!usdCurrency(asRecord(raw)) || !usdCurrency(page) ||
    (params?.[query] != null && upper(String(params[query])) !== upper(id)) ||
    (params?.gl != null && String(params.gl).toLowerCase() !== 'us') ||
    (params?.amazon_domain != null && params.amazon_domain !== US.amazon_domain)) return [];
  return asArray(page[key]).slice(0, 32).map(asRecord).filter((v): v is Row => !!v);
}

function usdPrice(row: Row, parent: Row) {
  const raw = row.price ?? row.current_price;
  const amount = asRecord(raw);
  if (![parent, row, amount].every(usdCurrency)) return null;
  const values = amount ? [amount.amount, amount.value, amount.raw, amount.extracted_price].filter(v => v != null) : [raw];
  if (!values.length || values.some(v => typeof v !== 'string' && typeof v !== 'number')) return null;
  const price = parseUsdNumber(values[0]);
  if (price == null || price < 0.01 || price > 1_000_000 || amountCents(price) / 100 !== price) return null;
  return values.every(v => parseUsdNumber(v) === price) ? price : null;
}

function extractShippingUsd(row: Row, parent: Row): number | null {
  const raw = row.shipping_price ?? row.shipping_cost ?? row.delivery_price ?? row.shipping;
  if (raw == null) return 0;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || /^(?:free(?:\s+(?:shipping|delivery))?|\$?\s*0(?:\.00?)?)$/i.test(trimmed)) return 0;
    const m = /(?:^|\s|\+)(?:(USD|US\s*\$|\$)\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:shipping|delivery|USD)?$/i.exec(trimmed);
    if (!m) return null;
    if (/(?:EUR|GBP|CAD|JPY|AUD|€|£|¥)/i.test(trimmed)) return null;
    const amount = Number(m[2]!.replaceAll(',', ''));
    return Number.isFinite(amount) && amount >= 0 && amount <= 10_000 ? amountCents(amount) / 100 : null;
  }
  const amount = asRecord(raw);
  if (amount && ![parent, row, amount].every(usdCurrency)) return null;
  const parsed = parseUsdNumber(raw);
  if (parsed == null || parsed < 0 || parsed > 10_000) return null;
  return amountCents(parsed) / 100;
}

function offer(row: Row, page: Row, channel: Offer['channel'], input: Input, anchor: Spec): Offer | null {
  const title = text(row, ['title', 'name']);
  if (!matches(row, title, input.upc_or_model)) return null;
  const variant = spec(row, title);
  const price = usdPrice(row, page);
  const shipping = extractShippingUsd(row, page);
  if (!variant || !comparable(anchor, variant) || price === null || shipping === null || price < variant.pack / 100) return null;
  const merchant = channel === 'amazon' ? 'Amazon' : channel === 'walmart' ? 'Walmart' : text(row, ['source', 'merchant', 'seller']);
  // Shopping is an index. A syndicated Amazon/Walmart result is not a third retailer.
  if (channel === 'google_shopping' && (!merchant || /amazon|amzn|wal[ -]?mart|google shopping/i.test(merchant))) return null;
  const listingId = stringId(row.asin ?? row.product_id ?? row.gpcid);
  return {
    channel, merchant: truncateStr(merchant, 40), listing_id: listingId ? truncateStr(listingId, 36) : null,
    title: truncateStr(title, 90), pack: variant.pack, price_usd: price, unit_usd: Number((price / variant.pack).toFixed(6)),
    unit_with_shipping_usd: Number(((price + shipping) / variant.pack).toFixed(6)),
    ...(shipping > 0 ? { shipping_usd: shipping } : {}),
  };
}

function sellerConfirmsAsk(raw: unknown, primary: Offer) {
  const page = root(raw);
  const checks = [asRecord(raw), page, asRecord(page.search_parameters)];
  if (!checks.every(r => !r || (usdCurrency(r) && [r.asin, r.product].every(id => id == null || id === primary.listing_id) &&
    [r.amazon_domain, r.region].every(region => region == null || region === US.amazon_domain)))) return false;
  return [page.buyBox, page.buy_box, ...asArray(page.offers ?? page.items).slice(0, 32)].some(rawSeller => {
    const row = asRecord(rawSeller);
    return row && (row.asin === undefined || row.asin === primary.listing_id) &&
      !!text(row, ['sellerName', 'seller_name', 'seller', 'merchant']) && usdPrice(row, page) === primary.price_usd &&
      row.available !== false && row.in_stock !== false;
  });
}

async function amazon(scope: RecipeCallScope, input: Input) {
  const id = input.upc_or_model;
  const search = await scope.callMonid('amazon_search', { k: id, ...US, page: 1 }, { required: true });
  const candidates = rows(search?.value, 'organic_results', 'k', id);
  const hit = candidates.find(r => /^[A-Z0-9]{10}$/.test(stringId(r.asin)) && matches(r, text(r, ['title']), id));
  if (!hit) throw new RecipeUpstreamError('No exact live Amazon search match for this UPC or model.');
  const detail = await scope.callMonid('amazon_product', { asin: String(hit.asin), ...US }, { required: true });
  const page = root(detail?.value);
  const params = asRecord(page.search_parameters);
  const item = asRecord(page.product_results) ?? asRecord(page.product);
  const title = item && text(item, ['title']);
  const variant = item && title ? spec(item, title) : null;
  if (!item || !title || !variant || item.asin !== hit.asin || !usdCurrency(asRecord(detail?.value)) ||
      (params?.asin != null && params.asin !== hit.asin) ||
      (page.asin != null && page.asin !== hit.asin) ||
      (params?.amazon_domain != null && params.amazon_domain !== US.amazon_domain) ||
      (params?.shipping_location != null && params.shipping_location !== 'US')) {
    throw new RecipeUpstreamError('Live Amazon ASIN, US storefront or specification could not be verified.');
  }
  const primary = offer(item, page, 'amazon', input, variant);
  if (!primary) throw new RecipeUpstreamError('Amazon detail lacks a live matching product with a valid USD ask.');
  return { primary, variant, title };
}

function quantityOf(value: unknown) {
  const raw = stringId(value);
  return /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null;
}

function supplierQuote(raw: unknown, input: Input, anchor: Spec): Supplier | null {
  const row = root(raw);
  const id = OFFER.exec(input.alibaba_1688_url!)![1]!;
  const ids = [row.id, row.offer_id, row.offerId].filter(v => v != null).map(stringId);
  if (row.url != null) ids.push(OFFER.exec(stringId(row.url).split(/[?#]/)[0]!)?.[1] ?? '');
  const title = text(row, ['title']);
  const variant = spec(row, title);
  if (!ids.length || ids.some(v => v !== id) || !matches(row, title, input.upc_or_model) ||
      !variant || !comparable(anchor, variant) || variant.pack !== 1 ||
      (row.unit != null && !/^(?:pc|pcs|pieces?|units?|each|个|件|只|台|支)$/i.test(stringId(row.unit))) ||
      (row.stock != null && (quantityOf(row.stock) ?? 0) < input.quantity)) return null;

  const minimum = quantityOf(row.min_order_quantity ?? row.moq);
  if (minimum == null || minimum > input.quantity) return null;
  const tiers = asArray(row.price_tiers);
  if (tiers.length > 32 || (row.price_tiers != null && !Array.isArray(row.price_tiers))) return null;
  let selected: Row | null = null;
  let start = 0;
  for (const tier of tiers) {
    const t = asRecord(tier);
    if (!t) return null;
    const from = quantityOf(t.min_quantity ?? t.min_qty ?? t.start_quantity ?? t.quantity);
    const end = t.max_quantity ?? t.max_qty;
    const to = end == null ? Infinity : quantityOf(end);
    if (!from || !to || to < from) return null;
    if (from <= input.quantity && input.quantity <= to && from >= start) {
      if (start === from) return null;
      selected = t;
      start = from;
    }
  }
  if (tiers.length && !selected) return null;
  const money = selected?.price ?? selected?.unit_price ?? (selected ? null : row.price ?? row.price_min);
  const codes = [row.currency, row.currency_code, selected?.currency, selected?.currency_code, asRecord(money)?.currency]
    .filter(v => v != null).map(v => stringId(v).toUpperCase().replace(/^RMB$/, 'CNY'));
  const currency = codes[0];
  if ((currency !== 'CNY' && currency !== 'USD') || !codes.every(c => c === currency)) return null;
  const price = asRecord(money)?.amount ?? money;
  const parsed = currency === 'USD' ? parseUsdNumber(price) :
    /^(?:CNY\s*|RMB\s*|[¥￥])?\d+(?:\.\d{1,4})?$/i.test(String(price)) ?
      Number(String(price).replace(/^(?:CNY\s*|RMB\s*|[¥￥])/i, '')) : null;
  if (!parsed || parsed < 0.01 || parsed > 1_000_000 ||
      (!selected && row.price_max != null && Number(row.price_max) !== parsed)) return null;
  return { offer_id: id, min_quantity: Math.max(start, minimum), currency, unit_price: parsed,
    unit_usd: currency === 'USD' ? parsed : null, cny_per_usd: null, fx_date: null };
}

async function convertCny(runtime: AppRuntime, quote: Supplier, scope: RecipeCallScope, gaps: string[]) {
  const source = { source: 'frankfurter:ECB/USD-CNY', kind: 'public_web', cost_usd: 0 } as const;
  try {
    const page = await (runtime.recipePublicFetcher ?? safePublicFetch)(FX, {
      maxBytes: 2048, timeoutMs: 3000, maxRedirects: 0, headers: { Accept: 'application/json' },
    });
    if (!page.ok || page.status !== 200 || page.truncated || page.finalUrl !== FX ||
      !page.contentType.startsWith('application/json') || Buffer.byteLength(page.bodyText) > 2048) throw Error('FX unavailable');
    const rate = asRecord(JSON.parse(page.bodyText));
    if (rate?.base !== 'USD' || rate.quote !== 'CNY' || typeof rate.rate !== 'number' ||
      !Number.isFinite(rate.rate) || rate.rate <= 0 || typeof rate.date !== 'string' || !isValidIsoDate(rate.date) ||
      Date.parse(rate.date) > Date.now() || Date.now() - Date.parse(rate.date) >= 7 * 86400_000 ||
      !Number.isFinite(quote.unit_price / rate.rate)) throw Error('Unverified FX pair or date');
    quote.unit_usd = Number((quote.unit_price / rate.rate).toFixed(6));
    quote.cny_per_usd = rate.rate;
    quote.fx_date = rate.date;
    scope.recordSource({ ...source, status: 'OK', fetched_at: new Date().toISOString() });
  } catch {
    scope.recordSource({ ...source, status: 'UNAVAILABLE' });
    gaps.push('Recent ECB USD/CNY unavailable. 1688 price kept in CNY only.');
  }
}

async function tariff(runtime: AppRuntime, input: Input, title: string, sale: number,
  scope: RecipeCallScope, gaps: string[]): Promise<z.output<typeof tariffSchema> | null> {
  const codes = input.hts_code ? [input.hts_code] : productHint(title, 'general')?.codes;
  const source = { source: 'usitc:' + runtime.htsStore.meta.releaseName, kind: 'local_rules', cost_usd: 0 } as const;
  if (!codes || codes.length !== 1 || !/^\d{4}(?:\.?\d{2}){3}$/.test(codes[0]!)) {
    scope.recordSource({ ...source, status: 'SKIPPED' });
    gaps.push('No unique local classification. Supply a 10-digit HTS for CN duties and FOB.');
    return null;
  }
  try {
    // An exact code forces deterministic mode. The retail price is only the
    // solver's probe, never presented as a factory quote or used as a duty base for specific rates.
    const { output } = await runtime.landedCostService.calculate({
      hts_code: codes[0]!, origin_country: 'CN', destination_country: 'US', unit_fob_usd: sale,
      quantity: input.quantity, shipping_mode: 'ocean_lcl', freight_usd: input.freight_usd,
      target_audience: 'general', material_flags: [], include_cpsc_recalls: false,
      include_trade_remedy_radar: false, compare_shipping: false,
      pricing: { sale_price_usd: sale, target_margin_pct: input.target_margin_pct,
        selling_fee_pct: input.selling_fee_pct, fulfillment_per_unit_usd: input.fulfillment_per_unit_usd },
    });
    if (output.meta.execution_mode !== 'deterministic_hts' ||
      output.classification.hts_code.replaceAll('.', '') !== codes[0]!.replaceAll('.', '')) throw Error('Unverified HTS');
    scope.recordSource({ ...source, status: 'OK' });
    if (!input.hts_code) gaps.push('Title-based HTS hint only. Confirm classification with a broker.');
    if (output.meta.warnings.length) gaps.push('Tariff review: ' + output.meta.warnings.slice(0, 4).join(', '));
    if (output.duty_stack.specific_duty_note) gaps.push('Specific duty included in FOB solver. No transferable duty percentage.');
    if (input.freight_usd == null) gaps.push('Freight missing. FOB ceiling withheld.');
    return { hts_code: output.classification.hts_code, basis: input.hts_code ? 'caller' : 'title_hint',
      schedule: output.meta.tariff_schedule_version, as_of: output.meta.effective_as_of,
      duty_pct: output.duty_stack.specific_duty_note ? null : output.duty_stack.effective_total_duty_pct,
      max_unit_fob_usd: input.freight_usd == null ? null : output.pricing?.max_unit_fob_usd ?? null };
  } catch {
    scope.recordSource({ ...source, status: 'UNAVAILABLE' });
    gaps.push('HTS or duty basis unresolved in local schedule. No default duty rate or FOB ceiling.');
    return null;
  }
}

export const r09 = defineRecipe({
  id: 'R09', slug: 'retail-channel-arbitrage', mcpName: 'retail_channel_arbitrage',
  shortLabel: 'R09 US Retail Arbitrage', title: 'US Retail Channel Arbitrage & Sourcing Benchmark',
  domain: 'US retail price comparison', audience: 'Retail buyers, marketplace resellers and sourcing teams',
  matrixGroup: 'ecommerce-intel', creditsPerCall: 20, upstreamCostCapUsd: CAP,
  latencyTarget: 'Two Amazon requests plus parallel US retail searches, optional 1688 quote',
  maxPayloadBytes: MAX_BYTES, tags: ['retail', 'amazon', 'google-shopping', 'walmart', 'upc', '1688', 'monid-recipe'],
  requiredIngredients: ['amazon_search', 'amazon_product'],
  optionalIngredients: ['walmart_search', 'google_shopping', 'alibaba1688_detail', 'amazon_offers'],
  freeSources: ['Local USITC HTSUS 2026 and Chapter 99', 'ECB USD/CNY via Frankfurter when needed'],
  description: 'Match Amazon US to Walmart or a distinct Google Shopping retailer by UPC or model and pack. Check delivery and fees against a second seller feed or a matched 1688 tier.',
  inputExample: { upc_or_model: 'fx-991CW' }, inputSchema, outputSchema,
  discoverability: {
    slug: 'retail-channel-arbitrage', mcpName: 'retail_channel_arbitrage',
    useWhen: 'Use when comparing US store retail arbitrage and resell headroom across Amazon, Walmart and Google Shopping.',
    minimumInput: 'Supply one UPC or exact model number.',
    valueAndOutput: 'Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688.',
    scopeBoundary: 'No guaranteed profit. Requires Amazon plus one independent retailer.',
    studioRouting: 'For ASIN-specific FBA fees use analyze_amazon_asin_profit_compliance.',
    llmsRoutingTask: 'US retail arbitrage by UPC or model across Amazon, Walmart and Google Shopping with 1688 sourcing',
    registryTitle: 'US Retail Arbitrage & Sourcing by UPC or Model | UnitCostLab',
    registryDescription: 'Compare Amazon, Walmart and Google Shopping unit prices and a 1688 sourcing ceiling ($0.20/call).',
  },
  async execute(runtime, input) {
    const started = performance.now();
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: CAP });
    const id = input.upc_or_model;
    const [{ primary, variant, title }, walmart, shopping, supplier] = await Promise.all([
      amazon(scope, input),
      scope.callMonid('walmart_search', { query: id, page: 1 }),
      scope.callMonid('google_shopping', { q: id, gl: 'us', num: 10 }),
      input.alibaba_1688_url ? scope.callMonid('alibaba1688_detail', { url: input.alibaba_1688_url }) : null,
    ]);
    const offers = [primary];
    const gaps = [
      'Sampled asking prices only. Confirm variant, availability, checkout discounts, taxes and delivery.',
      'Budget uses the item ask on the lowest delivered purchase offer. Missing shipping is modeled as zero. Confirm checkout costs.',
    ];
    for (const [res, channel, key, query] of [
      [walmart, 'walmart', 'products', 'query'], [shopping, 'google_shopping', 'shopping_results', 'q'],
    ] as const) {
      const page = root(res?.value);
      const best = rows(res?.value, key, query, id).map(row => offer(row, page, channel, input, variant))
        .filter((v): v is Offer => !!v).sort((a, b) => a.unit_with_shipping_usd - b.unit_with_shipping_usd || a.price_usd - b.price_usd)[0];
      if (best) offers.push(best);
      else gaps.push(channel + (res ? ': no independent same-spec USD offer.' : ': feed unavailable.'));
    }
    if (offers.length < 2) throw new RecipeUpstreamError('Live retail comparison requires two independent matching US channels.');
    offers.sort((a, b) => a.price_usd - b.price_usd);
    // A high shipping charge belongs to the acquisition cost. It is never resale revenue.
    const high = offers.at(-1)!;
    const low = offers.slice(0, -1).sort((a, b) => a.unit_with_shipping_usd - b.unit_with_shipping_usd)[0]!;
    const saleCents = Math.floor(amountCents(low.price_usd) / variant.pack);
    const retained = 10000 - Math.round((input.selling_fee_pct + input.target_margin_pct) * 100);
    const budget = Math.max(0, Math.floor(saleCents * retained / 10000) - amountCents(input.fulfillment_per_unit_usd)) / 100;
    const quote = supplier ? supplierQuote(supplier.value, input, variant) : null;
    const invalidSources = new Set<string>();
    if (!quote) {
      if (supplier) invalidSources.add('everyinfra:/alibaba1688/product_detail');
      const sellers = await scope.callMonid('amazon_offers', {
        product: primary.listing_id!, region: US.amazon_domain, page: 1,
      });
      if (!sellers || !sellerConfirmsAsk(sellers.value, primary)) {
        invalidSources.add('anyapi:/amazon.offers');
        gaps.push('No independent Amazon seller confirmed the ASIN ask.');
      } else gaps.push('An independent Amazon seller feed confirmed the ASIN ask.');
    }
    if (input.alibaba_1688_url) gaps.push(quote
      ? '1688 is a single-item listing, not a confirmed FOB quote. Verify export costs and terms.'
      : '1688 unavailable or offer, pack, MOQ, tier, stock or currency unverified.');
    const [cn] = await Promise.all([
      tariff(runtime, input, title, saleCents / 100, scope, gaps),
      quote?.currency === 'CNY' ? convertCny(runtime, quote, scope, gaps) : null,
    ]);
    const ceiling = cn?.max_unit_fob_usd;
    const lowShipping = low.shipping_usd ?? 0;
    const grossSpreadUnit = (high.price_usd - low.price_usd) / variant.pack;
    const netSpreadAfterShipping = Number((grossSpreadUnit - lowShipping / variant.pack - input.fulfillment_per_unit_usd).toFixed(6));
    if (lowShipping > 0) {
      gaps.push(`Explicit shipping ($${lowShipping.toFixed(2)}) on ${low.merchant} subtracted from spread vs ${high.merchant}.`);
    }
    const spreadObserved = high.price_usd > low.price_usd && netSpreadAfterShipping > 0;
    const sources = scope.receipts.map(({ note: _note, ...receipt }) =>
      invalidSources.has(receipt.source) ? { ...receipt, status: 'UNAVAILABLE' as const } : receipt);
    const timestamps = sources.filter(s => s.kind === 'monid' && !s.source.includes('1688') && s.fetched_at)
      .map(s => s.fetched_at!).sort();
    const output = outputSchema.parse({
      verdict: spreadObserved ? 'SPREAD_OBSERVED' : 'NO_SPREAD',
      summary: offers.length + ' matched channels. Buy-side comparison at ' + low.merchant + ' versus the highest resale ask at ' + high.merchant + '.',
      upc_or_model: id, offers,
      retail_band: { low_unit_usd: low.unit_usd, high_unit_usd: high.unit_usd,
        spread_usd: Number(((high.price_usd - low.price_usd) / variant.pack).toFixed(6)),
        spread_pct_of_low: round2((high.price_usd - low.price_usd) * 100 / low.price_usd) },
      economics: { quantity: input.quantity, selling_fee_pct: input.selling_fee_pct, target_margin_pct: input.target_margin_pct,
        fulfillment_per_unit_usd: input.fulfillment_per_unit_usd, freight_usd: input.freight_usd ?? null,
        max_landed_unit_usd: budget, cn_to_us: cn, supplier: quote,
        headroom_vs_fob_ceiling_usd: ceiling != null && quote?.unit_usd != null ? round2(ceiling - quote.unit_usd) : null,
        net_spread_after_shipping_usd: netSpreadAfterShipping,
        net_spread_after_selling_fee_usd: Number((netSpreadAfterShipping - high.unit_usd * input.selling_fee_pct / 100).toFixed(6)) },
      data_freshness: { oldest_retail_fetch: timestamps[0], cached_sources: scope.cacheHits }, limitations: gaps, sources,
      meta: { recipe_id: 'R09', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.ceil(performance.now() - started), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP, cache_hits: scope.cacheHits, sources_total: sources.length,
        sources_succeeded: sources.filter(s => s.status === 'OK' || s.status === 'CACHED').length },
    });
    let responseBytes = Buffer.byteLength(JSON.stringify(output));
    if (responseBytes > MAX_BYTES) {
      output.meta.compacted = true;
      for (const row of output.offers) row.title = truncateStr(row.title, 28);
      responseBytes = Buffer.byteLength(JSON.stringify(output));
    }
    if (responseBytes > MAX_BYTES) throw new RecipeUpstreamError('Verified retail evidence exceeds response limit.');
    return { output, responseBytes, upstreamCostUsd: scope.upstreamCostUsd };
  },
});
