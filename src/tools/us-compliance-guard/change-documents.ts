import {
  canonical, certificateRevision, current, DocumentReview, effective, expiry, productRevision, reportRevision,
  hasRestrictions, today, type DocumentGaps,
} from '../cert-lab-verify/certificate-excerpts.js';
import { excerptTable, fieldKey, labelPairs, type RecordPairs } from '../cert-lab-verify/certificate-tables.js';
import { checkCpscLab, normalizeScope, uniqueCpscName, type CpscLabSnapshot, type CpscResult } from '../cert-lab-verify/cpsc-labs.js';
import { affirmative } from './listing-linter.js';
import type { UsComplianceGuardInput, UsComplianceGuardOutput } from './schema.js';

type ChangeReview = NonNullable<UsComplianceGuardOutput['material_change_review']>;
type Doc = ReturnType<DocumentReview['read']>;

export interface ChangeDocumentCheck extends DocumentGaps {
  status: 'HOLD' | 'ALIGNED_FOR_REVIEW';
  lab?: CpscResult['status'];
  lab_id?: string;
  listed_indices?: number[];
  lab_evidence?: 'DIRECTORY_ONLY' | 'CALLER_INTERVAL_MATCH' | 'CALLER_RECORD_HOLD';
  accreditation_rows?: number[];
  accreditation_as_of?: string;
  as_of?: string;
  test_date_basis?: 'SNAPSHOT_DAY' | 'HISTORICAL_UNCONFIRMED' | 'DIRECTORY_PREDATES_TEST';
  scope_review?: string[];
  prior_scope_gaps?: string[];
}

const factory = 'manufacturer|factory|factory name|manufacturer name|manufactured by|生产商|生产企业|制造商';
const model = 'model|model no|model number|型号';
const lot = 'lot|lot no|lot number|batch|batch no|批次|批号';
const certNo = 'certificate|certificate no|certificate number|cpc no|cpc number|cpc id|证书编号';
const reportNo = 'report|report no|report number|test report no|test report number|报告编号';
const manufactured = 'manufactured|manufacture date|date of manufacture|production date|生产日期';
const tested = 'tested|test date|date of testing|date of test|testing date|检测日期';
const labId = 'lab id|cpsc lab id|laboratory id|cpsc laboratory id|cpsc accepted lab id';
const labName = 'lab name|lab|laboratory|testing laboratory|laboratory name|实验室';
const labCountry = 'lab country|country|country code|实验室国家';
const countries = new Map([['CHINA', 'CN'], ['中国', 'CN'], ['UNITED STATES', 'US'], ['USA', 'US'], ['HONG KONG', 'HK']]);
const countryCode = (value: string) => countries.get(value) ?? value;
const issued = 'issued|issued on|issue date|date of issue|签发日期';
const citations = 'citations|rules|applicable rules|standards|test standards|clauses|clause|test clause|standard|approved testing scope|检测标准|检测条款';
const resultKeys = 'result|test result|conclusion|结论';
const passed = /^(?:PASS(?:ED)?|COMPLIES|合格|通过)$/;
const version = 'version id|version|certificate version id';

function reportRows(rows: RecordPairs[], review: DocumentReview) {
  const first = rows[0]!;
  const keys = (names: string) => names.split('|').map(fieldKey);
  const clauses = keys(citations), results = keys(resultKeys);
  if (rows.length > 8) review.add('report.too_many_clauses');
  return first.map(([key, value], index): [string, string] => {
    const values = rows.map(row => canonical(row[index]![1]));
    if (clauses.includes(fieldKey(key))) return [key, values.join(';')];
    if (results.includes(fieldKey(key))) {
      if (!values.every(v => passed.test(v))) review.add('report.no_pass');
    } else if (new Set(values).size !== 1) review.add('report.mixed_rows');
    return [key, value];
  });
}

