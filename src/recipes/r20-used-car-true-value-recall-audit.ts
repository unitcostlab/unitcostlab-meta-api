import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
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

const CAP_USD = 0.08;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  vin: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, 'Must be a valid 17-character VIN.')
    .describe('17-character Vehicle Identification Number (VIN), e.g. "5YJ3E1EA5PF512345".'),
  asking_price_usd: z.number().min(500).max(500_000).optional()
    .describe('Optional dealer asking price in USD to calculate markup vs CARFAX & Edmunds fair value.'),
  zip: z.string().trim().regex(/^\d{5}$/, 'Must be a 5-digit US ZIP code.').optional()
    .describe('Optional 5-digit US ZIP code to pull nearby Edmunds comparable listings and dealer distance.'),
  make: z.string().trim().min(2).max(40).optional()
    .describe('Optional vehicle make slug (e.g. "toyota", "honda", "tesla") when overriding VIN decode.'),
  model: z.string().trim().min(1).max(60).optional()
    .describe('Optional vehicle model slug (e.g. "camry", "civic", "model-3") for comparable search.'),
  year: z.number().int().min(1985).max(2028).optional()
    .describe('Optional model year (e.g. 2023) to narrow Edmunds inventory comps and NHTSA recall checks.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'BUY_GOOD_DEAL',
    'FAIR_MARKET',
    'NEGOTIATE_OVERPRICED',
    'WALK_AWAY_HISTORY_OR_RECALL',
    'LIMITED_EVIDENCE',
  ]),
  vin: z.string(),
  vehicle: z.object({
    year: z.number().int().nullable(),
    make: z.string().nullable(),
    model: z.string().nullable(),
    trim: z.string().nullable(),
    mileage: z.number().int().nullable(),
  }),
  summary: z.string(),
  valuation: z.object({
    asking_price_usd: z.number().nullable(),
    carfax_one_price_usd: z.number().nullable(),
    carfax_badge: z.string().nullable(),
    edmunds_price_usd: z.number().nullable(),
    local_comp_median_usd: z.number().nullable(),
    local_comps_sampled: z.number().int(),
    estimated_fair_value_usd: z.number().nullable(),
    dealer_markup_pct: z.number().nullable(),
    suggested_offer_usd: z.number().nullable(),
  }),
  history_and_recalls: z.object({
    accidents_reported: z.boolean().nullable(),
    owner_count: z.number().int().nullable(),
    service_records_count: z.number().int().nullable(),
    commercial_or_fleet_use: z.boolean().nullable(),
    nhtsa_recalls_count: z.number().int().nullable(),
    top_recalls: z.array(z.string()).max(4),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function pickBool(obj: Record<string, unknown> | null, keys: string[]): boolean | null {
  if (!obj) return null;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v > 0;
    if (typeof v === 'string') {
      if (/^(true|yes|1)$/i.test(v.trim())) return true;
      if (/^(false|no|0)$/i.test(v.trim())) return false;
    }
  }
  return null;
}

export const r20 = defineRecipe({
  id: 'R20',
  slug: 'used-car-true-value-recall-audit',
  mcpName: 'audit_used_car_value_and_recalls',
  shortLabel: 'Used Car Value & Recalls',
  title: 'Used Car True Value, Dealer Markup & NHTSA Recall Audit',
  domain: 'Automotive Valuation & Consumer Protection',
  audience: 'Car buyers, auto-buying agents, fleet managers, and dealer underwriters',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–12s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'automotive', 'carfax', 'edmunds', 'nhtsa'],
  requiredIngredients: ['carfax_value', 'carfax_history', 'edmunds_vehicle'],
  optionalIngredients: ['carfax_listing', 'edmunds_inventory'],
  freeSources: ['NHTSA vPIC official VIN decoder API', 'NHTSA official federal safety recalls API'],
  description: 'Cross-checks CARFAX valuation, accident/owner history, Edmunds listing & ZIP comps, and live NHTSA federal recalls by VIN to expose dealer markup and safety risks.',
  inputExample: {
    vin: '5YJ3E1EA5PF512345',
    asking_price_usd: 29900,
    zip: '94107',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'used-car-true-value-recall-audit',
    mcpName: 'audit_used_car_value_and_recalls',
    useWhen: 'Use before buying or negotiating a used US vehicle by VIN to verify CARFAX fair value, accident history, Edmunds comps and open NHTSA recalls.',
    minimumInput: 'Requires a 17-character vin (optional asking_price_usd and 5-digit zip).',
    valueAndOutput: 'Fuses CARFAX valuation/history, Edmunds market comps and NHTSA federal recalls into dealer markup %, hazard flags and a target offer.',
    scopeBoundary: 'Not for auto insurance quotes, financing approval, or non-US vehicle registrations.',
    llmsRoutingTask: 'Audit a US used car VIN across CARFAX value/history, Edmunds comps and NHTSA safety recalls',
    registryTitle: 'Used Car True Value & NHTSA Recall Audit | UnitCostLab',
    registryDescription: 'CARFAX × Edmunds × NHTSA VIN valuation, history & safety recall audit — $0.40/call ($0 on errors).',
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

    const nhtsaVinPromise = fetcher(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(input.vin)}?format=json`,
      { timeoutMs: 5500, headers: { Accept: 'application/json' } },
    )
      .then((res) => {
        if (!res.ok) return null;
        const parsed = JSON.parse(res.bodyText) as Record<string, unknown>;
        const row = asRecord(asArray(parsed.Results)[0]);
        if (!pickString(row, ['Make']) || !pickString(row, ['Model']) || !pickNumber(row, ['ModelYear']) ||
            (row?.VIN && String(row.VIN).toUpperCase() !== input.vin)) throw Error('Incomplete or mismatched VIN decode');
        scope.recordSource({ source: 'nhtsa:vpic_vin_decode', kind: 'official_live', status: 'OK', cost_usd: 0 });
        return row;
      })
      .catch(() => {
        scope.recordSource({ source: 'nhtsa:vpic_vin_decode', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
        return null;
      });

    const [cfVal, cfHist, cfList, edmVeh, vpicRow] = await Promise.all([
      scope.callMonid('carfax_value', { vin: input.vin }),
      scope.callMonid('carfax_history', { vin: input.vin }),
      scope.callMonid('carfax_listing', { vin: input.vin, ...(input.zip ? { zip: input.zip } : {}) }),
      scope.callMonid('edmunds_vehicle', { vin: input.vin }),
      nhtsaVinPromise,
    ]);

    const cfValObj = asRecord(cfVal?.value);
    const cfHistObj = asRecord(cfHist?.value);
    const cfListObj = asRecord(cfList?.value);
    const edmObj = asRecord(edmVeh?.value);

    const decodedMake = input.make ?? pickString(vpicRow, ['Make']) ?? pickString(cfListObj, ['make']) ?? pickString(edmObj, ['make']);
    const decodedModel = input.model ?? pickString(vpicRow, ['Model']) ?? pickString(cfListObj, ['model']) ?? pickString(edmObj, ['model']);
    const decodedYear = input.year
      ?? (pickNumber(vpicRow, ['ModelYear']) ? Math.round(pickNumber(vpicRow, ['ModelYear'])!) : null)
      ?? (pickNumber(cfListObj, ['year']) ? Math.round(pickNumber(cfListObj, ['year'])!) : null)
      ?? (pickNumber(edmObj, ['year']) ? Math.round(pickNumber(edmObj, ['year'])!) : null);
    const trim = pickString(vpicRow, ['Trim']) ?? pickString(cfListObj, ['trim']) ?? pickString(edmObj, ['trim']);
    const mileageRaw = pickNumber(cfListObj, ['mileage', 'odometer']) ?? pickNumber(edmObj, ['mileage', 'odometer']);
    const mileage = mileageRaw !== null ? Math.round(mileageRaw) : null;

    const vehicleKey = (value: string) => value.toLowerCase().replace(/[\s-]/g, '');
    const vinRows = [vpicRow, cfListObj, edmObj].filter((r): r is Record<string, unknown> => Boolean(r));
    const vehicleMatched = vinRows.some(r =>
      pickString(r, ['Make', 'make']) && pickString(r, ['Model', 'model']) && pickNumber(r, ['ModelYear', 'year'])) &&
      vinRows.every(row => {
        const make = pickString(row, ['Make', 'make']);
        const model = pickString(row, ['Model', 'model']);
        const year = pickNumber(row, ['ModelYear', 'year']);
        const vin = pickString(row, ['VIN', 'vin']);
        return (!vin || vin.toUpperCase() === input.vin) &&
          (!make || vehicleKey(make) === vehicleKey(decodedMake ?? '')) &&
          (!model || vehicleKey(model) === vehicleKey(decodedModel ?? '')) &&
          (!year || year === decodedYear);
      });

    const [edmInv, recallsResult] = await Promise.all([
      input.zip && decodedMake && decodedModel
        ? scope.callMonid('edmunds_inventory', {
            zip: input.zip,
            make: decodedMake.toLowerCase().replace(/\s+/g, '-'),
            model: decodedModel.toLowerCase().replace(/\s+/g, '-'),
            ...(decodedYear ? { year: String(decodedYear) } : {}),
            condition: 'used',
            radius: 75,
          })
        : Promise.resolve(null),
      vehicleMatched && decodedMake && decodedModel && decodedYear
        ? fetcher(
            `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(decodedMake)}&model=${encodeURIComponent(decodedModel)}&modelYear=${decodedYear}`,
            { timeoutMs: 5500, headers: { Accept: 'application/json' } },
          )
            .then((res) => {
              if (!res.ok) {
                scope.recordSource({ source: 'nhtsa:recalls_api', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
                return { verified: false, rows: [] as Record<string, unknown>[] };
              }
              const parsed = JSON.parse(res.bodyText) as Record<string, unknown>;
              const raw = parsed.results ?? parsed.Results;
              const count = parsed.Count ?? parsed.count;
              const rows = asArray(raw).map(asRecord).filter((r): r is Record<string, unknown> => r !== null);
              const same = (a: string | null, b: string) => vehicleKey(a ?? '') === vehicleKey(b);
              if (res.truncated || !Array.isArray(raw) || rows.length !== raw.length ||
                  !/^\d+$/.test(String(count)) || Number(count) !== rows.length ||
                  rows.some(r => !same(pickString(r, ['Make', 'make']), decodedMake)
                    || !same(pickString(r, ['Model', 'model']), decodedModel)
                    || String(r.ModelYear ?? r.modelYear ?? r.year) !== String(decodedYear)
                    || !pickString(r, ['NHTSACampaignNumber', 'campaignNumber']))) {
                throw Error('Incomplete or mismatched NHTSA recall results');
              }
              scope.recordSource({ source: 'nhtsa:recalls_api', kind: 'official_live', status: 'OK', cost_usd: 0 });
              return { verified: true, rows };
            })
            .catch(() => {
              scope.recordSource({ source: 'nhtsa:recalls_api', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
              return { verified: false, rows: [] as Record<string, unknown>[] };
            })
        : Promise.resolve({ verified: false, rows: [] as Record<string, unknown>[] }),
    ]);
    const recallsRaw = recallsResult.rows;
    const recallsVerified = recallsResult.verified;

    const liveMonidOk = [cfVal, cfHist, cfList, edmVeh, edmInv].filter(Boolean).length;
    if (liveMonidOk === 0) {
      throw new RecipeUpstreamError('All live automotive valuation Monid sources failed for this VIN ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R20 used-car-true-value-recall-audit');

    const carfaxOnePrice = pickNumber(cfValObj, ['onePrice', 'carfaxValue', 'estimatedValue', 'fairValue']);
    const carfaxListPrice = pickNumber(cfValObj, ['listPrice', 'listingPrice', 'price']) ?? pickNumber(cfListObj, ['price', 'listPrice']);
    const carfaxBadge = pickString(cfValObj, ['badge', 'valueBadge', 'rating']) ?? pickString(cfListObj, ['badge']);
    const edmundsPrice = pickNumber(edmObj, ['price', 'listPrice', 'displayPrice', 'tmvPrice']);

    const edmInvObj = asRecord(edmInv?.value);
    const compRows = asArray(edmInvObj?.listings ?? edmInvObj?.results ?? edmInv?.value).slice(0, 21);
    const compPrices = compRows
      .map((r) => pickNumber(asRecord(r), ['price', 'listPrice', 'displayPrice']))
      .filter((v): v is number => v !== null && v > 500);
    const compMedian = compPrices.length ? round2(median(compPrices)!) : null;

    const asking = input.asking_price_usd ?? carfaxListPrice ?? edmundsPrice;
    const benchmarks = [carfaxOnePrice, edmundsPrice, compMedian].filter((v): v is number => v !== null && v > 500);
    const fairValue = benchmarks.length ? round2(median(benchmarks)!) : null;
    const markupPct = asking && fairValue ? round2(((asking - fairValue) / fairValue) * 100) : null;

    const accidents = pickBool(cfHistObj, ['hasAccidents', 'accidentReported', 'accidents', 'damageReported']);
    const ownerCountRaw = pickNumber(cfHistObj, ['ownerCount', 'owners', 'numberOfOwners']) ?? pickNumber(cfListObj, ['ownerCount']);
    const ownerCount = ownerCountRaw !== null ? Math.round(ownerCountRaw) : null;
    const serviceCountRaw = pickNumber(cfHistObj, ['serviceRecordCount', 'serviceRecords', 'serviceHistoryCount']);
    const serviceCount = serviceCountRaw !== null ? Math.round(serviceCountRaw) : null;
    const fleetUse = pickBool(cfHistObj, ['isFleet', 'commercialUse', 'rentalUse', 'fleetUse']);

    // The model-level NHTSA results alone cannot establish repair status for an individual VIN.
    const cfOpenRecallsNum = pickNumber(cfHistObj, ['openRecalls', 'open_recalls', 'unremediedRecalls', 'openRecallCount']);
    const cfOpenRecallsBool = pickBool(cfHistObj, ['hasOpenRecall', 'recallOpen', 'unremediedRecall']);
    const cfRecallList = asArray(cfHistObj?.recalls).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
    const cfOpenInList = cfRecallList.filter((r) => {
      const remedied = pickBool(r, ['remedied', 'completed', 'fixed']);
      const status = (pickString(r, ['status', 'remedyStatus']) ?? '').toLowerCase();
      return remedied === false || /open|incomplete|unremedied|pending/.test(status);
    }).length;
    const unremediedRecallCount = Math.max(cfOpenRecallsNum ?? 0, cfOpenRecallsBool === true ? 1 : 0, cfOpenInList);
    const reportedVin = pickString(cfHistObj, ['vin', 'VIN']);
    const vinRepairStatusChecked = (!reportedVin || reportedVin.toUpperCase() === input.vin) && (
      cfOpenRecallsNum === 0 || cfOpenRecallsBool === false ||
      (cfRecallList.length > 0 && cfRecallList.length === asArray(cfHistObj?.recalls).length &&
        recallsRaw.every(campaign => cfRecallList.some(history =>
          pickString(history, ['NHTSACampaignNumber', 'campaignNumber', 'campaign_number']) ===
          pickString(campaign, ['NHTSACampaignNumber', 'campaignNumber']))) && cfRecallList.every(r =>
          r.remedied === true || r.completed === true || r.fixed === true ||
          /^(remedied|completed|fixed)$/i.test(pickString(r, ['status', 'remedyStatus']) ?? '')))
    );

    const topRecalls = recallsRaw.slice(0, 4).map((r) => {
      const comp = pickString(r, ['Component', 'component']) ?? 'Safety component';
      const summary = pickString(r, ['Summary', 'Consequence']) ?? 'NHTSA model recall campaign';
      return truncateStr(`${comp}: ${summary}`, 150);
    });

    const riskFlags: string[] = [];
    if (!recallsVerified) {
      riskFlags.push('NHTSA safety recall lookup did not complete for this vehicle — do NOT assume zero recalls.');
    }
    if (unremediedRecallCount > 0) {
      riskFlags.push(`${unremediedRecallCount} open/unremedied safety recall(s) detected — pause purchase until dealer proves completion for this VIN.`);
    }
    if (accidents === true) riskFlags.push('CARFAX reports prior accident or damage history — require frame inspection and 10–15% discount.');
    if (fleetUse === true) riskFlags.push('Vehicle history indicates commercial/rental/fleet usage with elevated wear risk.');
    if (ownerCount !== null && ownerCount >= 3) riskFlags.push(`High ownership turnover (${ownerCount} owners) increases undocumented maintenance risk.`);
    if (markupPct !== null && markupPct >= 8) riskFlags.push(`Asking price sits +${markupPct}% above cross-source fair market benchmark.`);

    const historyDiscount = (accidents ? 0.1 : 0) + (fleetUse ? 0.05 : 0);
    const suggestedOffer = fairValue !== null ? Math.round(fairValue * (1 - historyDiscount - 0.03)) : null;

    // High-consequence safety guard:
    // 1. Any confirmed open/unremedied recall pauses buy recommendation (WALK_AWAY_HISTORY_OR_RECALL).
    // 2. Missing vehicle decode or failed NHTSA recall check blocks BUY_GOOD_DEAL and never certifies recall-clear.
    let verdict: z.infer<typeof outputSchema>['verdict'] = 'FAIR_MARKET';
    if (unremediedRecallCount > 0 || (accidents === true && (markupPct ?? 0) > 0)) {
      verdict = 'WALK_AWAY_HISTORY_OR_RECALL';
    } else if (!recallsVerified || !vinRepairStatusChecked || fairValue === null || accidents === null) {
      verdict = markupPct !== null && markupPct >= 7 ? 'NEGOTIATE_OVERPRICED' : 'LIMITED_EVIDENCE';
    } else if (markupPct !== null && markupPct >= 7) {
      verdict = 'NEGOTIATE_OVERPRICED';
    } else if ((markupPct !== null && markupPct <= -3 && accidents !== true) || (carfaxBadge?.toUpperCase() === 'GREAT' && accidents !== true)) {
      verdict = 'BUY_GOOD_DEAL';
    }

    const limitations: string[] = [];
    if (!recallsVerified) limitations.push('Vehicle decode or NHTSA recall feed unavailable; recall clearance is unverified (do not treat 0 as recall-free).');
    if (!vinRepairStatusChecked) limitations.push('VIN-specific recall repair completion was not independently confirmed by dealer service logs.');
    if (!cfVal) limitations.push('CARFAX Value unavailable (VIN may not be an active CARFAX listing).');
    if (!edmVeh) limitations.push('Edmunds direct VIN lookup unavailable; rely on CARFAX & comps.');
    if (!input.zip) limitations.push('Pass 5-digit zip to include local Edmunds dealer inventory comparables.');

    const label = [decodedYear, decodedMake, decodedModel].filter(Boolean).join(' ') || input.vin;
    const recallSummaryText = recallsVerified ? `${recallsRaw.length} NHTSA recalls` : 'NHTSA recalls UNVERIFIED';
    const summary = truncateStr(
      `${label} (${input.vin}): ${verdict}. Fair value ~$${fairValue ?? 'n/a'} vs asking $${asking ?? 'n/a'}${markupPct !== null ? ` (${markupPct > 0 ? '+' : ''}${markupPct}%)` : ''}; ${recallSummaryText}; accidents=${accidents ?? 'unknown'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      vin: input.vin,
      vehicle: { year: decodedYear, make: decodedMake, model: decodedModel, trim, mileage },
      summary,
      valuation: {
        asking_price_usd: asking,
        carfax_one_price_usd: carfaxOnePrice,
        carfax_badge: carfaxBadge,
        edmunds_price_usd: edmundsPrice,
        local_comp_median_usd: compMedian,
        local_comps_sampled: compPrices.length,
        estimated_fair_value_usd: fairValue,
        dealer_markup_pct: markupPct,
        suggested_offer_usd: suggestedOffer,
      },
      history_and_recalls: {
        accidents_reported: accidents,
        owner_count: ownerCount,
        service_records_count: serviceCount,
        commercial_or_fleet_use: fleetUse,
        nhtsa_recalls_count: recallsVerified ? recallsRaw.length : null,
        top_recalls: topRecalls,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R20',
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
