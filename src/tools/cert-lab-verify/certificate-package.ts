import { cpscEvidence as c } from '../us-compliance-guard/change-documents.js';
import { affirmative } from '../us-compliance-guard/listing-linter.js';
import { canonical, current, DocumentReview, expiry, hasRestrictions, productRevision, reportRevision, today } from './certificate-excerpts.js';
import { checkCpscLab, normalizeScope, uniqueCpscName, type CpscLabSnapshot } from './cpsc-labs.js';
import type { CertLabVerifyInput } from './schema.js';

type Documents = NonNullable<CertLabVerifyInput['mark_documents']>;
type Pages = Documents & { cpc?: string; report?: string; lab_accreditation?: string; ul_report?: string };
type Doc = ReturnType<DocumentReview['read']>;

// Plain copy from one supplier packet. A single ordinary certificate keeps
// the original interpretation. Do not guess document boundaries from IDs.
export function pageHeading(line: string): keyof Pages | undefined {
  const title = canonical(line).replace(/^#{1,4} /, '').replace(/:$/, '');
  if (/^(?:PRODUCT LABEL|PRODUCT NAMEPLATE|NAMEPLATE|RATING LABEL|产品铭牌|产品标签)$/.test(title)) return 'label';
  if (/^(?:CHILDREN['’]?S PRODUCT CERTIFICATE(?: \(CPC\))?|CPC|儿童产品证书)$/.test(title)) return 'cpc';
  if (/^(?:UL )?CERTIFICATE OF COMPLIANCE$/.test(title)) return 'certificate';
  if (/^UL (?:SAFETY )?TEST REPORT$/.test(title)) return 'ul_report';
  if (/^(?:UL )?PRODUCT IQ(?: RECORD)?$/.test(title)) return 'product_iq';
  if (/^(?:FCC )?(?:GRANT OF EQUIPMENT AUTHORIZATION|EQUIPMENT AUTHORIZATION|EAS GRANT)$/.test(title)) return 'fcc_grant';
  if (/^(?:FCC|RF|FCC RF) TEST REPORT$/.test(title)) return 'fcc_report';
  if (/^(?:UL MARK AUTHORIZATION|PRIVATE LABEL AUTHORIZATION|LETTER OF AUTHORIZATION)$/.test(title)) return 'authorization';
  if (/^(?:(?:CPSC|CPSIA|TOY SAFETY) )?TEST REPORT$/.test(title)) return 'report';
  if (/^(?:SCOPE OF ACCREDITATION|ACCREDITATION SCHEDULE|认可范围)$/.test(title)) return 'lab_accreditation';
  return;
}

export function readMarkPackage(provided: Documents, review: DocumentReview) {
  const lines = provided.certificate?.split(/\r\n?|\n/) ?? [];
  const pages = lines.flatMap((line, i) => {
    const name = pageHeading(line);
    return name ? [{ name, index: i }] : [];
  });
  const files: Pages = { ...provided };
  if (!pages.length || (pages.length === 1 && pages[0]!.name !== 'cpc')) return { files };
  const hasCpc = pages.some(p => p.name === 'cpc' || p.name === 'lab_accreditation');
  if (pages.length > 10) review.add('package.too_many_sections');
  if (lines.slice(0, pages[0]!.index).some(line => line.trim())) review.add('package.unassigned_content');
  delete files.certificate;
  for (const [i, page] of pages.entries()) {
    const body = lines.slice(page.index + 1, pages[i + 1]?.index).join('\n').trim();
    const key = page.name === 'report' && !hasCpc && /\bFCC (?:ID|IDENTIFIER)\b/i.test(body) ? 'fcc_report'
      : page.name === 'report' && !hasCpc && /\bUL\s*\d{2,5}\b/i.test(body) ? 'ul_report' : page.name;
    page.name = key;
    if (files[key] !== undefined) review.add('package.duplicate_' + key);
    else if (!body) review.add('package.empty_' + key);
    else files[key] = body;
  }
  return { files, sections: pages.length, pages };
}

export interface FinishedCpscCheck {
  status: 'HOLD' | 'MATCHED_RECORDS';
  lab_id?: string;
  test_date_basis?: 'SNAPSHOT_DAY' | 'HISTORICAL_UNCONFIRMED' | 'DIRECTORY_PREDATES_TEST';
  lab_evidence?: ReturnType<typeof c.labSchedule>['lab_evidence'];
  clauses?: string[];
  test_date?: string;
}

export function checkFinishedCpsc(
  input: CertLabVerifyInput, files: Pages, review: DocumentReview, label: Doc, model: string, plant: string,
  labs: CpscLabSnapshot | undefined, parties: Set<string>,
) {
  if (!files.cpc && !files.report && !files.lab_accreditation) return;
  if (!labs) throw new Error('CPSC lab snapshot unavailable.');
  const compare = (key: string, ...values: (string | undefined)[]) => {
    if (new Set(values.filter(Boolean)).size > 1) review.add(key + '.conflict');
  };
  const certificate = review.read('cpc', files.cpc);
  const report = review.read('report', files.report, true, rows => c.reportRows(rows, review));
  certificate.checkStatus(['ACTIVE', 'CURRENT', 'ISSUED', 'VALID', '有效']);
  report.checkStatus(['ACTIVE', 'FINAL', 'ISSUED', 'VALID', '有效']);
  for (const [name, doc] of Object.entries({ cpc: certificate, report })) {
    doc.checkWindow();
    const end = doc.date(expiry, false);
    if (end && end < today()) review.add(name + '.expired');
    if (hasRestrictions(doc)) review.add(name + '.verify_limitations');
    for (const entity of doc.values(c.factory + '|' + c.labName)) {
      if (entity.length > 200) review.add(name + '.invalid_company');
      else parties.add(entity);
    }
  }
  const type = certificate.field('certificate type|type', false);
  if (type && !/^(?:CPC|CHILDREN['’]?S PRODUCT CERTIFICATE)$/.test(type)) review.add('cpc.wrong_type');
  compare('cpc.number', certificate.field(c.certNo), label.field(c.certNo, false), report.field(c.certNo, false));
  compare('report.number', certificate.field(c.reportNo), report.field(c.reportNo));
  compare('report.model', model, certificate.field(c.model), report.field(c.model));
  compare('report.manufacturer', plant, certificate.field(c.factory), report.field(c.factory));
  compare('report.lot', label.field(c.lot, false), certificate.field(c.lot), report.field(c.lot));
  review.bindRevision('report_revision', reportRevision, { cpc: certificate, report });
  review.bindRevision('product_revision', productRevision, { label, cpc: certificate, report });
  const made = certificate.date(c.manufactured);
  const tested = report.date(c.tested);
  const issued = certificate.date(c.issued), reportIssued = report.date(c.issued + '|report date', false);
  compare('report.manufacture_date', made, report.date(c.manufactured, false), label.date(c.manufactured, false));
  compare('report.test_date', tested, certificate.date(c.tested));
  if (tested < made || issued < tested || issued > today() ||
      (reportIssued && (reportIssued < tested || reportIssued > issued))) review.add('cpc.date_out_of_order');
  const sample = report.field('sample|sample type|sample description|test scope|样品');
  if (!/^(?:FINISHED (?:PRODUCT|GOODS)|END PRODUCT|COMPLETE UNIT|整机|成品)$/.test(sample)) review.add('report.finished_product_required');
  if (!c.passed.test(report.field(c.resultKeys))) review.add('report.no_pass');
  const scopes = c.clauses(report, 'report', review);
  const covered = new Set(scopes.map(normalizeScope));
  const printed = label.field('standard|standards|standard number|标准', false);
  if (printed && !/^UL\s*\d/.test(printed) && !covered.has(normalizeScope(printed))) review.add('label.citations.conflict');
  const sameScopes = (other: string[]) => other.length === covered.size && other.every(s => covered.has(normalizeScope(s)));
  if (!sameScopes(c.clauses(certificate, 'cpc', review))) review.add('cpc.citations.conflict');
  if (input.cpsc_scopes && !sameScopes(input.cpsc_scopes)) review.add('report.declared_clauses.conflict');
  const description = input.product_type;
  const button = !!affirmative(description, /\b(?:button[- ](?:cell|battery)|coin[- ](?:cell|battery)|cr2032|lr44|ag13)\b/gi);
  const prompts = c.productChecks({ product_description: description, material_flags: [] }, made, button);
  for (const rule of prompts.checks) if (!covered.has(normalizeScope(rule))) review.add('report.check_' + rule.replaceAll(' ', '_'));
  if (prompts.modern && [...covered].some(v => /^F963-(16|17)/.test(v))) review.add('report.check_F963-23_edition');
  const site = (name: string, doc: Doc) => {
    const id = doc.field(c.labId, false), firm = doc.field(c.labName, false), country = c.countryCode(doc.field(c.labCountry, false));
    const resolved = id || (firm && country && uniqueCpscName(labs, firm, country));
    if (!resolved || !/^\d{4,5}$/.test(resolved)) {
      review.add(name + '.unresolved_lab');
      return;
    }
    if (checkCpscLab({ cpsc_lab_id: resolved, lab_name: firm, lab_country: country }, labs).status === 'IDENTITY_CONFLICT') {
      review.add(name + '.branch_conflict');
    }
    return resolved;
  };
  const branch = site('report', report), certBranch = site('cpc', certificate);
  compare('report.lab_id', input.cpsc_lab_id, certBranch, branch);
  const lab = branch ? checkCpscLab({
    cpsc_lab_id: branch, lab_name: input.lab_name || report.field(c.labName, false),
    lab_country: input.lab_country || c.countryCode(report.field(c.labCountry, false)), cpsc_scopes: scopes,
  }, labs) : undefined;
  if (labs.source !== 'https://www.cpsc.gov/cgi-bin/labsearch/' || !current(labs.as_of, 30)) review.add('refresh_cpsc_lab_directory');
  if (lab && lab.status !== 'SCOPES_LISTED') review.add('report.lab.' + lab.status);
  for (const idx of lab?.missing_indices ?? []) review.add('report.clause_gap_' + idx);
  for (const idx of lab?.unknown_indices ?? []) review.add('report.unknown_clause_' + idx);
  if (tested > labs.as_of) review.add('report.lab_directory_predates_test');
  const start = report.date('accreditation valid from|lab valid from|资质生效日期', false);
  const end = report.date('accreditation valid until|accreditation expiry date|accreditation expiration date|lab valid until|资质有效期至', false);
  if ((start && start > tested) || (end && end < tested)) review.add('report.lab_validity_excludes_test');
  const schedule = c.labSchedule(files.lab_accreditation, report, branch ?? '', tested, scopes, review, labs, lab, !review.issues.size);
  const detail: FinishedCpscCheck = {
    status: review.issues.size ? 'HOLD' : 'MATCHED_RECORDS', lab_id: branch, lab_evidence: schedule.lab_evidence,
    test_date: tested || undefined, test_date_basis: !tested ? undefined : tested === labs.as_of ? 'SNAPSHOT_DAY'
      : tested < labs.as_of ? 'HISTORICAL_UNCONFIRMED' : 'DIRECTORY_PREDATES_TEST',
    ...(scopes.length && lab && !lab.unknown_indices?.length && lab.name && { clauses: scopes }),
  };
  return { detail, lab };
}
