import type { CpscRecallSummary } from '../cn-us-landed-cost/compliance-engine.js';
import type { UsComplianceGuardOutput } from './schema.js';

import {
  CPSC_RECALL_API, RECALL_NUMBER, gtin, noticeKeys, productKey,
  type RecallIndex, type CpscNotice as Recall,
} from './recall-index.js';

type Screening = UsComplianceGuardOutput['recall_screening'];
type RecallParams = {
  mode: Exclude<Screening['query_mode'], 'skipped'>;
  query: string;
  category?: string;
  brand?: string;
  model?: string;
  lot?: string;
  index?: RecallIndex;
  timeoutMs: number;
};
export interface PrecisionRecallSummary extends CpscRecallSummary {
  basis?: Screening['match_basis'];
  numbers?: string[];
  partial?: boolean;
  checkedAt?: string;
  indexAsOf?: string;
  lotStatus?: Screening['lot_status'];
}
export type PrecisionRecallFetcher = (params: RecallParams) => Promise<PrecisionRecallSummary | null>;

// An unsupported SaferProducts filter can return the entire archive with HTTP 200.
// Bound the decoded stream before parsing, including when Content-Length is absent.
async function readRecords(field: string, value: string, signal: AbortSignal): Promise<Recall[] | null> {
  const url = new URL(CPSC_RECALL_API);
  url.searchParams.set(field, value);
  url.searchParams.set('Format', 'json');
  try {
    const response = await fetch(url.href, {
      headers: { Accept: 'application/json', 'User-Agent': 'UnitCostLab/1.2' },
      redirect: 'error',
      signal,
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return null;
    }
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > 1_048_576) return null;
      chunks.push(chunk);
    }
    const records: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!Array.isArray(records) || records.length > 500 || !records.every((row) =>
      row && typeof row.RecallNumber === 'string' && RECALL_NUMBER.test(row.RecallNumber) &&
      Array.isArray(row.Products) && Array.isArray(row.Hazards) &&
      [row.ProductUPCs, row.Manufacturers].every((items) => items == null || Array.isArray(items))
    )) return null;
    return records;
  } catch {
    return null;
  }
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function containsToken(text: string, token?: string): boolean {
  const key = normalize(token ?? '');
  return !!key && (' ' + text + ' ').includes(' ' + key + ' ');
}

// Stronger identifiers determine which notices are reported. Bare model-like numbers
// in dimensions, years, voltages or packaging quantities never justify a sales hold.
const rank = { NONE: 0, UNKNOWN: 0, CATEGORY_ONLY: 1, MODEL_ONLY: 2, LOT_ONLY: 3, BRAND_MODEL: 4, BRAND_LOT: 5, UPC: 6 };

function identify(row: Recall, keys: Set<string>, params: RecallParams): Screening['match_basis'] {
  const { mode, query, brand, model, lot } = params;
  if (mode === 'upc' && keys.has('u:' + gtin(query))) return 'UPC';
  if (!brand && !lot && mode === 'category_keyword') return 'CATEGORY_ONLY';
  const text = normalize([
    row.Title, row.Description,
    ...row.Products.map((item) => [item?.Name, item?.Model].join(' ')),
    ...(row.Manufacturers ?? []).map((item) => item?.Name),
  ].join(' '));
  if (brand && !containsToken(text, brand)) return 'NONE';
  if (lot && keys.has('l:' + productKey(lot))) return brand ? 'BRAND_LOT' : 'LOT_ONLY';
  if (mode === 'category_keyword') return lot ? 'NONE' : 'CATEGORY_ONLY';
  const candidate = model ?? (mode === 'brand_model' ? query : undefined);
  if (!candidate) return 'NONE';
  if (keys.has('m:' + productKey(candidate))) return brand ? 'BRAND_MODEL' : 'MODEL_ONLY';
  // Unlabelled text is a lead, not evidence of an affected SKU.
  if (containsToken(text, candidate) && productKey(candidate).length >= 4) return 'MODEL_ONLY';
  return 'NONE';
}

export async function fetchPrecisionCpscRecallsLive(params: RecallParams): Promise<PrecisionRecallSummary | null> {
  const { mode, query, model, category, index, lot } = params;
  const ids = index?.find(mode === 'upc' ? query : undefined, model, lot) ?? [];
  // Short model numbers recur across unrelated brands. Look up the known
  // notices first, with at most four requests in flight under one deadline.
  const noticeLimit = 6;
  const queries: [string, string][] = mode === 'category_keyword'
    ? [['ProductName', query]]
    : mode === 'upc'
      ? [['UPC', query], ['RecallDescription', query]]
      : [['ProductModel', model ?? query], ['RecallDescription', model ?? query]];
  if (ids.length) {
    queries.unshift(...ids.slice(0, noticeLimit).map((id): [string, string] => ['RecallNumber', id]));
  } else if (mode === 'upc' && model) queries.push(['RecallDescription', model]);
  else if (mode !== 'category_keyword' && category) queries.push(['ProductName', category]);
  const signal = AbortSignal.timeout(params.timeoutMs);
  const sources = Array<Recall[] | null>(queries.length).fill(null);
  let cursor = 0;
  async function collect() {
    while (cursor < queries.length && !signal.aborted) {
      const at = cursor++;
      const [field, value] = queries[at]!;
      const rows = await readRecords(field, value, signal);
      if (field === 'RecallNumber') {
        const verified = rows?.filter(row => row.RecallNumber === value);
        sources[at] = verified?.length === 1 ? verified : null;
      } else sources[at] = rows;
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queries.length) }, collect));
  const hits = new Map<string, Recall>();
  let basis: Screening['match_basis'] = 'NONE';
  let sawLot = false;
  let matchedLot = false;
  for (const rows of sources) {
    for (const row of rows ?? []) {
      const keys = noticeKeys(row);
      const match = identify(row, keys, params);
      if (match === 'NONE' || rank[match] < rank[basis]) continue;
      if (rank[match] > rank[basis]) {
        hits.clear();
        matchedLot = sawLot = false;
      }
      basis = match;
      if (lot) {
        sawLot ||= [...keys].some(key => key.startsWith('l:'));
        matchedLot ||= keys.has('l:' + productKey(lot));
      }
      hits.set(row.RecallNumber, row);
    }
  }
  const incomplete = sources.includes(null) || ids.length > noticeLimit;
  if (incomplete && rank[basis] < rank.BRAND_MODEL) return null;
  const topHazards = new Set<string>();
  for (const hit of hits.values()) {
    for (const hazard of hit.Hazards ?? []) {
      if (typeof hazard?.Name === 'string' && hazard.Name.trim()) {
        const name = hazard.Name.trim();
        topHazards.add(name.length > 220 ? name.slice(0, 108) + '…' + name.slice(-108) : name);
      }
      if (topHazards.size >= 3) break;
    }
    if (topHazards.size >= 3) break;
  }
  return {
    count: hits.size, topHazards: [...topHazards], numbers: [...hits.keys()].slice(0, 3),
    basis, partial: incomplete,
    indexAsOf: index?.asOf,
    lotStatus: !lot ? undefined : matchedLot ? 'LISTED' : sawLot ? 'OTHER_LOT_LISTED' : 'UNRESOLVED',
  };
}
