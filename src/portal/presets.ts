import type { AppRuntime } from '../core/runtime.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
  AppSdkPrivacyDiffInputSchema,
  type AppSdkPrivacyDiffOutput,
} from '../tools/app-sdk-privacy-diff/schema.js';
import {
  CERT_LAB_VERIFY_SEO_METADATA,
  CertLabVerifyInputSchema,
  type CertLabVerifyOutput,
} from '../tools/cert-lab-verify/schema.js';
import {
  ChinaSupplierAuditInputSchema,
  SUPPLIER_AUDIT_SEO_METADATA,
  type ChinaSupplierAuditOutput,
} from '../tools/china-supplier-audit/schema.js';
import { computeUsccCheckChar } from '../tools/china-supplier-audit/uscc.js';
import {
  CnUsLandedCostInputSchema,
  TOOL_SEO_METADATA,
  type CnUsLandedCostOutput,
} from '../tools/cn-us-landed-cost/schema.js';
import {
  PACKAGING_CLIFF_SEO_METADATA,
  PackagingFeeCliffInputSchema,
  type PackagingFeeCliffOutput,
} from '../tools/packaging-fee-cliff/schema.js';
import {
  PROMO_PRICE_SEO_METADATA,
  PromoPriceComplianceInputSchema,
  type PromoPriceComplianceOutput,
} from '../tools/promo-price-compliance/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
  type UsComplianceGuardOutput,
} from '../tools/us-compliance-guard/schema.js';
import {
  US_JOB_POSTING_SEO_METADATA,
  UsJobPostingComplianceInputSchema,
  type UsJobPostingComplianceOutput,
} from '../tools/us-job-posting-compliance/schema.js';

export type PresetId = 'plush-toy' | 'carton-r01' | 'lithium-bank';

export type WorkbenchPresetId =
  | PresetId
  | 'packaging-cliff'
  | 'compliance-guard'
  | 'supplier-audit'
  | 'cert-lab-verify'
  | 'job-posting'
  | 'promo-price'
  | 'app-sdk-privacy';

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

export interface WorkbenchKpiItem {
  label: string;
  value: string;
  sub: string;
  tone: 'default' | 'green' | 'claret';
}

export interface WorkbenchRulerSegment {
  pct: number;
  legend: string;
}

export interface WorkbenchPresetView {
  id: WorkbenchPresetId;
  buttonId: string;
  shortLabel: string;
  label: string;
  endpointPath: string;
  credits: number;
  priceUsd: number;
  metaRight: string;
  summary: string;
  kpis: [WorkbenchKpiItem, WorkbenchKpiItem, WorkbenchKpiItem, WorkbenchKpiItem];
  rulerTitle: string;
  rulerMeta: string;
  rulerAriaLabel: string;
  rulerSegments: [WorkbenchRulerSegment, WorkbenchRulerSegment, WorkbenchRulerSegment, WorkbenchRulerSegment];
  calloutTitle: string;
  calloutText: string;
  calloutAlert: boolean;
  stripTag: string;
  stripText: string;
  requestPayload: Record<string, unknown>;
  responsePayload: unknown;
  responseBytes: number;
  responseBudgetLabel: string;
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
  certVerify: {
    request: Record<string, unknown>;
    output: CertLabVerifyOutput;
    responseBytes: number;
  };
  jobPosting: {
    request: Record<string, unknown>;
    output: UsJobPostingComplianceOutput;
    responseBytes: number;
  };
  promoPrice: {
    request: Record<string, unknown>;
    output: PromoPriceComplianceOutput;
    responseBytes: number;
  };
  appSdkPrivacy: {
    request: Record<string, unknown>;
    output: AppSdkPrivacyDiffOutput;
    responseBytes: number;
  };
}

export interface PortalShowcaseData {
  presets: ComputedPortalPreset[];
  matrix: MatrixLiveSamples;
  workbenchPresets: WorkbenchPresetView[];
}

