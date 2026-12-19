import crypto from 'node:crypto';
import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import { RequestCostGuard } from '../../core/cost-guard.js';
import { evaluateCbpClearance, type CbpFeesRules } from './cbp-engine.js';
import {
  createOpenAiCompatClassifier,
  type ClassificationPick,
  type LlmClassifierFn,
} from './classifier.js';
import {
  evaluateCompliance,
  type CpscRecallFetcher,
  type CpscRecallSummary,
  type PgaTriggerRules,
} from './compliance-engine.js';
import { evaluateDutyStack, type Chapter99Rules } from './duty-engine.js';
import type { HtsRecord, HtsStore } from './hts-store.js';
import { evaluateLogistics } from './logistics-engine.js';
import {
  compileTradeRemedyRules,
  evaluateTradeRemedyRadar,
  type CompiledTradeRemedyRules,
  type TradeRemedyRules,
} from './trade-remedy-engine.js';
import type { SanctionsStore } from '../china-supplier-audit/sanctions-store.js';
import type {
  ClassificationAlternative,
  ClassificationDisambiguation,
  CnUsLandedCostInput,
  CnUsLandedCostOutput,
  ShippingMode,
  TransitTariffRisk,
  TransitWindowAlert,
} from './schema.js';

export class DomainNotFoundError extends Error {
  readonly code: string;
  readonly httpStatus: number;

