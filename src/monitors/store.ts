import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { DebitResult } from '../core/credits.js';
import { MonitorAnalyzer, type Analysis } from './analyzer.js';
import { limits, MonitorError, productBySlug, snapshot, type JobSpec } from './contracts.js';
import type { MonitorDefinition } from './types.js';
import { createMonitorWebhook } from './webhook.js';
import type { ChangeSummary } from './insights.js';

const hour = 3_600_000;
const iso = (ms: number | null) => ms === null ? null : new Date(ms).toISOString();
const missing = () => new MonitorError(404, 'JOB_NOT_FOUND');
const budget = () => new MonitorError(409, 'PAUSED_BUDGET_CAP');

type Debit = (hash: string, credits: number, source: string, reference: string) => DebitResult;
export interface Delivery {
  product: string;
  job_id?: string;
  version?: number;
  change?: { kind: string; previous_version: number | null; comparison: ChangeSummary | null };
  result: Record<string, unknown>;
  as_of: string | null;
  elapsed_ms: number;
  coverage_complete: boolean;
  sample_count: number;
  credits_charged: number;
  credits_remaining: number;
}
type Deliver = (data: Delivery) => Response;

interface Job {
  job_id: string; product: string; state: 'active' | 'paused' | 'PAUSED_BUDGET_CAP';
  created_at: number; expires_at: number; next_run_at: number; last_run_at: number | null;
  interval_hours: number; max_credits: number; credits_per_report: number; spent_credits: number;
  latest_version: number; reported_count: number; last_outcome: string | null;
  sample_count: number; coverage_complete: number; first_at: number; last_at: number;
  report_mode: 'all_updates' | 'changes_only'; last_coverage: number | null;
}
export interface DueJob extends Job {
  key_hash: string; lease: string; input_json: string; previous: string | null;
}

const summary = `SELECT j.job_id, j.product,
  coalesce(p.report_mode,'all_updates') AS report_mode,
  (SELECT coverage_complete FROM monitor_runs WHERE job_id=j.job_id ORDER BY scheduled_at DESC LIMIT 1) AS last_coverage,
  CASE WHEN j.budget_paused THEN 'PAUSED_BUDGET_CAP' ELSE j.state END AS state, j.created_at, j.expires_at, j.next_run_at,
  j.last_run_at, j.last_outcome, j.interval_hours, j.max_credits, j.credits_per_report, j.spent_credits,
  j.latest_version, j.reported_count, j.run_count, j.empty_runs, j.failed_runs,
  j.max_pages_per_run, j.max_cost_per_run_usd, j.max_monthly_cost_usd,
  s.sample_count, s.first_at, s.last_at, s.coverage_complete, s.pages_fetched, s.truncated_by_budget, s.upstream_cost_usd
  FROM monitor_jobs j JOIN monitor_snapshots s USING(job_id)
  LEFT JOIN monitor_preferences p USING(job_id)
  WHERE j.key_hash = ? AND j.expires_at > ?`;

function describeJob(row: Job) {
  const { last_coverage, ...metadata } = row;
  return {
    ...metadata, created_at: iso(row.created_at), expires_at: iso(row.expires_at),
    next_run_at: row.state === 'active' && row.next_run_at < row.expires_at ? iso(row.next_run_at) : null,
    last_run_at: iso(row.last_run_at), first_at: iso(row.first_at), last_at: iso(row.last_at),
    coverage_complete: Boolean(row.coverage_complete), truncated_by_budget: false,
    last_run_complete: last_coverage === null ? null : Boolean(last_coverage),
    coverage_gap: !(last_coverage ?? row.coverage_complete),
    outstanding_credits: row.latest_version * row.credits_per_report - row.spent_credits,
    budget_slots_left: Math.floor(row.max_credits / row.credits_per_report) - row.latest_version,
    pending_samples: row.sample_count - row.reported_count,
  };
}

export class MonitorStore {
  readonly analyzer = new MonitorAnalyzer();
  readonly webhook: ReturnType<typeof createMonitorWebhook>;
  private closed = false;