// These are minimum screening prompts, never a complete CPC rule set. The
// directory supplies exact test scope, not applicability or effective dates.
// 16 CFR 1250.2 incorporated F963-23 for toys made from 2024-04-20.
function productChecks(input: Pick<UsComplianceGuardInput, 'product_description' | 'material_flags'>, made: string, button: boolean) {
  const text = input.product_description;
  const checks = new Set<string>();
  const review = ['OTHER_RULES_UNCHECKED'];
  const stuffed = !!affirmative(text, /\b(?:plush(?:ies|es)?|stuffed (?:animal|toy)s?)\b/gi);
  const toy = stuffed || !!affirmative(text, /\b(?:toys?|dolls?|rattles?)\b/gi);
  const magnet = input.material_flags.includes('magnets') || !!affirmative(text, /\b(?:loose magnets?|magnetic (?:balls|tiles)|separable magnets?|detachable magnets?)\b/gi);
  const modern = toy && made >= '2024-04-20';
  if (toy && !modern) review.push('CONFIRM_PRIOR_EDITION');
  if (modern && stuffed) checks.add('F963-23 4.27');
  if (affirmative(text, /\b(?:baby|infant) rattles?\b/gi)) checks.add('16 CFR 1510');
  if (affirmative(text, /\bpacifiers?\b/gi)) checks.add('16 CFR 1511');
  if (toy && (button || magnet)) review.push('1250_TOY_EXCEPTION');
  if (button && !toy) checks.add('16 CFR 1263');
  if (button && modern) checks.add('F963-23 4.25');
  if (magnet && !toy) checks.add('16 CFR 1262');
  if (magnet && modern) checks.add('F963-23 4.38');
  if (affirmative(text, /\bpaint(?:ed)?\b/gi)) review.push('CHECK_PAINT_1303');
  return { modern, checks: [...checks], review };
}

function clauses(doc: Doc, label: string, review: DocumentReview, required = true) {
  const raw = doc.field(citations, required);
  if (!raw) return [];
  const lines = raw.split(/[;,、]/).map(v => v.trim());
  if (lines.length > 8 || lines.some(s => !s || s.length > 48) ||
      new Set(lines.map(normalizeScope)).size !== lines.length) {
    review.add(label + '.invalid_or_duplicate_clauses');
    return [];
  }
  return lines;
}