export const PORTAL_PRESET_DEFINITIONS: readonly PortalPresetDefinition[] = [
  {
    id: 'plush-toy',
    buttonId: 'preset-plush-toy',
    label: 'Plush Toy Keychain',
    shortLabel: '#1 Plush Toy',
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
    shortLabel: '#1 Carton Cliff',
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
    shortLabel: '#1 Lithium Bank',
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

function computePct4(a: number, b: number, c: number, d: number): [number, number, number, number] {
  const safeA = Math.max(0, a);
  const safeB = Math.max(0, b);
  const safeC = Math.max(0, c);
  const safeD = Math.max(0, d);
  const total = safeA + safeB + safeC + safeD;
  if (total <= 0) return [25, 25, 25, 25];
  const p0 = round1((safeA / total) * 100);
  const p1 = round1((safeB / total) * 100);
  const p2 = round1((safeC / total) * 100);
  const p3 = Math.max(0, round1(100 - p0 - p1 - p2));
  return [p0, p1, p2, p3];
}

function buildLandedCostWorkbenchView(p: ComputedPortalPreset, priceUsd: number): WorkbenchPresetView {
  const out = p.output;
  const sum = out.landed_cost_summary;
  const duty = out.duty_stack;
  const cbp = out.customs_clearance;
  const log = out.logistics;
  const comp = out.compliance_red_flags;
  const ub = p.unitBreakdown;

  const hasOptHint = Boolean(log.packaging_optimization_hint);
  const calloutTitle = hasOptHint ? 'Rate-Card Freight Optimization: ' : '[!] Duty & Hazmat Alert: ';
  const calloutText = hasOptHint
    ? log.packaging_optimization_hint!
    : `${duty.effective_total_duty_pct}% stacked duty (${duty.section_301_list_heading || 'MFN'} + ${duty.section_301_forced_labor_heading || '9903.05.31'}) + Ocean HMF $${cbp.hmf_usd.toFixed(2)}.`;

  return {
    id: p.id,
    buttonId: p.buttonId,
    shortLabel: p.shortLabel,
    label: p.label,
    endpointPath: TOOL_SEO_METADATA.routePath,
    credits: TOOL_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `HTS ${out.classification.hts_code} · ${out.meta.execution_mode}`,
    summary: p.summary,
    kpis: [
      {
        label: 'Landed / Unit',
        value: `$${sum.landed_cost_per_unit_usd.toFixed(2)}`,
        sub: `$${sum.total_landed_cost_usd.toFixed(2)} total (${sum.landed_multiplier_vs_fob.toFixed(2)}x FOB)`,
        tone: 'default',
      },
      {
        label: 'Effective Duty',
        value: `${duty.effective_total_duty_pct.toFixed(1)}%`,
        sub: `MFN ${duty.mfn_rate_pct}% + 301 ${duty.section_301_list_pct + duty.section_301_forced_labor_pct}%`,
        tone: duty.effective_total_duty_pct >= 25 ? 'claret' : 'default',
      },
      {
        label: 'CBP MPF + HMF',
        value: `$${sum.customs_fees_usd.toFixed(2)}`,
        sub: `MPF $${cbp.mpf_usd.toFixed(2)}${cbp.hmf_usd > 0 ? ` + HMF $${cbp.hmf_usd.toFixed(2)}` : ' · No HMF'}`,
        tone: 'default',
      },
      {
        label: 'Freight',
        value: log.freight_usd !== null ? `$${log.freight_usd.toFixed(2)}` : 'Omitted',
        sub:
          log.chargeable_weight_kg !== null && log.actual_weight_kg !== null
            ? `${log.chargeable_weight_kg}kg billed / ${log.actual_weight_kg}kg actual`
            : `${log.shipping_mode} · ${log.freight_source}`,
        tone: 'default',
      },
    ],
    rulerTitle: 'Unit Landed Composition (100% Scale)',
    rulerMeta: `IEEPA: ${duty.ieepa_status}`,
    rulerAriaLabel: `Unit landed cost breakdown for ${p.label}: FOB ${ub.fobPct}%, Duty ${ub.dutyPct}%, CBP Fees ${ub.feesPct}%, Freight ${ub.freightPct}%`,
    rulerSegments: [
      { pct: ub.fobPct, legend: `FOB $${ub.fobPerUnit.toFixed(2)} (${ub.fobPct}%)` },
      { pct: ub.dutyPct, legend: `Duty $${ub.dutyPerUnit.toFixed(2)} (${ub.dutyPct}%)` },
      { pct: ub.feesPct, legend: `CBP $${ub.feesPerUnit.toFixed(2)} (${ub.feesPct}%)` },
      { pct: ub.freightPct, legend: `Freight $${ub.freightPerUnit.toFixed(2)} (${ub.freightPct}%)` },
    ],
    calloutTitle,
    calloutText,
    calloutAlert: !hasOptHint,
    stripTag: `[!] ${comp.risk_level} PGA (${comp.pga_agencies.join(', ')}): `,
    stripText: comp.flags.map((f) => f.code).join(' · ') || 'No mandatory PGA flags',
    requestPayload: p.requestPayload,
    responsePayload: out,
    responseBytes: p.responseBytes,
    responseBudgetLabel: `${p.responseBytes} B / 3072 B budget`,
  };
}

function buildPackagingWorkbenchView(
  req: Record<string, unknown>,
  out: PackagingFeeCliffOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const best = out.best_action;
  const norm = out.normalized_package;
  const fba = out.channels.find((c) => c.channel === 'amazon_fba_us');
  const ups = out.channels.find((c) => c.channel === 'ups_ground');
  const fedex = out.channels.find((c) => c.channel === 'fedex_ground');

  const fbaTarget = fba ? round2(fba.target_fee_usd ?? fba.current_fee_usd) : 0;
  const upsFee = ups ? round2(ups.current_fee_usd) : 0;
  const fedexFee = fedex ? round2(fedex.current_fee_usd) : 0;
  const fbaSav = fba ? round2(fba.savings_per_unit_usd) : round2(best.savings_per_unit_usd);
  const [p0, p1, p2, p3] = computePct4(fbaTarget, upsFee, fedexFee, fbaSav);

  const trimLabel = best.trim_mm_by_axis ? `[${best.trim_mm_by_axis.join(', ')}] mm` : '[0, 0, 0] mm';
  const annualUnits = typeof req.annual_units === 'number' ? req.annual_units : 12000;
  const triggered = out.channels.flatMap((c) => c.triggered_rules);

  return {
    id: 'packaging-cliff',
    buttonId: 'preset-packaging-cliff',
    shortLabel: '#2 Packaging Cliff',
    label: '2026 FBA & Ground Cliff Trim',
    endpointPath: PACKAGING_CLIFF_SEO_METADATA.routePath,
    credits: PACKAGING_CLIFF_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.rules_version} · ${out.channels.length} channels`,
    summary: `44.5×34.0×20.8 cm (1.4 kg) carton · Reverse-solves FBA Small Bulky → Large Standard drop with ${norm.tolerance_mm_applied}mm bulge tolerance.`,
    kpis: [
      {
        label: 'Savings / Unit',
        value: `$${best.savings_per_unit_usd.toFixed(2)}`,
        sub: `Best: ${best.best_channel ?? 'none'}`,
        tone: best.savings_per_unit_usd > 0 ? 'green' : 'default',
      },
      {
        label: 'Annual Savings',
        value: `$${best.annual_savings_usd.toLocaleString('en-US')}`,
        sub: `${annualUnits.toLocaleString('en-US')} shipped units/yr`,
        tone: best.annual_savings_usd > 0 ? 'green' : 'default',
      },
      {
        label: 'Trim Delta',
        value: trimLabel,
        sub: `Incl. ${norm.tolerance_mm_applied}mm bulge buffer`,
        tone: 'default',
      },
      {
        label: 'Billed Weight',
        value: `${norm.dim_weight_lb_139.toFixed(2)} lb`,
        sub: `DIM vs ${norm.actual_weight_lb.toFixed(2)} lb actual`,
        tone: 'default',
      },
    ],
    rulerTitle: '3-Channel Evaluated Fee Pool & Cliff Recovery (100% Scale)',
    rulerMeta: `Target: ${fba?.target_tier_label ?? 'Standard'}`,
    rulerAriaLabel: `3-channel fee composition: FBA post-trim ${p0}%, UPS Ground ${p1}%, FedEx Ground ${p2}%, FBA cliff savings ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `FBA Post-Trim $${fbaTarget.toFixed(2)} (${p0}%)` },
      { pct: p1, legend: `UPS Ground $${upsFee.toFixed(2)} (${p1}%)` },
      { pct: p2, legend: `FedEx Ground $${fedexFee.toFixed(2)} (${p2}%)` },
      { pct: p3, legend: `Cliff Saved $${fbaSav.toFixed(2)} (${p3}%)` },
    ],
    calloutTitle: 'Reverse-Calculated Carton Action: ',
    calloutText: best.summary,
    calloutAlert: !best.has_achievable_savings,
    stripTag: '[!] Triggered Dimensional Rules: ',
    stripText: triggered.length > 0 ? triggered.join(' · ') : 'No carrier surcharges triggered',
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

function buildComplianceWorkbenchView(
  req: Record<string, unknown>,
  out: UsComplianceGuardOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const copy = out.listing_copy_audit;
  const p65 = copy.prop65_exposure;
  const docsCount = out.mandatory_documents.length;
  const channelWarnCount = out.channel_listing_warnings.length;
  const copyRiskCount = copy.violation_count + p65.named_chemicals.length;
  const verifiedIdCount = (out.upc_validation.check_digit_valid ? 1 : 0) + (out.resolved_hts.hts_code ? 1 : 0);
  const [p0, p1, p2, p3] = computePct4(docsCount, channelWarnCount, copyRiskCount, verifiedIdCount);

  const efilingShort =
    out.cpsc_efiling.status === 'REQUIRED_SINCE_2026_07_08'
      ? 'Mandatory'
      : out.cpsc_efiling.status.replace(/_/g, ' ');
  const copyVerdictShort =
    copy.verdict === 'BLOCK_HIGH_RISK_CLAIMS'
      ? 'BLOCK'
      : copy.verdict === 'REWRITE_BEFORE_LISTING'
        ? 'REWRITE'
        : 'PASS';

  const violationCodes = copy.violations.map((v) => `${v.code} ("${v.matched_phrase}")`).join(' · ');

  return {
    id: 'compliance-guard',
    buttonId: 'preset-compliance-guard',
    shortLabel: '#3 Compliance Linter',
    label: 'CPSC eFiling & Copy Linter',
    endpointPath: COMPLIANCE_GUARD_SEO_METADATA.routePath,
    credits: COMPLIANCE_GUARD_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `HTS ${out.resolved_hts.hts_code ?? 'inferred'} · ${out.meta.listing_rules_version}`,
    summary:
      '14+ magnetic collectible box + title copy & PVC/alloy BOM · Triggers CPSC eFiling, EPA FIFRA claim block & CA Prop 65 DEHP/lead warning.',
    kpis: [
      {
        label: 'Copy Verdict',
        value: copyVerdictShort,
        sub: `${copy.violation_count} claim violations · Risk ${out.risk_level}`,
        tone: copy.verdict === 'PASS' ? 'green' : 'claret',
      },
      {
        label: 'CPSC eFiling',
        value: efilingShort,
        sub: `Effective ${out.cpsc_efiling.mandatory_effective_date}`,
        tone: out.cpsc_efiling.cbp_pga_message_set_required ? 'claret' : 'default',
      },
      {
        label: 'Mandatory Docs',
        value: `${docsCount} docs`,
        sub: `${out.pga_agencies.join(', ')}`,
        tone: 'default',
      },
      {
        label: 'CA Prop 65',
        value: `${p65.risk_level} Risk`,
        sub: `${p65.named_chemicals.length} named chemicals · UPC ${out.upc_validation.check_digit_valid ? 'OK' : 'CHK'}`,
        tone: p65.risk_level === 'HIGH' ? 'claret' : 'default',
      },
    ],
    rulerTitle: 'Compliance Gate & Listing Audit Signal Split (100% Scale)',
    rulerMeta: `UPC ${out.upc_validation.normalized_upc ?? 'n/a'} · ${out.upc_validation.format ?? 'GTIN'}`,
    rulerAriaLabel: `Compliance audit breakdown: Mandatory docs ${p0}%, Channel warnings ${p1}%, Copy and Prop 65 risks ${p2}%, Verified IDs ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Docs ${docsCount} (${p0}%)` },
      { pct: p1, legend: `Channel Flags ${channelWarnCount} (${p1}%)` },
      { pct: p2, legend: `Copy/P65 Risks ${copyRiskCount} (${p2}%)` },
      { pct: p3, legend: `Verified IDs ${verifiedIdCount} (${p3}%)` },
    ],
    calloutTitle: '[!] Listing Copy & Prop 65 Gate: ',
    calloutText: p65.oehha_short_form_warning
      ? `${copy.violation_count} copy rule hits (${violationCodes}). Prop 65: ${p65.oehha_short_form_warning}`
      : out.cpsc_efiling.summary,
    calloutAlert: true,
    stripTag: `[!] ${out.risk_level} Compliance Triggers (${out.pga_agencies.join(', ')}): `,
    stripText: [
      ...out.mandatory_documents.map((d) => d.code),
      ...out.channel_listing_warnings.map((w) => w.code),
    ].join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

function buildSupplierWorkbenchView(
  req: Record<string, unknown>,
  out: ChinaSupplierAuditOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const factorySignals = out.entity_profile.matched_signals.length;
  const r13Caution = out.export_verification.proxy_export_likelihood === 'HIGH' ? 1 : 0;
  const redFlags = out.red_flags.length;
  const verifiedControls =
    (out.sanctions_screening.status === 'CLEAR_IN_SNAPSHOT' ? 1 : 0) +
    (out.uscc_verification.checksum_valid ? 1 : 0) +
    (out.entity_profile.industrial_belt_match.matched ? 1 : 0);
  const [p0, p1, p2, p3] = computePct4(factorySignals, r13Caution, redFlags, verifiedControls);

  const sanctionsClear = out.sanctions_screening.status === 'CLEAR_IN_SNAPSHOT';

  return {
    id: 'supplier-audit',
    buttonId: 'preset-supplier-audit',
    shortLabel: '#4 Supplier Audit',
    label: 'China Supplier Sanctions & R13',
    endpointPath: SUPPLIER_AUDIT_SEO_METADATA.routePath,
    credits: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.sanctions_records_screened.toLocaleString('en-US')} DHS/OFAC rows · ${out.meta.rules_version}`,
    summary:
      'Dongguan precision molding plant · Screens DHS UFLPA & OFAC SDN in <5ms, checks GB 32100 USCC checksum & runs R13 proxy-export protocol.',
    kpis: [
      {
        label: 'Sanctions Screen',
        value: sanctionsClear ? 'CLEAR' : 'MATCH HIT',
        sub: `${out.meta.sanctions_records_screened.toLocaleString('en-US')} federal rows`,
        tone: sanctionsClear ? 'green' : 'claret',
      },
      {
        label: 'USCC Checksum',
        value: out.uscc_verification.checksum_valid ? 'VALID' : 'INVALID',
        sub: `GB 32100 · div ${out.uscc_verification.admin_division_code ?? 'n/a'}`,
        tone: out.uscc_verification.checksum_valid ? 'green' : 'claret',
      },
      {
        label: 'Factory Score',
        value: `${out.entity_profile.factory_score} / ${out.entity_profile.trader_score}`,
        sub: `${out.entity_profile.classification} (${out.entity_profile.industrial_belt_match.cluster_province ?? 'CN'})`,
        tone: 'default',
      },
      {
        label: 'R13 Export Gate',
        value: `${out.export_verification.proxy_export_likelihood} Proxy`,
        sub: '0 fabricated BOL records',
        tone: 'default',
      },
    ],
    rulerTitle: 'Supplier Due-Diligence Signal Distribution (100% Scale)',
    rulerMeta: `Verdict: ${out.verdict}`,
    rulerAriaLabel: `Supplier audit signals: Factory signals ${p0}%, R13 proxy checks ${p1}%, Red flags ${p2}%, Verified clear controls ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Factory Signals ${factorySignals} (${p0}%)` },
      { pct: p1, legend: `R13 Proxy Checks ${r13Caution} (${p1}%)` },
      { pct: p2, legend: `Red Flags ${redFlags} (${p2}%)` },
      { pct: p3, legend: `Verified Clear ${verifiedControls} (${p3}%)` },
    ],
    calloutTitle: 'R13 Anti-False-Negative Protocol: ',
    calloutText: out.export_verification.r13_anti_false_negative_note,
    calloutAlert: !sanctionsClear || redFlags > 0,
    stripTag: `[!] ${out.risk_level} Entity Signals: `,
    stripText: out.entity_profile.matched_signals.join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

function buildCertVerifyWorkbenchView(
  req: Record<string, unknown>,
  out: CertLabVerifyOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  let mediumFlags = 0;
  let highFlags = 0;
  let criticalFlags = 0;
  for (const flag of out.red_flags) {
    if (flag.startsWith('CRITICAL')) criticalFlags += 1;
    else if (flag.startsWith('HIGH')) highFlags += 1;
    else mediumFlags += 1;
  }
  const clearChecks =
    (out.lab_and_entity_audit.sanctions_cross_check.status === 'CLEAR_IN_SNAPSHOT' ? 1 : 0) +
    (out.fda_verification.registration_status === 'VERIFIED_ACTIVE' ? 1 : 0);
  const [p0, p1, p2, p3] = computePct4(mediumFlags, highFlags, criticalFlags, clearChecks);

  const ulShort =
    out.ul_verification.status === 'SCOPE_MISMATCH_DETECTED' ? 'MISMATCH' : out.ul_verification.status;
  const fccShort =
    out.fcc_verification.status === 'SDOC_VS_FCC_ID_SCOPE_VIOLATION' ? 'SDOC VIOL.' : out.fcc_verification.status;

  return {
    id: 'cert-lab-verify',
    buttonId: 'preset-cert-lab-verify',
    shortLabel: '#5 Cert Forensics',
    label: 'UL / FCC / Lab Fraud Forensics',
    endpointPath: CERT_LAB_VERIFY_SEO_METADATA.routePath,
    credits: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.rules_version} · ${out.red_flags.length} red flags`,
    summary:
      '10000mAh Bluetooth power bank claiming UL 1642 + FCC SDoC + CNAS lab · Catches cell-vs-end-product scope fraud, RF violation & OEM mismatch.',
    kpis: [
      {
        label: 'Forensic Risk',
        value: out.risk_level,
        sub: `${out.red_flags.length} red flags · ${out.actionable_checklist.length} actions`,
        tone: out.risk_level === 'LOW' ? 'green' : 'claret',
      },
      {
        label: 'UL Scope Gate',
        value: ulShort,
        sub: `Requires ${out.ul_verification.required_end_product_standards.join(', ') || 'end-product std'}`,
        tone: out.ul_verification.status === 'SCOPE_MISMATCH_DETECTED' ? 'claret' : 'default',
      },
      {
        label: 'FCC / 25-27 Lab',
        value: fccShort,
        sub: `CNAS risk: ${out.lab_and_entity_audit.cnas_marketplace_rejection_risk}`,
        tone: out.fcc_verification.status === 'SDOC_VS_FCC_ID_SCOPE_VIOLATION' ? 'claret' : 'default',
      },
      {
        label: 'OEM Mismatch',
        value: out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected ? 'MISMATCH' : 'ALIGNED',
        sub: `Sanctions: ${out.lab_and_entity_audit.sanctions_cross_check.status === 'CLEAR_IN_SNAPSHOT' ? 'CLEAR' : 'CHECK'}`,
        tone: out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected ? 'claret' : 'green',
      },
    ],
    rulerTitle: 'Forensic Finding Severity & Check Distribution (100% Scale)',
    rulerMeta: `Verdict: ${out.verdict}`,
    rulerAriaLabel: `Certificate verification breakdown: Medium flags ${p0}%, High flags ${p1}%, Critical scope fraud ${p2}%, Clear checks ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Medium Flags ${mediumFlags} (${p0}%)` },
      { pct: p1, legend: `High Flags ${highFlags} (${p1}%)` },
      { pct: p2, legend: `Critical Scope ${criticalFlags} (${p2}%)` },
      { pct: p3, legend: `Sanctions Clear ${clearChecks} (${p3}%)` },
    ],
    calloutTitle: '[!] Primary Forensic Finding: ',
    calloutText: out.ul_verification.summary,
    calloutAlert: true,
    stripTag: `[!] ${out.verdict}: `,
    stripText: [
      out.ul_verification.scope_mismatch_code ?? out.ul_verification.status,
      out.fcc_verification.status,
      out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected ? 'MANUFACTURER_MISMATCH' : 'MANUFACTURER_OK',
    ].join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

