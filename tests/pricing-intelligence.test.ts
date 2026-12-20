import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoundedTtlCache } from '../src/core/cache.js';
import { SaasPricingDiffDecisionSchema, UnitPriceNormalizeDecisionSchema } from '../src/core/decision-schemas.js';
import { SAAS_PRICING_DIFF_SEO_METADATA, SaasPricingDiffInputSchema, SaasRenewalDecisionSchema } from '../src/tools/saas-pricing-diff/schema.js';
import { SaasPricingDiffService } from '../src/tools/saas-pricing-diff/service.js';
import {
  UNIT_PRICE_NORMALIZE_SEO_METADATA, UnitPriceDecisionSchema, UnitPriceNormalizeInputBaseSchema, UnitPriceNormalizeInputSchema,
} from '../src/tools/unit-price-normalize/schema.js';
import { UnitPriceNormalizeService } from '../src/tools/unit-price-normalize/service.js';

const pricing = new SaasPricingDiffService();
const unit = new UnitPriceNormalizeService();
const flat = { name: 'Pro', monthly_price_usd: 30, billing_unit: 'flat_workspace' };
const seat = { name: 'Pro', monthly_price_usd: 8, billing_unit: 'per_seat' };

async function diff(old: unknown[], current: unknown[], workload_benchmark: object = {}) {
  const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({
    baseline: { plans: old }, current: { plans: current }, workload_benchmark,
  }));
  SaasRenewalDecisionSchema.parse(output.decision);
  return output;
}

