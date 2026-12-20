import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.18;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  city_state: z.string().trim().min(3).max(80)
    .describe('Target US city and state for commercial retail site selection (e.g. "Austin, TX").'),
  state_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Two-letter US state code.')
    .describe('Two-letter US state postal code for Crexi commercial comparables (e.g. "TX").'),
  retail_category: z.string().trim().min(2).max(60).default('retail')
    .describe('Business concept or retail category for local competition checks (e.g. "specialty coffee", "pilates studio").'),
  crexi_listing_url_or_id: z.string().trim().min(4).max(240).optional()
    .describe('Optional Crexi numeric property ID or /properties/<ID> URL for direct commercial subject lookup.'),
  annual_rent_usd: z.number().min(6000).max(10_000_000).optional()
    .describe('Optional quoted annual NNN/base lease cost in USD to test rent-to-income & breakeven load.'),
  sqft: z.number().min(100).max(500_000).optional()
    .describe('Optional retail space size in square feet to compute $/sqft rent vs local Crexi comps.'),
  iqair_state_slug: z.string().trim().min(2).max(60).optional()
    .describe('Optional IQAir state slug (e.g. "texas") for foot-traffic environmental quality check.'),
  iqair_city_slug: z.string().trim().min(2).max(60).optional()
    .describe('Optional IQAir city slug (e.g. "austin") paired with iqair_state_slug.'),
  google_maps_place_id: z.string().trim().min(4).max(160).optional()
    .describe('Optional Google Maps place ID or URL of a nearby anchor/competitor storefront to audit local review volume and average rating.'),
});

