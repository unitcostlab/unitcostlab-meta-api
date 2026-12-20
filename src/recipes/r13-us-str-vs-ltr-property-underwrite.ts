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

const CAP_USD = 0.15;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  zpid: z.string().trim().regex(/^\d{4,16}$/, 'Supply a numeric Zillow property ID (zpid).')
    .describe('Numeric Zillow property ID (zpid), e.g. "29505949". Used for live property, tax and Zestimate lookups.'),
  location: z.string().trim().min(2).max(120)
    .describe('Neighborhood, city/state, or ZIP code (e.g. "Austin, TX") for area rent trends, Airbnb comps and hotel anchor.'),
  down_payment_pct: z.number().min(0).max(100).default(20)
    .describe('Down payment percentage (0-100, default 20) used to compute 30-year mortgage principal and cash-on-cash yield.'),
  bedrooms: z.number().int().min(0).max(12).optional()
    .describe('Optional minimum bedroom filter for Airbnb comparable stays; defaults to the Zillow property bedroom count.'),
  check_in_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
    .describe('Optional YYYY-MM-DD check-in date for Airbnb/Booking nightly rate sampling (defaults to 30 days ahead).'),
  check_out_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
    .describe('Optional YYYY-MM-DD check-out date after check_in_date (defaults to 3 nights after check-in).'),
});

const outputSchema = z.object({
  verdict: z.enum(['STR_ADVANTAGE', 'LTR_PREFERRED', 'NEGATIVE_CASH_FLOW_RISK', 'LIMITED_EVIDENCE']),
  zpid: z.string(),
  location: z.string(),
  summary: z.string(),
  property: z.object({
    address: z.string().nullable(),
    asking_price_usd: z.number().nullable(),
    zestimate_usd: z.number().nullable(),
    price_vs_zestimate_pct: z.number().nullable(),
    beds: z.number().nullable(),
    baths: z.number().nullable(),
    sqft: z.number().nullable(),
    annual_tax_usd: z.number().nullable(),
  }),
  financing: z.object({
    mortgage_rate_30y_pct: z.number(),
    rate_source: z.enum(['ZILLOW_LIVE', 'BENCHMARK_FALLBACK']),
    down_payment_usd: z.number().nullable(),
    monthly_piti_usd: z.number().nullable(),
  }),
  ltr_underwriting: z.object({
    monthly_rent_usd: z.number().nullable(),
    rent_source: z.string(),
    area_typical_home_usd: z.number().nullable(),
    area_typical_rent_usd: z.number().nullable(),
    net_monthly_cash_flow_usd: z.number().nullable(),
    annual_cash_on_cash_pct: z.number().nullable(),
  }),
  str_underwriting: z.object({
    airbnb_comps_count: z.number().int(),
    median_nightly_usd: z.number().nullable(),
    p25_nightly_usd: z.number().nullable(),
    p75_nightly_usd: z.number().nullable(),
    booking_hotel_median_usd: z.number().nullable(),
    est_monthly_net_at_60pct_occ_usd: z.number().nullable(),
    breakeven_occupancy_pct: z.number().nullable(),
    annual_cash_on_cash_pct: z.number().nullable(),
  }),
  decision_boundaries: z.object({
    max_purchase_price_usd: z.number().nullable(),
    min_str_occupancy_pct: z.number().nullable(),
    max_tolerable_mortgage_rate_pct: z.number().nullable(),
  }).optional(),
  stress_scenarios: z.array(z.object({
    scenario: z.string(),
    str_net_monthly_usd: z.number().nullable(),
    ltr_net_monthly_usd: z.number().nullable(),
    cash_flow_positive: z.boolean(),
  })).max(3).optional(),
  key_risks: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function parseMoney(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^0-9.]/g, '');
    const n = Number(cleaned);
    if (cleaned && Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx]!;
}

function defaultStayDates(): { checkIn: string; checkOut: string; nights: number } {
  const start = new Date(Date.now() + 30 * 86_400_000);
  const end = new Date(start.getTime() + 3 * 86_400_000);
  return {
    checkIn: start.toISOString().slice(0, 10),
    checkOut: end.toISOString().slice(0, 10),
    nights: 3,
  };
}