describe('#13 renewal decisions', () => {
  it('keeps existing flat-to-seat example and computes a defensible renewal ask', async () => {
    const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse(SAAS_PRICING_DIFF_SEO_METADATA.inputExample));
    assert.equal(output.decision.action, 'NEGOTIATE');
    assert.equal(output.decision.plan_name, 'Starter');
    assert.equal(output.decision.cost_scope, 'SUBSCRIPTION_ONLY');
    assert.equal(output.decision.annual_delta_usd, 852);
    assert.equal(output.decision.break_even_seats, 1);
    assert.equal(output.decision.required_discount_pct, 71);
    const replay = await diff(output.compact_current_snapshot!, output.compact_current_snapshot!, { target_plan_name: 'Starter', seats: 4 });
    assert.equal(replay.decision.annual_delta_usd, 0);
    assert.equal(replay.decision.action, 'NO_CHANGE');
    assert.deepEqual(replay.compact_current_snapshot, output.compact_current_snapshot);
  });

  it('honors exact plan IDs/names before any resemblance, never steals a target', async () => {
    const out = await diff([flat], [{ ...flat, name: 'Growth', monthly_price_usd: 68 }, flat], { target_plan_name: 'Pro' });
    assert.equal(out.summary.benchmark_new_monthly_usd, 30);
    assert.equal(out.plan_diffs.find(p => p.plan_name === 'Growth')?.status, 'ADDED');
    const renamed = await diff([{ ...flat, plan_id: 'A' }], [{ ...flat, name: 'Studio', plan_id: 'A' }], { target_plan_name: 'Pro' });
    assert.equal(renamed.decision.plan_name, 'Studio');
    assert.equal(renamed.decision.annual_delta_usd, 0);
    assert.ok(renamed.detected_signals.includes('PLAN_RENAMED_OR_REPACKAGED'));
    const missing = await diff([flat], [flat], { target_plan_name: 'Studio' });
    assert.equal(missing.decision.action, 'VERIFY_TERMS');
    assert.equal(missing.summary.benchmark_old_monthly_usd, null);
    assert.equal(missing.verdict, 'INSUFFICIENT_EVIDENCE');
    const tiers = [flat, { ...seat, name: 'Teams' }];
    assert.equal((await diff(tiers, tiers)).decision.action, 'SELECT_PLAN');
  });

  it('resolves same-name plans by stable ID alone, refuses conflicting IDs and wrong chronology', async () => {
    const same = [{ ...flat, plan_id: 'studio' }, { ...seat, plan_id: 'developer' }];
    const out = await diff(same, [...same].reverse(), { target_plan_id: 'developer', seats: 4 });
    assert.equal(out.decision.plan_id, 'developer');
    assert.equal(out.decision.new_annual_usd, 384);
    assert.equal((await diff(same, same, { target_plan_name: 'Pro' })).decision.action, 'VERIFY_TERMS');
    assert.equal((await diff(same, same, { target_plan_id: 'studio', target_plan_name: 'Growth' })).decision.action, 'VERIFY_TERMS');
    assert.equal(SaasPricingDiffInputSchema.safeParse({
      baseline: { plans: same, captured_at: '2026-12-01' }, current: { plans: same, captured_at: '2026-11-30' },
    }).success, false);
    assert.equal(SaasPricingDiffInputSchema.safeParse({
      baseline: { pricing_url: 'https://example.com/prices#old' }, current: { pricing_url: 'https://example.com/prices' },
    }).success, false);
  });

  it('prevents a cheaper seat switch from being labeled a severe price hike', async () => {
    const out = await diff([flat], [seat], { seats: 2 });
    assert.notEqual(out.verdict, 'SIGNIFICANT_EFFECTIVE_HIKE');
    assert.equal(out.decision.annual_delta_usd, -168);
    assert.equal(out.decision.action, 'CHECK_SAVINGS');
    assert.equal(out.decision.break_even_seats, 3);
    const floor = await diff([flat], [{ ...seat, minimum_seats: 5 }], { seats: 2 });
    assert.equal(floor.decision.billed_seats, 5);
    assert.equal(floor.decision.new_annual_usd, 480);
    assert.equal(floor.decision.required_discount_pct, 25);
    assert.equal(floor.decision.break_even_seats, 0);
  });

  it('blocks mixed periods, unpriced extra seats, unconstrained usage rates and unknown billing models', async () => {
    for (const [plan, benchmark] of [
      [seat, { billing_cycle: 'annual' }],
      [{ ...flat, included_seats: 2 }, { seats: 3 }],
      [{ ...flat, billing_unit: 'per_usage_unit', monthly_price_usd: 0.0005 }, {}],
      [{ ...flat, billing_unit: 'tiered_hybrid' }, { seats: 4 }],
      [{ ...flat, billing_unit: 'unknown' }, {}],
      [{ ...flat, contact_sales_only: true }, {}],
    ] as const) {
      const out = await diff([flat], [plan], benchmark);
      assert.equal(out.summary.benchmark_new_monthly_usd, null);
      assert.equal(out.decision.action, 'VERIFY_TERMS');
      assert.equal(out.decision.annual_delta_usd, null);
      assert.equal(out.summary.price_decreases_count, 0);
    }
  });

  it('models monthly quota and seat surcharges without rounding away the usage rate', async () => {
    const old = { ...flat, included_seats: 4, included_usage_limit: 90_000, usage_metric_label: 'events/mo' };
    const current = { ...old, included_seats: 2, extra_seat_monthly_usd: 4, included_usage_limit: 50_000, usage_overage_per_unit_usd: 0.00025 };
    const usage = { seats: 4, monthly_usage: 80_000, usage_metric_label: 'events' };
    const out = await diff([old], [current], usage);
    assert.equal(out.decision.cost_scope, 'SUBSCRIPTION_AND_USAGE');
    assert.equal(out.decision.new_monthly_surcharges_usd, 15.5);
    assert.equal(out.decision.annual_delta_usd, 186);
    assert.equal(out.decision.required_discount_pct, 34.07);
    const metered = await diff([old], [{ ...flat, billing_unit: 'per_usage_unit', monthly_price_usd: 0.0005, usage_metric_label: 'events' }], usage);
    assert.equal(metered.summary.benchmark_new_monthly_usd, 40);
    const missing = await diff([old], [{ ...old, included_usage_limit: 50_000 }], usage);
    assert.equal(missing.decision.action, 'VERIFY_TERMS');
    assert.equal(missing.decision.new_annual_usd, null);
    const mismatch = await diff([old], [{ ...current, usage_metric_label: 'credits' }], usage);
    assert.equal(mismatch.summary.limit_cuts_count, 1); // seats only
    assert.equal(mismatch.plan_diffs[0]!.usage_limit_delta_pct, null);
    assert.equal(mismatch.decision.annual_delta_usd, null);
  });

  it('extracts actual annual totals, per-seat rates and quotas, excluding foreign dollars', async () => {
    const current = { page_text: [
      'Starter', '$120/year per workspace', '10000 API calls',
      'Team', '$19/user/month billed annually ($24/month monthly). Includes 250,000 events.',
      'Pro', 'CA$29/month per user', 'Enterprise', 'Contact sales',
    ].join('\n') };
    const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({ current }));
    assert.equal(output.decision.action, 'SAVE_BASELINE');
    const plans = output.compact_current_snapshot!;
    assert.equal(plans[0]!.annual_price_usd, 10);
    assert.equal(plans[0]!.monthly_price_usd, null);
    assert.equal(plans[0]!.included_usage_limit, 10_000);
    assert.equal(plans[1]!.annual_price_usd, 19);
    assert.equal(plans[1]!.monthly_price_usd, 24);
    assert.equal(plans[1]!.billing_unit, 'per_seat');
    assert.equal(plans.find(p => p.name === 'Pro')?.monthly_price_usd ?? null, null);
    const out = await diff(plans, plans, { target_plan_name: 'Starter', billing_cycle: 'annual' });
    assert.equal(out.decision.new_annual_usd, 120);
  });

  it('distinguishes the base fee, quota and extra quote from request-rate limits or repeated comparison headers', async () => {
    const current = { page_text: [
      'Basic', '$17per month', '2,000 screenshots per month', '40 requests per minute', '$0.009 per extra',
      'Growth', '$79per month', '10,000 screenshots per month', '80 requests per minute', '$0.006 per extra',
      'Basic', 'Growth', 'Basic', '$17/mo', 'Growth', '$79/mo',
    ].join('\n') };
    const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({ current }));
    const plans = output.compact_current_snapshot!;
    assert.equal(plans.length, 2);
    assert.equal(plans[0]!.monthly_price_usd, 17);
    assert.equal(plans[0]!.included_usage_limit, 2000);
    assert.equal(plans[0]!.usage_metric_label, 'screenshots');
    assert.deepEqual(plans[0]!.overage_quote, { usd: 0.009, units: 1 });
    assert.equal(plans[1]!.monthly_price_usd, 79);
    const benchmark = { target_plan_name: 'Basic', monthly_usage: 1800, usage_metric_label: 'screenshots' };
    assert.equal((await diff(plans, plans, benchmark)).decision.new_annual_usd, 204);
    assert.equal((await diff(plans, plans, { ...benchmark, monthly_usage: 2001 })).decision.action, 'VERIFY_TERMS');
  });

  it('separates extra block rates from email plans and refuses non-USD captures including joined currency labels', async () => {
    const current = { page_text: [
      'Free', '$0.00/mo', '100 emails/month', 'Basic', '$15.00/mo', '10,000 emails/month', 'Extra emails @ $1.80 / 1,000',
      'Pro', '$16.50/mo', '10,000 emails/month', 'Extra emails @ $1.30 / 1,000',
      'Platform', '$18/mo', '10,000 emails/month', 'Extra emails @ $1.20 / 1,000', 'Buy Now', 'Contact sales',
      'Free', 'Basic', 'Pro', 'Platform', 'Pro', '$16.50/mo',
    ].join('\n') };
    const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({ current }));
    const plans = output.compact_current_snapshot!;
    assert.deepEqual(plans.map(p => p.monthly_price_usd), [0, 15, 16.5, 18]);
    assert.deepEqual(plans.map(p => p.included_usage_limit), [100, 10000, 10000, 10000]);
    assert.deepEqual(plans[2]!.overage_quote, { usd: 1.3, units: 1000 });
    const benchmark = { target_plan_name: 'Pro', monthly_usage: 10001, usage_metric_label: 'emails' };
    assert.equal((await diff(plans, plans, benchmark)).decision.annual_delta_usd, null);
    const nonUsd = { page_text: 'Basic\nCNY399per user / annually\nFree\nCNY0forever\nFree\nBasic\nPro' };
    await assert.rejects(pricing.diff(SaasPricingDiffInputSchema.parse({ current: nonUsd })), { httpStatus: 400 });
  });

  it('tracks overage quotes independently of the base fee and never presumes linear or block billing', async () => {
    const text = (extra: string) => ({ page_text: ['Pro', '$16.50/mo', '10,000 emails/month', extra].join('\n') });
    const baseline = text('Extra emails @ $1.30 / 1,000');
    const current = text('Extra emails @ $1.80 / 1,000');
    const workload_benchmark = { target_plan_name: 'Pro', monthly_usage: 9000, usage_metric_label: 'emails' };
    const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({ baseline, current, workload_benchmark }));
    SaasPricingDiffDecisionSchema.parse(output);
    assert.equal(output.decision.action, 'REVIEW_CHANGE');
    assert.deepEqual(output.decision.reasons, ['OVERAGE_RATE_CHANGED']);
    assert.deepEqual(output.plan_diffs[0]!.overage_quote_old, { usd: 1.3, units: 1000 });
    assert.deepEqual(output.plan_diffs[0]!.overage_quote_new, { usd: 1.8, units: 1000 });
    assert.equal(output.decision.new_annual_usd, 198);
    assert.equal(output.summary.price_increases_count, 0);
    const replay = output.compact_current_snapshot!;
    assert.deepEqual(replay[0]!.overage_quote, { usd: 1.8, units: 1000 });
    const exceeded = await diff(replay, replay, { ...workload_benchmark, monthly_usage: 10001 });
    assert.equal(exceeded.decision.action, 'VERIFY_TERMS');
    assert.equal(exceeded.decision.new_annual_usd, null);
    assert.deepEqual(exceeded.decision.reasons, ['CONFIRM_OVERAGE_TERMS']);
    for (const extra of ['Extra seats @ $1.80 / 1,000', 'Extra emails @ CA$1.80 / 1,000',
      'Extra emails @ $1.80 / 1,000\nExtra emails @ $1.20 / 1,000',
      'Extra emails @ $1.80 / 1,000\nPro\n$16.50/mo\n10,000 emails/month\nExtra emails @ $1.20 / 1,000']) {
      const result = await pricing.diff(SaasPricingDiffInputSchema.parse({ current: text(extra) }));
      assert.equal(result.output.compact_current_snapshot![0]!.overage_quote, undefined);
    }
  });

  it('never mistakes partial capture for verified removal, yearly labels for monthly totals, or buckets for flat fees', async () => {
    const current = { page_text: [
      'Starter', '$100 billed annually', 'Pro', '$30 per user/month', 'Billed annually', 'Team', '$0.20 per 1,000 tokens',
    ].join('\n') };
    const { output } = await pricing.diff(SaasPricingDiffInputSchema.parse({
      baseline: { plans: [{ ...flat, name: 'Starter' }, { name: 'Free', billing_unit: 'free' }] },
      current, workload_benchmark: { target_plan_name: 'Starter', billing_cycle: 'annual' },
    }));
    assert.equal(output.verdict, 'INSUFFICIENT_EVIDENCE');
    SaasPricingDiffDecisionSchema.parse(output);
    assert.equal(output.summary.removed_plans_count, 0);
    assert.equal(output.summary.unconfirmed_plan_count, 1);
    assert.equal(output.plan_diffs.find(p => p.plan_name === 'Free')?.status, 'UNCONFIRMED');
    assert.equal(output.decision.new_annual_usd, 100);
    const plans = output.compact_current_snapshot!;
    assert.equal(plans.find(p => p.name === 'Pro')!.annual_price_usd, 30);
    assert.equal(plans.find(p => p.name === 'Team')!.billing_unit, 'tiered_hybrid');
    assert.equal(plans.find(p => p.name === 'Team')!.included_usage_limit, null);
  });

  it('preserves workload amounts, flags and a complete replay path for large multilingual plan catalogs', async () => {
    const plans = (newer: boolean) => Array.from({ length: 20 }, (_, i) => ({
      plan_id: '层'.repeat(78) + i, name: (newer ? '新' : '旧').repeat(78) + i,
      billing_unit: newer ? 'per_seat' : 'flat_workspace', monthly_price_usd: i + 1,
      included_usage_limit: newer ? 1_000 : 2_000, usage_metric_label: 'events/mo',
      key_features: newer ? Array.from({ length: 12 }, () => '额'.repeat(120)) : ['API'],
    }));
    const baseline = { plans: plans(false) }, current = { plans: plans(true) };
    const input = SaasPricingDiffInputSchema.parse({ baseline, current, workload_benchmark: { seats: 5, target_plan_id: current.plans[7]!.plan_id } });
    const { output, responseBytes } = await pricing.diff(input);
    const full = (await pricing.diff({ ...input, response_detail: 'full' })).output;
    SaasPricingDiffDecisionSchema.parse(output);
    assert.ok(responseBytes <= 12_288);
    assert.equal(output.meta.compacted, true);
    assert.equal(output.meta.snapshot_ref, '#/current/plans');
    assert.equal(full.compact_current_snapshot?.length, 20);
    assert.equal(output.plan_diffs.length, 20);
    assert.equal(output.decision.annual_delta_usd, full.decision.annual_delta_usd);
    for (const [i, row] of output.plan_diffs.entries()) {
      const original = full.plan_diffs[i]!;
      assert.equal(row.effective_workload_old_usd, original.effective_workload_old_usd);
      assert.equal(row.effective_workload_new_usd, original.effective_workload_new_usd);
      assert.deepEqual(row.signal_indexes?.map(n => output.detected_signals[n]) ?? row.flags, original.flags);
    }
    const replay = await diff(current.plans, current.plans, { target_plan_id: current.plans[7]!.plan_id });
    assert.equal(replay.decision.annual_delta_usd, 0);
  });

  it('preserves all captured tiers even when a 40-row diff requires compaction', async () => {
    const names = ['Professional', 'Individual', 'Enterprise', 'Developer', 'Growth', 'Business', 'Community', 'Ultimate',
      'Essentials', 'Starter', 'Teams', 'Pro', 'Pro+', 'Basic', 'Standard', 'Core', 'Plus', 'Personal', 'Premium', 'Hobby'];
    const page_text = names.map(name => name + '\n$12.95/month per user ($120/year)\nIncludes 999,999 API calls').join('\n');
    const baseline = { plans: names.map(name => ({ ...flat, name: '旧'.repeat(60) + name })) };
    const { output, responseBytes } = await pricing.diff(SaasPricingDiffInputSchema.parse({ baseline, current: { page_text } }));
    assert.equal(output.meta.compacted, true);
    assert.ok(responseBytes <= 12_288);
    assert.equal(output.plan_diffs.length, 40);
    assert.equal(output.compact_current_snapshot!.length, 20);
    assert.equal(output.meta.snapshot_ref, undefined);
    SaasPricingDiffDecisionSchema.parse(output);
    const replay = await diff(output.compact_current_snapshot!, output.compact_current_snapshot!, { target_plan_name: 'Pro' });
    assert.equal(replay.decision.annual_delta_usd, 0);
  });

  it('can carry a full page snapshot, invoice and every workload amount in the same compact result', async () => {
    const labels = ['Professional', 'Individual', 'Enterprise', 'Developer', 'Growth', 'Business', 'Community', 'Ultimate',
      'Essentials', 'Starter', 'Teams', 'Pro', 'Pro+', 'Basic', 'Standard', 'Core', 'Plus', 'Personal', 'Premium', 'Hobby'];
    const plans = labels.map((label, i) => ({
      name: i === 0 ? label : 'old-' + 'n'.repeat(24) + i, plan_id: 'p'.repeat(28) + i, billing_unit: 'tiered_hybrid',
      overage_quote: { usd: 123456.123456789, units: 888888888888 },
      monthly_price_usd: 999999.99, annual_price_usd: 999999.99, extra_seat_monthly_usd: 123456.78,
      included_seats: 1, included_usage_limit: 0, usage_metric_label: 'API calls',
      usage_tiers: Array.from({ length: 10 }, (_, j) => ({ through: (j + 1) * 10000, unit_usd: 11111.111119 * (j + 1) })),
    }));
    const current = {
      page_text: labels.map(name => [
        name, '$123456.123456789/mo per user ($999999.123456789/year)',
        'Minimum 999999 users and includes 999999 seats', 'Includes 999,999,999,999.9987 API calls',
        'Extra API calls @ $987654.123456789 / 999,999,999,999',
      ].join('\n')).join('\n'),
      pricing_url: 'https://example.com/' + 'n'.repeat(56),
    };
    const input = SaasPricingDiffInputSchema.parse({
      vendor_name: 'v'.repeat(78), baseline: { plans }, current,
      workload_benchmark: {
        target_plan_id: plans[0]!.plan_id, monthly_usage: 99999, usage_metric_label: 'API calls', seats: 9999,
        invoice: { side: 'baseline', base_usd: 999999999999.99, extra_seats_usd: 999999999999.99, usage_usd: Array(10).fill(999999999999.99) },
      },
    });
    const { output, responseBytes } = await pricing.diff(input);
    const full = (await pricing.diff({ ...input, response_detail: 'full' })).output;
    SaasPricingDiffDecisionSchema.parse(output);
    assert.ok(responseBytes <= 12_288 && output.meta.compacted);
    assert.equal(output.compact_current_snapshot!.length, 20);
    assert.deepEqual(output.compact_current_snapshot![0]!.overage_quote, { usd: 987654.123456789, units: 999999999999 });
    assert.deepEqual(output.plan_diffs[0]!.overage_quote_old, full.plan_diffs[0]!.overage_quote_old);
    assert.ok(output.compact_current_snapshot![0]!.observed_terms);
    const mixed = { ...output.compact_current_snapshot![0], monthly_price_usd: 1 };
    assert.equal(SaasPricingDiffInputSchema.safeParse({ baseline: { plans: [mixed] }, current }).success, false);
    assert.equal(output.invoice_check!.lines.length, 12);
    assert.deepEqual(output.invoice_check, full.invoice_check);
    assert.equal(output.plan_diffs.length, 39);
    for (const [index, row] of output.plan_diffs.entries()) {
      const unabridged = full.plan_diffs[index]!;
      assert.equal(row.status, unabridged.status);
      for (const key of ['effective_workload_old_usd', 'effective_workload_new_usd', 'effective_workload_delta_pct'] as const) {
        assert.equal(row[key] ?? output.amounts_by_plan?.[key][index] ?? null, unabridged[key]);
      }
      const flags = row.signal_indexes?.map(n => output.detected_signals[n]) ?? output.meta.status_flags?.[row.status] ?? row.flags;
      assert.deepEqual(flags, unabridged.flags);
    }
    const replay = await diff(output.compact_current_snapshot!, full.compact_current_snapshot!, { target_plan_name: 'Professional' });
    assert.equal(replay.decision.annual_delta_usd, 0);
    assert.ok(replay.plan_diffs.every(row => row.status === 'UNCHANGED'));
  });

  it('treats empty, blocked and truncated captures as failures, never as mass removal or a cacheable baseline', async () => {
    const baseline = { plans: [flat] };
    const page_text = 'This page requires JavaScript to continue.';
    await assert.rejects(pricing.diff(SaasPricingDiffInputSchema.parse({ baseline, current: { page_text } })), { httpStatus: 400 });
    let calls = 0;
    const service = new SaasPricingDiffService({
      cache: new BoundedTtlCache({ maxEntries: 4, defaultTtlMs: 60_000 }),
      pageFetcher: async url => ({
        ok: true, finalUrl: url, status: 200, contentType: 'text/plain',
        bodyText: ++calls === 1 ? page_text : 'Pro\n$32 per month', truncated: calls === 2,
      }),
    });
    const input = SaasPricingDiffInputSchema.parse({ baseline, current: { pricing_url: 'https://example.com/plans' } });
    await assert.rejects(service.diff(input), { httpStatus: 503 });
    await assert.rejects(service.diff(input), { httpStatus: 503 });
    assert.equal((await service.diff(input)).output.decision.annual_delta_usd, 24);
    assert.equal(calls, 3);
  });

  it('rejects partial, unsupported, ambiguous and cross-site pages, and keeps upstream error details private', async () => {
    const input = SaasPricingDiffInputSchema.parse({ current: { pricing_url: 'https://example.com/plans' } });
    for (const patch of [{ status: 206 }, { contentType: 'application/octet-stream' }, { contentType: '' },
      { bodyText: 'Pro\n$32 per month\n$22 per month\n$100/year' },
      { finalUrl: 'https://other.example.com/plans?token=private' },
      { finalUrl: 'http://example.com/plans' }, { finalUrl: 'invalid URL' }]) {
      const service = new SaasPricingDiffService({
        pageFetcher: async url => ({
          ok: true, finalUrl: url, status: 200, contentType: 'text/plain', bodyText: 'Pro\n$32 per month', truncated: false, ...patch,
        }),
      });
      await assert.rejects(service.diff(input), { httpStatus: 503 });
    }
    const broken = new SaasPricingDiffService({ pageFetcher: async () => { throw new Error('private upstream details'); } });
    await assert.rejects(broken.diff(input), error => error instanceof Error && !error.message.includes('private'));
  });

  it('never caches query-bearing pricing pages and strips URL parameters and fragments from returned metadata', async () => {
    let calls = 0;
    const service = new SaasPricingDiffService({
      cache: new BoundedTtlCache({ maxEntries: 4, defaultTtlMs: 60_000 }),
      pageFetcher: async url => {
        calls++;
        assert.ok(!url.includes('#'));
        return {
          ok: true, finalUrl: 'https://www.example.com/price' + (url.includes('redirect') ? '?token=private' : ''),
          status: 200, contentType: 'text/plain; charset=utf-8', bodyText: 'Pro\n$32 per month', truncated: false,
        };
      },
    });
    for (const path of ['plans?token=private#session', 'redirect']) {
      const input = SaasPricingDiffInputSchema.parse({ current: { pricing_url: 'https://example.com/' + path } });
      for (let pass = 0; pass < 2; pass++) {
        const { output } = await service.diff(input);
        assert.equal(output.meta.cache_hit, false);
        assert.equal(output.meta.current_final_url, 'https://www.example.com/price');
      }
    }
    assert.equal(calls, 4);
    const offline = await pricing.diff(SaasPricingDiffInputSchema.parse({
      current: { pricing_url: 'https://example.com/plans?token=private#session', page_text: 'Pro\n$32 per month' },
    }));
    assert.equal(offline.output.meta.current_final_url, 'https://example.com/plans');
  });
});