  constructor(private readonly db: DatabaseSync, private readonly debit: Debit) {
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS monitor_jobs (
        job_id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, product TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','paused')),
        created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, interval_hours INTEGER NOT NULL,
        next_run_at INTEGER NOT NULL, last_run_at INTEGER, last_outcome TEXT,
        run_count INTEGER NOT NULL DEFAULT 0, empty_runs INTEGER NOT NULL DEFAULT 0,
        failed_runs INTEGER NOT NULL DEFAULT 0, lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0,
        credits_per_report INTEGER NOT NULL CHECK(credits_per_report > 0),
        max_credits INTEGER NOT NULL CHECK(max_credits BETWEEN credits_per_report AND ${limits.max_credits_per_job}),
        spent_credits INTEGER NOT NULL DEFAULT 0 CHECK(spent_credits BETWEEN 0 AND max_credits),
        max_pages_per_run INTEGER NOT NULL DEFAULT 0 CHECK(max_pages_per_run=0),
        max_cost_per_run_usd REAL NOT NULL DEFAULT 0 CHECK(max_cost_per_run_usd=0),
        max_monthly_cost_usd REAL NOT NULL DEFAULT 0 CHECK(max_monthly_cost_usd=0),
        latest_version INTEGER NOT NULL DEFAULT 0, reported_count INTEGER NOT NULL DEFAULT 0,
        budget_paused INTEGER AS ((latest_version + 1) * credits_per_report > max_credits)
      );
      CREATE INDEX IF NOT EXISTS monitor_owner ON monitor_jobs(key_hash, expires_at, job_id);
      CREATE INDEX IF NOT EXISTS monitor_due ON monitor_jobs(next_run_at, job_id) WHERE state='active' AND budget_paused=0;
      CREATE INDEX IF NOT EXISTS monitor_expiry ON monitor_jobs(expires_at);
      CREATE TABLE IF NOT EXISTS monitor_snapshots (
        job_id TEXT PRIMARY KEY REFERENCES monitor_jobs(job_id) ON DELETE CASCADE,
        input_json TEXT NOT NULL, sample_count INTEGER NOT NULL CHECK(sample_count BETWEEN 1 AND ${limits.max_samples}),
        first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, coverage_complete INTEGER NOT NULL,
        source_route TEXT NOT NULL DEFAULT 'authorized_upload', schema_version INTEGER NOT NULL DEFAULT 1,
        pages_fetched INTEGER NOT NULL DEFAULT 0, truncated_by_budget INTEGER NOT NULL DEFAULT 0,
        upstream_cost_usd REAL NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS monitor_reports (
        job_id TEXT NOT NULL REFERENCES monitor_jobs(job_id) ON DELETE CASCADE, version INTEGER NOT NULL,
        created_at INTEGER NOT NULL, as_of INTEGER NOT NULL, sample_count INTEGER NOT NULL,
        coverage_complete INTEGER NOT NULL, elapsed_ms INTEGER NOT NULL, result_json TEXT NOT NULL,
        claimed_at INTEGER, PRIMARY KEY (job_id, version)
      );
      CREATE TABLE IF NOT EXISTS monitor_runs (
        job_id TEXT NOT NULL REFERENCES monitor_jobs(job_id) ON DELETE CASCADE, scheduled_at INTEGER NOT NULL,
        finished_at INTEGER NOT NULL, outcome TEXT NOT NULL, coverage_complete INTEGER NOT NULL,
        pages_fetched INTEGER NOT NULL DEFAULT 0, truncated_by_budget INTEGER NOT NULL DEFAULT 0,
        upstream_cost_usd REAL NOT NULL DEFAULT 0, PRIMARY KEY(job_id, scheduled_at)
      );
      CREATE TABLE IF NOT EXISTS monitor_preferences (
        job_id TEXT PRIMARY KEY REFERENCES monitor_jobs(job_id) ON DELETE CASCADE,
        report_mode TEXT NOT NULL CHECK(report_mode IN ('all_updates','changes_only'))
      );
      CREATE TABLE IF NOT EXISTS monitor_report_changes (
        job_id TEXT NOT NULL, version INTEGER NOT NULL, kind TEXT NOT NULL, comparison_json TEXT,
        PRIMARY KEY(job_id,version),
        FOREIGN KEY(job_id,version) REFERENCES monitor_reports(job_id,version) ON DELETE CASCADE
      );
    `);
    this.webhook = createMonitorWebhook({ db });
  }

  private write<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = work();
      this.db.exec('COMMIT');
      return out;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private save(id: string, data: ReturnType<typeof snapshot>) {
    this.db.prepare(`INSERT INTO monitor_snapshots(job_id,input_json,sample_count,first_at,last_at,coverage_complete)
      VALUES (?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET input_json=excluded.input_json,
      sample_count=excluded.sample_count, first_at=excluded.first_at, last_at=excluded.last_at,
      coverage_complete=excluded.coverage_complete`)
      .run(id, data.json, data.count, data.first, data.last, Number(data.complete));
  }

  create(hash: string, product: MonitorDefinition, spec: JobSpec, now = Date.now()) {
    if (spec.max_credits < product.credits) throw new MonitorError(400, 'BUDGET_BELOW_ONE_REPORT');
    const data = snapshot(product, spec.input);
    return this.write(() => {
      const { n } = this.db.prepare('SELECT count(*) AS n FROM monitor_jobs WHERE key_hash=? AND expires_at>?')
        .get(hash, now) as { n: number };
      if (n >= limits.max_jobs_per_key) throw new MonitorError(409, 'JOB_LIMIT');
      const id = randomUUID();
      this.db.prepare(`INSERT INTO monitor_jobs(job_id,key_hash,product,created_at,expires_at,interval_hours,
        next_run_at,credits_per_report,max_credits) VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(id, hash, product.slug, now, now + 24 * hour * spec.retention_days, spec.interval_hours,
          now, product.credits, spec.max_credits);
      this.save(id, data);
      if (spec.report_mode) {
        this.db.prepare('INSERT INTO monitor_preferences(job_id,report_mode) VALUES (?,?)').run(id, spec.report_mode);
      }
      return this.status(hash, id, now);
    });
  }

