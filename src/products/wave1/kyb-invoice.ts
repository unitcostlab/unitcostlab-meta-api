import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { normName } from '../../combos/tools/gleif-entity-sanctions-graph.js';

export const name = z.string().trim().min(2).max(180).refine(s => /\p{L}/u.test(s) && !/[\p{Cc}\p{Cf}]/u.test(s));
export const lei = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{18}[0-9]{2}$/);
export const vatId = z.string().trim().toUpperCase().regex(/^(AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI)[A-Z0-9]{2,14}$/);
export const registrationNumber = z.string().trim().min(1).max(100).regex(/^[^\p{Cc}\p{Cf}]+$/u).toUpperCase();

// ISO 17442 identifiers use ISO 7064 MOD 97-10. Never infer an identity
// from this format check or "repair" a mismatched identifier.
export function validLei(value: string) {
  let remainder = 0;
  for (const c of value) {
    const digit = parseInt(c, 36);
    remainder = (remainder * (digit < 10 ? 10 : 100) + digit) % 97;
  }
  return remainder === 1;
}

const ubl = 'urn:oasis:names:specification:ubl:schema:xsd:';
const cac = ubl + 'CommonAggregateComponents-2', cbc = ubl + 'CommonBasicComponents-2';
const supplier = 'Invoice/AccountingSupplierParty/Party', payee = 'Invoice/PayeeParty';
const monetaryTotal = 'Invoice/LegalMonetaryTotal', payable = monetaryTotal + '/PayableAmount';
const invoiceType = 'Invoice/InvoiceTypeCode';
const invoice = z.object({
  issue_date: z.string().date(), seller: name, seller_lei: lei.optional(), registered_as: registrationNumber.optional(),
  vat_id: vatId.optional(), payee_vat_id: vatId.optional(), payee: name.optional(), payee_lei: lei.optional(), payee_registration: registrationNumber.optional(),
  separate_payee: z.boolean(), account_name: name.optional(),
  type_code: z.string().regex(/^[0-9A-Z]{1,4}$/).optional(),
  // Keep decimal precision and discard the amount after checking its sign.
  positive_payable: z.string().max(64).regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/)
    .transform(v => !v.startsWith('-') && /[1-9]/.test(v)).optional(),
});

interface Node {
  path: string; text: string; scheme?: string; children: boolean;
  tax?: { field: 'vat_id' | 'payee_vat_id'; id?: string; scheme?: string; idScheme?: string };
}
function readHeader(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const stack: Node[] = [];
  const fields = new Map<string, string>();
  const seen = new Set<string>();
  let count = 0;
  const fail = (message: string): never => { throw new Error(message); };
  const put = (field: string, value: string) => {
    const prior = fields.get(field);
    if (!value || (prior !== undefined && prior !== value)) fail('Conflicting or empty invoice field: ' + field);
    fields.set(field, value);
  };
  parser.on('doctype', () => fail('DTD is not accepted.'));
  parser.on('error', () => fail('Malformed UBL invoice XML.'));
  parser.on('opentag', ({ uri, local, attributes }) => {
    if (++count > 1500 || stack.length >= 24) fail('Invoice exceeds 1,500 elements or depth 24.');
    const parent = stack.at(-1);
    if (!parent && (local !== 'Invoice' || uri !== ubl + 'Invoice-2')) fail('Expected a UBL 2 Invoice.');
    if (parent) parent.children = true;
    const path = !parent ? local : parent.path + '/' + local;
    if (['Invoice/AccountingSupplierParty', supplier, payee, 'Invoice/IssueDate', invoiceType, monetaryTotal, payable].includes(path)) {
      if (seen.has(path)) fail('Duplicate UBL header component.');
      seen.add(path);
    }
    if ((path === monetaryTotal && uri !== cac) || ((path === invoiceType || path === payable) && uri !== cbc)) {
      fail('Invalid UBL document or monetary component namespace.');
    }
    if (/\/(?:PayeeFinancialAccount|PayerFinancialAccount)\/ID$/.test(path) ||
      ['PaymentCardAccount', 'CardAccount', 'Contact', 'Person', 'EmbeddedDocumentBinaryObject'].includes(local)) {
      fail('Submit a redacted invoice header without accounts, contacts or attachments.');
    }
    if (path === supplier || path.startsWith(supplier + '/') || path === payee || path.startsWith(payee + '/') ||
      path === 'Invoice/AccountingSupplierParty' || path === 'Invoice/IssueDate' || path.startsWith('Invoice/PaymentMeans')) {
      const basic = ['IssueDate', 'ID', 'RegistrationName', 'Name', 'CompanyID', 'EndpointID'].includes(local);
      if ((basic && uri !== cbc) || (!basic && uri !== cac && uri !== cbc)) fail('Invalid UBL component namespace.');
    }
    const node: Node = { path, text: '', scheme: attributes.schemeID?.value.trim().toUpperCase(), children: false };
    if (path === supplier + '/PartyTaxScheme' || path === payee + '/PartyTaxScheme') {
      node.tax = { field: path === supplier + '/PartyTaxScheme' ? 'vat_id' : 'payee_vat_id' };
    }
    stack.push(node);
  });
  const append = (text: string) => { const node = stack.at(-1); if (node) node.text += text; };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    const node = stack.pop()!;
    const { path, scheme } = node;
    const value = node.text.trim();
    if (node.children && /\/(?:IssueDate|RegistrationName|Name|CompanyID|ID|EndpointID|InvoiceTypeCode|PayableAmount)$/.test(path)) fail('Nested UBL value.');
    if (path === 'Invoice/IssueDate') put('issue_date', value);
    if (path === invoiceType) put('type_code', value);
    if (path === payable) put('positive_payable', value);
    if (path === monetaryTotal && !seen.has(payable)) fail('LegalMonetaryTotal needs PayableAmount.');
    if (path === 'Invoice/PaymentMeans/PayeeFinancialAccount/Name') put('account_name', value);
    const partyTax = stack.at(-1)?.tax;
    if (partyTax && path.endsWith('/CompanyID')) {
      if (partyTax.id !== undefined) fail('Duplicate tax identifier.');
      partyTax.id = value;
      partyTax.idScheme = scheme;
    }
    const taxType = stack.at(-2)?.tax;
    if (taxType && path.endsWith('/TaxScheme/ID')) {
      if (taxType.scheme !== undefined) fail('Duplicate tax scheme.');
      taxType.scheme = value.toUpperCase();
    }
    if (node.tax) {
      const { field, id, idScheme, scheme } = node.tax;
      if (!scheme) fail('Missing tax scheme.');
      if (idScheme === 'VAT' && scheme !== 'VAT' || scheme === 'VAT' && (idScheme === '0199' || idScheme === 'LEI')) {
        fail('Conflicting tax identifier schemes.');
      }
      if (scheme === 'VAT') put(field, id?.toUpperCase() ?? '');
    }
    for (const base of [supplier, payee]) {
      const prefix = base === supplier ? 'seller' : 'payee';
      if (path === base + '/PartyLegalEntity/RegistrationName' || (base === payee && path === base + '/PartyName/Name')) {
        put(prefix, value);
      }
      if (path === base + '/PartyIdentification/ID' || path === base + '/EndpointID' ||
        path === base + '/PartyLegalEntity/CompanyID') {
        if (scheme === '0199' || scheme === 'LEI') put(prefix + '_lei', value.toUpperCase());
        else if (scheme === 'VAT') put(base === supplier ? 'vat_id' : 'payee_vat_id', value.toUpperCase());
        else if (path.endsWith('/CompanyID')) put(base === supplier ? 'registered_as' : 'payee_registration', value);
      }
    }
  });
  parser.write(xml).close();
  const parsed = invoice.safeParse({ ...Object.fromEntries(fields), separate_payee: seen.has(payee) });
  if (!parsed.success) fail('Check invoice field: ' + parsed.error.issues[0]!.path.join('.'));
  return parsed.data!;
}

