import type { AppRuntime } from '../core/runtime.js';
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
  CITATION_FRESHNESS_SEO_METADATA,
  CitationFreshnessInputSchema,
  type CitationFreshnessOutput,
} from '../tools/citation-freshness-check/schema.js';
import {
  CnUsLandedCostInputSchema,
  TOOL_SEO_METADATA,
  type CnUsLandedCostOutput,
} from '../tools/cn-us-landed-cost/schema.js';
import {
  ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA,
  EntityDomainConsistencyInputSchema,
  type EntityDomainConsistencyOutput,
} from '../tools/entity-domain-consistency/schema.js';
import {
  JOB_BOARD_VERIFY_SEO_METADATA,
  JobBoardVerifyInputSchema,
  type JobBoardVerifyOutput,
} from '../tools/job-board-verify/schema.js';
import {
  LOCAL_HOURS_HOLIDAY_SEO_METADATA,
  LocalHoursHolidayInputSchema,
  type LocalHoursHolidayOutput,
} from '../tools/local-hours-holiday-check/schema.js';
import {
  OSS_PACKAGE_HEALTH_SEO_METADATA,
  OssPackageHealthInputSchema,
  type OssPackageHealthOutput,
} from '../tools/oss-package-health-audit/schema.js';
import {
  SAAS_PRICING_DIFF_SEO_METADATA,
  SaasPricingDiffInputSchema,
  type SaasPricingDiffOutput,
} from '../tools/saas-pricing-diff/schema.js';
import {
  SHOPIFY_CATALOG_DIFF_SEO_METADATA,
  ShopifyCatalogDiffInputSchema,
  type ShopifyCatalogDiffOutput,
} from '../tools/shopify-catalog-diff/schema.js';
import {
  COMPLIANCE_GUARD_SEO_METADATA,
  UsComplianceGuardInputSchema,
  type UsComplianceGuardOutput,
} from '../tools/us-compliance-guard/schema.js';

export type PresetId = 'plush-toy' | 'carton-r01' | 'lithium-bank';

