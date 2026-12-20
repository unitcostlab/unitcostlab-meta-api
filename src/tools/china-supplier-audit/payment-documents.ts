import { current, DocumentReview, effective, expiry, today, type DocumentGaps } from '../cert-lab-verify/certificate-excerpts.js';
import { excerptTable } from '../cert-lab-verify/certificate-tables.js';
import { normalizeEntityName } from './sanctions-store.js';
import type { ChinaSupplierAuditInput, Party } from './schema.js';
import { verifyChinaUscc } from './uscc.js';

type Document = ReturnType<DocumentReview['read']>;
export interface PaymentDocumentCheck extends DocumentGaps {
  status: 'HOLD' | 'ALIGNED_FOR_CALLBACK';
  mode: 'DIRECT' | 'AGENT' | 'UNRESOLVED';
  currency?: string;
  due_minor?: number;
  wire_minor?: number;
  limit_minor?: number;
  excess_minor?: number;
  shortfall_minor?: number;
  settled_minor?: number;
  in_flight_minor?: number;
  payable_minor?: number;
  statement_check?: 'TOTALS_MATCH' | 'ROWS_ONLY' | 'RECONCILE';
}
export interface PaymentParties {
  names: Set<string>;
  codes: Set<string>;
}

const number = 'invoice|invoice no|invoice number|pi no|proforma invoice no|发票号|发票编号|形式发票号';
const seller = 'seller|supplier|export seller|卖方|供应商|销售方';
const uscc = 'uscc|unified social credit code|统一社会信用代码|信用代码';
const beneficiary = 'beneficiary|beneficiary name|payee|payee name|收款人|收款单位|收款方|收款人名称|收款方名称';
const ref = 'beneficiary ref|beneficiary reference|beneficiary id|payee ref|payee id|收款方编号|收款人编号';
const bic = 'bic|swift|swift code|swift bic|bic swift|银行代码|收款行SWIFT代码|收款行代码';
const issued = 'issue date|issued|issued on|date|签发日期|日期|出具日期';
const revision = 'invoice revision|invoice version|pi revision|发票版本|发票修订号';
const txn = 'transaction id|payment id|transfer id|流水号|交易流水号|付款单号';
const amount = 'amount|payment amount|transfer amount|金额|汇款金额|支付金额|付款金额';
const day = 'date|payment date|value date|汇款日期|付款日期|交易日期';
const partyName = (text: string) => normalizeEntityName(text).replace(/\bco ltd\b/g, 'company limited');
const holderNames = beneficiary + '|account holder|account name|holder|户名|账户名称|开户名称';
const holderCodes = uscc + '|holder uscc';
const beneficiaryCodes = 'beneficiary uscc|payee uscc|收款方信用代码';
const registeredNames = 'legal name|company name|name|名称|企业名称|公司名称';
// Use the same identities for local reconciliation and server-side review.
export const paymentEvidence = {
  number, uscc, beneficiary, ref, bic, issued, revision, txn, amount, day, partyName,
  holderNames, holderCodes, beneficiaryCodes, registeredNames,
};

// Only translate a complete, affirmative single-invoice collection clause.
// An exception, negation, other authority or second beneficiary must not match.
function mandateText(text?: string) {
  if (!text) return text;
  const raw = text.normalize('NFKC').replace(/\s+/g, ' ');
  const match = /^([^()\n,。]{2,200})\(统一社会信用代码: *([0-9A-Z]{18})\) *兹委托 *([^()\n,。]{2,200})\(统一社会信用代码: *([0-9A-Z]{18})\) *代收形式发票 *([A-Z0-9._/-]{1,64}) *项下定金, *收款人编号 *([A-Z0-9_-]{3,48}), *代收上限 *((?:USD|EUR|CNY|HKD) *[\d,.]{1,20}), *有效期自 *([\d年月日.-]{8,12}) *至 *([\d年月日.-]{8,12})[。.]?$/i.exec(raw);
  if (!match) return text;
  return ['Principal', 'Principal USCC', 'Agent', 'Agent USCC', 'Invoice', 'Beneficiary ID', 'Limit', 'Valid From', 'Valid Until']
    .map((key, i) => key + ': ' + match[i + 1]).concat('Scope: 代收定金').join('\n');
}

