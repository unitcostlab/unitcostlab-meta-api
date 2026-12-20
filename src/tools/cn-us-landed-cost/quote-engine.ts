import { evaluateCbpClearance, type CbpFeesRules } from './cbp-engine.js';
import type { DutyStackResult } from './duty-engine.js';
import { evaluateLogistics } from './logistics-engine.js';
import { amountCents, maxUnitFobCents, percentCents, usd } from './money.js';
import { SHIPPING_MODES, type CnUsLandedCostInput, type PricingResult, type ShippingComparison, type ShippingMode } from './schema.js';

// All money here is integer cents. Keep fee and margin percentages in basis
// points through the last division, even on a large order with a low unit price.
function pricingFor(
  input: CnUsLandedCostInput,
  landed: number,
  freight: number | null,
  costAtFob: (shipmentFob: number, mode: ShippingMode) => number,
  comparison?: ShippingComparison,
): { result: PricingResult; budget?: number } | undefined {
  const p = input.pricing;
  if (!p) return undefined;
  const sellable = p.sellable_units ?? input.quantity;
  const result: PricingResult = { sellable_units: sellable };
  const fee = BigInt(Math.round(p.selling_fee_pct * 100));
  const target = BigInt(Math.round(p.target_margin_pct * 100));
  const available = 10_000n - fee - target;
  const fulfillment = BigInt(amountCents(p.fulfillment_per_unit_usd, sellable));
  const expenses = BigInt(landed) + fulfillment;
  const priceFor = (retained: bigint) => {
    const denominator = retained * BigInt(sellable);
    return usd(Number((expenses * 10_000n + denominator - 1n) / denominator));
  };

  if (freight !== null) {
    result.break_even_price_usd = priceFor(10_000n - fee);
    result.target_price_usd = priceFor(available);
  }
  if (p.sale_price_usd === undefined) return freight === null ? undefined : { result };

  const revenue = BigInt(amountCents(p.sale_price_usd, sellable));
  const budget = Number(revenue * available / 10_000n - fulfillment);
  const freightBudget = budget - (landed - (freight ?? 0));
  result.max_freight_usd = freightBudget < 0 ? null : usd(freightBudget);
  // With freight missing, give the buyer a ceiling to request from a forwarder.
  // Profit, a target price and a supplier ceiling would imply free shipping.
  if (freight === null) return { result, budget };

  const contribution = revenue * (10_000n - fee) - expenses * 10_000n;
  const margin = (value: bigint) => Number((Number(value) / Number(revenue) / 100).toFixed(4));
  result.contribution_usd = usd(Number((contribution + (contribution < 0n ? -5000n : 5000n)) / 10_000n));
  result.margin_pct = margin(contribution);
  result.meets_target = landed <= budget;
  // Entry thresholds, the MPF floor/cap and duty rounding make a linear
  // inversion wrong. At most 27 evaluations per mode, no further lookups.
  const fobCeiling = (mode: ShippingMode) => {
    const limit = maxUnitFobCents(budget, input.quantity, unit => costAtFob(unit * input.quantity, mode));
    return limit === 0 ? null : usd(limit);
  };
  result.max_unit_fob_usd = fobCeiling(input.shipping_mode);
  if (comparison) {
    const saved = Math.sign(comparison.saving_usd) * amountCents(Math.abs(comparison.saving_usd));
    comparison.lowest_meets_target = landed - saved <= budget;
    comparison.lowest_margin_pct = margin(contribution + BigInt(saved) * 10_000n);
    comparison.lowest_max_unit_fob_usd = comparison.lowest_mode === input.shipping_mode
      ? result.max_unit_fob_usd : fobCeiling(comparison.lowest_mode);
  }
  return { result, budget };
}