const outputSchema = z.object({
  verdict: z.enum(['STRONG_SITE', 'NEGOTIATE_LEASE', 'HIGH_RENT_RISK', 'WEAK_DEMAND', 'LIMITED_EVIDENCE']),
  location: z.string(),
  site_score_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  commercial_comps: z.object({
    crexi_listings_sampled: z.number().int(),
    median_asking_price_usd: z.number().nullable(),
    median_rent_per_sqft_yr: z.number().nullable(),
    median_sqft: z.number().nullable(),
    subject_price_usd: z.number().nullable(),
    subject_rent_per_sqft_yr: z.number().nullable(),
    opportunity_zone_listings: z.number().int(),
  }),
  demographics_and_area: z.object({
    median_household_income_usd: z.number().nullable(),
    population_estimate: z.number().int().nullable(),
    zillow_typical_home_value_usd: z.number().nullable(),
    zillow_typical_rent_usd: z.number().nullable(),
    home_value_yoy_pct: z.number().nullable(),
    aqi_us: z.number().int().nullable(),
  }),
  underwriting: z.object({
    rent_to_median_income_ratio: z.number().nullable(),
    estimated_breakeven_monthly_revenue_usd: z.number().nullable(),
    local_competitor_reviews_sampled: z.number().int(),
    local_avg_rating: z.number().nullable(),
  }),
  decision_boundaries: z.object({
    max_affordable_monthly_rent_usd: z.number().nullable(),
    min_daily_customers_breakeven: z.number().int().nullable(),
    max_rent_per_sqft_yr: z.number(),
  }).optional(),
  stress_scenarios: z.array(z.object({
    scenario: z.enum(['traffic_minus_20pct', 'rent_plus_15pct', 'ticket_minus_10pct']),
    occupancy_cost_pct: z.number(),
    monthly_sales_needed_usd: z.number(),
    verdict: z.enum(['PASS', 'PRESSURE', 'UNVIABLE']),
  })).max(3).optional(),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function extractCensusNumber(payload: unknown, pattern: RegExp): number | null {
  const rec = asRecord(payload);
  const rawRows = asArray(rec?.raw_data ?? rec?.data ?? rec?.results);
  for (const row of rawRows) {
    const obj = asRecord(row);
    if (!obj) continue;
    for (const [k, v] of Object.entries(obj)) {
      if (pattern.test(k)) {
        const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(n) && n > 0) return n;
      }
    }
  }
  const summary = pickString(rec, ['summary', 'answer', 'text']) ?? '';
  const m = summary.match(new RegExp(`${pattern.source}[^0-9$]{0,40}\\$?([0-9][0-9,]+(?:\\.\\d+)?)`, 'i'));
  if (m?.[1]) {
    const n = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

export const r21 = defineRecipe({
  id: 'R21',
  slug: 'cre-retail-site-selection-score',
  mcpName: 'score_cre_retail_site_selection',
  shortLabel: 'CRE Retail Site Selection',
  title: 'Commercial Retail Site Selection & Demographic Underwriting',
  domain: 'Commercial Real Estate & Retail Expansion',
  audience: 'Franchise operators, retail expansion teams, CRE brokers, and SBA lenders',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 85,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–15s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'commercial-real-estate', 'crexi', 'census', 'zillow'],
  requiredIngredients: ['crexi_search', 'census_query', 'zillow_neighborhood'],
  optionalIngredients: ['crexi_property_detail', 'google_maps_reviews', 'iqair_city', 'homes_for_rent'],
  freeSources: ['Deterministic retail rent-to-revenue (10% occupancy rule) breakeven engine'],
  description: 'Combines Crexi commercial retail listings, US Census ACS household income & population, Zillow neighborhood wealth, Maps competition and IQAir into a site-selection score.',
  inputExample: {
    city_state: 'Austin, TX',
    state_code: 'TX',
    retail_category: 'specialty coffee',
    annual_rent_usd: 96000,
    sqft: 1800,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'cre-retail-site-selection-score',
    mcpName: 'score_cre_retail_site_selection',
    useWhen: 'Use before signing a US commercial retail lease or buying a storefront to score Crexi comps and demographics.',
    minimumInput: 'Requires city_state and state_code (optional annual_rent_usd, sqft).',
    valueAndOutput: 'Fuses Crexi listings, Census income, Zillow wealth and IQAir into a 0-100 site score and breakeven target.',
    scopeBoundary: 'Not for residential flips, zoning law, or non-US leases.',
    llmsRoutingTask: 'Score a US commercial retail location using Crexi comps, Census ACS demographics and Zillow neighborhood wealth',
    registryTitle: 'Commercial Retail Site Selection Underwriter | UnitCostLab',
    registryDescription: 'Crexi × Census × Zillow commercial retail site score & lease breakeven — $0.85/call ($0 on err).',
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

    const [crexiSearch, crexiDetail, censusRes, zillowRes, iqairRes, mapsRes] = await Promise.all([
      scope.callMonid('crexi_search', {
        keyword: input.city_state.split(',')[0]!.trim(),
        state: input.state_code,
        property_types: ['Retail'],
        transaction_type: 'lease',
        limit: 20,
      }),
      input.crexi_listing_url_or_id
        ? scope.callMonid('crexi_property_detail', { url: input.crexi_listing_url_or_id })
        : Promise.resolve(null),
      scope.callMonid('census_query', {
        q: `What are the total population, median household income, and median gross rent in ${input.city_state}?`,
      }),
      scope.callMonid('zillow_neighborhood', { location: input.city_state }),
      input.iqair_city_slug && input.iqair_state_slug
        ? scope.callMonid('iqair_city', {
            country: 'usa',
            state: input.iqair_state_slug,
            city: input.iqair_city_slug,
          })
        : Promise.resolve(null),
      input.google_maps_place_id
        ? scope.callMonid('google_maps_reviews', { place: input.google_maps_place_id, sort: 'newest', limit: 15 })
        : Promise.resolve(null),
    ]);

    const homesFallback = !crexiSearch
      ? await scope.callMonid('homes_for_rent', { location: input.city_state, page: 1 })
      : null;

    const liveOk = [crexiSearch, crexiDetail, censusRes, zillowRes, iqairRes, mapsRes, homesFallback].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live commercial real estate & demographic sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R21 cre-retail-site-selection-score');

    const crexiObj = asRecord(crexiSearch?.value);
    const city = input.city_state.split(',')[0]!.trim().toLowerCase();
    const crexiRows = asArray(crexiObj?.results ?? crexiObj?.listings ?? crexiSearch?.value).slice(0, 20)
      .flatMap(raw => {
        const r = asRecord(raw);
        if (!r || pickString(r, ['city'])?.toLowerCase() !== city ||
            pickString(r, ['state', 'state_code'])?.toUpperCase() !== input.state_code ||
            !/^(for )?lease$/i.test(pickString(r, ['transaction_type', 'listing_type']) ?? '') ||
            !/^retail$/i.test(pickString(r, ['property_type', 'type']) ?? '')) return [];
        const category = pickString(r, ['retail_category', 'subtype']);
        if (category && input.retail_category !== 'retail' && category.toLowerCase() !== input.retail_category.toLowerCase()) return [];
        const annual = pickNumber(r, ['annual_rent_usd', 'annual_rent']);
        const sqft = pickNumber(r, ['area_sqft', 'sqft', 'building_size']);
        const rate = pickNumber(r, ['annual_rent_per_sqft', 'rent_per_sqft_yr', 'asking_rent_psf_yr']) ??
          (annual && sqft && sqft > 0 ? annual / sqft : null);
        return rate !== null && rate > 0 ? [{ ...r, rate }] : [];
      });
    const medianRate = median(crexiRows.map(r => r.rate));
    const homesObj = asRecord(homesFallback?.value);
    const homesRows = asArray(homesObj?.properties ?? homesObj?.listings ?? homesObj?.results ?? homesFallback?.value).slice(0, 20);
    const crexiPrices = crexiRows.map((r) => pickNumber(asRecord(r), ['annual_rent_usd', 'annual_rent'])).filter((v): v is number => v !== null && v > 0);
    const crexiSqfts = crexiRows.map((r) => pickNumber(asRecord(r), ['area_sqft', 'sqft', 'building_size'])).filter((v): v is number => v !== null && v > 50);
    const ozCount = crexiRows.filter((r) => Boolean(asRecord(r)?.in_opportunity_zone)).length;

    const detailObj = asRecord(crexiDetail?.value);
    const subjectPrice = pickNumber(detailObj, ['price', 'asking_price']);
    const rentPerSqft = input.annual_rent_usd && input.sqft ? round2(input.annual_rent_usd / input.sqft) : null;

    const medianIncome = extractCensusNumber(censusRes?.value, /median[_\s]?household[_\s]?income|income/i)
      ?? pickNumber(asRecord(censusRes?.value), ['median_household_income', 'medianIncome']);
    const popRaw = extractCensusNumber(censusRes?.value, /total[_\s]?population|population/i)
      ?? pickNumber(asRecord(censusRes?.value), ['population', 'total_population']);
    const population = popRaw !== null ? Math.round(popRaw) : null;

    const zilObj = asRecord(zillowRes?.value);
    const typicalHome = pickNumber(zilObj, ['typicalHomeValue', 'medianHomeValue', 'zhvi']);
    const typicalRent = pickNumber(zilObj, ['typicalRent', 'medianRent', 'zori']);
    const yoyRaw = pickNumber(zilObj, ['oneYearChange', 'homeValueChange1Yr', 'yoyChange']);
    const homeYoyPct = yoyRaw !== null ? round2(Math.abs(yoyRaw) <= 1 ? yoyRaw * 100 : yoyRaw) : null;

    const iqObj = asRecord(iqairRes?.value);
    const aqiRaw = pickNumber(asRecord(iqObj?.current ?? iqObj), ['aqi', 'aqius', 'aqi_us']);
    const aqi = aqiRaw !== null ? Math.round(aqiRaw) : null;

    const mapsObj = asRecord(mapsRes?.value);
    const mapReviews = asArray(mapsObj?.reviews ?? mapsObj?.results ?? mapsObj?.items ?? mapsRes?.value)
      .slice(0, 20)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null);
    const mapRatings = mapReviews
      .map((r) => pickNumber(r, ['rating', 'stars', 'score']))
      .filter((v): v is number => v !== null && v > 0 && v <= 5);
    const localAvgRating = mapRatings.length
      ? round2(mapRatings.reduce((a, b) => a + b, 0) / mapRatings.length)
      : null;

    const rentToIncome = input.annual_rent_usd && medianIncome ? round2(input.annual_rent_usd / medianIncome) : null;
    // Retail occupancy-cost rule of thumb: sustainable occupancy cost <= 10% of gross sales.
    const breakevenMonthlyRev = input.annual_rent_usd ? round2((input.annual_rent_usd / 0.1) / 12) : null;

    let score = 50;
    if (medianIncome !== null) score += medianIncome >= 90_000 ? 18 : medianIncome >= 70_000 ? 10 : medianIncome < 50_000 ? -12 : 0;
    if (typicalHome !== null) score += typicalHome >= 450_000 ? 10 : typicalHome >= 300_000 ? 5 : -5;
    if (homeYoyPct !== null) score += homeYoyPct >= 2 ? 8 : homeYoyPct < -2 ? -8 : 0;
    if (rentPerSqft !== null) score += rentPerSqft <= 35 ? 10 : rentPerSqft <= 55 ? 2 : -12;
    if (aqi !== null && aqi > 100) score -= 6;
    if (crexiRows.length >= 5) score += 4;
    if (localAvgRating !== null) score += localAvgRating >= 4.4 ? 5 : localAvgRating < 3.5 ? -5 : 0;
    const boundedScore = Math.max(0, Math.min(100, Math.round(score)));

    const riskFlags: string[] = [];
    if (rentPerSqft !== null && rentPerSqft > 60) riskFlags.push(`Quoted retail rent ($${rentPerSqft}/sqft/yr) sits in prime-tier band; verify foot-traffic counts.`);
    if (medianIncome !== null && medianIncome < 55_000) riskFlags.push(`Area median household income ($${Math.round(medianIncome).toLocaleString()}) limits premium-ticket retail pricing power.`);
    if (homeYoyPct !== null && homeYoyPct < -2) riskFlags.push(`Neighborhood home values declined ${homeYoyPct}% YoY — check local vacancy pressure.`);
    if (aqi !== null && aqi > 100) riskFlags.push(`Elevated ambient AQI (${aqi}) can depress outdoor patio/walk-in retail traffic.`);
    if (localAvgRating !== null && localAvgRating < 3.6 && mapReviews.length >= 3) {
      riskFlags.push(`Nearby Google Maps benchmark shows weak customer rating (${localAvgRating}/5 across ${mapReviews.length} reviews) — inspect local street quality or competition.`);
    }

    const hasCommercialOrRentComps = medianRate !== null;
    if (!hasCommercialOrRentComps) {
      riskFlags.push('No comparable commercial unit rents verified; capped verdict below STRONG_SITE until comps are confirmed.');
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'NEGOTIATE_LEASE';
    if (rentPerSqft === null || (medianIncome === null && typicalHome === null && !hasCommercialOrRentComps)) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (boundedScore >= 72 && rentPerSqft <= 55 && medianRate !== null && rentPerSqft <= medianRate) {
      verdict = 'STRONG_SITE';
    } else if (rentPerSqft !== null && rentPerSqft > 65) {
      verdict = 'HIGH_RENT_RISK';
    } else if (boundedScore < 45) {
      verdict = 'WEAK_DEMAND';
    }

    const maxRentPerSqftYr = medianIncome !== null
      ? (medianIncome >= 90_000 ? 55 : medianIncome >= 70_000 ? 45 : 35)
      : 55;
    const maxAffordableMonthlyRentUsd = input.sqft
      ? round2((maxRentPerSqftYr * input.sqft) / 12)
      : (input.annual_rent_usd ? round2(input.annual_rent_usd / 12) : null);
    // Standard specialty-retail / cafe average ticket anchor ($18/customer, 30 operating days/month).
    const minDailyCustomersBreakeven = breakevenMonthlyRev !== null
      ? Math.max(1, Math.ceil(breakevenMonthlyRev / (30 * 18)))
      : null;
    const decisionBoundaries = {
      max_affordable_monthly_rent_usd: maxAffordableMonthlyRentUsd,
      min_daily_customers_breakeven: minDailyCustomersBreakeven,
      max_rent_per_sqft_yr: maxRentPerSqftYr,
    };

    const stressVerdict = (occPct: number): 'PASS' | 'PRESSURE' | 'UNVIABLE' =>
      occPct <= 10.5 ? 'PASS' : occPct <= 12.0 ? 'PRESSURE' : 'UNVIABLE';
    const stressScenarios = input.annual_rent_usd && breakevenMonthlyRev
      ? (() => {
          const monthlyRent = input.annual_rent_usd / 12;
          const baseSales = breakevenMonthlyRev;
          const tOcc = round2((monthlyRent / (baseSales * 0.8)) * 100);
          const rRent = monthlyRent * 1.15;
          const rOcc = round2((rRent / baseSales) * 100);
          const kOcc = round2((monthlyRent / (baseSales * 0.9)) * 100);
          return [
            { scenario: 'traffic_minus_20pct' as const, occupancy_cost_pct: tOcc, monthly_sales_needed_usd: round2(monthlyRent / 0.1), verdict: stressVerdict(tOcc) },
            { scenario: 'rent_plus_15pct' as const, occupancy_cost_pct: rOcc, monthly_sales_needed_usd: round2(rRent / 0.1), verdict: stressVerdict(rOcc) },
            { scenario: 'ticket_minus_10pct' as const, occupancy_cost_pct: kOcc, monthly_sales_needed_usd: round2(monthlyRent / 0.1), verdict: stressVerdict(kOcc) },
          ];
        })()
      : undefined;

    const limitations: string[] = [];
    if (!crexiSearch) {
      limitations.push(
        homesFallback
          ? `Crexi unavailable. Homes.com residential listings (${homesRows.length}) are excluded from commercial rent comparisons.`
          : 'Crexi commercial search unavailable; site score relied on Census ACS and Zillow neighborhood wealth.',
      );
    }
    if (!input.crexi_listing_url_or_id) limitations.push('Pass crexi_listing_url_or_id for subject-specific occupancy & tenancy metadata.');
    if (!input.annual_rent_usd) limitations.push('Pass annual_rent_usd & sqft to unlock $/sqft lease benchmarks and 10%-occupancy breakeven math.');
    if (!input.google_maps_place_id) limitations.push('Pass google_maps_place_id to sample nearby Google Maps competitor reviews and average rating.');

    const summary = truncateStr(
      `${input.city_state} (${input.retail_category}): ${verdict} (score ${boundedScore}/100). Census median income ~$${medianIncome ? Math.round(medianIncome) : 'n/a'}, Zillow typical home ~$${typicalHome ? Math.round(typicalHome) : 'n/a'}, ${crexiRows.length} Crexi retail comps${breakevenMonthlyRev ? `, breakeven sales ~$${breakevenMonthlyRev}/mo` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      location: input.city_state,
      site_score_0_to_100: boundedScore,
      summary,
      commercial_comps: {
        crexi_listings_sampled: crexiRows.length,
        median_rent_per_sqft_yr: medianRate === null ? null : round2(medianRate),
        median_asking_price_usd: crexiPrices.length ? round2(median(crexiPrices)!) : null,
        median_sqft: crexiSqfts.length ? round2(median(crexiSqfts)!) : null,
        subject_price_usd: subjectPrice,
        subject_rent_per_sqft_yr: rentPerSqft,
        opportunity_zone_listings: ozCount,
      },
      demographics_and_area: {
        median_household_income_usd: medianIncome !== null ? round2(medianIncome) : null,
        population_estimate: population,
        zillow_typical_home_value_usd: typicalHome !== null ? round2(typicalHome) : null,
        zillow_typical_rent_usd: typicalRent !== null ? round2(typicalRent) : null,
        home_value_yoy_pct: homeYoyPct,
        aqi_us: aqi,
      },
      underwriting: {
        rent_to_median_income_ratio: rentToIncome,
        estimated_breakeven_monthly_revenue_usd: breakevenMonthlyRev,
        local_competitor_reviews_sampled: mapReviews.length,
        local_avg_rating: localAvgRating,
      },
      decision_boundaries: decisionBoundaries,
      ...(stressScenarios ? { stress_scenarios: stressScenarios } : {}),
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R21',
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