function depositTerms(invoice: Document, review: DocumentReview) {
  const terms = invoice.field('payment terms|terms of payment|付款条件|支付条款', false);
  const stated = invoice.field('deposit|deposit amount|advance payment|定金|订金|预付款', !terms);
  if (!terms) return stated;
  const m = /^(\d{1,3}(?:\.\d{1,2})?)% *(?:DEPOSIT|ADVANCE PAYMENT|定金|预付款)(?:[,;] *(\d{1,3}(?:\.\d{1,2})?)% *(?:BALANCE(?: BEFORE SHIPMENT)?|尾款))?\.?$/.exec(terms);
  if (!m || (m[2] && Math.round(Number(m[1]) * 100) + Math.round(Number(m[2]) * 100) !== 10_000) ||
      (stated && stated !== m[1] + '%')) {
    review.add('invoice.confirm_payment_terms');
    return '';
  }
  return m[1] + '%';
}

// Each supported currency has two decimal places. Decline ambiguous currency
// symbols, grouping, fractional cents or an unspecified rounding convention.
function money(raw: string, fallback: string, key: string, review: DocumentReview, allowZero = false) {
  if (!raw) return;
  const m = /^(?:(USD|EUR|CNY|HKD)\s*)?(\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.(\d{1,2}))?(?:\s*(USD|EUR|CNY|HKD))?$/.exec(raw);
  const currency = m?.[1] || m?.[4] || fallback;
  const minor = m ? Number(m[2]!.replace(/,/g, '')) * 100 + Number((m[3] ?? '').padEnd(2, '0')) : 0;
  if (!m || (!allowZero && minor === 0) || !/^(?:USD|EUR|CNY|HKD)$/.test(currency) ||
      [m[1], m[4], fallback].some(c => c && c !== currency)) {
    review.add(key + '.invalid_money');
    return;
  }
  return { currency, minor };
}

