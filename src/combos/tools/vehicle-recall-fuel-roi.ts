import { z } from 'zod';
import { ComboBadRequestError, ComboUpstreamError, measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

export function recallSeverity(parkIt: boolean, parkOutside: boolean) {
  return parkIt ? 'DO_NOT_DRIVE' : parkOutside ? 'PARK_OUTSIDE_FIRE_RISK' : 'STANDARD_SAFETY_RECALL';
}

function affirmative(value: unknown) {
  return value === true || value === 1 || (typeof value === 'string' && /^(?:true|yes|1|y)$/i.test(value.trim()));
}

const FuelComparisonSchema = z.object({
  price_premium_usd: z.number().min(0).max(200_000).describe('Upfront price difference of the more efficient vehicle (USD)'),
  baseline_mpg: z.number().positive().max(250).describe('Combined MPG of the baseline gas vehicle'),
  efficient_mpg: z.number().positive().max(350).describe('Combined MPG of the hybrid/efficient candidate'),
  local_gas_price_usd_per_gal: z.number().positive().max(20).describe('Local gasoline price ($/gallon)'),
  annual_miles: z.number().positive().max(150_000).default(12_000).describe('Expected miles driven per year'),
});

const InputBaseSchema = z.object({
  vin: z
    .string()
    .regex(/^[A-HJ-NPR-Z0-9]{17}$/i, 'VIN must be 17 valid characters (excluding I, O, Q)')
    .optional()
    .describe('Optional 17-character VIN for live NHTSA vPIC decoding'),
  make: z.string().min(2).max(40).optional().describe('Vehicle make (e.g. TOYOTA), required if VIN not supplied'),
  model: z.string().min(1).max(60).optional().describe('Vehicle model (e.g. CAMRY), required if VIN not supplied'),
  model_year: z.number().int().min(1980).max(2028).optional().describe('Model year (e.g. 2023), required if VIN not supplied'),
  fuel_payback: FuelComparisonSchema.optional().describe('Optional hybrid/efficient trim fuel-savings payback calculation'),
});

const InputSchema = InputBaseSchema.superRefine((val, ctx) => {
  if (!val.vin && (!val.make || !val.model || !val.model_year)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Provide either a 17-character vin OR all three of make, model, and model_year.',
    });
  }
});

