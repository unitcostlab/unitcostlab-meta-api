import type { SanctionsStore } from '../china-supplier-audit/sanctions-store.js';
import type { HtsRecord } from './hts-store.js';
import type { MaterialFlag } from './schema.js';

export interface AdCvdOrderRule {
  case_id: string;
  product: string;
  hts_prefixes: string[];
  broad_hts_prefixes: string[];
  keyword_pattern: string;
  duty_range_pct: string;
  circumvention_countries: string[];
}

export interface UflpaPrioritySectorRule {
  sector: string;
  tier: 'STATUTORY_PRIORITY' | 'HIGH_PRIORITY_ENFORCEMENT';
  hts_prefixes: string[];
  material_flags: string[];
  keyword_pattern: string;
}

export interface TradeRemedyRules {
  version: string;
  effective_as_of: string;
  synced_at: string;
  source_authority: string;
  ad_cvd_orders: AdCvdOrderRule[];
  uflpa_priority_sectors: UflpaPrioritySectorRule[];
  recent_federal_register_notices?: Array<{
    document_number: string;
    publication_date: string;
    title: string;
    url: string;
  }>;
}

export interface CompiledTradeRemedyRules {
  raw: TradeRemedyRules;
  orders: Array<AdCvdOrderRule & { keywordRegex: RegExp }>;
  uflpaSectors: Array<UflpaPrioritySectorRule & { keywordRegex: RegExp }>;
}

export interface MatchedAdCvdCase {
  case_id: string;
  product: string;
  match_basis: 'exact_hts' | 'broad_hts_keyword' | 'broad_hts_verify';
  duty_range_pct: string;
  circumvention_countries: string[];
}

export interface TradeRemedyRadarOutput {
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  ad_cvd_status: 'ACTIVE_ORDER_SCOPE_MATCH' | 'BROAD_HTS_VERIFY_SCOPE' | 'CLEAR_IN_SNAPSHOT';
  matched_cases: MatchedAdCvdCase[];
  transshipment_risk: 'LOW' | 'MEDIUM' | 'HIGH';
  transshipment_note: string | null;
  uflpa_priority_sector: string | null;
  supplier_sanctions_status?: 'SANCTIONED_BLOCK' | 'CLEAR_IN_SNAPSHOT';
}

export function compileTradeRemedyRules(raw: TradeRemedyRules): CompiledTradeRemedyRules {
  return {
    raw,
    orders: raw.ad_cvd_orders.map((o) => ({
      ...o,
      keywordRegex: new RegExp(o.keyword_pattern, 'i'),
    })),
    uflpaSectors: raw.uflpa_priority_sectors.map((s) => ({
      ...s,
      keywordRegex: new RegExp(s.keyword_pattern, 'i'),
    })),
  };
}

const KNOWN_TRANSSHIPMENT_HUBS = new Set(['VN', 'MY', 'TH', 'KH', 'MX', 'ID', 'TW', 'KR', 'IN', 'TR']);

