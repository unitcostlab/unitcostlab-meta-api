import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { loadConfig } from '../src/config.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { citation } from '../src/products/wave1/citation.js';
import { kyb, fetchKybEvidence } from '../src/products/wave1/kyb.js';
import { SanctionsStore, type SanctionsSnapshotFile } from '../src/tools/china-supplier-audit/sanctions-store.js';

const utc = new Date(Date.now()).toISOString().slice(0, 10);
const blocked = 'Old Embassy Distribution GmbH';
const sources: SanctionsSnapshotFile = {
  version: 'fixture', synced_at: new Date(Date.now()).toISOString(),
  sources: [{ name: 'OFAC', url: 'https://example.org', count: 1, as_of: utc }, { name: 'DHS', url: 'https://example.org', count: 1, as_of: utc }],
  entries: (['OFAC_SDN', 'DHS_UFLPA'] as const).map((list, i) => ({
    id: 'fixture-' + i, list, name: i ? 'Other Disconnected Company' : blocked, aliases: [],
    effective_date: null, remarks_short: '', program: 'TEST',
  })),
};
const defaults = loadConfig();
const runtime = createAppRuntime({ configOverrides: {
  ledgerDbPath: ':memory:', htsDbPath: ':memory:',
  auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
  x402: { ...defaults.x402, enabled: false }, rateLimit: { ...defaults.rateLimit, maxHits: 180 },
} });
after(() => runtime.close());
runtime.sanctionsStore = new SanctionsStore(sources);
assert.equal(runtime.config.ledgerDbPath, ':memory:');
assert.equal(runtime.config.htsDbPath, ':memory:');
const { rawKey } = runtime.creditLedger.createAccount({ label: 'g10-in-memory', initialCredits: 1500 });
const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
const app = createHttpApp(runtime);
async function post(product: typeof citation | typeof kyb, input: unknown, status = 200, requestId?: string) {
  const before = balance();
  const response = await app.request(product.catalog.routePath, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + rawKey,
      ...(requestId && { 'idempotency-key': requestId }) },
    body: JSON.stringify(input),
  });
  const body = await response.text();
  assert.equal(response.status, status, body.slice(0, 500));
  assert.equal(balance(), before - (status === 200 ? product.creditsPerCall : 0));
  if (status === 200) {
    assert.equal(response.headers.get('x-upstream-cost-usd'), '0.000000');
    assert.ok(Buffer.byteLength(body) <= 3072, 'bytes ' + Buffer.byteLength(body));
  }
  return JSON.parse(body) as unknown;
}
const publication = async (input: unknown) => citation.outputSchema.parse(await post(citation, input));
const payment = async (input: unknown) => kyb.outputSchema.parse(await post(kyb, input));
const original = '10.1234/original', notice = '10.1234/notice', preprint = '10.1234/early';
const date = (year: number) => ({ 'date-parts': [[year, 1, 12]] });
const article = (DOI: string) => ({ DOI, title: ['Article'], published: date(2020) });
const withdrawn = { ...article(original), 'updated-by': [{ type: 'retraction', DOI: notice, updated: date(2023) }] };
const announcement = (target = original, year = 2023) => ({
  DOI: notice, title: ['Retraction'], published: date(year), 'update-to': [{ type: 'retraction', DOI: target }],
});
const early = { ...article(preprint), relation: { 'is-preprint-of': [{ 'id-type': 'doi', id: original }] } };
function replay(rows: object[], status = true, observed_on = utc) {
  return { works: [{ doi: original }], registry_snapshot: {
    observed_on, crossref: rows.map(message => ({ message })),
    openalex: [{ doi: 'https://doi.org/' + original, is_retracted: status }],
  } };
}

test('#23 REST reciprocal dated notice excludes support only for the target, not a notice, conflict or expired snapshot', async () => {
  const input = replay([withdrawn, announcement(), article('10.1234/other')]);
  const result = await publication(input);
  assert.deepEqual(result.publication.exclude_as_support, [0]);
  assert.deepEqual(result.publication.hold, []);
  assert.equal(result.publication.checks[0]!.notice_doi, notice);
  assert.equal(result.publication.checks[0]!.notice_date, '2023-01-12');
  const control = await publication(replay([announcement(), { ...article('10.1234/other'), 'updated-by': [null] }, withdrawn]));
  assert.deepEqual(control.publication, result.publication);
  for (const [payload, gap] of [
    [replay([withdrawn]), 'GET_NOTICE'],
    [replay([withdrawn, announcement(preprint)]), 'NOTICE_TARGET_MISMATCH'],
    [replay([withdrawn, announcement(original, 2017)]), 'NOTICE_DATE_CONFLICT'],
    [replay([withdrawn, announcement()], false), 'REGISTRY_CONFLICT'],
    [replay([withdrawn, announcement()], true, '2000-01-01'), 'STALE_OR_FUTURE_SNAPSHOT'],
    [replay([withdrawn, announcement()], true, '2099-01-01'), 'STALE_OR_FUTURE_SNAPSHOT'],
    [replay([withdrawn, { ...announcement(), 'updated-by': [{ type: 'correction' }] }]), 'NOTICE_STATUS_CONFLICT'],
  ] as const) {
    const out = await publication(payload);
    assert.deepEqual(out.publication.exclude_as_support, []);
    assert.deepEqual(out.publication.hold, [0]);
    assert.ok(out.publication.checks[0]!.gaps.includes(gap), gap);
  }
  const challenged = replay([withdrawn, announcement()]);
  challenged.registry_snapshot.openalex.push({ doi: notice, is_retracted: true });
  const disputed = await publication(challenged);
  assert.ok(disputed.publication.checks[0]!.gaps.includes('NOTICE_STATUS_CONFLICT'));
  assert.deepEqual(disputed.publication.exclude_as_support, []);
  const citedNotice = await publication({ ...input, works: [{ doi: notice }] });
  assert.equal(citedNotice.decision.action, 'CHECK_NOTICE');
  assert.equal(citedNotice.publication.checks[0]!.target_doi, original);
  assert.deepEqual(citedNotice.publication.exclude_as_support, []);
  await post(citation, replay([withdrawn, withdrawn]), 400);
});

