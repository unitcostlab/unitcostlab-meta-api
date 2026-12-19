import { evaluatePackagingCliffs, type PackagingCliffRules } from './engine.js';
import type { PackagingFeeCliffInput, PackagingFeeCliffOutput } from './schema.js';

export interface PackagingCliffExecutionResult {
  output: PackagingFeeCliffOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'Modeled USD. Ground uses whole inches rounded up and proxy freight. Verify quotes and fit.';

export class PackagingFeeCliffService {
  private readonly rules: PackagingCliffRules;

  constructor(rules: PackagingCliffRules) {
    this.rules = rules;
  }

  evaluate(input: PackagingFeeCliffInput): PackagingCliffExecutionResult {
    const startMs = performance.now();
    const evaluated = evaluatePackagingCliffs(input, this.rules);
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: PackagingFeeCliffOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.rules.version,
        effective_as_of: this.rules.effective_as_of,
        latency_ms: latencyMs,
      },
      normalized_package: evaluated.normalized_package,
      channels: evaluated.channels,
      best_action: evaluated.best_action,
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
