import { createHmac } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { logEvent } from './logger.js';

/** Supplied only by the signature-checked, paid, live USD Checkout webhook. */
export interface VerifiedStripePayment {
  sessionId: string;
  amountCents: number;
  customerId?: string;
}

interface Execution {
  output: unknown;
  upstreamCostUsd: number;
}

export interface RecipeDebit {
  recipeId: string;
  result: Execution;
}

export interface RecipeMetric {
  recipeId: string;
  status: number;
  channel: string;
  result?: Execution;
  settlementUnknown?: boolean;
  /** Settled ingredients observed before a failed execution, never a cost estimate. */
  partialCostUsd?: number;
  /** From the server's final exact-scheme settlement, never a request header. */
  x402?: {
    live: boolean;
    network: string;
    payTo: string;
    priceUsd: number;
    receipt?: {
      success: boolean;
      network: string;
      transaction: string;
      payer?: string;
      amount?: string;
    };
  };
}

const MICRO = 1_000_000;
const ratio = (n: number, d: number) => d ? n / d : null;
const internalLabel = /^(?:internal|smoke|test|sandbox|dev|qa|staff|demo)(?:$|[\s_:/.-])/i;
const counters = {
  attempts: 0, successes: 0, errors_503: 0,
  internal_calls: 0, unknown_calls: 0, external_paid_calls: 0,
  paid_buyers: 0, repeat_buyers: 0,
  settled_micro: 0, prepaid_micro: 0,
  upstream_micro: 0, unresolved_cost_calls: 0,
  cache_hits: 0, cache_lookups: 0,
};
type Totals = typeof counters;
const columns = Object.keys(counters) as (keyof Totals)[];

function usage(event: RecipeMetric): Totals {
  const row = { ...counters, attempts: 1, successes: Number(event.status === 200), errors_503: Number(event.status === 503) };
  const cost = event.result?.upstreamCostUsd ?? event.partialCostUsd;
  if (typeof cost === 'number' && cost >= 0 && Number.isSafeInteger(Math.round(cost * MICRO))) {
    row.upstream_micro = Math.round(cost * MICRO);
  } else {
    row.unresolved_cost_calls = 1;
  }
  if (!event.result) row.unresolved_cost_calls = 1;
  const output = event.result?.output as { sources?: unknown } | undefined;
  // The denominator is successful cache-eligible Monid reads. Free sources,
  // unavailable providers and skipped calls do not constitute cache misses.
  if (Array.isArray(output?.sources)) {
    for (const source of output.sources) {
      if (source?.kind !== 'monid') continue;
      if (source.status === 'UNAVAILABLE') row.unresolved_cost_calls = 1;
      if (source.status !== 'OK' && source.status !== 'CACHED') continue;
      row.cache_lookups++;
      if (source.status === 'CACHED') row.cache_hits++;
    }
  }
  return row;
}

function report(row: Totals, since: string | null) {
  const { upstream_micro, prepaid_micro, settled_micro, ...counts } = row;
  const revenue = prepaid_micro + settled_micro;
  const profit = revenue - upstream_micro;
  const incomplete = row.unresolved_cost_calls > 0 || row.unknown_calls > 0;
  return {
    ...counts,
    since,
    error_503_rate: ratio(row.errors_503, row.attempts),
    cache_hit_rate: ratio(row.cache_hits, row.cache_lookups),
    repurchase_rate: ratio(row.repeat_buyers, row.paid_buyers),
    settled_usd: settled_micro / MICRO,
    prepaid_revenue_usd: prepaid_micro / MICRO,
    realized_revenue_usd: revenue / MICRO,
    upstream_cost_usd: upstream_micro / MICRO,
    // Delivery revenue less observed upstream charges, before fees, refunds and hosting.
    gross_profit_usd: incomplete ? null : profit / MICRO,
    gross_margin_rate: incomplete ? null : ratio(profit, revenue),
  };
}

/**
 * Same SQLite connection and transaction as the ledger. No request logs or
 * in-memory buyer lists. Only receipts, per-buyer first purchase and totals
 * persist. Existing balances have no reliable live-payment evidence.
 */