test('#23 live REST follows the published counterpart and its exact notice without inheriting the verdict, bounded to five requests', async () => {
  const calls: string[] = [];
  let broken = false;
  runtime.citationRegistryFetcher = async url => {
    calls.push(decodeURIComponent(url));
    const message = url.endsWith(encodeURIComponent(original)) ? withdrawn :
      url.endsWith(encodeURIComponent(notice)) ? announcement(broken ? preprint : original) : early;
    const data = url.includes('crossref') ? { message } : url.includes('openalex') ? { doi: preprint, is_retracted: false } :
      { resultList: { result: [{ doi: preprint, pubType: 'Preprint' }] } };
    return { ok: true, status: 200, finalUrl: url, bodyText: JSON.stringify(data), contentType: 'application/json', truncated: false };
  };
  const input = { works: [{ doi: preprint, endpoint: 'private-marker' }], live: true };
  const result = await publication(input);
  assert.equal(calls.length, 5);
  assert.ok(calls.every(url => !url.includes('private-marker')));
  assert.equal(result.citations[0]!.verdict, 'NO_FLAG_SEEN');
  assert.deepEqual(result.decision.linked_to_flag, [0]);
  assert.deepEqual(result.publication.hold, [0]);
  assert.equal(result.publication.checks[0]!.related_doi, original);
  assert.equal(result.publication.checks[0]!.notice_doi, notice);
  broken = true;
  const conflict = await publication(input);
  assert.equal(conflict.publication.checks[0]!.action, 'RESOLVE_CONFLICT');
  runtime.citationRegistryFetcher = async () => { throw new Error('simulated failure'); };
  await post(citation, input, 503);
  runtime.citationRegistryFetcher = undefined;
});

test('#23 REST damaged Crossref updates stop publication; trial evidence merges exact DOIs, never unequal endpoints', async () => {
  const clean = await publication(replay([article(original)], false));
  assert.equal(clean.decision.action, 'NO_FLAG_SEEN');
  for (const message of [
    { ...article(original), 'updated-by': { type: 'retraction' } },
    { ...article(original), 'update-to': [{ type: 'correction', DOI: notice }] },
    { ...article(original), 'updated-by': [{ type: 'partial_retraction', DOI: notice }] },
  ]) {
    const out = await publication(replay([message, announcement()], false));
    assert.notEqual(out.decision.action, 'NO_FLAG_SEEN');
    assert.deepEqual(out.publication.hold, [0]);
  }
  const trial = { 'clinical-trial-number': [{ 'clinical-trial-number': 'NCT00123456' }] };
  const work = { doi: original, endpoint: 'primary' };
  const input = { ...replay([{ ...article(original), ...trial }, { ...article(preprint), ...trial }], false),
    works: [work, { ...work, doi: 'https://doi.org/' + original }, { doi: preprint, endpoint: 'secondary' }] };
  const out = await publication(input);
  assert.deepEqual(out.publication.duplicate_rows, [1]);
  assert.deepEqual(out.shared_trials[0]!.endpoints, ['primary', 'secondary']);
  assert.ok(out.publication.checks[0]!.gaps.includes('RETAIN_SEPARATE_ENDPOINTS'));
  const conflict = await publication({ ...input, works: [{ ...work, trial_id: 'NCT99999999' }, input.works[2]] });
  assert.equal(conflict.shared_trials.length, 0);
  assert.ok(conflict.publication.checks.some(c => c.gaps.includes('TRIAL_CONFLICT')));
});

test('#23 REST 100 cited DOIs retain the final priority reference and all hold indexes inside 3 KiB', async () => {
  const works = Array.from({ length: 100 }, (_, i) => ({ doi: '10.1234/' + 'a'.repeat(140) + i }));
  const registry_records = works.map(({ doi }, i) => ({ doi, source: 'crossref', signal: i === 99 ? 'RETRACTED' : 'NO_FLAG' }));
  const result = await publication({ works, registry_records });
  assert.equal(result.detail_subset!.total, 100);
  assert.equal(result.citations[result.decision.citation_index!]!.doi, works[99]!.doi);
  assert.equal(result.publication.hold.length, 100);
  assert.equal(result.publication.checks[0]!.index, 99);
  await post(citation, { works: [...works, works[0]] }, 400);
  await post(citation, { works: works.slice(0, 11), live: true }, 400);
});

// Synthetic receipts. These relationships and names are not assertions about real LEIs.
const seller = 'Illustration Press GmbH', child = '5493001KJTIIGC8Y1R12', parent = 'HWUPKR0MPOU8FGXBT394';
const vat = 'DE000000003';
const invoice = (payeeLei = child, issue = '2024-01-01', legalName = seller) => `
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
 xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
 xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
 <cbc:IssueDate>${issue}</cbc:IssueDate>
 <cac:AccountingSupplierParty><cac:Party>
  <cac:PartyIdentification><cbc:ID schemeID="0199">${child}</cbc:ID></cac:PartyIdentification>
  <cac:PartyLegalEntity><cbc:RegistrationName>${legalName}</cbc:RegistrationName><cbc:CompanyID>01234567</cbc:CompanyID></cac:PartyLegalEntity>
  <cac:PartyTaxScheme><cbc:CompanyID>${vat}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>
 </cac:Party></cac:AccountingSupplierParty>
 <cac:PayeeParty>
  <cac:PartyName><cbc:Name>${legalName}</cbc:Name></cac:PartyName>
  <cac:PartyIdentification><cbc:ID schemeID="0199">${payeeLei}</cbc:ID></cac:PartyIdentification>
 </cac:PayeeParty>
</Invoice>`;
const receipt = (id: string, company: string, previous?: string) => ({
  meta: { goldenCopy: { publishDate: utc } },
  data: { id, type: 'lei-records', attributes: {
    lei: id, entity: { legalName: { name: company }, status: 'ACTIVE', registeredAs: id === child ? '01234567' : '08888888',
      jurisdiction: 'GB', otherNames: previous ? [{ type: 'PREVIOUS_LEGAL_NAME', name: previous }] : [] },
    registration: { status: 'ISSUED', nextRenewalDate: '2090-01-01T00:00:00Z' } },
    ...(id === child && { relationships: { 'direct-parent': { data: { id: parent } } } }),
  },
});
const packet = () => ({
  observed_on: utc, gleif: receipt(child, seller), direct_parent: receipt(parent, 'Example Parent AG'),
  vies: { countryCode: 'DE', originalVatNumber: vat.slice(2), vatNumber: vat.slice(2), isValid: true,
    userError: 'VALID', name: seller, requestDate: utc },
});
const checkInvoice = (p: object = packet(), xml = invoice()) =>
  ({ invoice_xml: xml, registry_packet: JSON.stringify(p), expected_parent_lei: parent });

const taxScheme = (value: string, scheme = 'VAT') =>
  '<cac:PartyTaxScheme><cbc:CompanyID>' + value + '</cbc:CompanyID><cac:TaxScheme><cbc:ID>' +
  scheme + '</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>';