export function checkPaymentDocuments(input: ChinaSupplierAuditInput) {
  const files = input.payment_documents;
  if (!files) return;
  const review = new DocumentReview();
  const parties = new Map<Party, PaymentParties>();
  const problem = (key: string) => review.add(key);
  const compare = (key: string, ...values: (string | undefined)[]) => {
    if (new Set(values.filter(Boolean)).size > 1) problem(key + '.conflict');
  };
  function party(role: Party, doc: Document, labels: string, ids: string, requireName = true, requireId = true) {
    const values = parties.get(role) ?? { names: new Set<string>(), codes: new Set<string>() };
    const name = doc.field(labels, requireName), code = doc.field(ids, requireId);
    for (const n of doc.values(labels)) {
      if (n.length > 200 || !/\p{L}/u.test(n) || partyName(n).length < 2) problem(role + '.invalid_name');
      else values.names.add(n);
    }
    for (const c of doc.values(ids)) {
      if (!verifyChinaUscc(c, {}, {}).checksum_valid) problem(role + '.invalid_uscc');
      if (/^[A-Z0-9]{18}$/.test(c)) values.codes.add(c);
    }
    if (values.names.size || values.codes.size) parties.set(role, values);
    return { name: partyName(name), code };
  }
  const invoice = review.read('invoice', files.invoice);
  const registration = review.read('registration', files.registration);
  const bank = review.read('bank', files.bank);
  const wire = review.read('wire', files.wire);
  const invoiceStatus = invoice.checkStatus(['OPEN', 'UNPAID', 'PARTIALLY PAID', 'ISSUED', '未付款', '部分付款']);
  bank.checkStatus(['ACTIVE', 'CURRENT', 'VALID', '有效', '正常']);
  wire.checkStatus(['DRAFT', 'PENDING APPROVAL', '草稿', '待审批']);
  const legal = party('supplier', registration, registeredNames, uscc);
  const vendor = party('supplier', invoice, seller, uscc + '|seller uscc|卖方信用代码');
  const billed = party('beneficiary', invoice, beneficiary, beneficiaryCodes, true, false);
  const holder = party('beneficiary', bank, holderNames, holderCodes);
  const recipient = party('beneficiary', wire, beneficiary, beneficiaryCodes, true, false);
  party('exporter', invoice, 'exporter|shipper|出口商|发货人', 'exporter uscc|出口商信用代码', false, false);
  party('manufacturer', invoice, 'manufacturer|factory|制造商|生产企业', 'manufacturer uscc|制造商信用代码', false, false);
  const registered = registration.date('as of|retrieved on|query date|查询日期|打印日期');
  const status = registration.field('status|registration status|登记状态|经营状态');
  if (registered && !current(registered, 30)) problem('registration.refresh');
  if (status && !/^(?:ACTIVE|REGISTERED|存续|在业|正常|存续\(在营、开业、在册\))$/.test(status)) problem('registration.not_active');
  const names = [input.supplier_name, input.supplier_name_en ?? ''].map(partyName);
  if (legal.name && !names.includes(legal.name)) problem('registration.seller.conflict');
  if (vendor.name && !names.includes(vendor.name)) problem('invoice.seller.conflict');
  compare('seller.uscc', input.uscc, legal.code, vendor.code);
  compare('beneficiary.name', billed.name, holder.name, recipient.name, partyName(input.beneficiary_name ?? ''));
  compare('beneficiary.uscc', input.beneficiary_uscc, billed.code, holder.code, recipient.code);
  const agency = !!(legal.code && holder.code && legal.code !== holder.code);
  const mode = !legal.code || !holder.code ? 'UNRESOLVED' : agency ? 'AGENT' : 'DIRECT';
  if (holder.name && ((agency && names.includes(holder.name)) ||
    (mode === 'DIRECT' && !names.includes(holder.name)))) problem('bank.holder_identity.conflict');
  for (const [role, data] of parties) {
    if (role === 'supplier' || role === 'beneficiary') continue;
    const declared = input[`${role}_name`];
    if (declared && [...data.names].some(n => partyName(n) !== partyName(declared))) problem(role + '.conflict');
    if (!data.names.size) problem(role + '.name.missing');
  }

  const invoiceNo = invoice.field(number), date = invoice.date(issued + '|invoice date|开票日期');
  const payDate = wire.date(day);
  const bankDate = bank.date(issued);
  for (const [name, doc] of Object.entries({ invoice, registration, bank, wire })) {
    doc.checkWindow();
    const end = doc.date(expiry, false);
    if (end && payDate && end < payDate) problem(name + '.expired');
  }
  const bankRef = bank.field(ref), swift = bank.field(bic);
  if (bankRef && !/^(?=.{3,48}$)(?=.*[A-Z])[A-Z0-9_-]+$/.test(bankRef)) problem('bank.opaque_ref_required');
  if (swift && !/^[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(swift)) problem('bank.bic.invalid');
  compare('wire.invoice', invoiceNo, wire.field(number));
  compare('wire.bic', swift, wire.field(bic));
  compare('wire.beneficiary_ref', bankRef, wire.field(ref));
  compare('invoice.bic', swift, invoice.field(bic, false));
  compare('invoice.beneficiary_ref', bankRef, invoice.field(ref, false));
  compare('bank.invoice', invoiceNo, bank.field(number, false));
  if (date && (date > today() || (payDate && date > payDate))) problem('invoice.date.out_of_order');
  if (payDate && payDate !== today()) problem('wire.recheck_on_payment_date');
  if (bankDate && (!current(bankDate, 30) || (payDate && bankDate > payDate))) problem('bank.refresh');

  const currency = (doc: Document) => doc.field('currency|币种', false);
  const total = money(invoice.field('total|invoice total|total amount|总额|发票总额'), currency(invoice), 'invoice.total', review);
  const terms = depositTerms(invoice, review);
  const pct = /^(\d{1,3})(?:\.(\d{1,2}))?\s*%$/.exec(terms);
  let due: ReturnType<typeof money>;
  if (pct && total) {
    const bp = Number(pct[1]) * 100 + Number((pct[2] ?? '').padEnd(2, '0'));
    const units = BigInt(total.minor) * BigInt(bp);
    if (!bp || bp > 10_000 || units % 10_000n) problem('invoice.confirm_exact_deposit');
    else due = { currency: total.currency, minor: Number(units / 10_000n) };
  } else if (!pct) due = money(terms, currency(invoice) || total?.currency || '', 'invoice.deposit', review);
  if (due && total && due.minor > total.minor) problem('invoice.deposit_exceeds_total');
  const paid = money(invoice.field('deposit paid|deposit received|已付定金|已收定金', false),
    total?.currency || '', 'invoice.deposit_paid', review, true);
  const proposed = money(wire.field(amount), currency(wire), 'wire.amount', review);
  let cap: ReturnType<typeof money>;
  let mandateStart = '';
  const revisions: Record<string, Document> = { invoice, wire };
  if (bank.values(revision).length) revisions.bank = bank;
  if (agency || files.mandate) {
    const mandate = review.read('mandate', mandateText(files.mandate));
    revisions.mandate = mandate;
    mandate.checkStatus(['ACTIVE', 'VALID', 'IN FORCE', '有效']);
    const principal = party('supplier', mandate, 'principal|委托方|委托人', 'principal uscc|委托方信用代码');
    const agent = party('beneficiary', mandate, 'agent|collector|受托人|受托方', 'agent uscc|受托方信用代码');
    compare('mandate.invoice', invoiceNo, mandate.field(number));
    compare('mandate.principal', vendor.name, principal.name);
    compare('mandate.principal_uscc', legal.code, principal.code);
    compare('mandate.agent', holder.name, agent.name);
    compare('mandate.agent_uscc', holder.code, agent.code);
    compare('mandate.beneficiary_ref', bankRef, mandate.field(ref));
    compare('mandate.bic', swift, mandate.field(bic, false));
    const scope = mandate.field('scope|authority|授权范围|委托事项');
    if (scope && !/^(?:COLLECT(?:ION| DEPOSIT| PAYMENT)|PAYMENT COLLECTION|DEPOSIT COLLECTION|代收货款|代收定金)$/.test(scope)) {
      problem('mandate.collection_authority');
    }
    mandate.checkWindow();
    const start = mandate.date(effective);
    const end = mandate.date(expiry);
    const signed = mandate.date('issue date|issued|signed on|签发日期', false);
    mandateStart = signed && signed > start ? signed : start;
    if (payDate && ((start && start > payDate) || (end && end < payDate) || (signed && signed > payDate))) {
      problem('mandate.outside_validity');
    }
    cap = money(mandate.field('limit|collection limit|maximum amount|授权上限|代收上限'), currency(mandate), 'mandate.limit', review);
  }
  review.bindRevision('invoice_revision', revision, revisions);
  compare('payment.currency', due?.currency, total?.currency, cap?.currency, proposed?.currency);
  // A same-day AP export must cover a single invoice revision and destination.
  // Settlements reconcile the invoice disclosure, they do not add to it.
  let settled = paid?.minor ?? 0, pending = 0;
  let statementCheck: PaymentDocumentCheck['statement_check'];
  if (files.payables) {
    const beforeStatement = review.issues.size;
    const rows = excerptTable(files.payables);
    const countFields = 'transaction count|record count|total transactions|交易笔数|总笔数';
    const settledFields = 'settled total|total settled|已付合计|已到账合计';
    const pendingFields = 'pending total|total pending|in transit total|在途合计';
    const statements: Document[] = [];
    const draft = wire.field(txn, false), version = invoice.field(revision);
    const ids = new Set<string>();
    settled = 0;
    if (!rows?.length || rows.length > 16) problem('payables.invalid_table');
    for (const [i, pairs] of (rows ?? []).entries()) {
      const key = 'payables.' + (pairs.sourceRow ?? i + 2);
      const row = review.fields(key, pairs);
      if (pairs.context || [countFields, settledFields, pendingFields].some(keys => row.values(keys).length)) statements.push(row);
      const id = row.field(txn);
      if (ids.has(id)) problem(key + '.duplicate_transaction');
      if (draft && id === draft) problem('payables.draft_already_recorded');
      ids.add(id);
      compare(key + '.invoice', invoiceNo, row.field(number));
      compare(key + '.revision', version, row.field(revision));
      compare(key + '.beneficiary_ref', bankRef, row.field(ref));
      compare(key + '.bic', swift, row.field(bic));
      const partyOnRow = party('beneficiary', row, beneficiary, uscc + '|' + beneficiaryCodes, false, false);
      compare(key + '.beneficiary', holder.name, partyOnRow.name);
      compare(key + '.uscc', holder.code, partyOnRow.code);
      const asOf = row.date('as of|export date|截止日期|导出日期');
      const posted = row.date(day);
      if (asOf !== today() || asOf !== payDate) problem(key + '.refresh');
      if (posted < date || posted > asOf || posted < mandateStart) problem(key + '.date_outside_window');
      const value = money(row.field(amount), currency(row), key + '.amount', review);
      compare(key + '.currency', total?.currency, value?.currency);
      const status = row.field('status|payment status|状态|付款状态');
      if (['SETTLED', 'POSTED', 'PAID', '已支付', '已到账', '已入账'].includes(status)) settled += value?.minor ?? 0;
      else if (['PENDING', 'PROCESSING', 'IN TRANSIT', 'IN FLIGHT', '在途', '处理中'].includes(status)) pending += value?.minor ?? 0;
      else if (!['CANCELLED', 'CANCELED', 'REJECTED', '已取消', '已拒绝'].includes(status)) problem(key + '.unknown_status');
    }
    // A shared statement header is evidence of the exported population.
    // Verify all controls, including cancelled transactions in the row count.
    // An unadorned row export cannot establish that no transfers were omitted.
    for (const controls of statements) {
      const expected = controls.field(countFields);
      if (!/^\d{1,3}$/.test(expected) || Number(expected) !== rows?.length) problem('payables.row_count.conflict');
      const code = currency(controls);
      const settledTotal = money(controls.field(settledFields), code, 'payables.settled', review, true);
      const pendingTotal = money(controls.field(pendingFields), code, 'payables.pending', review, true);
      compare('payables.currency', total?.currency, settledTotal?.currency, pendingTotal?.currency);
      if (settledTotal?.minor !== settled) problem('payables.settled_total.conflict');
      if (pendingTotal?.minor !== pending) problem('payables.pending_total.conflict');
    }
    if (paid && paid.minor !== settled) problem('payables.receipt.conflict');
    statementCheck = review.issues.size !== beforeStatement ? 'RECONCILE' : statements.length ? 'TOTALS_MATCH' : 'ROWS_ONLY';
  }
  if (['PARTIALLY PAID', '部分付款'].includes(invoiceStatus) && !settled) problem('invoice.paid_amount_required');
  if (['UNPAID', '未付款'].includes(invoiceStatus) && settled) problem('invoice.status_paid.conflict');
  if ((files.payables && review.issues.size) || [...review.issues].some(s =>
      s.startsWith('invoice.deposit paid.') || s.startsWith('invoice.deposit_paid.') ||
      s === 'invoice.paid_amount_required' || s === 'invoice.status_paid.conflict')) due = undefined;
  const reserved = settled + pending;
  if (due) {
    if (settled >= due.minor) problem('invoice.deposit_already_paid');
    else if (reserved >= due.minor) problem('payables.deposit_already_reserved');
    due = { ...due, minor: Math.max(0, due.minor - reserved) };
  }
  const comparable = due && total && total.currency === due.currency &&
    (!cap || cap.currency === due.currency) && (!proposed || proposed.currency === due.currency) ? due : undefined;
  const remainingCap = cap && Math.max(0, cap.minor - reserved);
  if (comparable && proposed && proposed.minor !== comparable.minor) problem('wire.deposit.conflict');
  if (comparable && cap && reserved + comparable.minor > cap.minor) problem('mandate.limit_below_deposit');
  const limit = comparable && (!agency || cap) ? Math.min(comparable.minor, remainingCap ?? Infinity) : undefined;
  const result: PaymentDocumentCheck = {
    status: review.issues.size ? 'HOLD' : 'ALIGNED_FOR_CALLBACK', mode,
    ...(statementCheck && { statement_check: statementCheck }),
    ...(comparable && {
      currency: comparable.currency, due_minor: comparable.minor, wire_minor: proposed?.minor,
      limit_minor: cap?.minor,
      ...(files.payables && { settled_minor: settled, in_flight_minor: pending, payable_minor: limit }),
      ...(limit !== undefined && proposed && proposed.minor > limit && { excess_minor: proposed.minor - limit }),
      ...(limit !== undefined && proposed && proposed.minor < limit && { shortfall_minor: limit - proposed.minor }),
    }),
    ...review.summary(),
  };
  return { parties, result };
}
