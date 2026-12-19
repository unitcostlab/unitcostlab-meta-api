import {
  evaluateAppSdkPrivacyDiff,
  SdkRuleMatcher,
  type AppSdkPrivacyRules,
} from './engine.js';
import type {
  AppSdkPrivacyDiffInput,
  AppSdkPrivacyDiffOutput,
} from './schema.js';

export interface AppSdkPrivacyDiffExecutionResult {
  output: AppSdkPrivacyDiffOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'Deterministic dependency diff & store privacy pre-flight checklist only — not legal advice. Dependency presence alone does not prove runtime data collection; verify SDK initialization flags, compiled subspecs, and Xcode Privacy Report before store submission.';

export class AppSdkPrivacyDiffService {
  private readonly rules: AppSdkPrivacyRules;
  private readonly matcher: SdkRuleMatcher;

  constructor(rules: AppSdkPrivacyRules) {
    this.rules = rules;
    this.matcher = new SdkRuleMatcher(rules);
  }

  evaluate(input: AppSdkPrivacyDiffInput): AppSdkPrivacyDiffExecutionResult {
    const startMs = performance.now();
    const evaluated = evaluateAppSdkPrivacyDiff(input, this.rules, this.matcher);
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: AppSdkPrivacyDiffOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.rules.version,
        as_of_date: evaluated.as_of_date,
        latency_ms: latencyMs,
      },
      verdict: evaluated.verdict,
      risk_level: evaluated.risk_level,
      dependency_diff: evaluated.dependency_diff,
      apple_manifest_audit: evaluated.apple_manifest_audit,
      store_declaration_deltas: evaluated.store_declaration_deltas,
      config_verification_notes: evaluated.config_verification_notes,
      findings: evaluated.findings,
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
