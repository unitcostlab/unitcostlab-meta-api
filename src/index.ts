import { serve } from '@hono/node-server';
import { logEvent } from './core/logger.js';
import { createAppRuntime } from './core/runtime.js';
import {
  createApifyPpeCharger,
  isApifyStandardRunMode,
  runApifyStandardTask,
} from './shells/apify-entry.js';
import { createHttpApp } from './shells/http-server.js';

function main(): void {
  if (isApifyStandardRunMode()) {
    runApifyStandardTask()
      .then(() => {
        process.exit(0);
      })
      .catch((err) => {
        console.error(err instanceof Error ? err.message : String(err));
        process.exit(1);
      });
    return;
  }

  const apifyPort =
    process.env.ACTOR_WEB_SERVER_PORT ||
    process.env.ACTOR_STANDBY_PORT ||
    process.env.APIFY_CONTAINER_PORT;
  const runtime = createAppRuntime(
    apifyPort
      ? {
          configOverrides: {
            port: Number.parseInt(apifyPort, 10) || 8787,
          },
        }
      : undefined,
  );

  const apifyChargeFn = createApifyPpeCharger();
  const app = createHttpApp(runtime, { apifyChargeFn });

  const server = serve({
    fetch: app.fetch,
    hostname: runtime.config.host,
    port: runtime.config.port,
  });

  logEvent({
    level: 'info',
    event: 'server_started',
    meta: {
      host: runtime.config.host,
      port: runtime.config.port,
      x402_enabled: runtime.config.x402.enabled,
      apify_ppe_enabled: Boolean(apifyChargeFn),
      hts_release: runtime.htsStore.meta.releaseName,
      hts_records: runtime.htsStore.meta.recordCount,
    },
  });

  const shutdown = () => {
    logEvent({ level: 'info', event: 'server_shutting_down' });
    server.close(() => {
      runtime.close();
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main();
