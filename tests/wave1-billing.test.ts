import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { executeStudioToolByName } from '../src/shells/apify-entry.js';
import { SanctionsStore, type SanctionsSnapshotFile } from '../src/tools/china-supplier-audit/sanctions-store.js';
import { kyb } from '../src/products/wave1/kyb.js';

const evidence: SanctionsSnapshotFile = {
  version: 'fixture', synced_at: new Date().toISOString(),
  sources: [{ name: 'OFAC', url: 'https://example.com', count: 1 }, { name: 'DHS', url: 'https://example.org', count: 1 }],
  entries: [
    { id: 'a', name: 'Alpha Foundry', aliases: [], list: 'OFAC_SDN', program: 'TEST', effective_date: null, remarks_short: '' },
    { id: 'b', name: 'Beta Textiles', aliases: [], list: 'DHS_UFLPA', program: 'TEST', effective_date: null, remarks_short: '' },
  ],
};

test('#25 refuses stale or empty sanctions before any REST debit, MCP PPE event or Apify result', async () => {
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', auth: { required: true, adminApiToken: 'test', stripeWebhookSecret: 'test' },
  } });
  try {
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'test-kyb', initialCredits: 16 });
    const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
    const app = createHttpApp(runtime);
    const rest = () => app.request(kyb.catalog.routePath, {
      method: 'POST', body: JSON.stringify(kyb.inputExample),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey, 'Idempotency-Key': 'kyb-retry-after-refresh' },
    });
    const charges: number[] = [];
    const standby = createHttpApp(runtime, { apifyChargeFn: async event => { charges.push(event.count ?? 1); } });
    const mcp = async () => {
      const res = await standby.request('/mcp', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: kyb.catalog.mcpName, arguments: kyb.inputExample } }),
      });
      assert.equal(res.status, 200);
      const envelope = await res.json() as { result: { isError?: boolean; content: { text: string }[] } };
      return envelope.result;
    };
    for (const data of [{ ...evidence, entries: [] }, { ...evidence, synced_at: '2000-01-01T00:00:00Z' }]) {
      runtime.sanctionsStore = new SanctionsStore(data);
      const [response, tool] = await Promise.all([rest(), mcp()]);
      assert.equal(response.status, 503);
      assert.equal((await response.json() as { charged: boolean }).charged, false);
      assert.equal(balance(), 16);
      assert.equal(tool.isError, true);
      assert.equal(JSON.parse(tool.content[0]!.text).charged, false);
      assert.deepEqual(charges, []);
      await assert.rejects(executeStudioToolByName(runtime, kyb.catalog.mcpName, kyb.inputExample), { httpStatus: 503 });
    }
    runtime.sanctionsStore = new SanctionsStore(evidence);
    assert.equal((await rest()).status, 200);
    assert.equal(balance(), 8);
    assert.equal((await rest()).status, 409);
    assert.equal(balance(), 8);
    assert.notEqual((await mcp()).isError, true);
    assert.deepEqual(charges, [8]);
  } finally {
    runtime.close();
  }
});