export type WorkbenchPresetId =
  | PresetId
  | 'compliance-guard'
  | 'supplier-audit'
  | 'cert-lab-verify'
  | 'entity-domain'
  | 'oss-health'
  | 'shopify-diff'
  | 'saas-pricing'
  | 'job-board'
  | 'citation-check'
  | 'local-hours';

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
  entityDomain: {
    request: Record<string, unknown>;
    output: EntityDomainConsistencyOutput;
    responseBytes: number;
  };
  ossHealth: {
    request: Record<string, unknown>;
    output: OssPackageHealthOutput;
    responseBytes: number;
  };
  shopifyDiff: {
    request: Record<string, unknown>;
    output: ShopifyCatalogDiffOutput;
    responseBytes: number;
  };
  saasPricing: {
    request: Record<string, unknown>;
    output: SaasPricingDiffOutput;
    responseBytes: number;
  };
  jobBoard: {
    request: Record<string, unknown>;
    output: JobBoardVerifyOutput;
    responseBytes: number;
  };
  citationCheck: {
    request: Record<string, unknown>;
    output: CitationFreshnessOutput;
    responseBytes: number;
  };
  localHours: {
    request: Record<string, unknown>;
    output: LocalHoursHolidayOutput;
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
    corridorTag: 'HTS 9503.00.0090 · Express Air',
    summary:
      '500 units × $2.40 FOB · 14+ plush collectible. Check age grading under 16 CFR 1200. Compare four freight estimates.',
    requestPayload: {
      hts_code: '9503.00.0090',
      product_description: 'Plush toy keychain for adult collectors',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 2.4,
      quantity: 500,
      shipping_mode: 'express_air',
      unit_weight_kg: 0.08,
      carton_cm: { length: 50, width: 40, height: 30 },
      units_per_carton: 100,
      target_audience: 'adult_collectible_14plus',
      compare_shipping: true,
      pricing: { sale_price_usd: 12.99, selling_fee_pct: 15, fulfillment_per_unit_usd: 2.5, target_margin_pct: 30 },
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
    corridorTag: 'HTS 8507.60.0090 · Ocean LCL',
    summary:
      '400 units × $9.80 FOB · 40.9% duty including 9903.91.06. Confirm UN 38.3, carrier acceptance and battery fees.',
    requestPayload: {
      hts_code: '8507.60.0090',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 9.8,
      quantity: 400,
      shipping_mode: 'ocean_lcl',
      unit_weight_kg: 0.28,
      carton_cm: { length: 45, width: 36, height: 30 },
      units_per_carton: 40,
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
  const comparison = out.shipping_comparison;
  const price = out.pricing;
  const decision = comparison && price?.target_price_usd !== undefined && price.max_unit_fob_usd != null
    ? `${comparison.lowest_mode === 'air_freight' ? 'Air freight' : comparison.lowest_mode.replace('_', ' ')} saves $${comparison.saving_usd.toFixed(2)} at benchmark rates. With express, a ${(p.requestPayload.pricing as { target_margin_pct: number }).target_margin_pct}% margin requires $${price.target_price_usd.toFixed(2)} per sale. At the stated sale price, pay up to $${price.max_unit_fob_usd.toFixed(2)} FOB per unit.`
    : null;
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
          log.chargeable_weight_kg != null && log.actual_weight_kg != null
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
    calloutTitle: decision ? 'Purchase limits · ' : calloutTitle,
    calloutText: decision || calloutText,
    calloutAlert: !hasOptHint && !decision,
    stripTag: `[!] ${comp.risk_level} PGA (${comp.pga_agencies.join(', ')}): `,
    stripText: comp.flags.map((f) => f.code).concat(comp.additional_flag_codes ?? []).join(' · ') || 'No mandatory PGA flags',
    requestPayload: p.requestPayload,
    responsePayload: out,
    responseBytes: p.responseBytes,
    responseBudgetLabel: `${p.responseBytes} B / 3072 B budget`,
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
  // Short responses retain codes even when there is no room for a second detailed row.
  const documents = [...out.mandatory_documents.map(d => d.code), ...(out.omitted?.documents ?? [])];
  const warnings = [...out.channel_listing_warnings.map(w => w.code), ...(out.omitted?.warnings ?? [])];
  const docsCount = documents.length;
  const channelWarnCount = warnings.length;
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

  const phrases = copy.violations.map(v => '“' + v.matched_phrase + '”').join(' and ');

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
      'A 14+ collectible box marketed to children. Review the listing claims and test actual exposure before deciding on a California warning.',
    kpis: [
      {
        label: 'Copy Verdict',
        value: copyVerdictShort,
        sub: `${copy.violation_count} flagged claims · Risk ${out.risk_level}`,
        tone: copy.verdict === 'PASS' ? 'green' : 'claret',
      },
      {
        label: 'CPSC eFiling',
        value: efilingShort,
        sub: `Effective ${out.cpsc_efiling.mandatory_effective_date}`,
        tone: out.cpsc_efiling.cbp_pga_message_set_required ? 'claret' : 'default',
      },
      {
        label: 'Document Checks',
        value: String(docsCount),
        sub: `${out.cpsc_efiling.missing_fields.length} missing filing fields`,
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
    rulerAriaLabel: `Compliance audit breakdown: Mandatory docs ${p0}%, Channel warnings ${p1}%, Copy and Prop 65 risks ${p2}%, ID checks ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Docs ${docsCount} (${p0}%)` },
      { pct: p1, legend: `Channel Flags ${channelWarnCount} (${p1}%)` },
      { pct: p2, legend: `Copy/P65 Risks ${copyRiskCount} (${p2}%)` },
      { pct: p3, legend: `ID checks ${verifiedIdCount} (${p3}%)` },
    ],
    calloutTitle: `${out.decision.action} · `,
    calloutText: [out.decision.next_step, phrases, `Recall search ${out.recall_screening.status.toLowerCase()}.`].filter(Boolean).join(' '),
    calloutAlert: out.decision.action !== 'NO_FLAGS',
    stripTag: `${out.risk_level} · `,
    stripText: [...documents, ...warnings, ...(out.omitted?.claims ?? [])].join(' · '),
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
  const mismatches = out.payment_review.different_names;
  const payeeMismatch = mismatches.includes('beneficiary');
  const controls = out.trade_controls.total_hits;
  const sanctions = out.sanctions_screening.exact_parties.length + out.sanctions_screening.review_parties.length;
  const signals = out.entity_profile.matched_signals.length;
  const [p0, p1, p2, p3] = computePct4(signals, mismatches.length, sanctions, controls);
  const hold = out.payment_review.action !== 'VERIFY_BEFORE_PAYMENT';

  return {
    id: 'supplier-audit',
    buttonId: 'preset-supplier-audit',
    shortLabel: '#4 Supplier Audit',
    label: 'China Supplier & Payee Review',
    endpointPath: SUPPLIER_AUDIT_SEO_METADATA.routePath,
    credits: SUPPLIER_AUDIT_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.sanctions_records_screened.toLocaleString('en-US')} DHS/OFAC rows · ${out.meta.rules_version}`,
    summary:
      'Sample payment request from a Dongguan supplier. The wire instructions name a different company. Check who may collect the deposit.',
    kpis: [
      {
        label: 'Payment Review',
        value: out.payment_review.action === 'VERIFY_BEFORE_PAYMENT' ? 'VERIFY' : out.payment_review.action,
        sub: 'Before sending a deposit',
        tone: hold ? 'claret' : 'default',
      },
      {
        label: 'Payee Name',
        value: payeeMismatch ? 'DIFFERS' : 'REVIEW',
        sub: 'Compare with the seller',
        tone: payeeMismatch ? 'claret' : 'default',
      },
      {
        label: 'USCC Checksum',
        value: out.uscc_verification.checksum_valid ? 'VALID' : 'CHECK',
        sub: 'Registration not checked',
        tone: out.uscc_verification.checksum_valid ? 'default' : 'claret',
      },
      {
        label: 'Trade Controls',
        value: `${controls} hits`,
        sub: `Trade.gov · ${out.trade_controls.as_of}`,
        tone: controls > 0 ? 'claret' : 'default',
      },
    ],
    rulerTitle: 'Supplier evidence by source',
    rulerMeta: 'Counts do not indicate clearance',
    rulerAriaLabel: `${signals} business profile signals, ${mismatches.length} different names, ${sanctions} parties for sanctions review, ${controls} trade control hits.`,
    rulerSegments: [
      { pct: p0, legend: `Business profile ${signals}` },
      { pct: p1, legend: `Different names ${mismatches.length}` },
      { pct: p2, legend: `DHS / OFAC ${sanctions}` },
      { pct: p3, legend: `BIS / CMIC ${controls}` },
    ],
    calloutTitle: 'Before payment · ',
    calloutText: out.payment_review.next_step,
    calloutAlert: hold,
    stripTag: `${out.risk_level} · `,
    stripText: out.red_flags.join(' · ') || out.export_verification.r13_anti_false_negative_note,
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
  // The API assigns a single risk level, not a severity to each individual flag.
  const ul = Number(['SCOPE_MISMATCH_DETECTED', 'FORMAT_INVALID', 'MARK_MISUSE_RISK'].includes(out.ul_verification.status));
  const fcc = Number(['SDOC_VS_FCC_ID_SCOPE_VIOLATION', 'FORMAT_INVALID'].includes(out.fcc_verification.status));
  const lab = Number(out.fcc_verification.china_lab_scrutiny_triggered || out.fcc_verification.watch_name_match ||
    out.lab_and_entity_audit.cnas_marketplace_rejection_risk === 'HIGH');
  const holder = Number(out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected);
  const [p0, p1, p2, p3] = computePct4(ul, fcc, lab, holder);

  const ulShort =
    out.ul_verification.status === 'SCOPE_MISMATCH_DETECTED' ? 'MISMATCH' : out.ul_verification.status;
  const fccShort =
    out.fcc_verification.status === 'SDOC_VS_FCC_ID_SCOPE_VIOLATION' ? 'GET GRANT' : out.fcc_verification.status;

  return {
    id: 'cert-lab-verify',
    buttonId: 'preset-cert-lab-verify',
    shortLabel: '#5 Cert Forensics',
    label: 'UL Scope & FCC Lab Review',
    endpointPath: CERT_LAB_VERIFY_SEO_METADATA.routePath,
    credits: CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.rules_version} · ${out.red_flags.length} red flags`,
    summary:
      'Bluetooth power bank · UL 1642 covers the cell. Check finished-product evidence, the transmitter grant and OEM authorization.',
    kpis: [
      {
        label: 'Review Priority',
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
        label: 'FCC Evidence',
        value: fccShort,
        sub: 'Check the transmitter ID',
        tone: out.fcc_verification.status === 'SDOC_VS_FCC_ID_SCOPE_VIOLATION' ? 'claret' : 'default',
      },
      {
        label: 'Holder vs. OEM',
        value: out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected ? 'MISMATCH' : 'ALIGNED',
        sub: 'Confirm brand authorization',
        tone: out.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected ? 'claret' : 'green',
      },
    ],
    rulerTitle: 'Evidence to request from the supplier',
    rulerMeta: 'Each area counted once',
    rulerAriaLabel: `Evidence checks. Product scope ${ul}, transmitter grant ${fcc}, test site ${lab}, holder authorization ${holder}.`,
    rulerSegments: [
      { pct: p0, legend: `UL scope ${ul}` },
      { pct: p1, legend: `FCC grant ${fcc}` },
      { pct: p2, legend: `Test site ${lab}` },
      { pct: p3, legend: `Brand authority ${holder}` },
    ],
    calloutTitle: 'Scope review · ',
    calloutText: out.ul_verification.summary + ' Verify the file and grant in the UL and FCC directories.',
    calloutAlert: out.risk_level !== 'LOW',
    stripTag: 'Next steps · ',
    stripText: out.actionable_checklist.join(' '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B live JSON`,
  };
}

const purchaseGuidance: Record<string, string[]> = {
  'us-compliance-guard': [
    'Start with decision.action. For HOLD_RECALL, compare the CPSC notice with the label and lot_code. A partial or skipped search cannot rule out recalls.',
    'Report changes of manufacturer, materials or process in material_change. Check the new certificate before using old filing IDs. Include omitted codes when counting documents or listing warnings.',
  ],
  'china-supplier-audit': [
    'Start with payment_review.action. Compare the seller with beneficiary_name, exporter_name and manufacturer_name. Confirm changed payment instructions independently. Never submit bank details.',
    'A valid USCC checksum does not verify registration. With verify_registration enabled, only the seller code goes to GLEIF. Check direct corporate owners separately from indirect interests. A BIS or CMIC hit requires its own review.',
  ],
  'cert-lab-verify': [
    'Compare the exact lab and clauses with cpsc_lab_id and cpsc_scopes. Check missing_indices and unknown_indices before accepting the report. Confirm UL files and FCC grants in the official directories.',
    'For devices, pair the submission number with fda_udi_di and fda_lot. Read fda_verification.recall.status to distinguish a listed lot from a related submission. The model and lot stay local.',
  ],
};

export function releaseGuidance(slug: string): string[] {
  if (Object.hasOwn(purchaseGuidance, slug)) return [
    ...purchaseGuidance[slug]!,
    'For prepaid REST and MCP, reuse Idempotency-Key only for a retry of the same check. A duplicate returns HTTP 409 or an MCP error without another debit. Save the original result.',
  ];
  return [];
}

function buildEntityDomainWorkbenchView(
  req: Record<string, unknown>,
  out: EntityDomainConsistencyOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const highFindings = out.findings.filter((f) => f.severity === 'HIGH' || f.severity === 'CRITICAL').length;
  const medFindings = out.findings.filter((f) => f.severity === 'MEDIUM' || f.severity === 'INFO').length;
  const pendingChecks = out.needs_verification.length;
  const clearSignals = out.sanctions_check.status === 'CLEAR_IN_SNAPSHOT' ? 1 : 0;
  const [p0, p1, p2, p3] = computePct4(pendingChecks, medFindings, highFindings, clearSignals);

  const verdictShort =
    out.verdict === 'HIGH_RISK_CONTRADICTION'
      ? 'HIGH RISK'
      : out.verdict === 'VERIFY_CONTRADICTIONS'
        ? 'VERIFY'
        : out.verdict === 'SANCTIONS_BLOCK'
          ? 'BLOCK'
          : out.verdict === 'CONSISTENT_ON_CHECKED_SIGNALS' ? 'CONSISTENT' : 'UNKNOWN';

  return {
    id: 'entity-domain',
    buttonId: 'preset-entity-domain',
    shortLabel: '#10 Entity Domain',
    label: 'Entity, Payee & Domain Audit',
    endpointPath: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.routePath,
    credits: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.normalized_domain ?? 'no domain'} · ${out.meta.live_checks_status}`,
    summary:
      'Cross-checks vendor legal name vs. third-party HK beneficiary, free Gmail B2B contact, DHS/OFAC snapshot, and optional live RDAP/DNS posture.',
    kpis: [
      {
        label: 'Consistency Gate',
        value: verdictShort,
        sub: `Risk: ${out.risk_level} · ${out.findings.length} findings`,
        tone: out.risk_level === 'LOW' ? 'green' : 'claret',
      },
      {
        label: 'DHS / OFAC',
        value: out.sanctions_check.status === 'CLEAR_IN_SNAPSHOT' ? 'NO MATCH' : out.sanctions_check.status,
        sub: `${out.sanctions_check.hit_count} snapshot hits`,
        tone: out.sanctions_check.status === 'CLEAR_IN_SNAPSHOT' ? 'green' : 'claret',
      },
      {
        label: 'High Flags',
        value: `${highFindings} high`,
        sub: `${medFindings} medium/info contradictions`,
        tone: highFindings > 0 ? 'claret' : 'default',
      },
      {
        label: 'Verify Queue',
        value: `${pendingChecks} items`,
        sub: `RDAP ${out.domain_evidence.rdap_status} · DNS ${out.domain_evidence.dns_status}`,
        tone: 'default',
      },
    ],
    rulerTitle: 'Counterparty Evidence & Contradiction Distribution (100% Scale)',
    rulerMeta: `Snapshot: ${out.meta.sanctions_snapshot_version}`,
    rulerAriaLabel: `Entity domain audit split: Verification queue ${p0}%, Medium flags ${p1}%, High contradictions ${p2}%, Sanctions clear ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Verify Queue ${pendingChecks} (${p0}%)` },
      { pct: p1, legend: `Medium/Info ${medFindings} (${p1}%)` },
      { pct: p2, legend: `High Flags ${highFindings} (${p2}%)` },
      { pct: p3, legend: `Sanctions Clear ${clearSignals} (${p3}%)` },
    ],
    calloutTitle: out.payment_review.action.replaceAll('_', ' ') + ' · ',
    calloutText: out.needs_verification[0] || 'Use normal dual control. This screen never authorizes payment.',
    calloutAlert: out.payment_review.action !== 'STANDARD_DUAL_CONTROL',
    stripTag: `[!] ${out.verdict}: `,
    stripText: out.findings.map((f) => f.code).join(' · ') || 'No contradictions triggered',
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

function buildOssHealthWorkbenchView(
  req: Record<string, unknown>,
  out: OssPackageHealthOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const s = out.summary;
  const [p0, p1, p2, p3] = computePct4(s.unverified, s.review_required, s.blocked, s.approved);

  const gateShort =
    out.overall_verdict === 'BLOCK_RECOMMENDED'
      ? 'BLOCK'
      : out.overall_verdict === 'REVIEW_REQUIRED'
        ? 'REVIEW'
        : out.overall_verdict;

  const flaggedPkg = out.packages.find((p) => p.verdict !== 'APPROVED') ?? out.packages[0];

  return {
    id: 'oss-health',
    buttonId: 'preset-oss-health',
    shortLabel: '#11 OSS Health',
    label: 'npm / PyPI OSV & License Gate',
    endpointPath: OSS_PACKAGE_HEALTH_SEO_METADATA.routePath,
    credits: OSS_PACKAGE_HEALTH_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${s.total_packages} packages · ${out.meta.rules_version}`,
    summary:
      'Two synthetic releases from an offline CI snapshot. Pin the MIT release and replace the deprecated AGPL release with a high-severity advisory.',
    kpis: [
      {
        label: 'Install Gate',
        value: gateShort,
        sub: `${s.approved}/${s.total_packages} approved · ${s.blocked} blocked`,
        tone: out.overall_verdict === 'APPROVED' ? 'green' : 'claret',
      },
      {
        label: 'Advisories',
        value: `${s.total_vulns_found} reported`,
        sub: `${out.packages.reduce((acc, p) => acc + p.security.critical_or_high_count, 0)} Critical/High`,
        tone: s.total_vulns_found > 0 ? 'claret' : 'green',
      },
      {
        label: 'License Gate',
        value: `${s.copyleft_violations} conflict`,
        sub: 'Commercial SaaS copyleft policy',
        tone: s.copyleft_violations > 0 ? 'claret' : 'green',
      },
      {
        label: 'Flagged Score',
        value:
          flaggedPkg?.security.openssf_score !== null && flaggedPkg?.security.openssf_score !== undefined
            ? `${flaggedPkg.security.openssf_score.toFixed(1)} / 10`
            : 'n/a',
        sub: `${flaggedPkg?.name ?? 'pkg'} (${flaggedPkg?.license.spdx_or_raw ?? 'unknown'})`,
        tone: (flaggedPkg?.security.openssf_score ?? 10) < 4.5 ? 'claret' : 'green',
      },
    ],
    rulerTitle: 'Dependency Batch Verdict Distribution (100% Scale)',
    rulerMeta: `Live Lookup: ${out.meta.live_lookup_enabled ? 'Enabled' : 'Offline CI Metadata'}`,
    rulerAriaLabel: `OSS package audit split: Unverified ${p0}%, Review required ${p1}%, Blocked ${p2}%, Approved ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `Unverified ${s.unverified} (${p0}%)` },
      { pct: p1, legend: `Review ${s.review_required} (${p1}%)` },
      { pct: p2, legend: `Blocked ${s.blocked} (${p2}%)` },
      { pct: p3, legend: `Approved ${s.approved} (${p3}%)` },
    ],
    calloutTitle: 'Next action · ',
    calloutText:
      out.action_checklist[0] ||
      'All audited npm/PyPI packages passed vulnerability, maintenance, and license checks.',
    calloutAlert: out.overall_verdict !== 'APPROVED',
    stripTag: `[!] ${flaggedPkg?.name ?? 'Package'} Flags: `,
    stripText: flaggedPkg?.flags.join(' · ') || 'No risk flags triggered',
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

function buildShopifyDiffWorkbenchView(
  req: Record<string, unknown>,
  out: ShopifyCatalogDiffOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const s = out.summary;
  const skuDelta = s.new_products_count + s.removed_products_count;
  const priceMoves = s.price_cuts_count + s.price_increases_count;
  const promoMoves = s.discount_changes_count;
  const stockMoves = s.stockouts_count + s.restocks_count;
  const [p0, p1, p2, p3] = computePct4(skuDelta, priceMoves, promoMoves, stockMoves);

  const firstCut = out.price_changes.find((p) => p.direction === 'CUT' && p.available);
  const cutPct = firstCut?.delta_pct == null ? 'no starting price' : firstCut.delta_pct.toFixed(1) + '%';

  return {
    id: 'shopify-diff',
    buttonId: 'preset-shopify-diff',
    shortLabel: '#12 Shopify Diff',
    label: 'Stateless Shopify Catalog Diff',
    endpointPath: SHOPIFY_CATALOG_DIFF_SEO_METADATA.routePath,
    credits: SHOPIFY_CATALOG_DIFF_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.mode} · ${s.current_product_count} products`,
    summary:
      'Compare two US snapshots. Track the Merino Runner price cut, US 10 stockout and Canvas restock without mixing new products into the price index.',
    kpis: [
      {
        label: 'Product changes',
        value: `+${s.new_products_count} / -${s.removed_products_count}`,
        sub: `${s.baseline_product_count} → ${s.current_product_count} active products`,
        tone: s.new_products_count > 0 ? 'green' : 'default',
      },
      {
        label: 'Price Shifts',
        value: `${s.price_cuts_count} cut / ${s.price_increases_count} up`,
        sub: firstCut ? `${firstCut.handle} · ${cutPct}` : 'No confirmed in-stock cut',
        tone: s.price_cuts_count > 0 ? 'claret' : 'default',
      },
      {
        label: 'Promo Events',
        value: `${s.discount_changes_count} shift`,
        sub: out.discount_changes[0]?.event ?? 'No compare-at shift',
        tone: s.discount_changes_count > 0 ? 'claret' : 'default',
      },
      {
        label: 'Stock Events',
        value: `${s.stockouts_count} out / ${s.restocks_count} in`,
        sub: s.current_in_stock_variant_ratio_pct === null ? 'Availability unknown' : `${s.current_in_stock_variant_ratio_pct}% in stock where known`,
        tone: s.stockouts_count > 0 ? 'claret' : 'green',
      },
    ],
    rulerTitle: 'Detected Storefront Diff Event Mix (100% Scale)',
    rulerMeta: `Same basket · ${out.coverage.matched_variants} variants · ${s.matched_basket_change_pct === null ? 'n/a' : s.matched_basket_change_pct + '%'}` +
      (s.in_stock_basket?.change_pct != null ? ` · In stock both times ${s.in_stock_basket.change_pct}%` : ''),
    rulerAriaLabel: `Shopify diff event split: SKU launches ${p0}%, Price changes ${p1}%, Promo shifts ${p2}%, Stockout and restock events ${p3}%`,
    rulerSegments: [
      { pct: p0, legend: `SKU Delta ${skuDelta} (${p0}%)` },
      { pct: p1, legend: `Price Moves ${priceMoves} (${p1}%)` },
      { pct: p2, legend: `Promo Shifts ${promoMoves} (${p2}%)` },
      { pct: p3, legend: `Stock Events ${stockMoves} (${p3}%)` },
    ],
    calloutTitle: 'Repricing check · ',
    calloutText: firstCut
      ? `${firstCut.product_title} (${firstCut.variant_key}) is in stock at $${firstCut.new_price.toFixed(2)}, down from $${firstCut.old_price.toFixed(2)} (${cutPct}). Verify the offer before matching.`
      : out.next_action,
    calloutAlert: s.price_cuts_count > 0 || s.stockouts_count > 0,
    stripTag: '[!] Diff Highlights: ',
    stripText: [
      ...out.new_products.map((p) => `NEW:${p.handle}`),
      ...out.discount_changes.map((d) => `${d.event}:${d.handle}(-${d.new_discount_pct}%)`),
      ...out.availability_changes.map((a) => `${a.event}:${a.handle}`),
    ].join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

// Use one unit per chart. Round cumulative boundaries so a zero count stays at zero.
type RulerEntry = [label: string, amount: number];

function sampleRuler(
  rulerTitle: string,
  rulerMeta: string,
  entries: [RulerEntry, RulerEntry, RulerEntry, RulerEntry],
  format = (amount: number) => String(amount),
): Pick<WorkbenchPresetView, 'rulerTitle' | 'rulerMeta' | 'rulerSegments' | 'rulerAriaLabel'> {
  const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
  let cumulative = 0;
  let start = 0;
  function segment([label, amount]: RulerEntry): WorkbenchRulerSegment {
    cumulative += amount;
    const end = total ? Math.round((cumulative / total) * 1000) : 0;
    const pct = (end - start) / 10;
    start = end;
    return { pct, legend: `${label} ${format(amount)} (${pct}%)` };
  }
  const rulerSegments: WorkbenchPresetView['rulerSegments'] = [
    segment(entries[0]), segment(entries[1]), segment(entries[2]), segment(entries[3]),
  ];
  return {
    rulerTitle, rulerMeta, rulerSegments,
    rulerAriaLabel: [rulerTitle, ...rulerSegments.map(segment => segment.legend)].join(', '),
  };
}

function sampleMoney(value: number | null | undefined, currency = 'USD', digits = 2): string {
  if (value == null) return 'Unknown';
  return value.toLocaleString('en-US', { style: 'currency', currency, minimumFractionDigits: digits });
}

function buildSaasPricingWorkbenchView(
  req: Record<string, unknown>,
  out: SaasPricingDiffOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const { summary: s, decision: d } = out;
  const negotiating = d.action === 'NEGOTIATE' && d.required_discount_pct !== undefined;
  const delta = d.annual_delta_usd;
  const usd = (value: number | null) => sampleMoney(value, 'USD', 0);
  const plan = out.plan_diffs.find(row => row.plan_name === d.plan_name);

  return {
    id: 'saas-pricing',
    buttonId: 'preset-saas-pricing',
    shortLabel: '#13 SaaS Diff',
    label: 'SaaS Pricing & Tier Change Diff',
    endpointPath: SAAS_PRICING_DIFF_SEO_METADATA.routePath,
    credits: SAAS_PRICING_DIFF_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.vendor_name ?? 'Vendor'} · ${s.benchmark_seats} seats`,
    summary: 'The Starter plan switched from a workspace price to a per-seat price. Compare the same team on both plans before renewing.',
    kpis: [
      {
        label: 'Annual change',
        value: `${delta !== null && delta > 0 ? '+' : ''}${usd(delta)}`,
        sub: `${usd(d.old_annual_usd)} → ${usd(d.new_annual_usd)}`,
        tone: (delta ?? 0) > 0 ? 'claret' : 'default',
      },
      {
        label: 'Discount needed',
        value: d.required_discount_pct !== undefined ? `${d.required_discount_pct}%` : '—',
        sub: 'To keep the old budget',
        tone: negotiating ? 'claret' : 'default',
      },
      {
        label: 'New monthly bill',
        value: usd(s.benchmark_new_monthly_usd),
        sub: `Previously ${usd(s.benchmark_old_monthly_usd)}`,
        tone: 'default',
      },
      {
        label: 'Billed seats',
        value: String(d.billed_seats ?? '—'),
        sub: d.cost_scope === 'SUBSCRIPTION_ONLY' ? 'Subscription only' : 'Including usage',
        tone: 'default',
      },
    ],
    ...sampleRuler('Changes across all plans', `${s.baseline_plan_count} previous · ${s.current_plan_count} current`, [
      ['Price hikes', s.price_increases_count], ['Billing changes', s.billing_unit_shifts_count],
      ['Limit cuts', s.limit_cuts_count], ['Added or removed', s.added_plans_count + s.removed_plans_count],
    ]),
    calloutTitle: negotiating ? 'Negotiate · ' : 'Renewal · ',
    calloutText: negotiating
      ? `Ask for a ${d.required_discount_pct}% discount on ${d.plan_name} to keep the annual subscription at ${usd(d.old_annual_usd)}. The new price adds ${usd(delta)} a year.`
      : out.next_action,
    calloutAlert: negotiating,
    stripTag: 'Price basis · ',
    stripText: plan ? `${usd(plan.monthly_price_old_usd ?? null)} per workspace → ${usd(plan.monthly_price_new_usd ?? null)} per seat. ${d.break_even_seats} seat fits the previous budget.` : out.next_action,
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

function buildJobBoardWorkbenchView(
  req: Record<string, unknown>,
  out: JobBoardVerifyOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const { remote_boundaries: rb, decision: d, matched_official_job: job } = out;
  const outside = d.action === 'SKIP_LOCATION';
  const allowed = rb.allowed_us_states.length ? rb.allowed_us_states : rb.allowed_countries;
  const excluded = [...rb.excluded_countries, ...rb.excluded_us_states];

  return {
    id: 'job-board',
    buttonId: 'preset-job-board',
    shortLabel: '#14 Job Verify',
    label: 'Job Board Official ATS Verification',
    endpointPath: JOB_BOARD_VERIFY_SEO_METADATA.routePath,
    credits: JOB_BOARD_VERIFY_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.official_jobs_scanned} jobs · ${d.as_of_date}`,
    summary: 'A job board lists a worldwide remote role. Check the employer’s posting for the same job ID and a proposed work location in Colorado.',
    kpis: [
      {
        label: 'Work location',
        value: outside ? 'Outside area' : d.location_fit.replaceAll('_', ' '),
        sub: `Requested · ${req.applicant_us_state ?? req.applicant_country ?? 'Unspecified'}`,
        tone: outside ? 'claret' : 'default',
      },
      {
        label: 'Official posting',
        value: out.listing_status === 'ACTIVE_CONFIRMED' ? 'Active' : 'Check status',
        sub: job?.job_id ?? 'No matching ID',
        tone: job ? 'green' : 'default',
      },
      {
        label: 'Listed locations',
        value: allowed.join(' · ') || 'Unspecified',
        sub: excluded.length ? `Excludes ${excluded.join(', ')}` : 'No exclusions listed',
        tone: 'default',
      },
      {
        label: 'Deadline',
        value: d.valid_through ?? 'Not listed',
        sub: rb.work_authorization_required ? 'Work authorization required' : 'Check work eligibility',
        tone: 'default',
      },
    ],
    ...sampleRuler('Places named in the posting', `Time zones · ${rb.timezone_constraints.join(' / ') || 'Unspecified'}`, [
      ['Countries allowed', rb.allowed_countries.length], ['States allowed', rb.allowed_us_states.length],
      ['Countries excluded', rb.excluded_countries.length], ['States excluded', rb.excluded_us_states.length],
    ]),
    calloutTitle: outside ? 'Skip for this location · ' : 'Application · ',
    calloutText: outside
      ? `The employer lists ${allowed.join(', ')} and excludes ${excluded.join(', ')}. Confirm any exception before applying.`
      : out.next_action,
    calloutAlert: d.action !== 'USE_OFFICIAL_LINK',
    stripTag: 'Official listing · ',
    stripText: job ? [job.title, job.location].filter(Boolean).join(' · ') : 'Check the employer’s board',
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

function buildCitationCheckWorkbenchView(
  req: Record<string, unknown>,
  out: CitationFreshnessOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const { summary: s, decision: d } = out;
  const repairs = d.priority_order.map(index => out.results[index]!);
  const first = repairs[0];

  return {
    id: 'citation-check',
    buttonId: 'preset-citation-check',
    shortLabel: '#17 Citations',
    label: 'Web Citation Link-Rot & Fact Drift Audit',
    endpointPath: CITATION_FRESHNESS_SEO_METADATA.routePath,
    credits: CITATION_FRESHNESS_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${s.total_citations} citations · ${out.meta.live_fetches_executed} live requests`,
    summary: 'Check a rule, an outdated subscription price and an archived specification. Use the repair order to update the document.',
    kpis: [
      {
        label: 'First repair',
        value: first ? `Source ${d.priority_order[0]! + 1}` : 'None',
        sub: first?.id ?? 'No flags',
        tone: first ? 'claret' : 'green',
      },
      { label: 'Fresh', value: String(s.verified_fresh), sub: 'Quote and figures match', tone: 'green' },
      { label: 'Changed', value: String(s.drift_detected), sub: 'Recheck the claim', tone: s.drift_detected ? 'claret' : 'default' },
      { label: 'Broken', value: String(s.link_broken), sub: 'Replace the link', tone: s.link_broken ? 'claret' : 'default' },
    ],
    ...sampleRuler('Citation checks', `${repairs.length} need attention`, [
      ['Fresh', s.verified_fresh], ['Changed', s.drift_detected], ['Broken', s.link_broken],
      ['Blocked or unknown', s.access_blocked + s.unverified],
    ]),
    calloutTitle: 'Repair order · ',
    calloutText: repairs.map((r, i) => `${i + 1}. ${r.action.replaceAll('_', ' ').toLowerCase()} · ${r.id}${r.http_status ? ` (HTTP ${r.http_status})` : ''}`).join(' → ') || out.next_action,
    calloutAlert: repairs.length > 0,
    stripTag: 'Sources · ',
    stripText: out.results.map((r, i) => `${i + 1}. ${r.id} · ${r.status.replaceAll('_', ' ').toLowerCase()}`).join(' · '),
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

function buildLocalHoursWorkbenchView(
  req: Record<string, unknown>,
  out: LocalHoursHolidayOutput,
  responseBytes: number,
  priceUsd: number,
): WorkbenchPresetView {
  const { summary: s, decision: d, target_date_check: day } = out;
  const aligned = s.days_compared - s.conflict_days_count;
  const shifted = out.conflicts.filter(c => c.conflict_type === 'TIME_WINDOW_MISMATCH').length;
  const closed = out.conflicts.filter(c => c.conflict_type === 'CLOSED_VS_OPEN').length;
  const call = d.action === 'CALL_FIRST';

  return {
    id: 'local-hours',
    buttonId: 'preset-local-hours',
    shortLabel: '#18 Store Hours',
    label: 'Local Store Hours & Holiday Conflict Check',
    endpointPath: LOCAL_HOURS_HOLIDAY_SEO_METADATA.routePath,
    credits: LOCAL_HOURS_HOLIDAY_SEO_METADATA.creditsPerCall,
    priceUsd,
    metaRight: `${out.meta.target_date} · ${d.time_zone}`,
    summary: `A ${req.visit_minutes}-minute visit starts at ${d.local_time} local time. Compare the usual Friday hours with holiday notices before travelling.`,
    kpis: [
      {
        label: 'Visit advice',
        value: call ? 'Call first' : d.action.replaceAll('_', ' '),
        sub: day.holiday_name ?? 'Check local schedule',
        tone: d.action === 'PLAN_VISIT' ? 'green' : 'claret',
      },
      {
        label: 'Arrival',
        value: d.local_time ?? 'Unknown',
        sub: `Need ${req.visit_minutes} continuous min`,
        tone: 'default',
      },
      { label: 'Usual hours', value: day.official_window ?? 'Unknown', sub: 'Official schedule', tone: 'default' },
      { label: 'Map hours', value: day.map_window ?? 'Unknown', sub: 'Directory listing', tone: day.target_day_conflict ? 'claret' : 'default' },
    ],
    ...sampleRuler('Weekly schedule comparison', `${s.conflict_days_count} of ${s.days_compared} days disagree`, [
      ['Same hours', aligned], ['Different times', shifted], ['Open vs closed', closed],
      ['Missing hours', s.conflict_days_count - shifted - closed],
    ]),
    calloutTitle: call ? 'Call first · ' : 'Visit · ',
    calloutText: call
      ? `Ask the store to confirm a ${req.visit_minutes}-minute visit starting at ${d.local_time} on ${day.holiday_name ?? out.meta.target_date}. The weekly schedule alone cannot confirm it.`
      : out.open_status_note,
    calloutAlert: d.action !== 'PLAN_VISIT',
    stripTag: 'Hours differ · ',
    stripText: out.conflicts.map(c => `${c.day.toUpperCase()} ${c.official ?? 'unknown'} vs ${c.map ?? 'unknown'}`).join(' · ') || 'No differences found',
    requestPayload: req,
    responsePayload: out,
    responseBytes,
    responseBudgetLabel: `${responseBytes} B sample JSON`,
  };
}

export function findWorkbenchPresetForToolSlug(
  showcase: PortalShowcaseData,
  slug: string,
): WorkbenchPresetView | undefined {
  const route = `/v1/${slug.trim().toLowerCase()}`;
  return showcase.workbenchPresets.find((p) => p.endpointPath === route);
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
    beneficiary_name: 'Example Collection Agent Ltd.',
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

  const entityDomainReq: Record<string, unknown> = JSON.parse(
    JSON.stringify({
      ...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample,
      include_live_checks: false,
      include_website_probe: false,
    }),
  ) as Record<string, unknown>;
  const entityDomainRes = await runtime.entityDomainConsistencyService.check(
    EntityDomainConsistencyInputSchema.parse(entityDomainReq),
  );

  const ossHealthReq: Record<string, unknown> = JSON.parse(
    JSON.stringify({
      ...OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample,
      include_live_lookup: false,
    }),
  ) as Record<string, unknown>;
  const ossHealthRes = await runtime.ossPackageHealthAuditService.audit(
    OssPackageHealthInputSchema.parse(ossHealthReq),
  );

  const shopifyDiffReq: Record<string, unknown> = JSON.parse(
    JSON.stringify(SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample),
  ) as Record<string, unknown>;
  const shopifyDiffRes = await runtime.shopifyCatalogDiffService.diff(
    ShopifyCatalogDiffInputSchema.parse(shopifyDiffReq),
  );

  const saasPricingReq: Record<string, unknown> = JSON.parse(
    JSON.stringify(SAAS_PRICING_DIFF_SEO_METADATA.inputExample),
  ) as Record<string, unknown>;
  const saasPricingRes = await runtime.saasPricingDiffService.diff(
    SaasPricingDiffInputSchema.parse(saasPricingReq),
  );

  const jobBoardReq: Record<string, unknown> = JSON.parse(
    JSON.stringify({
      ...JOB_BOARD_VERIFY_SEO_METADATA.inputExample,
      include_live_lookup: false,
    }),
  ) as Record<string, unknown>;
  const jobBoardRes = await runtime.jobBoardVerifyService.verify(
    JobBoardVerifyInputSchema.parse(jobBoardReq),
  );

  const citationCheckReq: Record<string, unknown> = JSON.parse(
    JSON.stringify({
      ...CITATION_FRESHNESS_SEO_METADATA.inputExample,
      include_live_fetch: false,
    }),
  ) as Record<string, unknown>;
  const citationCheckRes = await runtime.citationFreshnessService.check(
    CitationFreshnessInputSchema.parse(citationCheckReq),
  );

  const localHoursReq: Record<string, unknown> = JSON.parse(
    JSON.stringify({
      ...LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample,
      use_live_holiday_api: false,
    }),
  ) as Record<string, unknown>;
  const localHoursRes = await runtime.localHoursHolidayService.check(
    LocalHoursHolidayInputSchema.parse(localHoursReq),
  );

  const workbenchPresets: WorkbenchPresetView[] = [
    ...presets.map((p) => buildLandedCostWorkbenchView(p, runtime.config.endpointPriceUsd)),
    buildComplianceWorkbenchView(compReq, compRes.output, compRes.responseBytes, COMPLIANCE_GUARD_SEO_METADATA.priceUsd),
    buildSupplierWorkbenchView(supReq, supRes.output, supRes.responseBytes, runtime.config.supplierAudit.priceUsd),
    buildCertVerifyWorkbenchView(certReq, certRes.output, certRes.responseBytes, runtime.config.certVerify.priceUsd),
    buildEntityDomainWorkbenchView(
      entityDomainReq,
      entityDomainRes.output,
      entityDomainRes.responseBytes,
      ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.priceUsd,
    ),
    buildOssHealthWorkbenchView(
      ossHealthReq,
      ossHealthRes.output,
      ossHealthRes.responseBytes,
      OSS_PACKAGE_HEALTH_SEO_METADATA.priceUsd,
    ),
    buildShopifyDiffWorkbenchView(
      shopifyDiffReq,
      shopifyDiffRes.output,
      shopifyDiffRes.responseBytes,
      SHOPIFY_CATALOG_DIFF_SEO_METADATA.priceUsd,
    ),
    buildSaasPricingWorkbenchView(
      saasPricingReq,
      saasPricingRes.output,
      saasPricingRes.responseBytes,
      SAAS_PRICING_DIFF_SEO_METADATA.priceUsd,
    ),
    buildJobBoardWorkbenchView(
      jobBoardReq,
      jobBoardRes.output,
      jobBoardRes.responseBytes,
      JOB_BOARD_VERIFY_SEO_METADATA.priceUsd,
    ),
    buildCitationCheckWorkbenchView(
      citationCheckReq,
      citationCheckRes.output,
      citationCheckRes.responseBytes,
      CITATION_FRESHNESS_SEO_METADATA.priceUsd,
    ),
    buildLocalHoursWorkbenchView(
      localHoursReq,
      localHoursRes.output,
      localHoursRes.responseBytes,
      LOCAL_HOURS_HOLIDAY_SEO_METADATA.priceUsd,
    ),
  ];

  return {
    presets,
    matrix: {
      compliance: { request: compReq, output: compRes.output, responseBytes: compRes.responseBytes },
      supplier: { request: supReq, output: supRes.output, responseBytes: supRes.responseBytes },
      certVerify: { request: certReq, output: certRes.output, responseBytes: certRes.responseBytes },
      entityDomain: {
        request: entityDomainReq,
        output: entityDomainRes.output,
        responseBytes: entityDomainRes.responseBytes,
      },
      ossHealth: { request: ossHealthReq, output: ossHealthRes.output, responseBytes: ossHealthRes.responseBytes },
      shopifyDiff: {
        request: shopifyDiffReq,
        output: shopifyDiffRes.output,
        responseBytes: shopifyDiffRes.responseBytes,
      },
      saasPricing: {
        request: saasPricingReq,
        output: saasPricingRes.output,
        responseBytes: saasPricingRes.responseBytes,
      },
      jobBoard: { request: jobBoardReq, output: jobBoardRes.output, responseBytes: jobBoardRes.responseBytes },
      citationCheck: {
        request: citationCheckReq,
        output: citationCheckRes.output,
        responseBytes: citationCheckRes.responseBytes,
      },
      localHours: { request: localHoursReq, output: localHoursRes.output, responseBytes: localHoursRes.responseBytes },
    },
    workbenchPresets,
  };
}
