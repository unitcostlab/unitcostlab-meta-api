import type { CpscRecallSummary } from '../cn-us-landed-cost/compliance-engine.js';
import type { UsComplianceGuardOutput } from './schema.js';

type Screening = UsComplianceGuardOutput['recall_screening'];
type RecallParams = {
  mode: Exclude<Screening['query_mode'], 'skipped'>;
  query: string;
  category?: string;
  brand?: string;
  model?: string;
  timeoutMs: number;
};
export interface PrecisionRecallSummary extends CpscRecallSummary {
  basis?: Screening['match_basis'];
  numbers?: string[];
  partial?: boolean;
  checkedAt?: string;
}
export type PrecisionRecallFetcher = (params: RecallParams) => Promise<PrecisionRecallSummary | null>;

type Recall = {
  RecallNumber: string;
  Title?: string;
  Description?: string;
  Products: { Name?: string; Model?: string }[];
  ProductUPCs?: { UPC?: string }[];
  Hazards?: { Name?: string }[];
  Manufacturers?: { Name?: string }[];
};

// An unsupported SaferProducts filter can return the entire archive with HTTP 200.
// Bound the decoded stream before parsing, including when Content-Length is absent.
async function readRecords(field: string, value: string, signal: AbortSignal): Promise<Recall[] | null> {
  const url = new URL('https://www.saferproducts.gov/RestWebServices/Recall');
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
      row && typeof row.RecallNumber === 'string' && /^\d{4,8}$/.test(row.RecallNumber) &&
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

function identify(row: Recall, params: RecallParams): Screening['match_basis'] {
  const { mode, query, brand, model } = params;
  if (mode === 'category_keyword') return 'CATEGORY_ONLY';
  if (mode === 'upc') {
    const sameGtin = (raw: string) => {
      const digits = raw.replace(/[ -]/g, '');
      return /^(?:\d{8}|\d{12,14})$/.test(digits) && digits.padStart(14, '0') === query.padStart(14, '0');
    };
    if (row.ProductUPCs?.some((item) => sameGtin(String(item?.UPC ?? '')))) return 'UPC';
    // Several declarations omit ProductUPCs. Only accept explicitly labelled, complete codes.
    for (const match of String(row.Description ?? '').matchAll(/\bUPC(?:\s+(?:code|number|is))?\s*[:#-]?\s*((?:\d[ -]?){7,13}\d)(?!\d)/gi)) {
      if (sameGtin(match[1]!)) return 'UPC';
    }
  }
  const text = normalize([
    row.Title, row.Description,
    ...row.Products.map((item) => [item?.Name, item?.Model].join(' ')),
    ...(row.Manufacturers ?? []).map((item) => item?.Name),
  ].join(' '));
  if (!containsToken(text, model ?? (mode === 'brand_model' ? query : undefined))) return 'NONE';
  if (brand && !containsToken(text, brand)) return 'NONE';
  return brand ? 'BRAND_MODEL' : 'MODEL_ONLY';
}

export async function fetchPrecisionCpscRecallsLive(params: RecallParams): Promise<PrecisionRecallSummary | null> {
  const { mode, query, model, category } = params;
  // The structured UPC/Model search misses records, even when ProductUPCs is populated.
  // Use complementary official indexes, then verify the identifier locally. Never accept
  // a category hit alone as an affected SKU. At most 3 requests share one wall-clock limit.
  const queries: [string, string][] = mode === 'category_keyword'
    ? [['ProductName', query]]
    : mode === 'upc'
      ? [['UPC', query], ['RecallDescription', query]]
      : [['ProductModel', model ?? query], ['RecallDescription', model ?? query]];
  if (mode === 'upc' && model) queries.push(['RecallDescription', model]);
  else if (mode !== 'category_keyword' && category) queries.push(['ProductName', category]);
  const signal = AbortSignal.timeout(params.timeoutMs);
  const sources = await Promise.all(queries.map(([key, value]) => readRecords(key, value, signal)));
  const hits = new Map<string, Recall>();
  let basis: Screening['match_basis'] = 'NONE';
  for (const rows of sources) {
    for (const row of rows ?? []) {
      const match = identify(row, params);
      if (match === 'NONE') continue;
      // Do not mix lower-confidence model candidates into UPC-level evidence.
      if (basis === 'UPC' && match !== 'UPC') continue;
      if (basis !== 'UPC' && match === 'UPC') hits.clear();
      basis = match;
      hits.set(row.RecallNumber, row);
    }
  }
  if (sources.includes(null) && basis !== 'UPC' && basis !== 'BRAND_MODEL') return null;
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
    basis, partial: sources.includes(null),
  };
}
