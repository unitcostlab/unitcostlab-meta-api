#!/usr/bin/env tsx
import { runHtsSyncCli } from '../src/cli/sync-usitc-hts.js';

runHtsSyncCli().catch((err) => {
  console.error('[sync:hts] Failed:', err);
  process.exit(1);
});
