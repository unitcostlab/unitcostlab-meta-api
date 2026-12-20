import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  defineRecipe,
  parseUsdNumber,
  percentile,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

export const R05InputSchema = z
  .strictObject({
    item_query: z
      .string()
      .trim()
      .min(3)
      .max(160)
      .describe('Exact collectible, trading card, sneaker, watch, or vintage SKU query (e.g. "1999 Pokemon Base Set Charizard Holo").'),
    grade: z
      .string()
      .trim()
      .max(40)
      .optional()
      .describe('Optional grading requirement to filter comps strictly (e.g. "PSA 9", "BGS 9.5", "CGC 9.8", "raw").'),
    exclude_terms: z
      .array(z.string().trim().min(2).max(40))
      .max(8)
      .optional()
      .describe('Optional additional keywords to reject from comparable sales (e.g. ["japanese", "shadowless", "celebrations"]).'),
    asking_price_usd: z
      .number()
      .positive()
      .max(500_000)
      .optional()
      .describe('Optional seller asking price in USD to evaluate against max safe buy and compute counter-offer delta.'),
    platform_fee_pct: z
      .number()
      .min(0)
      .max(40)
      .default(13.25)
      .describe('Resale marketplace final-value fee percentage (default: 13.25 for eBay standard collectibles).'),
    shipping_usd: z
      .number()
      .min(0)
      .max(500)
      .default(12)
      .describe('Estimated insured outbound shipping + grading/packaging cost per unit in USD (default: 12).'),
    return_loss_pct: z
      .number()
      .min(0)
      .max(25)
      .default(2)
      .describe('Expected return/chargeback/damage reserve percentage (default: 2).'),
    safety_margin_pct: z
      .number()
      .min(0)
      .max(60)
      .default(15)
      .describe('Required net profit safety margin percentage below expected net resale proceeds (default: 15).'),
  })
  .describe('Price a collectible from live verified eBay accepted offers & active listings, strip noise/wrong grades, and compute max safe bid.');

export const R05OutputSchema = z.object({
  verdict: z.enum([
    'HOLD_THIN_COMPS',
    'ACCEPT_ASK',
    'COUNTER_OFFER',
    'PASS_OVERPRICED',
    'MARKET_BENCHMARK_READY',
  ]),
  summary: z.string(),
  query_context: z.object({
    item_query: z.string(),
    grade_filter: z.string().nullable(),
    asking_price_usd: z.number().nullable(),
  }),
  sold_comps: z.object({
    raw_records_fetched: z.number().int().nonnegative(),
    clean_comps_count: z.number().int().nonnegative(),
    p25_usd: z.number().nullable(),
    median_p50_usd: z.number().nullable(),
    p75_usd: z.number().nullable(),
    min_usd: z.number().nullable(),
    max_usd: z.number().nullable(),
    excluded_breakdown: z.object({
      non_usd_or_invalid_price: z.number().int().nonnegative(),
      noise_proxy_reprint_lot: z.number().int().nonnegative(),
      wrong_grade: z.number().int().nonnegative(),
      caller_excluded: z.number().int().nonnegative(),
      iqr_outlier: z.number().int().nonnegative(),
    }),
    sample_clean_comps: z
      .array(
        z.object({
          title: z.string(),
          sold_price_usd: z.number(),
          sold_date: z.string().nullable(),
        }),
      )
      .max(5),
  }),
  active_market: z.object({
    clean_listings_count: z.number().int().nonnegative(),
    active_median_usd: z.number().nullable(),
    active_lowest_usd: z.number().nullable(),
    ask_vs_sold_premium_pct: z.number().nullable(),
  }),
  bid_decision: z.object({
    expected_resale_usd: z.number().nullable(),
    net_resale_after_fees_usd: z.number().nullable(),
    max_safe_buy_usd: z.number().nullable(),
    counter_offer_delta_usd: z.number().nullable(),
    ask_discount_needed_pct: z.number().nullable(),
  }),
  coverage_gaps: z.array(z.string()).max(8),
  sources: z.array(RecipeSourceReceiptSchema),
  meta: RecipeMetaSchema,
});

const NOISE_RE =
  /\b(?:proxy|reprint|custom\s*card|replica|fake|repro|empty\s*box|box\s*only|case\s*only|digital\s*code|online\s*code|mystery\s*(?:pack|box)|lot\s*of\s*\d+|bundle\s*of\s*\d+|damaged|creased|torn|poster|sticker|art\s*print|stand\s*only)\b/i;