// A dated accreditation schedule is caller evidence only. All approved rows
// must belong to one site and revision. No joining two partial certificates.
function labSchedule(
  text: string | undefined, report: Doc, branch: string, testedOn: string, scopes: string[], review: DocumentReview,
  labs: CpscLabSnapshot | undefined, lab: CpscResult | undefined, reportOK: boolean,
): Pick<ChangeDocumentCheck, 'lab_evidence' | 'accreditation_as_of' | 'accreditation_rows'> {
  const reference = 'accreditation no|accreditation number|accreditation id|accreditation certificate no|认可证书编号';
  const revision = 'scope revision|scope version|accreditation revision|认可范围版本';
  if (!text && !report.values(reference).length && !report.values(revision).length) {
    return lab ? { lab_evidence: 'DIRECTORY_ONLY' } : {};
  }
  const hold = { lab_evidence: 'CALLER_RECORD_HOLD' } as const;
  if (!text) { review.add('lab_accreditation.missing'); return hold; }
  const before = review.issues.size;
  const rows = excerptTable(text) ?? [labelPairs(text)];
  if (!rows.length || rows.length > 8) { review.add('lab_accreditation.invalid_table'); return hold; }
  const certificate = report.field(reference, false);
  const issuer = report.field('accreditation body|accreditation issuer', false);
  const matches = new Map<string, number>();
  let asOf = '', identity = '';
  for (const [index, values] of rows.entries()) {
    const position = values.sourceRow ?? index + 1;
    const key = 'lab_accreditation.' + position;
    const doc = review.fields(key, values);
    const id = doc.field(labId), name = doc.field(labName), country = countryCode(doc.field(labCountry));
    const ref = doc.field(reference + '|certificate no|certificate number');
    const body = doc.field('issuer|issued by|accreditation body|accrediting body|认可机构');
    const rev = doc.field(revision, false);
    review.bindRevision('scope_revision', revision, { report, [key]: doc });
    const issueDate = doc.date(issued), source = doc.date('as of|retrieved on|export date|查询日期');
    const start = doc.date(effective), end = doc.date(expiry);
    const status = doc.field('status|accreditation status|scope status|状态');
    const standard = doc.field('accreditation standard|accreditation basis|认可准则', false);
    if (standard && !/^ISO(?:\s*\/\s*IEC)?\s*17025(?:[: -](?:2005|2017))?$/.test(standard)) {
      review.add(key + '.testing_accreditation_required');
    }
    if (hasRestrictions(doc)) review.add(key + '.verify_limitations');
    const fingerprint = JSON.stringify([id, name, country, ref, body, rev, issueDate, source]);
    if (identity && identity !== fingerprint) review.add('lab_accreditation.mixed_records');
    identity = fingerprint;
    asOf = source;
    if (!/^[\p{L}\d][\p{L}\d./ _-]{1,70}$/u.test(ref) || !/\p{L}/u.test(body) ||
        (certificate && ref !== certificate) || (issuer && issuer !== body)) review.add(key + '.issuer_or_number');
    if (!labs || !lab?.name || branch !== id || !/^\d{4,5}$/.test(id) ||
        checkCpscLab({ cpsc_lab_id: id, lab_name: name, lab_country: country }, labs).status !== 'LISTED') {
      review.add(key + '.branch_conflict');
    }
    if (!['ACTIVE', 'CURRENT', 'VALID', 'ACCEPTED', 'ACCREDITED', '有效'].includes(status)) review.add(key + '.not_active');
    if (!current(source, 30) || source < testedOn || source < issueDate) review.add(key + '.refresh');
    doc.checkWindow(source);
    if (!testedOn || testedOn < issueDate || testedOn < start || testedOn > end || source > end) {
      review.add(key + '.outside_validity');
    }
    for (const clause of clauses(doc, key, review)) {
      const normalized = normalizeScope(clause);
      if (matches.has(normalized)) review.add(key + '.duplicate_clause');
      matches.set(normalized, position);
    }
  }
  const positions: number[] = [];
  for (const [index, clause] of scopes.entries()) {
    const pos = matches.get(normalizeScope(clause));
    if (pos) positions.push(pos);
    else review.add('lab_accreditation.missing_clause_' + index);
  }
  if (before !== review.issues.size || !reportOK || !scopes.length || lab?.status !== 'SCOPES_LISTED') return hold;
  return { lab_evidence: 'CALLER_INTERVAL_MATCH', accreditation_as_of: asOf, accreditation_rows: positions };
}

// Shared with the standalone finished-product certificate path. No filing or
// change-of-manufacturer assumptions apply there.
export const cpscEvidence = {
  reportRows, productChecks, clauses, labSchedule, model, factory, lot, labId, labName, labCountry, countryCode,
  issued, tested, manufactured, reportNo, certNo, resultKeys, passed, citations, version,
};

