import crypto from 'node:crypto';
import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import { RequestCostGuard } from '../../core/cost-guard.js';
import type { CbpFeesRules } from './cbp-engine.js';
import {
  createOpenAiCompatClassifier,
  deterministicFtsPick,
  type ClassificationPick,
  type LlmClassifierFn,
} from './classifier.js';
import {
  evaluateCompliance,
  type CpscRecallFetcher,
  type CpscRecallSummary,
  type PgaTriggerRules,
} from './compliance-engine.js';
import { DutyBasisError, evaluateDutyStack, type Chapter99Rules, type DutyStackResult } from './duty-engine.js';
import type { HtsRecord, HtsStore } from './hts-store.js';
import { amountCents, AmountPrecisionError, usd } from './money.js';
import { evaluateQuote } from './quote-engine.js';
import { compactQuote } from './compact.js';
import { tariffWindow } from './tariff-window.js';
import { assessBooking } from './booking.js';
import { conflictingCap } from './broker-caps.js';
import { productHint } from './sourcing.js';
import { normalizeHtsDigits } from './schema.js';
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

// Short codes are usable only when every candidate has the same duty treatment.
export function resolveKnownCode(htsStore: HtsStore, code: string, dutyFor: (record: HtsRecord) => DutyStackResult) {
  const found = htsStore.findByCode(code);
  if (!found) {
    throw new DomainNotFoundError(
      'HTS_NOT_FOUND',
      `HTS code "${code}" was not found in ${htsStore.meta.releaseName}. Verify the 6/8/10-digit code or supply product_description.`,
      400,
    );
  }
  let primaryRecord = found.record;
  let confidence = 1;
  let alternativeRecords: HtsRecord[] = [];
  const digits = normalizeHtsDigits(code);
  if (digits.length < 10) {
    const leaves = htsStore.findDescendants(digits);
    const variants = new Set(leaves.map((line) => {
      try {
        const d = dutyFor(line);
        return [line.general, d.section_301_list_heading, d.section_301_forced_labor_heading, d.section_232_heading, d.warnings].join('|');
      } catch (err) {
        if (err instanceof DutyBasisError) return err.code + line.general;
        throw err;
      }
    }));
    if (leaves.length > 32 || variants.size > 1) {
      const options = leaves.slice(0, 3).map((l) => `${l.htsno} (${l.general.slice(0, 32)})`).join(', ');
      throw new DomainNotFoundError('HTS_AMBIGUOUS', `Supply the exact 10-digit HTS. This branch needs more detail. Examples: ${options}.`);
    }
    if (leaves.length) primaryRecord = leaves[0]!;
    if (leaves.length !== 1) {
      alternativeRecords = leaves.slice(1, 3);
    }
    confidence = leaves.length === 1 ? 0.92 : 0.7;
  }
  return { primaryRecord, confidence, alternativeRecords };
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

// An unchecked form control is a default for Chapter 49, not a claim that
// the merchandise is in that chapter. Never grant an exemption by default here.
export type LandedFormDefaults = { informational_material: false };

export interface LandedCostExecutionResult {
  output: CnUsLandedCostOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'USITC + CBP FY2027 estimate. Excludes AD/CVD. Verify classification and special duties with a broker.';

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
  exclusion?: DutyStackResult['section_301_exclusion'];
  reviewExclusion: boolean;
  lastExclusionEntry: string;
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
  if (params.section301ForcedLaborPct > 0 && crossesOrNear(params.forcedLaborEffectiveFrom, 14)) {
    // Base estimate always uses the displayed schedule. Only the additional
    // rate in that estimate is exposed, never another 12.5 points on top.
    minPct = round2(Math.max(0, minPct - params.section301ForcedLaborPct));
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
    // A calendar change alone is not evidence for a 7.5 point duty increase.
    alerts.push({
      event_date: '2027-01-01',
      code: 'YEAR_END_HTSUS_AND_EXCLUSION_CLIFF',
      severity: 'MEDIUM',
      summary:
        'Entry near 2026-12-31/2027-01-01 crosses annual USITC HTSUS statistical updates and USTR Section 301 exclusion review windows; transit delays can alter applicable duty.',
    });
  }

  if ((params.exclusion || params.reviewExclusion) && entryDateUsed >= addDaysIso(params.lastExclusionEntry, -14)) {
    const expires = addDaysIso(params.lastExclusionEntry, 1);
    if (params.exclusion) maxPct = Number((maxPct + params.exclusion.rate_pct).toFixed(4));
    alerts.push({
      event_date: expires, code: 'SEC301_EXCLUSION_EXPIRY', severity: 'HIGH',
      summary: `9903.88.69/70 scheduled to expire after ${params.lastExclusionEntry} ET. Recheck USTR before entry.`,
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

const SHORT_LABELS: Record<string, string> = {
  '9503000071': 'Toys, under 3 years',
  '9503000073': 'Toys, 3 to 12 years',
  '9503000090': 'Other toys or recreational models, outside child lines',
  '4911912040': 'Printed images, lithographs on paper up to 0.51 mm',
  '4911913000': 'Lithographs on paper over 0.51 mm',
  '4911914040': 'Other printed pictures, designs or photographs',
  '3926909989': 'Other articles of plastics',
  '3926400090': 'Other plastic statuettes or ornaments',
  '8507600090': 'Other lithium-ion accumulators',
  '9617001000': 'Vacuum vessels up to 1 L',
  '9617003000': 'Vacuum vessels over 1 L up to 2 L',
  '9617004000': 'Vacuum vessels over 2 L',
  '7323930080': 'Other stainless-steel household articles',
  '7326908688': 'Other articles of iron or steel',
  '6307909891': 'Other made-up textile articles',
  '8473305100': 'Other computer accessories, no CRT',
};

function shortDescription(record: HtsRecord): string {
  if (SHORT_LABELS[record.hts_digits]) return SHORT_LABELS[record.hts_digits]!;
  if (!/^other[:.]?$/i.test(record.description)) return record.description.slice(0, 92);
  const parts = record.full_description.split(' | ')[0]!.split(' > ');
  const meaningful = parts.filter((part) => !/^other[:.]?$/i.test(part));
  const detail = meaningful.at(-1) || record.description;
  return detail.slice(0, 92);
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
  private readonly pendingClassifications = new Map<string, Promise<ClassificationPick>>();
  private readonly compiledTradeRemedy: CompiledTradeRemedyRules | null;

  constructor(deps: LandedCostServiceDeps) {
    this.deps = deps;
    this.classifier = deps.classifier ?? createOpenAiCompatClassifier(deps.config);
    this.compiledTradeRemedy = deps.tradeRemedyRules ? compileTradeRemedyRules(deps.tradeRemedyRules) : null;
  }

  async calculate(input: CnUsLandedCostInput, defaults?: LandedFormDefaults): Promise<LandedCostExecutionResult> {
    const startMs = performance.now();
    const { config, htsStore, chapter99Rules, cbpRules, pgaRules, classificationCache, recallCache } = this.deps;
    // Only Mode B can incur variable provider spend. Keep its documented
    // $0.005 ceiling even when the installation permits a larger total.
    const costGuard = new RequestCostGuard(Math.min(config.maxRequestUpstreamCostUsd, 0.005), config.endpointPriceUsd);

    const origin = input.origin_country as 'CN' | 'HK';
    const covers = tariffWindow(htsStore.meta, chapter99Rules, cbpRules);
    if (!covers) {
      throw new DomainNotFoundError('TARIFF_VERSION_MISMATCH', 'Check HTS/Chapter 99 revision, source and CBP effective dates.', 503);
    }
    const warnings = new Set<string>();
    if (/seed/i.test(htsStore.meta.source)) warnings.add('SEED_SCHEDULE');
    const fobCents = amountCents(input.unit_fob_usd, input.quantity);
    const customsValueFobUsd = usd(fobCents);
    const dutyFor = (record: HtsRecord) => evaluateDutyStack({
      record, originCountry: origin, quantity: input.quantity, fobCents,
      netKg: input.net_weight_kg, metalWeightPct: input.metal_weight_pct, rules: chapter99Rules,
      informationalMaterial: input.informational_material ?? (record.chapter === '49' ? defaults?.informational_material : undefined),
    });
    let primaryRecord: HtsRecord;
    let confidence = 1.0;
    let executionMode: CnUsLandedCostOutput['meta']['execution_mode'] = 'deterministic_hts';
    let cacheHit = true;
    let alternativeRecords: HtsRecord[] = [];

    if (input.hts_code) {
      // Mode A: 100% deterministic local USITC SQLite lookup ($0)
      ({ primaryRecord, confidence, alternativeRecords } = resolveKnownCode(htsStore, input.hts_code, dutyFor));
      if (confidence < 0.85) warnings.add('CONFIRM_HTS_SUFFIX');
      executionMode = 'deterministic_hts';
      cacheHit = true;
    } else {
      // Mode B: L1 Semantic Classification Cache (7d TTL) -> FTS5 Top 12 -> Low-cost LLM
      warnings.add('CONFIRM_CLASSIFICATION');
      const desc = input.product_description!;
      // Quote attachments always stay on the local FTS path, including
      // when a paid classifier is configured for general description queries.
      const cacheKey = (input.carrier_book ? 'carrier:' : '') + buildClassificationCacheKey({
        description: desc,
        materialFlags: input.material_flags,
        targetAudience: input.target_audience,
        releaseName: htsStore.meta.releaseName,
      });

      const cached = classificationCache.get(cacheKey) ?? this.pendingClassifications.get(cacheKey);
      let pick: ClassificationPick;
      if (cached) {
        pick = await cached;
        cacheHit = true;
        executionMode = pick.mode;
      } else {
        cacheHit = false;
        const candidates = htsStore.searchCandidates(desc, 12, input.target_audience);
        if (candidates.length === 0) {
          const hint = productHint(desc, input.target_audience);
          throw new DomainNotFoundError(
            'CLASSIFICATION_NO_MATCH',
            hint && !hint.codes.length ? hint.question :
              'No matching USITC HTSUS candidates found for product_description. Provide more specific material/product nouns or pass hts_code.',
            400,
          );
        }

        if (this.pendingClassifications.size >= 128) {
          throw new DomainNotFoundError('CLASSIFIER_BUSY', 'Too many outstanding lookups. Retry or supply the HTS.', 503);
        }
        const task = input.carrier_book ? Promise.resolve(deterministicFtsPick(candidates)) : this.classifier({
          description: desc,
          materialFlags: input.material_flags,
          targetAudience: input.target_audience,
          candidates,
          costGuard,
        });
        this.pendingClassifications.set(cacheKey, task);
        try {
          pick = await task;
          classificationCache.set(cacheKey, pick);
        } finally {
          this.pendingClassifications.delete(cacheKey);
        }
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

    if (input.informational_material !== undefined && primaryRecord.chapter !== '49') {
      throw new DomainNotFoundError('INFORMATIONAL_SCOPE_REQUIRED', 'Use informational_material only for Chapter 49. Verify other media with a broker.');
    }
    let dutyStack: DutyStackResult;
    let quote: ReturnType<typeof evaluateQuote>;
    try {
      dutyStack = dutyFor(primaryRecord);
      quote = evaluateQuote(input, dutyStack, cbpRules, fobCents);
    } catch (err) {
      if (err instanceof DutyBasisError) throw new DomainNotFoundError(err.code, err.message);
      if (err instanceof AmountPrecisionError) throw new DomainNotFoundError('AMOUNT_PRECISION_EXCEEDED', err.message);
      throw err;
    }
    for (const code of [...dutyStack.warnings, ...quote.warnings]) warnings.add(code);
    for (const bid of input.carrier_book?.bids ?? []) {
      if (!bid.cap) continue;
      const row = conflictingCap(bid, cbpRules, covers(bid.entry) ? {
        chapter99: dutyStack.section_301_applies || !!dutyStack.section_232_heading,
        rate: dutyStack.adValoremPct, specific: dutyStack.specificCents,
      } : undefined);
      if (row) throw new DomainNotFoundError('BROKER_FEE_MISMATCH', 'broker_csv[' + row + '] conflicts with covered duties or fees');
      warnings.add('BROKER_CAP_SCENARIO');
    }
    if (input.target_audience === 'adult_collectible_14plus' && /^95030000[17][13]$/.test(primaryRecord.hts_digits)) {
      warnings.add('HTS_CHILD_AGE_CONFLICT');
    }

    const compliance = await evaluateCompliance({
      record: primaryRecord,
      productDescription: input.product_description,
      targetAudience: input.target_audience,
      materialFlags: input.material_flags,
      includeCpscRecalls: input.include_cpsc_recalls,
      rules: pgaRules,
      recallCache,
      recallTimeoutMs: config.cpscRecallsTimeoutMs,
      recallFetcher: this.deps.recallFetcher,
    });
    if (input.carrier_book && compliance.recall_status === 'unavailable') warnings.add('RECALL_CHECK_UNAVAILABLE');

    const alternatives: ClassificationAlternative[] = [];
    for (const alt of alternativeRecords.slice(0, 2)) {
      try {
        const altDuty = dutyFor(alt);
        alternatives.push({
          hts_code: alt.htsno,
          description_short: shortDescription(alt).slice(0, 64),
          mfn_rate_pct: altDuty.mfn_rate_pct,
          effective_total_duty_pct: altDuty.effective_total_duty_pct,
        });
      } catch (err) {
        if (!(err instanceof DutyBasisError || err instanceof AmountPrecisionError)) throw err;
        warnings.add('ALTERNATIVE_NEEDS_REVIEW');
      }
    }

    const disambiguation = evaluateDisambiguation({
      primaryHts: primaryRecord.htsno,
      primaryDescription: primaryRecord.description,
      primaryDutyPct: dutyStack.effective_total_duty_pct,
      confidence,
      alternatives,
      customsValueFobUsd,
    });
    if (!input.hts_code && executionMode === 'fts_deterministic_classified') {
      const hint = productHint(input.product_description!, input.target_audience);
      if (hint) disambiguation.question = hint.question;
    }

    const transitTariffRisk = evaluateTransitTariffRisk({
      etdDate: input.etd_date,
      entryDate: input.entry_date,
      shippingMode: input.shipping_mode,
      effectiveTotalDutyPct: dutyStack.effective_total_duty_pct,
      section301ForcedLaborPct: dutyStack.section_301_forced_labor_pct,
      exclusion: dutyStack.section_301_exclusion,
      reviewExclusion: warnings.has('VERIFY_301_EXCLUSION'),
      lastExclusionEntry: chapter99Rules.section_301_exclusions.last_entry,
      hasCpscAgency: compliance.pga_agencies.includes('CPSC'),
      forcedLaborEffectiveFrom: chapter99Rules.section_301_forced_labor.effective_from,
    });

    if (transitTariffRisk && !covers(transitTariffRisk.entry_date_used)) {
      warnings.add('SNAPSHOT_NOT_ENTRY_DATE');
    }
    if (transitTariffRisk?.window_alerts.some((a) => a.code === 'SEC301_EXCLUSION_EXPIRY')) warnings.add('CHECK_301_EXPIRY');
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

    if (tradeRemedyRadar && tradeRemedyRadar.risk_level !== 'LOW') warnings.add('VERIFY_TRADE_REMEDIES');
    const booking = assessBooking(input, quote, dutyStack, cbpRules, fobCents, covers, warnings,
      transitTariffRisk?.entry_date_used);
    // Keep the dated amounts for reconciliation. They cannot establish a
    // positive margin decision outside the covered dates or at private caps.
    if (input.carrier_book?.enter_by && input.entry_date && input.entry_date > input.carrier_book.enter_by && quote.pricing) {
      delete quote.pricing.meets_target;
    }
    if (warnings.has('SNAPSHOT_NOT_ENTRY_DATE') || warnings.has('301_CLAIM_EXPIRED') || warnings.has('BROKER_CAP_SCENARIO')) {
      if (quote.pricing) delete quote.pricing.meets_target;
      if (quote.comparison) delete quote.comparison.lowest_meets_target;
    }
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: CnUsLandedCostOutput = {
      meta: {
        schema_version: '1.0',
        tariff_schedule_version: htsStore.meta.releaseName,
        effective_as_of: chapter99Rules.as_of_date,
        execution_mode: executionMode,
        cache_hit: cacheHit,
        latency_ms: latencyMs,
        quote_status: quote.logistics.freight_usd === null ? 'partial' : warnings.size ? 'review' : 'estimate',
        warnings: [...warnings],
      },
      classification: {
        hts_code: primaryRecord.htsno,
        description_short: shortDescription(primaryRecord),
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
        ...(dutyStack.specific_duty_usd !== undefined ? { specific_duty_usd: dutyStack.specific_duty_usd } : {}),
        ...(dutyStack.exemption_heading ? { exemption_heading: dutyStack.exemption_heading } : {}),
        ...(dutyStack.section_301_exclusion ? { section_301_exclusion: dutyStack.section_301_exclusion } : {}),
      },
      customs_clearance: quote.clearance,
      logistics: quote.logistics,
      landed_cost_summary: quote.summary,
      ...(quote.pricing ? { pricing: quote.pricing } : {}),
      ...(quote.comparison ? { shipping_comparison: quote.comparison } : {}),
      ...(booking && { booking }),
      compliance_red_flags: compliance,
      ...(transitTariffRisk ? { transit_tariff_risk: transitTariffRisk } : {}),
      ...(tradeRemedyRadar ? { trade_remedy_radar: tradeRemedyRadar } : {}),
      disclaimer: DISCLAIMER,
    };

    let responseBytes: number;
    try {
      responseBytes = compactQuote(output);
    } catch (err) {
      if (err instanceof Error && err.message === 'QUOTE_RESPONSE_LIMIT') {
        throw new DomainNotFoundError('QUOTE_RESPONSE_LIMIT', 'Separate freight comparison and ancillary screening. No charge.', 413);
      }
      throw err;
    }
    return {
      output,
      upstreamCostUsd: costGuard.totalSpentUsd,
      responseBytes,
    };
  }
}