  constructor(code: string, message: string, httpStatus = 400) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface LandedCostServiceDeps {
  config: AppConfig;
  htsStore: HtsStore;
  chapter99Rules: Chapter99Rules;
  cbpRules: CbpFeesRules;
  pgaRules: PgaTriggerRules;
  tradeRemedyRules?: TradeRemedyRules;
  sanctionsStore?: SanctionsStore;
  classificationCache: BoundedTtlCache<ClassificationPick>;
  recallCache: BoundedTtlCache<CpscRecallSummary>;
  classifier?: LlmClassifierFn;
  recallFetcher?: CpscRecallFetcher;
}

export interface LandedCostExecutionResult {
  output: CnUsLandedCostOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'Deterministic estimate from USITC HTSUS, CBP FY2027 fees & ITA AD/CVD/UFLPA snapshot; confirm binding scope & ruling with CBP/ITA.';

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

const DEFAULT_TRANSIT_DAYS: Record<ShippingMode, number> = {
  express_air: 5,
  air_freight: 9,
  ocean_lcl: 28,
  ocean_fcl: 22,
};

function addDaysIso(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + days * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDaysIso(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / (24 * 60 * 60 * 1000));
}

function evaluateDisambiguation(params: {
  primaryHts: string;
  primaryDescription: string;
  primaryDutyPct: number;
  confidence: number;
  alternatives: ClassificationAlternative[];
  customsValueFobUsd: number;
}): ClassificationDisambiguation {
  const { primaryHts, primaryDescription, primaryDutyPct, confidence, alternatives, customsValueFobUsd } = params;
  let maxDelta = 0;
  let mostDivergent: ClassificationAlternative | null = null;

  for (const alt of alternatives) {
    const delta = round2(Math.abs(alt.effective_total_duty_pct - primaryDutyPct));
    if (delta > maxDelta) {
      maxDelta = delta;
      mostDivergent = alt;
    }
  }

  const needed = confidence < 0.85 || maxDelta >= 5.0;
  if (!needed) {
    return {
      needed: false,
      max_duty_delta_pct: maxDelta,
      question: null,
      impact_summary: null,
    };
  }

  const targetAlt = mostDivergent ?? alternatives[0] ?? null;
  const primarySnippet = primaryDescription.slice(0, 56).trim();
  const question = targetAlt
    ? `Confirm primary material/use: does this SKU match HTS ${primaryHts} (${primarySnippet}) [${primaryDutyPct}% duty] or HTS ${targetAlt.hts_code} (${targetAlt.description_short.slice(0, 56).trim()}) [${targetAlt.effective_total_duty_pct}% duty]?`
    : 'Specify primary exterior material, core function, and intended user age to lock the exact 10-digit USITC HTS statistical suffix.';

  const dollarSwing = round2((customsValueFobUsd * maxDelta) / 100);
  const impactSummary =
    maxDelta > 0
      ? `Misclassification changes total duty by up to ${maxDelta}% ($${dollarSwing.toFixed(2)} on this shipment).`
      : `Classification confidence is ${round2(confidence)} (<0.85); verify 10-digit suffix before formal CBP entry.`;

  return {
    needed: true,
    max_duty_delta_pct: maxDelta,
    question,
    impact_summary: impactSummary,
  };
}

function evaluateTransitTariffRisk(params: {
  etdDate?: string;
  entryDate?: string;
  shippingMode: ShippingMode;
  effectiveTotalDutyPct: number;
  section301ForcedLaborPct: number;
  section301ListPct: number;
  hasCpscAgency: boolean;
  forcedLaborEffectiveFrom: string;
}): TransitTariffRisk | undefined {
  if (!params.etdDate && !params.entryDate) return undefined;

  const estimatedTransitDays = params.entryDate ? null : DEFAULT_TRANSIT_DAYS[params.shippingMode];
  const entryDateUsed = params.entryDate ?? addDaysIso(params.etdDate!, estimatedTransitDays!);
  const startDate = params.etdDate ?? entryDateUsed;
  const alerts: TransitWindowAlert[] = [];

  const crossesOrNear = (milestoneDate: string, nearDays = 14): boolean => {
    const crosses = startDate <= milestoneDate && entryDateUsed >= milestoneDate;
    const nearEntry = Math.abs(diffDaysIso(entryDateUsed, milestoneDate)) <= nearDays;
    return crosses || nearEntry;
  };

  let minPct = params.effectiveTotalDutyPct;
  let maxPct = params.effectiveTotalDutyPct;

  // 1. July 24, 2026 Section 301 Forced Labor (+12.5% 9903.05.31/43) transition window
  if (crossesOrNear(params.forcedLaborEffectiveFrom, 14)) {
    const flDelta = params.section301ForcedLaborPct > 0 ? params.section301ForcedLaborPct : 12.5;
    if (entryDateUsed < params.forcedLaborEffectiveFrom) {
      maxPct = round2(maxPct + flDelta);
    } else {
      minPct = round2(Math.max(0, minPct - flDelta));
    }
    alerts.push({
      event_date: params.forcedLaborEffectiveFrom,
      code: 'SEC301_FORCED_LABOR_WINDOW',
      severity: 'HIGH',
      summary: `Shipment crosses or lands within 14d of ${params.forcedLaborEffectiveFrom} Section 301 Forced Labor (+12.5%) boundary; under 19 CFR 141.68 CBP entry date locks duty rate.`,
    });
  }

  // 2. July 8, 2026 Mandatory CPSC eFiling window
  if (params.hasCpscAgency && (crossesOrNear('2026-07-08', 21) || entryDateUsed >= '2026-07-08')) {
    const isRightAtCutover = crossesOrNear('2026-07-08', 21);
    if (isRightAtCutover) {
      alerts.push({
        event_date: '2026-07-08',
        code: 'CPSC_EFILING_MANDATORY_CUTOVER',
        severity: 'HIGH',
        summary:
          'Mandatory CPSC eFiling Product Registry & CBP PGA Message Set took effect 2026-07-08; entries without filed CPC/GCC risk CBP hold.',
      });
    }
  }

  // 3. October 1, 2026 CBP FY2027 MPF fee adjustment boundary
  if (crossesOrNear('2026-10-01', 14)) {
    alerts.push({
      event_date: '2026-10-01',
      code: 'CBP_FY2027_MPF_BOUNDARY',
      severity: 'LOW',
      summary: 'CBP FY2027 MPF min/max schedule ($34.58-$670.86) takes effect on 2026-10-01 entry dates.',
    });
  }

  // 4. Year-end 2026-12-31 / 2027-01-01 HTSUS revision & Section 301 exclusion renewal cliff
  if (crossesOrNear('2026-12-31', 21) || crossesOrNear('2027-01-01', 21)) {
    const potentialSwing = params.section301ListPct === 0 ? 7.5 : 0;
    if (potentialSwing > 0) {
      maxPct = round2(maxPct + potentialSwing);
    }
    alerts.push({
      event_date: '2027-01-01',
      code: 'YEAR_END_HTSUS_AND_EXCLUSION_CLIFF',
      severity: 'MEDIUM',
      summary:
        'Entry near 2026-12-31/2027-01-01 crosses annual USITC HTSUS statistical updates and USTR Section 301 exclusion review windows; transit delays can alter applicable duty.',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      event_date: entryDateUsed,
      code: 'CBP_ENTRY_DATE_RATE_LOCK',
      severity: 'LOW',
      summary: `No scheduled tariff cutover falls within +/-14d of ${entryDateUsed}; note US duty locks on CBP entry/release date under 19 CFR 141.68, not factory ETD.`,
    });
  }

  return {
    evaluated: true,
    etd_date: params.etdDate ?? null,
    entry_date_used: entryDateUsed,
    estimated_transit_days: estimatedTransitDays,
    window_alerts: alerts,
    duty_exposure_range_pct: {
      min_pct: minPct,
      max_pct: maxPct,
    },
  };
}

function buildClassificationCacheKey(params: {
  description: string;
  materialFlags: string[];
  targetAudience: string;
  releaseName: string;
}): string {
  // Intentionally EXCLUDES unit_fob_usd, quantity, carton_cm, shipping_mode so cache hit rate stays ultra-high!
  const normDesc = params.description.trim().toLowerCase().replace(/\s+/g, ' ');
  const sortedMats = [...params.materialFlags].sort().join(',');
  const payload = `${params.releaseName}|${normDesc}|${sortedMats}|${params.targetAudience}`;
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export class CnUsLandedCostService {
  private readonly deps: LandedCostServiceDeps;
  private readonly classifier: LlmClassifierFn;
  private readonly compiledTradeRemedy: CompiledTradeRemedyRules | null;

  constructor(deps: LandedCostServiceDeps) {
    this.deps = deps;
    this.classifier = deps.classifier ?? createOpenAiCompatClassifier(deps.config);
    this.compiledTradeRemedy = deps.tradeRemedyRules ? compileTradeRemedyRules(deps.tradeRemedyRules) : null;
  }

  async calculate(input: CnUsLandedCostInput): Promise<LandedCostExecutionResult> {
    const startMs = performance.now();
    const { config, htsStore, chapter99Rules, cbpRules, pgaRules, classificationCache, recallCache } = this.deps;
    const costGuard = new RequestCostGuard(config.maxRequestUpstreamCostUsd, config.endpointPriceUsd);

    const origin = input.origin_country as 'CN' | 'HK';
    let primaryRecord: HtsRecord;
    let confidence = 1.0;
    let executionMode: CnUsLandedCostOutput['meta']['execution_mode'] = 'deterministic_hts';
    let cacheHit = true;
    let alternativeRecords: HtsRecord[] = [];

    if (input.hts_code) {
      // Mode A: 100% deterministic local USITC SQLite lookup ($0)
      const found = htsStore.findByCode(input.hts_code);
      if (!found) {
        throw new DomainNotFoundError(
          'HTS_NOT_FOUND',
          `HTS code "${input.hts_code}" was not found in ${htsStore.meta.releaseName}. Verify the 6/8/10-digit code or supply product_description.`,
          400,
        );
      }
      primaryRecord = found.record;
      confidence = found.exact ? 1.0 : 0.92;
      executionMode = 'deterministic_hts';
      cacheHit = true;
    } else {
      // Mode B: L1 Semantic Classification Cache (7d TTL) -> FTS5 Top 12 -> Low-cost LLM
      const desc = input.product_description!;
      const cacheKey = buildClassificationCacheKey({
        description: desc,
        materialFlags: input.material_flags,
        targetAudience: input.target_audience,
        releaseName: htsStore.meta.releaseName,
      });

      let pick = classificationCache.get(cacheKey);
      if (pick) {
        cacheHit = true;
        executionMode = pick.mode;
      } else {
        cacheHit = false;
        const candidates = htsStore.searchCandidates(desc, 12);
        if (candidates.length === 0) {
          throw new DomainNotFoundError(
            'CLASSIFICATION_NO_MATCH',
            'No matching USITC HTSUS candidates found for product_description. Provide more specific material/product nouns or pass hts_code.',
            400,
          );
        }

        pick = await this.classifier({
          description: desc,
          materialFlags: input.material_flags,
          targetAudience: input.target_audience,
          candidates,
          costGuard,
        });
        classificationCache.set(cacheKey, pick);
        executionMode = pick.mode;
      }

      const resolved = htsStore.findByCode(pick.primaryDigits);
      if (!resolved) {
        throw new DomainNotFoundError('HTS_NOT_FOUND', `Classified HTS ${pick.primaryDigits} not found in index.`, 503);
      }
      primaryRecord = resolved.record;
      confidence = pick.confidence;
      alternativeRecords = pick.alternativeDigits
        .map((d) => htsStore.findByCode(d)?.record)
        .filter((r): r is HtsRecord => Boolean(r));
    }

    // Core deterministic computations
    const dutyStack = evaluateDutyStack({
      record: primaryRecord,
      originCountry: origin,
      materialFlags: input.material_flags,
      rules: chapter99Rules,
    });

    const compliance = await evaluateCompliance({
      record: primaryRecord,
      targetAudience: input.target_audience,
      materialFlags: input.material_flags,
      includeCpscRecalls: input.include_cpsc_recalls,
      rules: pgaRules,
      recallCache,
      recallTimeoutMs: config.cpscRecallsTimeoutMs,
      recallFetcher: this.deps.recallFetcher,
    });

    const customsValueFobUsd = round2(input.unit_fob_usd * input.quantity);

    const clearance = evaluateCbpClearance({
      customsValueFobUsd,
      shippingMode: input.shipping_mode,
      section301Applies: dutyStack.section_301_applies,
      pgaAgencies: compliance.pga_agencies,
      rules: cbpRules,
    });

    const logistics = evaluateLogistics({
      shippingMode: input.shipping_mode,
      quantity: input.quantity,
      freightUsd: input.freight_usd,
      unitWeightKg: input.unit_weight_kg,
      cartonCm: input.carton_cm,
      unitsPerCarton: input.units_per_carton,
      rules: cbpRules,
    });

    const totalDutyUsd = round2(customsValueFobUsd * (dutyStack.effective_total_duty_pct / 100));
    const customsFeesUsd = round2(clearance.mpf_usd + clearance.hmf_usd);
    const freightUsd = logistics.freight_usd ?? 0;
    const totalLandedUsd = round2(customsValueFobUsd + totalDutyUsd + customsFeesUsd + freightUsd);
    const landedPerUnitUsd = round2(totalLandedUsd / input.quantity);
    const multiplier = customsValueFobUsd > 0 ? round2(totalLandedUsd / customsValueFobUsd) : 1;
    const dutyAndFeePct =
      customsValueFobUsd > 0 ? round2(((totalDutyUsd + customsFeesUsd) / customsValueFobUsd) * 100) : 0;

    const alternatives: ClassificationAlternative[] = alternativeRecords.slice(0, 2).map((alt) => {
      const altDuty = evaluateDutyStack({
        record: alt,
        originCountry: origin,
        materialFlags: input.material_flags,
        rules: chapter99Rules,
      });
      return {
        hts_code: alt.htsno,
        description_short: alt.description.slice(0, 120),
        mfn_rate_pct: altDuty.mfn_rate_pct,
        effective_total_duty_pct: altDuty.effective_total_duty_pct,
      };
    });

    const disambiguation = evaluateDisambiguation({
      primaryHts: primaryRecord.htsno,
      primaryDescription: primaryRecord.description,
      primaryDutyPct: dutyStack.effective_total_duty_pct,
      confidence,
      alternatives,
      customsValueFobUsd,
    });

    const transitTariffRisk = evaluateTransitTariffRisk({
      etdDate: input.etd_date,
      entryDate: input.entry_date,
      shippingMode: input.shipping_mode,
      effectiveTotalDutyPct: dutyStack.effective_total_duty_pct,
      section301ForcedLaborPct: dutyStack.section_301_forced_labor_pct,
      section301ListPct: dutyStack.section_301_list_pct,
      hasCpscAgency: compliance.pga_agencies.includes('CPSC'),
      forcedLaborEffectiveFrom: chapter99Rules.section_301_forced_labor.effective_from,
    });

    const tradeRemedyRadar =
      input.include_trade_remedy_radar && this.compiledTradeRemedy
        ? evaluateTradeRemedyRadar({
            htsRecord: primaryRecord,
            productDescription: input.product_description,
            materialFlags: input.material_flags,
            transshipmentCountry: input.transshipment_country,
            supplierName: input.supplier_name,
            compiled: this.compiledTradeRemedy,
            sanctionsStore: this.deps.sanctionsStore,
          })
        : undefined;

    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: CnUsLandedCostOutput = {
      meta: {
        schema_version: '1.0',
        tariff_schedule_version: htsStore.meta.releaseName,
        effective_as_of: chapter99Rules.as_of_date,
        execution_mode: executionMode,
        cache_hit: cacheHit,
        latency_ms: latencyMs,
      },
      classification: {
        hts_code: primaryRecord.htsno,
        description_short: primaryRecord.description.slice(0, 140),
        confidence,
        alternatives,
        disambiguation,
      },
      duty_stack: {
        mfn_rate_pct: dutyStack.mfn_rate_pct,
        mfn_raw: dutyStack.mfn_raw,
        section_301_list_pct: dutyStack.section_301_list_pct,
        section_301_list_heading: dutyStack.section_301_list_heading,
        section_301_forced_labor_pct: dutyStack.section_301_forced_labor_pct,
        section_301_forced_labor_heading: dutyStack.section_301_forced_labor_heading,
        section_232_pct: dutyStack.section_232_pct,
        section_232_heading: dutyStack.section_232_heading,
        ieepa_status: dutyStack.ieepa_status,
        effective_total_duty_pct: dutyStack.effective_total_duty_pct,
        specific_duty_note: dutyStack.specific_duty_note,
      },
      customs_clearance: clearance,
      logistics,
      landed_cost_summary: {
        customs_value_fob_usd: customsValueFobUsd,
        total_duty_usd: totalDutyUsd,
        customs_fees_usd: customsFeesUsd,
        freight_usd: freightUsd,
        total_landed_cost_usd: totalLandedUsd,
        landed_cost_per_unit_usd: landedPerUnitUsd,
        landed_multiplier_vs_fob: multiplier,
        duty_and_fee_pct_of_fob: dutyAndFeePct,
      },
      compliance_red_flags: compliance,
      ...(transitTariffRisk ? { transit_tariff_risk: transitTariffRisk } : {}),
      ...(tradeRemedyRadar ? { trade_remedy_radar: tradeRemedyRadar } : {}),
      disclaimer: DISCLAIMER,
    };

    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    return {
      output,
      upstreamCostUsd: costGuard.totalSpentUsd,
      responseBytes,
    };
  }
}
