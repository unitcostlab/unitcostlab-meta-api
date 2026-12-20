import type { BoundedTtlCache } from '../../core/cache.js';
import { checkChangeDocuments } from './change-documents.js';
import type { CpscLabSnapshot } from '../cert-lab-verify/cpsc-labs.js';
import type { CpscRecallSummary, PgaTriggerRules } from '../cn-us-landed-cost/compliance-engine.js';
import type { HtsRecord } from '../cn-us-landed-cost/hts-store.js';
import {
  affirmative,
  evaluateListingCopyCompliance,
  type CompiledListingComplianceRules,
} from './listing-linter.js';
import { planFiling, prioritize, reviewChange } from './filing.js';
import type { RecallIndex } from './recall-index.js';
import { fetchPrecisionCpscRecallsLive, type PrecisionRecallFetcher, type PrecisionRecallSummary } from './recalls.js';
export { fetchPrecisionCpscRecallsLive, type PrecisionRecallFetcher } from './recalls.js';
import type {
  ChannelListingWarning,
  ComplianceMaterialFlag,
  MandatoryDocumentItem,
  UsComplianceGuardInput,
  UsComplianceGuardOutput,
} from './schema.js';

export interface ComplianceDocumentTemplate {
  code: string;
  name: string;
  agency: string;
  efiling_required: boolean;
  estimated_lab_cost_usd: string;
  summary: string;
}

export interface ComplianceEfilingRules {
  version: string;
  effective_as_of: string;
  cpsc_efiling_mandatory_date: string;
  ftz_withdrawal_mandatory_date: string;
  cpsc_efiling_hts_prefixes: string[];
  mandatory_documents: Record<string, ComplianceDocumentTemplate>;
  keyword_triggers: Array<{
    pattern: string;
    doc_keys: string[];
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    agency: string;
    note?: string;
  }>;
  tcg_collectible_false_positive_pattern: string;
}

export function validateGtinUpc(rawUpc?: string): UsComplianceGuardOutput['upc_validation'] {
  if (!rawUpc) {
    return {
      provided: false,
      normalized_upc: null,
      format: null,
      check_digit_valid: null,
      leading_zeros_preserved: false,
    };
  }

  const digits = rawUpc.trim();
  const len = digits.length;
  const format =
    len === 8
      ? 'GTIN-8'
      : len === 12
        ? 'UPC-A'
        : len === 13
          ? 'EAN-13'
          : len === 14
            ? 'GTIN-14'
            : 'NON_STANDARD_LENGTH';

  let checkDigitValid: boolean | null = null;
  if (format !== 'NON_STANDARD_LENGTH') {
    let sum = 0;
    let weight = 3;
    for (let i = len - 2; i >= 0; i -= 1) {
      sum += Number(digits[i]) * weight;
      weight = weight === 3 ? 1 : 3;
    }
    const expected = (10 - (sum % 10)) % 10;
    checkDigitValid = expected === Number(digits[len - 1]);
  }

  return {
    provided: true,
    normalized_upc: digits,
    format,
    check_digit_valid: checkDigitValid,
    leading_zeros_preserved: digits.startsWith('0'),
  };
}

export interface CompiledComplianceRules {
  raw: ComplianceEfilingRules;
  keywordRegexes: Array<{
    regex: RegExp;
    doc_keys: string[];
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    agency: string;
    note?: string;
  }>;
  tcgRegex: RegExp;
}

export function compileComplianceRules(raw: ComplianceEfilingRules): CompiledComplianceRules {
  return {
    raw,
    keywordRegexes: raw.keyword_triggers.map((k) => ({
      regex: new RegExp(k.pattern, 'gi'),
      doc_keys: k.doc_keys,
      severity: k.severity,
      agency: k.agency,
      note: k.note,
    })),
    tcgRegex: new RegExp(raw.tcg_collectible_false_positive_pattern, 'i'),
  };
}

