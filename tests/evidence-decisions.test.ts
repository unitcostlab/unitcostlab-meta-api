import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { fetchKybEvidence, kyb } from '../src/products/wave1/kyb.js';
import { vehicles } from '../src/products/wave23/safety.js';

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

async function run(data: unknown) {
  const result = await vehicles.execute({} as AppRuntime, vehicles.inputSchema.parse(data));
  assert.equal(result.upstreamCostUsd, 0);
  return vehicles.outputSchema.parse(result.output);
}

test('#35 duplicate campaign rows cannot multiply a recall or clear a stop-driving warning', async () => {
  const input = vehicles.inputSchema.parse(vehicles.inputExample);
  const stop = input.nhtsa_campaigns![0]!;
  input.nhtsa_campaigns = [{ ...stop, park_it: false, repair_receipt: 'copy' }, stop, stop];
  const out = await run(input);
  assert.equal(out.model_campaign_count, 1);
  assert.equal(out.verdict, 'URGENT_VERIFY_BEFORE_USE');
  assert.equal(out.verify_campaigns[0]!.severity, 'DO_NOT_DRIVE');
  assert.equal(out.verify_campaigns[0]!.receipt_supplied, false);
  assert.equal(out.decision.priority_campaign_index, 1);
  assert.equal(out.decision.duplicate_campaign_rows, 2);
  assert.equal(out.decision.action, 'HOLD_FOR_VIN_CHECK');
});

test('#35 a relisted bid cannot outvote independent price sources or reuse the offer source', async () => {
  const input = vehicles.inputSchema.parse(vehicles.scenarios.find(s => s.id === 'B082')!.payload);
  const dealer = input.comparables[0]!;
  input.comparables = [dealer, dealer, dealer, { ...dealer, source: 'other', price_usd: 10000 },
    { ...dealer, source: input.offer!.source.toUpperCase(), price_usd: 15000 }];
  const out = await run(input);
  assert.equal(out.price_check!.comparable_median_usd, 11600);
  assert.equal(out.price_check!.offer_delta_usd, -600);
  assert.equal(out.price_check!.independent_sources, 2);
  assert.deepEqual(out.price_check!.excluded, { same_source: 1, mismatched_vehicle: 0, mileage: 0, repeated: 2 });
});

test('#35 ownership break-even handles reversed tariffs, unreachable targets and flat rates', async () => {
  const input = vehicles.inputSchema.parse(vehicles.inputExample);
  const e = { ...input.energy[0]!, ownership_years: 5 };
  const reverse = { ...e, home_usd_kwh: e.fast_usd_kwh, fast_usd_kwh: e.home_usd_kwh };
  input.energy = [e, reverse, { ...e, premium_usd: 100000 }, { ...e, fast_usd_kwh: e.home_usd_kwh }];
  const out = await run(input);
  assert.deepEqual(out.energy.map(row => [row.ownership!.home_share_rule, row.ownership!.threshold_pct]), [
    ['MIN_HOME_PCT', 64.45], ['MAX_HOME_PCT', 35.55], ['UNREACHABLE', null], ['ANY_MIX', null],
  ]);
  assert.equal(out.energy[0]!.ownership!.net_savings_usd, 980);
  input.energy = [{ ...e, home_pct: 64.44 }, { ...e, home_pct: 64.45 },
    { ...reverse, home_pct: 35.55 }, { ...reverse, home_pct: 35.56 }];
  assert.deepEqual((await run(input)).energy.map(row => row.ownership!.net_savings_usd >= 0), [false, true, true, false]);
});
