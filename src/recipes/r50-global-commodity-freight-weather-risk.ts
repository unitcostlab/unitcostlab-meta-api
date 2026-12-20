import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.10;
const MAX_PAYLOAD_BYTES = 4096;

const US_STATE_NAMES: Readonly<Record<string, string>> = {
  AL: 'ALABAMA', AK: 'ALASKA', AZ: 'ARIZONA', AR: 'ARKANSAS', CA: 'CALIFORNIA', CO: 'COLORADO',
  CT: 'CONNECTICUT', DE: 'DELAWARE', DC: 'DISTRICT OF COLUMBIA', FL: 'FLORIDA', GA: 'GEORGIA',
  HI: 'HAWAII', ID: 'IDAHO', IL: 'ILLINOIS', IN: 'INDIANA', IA: 'IOWA', KS: 'KANSAS', KY: 'KENTUCKY',
  LA: 'LOUISIANA', ME: 'MAINE', MD: 'MARYLAND', MA: 'MASSACHUSETTS', MI: 'MICHIGAN', MN: 'MINNESOTA',
  MS: 'MISSISSIPPI', MO: 'MISSOURI', MT: 'MONTANA', NE: 'NEBRASKA', NV: 'NEVADA', NH: 'NEW HAMPSHIRE',
  NJ: 'NEW JERSEY', NM: 'NEW MEXICO', NY: 'NEW YORK', NC: 'NORTH CAROLINA', ND: 'NORTH DAKOTA',
  OH: 'OHIO', OK: 'OKLAHOMA', OR: 'OREGON', PA: 'PENNSYLVANIA', RI: 'RHODE ISLAND', SC: 'SOUTH CAROLINA',
  SD: 'SOUTH DAKOTA', TN: 'TENNESSEE', TX: 'TEXAS', UT: 'UTAH', VT: 'VERMONT', VA: 'VIRGINIA',
  WA: 'WASHINGTON', WV: 'WEST VIRGINIA', WI: 'WISCONSIN', WY: 'WYOMING',
};

function parseTempCelsius(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = parseAnyNumber(val);
    if (n === null) return null;
    if (/°?\s*F\b/i.test(val)) return round2(((n - 32) * 5) / 9);
    return n;
  }
  const rec = asRecord(val);
  if (!rec) return null;
  const metric = asRecord(rec.Metric ?? rec.metric);
  if (metric) {
    const mv = pickNumber(metric, ['Value', 'value']);
    if (mv !== null) return mv;
  }
  const imperial = asRecord(rec.Imperial ?? rec.imperial);
  if (imperial) {
    const iv = pickNumber(imperial, ['Value', 'value']);
    if (iv !== null) return round2(((iv - 32) * 5) / 9);
  }
  const unit = (pickString(rec, ['unit', 'Unit']) ?? '').toUpperCase();
  const num = pickNumber(rec, ['value', 'Value', 'c', 'celsius', 'temp_c', 'f', 'fahrenheit']);
  if (num === null) return null;
  return unit === 'F' || unit === '°F' ? round2(((num - 32) * 5) / 9) : num;
}