  list(hash: string, now = Date.now()) {
    const rows = this.db.prepare(summary + ' ORDER BY j.expires_at, j.job_id LIMIT ?')
      .all(hash, now, limits.max_jobs_per_key) as unknown as Job[];
    return rows.map(describeJob);
  }

  status(hash: string, id: string, now = Date.now()) {
    const row = this.db.prepare(summary + ' AND j.job_id=?').get(hash, now, id) as unknown as Job | undefined;
    if (!row) throw missing();
    const versions = this.db.prepare(`SELECT version, created_at, claimed_at, coverage_complete, c.kind
      FROM monitor_reports LEFT JOIN monitor_report_changes c USING(job_id,version)
      WHERE job_id=? ORDER BY version DESC LIMIT ?`).all(id, limits.max_samples);
    return {
      ...describeJob(row),
      reports: versions.map(r => ({
        version: Number(r.version), created_at: iso(Number(r.created_at)), claimed: r.claimed_at !== null,
        change: r.kind ?? 'UNASSESSED', claim_credits: r.claimed_at === null ? row.credits_per_report : 0,
        coverage_complete: Boolean(r.coverage_complete),
      })),
    };
  }

  append(hash: string, id: string, samples: NonNullable<Parameters<typeof snapshot>[2]>,
    products: readonly MonitorDefinition[], now = Date.now()) {
    return this.write(() => {
      const job = this.db.prepare(`SELECT j.product, j.state, j.budget_paused, s.input_json, s.sample_count
        FROM monitor_jobs j JOIN monitor_snapshots s USING(job_id)
        WHERE j.key_hash=? AND j.job_id=? AND j.expires_at>?`).get(hash, id, now);
      if (!job) throw missing();
      if (job.budget_paused) throw budget();
      if (job.state !== 'active') throw new MonitorError(409, 'JOB_PAUSED');
      const data = snapshot(productBySlug(products, String(job.product)), JSON.parse(String(job.input_json)), samples);
      const added = data.count - Number(job.sample_count);
      if (added) this.save(id, data);
      return { job_id: id, added, sample_count: data.count };
    });
  }

  setPaused(hash: string, id: string, paused: boolean, now = Date.now()) {
    return this.write(() => {
      const target = paused ? 'paused' : 'active';
      // Do not reset the due date. Rapid pause/resume cannot defeat the requested cadence.
      this.db.prepare(`UPDATE monitor_jobs SET state=?, lease=NULL, lease_until=0
        WHERE key_hash=? AND job_id=? AND expires_at>? AND state=?`)
        .run(target, hash, id, now, paused ? 'active' : 'paused');
      const job = this.status(hash, id, now);
      if (job.state === 'PAUSED_BUDGET_CAP') throw budget();
      return job;
    });
  }

  remove(hash: string, id: string, now = Date.now()) {
    if (!this.db.prepare('DELETE FROM monitor_jobs WHERE key_hash=? AND job_id=? AND expires_at>?')
      .run(hash, id, now).changes) throw missing();
  }