function extractMortgageRate30y(raw: unknown): number | null {
  const root = asRecord(raw);
  const list = asArray(root?.rates ?? root?.data ?? root?.mortgageRates ?? raw);
  for (const item of list) {
    const r = asRecord(item);
    if (!r) continue;
    const label = `${pickString(r, ['loanType', 'type', 'name', 'program', 'term']) ?? ''}`.toLowerCase();
    const rate = pickNumber(r, ['rate', 'interestRate', 'apr', 'value']);
    if (rate !== null && rate > 1 && rate < 18 && (label.includes('30') || label.includes('fixed') || !label)) {
      return rate;
    }
  }
  const direct = pickNumber(asRecord(root?.data) ?? root, ['rate30YearFixed', 'fixed30Year', 'thirtyYearFixed', 'rate30Yr', 'rate']);
  return direct !== null && direct > 1 && direct < 18 ? direct : null;
}

function extractAirbnbNightlyRates(raw: unknown, nights: number): number[] {
  const root = asRecord(raw);
  const rows = asArray(root?.organic_results ?? root?.results ?? root?.listings ?? root?.data ?? raw);
  const rates: number[] = [];
  for (const item of rows.slice(0, 30)) {
    const r = asRecord(item);
    if (!r) continue;
    const directNight = parseMoney(r.price_per_night ?? r.nightly_price ?? r.pricePerNight ?? asRecord(r.price)?.rate ?? asRecord(r.price)?.nightly);
    if (directNight !== null && directNight >= 25 && directNight <= 5000) {
      rates.push(directNight);
      continue;
    }
    const explicitTotal = parseMoney(r.total_price ?? r.totalPrice ?? asRecord(r.price)?.total);
    if (explicitTotal !== null && nights > 0) {
      const perNight = explicitTotal / nights;
      if (perNight >= 25 && perNight <= 5000) {
        rates.push(perNight);
        continue;
      }
    }
    const labelStr = typeof r.price_label === 'string' ? r.price_label : typeof r.price === 'string' ? r.price : '';
    const total = parseMoney(r.price ?? r.price_label);
    if (total !== null) {
      const mentionsTotalStay = nights > 1 && /\b(?:total|for\s+\d+\s+nights?)\b/i.test(labelStr);
      const perNight = (mentionsTotalStay || (total > 600 && nights > 1)) ? total / nights : total;
      if (perNight >= 25 && perNight <= 5000) rates.push(perNight);
    }
  }
  return rates;
}

function extractBookingNightlyRates(raw: unknown, nights: number): number[] {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  const rows = asArray(data?.items ?? data?.results ?? raw);
  const rates: number[] = [];
  for (const item of rows.slice(0, 15)) {
    const r = asRecord(item);
    if (!r) continue;
    const night = parseMoney(r.pricePerNight ?? r.price_per_night);
    if (night !== null && night >= 30 && night <= 5000) {
      rates.push(night);
      continue;
    }
    const total = parseMoney(r.price);
    if (total !== null && nights > 0) {
      const perNight = total / nights;
      if (perNight >= 30 && perNight <= 5000) rates.push(perNight);
    }
  }
  return rates;
}