const GRADED_TOKEN_RE = /\b(psa|bgs|cgc|sgc|tag|ace)\s*(10|[1-9](?:\.\d+)?)\b/i;

interface RawComp {
  title: string;
  priceUsd: number | null;
  key: string;
  soldDate: string | null;
}

function extractRecords(payload: unknown): Record<string, unknown>[] {
  const root = asRecord(payload);
  if (!root) return asArray(payload).map(asRecord).filter(Boolean) as Record<string, unknown>[];
  const candidates = [
    root.items,
    root.organic_results,
    root.results,
    root.sales,
    root.offers,
    root.comps,
    root.listings,
    root.data,
    asRecord(root.data)?.items,
    asRecord(root.data)?.results,
    asRecord(root.data)?.sales,
  ];
  for (const list of candidates) {
    if (Array.isArray(list)) {
      return list.map(asRecord).filter(Boolean) as Record<string, unknown>[];
    }
  }
  return [];
}

function parseRawComp(row: Record<string, unknown>): RawComp {
  const title = pickString(row, ['title', 'name', 'item_title', 'listing_title']) ?? '';
  const currency = pickString(row, [
    'soldCurrency',
    'currency',
    'price_currency',
    'sold_currency',
    'currencyCode',
    'currency_code',
  ]);
  const rawPrice =
    row.soldPrice ??
    row.acceptedPrice ??
    row.accepted_price ??
    row.sold_price ??
    row.final_price ??
    row.price ??
    row.current_price ??
    asRecord(row.price)?.value;
  const priceUsd = parseUsdNumber(rawPrice, currency ?? row.currency_code ?? row.soldCurrency);
  let soldDate = pickString(row, ['sold_date', 'date_sold', 'ended_at', 'sold_at', 'soldDate', 'date']);
  if (!soldDate) {
    const rawUtc = row.soldUtc ?? row.sold_utc ?? row.endedUtc;
    if (typeof rawUtc === 'number' && Number.isFinite(rawUtc) && rawUtc > 1e9) {
      const ms = rawUtc > 1e12 ? rawUtc : rawUtc * 1000;
      soldDate = new Date(ms).toISOString().slice(0, 10);
    }
  }
  const id =
    row.transaction_id ??
    row.transactionId ??
    row.item_id ??
    row.itemId ??
    row.product_id ??
    row.listing_id ??
    row.id;
  const key = (typeof id === 'string' && id.trim()) || (typeof id === 'number' && Number.isSafeInteger(id))
    ? 'id:' + String(id).trim()
    : JSON.stringify([itemTokens(title), priceUsd, soldDate]);
  return { title, priceUsd, key, soldDate };
}