const inputSchema = z.strictObject({
  hub_city: z.string().trim().min(2).max(80)
    .describe('Port, airport or logistics hub city name for Open-Meteo and AccuWeather forecasts (e.g. "Savannah", "Los Angeles", "Rotterdam").'),
  us_state_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional()
    .describe('Optional two-letter US state code (e.g. "GA", "CA", "TX") for live US NWS severe weather alerts and AAA state diesel pricing.'),
  hs_code: z.string().trim().regex(/^\d{4,10}(\.\d{2})*$/).optional()
    .describe('Optional 6–10 digit USITC HTS/HS commodity code (e.g. "8507.60.0020") to attach baseline US general tariff rate.'),
  commodity_keyword: z.string().trim().min(2).max(80).optional()
    .describe('Optional commodity or port name for GDELT live disruption news lookup (e.g. "container port strike").'),
  forecast_days: z.number().int().min(1).max(10).default(5)
    .describe('Number of forecast days for Open-Meteo precipitation and wind-gust outlook (1–10, default 5).'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_DISRUPTION_REROUTE_ALERT',
    'ELEVATED_WEATHER_OR_FUEL_PRESSURE',
    'NORMAL_CORRIDOR_OPERATIONS',
    'LIMITED_EVIDENCE',
  ]),
  hub_city: z.string(),
  disruption_risk_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  weather_and_alerts: z.object({
    open_meteo_max_wind_kmh: z.number().nullable(),
    open_meteo_precip_sum_mm: z.number().nullable(),
    accuweather_condition: z.string().nullable(),
    accuweather_temp_c: z.number().nullable(),
    nws_active_alerts_count: z.number().int(),
    top_nws_alert: z.string().nullable(),
  }),
  fuel_tariff_and_news: z.object({
    aaa_state_diesel_usd_gal: z.number().nullable(),
    aaa_national_or_state_regular_usd_gal: z.number().nullable(),
    hts_matched_code: z.string().nullable(),
    hts_general_rate: z.string().nullable(),
    gdelt_disruption_articles: z.number().int(),
    top_disruption_headlines: z.array(z.string()).max(3),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r50 = defineRecipe({
  id: 'R50',
  slug: 'global-commodity-freight-weather-risk',
  mcpName: 'assess_freight_hub_weather_tariff_risk',
  shortLabel: 'Freight Weather & Tariff Radar',
  title: 'Global Freight Hub Weather, Fuel & Tariff Disruption Radar',
  domain: 'Supply Chain & Logistics Disruption Intelligence',
  audience: 'Supply-chain planners, freight forwarders, and commodity procurement desks',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–18s live Open-Meteo × AccuWeather × AAA Diesel × NWS × GDELT × USITC',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'supply-chain', 'freight', 'weather', 'diesel', 'tariff', 'nws', 'gdelt'],
  requiredIngredients: ['open_meteo_forecast', 'accuweather_get_weather', 'aaa_state_gas_prices'],
  optionalIngredients: [],
  freeSources: ['US NWS Active Weather Alerts API', 'GDELT Port/Freight News API', 'USITC HTSUS Tariff Store'],
  description: 'Scores logistics hub disruption risk by fusing Open-Meteo multi-day weather, AccuWeather current alerts, AAA diesel/fuel rates, US NWS active alerts, GDELT disruption news and USITC HTS tariffs.',
  inputExample: {
    hub_city: 'Savannah',
    us_state_code: 'GA',
    hs_code: '8504.40',
    commodity_keyword: 'Savannah port freight delay',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'global-commodity-freight-weather-risk',
    mcpName: 'assess_freight_hub_weather_tariff_risk',
    useWhen: 'Use when monitoring a port or freight hub for severe weather delays, US diesel spikes, GDELT news and HTS tariffs.',
    minimumInput: 'Requires hub_city (optional us_state_code, hs_code, commodity_keyword).',
    valueAndOutput: 'Fuses Open-Meteo, AccuWeather, AAA diesel, NWS alerts, GDELT news and USITC HTS into a 0-100 risk score.',
    scopeBoundary: 'Not for live vessel AIS tracking, parcel quotes, or full CN-US Section 301 landed cost.',
    llmsRoutingTask: 'Assess freight hub disruption risk across Open-Meteo, AccuWeather, AAA diesel prices, US NWS alerts, GDELT news and USITC HTS tariffs',
    registryTitle: 'Freight Hub Weather, Fuel & Tariff Radar | UnitCostLab',
    registryDescription: 'Open-Meteo × AccuWeather × AAA diesel × NWS × GDELT × USITC freight risk radar — $0.50/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const nwsPromise = input.us_state_code
      ? fetcher(`https://api.weather.gov/alerts/active?area=${encodeURIComponent(input.us_state_code)}`, {
          timeoutMs: 4500,
          headers: { Accept: 'application/geo+json, application/json', 'User-Agent': 'UnitCostLab support@unitcostlab.com' },
        })
          .then((res) => {
            if (!res.ok) return [] as Record<string, unknown>[];
            const parsed = asRecord(JSON.parse(res.bodyText));
            scope.recordSource({ source: 'nws:active_alerts', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
            return asArray(parsed?.features).map(asRecord).filter((f): f is Record<string, unknown> => Boolean(f));
          })
          .catch(() => [] as Record<string, unknown>[])
      : Promise.resolve([] as Record<string, unknown>[]);

    const gdeltQuery = input.commodity_keyword ?? `${input.hub_city} port freight disruption`;
    const gdeltPromise = fetcher(
      `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(gdeltQuery)}&mode=artlist&maxrecords=5&format=json`,
      { timeoutMs: 4500, headers: { Accept: 'application/json' } },
    )
      .then((res) => {
        if (!res.ok) return [] as Record<string, unknown>[];
        const parsed = asRecord(JSON.parse(res.bodyText));
        scope.recordSource({ source: 'gdelt:port_disruption_news', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return asArray(parsed?.articles).map(asRecord).filter((a): a is Record<string, unknown> => Boolean(a));
      })
      .catch(() => [] as Record<string, unknown>[]);

    const [meteoRes, accuRes, aaaRes, nwsFeatures, gdeltArticles] = await Promise.all([
      scope.callMonid('open_meteo_forecast', { place: input.hub_city, days: input.forecast_days }, { required: false }),
      scope.callMonid('accuweather_get_weather', { city: input.hub_city }, { required: false }),
      scope.callMonid('aaa_state_gas_prices', {}, { required: false }),
      nwsPromise,
      gdeltPromise,
    ]);

    if (!meteoRes && !accuRes && !aaaRes) {
      throw new RecipeUpstreamError('All live Open-Meteo, AccuWeather and AAA fuel Monid feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R50 global-commodity-freight-weather-risk');

    const mObj = asRecord(meteoRes?.value);
    const mRows = asArray(mObj?.rows).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
    const mDaily = asRecord(mObj?.daily ?? asRecord(mObj?.forecast)?.daily) ?? mObj;
    const windVals = [
      ...asArray(mDaily?.wind_speed_10m_max ?? mDaily?.windspeed_10m_max ?? mDaily?.wind_gusts_10m_max)
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v)),
      ...mRows
        .map((r) => pickNumber(r, ['wind_max', 'wind_speed_10m_max', 'wind_speed', 'wind_kmh']))
        .filter((v): v is number => v !== null),
    ];
    const precipVals = [
      ...asArray(mDaily?.precipitation_sum ?? mDaily?.rain_sum)
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v)),
      ...mRows
        .map((r) => pickNumber(r, ['precipitation_mm', 'precipitation_sum', 'rain_mm']))
        .filter((v): v is number => v !== null),
    ];
    const maxWind = windVals.length ? round2(Math.max(...windVals)) : pickNumber(mObj, ['wind_speed', 'wind_kmh', 'wind_max']);
    const precipSum = precipVals.length ? round2(precipVals.reduce((a, b) => a + b, 0)) : pickNumber(mObj, ['precipitation_mm', 'precip_sum']);

    const aData = asRecord(asRecord(accuRes?.value)?.data) ?? asRecord(accuRes?.value);
    const aCur = asRecord(aData?.current_conditions ?? aData?.current) ?? aData;
    const accuCond = pickString(aCur, ['condition', 'weather_text', 'weatherText', 'summary', 'description'])
      ?? pickString(aData, ['condition', 'weather_text', 'weatherText', 'summary', 'description']);
    const explicitTempUnit = (pickString(aCur, ['temperature_unit', 'temp_unit', 'unit']) ?? pickString(aData, ['units', 'unit']) ?? '').toUpperCase();
    let accuTemp = pickNumber(aCur, ['temperature_c', 'temp_c'])
      ?? parseTempCelsius(aCur?.temperature ?? aCur?.temp ?? aData?.temperature_c ?? aData?.temperature);
    if (accuTemp !== null && (explicitTempUnit === 'F' || explicitTempUnit === 'IMPERIAL')) {
      accuTemp = round2(((accuTemp - 32) * 5) / 9);
    } else if (accuTemp !== null && mRows.length > 0 && pickNumber(aCur, ['temperature_c', 'temp_c']) === null) {
      const omMax = pickNumber(mRows[0]!, ['temp_max']);
      const omMin = pickNumber(mRows[0]!, ['temp_min']);
      if (omMax !== null && omMin !== null) {
        const omMid = (omMax + omMin) / 2;
        const asC = ((accuTemp - 32) * 5) / 9;
        if (Math.abs(accuTemp - omMid) > 18 && Math.abs(asC - omMid) < 12) {
          accuTemp = round2(asC);
        }
      }
    }

    const aaaRec = asRecord(aaaRes?.value);
    const aaaData = asRecord(aaaRec?.data);
    const aaaRows = asArray(aaaData?.states ?? aaaRec?.states ?? aaaRec?.data ?? aaaRec?.results ?? aaaRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const targetStateName = input.us_state_code ? US_STATE_NAMES[input.us_state_code] ?? null : null;
    const matchedStateRow = input.us_state_code
      ? aaaRows.find((r) => {
          const val = (pickString(r, ['state_code', 'code', 'abbr', 'state']) ?? '').toUpperCase().trim();
          return val === input.us_state_code || (targetStateName !== null && val === targetStateName);
        })
      : aaaRows[0] ?? null;
    const stateDiesel = pickNumber(matchedStateRow ?? aaaRec, ['diesel', 'Diesel', 'diesel_price', 'avg_diesel']);
    const stateRegular = pickNumber(matchedStateRow ?? aaaRec, ['regular', 'Regular', 'regular_price', 'avg_regular']);

    const htsMatch = input.hs_code ? runtime.htsStore.findByCode(input.hs_code) : null;
    if (htsMatch) {
      scope.recordSource({
        source: `usitc:hts_${runtime.htsStore.meta.releaseName}`,
        kind: 'local_rules',
        status: 'OK',
        cost_usd: 0,
      });
    }

    const hubNeedle = input.hub_city.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const stateNeedle = targetStateName ? targetStateName.toLowerCase() : null;
    const LOGISTICS_TERM_RE = /\b(port|freight|shipping|cargo|terminal|rail|container|corridor|storm|hurricane|strike|backlog|congestion|customs)\b/i;
    const isRelevantHubArticle = (article: Record<string, unknown>): boolean => {
      const text = [
        pickString(article, ['title', 'description', 'snippet']) ?? '',
        pickString(article, ['url']) ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ');
      if (hubNeedle && text.includes(hubNeedle)) return true;
      if (stateNeedle && text.includes(stateNeedle) && LOGISTICS_TERM_RE.test(text)) return true;
      return false;
    };
    const relevantGdeltArticles = gdeltArticles.filter(isRelevantHubArticle);
    const excludedGdeltCount = gdeltArticles.length - relevantGdeltArticles.length;

    const topNws = nwsFeatures.length > 0
      ? pickString(asRecord(nwsFeatures[0]?.properties), ['headline', 'event'])
      : null;
    const severeNwsCount = nwsFeatures.filter((f) => {
      const sev = (pickString(asRecord(f.properties), ['severity']) ?? '').toLowerCase();
      return sev === 'extreme' || sev === 'severe';
    }).length;
    const headlines = relevantGdeltArticles
      .map((a) => pickString(a, ['title']))
      .filter((t): t is string => Boolean(t))
      .slice(0, 3)
      .map((t) => truncateStr(t, 110));

    let risk = 18;
    if (maxWind !== null && maxWind >= 60) risk += 30;
    else if (maxWind !== null && maxWind >= 40) risk += 15;
    if (precipSum !== null && precipSum >= 60) risk += 22;
    else if (precipSum !== null && precipSum >= 25) risk += 10;
    if (accuCond && /\b(storm|hurricane|typhoon|gale|blizzard|flood|thunderstorm|ice)\b/i.test(accuCond)) risk += 22;
    if (severeNwsCount > 0) risk += 24;
    else if (nwsFeatures.length >= 3) risk += 10;
    if (stateDiesel !== null && stateDiesel >= 4.5) risk += 10;
    if (relevantGdeltArticles.length >= 3) risk += 12;
    const boundedRisk = Math.max(0, Math.min(100, Math.round(risk)));

    const hasWeatherEvidence = maxWind !== null || precipSum !== null || Boolean(accuCond);
    const hasOperationalAlertEvidence = nwsFeatures.length > 0 || relevantGdeltArticles.length > 0;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'NORMAL_CORRIDOR_OPERATIONS';
    if (!hasWeatherEvidence && !hasOperationalAlertEvidence) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (boundedRisk >= 62) {
      verdict = 'HIGH_DISRUPTION_REROUTE_ALERT';
    } else if (boundedRisk >= 36) {
      verdict = 'ELEVATED_WEATHER_OR_FUEL_PRESSURE';
    }

    const limitations: string[] = [];
    if (!hasWeatherEvidence && !hasOperationalAlertEvidence) {
      limitations.push('No valid weather forecast telemetry or operational disruption alerts returned for this hub; normal corridor status cannot be certified.');
    }
    if (excludedGdeltCount > 0) {
      limitations.push(`Excluded ${excludedGdeltCount} GDELT article(s) unrelated to target hub "${input.hub_city}" from disruption scoring.`);
    }
    if (!input.us_state_code) limitations.push('Pass two-letter us_state_code for US NWS severe weather alerts and state-specific AAA diesel matching.');
    if (input.hs_code && !htsMatch) limitations.push(`HTS code "${input.hs_code}" was not matched in the local USITC HTSUS index.`);

    const summary = truncateStr(
      `Freight Radar (${input.hub_city}): ${verdict} (risk ${boundedRisk}/100). Wind max=${maxWind ?? 'n/a'}km/h, precip=${precipSum ?? 'n/a'}mm, NWS alerts=${nwsFeatures.length}, diesel=$${stateDiesel ?? 'n/a'}/gal, hub GDELT hits=${relevantGdeltArticles.length}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      hub_city: input.hub_city,
      disruption_risk_0_to_100: boundedRisk,
      summary,
      weather_and_alerts: {
        open_meteo_max_wind_kmh: maxWind,
        open_meteo_precip_sum_mm: precipSum,
        accuweather_condition: accuCond ? truncateStr(accuCond, 80) : null,
        accuweather_temp_c: accuTemp !== null ? round2(accuTemp) : null,
        nws_active_alerts_count: nwsFeatures.length,
        top_nws_alert: topNws ? truncateStr(topNws, 120) : null,
      },
      fuel_tariff_and_news: {
        aaa_state_diesel_usd_gal: stateDiesel !== null ? round2(stateDiesel) : null,
        aaa_national_or_state_regular_usd_gal: stateRegular !== null ? round2(stateRegular) : null,
        hts_matched_code: htsMatch ? htsMatch.record.htsno : null,
        hts_general_rate: htsMatch ? truncateStr(htsMatch.record.general, 60) : null,
        gdelt_disruption_articles: relevantGdeltArticles.length,
        top_disruption_headlines: headlines,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R50',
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
