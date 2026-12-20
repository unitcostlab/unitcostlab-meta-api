import assert from 'node:assert/strict';
import { after, it } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { loadConfig } from '../src/config.js';
import type { SaasPricingDiffOutput } from '../src/tools/saas-pricing-diff/schema.js';
import type { JobBoardVerifyOutput } from '../src/tools/job-board-verify/schema.js';

const config = loadConfig();
let upstream = 0;
const offline = async (): Promise<never> => { upstream++; throw new Error('Unexpected upstream call'); };
const runtime = createAppRuntime({
  configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    auth: { ...config.auth, required: true }, x402: { ...config.x402, enabled: false } },
  saasPricingPageFetcher: offline, atsBoardFetcher: offline,
});
assert.equal(runtime.config.ledgerDbPath, ':memory:');
const accounts = new Map([13, 14].map(n => [n,
  runtime.creditLedger.createAccount({ label: 'g07-local-' + n, initialCredits: 500 }).rawKey]));
const app = createHttpApp(runtime);
after(() => { runtime.close(); assert.equal(upstream, 0); });
const tools = {
  13: ['saas-pricing-diff', 5], 14: ['job-board-verify', 6],
} as const;
type Reports = { 13: SaasPricingDiffOutput; 14: JobBoardVerifyOutput };
async function check<N extends keyof Reports>(id: N, input: object, error?: string, maxBytes = 3072,
  key = accounts.get(id)!): Promise<Reports[N]> {
  const balance = () => runtime.creditLedger.getBalanceByRawKey(key).creditsRemaining;
  const before = balance();
  const [slug, credits] = tools[id];
  const response = await app.request('/v1/' + slug, {
    method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  const raw = await response.text();
  assert.equal(response.status, error ? 400 : 200, raw.slice(0, 500));
  assert.equal(before - balance(), error ? 0 : credits, slug);
  const data = JSON.parse(raw);
  if (error) assert.equal(data.error, error, raw.slice(0, 300));
  else {
    assert.equal(response.headers.get('x-upstream-cost-usd'), '0.000000');
    assert.ok(Buffer.byteLength(raw) <= maxBytes, slug + ' bytes ' + Buffer.byteLength(raw));
  }
  return data;
}

const at = '2026-12-20T12:00:00Z';
const timestamp = (v: string) => Date.parse(v) / 1000;
const json = JSON.stringify;
function billing(current: boolean, duration: 'once' | 'forever' | 'repeating' = 'once') {
  const start = timestamp(current ? '2026-12-20' : '2026-11-20');
  const end = timestamp(current ? '2027-01-20' : '2026-12-20');
  const unit = current ? 1100 : 1000;
  const line = { id: 'il_' + start, amount: unit * 10, quantity: 10, currency: 'usd', proration: false, period: { start, end },
    price: { type: 'recurring', id: 'price_' + unit, currency: 'usd', billing_scheme: 'per_unit',
      unit_amount: unit, product: 'prod_a', recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } },
    discount_amounts: current ? [{ amount: 2200, discount: 'di_x' }] : [] };
  const setup = { id: 'il_setup', type: 'invoiceitem', price: null, amount: 500, quantity: 1, currency: 'usd',
    proration: false, period: { start, end }, discount_amounts: [] };
  return {
    id: 'in_' + start, object: 'invoice', customer: 'deidentified_customer', subscription: 'sub_a',
    status: current ? 'draft' : 'paid', created: start, currency: 'usd', tax: 0,
    subtotal: current ? 11500 : 10000, total: current ? 9300 : 10000,
    discounts: current ? [{ id: 'di_x', start, end: duration === 'repeating' ? timestamp('2027-02-20') : null,
      coupon: { duration, percent_off: 20 } }] : [], lines: { has_more: false, data: current ? [line, setup] : [line] },
  };
}
const renewal = (current: object, baseline: object = billing(false)) => ({
  as_of_at: at, baseline: { stripe_invoice_json: json(baseline) }, current: { stripe_invoice_json: json(current) },
});

const customerBill = [
  'Invoice number INV-01', 'Date of issue November 20, 2026', 'Vendor: Cloud Co', 'Account: workspace-1',
  'Subscription: s-1', 'Service period: 2026-11-20 – 2026-12-20', 'Description Qty Unit price Amount',
  'Team (monthly) 10 $10.00 $100.00', 'Subtotal $100.00', 'Tax $0.00', 'Amount paid $100.00 USD',
].join('\n');
const notice = [
  'Renewal notice #R-02', 'Issued: 2026-12-20', 'Seller: Cloud Co', 'Account: workspace-1', 'Subscription: s-1',
  'Renews on December 20, 2026', 'Team — 10 seats × $11.00/month $110.00', 'Setup fee $5.00',
  'Subtotal $115.00', 'Discount: 20% off first month -$22.00', 'Tax $0.00', 'Amount due $93.00 USD',
].join('\n');
const receiptPair = (text = notice) => ({ as_of_at: at, baseline: { billing_text: customerBill }, current: { billing_text: text } });
const proRata = 'Overage: $2 per 1,000 emails, prorated';
const started = 'Overage: $2 per started block of 1,000 emails';
const usageBill = (volume = '11,001', charge = '4.00') => {
  const fields = ['Pro $20.00/month', 'Includes 10,000 emails/month', 'Actual usage: ' + volume + ' emails'];
  const paid = [...customerBill.split('\n').slice(0, 6), ...fields, proRata, 'Overage charge: $2.00',
    'Subtotal $22.00', 'Tax $0.00', 'Amount paid $22.00 USD'];
  const renewal = [...notice.split('\n').slice(0, 6), ...fields, started, 'Overage charge: $' + charge,
    'Subtotal $' + (20 + Number(charge)), 'Tax $0.00', 'Amount due $' + (20 + Number(charge)) + ' USD'];
  return { as_of_at: at, baseline: { billing_text: paid.join('\n') }, current: { billing_text: renewal.join('\n') } };
};
const tariff = (terms: string, sent = '') => ({ page_text: [
  'Pro', '$20/mo', '10,000 emails/month', terms, sent,
].join('\n') });
function meterAccount(label: string) {
  assert.equal(runtime.config.ledgerDbPath, ':memory:');
  const { rawKey } = runtime.creditLedger.createAccount({ label: 'g07-usage-' + label, initialCredits: 200 });
  return (input: object, error?: string) => check(13, input, error, 3072, rawKey);
}
it('#13 original usage invoice and renewal email reproduce the 11,000/11,001 boundary without manual terms', async () => {
  const compare = meterAccount('invoice');
  const result = await compare(usageBill());
  assert.equal(result.meta.current_source, 'text');
  assert.equal(result.decision.action, 'NEGOTIATE');
  assert.equal(result.decision.monthly_usage, 11001);
  assert.deepEqual([result.decision.old_annual_usd, result.decision.new_annual_usd, result.decision.annual_delta_usd], [264, 288, 24]);
  assert.equal(result.decision.break_even_monthly_usage, 11000);
  assert.equal(result.decision.required_discount_pct, 8.34);
  assert.equal(result.decision.new_billed_blocks, 2);
  assert.equal(result.invoice_check?.status, 'MATCH');
  assert.equal(result.invoice_check?.side, 'current');
  assert.ok(result.detected_signals.includes('OVERAGE_BILLING_CHANGED'));
  const edge = await compare(usageBill('11,000', '2.00'));
  assert.equal(edge.decision.new_billed_blocks, 1);
  assert.equal(edge.decision.new_annual_usd, 264);
  assert.equal(edge.decision.annual_delta_usd, 0);
  assert.equal(edge.decision.action, 'REVIEW_CHANGE');
  const { baseline, current } = usageBill();
  const termsOnly = current.billing_text.split('\n').slice(0, 10).filter(l => !l.startsWith('Actual usage')).join('\n') + '\nCurrency: USD';
  const quoted = await compare({ as_of_at: at, baseline, current: { billing_text: termsOnly } });
  assert.equal(quoted.decision.new_annual_usd, 288);
  assert.equal(quoted.invoice_check?.side, 'baseline');
  assert.equal(quoted.invoice_check?.status, 'MATCH');
});
it('#13 original usage rate cards accept explicit English and Chinese block rules and stop on incomplete claims', async () => {
  const compare = meterAccount('tariff');
  for (const [old, next] of [[proRata, started], ['每千封 $2 按比例', '每开始一千封 $2'],
    ['Extra emails @ $2 / 1,000 (prorated)', 'Extra emails @ $2 / 1,000 or part thereof'],
    ['Extra emails @ $2 / 1,000\nPartial blocks are prorated.', 'Extra emails @ $2 / 1,000\nEach started block is billed in full.']] as const) {
    const reply = await compare({ baseline: tariff(old, 'Emails sent: 11,001'), current: tariff(next) });
    assert.equal(reply.decision.action, 'NEGOTIATE');
    assert.equal(reply.decision.break_even_monthly_usage, 11000);
    assert.equal(reply.compact_current_snapshot![0]!.overage_billing, 'per_block');
  }
  const zh = (rule: string) => ({ page_text: ['Pro 每月 $20', '每月含 10,000 封邮件', '实际用量：11,001 封', rule].join('\n') });
  const chinese = await compare({ baseline: zh('每千封 $2 按比例'), current: zh('每开始一千封 $2') });
  assert.equal(chinese.decision.annual_delta_usd, 24);
  const cards = { baseline: tariff(proRata), current: tariff(started) };
  const workload_benchmark = { target_plan_name: 'Pro', monthly_usage: 11001, usage_metric_label: 'emails' };
  assert.equal((await compare({ ...cards, workload_benchmark })).decision.new_annual_usd, 288);
  const missing = await compare({ ...cards, current: tariff('Overage: $2 per 1,000 emails'), workload_benchmark });
  assert.equal(missing.decision.action, 'VERIFY_TERMS');
  assert.ok(missing.decision.reasons.includes('CONFIRM_OVERAGE_TERMS'));
  assert.equal(missing.decision.new_annual_usd, null);
  await compare(cards, 'MISSING_MONTHLY_USAGE');
  await compare({ ...cards, baseline: tariff(proRata, 'Emails sent: 11,000'), workload_benchmark }, 'WORKLOAD_MISMATCH');
  for (const term of ['Overage: €2 per started block of 1,000 emails', '每开始一千封 CA$2',
    started + '\nExtra emails @ $3 / 1,000', started + '\nPartial blocks are prorated.', started.replace('emails', 'contacts'),
    started + '\nCap: 1,000 overage emails', '每开始一千封 $2 按比例', '每开始一千封 $2，另加税'])
    await compare({ ...cards, current: tariff(term), workload_benchmark }, 'CHECK_METERED_TERMS');
});
it('#13 original usage invoices with conflicting money, identity, usage, date or clauses cannot authorize renewal', async () => {
  const compare = meterAccount('conflicts');
  const pair = usageBill();
  const replace = (find: string, next: string) => ({ ...pair, current: { billing_text: pair.current.billing_text.replace(find, next) } });
  for (const [input, error] of [
    [replace('s-1', 's-2'), 'INVOICE_IDENTITY_CONFLICT'], [replace('Pro ', 'Growth '), 'WORKLOAD_MISMATCH'],
    [replace('11,001', '11,000'), 'WORKLOAD_MISMATCH'], [replace('2026-12-20', '2026-12-13'), 'STALE_RENEWAL'],
    [replace('December 20', 'December 21'), 'RENEWAL_PERIOD_MISMATCH'], [replace('$2 per', 'CA$2 per'), 'CHECK_BILLING_TEXT'],
    [replace(started, ''), 'CHECK_BILLING_TEXT'], [replace('Actual usage: 11,001 emails', ''), 'CHECK_BILLING_TEXT'],
    [replace('Tax $0', 'Tax $1'), 'CHECK_BILLING_TEXT'], [replace('11,001', '1,1,001'), 'CHECK_BILLING_TEXT'],
    [replace(started, started + '\n' + proRata), 'CHECK_BILLING_TEXT'],
  ] as const) await compare(input, error);
  const unknown = await compare(replace(started, 'Overage: $2 per 1,000 emails'));
  assert.equal(unknown.decision.action, 'VERIFY_TERMS');
  assert.equal(unknown.invoice_check?.status, 'UNVERIFIED');
  const errors = [replace('$2 per', '$3 per'), replace('charge: $4', 'charge: $3'), replace('Subtotal $24', 'Subtotal $25'),
    { ...pair, baseline: { billing_text: pair.baseline.billing_text.replace('charge: $2', 'charge: $3') } }];
  for (const [i, input] of errors.entries()) {
    const result = await compare(input);
    assert.equal(result.decision.action, 'VERIFY_TERMS');
    assert.equal(result.decision.annual_delta_usd, null);
    assert.equal(result.decision.required_discount_pct, undefined);
    assert.equal(result.invoice_check?.status, 'MISMATCH');
    assert.equal(result.invoice_check?.side, i === 3 ? 'baseline' : 'current');
    assert.ok(result.invoice_check?.lines.some(l => l.variance_usd !== 0));
  }
});
it('#13 original usage extensions reconcile actual excess, billed blocks and subtotal even when the total ties', async () => {
  const compare = meterAccount('extension');
  const input = usageBill();
  const baseline = { billing_text: input.baseline.billing_text.replace(proRata + '\nOverage charge: $2.00',
    'Overage: 1,001 emails @ $2 / 1,000 (prorated) = $2.00') };
  const extended = 'Overage: 2 started blocks × $2 per 1,000 emails = $4.00';
  const notice = input.current.billing_text.replace(started + '\nOverage charge: $4.00', extended);
  const body = (billing_text: string) => ({ ...input, baseline, current: { billing_text } });
  const valid = await compare(body(notice));
  assert.equal(valid.decision.new_annual_usd, 288);
  assert.equal(valid.invoice_check?.status, 'MATCH');
  await compare(body(notice.replace('2 started', '1 started')), 'WORKLOAD_MISMATCH');
  await compare({ ...body(notice), baseline: { billing_text: baseline.billing_text.replace('1,001 emails @', '1,000 emails @') } },
    'WORKLOAD_MISMATCH');
  const offset = await compare(body(notice.replace('$20.00/month', '$21.00/month').replace('= $4.00', '= $3.00')));
  assert.equal(offset.invoice_check?.status, 'MISMATCH');
  assert.equal(offset.decision.action, 'VERIFY_TERMS');
  assert.ok(!offset.compact_current_snapshot);
});
it('#13 original usage guards USD scope, unlabelled rounding, caps, sub-cent prices and independent price changes', async () => {
  const compare = meterAccount('scope');
  const raw = (rule: string) => tariff(rule, 'Monthly usage: 11,001 emails');
  const vague = raw('Extra emails @ $2 / 1,000');
  assert.equal((await compare({ baseline: vague, current: vague })).decision.action, 'VERIFY_TERMS');
  const foreign = (rule: string) => ({ page_text: raw(rule).page_text.replace('Pro\n$20/mo', 'Pro CAD $20/mo') });
  await compare({ baseline: foreign(proRata), current: foreign(started) }, 'CHECK_METERED_TERMS');
  const dollarsOnly = (rule: string) => ({ page_text: raw(rule).page_text.replace('$20/mo', 'Base fee: USD 20/month') });
  const changed = await compare({ baseline: dollarsOnly(proRata), current: dollarsOnly('Extra emails @ $3 / 1,000, billed per started block') });
  assert.equal(changed.decision.new_annual_usd, 312);
  assert.ok(changed.detected_signals.includes('OVERAGE_RATE_CHANGED'));
  const small = await compare({ baseline: raw(proRata.replace('$2 ', '$0.001 ')), current: raw(started) });
  assert.equal(small.decision.action, 'VERIFY_TERMS');
  assert.ok(small.decision.reasons.includes('SUBCENT_CHARGE'));
  const beyond = { page_text: raw(started).page_text + '\n'.repeat(10) + 'x\n'.repeat(65) };
  await compare({ baseline: raw(proRata), current: beyond }, 'CHECK_METERED_TERMS');
});
it('#13 original usage rates survive an initial capture and replay with a fresh raw workload', async () => {
  const compare = meterAccount('reuse');
  const first = await compare({ current: tariff(proRata) });
  assert.equal(first.decision.action, 'SAVE_BASELINE');
  assert.equal(first.compact_current_snapshot![0]!.overage_billing, 'prorated');
  const baseline = { plans: first.compact_current_snapshot };
  const current = { page_text: [
    'Pro $20/month, includes 10,000 emails per month.', 'Emails sent this month: 11,001', started,
  ].join('\n') };
  const replay = await compare({ baseline, current });
  assert.equal(replay.meta.baseline_source, 'plans');
  assert.equal(replay.meta.current_source, 'text');
  assert.equal(replay.decision.required_discount_pct, 8.34);
  const correction = current.page_text.replace('11,001', '11,000');
  assert.equal((await compare({ baseline, current: { page_text: correction } })).decision.annual_delta_usd, 0);
  await compare({ baseline, current: { page_text: correction + '\nIncludes 5,000 emails/month' } }, 'CHECK_METERED_TERMS');
});
it('#13 buyer copies a receipt and renewal email section without merchant API access', async () => {
  const one = await check(13, receiptPair());
  assert.equal(one.decision.required_credit_usd, 103);
  assert.equal(one.decision.plan_name, 'Team');
  assert.equal(one.summary.benchmark_seats, 10);
  assert.equal(one.meta.current_source, 'text');
  const recurring = await check(13, receiptPair(notice.replace('first month', 'every month')));
  assert.equal(recurring.decision.new_annual_usd, 1061);
  assert.equal(recurring.decision.action, 'CHECK_SAVINGS');
  const adjusted = notice.replace('$5.00', '$4.00').replace('$115.00', '$114.00').replace('$110.00', '$109.00');
  assert.equal((await check(13, receiptPair(adjusted))).decision.action, 'VERIFY_TERMS');
  await check(13, receiptPair(notice.replace('s-1', 's-2')), 'INVOICE_IDENTITY_CONFLICT');
  await check(13, receiptPair(notice.replace('Cloud Co', 'Another')), 'INVOICE_IDENTITY_CONFLICT');
  await check(13, receiptPair(notice.replace('first month ', '')), 'CHECK_BILLING_TEXT');
  await check(13, receiptPair(notice + '\nTax $9.00'), 'CHECK_BILLING_TEXT');
  await check(13, receiptPair(notice + '\nMinimum annual commitment'), 'CHECK_BILLING_TEXT');
  await check(13, receiptPair(notice.replace('10 seats', '11 seats')), 'WORKLOAD_MISMATCH');
});

it('#13 exact first-year credit, single-use vs rolling discounts and no repeated setup charge', async () => {
  const next = billing(true);
  const { decision, invoice_check } = await check(13, renewal(next));
  assert.equal(invoice_check?.status, 'MATCH');
  assert.equal(decision.action, 'NEGOTIATE');
  assert.equal(decision.old_annual_usd, 1200);
  assert.equal(decision.first_invoice_usd, 93);
  assert.equal(decision.new_annual_usd, 1303);
  assert.equal(decision.required_credit_usd, 103);
  assert.equal(decision.month_12_usd, 110);
  const rolling = await check(13, renewal(billing(true, 'forever')));
  assert.equal(rolling.decision.new_annual_usd, 1061);
  assert.equal(rolling.decision.action, 'CHECK_SAVINGS');
  assert.equal((await check(13, renewal(billing(true, 'repeating')))).decision.new_annual_usd, 1281);
  const switched = { ...next, description: 'ignored', lines: { ...next.lines, data: next.lines.data.toReversed() } };
  assert.deepEqual((await check(13, renewal(switched))).decision, decision);
  assert.ok(!json(decision).includes('deidentified_customer'));
});

it('#13 holds on offsetting discount variances, stale or unbound invoice versions and partial data', async () => {
  const next = billing(true);
  const bad = structuredClone(next);
  bad.lines.data[0]!.amount += 100;
  bad.lines.data[0]!.discount_amounts[0]!.amount += 100;
  bad.subtotal += 100;
  const held = await check(13, renewal(bad));
  assert.equal(held.decision.action, 'VERIFY_TERMS');
  assert.equal(held.decision.new_annual_usd, null);
  assert.deepEqual(held.invoice_check!.lines.map(l => l.variance_usd), [1, 1]);
  await check(13, renewal({ ...next, discounts: [] }), 'MISSING_DISCOUNT');
  await check(13, renewal({ ...next, customer: 'other' }), 'INVOICE_IDENTITY_CONFLICT');
  await check(13, { ...renewal(next), as_of_at: '2026-12-28T00:00:00Z' }, 'STALE_RENEWAL');
  await check(13, renewal({ ...next, lines: { ...next.lines, has_more: true } }), 'UNSUPPORTED_INVOICE');
  const conflict = structuredClone(next);
  conflict.lines.data[0]!.price!.id = 'price_1000';
  await check(13, renewal(conflict), 'PRICE_VERSION_CONFLICT');
  conflict.lines.data[0]!.quantity = 11;
  await check(13, renewal(conflict), 'WORKLOAD_MISMATCH');
  const plans = [{ name: 'Pro', billing_unit: 'flat_workspace', monthly_price_usd: 10 }];
  await check(13, { baseline: { plans, captured_at: 'invalid' }, current: { plans } }, 'VALIDATION_ERROR');
  await check(13, { baseline: { plans, pricing_url: 'https://example.com' },
    current: { plans, pricing_url: 'https://else.example.org' } }, 'VALIDATION_ERROR');
});

it('#13 replays the minimum net credit and misses by exactly one cent', async () => {
  const repriced = async (credit: number) => {
    const quote = billing(true, 'repeating');
    quote.discounts[0]!.end = timestamp('2027-06-20');
    quote.lines.data[1]!.amount = 1300 - credit;
    quote.subtotal = 12300 - credit;
    quote.total = 10100 - credit;
    return (await check(13, renewal(quote))).decision;
  };
  assert.equal((await repriced(0)).required_credit_usd, 1);
  assert.equal((await repriced(99)).annual_delta_usd, 0.01);
  assert.equal((await repriced(100)).annual_delta_usd, 0);
});
it('#13 rejects foreign line ownership and inverted one-off periods before proposing a credit', async () => {
  const doc = billing(true);
  const line = (index: number, patch: object) => renewal({ ...doc, lines: { ...doc.lines,
    data: doc.lines.data.map((row, i) => i === index ? { ...row, ...patch } : row) } });
  await check(13, line(0, { subscription: 'sub_another' }), 'INVOICE_LINE_IDENTITY_CONFLICT');
  await check(13, line(1, { invoice: 'in_elsewhere' }), 'INVOICE_LINE_IDENTITY_CONFLICT');
  const period = doc.lines.data[1]!.period;
  await check(13, line(1, { period: { ...period, end: period.start - 86400 } }), 'PERIOD_MISMATCH');
  assert.equal((await check(13, line(0, { subscription: doc.subscription }))).decision.required_credit_usd, 103);
});

const job = { id: 45, title: 'Analyst', company_name: 'Acme', updated_at: '2026-12-20T08:00:00Z',
  absolute_url: 'https://boards.greenhouse.io/acme/jobs/45', location: { name: 'Remote - US' } };
const detail = { ...job, content: '<p>Remote US only. Eligible states: NY, WA. Excluding Colorado.</p>',
  application_deadline: '2026-12-20T18:00:00Z' };
const application = '<form method="post" action="' + job.absolute_url + '"><button type="submit">Submit application</button></form>';
function posting(extra: object = {}) {
  return '<script type="application/ld+json">' +
    json({ '@type': 'JobPosting', title: job.title, identifier: { value: job.id }, url: job.absolute_url,
      datePosted: '2026-11-03', dateModified: job.updated_at, ...extra }) + '</script>';
}
function campaign(regions = ['US-NY', 'US-CO'], ends_at = '2026-12-20T20:00:00Z', role: object = detail) {
  return { company_name: 'Acme', claimed_title: 'Analyst', claimed_job_id: '45', ats_board_token: 'acme',
    official_page_html: posting() + application,
    claimed_remote_scope: 'remote_country', placement: { regions, starts_at: at, ends_at },
    greenhouse: { captured_at: '2026-12-20T11:55:00Z', as_of_at: at, detail_json: json(role),
      board_json: json({ jobs: [job], meta: { total: 1 } }) } };
}
it('#14 clip paid exposure to the exact close instant and eligible work states, then replay', async () => {
  const order = campaign();
  const restricted = await check(14, order);
  const fix = restricted.decision.placement!;
  assert.equal(fix.status, 'RESTRICT');
  assert.deepEqual(fix.allowed, ['US-NY']);
  assert.deepEqual(fix.excluded, ['US-CO']);
  assert.equal(fix.stop_at, '2026-12-20T18:00:00.000Z');
  assert.equal((await check(14, campaign(fix.allowed, fix.stop_at!))).decision.placement?.status, 'RELEASE');
  assert.equal((await check(14, campaign(['US-CO']))).decision.placement?.status, 'BLOCK');
  const tooLate = { ...order, placement: { ...order.placement, starts_at: detail.application_deadline } };
  assert.equal((await check(14, tooLate)).decision.placement?.status, 'BLOCK');
  assert.equal((await check(14, campaign(['US']))).decision.placement?.status, 'HOLD');
  const control = campaign(undefined, undefined, { ...detail, salary: 'irrelevant' });
  assert.deepEqual((await check(14, control)).decision.placement, fix);
});

it('#14 live placement joins official board, page and revision, then caps spend before any commitment', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(at) });
  const endpoints = ['https://boards-api.greenhouse.io/v1/boards/acme/jobs', job.absolute_url,
    'https://boards-api.greenhouse.io/v1/boards/acme/jobs/45'];
  let board = json({ jobs: [job], meta: { total: 1 } });
  let page = posting() + application;
  let record = json(detail);
  let fault = '';
  const calls: string[] = [];
  const rt = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
      auth: { ...config.auth, required: true }, x402: { ...config.x402, enabled: false } },
    atsBoardFetcher: async url => {
      calls.push(url);
      const i = endpoints.indexOf(url);
      assert.ok(i >= 0, url);
      if (fault === 'clock' && i === 1) t.mock.timers.tick(15001);
      return { ok: true, status: 200, finalUrl: fault === 'redirect' && i === 1 ? 'https://example.org/other' : url,
        contentType: i === 1 && fault !== 'mime' ? 'text/html; charset=utf-8' : 'application/json',
        truncated: fault === 'truncated', bodyText: [board, page, record][i]! };
    },
  });
  t.after(() => rt.close());
  assert.equal(rt.config.ledgerDbPath, ':memory:');
  const { rawKey } = rt.creditLedger.createAccount({ label: 'g07-public-only', initialCredits: 150 });
  const gate = createHttpApp(rt);
  const placement = { starts_at: at, ends_at: '2026-12-20T20:00:00Z', regions: ['US-NY', 'US-CO'], budget_cents: 8001 };
  const input = { ats_provider: 'greenhouse', ats_board_token: 'acme', claimed_job_id: '45', placement };
  const probe = async (changes: object = {}, expected = 200, count = 3) => {
    calls.length = 0;
    const credits = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
    const before = credits();
    const res = await gate.request('/v1/job-board-verify', { method: 'POST',
      headers: { authorization: 'Bearer ' + rawKey, 'content-type': 'application/json' }, body: json({ ...input, ...changes }) });
    const response = await res.text();
    assert.equal(res.status, expected, response.slice(0, 350));
    assert.deepEqual(calls, endpoints.slice(0, count));
    assert.equal(before - credits(), expected === 200 ? 6 : 0);
    if (expected === 200) {
      assert.ok(Buffer.byteLength(response) <= 3072);
      assert.equal(res.headers.get('x-upstream-cost-usd'), '0.000000');
    }
    return JSON.parse(response) as JobBoardVerifyOutput;
  };
  const base = await probe();
  assert.equal(base.meta.verification_source, 'greenhouse_api');
  assert.equal(base.meta.cache_hit, false);
  const limit = base.decision.placement!;
  assert.deepEqual([limit.status, limit.allowed, limit.stop_at, limit.max_spend_cents, limit.held_cents],
    ['RESTRICT', ['US-NY'], '2026-12-20T18:00:00.000Z', 3000, 5001]);
  const revised = { ...placement, regions: limit.allowed, ends_at: limit.stop_at!, budget_cents: limit.max_spend_cents! };
  const good = await probe({ placement: revised, listing_excerpt: 'private internal campaign memo' });
  assert.equal(good.decision.placement?.status, 'RELEASE');
  assert.equal(good.decision.placement?.held_cents, 0);
  assert.ok(!json(good).includes('private internal'));
  assert.equal((await probe({ claimed_title: 'Wrong role' })).decision.placement?.max_spend_cents, 0);
  page = posting() + '<section inert>' + application + '</section>';
  assert.equal((await probe()).decision.placement?.status, 'HOLD');
  page = posting() + '<p>Applications closed.</p>';
  const blocked = (await probe()).decision.placement!;
  assert.deepEqual([blocked.status, blocked.max_spend_cents, blocked.held_cents], ['BLOCK', 0, 8001]);
  page = posting() + application;
  record = json({ ...detail, application_deadline: '2026-12-27T12:00:00Z' });
  const extended = await probe({ placement: { ...revised, ends_at: '2026-12-22T12:00:00Z' } });
  assert.equal(extended.decision.placement?.recheck_at, '2026-12-21T12:00:00.000Z');
  assert.equal(extended.decision.placement?.max_spend_cents, 1500);
  record = json({ ...detail, updated_at: at });
  await probe({}, 503);
  record = json(detail);
  const valid = board;
  for (const patch of [{ ...job, absolute_url: 'https://example.org/apply/45' },
    { ...job, absolute_url: job.absolute_url + '?source=ads' }]) {
    board = json({ jobs: [patch], meta: { total: 1 } });
    assert.equal((await probe({}, 200, 1)).decision.placement?.status, 'HOLD');
  }
  board = json({ jobs: [job], meta: { total: 2 } });
  assert.equal((await probe({}, 200, 1)).decision.placement?.max_spend_cents, 0);
  board = valid;
  for (const patch of [{ include_live_lookup: false }, { claimed_job_id: 'not-numeric' },
    { company_careers_url: 'https://example.org/careers' }, { as_of_date: '2026-12-19' },
    { ats_provider: 'lever' }, { official_page_html: page }]) await probe(patch, 400, 0);
  for (fault of ['truncated', 'redirect', 'mime', 'clock']) await probe({}, 503, fault === 'truncated' ? 1 : 2);
});

