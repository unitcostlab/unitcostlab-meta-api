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
  'Deterministic compliance pre-check & cross-channel diff only — not legal advice. Public postings cannot be declared unlawful without verified employer headcount, reporting nexus, and posting authorization facts.';

export class UsJobPostingComplianceService {
  private readonly rules: UsPayTransparencyRules;

  constructor(rules: UsPayTransparencyRules) {
    this.rules = rules;
  }

  evaluate(input: UsJobPostingComplianceInput): UsJobPostingComplianceExecutionResult {
    const startMs = performance.now();
    const evaluated = evaluateUsJobPostingCompliance(input, this.rules);
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: UsJobPostingComplianceOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.rules.version,
        as_of_date: evaluated.as_of_date,
        latency_ms: latencyMs,
      },
      verdict: evaluated.verdict,
      risk_level: evaluated.risk_level,
      jurisdiction_matrix: evaluated.jurisdiction_matrix,
      source_findings: evaluated.source_findings,
      channel_diffs: evaluated.channel_diffs,
      missing_facts: evaluated.missing_facts,
      action_checklist: evaluated.action_checklist,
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
