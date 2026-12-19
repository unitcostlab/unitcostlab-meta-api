import type { AppRuntime } from '../core/runtime.js';
import {
  ChinaSupplierAuditInputSchema,
  type ChinaSupplierAuditOutput,
} from '../tools/china-supplier-audit/schema.js';
import { computeUsccCheckChar } from '../tools/china-supplier-audit/uscc.js';
import {
  CnUsLandedCostInputSchema,
  type CnUsLandedCostOutput,
} from '../tools/cn-us-landed-cost/schema.js';
import {
  PackagingFeeCliffInputSchema,
  type PackagingFeeCliffOutput,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  UsComplianceGuardInputSchema,
  type UsComplianceGuardOutput,
} from '../tools/us-compliance-guard/schema.js';

export type PresetId = 'plush-toy' | 'carton-r01' | 'lithium-bank';

export interface PortalPresetDefinition {
  id: PresetId;
  buttonId: string;
  label: string;
  shortLabel: string;
  corridorTag: string;
  summary: string;
  requestPayload: Record<string, unknown>;
}

export interface ComputedPortalPreset extends PortalPresetDefinition {
  output: CnUsLandedCostOutput;
  responseBytes: number;
  unitBreakdown: {
    fobPerUnit: number;
    dutyPerUnit: number;
    feesPerUnit: number;
    freightPerUnit: number;
    totalPerUnit: number;
    fobPct: number;
    dutyPct: number;
    feesPct: number;
    freightPct: number;
  };
}

export interface MatrixLiveSamples {
  packaging: {
    request: Record<string, unknown>;
    output: PackagingFeeCliffOutput;
    responseBytes: number;
  };
  compliance: {
    request: Record<string, unknown>;
    output: UsComplianceGuardOutput;
    responseBytes: number;
  };
  supplier: {
    request: Record<string, unknown>;
    output: ChinaSupplierAuditOutput;
    responseBytes: number;
  };
}

export interface PortalShowcaseData {
  presets: ComputedPortalPreset[];
  matrix: MatrixLiveSamples;
}

export const PORTAL_PRESET_DEFINITIONS: readonly PortalPresetDefinition[] = [
  {
    id: 'plush-toy',
    buttonId: 'preset-plush-toy',
    label: 'Plush Toy Keychain',
    shortLabel: 'Plush Keychain',
    corridorTag: 'HTS 9503.00.0073 · Express Air',
    summary:
      '500 units × $2.40 FOB · 14+ collectible plush triggering 16 CFR 1200, min MPF $34.58 & 60kg DIM penalty.',
    requestPayload: {
      hts_code: '9503.00.0073',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 2.4,
      quantity: 500,
      shipping_mode: 'express_air',
      unit_weight_kg: 0.08,
      carton_cm: { length: 50, width: 40, height: 30 },
      units_per_carton: 100,
      target_audience: 'adult_collectible_14plus',
      include_cpsc_recalls: false,
    },
  },
  {
    id: 'carton-r01',
    buttonId: 'preset-carton-r01',
    label: 'Carton Height Cliff Proof',
    shortLabel: 'Carton Cliff ($96→$74.75)',
    corridorTag: 'HTS 9503.00.0073 · Rate-Card Proof',
    summary:
      '100 units × $3.50 FOB · Full rate-card recalculation proves 28cm→20cm cuts freight $96.00 → $74.75 (22.14%).',
    requestPayload: {
      hts_code: '9503.00.0073',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 3.5,
      quantity: 100,
      shipping_mode: 'express_air',
      unit_weight_kg: 0.056,
      carton_cm: { length: 50, width: 30, height: 28 },
      units_per_carton: 100,
      include_cpsc_recalls: false,
    },
  },
  {
    id: 'lithium-bank',
    buttonId: 'preset-lithium-bank',
    label: 'Lithium Power Bank',
    shortLabel: 'Lithium Bank (40.9%)',
    corridorTag: 'HTS 8507.60.0020 · Ocean LCL',
    summary:
      '400 units × $9.80 FOB · 40.9% stacked duty (MFN + Sec 301 List 3 + Forced Labor), ocean HMF & DOT UN38.3.',
    requestPayload: {
      hts_code: '8507.60.0020',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 9.8,
      quantity: 400,
      shipping_mode: 'ocean_lcl',
      unit_weight_kg: 0.28,
      material_flags: ['lithium_battery'],
      include_cpsc_recalls: false,
    },
  },
];

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