function monthlyMortgagePI(principal: number, annualRatePct: number): number {
  if (principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = 360;
  if (r <= 0) return principal / n;
  const factor = Math.pow(1 + r, n);
  return (principal * (r * factor)) / (factor - 1);
}

export const r13 = defineRecipe({
  id: 'R13',
  slug: 'us-str-vs-ltr-property-underwrite',
  mcpName: 'underwrite_us_str_vs_ltr_property',
  shortLabel: 'US STR vs LTR Underwriter',
  title: 'US Property STR vs LTR Cash-Flow Underwriting',
  domain: 'US Real Estate & Short-Term Rental Investment',
  audience: 'Real estate investors, STR operators, acquisition analysts, and underwriting agents',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 75,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–14s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'real-estate', 'zillow', 'airbnb'],
  requiredIngredients: ['zillow_property'],
  optionalIngredients: ['airbnb_search', 'zillow_zestimate', 'zillow_neighborhood', 'zillow_mortgage_rates', 'booking_search'],
  freeSources: ['Deterministic 30-year PITI amortization, cash-on-cash and break-even STR occupancy model'],
  description: 'Underwrites a US residential property by fusing live Zillow details, Zestimate, 100-month rent index and mortgage rates with Airbnb and Booking nightly comps.',
  inputExample: {
    zpid: '29505949',
    location: 'Austin, TX',
    down_payment_pct: 20,
    bedrooms: 3,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'us-str-vs-ltr-property-underwrite',
    mcpName: 'underwrite_us_str_vs_ltr_property',
    useWhen: 'Use when underwriting a US property purchase for Airbnb short-term rental versus long-term lease cash flow.',
    minimumInput: 'Requires numeric Zillow zpid and location (city/state or ZIP).',
    valueAndOutput: 'Fuses Zillow price, Zestimate, rent index, mortgage rates, Airbnb comps and Booking hotels into PITI, cash-on-cash yield and break-even occupancy.',
    scopeBoundary: 'Not for non-US properties, HOA bylaws legal review, or generic mortgage theory.',
    llmsRoutingTask: 'Underwrite US residential property STR Airbnb cash flow vs Zillow long-term rent and live mortgage PITI',
    registryTitle: 'US Property STR vs LTR Cash-Flow Underwriting | UnitCostLab',
    registryDescription: 'Zillow × Airbnb × Booking cash-flow & break-even occupancy underwriting — $0.75/call ($0 on errors).',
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

    const fallbackDates = defaultStayDates();
    const checkIn = input.check_in_date ?? fallbackDates.checkIn;
    const checkOut = input.check_out_date ?? fallbackDates.checkOut;
    const nights = Math.max(1, Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000) || fallbackDates.nights);

    const [propRes, zestimateRes, neighborhoodRes, ratesRes, airbnbRes, bookingRes] = await Promise.all([
      scope.callMonid('zillow_property', { zpid: input.zpid }, { required: true }),
      scope.callMonid('zillow_zestimate', { zpid: input.zpid }, { required: false }),
      scope.callMonid('zillow_neighborhood', { location: input.location }, { required: false }),
      scope.callMonid('zillow_mortgage_rates', {}, { required: false }),
      scope.callMonid(
        'airbnb_search',
        {
          q: input.location,
          check_in_date: checkIn,
          check_out_date: checkOut,
          room_type: 'entire_home',
          currency: 'USD',
          ...(input.bedrooms !== undefined ? { bedrooms: input.bedrooms } : {}),
        },
        { required: false },
      ),
      scope.callMonid(
        'booking_search',
        { query: input.location, checkIn, checkOut, adults: 2, currency: 'USD', limit: 8 },
        { required: false },
      ),
    ]);
    assertMultiSourceQuorum(scope, 2, 'R13 us-str-vs-ltr-property-underwrite');

    const prop = asRecord(asRecord(propRes?.value)?.data) ?? asRecord(propRes?.value) ?? {};
    const zest = asRecord(asRecord(zestimateRes?.value)?.data) ?? asRecord(zestimateRes?.value) ?? {};
    const area = asRecord(asRecord(neighborhoodRes?.value)?.data) ?? asRecord(neighborhoodRes?.value) ?? {};

    const address = pickString(prop, ['streetAddress', 'address', 'fullAddress'])
      ?? (asRecord(prop.address) ? pickString(asRecord(prop.address), ['streetAddress', 'fullAddress']) : null);
    const askingPrice = parseMoney(prop.price ?? prop.listPrice ?? prop.unformattedPrice);
    const zestimateUsd = parseMoney(zest.zestimate ?? prop.zestimate ?? zest.homeValue);
    const rentZestimateUsd = parseMoney(zest.rentZestimate ?? prop.rentZestimate ?? zest.rent_zestimate);
    const areaHomeUsd = parseMoney(area.typicalHomeValue ?? area.zhvi ?? asRecord(area.zhvi)?.typicalHomeValue);
    const areaRentUsd = parseMoney(area.typicalRent ?? area.zori ?? asRecord(area.zori)?.typicalRent);
    const beds = pickNumber(prop, ['bedrooms', 'beds']);
    const baths = pickNumber(prop, ['bathrooms', 'baths']);
    const sqft = pickNumber(prop, ['livingArea', 'sqft', 'livingAreaValue']);
    const propertyTaxRatePct = pickNumber(prop, ['propertyTaxRate', 'taxRate']);
    const annualTax = parseMoney(prop.annualTax ?? prop.propertyTax ?? prop.taxAnnualAmount)
      ?? (askingPrice && propertyTaxRatePct !== null && propertyTaxRatePct > 0 && propertyTaxRatePct < 10
        ? round2(askingPrice * (propertyTaxRatePct / 100))
        : askingPrice
          ? round2(askingPrice * 0.0125)
          : null);

    const liveRate = extractMortgageRate30y(ratesRes?.value);
    const mortgageRatePct = liveRate ?? 6.75;
    const rateSource = liveRate !== null ? 'ZILLOW_LIVE' : 'BENCHMARK_FALLBACK';

    const purchaseBasis = askingPrice ?? zestimateUsd;
    const downPaymentUsd = purchaseBasis !== null ? round2(purchaseBasis * (input.down_payment_pct / 100)) : null;
    const loanPrincipal = purchaseBasis !== null && downPaymentUsd !== null ? Math.max(0, purchaseBasis - downPaymentUsd) : null;
    const monthlyPI = loanPrincipal !== null ? monthlyMortgagePI(loanPrincipal, mortgageRatePct) : null;
    const monthlyTax = annualTax !== null ? annualTax / 12 : purchaseBasis ? (purchaseBasis * 0.0125) / 12 : 0;
    const monthlyIns = purchaseBasis !== null ? (purchaseBasis * 0.0045) / 12 : 0;
    const monthlyPiti = monthlyPI !== null ? round2(monthlyPI + monthlyTax + monthlyIns) : null;

    const effectiveRent = rentZestimateUsd ?? areaRentUsd;
    const rentSource = rentZestimateUsd !== null ? 'ZILLOW_RENT_ZESTIMATE' : areaRentUsd !== null ? 'ZILLOW_AREA_ZORI' : 'UNAVAILABLE';
    const ltrNetMonthly = effectiveRent !== null && monthlyPiti !== null ? round2(effectiveRent * 0.9 - monthlyPiti) : null;
    const cashInvested = purchaseBasis !== null && downPaymentUsd !== null ? downPaymentUsd + purchaseBasis * 0.03 : null;
    const ltrCocPct = ltrNetMonthly !== null && cashInvested && cashInvested > 0
      ? round2((ltrNetMonthly * 12 / cashInvested) * 100) : null;

    const airbnbRates = extractAirbnbNightlyRates(airbnbRes?.value, nights);
    const bookingRates = extractBookingNightlyRates(bookingRes?.value, nights);
    const medianNightly = median(airbnbRates);
    if (!purchaseBasis || purchaseBasis <= 0 || (!effectiveRent && !medianNightly)) {
      throw new RecipeUpstreamError('No usable property basis and rental cash flow ($0.00 charged).');
    }
    const p25Nightly = percentile(airbnbRates, 0.25);
    const p75Nightly = percentile(airbnbRates, 0.75);
    const bookingMedian = median(bookingRates);

    // Conservative STR net: 60% occupancy, 22% platform/turnover/management/utilities expense ratio
    const strGross60 = medianNightly !== null ? medianNightly * 30 * 0.6 : null;
    const strNetMonthly60 = strGross60 !== null && monthlyPiti !== null ? round2(strGross60 * 0.78 - monthlyPiti) : null;
    const strCocPct = strNetMonthly60 !== null && cashInvested && cashInvested > 0
      ? round2((strNetMonthly60 * 12 / cashInvested) * 100) : null;
    const breakevenOccRaw = medianNightly !== null && monthlyPiti !== null && medianNightly > 0
      ? round2((monthlyPiti / (medianNightly * 30 * 0.78)) * 100) : null;
    const breakevenOccPct = breakevenOccRaw !== null ? Math.min(100, breakevenOccRaw) : null;

    // Reverse-solving decision boundaries + 3 stress scenarios (zero upstream cost)
    const strNoi60 = medianNightly !== null ? medianNightly * 30 * 0.6 * 0.78 : null;
    const ltrNoi = effectiveRent !== null ? effectiveRent * 0.9 : null;
    const bestNoi = strNoi60 !== null && ltrNoi !== null
      ? Math.max(strNoi60, ltrNoi)
      : (strNoi60 ?? ltrNoi);
    const effectiveTaxRate = purchaseBasis && annualTax !== null ? annualTax / purchaseBasis : 0.0125;
    const pitiPerDollar = (ratePct: number) => {
      const ltv = Math.max(0, 1 - input.down_payment_pct / 100);
      return monthlyMortgagePI(ltv, ratePct) + effectiveTaxRate / 12 + 0.0045 / 12;
    };
    const pitiPerDollarNow = pitiPerDollar(mortgageRatePct);
    const maxPurchasePriceUsd = bestNoi !== null && pitiPerDollarNow > 0
      ? round2(bestNoi / pitiPerDollarNow) : null;

    let maxTolerableMortgageRatePct: number | null = null;
    if (bestNoi !== null && purchaseBasis !== null && loanPrincipal !== null && loanPrincipal > 0) {
      const netForPI = bestNoi - monthlyTax - monthlyIns;
      if (netForPI > monthlyMortgagePI(loanPrincipal, 0)) {
        let lo = 0;
        let hi = 20;
        for (let i = 0; i < 22; i++) {
          const mid = (lo + hi) / 2;
          if (monthlyMortgagePI(loanPrincipal, mid) <= netForPI) lo = mid;
          else hi = mid;
        }
        maxTolerableMortgageRatePct = round2(lo);
      } else {
        maxTolerableMortgageRatePct = 0;
      }
    }

    const pitiAtRatePlus1 = loanPrincipal !== null
      ? round2(monthlyMortgagePI(loanPrincipal, mortgageRatePct + 1) + monthlyTax + monthlyIns)
      : null;
    const stressScenarios = monthlyPiti !== null && (strNoi60 !== null || ltrNoi !== null)
      ? [
          (() => {
            const sNet = strNoi60 !== null && pitiAtRatePlus1 !== null ? round2(strNoi60 - pitiAtRatePlus1) : null;
            const lNet = ltrNoi !== null && pitiAtRatePlus1 !== null ? round2(ltrNoi - pitiAtRatePlus1) : null;
            return {
              scenario: 'rate_plus_100bps',
              str_net_monthly_usd: sNet,
              ltr_net_monthly_usd: lNet,
              cash_flow_positive: (sNet ?? -1) > 0 || (lNet ?? -1) > 0,
            };
          })(),
          (() => {
            const sNet = medianNightly !== null ? round2(medianNightly * 30 * 0.5 * 0.78 - monthlyPiti) : null;
            return {
              scenario: 'occupancy_minus_10pp',
              str_net_monthly_usd: sNet,
              ltr_net_monthly_usd: ltrNetMonthly,
              cash_flow_positive: (sNet ?? -1) > 0 || (ltrNetMonthly ?? -1) > 0,
            };
          })(),
          (() => {
            const sNet = strNoi60 !== null ? round2(strNoi60 * 0.9 - monthlyPiti) : null;
            const lNet = ltrNoi !== null ? round2(ltrNoi * 0.9 - monthlyPiti) : null;
            return {
              scenario: 'rent_and_adr_minus_10pct',
              str_net_monthly_usd: sNet,
              ltr_net_monthly_usd: lNet,
              cash_flow_positive: (sNet ?? -1) > 0 || (lNet ?? -1) > 0,
            };
          })(),
        ]
      : undefined;

    const priceVsZestimatePct = askingPrice !== null && zestimateUsd !== null && zestimateUsd > 0
      ? round2(((askingPrice - zestimateUsd) / zestimateUsd) * 100) : null;

    const risks: string[] = [];
    if (priceVsZestimatePct !== null && priceVsZestimatePct > 5) {
      risks.push(`Asking price is ${priceVsZestimatePct}% above Zillow Zestimate — negotiate purchase basis.`);
    }
    if (breakevenOccPct !== null && breakevenOccPct > 65) {
      risks.push(`High STR break-even occupancy (${breakevenOccPct}%) leaves thin buffer for off-season troughs.`);
    }
    if (ltrNetMonthly !== null && ltrNetMonthly < 0) {
      risks.push(`Long-term rental fallback runs negative cash flow ($${ltrNetMonthly}/mo) at ${mortgageRatePct}% 30Y rate.`);
    }
    if (airbnbRates.length < 4) {
      risks.push('Sparse entire-home Airbnb comps in sampled dates — verify local STR permit restrictions.');
    }

    let verdict: z.output<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if (monthlyPiti !== null && strNetMonthly60 !== null && ltrNetMonthly !== null) {
      if (strNetMonthly60 <= 0 && ltrNetMonthly <= 0) {
        verdict = 'NEGATIVE_CASH_FLOW_RISK';
      } else if (strNetMonthly60 > ltrNetMonthly + 250 && (breakevenOccPct ?? 100) <= 65) {
        verdict = 'STR_ADVANTAGE';
      } else {
        verdict = 'LTR_PREFERRED';
      }
    }

    const limitations: string[] = [
      'STR underwriting assumes 60% occupancy and 22% operating/management overhead; local STR permit laws and HOA bans require municipal verification.',
      'Property insurance (0.45%/yr) and closing costs (3%) are baseline heuristics when not published by Zillow.',
    ];
    if (strNetMonthly60 === null && ltrNoi !== null) {
      limitations.push(`STR comps missing. At 60% occupancy, STR needs $${round2(ltrNoi / (30 * 0.6 * 0.78))}/night to match LTR.`);
    } else if (ltrNetMonthly === null && strNoi60 !== null) {
      limitations.push(`LTR comps missing. LTR needs $${round2(strNoi60 / 0.9)}/month to match STR at 60% occupancy.`);
    }
    if (rateSource === 'BENCHMARK_FALLBACK') {
      limitations.push('Live Zillow mortgage rates feed unavailable; modeled with 6.75% 30-year fixed benchmark.');
    }

    const summary = truncateStr(
      `Verdict ${verdict} for zpid ${input.zpid} (${input.location}): PITI $${monthlyPiti ?? 'n/a'}/mo at ${mortgageRatePct}%; `
      + `LTR net $${ltrNetMonthly ?? 'n/a'}/mo vs STR@60% net $${strNetMonthly60 ?? 'n/a'}/mo (Airbnb median $${medianNightly ? round2(medianNightly) : 'n/a'}/night across ${airbnbRates.length} comps, break-even ${breakevenOccPct ?? 'n/a'}% occ).`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      zpid: input.zpid,
      location: input.location,
      summary,
      property: {
        address: address ? truncateStr(address, 120) : null,
        asking_price_usd: askingPrice ? round2(askingPrice) : null,
        zestimate_usd: zestimateUsd ? round2(zestimateUsd) : null,
        price_vs_zestimate_pct: priceVsZestimatePct,
        beds,
        baths,
        sqft,
        annual_tax_usd: annualTax ? round2(annualTax) : null,
      },
      financing: {
        mortgage_rate_30y_pct: round2(mortgageRatePct),
        rate_source: rateSource,
        down_payment_usd: downPaymentUsd,
        monthly_piti_usd: monthlyPiti,
      },
      ltr_underwriting: {
        monthly_rent_usd: effectiveRent ? round2(effectiveRent) : null,
        rent_source: rentSource,
        area_typical_home_usd: areaHomeUsd ? round2(areaHomeUsd) : null,
        area_typical_rent_usd: areaRentUsd ? round2(areaRentUsd) : null,
        net_monthly_cash_flow_usd: ltrNetMonthly,
        annual_cash_on_cash_pct: ltrCocPct,
      },
      str_underwriting: {
        airbnb_comps_count: airbnbRates.length,
        median_nightly_usd: medianNightly !== null ? round2(medianNightly) : null,
        p25_nightly_usd: p25Nightly !== null ? round2(p25Nightly) : null,
        p75_nightly_usd: p75Nightly !== null ? round2(p75Nightly) : null,
        booking_hotel_median_usd: bookingMedian !== null ? round2(bookingMedian) : null,
        est_monthly_net_at_60pct_occ_usd: strNetMonthly60,
        breakeven_occupancy_pct: breakevenOccPct,
        annual_cash_on_cash_pct: strCocPct,
      },
      decision_boundaries: {
        max_purchase_price_usd: maxPurchasePriceUsd,
        min_str_occupancy_pct: breakevenOccRaw,
        max_tolerable_mortgage_rate_pct: maxTolerableMortgageRatePct,
      },
      ...(stressScenarios ? { stress_scenarios: stressScenarios } : {}),
      key_risks: risks.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R13',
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
