import { webCrossborder } from '../../kit/workbench.js';
import type { CbpFeesRules } from './cbp-engine.js';
import type { ShippingMode } from './schema.js';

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
  const userFreight = freightUsd !== undefined && freightUsd !== null ? round2(freightUsd) : null;

  const actualTotalKg =
    unitWeightKg !== undefined ? round2(unitWeightKg * quantity) : null;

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
      const perCartonVol = webCrossborder.estimateVolumetricWeightKg({
        lengthCm: cartonCm.length,
        widthCm: cartonCm.width,
        heightCm: cartonCm.height,
        dimDivisor: divisor,
      });
      volTotalKg = round2(perCartonVol * cartons);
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
          actualWeightKg: effectiveActualKg,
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
            hint = `Volumetric weight (${volTotalKg}kg) exceeds actual weight (${actualTotalKg}kg) under 1:${divisor} divisor. Reducing carton height from ${cartonCm.height}cm to ${physTargetHeight}cm aligns volumetric weight to actual weight; actual freight savings depend on your contracted rate card.`;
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
              hint = `Reducing carton height from ${cartonCm.height}cm to ${targetHeight}cm lowers benchmark chargeable weight from ${chargeableKg}kg to ${optChargeableKg}kg (est. benchmark freight $${currentFee.toFixed(2)} -> $${optimizedFee.toFixed(2)}, saving $${savedUsd.toFixed(2)} / ${savePct.toFixed(2)}%).`;
            }
          }
        }
      }

      return {
        shipping_mode: shippingMode,
        actual_weight_kg: actualTotalKg,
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

  // Ocean LCL / FCL (CBM based)
  const totalCbm =
    cartonCm && cartons > 0
      ? round2(((cartonCm.length * cartonCm.width * cartonCm.height) / 1_000_000) * cartons)
      : null;

  const volEquivKg = totalCbm !== null ? round2(totalCbm * 1000) : null;
  let estOcean: number | null = null;
  if (shippingMode === 'ocean_lcl' && totalCbm !== null) {
    const lcl = rules.freight_benchmarks_cn_us.ocean_lcl;
    const billedCbm = Math.max(lcl.min_cbm, totalCbm);
    estOcean = round2(billedCbm * lcl.per_cbm_usd + lcl.destination_handling_usd);
  } else if (shippingMode === 'ocean_fcl') {
    const fcl = rules.freight_benchmarks_cn_us.ocean_fcl;
    if (totalCbm !== null) {
      estOcean = totalCbm <= fcl.cbm_per_20ft ? fcl.container_20ft_usd : fcl.container_40hc_usd;
    } else if (userFreight === null) {
      estOcean = fcl.container_20ft_usd;
    }
  }

  return {
    shipping_mode: shippingMode,
    actual_weight_kg: actualTotalKg,
    volumetric_weight_kg: volEquivKg,
    chargeable_weight_kg:
      actualTotalKg !== null || volEquivKg !== null ? Math.max(actualTotalKg ?? 0, volEquivKg ?? 0) : null,
    volumetric_divisor: 1000,
    is_volumetric_penalized: actualTotalKg !== null && volEquivKg !== null && volEquivKg > actualTotalKg * 1.1,
    freight_usd: userFreight ?? estOcean,
    freight_source: userFreight !== null ? 'user_provided' : estOcean !== null ? 'estimated_benchmark' : 'omitted',
    packaging_optimization_hint: null,
  };
}
