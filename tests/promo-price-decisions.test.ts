import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { subtractDaysFromIsoDate } from '../src/core/temporal-rules.js';
import { PROMO_PRICE_SEO_METADATA, PromoPriceComplianceInputSchema as input } from '../src/tools/promo-price-compliance/schema.js';
import { PromoPriceComplianceService } from '../src/tools/promo-price-compliance/service.js';

const rules = JSON.parse(readFileSync(new URL('../rules/promo_price_rules_2026.json', import.meta.url), 'utf8'));
const service = new PromoPriceComplianceService(rules);
const day = '2026-12-20';
const point = (date: string, price: string | number, is_promo = false) => ({ date, price, is_promo });
const base = {
  jurisdiction: 'EU_DE', promo_start_date: day, promo_price: 72, claimed_reference_price: 80, claimed_discount_pct: 10,
  history_mode: 'complete_changes', price_history: [point('2026-11-20', 80)],
};
const changes = {
  ...base, is_progressive_reduction: true, progressive_campaign_start_date: '2026-12-10',
  progressive_campaign_end_date: '2026-12-28', claimed_reference_price: 100, claimed_discount_pct: 40,
  promo_price: 60, price_history: [point('2026-11-10', 100), point('2026-12-10', 80, true)],
};

function run(body: unknown) {
  const { output, responseBytes, upstreamCostUsd } = service.evaluate(input.parse(body));
  assert.equal(upstreamCostUsd, 0);
  assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
  assert.ok(responseBytes <= 4096, 'response budget exceeded: ' + responseBytes);
  assert.equal(output.compliant_display_payload.can_advertise_price_reduction, output.release_gate.decision === 'PASS');
  assert.equal(output.release_gate.reason_codes.length === 0, output.release_gate.decision === 'PASS');
  assert.match(output.regime_summary.source_url, /^https:\/\//);
  return output;
}

describe('#7 publication and repair', () => {
  it('blocks a stale landing discount even when the ad is accurate and repairs it in one check', () => {
    const landing_snapshot = { actual_price: '72.00', currency: 'EUR', displayed_reference_price: 100, displayed_discount_pct: 28 };
    const body = { ...base, landing_snapshot };
    const out = run(body);
    assert.equal(out.release_gate.decision, 'BLOCK');
    assert.ok(out.release_gate.reason_codes.includes('LANDING_CLAIM_BLOCKED'));
    assert.equal(out.landing_audit?.ad_decision, 'PASS');
    assert.ok(out.landing_audit?.release_gate.reason_codes.includes('CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION'));
    assert.equal(out.price_math.claimed_discount_pct, 10);
    assert.deepEqual(out.landing_audit?.keep_price_patch, {
      actual_price: 72, currency: 'EUR', displayed_reference_price: 80, displayed_discount_pct: 10, displayed_discount_amount: 8,
    });
    const fixed = run({ ...body, landing_snapshot: out.landing_audit!.keep_price_patch });
    assert.equal(fixed.landing_audit?.release_gate.decision, 'PASS');
    assert.equal(fixed.release_gate.decision, 'PASS');
    const opposite = run({ ...body, claimed_discount_pct: 10.01, landing_snapshot: out.landing_audit!.keep_price_patch });
    assert.equal(opposite.landing_audit?.ad_decision, 'BLOCK');
    assert.equal(opposite.landing_audit?.release_gate.decision, 'PASS');
    assert.equal(opposite.release_gate.decision, 'BLOCK');
    assert.equal(opposite.compliant_display_payload.keep_discount_patch, undefined);
    const cent = run({ ...body, landing_snapshot: { ...out.landing_audit!.keep_price_patch, displayed_discount_amount: '8.01' } });
    assert.ok(cent.landing_audit?.release_gate.reason_codes.includes('CJEU_ALDI_SUD_AMOUNT_OVERSTATEMENT'));
  });

  it('never infers the landing reference from the ad or prices a different offer against the same history', () => {
    const body = { ...base, landing_snapshot: { actual_price: 72, currency: 'EUR', displayed_discount_pct: 10 } };
    const out = run(body);
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.ok(out.landing_audit?.release_gate.reason_codes.includes('PRIOR_PRICE_DISCLOSURE_REQUIRED'));
    for (const [key, value, code] of [['currency', 'USD', 'LANDING_CURRENCY_MISMATCH'], ['actual_price', 72.01, 'LANDING_PRICE_MISMATCH']] as const) {
      const mismatch = run({ ...body, landing_snapshot: { ...body.landing_snapshot, [key]: value } });
      assert.equal(mismatch.release_gate.decision, 'BLOCK');
      assert.ok(mismatch.landing_audit?.release_gate.reason_codes.includes(code));
      assert.equal(mismatch.landing_audit?.keep_price_patch, undefined);
    }
    for (const bad of [{ actual_price: 72.001 }, { displayed_discount_pct: 10.001 }, { currency: undefined },
      { displayed_reference_price: 80.001 }, { displayed_discount_amount: 8.001 }, { sku: 'other' }]) {
      assert.equal(input.safeParse({ ...body, landing_snapshot: { ...body.landing_snapshot, ...bad } }).success, false);
    }
    const sparse = run({ ...body, history_mode: 'observations' });
    assert.equal(sparse.release_gate.decision, 'REVIEW');
    assert.equal(sparse.landing_audit?.keep_price_patch, undefined);
  });

  it('turns a blocked €100/28% display into two independently runnable corrections and a conditional date', () => {
    const body = PROMO_PRICE_SEO_METADATA.inputExample;
    const result = run(body);
    const display = result.compliant_display_payload;
    assert.equal(result.release_gate.decision, 'BLOCK');
    assert.deepEqual(display.keep_price_patch, { claimed_reference_price: 80, claimed_discount_pct: 10, claimed_discount_amount: 8 });
    assert.deepEqual(display.keep_discount_patch, {
      promo_price: 57.60, claimed_reference_price: 80, claimed_discount_pct: 28, claimed_discount_amount: 22.40,
    });
    for (const patch of [display.keep_price_patch, display.keep_discount_patch]) {
      assert.equal(run({ ...body, ...patch }).release_gate.decision, 'PASS');
    }
    assert.deepEqual(display.recheck_if_price_unchanged, { price: 100, on: '2027-01-09', projected_prior_low: 100 });
    assert.equal(run({ ...body, promo_start_date: '2027-01-08' }).release_gate.decision, 'BLOCK');
    assert.equal(run({ ...body, promo_start_date: '2027-01-09' }).release_gate.decision, 'PASS');
  });

  it('uses the last low day, skips intervening lower values and declines projections when low persists', () => {
    const request = { ...base, claimed_reference_price: 90, claimed_discount_pct: 20,
      price_history: [point('2026-11-16', 80), point('2026-11-22', 85), point('2026-11-26', 80),
        point('2026-12-01', 87), point('2026-12-05', 90), point('2026-12-10', 100)] };
    const out = run(request);
    assert.equal(out.compliant_display_payload.recheck_if_price_unchanged?.on, '2027-01-04');
    assert.equal(run({ ...request, promo_start_date: '2027-01-04' }).release_gate.decision, 'PASS');
    assert.equal(run({ ...base, promo_price: 81 }).compliant_display_payload.recheck_if_price_unchanged, undefined);
  });

  it('blocks one-cent and fractional-percent overclaims without rounding a repeating cap upward', () => {
    for (const over of [{ claimed_reference_price: 80.01 }, { claimed_reference_price: 79.99 },
      { claimed_discount_amount: 8.01 }, { claimed_discount_pct: 10.01 }]) {
      assert.equal(run({ ...base, ...over }).release_gate.decision, 'BLOCK');
    }
    const period = run({ ...base, promo_price: '1.00', claimed_reference_price: '3.00', claimed_discount_pct: 66.67,
      price_history: [point('2026-11-20', '3.00')] });
    assert.equal(period.price_math.max_legal_discount_pct, 66.66);
    assert.equal(period.price_math.discount_pct_overstatement, 0.01);
    assert.equal(period.compliant_display_payload.keep_discount_patch?.promo_price, 0.99);
    assert.equal(period.release_gate.decision, 'BLOCK');
    assert.equal(run({ ...base, claimed_discount_pct: 100 }).compliant_display_payload.keep_discount_patch, undefined);
  });

  it('matches an independent integer oracle and replays corrections across monetary boundaries', () => {
    for (const cents of [2, 3, 7, 29, 101, 999, 10_001, 2_000_001, 999_999_999, 1_000_000_000]) {
      for (const price of [1, Math.floor(cents / 2), cents - 1]) {
        const body = { ...base, promo_price: price / 100, claimed_reference_price: cents / 100,
          claimed_discount_pct: 100, price_history: [point('2026-11-20', cents / 100)] };
        const result = run(body);
        const expected = Number((BigInt(cents) - BigInt(price)) * 10_000n / BigInt(cents)) / 100;
        assert.equal(result.price_math.max_legal_discount_pct, expected);
        assert.equal(run({ ...body, ...result.compliant_display_payload.keep_price_patch }).release_gate.decision, 'PASS');
      }
    }
  });

  it('refuses to publish a missing prior price, and exposes an applicable patch when evidence is complete', () => {
    const request = { ...base, claimed_reference_price: undefined };
    const out = run(request);
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.ok(out.release_gate.reason_codes.includes('PRIOR_PRICE_DISCLOSURE_REQUIRED'));
    assert.equal(run({ ...request, ...out.compliant_display_payload.keep_price_patch }).release_gate.decision, 'PASS');
    assert.equal(out.compliant_display_payload.recheck_if_price_unchanged, undefined);
  });

  it('separates impossible arithmetic from evidence gaps and requests review of inconsistent lower claims', () => {
    for (const extra of [{ claimed_reference_price: 50 }, { claimed_discount_pct: 95 }, { claimed_discount_amount: 50 }]) {
      const out = run({ ...base, price_history: [], ...extra });
      assert.equal(out.release_gate.decision, 'BLOCK');
      assert.ok(out.release_gate.reason_codes.includes('CLAIMED_DISCOUNT_MATH_MISMATCH'));
    }
    const body = { ...base, claimed_discount_pct: 3, claimed_discount_amount: 2 };
    const out = run(body);
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.ok(out.release_gate.reason_codes.includes('CLAIMED_SAVINGS_INCONSISTENT'));
    assert.equal(run({ ...body, ...out.compliant_display_payload.keep_price_patch }).release_gate.decision, 'PASS');
    const fractional = { ...base, promo_price: 2, claimed_reference_price: 3, price_history: [point('2026-10-01', 3)] };
    for (const claimed_discount_pct of [33, 33.3, 33.33]) {
      assert.equal(run({ ...fractional, claimed_discount_pct }).release_gate.decision, 'PASS');
    }
  });

  it('rejects excess money precision, malformed strings, contradictory changes and misspelled identity fields', () => {
    for (const bad of ['1e2', ' 1', '', '12.', '+1', '-1', '10000001', '7.001', '0', 'NaN', 1.00001]) {
      assert.equal(input.safeParse({ ...base, promo_price: bad }).success, false, String(bad));
    }
    for (const bad of [
      { currency: 'ZZZ' }, { currency: 'JPY', promo_price: 72.01 }, { claimed_discount_pct: 10.001 },
      { sku: '\ud83d' }, { channel_id: '\ud83d' },
      { claimed_reference_price: 80.001 }, { price_history: [point(day, 72.01), point(day, 72)] },
      { price_history: [{ date: day, price: 1, sku: 'A' }] }, { product_sku: 'A' },
      { price_history: [{ date: day, price: 1, skuu: 'A' }] },
      { price_history: new Array(201).fill(point(day, 3)) }, { progressive_campaign_end_date: '2026-10-01' },
      { disclosed_former_price_date: day },
    ]) assert.equal(input.safeParse({ ...base, ...bad }).success, false);
    const kwd = run({ ...base, currency: 'KWD', promo_price: '71.999', claimed_reference_price: '80.000',
      claimed_discount_amount: '8.001', price_history: [point('2026-11-20', '80.000')] });
    assert.equal(kwd.price_math.max_legal_discount_amount, 8.001);
    assert.equal(kwd.release_gate.decision, 'PASS');
  });
});

describe('#7 price evidence', () => {
  it('separates marketplace sellers sharing the same SKU, channel, currency and effective date', () => {
    const target = { seller_id: 'M-9', sku: 'ring-7', channel_id: 'marketplace', currency: 'EUR' };
    const history = [
      { ...target, ...point('2026-11-20', 80) },
      { ...target, ...point('2026-11-20', 20), seller_id: 'm-9' },
    ];
    const body = { ...base, ...target, price_history: history };
    const out = run(body);
    assert.equal(out.release_gate.decision, 'PASS');
    assert.equal(out.channel_audit.seller_id, target.seller_id);
    assert.equal(out.channel_audit.ignored_other_seller_points, 1);
    assert.equal(out.price_math.statutory_prior_lowest_price, 80);
    assert.equal(run({ ...body, seller_id: 'm-9' }).release_gate.decision, 'BLOCK');
    assert.equal(input.safeParse({ ...body, seller_id: undefined }).success, false);
    const unclear = run({ ...body, price_history: [...history, { ...target, ...point('2026-12-02', 30), seller_id: undefined }] });
    assert.equal(unclear.release_gate.decision, 'REVIEW');
    assert.equal(unclear.channel_audit.ambiguous_points, 1);
    assert.equal(unclear.compliant_display_payload.keep_price_patch, undefined);
    assert.equal(run({ ...base, seller_id: 'M-9' }).release_gate.decision, 'PASS');
  });

  it('isolates SKU, currency, channel and date. A change before the window can carry into it', () => {
    const scope = { sku: 'A', channel_id: 'shop', currency: 'EUR' };
    const history = [
      { ...scope, date: '2026-11-18', price: 80 }, { ...scope, date: '2026-11-22', price: 100 },
      { ...scope, date: day, price: 2 }, { ...scope, date: '2026-12-21', price: 1 },
      { ...scope, date: '2026-12-02', price: 3, channel_id: 'store' },
      { ...scope, date: '2026-12-03', price: 4, sku: 'a' },
      { ...scope, date: '2026-12-04', price: 5, currency: 'USD' },
    ];
    const out = run({ ...base, ...scope, price_history: history.reverse() });
    assert.equal(out.release_gate.decision, 'PASS');
    assert.equal(out.price_math.statutory_prior_lowest_date, '2026-11-20');
    assert.equal(out.channel_audit.carried_from, '2026-11-18');
    assert.equal(out.channel_audit.covered_days, 30);
    assert.equal(out.channel_audit.ignored_other_currency_points, 1);
    assert.equal(out.channel_audit.ignored_other_channel_points, 1);
    assert.equal(out.channel_audit.ignored_other_sku_points, 1);
    const unknown = run({ ...base, ...scope, price_history: [...history, point('2026-11-21', 1)] });
    assert.equal(unknown.channel_audit.ambiguous_points, 1);
    assert.equal(unknown.release_gate.decision, 'REVIEW');
    assert.equal(unknown.compliant_display_payload.recommended_reference_price, null);
  });

  it('requires evidence through yesterday. Sparse samples refute inflated claims but cannot approve a correct-looking claim', () => {
    for (const extra of [{ history_mode: 'observations' }, { price_history: [] },
      { price_history: [point('2026-11-21', 80)] }, { as_of_date: '2026-12-15', price_history: [
        point('2026-11-20', 80), point('2026-12-18', 50)] }]) {
      const out = run({ ...base, ...extra });
      assert.equal(out.release_gate.decision, 'REVIEW');
      assert.equal(out.verdict, 'INSUFFICIENT_HISTORY');
      assert.equal(out.channel_audit.history_complete, false);
      assert.equal(out.compliant_display_payload.keep_price_patch, undefined);
    }
    assert.equal(run({ ...base, as_of_date: '2026-12-15' }).channel_audit.first_missing_date, '2026-12-16');
    assert.equal(run({ ...base, history_mode: 'observations', claimed_reference_price: 90 }).release_gate.decision, 'BLOCK');
  });

  it('uses distinct calendar days including leap day, counts duplicates once, and does not extrapolate observations', () => {
    const leap = '2024-03-01';
    const days = Array.from({ length: 30 }, (_, i) => point(subtractDaysFromIsoDate(leap, i + 1), 100));
    const body = { ...base, promo_start_date: leap, history_mode: 'daily_lows',
      price_history: [...days, point('2024-02-29', 80), point('2024-01-30', 1)] };
    const out = run(body);
    assert.equal(out.release_gate.decision, 'PASS');
    assert.equal(out.channel_audit.window_start_date, '2024-01-31');
    assert.equal(out.channel_audit.covered_days, 30);
    assert.equal(out.price_math.statutory_prior_lowest_price, 80);
    const missing = run({ ...body, price_history: body.price_history.filter(row => row.date !== '2024-02-12') });
    assert.equal(missing.channel_audit.first_missing_date, '2024-02-12');
    assert.equal(missing.release_gate.decision, 'REVIEW');
  });

  it('excludes true private, out-of-scope and pre-act cases without granting approval, but screens public coupons', () => {
    for (const extra of [
      { product_type: 'service' }, { offer_type: 'rrp_comparison' }, { is_personalized_or_loyalty_only: true },
      { product_type: 'perishable_goods', expiry_clearance_disclosed: true }, { as_of_date: '2022-05-27' },
      { promo_start_date: '2022-05-27', as_of_date: day },
    ]) {
      const out = run({ ...base, ...extra });
      assert.equal(out.release_gate.decision, 'REVIEW');
      assert.equal(out.verdict, 'EXEMPT_OR_OUT_OF_SCOPE');
      assert.equal(out.price_math.statutory_prior_lowest_price, null);
      assert.equal(out.compliant_display_payload.recommended_reference_price, null);
    }
    for (const extra of [{ offer_type: 'sitewide_promo_code', is_personalized_or_loyalty_only: true },
      { product_type: 'perishable_goods', expiry_clearance_disclosed: false }]) {
      assert.equal(run({ ...base, ...extra, claimed_discount_pct: 40 }).release_gate.decision, 'BLOCK');
    }
  });
});

describe('#7 national variations', () => {
  it('distinguishes a defined French period, rolling PL/ES rules, and an interrupted German campaign', () => {
    for (const country of ['EU_DE', 'EU_FR', 'EU_NL', 'EU_IT', 'EU_BE']) {
      const out = run({ ...changes, jurisdiction: country });
      assert.equal(out.release_gate.decision, 'PASS', country);
      assert.equal(out.price_math.statutory_prior_lowest_price, 100);
    }
    const fr = run({ ...changes, jurisdiction: 'EU_FR', progressive_campaign_end_date: undefined });
    assert.equal(fr.release_gate.decision, 'REVIEW');
    assert.equal(fr.price_math.statutory_prior_lowest_price, 80);
    assert.equal(fr.compliant_display_payload.keep_price_patch, undefined);
    for (const country of ['EU_PL', 'EU_ES']) {
      const out = run({ ...changes, jurisdiction: country });
      assert.equal(out.release_gate.decision, 'BLOCK', country);
      assert.equal(out.price_math.statutory_prior_lowest_price, 80);
      assert.equal(run({ ...changes, jurisdiction: country, ...out.compliant_display_payload.keep_price_patch }).release_gate.decision, 'PASS');
    }
    const breakChain = run({ ...changes, price_history: [...changes.price_history, point('2026-12-15', 90, true)] });
    assert.equal(breakChain.release_gate.decision, 'BLOCK');
    assert.equal(breakChain.price_math.statutory_prior_lowest_price, 80);
    assert.ok(breakChain.findings.some(f => f.code === 'PROGRESSIVE_CHAIN_BROKEN'));
    assert.equal(run({ ...changes, history_mode: 'observations' }).release_gate.decision, 'REVIEW');
    assert.equal(run({ ...changes, jurisdiction: 'EU_GENERIC' }).release_gate.decision, 'REVIEW');
  });

  it('ends BE eligibility at 30 days and NL at three calendar months', () => {
    for (const [country, start, last, next] of [
      ['EU_BE', '2026-11-20', '2026-12-19', '2026-12-20'],
      ['EU_NL', '2026-09-20', '2026-12-19', '2026-12-20'],
    ]) {
      const body = { ...changes, jurisdiction: country, progressive_campaign_start_date: start,
        price_history: [point('2026-07-01', 100), point(start!, 80, true)] };
      assert.equal(run({ ...body, promo_start_date: last }).release_gate.decision, 'PASS');
      const expired = run({ ...body, promo_start_date: next });
      assert.equal(expired.release_gate.decision, 'BLOCK');
      assert.ok(expired.findings.some(f => f.code === 'PROGRESSIVE_LIMIT_EXPIRED'));
    }
  });

  it('rechecks a proposed price change against the anchor it would actually activate', () => {
    const body = { ...changes, promo_price: 60, claimed_discount_pct: 50, price_history: [
      point('2026-11-10', 100), point('2026-12-10', 65, true), point('2026-12-15', 60, true),
    ] };
    const result = run(body);
    assert.equal(result.release_gate.decision, 'BLOCK');
    const patch = result.compliant_display_payload.keep_discount_patch;
    assert.equal(patch?.promo_price, 50);
    assert.equal(patch?.claimed_reference_price, 100);
    assert.equal(run({ ...body, ...patch }).release_gate.decision, 'PASS');
    const impossible = run({ ...body, claimed_discount_pct: 10 });
    assert.equal(impossible.compliant_display_payload.keep_discount_patch, undefined);
  });

  it('screens short-history goods since launch, preserves Belgium’s seven-day threshold and excludes pre-launch data', () => {
    for (const jurisdiction of ['EU_NL', 'EU_IT', 'EU_PL', 'EU_BE']) {
      const out = run({ ...base, jurisdiction, product_launch_date: '2026-12-13',
        price_history: [point('2026-11-24', 34), point('2026-12-13', 80)] });
      assert.equal(out.release_gate.decision, 'PASS', jurisdiction);
      assert.equal(out.channel_audit.required_days, 7);
      assert.equal(out.price_math.statutory_prior_lowest_price, 80);
      assert.match(out.compliant_display_payload.copy_guidance, /7-day low/);
    }
    const recent = { ...base, product_launch_date: '2026-12-14', price_history: [point('2026-12-14', 80)] };
    for (const jurisdiction of ['EU_GENERIC', 'EU_DE', 'EU_BE']) {
      assert.equal(run({ ...recent, jurisdiction }).release_gate.decision, 'REVIEW');
    }
  });

  it('uses the pre-reduction PL perishable price and excludes only identified ES food-waste markdowns', () => {
    const rows = [point('2026-11-20', 80), point('2026-11-25', 10), point('2026-12-15', 80)];
    const body = { ...base, product_type: 'perishable_goods', price_history: rows };
    const pl = run({ ...body, jurisdiction: 'EU_PL' });
    assert.equal(pl.price_math.basis, 'BEFORE_FIRST_REDUCTION');
    assert.equal(pl.channel_audit.window_start_date, '2026-12-19');
    assert.equal(pl.compliant_display_payload.recommended_reference_price, 80);
    assert.equal(pl.release_gate.decision, 'PASS');
    assert.equal(run({ ...body, jurisdiction: 'EU_ES' }).release_gate.decision, 'BLOCK');
    const marked = rows.map(row => ({ ...row, is_expiry_clearance: row.price === 10 }));
    assert.equal(run({ ...body, jurisdiction: 'EU_ES', price_history: marked }).release_gate.decision, 'PASS');
  });

  it('treats UK/US windows as evidence screens, never EU low-price caps, and catches inconsistent savings', () => {
    for (const jurisdiction of ['US_FEDERAL', 'US_NY', 'UK', 'US_CA']) {
      const body = { ...base, jurisdiction, price_history: [point('2026-09-01', 80), point('2026-12-18', 60)] };
      const out = run(body);
      assert.equal(out.release_gate.decision, 'REVIEW');
      assert.equal(out.price_math.statutory_prior_lowest_price, null);
      assert.equal(out.price_math.max_legal_discount_pct, null);
      assert.equal(out.compliant_display_payload.recommended_reference_price, null);
      assert.equal(out.reference_audit?.observed_low, 60);
      assert.equal(out.reference_audit?.discount_pct_from_claimed_price, 10);
      assert.equal(run({ ...body, claimed_discount_amount: 8.01 }).release_gate.decision, 'BLOCK');
      assert.equal(run({ ...body, claimed_reference_price: 60 }).release_gate.decision, 'BLOCK');
    }
  });

  it('uses calendar months including end-of-month clamping and separates local-market proof from a channel observation', () => {
    const ca = { ...base, jurisdiction: 'US_CA', currency: 'USD', history_mode: 'observations',
      price_history: [point('2026-09-20', 80), point('2026-10-23', 70)] };
    const out = run(ca);
    assert.equal(out.channel_audit.window_start_date, '2026-09-20');
    assert.equal(out.regime_summary.lookback_days, 91);
    assert.equal(out.reference_audit?.matching_days, 1);
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.equal(run({ ...ca, promo_start_date: '2024-05-31' }).channel_audit.window_start_date, '2024-02-29');
    const old = run({ ...ca, promo_start_date: '2026-12-25', disclosed_former_price_date: '2026-09-20' });
    assert.equal(old.reference_audit?.disclosed_date_match, true);
    assert.equal(old.release_gate.decision, 'REVIEW');
    assert.ok(!old.findings.some(f => f.code === 'US_CA_17501_INFLATED_FORMER_PRICE'));
    const changeLog = { ...ca, history_mode: 'complete_changes', disclosed_former_price_date: '2026-09-10',
      price_history: [point('2026-09-01', 80), point('2026-09-15', 75)] };
    assert.equal(run(changeLog).reference_audit?.disclosed_date_match, true);
    assert.equal(run({ ...changeLog, as_of_date: '2026-09-09' }).reference_audit?.disclosed_date_match, false);
  });

  it('keeps the FTC subscription rule effective date, review period and vacatur separate', () => {
    for (const [as_of_date, expected] of [
      ['2025-01-13', 'UPCOMING'], ['2025-01-14', 'ACTIVE'], ['2025-07-07', 'ACTIVE'], ['2025-07-08', 'VACATED_OR_REPEALED'],
    ]) {
      const alert = run({ ...base, jurisdiction: 'US_FEDERAL', offer_type: 'subscription_intro', as_of_date }).temporal_alerts[0];
      assert.equal(alert?.status, expected);
      assert.equal(Boolean(alert?.superseded_by), expected === 'VACATED_OR_REPEALED');
    }
  });

  it('keeps a multi-issue response within the public byte budget without dropping material errors', () => {
    const scope = { channel_id: '商'.repeat(80), sku: '品'.repeat(80) };
    const out = run({ ...changes, ...scope, jurisdiction: 'EU_NL', product_type: 'perishable_goods',
      history_mode: 'observations', product_launch_date: '2026-12-09', promo_price: 9999999.99,
      claimed_reference_price: 10_000_000, claimed_discount_pct: 99.99, claimed_discount_amount: 9999999.99,
      price_history: [
        { ...scope, ...point('2026-12-09', 100) }, { ...scope, ...point('2026-12-10', 80, true) },
        { ...scope, ...point('2026-12-11', 1), channel_id: 'other' }, point('2026-12-17', 2),
      ] });
    for (const code of ['EU_OMNIBUS_PRIOR_PRICE_MISMATCH', 'CJEU_ALDI_SUD_AMOUNT_OVERSTATEMENT',
      'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION', 'AMBIGUOUS_PRICE_IDENTITY']) {
      assert.ok(out.release_gate.reason_codes.includes(code), code);
      assert.ok(out.findings.some(f => f.code === code), code);
    }
  });

  it('preserves release decisions, audit and corrections if a longer rule citation exceeds the byte budget', () => {
    const body = input.parse(PROMO_PRICE_SEO_METADATA.inputExample);
    const ordinary = run(body);
    const copy = structuredClone(rules);
    // Simulate a rule edition carrying longer linked source labels without changing the prices or logic.
    copy.jurisdictions.EU_DE.name += ' Price Indication Regulation'.repeat(58);
    const { responseBytes, output } = new PromoPriceComplianceService(copy).evaluate(body);
    assert.ok(responseBytes <= 4096, 'response budget exceeded: ' + responseBytes);
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
    assert.deepEqual(output.release_gate, ordinary.release_gate);
    assert.deepEqual(output.compliant_display_payload, ordinary.compliant_display_payload);
    assert.deepEqual(output.channel_audit, ordinary.channel_audit);
    assert.deepEqual(output.price_math, ordinary.price_math);
    assert.equal(output.findings_summary?.total, ordinary.findings.length);
    assert.ok(output.findings_summary?.omitted_codes.includes('CROSS_CHANNEL_PRICES_ISOLATED'));
    for (const code of ordinary.release_gate.reason_codes) assert.ok(output.findings.some(f => f.code === code));
  });
});