function offer(id: string, title: string, price: number) { return { id, title, price }; }
async function compare(items: unknown[], rest: object = {}) {
  const result = await unit.normalize(UnitPriceNormalizeInputSchema.parse({ items, ...rest }));
  UnitPriceDecisionSchema.parse(result.output.decision);
  return result.output;
}

describe('#16 landed price and fulfillment', () => {
  const checkout_filter = { product_key: 'variant-1', condition: 'new', postal_code: '12345', purchasable: true };
  const original = {
    ...offer('a', 'Milk 500ml', 1), merchant: 'Acme', shipping_cost: 4, shipping_basis: 'per_order',
    checkout: { ...checkout_filter, listing_ref: 'acme-123' },
  };
  const competitor = {
    ...offer('c', 'Milk 500ml', 4), merchant: 'Trader', checkout: { ...checkout_filter, listing_ref: 'trader-456' },
  };

  it('never lets duplicate listing order decide the winning delivery fee or package configuration', async () => {
    const purchase_target = { quantity: 1000, unit: 'ml' };
    for (const difference of [{ shipping_basis: 'per_pack' }, { shipping_cost: 1, price: 4 },
      { pack_count: 2, unit_name: 'ml', unit_quantity: 250 }]) {
      const duplicate = { ...original, id: 'duplicate', ...difference };
      for (const items of [[original, duplicate, competitor], [duplicate, original, competitor]]) {
        const out = await compare(items, { checkout_filter, purchase_target });
        assert.equal(out.decision.selected_id, null);
        assert.equal(out.decision.action, 'CHECK_UNITS');
        assert.equal(out.ranked_items.filter(r => r.notes.includes('CONFLICTING_CHECKOUT')).length, 2);
      }
    }
  });

  it('checks seller identity and exact package sizes before evaluating a match claim or shrinkflation', async () => {
    const price_match = { purchased_id: 'a', competitor_id: 'c', purchased_on: '2026-01-01', checked_on: '2026-01-02',
      policy: { window_days: 5, allowed_sellers: ['ACME', 'Trader'] } };
    const smaller = { ...competitor, unit_name: 'ml', unit_quantity: 499.999999999999 };
    for (const other of [smaller, { ...competitor, merchant: 'ACME' }]) {
      const out = await compare([original, other], { checkout_filter, price_match });
      assert.deepEqual(out.price_match_check, { status: 'INCOMPARABLE', gap_target: null });
    }
    const out = await compare([original, smaller], {
      checkout_filter, pack_history: { earlier: 'a', later: 'c', same_product: true },
    });
    assert.equal(out.pack_change?.status, 'SHRINKFLATION');
  });

  it('separates the unit winner from the cheapest whole-pack order', async () => {
    const { output } = await unit.normalize(UnitPriceNormalizeInputSchema.parse(UNIT_PRICE_NORMALIZE_SEO_METADATA.inputExample));
    assert.equal(output.summary.best_value_id, 'sku-twin-pack');
    assert.equal(output.decision.action, 'BUY_WHOLE_PACKS');
    assert.equal(output.decision.selected_id, 'sku-small-bag');
    assert.equal(output.decision.packs, 1);
    assert.equal(output.decision.total_target, 16.98);
    assert.equal(output.decision.unit_winner_differs, true);
    assert.equal(output.decision.savings_vs_runner_up_target, 7.52);
    assert.equal(output.decision.quantity_unit, 'g');
    assert.ok(Math.abs(output.decision.excess_quantity! - 40.1942775) < 1e-6);
  });

  it('compares exact rates before presentation rounding and treats exact ties as ties', async () => {
    const precise = await compare([offer('high', 'Filter 10000 count', 10.1), offer('low', 'Filter 10000 count', 10)]);
    assert.equal(precise.summary.best_value_id, 'low');
    assert.equal(precise.summary.rank_reversal_vs_sticker, false);
    assert.equal(precise.ranked_items[1]!.landed_unit_price_target, 0.00101);
    const equal = await compare([offer('lb', 'Flour 1lb', 12), offer('oz', 'Flour 8oz', 6)]);
    assert.equal(equal.decision.action, 'REVIEW_TIE');
    assert.equal(equal.decision.selected_id, null);
    assert.equal(equal.summary.rank_reversal_vs_sticker, false);
    assert.deepEqual(equal.ranked_items.map(r => r.landed_unit_rank), [1, 1]);
  });

  it('keeps very small, high-precision cross-currency values finite even after ratio comparisons', async () => {
    const item = {
      title: 'Liquid sample', price: 1.123456789012345e-10, tax_cost: 1.123456789012345e-11,
      shipping_cost: 1.123456789012345e-10, currency: 'EUR', unit_quantity: 1.123456789012345e-9, unit_name: 'fl_oz',
    };
    const out = await compare([item, { ...item, price: item.price * 2 }], { fx_rates_to_target: { EUR: 1.23456789012345e-10 } });
    assert.equal(out.summary.max_unit_savings_pct, 32.26);
    assert.equal(out.ranked_items[1]!.premium_vs_best_pct, 47.62);
  });

  it('keeps all 30 high-precision order quotes and tie IDs within the automatic response budget', async () => {
    const input = UnitPriceNormalizeInputSchema.parse({
      items: Array.from({ length: 30 }, (_, i) => ({
        id: '样'.repeat(78) + i, title: '价'.repeat(240), merchant: '店'.repeat(100),
        price: 1.23456789e-10, currency: 'EUR', unit_quantity: 0.0000123456789012, unit_name: 'fl_oz',
      })),
      purchase_target: { quantity: 100_000, unit: 'ml' }, fx_rates_to_target: { EUR: 0.01234567890123 },
    });
    const { output, responseBytes } = await unit.normalize(input);
    const full = await unit.normalize({ ...input, response_detail: 'full' });
    assert.ok(responseBytes <= 12_288 && full.responseBytes > 12_288);
    assert.equal(output.meta.compacted, true);
    assert.equal(output.meta.input_references, true);
    assert.equal(output.decision.action, 'REVIEW_TIE');
    assert.equal(output.ranked_items.length, 30);
    assert.deepEqual(output.decision.tied_ids, output.ranked_items.map(r => r.id));
    UnitPriceNormalizeDecisionSchema.parse(output);
    for (const [i, row] of output.ranked_items.entries()) {
      const original = full.output.ranked_items[i]!;
      assert.equal(row.id, '#/items/' + i + '/id');
      assert.equal(row.title, '#/items/' + i + '/title');
      assert.equal(original.id, input.items[i]!.id);
      assert.equal(row.landed_unit_price_target, original.landed_unit_price_target);
      assert.equal(row.sticker_price_target ?? output.amounts_by_rank?.sticker_price_target[i], original.sticker_price_target);
      assert.equal(row.landed_total_target ?? output.amounts_by_rank?.landed_total_target[i], original.landed_total_target);
      assert.deepEqual(row.order, original.order);
    }
  });

  it('never compares the cheapest sticker outside the active dimension', async () => {
    const x = offer('x', 'Wheat 1kg', 2);
    const a = offer('a', 'Oil 1L', 5);
    const b = offer('b', 'Oil 2L', 15);
    const unknown = await compare([x, a]);
    assert.equal(unknown.summary.best_value_id, null);
    assert.equal(unknown.summary.rank_reversal_vs_sticker, false);
    assert.equal(unknown.decision.action, 'CHECK_UNITS');
    const partial = await compare([x, a, b]);
    assert.equal(partial.summary.cheapest_sticker_id, 'x');
    assert.equal(partial.summary.rank_reversal_vs_sticker, false);
    assert.equal(partial.decision.comparable_sticker_id, 'a');
    assert.equal(partial.decision.action, 'REVIEW_EXCLUSIONS');
    assert.equal(partial.summary.best_value_id, 'a');
  });

  it('parses multipliers on either side, SI abbreviations and multilingual quantities without mixing strengths and counts', async () => {
    const out = await compare([offer('a', 'Drink 330ml x 6', 10), offer('b', '茶饮2 × 500毫升', 8), offer('c', 'Tablets 500mg 20 count', 1)]);
    assert.equal(out.ranked_items.find(r => r.id === 'a')!.total_base_quantity, 1980);
    assert.equal(out.ranked_items.find(r => r.id === 'b')!.total_base_quantity, 1000);
    assert.equal(out.ranked_items.find(r => r.id === 'c')!.dimension, 'unknown');
    assert.equal((await compare([offer('a', 'Ribbon 3m', 6), offer('b', 'Ribbon 12 in', 2)])).summary.comparable_items, 2);
    assert.equal((await compare([offer('a', 'Milk 1,5 litres', 6), offer('b', 'Milk 1,000 ml', 2)])).summary.comparable_items, 2);
  });

  it('applies pack cues exactly once and rejects conflicting amounts or dimensions', async () => {
    const counts = await compare([{ ...offer('a', 'Wipes 12-pack', 12), pack_count: 12 }, offer('b', 'Wipes 20 count', 16)]);
    assert.equal(counts.ranked_items.find(r => r.id === 'a')!.total_base_quantity, 12);
    assert.equal(counts.decision.selected_id, 'b');
    const cartons = await compare([{ ...offer('a', 'Milk case of 12', 8), unit_quantity: 100, unit_name: 'ml' }, offer('b', 'Milk 1L', 10)]);
    assert.equal(cartons.ranked_items[0]!.total_base_quantity, 1200);
    const ambiguous = await compare([offer('bad', '40 x 6kg (total 200kg)', 60), offer('maybe', 'Apples 1.5 to 2kg', 3), offer('dims', 'Paper 9 x 12 in', 12)]);
    assert.equal(ambiguous.summary.comparable_items, 0);
    assert.equal(ambiguous.decision.action, 'CHECK_UNITS');
  });

  it('rounds package count up exactly, distinguishes per-order from per-pack shipping, and includes tax per pack', async () => {
    const item = { ...offer('a', 'Wire 0.1 m', 2), shipping_cost: 5, tax_cost: 1 };
    const other = offer('b', 'Wire 0.4m', 15);
    const target = { purchase_target: { quantity: 0.3, unit: 'm' } };
    const once = await compare([item, other], target);
    assert.equal(once.decision.packs, 3);
    assert.equal(once.decision.total_target, 14);
    assert.equal(once.decision.excess_quantity, 0);
    assert.equal(once.decision.selected_id, 'a');
    const repeated = await compare([{ ...item, shipping_basis: 'per_pack' }, other], target);
    assert.equal(repeated.decision.selected_id, 'b');
    assert.equal(repeated.decision.total_target, 15);
    assert.equal(repeated.decision.savings_vs_runner_up_target, 9);
  });

  it('validates currencies, duplicate identifiers and quantity dimensions', async () => {
    const a = offer('item-2', 'Tea 6 oz', 2);
    const b = offer('b', 'Tea 250 g', 2);
    assert.equal(UnitPriceNormalizeInputSchema.safeParse({ items: [a, { ...b, id: undefined }] }).success, false);
    assert.equal(UnitPriceNormalizeInputSchema.safeParse({ items: [a, { ...b, currency: 'ABC' }] }).success, false);
    assert.equal(UnitPriceNormalizeInputSchema.safeParse({ items: [a, b], fx_rates_to_target: { USD: 1.1 } }).success, false);
    const wrongUnit = { items: [a, b], target_unit: 'kg', purchase_target: { unit: 'ml', quantity: 2 } };
    const missingFx = { items: [a, { ...b, currency: 'EUR' }] };
    for (const invalid of [wrongUnit, missingFx]) {
      assert.equal(UnitPriceNormalizeInputSchema.safeParse(invalid).success, false);
      await assert.rejects(unit.normalize(UnitPriceNormalizeInputBaseSchema.parse(invalid)), { httpStatus: 400 });
    }
  });

  it('checks the live base and date, refuses unusable FX and retains explicit rates in mixed results', async () => {
    const items = [offer('us', 'Cocoa 500g', 10), { ...offer('fr', 'Cocoa 500g', 10), currency: 'EUR' }, { ...offer('uk', 'Cocoa 500g', 10), currency: 'GBP' }];
    const input = UnitPriceNormalizeInputSchema.parse({ items, use_live_fx: true, fx_rates_to_target: { GBP: 1.21 } });
    const feed = { base: 'USD', date: '2026-12-17', rates: { EUR: 0.8, GBP: 0.7 } };
    const withFeed = (patch: object, response: object = {}) => new UnitPriceNormalizeService({
      fxFetcher: async () => ({
        ok: true, finalUrl: 'https://api.frankfurter.dev', status: 200, contentType: 'application/json', truncated: false,
        bodyText: JSON.stringify({ ...feed, ...patch }), ...response,
      }),
    }).normalize(input);
    for (const patch of [{ base: 'JPY' }, { date: '2026-02-31' }, { rates: { EUR: 0 } }, { rates: {} }]) {
      await assert.rejects(withFeed(patch), { httpStatus: 503 });
    }
    for (const response of [{ status: 206 }, { contentType: 'text/html' }, { finalUrl: 'https://other.example.com/v1' }]) {
      await assert.rejects(withFeed({}, response), { httpStatus: 503 });
    }
    const { output } = await withFeed({});
    assert.equal(output.ranked_items.find(r => r.id === 'fr')!.landed_total_target, 12.5);
    assert.equal(output.ranked_items.find(r => r.id === 'uk')!.landed_total_target, 12.1);
    assert.equal(output.ranked_items.find(r => r.id === 'uk')!.fx_source, 'caller_fx');
    assert.equal(output.ranked_items.find(r => r.id === 'fr')!.fx_source, 'live_frankfurter_ecb');
  });
});

