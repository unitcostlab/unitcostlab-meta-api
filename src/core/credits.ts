import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { MonitorStore } from '../monitors/store.js';
import { RecipeMetrics, type RecipeDebit, type VerifiedStripePayment } from './recipe-metrics.js';

export interface CreditAccount {
  apiKeyHash: string;
  keyPrefix: string;
  label: string;
  creditsRemaining: number;
  totalPurchased: number;
  totalConsumed: number;
  createdAt: string;
  updatedAt: string;
}

export interface DebitResult {
  ok: boolean;
  creditsRemaining: number;
  reason?: 'INVALID_KEY' | 'INSUFFICIENT_CREDITS' | 'DUPLICATE_IDEMPOTENCY_KEY';
}

function uniqueDebitId(keyHash: string, idempotencyKey: string): string {
  // A client-assigned identifier is local to that account. Keep the event
  // key bounded and outside the legacy debit_ namespace.
  return 'debit:v2:' + crypto.createHash('sha256').update(keyHash).update(idempotencyKey).digest('hex');
}

export interface TopupResult {
  applied: boolean;
  duplicate: boolean;
  creditsRemaining: number;
}

export interface StripeSessionProvisionResult {
  provisioned: boolean;
  duplicate: boolean;
  keyHash: string;
  keyPrefix: string;
  creditsRemaining: number;
  orderNo: string;
}

export type StripeSessionClaimResult =
  | { status: 'not_found' }
  | {
      status: 'claimed';
      apiKey: string;
      keyPrefix: string;
      credits: number;
      packId: string;
      orderNo: string;
      graceUntilIso: string;
    }
  | {
      status: 'expired' | 'already_claimed';
      keyPrefix: string;
      credits: number;
      packId: string;
      orderNo: string;
    };

const CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;
const CLAIM_REFRESH_GRACE_MS = 15 * 60 * 1000;

export const CREDIT_UNIT_USD = 0.01;
export const LEGACY_CREDIT_SCALE_FACTOR = 12;
export const LEDGER_UNIT_VERSION = 'cent_v2';
export const APIFY_PPE_EVENT_NAME = 'unitcost-credit';

function deriveSealKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`ama-stripe-claim-v1:${secret}`, 'utf8').digest();
}