const withPayee = (fields: string, xml = invoice()) => xml.replace('</cac:PayeeParty>', fields + '</cac:PayeeParty>');

test('#25 V1948 a different payee VAT pauses the invoice without assuming a third party or reusing the seller VIES receipt', async () => {
  const other = 'DE000000009';
  const conflict = withPayee(taxScheme(other));
  const out = await payment(checkInvoice(packet(), conflict));
  assert.equal(out.payment_review.action, 'HOLD');
  assert.equal(out.decision.action, 'CHECK_VAT_HOLDER');
  assert.equal(out.decision.parent_check, 'ID_MATCH');
  assert.equal(out.lei_status, 'NAME_MATCH');
  assert.equal(out.vat_status, 'VALID_NAME_MATCH');
  assert.deepEqual(out.review_reasons, ['VAT_PAYEE_CONFLICT']);
  assert.ok(out.payment_review.requires.includes('RECONCILE_PAYEE_AND_SELLER_VAT'));
  assert.ok(!out.payment_review.requires.includes('GET_SIGNED_ASSIGNMENT_AND_CALL_VENDOR_ON_FILE'));
  for (const fields of ['', taxScheme(vat), taxScheme(vat.toLowerCase(), 'vat'), taxScheme('9999999', 'TAX') + taxScheme(vat)]) {
    const clean = await payment(checkInvoice(packet(), withPayee(fields)));
    assert.equal(clean.payment_review.action, 'INDEPENDENT_ACCOUNT_CHECK');
    assert.deepEqual(clean.review_reasons, []);
  }
  const noVat = { ...packet(), vies: undefined };
  const unconfirmed = await payment(checkInvoice(noVat, withPayee(taxScheme(vat))));
  assert.equal(unconfirmed.payment_review.action, 'HOLD');
  assert.ok(unconfirmed.review_reasons.includes('VAT_UNVERIFIED'));
  const noSeller = await payment(checkInvoice(noVat, conflict.replace(taxScheme(vat), '')));
  assert.equal(noSeller.payment_review.action, 'HOLD');
  assert.equal(noSeller.decision.action, 'CHECK_VAT_HOLDER');
  assert.ok(noSeller.review_reasons.includes('VAT_PAYEE_UNLINKED'));
  // A second independent conflict still requires assignment evidence.
  const redirect = await payment(checkInvoice(packet(), withPayee(taxScheme(other), invoice(parent))));
  assert.equal(redirect.decision.action, 'HOLD_PAYEE_CHANGE');
  assert.ok(redirect.payment_review.requires.includes('RECONCILE_PAYEE_AND_SELLER_VAT'));
  assert.ok(redirect.payment_review.requires.includes('GET_SIGNED_ASSIGNMENT_AND_CALL_VENDOR_ON_FILE'));
  const live = kyb.inputSchema.parse({ invoice_xml: conflict, live: true });
  assert.equal(live.vat_id, vat);
  const urls: string[] = [];
  const data = packet();
  await fetchKybEvidence(live, async url => {
    urls.push(url);
    return { status: 'FOUND', data: url.includes('/vies/') ? data.vies : url.endsWith('/direct-parent') ? data.direct_parent : data.gleif };
  });
  assert.equal(urls.length, 3);
  assert.equal(urls.filter(url => url.includes('/vies/')).length, 1);
  assert.ok(urls.some(url => url.endsWith('/ms/DE/vat/000000003')));
  assert.ok(!urls.some(url => url.includes('000000009')));
});

test('#25 conflicting VAT and LEI in other explicit UBL identifiers cannot bypass the two party comparison', async () => {
  const explicit = '<cac:PartyIdentification><cbc:ID schemeID="VAT">DE000000009</cbc:ID></cac:PartyIdentification>';
  for (const field of [explicit, '<cbc:EndpointID schemeID="VAT">DE000000009</cbc:EndpointID>',
    '<cac:PartyLegalEntity><cbc:CompanyID schemeID="VAT">DE000000009</cbc:CompanyID></cac:PartyLegalEntity>']) {
    const out = await payment(checkInvoice(packet(), withPayee(field)));
    assert.deepEqual(out.review_reasons, ['VAT_PAYEE_CONFLICT']);
    assert.equal(out.payment_review.action, 'HOLD');
  }
  const same = withPayee(explicit.replace('DE000000009', vat) + taxScheme(vat));
  assert.equal((await payment(checkInvoice(packet(), same))).payment_review.action, 'INDEPENDENT_ACCOUNT_CHECK');
  for (const field of [taxScheme(vat) + taxScheme('DE000000009'), taxScheme(vat) + explicit, taxScheme(''),
    taxScheme(vat).replace('<cbc:ID>VAT</cbc:ID>', ''), taxScheme(vat).replace('</cbc:ID>', '</cbc:ID><cbc:ID>TAX</cbc:ID>'),
    '<cbc:EndpointID schemeID="lei">' + parent + '</cbc:EndpointID>']) {
    await post(kyb, checkInvoice(packet(), withPayee(field)), 400);
  }
});

test('#25 REST identical names and a valid VAT cannot clear an invoice redirect to the verified direct parent', async () => {
  const clean = await payment(checkInvoice());
  assert.equal(clean.lei, child);
  assert.equal(clean.decision.parent_check, 'ID_MATCH');
  assert.equal(clean.payment_review.action, 'INDEPENDENT_ACCOUNT_CHECK');
  assert.deepEqual(clean.payment_review.requires, ['CONFIRM_ACCOUNT_VIA_INDEPENDENT_CHANNEL']);
  const changed = await payment(checkInvoice(packet(), invoice(parent)));
  assert.equal(changed.payment_review.action, 'HOLD');
  assert.equal(changed.lei_status, 'NAME_MATCH');
  assert.equal(changed.vat_status, 'VALID_NAME_MATCH');
  assert.equal(changed.decision.parent_check, 'ID_MATCH');
  assert.equal(changed.decision.action, 'HOLD_PAYEE_CHANGE');
  assert.deepEqual(changed.review_reasons, ['PARENT_AS_PAYEE']);
  assert.ok(changed.payment_review.requires.includes('GET_SIGNED_ASSIGNMENT_AND_CALL_VENDOR_ON_FILE'));
  const control = invoice().replace('</Invoice>', '<cbc:Note>Unrelated</cbc:Note></Invoice>');
  assert.deepEqual((await payment(checkInvoice(packet(), control))).decision, clean.decision);
  const mismatch = await payment(checkInvoice(packet(), invoice().replace('01234567', '10000000')));
  assert.ok(mismatch.review_reasons.includes('REGISTRATION_ID_CONFLICT'));
  assert.equal(mismatch.payment_review.registered_as, '01234567');
  assert.equal(mismatch.payment_review.invoice_registration, '10000000');
  const missing = await payment(checkInvoice({ ...packet(), vies: undefined }));
  assert.equal(missing.decision.action, 'CHECK_VAT_HOLDER');
  assert.equal(missing.payment_review.action, 'HOLD');
  const hidden = await payment(checkInvoice({ ...packet(), vies: { ...packet().vies, name: '---' } }));
  assert.equal(hidden.vat_status, 'VALID_NAME_UNAVAILABLE');
  assert.equal(hidden.payment_review.action, 'HOLD');
});