it('#14 a posted job does not prove an application channel is open', async () => {
  const raw = campaign(['US-NY'], detail.application_deadline);
  const result = async (html?: string) => (await check(14, { ...raw, official_page_html: html })).decision.placement?.status;
  assert.equal(await result(posting({ validThrough: detail.application_deadline }) + application + '<p>We are no longer accepting applications.</p>'), 'BLOCK');
  assert.equal(await result(), 'HOLD');
  assert.equal(await result(posting()), 'HOLD');
  assert.equal(await result(posting() + application.replace('type=', 'disabled type=')), 'HOLD');
  assert.equal(await result(posting() + application.replace('/45', '/46')), 'HOLD');
  assert.equal(await result(posting() + application.replace('Submit application', 'Subscribe to newsletter')), 'HOLD');
  assert.equal(await result(posting() + application), 'RELEASE');
  const revised = (message: string) => campaign(['US-NY'], detail.application_deadline,
    { ...detail, content: '<p>Remote US only. ' + message + '</p>' });
  assert.equal((await check(14, revised('Applications closed.'))).decision.placement?.status, 'BLOCK');
  for (const condition of ['This role is limited to residents of California.', 'Applicants must live in California.'])
    assert.equal((await check(14, revised(condition))).decision.placement?.status, 'BLOCK');
});

