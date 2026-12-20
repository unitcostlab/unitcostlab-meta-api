import type { BoundedTtlCache } from '../../core/cache.js';
import { gtin } from '../us-compliance-guard/recall-index.js';
import { query, type OpenFdaCacheEntry } from './live-fda.js';
import { current } from './certificate-excerpts.js';
import type { CertLabVerifyInput } from './schema.js';

interface UdiRow {
  identifiers?: { id: string; type: string; issuing_agency?: string }[];
  premarket_submissions?: { submission_number?: string }[];
  version_or_model_number?: string;
  record_status?: string;
  commercial_distribution_status?: string;
  commercial_distribution_end_date?: string;
}

interface RecallRow {
  k_numbers?: string[];
  pma_numbers?: string[];
  recall_status?: string;
  product_res_number?: string;
  code_info?: string;
}

interface Device {
  primary?: string;
  linked: boolean;
  model: string;
  published: boolean;
  distribution: 'IN' | 'ENDED' | 'UNKNOWN';
  ended?: string;
}

interface Notice {
  id: string;
  submission: boolean;
  identifiers: string[];
  lots: string[];
  partial: boolean;
}

// No addresses, patient contacts, raw notice text or customer-provided model/lot in cache.
export interface DeviceIndex {
  devices: Device[];
  notices: Notice[];
  udiDate?: string;
  recallDate?: string;
  partialUdi: boolean;
  partialRecall: boolean;
}

export interface DeviceEvidence {
  udi: {
    status: 'LINKED' | 'NOT_IN_RESULTS' | 'NON_PRIMARY_DI' | 'SUBMISSION_UNCONFIRMED' |
      'MODEL_UNRESOLVED' | 'AMBIGUOUS' | 'NOT_PUBLISHED';
    partial?: boolean;
    distribution?: Device['distribution'];
    ended?: string;
  };
  recall: {
    status: 'NO_OPEN_RECORD' | 'LIMITED_RESULTS' | 'SUBMISSION_ONLY' | 'DI_IN_NOTICE' | 'DI_AND_LOT_IN_NOTICE';
    notice?: string;
    partial?: boolean;
  };
  model?: 'UDI_MATCH' | 'UDI_CONFLICT';
  sources: string[];
}

const key = (value: string) => value.trim().normalize('NFKC').toUpperCase();

function parseDevice(row: UdiRow, number: string, di?: string): Device {
  const ids = row.identifiers;
  const linked = row.premarket_submissions?.some(p => p.submission_number === number) ?? false;
  if (!Array.isArray(ids) || !ids.length || (di ? !ids.some(i => i.id === di) : !linked) || !row.record_status) {
    throw new Error('Inconsistent UDI response');
  }
  const primaries = ids.filter(i => i.type === 'Primary');
  const primary = primaries[0];
  if (!primary?.id || primaries.length !== 1) throw new Error('Missing or ambiguous UDI primary identifier');
  const ended = row.commercial_distribution_end_date;
  const model = key(row.version_or_model_number ?? '');
  return {
    primary: primary.issuing_agency === 'GS1' && /^\d{14}$/.test(primary.id) && gtin(primary.id) ? primary.id : undefined,
    linked, model: model.length <= 100 ? model : '', published: row.record_status === 'Published',
    distribution: row.commercial_distribution_status === 'In Commercial Distribution' ? 'IN' :
      row.commercial_distribution_status === 'Not in Commercial Distribution' ? 'ENDED' : 'UNKNOWN',
    ended: ended && /^\d{4}-\d{2}-\d{2}$/.test(ended) ? ended : undefined,
  };
}

