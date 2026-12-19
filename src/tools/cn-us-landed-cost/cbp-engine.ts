import type { ShippingMode } from './schema.js';
import { amountCents, percentCents, usd } from './money.js';

export interface CbpFeesRules {
  fiscal_year: string;
  effective_from: string;
  effective_to: string;
  authority: string;
  de_minimis: {
    eligible_cn: boolean;
    eligible_hk: boolean;
    reason: 'US_SECTION_321_SUSPENDED';
    suspended_since_cn_hk: string;
  };
  formal_entry_threshold_usd: number;
  chapter99_threshold_usd: number;
  mpf: {
    formal_rate: number;
    formal_rate_pct: number;
    formal_min_usd: number;
    formal_max_usd: number;
    informal_automated_usd: number;
  };
  hmf: {
    ocean_rate: number;
    ocean_rate_pct: number;
    applies_to_modes: ShippingMode[];
  };
  freight_benchmarks_cn_us: {
    express_air: {
      dim_divisor: number;
      step_kg: number;
      min_chargeable_kg: number;
      base_fee_usd: number;
      per_kg_usd: number;
      handling_usd: number;
    };
    air_freight: {
      dim_divisor: number;
      step_kg: number;
      min_chargeable_kg: number;
      base_fee_usd: number;
      per_kg_usd: number;
      handling_usd: number;
    };
    ocean_lcl: {
      dim_divisor: number;
      min_cbm: number;
      per_cbm_usd: number;
      destination_handling_usd: number;
    };
    ocean_fcl: {
      container_20ft_usd: number;
      container_40hc_usd: number;
      cbm_per_20ft: number;
      cbm_per_40hc: number;
      benchmark_payload_kg: number;
    };
  };
}

export interface CustomsClearanceResult {
  de_minimis_eligible: false;
  de_minimis_reason: 'US_SECTION_321_SUSPENDED';
  entry_type: 'FORMAL_ENTRY' | 'INFORMAL_ENTRY';
  entry_type_triggers: string[];
  mpf_rate_pct: number;
  mpf_usd: number;
  mpf_min_floor_triggered: boolean;
  mpf_max_cap_triggered: boolean;
  mpf_effective_pct: number;
  hmf_usd: number;
}

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function evaluateCbpClearance(params: {
  customsValueFobUsd: number;
  shippingMode: ShippingMode;
  chapter99Applies: boolean;
  rules: CbpFeesRules;
}): CustomsClearanceResult {
  const { customsValueFobUsd, shippingMode, chapter99Applies, rules } = params;

  const triggers: string[] = [];
  if (customsValueFobUsd > rules.formal_entry_threshold_usd) {
    triggers.push('VALUE_GT_2500');
  }
  // 19 CFR 143.21(a) uses strict "in excess of" thresholds. An agency
  // screening flag by itself is not an order from CBP under 143.22.
  if (chapter99Applies && customsValueFobUsd > rules.chapter99_threshold_usd) {
    triggers.push('CH99_GT_250');
  }

  const entryType: 'FORMAL_ENTRY' | 'INFORMAL_ENTRY' =
    triggers.length > 0 ? 'FORMAL_ENTRY' : 'INFORMAL_ENTRY';

  let mpfUsd: number;
  let mpfMinFloorTriggered = false;
  let mpfMaxCapTriggered = false;
  let mpfRatePct = rules.mpf.formal_rate_pct;

  if (entryType === 'FORMAL_ENTRY') {
    const rawMpf = customsValueFobUsd * rules.mpf.formal_rate;
    if (rawMpf < rules.mpf.formal_min_usd) {
      mpfUsd = rules.mpf.formal_min_usd;
      mpfMinFloorTriggered = true;
    } else if (rawMpf > rules.mpf.formal_max_usd) {
      mpfUsd = rules.mpf.formal_max_usd;
      mpfMaxCapTriggered = true;
    } else {
      mpfUsd = usd(percentCents(amountCents(customsValueFobUsd), rules.mpf.formal_rate_pct));
    }
  } else {
    mpfUsd = rules.mpf.informal_automated_usd;
    mpfRatePct = 0;
  }

  const mpfEffectivePct =
    customsValueFobUsd > 0 ? round2((mpfUsd / customsValueFobUsd) * 100) : 0;

  const isOcean = rules.hmf.applies_to_modes.includes(shippingMode);
  const hmfUsd = isOcean && entryType === 'FORMAL_ENTRY'
    ? usd(percentCents(amountCents(customsValueFobUsd), rules.hmf.ocean_rate_pct)) : 0;

  return {
    de_minimis_eligible: false,
    de_minimis_reason: rules.de_minimis.reason,
    entry_type: entryType,
    entry_type_triggers: triggers,
    mpf_rate_pct: mpfRatePct,
    mpf_usd: mpfUsd,
    mpf_min_floor_triggered: mpfMinFloorTriggered,
    mpf_max_cap_triggered: mpfMaxCapTriggered,
    mpf_effective_pct: mpfEffectivePct,
    hmf_usd: hmfUsd,
  };
}
