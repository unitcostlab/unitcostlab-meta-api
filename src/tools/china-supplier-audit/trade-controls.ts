import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeEntityName } from './sanctions-store.js';
import type { OwnerRole, Party } from './schema.js';

export const CSL_SOURCE = 'https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.json';
export const CSL_FILE = 'us_trade_controls.json';
export const CSL_LISTS = ['EL', 'MEU', 'UVL', 'DPL', 'CMIC'] as const;
type List = typeof CSL_LISTS[number];

export interface ControlEntry {
  list: List;
  id: string;
  name: string;
  aliases?: string[];
  codes?: string[];
  addresses?: string[];
  start?: string;
  end?: string;
  notice?: string;
}
export interface ControlSnapshot {
  source: string;
  published: string;
  synced_at: string;
  updated: Record<List, string>;
  entries: ControlEntry[];
}
export interface PartyEvidence {
  role: Party | OwnerRole;
  names: string[];
  uscc?: string;
  otherCodes?: string[];
}
type Basis = 'NAME' | 'ALIAS' | 'USCC' | 'ADDRESS';
interface ControlMatch {
  party: Party | OwnerRole;
  list: List;
  match: Basis;
  ref: string;
  name?: string;
}
export interface TradeControls {
  status: 'REVIEW' | 'LIMITED_COVERAGE' | 'NO_EXACT_MATCH';
  as_of: string;
  refresh_required: boolean;
  hits: ControlMatch[];
  total_hits: number;
  review?: string[];
}