  private charge(hash: string, price: number, source: string, reference: string) {
    const debit = this.debit(hash, price, source, reference);
    if (!debit.ok) {
      const status = debit.reason === 'DUPLICATE_IDEMPOTENCY_KEY' ? 409 : debit.reason === 'INVALID_KEY' ? 401 : 402;
      throw new MonitorError(status, debit.reason ?? 'INSUFFICIENT_CREDITS', {
        credits_remaining: debit.creditsRemaining, credits_required: price,
      });
    }
    return debit.creditsRemaining;
  }

  // Build the complete 200 response before COMMIT. A serialization error or
  // delivery failure rolls back the account, credit event and claim together.
  private delivery(work: () => Response) {
    return this.write(() => {
      const response = work();
      if (response.status !== 200 || !response.body) throw new MonitorError(503, 'DELIVERY_FAILED');
      return response;
    });
  }

  async preview(hash: string, product: MonitorDefinition, input: unknown, retry: string | undefined, deliver: Deliver) {
    const data = snapshot(product, input);
    const analysis = await this.analyzer.analyze(product.slug, data.json);
    const result = JSON.parse(analysis.resultJson);
    const source = 'monitor_preview:' + product.slug;
    return this.delivery(() => deliver({
      product: product.slug, as_of: iso(data.last), elapsed_ms: analysis.elapsedMs,
      coverage_complete: data.complete, sample_count: data.count, result,
      credits_charged: product.credits,
      credits_remaining: this.charge(hash, product.credits, source, source + ':' + (retry ?? randomUUID())),
    }));
  }

  claim(hash: string, id: string, version: number, deliver: Deliver, now = Date.now()) {
    return this.delivery(() => {
      const row = this.db.prepare(`SELECT j.product, j.credits_per_report, j.spent_credits, j.max_credits,
        r.result_json, r.claimed_at, r.as_of, r.sample_count, r.elapsed_ms, r.coverage_complete, a.credits_remaining,
        c.kind, CASE WHEN prior.claimed_at IS NOT NULL THEN c.comparison_json END AS comparison_json
        FROM monitor_jobs j JOIN monitor_reports r USING(job_id)
        LEFT JOIN monitor_report_changes c ON c.job_id=r.job_id AND c.version=r.version
        LEFT JOIN monitor_reports prior ON prior.job_id=r.job_id AND prior.version=r.version-1
        JOIN api_accounts a ON a.api_key_hash=j.key_hash
        WHERE j.key_hash=? AND j.job_id=? AND r.version=? AND j.expires_at>?`).get(hash, id, version, now);
      if (!row) throw new MonitorError(404, 'REPORT_NOT_FOUND');
      const result = JSON.parse(String(row.result_json));
      const product = String(row.product);
      let remaining = Number(row.credits_remaining);
      let price = 0;
      if (row.claimed_at === null) {
        price = Number(row.credits_per_report);
        if (Number(row.spent_credits) + price > Number(row.max_credits)) throw budget();
        remaining = this.charge(hash, price, 'monitor_report:' + product, `report:${id}:${version}`);
        this.db.prepare('UPDATE monitor_reports SET claimed_at=? WHERE job_id=? AND version=?').run(now, id, version);
        this.db.prepare('UPDATE monitor_jobs SET spent_credits=spent_credits+? WHERE job_id=?').run(price, id);
      }
      return deliver({
        product, job_id: id, version, result, as_of: iso(Number(row.as_of)), elapsed_ms: Number(row.elapsed_ms),
        change: {
          kind: String(row.kind ?? 'UNASSESSED'), previous_version: version > 1 ? version - 1 : null,
          comparison: row.comparison_json ? JSON.parse(String(row.comparison_json)) : null,
        },
        coverage_complete: Boolean(row.coverage_complete), sample_count: Number(row.sample_count),
        credits_charged: price, credits_remaining: remaining,
      });
    });
  }

  purge(now: number) {
    return Number(this.db.prepare(`DELETE FROM monitor_jobs WHERE job_id IN
      (SELECT job_id FROM monitor_jobs WHERE expires_at<=? ORDER BY expires_at LIMIT 32)`).run(now).changes);
  }

