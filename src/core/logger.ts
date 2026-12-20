export interface RequestLogRecord {
  ts: string;
  level: 'info' | 'warn' | 'error';
  event: string;
  request_id?: string;
  channel?: 'x402' | 'apify' | 'stripe_credit' | 'monid' | 'rapidapi' | 'zyla' | 'mcpize' | 'open_dev';
  route?: string;
  status?: number;
  charged?: boolean;
  execution_mode?: string;
  cache_hit?: boolean;
  upstream_cost_usd?: number;
  latency_ms?: number;
  response_bytes?: number;
  error_code?: string;
  meta?: Record<string, unknown>;
}

export function logEvent(record: Omit<RequestLogRecord, 'ts'>): void {
  if (process.env.LOG_SILENT === '1') return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    ...record,
  });
  if (record.level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}