export async function computePortalPresets(runtime: AppRuntime): Promise<ComputedPortalPreset[]> {
  const results: ComputedPortalPreset[] = [];

  for (const def of PORTAL_PRESET_DEFINITIONS) {
    const parsed = CnUsLandedCostInputSchema.parse(def.requestPayload);
    const res = await runtime.landedCostService.calculate(parsed);
    const qty = Math.max(1, parsed.quantity);
    const sum = res.output.landed_cost_summary;
    const total = Math.max(0.01, sum.total_landed_cost_usd);

    const fobPerUnit = round2(sum.customs_value_fob_usd / qty);
    const dutyPerUnit = round2(sum.total_duty_usd / qty);
    const feesPerUnit = round2(sum.customs_fees_usd / qty);
    const freightPerUnit = round2(sum.freight_usd / qty);

    const fobPct = round1((sum.customs_value_fob_usd / total) * 100);
    const dutyPct = round1((sum.total_duty_usd / total) * 100);
    const feesPct = round1((sum.customs_fees_usd / total) * 100);
    const freightPct = Math.max(0, round1(100 - fobPct - dutyPct - feesPct));

    results.push({
      ...def,
      output: res.output,
      responseBytes: res.responseBytes,
      unitBreakdown: {
        fobPerUnit,
        dutyPerUnit,
        feesPerUnit,
        freightPerUnit,
        totalPerUnit: sum.landed_cost_per_unit_usd,
        fobPct,
        dutyPct,
        feesPct,
        freightPct,
      },
    });
  }

  return results;
}

export async function computePortalShowcase(runtime: AppRuntime): Promise<PortalShowcaseData> {
  const presets = await computePortalPresets(runtime);

  const pkgReq: Record<string, unknown> = {
    length_cm: 44.5,
    width_cm: 34.0,
    height_cm: 20.8,
    unit_weight_kg: 1.4,
    channels: ['amazon_fba_us', 'ups_ground', 'fedex_ground'],
    unit_price_usd: 29.99,
    zone: '5_6',
    annual_units: 12000,
    tolerance_mm: 2,
  };
  const pkgRes = runtime.packagingCliffService.evaluate(PackagingFeeCliffInputSchema.parse(pkgReq));

  const compReq: Record<string, unknown> = {
    product_description: '14+ collectible trading card booster box with acrylic deck holder and magnetic clasp',
    hts_code: '9504.40.0000',
    upc: '019621412345',
    target_audience: 'adult_collectible_14plus',
    material_flags: ['magnets'],
    sales_channel: 'amazon_us',
    include_cpsc_recalls: false,
  };
  const compRes = await runtime.complianceGuardService.check(UsComplianceGuardInputSchema.parse(compReq));

  const validPrefix = '91441900MA51ABCD1';
  const validUscc = `${validPrefix}${computeUsccCheckChar(validPrefix) ?? '0'}`;
  const supReq: Record<string, unknown> = {
    supplier_name: '东莞市华创精密模塑制造有限公司',
    supplier_name_en: 'Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.',
    uscc: validUscc,
    city_or_address: 'Dongguan, Guangdong',
    business_scope: '塑料制品生产、注塑加工、开模、包装组装、ISO9001',
    product_category: 'molding',
    claimed_certifications: ['ISO 9001', 'BSCI'],
    claimed_direct_us_exports: false,
    provided_bol_count: 0,
  };
  const supRes = await runtime.supplierAuditService.audit(ChinaSupplierAuditInputSchema.parse(supReq));

  return {
    presets,
    matrix: {
      packaging: { request: pkgReq, output: pkgRes.output, responseBytes: pkgRes.responseBytes },
      compliance: { request: compReq, output: compRes.output, responseBytes: compRes.responseBytes },
      supplier: { request: supReq, output: supRes.output, responseBytes: supRes.responseBytes },
    },
  };
}