test('#25 REST dates, edge direction, cyclic and contradictory LEIs and a sanctioned parent alias stop the check', async () => {
  const expired = packet();
  expired.gleif.data.attributes.registration.nextRenewalDate = '2022-01-01';
  const expiredResult = await payment(checkInvoice(expired));
  assert.equal(expiredResult.decision.action, 'VERIFY_ENTITY');
  assert.ok(expiredResult.review_reasons.includes('LEI_RENEWAL_DUE'));
  for (const record of [
    { ...packet(), observed_on: '2099-01-01' },
    { ...packet(), direct_parent: undefined },
    { ...packet(), vies: { ...packet().vies, requestDate: '2020-01-01' } },
  ]) assert.equal((await payment(checkInvoice(record))).payment_review.action, 'HOLD');
  const badParent = packet();
  badParent.gleif.data.relationships!['direct-parent'].data.id = child;
  assert.equal((await payment(checkInvoice(badParent))).decision.parent_check, 'UNVERIFIED');
  const banned = await payment(checkInvoice({ ...packet(), direct_parent: receipt(parent, 'Example Parent AG', blocked) }));
  assert.equal(banned.decision.action, 'ESCALATE_SANCTIONS');
  assert.ok(banned.sanctions.names_screened.includes(blocked));
  assert.equal(banned.sanctions.matches[0]!.id, 'fixture-0');
  const row = { lei: child, legal_name: seller, registration_status: 'ISSUED', status: 'ACTIVE',
    as_of: utc, next_renewal: '2099-01-01', parent: { lei: parent, legal_name: 'Example Parent AG' } };
  const other = { ...row, lei: parent, legal_name: 'Other AG', parent: { lei: child, legal_name: seller } };
  const evidence = { payee_name: seller, lei: child, expected_parent_lei: parent };
  for (const gleif_records of [[row, other], [other, row]]) {
    const result = await payment({ ...evidence, gleif_records });
    assert.equal(result.decision.action, 'VERIFY_PARENT');
    assert.equal(result.decision.parent_check, 'UNVERIFIED');
    assert.ok(result.review_reasons.includes('PARENT_CYCLE'));
    assert.ok(result.review_reasons.includes('PARENT_NAME_CONFLICT'));
  }
  const wrong = await payment({ ...evidence, gleif_records: [{ ...row, parent: { ...row.parent, relation: 'ULTIMATE' } }] });
  assert.ok(wrong.review_reasons.includes('PARENT_WRONG_EDGE'));
  assert.ok(!wrong.sanctions.names_screened.includes('Example Parent AG'));
  const unrelated = { ...row, lei: '000000EXAMPLELOOM101', legal_name: blocked, parent: undefined };
  assert.deepEqual((await payment({ ...evidence, gleif_records: [row, unrelated] })).sanctions.matches, []);
});

test('#25 REST an old invoice name is tested on its issue day against the exact Companies House profile', async () => {
  const old = 'Former Illustration Press Ltd';
  const profile = { company_number: '01234567', company_name: seller, company_status: 'active',
    previous_company_names: [{ name: old, effective_from: '2020-01-01', ceased_on: '2024-06-01' }] };
  const input = { ...checkInvoice(), uk_company_number: profile.company_number,
    companies_house_profile: { observed_on: utc, profile } };
  const inspect = (issued: string) => payment({ ...input, invoice_xml: invoice(child, issued, old) });
  const validThen = await inspect('2024-05-31');
  assert.equal(validThen.payment_review.invoice_name_at_issue, 'FORMER_AT_ISSUE');
  assert.ok(validThen.payment_review.requires.includes('CONFIRM_RENAME_WITH_CURRENT_PAYEE'));
  assert.ok(!validThen.payment_review.requires.some(r => r.startsWith('REISSUE')));
  const expired = await inspect('2024-06-01');
  assert.equal(expired.payment_review.invoice_name_at_issue, 'EXPIRED_AT_ISSUE');
  assert.ok(expired.payment_review.requires.includes('REISSUE_UNDER_CURRENT_NAME'));
  const mismatch = await payment({ ...input, uk_company_number: '01234568' });
  assert.equal(mismatch.uk_status, 'ID_MISMATCH');
  assert.equal(mismatch.payment_review.invoice_name_at_issue, undefined);
});

test('#25 three bounded lookup URLs use only extracted identifiers; outages, malformed packets, duplicate roles and oversized inputs fail closed', async () => {
  const request = kyb.inputSchema.parse({ invoice_xml: invoice(), live: true });
  const urls: string[] = [];
  const data = packet();
  const result = await fetchKybEvidence(request, async url => {
    urls.push(url);
    return { status: 'FOUND', data: url.includes('/vies/') ? data.vies : url.endsWith('/direct-parent') ? data.direct_parent : data.gleif };
  });
  assert.deepEqual(urls, [
    'https://api.gleif.org/api/v1/lei-records/' + child,
    'https://api.gleif.org/api/v1/lei-records/' + child + '/direct-parent',
    'https://ec.europa.eu/taxation_customs/vies/rest-api/ms/DE/vat/000000003',
  ]);
  assert.equal(result.gleif_records[0]!.next_renewal, '2090-01-01');
  await assert.rejects(fetchKybEvidence(request, async () => ({ status: 'UNAVAILABLE', data: null })), { httpStatus: 503 });
  for (const xml of [
    invoice().replace('</Invoice>', '<cac:PayeeParty/></Invoice>'),
    invoice().replace('</Invoice>', '<cac:PaymentMeans><cac:PayeeFinancialAccount><cbc:ID>REDACT</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans></Invoice>'),
    '<!DOCTYPE Invoice>' + invoice(), 'x'.repeat(65537),
  ]) await post(kyb, checkInvoice(data, xml), 400);
  await post(kyb, { ...checkInvoice(), registry_packet: '{' }, 400);
  await post(kyb, checkInvoice({ ...packet(), vies: { ...packet().vies, countryCode: 'IT' } }), 400);
  await post(kyb, checkInvoice({ ...packet(), gleif: receipt(parent, seller) }), 400);
  await post(kyb, { ...checkInvoice(), registry_packet: ' '.repeat(96 * 1024 + 1) }, 400);
  const key = 'g10-retry-after-refresh';
  runtime.sanctionsStore = new SanctionsStore({ ...sources, synced_at: '2099-01-01T00:00:00Z' });
  try { await post(kyb, checkInvoice(), 503, key); } finally { runtime.sanctionsStore = new SanctionsStore(sources); }
  await post(kyb, checkInvoice(), 200, key);
  await post(kyb, checkInvoice(), 409, key);
});

