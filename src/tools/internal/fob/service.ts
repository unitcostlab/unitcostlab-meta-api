import { evaluateMaxFobReverse, type MaxFobEngineDeps } from './engine.js';
import type { MaxFobReverseCalcInput, MaxFobReverseCalcOutput } from './schema.js';
import { DutyBasisError } from '../../cn-us-landed-cost/duty-engine.js';
import { AmountPrecisionError } from '../../cn-us-landed-cost/money.js';
import { DomainNotFoundError } from '../../cn-us-landed-cost/service.js';

export interface MaxFobExecutionResult {
  output: MaxFobReverseCalcOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const MAX_BYTES = 4096;

// Labels are caller-owned and can be 60 multibyte characters each. On a
// compact response the input index remains authoritative. Keep every tier,
// cent limit, original quote and decision even for large six-tier requests.
function compact(output: MaxFobReverseCalcOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(output), 'utf8');
  let size = bytes();
  if (size <= MAX_BYTES) return size;
  output.meta.compacted = true;
  output.quote_tier_comparisons.forEach((tier, i) => { tier.label = '[' + i + ']'; });
  size = bytes();
  if (size <= MAX_BYTES) return size;
  output.quote_tier_comparisons.forEach((tier, i) => {
    if (i !== output.decision.quote_index) delete tier.landed_order_usd;
  });
  size = bytes();
  if (size <= MAX_BYTES) return size;
  // Omit unachievable or unselected sales thresholds only in compact mode.
  // Never hide a positive sales threshold on the recommended quote.
  output.quote_tier_comparisons.forEach((tier, i) => {
    if (i !== output.decision.quote_index || tier.min_units_to_sell === null) delete tier.min_units_to_sell;
  });
  size = bytes();
  if (size <= MAX_BYTES) return size;
  delete output.duty_and_clearance_basis.headings;
  output.disclaimer = 'Estimate. AD/CVD excluded.';
  return bytes();
}

export class MaxFobReverseCalcService {
  constructor(private readonly deps: MaxFobEngineDeps) {}

  evaluate(input: MaxFobReverseCalcInput): MaxFobExecutionResult {
    let output: MaxFobReverseCalcOutput;
    try {
      output = evaluateMaxFobReverse(input, this.deps);
    } catch (error) {
      if (error instanceof DutyBasisError) throw new DomainNotFoundError(error.code, error.message);
      if (error instanceof AmountPrecisionError) throw new DomainNotFoundError('AMOUNT_PRECISION_EXCEEDED', error.message);
      throw error;
    }
    const responseBytes = compact(output);
    if (responseBytes > MAX_BYTES) {
      throw new DomainNotFoundError('BATCH_TOO_LARGE', 'Split supplier_quotes into smaller batches. No charge.', 413);
    }
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
