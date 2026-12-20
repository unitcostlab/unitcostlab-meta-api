import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { wave1 } from '../src/products/wave1/index.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { kyb, fetchKybEvidence } from '../src/products/wave1/kyb.js';
import { publicRecord } from '../src/products/wave1/public-json.js';
import { SanctionsStore } from '../src/tools/china-supplier-audit/sanctions-store.js';

const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
after(() => runtime.close());
runtime.sanctionsStore = new SanctionsStore({
  version: 'fixture', synced_at: new Date().toISOString(),
  sources: [{ name: 'OFAC', url: 'https://example.com', count: 1 }, { name: 'DHS', url: 'https://example.org', count: 1 }],
  entries: [
    { id: 'A', name: 'Harbor Stationery GmbH', aliases: [], list: 'OFAC_SDN', program: 'TEST', effective_date: null, remarks_short: '' },
    { id: 'B', name: 'Harbor Office Group AG', aliases: [], list: 'DHS_UFLPA', program: 'TEST', effective_date: null, remarks_short: '' },
  ],
});

test('Wave 1 has two distinct engines and six executable offline scenarios', async () => {
  assert.deepEqual(wave1.map(p => p.index), [23, 25]);
  assert.deepEqual(wave1.map(p => p.creditsPerCall), [5, 8]);
  const ids = wave1.flatMap(p => p.scenarios.map(s => s.id));
  assert.deepEqual(ids.toSorted(), ['B035', 'B042', 'B043', 'B101', 'C01', 'C04']);
  assert.equal(new Set(ids).size, ids.length);
  await Promise.all(wave1.flatMap(p => p.scenarios.map(async s => {
    const input = p.inputSchema.parse(JSON.parse(JSON.stringify(s.payload)));
    assert.ok(!input.live);
    const result = await p.execute(runtime, input);
    assert.equal(result.upstreamCostUsd, 0);
    assert.deepEqual(p.outputSchema.parse(result.output), result.output);
  })));
});

test('#23 version clusters do not absorb same-trial endpoints, and matching strips DOI URLs before comparing', async () => {
  const rows = citation.inputSchema.parse(citation.inputExample);
  rows.works.push(rows.works[0]!);
  const { output } = await citation.execute(runtime, rows);
  assert.deepEqual(output.linked_versions[0]!.dois, ['10.1234/article', '10.1234/preprint']);
  assert.equal(output.duplicate_dois, 1);
  assert.deepEqual(output.shared_trials[0]!.endpoints, ['primary', 'follow-up']);
  assert.equal(output.citations[0]!.verdict, 'UNVERIFIED');
  const notice = await citation.execute(runtime, citation.inputSchema.parse(citation.scenarios[1]!.payload));
  assert.equal(notice.output.citations[0]!.verdict, 'CONFLICT_REVIEW');
  assert.equal(notice.output.unmatched_records, 1);
  const invalid = citation.inputSchema.safeParse({ ...rows, live: true });
  assert.equal(invalid.success, false);
});

test('#23 live parsers retain exact DOI evidence, separate notices and reject complete source failure', async () => {
  const doi = '10.1234/actual';
  const records = await fetchCitationRecords(doi, async url => ({
    status: 'FOUND',
    data: url.includes('crossref') ? { message: { DOI: doi, 'update-to': [{ type: 'retraction' }] } }
      : url.includes('openalex') ? { doi: '10.1234/wrong', is_retracted: true }
      : { resultList: { result: [{ doi: '10.1234/other' }, { doi, isRetracted: 'Y' }] } },
  }));
  assert.deepEqual(records.map(r => r.signal), ['CORRECTION_OR_UPDATE', 'NOT_FOUND', 'RETRACTED']);
  await assert.rejects(fetchCitationRecords(doi, async () => ({ status: 'UNAVAILABLE', data: null })), { httpStatus: 503 });
  const broken = await publicRecord('https://example.com', async url => ({
    ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: '{"isValid":true}', truncated: true,
  }));
  assert.equal(broken.status, 'UNAVAILABLE');
});

test('#25 screens only aligned records, including direct parent, and flags ambiguity without selecting a name', async () => {
  const vendor = kyb.inputSchema.parse(kyb.inputExample);
  const result = await kyb.execute(runtime, vendor);
  assert.equal(result.output.verdict, 'SANCTIONS_REVIEW');
  assert.deepEqual(kyb.outputSchema.parse(result.output).sanctions.matches.map(m => m.id).sort(), ['A', 'B']);
  vendor.lei = undefined;
  vendor.gleif_records.push({ ...vendor.gleif_records[0]!, lei: 'HWUPKR0MPOU8FGXBT394' });
  const ambiguous = await kyb.execute(runtime, vendor);
  assert.equal(ambiguous.output.lei_status, 'AMBIGUOUS');
  assert.equal(ambiguous.output.lei, null);
  assert.equal(ambiguous.output.sanctions.names_screened.length, 1);
  const invoice = kyb.inputSchema.parse(kyb.scenarios[2]!.payload);
  assert.equal(kyb.inputSchema.safeParse({ ...invoice, payee_name: 'A.' }).success, false);
  assert.equal(kyb.inputSchema.parse({ ...invoice, vies_record: { ...invoice.vies_record, name: '---' } }).vies_record!.name, null);
  assert.equal((await kyb.execute(runtime, invoice)).output.vat_status, 'VALID_NAME_UNAVAILABLE');
  invoice.vies_record!.valid = false;
  assert.equal((await kyb.execute(runtime, invoice)).output.vat_status, 'INVALID');
  invoice.vat_id = 'DE000000002';
  assert.equal((await kyb.execute(runtime, invoice)).output.vat_status, 'ID_MISMATCH');
  const uk = kyb.inputSchema.parse(kyb.scenarios[3]!.payload);
  uk.companies_house_record!.previous_names[0]!.changed_on = '2021-01-01';
  assert.equal((await kyb.execute(runtime, uk)).output.uk_status, 'FORMER_NAME');
  uk.uk_company_number = '00000002';
  assert.equal((await kyb.execute(runtime, uk)).output.uk_status, 'ID_MISMATCH');
});

test('#25 official VAT API distinguishes explicit invalid, wrong number and unavailable', async () => {
  const input = kyb.inputSchema.parse({ live: true, payee_name: 'Example GmbH', vat_id: 'DE000000000' });
  const invalid = { isValid: false, userError: 'INVALID', vatNumber: '000000000', originalVatNumber: '000000000', name: '---' };
  const verify = (value: object) => fetchKybEvidence(input, async url => {
    assert.ok(url.endsWith('/ms/DE/vat/000000000'));
    return { status: 'FOUND', data: value };
  });
  const result = await verify(invalid);
  assert.equal(result.vies_record?.valid, false);
  assert.equal(result.vies_record?.name, null);
  await assert.rejects(verify({ ...invalid, vatNumber: '111111111' }), { httpStatus: 503 });
  await assert.rejects(verify({ ...invalid, userError: 'MS_UNAVAILABLE' }), { httpStatus: 503 });
});
