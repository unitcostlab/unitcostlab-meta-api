import { checkCpscLab, type CpscLabSnapshot } from './cpsc-labs.js';
import { checkMarkDocuments } from './mark-documents.js';
import { current } from './certificate-excerpts.js';
import type { DeviceEvidence } from './device-evidence.js';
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
  fcc_watch_names: string[];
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
  watchNames: string[];
  recognizedLabsLower: string[];
}

function normalizeStdToken(raw: string): string {
  return raw.normalize('NFKC').trim().toUpperCase().replace(/^ANSI\s*\/\s*(?:CAN\s*\/\s*)?/, '')
    .replace(/(?<=\d)\s*[:( -](?:19|20)\d{2}\)?$/, '')
    .replace(/^(?:UL\s*\/\s*)?IEC\s*62133/, 'UL62133').replace(/[^A-Z0-9]/g, '');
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
    watchNames: raw.fcc_watch_names,
    recognizedLabsLower: raw.recognized_global_tic_labs.map((l) => l.toLowerCase()),
  };
}

export function validateFccIdStructure(rawFccId: string): { valid: boolean; granteeCode: string | null } {
  // 47 CFR 2.926(d) counts a hyphen as part of the product code, including a leading one.
  const cleaned = rawFccId.trim().toUpperCase().replace(/\s+/g, '');
  const code = cleaned.match(/^(?:[2-9][A-Z0-9]{4}|[A-Z][A-Z0-9]{2})/)?.[0];
  const product = code ? cleaned.slice(code.length) : '';
  const valid = /^[A-Z0-9-]{1,14}$/.test(product) && /[A-Z0-9]/.test(product);
  return { valid, granteeCode: valid && code ? code : null };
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
  // Preserve internal delimiters. "FT-02-X" is not evidence of model "FT-02".
  const normalized = (s: string) => s.normalize('NFKC').toUpperCase()
    .replace(/[‐‑‒–—]/g, '-').replace(/[^\p{L}\p{N}._+/-]+/gu, ' ').trim();
  const token = normalized(model);
  return !!token && (' ' + normalized(device) + ' ').includes(' ' + token + ' ');
}

// Published records sometimes name a natural person or include direct contact details.
// Compare internally but return only identifiable organizations.
function publicOrganization(name?: string | null) {
  if (!name || /@|(?:\+?\d[ ()-]*){9,}/.test(name)) return null;
  return /\b(?:inc|incorporated|ltd|limited|llc|llp|corp|corporation|gmbh|ag|plc|company|co|laboratories|university|institute|laboratory|hospital|solutions|systems|medical|technologies|healthcare|group)\b|公司|集团|研究院/i.test(name) ? name : null;
}

function compareDeviceRecord(input: CertLabVerifyInput, official: OpenFda510kRecord | null): CertLabVerifyOutput['caller_device_check'] {
  const record = input.device_record;
  if (!record) return undefined;
  if (record.number && record.number !== input.fda_510k_number) return 'NUMBER_CONFLICT';
  if (record.product_code && [input.fda_product_code, official?.productCode].some(code => code && code !== record.product_code)) {
    return 'PRODUCT_CODE_CONFLICT';
  }
  if (record.status === 'EXEMPT') return 'REVIEW_EXEMPTION';
  const model = input.product_model?.normalize('NFKC').toUpperCase();
  if (record.status === 'UNKNOWN' || !record.number || !model ||
      !record.models.length || (input.fda_product_code && !record.product_code)) return 'NEED_EVIDENCE';
  return record.models.some(m => m.normalize('NFKC').toUpperCase() === model)
    ? 'MATCH_ON_SUPPLIED_FIELDS' : 'MODEL_NOT_LISTED';
}

