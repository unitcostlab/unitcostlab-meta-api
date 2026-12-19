import { evaluatePromoPriceCompliance, type PromoPriceRules } from './engine.js';
import type {
  PromoPriceComplianceInput,
  PromoPriceComplianceOutput,
} from './schema.js';

export interface PromoPriceComplianceExecutionResult {
  output: PromoPriceComplianceOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'Deterministic promotional pricing arithmetic & rule screening only — not legal advice. Member-state seasonal sales exemptions and UCPD deceptive-practice assessments require local counsel review.';

export class PromoPriceComplianceService {
  private readonly rules: PromoPriceRules;

  constructor(rules: PromoPriceRules) {
    this.rules = rules;
  }

  evaluate(input: PromoPriceComplianceInput): PromoPriceComplianceExecutionResult {
    const startMs = performance.now();
    const evaluated = evaluatePromoPriceCompliance(input, this.rules);
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: PromoPriceComplianceOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.rules.version,
        as_of_date: evaluated.as_of_date,
        latency_ms: latencyMs,
      },
      verdict: evaluated.verdict,
      risk_level: evaluated.risk_level,
      regime_summary: evaluated.regime_summary,
      channel_audit: evaluated.channel_audit,
      price_math: evaluated.price_math,
      compliant_display_payload: evaluated.compliant_display_payload,
      findings: evaluated.findings,
      temporal_alerts: evaluated.temporal_alerts,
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
