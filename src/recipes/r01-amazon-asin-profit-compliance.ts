import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  defineRecipe,
  parseAnyNumber,
  parseUsdNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const ASIN_RE = /^[A-Z0-9]{10}$/;

export const R01InputSchema = z
  .strictObject({
    asin: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => ASIN_RE.test(v), 'asin must be a 10-character Amazon ASIN (e.g. B0F3PQHWTZ).')
      .describe('10-character Amazon ASIN to evaluate (e.g. B0F3PQHWTZ).'),
    amazon_domain: z
      .enum(['amazon.com', 'amazon.ca', 'amazon.co.uk', 'amazon.de', 'amazon.co.jp'])
      .default('amazon.com')
      .describe('Target Amazon marketplace domain (default: amazon.com).'),
    origin_country: z
      .enum(['CN', 'HK'])
      .default('CN')
      .describe('Manufacturing/export origin country for 2026 US tariff stacking (CN or HK).'),
    unit_fob_usd: z
      .number()
      .positive()
      .max(100_000)
      .optional()
      .describe('Confirmed factory FOB cost per unit in USD. Omit for a conditional ceiling. A 1688 listing alone cannot qualify a test order.'),
    alibaba_1688_url: z
      .string()
      .trim()
      .url()
      .refine(
        (raw) => {
          try {
            const u = new URL(raw);
            return u.protocol === 'https:' && /(?:^|\.)1688\.com$/i.test(u.hostname);
          } catch {
            return false;
          }
        },
        'alibaba_1688_url must be an https://*.1688.com product URL.',
      )
      .optional()
      .describe('Optional 1688.com product URL to fetch live Chinese factory tier pricing via Monid.'),
    hts_code: z
      .string()
      .trim()
      .regex(/^\d{4}(?:\.?\d{2}){1,3}$/, 'hts_code must be a 6-, 8-, or 10-digit USITC HTS code.')
      .optional()
      .describe('Optional 6/8/10-digit USITC HTSUS tariff code. If omitted, inferred from live Amazon product title.'),
    quantity: z
      .number()
      .int()
      .min(1)
      .max(500_000)
      .default(500)
      .describe('Planned purchase order quantity for landed duty and CBP MPF/HMF modeling (default: 500).'),
    target_margin_pct: z
      .number()
      .min(1)
      .max(85)
      .default(25)
      .describe('Target net contribution margin percentage used to reverse-solve max allowable FOB (default: 25).'),
    referral_fee_pct: z
      .number()
      .min(1)
      .max(45)
      .default(15)
      .describe('Amazon marketplace referral fee percentage (default: 15).'),
    include_reviews: z
      .boolean()
      .default(false)
      .describe('Set true to also fetch live Amazon customer reviews via Monid and cluster return/defect pain points.'),
    pack_units: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(1)
      .describe('Optional number of identical units per retail pack (default 1) to normalize per-unit retail price and max FOB.'),
  })
  .describe('Evaluate a live Amazon ASIN for real-time competition, 2026 FBA cliffs, US tariffs, compliance flags, and max allowable FOB.');

export const R01OutputSchema = z.object({
  verdict: z.enum([
    'BUY_TEST_VIABLE',
    'NEGOTIATE_FOB_OR_TRIM_BOX',
    'COMPLIANCE_HOLD',
    'AVOID_THIN_OR_NEGATIVE_MARGIN',
  ]),
  summary: z.string(),
  market_snapshot: z.object({
    asin: z.string(),
    amazon_domain: z.string(),
    title: z.string(),
    brand: z.string().nullable(),
    category: z.string().nullable(),
    retail_price_usd: z.number(),
    rating: z.number().nullable(),
    review_count: z.number().int().nullable(),
    buybox_seller: z.string().nullable(),
    buybox_is_amazon: z.boolean(),
    active_offers_count: z.number().int().nullable(),
    fba_sellers_count: z.number().int().nullable(),
    lowest_offer_usd: z.number().nullable(),
  }),
  economics: z.object({
    fba_size_tier: z.string().nullable(),
    fba_fee_usd: z.number(),
    fba_trim_savings_per_unit_usd: z.number(),
    dimensions_source: z.enum(['LIVE_AMAZON_PARSED', 'FALLBACK_STANDARD_ASSUMPTION']),
    hts_code: z.string().nullable(),
    effective_duty_pct: z.number(),
    landed_duty_basis: z.string(),
    max_allowable_fob_usd: z.number(),
    quoted_fob_usd: z.number().nullable(),
    quoted_fob_source: z.enum(['CALLER_INPUT', 'MONID_1688_LIVE', 'NONE']),
    fob_headroom_usd: z.number().nullable(),
    estimated_net_margin_pct: z.number().nullable(),
    unit_retail_price_usd: z.number().optional(),
  }),
  decision_boundaries: z.object({
    max_allowable_fob_usd: z.number(),
    max_tolerable_freight_per_unit_usd: z.number(),
    breakeven_retail_price_usd: z.number().nullable(),
    stress_fba_fee_per_pack_usd: z.number().nullable(),
    stress_duty_pct: z.number().nullable(),
    top_sensitivity_driver: z.enum(['retail_price', 'freight_and_duty', 'fba_and_fees', 'return_rate']),
  }).optional(),
  stress_scenarios: z.array(z.object({
    scenario: z.string(),
    max_fob_usd: z.number(),
    net_margin_pct: z.number().nullable(),
    viable: z.boolean(),
  })).max(3).optional(),
  compliance_and_risk: z.object({
    risk_level: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    listing_violation_codes: z.array(z.string()).max(8),
    mandatory_document_codes: z.array(z.string()).max(8),
    cpsc_recall_hits: z.number().int().nonnegative(),
    review_pain_themes: z.array(z.object({ theme: z.string(), mentions: z.number().int() })).max(5),
  }),
  coverage_gaps: z.array(z.string()).max(8),
  sources: z.array(RecipeSourceReceiptSchema),
  meta: RecipeMetaSchema,
});

