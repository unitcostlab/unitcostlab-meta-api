import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SaasPricingDiffDecisionSchema } from '../src/core/decision-schemas.js';
import { SaasPricingDiffInputSchema } from '../src/tools/saas-pricing-diff/schema.js';
import { SaasPricingDiffService } from '../src/tools/saas-pricing-diff/service.js';

const pricing = new SaasPricingDiffService();
const monthly = { name: 'Pro', monthly_price_usd: 20, billing_unit: 'flat_workspace',
  included_usage_limit: 10_000, usage_metric_label: 'emails/month' };
const observed = { ...monthly, overage_quote: { units: 1000, usd: 2 } };
const workload = { target_plan_name: 'Pro', monthly_usage: 11_001, usage_metric_label: 'emails' };
const receipt = { side: 'current', base_usd: 20, extra_seats_usd: 0, usage_usd: [4] };
async function renew(before: object, after: object, benchmark: object = {}) {
  const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({
    baseline: { plans: [before] }, current: { plans: [after] }, workload_benchmark: { ...workload, ...benchmark },
  }));
  SaasPricingDiffDecisionSchema.parse(output);
  return output;
}

describe('#13 confirmed overage billing and budget boundaries', () => {
  it('keeps the observed quote unpriced until the caller confirms how partial blocks are charged', async () => {
    const old = { ...observed, overage_billing: 'prorated' };
    const next = { ...observed, overage_billing: 'per_block' };
    assert.deepEqual((await renew(observed, observed)).decision.reasons, ['CONFIRM_OVERAGE_TERMS']);
    const out = await renew(old, next, { invoice: receipt });
    assert.equal(out.decision.action, 'NEGOTIATE');
    assert.equal(out.decision.old_annual_usd, 264);
    assert.equal(out.decision.new_annual_usd, 288);
    assert.equal(out.decision.required_discount_pct, 8.34);
    assert.equal(out.decision.break_even_monthly_usage, 11_000);
    assert.equal(out.decision.new_billed_blocks, 2);
    assert.equal(out.decision.old_billed_blocks, undefined);
    assert.ok(out.detected_signals.includes('OVERAGE_BILLING_CHANGED'));
    assert.equal(out.invoice_check?.status, 'MATCH');
    const saved = out.compact_current_snapshot![0]!;
    assert.equal(saved.overage_billing, 'per_block');
    const boundary = await renew(saved, saved, { monthly_usage: 11_000 });
    assert.equal(boundary.decision.old_billed_blocks, 1);
    assert.equal(boundary.decision.new_annual_usd, 264);
    assert.equal((await renew(saved, saved, { monthly_usage: 10_000 })).decision.new_billed_blocks, 0);
  });

  it('calculates the monthly cap from the prior annual budget with fixed seats and graduated marginal rates', async () => {
    const old = { ...monthly, annual_price_usd: 15, included_usage_limit: 20_000 };
    const next = { ...monthly, billing_unit: 'tiered_hybrid', annual_price_usd: 10,
      included_seats: 1, extra_seat_monthly_usd: 1,
      usage_tiers: [{ through: 10_100, unit_usd: 0.02 }, { through: null, unit_usd: 0.01 }] };
    const benchmark = { billing_cycle: 'annual', seats: 2 };
    const out = await renew(old, next, benchmark);
    assert.equal(out.decision.break_even_monthly_usage, 10_300);
    assert.equal((await renew(old, next, { ...benchmark, monthly_usage: 10_300 })).decision.annual_delta_usd, 0);
    assert.equal((await renew(old, next, { ...benchmark, monthly_usage: 10_301 })).decision.annual_delta_usd, 0.12);
    assert.equal((await renew(old, next, { ...benchmark, seats: 7 })).decision.break_even_monthly_usage, undefined);
  });

  it('validates the schedule before converting an observation into an invoice', () => {
    for (const change of [
      { overage_quote: undefined }, { included_usage_limit: null }, { usage_metric_label: null },
      { billing_unit: 'per_usage_unit' }, { usage_overage_per_unit_usd: 0.1 },
      { billing_unit: 'tiered_hybrid', usage_tiers: [{ through: null, unit_usd: 0.2 }] },
    ]) {
      assert.equal(SaasPricingDiffInputSchema.safeParse({ baseline: { plans: [monthly] },
        current: { plans: [{ ...observed, overage_billing: 'per_block', ...change }] } }).success, false);
    }
  });

  it('rounds decimal usage increments once at the invoice line and blocks an unresolved positive sub-cent charge', async () => {
    const fractional = { ...monthly, included_usage_limit: 0.1, usage_overage_per_unit_usd: 0.075 };
    const invoice = { ...receipt, usage_usd: [0.02] };
    const out = await renew(fractional, fractional, { monthly_usage: 0.3, invoice });
    assert.equal(out.invoice_check?.status, 'MATCH'); // (0.3 - 0.1) × 0.075 = 1.5 cents
    assert.equal(out.decision.new_annual_usd, 240.24);
    for (const term of [{ usage_overage_per_unit_usd: 0.001 }, { included_seats: 1, extra_seat_monthly_usd: 0.001 }]) {
      const quote = await renew(fractional, { ...fractional, ...term }, { seats: 2, monthly_usage: 0.3, invoice });
      assert.deepEqual(quote.decision.reasons, ['SUBCENT_CHARGE']);
      assert.equal(quote.invoice_check?.status, 'UNVERIFIED');
    }
  });

  it('does not equate a meter symbol with milliseconds or ignore a mismatch on an otherwise unchanged renewal', async () => {
    const plan = { ...monthly, usage_metric_label: 'ms', included_usage_limit: 20_000 };
    const gap = await renew(plan, { ...plan, usage_metric_label: 'm' }, { usage_metric_label: 'ms' });
    assert.equal(gap.decision.new_annual_usd, null);
    assert.ok(gap.decision.reasons.includes('USAGE_METRIC_MISMATCH'));
    const mismatch = await renew(monthly, monthly, { monthly_usage: 10_000, invoice: receipt });
    assert.equal(mismatch.invoice_check?.status, 'MISMATCH');
    assert.equal(mismatch.decision.action, 'REVIEW_CHANGE');
    assert.ok(mismatch.decision.reasons.includes('INVOICE_MISMATCH'));
    assert.match(mismatch.next_action, /invoice/i);
  });
});
