import { checkCpscLab, type CpscLabSnapshot } from './cpsc-labs.js';
import type { SanctionsStore } from '../china-supplier-audit/sanctions-store.js';
import type { OpenFda510kRecord, OpenFdaRegistrationRecord } from './live-fda.js';
import type {
  CertLabVerifyInput,
  CertLabVerifyOutput,
  FccVerificationBlock,
  FdaLiveVerificationBlock,
  LabAndMismatchBlock,
  UlVerificationBlock,
} from './schema.js';

export interface UlScopeMismatchRule {
  code: string;
  product_pattern: string;
  invalid_component_standards: string[];
  required_end_product_standards: string[];
  severity: 'MEDIUM' | 'HIGH';
  summary: string;
}

export interface CertLabRules {
  version: string;
  effective_as_of: string;
  fcc_covered_list_entities: string[];
  fcc_bad_labs_rule_note: string;
  ul_scope_mismatch_rules: UlScopeMismatchRule[];
  recognized_global_tic_labs: string[];
  wireless_rf_product_pattern: string;
  official_manual_verification_urls: Record<string, string>;
}

export interface CompiledCertLabRules {
  raw: CertLabRules;
  ulMismatchRules: Array<UlScopeMismatchRule & { productRegex: RegExp; normalizedInvalidSet: Set<string> }>;
  wirelessRfRegex: RegExp;
  coveredEntitiesLower: string[];
  recognizedLabsLower: string[];
}

function normalizeStdToken(raw: string): string {
  return raw.normalize('NFKC').toUpperCase().replace(/^ANSI\s*\/\s*/, '')
    .replace(/(?<=\d)\s*[:( -](?:19|20)\d{2}\)?$/, '').replace(/[^A-Z0-9]/g, '');
}

export function compileCertLabRules(raw: CertLabRules): CompiledCertLabRules {
  return {
    raw,
    ulMismatchRules: raw.ul_scope_mismatch_rules.map((r) => ({
      ...r,
      productRegex: new RegExp(r.product_pattern, 'i'),
      normalizedInvalidSet: new Set(r.invalid_component_standards.map(normalizeStdToken)),
    })),
    wirelessRfRegex: new RegExp(raw.wireless_rf_product_pattern, 'i'),
    coveredEntitiesLower: raw.fcc_covered_list_entities.map((e) => e.toLowerCase()),
    recognizedLabsLower: raw.recognized_global_tic_labs.map((l) => l.toLowerCase()),
  };
}

export function validateFccIdStructure(rawFccId: string): { valid: boolean; granteeCode: string | null } {
  const cleaned = rawFccId.trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9][A-Z0-9-]{3,18}$/.test(cleaned)) {
    return { valid: false, granteeCode: null };
  }

  const hyphenIdx = cleaned.indexOf('-');
  if (hyphenIdx > 0) {
    const prefix = cleaned.slice(0, hyphenIdx);
    const product = cleaned.slice(hyphenIdx + 1);
    const validGrantee =
      (/^[A-HJ-NP-Z2-9][A-HJ-NP-Z0-9]{2}$/.test(prefix) || /^[2-9A-Z][A-Z0-9]{4}$/.test(prefix)) &&
      /^[A-Z0-9-]{1,14}$/.test(product);
    return { valid: validGrantee, granteeCode: validGrantee ? prefix : null };
  }

  // No hyphen: 5-char grantee (starting with 2-9) or 3-char grantee + >=1 product chars
  if (/^[2-9][A-Z0-9]{4}[A-Z0-9]{1,14}$/.test(cleaned)) {
    return { valid: true, granteeCode: cleaned.slice(0, 5) };
  }
  if (/^[A-HJ-NP-Z][A-HJ-NP-Z0-9]{2}[A-Z0-9]{1,14}$/.test(cleaned)) {
    return { valid: true, granteeCode: cleaned.slice(0, 3) };
  }
  return { valid: false, granteeCode: null };
}

export function validateUlFileNumber(rawFileNumber: string): boolean {
  const cleaned = rawFileNumber.trim().toUpperCase().replace(/\s+/g, '');
  return /^(?:E\d{5,6}|(?:MH|SA|MP|BP|EX|AU|CD)\d{4,6})$/.test(cleaned);
}

