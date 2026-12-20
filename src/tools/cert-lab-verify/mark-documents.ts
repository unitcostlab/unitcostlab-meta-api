import {
  canonical, certificateRevision, current, DocumentReview, effective, expiry, productRevision, reportRevision,
  hasRestrictions, restrictions, takeValues, today, type DocumentGaps,
} from './certificate-excerpts.js';
import type { CompiledCertLabRules } from './engine.js';
import type { CertLabVerifyInput } from './schema.js';
import { checkFinishedCpsc, readMarkPackage, type FinishedCpscCheck } from './certificate-package.js';
import type { CpscLabSnapshot } from './cpsc-labs.js';

export interface MarkDocumentCheck extends DocumentGaps {
  status: 'HOLD' | 'ALIGNED_FOR_ISSUER_CHECK';
  ul_as_of?: string;
  ul_retrieved_on?: string;
  ul_source_row?: number;
  ul_link_basis?: 'FILE_MODEL_EDITION' | 'REPORT_REFERENCE' | 'CERTIFICATE_NUMBER' | 'CERTIFICATE_REVISION';
  fcc_as_of?: string;
  fcc_retrieved_on?: string;
  fcc_source_row?: number;
  package_sections?: number;
  cpsc_check?: FinishedCpscCheck;
  issuer_lookup?: { model?: string; ul_file?: string; fcc_id?: string };
}

type Document = ReturnType<DocumentReview['read']>;
const models = 'model|model no|models|model number|model numbers|型号|产品型号';
const holder = 'holder|issued to|company|company name|certificate holder|applicant|listee|持证人';
const manufacturer = 'manufacturer|manufactured by|manufacturer name|factory|制造商|生产商';
const file = 'file|file no|file number|ul file|ul file no|ul file number|档案号';
const report = 'report|report no|report number|report reference|test report no|报告编号';
const certificate = 'certificate|certificate no|certificate number|certificate id|证书编号';
const standard = 'standard|standards|standard for safety|standards for safety|standard number|标准';
const asOf = 'as of|source date|data as of|data current as of|资料日期';
const retrieved = 'retrieved|retrieved on|checked|checked on|accessed|export date|captured on|查询日期|导出日期';
const grantRevision = 'grant revision|grant version|authorization revision|grant rev|授权版本';
const ccn = 'ccn|category control number|category code|ul category control number|类别控制号';
const radio = 'fcc id|fcc identifier|fcc identification number';
const grantee = 'grantee|grantee name|name of grantee|applicant|申请人';
const application = 'application id|application number|application no';
const grantDate = 'grant date|date of grant|date of issue|issued';
const modularType = 'modular type|modular approval|module type';
const grantStatus = 'status|grant status';
const org = (value?: string) => value ? canonical(value).replace(/[.,，]/g, '').replace(/\s+/g, ' ').replace(/\bLIMITED\b/g, 'LTD') : '';
const id = (value?: string) => value ? canonical(value).replace(/\s/g, '') : '';
export const markEvidence = {
  models, holder, manufacturer, file, report, certificate, standard, asOf, retrieved, grantRevision, ccn, radio, grantee, id,
  application, grantDate, modularType, grantStatus,
};

function edition(std: string) {
  return std.match(/[:( -]((?:19|20)\d{2})\)?$/)?.[1];
}

