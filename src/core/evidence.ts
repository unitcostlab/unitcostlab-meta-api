import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CpscLabSnapshot } from '../tools/cert-lab-verify/cpsc-labs.js';
import type { SanctionsSnapshotFile } from '../tools/china-supplier-audit/sanctions-store.js';

// Compare with the release at startup. A redeploy must not replace fresher official data.
export function loadEvidence(rulesDir: string, dir = process.env.UNITCOST_EVIDENCE_DIR) {
  function select<T>(filename: string, accept: (candidate: T, shipped: T) => boolean): T {
    const shipped = JSON.parse(readFileSync(join(rulesDir, filename), 'utf8')) as T;
    if (!dir) return shipped;
    try {
      const candidate = JSON.parse(readFileSync(join(dir, filename), 'utf8')) as T;
      if (accept(candidate, shipped)) return candidate;
      console.warn('[evidence] Older or incomplete snapshot, using bundled', filename);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.warn('[evidence] Cannot load refresh, using bundled', filename);
      }
    }
    return shipped;
  }

  const sanctions = select<SanctionsSnapshotFile>('us_sanctions_snapshot.json', (next, base) =>
    Date.parse(next.synced_at) >= Date.parse(base.synced_at) &&
    Date.parse(next.synced_at) <= Date.now() + 60_000 &&
    next.sources.length === base.sources.length &&
    base.sources.every((source, i) => {
      const row = next.sources[i];
      return row?.url === source.url && row.count >= source.count * 0.8 &&
        Date.parse(row.as_of ?? '') >= Date.parse(source.as_of ?? '');
    }) &&
    next.entries.length === next.sources.reduce((n, item) => n + item.count, 0) &&
    next.entries.every(item => item.id && item.name && Array.isArray(item.aliases))
  );
  const labs = select<CpscLabSnapshot>('us_cpsc_labs.json', (next, base) =>
    next.source === base.source && Date.parse(next.as_of) >= Date.parse(base.as_of) &&
    Date.parse(next.as_of) <= Date.now() &&
    next.scopes.length >= base.scopes.length * 0.8 &&
    Object.keys(next.labs).length >= Object.keys(base.labs).length * 0.8 &&
    Object.values(next.labs).every(([name, country, ids]) =>
      name && country && Array.isArray(ids) && ids.length && ids.every(id => Number.isInteger(id) && next.scopes[id]))
  );
  return { sanctions, labs };
}
