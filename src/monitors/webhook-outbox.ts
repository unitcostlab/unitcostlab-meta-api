import type { DatabaseSync } from 'node:sqlite';

export const MAX_ATTEMPTS = 3;
const LEASE_MS = 30_000;

export interface Delivery {
  key_hash: string;
  job_id: string;
  kind: 'report' | 'gap';
  ref: number;
  attempts: number;
  status: 'sending' | 'failed';
}

// Keep the existing report FK and queue intact. A missed run has no billable
// version, so its ownership, deduplication and retention follow monitor_runs.
export function createOutbox(db: DatabaseSync, kind: Delivery['kind']) {
  const report = kind === 'report';
  const table = report ? 'monitor_webhook_outbox' : 'monitor_webhook_gaps';
  const source = report ? 'monitor_reports' : 'monitor_runs';
  const ref = report ? 'version' : 'scheduled_at';
  const index = report ? 'monitor_webhook_due' : 'monitor_webhook_gap_due';
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${table} (
      job_id TEXT NOT NULL,
      ${ref} INTEGER NOT NULL,
      key_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER,
      last_error TEXT,
      PRIMARY KEY (job_id, ${ref}),
      FOREIGN KEY (job_id, ${ref}) REFERENCES ${source}(job_id, ${ref}) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS ${index} ON ${table}(next_attempt_at) WHERE next_attempt_at IS NOT NULL;
  `);

  // One atomic claim across schedulers. A crashed worker consumes its attempt.
  const claim = db.prepare(`
    UPDATE ${table} SET
      status = CASE WHEN attempts = ${MAX_ATTEMPTS} THEN 'failed' ELSE 'sending' END,
      next_attempt_at = CASE WHEN attempts < ${MAX_ATTEMPTS} THEN ? END,
      last_error = CASE WHEN attempts = ${MAX_ATTEMPTS} THEN 'interrupted' ELSE last_error END,
      attempts = min(attempts + 1, ${MAX_ATTEMPTS})
    WHERE rowid IN (
      SELECT rowid FROM ${table}
      WHERE next_attempt_at <= ? ORDER BY next_attempt_at, rowid LIMIT ?
    )
    RETURNING key_hash, job_id, '${kind}' AS kind, ${ref} AS ref, attempts, status
  `);
  const finish = db.prepare(`
    UPDATE ${table} SET status = ?, next_attempt_at = ?, last_error = ?
    WHERE job_id = ? AND ${ref} = ? AND key_hash = ? AND attempts = ? AND status = 'sending'
  `);
  return {
    take(at: number, limit: number) {
      return claim.all(at + LEASE_MS, at, limit) as unknown as Delivery[];
    },
    finish,
  };
}

/**
 * finishRun writes monitor_runs even when analysis produces no report. Capture
 * the first missing run atomically, on this writer only. Never persist URLs or
 * secrets, scan idle jobs, or alert on old runs when an account first opts in.
 */
export function captureMissingRuns(db: DatabaseSync, enabled: string[]) {
  db.exec(`
    CREATE TEMP TABLE IF NOT EXISTS monitor_webhook_enabled (key_hash TEXT PRIMARY KEY);
    DELETE FROM temp.monitor_webhook_enabled;
  `);
  if (!enabled.length) return;
  const enable = db.prepare('INSERT INTO temp.monitor_webhook_enabled VALUES (?)');
  for (const key of enabled) enable.run(key);
  db.exec(`
    CREATE TEMP TRIGGER IF NOT EXISTS monitor_webhook_missing_run AFTER INSERT ON main.monitor_runs
    WHEN NEW.outcome IN ('FAILED', 'NO_NEW_SAMPLES', 'INSUFFICIENT_CREDITS')
    BEGIN
      INSERT INTO monitor_webhook_gaps (key_hash, job_id, scheduled_at, next_attempt_at)
      SELECT j.key_hash, j.job_id, NEW.scheduled_at, NEW.finished_at
      FROM monitor_jobs j JOIN monitor_webhook_enabled e USING (key_hash)
      WHERE j.job_id = NEW.job_id AND j.state = 'active' AND j.expires_at > NEW.finished_at
        AND COALESCE((SELECT coverage_complete FROM monitor_runs
          WHERE job_id = NEW.job_id AND scheduled_at < NEW.scheduled_at
          ORDER BY scheduled_at DESC LIMIT 1), 1) = 1;
    END;
  `);
}
