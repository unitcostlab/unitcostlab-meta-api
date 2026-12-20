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

const CAP_USD = 0.1;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  city_state: z.string().trim().min(3).max(80)
    .describe('Target US city and state for relocation underwriting (e.g. "Raleigh, NC", "Denver, CO").'),
  state_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Two-letter US state code.')
    .describe('Two-letter US state postal code for AAA metro fuel prices (e.g. "NC", "CO").'),
  household_income_usd: z.number().min(20_000).max(5_000_000).optional()
    .describe('Optional gross annual household income in USD to compute your true rent-burden % and buy-vs-rent multiple.'),
  property_type: z.enum(['houses', 'townhouses', 'condos']).optional()
    .describe('Optional Homes.com rental property filter ("houses", "townhouses", or "condos").'),
  iqair_state_slug: z.string().trim().min(2).max(60).optional()
    .describe('Optional IQAir state slug (e.g. "north-carolina") to include live air-quality scoring.'),
  iqair_city_slug: z.string().trim().min(2).max(60).optional()
    .describe('Optional IQAir city slug (e.g. "raleigh") paired with iqair_state_slug.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_LIVABILITY_AFFORDABLE',
    'BALANCED_RELOCATION_FIT',
    'COST_BURDEN_WARNING',
    'ENVIRONMENTAL_OR_INCOME_DRAG',
    'LIMITED_EVIDENCE',
  ]),
  location: z.string(),
  livability_affordability_score: z.number().int().min(0).max(100),
  summary: z.string(),
  housing_market: z.object({
    zillow_typical_home_usd: z.number().nullable(),
    zillow_typical_rent_usd: z.number().nullable(),
    homes_rental_listings_sampled: z.number().int(),
    homes_median_rent_usd: z.number().nullable(),
    home_price_to_income_multiple: z.number().nullable(),
    rent_to_income_burden_pct: z.number().nullable(),
  }),
  cost_and_environment: z.object({
    census_median_income_usd: z.number().nullable(),
    aaa_metro_gas_regular_usd: z.number().nullable(),
    aaa_matched_metro: z.string().nullable(),
    est_monthly_housing_plus_fuel_usd: z.number().nullable(),
    iqair_aqi_us: z.number().int().nullable(),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function extractCensusIncome(payload: unknown): number | null {
  const rec = asRecord(payload);
  for (const row of asArray(rec?.raw_data ?? rec?.data ?? rec?.results)) {
    const obj = asRecord(row);
    if (!obj) continue;
    for (const [k, v] of Object.entries(obj)) {
      if (/income/i.test(k)) {
        const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(n) && n > 10_000) return n;
      }
    }
  }
  const summary = pickString(rec, ['summary', 'answer', 'text']) ?? '';
  const m = summary.match(/income[^0-9$]{0,40}\$([0-9][0-9,]+)/i);
  if (m?.[1]) {
    const n = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(n) && n > 10_000) return n;
  }
  return pickNumber(rec, ['median_household_income', 'medianIncome']);
}

