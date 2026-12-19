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

const DISCLAIMER =
  'Deterministic compliance screening based on published 2026 CPSC eFiling rules, CBP PGA triggers, and public CPSC SaferProducts recall API; confirm final lab test scopes with an ISO/IEC 17025 accredited laboratory or licensed customs broker.';

export class UsComplianceGuardService {
  private readonly deps: UsComplianceGuardServiceDeps;
  private readonly compiledRules: CompiledComplianceRules;
  private readonly compiledListingRules: CompiledListingComplianceRules;

  constructor(deps: UsComplianceGuardServiceDeps) {
    this.deps = deps;
    this.compiledRules = compileComplianceRules(deps.complianceRules);
    this.compiledListingRules = compileListingComplianceRules(deps.listingComplianceRules);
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
      if (candidates.length > 0) {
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
      recallTimeoutMs: config.cpscRecallsTimeoutMs,
      recallFetcher,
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

    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
