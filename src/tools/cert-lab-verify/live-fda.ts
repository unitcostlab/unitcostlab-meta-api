import type { BoundedTtlCache } from '../../core/cache.js';
import type { DeviceIndex } from './device-evidence.js';
import { isoDay, today } from './certificate-excerpts.js';

export interface OpenFdaRegistrationRecord {
  found: boolean;
  upstreamError?: boolean;
  registrationNumber: string;
  registrationLink?: 'LINKED' | 'NOT_LISTED';
  updated?: string;
  firmName: string | null;
  countryCode: string | null;
  statusCode: string | null;
  expiryYear: string | null;
  establishmentTypes: string[];
  hasUsAgent: boolean;
  listedProducts: string[];
}

export interface OpenFda510kRecord {
  found: boolean;
  upstreamError?: boolean;
  kNumber: string;
  updated?: string;
  decisionDescription?: string;
  withdrawn?: boolean;
  applicant: string | null;
  deviceName: string | null;
  decisionCode: string | null;
  decisionDate: string | null;
  productCode: string | null;
}

export type OpenFdaRegistrationFetcher = (
  registrationNumber: string,
  timeoutMs: number,
  premarket?: string,
) => Promise<OpenFdaRegistrationRecord>;

export type OpenFda510kFetcher = (kNumber: string, timeoutMs: number) => Promise<OpenFda510kRecord>;

export interface OpenFdaCacheEntry {
  kind: 'registration' | '510k' | 'device';
  device?: DeviceIndex;
  registration?: OpenFdaRegistrationRecord;
  k510?: OpenFda510kRecord;
}

interface RawOpenFdaRegItem {
  k_number?: string;
  pma_number?: string;
  establishment_type?: string[];
  registration?: {
    registration_number?: string;
    fei_number?: string;
    name?: string;
    iso_country_code?: string;
    status_code?: string;
    reg_expiry_date_year?: string;
    us_agent?: { name?: string; business_name?: string; phone_number?: string };
    owner_operator?: { firm_name?: string };
  };
  products?: Array<{
    product_code?: string;
    openfda?: { device_name?: string; device_class?: string };
  }>;
}

interface RawOpenFda510kItem {
  pma_number?: string;
  supplement_number?: string;
  withdrawal_date?: string;
  trade_name?: string;
  decision_description?: string;
  k_number?: string;
  applicant?: string;
  device_name?: string;
  decision_code?: string;
  decision_date?: string;
  product_code?: string;
}

// A structured no-match response differs from proxies returning 404, empty 200s and wrong identifiers.
export async function query<T>(endpoint: 'registrationlisting' | '510k' | 'pma' | 'udi' | 'recall', search: string, limit: number, timeoutMs: number) {
  const args = new URLSearchParams({ search, limit: String(limit) });
  if (endpoint === 'pma') args.set('sort', 'decision_date:asc');
  if (endpoint === 'recall') args.set('sort', 'event_date_initiated:desc');
  const res = await fetch('https://api.fda.gov/device/' + endpoint + '.json?' + args, {
    headers: { Accept: 'application/json', 'User-Agent': 'UnitCostLab-MetaAPI/1.2' },
    signal: AbortSignal.timeout(timeoutMs), redirect: 'error',
  });
  if (!res.body || (!res.ok && res.status !== 404)) {
    await res.body?.cancel();
    throw new Error('openFDA HTTP ' + res.status);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > 2_000_000) throw new Error('Oversize openFDA response');
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
    error?: { code?: string; message?: string };
    results?: T[];
    meta?: { last_updated?: string; results?: { total?: number } };
  };
  if (res.status === 404 && data.error?.code === 'NOT_FOUND' && data.error.message === 'No matches found!') return null;
  if (!res.ok || !Array.isArray(data.results) || !data.results.length || data.results.length > limit || data.error) {
    throw new Error('Invalid openFDA payload');
  }
  const date = data.meta?.last_updated;
  if (date !== undefined && (!date || isoDay(date) !== date || date > today())) throw new Error('Invalid openFDA data date');
  const total = data.meta?.results?.total;
  if (total !== undefined && (!Number.isSafeInteger(total) || total < data.results.length)) {
    throw new Error('Invalid openFDA result count');
  }
  return { rows: data.results, updated: date, partial: total === undefined ? data.results.length === limit : total > data.results.length };
}

