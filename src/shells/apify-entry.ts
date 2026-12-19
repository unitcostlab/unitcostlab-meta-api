import { serve } from '@hono/node-server';
import { logEvent } from '../core/logger.js';
import { createAppRuntime } from '../core/runtime.js';
import { createHttpApp } from './http-server.js';

export interface ApifyChargePayload {
  eventName: string;
  count?: number;
  requestId: string;
  result: {
    output: unknown;
    upstreamCostUsd: number;
    responseBytes: number;
  };
}

/**
 * Lightweight Apify Pay-Per-Event (PPE) charging client using Apify's official v2 Run Charge REST endpoint.
 * Runs ONLY after HTTP 200 / MCP tool success. Never charges on 400/429/503.
 * Each unitcost-credit event unit is worth $0.01. Use the tool’s declared credit count.
 */
export function createApifyPpeCharger(): ((payload: ApifyChargePayload) => Promise<void>) | undefined {
  const token = process.env.APIFY_TOKEN?.trim();
  const runId = process.env.APIFY_ACTOR_RUN_ID?.trim() || process.env.ACTOR_RUN_ID?.trim();
  const apiBase = (process.env.APIFY_API_BASE_URL || 'https://api.apify.com').replace(/\/+$/, '');

  if (!token || !runId) return undefined;

  return async ({ eventName, count, requestId }) => {
    const safeCount = Math.max(1, Math.floor(count ?? 1));
    const url = `${apiBase}/v2/actor-runs/${encodeURIComponent(runId)}/charge`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': requestId,
      },
      body: JSON.stringify({ eventName, count: safeCount }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      logEvent({
        level: 'warn',
        event: 'apify_ppe_charge_failed',
        request_id: requestId,
        channel: 'apify',
        status: res.status,
        error_code: `APIFY_HTTP_${res.status}`,
      });
    }
  };
}

export function startApifyStandbyServer(): void {
  const port = Number.parseInt(
    process.env.ACTOR_WEB_SERVER_PORT ||
      process.env.ACTOR_STANDBY_PORT ||
      process.env.APIFY_CONTAINER_PORT ||
      process.env.PORT ||
      '8787',
    10,
  );
  const runtime = createAppRuntime({
    configOverrides: {
      port: Number.isFinite(port) ? port : 8787,
    },
  });

  const apifyChargeFn = createApifyPpeCharger();
  const app = createHttpApp(runtime, { apifyChargeFn });

  const server = serve({
    fetch: app.fetch,
    hostname: runtime.config.host,
    port: runtime.config.port,
  });

  logEvent({
    level: 'info',
    event: 'apify_standby_started',
    channel: 'apify',
    meta: {
      port: runtime.config.port,
      ppe_enabled: Boolean(apifyChargeFn),
      hts_release: runtime.htsStore.meta.releaseName,
      hts_records: runtime.htsStore.meta.recordCount,
      sanctions_records: runtime.sanctionsStore.totalEntries,
    },
  });

  const shutdown = () => {
    server.close(() => {
      runtime.close();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const isDirectEntry =
  process.argv[1] && (process.argv[1].endsWith('apify-entry.ts') || process.argv[1].endsWith('apify-entry.js'));
if (isDirectEntry) {
  startApifyStandbyServer();
}
