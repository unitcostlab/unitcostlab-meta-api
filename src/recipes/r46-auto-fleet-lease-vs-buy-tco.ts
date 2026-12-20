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

const inputSchema = z.strictObject({
  vin: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, 'Must be a valid 17-character VIN.')
    .describe('17-character US vehicle VIN for CARFAX payment/value and Edmunds pricing lookup (e.g. "5YJ3E1EA5PF512345").'),
  state_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/)
    .describe('Two-letter US state code for AAA live gasoline & EV public charging rates (e.g. "CA", "TX", "NY").'),
  zip: z.string().trim().regex(/^\d{5}$/)
    .describe('5-digit US ZIP code for Cars.com dealership comparable listings (e.g. "94107").'),
  make: z.string().trim().min(2).max(40).optional()
    .describe('Optional vehicle make slug for Cars.com comps (e.g. "tesla", "toyota", "ford").'),
  model: z.string().trim().min(1).max(60).optional()
    .describe('Optional vehicle model slug for Cars.com comps (e.g. "model-3", "camry", "f-150").'),
  powertrain: z.enum(['gas', 'hybrid', 'ev']).default('gas')
    .describe('Vehicle powertrain type to select AAA state gas vs public EV kWh energy pricing (default "gas").'),
  annual_miles: z.number().int().min(3_000).max(40_000).default(12_000)
    .describe('Expected annual mileage for 36-month fuel/charging cost projection (default 12000).'),
  monthly_lease_quote_usd: z.number().min(100).max(5_000).optional()
    .describe('Optional dealer monthly lease quote in USD (excluding down payment) to benchmark against buy-and-resell TCO.'),
  lease_due_at_signing_usd: z.number().min(0).max(30_000).default(3_000)
    .describe('Upfront cash due at lease signing in USD (default 3000).'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'BUY_FINANCE_WINS_36M',
    'LEASE_WINS_36M',
    'CLOSE_CALL_NEGOTIATE_TERMS',
    'RECALL_HOLD_VERIFY_BEFORE_SIGNING',
    'LIMITED_EVIDENCE',
  ]),
  vin: z.string(),
  state_code: z.string(),
  powertrain: z.enum(['gas', 'hybrid', 'ev']),
  summary: z.string(),
  pricing_and_energy: z.object({
    estimated_vehicle_price_usd: z.number().nullable(),
    carfax_est_monthly_loan_usd: z.number().nullable(),
    cars_com_comp_median_usd: z.number().nullable(),
    cars_com_comps_sampled: z.number().int(),
    state_regular_gas_usd_gal: z.number().nullable(),
    state_ev_kwh_usd: z.number().nullable(),
    nhtsa_recalls_count: z.number().int().nullable(),
  }),
  tco_36m_comparison: z.object({
    buy_36m_net_cost_usd: z.number().nullable(),
    lease_36m_net_cost_usd: z.number().nullable(),
    energy_36m_cost_usd: z.number().nullable(),
    buy_minus_lease_delta_usd: z.number().nullable(),
    assumed_residual_36m_pct: z.number(),
  }),
  decision_boundaries: z.object({
    breakeven_monthly_lease_usd: z.number(),
    breakeven_36m_residual_pct: z.number().nullable(),
    monthly_lease_sensitivity_usd: z.object({ low: z.number(), high: z.number() }).optional(),
  }).optional(),
  stress_scenarios: z.array(z.object({
    scenario: z.enum(['residual_minus_10pp', 'energy_plus_25pct', 'mileage_plus_25pct']),
    buy_36m_net_cost_usd: z.number(),
    lease_36m_net_cost_usd: z.number(),
    buy_minus_lease_delta_usd: z.number(),
    winner: z.enum(['BUY', 'LEASE', 'CLOSE_CALL']),
  })).max(3).optional(),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function calcMedian(vals: number[]): number | null {
  if (!vals.length) return null;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export const r46 = defineRecipe({
  id: 'R46',
  slug: 'auto-fleet-lease-vs-buy-tco',
  mcpName: 'underwrite_auto_lease_vs_buy_tco',
  shortLabel: 'Auto Lease vs Buy TCO',
  title: 'US Auto Lease vs Buy 36-Month Total Cost Underwriter',
  domain: 'Automotive Finance & Fleet TCO Underwriting',
  audience: 'Fleet managers, corporate auto-leasing analysts, and US vehicle buyers',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–18s live CARFAX × Edmunds × Cars.com × AAA Fuel/EV × NHTSA',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'automotive', 'lease-vs-buy', 'tco', 'carfax', 'cars.com', 'aaa'],
  requiredIngredients: ['carfax_estimated_payment', 'carfax_value', 'edmunds_vehicle', 'aaa_state_price_details'],
  optionalIngredients: ['cars_search_listings', 'aaa_ev_charging_prices'],
  freeSources: ['NHTSA vPIC VIN Decoder & Federal Safety Recalls API', 'Deterministic 36-month depreciation & TCO engine'],
  description: 'Underwrites 36-month US auto lease-vs-buy total cost of ownership by fusing CARFAX payment/value, Edmunds price, Cars.com comps, AAA state gas & EV kWh rates and NHTSA recalls.',
  inputExample: {
    vin: '5YJ3E1EA5PF512345',
    state_code: 'CA',
    zip: '94107',
    make: 'tesla',
    model: 'model-3',
    powertrain: 'ev',
    monthly_lease_quote_usd: 449,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'auto-fleet-lease-vs-buy-tco',
    mcpName: 'underwrite_auto_lease_vs_buy_tco',
    useWhen: 'Use when comparing 36-month US auto lease vs buy TCO including state gas or EV charging costs.',
    minimumInput: 'Requires 17-char vin, US state_code and 5-digit zip (optional make, model, powertrain).',
    valueAndOutput: 'Fuses CARFAX payment/value, Edmunds, Cars.com comps, AAA fuel/EV rates and NHTSA recalls into a 36m verdict.',
    scopeBoundary: 'Not for auto insurance quotes, standalone accident title checks, or non-US vehicles.',
    llmsRoutingTask: 'Underwrite 36-month US auto lease vs buy TCO with CARFAX payment/value, Edmunds, Cars.com comps, AAA fuel/EV rates and NHTSA recalls',
    registryTitle: 'US Auto Lease vs Buy 36-Month TCO Underwriter | UnitCostLab',
    registryDescription: 'CARFAX × Edmunds × Cars.com × AAA fuel/EV × NHTSA 36-month lease vs buy TCO — $0.40/call.',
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

    const vpicPromise = fetcher(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(input.vin)}?format=json`,
      { timeoutMs: 4500, headers: { Accept: 'application/json' } },
    )
      .then((res) => {
        if (!res.ok) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        const row = asRecord(asArray(parsed?.Results)[0]);
        if (!row || res.truncated || !row.Make || !row.Model || !row.ModelYear || (row.VIN && row.VIN !== input.vin)) return null;
        scope.recordSource({ source: 'nhtsa:vpic_vin_decode', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return row;
      })
      .catch(() => null);

    const [cfPayRes, cfValRes, edmRes, aaaGasRes, aaaEvRes, vpicRow] = await Promise.all([
      scope.callMonid('carfax_estimated_payment', { vin: input.vin }, { required: false }),
      scope.callMonid('carfax_value', { vin: input.vin }, { required: false }),
      scope.callMonid('edmunds_vehicle', { vin: input.vin }, { required: false }),
      scope.callMonid('aaa_state_price_details', { state_code: input.state_code }, { required: false }),
      input.powertrain === 'ev'
        ? scope.callMonid('aaa_ev_charging_prices', {}, { required: false })
        : Promise.resolve(null),
      vpicPromise,
    ]);

    const edmObj = asRecord(edmRes?.value);
    const make = (input.make ?? pickString(vpicRow, ['Make']) ?? pickString(edmObj, ['make']) ?? '').toLowerCase().trim();
    const model = (input.model ?? pickString(vpicRow, ['Model']) ?? pickString(edmObj, ['model']) ?? '').toLowerCase().trim();
    const modelYearRaw = pickNumber(vpicRow, ['ModelYear']) ?? pickNumber(edmObj, ['year']);
    const modelYear = modelYearRaw !== null ? Math.round(modelYearRaw) : null;

    const [carsRes, recallsCount] = await Promise.all([
      make && model
        ? scope.callMonid(
            'cars_search_listings',
            { make: make.replace(/\s+/g, '_'), model: model.replace(/\s+/g, '_'), zip: input.zip, distance: 75, page: 1 },
            { required: false },
          )
        : Promise.resolve(null),
      make && model && modelYear
        ? fetcher(
            `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${modelYear}`,
            { timeoutMs: 4500, headers: { Accept: 'application/json' } },
          )
            .then((res) => {
              if (!res.ok || res.truncated) throw Error('Recall query failed');
              const parsed = asRecord(JSON.parse(res.bodyText));
              if (!Array.isArray(parsed?.results) || (parsed.Count !== undefined && Number(parsed.Count) !== parsed.results.length)) {
                throw Error('Incomplete recall records');
              }
              scope.recordSource({ source: 'nhtsa:recalls_api', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
              return asArray(parsed?.results).length;
            })
            .catch(() => {
              scope.recordSource({ source: 'nhtsa:recalls_api', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
              return null;
            })
        : Promise.resolve(null),
    ]);

    if (!cfPayRes && !cfValRes && !edmRes && !aaaGasRes && !aaaEvRes && !carsRes) {
      throw new RecipeUpstreamError('All live automotive finance & AAA energy Monid feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R46 auto-fleet-lease-vs-buy-tco');

    const cfPayObj = asRecord(asRecord(cfPayRes?.value)?.data) ?? asRecord(cfPayRes?.value);
    const cfValObj = asRecord(asRecord(cfValRes?.value)?.data) ?? asRecord(cfValRes?.value);
    const edmDataObj = asRecord(edmObj?.data) ?? edmObj;
    const estLoanMonthly = pickNumber(cfPayObj, ['monthlyPayment', 'monthly_payment', 'estimatedPayment', 'payment']);
    const cfPrice = pickNumber(cfValObj, ['onePrice', 'carfaxValue', 'estimatedValue', 'listPrice', 'price']);
    const edmPrice = pickNumber(edmDataObj, ['price', 'listPrice', 'displayPrice', 'tmvPrice']);

    const carsObj = asRecord(carsRes?.value);
    const carsData = asRecord(carsObj?.data);
    const carsRows = asArray(carsData?.listings ?? carsObj?.listings ?? carsObj?.results ?? carsObj?.vehicles ?? carsRes?.value).slice(0, 20);
    const carsPrices = carsRows
      .map((r) => pickNumber(asRecord(r), ['price', 'list_price', 'listPrice']))
      .filter((v): v is number => v !== null && v > 1_000);
    const carsMedian = carsPrices.length ? round2(calcMedian(carsPrices)!) : null;

    const pricePool = [cfPrice, edmPrice, carsMedian].filter((v): v is number => v !== null && v > 1_000);
    const vehiclePrice = pricePool.length ? round2(calcMedian(pricePool)!) : null;

    // AAA state gas & EV parsing (handles nested data.prices.Regular strings/objects and data.ev_data rows)
    const gasObj = asRecord(asRecord(aaaGasRes?.value)?.data) ?? asRecord(aaaGasRes?.value);
    const gasPrices = asRecord(gasObj?.prices ?? gasObj?.current);
    const regularNode = gasPrices?.Regular ?? gasPrices?.regular ?? gasPrices?.['Regular Unleaded'];
    const regularFromNode = typeof regularNode === 'object' && regularNode !== null
      ? pickNumber(asRecord(regularNode), ['current', 'Current Avg.', 'today', 'price', 'avg', 'average'])
      : parseAnyNumber(regularNode);
    const stateGas = regularFromNode
      ?? pickNumber(gasObj, ['regular', 'Regular', 'regular_gas', 'current_regular', 'avg_regular', 'price'])
      ?? pickNumber(gasPrices, ['regular', 'Regular', 'regular_gas']);

    let stateEvKwh: number | null = null;
    if (aaaEvRes?.value) {
      const evRec = asRecord(aaaEvRes.value);
      const evData = asRecord(evRec?.data);
      const evRows = asArray(evData?.ev_data ?? evRec?.ev_data ?? evRec?.states ?? evRec?.data ?? evRec?.results ?? aaaEvRes.value)
        .map(asRecord)
        .filter((r): r is Record<string, unknown> => Boolean(r));
      const matchedEv = evRows.find((r) => {
        const code = (pickString(r, ['LOCATION_STATE', 'state_code', 'code', 'abbr', 'state']) ?? '').toUpperCase();
        return code === input.state_code;
      });
      stateEvKwh = pickNumber(matchedEv ?? null, ['ev_costperkwh', 'price', 'kwh_price', 'ev_charging_price', 'average', 'rate'])
        ?? pickNumber(evRec, ['national_average', 'average']);
    }

    const totalMiles36m = input.annual_miles * 3;
    const energy36m =
      input.powertrain === 'ev'
        ? round2((totalMiles36m / 3.4) * (stateEvKwh ?? 0.36))
        : input.powertrain === 'hybrid'
          ? round2((totalMiles36m / 46) * (stateGas ?? 3.55))
          : round2((totalMiles36m / 28) * (stateGas ?? 3.55));

    const residualPct = input.powertrain === 'ev' ? 50 : input.powertrain === 'hybrid' ? 60 : 57;
    let buyNet36m: number | null = null;
    let leaseNet36m: number | null = null;
    let decisionBoundaries: z.infer<typeof outputSchema>['decision_boundaries'];
    let stressScenarios: Array<{
      scenario: 'residual_minus_10pp' | 'energy_plus_25pct' | 'mileage_plus_25pct';
      buy_36m_net_cost_usd: number;
      lease_36m_net_cost_usd: number;
      buy_minus_lease_delta_usd: number;
      winner: 'BUY' | 'LEASE' | 'CLOSE_CALL';
    }> | undefined;
    if (vehiclePrice !== null) {
      const residualValue = vehiclePrice * (residualPct / 100);
      const financeCarry = estLoanMonthly !== null ? Math.max(0, estLoanMonthly * 36 - vehiclePrice * 0.48) : vehiclePrice * 0.085;
      const buyMaint = input.powertrain === 'ev' ? 1_200 : 2_100;
      buyNet36m = round2((vehiclePrice - residualValue) + financeCarry + buyMaint + energy36m);

      const monthlyLease = input.monthly_lease_quote_usd;
      const leaseFees = 695 + 395;
      const breakevenMonthlyLease = round2(Math.max(0, (buyNet36m - input.lease_due_at_signing_usd - leaseFees - energy36m) / 35));
      if (monthlyLease === undefined) {
        decisionBoundaries = {
          breakeven_monthly_lease_usd: breakevenMonthlyLease,
          breakeven_36m_residual_pct: null,
          monthly_lease_sensitivity_usd: {
            low: round2(Math.max(0, breakevenMonthlyLease - vehiclePrice * 0.1 / 35)),
            high: round2(breakevenMonthlyLease + vehiclePrice * 0.1 / 35),
          },
        };
      } else {
        leaseNet36m = round2(input.lease_due_at_signing_usd + monthlyLease * 35 + leaseFees + energy36m);
        const breakevenResidualPct = round2(
          Math.max(0, Math.min(100, ((vehiclePrice + financeCarry + buyMaint + energy36m - leaseNet36m) / vehiclePrice) * 100)),
        );
        decisionBoundaries = {
          breakeven_monthly_lease_usd: breakevenMonthlyLease,
          breakeven_36m_residual_pct: breakevenResidualPct,
        };

        const pickWinner = (delta: number): 'BUY' | 'LEASE' | 'CLOSE_CALL' =>
          delta <= -1_500 ? 'BUY' : delta >= 1_500 ? 'LEASE' : 'CLOSE_CALL';

        const rStressPct = Math.max(0, residualPct - 10);
        const buyResStress = round2((vehiclePrice * (1 - rStressPct / 100)) + financeCarry + buyMaint + energy36m);
        const deltaResStress = round2(buyResStress - leaseNet36m);

        const eStress = round2(energy36m * 1.25);
        const buyEnergyStress = round2((vehiclePrice - residualValue) + financeCarry + buyMaint + eStress);
        const leaseEnergyStress = round2(input.lease_due_at_signing_usd + monthlyLease * 35 + leaseFees + eStress);
        const deltaEnergyStress = round2(buyEnergyStress - leaseEnergyStress);

        const milesStress36m = Math.round(totalMiles36m * 1.25);
        const excessMiles = Math.max(0, milesStress36m - 36_000);
        const leaseOverageUsd = excessMiles * 0.25;
        const buyWearUsd = excessMiles * 0.10 + 300;
        const buyMileStress = round2((vehiclePrice - residualValue) + financeCarry + buyMaint + buyWearUsd + eStress);
        const leaseMileStress = round2(input.lease_due_at_signing_usd + monthlyLease * 35 + leaseFees + leaseOverageUsd + eStress);
        const deltaMileStress = round2(buyMileStress - leaseMileStress);

        stressScenarios = [
          { scenario: 'residual_minus_10pp', buy_36m_net_cost_usd: buyResStress, lease_36m_net_cost_usd: leaseNet36m, buy_minus_lease_delta_usd: deltaResStress, winner: pickWinner(deltaResStress) },
          { scenario: 'energy_plus_25pct', buy_36m_net_cost_usd: buyEnergyStress, lease_36m_net_cost_usd: leaseEnergyStress, buy_minus_lease_delta_usd: deltaEnergyStress, winner: pickWinner(deltaEnergyStress) },
          { scenario: 'mileage_plus_25pct', buy_36m_net_cost_usd: buyMileStress, lease_36m_net_cost_usd: leaseMileStress, buy_minus_lease_delta_usd: deltaMileStress, winner: pickWinner(deltaMileStress) },
        ];
      }
    }
    const deltaBuyMinusLease = buyNet36m !== null && leaseNet36m !== null ? round2(buyNet36m - leaseNet36m) : null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'CLOSE_CALL_NEGOTIATE_TERMS';
    if (vehiclePrice === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (recallsCount !== null && recallsCount >= 3) {
      verdict = 'RECALL_HOLD_VERIFY_BEFORE_SIGNING';
    } else if (deltaBuyMinusLease === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (deltaBuyMinusLease <= -1_500) {
      verdict = 'BUY_FINANCE_WINS_36M';
    } else if (deltaBuyMinusLease !== null && deltaBuyMinusLease >= 1_500) {
      verdict = 'LEASE_WINS_36M';
    }

    const limitations: string[] = [];
    if (!input.monthly_lease_quote_usd) limitations.push('No dealer lease quote. The sensitivity range shows break-even rents at ±10 percentage points of resale value. The break-even assumes the initial payment includes month one.');
    if (recallsCount === null) limitations.push('Safety recall coverage unavailable. Verify VIN-specific recall history before signing.');
    if (!make || !model) limitations.push('Pass make and model if VIN decode is unavailable to pull Cars.com dealer comps.');
    limitations.push('Excludes state sales-tax rules, EV tax-credit eligibility and individual insurance quotes.');

    const summary = truncateStr(
      `36m TCO (${input.vin}, ${input.state_code}, ${input.powertrain}): ${verdict}. Est price=$${vehiclePrice ?? 'n/a'}, Buy net=$${buyNet36m ?? 'n/a'} vs Lease net=$${leaseNet36m ?? 'n/a'} (energy=$${energy36m}, recalls=${recallsCount ?? 'n/a'}).`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      vin: input.vin,
      state_code: input.state_code,
      powertrain: input.powertrain,
      summary,
      pricing_and_energy: {
        estimated_vehicle_price_usd: vehiclePrice,
        carfax_est_monthly_loan_usd: estLoanMonthly !== null ? round2(estLoanMonthly) : null,
        cars_com_comp_median_usd: carsMedian,
        cars_com_comps_sampled: carsPrices.length,
        state_regular_gas_usd_gal: stateGas !== null ? round2(stateGas) : null,
        state_ev_kwh_usd: stateEvKwh !== null ? round2(stateEvKwh) : null,
        nhtsa_recalls_count: recallsCount,
      },
      tco_36m_comparison: {
        buy_36m_net_cost_usd: buyNet36m,
        lease_36m_net_cost_usd: leaseNet36m,
        energy_36m_cost_usd: energy36m,
        buy_minus_lease_delta_usd: deltaBuyMinusLease,
        assumed_residual_36m_pct: residualPct,
      },
      ...(decisionBoundaries ? { decision_boundaries: decisionBoundaries } : {}),
      ...(stressScenarios ? { stress_scenarios: stressScenarios } : {}),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R46',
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