const LEGAL_NOISE_TOKENS = new Set([
  'co',
  'ltd',
  'limited',
  'inc',
  'llc',
  'corp',
  'corporation',
  'company',
  'group',
  'holdings',
  'international',
  'tech',
  'technology',
  'technologies',
  'electronics',
  'electronic',
  'industrial',
  'manufacturing',
  'mfg',
  'trading',
  'trade',
  'usa',
  'us',
  'brand',
  'china',
  'hk',
  'hong',
  'kong',
  'shenzhen',
  'dongguan',
  'guangzhou',
  'shanghai',
  'ningbo',
  'yiwu',
  'hangzhou',
  'suzhou',
  'the',
  'and',
  'of',
]);

function extractCoreEntityTokens(raw: string): string[] {
  const cleaned = raw
    .toLowerCase()
    .replace(/有限公司|有限责任公司|股份有限公司|科技|电子|实业|贸易|制造|工业|深圳市|东莞市|广州市|上海市/g, ' ')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim();
  const all = cleaned.split(/\s+/).filter((t) => t.length >= 2);
  const core = all.filter((t) => !LEGAL_NOISE_TOKENS.has(t));
  return core.length > 0 ? core : all;
}

function computeEntityOverlap(a: string, b: string): number {
  const ta = extractCoreEntityTokens(a);
  const tb = extractCoreEntityTokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;

  const joinedA = ta.join('');
  const joinedB = tb.join('');
  if (joinedA === joinedB) {
    return 1.0;
  }

  const setA = new Set(ta);
  const setB = new Set(tb);
  let inter = 0;
  for (const tok of setA) {
    if (setB.has(tok)) inter += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : Math.round((inter / union) * 100) / 100;
}

function containsEntity(name: string, entity: string) {
  const normalize = (s: string) => ' ' + s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9ü]+/g, ' ').trim() + ' ';
  return normalize(name).includes(normalize(entity));
}

function modelInName(model: string, device: string) {
  const normalized = (s: string) => s.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const token = normalized(model);
  return !!token && (' ' + normalized(device) + ' ').includes(' ' + token + ' ');
}

