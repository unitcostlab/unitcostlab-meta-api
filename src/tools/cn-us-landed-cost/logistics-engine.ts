import { webCrossborder } from '../../kit/workbench.js';
import type { CbpFeesRules } from './cbp-engine.js';
import type { ShippingMode } from './schema.js';
import { amountCents, usd } from './money.js';

export interface LogisticsEstimate {
  shipping_mode: ShippingMode;
  actual_weight_kg: number | null;
  volumetric_weight_kg: number | null;
  chargeable_weight_kg: number | null;
  volumetric_divisor: number | null;
  is_volumetric_penalized: boolean;
  freight_usd: number | null;
  freight_source: 'user_provided' | 'estimated_benchmark' | 'omitted';
  packaging_optimization_hint: string | null;
  volume_cbm?: number;
  containers?: { ft20: number; hc40: number };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Computes actual vs volumetric weight, chargeable weight, freight estimate,
 * and packaging height-compression optimization hints using the composed
 * `@website/crossborder` workbench kit module.
 */
export function evaluateLogistics(params: {
  shippingMode: ShippingMode;
  quantity: number;
  freightUsd?: number | null;
  unitWeightKg?: number;
  cartonCm?: { length: number; width: number; height: number };
  unitsPerCarton?: number;
  rules: CbpFeesRules;
}): LogisticsEstimate {
  const { shippingMode, quantity, freightUsd, unitWeightKg, cartonCm, unitsPerCarton, rules } = params;
  const userFreight = freightUsd !== undefined && freightUsd !== null ? usd(amountCents(freightUsd)) : null;
  // A tiny fraction above a billing step still buys the next step.
  const actualTotalKg = unitWeightKg !== undefined ? unitWeightKg * quantity : null;

  const cartons =
    cartonCm && unitsPerCarton
      ? Math.max(1, Math.ceil(quantity / unitsPerCarton))
      : cartonCm
        ? 1
        : 0;

  if (shippingMode === 'express_air' || shippingMode === 'air_freight') {
    const bench = rules.freight_benchmarks_cn_us[shippingMode];
    const divisor = bench.dim_divisor;

    let volTotalKg: number | null = null;
    if (cartonCm && cartons > 0) {
      // Real runtime wiring to @website/crossborder DIM weight estimator
      const totalDim = webCrossborder.estimateVolumetricWeightKg({
        lengthCm: cartonCm.length,
        widthCm: cartonCm.width,
        heightCm: cartonCm.height * cartons,
        dimDivisor: divisor,
      });
      volTotalKg = round2(totalDim);
    }

    let chargeableKg: number | null = null;
    let estimatedFreight: number | null = null;
    let isVolumetricPenalized = false;

    if (actualTotalKg !== null || volTotalKg !== null) {
      const perCartonActual =
        actualTotalKg !== null ? (cartons > 0 ? actualTotalKg / cartons : actualTotalKg) : 0.01;
      const calcCartons = cartons > 0 ? cartons : 1;
      const effectiveActualKg = Math.max(0.01, actualTotalKg ?? volTotalKg ?? 0.5);

      const estimateForDimensions = (lengthCm: number, widthCm: number, totalHeightCm: number) =>
        webCrossborder.estimateParcelShipping({
          actualWeightKg: Math.max(effectiveActualKg, lengthCm * widthCm * totalHeightCm / divisor),
          lengthCm,
          widthCm,
          heightCm: totalHeightCm,
          dimDivisor: divisor,
          stepKg: bench.step_kg,
          minChargeableKg: bench.min_chargeable_kg,
          baseFee: bench.base_fee_usd,
          perKgFee: bench.per_kg_usd,
          handlingFee: bench.handling_usd,
        });

      // Real runtime wiring to @website/crossborder tiered parcel shipping estimator
      const parcel = estimateForDimensions(
        cartonCm ? cartonCm.length : 1,
        cartonCm ? cartonCm.width : 1,
        cartonCm ? cartonCm.height * calcCartons : 1,
      );

      // Actual-weight-only baseline under the exact same rate card (respects min_chargeable_kg & step_kg; 1x1x1cm => 0.000kg vol)
      const actualOnlyParcel =
        actualTotalKg !== null ? estimateForDimensions(1, 1, 1) : null;

      chargeableKg = round2(parcel.chargeableKg);
      estimatedFreight = round2(parcel.totalFee);
      isVolumetricPenalized =
        userFreight === null
          ? actualOnlyParcel !== null &&
            volTotalKg !== null &&
            (parcel.chargeableKg > actualOnlyParcel.chargeableKg + 1e-9 ||
              parcel.totalFee > actualOnlyParcel.totalFee + 1e-9)
          : actualTotalKg !== null && volTotalKg !== null && volTotalKg > actualTotalKg * 1.02;

      // Compute deterministic height-compression target verified by full rate-card recalculation
      let hint: string | null = null;
      if (isVolumetricPenalized && cartonCm && actualTotalKg !== null && volTotalKg !== null && perCartonActual > 0) {
        if (userFreight !== null) {
          // User-provided contract freight: never invent dollar or percentage savings without their rate card
          const physTargetHeight = Math.max(
            1,
            Math.floor((perCartonActual * divisor) / (cartonCm.length * cartonCm.width) + 1e-9),
          );
          if (physTargetHeight < cartonCm.height) {
            hint = `Test carton height ${cartonCm.height}cm to ${physTargetHeight}cm. Verify savings against your contracted rate card.`;
          }
        } else if (actualOnlyParcel !== null) {
          const floorChargeableKg = actualOnlyParcel.chargeableKg;
          let targetHeight = Math.max(
            1,
            Math.floor((floorChargeableKg * divisor) / (calcCartons * cartonCm.length * cartonCm.width) + 1e-9),
          );

          if (targetHeight < cartonCm.height) {
            let optimizedParcel = estimateForDimensions(
              cartonCm.length,
              cartonCm.width,
              targetHeight * calcCartons,
            );
            // Guard against 1e-9 / rounding boundary nudging volumetric weight over floorChargeableKg
            if (optimizedParcel.chargeableKg > floorChargeableKg + 1e-9 && targetHeight > 1) {
              const tighterParcel = estimateForDimensions(
                cartonCm.length,
                cartonCm.width,
                (targetHeight - 1) * calcCartons,
              );
              if (tighterParcel.totalFee < optimizedParcel.totalFee) {
                targetHeight -= 1;
                optimizedParcel = tighterParcel;
              }
            }

            const currentFee = round2(parcel.totalFee);
            const optimizedFee = round2(optimizedParcel.totalFee);
            const savedUsd = round2(currentFee - optimizedFee);
            if (savedUsd > 0 && currentFee > 0) {
              const savePct = round2((savedUsd / currentFee) * 100);
              const optChargeableKg = round2(optimizedParcel.chargeableKg);
              hint = `Height from ${cartonCm.height}cm to ${targetHeight}cm: ${chargeableKg}kg -> ${optChargeableKg}kg, $${currentFee.toFixed(2)} -> $${optimizedFee.toFixed(2)}, save $${savedUsd.toFixed(2)} / ${savePct.toFixed(2)}%.`;
            }
          }
        }
      }

      return {
        shipping_mode: shippingMode,
        actual_weight_kg: actualTotalKg === null ? null : Number(actualTotalKg.toFixed(6)),
        volumetric_weight_kg: volTotalKg,
        chargeable_weight_kg: chargeableKg,
        volumetric_divisor: divisor,
        is_volumetric_penalized: isVolumetricPenalized,
        freight_usd: userFreight ?? estimatedFreight,
        freight_source: userFreight !== null ? 'user_provided' : 'estimated_benchmark',
        packaging_optimization_hint: hint,
      };
    }

    return {
      shipping_mode: shippingMode,
      actual_weight_kg: null,
      volumetric_weight_kg: null,
      chargeable_weight_kg: null,
      volumetric_divisor: divisor,
      is_volumetric_penalized: false,
      freight_usd: userFreight,
      freight_source: userFreight !== null ? 'user_provided' : 'omitted',
      packaging_optimization_hint: null,
    };
  }

  // Ocean LCL: charge the greater of cubic metres and metric tonnes (W/M).
  // FCL: compare box capacity and payload before rounding any measurement.
  const totalCbm =
    cartonCm && cartons > 0
      ? (cartonCm.length * cartonCm.width * cartonCm.height * cartons) / 1_000_000
      : null;

  const volEquivKg = totalCbm !== null ? round2(totalCbm * 1000) : null;
  let estOcean: number | null = null;
  let containers: LogisticsEstimate['containers'];
  let billedKg: number | null = null;
  if (shippingMode === 'ocean_lcl' && totalCbm !== null) {
    const lcl = rules.freight_benchmarks_cn_us.ocean_lcl;
    const billedCbm = Math.max(lcl.min_cbm, totalCbm, (actualTotalKg ?? 0) / 1000);
    billedKg = round2(billedCbm * 1000);
    estOcean = usd(amountCents(billedCbm * lcl.per_cbm_usd + lcl.destination_handling_usd));
  } else if (shippingMode === 'ocean_fcl' && totalCbm !== null) {
    const fcl = rules.freight_benchmarks_cn_us.ocean_fcl;
    // Same benchmark payload. A 40HC holds more than two 20ft containers
    // at less than twice the fee. Minimize count, then upgrade only as needed.
    const count = Math.max(1, Math.ceil(totalCbm / fcl.cbm_per_40hc),
      Math.ceil((actualTotalKg ?? 0) / fcl.benchmark_payload_kg));
    const hc40 = Math.max(0, Math.ceil((totalCbm - count * fcl.cbm_per_20ft) /
      (fcl.cbm_per_40hc - fcl.cbm_per_20ft)));
    containers = { ft20: count - hc40, hc40 };
    estOcean = containers.ft20 * fcl.container_20ft_usd + hc40 * fcl.container_40hc_usd;
  }

  return {
    shipping_mode: shippingMode,
    actual_weight_kg: actualTotalKg === null ? null : Number(actualTotalKg.toFixed(6)),
    ...(totalCbm === null ? {} : { volume_cbm: Number(totalCbm.toFixed(6)) }),
    ...(containers && userFreight === null ? { containers } : {}),
    volumetric_weight_kg: volEquivKg,
    chargeable_weight_kg: billedKg,
    volumetric_divisor: 1000,
    is_volumetric_penalized: billedKg !== null && actualTotalKg !== null &&
      billedKg > Math.max(actualTotalKg, rules.freight_benchmarks_cn_us.ocean_lcl.min_cbm * 1000),
    freight_usd: userFreight ?? estOcean,
    freight_source: userFreight !== null ? 'user_provided' : estOcean !== null ? 'estimated_benchmark' : 'omitted',
    packaging_optimization_hint: null,
  };
}
