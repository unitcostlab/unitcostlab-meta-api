import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { loadEvidence } from '../src/core/evidence.js';

it('uses newer verified evidence independently and falls back after a truncated feed or source rollback', t => {
  const root = mkdtempSync(join(tmpdir(), 'ucl-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = mkdtempSync(join(root, 'daily-'));
  const write = (folder: string, name: string, value: unknown) =>
    writeFileSync(join(folder, name), JSON.stringify(value));
  const list = 'us_sanctions_snapshot.json';
  const labs = 'us_cpsc_labs.json';
  const baseline = {
    synced_at: '2025-01-02T00:00:00Z', sources: [{ url: 'DHS', count: 1, as_of: '2025-01-01' }],
    entries: [{ id: 'A', name: 'Example', aliases: [] }],
  };
  const directory = { source: 'CPSC', as_of: '2025-01-01', scopes: ['16 CFR 1501'], labs: { '1234': ['Test', 'US', [0]] } };
  write(root, list, baseline);
  write(root, labs, directory);
  assert.deepEqual(loadEvidence(root, dir), { sanctions: baseline, labs: directory });
  const fresh = { ...baseline, synced_at: '2025-01-03T00:00:00Z' };
  const updated = { ...directory, as_of: '2025-01-03' };
  write(dir, list, fresh);
  write(dir, labs, updated);
  assert.deepEqual(loadEvidence(root, dir), { sanctions: fresh, labs: updated });
  write(dir, labs, { ...updated, labs: { '1234': ['Test', 'US', [1]] } });
  assert.deepEqual(loadEvidence(root, dir), { sanctions: fresh, labs: directory });
  write(dir, labs, updated);
  write(dir, list, { ...fresh, sources: [{ url: 'DHS', count: 1, as_of: '2024-12-01' }] });
  assert.deepEqual(loadEvidence(root, dir), { sanctions: baseline, labs: updated });
  writeFileSync(join(dir, list), '{"entries":[');
  assert.deepEqual(loadEvidence(root, dir), { sanctions: baseline, labs: updated });
});
