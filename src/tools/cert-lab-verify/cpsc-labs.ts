import type { CertLabVerifyInput } from './schema.js';

export interface CpscLabSnapshot {
  source: string;
  as_of: string;
  scopes: string[];
  labs: Record<string, [name: string, country: string, scopes: number[]]>;
}

export interface CpscResult {
  as_of: string;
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

function normalizeScope(text: string) {
  return text.normalize('NFKC').toUpperCase().replace(/^ASTM\s*/, '').replace(/(?:PART|§|SECTION|CLAUSE)\s*/g, '')
    .replace(/\s+/g, '').replace(/[–—]/g, '-');
}

function normalizedName(s: string) {
  return s.normalize('NFKC').toUpperCase().replace(/LIMITED/g, 'LTD').replace(/COMPANY/g, 'CO').replace(/[^\p{L}\p{N}]+/gu, '');
}

export function checkCpscLab(input: CertLabVerifyInput, data: CpscLabSnapshot): CpscResult {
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