const MATERIAL_TO_DOCS: Record<ComplianceMaterialFlag, string[]> = {
  button_battery: ['REESES_LAW_16CFR1263', 'GCC', 'CPSC_EFILING'],
  lithium_battery: ['UN38_3_LITHIUM'],
  wireless_rf: ['FCC_SDOC_ID'],
  food_contact: ['FDA_FOOD_CONTACT'],
  cosmetic_skin: ['FDA_MOCRA_COSMETIC'],
  magnets: ['GCC', 'CPSC_EFILING'],
  steel: [],
  aluminum: [],
  wood_plant: [],
};

function deriveCategoryKeyword(desc: string, htsRecord: HtsRecord | null): string {
  const lower = desc.toLowerCase();
  if (/button cell|coin cell|cr2032|lr44/.test(lower)) return 'button battery';
  if (/magnet|neodymium/.test(lower)) return 'magnet';
  if (/plush|stuffed|doll/.test(lower)) return 'plush';
  if (/power bank|lithium|battery/.test(lower)) return 'lithium battery';
  if (/charger|adapter/.test(lower)) return 'charger';
  if (/stroller|crib|baby|teether|pacifier/.test(lower)) return 'baby';
  if (/trading card|board game|card game/.test(lower)) return 'board game';
  if (htsRecord?.hts_digits.startsWith('9503')) return 'toy';
  if (htsRecord?.hts_digits.startsWith('8507')) return 'lithium battery';
  if (htsRecord?.hts_digits.startsWith('7117')) return 'jewelry';
  const words = lower.match(/\b[a-z]{4,32}\b/g) ?? [];
  return words.slice(0, 2).join(' ') || 'consumer product';
}

