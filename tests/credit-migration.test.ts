import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import {
  CREDIT_UNIT_USD,
  CreditLedger,
  hashApiKey,
  LEDGER_UNIT_VERSION,
  LEGACY_CREDIT_SCALE_FACTOR,
} from '../src/core/credits.js';

describe('CreditLedger cent_v2 ($0.01) atomic idempotent migration', () => {
  it('Scales legacy v1 ($0.12) balances, events, and claims by x12 exactly once across restarts', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ucl-ledger-mig-'));
    const dbPath = path.join(tmpDir, 'legacy-v1.db');
    const rawKey = 'ama_live_legacy_migration_test_key_001';
    const keyHash = hashApiKey(rawKey);
    const now = '2026-12-01T00:00:00.000Z';

    try {
      // 1. Seed a legacy v1 SQLite database (no schema_meta table)
      const legacyDb = new DatabaseSync(dbPath);
      legacyDb.exec(`
        CREATE TABLE api_accounts (
          api_key_hash TEXT PRIMARY KEY,
          key_prefix TEXT NOT NULL,
          label TEXT NOT NULL DEFAULT '',
          credits_remaining INTEGER NOT NULL DEFAULT 0 CHECK (credits_remaining >= 0),
          total_purchased INTEGER NOT NULL DEFAULT 0,
          total_consumed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE credit_events (
          event_id TEXT PRIMARY KEY,
          api_key_hash TEXT NOT NULL,
          delta_credits INTEGER NOT NULL,
          source TEXT NOT NULL,
          amount_usd REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE TABLE stripe_session_claims (
          stripe_session_id TEXT PRIMARY KEY,
          api_key_hash TEXT NOT NULL,
          key_prefix TEXT NOT NULL,
          sealed_key TEXT,
          credits INTEGER NOT NULL,
          pack_id TEXT NOT NULL,
          order_no TEXT NOT NULL,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          claimed_at TEXT
        );
      `);
      legacyDb
        .prepare(
          `INSERT INTO api_accounts VALUES (?, 'ama_live_legac', 'legacy-buyer', 82, 85, 3, ?, ?)`,
        )
        .run(keyHash, now, now);
      legacyDb
        .prepare(
          `INSERT INTO credit_events VALUES ('evt_leg_1', ?, 85, 'stripe:AMA-1', 10, ?), ('deb_leg_1', ?, -3, 'api_debit', 0, ?)`,
        )
        .run(keyHash, now, keyHash, now);
      legacyDb
        .prepare(
          `INSERT INTO stripe_session_claims VALUES ('cs_live_legacy_001', ?, 'ama_live_legac', NULL, 85, 'starter_85', 'AMA-1', ?, ?, ?)`,
        )
        .run(keyHash, now, '2026-12-02T00:00:00.000Z', now);
      legacyDb.close();

      // 2. First open triggers atomic x12 migration
      const ledger1 = new CreditLedger(dbPath);
      try {
        assert.equal(CREDIT_UNIT_USD, 0.01);
        assert.equal(LEGACY_CREDIT_SCALE_FACTOR, 12);
        assert.equal(ledger1.getLedgerUnitVersion(), LEDGER_UNIT_VERSION);

        const summary = ledger1.getAccountSummaryByRawKey(rawKey);
        assert.ok(summary);
        assert.equal(summary.creditsRemaining, 82 * 12);
        assert.equal(summary.totalPurchased, 85 * 12);
        assert.equal(summary.totalConsumed, 3 * 12);
      } finally {
        ledger1.close();
      }

      // 3. Second open must be strictly idempotent (no second x12 multiplication)
      const ledger2 = new CreditLedger(dbPath);
      try {
        const summary = ledger2.getAccountSummaryByRawKey(rawKey);
        assert.ok(summary);
        assert.equal(summary.creditsRemaining, 984);
        assert.equal(summary.totalPurchased, 1020);
        assert.equal(summary.totalConsumed, 36);
      } finally {
        ledger2.close();
      }

      // 4. Verify credit_events and stripe_session_claims rows were scaled exactly once
      const verifyDb = new DatabaseSync(dbPath);
      try {
        const events = verifyDb
          .prepare('SELECT event_id, delta_credits FROM credit_events ORDER BY event_id')
          .all() as Array<{ event_id: string; delta_credits: number }>;
        assert.deepEqual(
          events.map((e) => ({ event_id: e.event_id, delta_credits: Number(e.delta_credits) })),
          [
            { event_id: 'deb_leg_1', delta_credits: -36 },
            { event_id: 'evt_leg_1', delta_credits: 1020 },
          ],
        );
        const claim = verifyDb
          .prepare('SELECT credits FROM stripe_session_claims WHERE stripe_session_id = ?')
          .get('cs_live_legacy_001') as { credits: number };
        assert.equal(claim.credits, 1020);
      } finally {
        verifyDb.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Initializes a fresh SQLite ledger directly at cent_v2 without scaling new accounts', () => {
    const ledger = new CreditLedger(':memory:');
    try {
      assert.equal(ledger.getLedgerUnitVersion(), LEDGER_UNIT_VERSION);
      const acct = ledger.createAccount({ label: 'fresh', initialCredits: 100 });
      assert.equal(acct.creditsRemaining, 100);
      const deb = ledger.debitCreditsByRawKey(acct.rawKey, 3, 'req-1', 'api_debit:max_fob');
      assert.equal(deb.ok, true);
      assert.equal(deb.creditsRemaining, 97);
    } finally {
      ledger.close();
    }
  });
});