export const r30 = defineRecipe({
  id: 'R30',
  slug: 'us-neighborhood-relocation-cost-index',
  mcpName: 'score_us_neighborhood_relocation_cost',
  shortLabel: 'US Relocation Cost Index',
  title: 'US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit',
  domain: 'Consumer Relocation & Household Affordability',
  audience: 'Relocating professionals, remote workers, HR mobility teams, and consumer agents',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–15s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'relocation', 'zillow', 'homes-com', 'census', 'aaa-gas', 'iqair'],
  requiredIngredients: ['zillow_neighborhood', 'homes_for_rent', 'census_query', 'aaa_gas_metro'],
  optionalIngredients: ['iqair_city'],
  freeSources: ['Deterministic 30%-rent-burden & household housing+commute fuel budget calculator'],
  description: 'Combines Zillow home & rent indices, Homes.com live rental listings, US Census ACS income, AAA metro gas prices and IQAir AQI into a real US relocation cost & livability score.',
  inputExample: {
    city_state: 'Raleigh, NC',
    state_code: 'NC',
    household_income_usd: 135000,
    property_type: 'houses',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'us-neighborhood-relocation-cost-index',
    mcpName: 'score_us_neighborhood_relocation_cost',
    useWhen: 'Use before moving to a US city or negotiating relocation to audit Zillow values, Homes.com rents, gas and AQI.',
    minimumInput: 'Requires city_state and state_code (optional household_income_usd, property_type).',
    valueAndOutput: 'Fuses Zillow values, Homes.com rents, Census income, AAA gas and IQAir into rent-burden % and a 0-100 score.',
    scopeBoundary: 'Not for Airbnb investment underwriting, commercial leases, or non-US moves.',
    llmsRoutingTask: 'Score real US city relocation affordability and livability across Zillow, Homes.com, Census, AAA gas and IQAir',
    registryTitle: 'US Neighborhood Relocation Cost & Livability Audit | UnitCostLab',
    registryDescription: 'Zillow × Homes.com × Census × AAA Gas × IQAir US relocation cost index — $0.50/call ($0 on errors).',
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

    const [zillow, homes, census, gas, iqair] = await Promise.all([
      scope.callMonid('zillow_neighborhood', { location: input.city_state }),
      scope.callMonid('homes_for_rent', {
        location: input.city_state,
        page: 1,
        ...(input.property_type ? { property_type: input.property_type } : {}),
      }),
      scope.callMonid('census_query', {
        q: `What are the median household income, median gross rent, and mean commute time in ${input.city_state}?`,
      }),
      scope.callMonid('aaa_gas_metro', { state_code: input.state_code }),
      input.iqair_city_slug && input.iqair_state_slug
        ? scope.callMonid('iqair_city', { country: 'usa', state: input.iqair_state_slug, city: input.iqair_city_slug })
        : Promise.resolve(null),
    ]);

    const liveOk = [zillow, homes, census, gas, iqair].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live US relocation & cost-of-living Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R30 us-neighborhood-relocation-cost-index');

    const zObj = asRecord(zillow?.value);
    const typicalHome = pickNumber(zObj, ['typicalHomeValue', 'medianHomeValue', 'zhvi']);
    const typicalRent = pickNumber(zObj, ['typicalRent', 'medianRent', 'zori']);

    const cityFirst = input.city_state.split(',')[0]!.trim().toLowerCase();
    const homesObj = asRecord(homes?.value);
    const today = Date.now();
    const propertyType = (value: string) => value.toLowerCase().replace(/[-_ ]+/g, '').replace(/s$/, '')
      .replace(/^(singlefamily|singlefamilyhome)$/, 'house').replace(/^condominium$/, 'condo');
    const hRows = asArray(homesObj?.listings ?? homesObj?.properties ?? homesObj?.results ?? homes?.value)
      .slice(0, 40)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => {
        if (!r) return false;
        const addr = asRecord(r.address) ?? r;
        if (pickString(addr, ['city'])?.toLowerCase() !== cityFirst ||
            pickString(addr, ['state', 'state_code'])?.toUpperCase() !== input.state_code) return false;
        const kind = pickString(r, ['property_type', 'home_type', 'type']);
        if (!kind || (input.property_type && propertyType(kind) !== propertyType(input.property_type))) return false;
        const stamp = pickString(r, ['updated_at', 'as_of', 'listed_at', 'listed_date', 'date']) ??
          pickString(homesObj, ['as_of', 'updated_at']);
        const time = stamp ? Date.parse(stamp) : NaN;
        if (!Number.isFinite(time) || time > today || today - time > 30 * 86_400_000) return false;
        const period = pickString(r, ['rent_period', 'price_period', 'frequency']);
        return period ? /^(monthly|month|mo)$/i.test(period) : r.monthly_rent !== undefined;
      });
    const rentValues = hRows
      .map((r) => pickNumber(r, ['price', 'rent', 'monthly_rent', 'price_usd']))
      .filter((v): v is number => v !== null && v >= 400 && v <= 25_000);
    const homesMedRent = rentValues.length ? round2(median(rentValues)!) : null;
    const effectiveRent = homesMedRent ?? typicalRent;

    const censusIncome = extractCensusIncome(census?.value);
    const refIncome = input.household_income_usd ?? censusIncome;

    const escapedCity = cityFirst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cityBoundaryRx = new RegExp(`(?:^|[^a-z0-9])${escapedCity}(?:$|[^a-z0-9])`, 'i');
    const gasObj = asRecord(gas?.value);
    const gasRows = asArray(gasObj?.metros ?? gasObj?.prices ?? gasObj?.data ?? gas?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null);
    // Strict metro match only — never silently inherit another city's gas price (e.g. Charlotte for Raleigh).
    const matchedMetro = gasRows.find((r) => cityBoundaryRx.test(pickString(r, ['metro', 'name', 'city', 'area']) ?? '')) ?? null;
    const gasRegular = matchedMetro ? pickNumber(matchedMetro, ['regular', 'regular_price', 'price', 'avg_regular']) : null;
    const metroName = matchedMetro ? pickString(matchedMetro, ['metro', 'name', 'city', 'area']) : null;
    const otherMetroPrices = !matchedMetro
      ? gasRows
          .map((r) => pickNumber(r, ['regular', 'regular_price', 'price', 'avg_regular']))
          .filter((v): v is number => v !== null && v > 0)
      : [];

    const iqObj = asRecord(iqair?.value);
    const aqiRaw = pickNumber(asRecord(iqObj?.current ?? iqObj), ['aqi', 'aqius', 'aqi_us']);
    const aqi = aqiRaw !== null ? Math.round(aqiRaw) : null;

    const rentBurdenPct = effectiveRent && refIncome ? round2(((effectiveRent * 12) / refIncome) * 100) : null;
    const priceToIncome = typicalHome && refIncome ? round2(typicalHome / refIncome) : null;
    // Assume ~45 gallons/mo typical single-car US commute fuel consumption only when target metro gas is matched.
    const monthlyHousingFuel =
      effectiveRent !== null && gasRegular !== null ? round2(effectiveRent + gasRegular * 45) : null;

    let score = 62;
    if (rentBurdenPct !== null) score += rentBurdenPct <= 22 ? 18 : rentBurdenPct <= 30 ? 8 : rentBurdenPct >= 38 ? -20 : -8;
    if (priceToIncome !== null) score += priceToIncome <= 3.5 ? 12 : priceToIncome <= 5.0 ? 4 : -10;
    if (gasRegular !== null) score += gasRegular <= 3.2 ? 4 : gasRegular >= 4.5 ? -5 : 0;
    if (aqi !== null) score += aqi <= 50 ? 6 : aqi > 100 ? -12 : -2;
    const boundedScore = Math.max(0, Math.min(100, Math.round(score)));

    const riskFlags: string[] = [];
    if (rentBurdenPct !== null && rentBurdenPct > 30) {
      riskFlags.push(`Rent consumes ${rentBurdenPct}% of gross household income (above the HUD 30% cost-burden threshold).`);
    }
    if (priceToIncome !== null && priceToIncome > 5.0) {
      riskFlags.push(`Home price-to-income multiple (${priceToIncome}x) makes buying stretched vs renting.`);
    }
    if (gasRegular !== null && gasRegular >= 4.5) {
      riskFlags.push(`Elevated regional fuel cost ($${gasRegular}/gal regular) adds ~$${round2(gasRegular * 45)}/mo per commuter car.`);
    }
    if (aqi !== null && aqi > 100) {
      riskFlags.push(`Unhealthy AQI (${aqi}) observed in target city — check seasonal air-quality alerts.`);
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'BALANCED_RELOCATION_FIT';
    if (effectiveRent === null && typicalHome === null && censusIncome === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if ((aqi !== null && aqi > 120) || (censusIncome !== null && censusIncome < 48_000 && !input.household_income_usd)) {
      verdict = 'ENVIRONMENTAL_OR_INCOME_DRAG';
    } else if ((rentBurdenPct !== null && rentBurdenPct > 33) || (priceToIncome !== null && priceToIncome > 6.0)) {
      verdict = 'COST_BURDEN_WARNING';
    } else if (boundedScore >= 75) {
      verdict = 'HIGH_LIVABILITY_AFFORDABLE';
    }

    const limitations: string[] = [];
    if (!rentValues.length) limitations.push('No matching city, state and property-type monthly leases dated within 30 days. Any rent estimate uses the Zillow area baseline.');
    if (gas && !matchedMetro) {
      const rangeNote = otherMetroPrices.length > 0
        ? ` (other ${input.state_code} metros sampled: $${Math.min(...otherMetroPrices).toFixed(2)}–$${Math.max(...otherMetroPrices).toFixed(2)}/gal, not substituted)`
        : '';
      limitations.push(
        `No AAA metro gas row matched "${input.city_state}"; metro gas price left unknown rather than borrowing another city's price${rangeNote}.`,
      );
    }
    if (!input.household_income_usd) limitations.push('Pass household_income_usd for personalized rent-burden % instead of area Census median.');
    if (!input.iqair_city_slug) limitations.push('Pass iqair_state_slug and iqair_city_slug to include live AQI environmental scoring.');

    const summary = truncateStr(
      `${input.city_state} relocation index: ${verdict} (${boundedScore}/100). Median rent ~$${effectiveRent ?? 'n/a'}/mo (${rentBurdenPct ?? 'n/a'}% burden), home ~$${typicalHome ? Math.round(typicalHome).toLocaleString() : 'n/a'}, AAA gas $${gasRegular ?? 'n/a'}/gal.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      location: input.city_state,
      livability_affordability_score: boundedScore,
      summary,
      housing_market: {
        zillow_typical_home_usd: typicalHome !== null ? round2(typicalHome) : null,
        zillow_typical_rent_usd: typicalRent !== null ? round2(typicalRent) : null,
        homes_rental_listings_sampled: rentValues.length,
        homes_median_rent_usd: homesMedRent,
        home_price_to_income_multiple: priceToIncome,
        rent_to_income_burden_pct: rentBurdenPct,
      },
      cost_and_environment: {
        census_median_income_usd: censusIncome !== null ? round2(censusIncome) : null,
        aaa_metro_gas_regular_usd: gasRegular !== null ? round2(gasRegular) : null,
        aaa_matched_metro: metroName,
        est_monthly_housing_plus_fuel_usd: monthlyHousingFuel,
        iqair_aqi_us: aqi,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R30',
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