export function evaluateQuote(
  input: CnUsLandedCostInput,
  duty: DutyStackResult,
  rules: CbpFeesRules,
  fob: number,
) {
  const chapter99Applies = duty.section_301_applies || duty.section_232_heading !== null;
  const clearanceFor = (amount: number, mode: ShippingMode) => evaluateCbpClearance({
    customsValueFobUsd: usd(amount), shippingMode: mode, chapter99Applies, rules,
  });
  const logisticsFor = (mode: ShippingMode) => evaluateLogistics({
    shippingMode: mode, quantity: input.quantity,
    freightUsd: input.freight_quotes_usd?.[mode] ?? (mode === input.shipping_mode ? input.freight_usd : undefined),
    unitWeightKg: input.unit_weight_kg, cartonCm: input.carton_cm,
    unitsPerCarton: input.units_per_carton, rules,
  });
  const logistics = logisticsFor(input.shipping_mode);
  const freight = logistics.freight_usd === null ? null : amountCents(logistics.freight_usd);
  const other = amountCents(input.other_costs_usd ?? 0);
  const quote = (amount: number, mode: ShippingMode, transport: number) => {
    const clearance = clearanceFor(amount, mode);
    const duties = percentCents(amount, duty.adValoremPct) + duty.specificCents;
    const fees = amountCents(clearance.mpf_usd) + amountCents(clearance.hmf_usd);
    const total = amount + duties + fees + transport + other;
    return { clearance, duties, fees, total };
  };
  const { clearance, duties, fees, total } = quote(fob, input.shipping_mode, freight ?? 0);
  let comparison: ShippingComparison | undefined;
  let bestFreight = freight;
  if (input.compare_shipping || input.freight_quotes_usd) {
    const landed: ShippingComparison['landed_usd'] = {};
    const deadline = input.carrier_book?.enter_by;
    const eligible = deadline && input.carrier_book
      ? new Set(input.carrier_book.bids.filter(b => b.entry <= deadline).map(b => b.mode)) : undefined;
    let best = input.shipping_mode;
    let lowest = eligible && !eligible.has(best) ? Infinity : total;
    for (const mode of SHIPPING_MODES) {
      if (eligible && !eligible.has(mode)) continue;
      if (input.freight_quotes_usd && input.freight_quotes_usd[mode] === undefined) continue;
      const transport = mode === input.shipping_mode ? freight! : amountCents(logisticsFor(mode).freight_usd!);
      const cost = mode === input.shipping_mode ? total : quote(fob, mode, transport).total;
      landed[mode] = usd(cost);
      if (cost < lowest) {
        lowest = cost;
        best = mode;
        bestFreight = transport;
      }
    }
    if (Number.isFinite(lowest)) {
      comparison = { landed_usd: landed, lowest_mode: best, saving_usd: usd(total - lowest) };
      if (input.freight_quotes_usd) comparison.basis = 'carrier_quotes';
      else if (input.freight_usd != null) comparison.basis = 'mixed';
    }
  }
  const pricing = pricingFor(input, total, freight,
    (amount, mode) => quote(amount, mode, mode === input.shipping_mode ? freight! : bestFreight!).total, comparison);

  const warnings: string[] = [];
  if (comparison?.basis === 'mixed') warnings.push('MIXED_FREIGHT_SOURCES');
  if (freight === null) warnings.push('FREIGHT_MISSING');
  if (logistics.freight_source === 'estimated_benchmark') {
    if (!input.unit_weight_kg) warnings.push('WEIGHT_MISSING');
    if (!input.carton_cm) warnings.push('DIMENSIONS_MISSING');
    if (input.carton_cm && !input.units_per_carton && input.quantity > 1) warnings.push('ONE_CARTON_ASSUMED');
  }
  if (input.material_flags.includes('lithium_battery') && (comparison || logistics.freight_source === 'estimated_benchmark')) {
    warnings.push('CHECK_DG_ACCEPTANCE_FEES');
  }
  return {
    clearance, logistics, pricing: pricing?.result, budget: pricing?.budget, comparison, warnings,
    summary: {
      customs_value_fob_usd: usd(fob), total_duty_usd: usd(duties), customs_fees_usd: usd(fees),
      // v1 keeps numeric additive components. Check meta.quote_status before
      // treating this subtotal as landed. logistics.freight_usd retains null.
      freight_usd: usd(freight ?? 0),
      ...(input.other_costs_usd === undefined ? {} : { other_costs_usd: usd(other) }),
      total_landed_cost_usd: usd(total),
      landed_cost_per_unit_usd: usd(Math.round(total / input.quantity)),
      landed_multiplier_vs_fob: Number((total / fob).toFixed(2)),
      duty_and_fee_pct_of_fob: Number(((duties + fees) * 100 / fob).toFixed(2)),
    },
  };
}