function itemTokens(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

// A shared grade alone cannot identify a card. Use the requested item words
// and keep only one unambiguous observation per transaction or listing.
function distinctItems(rows: RawComp[]) {
  const seen = new Map<string, RawComp | null>();
  for (const row of rows) {
    const prior = seen.get(row.key);
    if (prior === undefined) seen.set(row.key, row);
    else if (prior && (prior.priceUsd !== row.priceUsd || prior.title !== row.title || prior.soldDate !== row.soldDate))
      seen.set(row.key, null);
  }
  return [...seen.values()].filter((row): row is RawComp => row !== null);
}

function matchesItem(title: string, terms: readonly string[]) {
  const tokens = new Set(itemTokens(title));
  return terms.length > 0 && terms.every(token => tokens.has(token));
}

function matchesRequestedGrade(title: string, grade: string | undefined): boolean {
  if (!grade) return true;
  const gNorm = grade.trim().toLowerCase();
  if (gNorm === 'raw' || gNorm === 'ungraded') {
    return !GRADED_TOKEN_RE.test(title);
  }
  const gMatch = gNorm.match(/^(psa|bgs|cgc|sgc|tag|ace)\s*(\d+(?:\.\d+)?)$/i);
  if (gMatch) {
    const company = gMatch[1]!.toLowerCase();
    const score = gMatch[2]!;
    const titleMatch = title.match(GRADED_TOKEN_RE);
    if (!titleMatch) return false;
    return titleMatch[1]!.toLowerCase() === company && titleMatch[2]! === score;
  }
  return title.toLowerCase().includes(gNorm);
}

export const r05CollectibleLiveMarketBid = defineRecipe({
  id: 'R05',
  slug: 'collectible-live-market-bid',
  mcpName: 'price_collectible_live_market_bid',
  shortLabel: 'R05 Collectible Live Comps & Bid',
  title: 'Collectible Live eBay Accepted-Offer Comps & Max Safe Bid Recipe',
  domain: 'Collectibles, Trading Cards & Resale Pricing Intelligence',
  audience: 'Card dealers, consignment shops, sneaker/watch flippers & acquisition bots',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 15,
  upstreamCostCapUsd: 0.01,
  latencyTarget: '2–5s live multi-source',
  maxPayloadBytes: 4096,
  tags: ['collectibles', 'ebay', 'trading-cards', 'psa', 'comps', 'resale-bid', 'monid-recipe'],
  requiredIngredients: ['ebay_accepted_offers', 'ebay_search'],
  optionalIngredients: [],
  freeSources: ['Deterministic Noise/Proxy/Grade Filter & IQR Outlier Stripper', 'Net Resale Max-Safe-Buy Calculator'],
  description:
    'Compare eBay accepted offers with current asking prices for the same collectible and grade. Filters proxies, wrong grades, non-USD prices and outliers before estimating a maximum bid.',
  inputExample: {
    item_query: '1999 Pokemon Base Set Charizard Holo',
    grade: 'PSA 8',
    asking_price_usd: 540,
    platform_fee_pct: 13.25,
    shipping_usd: 12,
    safety_margin_pct: 15,
  },
  inputSchema: R05InputSchema,
  outputSchema: R05OutputSchema,
  discoverability: {
    slug: 'collectible-live-market-bid',
    mcpName: 'price_collectible_live_market_bid',
    useWhen:
      'Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass.',
    minimumInput: 'Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct).',
    valueAndOutput:
      'Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy.',
    scopeBoundary: 'Bids require matching sales and current listings.',
    studioRouting: 'For ASIN sourcing use analyze_amazon_asin_profit_compliance; for KYB use audit_company_live_due_diligence.',
    llmsRoutingTask: 'Live collectible eBay real accepted-offer comps, noise/grade filtering & max safe buy / counter-offer bid',
    registryTitle: 'Collectible Live eBay Sold Comps & Max Safe Bid | UnitCostLab',
    registryDescription: 'Filter live eBay accepted-offer comps by grade/noise & compute max safe bid ($0.15/call).',
  },
  async execute(runtime, input) {
    const started = performance.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: 0.01,
    });

    const fullQuery =
      input.grade && !input.item_query.toLowerCase().includes(input.grade.toLowerCase()) && input.grade.toLowerCase() !== 'raw'
        ? `${input.item_query} ${input.grade}`
        : input.item_query;

    // Both the accepted offers and independent active replacement feed are required.
    const [soldRes, activeRes] = await Promise.all([
      scope.callMonid('ebay_accepted_offers', { query: fullQuery, limit: 40 }, { required: true }),
      scope.callMonid('ebay_search', { _nkw: fullQuery, ebay_domain: 'ebay.com' }, { required: true }),
    ]);

    const coverageGaps: string[] = [];

    const rawSold = extractRecords(soldRes?.value).slice(0, 120).map(parseRawComp);
    const terms = itemTokens(input.item_query.replace(GRADED_TOKEN_RE, ' '));
    const grade = input.grade || input.item_query.match(GRADED_TOKEN_RE)?.[0];
    const distinctSold = distinctItems(rawSold);
    if (rawSold.length >= 3 && distinctSold.length < 3)
      throw new RecipeUpstreamError('Too few independent sales after removing duplicate or conflicting records.');
    let identityExclusions = rawSold.length - distinctSold.length;
    const excludeLower = (input.exclude_terms ?? []).map((t) => t.toLowerCase());

    const excluded = {
      non_usd_or_invalid_price: 0,
      noise_proxy_reprint_lot: 0,
      wrong_grade: 0,
      caller_excluded: 0,
      iqr_outlier: 0,
    };

    const preOutlier: Array<{ title: string; priceUsd: number; soldDate: string | null }> = [];
    for (const item of distinctSold) {
      if (item.priceUsd === null || item.priceUsd <= 0) {
        excluded.non_usd_or_invalid_price += 1;
        continue;
      }
      if (!item.title || NOISE_RE.test(item.title)) {
        excluded.noise_proxy_reprint_lot += 1;
        continue;
      }
      if (excludeLower.some((term) => item.title.toLowerCase().includes(term))) {
        excluded.caller_excluded += 1;
        continue;
      }
      if (!matchesItem(item.title, terms)) {
        identityExclusions++;
        continue;
      }
      if (!matchesRequestedGrade(item.title, grade)) {
        excluded.wrong_grade += 1;
        continue;
      }
      preOutlier.push({ title: item.title, priceUsd: item.priceUsd, soldDate: item.soldDate });
    }

    if (!preOutlier.length) throw new RecipeUpstreamError('No matching sales with usable grades and USD prices.');
    if (identityExclusions) coverageGaps.push('Excluded ' + identityExclusions + ' mismatched, duplicate or conflicting sale records.');
    // Tukey 1.5x IQR outlier removal when sample size >= 6
    let cleanSold = preOutlier;
    if (preOutlier.length >= 6) {
      const sorted = preOutlier.map((r) => r.priceUsd).sort((a, b) => a - b);
      const q1 = percentile(sorted, 0.25)!;
      const q3 = percentile(sorted, 0.75)!;
      const iqr = q3 - q1;
      if (iqr > 0) {
        const lo = q1 - 1.5 * iqr;
        const hi = q3 + 1.5 * iqr;
        const filtered: typeof preOutlier = [];
        for (const item of preOutlier) {
          if (item.priceUsd < lo || item.priceUsd > hi) {
            excluded.iqr_outlier += 1;
          } else {
            filtered.push(item);
          }
        }
        cleanSold = filtered;
      }
    }

    const soldPricesAsc = cleanSold.map((r) => r.priceUsd).sort((a, b) => a - b);
    const p25 = percentile(soldPricesAsc, 0.25);
    const p50 = percentile(soldPricesAsc, 0.5);
    const p75 = percentile(soldPricesAsc, 0.75);
    const minSold = soldPricesAsc.length ? soldPricesAsc[0]! : null;
    const maxSold = soldPricesAsc.length ? soldPricesAsc[soldPricesAsc.length - 1]! : null;

    // Filter active listings with the same grade/noise discipline
    const rawActive = extractRecords(activeRes?.value).slice(0, 80).map(parseRawComp);
    const cleanActivePrices = distinctItems(rawActive)
      .filter(
        (item) =>
          item.priceUsd !== null &&
          item.priceUsd > 0 &&
          item.title &&
          !NOISE_RE.test(item.title) &&
          !excludeLower.some((term) => item.title.toLowerCase().includes(term)) &&
          matchesItem(item.title, terms) && matchesRequestedGrade(item.title, grade),
      )
      .map((item) => item.priceUsd!)
      .sort((a, b) => a - b);

    if (!cleanActivePrices.length)
      throw new RecipeUpstreamError('No same-grade active listing. Historical sales alone cannot support a current bid.');
    const activeMedian = percentile(cleanActivePrices, 0.5);
    const activeLowest = cleanActivePrices.length ? cleanActivePrices[0]! : null;
    const askVsSoldPremiumPct =
      activeMedian !== null && p50 !== null && p50 > 0 ? round2(((activeMedian - p50) / p50) * 100) : null;

    // Stage 2: Deterministic buy-side math anchored on clean sold P50,
    // strictly capped by live same-grade active replacement inventory so stale sold history never justifies overpaying.
    const activeReplacementCap =
      cleanActivePrices.length >= 2 && activeMedian !== null && activeLowest !== null
        ? round2(Math.min(activeMedian, activeLowest * 1.15))
        : activeLowest !== null
          ? round2(activeLowest)
          : null;
    const now = Date.now();
    const recentSales = cleanSold.filter(r => {
      const soldMs = Date.parse(r.soldDate ?? '');
      return soldMs <= now && now - soldMs <= 365 * 86_400_000;
    }).map(r => r.priceUsd).sort((a, b) => a - b);
    const recentMedian = recentSales.length >= 3 ? percentile(recentSales, 0.5) : null;
    const usableMedian = recentMedian ?? p50;
    const soldAnchored = cleanSold.length >= 3 && usableMedian !== null ? round2(usableMedian) : null;
    const activeCapped =
      soldAnchored !== null && activeReplacementCap !== null && activeReplacementCap < soldAnchored;
    const expectedResale =
      soldAnchored !== null ? (activeCapped ? activeReplacementCap : soldAnchored) : null;
    if (activeCapped && activeReplacementCap !== null && soldAnchored !== null) {
      coverageGaps.push(
        `Expected resale capped at $${activeReplacementCap.toFixed(2)} by live same-grade active replacement stock (below historical sold P50 $${soldAnchored.toFixed(2)}).`,
      );
    }
    if (recentMedian === null) {
      coverageGaps.push('Fewer than three dated sales within 365 days. Historical P50 alone cannot support a bid.');
    }

    const feeFactor = 1 - (input.platform_fee_pct + input.return_loss_pct) / 100;
    const netResaleAfterFees =
      expectedResale !== null ? round2(Math.max(0, expectedResale * feeFactor - input.shipping_usd)) : null;
    const maxSafeBuy =
      netResaleAfterFees !== null
        ? round2(Math.max(0, netResaleAfterFees * (1 - input.safety_margin_pct / 100)))
        : null;
    const counterOfferDelta =
      input.asking_price_usd !== undefined && maxSafeBuy !== null
        ? round2(maxSafeBuy - input.asking_price_usd)
        : null;
    const askDiscountNeededPct =
      input.asking_price_usd !== undefined && maxSafeBuy !== null && input.asking_price_usd > maxSafeBuy
        ? round2(((input.asking_price_usd - maxSafeBuy) / input.asking_price_usd) * 100)
        : input.asking_price_usd !== undefined && maxSafeBuy !== null
          ? 0
          : null;

    scope.recordSource({
      source: 'local_collectible_filter_and_bid_engine',
      kind: 'local_rules',
      status: 'OK',
      cost_usd: 0,
      note: `${cleanSold.length}/${rawSold.length} clean sold comps retained`,
    });

    if (cleanSold.length < 3) {
      coverageGaps.push(`Only ${cleanSold.length} clean USD sold comps matched after noise/grade filtering (minimum 3 recommended).`);
    }

    let verdict: z.output<typeof R05OutputSchema>['verdict'];
    if (cleanSold.length < 3 || maxSafeBuy === null) {
      verdict = 'HOLD_THIN_COMPS';
    } else if (input.asking_price_usd === undefined) {
      verdict = 'MARKET_BENCHMARK_READY';
    } else if (input.asking_price_usd <= maxSafeBuy) {
      verdict = 'ACCEPT_ASK';
    } else if (askDiscountNeededPct !== null && askDiscountNeededPct <= 25) {
      verdict = 'COUNTER_OFFER';
    } else {
      verdict = 'PASS_OVERPRICED';
    }

    const summary = truncateStr(
      `${cleanSold.length} clean sold comps (stripped ${rawSold.length - cleanSold.length} noncomparable or duplicate rows) put median resale at ${p50 !== null ? `$${p50.toFixed(2)}` : 'n/a'} and max safe buy at ${maxSafeBuy !== null ? `$${maxSafeBuy.toFixed(2)}` : 'n/a'}${input.asking_price_usd !== undefined ? ` vs $${input.asking_price_usd.toFixed(2)} ask (${verdict})` : ''}.`,
      260,
    );

    const output: z.output<typeof R05OutputSchema> = {
      verdict,
      summary,
      query_context: {
        item_query: input.item_query,
        grade_filter: grade ?? null,
        asking_price_usd: input.asking_price_usd ?? null,
      },
      sold_comps: {
        raw_records_fetched: rawSold.length,
        clean_comps_count: cleanSold.length,
        p25_usd: p25 !== null ? round2(p25) : null,
        median_p50_usd: p50 !== null ? round2(p50) : null,
        p75_usd: p75 !== null ? round2(p75) : null,
        min_usd: minSold !== null ? round2(minSold) : null,
        max_usd: maxSold !== null ? round2(maxSold) : null,
        excluded_breakdown: excluded,
        sample_clean_comps: cleanSold.slice(0, 5).map((r) => ({
          title: truncateStr(r.title, 96),
          sold_price_usd: round2(r.priceUsd),
          sold_date: r.soldDate,
        })),
      },
      active_market: {
        clean_listings_count: cleanActivePrices.length,
        active_median_usd: activeMedian !== null ? round2(activeMedian) : null,
        active_lowest_usd: activeLowest !== null ? round2(activeLowest) : null,
        ask_vs_sold_premium_pct: askVsSoldPremiumPct,
      },
      bid_decision: {
        expected_resale_usd: expectedResale,
        net_resale_after_fees_usd: netResaleAfterFees,
        max_safe_buy_usd: maxSafeBuy,
        counter_offer_delta_usd: counterOfferDelta,
        ask_discount_needed_pct: askDiscountNeededPct,
      },
      coverage_gaps: coverageGaps.slice(0, 8),
      sources: [...scope.receipts],
      meta: {
        recipe_id: 'R05',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: scope.maxUpstreamCostUsd,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    };

    const validated = R05OutputSchema.parse(output);
    const responseBytes = Buffer.byteLength(JSON.stringify(validated), 'utf8');
    return { output: validated, upstreamCostUsd: scope.upstreamCostUsd, responseBytes };
  },
});
