/**
 * Production CLI to provision or top up a prepaid Stripe/Direct API key in the SQLite ledger.
 * Usage:
 *   node dist/cli/provision-key.js --label "monid-prod" --credits 1000
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.js';
import { CreditLedger } from '../core/credits.js';

function getArg(args: string[], flag: string, fallback = ''): string {
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1]) return args[idx + 1]!;
  return fallback;
}

function main(): void {
  const args = process.argv.slice(2);
  const label = getArg(args, '--label', 'manual-client');
  const credits = Number.parseInt(getArg(args, '--credits', '1020'), 10);
  const ledgerPathArg = getArg(args, '--ledger', '');

  if (!Number.isFinite(credits) || credits < 0) {
    console.error('Invalid --credits value');
    process.exit(2);
  }

  const config = loadConfig(ledgerPathArg ? { ledgerDbPath: ledgerPathArg } : undefined);
  const ledger = new CreditLedger(config.ledgerDbPath);
  try {
    const account = ledger.createAccount({ label, initialCredits: credits });
    console.log(
      JSON.stringify(
        {
          label,
          api_key: account.rawKey,
          api_key_hash: account.keyHash,
          key_prefix: account.keyPrefix,
          credits_remaining: account.creditsRemaining,
          ledger_db: config.ledgerDbPath,
        },
        null,
        2,
      ),
    );
  } finally {
    ledger.close();
  }
}

const entryArg = process.argv[1];
const isEntry =
  entryArg !== undefined &&
  fs.realpathSync(path.resolve(entryArg)) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isEntry) {
  main();
}
