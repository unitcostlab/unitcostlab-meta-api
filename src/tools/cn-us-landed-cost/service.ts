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
import type {
  ClassificationAlternative,
  CnUsLandedCostInput,
  CnUsLandedCostOutput,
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
  'Deterministic estimate based on published USITC HTSUS and CBP FY2027 fee schedules; excludes individual AD/CVD orders and does not constitute a binding CBP ruling.';

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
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

  constructor(deps: LandedCostServiceDeps) {
    this.deps = deps;
    this.classifier = deps.classifier ?? createOpenAiCompatClassifier(deps.config);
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