test('#25 REST complete alias set is screened before packing a long report', async () => {
  const aliases = Array.from({ length: 40 }, (_, i) => 'Example' + 'x'.repeat(140) + i);
  aliases[39] = blocked;
  const result = await payment({ payee_name: seller, lei: child, gleif_records: [
    { lei: child, legal_name: seller, status: 'ACTIVE', registration_status: 'ISSUED', other_names: aliases },
  ] });
  assert.equal(result.decision.action, 'ESCALATE_SANCTIONS');
  assert.equal(result.payment_review.action, 'HOLD');
  assert.equal(result.payment_review.omitted_names, 41);
  assert.equal(result.sanctions.matches[0]!.id, 'fixture-0');
});

test('#23 REST incomplete PMC page, changed relationship direction and cyclic submitted versions remain held', async () => {
  const data = replay([early, { ...article(original), relation: { 'is-preprint-of': [{ 'id-type': 'doi', id: preprint }] } }], false);
  const conflict = await publication(data);
  assert.ok(conflict.publication.checks[0]!.gaps.includes('VERSION_DIRECTION_CONFLICT'));
  const base = replay([article(original)], false);
  const incomplete = await publication({ ...base, registry_snapshot: { ...base.registry_snapshot,
    europepmc: { hitCount: 2, resultList: { result: [{ doi: original, pubType: 'Article' }] } },
  } });
  assert.ok(incomplete.publication.checks[0]!.gaps.includes('INCOMPLETE_PMC_PAGE'));
  const cyclic = await publication({ ...base,
    works: [{ doi: original, version_of: preprint }, { doi: preprint, version_of: original }] });
  assert.ok(cyclic.publication.checks.every(c => c.gaps.includes('VERSION_CYCLE')));
});

const proofClock = Date.parse('2026-12-20T08:00:00Z');
const instantAt = (seconds: number) => new Date(proofClock + 1000 * seconds).toISOString();
const alternative = '10.1234/replication';
const quoteText = 'The primary outcome changed by six units in the prespecified cohort.';
function jats(section: string, callout: string, refs: Record<string, string>, statement = 'The reported estimate changed.') {
  const references = Object.entries(refs).map(([id, idDoi]) =>
    '<ref id="' + id + '"><element-citation><article-title>Article</article-title><pub-id pub-id-type="doi">' +
    idDoi + '</pub-id></element-citation></ref>').join('');
  return '<article><front><article-meta><article-id pub-id-type="publisher-id">paper-42</article-id></article-meta></front>' +
    '<body><sec><title>' + section + '</title><p id="P7">' + statement + '<xref ref-type="bibr" rid="' + callout +
    '">[1]</xref></p></sec></body><back><ref-list>' + references + '</ref-list></back></article>';
}
function printJob(current: string, previous?: string, abstract?: string) {
  return {
    works: { jats_xml: current, proof_at: instantAt(-120), lock_at: instantAt(3600),
      ...(previous && { previous_jats_xml: previous, previous_proof_at: instantAt(-7200) }) },
    registry_snapshot: {
      observed_on: instantAt(-60),
      crossref: [withdrawn, announcement(), { ...article(alternative), abstract }].map(message => ({ message })),
      openalex: [{ doi: original, is_retracted: true }, { doi: alternative, is_retracted: false }],
    },
  };
}

test('#23 REST same withdrawal in background versus sole support, then audit the minimum edit on actual revised JATS bytes', async t => {
  t.mock.method(Date, 'now', () => proofClock);
  const intro = jats('Background', 'r1', { r1: original });
  const sole = jats('Results', 'r1', { r1: original });
  const background = (await publication(printJob(intro))).press_gate!;
  assert.equal(background.action, 'FIX_BACKGROUND_CITATIONS');
  assert.equal(background.handoff_allowed, false);
  assert.equal(background.first_affected?.role, 'BACKGROUND');
  const before = (await publication(printJob(sole))).press_gate!;
  assert.equal(before.action, 'HOLD_PUBLICATION');
  assert.equal(before.current.replace_refs, 1);
  assert.equal(before.current.sole_basis_lost, 1);
  assert.equal(before.handoff_allowed, false);
  assert.equal(before.remaining_seconds, 3600);
  assert.deepEqual(before.first_affected, { callout: 1, ref: 'r1', paragraph: 'P7', doi_index: 0, role: 'SUPPORT' });
  const changed = (await publication(printJob(intro.replace(original, alternative), intro))).press_gate!;
  assert.equal(changed.action, 'CLEAR_CITATION_GATE');
  assert.equal(changed.handoff_allowed, true);
  assert.equal(changed.changed_refs, 1);
  assert.equal(changed.previous?.replace_refs, 1);
  assert.equal(changed.current.replace_refs, 0);
  assert.equal(changed.previous_sha256, background.proof_sha256);
  assert.notEqual(changed.proof_sha256, background.proof_sha256);
  const unsupported = (await publication(printJob(sole.replace(original, alternative), sole))).press_gate!;
  assert.equal(unsupported.action, 'HOLD_PUBLICATION');
  assert.ok(unsupported.reasons.includes('SUBSTITUTE_SUPPORT_UNVERIFIED'));
  const joint = jats('Results', 'r1 r2', { r1: original, r2: alternative });
  const retained = (await publication(printJob(jats('Results', 'r2', { r2: alternative }), joint))).press_gate!;
  assert.equal(retained.action, 'CLEAR_CITATION_GATE');
  assert.equal(retained.previous?.sole_basis_lost, 0);
  assert.equal(retained.previous?.replace_refs, 1);
  assert.equal(retained.changed_refs, 1);
});