export async function fetchOpenFdaRegistrationLive(
  registrationNumber: string, timeoutMs: number, premarket?: string,
): Promise<OpenFdaRegistrationRecord> {
  const empty: OpenFdaRegistrationRecord = {
    found: false, registrationNumber, firmName: null, countryCode: null, statusCode: null, expiryYear: null,
    establishmentTypes: [], hasUsAgent: false, listedProducts: [],
  };
  try {
    const filter = '(registration.registration_number:"' + registrationNumber + '" OR registration.fei_number:"' + registrationNumber + '")';
    const field = premarket?.startsWith('P') ? 'pma_number' : 'k_number';
    // Ask for the exact pairing. An establishment may have thousands of products beyond the first sample.
    const [sample, pair] = await Promise.all([
      query<RawOpenFdaRegItem>('registrationlisting', filter, 5, timeoutMs),
      premarket ? query<RawOpenFdaRegItem>('registrationlisting', filter + ' AND ' + field + ':"' + premarket + '"', 1, timeoutMs) : null,
    ]);
    if (!sample && !pair) return empty;
    const rows = [...(pair?.rows ?? []), ...(sample?.rows ?? [])];
    const reg = rows[0]?.registration;
    if (!reg || !sample || (pair && (pair.rows[0]?.[field] !== premarket || pair.updated !== sample.updated)) ||
      rows.some(({ registration: r }) =>
      !r || (r.registration_number !== registrationNumber && r.fei_number !== registrationNumber) ||
      r.registration_number !== reg.registration_number || r.status_code !== reg.status_code || r.name !== reg.name ||
      r.fei_number !== reg.fei_number || r.reg_expiry_date_year !== reg.reg_expiry_date_year ||
      r.iso_country_code !== reg.iso_country_code
    )) throw new Error('Inconsistent FDA registration');
    const types = new Set<string>(), products = new Set<string>();
    for (const item of rows) {
      for (const t of item.establishment_type ?? []) if (t.trim() && types.size < 5) types.add(t.trim().slice(0, 80));
      for (const p of item.products ?? []) {
        const label = p.openfda?.device_name || p.product_code || '';
        const cls = p.openfda?.device_class ? ' (Class ' + p.openfda.device_class + ')' : '';
        if (label && products.size < 5) products.add((label + cls).slice(0, 90));
      }
    }
    const agent = reg.us_agent;
    const firmName = reg.name?.trim() || reg.owner_operator?.firm_name?.trim();
    if (!firmName || !reg.status_code?.trim()) throw new Error('Missing registration fields');
    return {
      found: true, registrationNumber, firmName: firmName.slice(0, 200), updated: sample.updated,
      registrationLink: premarket ? (pair ? 'LINKED' : 'NOT_LISTED') : undefined,
      countryCode: reg.iso_country_code?.trim().toUpperCase() || null, statusCode: reg.status_code.trim(),
      expiryYear: reg.reg_expiry_date_year?.trim() || null, establishmentTypes: [...types],
      hasUsAgent: Boolean(agent?.name?.trim() || agent?.business_name?.trim() || agent?.phone_number?.trim()),
      listedProducts: [...products],
    };
  } catch {
    return { ...empty, upstreamError: true };
  }
}

export async function fetchOpenFda510kLive(kNumber: string, timeoutMs: number): Promise<OpenFda510kRecord> {
  const empty: OpenFda510kRecord = {
    found: false, kNumber, applicant: null, deviceName: null, decisionCode: null, decisionDate: null, productCode: null,
  };
  try {
    const pma = kNumber.startsWith('P');
    const field = pma ? 'pma_number' : 'k_number';
    const data = await query<RawOpenFda510kItem>(pma ? 'pma' : '510k', field + ':"' + kNumber + '"', pma ? 5 : 1, timeoutMs);
    if (!data) return empty;
    // Never substitute a PMA supplement for the original decision.
    const row = data.rows.find(i => i[field] === kNumber && (!pma || i.supplement_number === ''));
    const device = pma ? row?.trade_name : row?.device_name;
    if (!row?.decision_code?.trim() || !row.applicant?.trim() || !device?.trim()) throw new Error('Incomplete FDA decision');
    return {
      found: true, kNumber, updated: data.updated, applicant: row.applicant.trim().slice(0, 200),
      deviceName: device.trim().slice(0, 2000), decisionCode: row.decision_code.trim(),
      decisionDescription: row.decision_description?.trim(), withdrawn: Boolean(row.withdrawal_date?.trim()),
      decisionDate: row.decision_date?.trim() || null, productCode: row.product_code?.trim() || null,
    };
  } catch {
    return { ...empty, upstreamError: true };
  }
}

export async function lookupOpenFdaWithCache(params: {
  registrationNumber?: string;
  kNumber?: string;
  cache: BoundedTtlCache<OpenFdaCacheEntry>;
  timeoutMs: number;
  regFetcher?: OpenFdaRegistrationFetcher;
  k510Fetcher?: OpenFda510kFetcher;
}) {
  const { registrationNumber, kNumber, cache, timeoutMs, regFetcher = fetchOpenFdaRegistrationLive,
    k510Fetcher = fetchOpenFda510kLive } = params;
  const regKey = 'fda_reg:' + registrationNumber + ':' + (kNumber ?? '');
  const kKey = 'fda_pre:' + kNumber;
  const regHit = registrationNumber ? cache.get(regKey)?.registration : null;
  const kHit = kNumber ? cache.get(kKey)?.k510 : null;
  const [registration, k510] = await Promise.all([
    regHit ?? (registrationNumber ? regFetcher(registrationNumber, timeoutMs, kNumber) : null),
    kHit ?? (kNumber ? k510Fetcher(kNumber, timeoutMs) : null),
  ]);
  if ((registrationNumber && (!registration || registration.upstreamError || registration.registrationNumber !== registrationNumber)) ||
      (kNumber && (!k510 || k510.upstreamError || k510.kNumber !== kNumber))) {
    throw new Error('Official openFDA API temporarily unavailable or timed out (zero charge, retry shortly).');
  }
  // No cache entry for failed lookups. A retry can recover immediately.
  const ttl = (found: boolean) => (found ? 24 : 6) * 3_600_000;
  if (!regHit && registration) cache.set(regKey, { kind: 'registration', registration }, ttl(registration.found && registration.registrationLink !== 'NOT_LISTED'));
  if (!kHit && k510) cache.set(kKey, { kind: '510k', k510 }, ttl(k510.found));
  return { registration, k510, cacheHit: !!(regHit || kHit) && (!registrationNumber || !!regHit) && (!kNumber || !!kHit) };
}