interface ParsedDimensions {
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  weightLb: number;
  liveParsed: boolean;
}

function parseDimensionsAndWeight(product: Record<string, unknown>): ParsedDimensions {
  const details = asRecord(product.specifications) ?? asRecord(product.product_information) ?? asRecord(product.details) ?? {};
  const dimCandidates = [
    pickString(product, ['dimensions', 'package_dimensions', 'product_dimensions', 'item_dimensions']),
    pickString(details, ['Package Dimensions', 'Product Dimensions', 'Item Dimensions', 'Dimensions']),
  ].filter(Boolean) as string[];

  let lengthIn: number | null = null;
  let widthIn: number | null = null;
  let heightIn: number | null = null;
  let weightLb: number | null = null;

  for (const text of dimCandidates) {
    const m = text.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(inches|inch|in|cm|mm)?/i);
    if (m) {
      const unit = (m[4] ?? 'in').toLowerCase();
      const factor = unit === 'cm' ? 1 / 2.54 : unit === 'mm' ? 1 / 25.4 : 1;
      lengthIn = Number(m[1]) * factor;
      widthIn = Number(m[2]) * factor;
      heightIn = Number(m[3]) * factor;
    }
    const wm = text.match(/;\s*(\d+(?:\.\d+)?)\s*(pounds|pound|lbs|lb|ounces|ounce|oz|kilograms|kg|grams|g)\b/i);
    if (wm && weightLb === null) {
      const val = Number(wm[1]);
      const u = wm[2]!.toLowerCase();
      weightLb = u.startsWith('oz') || u.startsWith('ounce')
        ? val / 16
        : u.startsWith('kg') || u.startsWith('kilo')
          ? val * 2.20462
          : u.startsWith('g')
            ? val / 453.592
            : val;
    }
  }

  const weightCandidates = [
    pickString(product, ['weight', 'item_weight', 'shipping_weight']),
    pickString(details, ['Item Weight', 'Shipping Weight', 'Weight']),
  ].filter(Boolean) as string[];

  for (const wText of weightCandidates) {
    if (weightLb !== null) break;
    const wm = wText.match(/(\d+(?:\.\d+)?)\s*(pounds|pound|lbs|lb|ounces|ounce|oz|kilograms|kg|grams|g)\b/i);
    if (wm) {
      const val = Number(wm[1]);
      const u = wm[2]!.toLowerCase();
      weightLb = u.startsWith('oz') || u.startsWith('ounce')
        ? val / 16
        : u.startsWith('kg') || u.startsWith('kilo')
          ? val * 2.20462
          : u.startsWith('g')
            ? val / 453.592
            : val;
    }
  }

  if (lengthIn && widthIn && heightIn && weightLb && lengthIn > 0 && widthIn > 0 && heightIn > 0 && weightLb > 0) {
    return {
      lengthIn: Math.min(130, lengthIn),
      widthIn: Math.min(130, widthIn),
      heightIn: Math.min(130, heightIn),
      weightLb: Math.min(150, weightLb),
      liveParsed: Math.max(lengthIn, widthIn, heightIn) <= 130 && weightLb <= 150,
    };
  }
  return { lengthIn: 10, widthIn: 8, heightIn: 4, weightLb: 1.2, liveParsed: false };
}

