/**
 * R44 Upstream Worst-Case Cost Guard enforcing CHARTER rule:
 * worst-case uncached upstream cost <= 25% of endpoint price (hard-capped per endpoint).
 * Supports FLAT, PER_RESULT, TIERED pricing models + flat fees + routing variance buffers
 * so multi-item upstream APIs (e.g. customs/trade data providers) can never cause negative margin.
 */
export class BudgetGuardError extends Error {
  readonly code = 'BUDGET_GUARD_TRIPPED';
  readonly estimatedCostUsd: number;
  readonly limitUsd: number;

  constructor(estimatedCostUsd: number, limitUsd: number, context: string) {
    super(
      `Budget guard tripped in ${context}: estimated $${estimatedCostUsd.toFixed(6)} exceeds cap $${limitUsd.toFixed(6)}`,
    );
    this.name = 'BudgetGuardError';
    this.estimatedCostUsd = estimatedCostUsd;
    this.limitUsd = limitUsd;
  }
}

export type UpstreamPricingModel =
  | {
      type: 'FLAT';
      flatFeeUsd: number;
      routingVariancePct?: number;
    }
  | {
      type: 'PER_RESULT';
      flatFeeUsd?: number;
      unitPriceUsd: number;
      maxUnits: number;
      routingVariancePct?: number;
    }
  | {
      type: 'TIERED';
      flatFeeUsd?: number;
      /** Progressive tiers sorted by upToUnits ascending; null means infinity */
      tiers: Array<{ upToUnits: number | null; unitPriceUsd: number }>;
      maxUnits: number;
      routingVariancePct?: number;
    };

export function estimateWorstCaseUpstreamCostUsd(model: UpstreamPricingModel): number {
  const varianceMultiplier = 1 + Math.max(0, model.routingVariancePct ?? 0) / 100;
  let baseCost = 0;

  if (model.type === 'FLAT') {
    baseCost = Math.max(0, model.flatFeeUsd);
  } else if (model.type === 'PER_RESULT') {
    const units = Math.max(0, Math.ceil(model.maxUnits));
    baseCost = Math.max(0, model.flatFeeUsd ?? 0) + units * Math.max(0, model.unitPriceUsd);
  } else {
    const totalUnits = Math.max(0, Math.ceil(model.maxUnits));
    let remaining = totalUnits;
    let prevCap = 0;
    let variableCost = 0;
    for (const tier of model.tiers) {
      if (remaining <= 0) break;
      const bandWidth = tier.upToUnits === null ? remaining : Math.max(0, tier.upToUnits - prevCap);
      const billedInBand = Math.min(remaining, bandWidth);
      variableCost += billedInBand * Math.max(0, tier.unitPriceUsd);
      remaining -= billedInBand;
      if (tier.upToUnits !== null) prevCap = tier.upToUnits;
    }
    baseCost = Math.max(0, model.flatFeeUsd ?? 0) + variableCost;
  }

  return Number((baseCost * varianceMultiplier).toFixed(6));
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

  /**
   * R44 pre-flight guard for complex FLAT / PER_RESULT / TIERED upstream APIs.
   * Returns the computed worst-case upper bound if approved; throws BudgetGuardError otherwise.
   */
  assertCanSpendModel(model: UpstreamPricingModel, context: string): number {
    const worstCaseUsd = estimateWorstCaseUpstreamCostUsd(model);
    this.assertCanSpend(worstCaseUsd, context);
    return worstCaseUsd;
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
  inputBytes: number;
  maxOutputTokens: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
}): number {
  // For byte-level tokenizers use one token per UTF-8 byte as a ceiling,
  // including a caller-supplied allowance for message framing.
  if (Object.values(params).some((n) => !Number.isFinite(n) || n < 0)) {
    throw new RangeError('Invalid classification pricing or token limit');
  }
  const inputUsd = (params.inputBytes / 1_000_000) * params.inputCostPer1M;
  const outputUsd = (params.maxOutputTokens / 1_000_000) * params.outputCostPer1M;
  return Math.ceil((inputUsd + outputUsd) * 1_000_000) / 1_000_000;
}