test('#23 REST literal replacement requires the exact independent abstract, identity and unchanged claim; deleting an anchor is not a fix', async t => {
  t.mock.method(Date, 'now', () => proofClock);
  const prior = jats('Results', 'r1', { r1: original }, '“' + quoteText + '”');
  const corrected = prior.replace(original, alternative);
  const clean = await publication(printJob(corrected, prior, quoteText));
  assert.equal(clean.press_gate!.action, 'CLEAR_CITATION_GATE');
  assert.equal(clean.press_gate!.verified_replacements, 1);
  assert.doesNotMatch(JSON.stringify(clean), /prespecified|paper-42|element-citation/);
  const tasks = [
    [printJob(corrected, prior, quoteText.replace('six', 'seven')), 'SUBSTITUTE_SUPPORT_UNVERIFIED'],
    [printJob(corrected.replace('paper-42', 'paper-99'), prior, quoteText), 'WRONG_MANUSCRIPT'],
    [printJob(corrected.replace('six units', 'six percentage points'), prior, quoteText), 'REVIEW_CHANGED_CLAIMS'],
    [printJob(corrected.replace('>Article<', '>Other title<'), prior, quoteText), 'VERIFY_REFERENCE_TITLE'],
    [printJob(corrected.replace(/<xref.+?<\/xref>/, ''), prior, quoteText), 'NO_LINKED_CALLOUTS'],
    [printJob(corrected.replace('rid="r1"', 'rid="missing"'), prior, quoteText), 'DANGLING_CALLOUT'],
  ] as const;
  for (const [job, reason] of tasks) {
    const out = (await publication(job)).press_gate!;
    assert.equal(out.action, 'HOLD_PUBLICATION');
    assert.ok(out.reasons.includes(reason), reason);
  }
});

test('#23 REST press lock, exact observation and post-revision times flip independently, raw evidence required', async t => {
  t.mock.method(Date, 'now', () => proofClock);
  const xml = jats('Introduction', 'r1', { r1: alternative });
  const job = printJob(xml);
  const run = async (proof: object, observed_on = instantAt(-60)) =>
    (await publication({ works: { ...job.works, ...proof }, registry_snapshot: { ...job.registry_snapshot, observed_on } })).press_gate!;
  assert.equal((await run({ lock_at: instantAt(1) })).action, 'CLEAR_CITATION_GATE');
  assert.equal((await run({ lock_at: instantAt(0) })).action, 'LOCK_PASSED_ESCALATE');
  assert.ok((await run({}, instantAt(-121))).reasons.includes('RECHECK_AFTER_REVISION'));
  assert.ok((await run({}, instantAt(1))).reasons.includes('CHECK_OUTSIDE_WINDOW'));
  assert.ok((await run({}, instantAt(-60).slice(0, 10))).reasons.includes('NEED_TIMESTAMPED_REGISTRIES'));
  assert.ok((await run({ lock_at: instantAt(7 * 86400) })).reasons.includes('EVIDENCE_DOES_NOT_COVER_LOCK'));
  assert.equal((await run({ lock_at: instantAt(7 * 86400 - 60) })).action, 'CLEAR_CITATION_GATE');
  await post(citation, { works: job.works, registry_records: [{ doi: alternative, source: 'crossref', signal: 'NO_FLAG' }] }, 400);
  await post(citation, { ...job, works: { ...job.works, jats_xml: '<!DOCTYPE article [<!ENTITY x "placeholder">]>' + xml } }, 400);
  await post(citation, { ...job, works: { ...job.works, jats_xml: xml.replace('</ref-list>', '<ref id="r1"/></ref-list>') } }, 400);
});

test('#23 REST JATS live uses only extracted DOI, applies the clock again after the last response', async t => {
  let now = proofClock;
  t.mock.method(Date, 'now', () => now);
  const job = printJob(jats('Results', 'r1', { r1: alternative }));
  const urls: string[] = [];
  runtime.citationRegistryFetcher = async url => {
    urls.push(decodeURIComponent(url));
    const data = url.includes('crossref') ? { message: article(alternative) } :
      url.includes('openalex') ? { doi: alternative, is_retracted: false } :
        { resultList: { result: [{ doi: alternative, pubType: 'Journal Article' }] } };
    if (urls.length === 6) now += 1000;
    return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: JSON.stringify(data), truncated: false };
  };
  try {
    const input = { works: { ...job.works, lock_at: instantAt(1) }, live: true };
    assert.equal((await publication(input)).press_gate!.action, 'CLEAR_CITATION_GATE');
    assert.equal((await publication(input)).press_gate!.action, 'LOCK_PASSED_ESCALATE');
    assert.equal(urls.length, 6);
    assert.ok(urls.every(url => url.includes(alternative) && !/paper-42|estimate|Results/.test(url)));
  } finally { runtime.citationRegistryFetcher = undefined; }
});

test('#25 exact GLEIF and VIES receipt timestamps cannot be in the future, even on the same UTC date', async t => {
  const timestamp = Date.parse(utc + 'T12:00:00Z');
  t.mock.method(Date, 'now', () => timestamp);
  runtime.sanctionsStore = new SanctionsStore({ ...sources, synced_at: new Date(timestamp).toISOString() });
  try {
    const future = new Date(timestamp + 1000).toISOString();
    for (const [part, reason] of [['gleif', 'LEI_RECEIPT_TIME_CONFLICT'], ['direct_parent', 'PARENT_RECEIPT_TIME_CONFLICT'],
      ['vies', 'VAT_RECEIPT_TIME_CONFLICT']] as const) {
      const raw = packet();
      if (part === 'vies') raw.vies.requestDate = future;
      else raw[part].meta.goldenCopy.publishDate = future;
      const out = await payment(checkInvoice(raw));
      assert.equal(out.payment_review.action, 'HOLD');
      assert.ok(out.review_reasons.includes(reason));
      const live = kyb.inputSchema.parse({ invoice_xml: invoice(), live: true });
      await assert.rejects(fetchKybEvidence(live, async url => ({ status: 'FOUND',
        data: url.includes('/vies/') ? raw.vies : url.endsWith('/direct-parent') ? raw.direct_parent : raw.gleif,
      })), { httpStatus: 503 });
    }
    const p = packet();
    delete p.gleif.data.relationships;
    const bound = { ...p, direct_parent: { ...p.direct_parent, links: { self: 'https://api.gleif.org/api/v1/lei-records/' + child + '/direct-parent' } } };
    assert.equal((await payment(checkInvoice(bound))).payment_review.action, 'INDEPENDENT_ACCOUNT_CHECK');
    bound.direct_parent.links.self = bound.direct_parent.links.self.replace('/direct-parent', '/ultimate-parent');
    assert.ok((await payment(checkInvoice(bound))).review_reasons.includes('PARENT_WRONG_ENDPOINT'));
  } finally { runtime.sanctionsStore = new SanctionsStore(sources); }
});