export function evaluateCertLabForensics(params: {
  input: CertLabVerifyInput;
  compiled: CompiledCertLabRules;
  sanctionsStore: SanctionsStore;
  cpscLabs?: CpscLabSnapshot;
  liveFdaReg: OpenFdaRegistrationRecord | null;
  liveFda510k: OpenFda510kRecord | null;
}): Omit<CertLabVerifyOutput, 'meta' | 'disclaimer'> {
  const { input, compiled, sanctionsStore, liveFdaReg: reg, liveFda510k: pre } = params;
  const urls = compiled.raw.official_manual_verification_urls;
  const flags: string[] = [], actions: string[] = [], sources: string[] = ['UnitCostLab'];
  const links: Record<string, string> = {};
  const order = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
  let level = 0;
  const flag = (severity: CertLabVerifyOutput['risk_level'], reason: string) => {
    level = Math.max(level, order.indexOf(severity));
    flags.push(reason);
  };

  const id = input.fda_510k_number;
  const pma = id?.startsWith('P'), deNovo = id?.startsWith('DEN');
  const requested = !!(id || input.fda_registration_number);
  const fda: FdaLiveVerificationBlock = {
    queried: !!(reg || pre), registration_status: 'NOT_REQUESTED', k510_status: 'NOT_REQUESTED',
    registered_firm_name: reg?.firmName ?? null, registered_country: reg?.countryCode ?? null,
    reg_expiry_year: reg?.expiryYear ?? null, establishment_types: reg?.establishmentTypes.slice(0, 2) ?? [],
    has_us_agent: reg?.found ? reg.hasUsAgent : null, listed_products_sample: reg?.listedProducts.slice(0, 2) ?? [],
    k510_applicant: pre?.applicant ?? null, k510_device_name: pre?.deviceName ?? null,
    k510_decision_date: pre?.decisionDate ?? null,
    approval_misrepresentation_note: requested ? 'Registration is not FDA approval.' : null,
    registration_link: reg?.registrationLink,
  };
  if (input.fda_registration_number) links.fda_registration = urls.fda_registration!;
  if (id) links.fda_510k = urls[pma ? 'fda_pma' : deNovo ? 'fda_denovo' : 'fda_510k']!;
  if (requested && !input.include_live_fda_lookup) actions.push('Check FDA records manually.');
  if (id?.startsWith('BK')) actions.push('Check BK numbers directly with FDA CBER.');
  if (reg) {
    sources.push('openFDA registrationlisting' + (reg.updated ? ' ' + reg.updated : ''));
    if (!reg.found) {
      fda.registration_status = 'NOT_FOUND_IN_OPENFDA';
      // Legacy CRITICAL expresses purchase hold. An absent public result cannot establish fraud.
      flag('CRITICAL', 'FDA registration absent. Hold for primary proof.');
    } else {
      const year = /^\d{4}$/.test(reg.expiryYear ?? '') ? Number(reg.expiryYear) : 0;
      if (!reg.statusCode || (!year && reg.statusCode === '1')) {
        fda.registration_status = 'STATUS_UNCONFIRMED';
        flag('MEDIUM', 'Confirm FDA renewal.');
      } else if (reg.statusCode !== '1' || year < new Date().getUTCFullYear()) {
        fda.registration_status = 'VERIFIED_INACTIVE_OR_EXPIRED';
        flag('HIGH', 'Verify inactive/expired registration.');
      } else fda.registration_status = 'VERIFIED_ACTIVE';
      if (reg.countryCode && reg.countryCode !== 'US' && !reg.hasUsAgent) flag('MEDIUM', 'Confirm US agent.');
      const roles = reg.establishmentTypes.join(' ');
      if (!/manufactur/i.test(roles) && /export|repack/i.test(roles)) flag('MEDIUM', 'Confirm OEM role.');
      if (pre?.found && reg.registrationLink === 'NOT_LISTED') {
        flag('HIGH', 'FDA number pair not listed.');
        actions.push('Request the device listing linking this site and submission.');
      }
    }
  }
  if (pre) {
    sources.push('openFDA ' + (pma ? 'pma' : '510k') + (pre.updated ? ' ' + pre.updated : ''));
    if (!pre.found) {
      fda.k510_status = 'NOT_FOUND_IN_OPENFDA';
      flag('HIGH', 'FDA submission absent. Request decision letter.');
    } else {
      fda.product_code = pre.productCode;
      fda.decision_code = pre.decisionCode;
      if (pma && pre.decisionCode === 'APPR' && !pre.withdrawn) fda.k510_status = 'PMA_APPROVED';
      else if (deNovo && pre.decisionCode === 'DENG') fda.k510_status = 'DE_NOVO_GRANTED';
      else if (!pma && !deNovo && (/^(SESE|SESK|SESN|SE)$/.test(pre.decisionCode ?? '') ||
        /^Substantially Equivalent\b/i.test(pre.decisionDescription ?? ''))) fda.k510_status = 'VERIFIED_CLEARED';
      else {
        fda.k510_status = 'VERIFIED_OTHER_DECISION';
        flag('HIGH', 'Check FDA decision and withdrawal status.');
      }
      if (input.fda_product_code) {
        fda.product_code_check = !pre.productCode ? 'UNCONFIRMED' : pre.productCode === input.fda_product_code ? 'MATCH' : 'MISMATCH';
        if (fda.product_code_check !== 'MATCH') flag(pre.productCode ? 'HIGH' : 'MEDIUM', 'Check FDA product code.');
      }
      if (input.product_model) {
        fda.model_check = modelInName(input.product_model, pre.deviceName ?? '') ? 'IN_DEVICE_NAME' : 'UNCONFIRMED';
        if (fda.model_check !== 'IN_DEVICE_NAME') {
          flag('MEDIUM', 'Model absent from FDA name.');
          actions.push('Match model to the submission summary and label.');
        }
      }
    }
  }

  const ul: UlVerificationBlock = {
    checked: !!(input.ul_file_number || input.ul_standard || input.claim_type === 'certification_mark_listing'),
    status: 'NOT_REQUESTED', file_number_valid_format: null, scope_mismatch_code: null,
    required_end_product_standards: [], summary: '',
  };
  if (ul.checked) {
    links.ul_product_iq = urls.ul_product_iq!;
    ul.status = 'FORMAT_AND_SCOPE_OK_PORTAL_MANUAL_VERIFY';
    ul.summary = 'Confirm model and mark in Product iQ.';
    if (input.ul_file_number) {
      ul.file_number_valid_format = validateUlFileNumber(input.ul_file_number);
      if (!ul.file_number_valid_format) {
        ul.status = 'FORMAT_INVALID';
        flag('HIGH', 'Check UL file format.');
      }
    }
    const std = normalizeStdToken(input.ul_standard ?? '');
    const scope = input.product_scope === 'end_product' && compiled.ulMismatchRules.find(r =>
      r.productRegex.test(input.product_type) && r.normalizedInvalidSet.has(std));
    if (scope) {
      ul.scope_mismatch_code = scope.code;
      ul.required_end_product_standards = [...scope.required_end_product_standards];
      ul.status = 'SCOPE_MISMATCH_DETECTED';
      ul.summary = 'Request finished-product evidence.';
      flag(scope.severity === 'HIGH' ? 'CRITICAL' : 'HIGH', 'UL component scope only.');
    } else if (input.product_scope !== 'end_product' && input.claim_type === 'certification_mark_listing') {
      ul.status = 'SCOPE_MISMATCH_DETECTED';
      ul.scope_mismatch_code = 'UL_COMPONENT_PASSED_OFF_AS_END_PRODUCT';
      flag('HIGH', 'Component evidence cannot support a finished-product mark.');
    }
    if (input.claim_type === 'certification_mark_listing' && !input.ul_file_number) {
      if (ul.status === 'FORMAT_AND_SCOPE_OK_PORTAL_MANUAL_VERIFY') ul.status = 'MARK_MISUSE_RISK';
      flag('HIGH', 'Request UL mark authorization.');
    }
    actions.push('Confirm file, holder and model in UL Product iQ.');
  }

  const wireless = input.has_wireless_rf || compiled.wirelessRfRegex.test(input.product_type);
  const cpsc = input.cpsc_lab_id && params.cpscLabs ? checkCpscLab(input, params.cpscLabs) : undefined;
  const entities = [input.lab_name, cpsc?.name, input.certificate_holder_name, input.listing_manufacturer_name, reg?.firmName, pre?.applicant]
    .filter((s): s is string => !!s);
  const chinaLab = input.lab_country === 'CN' || cpsc?.country === 'CN' || /\b(china|shenzhen|dongguan|guangzhou|shanghai)\b/i.test(input.lab_name ?? '');
  const fcc: FccVerificationBlock = {
    checked: !!(input.fcc_id || input.fcc_authorization_type !== 'unknown' || wireless),
    status: 'NOT_REQUESTED', fcc_id_valid_format: null, grantee_code: null, covered_list_hit: false,
    china_lab_scrutiny_triggered: false, summary: '',
  };
  if (fcc.checked) {
    links.fcc_eas = urls.fcc_eas!;
    fcc.status = 'FORMAT_OK_EAS_MANUAL_VERIFY';
    fcc.summary = 'Confirm grant and model in EAS.';
    if (input.fcc_id) {
      const format = validateFccIdStructure(input.fcc_id);
      fcc.fcc_id_valid_format = format.valid;
      fcc.grantee_code = format.granteeCode;
      if (!format.valid) {
        fcc.status = 'FORMAT_INVALID';
        flag('HIGH', 'Check FCC ID format.');
      }
    }
    if ((wireless && input.fcc_authorization_type === 'fcc_sdoc') ||
      (!input.fcc_id && (wireless || input.fcc_authorization_type === 'fcc_id'))) {
      fcc.status = 'SDOC_VS_FCC_ID_SCOPE_VIOLATION';
      flag('HIGH', 'Check transmitter or module grant.');
    }
    const hit = compiled.coveredEntitiesLower.find(e => entities.some(name => containsEntity(name, e)));
    if (hit) {
      fcc.covered_list_hit = true;
      fcc.status = 'COVERED_LIST_OR_BAD_LAB_BLOCK';
      flag('HIGH', 'FCC watch name: ' + hit + '. Confirm identity and scope.');
    }
    if (chinaLab && (wireless || input.fcc_id)) {
      links.fcc_test_firms = urls.fcc_test_firms!;
      fcc.china_lab_scrutiny_triggered = true;
      actions.push('Confirm FCC lab recognition and ownership.');
    }
  }

  if (input.cpsc_lab_id) {
    links.cpsc_lab_search = urls.cpsc_lab_search!;
    if (cpsc) sources.push('CPSC Lab Search');
    if (!cpsc || cpsc.status === 'NOT_IN_SNAPSHOT') flag('MEDIUM', 'Lab ID unconfirmed.');
    if (cpsc?.country_match === false || cpsc?.name_check === 'REVIEW') flag('HIGH', 'Check lab branch identity.');
    if (cpsc?.missing_indices?.length) flag('HIGH', 'CPSC scope gap.');
    if (cpsc?.unknown_indices?.length) flag('MEDIUM', 'Specify exact CPSC clauses.');
    actions.push('Confirm scope and approval dates with the lab.');
  }

  const recognized = input.lab_name ? compiled.recognizedLabsLower.some(r => containsEntity(input.lab_name!, r)) : null;
  const acc = input.lab_accreditations.join(' ');
  let cnasRisk: LabAndMismatchBlock['cnas_marketplace_rejection_risk'] = 'LOW';
  if (/\bCNAS\b/i.test(acc) && !/\b(A2LA|NVLAP|UKAS|CPSC)\b/i.test(acc)) {
    cnasRisk = input.target_marketplace === 'amazon_uk' ? 'HIGH' : 'MEDIUM';
    flag(cnasRisk, 'Confirm marketplace acceptance.');
  }

  const compared: string[] = [];
  let overlap: number | null = null;
  const pairs = [
    ['cert_vs_listing', input.certificate_holder_name, input.listing_manufacturer_name],
    ['reg_vs_cert', reg?.firmName, input.certificate_holder_name],
    ['reg_vs_listing', reg?.firmName, input.listing_manufacturer_name],
    ['app_vs_cert', pre?.applicant, input.certificate_holder_name],
    ['app_vs_listing', pre?.applicant, input.listing_manufacturer_name],
    ['reg_vs_app', reg?.firmName, pre?.applicant],
  ] as const;
  for (const [tag, a, b] of pairs) {
    if (!a || !b) continue;
    const score = computeEntityOverlap(a, b);
    compared.push(tag + ':' + score);
    overlap = Math.min(overlap ?? 1, score);
  }
  const mismatch = overlap !== null && overlap < 0.3;
  if (mismatch) {
    flag(reg?.registrationLink === 'LINKED' ? 'MEDIUM' : 'HIGH', 'Entity names differ.');
    actions.push('Obtain signed OEM or private-label authorization.');
  }

  const hits = entities.length ? sanctionsStore.screen([...new Set(entities)]) : [];
  const exact = hits.filter(h => h.match_type !== 'FUZZY_TOKEN_OVERLAP');
  if (entities.length) sources.push('DHS/OFAC ' + sanctionsStore.version);
  if (exact.length) flag('CRITICAL', 'Hold. Resolve sanctions identity.');
  else if (hits.length) flag('MEDIUM', 'Review similar sanctions name.');
  const audit: LabAndMismatchBlock = {
    cpsc,
    cpsc_lab_id_valid_format: input.cpsc_lab_id ? /^\d{4,5}$/.test(input.cpsc_lab_id) : null,
    recognized_global_tic_lab: recognized, cnas_marketplace_rejection_risk: cnasRisk,
    manufacturer_mismatch: {
      evaluated: !!compared.length, mismatch_detected: mismatch, token_overlap_score: overlap, compared_entities: compared,
      note: mismatch ? 'Verify OEM chain.' : '',
    },
    sanctions_cross_check: {
      status: exact.length ? 'SANCTIONED_MATCH_FOUND' : hits.length ? 'REVIEW_CANDIDATE' : entities.length ? 'CLEAR_IN_SNAPSHOT' : 'NOT_EVALUATED',
      matched_entities: (exact.length ? exact : hits).slice(0, 3).map(h => h.list + ':' + h.matched_name),
    },
  };
  // A directory record, brand token or formatted ID cannot authenticate the supplied document.
  const risk = order[level]!;
  const manual = !!(ul.checked || fcc.checked || input.lab_name || input.cpsc_lab_id || !pre?.found ||
    (!input.product_model && (overlap === null || overlap < 0.7)) || (reg && !reg.found));
  if (!actions.length && manual) actions.push('Match lab, applicant and model to original records.');
  return {
    risk_level: risk,
    verdict: risk === 'CRITICAL' && (exact.length || ul.status === 'SCOPE_MISMATCH_DETECTED') ? 'CRITICAL_FRAUD_OR_RESTRICTED_ENTITY'
      : risk === 'HIGH' ? 'HIGH_RISK_SCOPE_OR_MISMATCH'
      : risk !== 'LOW' || manual ? 'MANUAL_VERIFY_REQUIRED' : 'VERIFIED_LOW_RISK',
    fda_verification: fda, ul_verification: ul, fcc_verification: fcc, lab_and_entity_audit: audit,
    red_flags: flags, actionable_checklist: actions, evidence_sources: sources, manual_verification_links: links,
  };
}