export function evaluateTradeRemedyRadar(params: {
  htsRecord: HtsRecord;
  productDescription?: string;
  materialFlags: MaterialFlag[];
  transshipmentCountry?: string;
  supplierName?: string;
  compiled: CompiledTradeRemedyRules;
  sanctionsStore?: SanctionsStore;
}): TradeRemedyRadarOutput {
  const {
    htsRecord,
    productDescription,
    materialFlags,
    transshipmentCountry,
    supplierName,
    compiled,
    sanctionsStore,
  } = params;

  const digits = htsRecord.hts_digits;
  const textCorpus = `${productDescription ?? ''} ${htsRecord.description}`.trim();
  const matchedCases: MatchedAdCvdCase[] = [];

  for (const order of compiled.orders) {
    const exactHts = order.hts_prefixes.some((p) => digits.startsWith(p));
    const broadHts = order.broad_hts_prefixes.some((p) => digits.startsWith(p));
    const kwHit = Boolean(textCorpus) && order.keywordRegex.test(textCorpus);

    if (exactHts) {
      // For very specific 10-digit statistical baskets (e.g. 7326908688) where description is generic "Other",
      // distinguish confirmed keyword match vs broad basket scope check.
      const isGenericBasket = /other/i.test(htsRecord.description) && !kwHit && Boolean(productDescription);
      matchedCases.push({
        case_id: order.case_id,
        product: order.product,
        match_basis: isGenericBasket ? 'broad_hts_verify' : 'exact_hts',
        duty_range_pct: order.duty_range_pct,
        circumvention_countries: order.circumvention_countries.slice(0, 4),
      });
    } else if (broadHts && kwHit) {
      matchedCases.push({
        case_id: order.case_id,
        product: order.product,
        match_basis: 'broad_hts_keyword',
        duty_range_pct: order.duty_range_pct,
        circumvention_countries: order.circumvention_countries.slice(0, 4),
      });
    }
    if (matchedCases.length >= 2) break;
  }

  const hasHardOrder = matchedCases.some((c) => c.match_basis === 'exact_hts' || c.match_basis === 'broad_hts_keyword');
  const adCvdStatus: TradeRemedyRadarOutput['ad_cvd_status'] = hasHardOrder
    ? 'ACTIVE_ORDER_SCOPE_MATCH'
    : matchedCases.length > 0
      ? 'BROAD_HTS_VERIFY_SCOPE'
      : 'CLEAR_IN_SNAPSHOT';

  // Transshipment / anti-circumvention evaluation
  const transship = transshipmentCountry?.trim().toUpperCase();
  let transshipmentRisk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  let transshipmentNote: string | null = null;

  if (transship) {
    const matchedHub = matchedCases.find((c) => c.circumvention_countries.includes(transship));
    if (matchedHub) {
      transshipmentRisk = 'HIGH';
      transshipmentNote = `Active ITA anti-circumvention/transshipment corridor (${transship}) on ${matchedHub.case_id} (${matchedHub.product}); CBP can suspend liquidation & assess full China AD/CVD.`;
    } else if (KNOWN_TRANSSHIPMENT_HUBS.has(transship) && matchedCases.length > 0) {
      transshipmentRisk = 'HIGH';
      transshipmentNote = `Routing CN-origin goods in AD/CVD HTS ${htsRecord.htsno} via ${transship} triggers CBP EAPA/circumvention scrutiny unless substantial transformation is proven.`;
    } else if (KNOWN_TRANSSHIPMENT_HUBS.has(transship)) {
      transshipmentRisk = 'MEDIUM';
      transshipmentNote = `Third-country routing via ${transship} requires documented substantial transformation to claim non-CN origin under 19 CFR 134/EAPA.`;
    }
  } else if (hasHardOrder) {
    transshipmentRisk = 'MEDIUM';
  }

  // DHS FLETF UFLPA Priority Enforcement Sector check
  let uflpaSector: string | null = null;
  let uflpaTier: 'STATUTORY_PRIORITY' | 'HIGH_PRIORITY_ENFORCEMENT' | null = null;
  for (const s of compiled.uflpaSectors) {
    const htsHit = s.hts_prefixes.some((p) => digits.startsWith(p));
    const matHit = s.material_flags.some((m) => materialFlags.includes(m as MaterialFlag));
    const kwHit = Boolean(productDescription) && s.keywordRegex.test(productDescription!);
    if (htsHit || matHit || kwHit) {
      uflpaSector = s.sector;
      uflpaTier = s.tier;
      break;
    }
  }

  // Optional live supplier entity cross-screen against local DHS UFLPA + OFAC SDN store (<2ms)
  let supplierSanctionsStatus: TradeRemedyRadarOutput['supplier_sanctions_status'] | undefined;
  if (supplierName && sanctionsStore) {
    const hits = sanctionsStore.screen([supplierName]);
    supplierSanctionsStatus = hits.length > 0 ? 'SANCTIONED_BLOCK' : 'CLEAR_IN_SNAPSHOT';
  }

  let riskLevel: TradeRemedyRadarOutput['risk_level'] = 'LOW';
  if (supplierSanctionsStatus === 'SANCTIONED_BLOCK') {
    riskLevel = 'CRITICAL';
  } else if (hasHardOrder || transshipmentRisk === 'HIGH' || uflpaTier === 'STATUTORY_PRIORITY') {
    riskLevel = 'HIGH';
  } else if (matchedCases.length > 0 || transshipmentRisk === 'MEDIUM' || uflpaSector !== null) {
    riskLevel = 'MEDIUM';
  }

  return {
    risk_level: riskLevel,
    ad_cvd_status: adCvdStatus,
    matched_cases: matchedCases,
    transshipment_risk: transshipmentRisk,
    transshipment_note: transshipmentNote,
    uflpa_priority_sector: uflpaSector,
    ...(supplierSanctionsStatus ? { supplier_sanctions_status: supplierSanctionsStatus } : {}),
  };
}
