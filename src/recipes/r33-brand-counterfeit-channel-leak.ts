import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  parseUsdNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.10;
const MAX_PAYLOAD_BYTES = 4096;
const CNY_TO_USD = 1 / 7.25;

const inputSchema = z.strictObject({
  brand_name: z.string().trim().min(2).max(80)
    .describe('Official brand name to audit for MAP policy enforcement and unauthorized sellers (e.g. "Stanley").'),
  product_query: z.string().trim().min(2).max(120)
    .describe('Specific SKU name or model string to scan for MAP violations (e.g. "Stanley Quencher 40oz").'),
  map_price_usd: z.number().min(1).max(10000)
    .describe('Authorized Minimum Advertised Price (MAP) in USD used to compute channel undercut severity.'),
  asin: z.string().trim().regex(/^[A-Z0-9]{10}$/).optional()
    .describe('Optional 10-character Amazon US ASIN to pull live BuyBox and third-party seller offer counts.'),
  cn_wholesale_query: z.string().trim().min(1).max(100).optional()
    .describe('Optional Chinese 1688 search keyword to check for unauthorized factory overruns or knockoffs.'),
});

const ChannelRowSchema = z.object({
  channel: z.enum(['amazon', 'walmart', 'ebay', 'google_shopping', 'alibaba_1688']),
  listings_checked: z.number().int(),
  lowest_price_usd: z.number().nullable(),
  median_price_usd: z.number().nullable(),
  sku_matches: z.number().int(),
  unauthorized_undercuts: z.number().int(),
  map_violations: z.number().int(),
  max_undercut_pct: z.number().nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'SEVERE_MAP_AND_GRAY_MARKET_LEAK',
    'UNAUTHORIZED_UNDERCUT_DETECTED',
    'PRICE_ANOMALY',
    'MINOR_CHANNEL_DRIFT',
    'MAP_COMPLIANT_CLEAN',
    'LIMITED_EVIDENCE',
  ]),
  brand_name: z.string(),
  map_price_usd: z.number(),
  summary: z.string(),
  brand_registry: z.object({
    channel3_brand_id: z.string().nullable(),
    channel3_canonical_name: z.string().nullable(),
    amazon_third_party_sellers: z.number().int().nullable(),
  }),
  leak_metrics: z.object({
    channels_with_data: z.number().int(),
    total_map_violations: z.number().int(),
    worst_undercut_channel: z.string().nullable(),
    worst_undercut_price_usd: z.number().nullable(),
    worst_undercut_pct: z.number().nullable(),
    wholesale_1688_matches: z.number().int(),
  }),
  channel_matrix: z.array(ChannelRowSchema).max(5),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

type Offer = { price: number; matched: boolean; unauthorized: boolean; seller: string | null };

function extractOffers(payload: unknown, input: z.infer<typeof inputSchema>, channel: 'offers' | 'search' | 'wholesale' = 'search'): Offer[] {
  const rec = asRecord(payload);
  const rows = asArray(rec?.offers ?? rec?.products ?? rec?.results ?? rec?.shopping_results ?? rec?.organic_results ?? rec?.items ?? rec?.data ?? payload);
  const words = (s: string): string[] => s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = words(input.product_query + ' ' + input.brand_name);
  const accessory = /\b(?:lid|straw|case|cover|sleeve|replacement|accessory|compatible with|parts?)\b/i;
  return rows.flatMap((row) => {
    const obj = asRecord(row);
    if (!obj) return [];
    const cny = channel === 'wholesale';
    const raw = cny ? parseAnyNumber(obj.price_cny ?? obj.price_min ?? obj.price)
      : parseUsdNumber(obj.extracted_price ?? obj.price_usd ?? obj.price, obj.currency ?? asRecord(obj.price)?.currency);
    if (raw === null || raw <= 0) return [];
    const title = pickString(obj, ['title', 'name', 'product_title']);
    const asin = pickString(obj, ['asin']) ?? pickString(rec, ['asin']);
    if (!cny && input.asin && asin && asin !== input.asin) return [];
    const requestedSize = input.product_query.match(/\b(\d+)\s*oz\b/i)?.[1];
    const offeredSize = title?.match(/\b(\d+)\s*oz\b/i)?.[1];
    if (!cny && offeredSize && requestedSize && offeredSize !== requestedSize) return [];
    const description = words([title, obj.brand, obj.model].filter(Boolean).join(' '));
    const named = terms.length > 0 && terms.every((term) => description.includes(term));
    if (!cny && title && ((!accessory.test(input.product_query) && accessory.test(title)) || (!named && (channel !== 'offers' || !asin)))) return [];
    const seller = pickString(obj, ['seller_id', 'seller_name', 'seller']) ?? pickString(asRecord(obj.seller), ['id', 'name']);
    const status = obj.authorized ?? obj.is_authorized ?? asRecord(obj.seller)?.authorized;
    return [{ price: round2(cny ? raw * CNY_TO_USD : raw), matched: !cny && (named || channel === 'offers'),
      unauthorized: !!seller && status === false, seller }];
  });
}

