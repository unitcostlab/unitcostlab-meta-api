import { createHmac, timingSafeEqual } from 'node:crypto';

export type VerifiedMonitorWebhook = { idempotencyKey: string; job_id: string } & (
  | { event: 'REPORT_READY'; version: number }
  | { event: 'COVERAGE_GAP'; version: number | null }
);

/**
 * Standalone Node receiver. Pass the unparsed request body. Persist the returned
 * idempotencyKey with the receiver's action in one transaction before sending 2xx.
 * A null version indicates a gap without a report. Never claim a report on that signal.
 */
export function verifyMonitorWebhook(
  headers: Pick<Headers, 'get'>, rawBody: Uint8Array | string, secret: string, nowMs = Date.now(),
): VerifiedMonitorWebhook | null {
  const key = headers.get('Idempotency-Key');
  const timestamp = headers.get('X-UnitCostLab-Timestamp');
  const signature = headers.get('X-UnitCostLab-Signature');
  if (!secret.trim() || !key || !/^[a-f0-9]{64}$/.test(key) ||
      !signature || !/^sha256=[a-f0-9]{64}$/.test(signature) ||
      !timestamp || !/^\d{1,12}$/.test(timestamp) || !Number.isFinite(nowMs) ||
      Math.abs(Math.floor(nowMs / 1_000) - Number(timestamp)) > 300 ||
      !rawBody.length || rawBody.length > 1024) return null;

  const expected = createHmac('sha256', secret).update(`${timestamp}.${key}.`).update(rawBody).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) return null;

  try {
    const data = JSON.parse(Buffer.from(rawBody).toString('utf8'));
    const { event, job_id, version } = data;
    if (typeof job_id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(job_id) ||
        Object.keys(data).length !== 3 ||
        (event !== 'REPORT_READY' && event !== 'COVERAGE_GAP')) return null;
    if (event === 'COVERAGE_GAP' && version === null) return { idempotencyKey: key, event, job_id, version };
    if (!Number.isSafeInteger(version) || version < 1) return null;
    return { idempotencyKey: key, event, job_id, version };
  } catch {
    return null;
  }
}