it('#14 distinguishes inaccessible controls, expandable instructions and explicitly open forms', async () => {
  const raw = campaign(['US-NY'], detail.application_deadline);
  const decision = async (html: string) => (await check(14, { ...raw, official_page_html: posting() + html })).decision;
  const cases = [
    '<section inert>' + application + '</section>',
    '<dialog>' + application + '</dialog>',
    '<details><summary>Apply</summary>' + application + '</details>',
  ];
  const observed = [];
  for (const html of cases) observed.push(await decision(html));
  assert.deepEqual(observed.map(d => d.placement?.status), ['HOLD', 'HOLD', 'HOLD']);
  assert.ok(observed[2]!.reasons.includes('EXPAND_APPLICATION_DETAILS'));
  assert.ok(!observed[0]!.reasons.includes('EXPAND_APPLICATION_DETAILS'));
  for (const html of [
    '<dialog open><section inert="false">' + application + '</section></dialog>',
    '<details open><summary>Apply</summary><section aria-hidden="TRUE">' + application + '</section></details>',
    '<div style="visibility:collapse">' + application + '</div>',
    '<details><summary>Apply</summary><details open>' + application + '</details></details>',
    application.replace('<button', '<button inert'),
  ]) assert.equal((await decision(html)).placement?.status, 'HOLD');
  for (const html of ['<dialog open>' + application + '</dialog>',
    '<details open><summary>Apply</summary>' + application + '</details>',
    '<section inert>Archive</section>' + application,
    '<details><summary>FAQ</summary>Other content</details>' + application]) {
    assert.equal((await decision(html)).placement?.status, 'RELEASE');
  }
});