test('#23 V0817 notice title limits or rescinds a deposit that still says retraction', async () => {
  for (const title of ['Partial Retraction: Figure 3 only', 'Rescission of Retraction: Original article reinstated']) {
    const out = await publication(replay([withdrawn, { ...announcement(), title: [title] }]));
    assert.deepEqual(out.publication.exclude_as_support, []);
    assert.deepEqual(out.publication.hold, [0]);
    assert.ok(out.publication.checks[0]!.gaps.includes('NOTICE_SCOPE_CONFLICT'));
  }
  const normal = await publication(replay([withdrawn, { ...announcement(), title: ['Retraction: Original article'] }]));
  assert.deepEqual(normal.publication.exclude_as_support, [0]);
});

test('#25 V0839 parent response pointing at itself or the child vetoes the apparently matching first edge', async () => {
  for (const id of [child, parent]) {
    const raw = packet();
    raw.direct_parent.data.relationships = { 'direct-parent': { data: { id } } };
    const out = await payment(checkInvoice(raw));
    assert.equal(out.payment_review.action, 'HOLD');
    assert.equal(out.decision.parent_check, 'UNVERIFIED');
    assert.ok(out.review_reasons.includes('PARENT_CYCLE'));
  }
  const control = packet();
  control.direct_parent.data.relationships = { 'direct-parent': { data: { id: '000000EXAMPLELOOM101' } } };
  assert.equal((await payment(checkInvoice(control))).decision.parent_check, 'ID_MATCH');
});

test('#25 source totals do not compensate for a missing entire list, 503 and no debit', async () => {
  runtime.sanctionsStore = new SanctionsStore({ ...sources,
    entries: sources.entries.map(row => ({ ...row, list: 'OFAC_SDN' })) });
  try { await post(kyb, checkInvoice(), 503); }
  finally { runtime.sanctionsStore = new SanctionsStore(sources); }
});

test('#23 live JATS checks one quoted replacement by DOI only and does not mistake a new title for support', async t => {
  t.mock.method(Date, 'now', () => proofClock);
  const old = jats('Results', 'r1', { r1: original }, '“' + quoteText + '”');
  const updated = old.replace('<pub-id pub-id-type="doi">' + original + '</pub-id>',
    '<ext-link ext-link-type="doi" xlink:href="https://doi.org/' + alternative + '">' + alternative + '</ext-link>');
  const urls: string[] = [];
  let mismatch = false;
  runtime.citationRegistryFetcher = async url => {
    urls.push(decodeURIComponent(url));
    const data = url.includes('/works/') ? { message: { ...article(alternative), title: [mismatch ? 'Unrelated paper' : 'Article'], abstract: quoteText } } :
      url.includes('crossref') ? { message: { items: [withdrawn, article(alternative)] } } :
        { resultList: { result: [{ doi: original, isRetracted: 'Y' }, { doi: alternative, pubType: 'Journal Article' }] } };
    return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: JSON.stringify(data), truncated: false };
  };
  try {
    const input = { works: printJob(updated, old).works, live: true };
    const output = await publication(input);
    assert.equal(output.decision.action, 'CLEAR_CITATION_GATE');
    assert.equal(output.press_gate?.verified_replacements, 1);
    assert.equal(urls.length, 3);
    assert.ok(urls.every(url => !/primary|cohort|paper-42|r1|Results/.test(url)));
    mismatch = true;
    assert.equal((await publication(input)).decision.action, 'HOLD_PUBLICATION');
    await post(citation, { ...input, works: { ...input.works, jats_xml: updated.replace('>' + alternative + '<', '>' + original + '<') } }, 400);
    assert.equal(urls.length, 6);
  } finally { runtime.citationRegistryFetcher = undefined; }
});

test('#23 a single bad reference can leave many distinct sole-basis callouts, with a bounded JATS response', async t => {
  t.mock.method(Date, 'now', () => proofClock);
  const xml = jats('Results', 'r1', { r1: original }).replace(/<p id="P7">.+?<\/p>/, (p) =>
    Array.from({ length: 250 }, (_, i) => p.replace('P7', 'P' + i)).join(''));
  const out = await publication(printJob(xml));
  assert.equal(out.press_gate?.current.replace_refs, 1);
  assert.equal(out.press_gate?.current.sole_basis_lost, 250);
  assert.equal(out.press_gate?.first_affected?.paragraph, 'P0');
  assert.equal(out.decision.action, 'HOLD_PUBLICATION');
  await post(citation, printJob(xml.replace('<p id="P0">', '<xref ref-type="bibr" rid="r1"/><p id="P0">')), 400);
});

test('#23 #25 invalid or non-finite offsets are rejected before lookup and billing', async () => {
  const job = printJob(jats('Results', 'r1', { r1: alternative }));
  for (const suffix of ['+99:99', '-12:60', '+14:01']) {
    const bad = '2026-12-20T08:00:00' + suffix;
    for (const key of ['proof_at', 'lock_at', 'previous_proof_at']) {
      await post(citation, { ...job, works: { ...job.works, previous_jats_xml: job.works.jats_xml,
        previous_proof_at: instantAt(-3600), [key]: bad } }, 400);
    }
    await post(citation, { ...job, registry_snapshot: { ...job.registry_snapshot, observed_on: bad } }, 400);
    for (const field of ['vies', 'gleif', 'direct_parent'] as const) {
      const raw = packet();
      if (field === 'vies') raw.vies.requestDate = bad;
      else raw[field].meta.goldenCopy.publishDate = bad;
      await post(kyb, checkInvoice(raw), 400);
    }
    const live = kyb.inputSchema.parse({ invoice_xml: invoice(), live: true });
    const raw = packet();
    raw.gleif.data.attributes.registration.nextRenewalDate = bad;
    await assert.rejects(fetchKybEvidence(live, async url => ({ status: 'FOUND',
      data: url.includes('/vies/') ? raw.vies : url.endsWith('/direct-parent') ? raw.direct_parent : raw.gleif,
    })), { httpStatus: 503 });
  }
});