function buildJobPostingWorkbenchView(
  req: Record<string, unknown>,
  out: UsJobPostingComplianceOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const covered = out.jurisdiction_matrix.filter((j) => j.coverage_status === 'COVERED');
  const upcoming = out.jurisdiction_matrix.filter((j) => j.temporal_status === 'UPCOMING');
  const allDrifts = out.channel_diffs.flatMap((c) => c.drifts);
  const highDrifts = allDrifts.filter((d) => d.severity === 'HIGH').length;
  const medDrifts = allDrifts.filter((d) => d.severity !== 'HIGH').length;
  const sourceAndFacts = out.source_findings.length + out.missing_facts.length;
  const upcomingOrAligned =
    upcoming.length + out.channel_diffs.filter((c) => c.status === 'ALIGNED').length;
  const [p0, p1, p2, p3] = computePct4(sourceAndFacts, medDrifts, highDrifts, upcomingOrAligned);

  const upcomingFirst = upcoming[0];
  const driftChannels = out.channel_diffs.filter((c) => c.status !== 'ALIGNED').length;
  const primaryMsg =
    allDrifts[0]?.message ||
    out.source_findings[0]?.message ||
    'Canonical ATS posting matches evaluated pay transparency mandates.';

  return {
    id: 'job-posting',
    buttonId: 'preset-job-posting',
    shortLabel: '#6 US Pay Law',
    label: 'US Multi-State Pay & Board Drift',
    endpointPath: US_JOB_POSTING_SEO_METADATA.routePath,
    credits: US_JOB_POSTING_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.rules_version} · ${out.jurisdiction_matrix.length} jurisdictions`,
    summary:
      'Remote Senior Backend Engineer ($180k–$225k base) across CA/CO/NY/WA/DE · Catches Greenhouse pay/benefits drop & LinkedIn OTE drift.',
    kpis: [
      {
        label: 'Risk Verdict',
        value: `${out.risk_level} RISK`,
        sub: out.verdict,
        tone: out.risk_level === 'LOW' ? 'green' : 'claret',
      },
      {
        label: 'Channel Drifts',
        value: `${allDrifts.length} drifts`,
        sub: `${driftChannels}/${out.channel_diffs.length} boards out of sync`,
        tone: allDrifts.length > 0 ? 'claret' : 'green',
      },
      {
        label: 'States Covered',
        value: `${covered.length} / ${out.jurisdiction_matrix.length}`,
        sub: upcomingFirst
          ? `${upcomingFirst.code} eff. ${upcomingFirst.effective_from} (${upcomingFirst.days_until_effective}d)`
          : 'All evaluated active',
        tone: 'default',
      },
      {
        label: 'Missing Facts',
        value: `${out.missing_facts.length} fact`,
        sub: `${out.source_findings.length} source note · ${out.action_checklist.length} actions`,
        tone: 'default',
      },
    ],
    rulerTitle: 'Pay-Transparency Findings & Board Drift Mix (100% Scale)',
    rulerMeta: `As of ${out.meta.as_of_date} · ${covered.map((c) => c.code).join('/')}`,
    rulerAriaLabel: `Job posting audit split: Source and fact notes ${p0}%, Medium drifts ${p1}%, High drifts ${p2}%, Upcoming or aligned ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Source/Facts ${sourceAndFacts} (${p0}%)` },
      { pct: p1, legend: `Medium Drifts ${medDrifts} (${p1}%)` },
      { pct: p2, legend: `High Drifts ${highDrifts} (${p2}%)` },
      { pct: p3, legend: `Upcoming/Aligned ${upcomingOrAligned} (${p3}%)` },
    ],
    calloutTitle: '[!] ATS-to-Board Drift Finding: ',
    calloutText: primaryMsg,
    calloutAlert: allDrifts.length > 0,
    stripTag: `[!] ${out.risk_level} Drift Codes (${covered.map((c) => c.code).join(', ')}): `,
    stripText: allDrifts.map((d) => d.code).join(' · ') || 'No channel drift detected',
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

function buildPromoPriceWorkbenchView(
  req: Record<string, unknown>,
  out: PromoPriceComplianceOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const pm = out.price_math;
  const ca = out.channel_audit;
  const reg = out.regime_summary;
  const priorLow = pm.statutory_prior_lowest_price ?? pm.promo_price;
  const claimedRef = pm.claimed_reference_price ?? priorLow;
  const peakAboveRef = Math.max(0, round2((pm.highest_price_in_window ?? claimedRef) - claimedRef));
  const invalidRefGap = Math.max(0, round2(claimedRef - priorLow));
  const legalCut = Math.max(0, round2(pm.max_legal_discount_amount ?? 0));
  const [p0, p1, p2, p3] = computePct4(pm.promo_price, peakAboveRef, invalidRefGap, legalCut);

  return {
    id: 'promo-price',
    buttonId: 'preset-promo-price',
    shortLabel: '#7 Promo Price',
    label: 'EU Omnibus / Aldi Süd Promo Audit',
    endpointPath: PROMO_PRICE_SEO_METADATA.routePath,
    credits: PROMO_PRICE_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${reg.jurisdiction_name} · ${reg.lookback_days}d window`,
    summary: `Germany (PAngV § 11) webshop promo at ${pm.currency} ${pm.promo_price} claiming ${pm.claimed_discount_pct}% off ${pm.currency} ${claimedRef} · Isolates fr_webshop & enforces 30d low (${pm.currency} ${priorLow}).`,
    kpis: [
      {
        label: 'Compliance Gate',
        value: out.verdict.replace(/_/g, ' '),
        sub: `Risk: ${out.risk_level} · ${reg.regime}`,
        tone: out.verdict === 'COMPLIANT' ? 'green' : 'claret',
      },
      {
        label: '30d Prior Low',
        value: `${pm.currency} ${priorLow}`,
        sub: `Recorded ${pm.statutory_prior_lowest_date ?? 'n/a'} (vs ${claimedRef})`,
        tone: 'default',
      },
      {
        label: 'Max Legal Off',
        value: `${pm.max_legal_discount_pct ?? 0}%`,
        sub: `Save ${pm.currency} ${legalCut} at ${pm.currency} ${pm.promo_price}`,
        tone: 'green',
      },
      {
        label: 'Overstatement',
        value: `+${pm.discount_pct_overstatement ?? 0}%`,
        sub: `Claimed ${pm.claimed_discount_pct ?? 0}% · ${ca.ignored_other_channel_points} ch isolated`,
        tone: (pm.discount_pct_overstatement ?? 0) > 0 ? 'claret' : 'green',
      },
    ],
    rulerTitle: `Claimed Reference (${pm.currency} ${claimedRef}) Statutory Decomposition (100% Scale)`,
    rulerMeta: `Channel: ${ca.channel_id} · ${ca.points_in_window} pts in window`,
    rulerAriaLabel: `Promo reference decomposition: Promo price ${p0}%, Peak above ref ${p1}%, Invalid reference gap ${p2}%, Max legal cut ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Promo ${pm.currency} ${pm.promo_price} (${p0}%)` },
      { pct: p1, legend: `Peak Margin ${pm.currency} ${peakAboveRef} (${p1}%)` },
      { pct: p2, legend: `Invalid Ref Gap ${pm.currency} ${invalidRefGap} (${p2}%)` },
      { pct: p3, legend: `Legal Cut ${pm.currency} ${legalCut} (${p3}%)` },
    ],
    calloutTitle: '[!] Compliant Display Rewrite: ',
    calloutText: out.compliant_display_payload.copy_guidance,
    calloutAlert: out.verdict !== 'COMPLIANT',
    stripTag: `[!] ${reg.citation}: `,
    stripText: out.findings.map((f) => f.code).join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

