/**
 * Upstream Cost Guard enforcing CHARTER rule:
 * worst-case uncached upstream cost <= 25% of endpoint price (hard-capped at $0.015 for #1).
 */
export class BudgetGuardError extends Error {
  readonly code = 'BUDGET_GUARD_TRIPPED';
  readonly estimatedCostUsd: number;
  readonly limitUsd: number;

  constructor(estimatedCostUsd: number, limitUsd: number, context: string) {
    super(`Budget guard tripped in ${context}: estimated $${estimatedCostUsd.toFixed(6)} exceeds cap $${limitUsd.toFixed(6)}`);
    this.name = 'BudgetGuardError';
    this.estimatedCostUsd = estimatedCostUsd;
    this.limitUsd = limitUsd;
  }
}

export class RequestCostGuard {
  private spentUsd = 0;
  readonly maxCostUsd: number;

  constructor(maxCostUsd: number, endpointPriceUsd: number) {
    const charterQuarterCap = Number((endpointPriceUsd * 0.25).toFixed(6));
    this.maxCostUsd = Math.min(maxCostUsd, charterQuarterCap);
  }

  assertCanSpend(estimatedAdditionalUsd: number, context: string): void {
    if (!Number.isFinite(estimatedAdditionalUsd) || estimatedAdditionalUsd < 0) {
      throw new RangeError('estimatedAdditionalUsd must be a non-negative finite number');
    }
    const projected = this.spentUsd + estimatedAdditionalUsd;
    if (projected > this.maxCostUsd + 1e-9) {
      throw new BudgetGuardError(projected, this.maxCostUsd, context);
    }
  }

  recordActual(actualUsd: number): void {
    if (Number.isFinite(actualUsd) && actualUsd > 0) {
      this.spentUsd = Number((this.spentUsd + actualUsd).toFixed(6));
    }
  }

  get totalSpentUsd(): number {
    return this.spentUsd;
  }
}

export function estimateLlmCostUsd(params: {
  inputChars: number;
  maxOutputTokens: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
}): number {
  // Conservative 3 chars per token upper bound for mixed English/symbols
  const estInputTokens = Math.ceil(params.inputChars / 3);
  const inputUsd = (estInputTokens / 1_000_000) * params.inputCostPer1M;
  const outputUsd = (params.maxOutputTokens / 1_000_000) * params.outputCostPer1M;
  return Number((inputUsd + outputUsd).toFixed(6));
}
