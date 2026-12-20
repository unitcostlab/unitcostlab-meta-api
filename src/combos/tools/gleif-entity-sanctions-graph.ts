import { z } from 'zod';
import type { SanctionsStore } from '../../tools/china-supplier-audit/sanctions-store.js';

export function normName(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function sanctionsSnapshotCurrent(store: SanctionsStore, now: number): boolean {
  const synced = Date.parse(store.syncedAt);
  const age = now - synced;
  if (!Number.isFinite(age) || age < -60_000 || age > 7 * 86_400_000 || store.totalEntries < 1 ||
      !Array.isArray(store.sources) || store.sources.length !== 2) return false;
  const [dhs, ofac] = ['DHS', 'OFAC'].map(prefix => store.sources.find(row => row.name?.split(' ')[0] === prefix));
  if (!dhs || !ofac || !store.sources.every(source => Number.isSafeInteger(source.count) && source.count > 0) ||
    dhs.count + ofac.count !== store.totalEntries) return false;
  // DHS reports Last Updated, which can stay unchanged for months. OFAC
  // reports dataAsOf, subject to the same seven-day rule as the full store.
  // Legacy undated fixtures may still identify hits but cannot clear a payee.
  if (dhs.as_of !== undefined || ofac.as_of !== undefined) {
    if (!store.sources.every(s => z.string().date().safeParse(s.as_of).success && Date.parse(s.as_of!) <= synced) ||
        synced - Date.parse(ofac.as_of!) > 7 * 86_400_000) return false;
  }
  // The shared store validates official publications at construction. For
  // custom snapshots, check membership too: total row count misses a swapped
  // list. The backing rows are read locally, never exposed or copied.
  if (dhs.url === 'https://www.dhs.gov/uflpa-entity-list' || ofac.url.startsWith('https://sanctionslistservice.ofac.treas.gov/')) {
    return store.complete;
  }
  const rows = store['entries'];
  if (!Array.isArray(rows) || rows.length !== store.totalEntries) return false;
  let a = 0, b = 0;
  for (const row of rows) {
    if (row.list === 'DHS_UFLPA') a++;
    if (row.list === 'OFAC_SDN') b++;
  }
  return a === dhs.count && b === ofac.count;
}