function buildAppSdkPrivacyWorkbenchView(
  req: Record<string, unknown>,
  out: AppSdkPrivacyDiffOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const diff = out.dependency_diff;
  const manifest = out.apple_manifest_audit;
  const deltas = out.store_declaration_deltas;

  const appleUnclaimed = deltas.apple_app_privacy_to_verify.filter((d) => !d.already_declared).length;
  const playUnclaimed = deltas.google_play_data_safety_to_verify.filter((d) => !d.already_declared).length;
  const alreadyDeclared =
    deltas.apple_app_privacy_to_verify.filter((d) => d.already_declared).length +
    deltas.google_play_data_safety_to_verify.filter((d) => d.already_declared).length;
  const missingApis = manifest.missing_required_reason_apis.length;
  const [p0, p1, p2, p3] = computePct4(playUnclaimed, appleUnclaimed, missingApis, alreadyDeclared);

  return {
    id: 'app-sdk-privacy',
    buttonId: 'preset-app-sdk-privacy',
    shortLabel: '#8 App Privacy',
    label: 'iOS / Play SDK Privacy Diff',
    endpointPath: APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath,
    credits: APP_SDK_PRIVACY_DIFF_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${diff.detected_format} · ${out.meta.rules_version}`,
    summary:
      'Podfile.lock diff adding AppsFlyer + FirebaseAnalytics & upgrading Sentry · Flags ITMS-91053 missing Required Reason APIs, ATT conflict & store deltas.',
    kpis: [
      {
        label: 'Release Gate',
        value: out.verdict === 'APPLE_MANIFEST_OR_STORE_BLOCKER' ? 'BLOCKER' : out.verdict,
        sub: `Risk: ${out.risk_level} · ${out.findings.length} findings`,
        tone: out.risk_level === 'LOW' ? 'green' : 'claret',
      },
      {
        label: 'SDK Diff',
        value: `+${diff.added_sdks.length} / ^${diff.upgraded_sdks.length}`,
        sub: `${diff.new_count} active · ${manifest.mandatory_manifest_sdks.length} manifest SDKs`,
        tone: 'default',
      },
      {
        label: 'Missing APIs',
        value: `${missingApis} APIs`,
        sub: `ITMS-91053 · ${manifest.att_tracking_review_sdks.length} ATT SDK`,
        tone: missingApis > 0 ? 'claret' : 'green',
      },
      {
        label: 'Store Deltas',
        value: `${appleUnclaimed} iOS / ${playUnclaimed} GP`,
        sub: `${alreadyDeclared} already declared`,
        tone: appleUnclaimed + playUnclaimed > 0 ? 'claret' : 'green',
      },
    ],
    rulerTitle: 'App Store / Play Console Privacy Declaration Audit (100% Scale)',
    rulerMeta: `ATT Review: ${manifest.att_tracking_review_sdks.join(', ') || 'None'}`,
    rulerAriaLabel: `Mobile SDK privacy audit split: Google Play gaps ${p0}%, Apple App Privacy gaps ${p1}%, Missing Required Reason APIs ${p2}%, Already declared ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Play Gaps ${playUnclaimed} (${p0}%)` },
      { pct: p1, legend: `Apple Gaps ${appleUnclaimed} (${p1}%)` },
      { pct: p2, legend: `Missing APIs ${missingApis} (${p2}%)` },
      { pct: p3, legend: `Declared ${alreadyDeclared} (${p3}%)` },
    ],
    calloutTitle: '[!] Critical Store Rejection Risk: ',
    calloutText:
      out.findings.find((f) => f.severity === 'CRITICAL')?.message ||
      out.findings[0]?.message ||
      'No privacy manifest or store declaration deltas detected.',
    calloutAlert: out.verdict !== 'NO_PRIVACY_DELTA',
    stripTag: `[!] ${out.verdict}: `,
    stripText: out.findings.map((f) => f.code).join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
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
    listing_title: 'Antibacterial Magnetic Collector Card Box — Gift for Kids & Adults',
    bom_materials: ['PVC sleeve', 'plated alloy clasp'],
    origin_country: 'CN',
    target_states: ['CA'],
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

  const certReq: Record<string, unknown> = {
    ...CERT_LAB_VERIFY_SEO_METADATA.inputExample,
    lab_accreditations: [...CERT_LAB_VERIFY_SEO_METADATA.inputExample.lab_accreditations],
    include_live_fda_lookup: false,
  };
  const certRes = await runtime.certLabVerifyService.verify(CertLabVerifyInputSchema.parse(certReq));

  const jobReq: Record<string, unknown> = JSON.parse(
    JSON.stringify(US_JOB_POSTING_SEO_METADATA.inputExample),
  ) as Record<string, unknown>;
  const jobRes = runtime.jobPostingComplianceService.evaluate(UsJobPostingComplianceInputSchema.parse(jobReq));

  const promoReq: Record<string, unknown> = JSON.parse(
    JSON.stringify(PROMO_PRICE_SEO_METADATA.inputExample),
  ) as Record<string, unknown>;
  const promoRes = runtime.promoPriceComplianceService.evaluate(PromoPriceComplianceInputSchema.parse(promoReq));

  const appSdkReq: Record<string, unknown> = JSON.parse(
    JSON.stringify(APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample),
  ) as Record<string, unknown>;
  const appSdkRes = runtime.appSdkPrivacyDiffService.evaluate(AppSdkPrivacyDiffInputSchema.parse(appSdkReq));

  const workbenchPresets: WorkbenchPresetView[] = [
    ...presets.map((p) => buildLandedCostWorkbenchView(p, runtime.config.endpointPriceUsd)),
    buildPackagingWorkbenchView(pkgReq, pkgRes.output, pkgRes.responseBytes, PACKAGING_CLIFF_SEO_METADATA.priceUsd),
    buildComplianceWorkbenchView(compReq, compRes.output, compRes.responseBytes, COMPLIANCE_GUARD_SEO_METADATA.priceUsd),
    buildSupplierWorkbenchView(supReq, supRes.output, supRes.responseBytes, runtime.config.supplierAudit.priceUsd),
    buildCertVerifyWorkbenchView(certReq, certRes.output, certRes.responseBytes, runtime.config.certVerify.priceUsd),
    buildJobPostingWorkbenchView(jobReq, jobRes.output, jobRes.responseBytes, US_JOB_POSTING_SEO_METADATA.priceUsd),
    buildPromoPriceWorkbenchView(promoReq, promoRes.output, promoRes.responseBytes, PROMO_PRICE_SEO_METADATA.priceUsd),
    buildAppSdkPrivacyWorkbenchView(
      appSdkReq,
      appSdkRes.output,
      appSdkRes.responseBytes,
      APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd,
    ),
  ];

  return {
    presets,
    matrix: {
      packaging: { request: pkgReq, output: pkgRes.output, responseBytes: pkgRes.responseBytes },
      compliance: { request: compReq, output: compRes.output, responseBytes: compRes.responseBytes },
      supplier: { request: supReq, output: supRes.output, responseBytes: supRes.responseBytes },
      certVerify: { request: certReq, output: certRes.output, responseBytes: certRes.responseBytes },
      jobPosting: { request: jobReq, output: jobRes.output, responseBytes: jobRes.responseBytes },
      promoPrice: { request: promoReq, output: promoRes.output, responseBytes: promoRes.responseBytes },
      appSdkPrivacy: { request: appSdkReq, output: appSdkRes.output, responseBytes: appSdkRes.responseBytes },
    },
    workbenchPresets,
  };
}