function sealApiKey(rawKey: string, secret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveSealKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(rawKey, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function unsealApiKey(sealed: string, secret: string): string | null {
  const parts = sealed.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0]!, 'base64url');
    const tag = Buffer.from(parts[1]!, 'base64url');
    const ciphertext = Buffer.from(parts[2]!, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveSealKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export function generateApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const token = crypto.randomBytes(24).toString('base64url');
  const rawKey = `ama_live_${token}`;
  return {
    rawKey,
    keyHash: hashApiKey(rawKey),
    keyPrefix: rawKey.slice(0, 14),
  };
}

/**
 * Transactional SQLite prepaid credit ledger for Stripe REST/MCP users.
 * Balances are NEVER cached in memory (per perf-memory & financial safety rules).
 */
export class CreditLedger {
  private readonly db: DatabaseSync;
  readonly recipeMetrics: RecipeMetrics;
  private monitors?: MonitorStore;

  /** Lazy so tools that only need the synchronous ledger create no monitor tables. */
  getMonitorStore(Store: typeof MonitorStore): MonitorStore {
    return this.monitors ??= new Store(this.db, (keyHash, credits, source, reference, recipe?: RecipeDebit) =>
      this.applyDebit(keyHash, credits, source, 'monitor:' + uniqueDebitId(keyHash, reference), true, recipe),
    );
  }

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 3000;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS api_accounts (
        api_key_hash TEXT PRIMARY KEY,
        key_prefix TEXT NOT NULL,
        label TEXT NOT NULL DEFAULT '',
        credits_remaining INTEGER NOT NULL DEFAULT 0 CHECK (credits_remaining >= 0),
        total_purchased INTEGER NOT NULL DEFAULT 0,
        total_consumed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS credit_events (
        event_id TEXT PRIMARY KEY,
        api_key_hash TEXT NOT NULL,
        delta_credits INTEGER NOT NULL,
        source TEXT NOT NULL,
        amount_usd REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_credit_events_account ON credit_events(api_key_hash, created_at);

      CREATE TABLE IF NOT EXISTS stripe_session_claims (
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

      CREATE INDEX IF NOT EXISTS idx_stripe_claims_expires ON stripe_session_claims(expires_at);

      CREATE TABLE IF NOT EXISTS schema_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    this.migrateToCentCreditsIfNeeded();
    this.recipeMetrics = new RecipeMetrics(this.db);
  }

  private migrateToCentCreditsIfNeeded(): void {
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.db
        .prepare("SELECT value FROM schema_meta WHERE key = 'ledger_unit_version'")
        .get() as { value: string } | undefined;
      if (existing?.value === LEDGER_UNIT_VERSION) {
        this.db.exec('COMMIT');
        return;
      }

      const counts = this.db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM api_accounts) AS accounts_count,
             (SELECT COUNT(*) FROM credit_events) AS events_count,
             (SELECT COUNT(*) FROM stripe_session_claims) AS claims_count`,
        )
        .get() as { accounts_count: number; events_count: number; claims_count: number };

      const hasLegacyRows =
        Number(counts.accounts_count) > 0 || Number(counts.events_count) > 0 || Number(counts.claims_count) > 0;

      if (hasLegacyRows) {
        this.db
          .prepare(
            `UPDATE api_accounts
             SET credits_remaining = credits_remaining * ?,
                 total_purchased = total_purchased * ?,
                 total_consumed = total_consumed * ?,
                 updated_at = ?`,
          )
          .run(LEGACY_CREDIT_SCALE_FACTOR, LEGACY_CREDIT_SCALE_FACTOR, LEGACY_CREDIT_SCALE_FACTOR, now);

        this.db
          .prepare('UPDATE credit_events SET delta_credits = delta_credits * ?')
          .run(LEGACY_CREDIT_SCALE_FACTOR);

        this.db
          .prepare('UPDATE stripe_session_claims SET credits = credits * ?')
          .run(LEGACY_CREDIT_SCALE_FACTOR);
      }

      this.db
        .prepare(
          `INSERT INTO schema_meta (key, value, updated_at)
           VALUES ('ledger_unit_version', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        )
        .run(LEDGER_UNIT_VERSION, now);

      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  getLedgerUnitVersion(): string {
    const row = this.db
      .prepare("SELECT value FROM schema_meta WHERE key = 'ledger_unit_version'")
      .get() as { value: string } | undefined;
    return row?.value ?? LEDGER_UNIT_VERSION;
  }

  createAccount(params: { label: string; initialCredits?: number; rawKey?: string }): {
    rawKey: string;
    keyHash: string;
    keyPrefix: string;
    creditsRemaining: number;
  } {
    const generated = params.rawKey
      ? {
          rawKey: params.rawKey,
          keyHash: hashApiKey(params.rawKey),
          keyPrefix: params.rawKey.slice(0, 14),
        }
      : generateApiKey();

    const initial = Math.max(0, Math.floor(params.initialCredits ?? 0));
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO api_accounts (api_key_hash, key_prefix, label, credits_remaining, total_purchased, total_consumed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .run(generated.keyHash, generated.keyPrefix, params.label, initial, initial, now, now);

    return {
      ...generated,
      creditsRemaining: initial,
    };
  }

  getBalanceByRawKey(rawKey: string): { exists: boolean; creditsRemaining: number; keyHash: string } {
    const keyHash = hashApiKey(rawKey);
    const row = this.db
      .prepare('SELECT credits_remaining FROM api_accounts WHERE api_key_hash = ?')
      .get(keyHash) as { credits_remaining: number } | undefined;
    if (!row) return { exists: false, creditsRemaining: 0, keyHash };
    return { exists: true, creditsRemaining: Number(row.credits_remaining), keyHash };
  }

  getAccountSummaryByRawKey(rawKey: string): CreditAccount | null {
    const keyHash = hashApiKey(rawKey);
    const row = this.db
      .prepare(
        `SELECT api_key_hash, key_prefix, label, credits_remaining, total_purchased, total_consumed, created_at, updated_at
         FROM api_accounts WHERE api_key_hash = ?`,
      )
      .get(keyHash) as
      | {
          api_key_hash: string;
          key_prefix: string;
          label: string;
          credits_remaining: number;
          total_purchased: number;
          total_consumed: number;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      apiKeyHash: row.api_key_hash,
      keyPrefix: row.key_prefix,
      label: row.label,
      creditsRemaining: Number(row.credits_remaining),
      totalPurchased: Number(row.total_purchased),
      totalConsumed: Number(row.total_consumed),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Atomically provision a new prepaid account for a Stripe Checkout Session,
   * storing an AES-256-GCM sealed key so the buyer can claim it on /checkout/success.
   * Strictly idempotent across Stripe webhook retries (keyed by stripe_session_id & event_id).
   */
  provisionFromStripeSession(params: {
    eventId: string;
    stripeSessionId: string;
    verifiedStripePayment?: VerifiedStripePayment;
    label: string;
    packId: string;
    credits: number;
    amountUsd: number;
    orderNo: string;
    sealSecret: string;
  }): StripeSessionProvisionResult {
    const credits = Math.max(1, Math.floor(params.credits));
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + CLAIM_WINDOW_MS).toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      // Opportunistically wipe expired sealed keys
      this.db
        .prepare('UPDATE stripe_session_claims SET sealed_key = NULL WHERE sealed_key IS NOT NULL AND expires_at <= ?')
        .run(now);

      const existingClaim = this.db
        .prepare(
          `SELECT c.api_key_hash, c.key_prefix, c.order_no, a.credits_remaining
           FROM stripe_session_claims c
           LEFT JOIN api_accounts a ON a.api_key_hash = c.api_key_hash
           WHERE c.stripe_session_id = ?`,
        )
        .get(params.stripeSessionId) as
        | { api_key_hash: string; key_prefix: string; order_no: string; credits_remaining: number | null }
        | undefined;

      if (existingClaim) {
        this.db.exec('COMMIT');
        return {
          provisioned: false,
          duplicate: true,
          keyHash: existingClaim.api_key_hash,
          keyPrefix: existingClaim.key_prefix,
          creditsRemaining: Number(existingClaim.credits_remaining ?? 0),
          orderNo: existingClaim.order_no,
        };
      }

      const existingEvent = this.db
        .prepare(
          `SELECT e.api_key_hash, a.key_prefix, a.credits_remaining
           FROM credit_events e
           LEFT JOIN api_accounts a ON a.api_key_hash = e.api_key_hash
           WHERE e.event_id = ?`,
        )
        .get(params.eventId) as
        | { api_key_hash: string; key_prefix: string | null; credits_remaining: number | null }
        | undefined;

      if (existingEvent) {
        this.db.exec('COMMIT');
        return {
          provisioned: false,
          duplicate: true,
          keyHash: existingEvent.api_key_hash,
          keyPrefix: existingEvent.key_prefix ?? '',
          creditsRemaining: Number(existingEvent.credits_remaining ?? 0),
          orderNo: params.orderNo,
        };
      }

      const generated = generateApiKey();
      const sealedKey = sealApiKey(generated.rawKey, params.sealSecret);

      this.db
        .prepare(
          `INSERT INTO api_accounts (api_key_hash, key_prefix, label, credits_remaining, total_purchased, total_consumed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .run(generated.keyHash, generated.keyPrefix, params.label, credits, credits, now, now);

      const paidUsd = params.verifiedStripePayment?.sessionId === params.stripeSessionId
        ? this.recipeMetrics.registerStripeLot(generated.keyHash, 0, credits, params.verifiedStripePayment)
        : undefined;
      this.db
        .prepare(
          `INSERT INTO credit_events (event_id, api_key_hash, delta_credits, source, amount_usd, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(params.eventId, generated.keyHash, credits, `stripe_new:${params.orderNo}`, paidUsd ?? params.amountUsd, now);

      this.db
        .prepare(
          `INSERT INTO stripe_session_claims (stripe_session_id, api_key_hash, key_prefix, sealed_key, credits, pack_id, order_no, created_at, expires_at, claimed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        )
        .run(
          params.stripeSessionId,
          generated.keyHash,
          generated.keyPrefix,
          sealedKey,
          credits,
          params.packId,
          params.orderNo,
          now,
          expiresAt,
        );

      this.db.exec('COMMIT');
      return {
        provisioned: true,
        duplicate: false,
        keyHash: generated.keyHash,
        keyPrefix: generated.keyPrefix,
        creditsRemaining: credits,
        orderNo: params.orderNo,
      };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  /**
   * Claim the newly provisioned API key for a completed Stripe Checkout session.
   * Permits page refresh within a 15-minute grace window after first reveal, then wipes sealed_key.
   */
  claimStripeSessionKey(params: {
    stripeSessionId: string;
    sealSecret: string;
    nowMs?: number;
  }): StripeSessionClaimResult {
    const nowMs = params.nowMs ?? Date.now();
    const nowIso = new Date(nowMs).toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const row = this.db
        .prepare(
          `SELECT stripe_session_id, key_prefix, sealed_key, credits, pack_id, order_no, expires_at, claimed_at
           FROM stripe_session_claims
           WHERE stripe_session_id = ?`,
        )
        .get(params.stripeSessionId) as
        | {
            stripe_session_id: string;
            key_prefix: string;
            sealed_key: string | null;
            credits: number;
            pack_id: string;
            order_no: string;
            expires_at: string;
            claimed_at: string | null;
          }
        | undefined;

      if (!row) {
        this.db.exec('COMMIT');
        return { status: 'not_found' };
      }

      const expiresMs = Date.parse(row.expires_at);
      if (!row.sealed_key || !Number.isFinite(expiresMs) || nowMs >= expiresMs) {
        if (row.sealed_key !== null) {
          this.db
            .prepare('UPDATE stripe_session_claims SET sealed_key = NULL WHERE stripe_session_id = ?')
            .run(params.stripeSessionId);
        }
        this.db.exec('COMMIT');
        return {
          status: row.claimed_at ? 'already_claimed' : 'expired',
          keyPrefix: row.key_prefix,
          credits: Number(row.credits),
          packId: row.pack_id,
          orderNo: row.order_no,
        };
      }

      if (row.claimed_at) {
        const claimedMs = Date.parse(row.claimed_at);
        if (!Number.isFinite(claimedMs) || nowMs - claimedMs > CLAIM_REFRESH_GRACE_MS) {
          this.db
            .prepare('UPDATE stripe_session_claims SET sealed_key = NULL WHERE stripe_session_id = ?')
            .run(params.stripeSessionId);
          this.db.exec('COMMIT');
          return {
            status: 'already_claimed',
            keyPrefix: row.key_prefix,
            credits: Number(row.credits),
            packId: row.pack_id,
            orderNo: row.order_no,
          };
        }
      }

      const rawKey = unsealApiKey(row.sealed_key, params.sealSecret);
      if (!rawKey) {
        this.db.exec('COMMIT');
        return {
          status: 'expired',
          keyPrefix: row.key_prefix,
          credits: Number(row.credits),
          packId: row.pack_id,
          orderNo: row.order_no,
        };
      }

      const firstClaimedIso = row.claimed_at ?? nowIso;
      if (!row.claimed_at) {
        this.db
          .prepare('UPDATE stripe_session_claims SET claimed_at = ? WHERE stripe_session_id = ?')
          .run(firstClaimedIso, params.stripeSessionId);
      }

      const graceUntilMs = Math.min(expiresMs, Date.parse(firstClaimedIso) + CLAIM_REFRESH_GRACE_MS);
      this.db.exec('COMMIT');
      return {
        status: 'claimed',
        apiKey: rawKey,
        keyPrefix: row.key_prefix,
        credits: Number(row.credits),
        packId: row.pack_id,
        orderNo: row.order_no,
        graceUntilIso: new Date(graceUntilMs).toISOString(),
      };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  /**
   * Idempotent Stripe checkout top-up keyed by Stripe event ID.
   */
  topupByKeyHash(params: {
    eventId: string;
    apiKeyHash: string;
    verifiedStripePayment?: VerifiedStripePayment;
    credits: number;
    amountUsd: number;
    source: string;
  }): TopupResult {
    const credits = Math.max(1, Math.floor(params.credits));
    const now = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const dup = this.db
        .prepare('SELECT event_id FROM credit_events WHERE event_id = ?')
        .get(params.eventId);
      const payment = params.source.startsWith('stripe:') ? params.verifiedStripePayment : undefined;
      if (dup || (payment && this.recipeMetrics.hasStripeLot(payment.sessionId))) {
        const cur = this.db
          .prepare('SELECT credits_remaining FROM api_accounts WHERE api_key_hash = ?')
          .get(params.apiKeyHash) as { credits_remaining: number } | undefined;
        this.db.exec('COMMIT');
        return {
          applied: false,
          duplicate: true,
          creditsRemaining: Number(cur?.credits_remaining ?? 0),
        };
      }

      const acc = this.db
        .prepare('SELECT total_purchased FROM api_accounts WHERE api_key_hash = ?')
        .get(params.apiKeyHash) as { total_purchased: number } | undefined;
      if (!acc) {
        this.db.exec('ROLLBACK');
        throw new Error('ACCOUNT_NOT_FOUND');
      }

      const paidUsd = payment && this.recipeMetrics.registerStripeLot(params.apiKeyHash, acc.total_purchased, credits, payment);
      this.db
        .prepare(
          `INSERT INTO credit_events (event_id, api_key_hash, delta_credits, source, amount_usd, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(params.eventId, params.apiKeyHash, credits, params.source, paidUsd ?? params.amountUsd, now);

      this.db
        .prepare(
          `UPDATE api_accounts
           SET credits_remaining = credits_remaining + ?,
               total_purchased = total_purchased + ?,
               updated_at = ?
           WHERE api_key_hash = ?`,
        )
        .run(credits, credits, now, params.apiKeyHash);

      const updated = this.db
        .prepare('SELECT credits_remaining FROM api_accounts WHERE api_key_hash = ?')
        .get(params.apiKeyHash) as { credits_remaining: number };

      this.db.exec('COMMIT');
      return {
        applied: true,
        duplicate: false,
        creditsRemaining: Number(updated.credits_remaining),
      };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  /**
   * Atomically debit 1 credit AFTER a successful HTTP 200 response is built.
   */
  debitOneByRawKey(rawKey: string, requestId: string): DebitResult {
    return this.debitCreditsByRawKey(rawKey, 1, requestId, 'api_debit');
  }

  hasDebit(keyHash: string, idempotencyKey: string): boolean {
    return this.hasDebitEvent(keyHash, uniqueDebitId(keyHash, idempotencyKey));
  }

  private hasDebitEvent(keyHash: string, eventId: string): boolean {
    return Boolean(this.db.prepare(
      'SELECT 1 FROM credit_events WHERE event_id = ? AND api_key_hash = ? AND delta_credits < 0',
    ).get(eventId, keyHash));
  }

  // Called only inside BEGIN IMMEDIATE. The caller commits both the debit
  // and any matching delivery record, or rolls back the entire operation.
  private applyDebit(keyHash: string, amount: number, source: string, eventId: string, checkDuplicate: boolean, recipe?: RecipeDebit): DebitResult {
    const row = this.db.prepare('SELECT credits_remaining, total_consumed, label FROM api_accounts WHERE api_key_hash = ?')
      .get(keyHash) as { credits_remaining: number; total_consumed: number; label: string } | undefined;
    if (!row) return { ok: false, creditsRemaining: 0, reason: 'INVALID_KEY' };
    const remaining = Number(row.credits_remaining);
    if (checkDuplicate && this.hasDebitEvent(keyHash, eventId)) {
      return { ok: false, creditsRemaining: remaining, reason: 'DUPLICATE_IDEMPOTENCY_KEY' };
    }
    if (remaining < amount) {
      return { ok: false, creditsRemaining: remaining, reason: 'INSUFFICIENT_CREDITS' };
    }
    const now = new Date().toISOString();
    this.db.prepare(
      `UPDATE api_accounts
       SET credits_remaining = credits_remaining - ?, total_consumed = total_consumed + ?, updated_at = ?
       WHERE api_key_hash = ? AND credits_remaining >= ?`,
    ).run(amount, amount, now, keyHash, amount);
    this.db.prepare(
      `INSERT INTO credit_events (event_id, api_key_hash, delta_credits, source, amount_usd, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
    ).run(eventId, keyHash, -amount, source, now);
    if (recipe) this.recipeMetrics.recordPrepaid(recipe, keyHash, row.label, row.total_consumed, amount);
    return { ok: true, creditsRemaining: remaining - amount };
  }

  /**
   * Atomically debit N credits AFTER a successful HTTP 200 / MCP response is built.
   */
  debitCreditsByRawKey(rawKey: string, credits: number, requestId: string, source = 'api_debit', idempotencyKey?: string, recipe?: RecipeDebit): DebitResult {
    const amount = Math.max(1, Math.floor(credits));
    const keyHash = hashApiKey(rawKey);
    const eventId = idempotencyKey ? uniqueDebitId(keyHash, idempotencyKey)
      : recipe ? `debit_recipe_${crypto.randomUUID()}`
      : `debit_${requestId}_${crypto.randomUUID().slice(0, 8)}`;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = this.applyDebit(keyHash, amount, source, eventId, Boolean(idempotencyKey), recipe);
      this.db.exec(result.ok ? 'COMMIT' : 'ROLLBACK');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw err;
    }
  }

  close(): void {
    this.monitors?.close();
    this.db.close();
  }
}