export const invoiceXml = z.string().min(1).max(65536).transform((xml, ctx) => {
  try { return readHeader(xml); }
  catch (error) {
    ctx.addIssue({ code: 'custom', message: error instanceof Error && error.message.length < 110 ? error.message : 'Invalid redacted UBL header.' });
    return z.NEVER;
  }
}).describe('Redacted UBL 2 Invoice header for identity only. Remove accounts, people, contacts and attachments. Use LEI schemeID 0199. Non-380 documents or nonpositive PayableAmount are held.');

export function invoiceChecks(header: z.infer<typeof invoice>, claimed: { payee_name: string; lei?: string; vat_id?: string },
  entity: { registered_as?: string; legal_name: string; parent?: { lei: string; legal_name: string } } | undefined, now: string) {
  const reasons: string[] = [];
  const same = (a: string, b: string) => normName(a) === normName(b);
  if (header.issue_date > now) reasons.push('FUTURE_INVOICE');
  if (header.type_code && header.type_code !== '380') reasons.push('UNSUPPORTED_INVOICE_TYPE');
  if (header.positive_payable === false) reasons.push('NONPOSITIVE_PAYABLE');
  if (header.seller_lei && (!validLei(header.seller_lei) || header.seller_lei !== claimed.lei)) reasons.push('SELLER_LEI_CONFLICT');
  if (header.vat_id && header.vat_id !== claimed.vat_id) reasons.push('SELLER_VAT_CONFLICT');
  if (claimed.vat_id && !header.vat_id) reasons.push('MISSING_INVOICE_VAT');
  // A VIES receipt identifies the queried VAT only. Multiple registrations
  // can belong to one entity, so a mismatch alone cannot establish assignment.
  if (header.payee_vat_id && !header.vat_id) reasons.push('VAT_PAYEE_UNLINKED');
  else if (header.payee_vat_id && header.payee_vat_id !== header.vat_id) reasons.push('VAT_PAYEE_CONFLICT');
  if (entity && !same(header.seller, entity.legal_name)) reasons.push('SELLER_LEGAL_NAME_CONFLICT');
  if (header.registered_as && header.registered_as !== entity?.registered_as) {
    reasons.push(entity?.registered_as ? 'REGISTRATION_ID_CONFLICT' : 'REGISTRATION_ID_UNVERIFIED');
  }
  if (!header.seller_lei && !header.registered_as) reasons.push('MISSING_SELLER_IDENTIFIER');
  if (header.separate_payee && !header.payee) reasons.push('MISSING_PAYEE_NAME');
  if (header.separate_payee && !header.payee_lei && !header.payee_registration) reasons.push('MISSING_PAYEE_IDENTIFIER');
  if (header.payee_lei && (header.payee_lei !== claimed.lei || !validLei(header.payee_lei))) {
    reasons.push(header.payee_lei === entity?.parent?.lei ? 'PARENT_AS_PAYEE' : 'PAYEE_LEI_CONFLICT');
  }
  if (header.payee_registration && header.payee_registration !== entity?.registered_as) reasons.push('PAYEE_REGISTRATION_CONFLICT');
  if (header.payee && !same(header.payee, header.seller)) reasons.push('THIRD_PARTY_PAYEE');
  if (header.account_name && !same(header.account_name, header.payee ?? header.seller)) reasons.push('ACCOUNT_NAME_CONFLICT');
  if (!same(header.payee ?? header.seller, claimed.payee_name)) reasons.push('PAYEE_FILE_CONFLICT');
  return reasons;
}