export class RecipeMetrics {
  private readonly secret: string;
  private readonly add;

  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      INSERT OR IGNORE INTO schema_meta (key,value,updated_at)
        VALUES ('recipe_metric_key', hex(randomblob(32)), CURRENT_TIMESTAMP);
      CREATE TABLE IF NOT EXISTS recipe_totals (
        recipe_id TEXT PRIMARY KEY, since TEXT NOT NULL,
        ${columns.map(c => c + ' INTEGER NOT NULL').join(',')}
      );
      CREATE TABLE IF NOT EXISTS recipe_buyers (
        recipe_id TEXT NOT NULL, buyer TEXT NOT NULL, first_payment TEXT NOT NULL,
        repurchased INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (recipe_id,buyer)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS recipe_x402_receipts (payment TEXT PRIMARY KEY) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS recipe_stripe_lots (
        payment TEXT PRIMARY KEY, owner TEXT NOT NULL, buyer TEXT NOT NULL,
        start_credit INTEGER NOT NULL, end_credit INTEGER NOT NULL, paid_micro INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS recipe_lots_fifo ON recipe_stripe_lots(owner,end_credit);
    `);
    this.secret = String(db.prepare("SELECT value FROM schema_meta WHERE key='recipe_metric_key'").get()!.value);
    this.add = db.prepare(`
      INSERT INTO recipe_totals(recipe_id,since,${columns.join(',')})
        VALUES (?,?,${columns.map(() => '?').join(',')})
      ON CONFLICT(recipe_id) DO UPDATE SET
        ${columns.map(c => `${c}=${c}+excluded.${c}`).join(',')}`);
  }

  private digest(scope: string, value: string) {
    return createHmac('sha256', this.secret).update(scope + ':' + value).digest('hex');
  }

  private increment(id: string, row: Totals) {
    if (!/^R\d{2}$/.test(id)) throw new Error('Invalid recipe ID');
    this.add.run(id, new Date().toISOString(), ...columns.map(c => row[c]));
  }

  /** Trusted Stripe ingress only. No inferred value from credit_events.amount_usd or SKU price. */
  registerStripeLot(keyHash: string, start: number, credits: number, payment: VerifiedStripePayment) {
    if (!/^cs_live_[a-zA-Z0-9]+$/.test(payment.sessionId) || !Number.isSafeInteger(payment.amountCents) ||
        payment.amountCents <= 0 || !Number.isSafeInteger(payment.amountCents * 10_000)) return;
    const customer = payment.customerId;
    const buyer = customer && /^cus_[a-zA-Z0-9]+$/.test(customer)
      ? this.digest('stripe-customer', customer)
      : this.digest('stripe-account', keyHash);
    this.db.prepare(`INSERT INTO recipe_stripe_lots
      (payment,owner,buyer,start_credit,end_credit,paid_micro) VALUES (?,?,?,?,?,?)`)
      .run(this.digest('stripe-session', payment.sessionId), this.digest('owner', keyHash),
        buyer, start, start + credits, payment.amountCents * 10_000);
    return payment.amountCents / 100;
  }

  hasStripeLot(sessionId: string) {
    return Boolean(this.db.prepare('SELECT 1 FROM recipe_stripe_lots WHERE payment=?')
      .get(this.digest('stripe-session', sessionId)));
  }

  private purchase(id: string, row: Totals, buyer: string, payment: string) {
    const first = this.db.prepare(
      'INSERT OR IGNORE INTO recipe_buyers(recipe_id,buyer,first_payment) VALUES (?,?,?)',
    ).run(id, buyer, payment);
    if (first.changes) row.paid_buyers++;
    else {
      const repeat = this.db.prepare(`UPDATE recipe_buyers SET repurchased=1
        WHERE recipe_id=? AND buyer=? AND first_payment<>? AND repurchased=0`).run(id, buyer, payment);
      if (repeat.changes) row.repeat_buyers++;
    }
  }

  /** Runs inside the debit transaction. Consumption includes non-recipe debits. */
  recordPrepaid(debit: RecipeDebit, keyHash: string, label: string, consumed: number, credits: number) {
    const row = usage({ ...debit, channel: 'stripe_credit', status: 200 });
    if (internalLabel.test(label.trim())) {
      row.internal_calls++;
    } else {
      const end = consumed + credits;
      // Each overlapping pack supplies at least one credit. Stop at the first
      // future pack, including when the account also has unverified credits.
      const lots = this.db.prepare(`SELECT buyer,payment,start_credit,end_credit,paid_micro
        FROM recipe_stripe_lots WHERE owner=? AND end_credit>? ORDER BY end_credit LIMIT ?`)
        .iterate(this.digest('owner', keyHash), consumed, credits);
      for (const lot of lots) {
        const start = Number(lot.start_credit);
        if (start >= end) break;
        const length = Number(lot.end_credit) - start;
        // Cumulative rounding assigns exactly the amount paid over a full pack.
        const allocated = (n: number) => Math.round(Number(lot.paid_micro) * Math.min(length, Math.max(0, n - start)) / length);
        const micro = allocated(end) - allocated(consumed);
        if (micro <= 0) continue;
        row.prepaid_micro += micro;
        this.purchase(debit.recipeId, row, String(lot.buyer), String(lot.payment));
      }
      if (row.prepaid_micro) row.external_paid_calls++;
      else row.unknown_calls++;
    }
    this.increment(debit.recipeId, row);
  }

  private settle(event: RecipeMetric, row: Totals) {
    const x = event.x402;
    const receipt = x?.receipt;
    const payer = typeof receipt?.payer === 'string' ? receipt.payer.toLowerCase() : undefined;
    if (!x?.live || x.network !== 'eip155:8453' || payer === x.payTo.toLowerCase()) {
      if (x) row.internal_calls++;
      else row.unknown_calls++;
      return;
    }
    const micro = Math.round(x.priceUsd * MICRO);
    if (!receipt || receipt.success !== true || receipt.network !== x.network ||
        !/^0x[0-9a-f]{64}$/i.test(receipt.transaction) || !payer || !/^0x[0-9a-f]{40}$/.test(payer) ||
        !Number.isSafeInteger(micro) || micro <= 0 ||
        (receipt.amount !== undefined && receipt.amount !== String(micro))) {
      row.unknown_calls++;
      return;
    }
    const payment = this.digest('base-tx', receipt.transaction.toLowerCase());
    if (!this.db.prepare('INSERT OR IGNORE INTO recipe_x402_receipts(payment) VALUES (?)').run(payment).changes) {
      row.unknown_calls++;
      return;
    }
    this.purchase(event.recipeId, row, this.digest('base-wallet', payer), payment);
    row.external_paid_calls++;
    row.settled_micro = micro;
  }

  /** Post-execution outcomes only. A gateway challenge or invalid input is not an execution. */
  record(event: RecipeMetric) {
    if (event.status !== 200 && event.status !== 503 && !event.result) return;
    const row = usage(event);
    if (event.status !== 200 || event.channel !== 'x402') {
      if (event.status === 200) {
        if (event.channel === 'open_dev') row.internal_calls++;
        else row.unknown_calls++;
      } else if (event.settlementUnknown) row.unknown_calls++;
      this.increment(event.recipeId, row);
      return;
    }
    this.db.exec('SAVEPOINT record_recipe_payment');
    try {
      this.settle(event, row);
      this.increment(event.recipeId, row);
      this.db.exec('RELEASE record_recipe_payment');
    } catch (error) {
      this.db.exec('ROLLBACK TO record_recipe_payment; RELEASE record_recipe_payment');
      throw error;
    }
  }

  /** A platform may already have settled. Never convert delivery to a retryable 503 on telemetry failure. */
  recordAfterDelivery(event: RecipeMetric) {
    try {
      this.record(event);
    } catch {
      logEvent({ level: 'error', event: 'recipe_metrics_write_failed', status: event.status });
    }
  }

  /** Promise.all may reject before a parallel, already dispatched ingredient settles. */
  recordLateCost(recipeId: string, microUsd: number) {
    if (!Number.isSafeInteger(microUsd) || microUsd <= 0) return;
    try {
      this.db.prepare('UPDATE recipe_totals SET upstream_micro=upstream_micro+? WHERE recipe_id=?')
        .run(microUsd, recipeId);
    } catch {
      logEvent({ level: 'error', event: 'recipe_metrics_late_cost_write_failed' });
    }
  }

  snapshot(recipes?: readonly { id: string }[]) {
    const rows = this.db.prepare(`SELECT recipe_id,since,${columns.join(',')} FROM recipe_totals ORDER BY recipe_id`)
      .all() as unknown as (Totals & { recipe_id: string; since: string })[];
    const byId = new Map(rows.map(({ recipe_id, since, ...row }) => [recipe_id, report(row, since)]));
    if (!recipes) return Object.fromEntries(byId);
    return Object.fromEntries(recipes.map(({ id }) => [id, byId.get(id) ?? report(counters, null)]));
  }
}