export const vehicleRecallFuelRoiTool: ComboToolModule<z.infer<typeof InputSchema>> = {
  slug: 'vehicle-recall-fuel-roi',
  routePath: '/v1/combos/vehicle-recall-fuel-roi',
  mcpName: 'vehicle_recall_fuel_roi',
  title: 'Used Vehicle NHTSA Official Recall Brief & Fuel-Savings Payback',
  titleZh: '二手车官方 NHTSA 召回排雷与省油差价回本精算',
  group: 'local-travel-vertical',
  breadth: 'VERTICAL',
  operator: 'R1_TRUTH_VS_CLAIM',
  entityKey: 'vehicle_vin',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.005,
  latencyTarget: '400-1800ms',
  openWorldHint: true,
  description:
    'Decodes an optional 17-character VIN via official NHTSA vPIC, pulls NHTSA vehicle safety recalls by make/model/year, highlights severe "Do Not Drive" / "Park Outside" fire hazards into a buyer inspection checklist, and computes exact fuel-premium payback miles & years.',
  cognitiveGap:
    'Used-car listings seldom surface severe park-outside recalls or calculate how long a hybrid price premium actually takes to pay back at local gas prices.',
  sourcesSummary: ['NHTSA vPIC VIN Decoder API ($0)', 'NHTSA Safety Recalls API ($0)'],
  tags: ['vehicle', 'used-car', 'vin', 'nhtsa', 'recall', 'hybrid', 'fuel-roi'],
  searchKeywords: ['car', 'used car', 'vin', 'nhtsa', 'recall', 'hybrid', 'fuel', 'mpg', 'payback', '二手车', '召回', '汽车', '回本', '油耗'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputSchema,
  inputExample: {
    make: 'TOYOTA',
    model: 'CAMRY',
    model_year: 2023,
    fuel_payback: {
      price_premium_usd: 3200,
      baseline_mpg: 32,
      efficient_mpg: 51,
      local_gas_price_usd_per_gal: 3.85,
      annual_miles: 12000,
    },
  },
  outputExample: {
    vehicle: { make: 'TOYOTA', model: 'CAMRY', model_year: 2023 },
    recall_verdict: 'INSPECT_OPEN_RECALL_REPAIR_PROOF',
    total_recalls: 2,
  },
  scenarios: [
    {
      taskSlug: 'used-car-recall-and-hybrid-payback',
      title: 'Check official NHTSA recalls & calculate hybrid fuel payback miles',
      searchIntentQuery: 'check used car NHTSA recalls and hybrid gas savings payback',
      summary: 'Combines official NHTSA recall notices with local fuel-price payback math before inspecting a used car.',
      payload: {
        make: 'TOYOTA',
        model: 'CAMRY',
        model_year: 2023,
        fuel_payback: {
          price_premium_usd: 3200,
          baseline_mpg: 32,
          efficient_mpg: 51,
          local_gas_price_usd_per_gal: 3.85,
          annual_miles: 12000,
        },
      },
    },
  ],
  async execute(input, ctx) {
    let make = input.make?.trim().toUpperCase() ?? '';
    let model = input.model?.trim().toUpperCase() ?? '';
    let modelYear = input.model_year ?? 0;
    let vinDecoded: Record<string, string | null> | null = null;

    if (input.vin) {
      const vinUpper = input.vin.toUpperCase();
      const vpicRes = await ctx.fetchJson(
        `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${vinUpper}?format=json`,
        { cacheKey: `combo:nhtsa:vin:${vinUpper}`, cacheTtlMs: 24 * 60 * 60 * 1000, timeoutMs: 11_000 },
      );
      if (!vpicRes.ok) {
        throw new ComboUpstreamError('NHTSA_VPIC_UNAVAILABLE', `NHTSA vPIC decode failed (${vpicRes.error}). Zero charge applied.`);
      }
      const row = ((vpicRes.data as { Results?: Array<Record<string, string>> })?.Results ?? [])[0];
      if (!row || (!row.Make && !make)) {
        throw new ComboBadRequestError('VIN_DECODE_EMPTY', `VIN "${vinUpper}" did not decode to a recognized Make/Model/Year.`);
      }
      make = make || (row.Make ?? '').trim().toUpperCase();
      model = model || (row.Model ?? '').trim().toUpperCase();
      modelYear = modelYear || Number.parseInt(row.ModelYear ?? '0', 10);
      vinDecoded = {
        vin: vinUpper,
        make: row.Make || null,
        model: row.Model || null,
        model_year: row.ModelYear || null,
        body_class: row.BodyClass || null,
        fuel_type_primary: row.FuelTypePrimary || null,
      };
    }

    if (!make || !model || !modelYear) {
      throw new ComboBadRequestError('INCOMPLETE_VEHICLE_IDENTITY', 'Make, model, and model_year must be resolved.');
    }

    const recUrl = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${modelYear}`;
    const recRes = await ctx.fetchJson(recUrl, {
      cacheKey: `combo:nhtsa:rec:${make}:${model}:${modelYear}`,
      cacheTtlMs: 12 * 60 * 60 * 1000,
      timeoutMs: 11_000,
    });

    if (!recRes.ok && recRes.status !== 400 && recRes.status !== 404) {
      throw new ComboUpstreamError('NHTSA_RECALLS_UNAVAILABLE', `NHTSA recalls API failed (${recRes.error}). Zero charge applied.`);
    }

    const rawResults =
      recRes.ok && Array.isArray((recRes.data as { results?: unknown[] })?.results)
        ? ((recRes.data as { results: Array<Record<string, unknown>> }).results)
        : [];

    // Evaluate every campaign before truncating the inspection preview.
    const severe = rawResults.filter(r => affirmative(r.parkIt) || affirmative(r.parkOutSide));
    const standard = rawResults.filter(r => !affirmative(r.parkIt) && !affirmative(r.parkOutSide));
    const recalls = [...severe, ...standard].slice(0, 20).map((r) => {
      const parkIt = affirmative(r.parkIt);
      const parkOutside = affirmative(r.parkOutSide);
      return {
        campaign_number: String(r.NHTSACampaignNumber ?? ''),
        report_date: String(r.ReportReceivedDate ?? ''),
        component: String(r.Component ?? '').slice(0, 140),
        severity_flag: recallSeverity(parkIt, parkOutside),
        park_it: parkIt,
        park_outside: parkOutside,
        summary_short: String(r.Summary ?? '').slice(0, 240),
        remedy_short: String(r.Remedy ?? '').slice(0, 200),
      };
    });

    const severeCount = severe.length;
    const recallVerdict =
      severeCount > 0
        ? 'SEVERE_HAZARD_VERIFY_REPAIR_BEFORE_DRIVING'
        : recalls.length > 0
          ? 'INSPECT_OPEN_RECALL_REPAIR_PROOF'
          : 'NO_MODEL_YEAR_RECALLS_LISTED';

    let fuelAnalysis: Record<string, unknown> | null = null;
    if (input.fuel_payback) {
      const fp = input.fuel_payback;
      const costPerMileBase = fp.local_gas_price_usd_per_gal / fp.baseline_mpg;
      const costPerMileEff = fp.local_gas_price_usd_per_gal / fp.efficient_mpg;
      const savingsPerMile = costPerMileBase - costPerMileEff;
      if (savingsPerMile <= 0) {
        fuelAnalysis = {
          verdict: 'NEVER_PAYS_BACK_ON_FUEL',
          savings_per_mile_usd: roundNum(savingsPerMile, 4),
          annual_fuel_savings_usd: roundNum(savingsPerMile * fp.annual_miles, 2),
          payback_miles: null,
          payback_years: null,
        };
      } else {
        const paybackMiles = fp.price_premium_usd / savingsPerMile;
        const paybackYears = paybackMiles / fp.annual_miles;
        fuelAnalysis = {
          verdict:
            paybackYears <= 3
              ? 'FAST_PAYBACK_UNDER_3Y'
              : paybackYears <= 6
                ? 'MODERATE_PAYBACK_3_TO_6Y'
                : 'SLOW_PAYBACK_OVER_6Y',
          baseline_cost_per_mile_usd: roundNum(costPerMileBase, 4),
          efficient_cost_per_mile_usd: roundNum(costPerMileEff, 4),
          savings_per_mile_usd: roundNum(savingsPerMile, 4),
          annual_fuel_savings_usd: roundNum(savingsPerMile * fp.annual_miles, 2),
          payback_miles: Math.round(paybackMiles),
          payback_years: roundNum(paybackYears, 2),
        };
      }
    }

    const output = {
      vehicle: { make, model, model_year: modelYear, vin_decoded: vinDecoded },
      recall_verdict: recallVerdict,
      total_recalls: rawResults.length,
      severe_hazard_recalls: severeCount,
      recalls,
      buyer_inspection_checklist:
        recalls.length > 0
          ? [
              `Request dealer service receipt or NHTSA VIN-specific completion proof for ${recalls.slice(0, 5).map((r) => r.campaign_number).join(', ')}.`,
              ...(severeCount > 0 ? ['Confirm Do-Not-Drive / Park-Outside remedy was completed BEFORE test drive or parking indoors.'] : []),
            ]
          : ['No NHTSA model-year recalls listed; still run physical inspection and title/accident history check.'],
      fuel_payback_analysis: fuelAnalysis,
      refusal_boundary:
        'NHTSA recallsByVehicle reports model-year campaigns, not whether an individual VIN already had the repair completed. Fuel payback excludes insurance, maintenance, and financing deltas.',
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
