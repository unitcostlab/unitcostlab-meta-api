import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import { collectibles } from '../src/products/wave23/collectibles.js';

const sample = (id: string) => structuredClone(collectibles.scenarios.find(s => s.id === id)!.payload) as Record<string, any>;
async function run(id: string, payload = sample(id)) {
  const data = collectibles.inputSchema.parse(payload);
  const { output, upstreamCostUsd } = await collectibles.execute({} as AppRuntime, data);
  assert.equal(upstreamCostUsd, 0);
  return output;
}

test('#33 reject tempting look-alike sales and mixed print runs before using them for the bid', async () => {
  for (const title of ['AuroraX 215/300 PSA 10', 'Aurora 215/100 PSA 10', 'Aurora 113/300 PSA 10 cert 215']) {
    const d = sample('C12');
    d.analysis.sold_comps[0].title = title;
    const out = await run('C12', d);
    assert.equal(out.verdict, 'REFUSE_THIN_CLEAN_COMPS', title);
    assert.equal(out.pricing?.max_bid_ceiling_usd, null);
  }
});

test('#33 recover a clean set after pinning the denominator, without treating identical anonymous asks as different offers', async () => {
  const d = sample('C12');
  d.analysis.sold_comps.push({ item_id: 'mixed', title: 'Aurora 215/999 PSA 10', price_usd: 5000 });
  const held = await run('C12', d);
  assert.equal(held.verdict, 'REFUSE_THIN_CLEAN_COMPS');
  assert.match(held.refusal_boundary!, /set_total/);
  d.analysis.set_total = 300;
  const pinned = await run('C12', d);
  assert.equal(pinned.verdict, 'BID_CEILING_COMPUTED');
  assert.equal(pinned.comps_audit?.sold_rejection_reasons.set_total_mismatch, 1);
  assert.deepEqual(pinned.pricing, (await run('C12')).pricing);
  d.analysis.ask_comps[2] = { ...d.analysis.ask_comps[0] };
  const thin = await run('C12', d);
  assert.equal(thin.comps_audit?.ask_rejection_reasons.duplicate_without_id, 1);
  assert.equal(thin.pricing?.max_bid_ceiling_usd, null);
});

test('#33 an unrelated name sharing a number does not make the target print ambiguous', async () => {
  const data = sample('C12');
  data.analysis.sold_comps.push({ item_id: 'other', title: 'Unrelated 215/999 PSA 10', price_usd: 9900 });
  const result = await run('C12', data);
  assert.equal(result.comps_audit?.sold_rejection_reasons.card_name_mismatch, 1);
  assert.deepEqual(result.pricing, (await run('C12')).pricing);
});

test('#33 never rescue a disputed transaction by filtering out the conflicting title first', async () => {
  const data = sample('C12');
  const sales = data.analysis.sold_comps;
  sales.push({ ...sales[0], title: 'Unrelated 215/300 PSA 10' });
  for (const order of [sales, [...sales].reverse()]) {
    const result = await run('C12', { analysis: { ...data.analysis, sold_comps: order } });
    assert.equal(result.comps_audit?.sold_kept, 4);
    assert.equal(result.comps_audit?.sold_rejection_reasons.conflicting_sale, 2);
    assert.equal(result.pricing?.max_bid_ceiling_usd, null);
  }
});

test('#33 equivalent sale times cannot establish two anonymous transactions', async () => {
  const data = sample('C12');
  const sales = data.analysis.sold_comps;
  sales[0] = { ...sales[0], item_id: undefined, sold_at: '2026-12-01T23:00:00Z' };
  sales[1] = { ...sales[0], sold_at: '2026-12-02T07:00:00+08:00' };
  const result = await run('C12', data);
  assert.equal(result.comps_audit?.sold_rejection_reasons.duplicate_without_id, 1);
  assert.equal(result.pricing?.max_bid_ceiling_usd, null);
});

test('#33 do not quote a positive margin rounded to zero, and separate median from lower-quartile exposure', async () => {
  const d = sample('B040');
  Object.assign(d.analysis, { selling_fee_pct: 0, return_loss_pct: 0, shipping_cost_usd: 0, inbound_duty_fx_usd: 0,
    source_price: 100, usd_per_source_unit: 0.99999, target_sold_usd: [100, 100, 100] });
  const rounded = await run('B040', d);
  assert.equal(rounded.spread?.margin_usd, 0);
  assert.equal(rounded.verdict, 'NO_POSITIVE_SPREAD');
  Object.assign(d.analysis, { usd_per_source_unit: 1, target_sold_usd: [70, 85, 110, 114, 120] });
  const exposed = await run('B040', d);
  assert.equal(exposed.spread?.downside_margin_usd, -15);
  assert.equal(exposed.spread?.break_even_sale_usd, 100);
  assert.equal(exposed.verdict, 'REVIEW_DOWNSIDE');
});
