import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { kyb } from '../src/products/wave1/kyb.js';
import { SanctionsStore, type SanctionsSnapshotFile } from '../src/tools/china-supplier-audit/sanctions-store.js';

test('#23 never attributes unrelated DOI flags from Crossref, OpenAlex or Europe PMC to the requested work', async t => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' } });
  t.after(() => runtime.close());
  const doi = '10.1234/paper';
  const records = await fetchCitationRecords(doi, async url => ({ status: 'FOUND', data:
    url.includes('europepmc') ? { resultList: { result: [{ doi: '10.1234/another', isRetracted: 'Y' }] } } :
      url.includes('crossref') ? { message: { DOI: '10.1234/copy', title: ['RETRACTED'] } } : { is_retracted: true },
  }));
  assert.deepEqual(records.map(r => [r.source, r.signal]), [
    ['crossref', 'NOT_FOUND'], ['openalex', 'UNAVAILABLE'], ['europepmc', 'NOT_FOUND'],
  ]);
  const input = citation.inputSchema.parse({ works: [{ doi }], registry_records: records });
  const result = await citation.execute(runtime, input);
  assert.equal(result.upstreamCostUsd, 0);
  assert.equal(result.output.citations[0]!.verdict, 'UNVERIFIED');
  assert.equal(result.output.decision.action, 'VERIFY_REFERENCE');
});

test('#25 refuses incomplete sanctions evidence without charging', async t => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    auth: { required: true, stripeWebhookSecret: '', adminApiToken: '' } } });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  const { rawKey } = runtime.creditLedger.createAccount({ label: 'kyb-offline', initialCredits: 16 });
  const snapshot: SanctionsSnapshotFile = {
    version: 'fixture', synced_at: new Date().toISOString(),
    sources: [{ name: 'OFAC', url: 'https://example.com', count: 1 }],
    entries: [{ id: '01', name: 'Example Listings', aliases: [], list: 'OFAC_SDN', program: 'TEST', effective_date: null, remarks_short: '' }],
  };
  for (const data of [snapshot, { ...snapshot, sources: [] }]) {
    runtime.sanctionsStore = new SanctionsStore(data);
    const result = await app.request(kyb.catalog.routePath, { method: 'POST', body: JSON.stringify(kyb.inputExample),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey } });
    assert.equal(result.status, 503);
    assert.equal((await result.json() as { charged: boolean }).charged, false);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 16);
  }
});

test('#25 leaves fuzzy or ambiguous company names unresolved', async t => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' } });
  t.after(() => runtime.close());
  t.mock.method(Date, 'now', () => Date.parse(runtime.sanctionsStore.syncedAt));
  const entity = { legal_name: 'River Trading', lei: '5493001KJTIIGC8Y1R12', status: 'ACTIVE', registration_status: 'ISSUED' };
  for (const gleif_records of [
    [{ ...entity, legal_name: 'Rivers Trading Ltd' }], [entity, { ...entity, lei: 'HWUPKR0MPOU8FGXBT394' }],
  ]) {
    const input = kyb.inputSchema.parse({ payee_name: 'River Trading', gleif_records });
    const { output } = await kyb.execute(runtime, input);
    assert.equal(output.lei, null);
    assert.equal(output.verdict, 'REVIEW');
  }
});