it('#14 holds on stale or partial boards, missing detail, duplicate ID, wrong board and mismatched detail', async () => {
  const order = campaign();
  const alter = (patch: object) => ({ ...order, greenhouse: { ...order.greenhouse, ...patch } });
  for (const change of [{ detail_json: undefined },
    { board_json: json({ jobs: [job], meta: { total: 4 } }) },
    { board_json: json({ jobs: [job, job], meta: { total: 2 } }) }]) {
    const out = await check(14, alter(change));
    assert.equal(out.decision.placement?.status, 'HOLD');
  }
  await check(14, alter({ captured_at: '2026-12-19T11:00:00Z' }), 'STALE_BOARD');
  await check(14, alter({ detail_json: json({ ...detail, updated_at: at }) }), 'POSTING_VERSION_CONFLICT');
  const wrong = await check(14, { company_name: 'Acme', claimed_title: 'Analyst', claimed_job_id: '45',
    ats_provider: 'greenhouse', ats_board_token: 'acme',
    official_jobs_snapshot: [{ job_id: '45', title: 'Analyst', apply_url: 'https://boards.greenhouse.io/else/jobs/45' }] });
  assert.equal(wrong.decision.action, 'VERIFY_ROLE');
  assert.equal(wrong.matched_official_job, null);
  assert.ok(wrong.drift_flags.includes('ATS_BOARD_MISMATCH'));
});