const PAIN_BUCKETS: ReadonlyArray<{ theme: string; pattern: RegExp }> = [
  { theme: 'breakage_or_durability', pattern: /\b(broke|broken|cracked|snapped|flimsy|cheap plastic|fell apart|stopped working|dead on arrival)\b/i },
  { theme: 'sizing_or_fit_mismatch', pattern: /\b(too small|too big|doesn'?t fit|wrong size|tight|loose|smaller than expected)\b/i },
  { theme: 'missing_parts_or_packaging', pattern: /\b(missing|damaged box|leaked|leaking|scratched|dented|incomplete|no instructions)\b/i },
  { theme: 'battery_or_charging_fault', pattern: /\b(battery|won'?t charge|overheat|overheating|short battery|usb|power)\b/i },
  { theme: 'misleading_listing_or_quality', pattern: /\b(not as described|misleading|fake|counterfeit|different color|smell|odor|returned)\b/i },
];

function clusterReviewPains(raw: unknown): Array<{ theme: string; mentions: number }> {
  const rec = asRecord(raw);
  const rows = asArray(raw).length
    ? asArray(raw)
    : asArray(rec?.reviews ?? rec?.data ?? rec?.items);
  const counts = new Map<string, number>();
  for (const row of rows.slice(0, 30)) {
    const r = asRecord(row);
    const rating = parseAnyNumber(r?.rating ?? r?.stars ?? r?.score);
    if (rating !== null && rating > 3) continue;
    const text = [pickString(r, ['title', 'headline']), pickString(r, ['body', 'text', 'content', 'review'])].filter(Boolean).join(' ');
    if (!text) continue;
    for (const bucket of PAIN_BUCKETS) {
      if (bucket.pattern.test(text)) {
        counts.set(bucket.theme, (counts.get(bucket.theme) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([theme, mentions]) => ({ theme, mentions }));
}

const AMAZON_STOREFRONT_DELIVERY: Readonly<Record<string, { delivery_zip: string; shipping_location: string }>> = {
  'amazon.com': { delivery_zip: '10001', shipping_location: 'US' },
  'amazon.co.uk': { delivery_zip: 'SW1A 1AA', shipping_location: 'GB' },
  'amazon.de': { delivery_zip: '10115', shipping_location: 'DE' },
  'amazon.ca': { delivery_zip: 'M5V 2T6', shipping_location: 'CA' },
  'amazon.co.jp': { delivery_zip: '100-0001', shipping_location: 'JP' },
  'amazon.fr': { delivery_zip: '75001', shipping_location: 'FR' },
  'amazon.it': { delivery_zip: '00185', shipping_location: 'IT' },
  'amazon.es': { delivery_zip: '28001', shipping_location: 'ES' },
  'amazon.com.au': { delivery_zip: '2000', shipping_location: 'AU' },
};

function extract1688UnitUsd(raw: unknown): number | null {
  const rec = asRecord(raw);
  const root = asRecord(rec?.data) ?? rec;
  if (!root) return null;
  const tierRow = asRecord(asArray(root.price_tiers ?? root.price_ranges ?? root.sku_prices ?? root.tiers)[0]);
  const rawPrice =
    parseAnyNumber(root.price_min) ??
    parseAnyNumber(root.price) ??
    parseAnyNumber(root.min_price) ??
    parseAnyNumber(tierRow?.price ?? tierRow?.unit_price);
  if (rawPrice === null || rawPrice <= 0) return null;
  const currency = (pickString(root, ['currency', 'currency_code']) ?? 'CNY').toUpperCase();
  if (currency === 'USD' || currency === 'US$') return round2(rawPrice);
  if (currency !== 'CNY' && currency !== 'RMB' && currency !== '¥') return null;
  // Conservative 7.15 CNY/USD reference conversion for sourcing feasibility screening
  return round2(rawPrice / 7.15);
}

export const r01AmazonAsinProfitCompliance = defineRecipe({
  id: 'R01',
  slug: 'amazon-asin-profit-compliance',
  mcpName: 'analyze_amazon_asin_profit_compliance',
  shortLabel: 'R01 ASIN Profit & Compliance',
  title: 'Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Recipe',
  domain: 'E-Commerce Product Sourcing & Margin Intelligence',
  audience: 'Amazon FBA buyers, sourcing agents, brand aggregators & product research bots',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 20,
  upstreamCostCapUsd: 0.015,
  latencyTarget: '2–6s live multi-source',
  maxPayloadBytes: 4096,
  tags: ['amazon', 'asin', 'fba', 'tariff', 'cpsc', 'sourcing', '1688', 'monid-recipe'],
  requiredIngredients: ['amazon_product', 'amazon_offers'],
  optionalIngredients: ['amazon_reviews', 'alibaba1688_detail'],
  freeSources: ['USITC HTSUS 2026 + Ch.99', '2026 FBA Fee-Cliff Engine', 'CPSC Recall Index & US Listing Linter', 'Max-FOB Reverse Solver'],
  description:
    'Live multi-source Amazon ASIN sourcing verdict fusing Monid product, BuyBox offers, optional reviews/1688 quotes with 2026 FBA fee cliffs, USITC tariffs, CPSC/listing compliance, and max allowable FOB.',
  inputExample: {
    asin: 'B0F3PQHWTZ',
    amazon_domain: 'amazon.com',
    origin_country: 'CN',
    quantity: 500,
    target_margin_pct: 25,
    include_reviews: false,
  },
  inputSchema: R01InputSchema,
  outputSchema: R01OutputSchema,
  discoverability: {
    slug: 'amazon-asin-profit-compliance',
    mcpName: 'analyze_amazon_asin_profit_compliance',
    useWhen:
      'Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB.',
    minimumInput: 'Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews).',
    valueAndOutput:
      'Returns max FOB. Test orders need package data, confirmed FOB, 10-digit HTS and target margins under stress.',
    scopeBoundary: 'Does not guess live data; $0 HTTP 503 on feed outage.',
    studioRouting: 'For eBay comps use price_collectible_live_market_bid; for company KYB use audit_company_live_due_diligence.',
    llmsRoutingTask: 'Live Amazon ASIN sourcing audit: BuyBox offers, 2026 FBA fee cliff, US tariff stack, compliance & max FOB',
    registryTitle: 'Amazon ASIN Live Profit, FBA Cliff & Compliance Audit | UnitCostLab',
    registryDescription: 'Fuse live Amazon ASIN offers, 2026 FBA cliffs, US tariffs & compliance into max FOB ($0.20/call).',
  },
  async execute(runtime, input) {
    const started = performance.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: 0.015,
    });

    // The offers API calls the marketplace hostname "region".
    const region = input.amazon_domain;
    const delivery = AMAZON_STOREFRONT_DELIVERY[input.amazon_domain];

    // Stage 1: Parallel live Monid ingredient acquisition
    const [productRes, offersRes, reviewsRes, quote1688Res] = await Promise.all([
      scope.callMonid(
        'amazon_product',
        { asin: input.asin, amazon_domain: input.amazon_domain, ...(delivery ?? {}) },
        { required: true },
      ),
      scope.callMonid(
        'amazon_offers',
        { product: input.asin, region, page: 1 },
        { required: false },
      ),
      input.include_reviews
        ? scope.callMonid('amazon_reviews', { product: input.asin, limit: 15 }, { required: false })
        : Promise.resolve(null),
      input.alibaba_1688_url
        ? scope.callMonid('alibaba1688_detail', { url: input.alibaba_1688_url }, { required: false })
        : Promise.resolve(null),
    ]);

    const payload = asRecord(productRes?.value);
    const productRoot = asRecord(payload?.product) ?? asRecord(payload?.product_results) ?? payload;
    if (!productRoot) {
      throw new RecipeUpstreamError('Amazon product payload did not contain structured product details.');
    }

    const search = asRecord(payload?.search_parameters);
    const offerData = asRecord(offersRes?.value);
    const offerInner = asRecord(offerData?.data);
    const ids = [productRoot.asin, payload?.asin, search?.asin].filter(id => id != null);
    const offerAsin = offerData?.asin ?? offerInner?.asin ?? asRecord(offerData?.search_parameters)?.asin;
    if (!ids.length || [...ids, offerAsin].some(id => id != null &&
        (typeof id !== 'string' || id.trim().toUpperCase() !== input.asin)) ||
        (search?.amazon_domain != null && search.amazon_domain !== input.amazon_domain)) {
      throw new RecipeUpstreamError('Could not verify the requested Amazon product and marketplace.');
    }
    const title = pickString(productRoot, ['title', 'name', 'product_title']);
    const assumeUsd = input.amazon_domain === 'amazon.com';
    const currency = productRoot.currency ?? productRoot.currency_code ?? payload?.currency;
    const buybox = asRecord(productRoot.buybox_winner);
    const retailPrice = parseUsdNumber(productRoot.price ?? productRoot.current_price ?? buybox?.price,
      currency ?? buybox?.currency, assumeUsd);
    if (!title || retailPrice === null || retailPrice <= 0) {
      throw new RecipeUpstreamError(`Unable to verify live title and retail price for ASIN ${input.asin}.`);
    }

    const brand = pickString(productRoot, ['brand', 'manufacturer']) ?? pickString(asRecord(productRoot.brand), ['name']);
    const categories = asArray(productRoot.categories)
      .map((c) => (typeof c === 'string' ? c : pickString(asRecord(c), ['name', 'title'])))
      .filter(Boolean) as string[];
    const category = pickString(productRoot, ['category', 'department']) ?? categories[0] ?? null;
    const rating = parseAnyNumber(productRoot.rating ?? productRoot.stars);
    const reviewCountSource =
      productRoot.ratings_total ??
      productRoot.reviews_count ??
      productRoot.review_count ??
      (typeof productRoot.reviews === 'number' || typeof productRoot.reviews === 'string' ? productRoot.reviews : undefined);
    const reviewCountRaw = parseAnyNumber(reviewCountSource);
    const reviewCount = reviewCountRaw !== null ? Math.max(0, Math.round(reviewCountRaw)) : null;

    // Parse live offers (supports canonical AnyAPI data.buyBox + data.items[] and legacy offers[])
    const offerBuyBox = asRecord(offerInner?.buyBox ?? offerData?.buyBox ?? offerData?.buy_box);
    const offerRows =
      offerData?.offers ??
      offerData?.sellers ??
      offerInner?.offers ??
      offerInner?.items ??
      offerData?.items ??
      offerData?.data ??
      offersRes?.value;
    if (!Array.isArray(offerRows) && !offerBuyBox) {
      throw new RecipeUpstreamError('Missing Amazon seller offers evidence.');
    }
    const rawOffersList = Array.isArray(offerRows) ? asArray(offerRows) : [];
    const offersList: unknown[] = [...rawOffersList];
    if (offerBuyBox) {
      const bbSeller = pickString(offerBuyBox, ['sellerName', 'seller_name', 'merchant_name', 'seller'])?.toLowerCase();
      const bbPrice = parseUsdNumber(
        offerBuyBox.price ?? offerBuyBox.total_price ?? offerBuyBox.landing_price,
        offerBuyBox.currency ?? offerBuyBox.currency_code ?? offerInner?.currency ?? offerData?.currency,
        assumeUsd,
      );
      const alreadyListed = rawOffersList.some((row) => {
        const rec = asRecord(row);
        if (!rec) return false;
        const rSeller = pickString(rec, ['sellerName', 'seller_name', 'merchant', 'seller'])?.toLowerCase();
        const rPrice = parseUsdNumber(
          rec.price ?? rec.total_price ?? rec.landing_price,
          rec.currency ?? rec.currency_code ?? offerInner?.currency ?? offerData?.currency,
          assumeUsd,
        );
        return Boolean(bbSeller && rSeller === bbSeller && bbPrice !== null && rPrice === bbPrice);
      });
      if (!alreadyListed) {
        offersList.unshift({ ...offerBuyBox, isBuyBox: true });
      }
    }

    let lowestOffer: number | null = null;
    let fbaSellers = 0;
    let buyboxSeller =
      pickString(offerBuyBox, ['sellerName', 'seller_name', 'merchant_name', 'seller']) ??
      pickString(asRecord(productRoot.buybox_winner)?.fulfillment as Record<string, unknown> | null, ['seller_name']) ??
      pickString(asRecord(productRoot.buybox_winner), ['seller_name', 'merchant_name']) ??
      pickString(productRoot, ['seller', 'sold_by']);

    for (const rawOffer of offersList) {
      const o = asRecord(rawOffer);
      if (!o) continue;
      if (o.asin != null && String(o.asin).trim().toUpperCase() !== input.asin)
        throw new RecipeUpstreamError('Seller offer belongs to a different ASIN.');
      const p = parseUsdNumber(o.price ?? o.total_price ?? o.landing_price,
        o.currency ?? o.currency_code ?? offerInner?.currency ?? offerData?.currency, assumeUsd);
      if (p !== null && p > 0 && (lowestOffer === null || p < lowestOffer)) lowestOffer = round2(p);
      const isFba =
        o.is_fba === true ||
        o.fulfilledByAmazon === true ||
        o.is_prime === true ||
        o.isPrime === true ||
        /amazon|fba/i.test(pickString(o, ['fulfillment', 'fulfilled_by', 'shipsFrom', 'ships_from', 'delivery_type']) ?? '');
      if (isFba) fbaSellers += 1;
      if (
        !buyboxSeller &&
        (o.is_buybox === true || o.is_buy_box_winner === true || o.is_buybox_winner === true || o.isBuyBox === true)
      ) {
        buyboxSeller = pickString(o, ['sellerName', 'seller_name', 'merchant', 'seller']);
      }
    }
    const buyboxIsAmazon = Boolean(buyboxSeller && /\bamazon\b/i.test(buyboxSeller));

    const coverageGaps: string[] = [];
    if (offersList.length && lowestOffer === null) coverageGaps.push('No seller offer had a verified USD price.');

    // Stage 2: Fuse with 2026 FBA packaging cliff engine
    const dims = parseDimensionsAndWeight(productRoot);
    if (!dims.liveParsed) coverageGaps.push('Missing or unsupported package measurements. Estimated FBA fee only.');
    const packaging = (offsetIn: number) => runtime.packagingCliffService.evaluate({
      length_in: Math.min(130, dims.lengthIn + offsetIn),
      width_in: Math.min(130, dims.widthIn + offsetIn),
      height_in: Math.min(130, dims.heightIn + offsetIn),
      unit_weight_lb: dims.weightLb,
      channels: ['amazon_fba_us'],
      unit_price_usd: retailPrice,
      zone: '5_6',
      annual_units: Math.max(100, input.quantity * 4),
      tolerance_mm: 2,
      carton_change_usd_per_unit: 0,
      tooling_cost_usd: 0,
      include_fba_fuel_surcharge: true,
      is_peak_season: false,
    });
    scope.recordSource({
      source: 'unitcostlab:packaging_fee_cliff_2026',
      kind: 'local_rules',
      status: 'OK',
      cost_usd: 0,
    });
    const fbaChannel = packaging(0).output.channels[0];
    const fbaFeeUsd = round2(fbaChannel?.current_fee_usd ?? 5.5);
    // Check the upper edge of the same 2 mm carton tolerance used by the packaging engine.
    const upperFee = dims.liveParsed ? packaging(2 / 25.4).output.channels[0]?.current_fee_usd : undefined;
    const fbaTrimSavings = round2(fbaChannel?.savings_per_unit_usd ?? 0);

    // Stage 3: Fuse with US compliance guard (listing copy + CPSC local index)
    const bullets = asArray(productRoot.feature_bullets ?? productRoot.bullet_points ?? productRoot.bullets)
      .filter((x): x is string => typeof x === 'string')
      .slice(0, 6);
    const complianceRes = await runtime.complianceGuardService.check({
      product_description: truncateStr(`${title} ${category ?? ''}`.trim(), 380),
      hts_code: input.hts_code,
      listing_title: truncateStr(title, 200),
      bullet_points: bullets.map((b) => truncateStr(b, 200)),
      origin_country: input.origin_country,
      sales_channel: 'amazon_us',
      target_audience: /\b(kid|kids|child|children|toddler|baby|infant|toy)\b/i.test(title)
        ? 'children_under_12'
        : 'general',
      target_states: ['CA'],
      include_cpsc_recalls: false,
      material_flags: [],
      bom_materials: [],
      change_evidence: [],
      pga_mode: 'full',
      pga_fields: [],
    });
    scope.recordSource({
      source: 'unitcostlab:us_compliance_guard_2026',
      kind: 'local_rules',
      status: 'OK',
      cost_usd: 0,
    });

    // Stage 4: Fuse with USITC 2026 tariff stack (HTS supplied or resolved via title)
    const resolvedHts = input.hts_code ?? complianceRes.output.resolved_hts.hts_code ?? undefined;
    let effectiveDutyPct = input.origin_country === 'CN' ? 32.5 : 10;
    let landedDutyBasis = 'fallback_cn_us_baseline_estimate';
    let htsUsed: string | null = resolvedHts ?? null;
    let upperDutyPct: number | null = null;

    const quote1688Usd = quote1688Res ? extract1688UnitUsd(quote1688Res.value) : null;
    const quotedFobUsd = input.unit_fob_usd ?? quote1688Usd;
    const quotedFobSource: 'CALLER_INPUT' | 'MONID_1688_LIVE' | 'NONE' =
      input.unit_fob_usd !== undefined ? 'CALLER_INPUT' : quote1688Usd !== null ? 'MONID_1688_LIVE' : 'NONE';
    if (input.alibaba_1688_url && quote1688Usd === null) {
      coverageGaps.push('1688 product detail did not expose a parseable CNY tier price.');
    }
    if (quotedFobSource === 'MONID_1688_LIVE')
      coverageGaps.push('1688 listing is a price indication. Confirm unit FOB, quantity tier and currency before buying.');
    if (!assumeUsd) coverageGaps.push('US duty and FBA model only. Confirm local fees before buying outside Amazon US.');

    try {
      const probeFob = quotedFobUsd ?? Math.max(1, round2(retailPrice * 0.22));
      const landed = await runtime.landedCostService.calculate({
        hts_code: resolvedHts,
        product_description: resolvedHts ? undefined : truncateStr(title, 180),
        origin_country: input.origin_country,
        destination_country: 'US',
        unit_fob_usd: probeFob,
        quantity: input.quantity,
        shipping_mode: 'ocean_lcl',
        target_audience: 'general',
        material_flags: [],
        include_cpsc_recalls: false,
        include_trade_remedy_radar: false,
        compare_shipping: false,
      });
      effectiveDutyPct = landed.output.duty_stack.effective_total_duty_pct;
      htsUsed = landed.output.classification.hts_code;
      // R01 models freight separately. Any unresolved tariff warning still prevents a buy.
      const tariffWarnings = landed.output.meta.warnings.filter(warning => warning !== 'FREIGHT_MISSING');
      if (tariffWarnings.length) coverageGaps.push('Tariff review: ' + tariffWarnings.slice(0, 3).join(', '));
      if (input.hts_code?.replaceAll('.', '').length === 10 &&
          input.hts_code.replaceAll('.', '') === htsUsed.replaceAll('.', '') &&
          landed.output.meta.execution_mode === 'deterministic_hts' && tariffWarnings.length === 0 &&
          !landed.output.duty_stack.specific_duty_note) {
        upperDutyPct = effectiveDutyPct + (landed.output.duty_stack.section_301_exclusion?.rate_pct ?? 0);
      }
      landedDutyBasis = `USITC ${runtime.htsStore.meta.releaseName} (${htsUsed})`;
      scope.recordSource({
        source: `usitc:${runtime.htsStore.meta.releaseName}`,
        kind: 'local_rules',
        status: 'OK',
        cost_usd: 0,
      });
    } catch {
      coverageGaps.push('Exact 10-digit HTS could not be uniquely classified from title; tariff uses conservative CN/US baseline.');
    }

    // Stage 5: Reverse-solve max allowable FOB using unit-normalized live price + live FBA fee + tariff stack
    const packUnits = input.pack_units ?? 1;
    const unitRetailPrice = round2(retailPrice / packUnits);
    const fbaFeePerUnit = round2(fbaFeeUsd / packUnits);
    const estOceanFreightPerUnit = round2(Math.max(0.65, dims.weightLb * 0.75) / packUnits);
    const otherVarPerUnit = round2(0.35 / packUnits);
    const maxFobRes = runtime.maxFobReverseCalcService.evaluate({
      retail_price_usd: unitRetailPrice,
      target_net_margin_pct: input.target_margin_pct,
      quantity: input.quantity,
      origin_country: input.origin_country,
      material_flags: [],
      duty_rate_pct: effectiveDutyPct,
      chapter99_applies: false,
      shipping_mode: 'ocean_lcl',
      freight_per_unit_usd: estOceanFreightPerUnit,
      platform_referral_fee_pct: input.referral_fee_pct,
      fulfillment_fee_usd: fbaFeePerUnit,
      target_acos_pct: 12,
      returns_allowance_pct: 3,
      other_variable_cost_usd: otherVarPerUnit,
      supplier_quotes: quotedFobUsd ? [{ moq: input.quantity, quoted_fob_usd: quotedFobUsd, label: quotedFobSource }] : [],
    });
    const maxAllowableFob = round2(Math.max(0, maxFobRes.output.max_fob_result.max_unit_fob_usd));
    const fobHeadroom = quotedFobUsd !== null ? round2(maxAllowableFob - quotedFobUsd) : null;
    const estMarginPct =
      quotedFobUsd !== null && maxFobRes.output.quote_tier_comparisons[0]
        ? round2(maxFobRes.output.quote_tier_comparisons[0].projected_net_margin_pct)
        : null;

    // Deterministic reverse-solving boundaries & 3-scenario stress test (zero upstream cost)
    const dutyMult = 1 + effectiveDutyPct / 100;
    const baseVarRatio = (input.referral_fee_pct + 12 + 3) / 100;
    const targetMarginRatio = input.target_margin_pct / 100;
    const fobBasisForBounds = quotedFobUsd ?? maxAllowableFob;
    const maxTolerableFreightPerUnit = round2(
      Math.max(0, unitRetailPrice * (1 - baseVarRatio) - fbaFeePerUnit - otherVarPerUnit - fobBasisForBounds * dutyMult),
    );
    const breakevenRetailPrice = quotedFobUsd !== null
      ? round2((quotedFobUsd * dutyMult + estOceanFreightPerUnit + fbaFeePerUnit + otherVarPerUnit) / Math.max(0.05, 1 - baseVarRatio))
      : null;

    const feeAndDutyKnown = upperDutyPct !== null && upperFee !== undefined && !!fbaChannel && assumeUsd;
    const stressFee = Math.max(upperFee ?? fbaFeeUsd, fbaFeeUsd) / packUnits;
    const stressDutyMult = 1 + (upperDutyPct ?? effectiveDutyPct) / 100;
    if (!feeAndDutyKnown) coverageGaps.push('Confirm package measurements, exact 10-digit HTS and duty before ordering. FOB ceilings are indicative.');
    if (quotedFobUsd === null) coverageGaps.push('No verified quote. Obtain a unit FOB price before a test order.');
    const evalScenario = (scenario: string, scPrice: number, scFreight: number, scVarRatio: number) => {
      const scMaxFob = round2(
        Math.max(0, (scPrice * (1 - scVarRatio - targetMarginRatio) - stressFee - scFreight - otherVarPerUnit) / stressDutyMult),
      );
      const scMargin = quotedFobUsd !== null && scPrice > 0
        ? ((scPrice * (1 - scVarRatio) - stressFee - scFreight - otherVarPerUnit - quotedFobUsd * stressDutyMult) / scPrice) * 100
        : null;
      return {
        scenario,
        max_fob_usd: scMaxFob,
        net_margin_pct: scMargin === null ? null : round2(scMargin),
        viable: feeAndDutyKnown && quotedFobSource === 'CALLER_INPUT' && scMargin !== null && scMargin >= input.target_margin_pct,
      };
    };
    const stressScenarios = [
      evalScenario('price_minus_10pct', round2(unitRetailPrice * 0.9), estOceanFreightPerUnit, baseVarRatio),
      evalScenario('freight_plus_20pct', unitRetailPrice, round2(estOceanFreightPerUnit * 1.2), baseVarRatio),
      evalScenario('returns_2x', unitRetailPrice, estOceanFreightPerUnit, baseVarRatio + 0.03),
    ];
    const priceDrop = Math.max(0, maxAllowableFob - stressScenarios[0]!.max_fob_usd);
    const freightDrop = Math.max(0, maxAllowableFob - stressScenarios[1]!.max_fob_usd);
    const returnDrop = Math.max(0, maxAllowableFob - stressScenarios[2]!.max_fob_usd);
    const fbaAndReferralRatio = unitRetailPrice > 0 ? fbaFeePerUnit / unitRetailPrice + input.referral_fee_pct / 100 : 0;
    const topSensitivityDriver: 'retail_price' | 'freight_and_duty' | 'fba_and_fees' | 'return_rate' =
      fbaAndReferralRatio >= 0.45 && priceDrop <= freightDrop
        ? 'fba_and_fees'
        : priceDrop >= freightDrop && priceDrop >= returnDrop
          ? 'retail_price'
          : freightDrop >= returnDrop
            ? 'freight_and_duty'
            : 'return_rate';

    // Stage 6: Compliance + Review Pain Synthesis
    const violationCodes = complianceRes.output.listing_copy_audit.violations.map((v) => v.code).slice(0, 8);
    const mandatoryDocCodes = complianceRes.output.mandatory_documents.map((d) => d.code).slice(0, 8);
    const recallHits = complianceRes.output.recall_screening.matches_count ?? 0;
    const reviewPains = reviewsRes ? clusterReviewPains(reviewsRes.value) : [];

    const hasHighCompliance =
      recallHits > 0 ||
      complianceRes.output.listing_copy_audit.violations.some((v) => v.severity === 'HIGH') ||
      complianceRes.output.risk_level === 'HIGH';
    const riskLevel: 'HIGH' | 'MEDIUM' | 'LOW' = hasHighCompliance
      ? 'HIGH'
      : violationCodes.length > 0 || mandatoryDocCodes.length > 0
        ? 'MEDIUM'
        : 'LOW';

    let verdict: z.output<typeof R01OutputSchema>['verdict'];
    if (hasHighCompliance) {
      verdict = 'COMPLIANCE_HOLD';
    } else if (maxAllowableFob <= 0.5 || (estMarginPct !== null && estMarginPct < 5)) {
      verdict = 'AVOID_THIN_OR_NEGATIVE_MARGIN';
    } else if (
      !stressScenarios.every(s => s.viable) || lowestOffer === null ||
      fobHeadroom === null || fobHeadroom < 0 ||
      estMarginPct === null || estMarginPct < input.target_margin_pct ||
      fbaTrimSavings >= 0.5 ||
      buyboxIsAmazon
    ) {
      verdict = 'NEGOTIATE_FOB_OR_TRIM_BOX';
    } else {
      verdict = 'BUY_TEST_VIABLE';
    }

    const summary = truncateStr(
      `ASIN ${input.asin} retails at $${retailPrice.toFixed(2)} (${fbaChannel?.current_tier ?? 'FBA'} fee $${fbaFeeUsd.toFixed(2)}, est. duty ${effectiveDutyPct.toFixed(1)}%). Max FOB for ${input.target_margin_pct}% margin is $${maxAllowableFob.toFixed(2)}${quotedFobUsd !== null ? ` vs quoted $${quotedFobUsd.toFixed(2)}` : ''}. Risk: ${riskLevel}.`,
      260,
    );

    const output: z.output<typeof R01OutputSchema> = {
      verdict,
      summary,
      market_snapshot: {
        asin: input.asin,
        amazon_domain: input.amazon_domain,
        title: truncateStr(title, 140),
        brand: brand ? truncateStr(brand, 60) : null,
        category: category ? truncateStr(category, 60) : null,
        retail_price_usd: round2(retailPrice),
        rating: rating !== null ? round2(rating) : null,
        review_count: reviewCount,
        buybox_seller: buyboxSeller ? truncateStr(buyboxSeller, 60) : null,
        buybox_is_amazon: buyboxIsAmazon,
        active_offers_count: offersRes ? offersList.length : null,
        fba_sellers_count: offersRes ? fbaSellers : null,
        lowest_offer_usd: lowestOffer,
      },
      economics: {
        fba_size_tier: fbaChannel?.current_tier ?? null,
        fba_fee_usd: fbaFeeUsd,
        fba_trim_savings_per_unit_usd: fbaTrimSavings,
        dimensions_source: dims.liveParsed ? 'LIVE_AMAZON_PARSED' : 'FALLBACK_STANDARD_ASSUMPTION',
        hts_code: htsUsed,
        effective_duty_pct: round2(effectiveDutyPct),
        landed_duty_basis: landedDutyBasis,
        max_allowable_fob_usd: maxAllowableFob,
        quoted_fob_usd: quotedFobUsd !== null ? round2(quotedFobUsd) : null,
        quoted_fob_source: quotedFobSource,
        fob_headroom_usd: fobHeadroom,
        estimated_net_margin_pct: estMarginPct,
        unit_retail_price_usd: unitRetailPrice,
      },
      decision_boundaries: {
        stress_fba_fee_per_pack_usd: upperFee === undefined ? null : Math.max(fbaFeeUsd, upperFee),
        stress_duty_pct: upperDutyPct,
        max_allowable_fob_usd: maxAllowableFob,
        max_tolerable_freight_per_unit_usd: maxTolerableFreightPerUnit,
        breakeven_retail_price_usd: breakevenRetailPrice,
        top_sensitivity_driver: topSensitivityDriver,
      },
      stress_scenarios: stressScenarios,
      compliance_and_risk: {
        risk_level: riskLevel,
        listing_violation_codes: violationCodes,
        mandatory_document_codes: mandatoryDocCodes,
        cpsc_recall_hits: recallHits,
        review_pain_themes: reviewPains,
      },
      coverage_gaps: coverageGaps.slice(0, 8),
      sources: [...scope.receipts],
      meta: {
        recipe_id: 'R01',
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

    const validated = R01OutputSchema.parse(output);
    const responseBytes = Buffer.byteLength(JSON.stringify(validated), 'utf8');
    return { output: validated, upstreamCostUsd: scope.upstreamCostUsd, responseBytes };
  },
});
