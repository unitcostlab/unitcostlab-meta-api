import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  normalizeDomainToken,
  parseAnyNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.12;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Shopify or DTC brand root domain to X-ray (e.g. "allbirds.com" or "gymshark.com").'),
  brand_name: z.string().trim().min(2).max(80).optional()
    .describe('Optional brand name override for Meta and TikTok ad-library searches.'),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US')
    .describe('Two-letter ISO country code for active ad-library probes (default "US").'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'SCALING_OMNICHANNEL_WINNER',
    'PAID_GROWTH_DEPENDENT',
    'REPUTATION_OR_CONVERSION_DRAG',
    'EARLY_STAGE_OR_QUIET_DTC',
    'LIMITED_EVIDENCE',
  ]),
  domain: z.string(),
  brand_name: z.string(),
  summary: z.string(),
  traffic_and_ads: z.object({
    monthly_visits: z.number().int().nullable(),
    global_rank: z.number().int().nullable(),
    meta_active_ads: z.number().int(),
    google_active_ads: z.number().int(),
    tiktok_active_ads: z.number().int(),
    total_active_ad_channels: z.number().int(),
  }),
  store_and_stack: z.object({
    shopify_detected: z.boolean(),
    catalog_products_sampled: z.number().int(),
    median_product_price_usd: z.number().nullable(),
    detected_tech_count: z.number().int(),
    top_stack_tools: z.array(z.string()).max(8),
  }),
  customer_trust: z.object({
    trustpilot_rating: z.number().nullable(),
    trustpilot_reviews: z.number().int().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function countAds(payload: unknown, brand: string, domain: string): number {
  const rec = asRecord(payload);
  const rows = asArray(rec?.ads ?? rec?.results ?? rec?.items ?? rec?.data ?? payload);
  const ids = new Set<string>();
  const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  for (const entry of rows) {
    const ad = asRecord(entry);
    if (!ad || ad.active === false || ad.is_active === false || ad.isActive === false || /^(inactive|expired|ended|paused)$/i.test(String(ad.status))) continue;
    const advertiser = pickString(ad, ['advertiser_name', 'advertiserName', 'advertiser', 'brand', 'brand_name', 'brandName', 'page_name', 'pageName', 'company_name']);
    const url = pickString(ad, ['landing_page_url', 'landing_url', 'landingUrl', 'destination_url', 'link_url', 'linkUrl', 'domain']);
    const id = ad.creative_id ?? ad.creativeId ?? ad.ad_archive_id ?? ad.adArchiveId ?? ad.ad_id ?? ad.adId ?? ad.id;
    if ((!advertiser && !url) || (typeof id !== 'number' && typeof id !== 'string') || !String(id).trim()) continue;
    if (advertiser && normalize(advertiser) !== normalize(brand)) continue;
    if (url) {
      let host: string;
      try { host = new URL(url.includes('://') ? url : 'https://' + url).hostname; } catch { continue; }
      if (host !== domain && !host.endsWith('.' + domain)) continue;
    }
    ids.add(String(id));
  }
  return ids.size;
}

function collectTechTools(payload: unknown): string[] {
  const names = new Set<string>();
  const first = Array.isArray(payload) ? asRecord(payload[0]) : asRecord(payload);
  const firstTask = asRecord(asArray(first?.tasks)[0]);
  const taskResult = asRecord(asArray(firstTask?.result)[0]) ?? first;
  const rootTarget = taskResult?.technologies ?? payload;
  const walk = (node: unknown, depth: number): void => {
    if (depth > 5 || node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (const item of node.slice(0, 40)) {
        if (typeof item === 'string' && item.trim().length >= 2 && item.trim().length <= 40) {
          names.add(item.trim());
        } else {
          walk(item, depth + 1);
        }
      }
      return;
    }
    const obj = asRecord(node);
    if (!obj) return;
    const n = pickString(obj, ['name', 'technology', 'app']);
    if (n && n.length <= 40) names.add(n);
    for (const val of Object.values(obj).slice(0, 30)) {
      if (typeof val === 'object' && val !== null) walk(val, depth + 1);
    }
  };
  walk(rootTarget, 0);
  return [...names];
}

export const r36 = defineRecipe({
  id: 'R36',
  slug: 'shopify-dtc-brand-xray',
  mcpName: 'xray_shopify_dtc_brand',
  shortLabel: 'Shopify DTC X-Ray',
  title: 'Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust)',
  domain: 'DTC Ecommerce Intelligence',
  audience: 'DTC founders, ecommerce investors, ad agencies, and competitive intel analysts',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 60,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '8–24s live 7-source DTC brand X-ray',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'shopify', 'dtc', 'similarweb', 'meta-ads', 'tiktok-ads', 'trustpilot'],
  requiredIngredients: ['similarweb_overview', 'dataforseo_domain_tech', 'facebook_ads', 'trustpilot_review_summary'],
  optionalIngredients: ['google_ads_company', 'tiktok_ads', 'google_search'],
  freeSources: ['Public Shopify /products.json live SKU catalog probe'],
  description: 'X-rays a Shopify DTC brand by fusing SimilarWeb traffic, Meta/Google/TikTok ad libraries, DataForSEO tech stack, Trustpilot rating and public /products.json pricing.',
  inputExample: {
    domain: 'allbirds.com',
    brand_name: 'Allbirds',
    country: 'US',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'shopify-dtc-brand-xray',
    mcpName: 'xray_shopify_dtc_brand',
    useWhen: 'Use when running a full competitive X-ray on a Shopify or DTC ecommerce brand across traffic, ads, tech stack, catalog and Trustpilot.',
    minimumInput: 'Requires domain (optional brand_name, country).',
    valueAndOutput: 'Fuses SimilarWeb, Meta/Google/TikTok ads, DataForSEO tech stack, Trustpilot and /products.json into a growth & risk X-ray.',
    scopeBoundary: 'Not for B2B SaaS account attack briefs or Amazon ASIN FBA fee modeling.',
    llmsRoutingTask: 'Run a full Shopify DTC brand X-ray combining traffic, Meta/Google/TikTok ads, tech stack, catalog and Trustpilot',
    registryTitle: 'Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack) | UnitCostLab',
    registryDescription: 'SimilarWeb × Meta/Google/TikTok ads × DataForSEO stack × Trustpilot × /products.json — $0.60/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanDomain = normalizeDomainToken(input.domain) ?? input.domain;
    const brandName = input.brand_name ?? (cleanDomain.split('.')[0] ?? cleanDomain);
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const shopifyCatalogPromise = fetcher(`https://${cleanDomain}/products.json?limit=25`, {
      timeoutMs: 4500,
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) {
          scope.recordSource({ source: 'public:shopify_products_json', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
          return null;
        }
        const parsed = asRecord(JSON.parse(res.bodyText));
        const host = new URL(res.finalUrl).hostname.replace(/^www\./, '');
        if (res.truncated || host !== cleanDomain || !Array.isArray(parsed?.products)) throw Error('Missing Shopify products');
        const products = asArray(parsed.products);
        scope.recordSource({ source: 'public:shopify_products_json', kind: 'official_live', status: 'OK', cost_usd: 0 });
        return products;
      })
      .catch(() => {
        scope.recordSource({ source: 'public:shopify_products_json', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
        return null;
      });

    const [swRes, techRes, fbRes, gAdsRes, ttRes, tpRes, shopifyProducts] = await Promise.all([
      scope.callMonid('similarweb_overview', { domain: cleanDomain }, { required: false }),
      scope.callMonid('dataforseo_domain_tech', { target: cleanDomain }, { required: false }),
      scope.callMonid('facebook_ads', { query: brandName, country: input.country, status: 'ACTIVE' }, { required: false }),
      scope.callMonid('google_ads_company', { domain: cleanDomain, region: input.country }, { required: false }),
      scope.callMonid('tiktok_ads', { query: brandName, region: input.country }, { required: false }),
      scope.callMonid('trustpilot_review_summary', { domain: cleanDomain }, { required: false }),
      shopifyCatalogPromise,
    ]);

    const serpFallback = !tpRes
      ? await scope.callMonid('google_search', { q: `"${brandName}" OR "${cleanDomain}" reviews quality scam return`, num: 10 }, { required: false })
      : null;

    if (!swRes && !techRes && !fbRes && !gAdsRes && !ttRes && !tpRes && !serpFallback) {
      throw new RecipeUpstreamError('All live Monid DTC brand X-ray feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R36 shopify-dtc-brand-xray');

    const swRec = asRecord(asRecord(swRes?.value)?.data) ?? asRecord(swRes?.value);
    const eng = asRecord(swRec?.engagements ?? swRec?.engagement) ?? swRec;
    const monthlyVisits = parseAnyNumber(
      eng?.visits ?? eng?.monthlyVisits ?? eng?.monthly_visits ?? swRec?.monthlyVisits ?? swRec?.monthly_visits ?? swRec?.visits,
    );
    const globalRank = parseAnyNumber(asRecord(swRec?.global_rank)?.rank ?? swRec?.global_rank ?? swRec?.globalRank);

    const metaAds = countAds(fbRes?.value, brandName, cleanDomain);
    const googleAds = countAds(gAdsRes?.value, brandName, cleanDomain);
    const tiktokAds = countAds(ttRes?.value, brandName, cleanDomain);
    const months = Object.entries(asRecord(swRec?.estimatedMonthlyVisits ?? swRec?.estimated_monthly_visits) ?? {})
      .filter(([date]) => /^\d{4}-\d{2}(-01)?$/.test(date) && Number.isFinite(Date.parse(date)))
      .sort(([a], [b]) => a.localeCompare(b));
    const previous = parseAnyNumber(months.at(-2)?.[1]);
    const latest = parseAnyNumber(months.at(-1)?.[1]);
    const growth = previous !== null && previous > 0 && latest !== null && latest > previous
      && months.at(-1)?.[0].slice(0, 7) !== months.at(-2)?.[0].slice(0, 7);
    const activeChannels = [metaAds, googleAds, tiktokAds].filter((c) => c > 0).length;

    const stackTools = techRes ? collectTechTools(techRes.value) : [];
    const shopifyFromStack = stackTools.some((t) => /shopify/i.test(t));

    const skuPrices: number[] = [];
    for (const p of shopifyProducts ?? []) {
      const po = asRecord(p);
      const variants = asArray(po?.variants);
      const v0 = asRecord(variants[0]);
      const pr = parseAnyNumber(v0?.price ?? po?.price);
      if (pr !== null && pr > 0) skuPrices.push(pr);
    }
    skuPrices.sort((a, b) => a - b);
    const medianPrice = skuPrices.length > 0
      ? round2(skuPrices[Math.floor(skuPrices.length / 2)]!)
      : null;
    const shopifyDetected = Boolean((shopifyProducts && shopifyProducts.length > 0) || shopifyFromStack);

    const tpRec = asRecord(asRecord(tpRes?.value)?.data) ?? asRecord(tpRes?.value);
    const tpRating = parseAnyNumber(tpRec?.trust_score ?? tpRec?.trustScore ?? tpRec?.rating ?? tpRec?.score);
    const tpReviews = parseAnyNumber(tpRec?.review_count ?? tpRec?.numberOfReviews ?? tpRec?.total_reviews ?? tpRec?.number_of_reviews);
    const serpObj = asRecord(serpFallback?.value);
    const serpRows = asArray(serpObj?.organic_results ?? serpObj?.results ?? serpObj?.items ?? serpFallback?.value).slice(0, 10);
    const serpNegHits = serpRows.filter((row) => {
      const r = asRecord(row);
      const blob = `${pickString(r, ['title']) ?? ''} ${pickString(r, ['snippet', 'description']) ?? ''}`;
      return /\b(?:scam|terrible|poor\s+quality|refund|never\s+arrived|ripoff|avoid|defective)\b/i.test(blob);
    }).length;

    const totalActiveAds = metaAds + googleAds + tiktokAds;
    const hasVerifiedTrustRating = tpRating !== null && (tpReviews === null || tpReviews > 0);
    let verdict: z.infer<typeof outputSchema>['verdict'] = 'EARLY_STAGE_OR_QUIET_DTC';
    const liveCore = [swRes, techRes, fbRes, tpRes ?? serpFallback].filter(Boolean).length;
    if (liveCore < 2 || (!totalActiveAds && !serpNegHits && (tpRating === null || tpRating >= 3.2))) {
      verdict = 'LIMITED_EVIDENCE';
    } else if ((tpRating !== null && tpRating < 3.2 && (tpReviews ?? 0) >= 20) || (tpRating === null && serpNegHits >= 3)) {
      verdict = 'REPUTATION_OR_CONVERSION_DRAG';
    } else if (
      growth && shopifyDetected &&
      hasVerifiedTrustRating &&
      tpRating! >= 3.6 &&
      (monthlyVisits ?? 0) >= 150_000 &&
      activeChannels >= 2 &&
      totalActiveAds >= 4 &&
      serpNegHits < 3
    ) {
      verdict = 'SCALING_OMNICHANNEL_WINNER';
    } else if (!shopifyDetected && !hasVerifiedTrustRating && totalActiveAds < 5) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (activeChannels >= 1 && totalActiveAds >= 5 && (monthlyVisits ?? 0) < 150_000) {
      verdict = 'PAID_GROWTH_DEPENDENT';
    }

    const limitations: string[] = [];
    if (!growth) limitations.push('No verified traffic increase across two dated months. Scaling is unconfirmed.');
    limitations.push('Active ads count unique platform creatives with linked advertisers or landing domains. Unattributed ads are excluded.');
    if (!shopifyDetected) {
      limitations.push('Shopify storefront not verified via /products.json or tech stack; DTC winner status withheld.');
    } else if (!shopifyProducts) {
      limitations.push('Public /products.json unavailable (custom storefront, headless or blocked).');
    }
    if (!swRes) limitations.push('SimilarWeb monthly traffic unavailable.');
    if (!tpRes || !hasVerifiedTrustRating) {
      limitations.push(
        serpFallback
          ? `Trustpilot rating unavailable; ran Google SERP reputation failover (${serpRows.length} results, ${serpNegHits} complaint hits) without imputing a positive rating.`
          : 'Trustpilot customer review rating unavailable; no default score was assumed.',
      );
    }
    limitations.push('Ad library counts reflect active creative units sampled, not verified media spend.');

    const summary = truncateStr(
      `DTC X-Ray (${cleanDomain}): ${verdict}. Visits=${monthlyVisits !== null ? Math.round(monthlyVisits) : 'n/a'}, active ads (Meta=${metaAds}, Google=${googleAds}, TikTok=${tiktokAds}), Shopify=${shopifyDetected ? 'yes' : 'no'} (${shopifyProducts?.length ?? 0} SKUs), Trustpilot=${tpRating ?? 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      domain: cleanDomain,
      brand_name: brandName,
      summary,
      traffic_and_ads: {
        monthly_visits: monthlyVisits !== null ? Math.round(monthlyVisits) : null,
        global_rank: globalRank !== null ? Math.round(globalRank) : null,
        meta_active_ads: metaAds,
        google_active_ads: googleAds,
        tiktok_active_ads: tiktokAds,
        total_active_ad_channels: activeChannels,
      },
      store_and_stack: {
        shopify_detected: shopifyDetected,
        catalog_products_sampled: shopifyProducts?.length ?? 0,
        median_product_price_usd: medianPrice,
        detected_tech_count: stackTools.length,
        top_stack_tools: stackTools.slice(0, 8),
      },
      customer_trust: {
        trustpilot_rating: tpRating !== null ? round2(tpRating) : null,
        trustpilot_reviews: tpReviews !== null ? Math.round(tpReviews) : null,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R36',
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
