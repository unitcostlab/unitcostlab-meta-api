import type { CertLabVerifyInput } from './schema.js';

export interface CpscLabSnapshot {
  source: string;
  as_of: string;
  scopes: string[];
  labs: Record<string, [name: string, country: string, scopes: number[]]>;
}

export interface CpscResult {
  as_of: string;
  refresh_required?: boolean;
  status: 'NOT_IN_SNAPSHOT' | 'LISTED' | 'IDENTITY_CONFLICT' | 'SCOPE_GAP' | 'SCOPE_REVIEW' | 'SCOPES_LISTED';
  name?: string;
  country?: string;
  name_check?: 'MATCH' | 'REVIEW';
  country_match?: boolean;
  // Zero-based offsets into the supplied cpsc_scopes, preserving order, duplicates and unknowns.
  listed_indices?: number[];
  missing_indices?: number[];
  unknown_indices?: number[];
}

export function normalizeScope(text: string) {
  const raw = text.normalize('NFKC').trim().toUpperCase().replace(/[–—]/g, '-')
    .replace(/^(4(?:\.\d+)+(?:\(\d+\))?)\s*\(ASTM (F963-(?:23|16\/F963-17))\)$/, '$2 $1');
  // Never turn a malformed identifier into a listed one by removing digit
  // separators or guessing where a standard's edition and clause meet.
  const toy = /^(?:ASTM\s*)?F\s*963-(23|16\/F963-17|16|17)(?:\s+|\s*(?:§|SECTION|CLAUSE|:)\s*)(4(?:\.\d+)+(?:\(\d+\))?)$/.exec(raw);
  if (toy) return 'F963-' + toy[1] + ' ' + toy[2];
  const cfr = /^16\s*CFR\s*(?:PART\s*|§\s*)?(\d{4}(?:\.\d+)?(?:\(A\)\(\d+\))?)(?:\s*(HDXRF))?$/.exec(raw);
  if (cfr) return '16CFR' + cfr[1] + (cfr[2] ?? '');
  return raw.startsWith('CPSC-CH-') ? raw.replace(/\s+/g, ' ') : 'UNRESOLVED ' + raw;
}

export function normalizedName(s: string) {
  return s.normalize('NFKC').toUpperCase().replace(/LIMITED/g, 'LTD').replace(/COMPANY/g, 'CO').replace(/[^\p{L}\p{N}]+/gu, '');
}

// A CPC may print only the testing laboratory's name and country. Do not
// permit name-only substitution if it could indicate multiple accepted IDs.
export function uniqueCpscName(data: CpscLabSnapshot, name: string, country: string) {
  const expected = normalizedName(name);
  let id: string | undefined;
  for (const key in data.labs) {
    const [branch, location] = data.labs[key]!;
    if (country !== location || normalizedName(branch) !== expected) continue;
    if (id) return;
    id = key;
  }
  return id;
}

export function checkCpscLab(input: Pick<CertLabVerifyInput, 'cpsc_lab_id' | 'cpsc_scopes' | 'lab_name' | 'lab_country'>, data: CpscLabSnapshot): CpscResult {
  const lab = data.labs[input.cpsc_lab_id!];
  if (!lab) return { as_of: data.as_of, status: 'NOT_IN_SNAPSHOT' };
  const [name, country, ids] = lab;
  const result: CpscResult = { as_of: data.as_of, status: 'LISTED', name, country };
  if (input.cpsc_scopes) {
    const listed: number[] = [], missing: number[] = [], unknown: number[] = [];
    const catalog = data.scopes.map(normalizeScope);
    input.cpsc_scopes.forEach((request, i) => {
      const key = normalizeScope(request);
      const index = catalog.indexOf(key);
      if (index < 0) unknown.push(i);
      else if (ids.includes(index)) listed.push(i);
      else if (key === '16CFR1303' && ids.includes(catalog.indexOf('16CFR1303HDXRF'))) unknown.push(i);
      else missing.push(i);
    });
    result.listed_indices = listed;
    result.missing_indices = missing;
    result.unknown_indices = unknown;
    result.status = missing.length ? 'SCOPE_GAP' : unknown.length ? 'SCOPE_REVIEW' : 'SCOPES_LISTED';
  }
  if (input.lab_country) result.country_match = input.lab_country === country;
  if (input.lab_name) result.name_check = normalizedName(input.lab_name) === normalizedName(name) ? 'MATCH' : 'REVIEW';
  if (result.country_match === false || result.name_check === 'REVIEW') result.status = 'IDENTITY_CONFLICT';
  return result;
}