// One manufacturing change, one finished-product lot and one retest report.
// The lab directory is a dated scope index, not proof of historical approval.
// An aligned packet only advances to human review of originals and applicability.
export function checkChangeDocuments(
  input: UsComplianceGuardInput, filing: UsComplianceGuardOutput['cpsc_efiling'], child: boolean,
  labs?: CpscLabSnapshot, button = false,
): ChangeReview {
  const files = input.change_documents!;
  const review = new DocumentReview();
  const reference = filing.filing_method === 'reference';
  const missing: ChangeReview['missing'] = [];
  const issue = (s: string) => review.add(s);
  const compare = (key: string, ...values: (string | undefined)[]) => {
    const nonempty = values.filter((s): s is string => !!s).map(canonical);
    if (new Set(nonempty).size > 1) issue(key + '.conflict');
  };

  const prior = review.read('previous_cpc', files.previous_cpc);
  const order = review.read('order', files.order);
  const oldPlant = prior.field(factory), plant = order.field(factory);
  const oldNo = prior.field(certNo);
  prior.checkStatus(['ACTIVE', 'CURRENT', 'ISSUED', 'VALID', 'EXPIRED', 'REPLACED', 'SUPERSEDED', 'RETIRED', '有效', '已替换', '已过期']);
  const sku = order.field(model), batch = order.field(lot), made = order.date(manufactured);
  const priorDate = prior.date(issued, false);
  if (priorDate && made && priorDate > made) issue('previous_cpc.issue_date.out_of_order');
  order.checkStatus(['ACTIVE', 'COMPLETE', 'COMPLETED', 'RELEASED', '已完成']);
  const previousRules = clauses(prior, 'previous_cpc', review);
  const requested = clauses(order, 'order', review, false);
  const product = productChecks(input, made, button);
  const previous = new Set(previousRules.map(normalizeScope));
  const priorGaps = product.checks.filter(key => !previous.has(normalizeScope(key)));
  if (!child) issue('confirm_child_scope');
  if (input.material_change && input.material_change !== 'manufacturer') issue('material_change.conflict');
  const company = (s: string) => s.replace(/[.,]/g, '').replace(/\bLIMITED\b/g, 'LTD');
  if (oldPlant && company(oldPlant) === company(plant)) issue('manufacturer.change_unconfirmed');
  if (made && (made > filing.entry_date || made > today())) issue('order.manufacture_date.future');
  compare('order.model', sku, input.model, prior.field(model));
  compare('order.lot', batch, input.lot_code);
  if (review.issues.size) missing.push('scope_review');

  const beforeReport = review.issues.size;
  const report = review.read('report', files.report, true, rows => reportRows(rows, review));
  report.checkWindow(filing.entry_date);
  report.checkStatus(['ACTIVE', 'FINAL', 'ISSUED', 'VALID', '有效']);
  const reportExpiry = report.date(expiry, false);
  if (reportExpiry && reportExpiry < filing.entry_date) issue('report.expired_at_entry');
  review.bindRevision('product_revision', productRevision, { order, report });
  const reportId = report.field(reportNo), date = report.date(tested);
  const reported = report.date(issued + '|report date', false);
  if (reported && ((date && reported < date) || reported > today() || reported > filing.entry_date)) issue('report.issue_date.out_of_order');
  const branch = report.field(labId), name = report.field(labName, false);
  const country = countryCode(report.field(labCountry, false));
  const labStart = report.date('accreditation valid from|lab valid from|资质生效日期', false);
  const labEnd = report.date('accreditation valid until|accreditation expiry date|accreditation expiration date|lab valid until|资质有效期至', false);
  if (date && ((labStart && labStart > date) || (labEnd && labEnd < date))) issue('report.lab_validity_excludes_test');
  const scopes = clauses(report, 'report', review);
  const sample = report.field('sample|test scope|sample type|sample description|样品');
  const result = report.field(resultKeys);
  compare('report.model', sku, report.field(model));
  compare('report.lot', batch, report.field(lot));
  compare('report.manufacturer', plant, report.field(factory));
  if (sample && !/^(?:FINISHED (?:PRODUCT|GOODS)|END PRODUCT|COMPLETE UNIT|整机|成品)$/.test(sample)) issue('report.finished_product_required');
  if (result && !passed.test(result)) issue('report.no_pass');
  if (date && ((made && date < made) || date > filing.entry_date || date > today())) issue('report.test_date.outside_lot_window');
  const expected = [...previousRules, ...requested];
  const covered = new Set(scopes.map(normalizeScope));
  for (const key of product.checks) {
    if (!covered.has(normalizeScope(key))) issue('report.check_' + key.replaceAll(' ', '_'));
  }
  if (product.modern && [...covered].some(c => /^F963-(?:16|17)/.test(c))) issue('report.check_F963-23_edition');
  expected.forEach((rule, i) => {
    const key = normalizeScope(rule);
    // Only replace a prior-edition prompt when this product independently
    // triggers the exact newer clause and the new report actually tests it.
    // An order explicitly requesting the older edition still needs review.
    const updated = key.replace(/^F963-(?:16\/F963-17|16|17)(?= 4\.)/, 'F963-23');
    if (i < previousRules.length && product.modern && updated !== key && covered.has(updated) &&
        product.checks.some(clause => normalizeScope(clause) === updated)) {
      if (!product.review.includes('PRIOR_EDITION_CHANGED')) product.review.push('PRIOR_EDITION_CHANGED');
      return;
    }
    if (!covered.has(key)) issue('report.omits_' +
      (i < previousRules.length ? 'prior_' + i : 'order_' + (i - previousRules.length)));
  });
  let lab: CpscResult | undefined;
  let basis: ChangeDocumentCheck['test_date_basis'];
  if (!labs || labs.source !== 'https://www.cpsc.gov/cgi-bin/labsearch/' || !current(labs.as_of, 30)) {
    issue('refresh_cpsc_lab_directory');
  } else if (branch && scopes.length) {
    if (date) basis = date === labs.as_of ? 'SNAPSHOT_DAY' : date < labs.as_of ? 'HISTORICAL_UNCONFIRMED' : 'DIRECTORY_PREDATES_TEST';
    if (date && date > labs.as_of) issue('report.lab_directory_predates_test');
    if (!/^\d{4,5}$/.test(branch)) issue('report.lab_id.invalid');
    else {
      lab = checkCpscLab({
        cpsc_lab_id: branch, cpsc_scopes: scopes, lab_name: name, lab_country: country,
      }, labs);
      if (lab.status !== 'SCOPES_LISTED') issue('report.lab.' + lab.status);
      for (const i of lab.missing_indices ?? []) issue('report.clause_gap_' + i);
      for (const i of lab.unknown_indices ?? []) issue('report.unknown_clause_' + i);
    }
  }
  const schedule = labSchedule(files.lab_accreditation, report, branch, date, scopes, review, labs, lab,
    review.issues.size === beforeReport);
  const testGap = review.issues.size !== beforeReport || missing.length > 0;
  if (testGap) missing.push('accepted_lab_retest');

  const beforeCpc = review.issues.size;
  const cpc = review.read('cpc', files.cpc);
  cpc.checkWindow(filing.entry_date);
  cpc.checkStatus(['ACTIVE', 'CURRENT', 'ISSUED', 'VALID', '有效']);
  review.bindRevision('product_revision', productRevision, { order, report, cpc });
  review.bindRevision('report_revision', reportRevision, { report, cpc });
  const id = cpc.field(certNo), signed = cpc.date(issued);
  const expires = cpc.date(expiry, false);
  const type = cpc.field('type|certificate type', false);
  if (type && !/^(?:CPC|CHILDREN['’]?S PRODUCT CERTIFICATE)$/.test(type)) issue('cpc.wrong_type');
  if (oldNo && id === oldNo) issue('cpc.prior_number');
  compare('cpc.model', sku, cpc.field(model));
  compare('cpc.lot', batch, cpc.field(lot));
  compare('cpc.manufacturer', plant, cpc.field(factory));
  compare('cpc.report', reportId, cpc.field(reportNo));
  const cpcBranch = cpc.field(labId, false);
  const cpcName = cpc.field(labName, false), cpcCountry = countryCode(cpc.field(labCountry, false));
  compare('cpc.lab_id', branch, cpcBranch);
  if (!cpcBranch && files.cpc && (!cpcName || !cpcCountry || !lab || !labs ||
      uniqueCpscName(labs, cpcName, cpcCountry) !== branch)) issue('cpc.lab_id.missing');
  if (lab && labs && (cpcName || cpcCountry) && checkCpscLab({
    cpsc_lab_id: branch, lab_name: cpcName, lab_country: cpcCountry,
  }, labs).status === 'IDENTITY_CONFLICT') issue('cpc.lab.IDENTITY_CONFLICT');
  compare('cpc.manufacture_date', made, cpc.date(manufactured));
  compare('cpc.test_date', date, cpc.date(tested));
  if (signed && ((date && signed < date) || (reported && signed < reported) || signed > filing.entry_date || signed > today())) issue('cpc.issue_date.out_of_order');
  if (expires && expires < filing.entry_date) issue('cpc.expired_at_entry');
  const cited = new Set(clauses(cpc, 'cpc', review).map(normalizeScope));
  if (covered.size !== cited.size || [...covered].some(c => !cited.has(c))) issue('cpc.citations.conflict');
  const cpcGap = testGap || review.issues.size !== beforeCpc;
  if (cpcGap) missing.push('replacement_cpc');

  // Count field presence only after a complete lot/report/CPC join. A test
  // clause list is not a set of PGA codes. Contact data stays with the broker.
  if (filing.filing_method === 'full' || filing.filing_method === 'registry') {
    const evidenced = new Set(['manufacture_date', 'test_date', 'testing_lab']);
    if (cpc.field('product id', false)) evidenced.add('product_id');
    if (cpc.field('citation codes|pga citation codes', false)) evidenced.add('citation_codes');
    if (cpc.field('place of manufacture|manufacture place', false)) evidenced.add('manufacture_place');
    if (!review.issues.size) filing.missing_fields = filing.missing_fields.filter(k => !evidenced.has(k));
    else if (!cpcGap) missing.push('replacement_cpc');
  }

  if (reference || files.registry) {
    const beforeRegistry = review.issues.size;
    const reg = review.read('registry', files.registry);
    reg.checkWindow(filing.entry_date);
    review.bindRevision('certificate_revision', certificateRevision, { cpc, registry: reg });
    if (reg.values(reportRevision).length) review.bindRevision('report_revision', reportRevision, { report, cpc, registry: reg });
    const oldVersion = prior.field(version, reference);
    const newVersion = reg.field(version);
    const asOf = reg.date('as of|retrieved|retrieved on|export date|checked on');
    const status = reg.field('status|certificate status|version status');
    const certifier = reg.field('certifier id'), product = reg.field('product id');
    const until = reg.date(expiry, false);
    if (until && until < filing.entry_date) issue('registry.expired_at_entry');
    compare('registry.certifier_id', certifier, cpc.field('certifier id'));
    compare('registry.product_id', product, cpc.field('product id'));
    compare('registry.certificate', id, reg.field(certNo));
    compare('registry.lot', batch, reg.field(lot, false));
    compare('registry.model', sku, reg.field(model, false));
    compare('registry.manufacturer', plant, reg.field(factory, false));
    compare('registry.report', reportId, reg.field(reportNo, false));
    compare('registry.lab_id', branch, reg.field(labId, false));
    compare('registry.issue_date', signed, reg.date(issued, false));
    compare('registry.manufacture_date', made, reg.date(manufactured, false));
    compare('registry.test_date', date, reg.date(tested, false));
    if (reg.values(productRevision).length) review.bindRevision('product_revision', productRevision, { cpc, registry: reg });
    const registered = clauses(reg, 'registry', review, false).map(normalizeScope);
    if (registered.length && (registered.length !== cited.size || registered.some(rule => !cited.has(rule)))) issue('registry.citations.conflict');
    compare('registry.version_id', newVersion, cpc.field(version, false));
    if (newVersion && newVersion === oldVersion) issue('registry.prior_version');
    if (status && !['ACTIVE', 'CURRENT', 'PUBLISHED'].includes(status)) issue('registry.not_current');
    if (asOf && (!current(asOf, 7) || (signed && asOf < signed) || asOf > filing.entry_date)) issue('registry.refresh_after_issue');
    if (reference) {
      filing.missing_fields = [];
      if (!certifier || review.issues.has('registry.certifier_id.conflict')) filing.missing_fields.push('certifier_id');
      if (!product || review.issues.has('registry.product_id.conflict')) filing.missing_fields.push('product_id');
      if (cpcGap || review.issues.size !== beforeRegistry) {
        missing.push('current_registry_version');
        filing.missing_fields.push('version_id');
      }
    }
  }
  const hold = !!review.issues.size;
  return {
    status: hold ? 'RETEST_OR_RECERTIFY' : 'EVIDENCE_DECLARED',
    test_scope: child ? 'FINISHED_PRODUCT' : 'CONFIRM_CERTIFICATE_TYPE',
    missing, reference: '16 CFR 1107.23',
    documents: {
      status: hold ? 'HOLD' : 'ALIGNED_FOR_REVIEW', ...review.summary(), ...schedule,
      scope_review: product.review, ...(priorGaps.length && { prior_scope_gaps: priorGaps }),
      ...(lab && { lab: lab.status, lab_id: branch, as_of: lab.as_of, listed_indices: lab.listed_indices, test_date_basis: basis }),
    },
  };
}
