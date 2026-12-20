import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { fetchKybEvidence, kyb } from '../src/products/wave1/kyb.js';

test('#25 only a GLEIF previous legal name is a former name, while aliases remain screened', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T00:00:00Z') });
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' } });
  t.after(() => runtime.close());
  const input = kyb.inputSchema.parse({ lei: '5493001KJTIIGC8Y1R12', payee_name: 'River Shop', live: true });
  const evidence = await fetchKybEvidence(input, async url => url.endsWith('/direct-parent')
    ? { status: 'NOT_FOUND', data: null }
    : { status: 'FOUND', data: { data: {
      id: input.lei, attributes: {
        entity: { legalName: { name: 'River Paper Ltd' }, status: 'ACTIVE',
          otherNames: [
            { name: 'River Shop', type: 'TRADING_OR_OPERATING_NAME' },
            { name: 'River Press', type: 'PREVIOUS_LEGAL_NAME' },
            { name: 'River Publishing' },
          ],
          transliteratedOtherNames: [{ name: 'River Paper' }],
        },
        registration: { status: 'ISSUED' },
      },
    } } });
  assert.deepEqual(evidence.gleif_records[0]!.former_names, ['River Press']);
  for (const [payee_name, expected] of [['River Shop', 'OTHER_NAME'], ['River Press', 'FORMER_NAME'], ['River Paper Ltd', 'NAME_MATCH']]) {
    const snapshot = kyb.inputSchema.parse({ lei: input.lei, payee_name, ...evidence });
    const { output } = await kyb.execute(runtime, snapshot);
    assert.equal(output.lei_status, expected);
    if (expected !== 'NAME_MATCH') assert.equal(output.decision.action, 'VERIFY_ENTITY');
    for (const alias of ['River Shop', 'River Press', 'River Publishing', 'River Paper']) {
      assert.ok(output.sanctions.names_screened.includes(alias), alias);
    }
  }
});