function isoDay(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

// Reject stale replacements and partial 200 responses. A long-unchanged source may
// be current, so use CSL's publication time for freshness and each source for rollback.
export function validControls(s: ControlSnapshot, base?: ControlSnapshot): boolean {
  if (s?.source !== CSL_SOURCE || !Array.isArray(s.entries) || s.entries.length > 20_000
      || !(Date.parse(s.synced_at) <= Date.now() + 60_000)
      || !(Date.parse(s.published) <= Date.parse(s.synced_at) + 60_000)
      || (base && (Date.parse(s.published) < Date.parse(base.published) ||
        Date.parse(s.synced_at) < Date.parse(base.synced_at)))) return false;
  const ids = new Set<string>();
  const count: Record<List, number> = { EL: 0, MEU: 0, UVL: 0, DPL: 0, CMIC: 0 };
  const thresholds: Record<List, number> = { EL: 2700, MEU: 50, UVL: 160, DPL: 300, CMIC: 50 };
  const strings = (a?: string[]) => a === undefined || (Array.isArray(a) && a.length <= 100 &&
    a.every(v => typeof v === 'string' && v.length > 0 && v.length <= 600));
  for (const r of s.entries) {
    if (!CSL_LISTS.includes(r?.list) || !/^[a-f\d]{3,64}$/i.test(r.id) || ids.has(r.list + r.id)
        || typeof r.name !== 'string' || !r.name || r.name.length > 600
        || !strings(r.aliases) || !strings(r.addresses) || !strings(r.codes)
        || (r.codes && !r.codes.every(c => /^[A-Z\d]{18}$/.test(c)))
        || (r.start !== undefined && !isoDay(r.start)) || (r.end !== undefined && !isoDay(r.end))
        || (r.notice !== undefined && !/^\d{1,3} FR \d{1,7}$/.test(r.notice))) return false;
    ids.add(r.list + r.id);
    count[r.list]++;
  }
  return CSL_LISTS.every(k => count[k] >= thresholds[k] && Date.parse(s.updated?.[k]) <= Date.parse(s.published) + 60_000
    && (!base || (Date.parse(s.updated[k]) >= Date.parse(base.updated[k]) &&
      count[k] >= base.entries.filter(e => e.list === k).length * 0.8)));
}

export function loadControls(rules: string, data = process.env.UNITCOST_EVIDENCE_DIR): ControlSnapshot {
  const read = (dir: string) => {
    const file = join(dir, CSL_FILE);
    if (statSync(file).size > 5 * 1024 * 1024) throw new Error('Oversize CSL snapshot');
    return JSON.parse(readFileSync(file, 'utf8')) as ControlSnapshot;
  };
  const bundled = read(rules);
  if (!validControls(bundled)) throw new Error('Invalid bundled trade controls');
  if (data) {
    try {
      const fresh = read(data);
      if (validControls(fresh, bundled)) return fresh;
      console.warn('[evidence] Incomplete or older CSL, using bundled data');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[evidence] Unreadable CSL refresh');
    }
  }
  return bundled;
}

const addressKey = (s: string) => normalizeEntityName(s)
  .replace(/\broad\b/g, 'rd').replace(/\bstreet\b/g, 'st').replace(/\broom\b/g, 'rm');

export class TradeControlIndex {
  private readonly index = new Map<string, { row: ControlEntry; basis: Basis }[]>();
  readonly published: string;
  readonly count: number;
  private readonly refreshed: number;

  constructor(snapshot: ControlSnapshot) {
    this.published = snapshot.published;
    this.refreshed = Math.min(Date.parse(snapshot.synced_at), Date.parse(snapshot.published) + 86_400_000);
    this.count = snapshot.entries.length;
    const add = (key: string, row: ControlEntry, basis: Basis) => {
      if (key.length < 4) return;
      const found = this.index.get(key) ?? [];
      found.push({ row, basis });
      this.index.set(key, found);
    };
    for (const r of snapshot.entries) {
      if (r.addresses) {
        // BIS "Address 01" is not a legal name. Never match a city/building fragment.
        for (const addr of r.addresses) add('a:' + addressKey(addr), r, 'ADDRESS');
      } else {
        add('n:' + normalizeEntityName(r.name), r, 'NAME');
        for (const alias of r.aliases ?? []) add('n:' + normalizeEntityName(alias), r, 'ALIAS');
      }
      for (const code of r.codes ?? []) add('i:' + code, r, 'USCC');
    }
  }

  screen(parties: PartyEvidence[], address?: string): TradeControls {
    const now = Date.now(), day = new Date(now).toISOString().slice(0, 10);
    const refresh = !Number.isFinite(this.refreshed) || now - this.refreshed > 7 * 86_400_000 || now < this.refreshed - 86_400_000;
    const matches = new Map<string, ControlMatch>();
    const review = new Set<string>();
    let limited = false;
    for (const { role, names, uscc, otherCodes } of parties) {
      if (!names.some(n => /[a-z]{2}/i.test(n) && !/\p{Script=Han}/u.test(n))) limited = true;
      const keys = names.map(n => 'n:' + normalizeEntityName(n));
      if (uscc) keys.unshift('i:' + uscc);
      if (otherCodes) keys.unshift(...otherCodes.map(code => 'i:' + code));
      if (role === 'supplier' && address) keys.push('a:' + addressKey(address));
      for (const key of keys) {
        for (const { row, basis } of this.index.get(key) ?? []) {
          const id = role + row.list + row.id;
          if (matches.has(id) || (row.start && day < row.start) || (row.end && day > row.end)) continue;
          review.add(role + ':' + row.list);
          matches.set(id, { party: role, list: row.list, match: basis, ref: row.notice ?? row.id, name: row.name });
        }
      }
    }
    // Give each party/list one slot before including alternative records.
    const first = new Map<string, ControlMatch>();
    for (const item of matches.values()) if (!first.has(item.party + item.list)) first.set(item.party + item.list, item);
    const hits = [...new Set([...first.values(), ...matches.values()])].slice(0, 8);
    return {
      status: hits.length ? 'REVIEW' : limited || refresh ? 'LIMITED_COVERAGE' : 'NO_EXACT_MATCH',
      as_of: this.published.slice(0, 10), refresh_required: refresh, hits, total_hits: matches.size,
      ...(hits.length ? { review: [...review] } : {}),
    };
  }
}