describe('#16 ECB daily tables', () => {
  const daily = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
  const backup = 'https://api.frankfurter.dev/v2/rates?base=EUR&providers=ECB';
  const recent = new Date(Date.now() - 86400000);
  while ([0, 6].includes(recent.getUTCDay())) recent.setUTCDate(recent.getUTCDate() - 1);
  const date = recent.toISOString().slice(0, 10);
  // Public 2026-12-18 rates, moved to a recent weekday to test the live freshness guard.
  const rates = {
    USD: 1.0704, JPY: 172.87, CZK: 24.5, DKK: 7.4756, GBP: 0.83648, HUF: 365.7, PLN: 4.4383, RON: 5.3497,
    SEK: 11.283, CHF: 0.9293, ISK: 136.4, NOK: 10.7, TRY: 55.0372, AUD: 1.6548, BRL: 6.0752, CAD: 1.5453,
    CNY: 7.1757, HKD: 8.3868, IDR: 19717.36, ILS: 3.5508, INR: 98.813, KRW: 1439.74, MXN: 21.3959,
    MYR: 4.4807, NZD: 1.9989, PHP: 68.66, SGD: 1.3933, THB: 36.608, ZAR: 18.9676,
  };
  const rows = Object.entries({ EUR: 1, ...rates }).map(([quote, rate]) => ({ base: 'EUR', quote, rate, date }));
  const xml = '<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">' +
    '<gesmes:subject>Reference rates</gesmes:subject><gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>' +
    '<Cube><Cube time="' + date + '">' + Object.entries(rates).map(([currency, rate]) =>
      '<Cube currency="' + currency + '" rate="' + rate + '"/>').join('') + '</Cube></Cube></gesmes:Envelope>';
  const source = { finalUrl: daily, ok: true, status: 200, truncated: false, contentType: 'text/xml', bodyText: xml };
  const secondary = { ...source, finalUrl: backup, contentType: 'application/json; charset=utf-8', bodyText: JSON.stringify(rows) };
  const items = [offer('us', 'Coffee 1kg', 1000), { ...offer('id', 'Coffee 1kg', 18420300), currency: 'IDR' }];
  const request = (target_currency = 'USD', extra = {}) => UnitPriceNormalizeInputSchema.parse({
    items, target_currency, target_unit: 'kg', use_live_fx: true, ...extra,
  });

  it('keeps one raw EUR table for different targets and avoids the rounded USD/IDR ranking reversal', async () => {
    let calls = 0;
    const service = new UnitPriceNormalizeService({
      cache: new BoundedTtlCache({ maxEntries: 2, defaultTtlMs: 60_000 }),
      referenceFetcher: async (url, options) => {
        calls++;
        assert.equal(url, daily);
        assert.equal(options.maxRedirects, 0);
        assert.ok(options.timeoutMs! <= 2000);
        return source;
      },
    });
    const targets = ['USD', 'EUR', 'IDR'];
    const results = await Promise.all(targets.map(code => service.normalize(request(code))));
    for (const { output } of results) {
      UnitPriceNormalizeDecisionSchema.parse(output);
      assert.equal(output.meta.fx_source, 'live_ecb_reference');
      assert.match(output.meta.fx_notice!, /European Central Bank.*free.*ecb\.europa\.eu.*calculates conversions/);
      assert.equal(output.meta.fx_date, date);
      assert.equal(output.decision.selected_id, 'id');
    }
    const cached = await service.normalize(request('IDR'));
    assert.equal(cached.output.meta.cache_hit, true);
    assert.equal(cached.output.meta.fx_notice, results[0]!.output.meta.fx_notice);
    assert.equal(cached.output.ranked_items[1]!.fx_to_target, rates.IDR / rates.USD);
    assert.equal(results[0]!.output.ranked_items[0]!.landed_total_target, 999.99);
    assert.equal(results[0]!.output.ranked_items[0]!.fx_source, 'live_ecb_reference');
    const tie = await service.normalize(request('USD', { items: [
      offer('us', 'Coffee 1kg', rates.USD), { ...offer('id', 'Coffee 1kg', rates.IDR), currency: 'IDR' },
      { ...offer('eu', 'Coffee 1kg', 1), currency: 'EUR' },
    ] }));
    assert.equal(tie.output.decision.action, 'REVIEW_TIE');
    assert.deepEqual(tie.output.decision.tied_ids, ['us', 'id', 'eu']);
    const explicit = await service.normalize(request('EUR', { fx_rates_to_target: { USD: 0.8 } }));
    assert.equal(explicit.output.ranked_items[0]!.fx_source, 'caller_fx');
    assert.equal(explicit.output.ranked_items[0]!.landed_total_target, 800);
    assert.equal(calls, 1);
  });

  it('rejects broken, stale, partial or duplicate ECB evidence without silently substituting another feed', async () => {
    const damaged = [
      xml.slice(0, -10), xml.replace('European Central Bank', 'Other'), xml.replace('www.ecb.int', 'other.test'),
      xml.replace('JPY', 'USD'), xml.replace('1.0704', '0'), xml.replace(date, '2099-01-01'),
      xml.replace(date, '2003-04-01'), xml.replace(date, '2024-02-31'), '<!DOCTYPE Envelope>' + xml,
      xml.replace('<Cube currency="JPY" rate="172.87"/>', ''), xml.replace('</Cube></Cube>', '</Cube><Cube time="' + date + '"/></Cube>'),
    ];
    for (const patch of [...damaged.map(bodyText => ({ bodyText })), { status: 206 }, { truncated: true },
      { contentType: 'text/html' }, { finalUrl: 'https://example.org/eurofxref.xml' }]) {
      let calls = 0;
      const service = new UnitPriceNormalizeService({
        cache: new BoundedTtlCache({ maxEntries: 2, defaultTtlMs: 60_000 }),
        referenceFetcher: async () => ++calls === 1 ? { ...source, ...patch } : source,
      });
      await assert.rejects(service.normalize(request()), { httpStatus: 503 });
      assert.equal(calls, 1);
      assert.equal((await service.normalize(request())).output.meta.cache_hit, false);
      assert.equal(calls, 2);
    }
  });

  it('limits transient failures to one ECB-only EUR backup and never accepts a blended or mixed-day quote', async () => {
    const calls: string[] = [];
    const service = new UnitPriceNormalizeService({
      referenceFetcher: async (url, options) => {
        calls.push(url);
        assert.equal(options.maxRedirects, 0);
        if (url === daily) throw new Error('network unavailable');
        return secondary;
      },
    });
    const { output } = await service.normalize(request());
    assert.deepEqual(calls, [daily, backup]);
    assert.equal(output.meta.fx_source, 'live_frankfurter_ecb');
    assert.match(output.meta.fx_notice!, /European Central Bank.*free.*ecb\.europa\.eu/);
    assert.equal(output.meta.fx_date, date);
    assert.equal(output.ranked_items[0]!.fx_source, 'live_frankfurter_ecb');
    assert.equal(output.decision.selected_id, 'id');
    for (const patch of [{ finalUrl: backup.replace('&providers=ECB', '') }, { status: 206 }, { truncated: true },
      { bodyText: JSON.stringify([...rows, rows[1]]) }, { bodyText: JSON.stringify(rows.slice(0, -1)) },
      ...[{ date: '2000-01-01' }, { base: 'USD' }, { rate: 0 }, { rate: 1.1 }, { provider: 'OTHER' }].map(changed => ({
        bodyText: JSON.stringify([{ ...rows[0], ...changed }, ...rows.slice(1)]),
      }))]) {
      let attempts = 0;
      const broken = new UnitPriceNormalizeService({
        referenceFetcher: async () => ++attempts === 1 ? { ...source, status: 503, ok: false } : { ...secondary, ...patch },
      });
      await assert.rejects(broken.normalize(request()), { httpStatus: 503 });
      assert.equal(attempts, 2);
    }
  });
});
