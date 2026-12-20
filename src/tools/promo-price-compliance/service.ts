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

const DISCLAIMER = 'Follow release_gate. Verify evidence and ad context. Not legal advice.';
const MAX_RESPONSE_BYTES = 4096;
const PRIORITY = { INFO: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 } as const;

/** Keep every code, price, decision, evidence count and repair when a rule update adds detail. */
function fitFindings(output: PromoPriceComplianceOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(output), 'utf8');
  let size = bytes();
  if (size <= MAX_RESPONSE_BYTES) return size;
  const byPriority = [...output.findings].sort((a, b) => PRIORITY[a.severity] - PRIORITY[b.severity]);
  output.findings_summary = { total: byPriority.length, omitted_codes: [] };
  for (const finding of byPriority) {
    output.findings.splice(output.findings.indexOf(finding), 1);
    output.findings_summary.omitted_codes.push(finding.code);
    size = bytes();
    if (size <= MAX_RESPONSE_BYTES) break;
  }
  return size;
}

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
      release_gate: evaluated.release_gate,
      ...(evaluated.landing_audit ? { landing_audit: evaluated.landing_audit } : {}),
      risk_level: evaluated.risk_level,
      regime_summary: evaluated.regime_summary,
      channel_audit: evaluated.channel_audit,
      price_math: evaluated.price_math,
      ...(evaluated.reference_audit ? { reference_audit: evaluated.reference_audit } : {}),
      compliant_display_payload: evaluated.compliant_display_payload,
      findings: evaluated.findings,
      temporal_alerts: evaluated.temporal_alerts,
      disclaimer: DISCLAIMER,
    };

    const responseBytes = fitFindings(output);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