test('#23 a correction denying retraction or an unrelated title cannot establish a complete withdrawal', async () => {
  for (const title of ['Correction: original article was not retracted', 'Retraction notice: paper is NOT retracted',
    'Editorial clarification', 'Retraction withdrawn', 'Corrigendum to the retraction notice', 'Retraction: only Figure 3',
    'Retraction notice: Article never retracted', 'Retraction of the retraction']) {
    const out = await publication(replay([withdrawn, { ...announcement(), title: [title] }]));
    assert.deepEqual(out.publication.hold, [0]);
    assert.deepEqual(out.publication.exclude_as_support, []);
  }
  for (const title of ['Retraction notice', 'Notice of retraction: Original article', 'Retraction of Original article']) {
    const out = await publication(replay([withdrawn, { ...announcement(), title: [title] }]));
    assert.deepEqual(out.publication.exclude_as_support, [0]);
  }
});

test('#23 contradictory secondary Crossref titles or update labels override the affirmative notice heading', async () => {
  for (const row of [
    { ...announcement(), title: ['Retraction', 'Correction: article never retracted'] },
    { ...announcement(), 'update-to': [{ type: 'retraction', DOI: original, label: 'Article not retracted' }] },
  ]) {
    const result = await publication(replay([withdrawn, row]));
    assert.deepEqual(result.publication.exclude_as_support, []);
    assert.deepEqual(result.publication.hold, [0]);
  }
});

test('#25 a fresh sync cannot rehabilitate a stale OFAC publication; unchanged DHS updates are distinguished from sync time', async () => {
  const snapshot = (dhs?: string, ofac?: string) => new SanctionsStore({ ...sources,
    sources: sources.sources.map(r => ({ ...r, as_of: r.name === 'DHS' ? dhs : ofac })) });
  try {
    runtime.sanctionsStore = snapshot('2024-01-01', '2024-01-01');
    await post(kyb, checkInvoice(), 503);
    runtime.sanctionsStore = snapshot(utc, undefined);
    await post(kyb, checkInvoice(), 503);
    for (const invalid of ['2024-02-31', '2099-01-01', '']) {
      runtime.sanctionsStore = snapshot(invalid, utc);
      await post(kyb, checkInvoice(), 503);
    }
    runtime.sanctionsStore = snapshot(undefined, undefined);
    const missing = await payment(checkInvoice());
    assert.equal(missing.payment_review.action, 'HOLD');
    assert.ok(missing.payment_review.requires.includes('GET_DATED_LIST_PUBLICATIONS'));
    assert.notEqual(missing.decision.action, 'VERIFY_ACCOUNT_SEPARATELY');
    runtime.sanctionsStore = snapshot('2024-01-01', utc);
    const fresh = await payment(checkInvoice());
    assert.equal(fresh.payment_review.action, 'INDEPENDENT_ACCOUNT_CHECK');
    assert.equal(fresh.sanctions.ofac_data_as_of, utc);
    assert.equal(fresh.sanctions.dhs_updated_on, '2024-01-01');
  } finally { runtime.sanctionsStore = new SanctionsStore(sources); }
});

test('#25 a packet capture day cannot replace a VIES query day and an inconsistent LEI link cannot prove lineage', async () => {
  const data = packet();
  const undated = await payment(checkInvoice({ ...data, vies: { ...data.vies, requestDate: undefined } }));
  assert.equal(undated.payment_review.action, 'HOLD');
  assert.equal(undated.payment_review.vat_as_of, undefined);
  assert.ok(undated.payment_review.requires.includes('GET_DATED_VIES'));
  const api = 'https://api.gleif.org/api/v1/lei-records/';
  const wrong = { ...data, gleif: { ...data.gleif, links: { self: api + parent } } };
  const result = await payment(checkInvoice(wrong));
  assert.equal(result.payment_review.action, 'HOLD');
  assert.equal(result.decision.parent_check, 'UNVERIFIED');
  assert.ok(result.review_reasons.includes('LEI_WRONG_ENDPOINT'));
  const live = kyb.inputSchema.parse({ invoice_xml: invoice(), live: true });
  await assert.rejects(fetchKybEvidence(live, async url => ({ status: 'FOUND',
    data: url.includes('/vies/') ? wrong.vies : url.endsWith('/direct-parent') ? wrong.direct_parent : wrong.gleif,
  })), { httpStatus: 503 });
  const nullEdge = { ...data, gleif: { ...data.gleif, data: { ...data.gleif.data,
    relationships: { 'direct-parent': { data: null } } } },
    direct_parent: { ...data.direct_parent, links: { self: api + child + '/direct-parent' } } };
  const conflict = await payment(checkInvoice(nullEdge));
  assert.equal(conflict.decision.parent_check, 'UNVERIFIED');
  assert.equal(conflict.payment_review.action, 'HOLD');
});

test('#25 even a matching subject cannot move a zero or negative payable or a credit note to account checks', async () => {
  const bill = (code: string, amount: string) => checkInvoice(packet(), invoice()
    .replace('</cbc:IssueDate>', '</cbc:IssueDate><cbc:InvoiceTypeCode>' + code + '</cbc:InvoiceTypeCode>')
    .replace('</Invoice>', '<cac:LegalMonetaryTotal><cbc:PayableAmount currencyID="EUR">' + amount +
      '</cbc:PayableAmount></cac:LegalMonetaryTotal></Invoice>'));
  for (const [code, amount, reason] of [['380', '0.00', 'NONPOSITIVE_PAYABLE'], ['380', '-0.01', 'NONPOSITIVE_PAYABLE'],
    ['381', '10.00', 'UNSUPPORTED_INVOICE_TYPE']] as const) {
    const out = await payment(bill(code, amount));
    assert.equal(out.payment_review.action, 'HOLD');
    assert.equal(out.decision.action, 'VERIFY_INVOICE');
    assert.ok(out.review_reasons.includes(reason));
    assert.ok(out.payment_review.requires.includes('RECONCILE_DOCUMENT_BEFORE_PAYMENT'));
    assert.ok(!out.payment_review.requires.includes('CONFIRM_ACCOUNT_VIA_INDEPENDENT_CHANNEL'));
    assert.equal(out.lei_status, 'NAME_MATCH');
  }
  assert.equal((await payment(bill('380', '0.01'))).payment_review.action, 'INDEPENDENT_ACCOUNT_CHECK');
  await post(kyb, bill('380', '1e5'), 400);
  await post(kyb, bill('380', '10</cbc:PayableAmount><cbc:PayableAmount>10'), 400);
});

test('#23 exact timestamps do not extend a seven-day withdrawal check to the end of a UTC day', async t => {
  t.mock.method(Date, 'now', () => proofClock);
  const result = async (seconds: number) =>
    (await publication(replay([withdrawn, announcement()], true, instantAt(-seconds)))).publication;
  assert.deepEqual((await result(7 * 86400)).exclude_as_support, [0]);
  assert.deepEqual((await result(7 * 86400 + 1)).hold, [0]);
});
