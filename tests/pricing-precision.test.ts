import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SaasPricingDiffDecisionSchema, UnitPriceNormalizeDecisionSchema } from '../src/core/decision-schemas.js';
import { SaasPricingDiffInputSchema } from '../src/tools/saas-pricing-diff/schema.js';
import { SaasPricingDiffService } from '../src/tools/saas-pricing-diff/service.js';
import { UnitPriceNormalizeInputSchema } from '../src/tools/unit-price-normalize/schema.js';
import { UnitPriceNormalizeService } from '../src/tools/unit-price-normalize/service.js';

const pricing = new SaasPricingDiffService();
const shopping = new UnitPriceNormalizeService();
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

const target = { quantity: 2, unit: 'count' };
const a = { id: 'a', title: 'Tea 1 count', price: 9, shipping_cost: 12 };
const b = { id: 'b', title: 'Tea 1 count', price: 14 };
async function shop(items: object[], options: object = {}) {
  const { output, responseBytes } = await shopping.normalize(UnitPriceNormalizeInputSchema.parse({
    items, purchase_target: target, ...options,
  }));
  UnitPriceNormalizeDecisionSchema.parse(output);
  assert.ok(responseBytes <= 12_288);
  return output;
}

describe('#16 feasible whole-pack orders', () => {
  it('buys one extra pack only when the checkout is cheaper, and shows both choices', async () => {
    const offer = { ...a, free_shipping_threshold: 27 };
    const out = await shop([offer, b]);
    assert.equal(out.decision.selected_id, 'a');
    assert.equal(out.decision.packs, 3);
    assert.equal(out.decision.excess_quantity, 1);
    assert.equal(out.decision.total_target, 27);
    assert.equal(out.decision.savings_vs_runner_up_target, 1);
    assert.deepEqual(out.decision.shipping_optimization, {
      minimum_packs: 2, minimum_total_target: 30, extra_packs: 1, savings_target: 3,
    });
    for (const limit of [{ maximum_packs: 2 }, { free_shipping_threshold: 28 }]) {
      assert.equal((await shop([{ ...offer, ...limit }, b])).decision.selected_id, 'b');
    }
    const exact = await shop([offer, b], { purchase_target: { ...target, max_excess_quantity: 0 } });
    assert.equal(exact.decision.selected_id, 'b');
    const tie = await shop([{ ...offer, shipping_cost: 9 }, b]);
    assert.equal(tie.decision.packs, 2);
    assert.equal(tie.decision.shipping_optimization, undefined);
  });

  it('uses the exact original pre-tax subtotal before FX and respects per-pack shipping and minimums', async () => {
    const item = { ...a, price: 0.1, currency: 'EUR', shipping_basis: 'per_pack', shipping_cost: 0.2,
      tax_cost: 0.1, free_shipping_threshold: 0.3 };
    const fx_rates_to_target = { EUR: 1.5 };
    const out = await shop([item, b], { fx_rates_to_target });
    assert.equal(out.decision.packs, 3);
    assert.equal(out.decision.total_target, 0.9);
    assert.equal(out.decision.shipping_optimization?.minimum_total_target, 1.2);
    assert.equal(out.decision.shipping_optimization?.savings_target, 0.3);
    const minimum = await shop([{ ...item, minimum_packs: 4 }, b], { fx_rates_to_target });
    assert.equal(minimum.decision.packs, 4);
    assert.equal(minimum.decision.total_target, 1.2);
    assert.equal(minimum.decision.shipping_optimization, undefined);
  });

  it('matches exhaustive checkout enumeration across shipping methods, stock, surplus and order minimums', async () => {
    // Enumerate small carts independently in cents. Use bounded batches of 24
    // offers, so every feasible count can be checked without an external API.
    for (const shipping_basis of ['per_order', 'per_pack']) {
      for (const max_excess_quantity of [0, 2, 6]) {
        const items = Array.from({ length: 24 }, (_, i) => ({
          ...a, id: String(i), price: 1.25, tax_cost: 0.05, unit_quantity: 1 + i % 3, unit_name: 'count',
          shipping_basis, shipping_cost: i % 2 ? 2.6 : 3, minimum_packs: 1 + i % 4,
          maximum_packs: 4 + i % 5, free_shipping_threshold: 1.25 * (1 + i % 7),
        }));
        const output = await shop(items, { purchase_target: { unit: 'count', quantity: 5, max_excess_quantity } });
        for (const row of output.ranked_items) {
          const item = items[Number(row.id)]!;
          let best: { packs: number; cost: number } | undefined;
          for (let packs = item.minimum_packs; packs <= item.maximum_packs; packs++) {
            const excess = packs * item.unit_quantity - 5;
            if (excess < 0 || excess > max_excess_quantity) continue;
            const shipping = 125 * packs >= item.free_shipping_threshold * 100 ? 0 :
              Math.round(item.shipping_cost * 100) * (shipping_basis === 'per_order' ? 1 : packs);
            const cost = (130 * packs + shipping) / 100;
            if (!best || cost < best.cost) best = { cost, packs };
          }
          assert.equal(row.order?.packs, best?.packs);
          assert.equal(row.order?.total_target, best?.cost);
        }
      }
    }
  });

  it('never chooses between conflicting purchase terms for one checkout by input order', async () => {
    const checkout_filter = { product_key: 'tea', condition: 'new', postal_code: '10001', purchasable: true };
    const base = { ...a, merchant: 'West', checkout: { ...checkout_filter, listing_ref: 'w' } };
    const other = { ...b, merchant: 'East', checkout: { ...checkout_filter, listing_ref: 'e' } };
    for (const change of [{ minimum_packs: 3 }, { maximum_packs: 1 }, { free_shipping_threshold: 27 },
      { checkout: { ...base.checkout, purchasable: false } }]) {
      const duplicate = { ...base, ...change, id: 'dup' };
      for (const items of [[base, duplicate, other], [duplicate, base, other]]) {
        const output = await shop(items, { checkout_filter });
        assert.equal(output.decision.selected_id, null);
        assert.equal(output.ranked_items.filter(r => r.notes.includes('CONFLICTING_CHECKOUT')).length, 2);
      }
    }
  });

  it('excludes forbidden quantities instead of making an impossible or overstocked offer win', async () => {
    const out = await shop([{ ...a, maximum_packs: 1 }, b, { ...a, id: 'c', minimum_packs: 3 },
      { ...a, id: 'd', price: 10, shipping_cost: 0 }], { purchase_target: { ...target, max_excess_quantity: 0 } });
    assert.equal(out.decision.selected_id, 'd');
    assert.equal(out.decision.action, 'REVIEW_EXCLUSIONS');
    assert.ok(out.ranked_items.find(r => r.id === 'a')!.notes.includes('ORDER_LIMIT_EXCEEDED'));
    assert.ok(out.ranked_items.find(r => r.id === 'c')!.notes.includes('EXCESS_LIMIT_EXCEEDED'));
    for (const invalid of [{ minimum_packs: 3, maximum_packs: 2 }, { minimum_packs: 1.5 }, { maximum_packs: 0 }]) {
      assert.equal(UnitPriceNormalizeInputSchema.safeParse({ items: [{ ...a, ...invalid }, b], purchase_target: target }).success, false);
    }
  });

  it('retains a receipt for a price claim and pack history without recommending it as an available order', async () => {
    const checkout_filter = { product_key: 'tea', condition: 'new', postal_code: '10001', purchasable: true };
    const item = (id: string, merchant: string, price: number) => ({
      ...a, id, merchant, price, shipping_cost: 0, checkout: { ...checkout_filter, listing_ref: merchant },
    });
    const items = [item('previous', 'Shop', 1), item('today', 'Shop', 5), item('other', 'East', 6), item('paid', 'West', 7)];
    const out = await shop(items, {
      checkout_filter, pack_history: { earlier: 'previous', later: 'today', same_product: true },
      price_match: { purchased_id: 'paid', competitor_id: 'other', purchased_on: '2026-12-01', checked_on: '2026-12-03',
        policy: { window_days: 3, allowed_sellers: ['EAST'] } },
    });
    assert.equal(out.pack_change?.shelf_unit_change_pct, 400);
    assert.deepEqual(out.price_match_check, { gap_target: 1, status: 'REVIEW_CLAIM' });
    assert.equal(out.decision.selected_id, 'today');
    assert.equal(out.summary.comparable_items, 2);
    for (const row of out.ranked_items.filter(r => r.id === 'previous' || r.id === 'paid')) {
      assert.equal(row.order, undefined);
      assert.ok(row.notes.includes('HISTORICAL_REFERENCE'));
    }
  });
});
