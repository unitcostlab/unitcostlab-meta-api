import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { CreditLedger } from '../src/core/credits.js';
import type { RecipeMetric } from '../src/core/recipe-metrics.js';

const result = {
  upstreamCostUsd: 0.00125,
  output: { sources: [
    { kind: 'monid', status: 'OK' }, { kind: 'monid', status: 'CACHED' },
    { kind: 'monid', status: 'SKIPPED' }, { kind: 'official_live', status: 'OK' },
  ] },
};
const debit = { recipeId: 'R12', result };
function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'ucl-recipe-metrics-'));
  const path = join(directory, 'ledger.db');
  let ledger = new CreditLedger(path);
  t.after(() => {
    ledger.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return { path, ledger, reopen() { ledger.close(); return ledger = new CreditLedger(path); } };
}

test('FIFO uses live USD paid, never face value. One pack is one purchase across restarts and protocols', t => {
  const db = fixture(t);
  let ledger = db.ledger;
  const { keyHash, rawKey } = ledger.createAccount({ label: 'manual-client', initialCredits: 10 });
  const topup = (id: string, sessionId: string) => ledger.topupByKeyHash({
    apiKeyHash: keyHash, eventId: id, credits: 30, amountUsd: 999, source: 'stripe:order',
    verifiedStripePayment: { sessionId, amountCents: 11, customerId: 'cus_RealBuyer' },
  });
  topup('event-a', 'cs_live_First');
  assert.equal(topup('event-b', 'cs_live_First').duplicate, true);
  assert.equal(ledger.getBalanceByRawKey(rawKey).creditsRemaining, 40);
  const empty = ledger.recipeMetrics.snapshot([{ id: 'R12' }]).R12!;
  assert.equal(empty.realized_revenue_usd, 0);
  assert.equal(empty.gross_margin_rate, null);
  assert.equal(empty.repurchase_rate, null);
  assert.equal(empty.cache_hit_rate, null);
  assert.equal(empty.error_503_rate, null);
  assert.ok(ledger.debitCreditsByRawKey(rawKey, 10, 'non-recipe').ok);
  const buy = (id: string) => ledger.debitCreditsByRawKey(rawKey, 10, id, 'recipe_debit:tool', id, debit);
  assert.ok(buy('a').ok);
  assert.equal(buy('a').reason, 'DUPLICATE_IDEMPOTENCY_KEY');
  ledger = db.reopen();
  assert.ok(buy('b').ok);
  assert.ok(buy('c').ok);
  assert.equal(buy('d').reason, 'INSUFFICIENT_CREDITS');
  const first = ledger.recipeMetrics.snapshot().R12!;
  assert.equal(first.external_paid_calls, 3);
  assert.equal(first.paid_buyers, 1);
  assert.equal(first.repeat_buyers, 0);
  assert.equal(first.repurchase_rate, 0);
  assert.equal(first.prepaid_revenue_usd, 0.11);
  assert.equal(first.settled_usd, 0);
  assert.equal(first.upstream_cost_usd, 0.00375);
  assert.equal(first.gross_profit_usd, 0.10625);
  assert.equal(first.gross_margin_rate, 106250 / 110000);
  assert.equal(first.cache_hit_rate, 0.5);
  topup('event-c', 'cs_live_Second');
  assert.ok(buy('d').ok);
  assert.ok(buy('e').ok);
  const again = ledger.recipeMetrics.snapshot().R12!;
  assert.equal(again.repurchase_rate, 1);
  assert.equal(again.repeat_buyers, 1);
  assert.equal(again.external_paid_calls, 5);
  assert.equal(again.attempts, 5);
  assert.equal(again.realized_revenue_usd, 0.183333);
  assert.equal(again.since, first.since);
  assert.ok(!JSON.stringify(again).includes(keyHash));
});

test('distinct live Checkout sessions for the same customer count across new keys, scoped by recipe', t => {
  const { ledger } = fixture(t);
  for (const sessionId of ['cs_live_One', 'cs_live_Two', 'cs_live_Three']) {
    const params = {
      eventId: 'evt-' + sessionId, stripeSessionId: sessionId, packId: 'pack', credits: 15,
      label: 'paid', amountUsd: 10, orderNo: sessionId, sealSecret: 'test-only',
      verifiedStripePayment: { sessionId, amountCents: 9, customerId: 'cus_SamePerson' },
    };
    assert.equal(ledger.provisionFromStripeSession(params).provisioned, true);
    assert.equal(ledger.provisionFromStripeSession(params).duplicate, true);
    const claim = ledger.claimStripeSessionKey(params);
    assert.equal(claim.status, 'claimed');
    const recipeId = sessionId === 'cs_live_Three' ? 'R01' : 'R12';
    assert.ok(ledger.debitCreditsByRawKey(claim.apiKey, 15, 'call', 'mcp_recipe:tool', 'a', { recipeId, result }).ok);
  }
  const report = ledger.recipeMetrics.snapshot();
  assert.equal(report.R12!.paid_buyers, 1);
  assert.equal(report.R12!.repeat_buyers, 1);
  assert.equal(report.R01!.repeat_buyers, 0);
  assert.equal(report.R12!.realized_revenue_usd, 0.18);
  assert.equal(report.R01!.realized_revenue_usd, 0.09);
});

test('unverified balances, test payments, platform activity and internal calls are not sales', t => {
  const { ledger } = fixture(t);
  for (const label of ['internal-smoke-private', 'manual-client', 'unconfirmed']) {
    const { rawKey, keyHash } = ledger.createAccount({ label });
    ledger.topupByKeyHash({
      apiKeyHash: keyHash, eventId: 'event-' + label, credits: 10, amountUsd: 10, source: 'stripe:test',
      verifiedStripePayment: label === 'unconfirmed' ? undefined : {
        sessionId: label === 'manual-client' ? 'cs_test_ABC' : 'cs_live_Internal', amountCents: 10,
      },
    });
    assert.ok(ledger.debitCreditsByRawKey(rawKey, 10, 'r', 'recipe_debit:tool', undefined, debit).ok);
  }
  for (const channel of ['apify', 'monid', 'rapidapi', 'mcpize', 'open_dev']) {
    ledger.recipeMetrics.record({ ...debit, status: 200, channel });
  }
  ledger.recipeMetrics.record({ recipeId: 'R12', channel: 'stripe_credit', status: 402 });
  ledger.recipeMetrics.record({ recipeId: 'R12', channel: 'monitor', status: 503, partialCostUsd: 0.003 });
  const row = ledger.recipeMetrics.snapshot().R12!;
  assert.equal(row.attempts, 9);
  assert.equal(row.successes, 8);
  assert.equal(row.internal_calls, 2);
  assert.equal(row.unknown_calls, 6);
  assert.equal(row.external_paid_calls, 0);
  assert.equal(row.realized_revenue_usd, 0);
  assert.equal(row.error_503_rate, 1 / 9);
  assert.equal(row.upstream_cost_usd, 0.013);
  assert.equal(row.unresolved_cost_calls, 1);
  assert.equal(row.gross_profit_usd, null);
  assert.equal(row.gross_margin_rate, null);
});

test('Base exact receipts deduplicate globally. Self, test, failed and malformed settlements cannot prove external sales', t => {
  const db = fixture(t);
  let ledger = db.ledger;
  const network = 'eip155:8453';
  const payTo = '0x' + '1'.repeat(40);
  const payer = '0x' + 'a'.repeat(40);
  const receipt = { network, success: true, transaction: '0x' + 'b'.repeat(64), payer };
  const x402 = { live: true, network, payTo, priceUsd: 0.2, receipt };
  const event: RecipeMetric = { ...debit, channel: 'x402', x402, status: 200 };
  ledger.recipeMetrics.record(event);
  ledger = db.reopen();
  ledger.recipeMetrics.record({ ...event, recipeId: 'R01' });
  assert.equal(ledger.recipeMetrics.snapshot().R01!.external_paid_calls, 0);
  const next = { ...receipt, transaction: '0x' + 'd'.repeat(64), amount: '200000' };
  ledger.recipeMetrics.record({ ...event, status: 503, x402: { ...x402, receipt: next } });
  ledger.recipeMetrics.record({ ...event, x402: { ...x402, live: false } });
  ledger.recipeMetrics.record({ ...event, x402: { ...x402, network: 'eip155:84532' } });
  for (const invalid of [{ payer: payTo }, { success: false }, { amount: '10' }, { network: 'eip155:1' },
    { payer: undefined }, { transaction: '' }]) {
    ledger.recipeMetrics.record({ ...event, x402: { ...x402, receipt: { ...next, ...invalid } } });
  }
  const before = ledger.recipeMetrics.snapshot().R12!;
  assert.equal(before.external_paid_calls, 1);
  assert.equal(before.internal_calls, 3);
  assert.equal(before.unknown_calls, 5);
  assert.equal(before.repeat_buyers, 0);
  ledger.recipeMetrics.record({ ...event, x402: { ...x402, receipt: next } });
  const row = ledger.recipeMetrics.snapshot().R12!;
  assert.equal(row.settled_usd, 0.4);
  assert.equal(row.external_paid_calls, 2);
  assert.equal(row.paid_buyers, 1);
  assert.equal(row.repeat_buyers, 1);
  assert.equal(row.errors_503, 1);
  assert.equal(row.gross_margin_rate, null);
  const sql = new DatabaseSync(db.path, { readOnly: true });
  try {
    const stored = JSON.stringify([row, sql.prepare('SELECT * FROM recipe_buyers').all(),
      sql.prepare('SELECT * FROM recipe_x402_receipts').all()]);
    for (const secret of [payer, payTo, next.transaction, receipt.transaction]) assert.ok(!stored.includes(secret));
  } finally {
    sql.close();
  }
});

test('a failed metric write inside a prepaid transaction rolls back balance, event and buyer', t => {
  const { ledger, path } = fixture(t);
  const key = ledger.createAccount({ label: 'normal' });
  ledger.topupByKeyHash({ apiKeyHash: key.keyHash, eventId: 'ev', credits: 10, amountUsd: 1, source: 'stripe:paid',
    verifiedStripePayment: { sessionId: 'cs_live_Atomic', amountCents: 10 } });
  const sql = new DatabaseSync(path);
  try {
    sql.exec("CREATE TRIGGER fail BEFORE INSERT ON recipe_totals BEGIN SELECT RAISE(ABORT, 'write refused'); END");
    const buy = () => ledger.debitCreditsByRawKey(key.rawKey, 10, 'r', 'recipe_debit:tool', 'once', debit);
    assert.throws(buy, /write refused/);
    assert.equal(ledger.getBalanceByRawKey(key.rawKey).creditsRemaining, 10);
    assert.equal(ledger.hasDebit(key.keyHash, 'once'), false);
    assert.deepEqual(ledger.recipeMetrics.snapshot(), {});
    assert.equal(sql.prepare('SELECT count(*) AS n FROM recipe_buyers').get()!.n, 0);
    sql.exec('DROP TRIGGER fail');
    assert.ok(buy().ok);
    assert.equal(ledger.recipeMetrics.snapshot().R12!.external_paid_calls, 1);
  } finally {
    sql.close();
  }
});

test('ledger uses verified USD instead of pack list price and stores no client trace in recipe debit IDs', t => {
  const { ledger, path } = fixture(t);
  const key = ledger.createAccount({ label: 'normal' });
  ledger.topupByKeyHash({ apiKeyHash: key.keyHash, eventId: 'sale', credits: 20, source: 'stripe:discount', amountUsd: 10,
    verifiedStripePayment: { sessionId: 'cs_live_Discount', amountCents: 725 } });
  assert.ok(ledger.debitCreditsByRawKey(key.rawKey, 20, 'private-client@example.org', 'recipe_debit:tool', undefined, debit).ok);
  const sql = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(sql.prepare("SELECT amount_usd FROM credit_events WHERE event_id='sale'").get()!.amount_usd, 7.25);
    const id = sql.prepare('SELECT event_id FROM credit_events WHERE delta_credits<0').get()!.event_id;
    assert.doesNotMatch(String(id), /private-client/);
  } finally {
    sql.close();
  }
});
