import type { BoundedTtlCache } from '../../core/cache.js';
import type { CpscRecallSummary, PgaTriggerRules } from '../cn-us-landed-cost/compliance-engine.js';
import type { HtsRecord } from '../cn-us-landed-cost/hts-store.js';
import {
  evaluateListingCopyCompliance,
  type CompiledListingComplianceRules,
} from './listing-linter.js';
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

export type PrecisionRecallFetcher = (params: {
  mode: 'upc' | 'brand_model' | 'category_keyword';
  query: string;
  timeoutMs: number;
}) => Promise<CpscRecallSummary | null>;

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

export async function fetchPrecisionCpscRecallsLive(params: {
  mode: 'upc' | 'brand_model' | 'category_keyword';
  query: string;
  timeoutMs: number;
}): Promise<CpscRecallSummary | null> {
  const queryParam =
    params.mode === 'upc'
      ? `UPC=${encodeURIComponent(params.query)}`
      : params.mode === 'brand_model'
        ? `ProductModel=${encodeURIComponent(params.query)}`
        : `ProductName=${encodeURIComponent(params.query)}`;

  const url = `https://www.saferproducts.gov/RestWebServices/Recall?${queryParam}&Format=json`;
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'agent-meta-api/1.1' },
      signal: AbortSignal.timeout(params.timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) return null;

    const hazards: string[] = [];
    for (const item of data.slice(0, 12)) {
      if (item && typeof item === 'object' && Array.isArray((item as { Hazards?: unknown[] }).Hazards)) {
        for (const h of (item as { Hazards: Array<{ Name?: string }> }).Hazards) {
          const name = String(h?.Name ?? '').trim();
          if (name && !hazards.includes(name)) {
            hazards.push(name.slice(0, 110));
            if (hazards.length >= 3) break;
          }
        }
      }
      if (hazards.length >= 3) break;
    }
    return { count: data.length, topHazards: hazards };
  } catch {
    return null;
  }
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
      regex: new RegExp(k.pattern, 'i'),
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
  const words = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4);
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
  const isPlushOrSoftToy = /plush|stuffed|doll|rattle|teether/i.test(desc) || Boolean(htsRecord?.hts_digits.startsWith('9503'));
  const isTcgOrCollectible = compiledRules.tcgRegex.test(desc);

  if (input.target_audience === 'children_under_12') {
    addDoc('CPC', 'target_audience:children_under_12');
    addDoc('CPSC_EFILING', 'target_audience:children_under_12');
    raiseSeverity('HIGH');
  } else if (input.target_audience === 'adult_collectible_14plus' && /plush|stuffed|doll/i.test(desc)) {
    addDoc('CPC', 'cpsc_16cfr1200_plush_age_override');
    addDoc('CPSC_EFILING', 'cpsc_16cfr1200_plush_age_override');
    raiseSeverity('HIGH');
    warnings.push({
      code: 'CPSC_16CFR1200_PLUSH_SUBSTANTIVE_REVIEW',
      severity: 'HIGH',
      summary:
        'Plush or stuffed items labeled 14+ frequently fail CPSC 4-factor age determination and are reclassified as children’s toys.',
      mitigation:
        'Budget CPSIA + ASTM F963 third-party lab testing and CPC eFiling before shipping to Amazon FBA or US retail.',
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
    if (kw.regex.test(desc)) {
      // Do not falsely require CPC solely from "blind box" or "doll" if adult collectible TCG card without plush
      for (const key of kw.doc_keys) {
        if (key === 'CPC' && input.target_audience === 'adult_collectible_14plus' && isTcgOrCollectible && !/plush|stuffed|baby|toddler|kids|children/i.test(desc)) {
          continue;
        }
        addDoc(key, `keyword_match:${kw.agency.toLowerCase()}`);
      }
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
    if (htsTriggersCpscEfiling && !docTriggers.has('CPSC_EFILING')) {
      if (isPlushOrSoftToy && input.target_audience !== 'adult_collectible_14plus') {
        addDoc('CPSC_EFILING', `hts_prefix:${digits.slice(0, 4)}`);
      }
    }
  }

  // 5. Amazon / Marketplace TCG & Adult Collectible False-Positive Toy Trap
  if (isTcgOrCollectible && input.target_audience !== 'children_under_12') {
    warnings.push({
      code: 'AMAZON_TCG_FALSE_POSITIVE_CPC_TRAP',
      severity: 'MEDIUM',
      summary:
        'US marketplace compliance bots (especially Amazon US & TikTok Shop) frequently auto-flag trading cards, deck boxes, acrylic stands, and anime figures as children’s toys demanding a CPC.',
      mitigation:
        'Set catalog minimum age to 14+/168+ months, remove words like "toy/kids/children" from title & bullets, and keep a CPSC 16 CFR Part 1200 age-grading statement ready for listing appeal.',
    });
    if (maxSeverity === 'LOW') maxSeverity = 'MEDIUM';
  }

  if (input.sales_channel === 'amazon_us' && docTriggers.has('UN38_3_LITHIUM')) {
    warnings.push({
      code: 'AMAZON_FBA_HAZMAT_REVIEW',
      severity: 'HIGH',
      summary: 'Amazon US FBA requires SDS/MSDS + UN38.3 Battery Test Summary approval before creating inbound shipments.',
      mitigation: 'Upload compliant UN38.3 summary and watt-hour rating via Seller Central Dangerous Goods classification tool.',
    });
  }

  if (input.sales_channel === 'tiktok_shop_us' && (docTriggers.has('CPC') || docTriggers.has('FDA_MOCRA_COSMETIC'))) {
    warnings.push({
      code: 'TIKTOK_SHOP_US_PRE_LISTING_GATE',
      severity: 'HIGH',
      summary: 'TikTok Shop US enforces upfront document upload for children’s products (CPC) and cosmetics (MoCRA) prior to listing activation.',
      mitigation: 'Prepare ISO/IEC 17025 lab report and US Responsible Person contact before SKU creation.',
    });
  }

  // 6. CPSC eFiling 2026-07-08 determination
  const hasHardCpscDoc =
    docTriggers.has('CPC') ||
    docTriggers.has('GCC') ||
    docTriggers.has('REESES_LAW_16CFR1263') ||
    docTriggers.has('CPSC_EFILING');

  const cpscEfilingStatus: UsComplianceGuardOutput['cpsc_efiling']['status'] = hasHardCpscDoc
    ? 'REQUIRED_SINCE_2026_07_08'
    : htsTriggersCpscEfiling
      ? 'LIKELY_REQUIRED_VERIFY_AGE'
      : 'NOT_TRIGGERED';

  const cpscEfilingSummary =
    cpscEfilingStatus === 'REQUIRED_SINCE_2026_07_08'
      ? `Mandatory since ${raw.cpsc_efiling_mandatory_date}: upload CPC/GCC certificate data to the CPSC Product Registry and submit a CBP PGA Message Set at US customs entry.`
      : cpscEfilingStatus === 'LIKELY_REQUIRED_VERIFY_AGE'
        ? `HTS heading ${htsRecord?.hts_digits.slice(0, 4)} is monitored under the ${raw.cpsc_efiling_mandatory_date} CPSC eFiling rule; verify whether product is children's/regulated consumer merchandise or document non-applicability.`
        : 'No CPSC consumer safety rule or regulated HTS prefix triggered mandatory CPSC eFiling for this input.';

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
      agency: tpl.agency,
      efiling_required: tpl.efiling_required,
      estimated_lab_cost_usd: tpl.estimated_lab_cost_usd,
      summary: tpl.summary,
      triggered_by: Array.from(triggers),
    });
  }

  // 8. UPC validation
  const upcValidation = validateGtinUpc(input.upc);
  if (upcValidation.provided && upcValidation.check_digit_valid === false) {
    warnings.push({
      code: 'INVALID_GTIN_CHECK_DIGIT',
      severity: 'MEDIUM',
      summary: `Provided UPC/GTIN "${upcValidation.normalized_upc}" failed GS1 Mod-10 check digit validation.`,
      mitigation: 'Verify the barcode against your GS1 prefix before printing packaging or creating Amazon ASINs.',
    });
    if (maxSeverity === 'LOW') maxSeverity = 'MEDIUM';
  }

  // 9. Multi-signal CPSC recall lookup ($0, bounded cache + 3-min negative cache)
  let recallScreening: UsComplianceGuardOutput['recall_screening'];
  if (!input.include_cpsc_recalls) {
    recallScreening = {
      queried: false,
      query_mode: 'skipped',
      query_value: null,
      status: 'SKIPPED',
      matches_count: null,
      top_hazards: [],
    };
  } else {
    const mode: 'upc' | 'brand_model' | 'category_keyword' = input.upc
      ? 'upc'
      : input.model
        ? 'brand_model'
        : 'category_keyword';
    const queryValue =
      mode === 'upc'
        ? input.upc!
        : mode === 'brand_model'
          ? input.brand
            ? `${input.brand} ${input.model}`
            : input.model!
          : deriveCategoryKeyword(desc, htsRecord);

    const cacheKey = `v2|${mode}|${queryValue.toLowerCase()}`;
    const cached = recallCache.get(cacheKey);
    let summary: CpscRecallSummary | null = cached ?? null;

    if (!cached) {
      summary = await recallFetcher({ mode, query: queryValue, timeoutMs: recallTimeoutMs });
      if (summary) {
        recallCache.set(cacheKey, summary);
      } else {
        recallCache.set(cacheKey, { count: null, topHazards: [] }, 180_000);
      }
    }

    if (!summary || summary.count === null) {
      recallScreening = {
        queried: true,
        query_mode: mode,
        query_value: queryValue,
        status: 'UNAVAILABLE_TIMEOUT_FALLBACK',
        matches_count: null,
        top_hazards: [],
      };
    } else {
      if (summary.count > 0 && mode !== 'category_keyword') {
        raiseSeverity('HIGH');
      }
      recallScreening = {
        queried: true,
        query_mode: mode,
        query_value: queryValue,
        status: summary.count > 0 ? 'MATCHES_FOUND' : 'NO_MATCHES',
        matches_count: summary.count,
        top_hazards: summary.topHazards,
      };
    }
  }

  return {
    upc_validation: upcValidation,
    resolved_hts: {
      hts_code: htsRecord?.htsno ?? null,
      source: htsSource,
      description_short: htsRecord ? htsRecord.description.slice(0, 120) : null,
    },
    cpsc_efiling: {
      mandatory_effective_date: raw.cpsc_efiling_mandatory_date,
      status: cpscEfilingStatus,
      cbp_pga_message_set_required: cpscEfilingStatus === 'REQUIRED_SINCE_2026_07_08',
      summary: cpscEfilingSummary,
    },
    risk_level: maxSeverity,
    pga_agencies: Array.from(agencies),
    mandatory_documents: mandatoryDocuments,
    channel_listing_warnings: warnings,
    listing_copy_audit: listingCopyAudit,
    recall_screening: recallScreening,
  };
}
