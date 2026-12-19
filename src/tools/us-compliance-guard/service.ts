import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import type { CpscRecallSummary, PgaTriggerRules } from '../cn-us-landed-cost/compliance-engine.js';
import type { HtsRecord, HtsStore } from '../cn-us-landed-cost/hts-store.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import {
  compileComplianceRules,
  evaluateUsComplianceGuard,
  type CompiledComplianceRules,
  type ComplianceEfilingRules,
  type PrecisionRecallFetcher,
} from './engine.js';
import {
  compileListingComplianceRules,
  type CompiledListingComplianceRules,
  type ListingComplianceRules,
} from './listing-linter.js';
import type { UsComplianceGuardInput, UsComplianceGuardOutput } from './schema.js';
import { loadRecallSnapshot, RecallIndex } from './recall-index.js';

export interface UsComplianceGuardServiceDeps {
  config: AppConfig;
  htsStore: HtsStore;
  pgaRules: PgaTriggerRules;
  complianceRules: ComplianceEfilingRules;
  listingComplianceRules: ListingComplianceRules;
  recallCache: BoundedTtlCache<CpscRecallSummary>;
  recallFetcher?: PrecisionRecallFetcher;
}

export interface UsComplianceGuardExecutionResult {
  output: UsComplianceGuardOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER = 'Screening only. Confirm scope, exposure and lots. No clearance.';

// FTS uses prefix OR. An age word, unit or number alone can put a gate, a
// transformer or an unrelated commodity first. Do not derive a PGA from it.
function supportedCandidate(query: string, candidate: HtsRecord): boolean {
  const tokens = (s: string) => new Set((s.toLowerCase().match(/[a-z]{3,}/g) ?? [])
    .filter(t => !/^(?:for|from|with|and|the|other|age|ages|year|years|young|child|children|adult|kids|not|under|over)$/.test(t))
    .map(t => t.replace(/ies$/, 'y').replace(/([^s])s$/, '$1')));
  // Accessories listed after "with" cannot establish the finished good's heading.
  const terms = tokens(query.split(/\bwith\b/i)[0]!);
  const matched = tokens(candidate.full_description);
  const exact = tokens(candidate.description);
  if (terms.size === 1 && exact.size === 1) return exact.has([...terms][0]!);
  return [...terms].filter(t => matched.has(t)).length >= 2;
}

// Keep every finding code, the full counts and the original risk decision. For complex
// SKUs, return as many detailed rows as fit and identify every code lacking detail.
function fitResponse(out: UsComplianceGuardOutput): number {
  const size = () => Buffer.byteLength(JSON.stringify(out));
  const limit = 3072;
  let bytes = size();
  if (bytes <= limit) return bytes;
  out.resolved_hts.description_short = null;
  out.recall_screening.top_hazards = out.recall_screening.top_hazards.slice(0, 1);
  if ((bytes = size()) <= limit) return bytes;
  const documents = out.mandatory_documents;
  const claims = out.listing_copy_audit.violations;
  const warnings = out.channel_listing_warnings;
  const omitted: NonNullable<typeof out.omitted> = { documents: [], claims: [], warnings: [] };
  out.omitted = omitted;
  const exposure = out.listing_copy_audit.prop65_exposure;
  while ((bytes = size()) > limit) {
    if (warnings.length > 1) omitted.warnings.unshift(warnings.pop()!.code);
    else if (documents.length > 1 && documents.length >= claims.length) omitted.documents.unshift(documents.pop()!.code);
    else if (claims.length > 1) omitted.claims.unshift(claims.pop()!.code);
    else if (warnings.length) omitted.warnings.unshift(warnings.pop()!.code);
    else if (out.recall_screening.query_value) out.recall_screening.query_value = null;
    else if (exposure.oehha_short_form_warning) exposure.oehha_short_form_warning = null;
    else if (out.recall_screening.top_hazards.length) out.recall_screening.top_hazards = [];
    else if (exposure.matched_materials.length) {
      omitted.material_labels = exposure.matched_materials.length;
      exposure.matched_materials = [];
      exposure.oehha_rule_note = null;
    }
    else if (documents.length) omitted.documents.unshift(documents.pop()!.code);
    else if (claims.length) omitted.claims.unshift(claims.pop()!.code);
    else if (out.cpsc_efiling.summary) out.cpsc_efiling.summary = '';
    else if (out.disclaimer.length > 20) out.disclaimer = 'Screen only.';
    else throw new Error('Compliance report exceeds response budget. No charge.');
  }
  return bytes;
}

export class UsComplianceGuardService {
  private readonly deps: UsComplianceGuardServiceDeps;
  private readonly compiledRules: CompiledComplianceRules;
  private readonly compiledListingRules: CompiledListingComplianceRules;
  private readonly recallIndex?: RecallIndex;

  get recallEvidence() {
    return this.recallIndex ? { as_of: this.recallIndex.asOf, indexed_notices: this.recallIndex.count } : null;
  }

  constructor(deps: UsComplianceGuardServiceDeps) {
    this.deps = deps;
    this.compiledRules = compileComplianceRules(deps.complianceRules);
    this.compiledListingRules = compileListingComplianceRules(deps.listingComplianceRules);
    const snapshot = !deps.recallFetcher && loadRecallSnapshot(deps.config.rulesDir);
    if (snapshot) this.recallIndex = new RecallIndex(snapshot);
  }

  async checkForBilling(input: UsComplianceGuardInput): Promise<UsComplianceGuardExecutionResult> {
    const result = await this.check(input);
    if (result.output.recall_screening.status === 'UNAVAILABLE_TIMEOUT_FALLBACK') {
      throw new Error('CPSC recall lookup temporarily unavailable. No charge. Retry later or set include_cpsc_recalls=false for offline screening.');
    }
    return result;
  }

  async check(input: UsComplianceGuardInput): Promise<UsComplianceGuardExecutionResult> {
    const startMs = performance.now();
    const { config, htsStore, pgaRules, recallCache, recallFetcher } = this.deps;

    let htsRecord: HtsRecord | null = null;
    let htsSource: 'user_provided' | 'fts_inferred' | 'unmatched' = 'unmatched';

    if (input.hts_code) {
      const found = htsStore.findByCode(input.hts_code);
      if (!found) {
        throw new DomainNotFoundError(
          'HTS_NOT_FOUND',
          `HTS code "${input.hts_code}" was not found in ${htsStore.meta.releaseName}. Omit hts_code to infer from product_description.`,
          400,
        );
      }
      htsRecord = found.record;
      htsSource = 'user_provided';
    } else {
      const candidates = htsStore.searchCandidates(input.product_description, 1);
      if (candidates[0] && supportedCandidate(input.product_description, candidates[0])) {
        htsRecord = candidates[0]!;
        htsSource = 'fts_inferred';
      }
    }

    const evaluated = await evaluateUsComplianceGuard({
      input,
      compiledRules: this.compiledRules,
      compiledListingRules: this.compiledListingRules,
      pgaRules,
      htsRecord,
      htsSource,
      recallCache,
      recallTimeoutMs: config.precisionRecallTimeoutMs,
      recallFetcher,
      recallIndex: this.recallIndex,
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));
    const output: UsComplianceGuardOutput = {
      meta: {
        schema_version: '1.1',
        rules_version: this.compiledRules.raw.version,
        listing_rules_version: this.compiledListingRules.raw.version,
        effective_as_of: this.compiledRules.raw.effective_as_of,
        latency_ms: latencyMs,
      },
      ...evaluated,
      disclaimer: DISCLAIMER,
    };

    const responseBytes = fitResponse(output);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
