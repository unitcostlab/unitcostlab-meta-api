// Local, read-only client. Not imported by the HTTP service. A case is an
// ordinary request with a long export in place of a documented string field,
// or { "file": "sibling.csv" }. Only the reduced request goes to stdout.
// node --import tsx src/tools/cert-lab-verify/prepare-document-packet.ts case.json
// Or pass one supplier folder with the original named sections, no index.
// Optional --fcc-archive /path/to/index.csv reads one matching saved grant.
import { constants } from 'node:fs';
import { lstat, open, opendir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { UsComplianceGuardInputSchema } from '../us-compliance-guard/schema.js';
import { ChinaSupplierAuditInputSchema } from '../china-supplier-audit/schema.js';
import { paymentEvidence as p } from '../china-supplier-audit/payment-documents.js';
import { cpscEvidence as c } from '../us-compliance-guard/change-documents.js';
import { CertLabVerifyInputSchema } from './schema.js';
import {
  canonical, certificateRevision, DocumentReview, effective, expiry, productRevision, reportRevision, restrictions,
} from './certificate-excerpts.js';
import { delimitedRow, excerptTable, fieldKey, type RecordPairs } from './certificate-tables.js';
import { pageHeading, readMarkPackage } from './certificate-package.js';
import { markEvidence as m } from './mark-documents.js';
import { archivedGrant, archiveLink, folderGrant, grantPairs } from './fcc-archive.js';
import { normalizedName as branchKey } from './cpsc-labs.js';

const schemas = {
  change_documents: UsComplianceGuardInputSchema,
  payment_documents: ChinaSupplierAuditInputSchema,
  mark_documents: CertLabVerifyInputSchema,
};
type Group = keyof typeof schemas;
type Body = Record<string, unknown>;
type Strings = Record<string, string | undefined>;
const fileLimit = 512 * 1024, caseLimit = 1024 * 1024;
const privateColumns = new Set([
  'email', 'email address', 'contact', 'contact name', 'contact person', 'phone', 'phone number', 'telephone',
  'mobile', 'fax', 'address', 'mailing address', 'street address', 'contact address', '联系人', '电话', '联系电话',
  '手机', '手机号码', '邮箱', '电子邮箱', '地址', '联系人姓名', 'password', 'api key', 'token',
].map(fieldKey));
const accountColumns = new Set([
  'iban', 'account', 'account no', 'account number', 'bank account', 'bank account number', 'beneficiary account',
  'beneficiary account number', 'beneficiary account no', 'bank account no', 'a/c', 'a/c no', 'payee account',
  '银行账号', '账户号码', '收款账号', '账号', '收款人账号', '银行账户', '收款账户', '收款方账号',
].map(fieldKey));

function stop(reason: string): never { throw new Error('prepare_documents.' + reason); }

function object(value: unknown): value is Body {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function requestGroup(body: Body) {
  const keys = (Object.keys(schemas) as Group[]).filter(key => Object.hasOwn(body, key));
  const group = keys[0];
  if (!group || keys.length !== 1 || !object(body[group])) stop('one_document_group_required');
  return { group, docs: body[group] };
}

function getString(value: unknown) {
  return typeof value === 'string' ? canonical(value) : '';
}

// Extra spelling variants can make a discarded row a possible match. They
// never override the server's independent identity or sanctions comparison.
const possibleName = (value: string) => canonical(p.partyName(value).replace(/\bltd\b/g, 'limited').replace(/\bco\b/g, 'company'));

function anchor(...values: (string | undefined)[]) {
  const keys = new Set(values.filter((s): s is string => !!s).map(canonical));
  if (keys.size !== 1) stop('ambiguous_identifier');
  return [...keys][0]!;
}

const { file: fileNumber, models, radio } = m;
const { number: invoiceNumber, ref: reference, uscc: creditCode } = p;
const { reportNo: reportNumber, lot: batch, certNo: certificate, labId: labID } = c;
const dates = [effective, expiry, 'revocation date|revoked on|撤销日期|withdrawal date|withdrawn on|撤回日期',
  'suspension date|suspended on|暂停日期|termination date|terminated on|终止日期|status|状态'];
const directory = [...dates, m.asOf, m.retrieved, m.models, restrictions, productRevision, reportRevision,
  'source|来源|source title|directory name|source name|source url|record url|source link'];
const site = [labID, c.labName, c.labCountry, c.issued, c.citations, restrictions, ...dates];
const scope = ['accreditation no|accreditation number|accreditation id|accreditation certificate no|认可证书编号',
  'scope revision|scope version|accreditation revision|认可范围版本|accreditation body'];
const lot = [...site, c.model, c.factory, c.lot, c.manufactured, c.tested, reportNumber, certificate,
  certificateRevision, reportRevision, productRevision];
const fields = (...aliases: string[]) => new Set(aliases.join('|').split('|').map(fieldKey));
// Unknown columns can contain either confidential data or a negative finding.
// Never send them blindly or silently drop them to meet the body limit.
const columns = new Map([
  ['registry', fields(...lot, c.version, 'as of|retrieved|retrieved on|export date|checked on|certifier id|product id|certificate status|version status')],
  ['report', fields(...lot, ...scope, c.resultKeys, 'sample|test scope|sample type|sample description|样品|report date|accreditation issuer',
    'accreditation valid from|lab valid from|资质生效日期|accreditation valid until|accreditation expiry date|accreditation expiration date|lab valid until|资质有效期至',
    'report status|document status')],
  ['lab_accreditation', fields(...site, ...scope, 'certificate no|certificate number|issuer|issued by|accrediting body|认可机构',
    'as of|retrieved on|export date|查询日期|accreditation status|scope status|accreditation standard|accreditation basis|认可准则')],
  ['bank', fields(...dates, p.holderNames, p.holderCodes, reference, p.bic, p.issued, invoiceNumber, p.revision, 'bank status|document status')],
  ['registration', fields(...dates, p.registeredNames, creditCode, 'registration status|登记状态|经营状态|as of|retrieved on|query date|查询日期|打印日期')],
  ['payables', fields(p.txn, invoiceNumber, p.revision, reference, p.bic, p.day, p.amount, p.beneficiary, creditCode, p.beneficiaryCodes,
    'currency|币种|as of|export date|截止日期|导出日期|status|payment status|状态|付款状态',
    'transaction count|record count|total transactions|交易笔数|总笔数|settled total|total settled|已付合计|已到账合计|pending total|total pending|in transit total|在途合计')],
  ['product_iq', fields(...directory, m.file, m.holder, m.manufacturer, m.report, m.standard, m.certificate, certificateRevision, m.ccn,
    'edition|standard edition|edition number|标准版本|certificate issue date|issue date|date of issue|签发日期|certification status',
    'mark|certification type|mark type|标志|market|markets|country of certification|certification market|市场',
    'scope|certification scope|product scope|认证范围|product type|product category|product name|产品名称')],
  ['fcc_grant', fields(...directory, radio, m.grantee, m.grantRevision, m.report, m.grantDate, m.grantStatus, m.application,
    m.modularType, 'equipment class|application purpose|purpose of application|application type',
    'grant conditions|grant notes|grant comments|conditions of grant|equipment authorization conditions')],
]);
type Row = ReturnType<DocumentReview['fields']>;
type Select = { max: number; matches: (row: Row) => boolean };

// Identity precedes status, date, version and outcome. In particular, never
// discard an old grant, failed clause or in-flight payment on a matching key.
function selector(key: string, body: Body, docs: Strings, review: DocumentReview): Select {
  const read = (name: string) => review.read(name, docs[name], false);
  if (key === 'product_iq' || key === 'fcc_grant') {
    const pack = readMarkPackage({ label: docs.label, certificate: docs.certificate, fcc_report: docs.fcc_report }, review).files;
    const label = review.read('label', pack.label, false);
    if (key === 'fcc_grant') {
      if (pack.fcc_grant) stop('ambiguous_record');
      const report = review.read('fcc_report', pack.fcc_report, false);
      const target = anchor(m.id(label.field(radio, false)), m.id(getString(body.fcc_id)), m.id(report.field(radio, false)));
      return { max: 1, matches: row => m.id(row.field(radio)) === target };
    }
    if (pack.product_iq) stop('ambiguous_record');
    const cert = review.read('certificate', pack.certificate, false);
    const model = anchor(label.field(models, false), getString(body.product_model));
    const fromReport = cert.field('report reference|report number|report no', false).match(/^([A-Z]{1,2}\d{4,6})(?:[- /.]|$)/)?.[1];
    const file = anchor(m.id(label.field(fileNumber, false)), m.id(cert.field(fileNumber, false)), m.id(getString(body.ul_file_number)), fromReport);
    return { max: 1, matches: row => {
      const id = m.id(row.field(fileNumber));
      const names = row.field(models).split(/[,;、]/).map(v => v.trim());
      if (id === file && names.some(v => !v || /[*?~]|\.{2}|\b(?:TO|THROUGH|SERIES)\b/.test(v))) stop('ambiguous_model');
      if (!names.includes(model)) return false;
      if (file !== id) stop('ambiguous_file');
      return true;
    } };
  }
  if (key === 'payables') {
    const number = anchor(read('invoice').field(invoiceNumber), read('wire').field(invoiceNumber));
    const seen = new Set<string>();
    return { max: 16, matches: row => {
      const tx = row.field(p.txn);
      if (seen.has(tx)) stop('duplicate_transaction');
      seen.add(tx);
      return row.field(invoiceNumber) === number;
    } };
  }
  if (key === 'bank') {
    const ref = anchor(read('wire').field(reference), read('invoice').field(reference, false));
    return { max: 1, matches: row => row.field(reference) === ref };
  }
  if (key === 'registration') {
    const id = anchor(read('invoice').field(creditCode + '|seller uscc|卖方信用代码'), getString(body.uscc));
    const names = [body.supplier_name, body.supplier_name_en].map(getString).map(possibleName).filter(Boolean);
    return { max: 1, matches: row => {
      const code = row.field(creditCode);
      if (code !== id && names.includes(possibleName(row.field(p.registeredNames)))) stop('ambiguous_seller');
      return code === id;
    } };
  }
  const cpc = read('cpc');
  if (key === 'report') {
    const number = cpc.field(reportNumber), model = cpc.field(c.model), lot = cpc.field(batch);
    return { max: 8, matches: row => {
      if (row.field(reportNumber) === number) return true;
      if (model === row.field(c.model) && lot === row.field(batch)) stop('ambiguous_retest');
      return false;
    } };
  }
  if (key === 'registry') {
    const cert = cpc.field(certificate), product = cpc.field('product id'), issuer = cpc.field('certifier id');
    return { max: 1, matches: row => row.field(certificate) === cert ||
      (row.field('product id') === product && row.field('certifier id') === issuer) };
  }
  if (key === 'lab_accreditation') {
    const lab = cpc.field(labID);
    const sites = new Map<string, boolean>();
    return { max: 8, matches: row => {
      const target = row.field(labID) === lab;
      const ref = row.field(scope[0]! + '|certificate number|certificate no');
      const site = branchKey(row.field(c.labName)) + '/' + c.countryCode(row.field(c.labCountry));
      for (const id of ['cert:' + ref, 'site:' + site]) {
        if (sites.has(id) && sites.get(id) !== target) stop('ambiguous_branch');
        sites.set(id, target);
      }
      return target;
    } };
  }
  return stop('unsupported_table');
}

const quote = (v: string) => /[",\t]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;

interface Destination {
  selected: boolean;
  account: string;
  name: string;
  code: string;
  ref: string;
  bic: string;
}

// Compare only in this process. Account identifiers never become references,
// hashes, diagnostics or request fields. Preserve leading zeroes.
function accountValue(raw: string) {
  const v = canonical(raw).replace(/[ -]/g, '');
  if (!/^(?=[A-Z0-9]{5,40}$)(?=.*\d)[A-Z0-9]+$/.test(v) || /X{3,}/.test(v)) stop('invalid_destination');
  return v;
}

function reconcileDestinations(rows: Destination[], docs: Strings, body: Body) {
  if (!rows.length) return;
  const review = new DocumentReview();
  const wire = review.read('wire', docs.wire);
  const invoice = review.read('invoice', docs.invoice);
  const bank = review.read('bank', docs.bank);
  const ref = anchor(wire.field(reference), bank.field(reference), invoice.field(reference, false));
  const name = anchor(...[wire.field(p.beneficiary), invoice.field(p.beneficiary), bank.field(p.holderNames),
    getString(body.beneficiary_name)].map(possibleName));
  const code = anchor(bank.field(p.holderCodes), getString(body.beneficiary_uscc),
    wire.field(p.beneficiaryCodes, false), invoice.field(p.beneficiaryCodes, false));
  const bic = anchor(bank.field(p.bic), wire.field(p.bic));
  if (review.issues.size) stop('ambiguous_destination');
  // A matching row at either end of the export can expose a reused account.
  // Seed from all selected rows, then include even omitted invoices and bank
  // entries if one of their independent identifiers points back to this payee.
  const selected = new Set(rows.filter(r => r.selected && r.account).map(r => r.account));
  if (selected.size > 1) stop('conflicting_destination');
  let account = [...selected][0];
  for (const row of rows) {
    if (!row.selected && row.ref !== ref && row.code !== code && row.name !== name) continue;
    if (row.account && account && row.account !== account) stop('conflicting_destination');
    account ||= row.account;
  }
  for (const row of rows) {
    if (!row.selected && row.ref !== ref && row.code !== code && row.name !== name && !(account && row.account === account)) continue;
    if ((row.name && row.name !== name) || (row.code && row.code !== code) || (row.bic && row.bic !== bic) ||
        (!row.selected && row.ref !== ref)) stop('ambiguous_destination');
    // An inconsistent reference on a selected AP row is kept for the route to
    // block, even when the original has no account column to compare.
  }
}

function project(key: string, raw: string, body: Body, docs: Strings, destinations: Destination[], mode?: 'archive' | 'folder') {
  const review = new DocumentReview();
  const select = selector(key, body, docs, review);
  if (review.issues.size) stop('ambiguous_identifier');
  const lines = raw.replace(/^\uFEFF/, '').split(/\r\n?|\n/, 2003);
  if (lines.length > 2002 || lines.some(s => s.length > 8192)) stop('table_too_large');
  const title = lines[0] ?? '';
  const sep = title.includes('\t') ? '\t' : ',';
  const headers = delimitedRow(title, sep);
  if (!headers || headers.length < 3) stop('invalid_header');
  const normalized = headers.map(fieldKey);
  if (normalized.some(k => !k || k.length > 60) || new Set(normalized).size !== headers.length) stop('ambiguous_header');
  const allowed = columns.get(key)!;
  const isPayment = key === 'bank' || key === 'payables';
  if (normalized.some(k => !allowed.has(k) && !privateColumns.has(k) && !(isPayment && accountColumns.has(k)) &&
      !(mode === 'archive' && k === archiveLink))) stop('unsupported_column');
  const account = normalized.map((name, i) => accountColumns.has(name) ? i : -1).filter(i => i !== -1);
  const keep = normalized.map((name, i) => privateColumns.has(name) || accountColumns.has(name) ? -1 : i).filter(i => i !== -1);
  if (keep.length < 3) stop('insufficient_columns');
  const encode = (row: string[]) => keep.map(i => quote(row[i]!)).join(',');
  const result = [encode(headers)];
  let scanned = 0;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) continue;
    if (++scanned > 2000) stop('table_too_large');
    const values = delimitedRow(line, sep);
    if (!values || values.length !== headers.length) stop('invalid_row');
    const pairs: RecordPairs = headers.map((header, j) => [header, values[j]!]);
    const row = review.fields(key, pairs);
    const relevant = select.matches(row);
    if (isPayment) {
      const targets = new Set(account.map(index => accountValue(values[index]!)));
      if (targets.size > 1) stop('conflicting_destination');
      const bank = key === 'bank';
      const name = row.field(bank ? p.holderNames : p.beneficiary, bank);
      destinations.push({ selected: relevant, account: [...targets][0] ?? '', name: possibleName(name),
        code: row.field(bank ? p.holderCodes : creditCode + '|' + p.beneficiaryCodes, bank),
        ref: row.field(reference), bic: row.field(p.bic) });
    }
    if (review.issues.size) stop('ambiguous_identifier');
    if (!relevant) continue;
    if (result.length > select.max) stop(select.max === 1 ? 'ambiguous_record' : 'too_many_related_rows');
    result.push(encode(values));
  }
  if (result.length === 1) {
    if (mode === 'folder') return '';
    stop('no_matching_record');
  }
  const reduced = result.join('\n');
  if (reduced.length > 1800 || /@/.test(reduced)) stop('oversize_or_unredacted');
  return reduced;
}

function boundedDocuments(group: Group, raw: Body): Strings {
  if (Object.keys(raw).length > 6) stop('too_many_documents');
  let size = 0;
  for (const value of Object.values(raw)) {
    if (typeof value !== 'string') stop('only_text_or_sibling_file');
    const bytes = Buffer.byteLength(value);
    size += bytes;
    if (bytes > fileLimit || size > caseLimit) stop('input_too_large');
  }
  const docs = { ...raw as Strings };
  const text = docs.certificate;
  if (group === 'mark_documents' && text && (text.length > 1800 || text.split(/\r\n?|\n/, 61).length > 60)) {
    // The same page boundaries as the registered route. Move whole sections
    // into their existing fields, retaining every other heading and body.
    const lines = text.split(/\r\n?|\n/, 4601);
    if (lines.length > 4600 || lines.some(line => line.length > 8192)) stop('input_too_large');
    const review = new DocumentReview();
    const { files, pages } = readMarkPackage({ certificate: text }, review);
    if (!pages || review.issues.size) stop('ambiguous_package');
    const retained: string[] = [];
    for (const [index, page] of pages.entries()) {
      const key = page.name;
      if (key === 'label' || key === 'product_iq' || key === 'fcc_grant' || key === 'authorization' || key === 'fcc_report') {
        if (Object.hasOwn(docs, key)) stop('ambiguous_record');
        docs[key] = files[key];
      } else retained.push(...lines.slice(page.index, pages[index + 1]?.index));
    }
    if (retained.length) docs.certificate = retained.join('\n').trim();
    else delete docs.certificate;
  }
  if (Object.keys(docs).length > 6) stop('too_many_documents');
  for (const [key, value] of Object.entries(docs)) {
    if (!columns.has(key) && value && value.length > 1800) stop('input_too_large');
  }
  return docs;
}

export function prepareDocuments(input: unknown): Body {
  if (!object(input)) stop('invalid_request');
  const { group, docs: rawDocs } = requestGroup(input);
  const docs = boundedDocuments(group, rawDocs);
  const reduced: Strings = { ...docs };
  const destinations: Destination[] = [];
  for (const [key, raw] of Object.entries(docs)) {
    if (!raw || !columns.has(key)) continue;
    const head = raw.split(/\r?\n/, 1)[0] ?? '';
    if (raw.length > 1800 || (!/[:：=<>|]/.test(head) && head.split(head.includes('\t') ? '\t' : ',').length >= 3)) {
      reduced[key] = project(key, raw, input, docs, destinations);
    }
  }
  reconcileDestinations(destinations, reduced, input);
  const body = { ...input, [group]: reduced };
  const serialized = JSON.stringify(body);
  if (Buffer.byteLength(serialized) > 3072) stop('request_too_large');
  if (destinations.length) {
    const visible = canonical(serialized).replace(/[ _-]/g, '');
    const accounts = new Set(destinations.map(row => row.account).filter(Boolean));
    for (const account of accounts) if (visible.includes(account)) stop('unredacted_destination');
  }
  if (!schemas[group].safeParse(body).success) stop('invalid_or_unredacted_request');
  return body;
}

async function boundedFile(path: string, limit: number, reserve?: (bytes: number) => void) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit) stop('file_too_large');
    reserve?.(stat.size);
    const buffer = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const after = await handle.stat();
    if (bytesRead !== stat.size || after.size !== stat.size || after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) {
      stop('modified_during_read');
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

// No traversal, remote URLs or reliance on filenames. Read every eligible
// original first, then match across the whole folder, including later notices.
async function supplierFolder(path: string) {
  const stat = await lstat(path);
  if (!stat.isDirectory()) stop('folder_required');
  const names: string[] = [];
  for await (const entry of await opendir(path)) {
    if (entry.isFile() && entry.name === '.DS_Store') continue;
    if (!entry.isFile() || !/\.(?:txt|csv|tsv|html?)$/i.test(entry.name)) stop('unclassified_file');
    if (names.length >= 24) stop('too_many_files');
    names.push(entry.name);
  }
  let remaining = caseLimit;
  const originals = await Promise.all(names.map(name => boundedFile(join(path, name), fileLimit, size => {
    remaining -= size;
    if (remaining < 0) stop('input_too_large');
  })));
  const after = await lstat(path);
  if (after.ino !== stat.ino || after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) stop('modified_during_read');
  const docs: Strings = {};
  const grants: RecordPairs[] = [];
  const results: string[] = [];
  const parts: string[] = [];
  const review = new DocumentReview();
  const add = (key: string, text: string) => {
    if (!text || Object.hasOwn(docs, key)) stop('ambiguous_record');
    docs[key] = text;
  };
  const fileCols = fields(fileNumber), radioCols = fields(radio);
  const collect = (source: string) => {
    const lines = source.trim().split(/\r\n?|\n/, 4601);
    if (lines.length > 4600 || lines.some(line => line.length > 8192)) stop('input_too_large');
    const first = lines[0]!;
    const key = pageHeading(first);
    const text = key ? lines.slice(1).join('\n').trim() : lines.join('\n');
    if (!text) stop('unclassified_file');
    if (key === 'label' || key === 'authorization' || key === 'fcc_report' || key === 'product_iq') return add(key, text);
    if (key && key !== 'fcc_grant') {
      if (source.length > 1800) stop('input_too_large');
      parts.push(source.trim());
      return;
    }
    if (/^(?:NOTICE OF REVOCATION|REVOCATION NOTICE|FCC REVOCATION NOTICE)$/i.test(first)) stop('revocation_notice');
    if (/<\/?table\b/i.test(text)) {
      if (text.length > 32768) stop('input_too_large');
      const rows = excerptTable(text);
      if (!rows?.length) stop('unclassified_file');
      const keys = rows[0]!.map(([name]) => fieldKey(name));
      if (keys.some(k => radioCols.has(k))) { grants.push(...rows); return; }
      if (!key && keys.some(k => fileCols.has(k))) return add('product_iq', text);
      stop('unclassified_file');
    }
    const header = text.split(/\r\n?|\n/, 1)[0]!;
    const columns = delimitedRow(header, header.includes('\t') ? '\t' : ',')?.map(fieldKey);
    if (columns && columns.length >= 3 && !/[:：=]/.test(header)) {
      if (columns.some(k => radioCols.has(k))) { results.push(text); return; }
      if (!key && columns.some(k => fileCols.has(k))) return add('product_iq', text);
      stop('unclassified_file');
    }
    const pairs = grantPairs(text);
    const doc = review.fields('file', pairs);
    if (doc.values(radio).length && (key === 'fcc_grant' || doc.values(m.grantDate).length || doc.values(m.grantStatus).length)) {
      grants.push(pairs);
    } else if (!key && doc.values(models).length && doc.values(m.manufacturer).length &&
        doc.values('product type|product name|产品名称').length) add('label', text);
    else stop('unclassified_file');
  };
  for (const raw of originals) {
    if (raw.split(/\r\n?|\n/, 4601).length > 4600) stop('input_too_large');
    const { pages } = readMarkPackage({ certificate: raw }, review);
    if (!pages) collect(raw);
    else {
      const lines = raw.split(/\r\n?|\n/);
      for (const [i, page] of pages.entries()) collect(lines.slice(page.index, pages[i + 1]?.index).join('\n'));
    }
  }
  if (parts.length) docs.certificate = parts.join('\n');
  if (parts.length > 1) readMarkPackage({ certificate: docs.certificate }, review);
  if (!docs.label || docs.label.length > 1800 || (docs.certificate?.length ?? 0) > 1800) stop('label_or_certificate_required');
  const label = review.read('label', docs.label);
  const product = label.field('product type|product name|产品名称');
  const target = m.id(label.field(radio, false));
  if (review.issues.size) stop('ambiguous_package');
  const body = { product_type: product, mark_documents: docs };
  if (grants.length || results.length) {
    if (!target) stop('ambiguous_identifier');
    for (const raw of results) {
      const selected = project('fcc_grant', raw, body, docs, [], 'folder');
      if (selected) grants.push(...(excerptTable(selected) ?? []));
    }
    docs.fcc_grant = folderGrant(grants, target, columns.get('fcc_grant')!, privateColumns);
  }
  return prepareDocuments(body);
}

export async function prepareDocumentFile(path: string, fccArchive?: string) {
  if (!fccArchive && (await lstat(path)).isDirectory()) return supplierFolder(path);
  const body: unknown = JSON.parse(await boundedFile(path, caseLimit));
  if (!object(body)) stop('invalid_request');
  const { group, docs } = requestGroup(body);
  if (Object.keys(docs).length > 6) stop('too_many_documents');
  let remaining = caseLimit;
  const reserve = (size: number) => {
    remaining -= size;
    if (remaining < 0) stop('input_too_large');
  };
  const sibling = (base: string, file: string) => {
    if (!/^[^./\\:\x00-\x1f][^/\\:\x00-\x1f]{0,150}\.(?:csv|tsv|txt|html?)$/i.test(file)) stop('sibling_file_required');
    return boundedFile(join(dirname(base), file), fileLimit, reserve);
  };
  await Promise.all(Object.entries(docs).map(async ([key, value]) => {
    if (typeof value === 'string') reserve(Buffer.byteLength(value));
    else if (object(value) && Object.keys(value).length === 1 && typeof value.file === 'string') {
      docs[key] = await sibling(path, value.file);
    } else stop('only_text_or_sibling_file');
  }));
  if (fccArchive) {
    const sections = boundedDocuments(group, docs);
    if (group !== 'mark_documents' || Object.hasOwn(sections, 'fcc_grant')) stop('ambiguous_record');
    const index = await boundedFile(fccArchive, fileLimit, reserve);
    const selected = project('fcc_grant', index, body, sections, [], 'archive');
    docs.fcc_grant = await archivedGrant(selected, file => sibling(fccArchive, file), columns.get('fcc_grant')!, privateColumns);
  }
  return prepareDocuments(body);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const archive = process.argv.length === 5 && process.argv[3] === '--fcc-archive' && process.argv[4];
    if (process.argv.length !== 3 && !archive) stop('case_file_required');
    const body = await prepareDocumentFile(resolve(process.argv[2]!), archive ? resolve(archive) : undefined);
    process.stdout.write(JSON.stringify(body));
  } catch (e) {
    // Never log filenames, source fragments, validation values, or identifiers.
    console.error(e instanceof Error && /^prepare_documents\.[a-z_]+$/.test(e.message) ? e.message : 'prepare_documents.unreadable_input');
    process.exitCode = 2;
  }
}
