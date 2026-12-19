import { evaluateCbpClearance } from '../cn-us-landed-cost/cbp-engine.js';
import { evaluateDutyStack, parseMfnRate } from '../cn-us-landed-cost/duty-engine.js';
import type { HtsRecord } from '../cn-us-landed-cost/hts-store.js';
import { evaluateLogistics } from '../cn-us-landed-cost/logistics-engine.js';
import { amountCents, maxUnitFobCents, percentCents, usd } from '../cn-us-landed-cost/money.js';
import type { ShippingMode } from '../cn-us-landed-cost/schema.js';
import { DomainNotFoundError, resolveKnownCode } from '../cn-us-landed-cost/service.js';
import type { MaxFobEngineDeps } from './engine.js';
import type { MaxFobReverseCalcInput as Input, MaxFobReverseCalcOutput as Output } from './schema.js';

type Basis = Output['duty_and_clearance_basis'];
interface Tariff {
  code: string | null;
  source: Basis['duty_source'];
  chapter99: boolean;
  rate: number;
  headings: string[];
  exclusion?: { through: string; rate_pct: number };
  specific: (quantity: number) => number;
}

export function resolveTariff(input: Input, deps: MaxFobEngineDeps, warnings: Set<string>): Tariff {
  const { htsStore, chapter99Rules: rules } = deps;
  if (!input.hts_code) {
    const baseline = input.duty_rate_pct === undefined;
    const rate = input.duty_rate_pct ?? rules.section_301_forced_labor[input.origin_country].rate_pct;
    if (baseline) warnings.add('HTS_MISSING_BASELINE_ONLY');
    else if (input.chapter99_applies === undefined && rate > 0) warnings.add('CH99_ASSUMED');
    return {
      code: null, source: baseline ? 'default_cn_baseline' : 'caller_duty_rate',
      chapter99: input.chapter99_applies ?? rate > 0, rate, headings: [], specific: () => 0,
    };
  }
  if (htsStore.meta.releaseName !== rules.release) {
    throw new DomainNotFoundError('TARIFF_VERSION_MISMATCH', 'HTS and Chapter 99 revisions disagree.', 503);
  }
  // Only the proportional rate, specific amount and scope flags are used.
  // Never apply the equivalent percentage at a placeholder FOB to a real bid.
  const dutyFor = (record: HtsRecord) => evaluateDutyStack({
    record, rules, originCountry: input.origin_country, quantity: input.quantity,
    netKg: input.net_weight_kg, fobCents: 10_000, metalWeightPct: input.metal_weight_pct,
    informationalMaterial: input.informational_material,
  });
  const { primaryRecord, confidence } = resolveKnownCode(htsStore, input.hts_code, dutyFor);
  if (input.informational_material !== undefined && primaryRecord.chapter !== '49') {
    throw new DomainNotFoundError('INFORMATIONAL_SCOPE_REQUIRED', 'Use informational_material only for Chapter 49.');
  }
  if (/seed/i.test(htsStore.meta.source)) warnings.add('SEED_SCHEDULE');
  if (confidence < 1) warnings.add('CONFIRM_HTS_SUFFIX');
  const duty = dutyFor(primaryRecord);
  for (const warning of duty.warnings) warnings.add(warning);
  return {
    code: primaryRecord.htsno, source: 'usitc_2026_hts',
    chapter99: duty.section_301_applies || !!duty.section_232_heading,
    rate: duty.adValoremPct,
    ...(duty.section_301_exclusion && { exclusion: {
      through: duty.section_301_exclusion.through, rate_pct: duty.section_301_exclusion.rate_pct,
    } }),
    headings: [duty.section_301_list_heading, duty.section_301_forced_labor_heading,
      duty.section_232_heading, duty.exemption_heading, duty.section_301_exclusion?.heading]
      .filter((h): h is string => !!h),
    specific: (quantity) => {
      if (quantity === input.quantity || !duty.specific_duty_note) return duty.specificCents;
      const net = input.net_weight_kg && input.net_weight_kg * quantity / input.quantity;
      return parseMfnRate(primaryRecord.general, quantity, net).specificCents;
    },
  };
}

function freightFor(
  input: Input, deps: MaxFobEngineDeps, mode: ShippingMode, quantity: number, tierTotal?: number,
): { cents: number; source: Basis['freight_source'] } {
  const total = tierTotal ?? input.freight_quotes_usd?.[mode] ?? input.freight_usd;
  if (total !== undefined) return { cents: amountCents(total), source: 'carrier_quote' };
  if (input.carton_cm) {
    const logistics = evaluateLogistics({
      quantity, shippingMode: mode, cartonCm: input.carton_cm, unitWeightKg: input.unit_weight_kg,
      unitsPerCarton: input.units_per_carton, rules: deps.cbpRules,
    });
    if (logistics.freight_usd === null) {
      throw new DomainNotFoundError('FREIGHT_REQUIRED', 'Supply a freight quote or complete carton data.');
    }
    return { cents: amountCents(logistics.freight_usd), source: 'benchmark' };
  }
  return {
    cents: amountCents(input.freight_per_unit_usd ?? 0.85, quantity),
    source: input.freight_per_unit_usd === undefined ? 'default_estimate' : 'per_unit',
  };
}

// Each shipping route and MOQ gets its own rounded shipment. All amounts are
// integer cents, including the MPF floor, cap and the discontinuity at entry.
export function shipmentFor(
  input: Input, deps: MaxFobEngineDeps, tariff: Tariff, quantity: number, mode: ShippingMode, tierFreight?: number,
) {
  const freight = freightFor(input, deps, mode, quantity, tierFreight);
  const specific = tariff.specific(quantity);
  const fixed = freight.cents + specific + amountCents(input.other_costs_usd ?? 0);
  const landed = (fob: number) => {
    const clearance = evaluateCbpClearance({
      customsValueFobUsd: usd(fob), shippingMode: mode, chapter99Applies: tariff.chapter99, rules: deps.cbpRules,
    });
    const total = fob + percentCents(fob, tariff.rate) + fixed +
      amountCents(clearance.mpf_usd) + amountCents(clearance.hmf_usd);
    return { total, clearance };
  };
  const solve = (budget: number) => maxUnitFobCents(budget, quantity, unit => landed(unit * quantity).total);
  return { freight, specific, landed, solve };
}