// A single DI and an explicit, comma-separated list. Never expand serial/lot ranges,
// infer a negative from free text or join a lot to a different DI in the same notice.
function explicitLots(text: string): string[] {
  const match = /\b(?:lot|batch)(?:\s+(?:numbers?|nos?\.?))?\s*(?:\([^()]{1,36}\))?\s*[:#]\s*([^;\n]{1,512})(?:[;\n]|$)/i.exec(text);
  if (!match) return [];
  const list = match[1]!.replace(/\(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\)/g, '').trim().replace(/\.$/, '')
    .split(',').map(s => s.trim());
  return list.length <= 24 && list.every(s => /^[A-Z0-9][A-Z0-9./_-]{2,39}$/.test(s) && /\d/.test(s)) ? list : [];
}

function parseNotice(row: RecallRow, number: string, di?: string): Notice {
  const id = row.product_res_number ?? '';
  const submission = (number.startsWith('P') ? row.pma_numbers : row.k_numbers)?.includes(number) ?? false;
  const content = row.code_info ?? '';
  const text = content.slice(0, 8192).toUpperCase();
  const numbers = new Set(text.match(/\b\d{14}\b/g));
  // A 14-digit serial or lot number is not itself evidence of a device identifier.
  const identifiers = Array.from(text.matchAll(/(?:\b(?:UDI(?:[ -]?DI)?|GTIN(?:-14)?|DI)\s*[:#]?\s*(?:\(01\))?|\(01\))\s*(\d{14})\b/g), m => m[1]!);
  if (!/^\w-\d{3,7}-\d{4}$/.test(id) || !/^Open\b/i.test(row.recall_status ?? '') ||
      (!submission && (!di || !content.includes(di)))) throw new Error('Inconsistent FDA recall result');
  const partial = content.length > 8192 || identifiers.length > 24 || !submission && !identifiers.includes(di!);
  const lots = !partial && numbers.size === 1 && identifiers.length === 1 ? explicitLots(text) : [];
  return { id, submission, identifiers: identifiers.slice(0, 24), lots, partial };
}

async function fetchIndex(number: string, di: string | undefined, timeoutMs: number): Promise<DeviceIndex> {
  const queryUdi = di ? 'identifiers.id:"' + di + '"' : 'premarket_submissions.submission_number:"' + number + '"';
  const pair = (number.startsWith('P') ? 'pma_numbers:' : 'k_numbers:') + '"' + number + '"';
  const queryRecall = (di ? '(' + pair + ' OR code_info:"' + di + '")' : pair) + ' AND recall_status:Open*';
  const [udi, recall] = await Promise.all([
    query<UdiRow>('udi', queryUdi, di ? 3 : 24, timeoutMs),
    query<RecallRow>('recall', queryRecall, 10, timeoutMs),
  ]);
  const notices = recall?.rows.map(row => parseNotice(row, number, di)) ?? [];
  return {
    devices: udi?.rows.map(row => parseDevice(row, number, di)) ?? [],
    notices,
    udiDate: udi?.updated, recallDate: recall?.updated,
    partialUdi: !!udi?.partial, partialRecall: !!recall?.partial || notices.some(n => n.partial),
  };
}

function decide(index: DeviceIndex, input: CertLabVerifyInput): DeviceEvidence {
  const di = input.fda_udi_di;
  const model = input.product_model ? key(input.product_model) : undefined;
  const matches = index.devices.filter(d => di ? d.primary === di : model && d.model === model);
  const device = matches.length === 1 ? matches[0] : undefined;
  const status = !index.devices.length ? 'NOT_IN_RESULTS' : !matches.length ? (di ? 'NON_PRIMARY_DI' : 'MODEL_UNRESOLVED')
    : !device ? 'AMBIGUOUS' : !device.published ? 'NOT_PUBLISHED' : !device.linked ? 'SUBMISSION_UNCONFIRMED' : 'LINKED';
  const udi: DeviceEvidence['udi'] = { status };
  if (index.partialUdi || (index.udiDate && !current(index.udiDate, 60))) udi.partial = true;
  const partialRecall = index.partialRecall || !!(index.recallDate && !current(index.recallDate, 60));
  if (status === 'LINKED' && device) {
    udi.distribution = device.distribution;
    if (device.distribution === 'ENDED' && device.ended) udi.ended = device.ended;
  }
  const target = di ?? (status === 'LINKED' && !udi.partial ? device?.primary : undefined);
  const byDevice = target ? index.notices.filter(n => n.identifiers.includes(target)) : [];
  const lot = input.fda_lot?.toUpperCase();
  const byLot = lot ? byDevice.find(n => n.lots.includes(lot)) : undefined;
  const notice = byLot ?? byDevice[0] ?? index.notices.find(n => n.submission);
  const recall: DeviceEvidence['recall'] = {
    status: byLot ? 'DI_AND_LOT_IN_NOTICE' : byDevice.length ? 'DI_IN_NOTICE' : notice ? 'SUBMISSION_ONLY' :
      partialRecall ? 'LIMITED_RESULTS' : 'NO_OPEN_RECORD',
  };
  if (notice) recall.notice = notice.id;
  if (partialRecall) recall.partial = true;
  return {
    udi, recall,
    model: model && device?.model ? (model === device.model ? 'UDI_MATCH' : 'UDI_CONFLICT') : undefined,
    sources: ['openFDA UDI ' + (index.udiDate ?? 'query'), 'openFDA recall ' + (index.recallDate ?? 'query')],
  };
}

export async function lookupDeviceEvidence(input: CertLabVerifyInput, cache: BoundedTtlCache<OpenFdaCacheEntry>, timeoutMs: number) {
  const number = input.fda_510k_number;
  if (!input.include_live_fda_lookup || !number || number.startsWith('BK') || input.include_udi_lookup === false ||
      (!input.product_model && !input.fda_udi_di)) return null;
  const cacheKey = 'fda_device:' + number + ':' + (input.fda_udi_di ?? '');
  const hit = cache.get(cacheKey)?.device;
  const index = hit ?? await fetchIndex(number, input.fda_udi_di, timeoutMs);
  if (!hit) cache.set(cacheKey, { kind: 'device', device: index }, 6 * 3_600_000);
  return { decision: decide(index, input), cacheHit: !!hit };
}