it('#14 suppresses an explicitly closed official role outside paid placement as well', async () => {
  const input = { company_name: 'Acme', claimed_title: job.title, claimed_job_id: String(job.id),
    official_jobs_snapshot: [{ job_id: String(job.id), title: job.title,
      apply_url: job.absolute_url, description_text: 'Applications closed.' }] };
  const closed = await check(14, input);
  assert.equal(closed.decision.action, 'VERIFY_ROLE');
  assert.equal(closed.matched_official_job, null);
  assert.ok(closed.drift_flags.includes('APPLICATION_PAGE_CLOSED'));
});

it('#14 reads a full board with job metadata or a closing timestamp without a separate detail', async () => {
  const raw = campaign(['US-NY'], detail.application_deadline);
  const list = (fields: object) => ({ ...raw, greenhouse: { ...raw.greenhouse, detail_json: undefined,
    board_json: json({ jobs: [{ ...job, content: detail.content, ...fields }], meta: { total: 1 } }) } });
  const close = detail.application_deadline;
  assert.equal((await check(14, list({ valid_through: close }))).decision.placement?.status, 'RELEASE');
  assert.equal((await check(14, list({ metadata: [{ name: 'Application Deadline', value: close }] }))).decision.placement?.status, 'RELEASE');
  assert.equal((await check(14, list({}))).decision.placement?.status, 'HOLD');
  assert.equal((await check(14, list({ valid_through: '2026-12-20' }))).decision.placement?.status, 'HOLD');
  const conflict = list({ valid_through: at, application_deadline: close });
  assert.equal((await check(14, conflict)).decision.placement?.status, 'HOLD');
});

