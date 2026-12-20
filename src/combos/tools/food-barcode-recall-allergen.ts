import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const InputBaseSchema = z.object({
  barcode: z
    .string()
    .regex(/^\d{8,14}$/, 'Barcode must be 8-14 digits (EAN-8, UPC-A, EAN-13, or GTIN-14)')
    .describe('Food product barcode (UPC/EAN/GTIN)'),
  listing_text: z
    .string()
    .max(4000)
    .optional()
    .describe('Optional storefront listing title + description to check for omitted allergens'),
  brand_override: z
    .string()
    .max(100)
    .optional()
    .describe('Optional brand name to include in openFDA Food Enforcement recall screening'),
  lot_code: z
    .string()
    .max(80)
    .optional()
    .describe('Optional physical package lot/batch code to compare against FDA recall code_info'),
});

export const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  milk: ['milk', 'dairy', 'whey', 'casein', 'lactose', 'butter', 'cheese', 'cream', '牛奶', '乳制品'],
  soybeans: ['soy', 'soya', 'soybean', 'lecithin', '大豆', '黄豆'],
  nuts: ['tree nut', 'hazelnut', 'almond', 'walnut', 'cashew', 'pecan', 'pistachio', 'macadamia', '坚果', '榛子', '杏仁'],
  peanuts: ['peanut', 'groundnut', '花生'],
  gluten: ['gluten', 'wheat', 'barley', 'rye', 'oat', '麸质', '小麦'],
  eggs: ['egg', 'albumin', '蛋'],
  fish: ['fish', 'anchovy', 'cod', 'salmon', 'tuna', '鱼'],
  crustaceans: ['crustacean', 'shrimp', 'crab', 'lobster', 'prawn', '甲壳', '虾', '蟹'],
  sesame: ['sesame', 'tahini', '芝麻'],
  mustard: ['mustard', '芥末'],
  celery: ['celery', '芹菜'],
  sulphites: ['sulphite', 'sulfite', 'sulfur dioxide', '亚硫酸盐'],
};

export function normalizeAllergenTag(tag: string): string {
  return tag.replace(/^[a-z]{2}:/i, '').replace(/-/g, ' ').trim().toLowerCase();
}

function allergenMentionedInText(allergenKey: string, textLower: string): boolean {
  const synonyms = ALLERGEN_SYNONYMS[allergenKey] ?? [allergenKey];
  return synonyms.some((syn) => textLower.includes(syn));
}

export const foodBarcodeRecallAllergenTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'food-barcode-recall-allergen',
  routePath: '/v1/combos/food-barcode-recall-allergen',
  mcpName: 'food_barcode_recall_allergen',
  title: 'Food Barcode Allergen Gap & openFDA Enforcement Recall Screener',
  titleZh: '食品条码过敏原漏标比对与 openFDA 官方召回核查',
  group: 'trust-compliance-risk',
  breadth: 'VERTICAL',
  operator: 'R1_TRUTH_VS_CLAIM',
  entityKey: 'food_barcode',
  creditsPerCall: 5,
  priceUsd: 0.05,
  upstreamCostCapUsd: 0.005,
  latencyTarget: '500-2000ms',
  openWorldHint: true,
  description:
    'Looks up barcode allergens on Open Food Facts, checks caller storefront copy for omitted allergens, and queries openFDA Food Enforcement recalls by UPC/brand to surface Class I/II recalls and lot-verification steps.',
  cognitiveGap:
    'E-commerce food listings routinely drop allergen tags present on the physical barcode and miss active FDA brand/UPC recalls.',
  sourcesSummary: ['Open Food Facts API v2 ($0)', 'openFDA Food Enforcement Recalls API ($0)'],
  tags: ['food', 'barcode', 'allergen', 'openfda', 'recall', 'grocery', 'catalog-qa'],
  searchKeywords: ['food', 'barcode', 'ean', 'upc', 'allergen', 'fda', 'recall', 'grocery', '食品', '条码', '过敏原', '召回', '批号'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    barcode: '3017620422003',
    listing_text: 'Hazelnut cocoa spread 400g breakfast jar',
  },
  outputExample: {
    barcode: '3017620422003',
    verdict: 'OMITTED_ALLERGEN_IN_LISTING',
    missing_allergens_from_listing: ['milk', 'soybeans'],
  },
  scenarios: [
    {
      taskSlug: 'audit-food-listing-allergens-and-fda-recalls',
      title: 'Check food barcode for omitted storefront allergens and openFDA recalls',
      searchIntentQuery: 'check food barcode allergens against listing and openFDA recalls',
      summary: 'Catches missing allergen disclosures on grocery listings and screens active openFDA food recalls.',
      payload: {
        barcode: '3017620422003',
        listing_text: 'Hazelnut cocoa spread 400g breakfast jar',
      },
    },
  ],
  async execute(input, ctx) {
    const offUrl = `https://world.openfoodfacts.org/api/v2/product/${input.barcode}.json?fields=code,product_name,brands,allergens_tags,traces_tags,quantity`;
    const offRes = await ctx.fetchJson(offUrl, {
      cacheKey: `combo:off:${input.barcode}`,
      cacheTtlMs: 6 * 60 * 60 * 1000,
    });

    if (!offRes.ok && offRes.status !== 404) {
      throw new ComboUpstreamError('OPENFOODFACTS_UNAVAILABLE', `Open Food Facts lookup failed (${offRes.error}). Zero charge applied.`);
    }

    const offData = offRes.ok
      ? (offRes.data as {
          status?: number;
          product?: {
            product_name?: string;
            brands?: string;
            allergens_tags?: string[];
            traces_tags?: string[];
            quantity?: string;
          };
        })
      : null;

    const productFound = offData?.status === 1 && Boolean(offData.product);
    const productName = offData?.product?.product_name?.trim() || null;
    const brands = input.brand_override?.trim() || offData?.product?.brands?.split(',')[0]?.trim() || null;

    const declaredAllergens = Array.from(
      new Set((offData?.product?.allergens_tags ?? []).map(normalizeAllergenTag).filter(Boolean)),
    );
    const traceAllergens = Array.from(
      new Set((offData?.product?.traces_tags ?? []).map(normalizeAllergenTag).filter(Boolean)),
    );

    const listingLower = (input.listing_text ?? '').toLowerCase();
    const missingFromListing = input.listing_text
      ? declaredAllergens.filter((a) => !allergenMentionedInText(a, listingLower))
      : [];

    // Build openFDA Food Enforcement search: barcode exact OR brand match
    const fdaQueries: string[] = [`product_description:"${input.barcode}"`];
    if (brands && brands.length >= 3) {
      const safeBrand = brands.replace(/["\\]/g, '').trim();
      if (safeBrand) {
        fdaQueries.push(`recalling_firm:"${safeBrand}"`);
        fdaQueries.push(`product_description:"${safeBrand}"`);
      }
    }
    const fdaSearch = fdaQueries.join('+OR+');
    const fdaUrl = `https://api.fda.gov/food/enforcement.json?search=${encodeURIComponent(fdaSearch).replace(/%2BOR%2B/g, '+OR+')}&limit=8`;
    const fdaRes = await ctx.fetchJson(fdaUrl, {
      cacheKey: `combo:fda:food:${input.barcode}:${(brands ?? '').toLowerCase()}`,
      cacheTtlMs: 6 * 60 * 60 * 1000,
    });

    const fdaUnavailable = !fdaRes.ok && fdaRes.status !== 404;
    const rawRecalls =
      fdaRes.ok && Array.isArray((fdaRes.data as { results?: unknown[] })?.results)
        ? ((fdaRes.data as { results: Array<Record<string, unknown>> }).results)
        : [];

    const lotLower = input.lot_code?.trim().toLowerCase() ?? '';
    const recalls = rawRecalls.slice(0, 6).map((r) => {
      const codeInfo = String(r.code_info ?? '');
      const desc = String(r.product_description ?? '');
      const barcodeInDesc = desc.includes(input.barcode);
      const lotMatched = Boolean(lotLower && codeInfo.toLowerCase().includes(lotLower));
      return {
        recall_number: String(r.recall_number ?? ''),
        status: String(r.status ?? ''),
        classification: String(r.classification ?? ''),
        report_date: String(r.report_date ?? ''),
        recalling_firm: String(r.recalling_firm ?? '').slice(0, 120),
        reason_short: String(r.reason_for_recall ?? '').slice(0, 220),
        barcode_explicitly_in_fda_notice: barcodeInDesc,
        lot_code_matched: lotLower ? lotMatched : null,
        code_info_excerpt: codeInfo.slice(0, 180),
      };
    });

    const hasOngoingOrDirectRecall = recalls.some(
      (r) => r.barcode_explicitly_in_fda_notice || r.lot_code_matched === true || /ongoing/i.test(r.status),
    );

    let verdict:
      | 'RECALL_AND_ALLERGEN_GAP_REVIEW'
      | 'VERIFY_FDA_RECALL_LOT_CODE'
      | 'OMITTED_ALLERGEN_IN_LISTING'
      | 'BARCODE_NOT_IN_OPENFOODFACTS'
      | 'CATALOG_MATCH_NO_GAP_SEEN';

    if (hasOngoingOrDirectRecall && missingFromListing.length > 0) {
      verdict = 'RECALL_AND_ALLERGEN_GAP_REVIEW';
    } else if (hasOngoingOrDirectRecall) {
      verdict = 'VERIFY_FDA_RECALL_LOT_CODE';
    } else if (missingFromListing.length > 0) {
      verdict = 'OMITTED_ALLERGEN_IN_LISTING';
    } else if (!productFound) {
      verdict = 'BARCODE_NOT_IN_OPENFOODFACTS';
    } else {
      verdict = 'CATALOG_MATCH_NO_GAP_SEEN';
    }

    const output = {
      barcode: input.barcode,
      verdict,
      openfoodfacts_found: productFound,
      product_name: productName,
      brand: brands,
      quantity: offData?.product?.quantity ?? null,
      declared_allergens: declaredAllergens,
      trace_allergens: traceAllergens,
      missing_allergens_from_listing: missingFromListing,
      openfda_status: fdaUnavailable ? 'UNAVAILABLE' : 'CHECKED',
      openfda_recall_candidates_count: recalls.length,
      openfda_recall_candidates: recalls,
      lot_verification_questions:
        recalls.length > 0 && !input.lot_code
          ? ['Inspect physical package lot/best-by code and compare against code_info_excerpt before clearing or pulling stock.']
          : [],
      refusal_boundary:
        'Catalog QA aid only — NOT medical or personal allergy safety advice. Open Food Facts is crowd-verified; without a physical lot code, brand-level FDA recall hits cannot confirm or clear a specific jar/pack.',
      meta: {
        operator: 'R1_TRUTH_VS_CLAIM',
        upstream_cost_usd: 0,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: measureJsonBytes(output),
    };
  },
};