export function evaluateCertLabForensics(params: {
  input: CertLabVerifyInput;
  compiled: CompiledCertLabRules;
  sanctionsStore: SanctionsStore;
  cpscLabs?: CpscLabSnapshot;
  liveFdaReg: OpenFdaRegistrationRecord | null;
  liveFda510k: OpenFda510kRecord | null;
  deviceEvidence?: DeviceEvidence | null;
}): Omit<CertLabVerifyOutput, 'meta' | 'disclaimer'> {
  const { compiled, sanctionsStore, liveFdaReg: reg, liveFda510k: pre } = params;
  const packet = checkMarkDocuments(params.input, compiled, {
    normalizeStandard: normalizeStdToken, validFile: validateUlFileNumber, validFcc: s => validateFccIdStructure(s).valid,
  }, params.cpscLabs);
  const input = packet?.input ?? params.input;
  const urls = compiled.raw.official_manual_verification_urls;
  const device = params.deviceEvidence;
  const flags: string[] = [], actions: string[] = [], sources: string[] = ['UnitCostLab'];
  const links: Record<string, string> = {};
  const order = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
  let level = 0;
  const flag = (severity: CertLabVerifyOutput['risk_level'], reason: string) => {
    level = Math.max(level, order.indexOf(severity));
    flags.push(reason);
  };
  if (packet) {
    sources.push(packet.result.package_sections ? 'Caller compliance pack' : 'Caller mark excerpts');
    if (packet.result.status === 'HOLD') {
      flag(packet.conflict ? 'HIGH' : 'MEDIUM', 'Hold finished-product mark claim pending document reconciliation.');
      actions.push(packet.result.issuer_lookup ? 'Hold mark use. Obtain only the missing issuer records for the model and IDs in issuer_lookup.'
        : 'Hold mark use. Resolve ' + packet.result.gaps[0] + ' against the issuer record and rerun.');
    } else {
      actions.push('Confirm originals, issuer authority and applicable model suffix before mark use.');
    }
  }

  const id = input.fda_510k_number;
  const pma = id?.startsWith('P'), deNovo = id?.startsWith('DEN');
  const requested = !!(id || input.fda_registration_number);
  const fda: FdaLiveVerificationBlock = {
    queried: !!(reg || pre), registration_status: 'NOT_REQUESTED', k510_status: 'NOT_REQUESTED',
    registered_firm_name: publicOrganization(reg?.firmName), registered_country: reg?.countryCode ?? null,
    reg_expiry_year: reg?.expiryYear ?? null, establishment_types: reg?.establishmentTypes.slice(0, 2) ?? [],
    has_us_agent: reg?.found ? reg.hasUsAgent : null, listed_products_sample: reg?.listedProducts.slice(0, 2) ?? [],
    k510_applicant: publicOrganization(pre?.applicant), k510_device_name: pre?.deviceName ?? null,
    k510_decision_date: pre?.decisionDate ?? null,
    approval_misrepresentation_note: requested ? 'Registration is not FDA approval.' : null,
    registration_link: reg?.registrationLink,
  };
  if (input.fda_registration_number) links.fda_registration = urls.fda_registration!;
  if (id) links.fda_510k = urls[pma ? 'fda_pma' : deNovo ? 'fda_denovo' : 'fda_510k']!;
  if (requested && !input.include_live_fda_lookup) actions.push('Check FDA records manually.');
  if ([pre?.updated, reg?.updated].some(day => day !== undefined && !current(day, 60))) {
    flag('MEDIUM', 'Stale or invalid FDA publication date. Recheck with the issuer.');
    actions.push('Obtain a current registration and decision record.');
  }
  if (id?.startsWith('BK')) actions.push('Check BK numbers directly with FDA CBER.');
  if (reg) {
    sources.push('openFDA registrationlisting' + (reg.updated ? ' ' + reg.updated : ''));
    if (!reg.found) {
      fda.registration_status = 'NOT_FOUND_IN_OPENFDA';
      // Legacy CRITICAL expresses purchase hold. An absent public result cannot establish fraud.
      flag('CRITICAL', 'FDA registration absent. Hold for primary proof.');
    } else {
      const year = /^\d{4}$/.test(reg.expiryYear ?? '') ? Number(reg.expiryYear) : 0;
      // FDA device registration expires on December 31. Code 5 means active pending assignment.
      if (year && year < new Date().getUTCFullYear()) {
        fda.registration_status = 'VERIFIED_INACTIVE_OR_EXPIRED';
        flag('HIGH', 'Check expired FDA registration and current renewal.');
      } else if (!year || !['1', '5'].includes(reg.statusCode ?? '')) {
        fda.registration_status = 'STATUS_UNCONFIRMED';
        flag('MEDIUM', 'Confirm FDA renewal.');
      } else if (reg.statusCode === '5') {
        fda.registration_status = 'ACTIVE_NUMBER_PENDING';
        flag('MEDIUM', 'Registration active, number pending assignment.');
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
      const decision = pre.decisionCode ?? '';
      if (pma && (pre.withdrawn || ['APWD','WTDR'].includes(decision))) {
        fda.k510_status = 'PMA_WITHDRAWN';
        flag('HIGH', 'PMA withdrawn.');
        actions.push('Obtain a current decision for this device.');
      } else if (pma && decision === 'APRL') {
        fda.k510_status = 'PMA_RECLASSIFIED';
        flag('MEDIUM', 'Verify current classification after PMA reclassification.');
      } else if (pma && decision === 'APPR') fda.k510_status = 'PMA_APPROVED';
      else if (deNovo && pre.decisionCode === 'DENG') fda.k510_status = 'DE_NOVO_GRANTED';
      else if (!pma && !deNovo && (['SN','SESU'].includes(decision) || /some indications|with limitations/i.test(pre.decisionDescription ?? ''))) {
        fda.k510_status = 'LIMITED_INDICATIONS';
        flag('MEDIUM', 'Verify permitted indications and limitations.');
      } else if (!pma && !deNovo && /^(SESE|SESK|SEKD|SESD|SESP|SESN|SE)$/.test(decision)) {
        fda.k510_status = 'VERIFIED_CLEARED';
        if (decision === 'SESP') flag('MEDIUM', 'Verify postmarket surveillance requirements.');
      } else {
        fda.k510_status = 'VERIFIED_OTHER_DECISION';
        flag('HIGH', 'Check FDA decision and withdrawal status.');
      }
      if (input.fda_product_code) {
        fda.product_code_check = !pre.productCode ? 'UNCONFIRMED' : pre.productCode === input.fda_product_code ? 'MATCH' : 'MISMATCH';
        if (fda.product_code_check !== 'MATCH') flag(pre.productCode ? 'HIGH' : 'MEDIUM', 'Check FDA product code.');
      }
      if (input.product_model) {
        fda.model_check = device?.model ?? (modelInName(input.product_model, pre.deviceName ?? '') ? 'IN_DEVICE_NAME' : 'UNCONFIRMED');
        if (fda.model_check === 'UDI_CONFLICT') flag('HIGH', 'Model differs from the primary DI record.');
        else if (fda.model_check === 'UNCONFIRMED' || (device && fda.model_check === 'IN_DEVICE_NAME')) {
          flag('MEDIUM', 'Confirm model against label and submission.');
          actions.push('Request the primary UDI-DI and exact label version.');
        }
      }
    }
  }

  if (device) {
    fda.udi = device.udi;
    fda.recall = device.recall;
    sources.push(...device.sources);
    const { udi, recall } = device;
    if (recall.notice) links.fda_recall = 'https://api.fda.gov/device/recall.json?search=product_res_number:%22' + recall.notice + '%22&limit=1';
    if (input.fda_udi_di && udi.status === 'LINKED') {
      links.fda_udi = 'https://api.fda.gov/device/udi.json?search=identifiers.id:%22' + input.fda_udi_di + '%22&limit=1';
    }
    if (udi.status !== 'LINKED' || udi.partial) {
      flag(udi.status === 'SUBMISSION_UNCONFIRMED' ? 'HIGH' : 'MEDIUM', 'Confirm UDI and submission linkage.');
      actions.push('Recheck the primary DI printed on the base package.');
    }
    if (udi.distribution === 'ENDED') {
      flag('MEDIUM', 'UDI distribution ended.');
      actions.push('Check labeler stock, expiry and termination date.');
    } else if (udi.distribution === 'UNKNOWN') flag('MEDIUM', 'Confirm commercial distribution.');
    if (recall.status === 'DI_AND_LOT_IN_NOTICE') {
      flag('CRITICAL', 'DI and lot listed in open recall.');
      actions.unshift('Hold lot. Verify FDA notice ' + recall.notice + ' and affected serials.');
    } else if (recall.status === 'DI_IN_NOTICE') {
      flag('HIGH', 'DI listed in open recall.');
      actions.unshift('Check specific lot and serials in FDA notice ' + recall.notice + '.');
    } else if (recall.status === 'SUBMISSION_ONLY' || recall.partial) {
      flag('MEDIUM', 'Check recall scope and specific DI.');
      actions.unshift('Confirm affected DI and lots before applying a recall.');
    }
  }

  const ul: UlVerificationBlock = {
    checked: !!(packet?.ul || input.ul_file_number || input.ul_standard || input.claim_type === 'certification_mark_listing'),
    status: 'NOT_REQUESTED', file_number_valid_format: null, scope_mismatch_code: null,
    required_end_product_standards: [], summary: '',
  };
  if (ul.checked) {
    links.ul_product_iq = urls.ul_product_iq!;
    ul.status = 'SCOPE_REVIEW_REQUIRED';
    ul.summary = 'Confirm model and mark in Product iQ.';
    if (input.ul_file_number) {
      ul.file_number_valid_format = validateUlFileNumber(input.ul_file_number);
      if (!ul.file_number_valid_format) {
        ul.status = 'FORMAT_INVALID';
        flag('HIGH', 'Check UL file format.');
      }
    }
    const std = normalizeStdToken(input.ul_standard ?? '');
    const batteryOnly = /\b(?:replacement|spare|standalone)\b.{0,30}\bbatter(?:y|ies)\b|\bbattery(?: pack)? for\b|替换电池|备用电池/i.test(input.product_type);
    const category = !batteryOnly && input.product_scope === 'end_product' && compiled.ulMismatchRules.find(r =>
      r.productRegex.test(input.product_type));
    const scope = category && category.normalizedInvalidSet.has(std) && category;
    if (category && ul.file_number_valid_format && category.required_end_product_standards.some(v => normalizeStdToken(v) === std)) {
      ul.status = 'FORMAT_AND_SCOPE_OK_PORTAL_MANUAL_VERIFY';
    }
    if (scope) {
      ul.scope_mismatch_code = scope.code;
      ul.required_end_product_standards = [...scope.required_end_product_standards];
      ul.status = 'SCOPE_MISMATCH_DETECTED';
      ul.summary = scope.summary;
      flag(scope.severity === 'HIGH' ? 'CRITICAL' : 'HIGH', 'UL scope differs from finished product.');
    } else if (input.product_scope !== 'end_product' && input.claim_type === 'certification_mark_listing') {
      ul.status = 'SCOPE_MISMATCH_DETECTED';
      ul.scope_mismatch_code = 'UL_COMPONENT_PASSED_OFF_AS_END_PRODUCT';
      flag('HIGH', 'Component evidence cannot support a finished-product mark.');
    }
    if (input.claim_type === 'certification_mark_listing' && !input.ul_file_number) {
      if (ul.status === 'SCOPE_REVIEW_REQUIRED') ul.status = 'MARK_MISUSE_RISK';
      flag('HIGH', 'Request UL mark authorization.');
    }
    if (packet?.ul && ul.status !== 'SCOPE_MISMATCH_DETECTED' && ul.status !== 'FORMAT_INVALID') {
      ul.status = packet.ulHold ? 'SUPPLIED_RECORD_HOLD' : 'SUPPLIED_SCOPE_ALIGNED_MANUAL_VERIFY';
      ul.summary = packet.ulHold ? 'Hold mark use. Resolve the supplied records.' : 'Supplied scope aligns. Verify issuer record.';
      if (category) ul.required_end_product_standards = [...category.required_end_product_standards];
    }
    actions.push('Confirm file, holder and model in UL Product iQ.');
  }

  const wireless = input.has_wireless_rf || compiled.wirelessRfRegex.test(input.product_type);
  const cpsc = packet?.cpsc ?? (input.cpsc_lab_id && params.cpscLabs ? checkCpscLab(input, params.cpscLabs) : undefined);
  const entities = [input.lab_name, cpsc?.name, input.certificate_holder_name, input.listing_manufacturer_name, reg?.firmName, pre?.applicant,
    ...(packet?.parties ?? [])]
    .filter((s): s is string => !!s);
  const chinaLab = input.lab_country === 'CN' || cpsc?.country === 'CN' || /\b(china|shenzhen|dongguan|guangzhou|shanghai)\b/i.test(input.lab_name ?? '');
  const fcc: FccVerificationBlock = {
    checked: !!(packet?.fcc || input.fcc_id || input.fcc_authorization_type !== 'unknown' || wireless),
    status: 'NOT_REQUESTED', fcc_id_valid_format: null, grantee_code: null, covered_list_hit: false, watch_name_match: false,
    china_lab_scrutiny_triggered: false, summary: '',
  };
  if (fcc.checked) {
    fcc.official_lookup = 'MANUAL_REQUIRED';
    sources.push('47 CFR 2.926/2.951');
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
    const transmitter = /\b(?:bluetooth|wi-?fi|zigbee|cellular|transmitter|transceiver)\b|蓝牙|无线发射/i.test(input.product_type);
    if (transmitter && input.fcc_authorization_type === 'fcc_sdoc' && !input.fcc_id && input.has_wireless_rf) {
      fcc.status = 'SDOC_VS_FCC_ID_SCOPE_VIOLATION';
      flag('HIGH', 'Confirm transmitter or module grant.');
    } else if (!input.fcc_id && input.fcc_authorization_type === 'fcc_sdoc') {
      fcc.status = 'SDOC_SCOPE_REVIEW';
      actions.push('Check responsible party and SDoC scope under 47 CFR 2.1077.');
      if (wireless) flag('MEDIUM', 'Identify radio function and any module grant.');
    } else if (!input.fcc_id) {
      fcc.status = 'GRANT_EVIDENCE_MISSING';
      flag(input.has_wireless_rf ? 'HIGH' : 'MEDIUM', 'Confirm FCC grant or documented exemption.');
    }
    const hit = compiled.watchNames.find(e => entities.some(name => containsEntity(name, e)));
    if (hit) {
      fcc.watch_name_match = true;
      fcc.status = 'WATCH_NAME_REVIEW';
      links.fcc_covered_list = urls.fcc_covered_list!;
      flag('MEDIUM', 'Review FCC name candidate and equipment scope.');
      actions.push('Confirm exact identity, equipment and FCC list scope.');
    }
    if (input.lab_name || input.lab_country || cpsc?.name) {
      links.fcc_test_firms = urls.fcc_test_firms!;
      fcc.china_lab_scrutiny_triggered = chinaLab && !!(wireless || input.fcc_id);
      actions.push('Verify FCC lab site, designation, scope, expiry and ownership.');
    }
    if (fcc.status === 'SDOC_SCOPE_REVIEW') fcc.summary = 'Confirm SDoC applicability.';
    else if (!input.fcc_id) fcc.summary = 'Grant not supplied.';
    else if (fcc.fcc_id_valid_format === false) fcc.summary = 'Recheck grantee and product code.';
    else if (input.fcc_authorization_type === 'fcc_sdoc') fcc.summary = 'Confirm transmitter grant and separate SDoC scope.';
    if (packet?.fcc && fcc.status === 'FORMAT_OK_EAS_MANUAL_VERIFY') {
      fcc.status = packet.fccHold ? 'SUPPLIED_GRANT_HOLD' : 'SUPPLIED_GRANT_ALIGNED_MANUAL_VERIFY';
      fcc.summary = packet.fccHold ? 'Resolve grant and host evidence.' : 'Confirm the supplied grant in EAS.';
    }
  }

  if (input.cpsc_lab_id) {
    links.cpsc_lab_search = urls.cpsc_lab_search!;
    if (cpsc) sources.push('CPSC Lab Search');
    if (!cpsc || cpsc.status === 'NOT_IN_SNAPSHOT') flag('MEDIUM', 'Lab ID unconfirmed.');
    if (cpsc?.country_match === false || cpsc?.name_check === 'REVIEW') flag('HIGH', 'Check lab branch identity.');
    if (cpsc?.missing_indices?.length) flag('HIGH', 'CPSC scope gap.');
    if (cpsc?.unknown_indices?.length) flag('MEDIUM', 'Specify exact CPSC clauses.');
    if (cpsc && !current(cpsc.as_of, 30)) {
      cpsc.refresh_required = true;
      flag('MEDIUM', 'Refresh CPSC branch and scope data.');
    }
    actions.push('Confirm scope and approval dates with the lab.');
  }

  const recognized = input.lab_name ? compiled.recognizedLabsLower.some(r => containsEntity(input.lab_name!, r)) : null;
  const acc = input.lab_accreditations.join(' ');
  let cnasRisk: LabAndMismatchBlock['cnas_marketplace_rejection_risk'] = 'LOW';
  if (/\bCNAS\b/i.test(acc) && !/\b(A2LA|NVLAP|UKAS|CPSC)\b/i.test(acc)) {
    cnasRisk = 'MEDIUM';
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
  if (exact.length) {
    flag('CRITICAL', 'Resolve sanctions name match.');
    actions.unshift('Hold pending party identity and list-scope review.');
  }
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
  const comparison = compareDeviceRecord(input, pre);
  if (comparison && comparison !== 'MATCH_ON_SUPPLIED_FIELDS') {
    // The supplied list of models may be incomplete. Only an explicit conflict
    // between identifiers is strong evidence of a document mismatch.
    const conflict = comparison === 'NUMBER_CONFLICT' || comparison === 'PRODUCT_CODE_CONFLICT';
    flag(conflict ? 'HIGH' : 'MEDIUM', {
      NUMBER_CONFLICT: 'Supplied record cites a different K number.',
      PRODUCT_CODE_CONFLICT: 'Supplied record cites a different product code.',
      MODEL_NOT_LISTED: 'Model missing from supplied list.',
      REVIEW_EXEMPTION: 'Supplied exemption claim needs review.',
      NEED_EVIDENCE: 'Supplied device record is incomplete.',
    }[comparison]);
    actions.push('Reconcile the supplied record with the original FDA file and label.');
  }
  // A directory record, brand token or formatted ID cannot authenticate the supplied document.
  const risk = order[level]!;
  const manual = !!(packet || ul.checked || fcc.checked || input.lab_name || input.cpsc_lab_id || !pre?.found ||
    (device?.udi.status !== 'LINKED' && (overlap === null || overlap < 0.7)) || (reg && !reg.found));
  if (!actions.length && manual) actions.push('Match lab, applicant and model to original records.');
  return {
    ...(packet && { mark_review: packet.result }),
    ...(comparison && { caller_device_check: comparison }),
    risk_level: risk,
    verdict: risk === 'HIGH' || (risk === 'CRITICAL' && (exact.length || ul.status === 'SCOPE_MISMATCH_DETECTED' ||
      device?.recall.status === 'DI_AND_LOT_IN_NOTICE')) ? 'HIGH_RISK_SCOPE_OR_MISMATCH'
      : risk !== 'LOW' || manual ? 'MANUAL_VERIFY_REQUIRED' : 'VERIFIED_LOW_RISK',
    fda_verification: fda, ul_verification: ul, fcc_verification: fcc, lab_and_entity_audit: audit,
    red_flags: flags, actionable_checklist: actions, evidence_sources: sources, manual_verification_links: links,
  };
}