// One end product per call. Models are exact tokens, never a substring, a
// wildcard family or the Cartesian product of unrelated directory rows.
export function checkMarkDocuments(
  supplied: CertLabVerifyInput, compiled: CompiledCertLabRules,
  rules: { normalizeStandard: (s: string) => string; validFile: (s: string) => boolean; validFcc: (s: string) => boolean },
  labs?: CpscLabSnapshot,
) {
  if (!supplied.mark_documents) return;
  const review = new DocumentReview();
  const { files, sections } = readMarkPackage(supplied.mark_documents, review);
  const input = { ...supplied };
  const parties = new Set<string>();
  let conflict = false;
  const reject = (key: string) => { review.add(key); conflict = true; };
  const compare = (key: string, ...values: (string | undefined)[]) => {
    if (new Set(values.filter(Boolean)).size > 1) reject(key + '.conflict');
  };
  const company = (doc: Document, keys: string, required = true) => {
    for (const value of doc.values(keys)) {
      if (value.length > 200 || !/\p{L}/u.test(value)) review.add('entity.invalid');
      else parties.add(value);
    }
    return doc.field(keys, required);
  };
  const label = files.cpc && !files.label && supplied.product_model && supplied.listing_manufacturer_name
    ? review.fields('listing', [['Model', supplied.product_model], ['Manufacturer', supplied.listing_manufacturer_name]])
    : review.read('label', files.label);
  const model = label.field(models);
  const plant = company(label, manufacturer);
  compare('label.model', model, canonical(input.product_model ?? ''));
  compare('label.manufacturer', org(plant), org(input.listing_manufacturer_name));
  if (model && (model.length > 80 || !/^[\p{L}\p{N}][\p{L}\p{N}._/+ -]*$/u.test(model))) review.add('label.model.invalid');
  if (plant) input.listing_manufacturer_name ??= plant;
  const checkModels = (source: string, raw: string) => {
    if (!raw) return;
    const list = raw.split(/[,;、]/).map(s => s.trim());
    if (list.length > 40 || list.some(v => !v || v.length > 80 || /[*?~]|\.{2}|\b(?:THROUGH|TO|SERIES)\b/.test(v))) {
      review.add(source + '.explicit_models_required');
    } else if (new Set(list).size !== list.length) review.add(source + '.duplicate_model');
    else if (model && !list.includes(model)) reject(source + '.model_not_listed');
  };
  const directory = (name: 'product_iq' | 'fcc_grant', doc: Document, issued: string, status: string) => {
    doc.checkWindow();
    // Source metadata is untrusted. Its identity and dates can contradict
    // the submitted record, but matching a host can never authenticate it.
    const isUl = name === 'product_iq';
    const source = doc.field('source|来源', false);
    const isLocation = source.includes('://');
    const title = doc.field('source title|directory name|source name', false) || (!isLocation && source);
    const location = doc.field('source url|record url|source link', false) || (isLocation && source);
    if (source && (isLocation ? source !== location : source !== title)) reject(name + '.source_conflict');
    if (title && !(isUl ? /^(?:UL )?PRODUCT IQ(?: RECORD)?$/.test(title)
      : /^(?:FCC (?:EAS|EQUIPMENT AUTHORIZATION)|GRANT OF EQUIPMENT AUTHORIZATION)$/.test(title))) reject(name + '.source_conflict');
    if (location) {
      const url = URL.parse(location);
      if (!url || url.protocol !== 'https:' || url.username || url.password || url.port ||
          (isUl ? url.hostname !== 'productiq.ulprospector.com' :
            url.hostname !== 'apps.fcc.gov' || !/^\/oetcf\/eas\//i.test(url.pathname))) reject(name + '.source_conflict');
    }
    const captured = doc.date(retrieved, false);
    const date = doc.date(asOf, !captured) || captured;
    if (captured && (!current(captured, 7) || captured < date)) review.add(name + '.capture_out_of_order');
    const end = doc.date(expiry, false);
    if (status && !['ACTIVE', 'CURRENT', 'GRANTED', 'VALID', '有效'].includes(status)) reject(name + '.not_active');
    if (date && (!current(date, 7) || (issued && date < issued))) review.add(name + '.refresh_after_issue');
    if (end && end < today()) reject(name + '.expired');
    return { date, captured };
  };
  const printed = label.field(file, false);
  const printedStandard = label.field(standard, false);
  const fccId = label.field(radio, false);
  const moduleId = label.field('contains fcc id|contains transmitter module fcc id', false);
  const ul = !!(files.certificate || files.ul_report || files.product_iq || files.authorization || printed ||
    (printedStandard && (!files.cpc || /\bUL\s*\d/.test(printedStandard))) || input.ul_standard ||
    input.ul_file_number || input.claim_type === 'certification_mark_listing');
  const fcc = !!(files.fcc_grant || files.fcc_report || fccId || moduleId || input.fcc_id || input.has_wireless_rf ||
    input.fcc_authorization_type === 'fcc_id' || compiled.wirelessRfRegex.test(input.product_type));
  const labelGap = review.issues.size > 0;
  let ulDate = '', fccDate = '', ulCapture = '', fccCapture = '';
  let sourceRow: number | undefined, grantRow: number | undefined;
  let link: MarkDocumentCheck['ul_link_basis'];
  if (!ul && !fcc && !files.cpc && !files.report) review.add('supply_ul_or_fcc_record');
  if (input.product_scope !== 'end_product') reject('label.end_product_required');
  const finished = checkFinishedCpsc(supplied, files, review, label, model, plant, labs, parties);
  if (finished?.detail.lab_id) input.cpsc_lab_id ??= finished.detail.lab_id;
  if (finished && [...review.issues].some(s => s.endsWith('.conflict') || s.endsWith('.branch_conflict') ||
      s === 'report.no_pass' || s === 'report.finished_product_required')) conflict = true;

  if (ul) {
    const cert = review.read('certificate', files.certificate);
    cert.checkWindow();
    cert.checkStatus(['ACTIVE', 'CURRENT', 'VALID', 'ISSUED', '有效']);
    const certId = cert.field(certificate), ref = cert.field(report, false);
    const fromReport = ref.match(/^((?:[A-Z]{1,2})\d{4,6})(?:[- /.]|$)/)?.[1];
    const certFile = cert.field(file, !fromReport) || fromReport;
    const iq = review.read('product_iq', files.product_iq, true, records => {
      // A shared category, standard or report reference cannot distinguish
      // two different models. Never select by good status or newest revision.
      const candidates = records.filter(row => model && certFile &&
        takeValues(row, file).some(value => id(value) === id(certFile)) &&
        takeValues(row, models).some(value => value.split(/[,;、]/).some(s => s.trim() === model)));
      if (candidates.length !== 1) {
        review.add(candidates.length ? 'product_iq.ambiguous_rows' : 'product_iq.no_matching_row');
        return candidates.flat();
      }
      sourceRow = candidates[0]!.sourceRow;
      return candidates[0];
    });
    const pair = { certificate: cert, product_iq: iq };
    review.bindRevision('product_revision', productRevision, { label, ...pair });
    review.bindRevision('standard_edition', 'edition|standard edition|edition number|标准版本', pair);
    const withLabel = (aliases: string) => label.values(aliases).length ? { ...pair, label } : pair;
    review.bindRevision('certificate_revision', certificateRevision, withLabel(certificateRevision));
    review.bindRevision('report_revision', reportRevision, withLabel(reportRevision));
    review.bindRevision('ccn', ccn, withLabel(ccn));
    const iqRef = iq.field(report, false), iqCert = iq.field(certificate, false);
    const revision = cert.field(certificateRevision, false);
    if (revision && !iqCert) review.add('product_iq.certificate.missing');
    if (cert.field(reportRevision, false) && (!ref || !iqRef)) review.add('ul.link_report_revision');
    link = revision && iqCert ? 'CERTIFICATE_REVISION' : iqCert ? 'CERTIFICATE_NUMBER'
      : ref && iqRef ? 'REPORT_REFERENCE' : 'FILE_MODEL_EDITION';
    const categoryCode = cert.field(ccn, false);
    if (categoryCode && !/^[A-Z]{4}$/.test(categoryCode)) review.add('ul.confirm_ccn_scope');
    compare('ul.report', ref, iqRef, label.field(report, false));
    const iqFile = iq.field(file);
    compare('ul.file', ...[input.ul_file_number, printed, certFile, iqFile, fromReport].map(id));
    if (certFile && !rules.validFile(certFile)) reject('certificate.invalid_ul_file');
    compare('ul.certificate', certId, iqCert, label.field(certificate, false));
    const signed = cert.date('issue date|date of issue|issued|issued on|签发日期');
    compare('ul.issue_date', signed, iq.date('certificate issue date|issue date|date of issue|签发日期', false));
    const end = cert.date(expiry, false);
    if (signed && signed > today()) reject('certificate.future_issue');
    if (end && end < today()) reject('certificate.expired');
    const type = cert.field('document type|type|证书类型', false);
    if (input.claim_type === 'test_report_only' || /^\s*(?:TEST REPORT|检测报告)\s*$/im.test(files.certificate ?? '') ||
        (type && !/^(?:CERTIFICATE(?: OF COMPLIANCE)?|CERTIFICATION|UL LISTED)$/.test(type))) {
      reject('certificate.mark_authority_required');
    }
    ({ date: ulDate, captured: ulCapture } = directory('product_iq', iq, signed, iq.field('status|certification status|状态')));
    const mark = iq.field('mark|certification type|mark type|标志');
    if (mark && !/^(?:UL )?(?:LISTED|LISTING|CERTIFIED|LISTED US|LISTED C-US|LISTED CULUS)$/.test(mark)) {
      reject('product_iq.finished_mark_required');
    }
    const market = iq.field('market|markets|country of certification|certification market|市场');
    if (market && !market.split(/[,;/]/).some(v => /^(?:US|USA|UNITED STATES(?: OF AMERICA)?|美国)$/.test(v.trim()))) {
      reject('product_iq.us_scope_missing');
    }
    if (input.target_marketplace === 'amazon_uk') review.add('check_uk_scope_separately');
    checkModels('certificate', cert.field(models));
    checkModels('product_iq', iq.field(models));
    const recipient = company(cert, holder);
    const listed = company(iq, holder);
    const printedHolder = company(label, holder, false);
    compare('ul.holder', org(recipient), org(listed), org(printedHolder), org(input.certificate_holder_name));
    compare('ul.manufacturer', org(plant), org(company(cert, manufacturer, false)), org(company(iq, manufacturer, false)));
    const authNeeded = !!(recipient && plant && org(recipient) !== org(plant));
    if (files.authorization || authNeeded) {
      const auth = review.read('authorization', files.authorization);
      auth.checkWindow();
      auth.checkStatus(['ACTIVE', 'VALID', 'IN FORCE', '有效']);
      compare('authorization.holder', org(company(auth, holder)), org(recipient));
      compare('authorization.manufacturer', org(company(auth, manufacturer)), org(plant));
      compare('authorization.file', id(auth.field(file)), id(iqFile));
      compare('authorization.certificate', certId, auth.field(certificate, !!revision));
      if (revision || auth.values(certificateRevision).length) {
        review.bindRevision('certificate_revision', certificateRevision, { ...pair, authorization: auth });
      }
      review.bindRevision('product_revision', productRevision, { label, authorization: auth });
      compare('authorization.ccn', categoryCode, auth.field(ccn, false));
      if (hasRestrictions(auth)) review.add('authorization.verify_limitations');
      checkModels('authorization', auth.field(models));
      const scope = auth.field('scope|permission|authority|授权范围');
      if (scope && !/^(?:PRIVATE LABEL|UL MARK|UL MARK USE|MULTIPLE LISTING)$/.test(scope)) reject('authorization.mark_scope');
      const start = auth.date(effective), until = auth.date(expiry);
      if ((start && start > today()) || (until && until < today())) reject('authorization.outside_validity');
    }
    const certStd = cert.field(standard), iqStd = iq.field(standard);
    let reportStd = '';
    if (files.ul_report) {
      const test = review.read('ul_report', files.ul_report);
      test.checkWindow();
      test.checkStatus(['ACTIVE', 'VALID', 'FINAL', 'ISSUED', '有效']);
      const testDay = test.date('test date|date of testing|tested|检测日期');
      const end = test.date(expiry, false);
      if (testDay && (testDay > today() || (signed && testDay > signed))) reject('ul_report.test_after_issue');
      if (end && end < today()) reject('ul_report.expired');
      checkModels('ul_report', test.field(models));
      compare('ul_report.reference', cert.field(report), test.field(report));
      compare('ul_report.file', id(certFile), id(test.field(file, false)));
      compare('ul_report.manufacturer', org(plant), org(company(test, manufacturer)));
      compare('ul_report.applicant', org(recipient), org(company(test, holder, false)));
      review.bindRevision('report_revision', reportRevision, { certificate: cert, ul_report: test });
      review.bindRevision('product_revision', productRevision, { label, certificate: cert, ul_report: test });
      const result = test.field('result|test result|conclusion|结论');
      if (!/^(?:PASS(?:ED)?|COMPLIES|合格|通过)$/.test(result)) reject('ul_report.no_pass');
      const scope = test.field('sample|sample type|sample description|test scope|scope|样品');
      if (!/^(?:FINISHED PRODUCT|END PRODUCT|COMPLETE UNIT|成品|整机)$/.test(scope)) reject('ul_report.finished_product_required');
      if (hasRestrictions(test)) reject('ul_report.verify_limitations');
      reportStd = test.field(standard);
    }
    const standards = [certStd, iqStd, reportStd, printedStandard, input.ul_standard ?? ''].filter(Boolean);
    compare('ul.standard', ...standards.map(rules.normalizeStandard));
    compare('ul.edition', ...standards.map(s => edition(canonical(s))));
    if (standards.some(s => !/^(?:ANSI\s*\/\s*(?:CAN\s*\/\s*)?)?UL\s*\d{2,5}[A-Z]?(?:-\d{1,2})?(?:\s*[:( -](?:19|20)\d{2}\)?)?$/i.test(s))) {
      review.add('ul.single_standard_required');
    }
    // If either standard lacks an edition, require an independent exact report
    // or certificate reference shared by the issuer record and supplied copy.
    if ((!edition(certStd) || !edition(iqStd)) && !cert.field('edition|standard edition|edition number|标准版本', false) && !(ref && ref === iqRef) &&
        !(certId && certId === iq.field(certificate, false))) review.add('ul.link_revision_or_edition');
    const category = compiled.ulMismatchRules.find(r => r.productRegex.test(input.product_type));
    for (const [source, doc] of Object.entries({ label, certificate: cert, product_iq: iq })) {
      const scope = doc.field('scope|certification scope|product scope|认证范围', false);
      const type = doc.field('product type|product category|product name|产品名称', false);
      const stated = compiled.ulMismatchRules.find(r => r.productRegex.test(type));
      if (category && stated && stated.code !== category.code) reject(source + '.product_type.conflict');
      if (/\b(?:COMPONENT|SUBASSEMBLY|CELL ONLY|BATTERY ONLY|ADAPTER ONLY)\b|零部件|仅电芯/.test(scope + ' ' + type)) {
        reject(source + '.not_finished_product');
      } else if (scope && !/^(?:FINISHED PRODUCT|END PRODUCT|COMPLETE UNIT|成品|整机)$/.test(scope) &&
          !category?.productRegex.test(scope)) review.add(source + '.confirm_scope');
      if (hasRestrictions(doc)) review.add(source + '.verify_limitations');
    }
    if (!category || /\b(?:replacement|spare|standalone)\b.{0,30}\bbatter(?:y|ies)\b|\bbattery(?: pack)? for\b|替换电池|备用电池/i.test(input.product_type)) {
      review.add('ul.confirm_product_scope');
    } else if (certStd && !category.required_end_product_standards.some(v =>
      rules.normalizeStandard(v) === rules.normalizeStandard(certStd))) reject('certificate.finished_standard_required');
    if (certFile) input.ul_file_number ??= certFile;
    if (certStd) input.ul_standard ??= certStd;
    if (recipient) input.certificate_holder_name ??= recipient;
  }

  const beforeFcc = review.issues.size;
  if (fcc) {
    const grant = review.read('fcc_grant', files.fcc_grant, true, records => {
      const target = id(fccId || input.fcc_id);
      const candidates = records.filter(row => target && takeValues(row, radio).some(v => id(v) === target));
      if (candidates.length !== 1) {
        review.add(candidates.length ? 'fcc_grant.ambiguous_rows' : 'fcc_grant.no_matching_row');
        return candidates.flat();
      }
      grantRow = candidates[0]!.sourceRow;
      return candidates[0];
    });
    if (moduleId) review.add('fcc_grant.verify_host_integration');
    const grantId = grant.field(radio);
    const issued = grant.date(grantDate);
    const applicant = company(grant, grantee);
    const modular = grant.field(modularType);
    compare('fcc_grant.application_id', grant.field(application, !!label.values(application).length), label.field(application, false));
    const purpose = grant.field('application purpose|purpose of application|application type', false);
    if (purpose && !['ORIGINAL EQUIPMENT', 'ORIGINAL EQUIPMENT AUTHORIZATION', 'ORIGINAL GRANT'].includes(purpose)) {
      review.add('fcc_grant.review_change_history');
    }
    const revision = grant.field(grantRevision, !!label.values(grantRevision).length);
    compare('fcc_grant.revision', revision, label.field(grantRevision, false));
    if (hasRestrictions(grant, restrictions + '|grant conditions|grant notes|grant comments|conditions of grant|equipment authorization conditions')) {
      review.add('fcc_grant.verify_limitations');
    }
    if (!fccId) review.add('label.fcc_id.missing');
    if (grantId && !rules.validFcc(grantId)) reject('fcc_grant.invalid_id');
    compare('fcc.id', ...[fccId, input.fcc_id, grantId].map(id));
    compare('fcc.grantee', org(plant), org(applicant));
    if (issued && issued > today()) reject('fcc_grant.future_issue');
    if (modular && !/^(?:DOES NOT APPLY|NOT MODULAR|NON[- ]MODULAR|END PRODUCT|NO)$/.test(modular)) {
      review.add('fcc_grant.verify_host_integration');
    }
    if (input.fcc_authorization_type === 'fcc_sdoc') review.add('fcc_grant.separate_sdoc_scope');
    ({ date: fccDate, captured: fccCapture } = directory('fcc_grant', grant, issued, grant.field(grantStatus)));
    const listedModels = grant.field(models, false);
    checkModels('fcc_grant', listedModels);
    if (listedModels) review.bindRevision('product_revision', productRevision, { label, fcc_grant: grant });
    if (files.fcc_report || !listedModels) {
      const test = review.read('fcc_report', files.fcc_report);
      test.checkWindow();
      if (test.values(application).length) compare('fcc_report.application_id', test.field(application), grant.field(application));
      review.bindRevision('product_revision', productRevision, { label, fcc_report: test });
      review.bindRevision('report_revision', reportRevision, { fcc_grant: grant, fcc_report: test });
      if (grant.values('equipment class').length || test.values('equipment class').length) {
        review.bindRevision('equipment_class', 'equipment class', { fcc_grant: grant, fcc_report: test });
      }
      compare('fcc_grant.issue_date', issued, test.date('date of grant|grant date', false));
      if (revision || test.values(grantRevision).length) {
        review.bindRevision('grant_revision', grantRevision, { fcc_grant: grant, fcc_report: test });
      }
      if (hasRestrictions(test)) review.add('fcc_report.verify_limitations');
      const until = test.date(expiry, false);
      if (until && until < today()) reject('fcc_report.expired');
      test.checkStatus(['ACTIVE', 'VALID', 'FINAL', 'ISSUED', '有效']);
      const testDate = test.date('test date|date of testing|tested');
      if (testDate && (testDate > today() || (issued && testDate > issued))) reject('fcc_report.test_after_grant');
      compare('fcc_report.id', id(test.field(radio)), id(grantId));
      compare('fcc_report.applicant', org(company(test, grantee)), org(applicant));
      compare('fcc_report.report', test.field(report), grant.field(report, !listedModels));
      const lab = company(test, 'lab|laboratory|test firm|lab name');
      compare('fcc_report.lab', org(input.lab_name), org(lab));
      checkModels('fcc_report', test.field(models));
      const result = test.field('result|conclusion|test result');
      if (result && !/^(?:PASS(?:ED)?|COMPLIES)$/.test(result)) reject('fcc_report.no_pass');
      if (lab) input.lab_name ??= lab;
    }
    if (grantId || fccId) input.fcc_id ??= grantId || fccId;
  }
  const ulKey = !files.product_iq && input.ul_file_number && rules.validFile(input.ul_file_number) && id(input.ul_file_number);
  const fccKey = !files.fcc_grant && input.fcc_id && rules.validFcc(input.fcc_id) && id(input.fcc_id);
  const result: MarkDocumentCheck = {
    status: review.issues.size ? 'HOLD' : 'ALIGNED_FOR_ISSUER_CHECK', ...review.summary(),
    ...(sections && { package_sections: sections }),
    ...(finished && { cpsc_check: finished.detail }),
    ...(sections && (ulKey || fccKey) && !conflict && !labelGap && { issuer_lookup: {
      ...(model && { model }), ...(ulKey && { ul_file: ulKey }), ...(fccKey && { fcc_id: fccKey }),
    } }),
    ...(link && !beforeFcc && { ul_link_basis: link }),
    ...(ulDate && { ul_as_of: ulDate }), ...(sourceRow && { ul_source_row: sourceRow }), ...(fccDate && { fcc_as_of: fccDate }),
    ...(ulCapture && { ul_retrieved_on: ulCapture }), ...(fccCapture && { fcc_retrieved_on: fccCapture }),
    ...(grantRow && { fcc_source_row: grantRow }),
  };
  return {
    input, result, parties: [...parties], conflict, ul, fcc, cpsc: finished?.lab,
    ulHold: beforeFcc > 0, fccHold: labelGap || review.issues.size > beforeFcc || supplied.product_scope !== 'end_product',
  };
}
