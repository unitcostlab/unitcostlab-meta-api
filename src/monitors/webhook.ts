import { createHash, createHmac } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { fetch as publicFetch } from 'undici';
import { normalizePublicDomain, safePublicFetch, UnsafeTargetError } from '../core/safe-http.js';
import { captureMissingRuns, createOutbox, type Delivery, MAX_ATTEMPTS } from './webhook-outbox.js';

type NetworkOptions = NonNullable<Parameters<typeof safePublicFetch>[1]>;

export interface MonitorWebhookAccount {
  url: string;
  /** Exact HTTPS destinations, including the path. No wildcard hosts or redirects. */
  allowlist: readonly string[];
  secret: string;
}

export interface MonitorWebhookOptions extends Pick<NetworkOptions, 'lookupFn' | 'fetchImpl'> {
  db: DatabaseSync;
  now?: () => number;
  /** Server-side configuration only, indexed by API key hash. Defaults to MONITOR_WEBHOOKS_JSON. */
  accounts?: Readonly<Record<string, MonitorWebhookAccount>>;
}

export interface MonitorWebhookEvent {
  keyHash: string;
  jobId: string;
  version: number;
  materialChange: boolean;
}

export interface MonitorWebhook {
  /** Synchronous, inside finishRun after inserting (job_id, version). */
  enqueue(event: MonitorWebhookEvent): boolean;
  /** Once per runDue, outside any transaction. */
  drain(): Promise<{ delivered: number; retried: number; failed: number; skipped: number }>;
}

function configuredAccounts(): MonitorWebhookOptions['accounts'] {
  const raw = process.env.MONITOR_WEBHOOKS_JSON;
  if (!raw) return;
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // An invalid opt-in must neither disable monitoring nor leak configuration in errors.
    return;
  }
}