it('#14 no native deadline: bind the same public JobPosting by URL, posting and modification version', async () => {
  const raw = campaign(['US-NY'], detail.application_deadline, { ...job, content: detail.content });
  const page = (extra: object = {}) => ({ ...raw, official_page_html: posting({ validThrough: detail.application_deadline, ...extra }) + application });
  assert.equal((await check(14, raw)).decision.placement?.status, 'HOLD');
  assert.equal((await check(14, page())).decision.placement?.status, 'RELEASE');
  assert.equal((await check(14, page({ validThrough: '2026-12-20T17:59:59Z' }))).decision.placement?.status, 'RESTRICT');
  await check(14, page({ dateModified: at }), 'POSTING_VERSION_CONFLICT');
  await check(14, page({ url: 'https://boards.greenhouse.io/other/jobs/45' }), 'POSTING_PAGE_CONFLICT');
  await check(14, page({ identifier: { value: 7 } }), 'POSTING_PAGE_CONFLICT');
  await check(14, { ...page({ validThrough: at }), greenhouse: campaign().greenhouse }, 'POSTING_VERSION_CONFLICT');
});

it('MCP accepts the two unchanged source artifacts and charges once for the same REST decision', async () => {
  const cases = [
    [13, 'diff_saas_pricing', renewal(billing(true))],
    [14, 'verify_job_board_listing', campaign()],
  ] as const;
  for (const [id, name, input] of cases) {
    const expected = await check(id, input);
    const key = accounts.get(id)!;
    const balance = () => runtime.creditLedger.getBalanceByRawKey(key).creditsRemaining;
    const before = balance();
    const response = await app.request('/mcp', {
      method: 'POST', headers: { authorization: 'Bearer ' + key,
        accept: 'application/json, text/event-stream', 'content-type': 'application/json' },
      body: json({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: input } }),
    });
    assert.equal(response.status, 200, name);
    const reply = await response.json() as { result?: { isError?: boolean; structuredContent?: { decision: unknown } } };
    assert.ok(reply.result?.structuredContent && !reply.result.isError, name + ' ' + json(reply).slice(0, 450));
    assert.deepEqual(reply.result.structuredContent.decision, expected.decision, name);
    assert.equal(before - balance(), tools[id][1], name);
  }
});