export async function evaluateUsComplianceGuard(params: {
  input: UsComplianceGuardInput;
  compiledRules: CompiledComplianceRules;
  compiledListingRules: CompiledListingComplianceRules;
  pgaRules: PgaTriggerRules;
  htsRecord: HtsRecord | null;
  htsSource: 'user_provided' | 'fts_inferred' | 'unmatched';
  recallCache: BoundedTtlCache<CpscRecallSummary>;
  recallTimeoutMs: number;
  recallFetcher?: PrecisionRecallFetcher;
  recallIndex?: RecallIndex;
  cpscLabs?: CpscLabSnapshot;
}): Promise<Omit<UsComplianceGuardOutput, 'meta' | 'disclaimer'>> {
  const {
    input,
    compiledRules,
    compiledListingRules,
    pgaRules,
    htsRecord,
    htsSource,
    recallCache,
    recallTimeoutMs,
    recallFetcher = fetchPrecisionCpscRecallsLive,
  } = params;

  const { raw } = compiledRules;
  const desc = input.product_description;
  const docTriggers = new Map<string, Set<string>>();
  const agencies = new Set<string>();
  const warnings: ChannelListingWarning[] = [];
  let maxSeverity: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';

  const raiseSeverity = (sev: 'LOW' | 'MEDIUM' | 'HIGH') => {
    if (sev === 'HIGH' || (sev === 'MEDIUM' && maxSeverity === 'LOW')) {
      maxSeverity = sev;
    }
  };

  const addDoc = (docKey: string, trigger: string) => {
    if (!raw.mandatory_documents[docKey]) return;
    let set = docTriggers.get(docKey);
    if (!set) {
      set = new Set<string>();
      docTriggers.set(docKey, set);
    }
    set.add(trigger);
    const tpl = raw.mandatory_documents[docKey]!;
    for (const ag of tpl.agency.split('/').map((s) => s.trim())) {
      if (ag) agencies.add(ag);
    }
  };

  // 1. Target audience triggers
  const ageSensitive = /\b(?:plush|stuffed (?:toy|animal)|doll)s?\b/i.test(desc);
  const adult = input.target_audience === 'adult_collectible_14plus';
  let reviewScope = false;
  const isTcgOrCollectible = compiledRules.tcgRegex.test(desc);

  if (input.target_audience === 'children_under_12') {
    addDoc('CPC', 'target_audience:children_under_12');
    addDoc('CPSC_EFILING', 'target_audience:children_under_12');
    raiseSeverity('HIGH');
  } else if (adult && ageSensitive) {
    reviewScope = true;
    raiseSeverity('HIGH');
    warnings.push({
      code: 'CPSC_16CFR1200_PLUSH_SUBSTANTIVE_REVIEW',
      severity: 'HIGH',
      summary: 'A 14+ label alone cannot establish age grade.',
      mitigation: 'Review design, labeling, marketing and consumer recognition under 16 CFR 1200.',
    });
  }

  // 2. Explicit material flags
  for (const mat of input.material_flags) {
    const keys = MATERIAL_TO_DOCS[mat] ?? [];
    for (const k of keys) {
      addDoc(k, `material_flag:${mat}`);
    }
    if (mat === 'button_battery' || mat === 'lithium_battery' || mat === 'wireless_rf' || mat === 'cosmetic_skin' || mat === 'magnets') {
      raiseSeverity('HIGH');
    } else if (mat === 'food_contact' || mat === 'wood_plant') {
      raiseSeverity('MEDIUM');
    }
    const pgaMat = pgaRules.material_flag_rules[mat];
    if (pgaMat) {
      agencies.add(pgaMat.agency);
      raiseSeverity(pgaMat.severity);
    }
  }

  // 3. Keyword triggers in product_description
  for (const kw of compiledRules.keywordRegexes) {
    if (affirmative(desc, kw.regex)) {
      if (kw.doc_keys.includes('CPC') && adult && !affirmative(desc, /\b(?:baby|toddler|kids?|children)\b/gi)) {
        reviewScope = true;
        continue;
      }
      // A magnetic closure alone does not establish a subject magnet product.
      if (kw.doc_keys.includes('GCC') && !kw.doc_keys.includes('REESES_LAW_16CFR1263')
          && !input.material_flags.includes('magnets') && !/\b(?:loose|separable|detachable|magnetic (?:balls|tiles))\b/i.test(desc)) {
        reviewScope = true;
        agencies.add('CPSC');
        raiseSeverity('MEDIUM');
        continue;
      }
      for (const key of kw.doc_keys) addDoc(key, 'keyword_match:' + kw.agency.toLowerCase());
      agencies.add(kw.agency);
      raiseSeverity(kw.severity);
      if (kw.note) {
        warnings.push({
          code: `SAFETY_RULE_${kw.agency.toUpperCase()}`,
          severity: kw.severity,
          summary: kw.note,
          mitigation: 'Verify third-party accredited lab test report before inventory booking.',
        });
      }
    }
  }

  // 4. HTS prefix PGA & CPSC eFiling cross-check
  let htsTriggersCpscEfiling = false;
  if (htsRecord) {
    const digits = htsRecord.hts_digits;
    for (const rule of pgaRules.hts_rules) {
      if (rule.prefixes.some((p) => digits.startsWith(p))) {
        agencies.add(rule.agency);
        raiseSeverity(rule.severity);
      }
    }
    htsTriggersCpscEfiling = raw.cpsc_efiling_hts_prefixes.some((p) => digits.startsWith(p));
  }

  if (input.material_flags.includes('magnets') || affirmative(desc, /\b(?:magnets?|magnetic|neodymium)\b/gi)) {
    warnings.push({
      code: 'SAFETY_RULE_CPSC',
      severity: 'MEDIUM',
      summary: 'Confirm 16 CFR 1262 scope, loose parts and flux.',
      mitigation: 'Check toy exclusion under 16 CFR 1250 before filing.',
    });
  }

  // 5. Amazon / Marketplace TCG & Adult Collectible False-Positive Toy Trap
  if (isTcgOrCollectible && input.target_audience !== 'children_under_12' && ['amazon_us', 'tiktok_shop_us'].includes(input.sales_channel)) {
    warnings.push({
      code: 'AMAZON_TCG_FALSE_POSITIVE_CPC_TRAP',
      severity: 'MEDIUM',
      summary: 'Collector items may trigger toy review.',
      mitigation: 'Keep age-grade evidence. Align claims with actual use.',
    });
    if (maxSeverity === 'LOW') maxSeverity = 'MEDIUM';
  }

  if (input.sales_channel === 'amazon_us' && docTriggers.has('UN38_3_LITHIUM')) {
    warnings.push({
      code: 'AMAZON_FBA_HAZMAT_REVIEW',
      severity: 'HIGH',
      summary: 'Check dangerous goods classification.',
      mitigation: 'Prepare UN 38.3, watt-hours and any requested SDS.',
    });
  }

  if (input.sales_channel === 'tiktok_shop_us' && (docTriggers.has('CPC') || docTriggers.has('FDA_MOCRA_COSMETIC'))) {
    warnings.push({
      code: 'TIKTOK_SHOP_US_PRE_LISTING_GATE',
      severity: 'HIGH',
      summary: 'Check category-specific listing evidence.',
      mitigation: 'Confirm required documents with Seller Center.',
    });
  }

  // One finished product needs a CPC or a GCC, never both for the same age scope.
  if (docTriggers.has('CPC')) docTriggers.delete('GCC');
  const certificate = docTriggers.has('CPC') || docTriggers.has('GCC');
  const filing = planFiling(input, raw, certificate, htsTriggersCpscEfiling || reviewScope);
  const change = input.change_documents
    ? checkChangeDocuments(input, filing, docTriggers.has('CPC'), params.cpscLabs, docTriggers.has('REESES_LAW_16CFR1263'))
    : reviewChange(input, filing, docTriggers.has('CPC'));
  if (change?.status === 'RETEST_OR_RECERTIFY') raiseSeverity('HIGH');
  if (change?.status === 'VERIFY_SCOPE') raiseSeverity('MEDIUM');
  if (!filing.filing_method) {
    docTriggers.delete('CPSC_EFILING');
    agencies.delete('CBP');
  }
  if (filing.filing_method === 'registry') agencies.delete('CBP');
  if (filing.status === 'LIKELY_REQUIRED_VERIFY_AGE') raiseSeverity('MEDIUM');

  // 6b. T2 Listing Copy Compliance Linter (EPA FIFRA, FDA Claims, FTC/UL/FCC Misuse, CA Prop 65)
  const listingCopyAudit = evaluateListingCopyCompliance({
    productDescription: desc,
    listingTitle: input.listing_title,
    bulletPoints: input.bullet_points,
    aPlusText: input.a_plus_text,
    bomMaterials: input.bom_materials,
    originCountry: input.origin_country,
    targetAudience: input.target_audience,
    targetStates: input.target_states,
    compiled: compiledListingRules,
  });

  for (const v of listingCopyAudit.violations) {
    raiseSeverity(v.severity);
    if (v.category === 'EPA_FIFRA') agencies.add('EPA');
    else if (v.category === 'FDA_CLAIM') agencies.add('FDA');
    else if (v.category === 'FTC_CERT_CLAIM') agencies.add('FTC');
  }

  if (listingCopyAudit.prop65_exposure.matched_materials.length > 0) {
    addDoc('PROP_65', 'listing_prop65_bounty_material');
    if (listingCopyAudit.prop65_exposure.risk_level === 'HIGH' && maxSeverity === 'LOW') {
      maxSeverity = 'MEDIUM';
    }
  }

  // 7. Build deduplicated mandatory document checklist
  const mandatoryDocuments: MandatoryDocumentItem[] = [];
  for (const [docKey, triggers] of docTriggers.entries()) {
    const tpl = raw.mandatory_documents[docKey]!;
    mandatoryDocuments.push({
      code: tpl.code,
      name: tpl.name,
      agency: docKey === 'CPSC_EFILING' && filing.filing_method === 'registry' ? 'CPSC' : tpl.agency,
      efiling_required: tpl.efiling_required && filing.filing_method !== null,
      estimated_lab_cost_usd: tpl.estimated_lab_cost_usd,
      summary: docKey === 'CPSC_EFILING' ? filing.summary : tpl.summary,
      triggered_by: Array.from(triggers),
    });
  }

  // 8. UPC validation
  const upcValidation = validateGtinUpc(input.upc);
  const usableGtin = upcValidation.check_digit_valid && !/^0+$/.test(input.upc!);
  if (upcValidation.provided && !usableGtin) {
    warnings.push({
      code: 'INVALID_GTIN_CHECK_DIGIT',
      severity: 'MEDIUM',
      summary: 'Invalid GTIN length, check digit or placeholder.',
      mitigation: 'Check GS1 barcode before printing. Recall lookup excludes this code.',
    });
    if (maxSeverity === 'LOW') maxSeverity = 'MEDIUM';
  }

  // 9. Cache hits depend on every identity signal used by the official cross-check.
  let recallScreening: UsComplianceGuardOutput['recall_screening'] = {
    queried: false, query_mode: 'skipped', query_value: null, status: 'SKIPPED',
    matches_count: null, top_hazards: [], match_basis: 'UNKNOWN', recall_numbers: [], partial: false,
  };
  if (input.include_cpsc_recalls) {
    const category = deriveCategoryKeyword(desc, htsRecord);
    const mode = usableGtin ? 'upc' : input.model ? 'brand_model' : 'category_keyword';
    const query = mode === 'upc' ? input.upc! : mode === 'brand_model' ? input.model! : category;
    const cacheKey = JSON.stringify(['cpsc-v4', mode, query, input.brand, input.model, input.lot_code, category]);
    let summary: PrecisionRecallSummary | null = recallCache.get(cacheKey) ?? null;
    if (!summary) {
      summary = await recallFetcher({
        mode, query, category, brand: input.brand, model: input.model, timeoutMs: recallTimeoutMs,
        ...(!params.recallFetcher && { index: params.recallIndex, lot: input.lot_code }),
      });
      // Injected providers must meet the same completeness standard as the live source.
      if (summary?.count != null && (
        !Number.isSafeInteger(summary.count) || summary.count < 0 ||
        (summary.partial && (summary.count === 0 || !['UPC', 'BRAND_MODEL', 'BRAND_LOT'].includes(summary.basis ?? '')))
      )) summary = null;
      if (summary?.count != null) summary = { ...summary, checkedAt: new Date().toISOString() };
      const transient = summary?.count == null || summary.partial;
      recallCache.set(cacheKey, summary ?? { count: null, topHazards: [] }, transient ? 180_000 : undefined);
    }
    const count = summary?.count ?? null;
    const basis = count == null ? 'UNKNOWN' : count === 0 ? 'NONE' : summary?.basis ??
      (mode === 'upc' ? 'UPC' : mode === 'brand_model' ? input.brand ? 'BRAND_MODEL' : 'MODEL_ONLY' : 'CATEGORY_ONLY');
    if (basis === 'UPC' || basis === 'BRAND_MODEL' || basis === 'BRAND_LOT') raiseSeverity('HIGH');
    else if (count !== 0 || summary?.partial) raiseSeverity('MEDIUM');
    recallScreening = {
      queried: true, query_mode: mode, query_value: query,
      status: count === null ? 'UNAVAILABLE_TIMEOUT_FALLBACK' : count > 0 ? 'MATCHES_FOUND' : 'NO_MATCHES',
      matches_count: count, top_hazards: summary?.topHazards.slice(0, 3) ?? [],
      match_basis: basis, recall_numbers: summary?.numbers?.slice(0, 3) ?? [],
      partial: count === null || !!summary?.partial,
      checked_at: summary?.checkedAt,
      index_as_of: summary?.indexAsOf,
      lot_status: input.lot_code ? summary?.lotStatus ?? 'UNRESOLVED' : undefined,
    };
  }

  return {
    upc_validation: upcValidation,
    resolved_hts: {
      hts_code: htsRecord?.htsno ?? null,
      source: htsSource,
      description_short: htsRecord ? htsRecord.description.slice(0, 120) : null,
    },
    cpsc_efiling: filing,
    decision: prioritize(recallScreening, listingCopyAudit, filing, maxSeverity, change),
    material_change_review: change,
    risk_level: maxSeverity,
    pga_agencies: Array.from(agencies),
    mandatory_documents: mandatoryDocuments,
    channel_listing_warnings: warnings,
    listing_copy_audit: listingCopyAudit,
    recall_screening: recallScreening,
  };
}
