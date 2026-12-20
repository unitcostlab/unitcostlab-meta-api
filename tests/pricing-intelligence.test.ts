import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoundedTtlCache } from '../src/core/cache.js';
import { SaasPricingDiffDecisionSchema } from '../src/core/decision-schemas.js';
import { SAAS_PRICING_DIFF_SEO_METADATA, SaasPricingDiffInputSchema, SaasRenewalDecisionSchema } from '../src/tools/saas-pricing-diff/schema.js';
import { SaasPricingDiffService } from '../src/tools/saas-pricing-diff/service.js';

const pricing = new SaasPricingDiffService();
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
