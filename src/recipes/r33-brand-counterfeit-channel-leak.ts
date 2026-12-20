import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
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
  map_violations: z.number().int(),
  max_undercut_pct: z.number().nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'SEVERE_MAP_AND_GRAY_MARKET_LEAK',
    'UNAUTHORIZED_UNDERCUT_DETECTED',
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

function extractPrices(payload: unknown, cny = false): number[] {
  const rec = asRecord(payload);
  const rows = asArray(
    rec?.offers ?? rec?.products ?? rec?.results ?? rec?.shopping_results ?? rec?.organic_results ?? rec?.items ?? rec?.data ?? payload,
  );
  const prices: number[] = [];
  for (const row of rows) {
    const obj = asRecord(row);
    const priceObj = asRecord(obj?.price);
    const raw = parseAnyNumber(
      obj?.extracted_price ?? obj?.price_usd ?? obj?.price_cny ?? obj?.price_min ?? priceObj?.value ?? priceObj?.raw ?? obj?.price,
    );
    if (raw !== null && raw > 0) {
      prices.push(round2(cny ? raw * CNY_TO_USD : raw));
    }
  }
  return prices;
}

function summarizeChannel(
  channel: z.infer<typeof ChannelRowSchema>['channel'],
  prices: number[],
  mapPrice: number,
  checkMap: boolean,
): z.infer<typeof ChannelRowSchema> {
  if (prices.length === 0) {
    return { channel, listings_checked: 0, lowest_price_usd: null, median_price_usd: null, map_violations: 0, max_undercut_pct: null };
  }
  const sorted = [...prices].sort((a, b) => a - b);
  const lowest = sorted[0]!;
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 === 0 ? round2((sorted[mid - 1]! + sorted[mid]!) / 2) : round2(sorted[mid]!);
  const threshold = mapPrice * 0.97;
  const violations = checkMap ? sorted.filter((p) => p < threshold).length : 0;
  const undercutPct = checkMap && lowest < mapPrice ? round2(((mapPrice - lowest) / mapPrice) * 100) : 0;
  return {
    channel,
    listings_checked: sorted.length,
    lowest_price_usd: lowest,
    median_price_usd: med,
    map_violations: violations,
    max_undercut_pct: checkMap ? undercutPct : null,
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
  description: 'Cross-scans Amazon offers, Walmart, eBay, Google Shopping, Channel3 brand registry and 1688 wholesale feeds to flag unauthorized sellers and MAP violations.',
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
    valueAndOutput: 'Scans Amazon, Walmart, eBay, Google Shopping, Channel3 and 1688 to quantify undercut %, violating listings and leak risk.',
    scopeBoundary: 'For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings.',
    llmsRoutingTask: 'Detect brand MAP violations, unauthorized seller price leaks and 1688 counterfeit supply across retail channels',
    registryTitle: 'Brand MAP Leak & Unauthorized Seller Audit | UnitCostLab',
    registryDescription: 'Amazon × Walmart × eBay × Google Shopping × 1688 MAP & counterfeit leak audit — $0.50/call.',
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
        ? scope.callMonid('amazon_offers', { product: input.asin, region: 'US', page: 1 }, { required: false })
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
    const firstBrand = asRecord(c3Brands[0]);
    const brandId = pickString(firstBrand, ['id', 'brand_id']);
    const canonicalName = pickString(firstBrand, ['name', 'brand_name']);

    const amzPrices = extractPrices(amzRes?.value);
    const walPrices = extractPrices(walRes?.value);
    const ebayPrices = extractPrices(ebayRes?.value);
    const gshopPrices = extractPrices(gshopRes?.value);
    const w1688Prices = extractPrices(f1688Res?.value, true);

    const matrix = [
      summarizeChannel('amazon', amzPrices, input.map_price_usd, true),
      summarizeChannel('walmart', walPrices, input.map_price_usd, true),
      summarizeChannel('ebay', ebayPrices, input.map_price_usd, true),
      summarizeChannel('google_shopping', gshopPrices, input.map_price_usd, true),
      summarizeChannel('alibaba_1688', w1688Prices, input.map_price_usd, false),
    ];

    const retailRows = matrix.slice(0, 4);
    const channelsWithData = retailRows.filter((r) => r.listings_checked > 0).length;
    const totalViolations = retailRows.reduce((sum, r) => sum + r.map_violations, 0);
    const worst = retailRows
      .filter((r) => r.lowest_price_usd !== null && r.lowest_price_usd < input.map_price_usd)
      .sort((a, b) => (a.lowest_price_usd ?? 9e9) - (b.lowest_price_usd ?? 9e9))[0] ?? null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MAP_COMPLIANT_CLEAN';
    // 1688 wholesale results alone with zero target-market retail offers can NEVER certify retail MAP compliance.
    if (channelsWithData === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (((worst?.max_undercut_pct ?? 0) >= 25 && w1688Prices.length >= 3) || totalViolations >= 6) {
      verdict = 'SEVERE_MAP_AND_GRAY_MARKET_LEAK';
    } else if (totalViolations >= 2 || (worst?.max_undercut_pct ?? 0) >= 15) {
      verdict = 'UNAUTHORIZED_UNDERCUT_DETECTED';
    } else if (totalViolations === 1 || (worst?.max_undercut_pct ?? 0) >= 5) {
      verdict = 'MINOR_CHANNEL_DRIFT';
    }

    const limitations: string[] = [];
    if (channelsWithData === 0) {
      limitations.push('Zero target-market retail offers found; 1688 search results alone cannot establish MAP compliance.');
    } else if (channelsWithData < 3) {
      limitations.push(`Only ${channelsWithData}/4 US retail channels returned priced listings.`);
    }
    if (!input.asin) limitations.push('No ASIN supplied; Amazon scan used search listings rather than exact BuyBox seller offers.');
    limitations.push(
      'Low retail price alone indicates unauthorized discounting or gray-market leakage and does not prove counterfeit goods without seller-authorization and physical SKU verification.',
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
        amazon_third_party_sellers: input.asin ? amzPrices.length : null,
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