function summarizeChannel(channel: z.infer<typeof ChannelRowSchema>['channel'], offers: Offer[], mapPrice: number): z.infer<typeof ChannelRowSchema> {
  const matches = offers.filter((o) => o.matched);
  const sorted = (matches.length ? matches : offers).map((o) => o.price).sort((a, b) => a - b);
  const lowest = sorted[0] ?? null;
  const mid = Math.floor(sorted.length / 2);
  const violations = matches.filter((o) => o.price < mapPrice * 0.97);
  return {
    channel, listings_checked: offers.length, sku_matches: matches.length,
    lowest_price_usd: lowest,
    median_price_usd: !sorted.length ? null : sorted.length % 2 === 0 ? round2((sorted[mid - 1]! + sorted[mid]!) / 2) : sorted[mid]!,
    map_violations: violations.length,
    unauthorized_undercuts: violations.filter((o) => o.unauthorized).length,
    max_undercut_pct: matches.length && lowest !== null ? Math.max(0, round2(((mapPrice - lowest) / mapPrice) * 100)) : null,
  };
}

export const r33 = defineRecipe({
  id: 'R33',
  slug: 'brand-counterfeit-channel-leak',
  mcpName: 'detect_brand_channel_price_leak',
  shortLabel: 'Brand MAP & Leak Audit',
  title: 'Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit',
  domain: 'Brand Protection & Channel Compliance',
  audience: 'DTC brand operators, MAP enforcement leads, and IP counsel',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '6–22s 6-channel MAP & wholesale leak scan',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'brand-protection', 'map-violation', 'amazon', 'walmart', 'ebay', '1688'],
  requiredIngredients: ['channel3_brands_search', 'walmart_search', 'ebay_search', 'google_shopping', 'alibaba1688_search'],
  optionalIngredients: ['amazon_offers', 'amazon_search'],
  freeSources: ['Deterministic MAP undercut deviation & gray-market leakage scorer'],
  description: 'Checks comparable SKU prices across Amazon, Walmart, eBay, Google Shopping and 1688. A discount requires separate seller evidence to establish unauthorized sales.',
  inputExample: {
    brand_name: 'Stanley',
    product_query: 'Stanley Quencher H2.0 40oz',
    map_price_usd: 45,
    cn_wholesale_query: '史丹利 保温杯 40oz',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'brand-counterfeit-channel-leak',
    mcpName: 'detect_brand_channel_price_leak',
    useWhen: 'Use when auditing a brand SKU for MAP violations, unauthorized third-party sellers, gray-market undercutting and 1688 wholesale leaks.',
    minimumInput: 'Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query).',
    valueAndOutput: 'Reports SKU-matched undercuts across Amazon, Walmart, eBay and Google Shopping with seller evidence where available.',
    scopeBoundary: 'For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings.',
    llmsRoutingTask: 'Detect brand MAP violations, unauthorized seller price leaks and 1688 counterfeit supply across retail channels',
    registryTitle: 'Brand MAP Leak & Unauthorized Seller Audit | UnitCostLab',
    registryDescription: 'Audit SKU prices, MAP undercuts and seller evidence across retail channels — $0.50/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const wholesaleTerm = input.cn_wholesale_query ?? input.brand_name;
    const [c3Res, amzRes, walRes, ebayRes, gshopRes, f1688Res] = await Promise.all([
      scope.callMonid('channel3_brands_search', { query: input.brand_name, limit: 5 }, { required: false }),
      input.asin
        ? scope.callMonid('amazon_offers', { product: input.asin, region: 'amazon.com', page: 1 }, { required: false })
        : scope.callMonid('amazon_search', { k: input.product_query, amazon_domain: 'amazon.com', page: 1 }, { required: false }),
      scope.callMonid('walmart_search', { query: input.product_query, page: 1 }, { required: false }),
      scope.callMonid('ebay_search', { _nkw: input.product_query, ebay_domain: 'ebay.com' }, { required: false }),
      scope.callMonid('google_shopping', { q: input.product_query, gl: 'us', num: 10 }, { required: false }),
      scope.callMonid('alibaba1688_search', { keyword: wholesaleTerm, sort: 'popular', limit: 20 }, { required: false }),
    ]);

    if (!c3Res && !amzRes && !walRes && !ebayRes && !gshopRes && !f1688Res) {
      throw new RecipeUpstreamError('All live brand protection and retail channel feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R33 brand-counterfeit-channel-leak');

    const c3Rec = asRecord(c3Res?.value);
    const c3Brands = asArray(c3Rec?.brands ?? c3Rec?.results ?? c3Rec?.data ?? c3Res?.value);
    const firstBrand = c3Brands.map(asRecord).find((b) => pickString(b, ['name', 'brand_name'])?.toLowerCase() === input.brand_name.toLowerCase()) ?? null;
    const brandId = pickString(firstBrand, ['id', 'brand_id']);
    const canonicalName = pickString(firstBrand, ['name', 'brand_name']);

    const amzPrices = extractOffers(amzRes?.value, input, input.asin ? 'offers' : 'search');
    const w1688Prices = extractOffers(f1688Res?.value, input, 'wholesale');
    const matrix = [
      summarizeChannel('amazon', amzPrices, input.map_price_usd),
      summarizeChannel('walmart', extractOffers(walRes?.value, input), input.map_price_usd),
      summarizeChannel('ebay', extractOffers(ebayRes?.value, input), input.map_price_usd),
      summarizeChannel('google_shopping', extractOffers(gshopRes?.value, input), input.map_price_usd),
      summarizeChannel('alibaba_1688', w1688Prices, input.map_price_usd),
    ];

    const retailRows = matrix.slice(0, 4);
    const channelsWithData = retailRows.filter((r) => r.sku_matches > 0).length;
    const totalViolations = retailRows.reduce((sum, r) => sum + r.map_violations, 0);
    const worst = retailRows
      .filter((r) => r.sku_matches > 0 && r.lowest_price_usd !== null && r.lowest_price_usd < input.map_price_usd)
      .sort((a, b) => (a.lowest_price_usd ?? 9e9) - (b.lowest_price_usd ?? 9e9))[0] ?? null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MAP_COMPLIANT_CLEAN';
    // 1688 wholesale results alone with zero target-market retail offers can NEVER certify retail MAP compliance.
    if (channelsWithData === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (retailRows.some((r) => r.unauthorized_undercuts > 0)) {
      verdict = 'UNAUTHORIZED_UNDERCUT_DETECTED';
    } else if (totalViolations > 0) {
      verdict = 'PRICE_ANOMALY';
    }

    const limitations: string[] = [];
    if (channelsWithData === 0) {
      limitations.push('No verifiable target SKU. Unidentified listings are price benchmarks only.');
    } else if (channelsWithData < 3) {
      limitations.push(`Only ${channelsWithData}/4 US retail channels returned priced listings.`);
    }
    if (!input.asin) limitations.push('No ASIN supplied; Amazon scan used search listings rather than exact BuyBox seller offers.');
    limitations.push(
      'Below-MAP prices alone cannot establish unauthorized sales or counterfeit goods. Seller authorization requires explicit evidence.',
    );

    const summary = truncateStr(
      `${input.brand_name} MAP audit (MAP=$${round2(input.map_price_usd)}): ${verdict}. Violations=${totalViolations} across ${channelsWithData} retail channels${worst ? `; worst undercut on ${worst.channel} at $${worst.lowest_price_usd} (-${worst.max_undercut_pct}%)` : ''}; 1688 matches=${w1688Prices.length}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      brand_name: input.brand_name,
      map_price_usd: round2(input.map_price_usd),
      summary,
      brand_registry: {
        channel3_brand_id: brandId ?? null,
        channel3_canonical_name: canonicalName ?? null,
        amazon_third_party_sellers: input.asin && amzPrices.some((p) => p.seller) ? new Set(amzPrices.map((p) => p.seller).filter(Boolean)).size : null,
      },
      leak_metrics: {
        channels_with_data: channelsWithData,
        total_map_violations: totalViolations,
        worst_undercut_channel: worst ? worst.channel : null,
        worst_undercut_price_usd: worst ? worst.lowest_price_usd : null,
        worst_undercut_pct: worst ? worst.max_undercut_pct : null,
        wholesale_1688_matches: w1688Prices.length,
      },
      channel_matrix: matrix,
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R33',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
