import { bytes, compactPosting, RESPONSE_LIMIT } from './compact.js';
import { evaluateUsJobPostingCompliance, type UsPayTransparencyRules } from './engine.js';
import type {
  UsJobPostingComplianceInput,
  UsJobPostingComplianceOutput,
} from './schema.js';

export interface UsJobPostingComplianceExecutionResult {
  output: UsJobPostingComplianceOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'Screening only, not legal advice. Verify employer facts and statutory exceptions.';

export class UsJobPostingComplianceService {
  private readonly rules: UsPayTransparencyRules;

  constructor(rules: UsPayTransparencyRules) {
    this.rules = rules;
  }

  evaluate(input: UsJobPostingComplianceInput): UsJobPostingComplianceExecutionResult {
    const startMs = performance.now();
    const evaluated = evaluateUsJobPostingCompliance(input, this.rules);
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const full: UsJobPostingComplianceOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.rules.version,
        as_of_date: evaluated.as_of_date,
        latency_ms: latencyMs,
      },
      release_gate: evaluated.release_gate,
      ...(evaluated.normalized_source_pay ? { normalized_source_pay: evaluated.normalized_source_pay } : {}),
      ...(evaluated.il_notice ? { il_notice: evaluated.il_notice } : {}),
      verdict: evaluated.verdict,
      risk_level: evaluated.risk_level,
      jurisdiction_matrix: evaluated.jurisdiction_matrix,
      source_findings: evaluated.source_findings,
      channel_diffs: evaluated.channel_diffs,
      missing_facts: evaluated.missing_facts,
      action_checklist: evaluated.action_checklist,
      disclaimer: DISCLAIMER,
    };

    const size = bytes(full);
    const output = size > RESPONSE_LIMIT ? compactPosting(input, full) : full;
    const responseBytes = output === full ? size : bytes(output);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