function destination(accounts: MonitorWebhookOptions['accounts'], keyHash: string) {
  if (!accounts || !Object.hasOwn(accounts, keyHash)) return;
  const account = accounts[keyHash];
  if (!account || typeof account.secret !== 'string' || !account.secret.trim() ||
      typeof account.url !== 'string' || !Array.isArray(account.allowlist) ||
      !account.allowlist.includes(account.url) || /[\s\\#]/.test(account.url)) return;
  const url = URL.parse(account.url);
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password ||
      !normalizePublicDomain(url.hostname)) return;
  return { url: url.href, secret: account.secret };
}

const BATCH_SIZE = 8;

class InactiveDelivery extends Error {}

// RFC 9110 §10.2.3. A receiver may defer a retry, never accelerate it.
function retryAfter(header: string | null, at: number) {
  if (!header) return 0;
  if (/^\d+$/.test(header)) return at + Number(header) * 1_000;
  const date = Date.parse(header);
  return Number.isFinite(date) && new Date(date).toUTCString() === header ? date : 0;
}

/**
 * REPORT_READY means a new or restored report. COVERAGE_GAP has a version
 * for a partial report and null for a missed run. No automatic claim or debit.
 * See webhook-verify.ts for the standalone receiver and deduplication contract.
 */
export function createMonitorWebhook({
  db, now = Date.now, accounts = configuredAccounts(), lookupFn, fetchImpl = publicFetch,
}: MonitorWebhookOptions): MonitorWebhook {
  const boxes = { report: createOutbox(db, 'report'), gap: createOutbox(db, 'gap') };
  captureMissingRuns(db, Object.keys(accounts ?? {}).filter(key => destination(accounts, key)));

  const missing = db.prepare(`
    SELECT r.coverage_complete, j.expires_at FROM monitor_jobs j JOIN monitor_runs r USING (job_id)
    WHERE j.key_hash = ? AND j.job_id = ? AND r.scheduled_at = ? AND j.expires_at > ? AND j.state = 'active'
      AND NOT EXISTS (SELECT 1 FROM monitor_runs newer WHERE newer.job_id = j.job_id
        AND newer.scheduled_at > r.scheduled_at AND newer.coverage_complete = 1)
  `);
  const report = db.prepare(`
    SELECT r.coverage_complete, j.expires_at, c.kind FROM monitor_jobs j JOIN monitor_reports r USING (job_id)
    LEFT JOIN monitor_report_changes c USING (job_id, version)
    WHERE j.key_hash = ? AND j.job_id = ? AND r.version = ? AND j.expires_at > ? AND j.state = 'active'
  `);
  const insert = db.prepare(`
    INSERT INTO monitor_webhook_outbox(key_hash, job_id, version, next_attempt_at)
    VALUES (?, ?, ?, ?) ON CONFLICT(job_id, version) DO NOTHING
  `);

  async function deliver(row: Delivery) {
    if (row.status === 'failed') return 'failed';
    const { job_id, ref, kind, key_hash, attempts } = row;
    const version = kind === 'report' ? ref : null;
    function record(status: 'delivered' | 'retried' | 'failed' | 'skipped', error: string | null = null, retryAt: number | null = null) {
      const result = boxes[kind].finish.run(retryAt !== null ? 'pending' : status, retryAt, error, job_id, ref, key_hash, attempts);
      return result.changes ? status : 'skipped';
    }
    const target = destination(accounts, key_hash);
    const source = kind === 'report' ? report : missing;
    const current = () => source.get(key_hash, job_id, ref, now());
    const metadata = current();
    if (!target || !metadata) return record('skipped');
    const expiresAt = Number(metadata.expires_at);
    function retry(error: string, notBefore = 0) {
      const due = Math.max(now() + 60_000 * 2 ** (attempts - 1), notBefore);
      return attempts < MAX_ATTEMPTS && due < expiresAt ? record('retried', error, due) : record('failed', error);
    }

    const event = metadata.coverage_complete === 0 ? 'COVERAGE_GAP' : 'REPORT_READY';
    const body = JSON.stringify({ event, job_id, version });
    const namespace = kind === 'report' ? 'monitor.v1' : 'monitor.gap.v1';
    const key = createHash('sha256').update(JSON.stringify([namespace, key_hash, job_id, ref])).digest('hex');
    const timestamp = String(Math.floor(now() / 1000));
    const signature = createHmac('sha256', target.secret).update(`${timestamp}.${key}.${body}`).digest('hex');
    let status: number;
    let notBefore = 0;
    let abort = false;
    try {
      const result = await safePublicFetch(target.url, {
        timeoutMs: 4_000, maxRedirects: 0, maxBytes: 0, lookupFn,
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
          'X-UnitCostLab-Timestamp': timestamp,
          'X-UnitCostLab-Signature': `sha256=${signature}`,
        },
        fetchImpl: async (url, init) => {
          // DNS can take time. Recheck ownership and cancellation immediately before the pinned POST.
          const live = destination(accounts, key_hash);
          if (!current() || live?.url !== url || live.secret !== target.secret) throw new InactiveDelivery();
          const response = await fetchImpl(url, { ...init, method: 'POST', body });
          notBefore = retryAfter(response.headers.get('retry-after'), now());
          abort = response.headers.get('webhook-delivery') === 'abort-message';
          // Only the status and delivery controls matter. Don't wait for a streaming response.
          await response.body?.cancel();
          return response;
        },
      });
      status = result.status;
    } catch (error) {
      if (error instanceof InactiveDelivery) return record('skipped');
      if (error instanceof UnsafeTargetError) return record('failed', 'unsafe_target');
      return retry('transport_error');
    }
    if (status >= 200 && status < 300) return record('delivered');
    const transient = status === 408 || status === 429 || status >= 500;
    const error = `http_${status}`;
    return transient && !abort ? retry(error, notBefore) : record('failed', error);
  }

  return {
    enqueue({ keyHash, jobId, version, materialChange }) {
      if (!destination(accounts, keyHash)) return false;
      const at = now();
      const metadata = report.get(keyHash, jobId, version, at);
      if (!metadata) return false;
      // Use the immutable verdict for this version, even if the job has since run again.
      // Older reports predate monitor_report_changes and carry only the coverage flag.
      const changed = metadata.kind == null
        ? materialChange === true || metadata.coverage_complete === 0
        : ['BASELINE', 'CHANGED', 'COVERAGE_GAP', 'COVERAGE_RESTORED'].includes(String(metadata.kind));
      if (!changed) return false;
      return insert.run(keyHash, jobId, version, at).changes === 1;
    },
    async drain() {
      const at = now();
      const gaps = boxes.gap.take(at, BATCH_SIZE / 2);
      const rows = [...gaps, ...boxes.report.take(at, BATCH_SIZE - gaps.length)];
      const totals = { delivered: 0, retried: 0, failed: 0, skipped: 0 };
      for (const outcome of await Promise.all(rows.map(deliver))) totals[outcome]++;
      return totals;
    },
  };
}