  takeDue(now: number): DueJob | undefined {
    // One short SQLite write grants a renewable-by-recovery lease. A crashed
    // process leaves the scheduled time intact, and no transaction spans CPU work.
    const lease = randomUUID();
    const row = this.db.prepare(`UPDATE monitor_jobs SET lease=?, lease_until=? WHERE job_id=(
      SELECT job_id FROM monitor_jobs WHERE state='active' AND budget_paused=0 AND next_run_at<=?
      AND lease_until<=? AND expires_at>? ORDER BY next_run_at, job_id LIMIT 1) RETURNING job_id`)
      .get(lease, now + 30_000, now, now, now);
    if (!row) return;
    return this.db.prepare(`SELECT j.*, s.sample_count, s.first_at, s.last_at, s.coverage_complete,
      coalesce(p.report_mode,'all_updates') AS report_mode,
      (SELECT coverage_complete FROM monitor_runs WHERE job_id=j.job_id ORDER BY scheduled_at DESC LIMIT 1) AS last_coverage,
      CASE WHEN j.reported_count<s.sample_count THEN s.input_json ELSE '' END AS input_json, r.result_json AS previous
      FROM monitor_jobs j JOIN monitor_snapshots s USING(job_id)
      LEFT JOIN monitor_preferences p USING(job_id)
      LEFT JOIN monitor_reports r ON r.job_id=j.job_id AND r.version=j.latest_version AND j.reported_count<s.sample_count
      WHERE j.job_id=? AND j.lease=?`)
      .get(row.job_id!, lease) as unknown as DueJob | undefined;
  }

  finishRun(job: DueJob, analysis: Analysis | null, now: number) {
    if (this.closed) return false;
    // An old missing page remains in the evidence history. A new, complete
    // upload can still restore coverage for this interval.
    const complete = analysis ? Number(analysis.complete ?? job.coverage_complete) : 0;
    const kind = !job.latest_version ? 'BASELINE'
      : job.last_coverage !== null && complete !== job.last_coverage ? (complete ? 'COVERAGE_RESTORED' : 'COVERAGE_GAP')
      : analysis?.materialChange ? 'CHANGED' : 'UNCHANGED';
    const skip = kind === 'UNCHANGED' && job.report_mode === 'changes_only';
    const outcome = analysis ? (skip ? 'NO_CHANGE' : 'REPORTED') : job.input_json ? 'FAILED' : 'NO_NEW_SAMPLES';
    const interval = job.interval_hours * hour;
    // Missed slots coalesce into one run, keeping the original cadence.
    const next = job.next_run_at + (Math.floor((now - job.next_run_at) / interval) + 1) * interval;
    const version = job.latest_version + Number(outcome === 'REPORTED');
    return this.write(() => {
      const changed = this.db.prepare(`UPDATE monitor_jobs SET next_run_at=?, last_run_at=?, last_outcome=?,
        lease=NULL, lease_until=0, run_count=run_count+1, empty_runs=empty_runs+?, failed_runs=failed_runs+?,
        latest_version=?, reported_count=? WHERE job_id=? AND lease=? AND state='active' AND expires_at>?`)
        .run(next, now, outcome, Number(outcome === 'NO_NEW_SAMPLES'), Number(outcome === 'FAILED'),
          version, analysis ? job.sample_count : job.reported_count, job.job_id, job.lease, now);
      if (!changed.changes) return false; // Paused, revoked, expired or superseded while the worker ran.
      this.db.prepare(`INSERT INTO monitor_runs(job_id,scheduled_at,finished_at,outcome,coverage_complete)
        VALUES(?,?,?,?,?)`).run(job.job_id, job.next_run_at, now, outcome, complete);
      if (outcome === 'NO_CHANGE') return 'NO_CHANGE' as const;
      if (analysis) {
        this.db.prepare(`INSERT INTO monitor_reports(job_id,version,created_at,as_of,sample_count,
          coverage_complete,elapsed_ms,result_json) VALUES (?,?,?,?,?,?,?,?)`)
          .run(job.job_id, version, now, job.last_at, job.sample_count, complete,
            analysis.elapsedMs, analysis.resultJson);
        this.db.prepare(`INSERT INTO monitor_report_changes(job_id,version,kind,comparison_json)
          VALUES(?,?,?,?)`).run(job.job_id, version, kind, analysis.changes ? JSON.stringify(analysis.changes) : null);
        this.webhook.enqueue({
          keyHash: job.key_hash, jobId: job.job_id, version,
          materialChange: version === 1 || analysis.materialChange,
        });
      }
      return true;
    });
  }

  get isClosed() { return this.closed; }

  close() {
    this.closed = true;
    this.analyzer.close();
  }
}
