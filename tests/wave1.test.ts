import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { wave1 } from '../src/products/wave1/index.js';
import { wholesale } from '../src/products/wave1/wholesale.js';
import { returns } from '../src/products/wave1/returns.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { reviews } from '../src/products/wave1/reviews.js';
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

test('Wave 1 has five distinct engines and 17 executable offline scenarios', async () => {
  assert.deepEqual(wave1.map(p => p.index), [21, 22, 23, 24, 25]);
  assert.deepEqual(wave1.map(p => p.creditsPerCall), [8, 6, 5, 4, 8]);
  const ids = wave1.flatMap(p => p.scenarios.map(s => s.id));
  assert.equal(ids.length, 17);
  assert.equal(new Set(ids).size, ids.length);
  await Promise.all(wave1.flatMap(p => p.scenarios.map(async s => {
    const input = p.inputSchema.parse(JSON.parse(JSON.stringify(s.payload)));
    assert.ok(!input.live);
    const result = await p.execute(runtime, input);
    assert.equal(result.upstreamCostUsd, 0);
    assert.deepEqual(p.outputSchema.parse(result.output), result.output);
  })));
});

test('#21 keeps origin uplift and freight separate, proves the first recoverable unit and distinguishes unsellable tiers', async () => {
  const input = wholesale.inputSchema.parse(wholesale.inputExample);
  const { output } = await wholesale.execute(runtime, input);
  const a = output.tiers[0]!, b = output.tiers[1]!;
  assert.equal(a.purchase_usd, 203);
  assert.equal(a.estimated_fob_usd, 248);
  assert.equal(a.break_even_units, null);
  assert.equal(a.verdict, 'LOSS_EVEN_AT_SELLOUT');
  const net = 12 * (1 - (7 + 5 + 6 + 8) / 100) - 2.2;
  assert.ok(b.break_even_units! * net >= b.landed_usd);
  assert.ok((b.break_even_units! - 1) * net < b.landed_usd);
  assert.equal(b.break_even_sell_through_pct, 68);
  for (const invalid of [{ ...input, returns_allowance_pct: undefined }, { ...input, tiers: [{ ...input.tiers[0], first_leg_usd: undefined }] },
    { ...input, tiers: [{ ...input.tiers[0], sku: 'accessory' }] }, { ...input, settlement_currency: 'USD', usd_per_settlement_currency: 0.5 },
    { ...input, tiers: [{ ...input.tiers[0], moq: 1.1 }] }, { ...input, tiers: [{ ...input.tiers[0], origin_to_port_usd: -1 }] }]) {
    assert.equal(wholesale.inputSchema.safeParse(invalid).success, false);
  }
  const my = wholesale.inputSchema.parse(wholesale.scenarios[2]!.payload);
  const other = await wholesale.execute(runtime, my);
  assert.equal(other.output.sale_price_usd, 11.44);
  assert.equal(other.output.tiers[0]!.landed_usd, 842);
});

test('#22 routes only linked complaints and does not count tag-only supplier evidence or reposts', async () => {
  const input = returns.inputSchema.parse(returns.inputExample);
  const result = await returns.execute(runtime, input);
  assert.deepEqual(returns.outputSchema.parse(result.output).tickets.map(t => t.route), ['REWRITE_LISTING', 'INSPECT_BATCH', 'REVIEW']);
  assert.equal(result.output.tickets[2]!.scope, 'SHOP');
  const supplier = returns.inputSchema.parse(returns.scenarios[1]!.payload);
  assert.equal((await returns.execute(runtime, supplier)).output.tickets[0]!.route, 'INSPECT_BATCH');
  supplier.reports[1]!.tag_only = true;
  assert.equal((await returns.execute(runtime, supplier)).output.tickets[0]!.route, 'REVIEW');
  const creator = await returns.execute(runtime, returns.inputSchema.parse(returns.scenarios[2]!.payload));
  assert.equal(creator.output.duplicates_removed, 1);
  assert.deepEqual(creator.output.tickets[0]!.echoes, ['creator']);
  input.reports[0]!.listing_version = 'different';
  assert.equal((await returns.execute(runtime, input)).output.tickets[0]!.route, 'REVIEW');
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

test('#24 ignores stale and future reviews, isolates the same-format chain, and compares dated like-for-like receipts', async () => {
  const chain = reviews.inputSchema.parse(reviews.scenarios[1]!.payload);
  const result = await reviews.execute(runtime, chain);
  assert.equal(result.output.branches[0]!.verdict, 'INSPECT_RECENT_REVIEWS');
  assert.equal(result.output.branches[2]!.verdict, 'STABLE');
  assert.deepEqual(result.output.chain_issues[0]!.place_ids, ['east', 'west']);
  const first = chain.branches[0]!;
  first.reviews[0]!.published_at = '2020-01-01T00:00:00Z';
  first.reviews[1]!.published_at = '2030-01-01T00:00:00Z';
  chain.branches[1]!.source_place_id = 'wrong';
  const excluded = await reviews.execute(runtime, chain);
  assert.equal(excluded.output.branches[0]!.verdict, 'INSUFFICIENT_SAMPLE');
  assert.equal(excluded.output.branches[1]!.verdict, 'IDENTITY_MISMATCH');
  assert.equal(excluded.output.chain_issues.length, 0);
  assert.equal(reviews.inputSchema.safeParse({ ...chain, branches: [{ ...first, reviews: [{ review_id: 'x', rating: 1 }] }] }).success, false);
  const menu = reviews.inputSchema.parse(reviews.scenarios[2]!.payload);
  const check = async () => (await reviews.execute(runtime, menu)).output.branches[0]!.menu_checks[0]!;
  assert.equal((await check()).difference_minor, 125);
  menu.branches[0]!.menu[0]!.channel = 'delivery';
  assert.equal((await check()).verdict, 'NO_COMPARABLE_MENU');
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
