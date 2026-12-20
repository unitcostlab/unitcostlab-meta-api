import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PackagingFeeCliffInputSchema } from '../src/tools/internal/packaging/schema.js';
import { MaxFobReverseCalcInputSchema } from '../src/tools/internal/fob/schema.js';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { buildHtsSqlite, loadSeedRows } from '../src/tools/cn-us-landed-cost/hts-builder.js';
import { TOOL_SEO_METADATA as landed, type CnUsLandedCostOutput } from '../src/tools/cn-us-landed-cost/schema.js';

process.env.LOG_SILENT = '1';
const base = loadConfig();
const local = {
  ledgerDbPath: ':memory:', htsDbPath: ':memory:',
  llm: { ...base.llm, apiKey: '' }, auth: { ...base.auth, required: false },
  x402: { ...base.x402, enabled: false }, rateLimit: { ...base.rateLimit, maxHits: 500 },
};
const dir = mkdtempSync(join(tmpdir(), 'ucl-g03-'));
let rt: AppRuntime, app: ReturnType<typeof createHttpApp>;
const post = (path: string, data: unknown, key?: string, service = app) => service.request(path, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(key && { authorization: 'Bearer ' + key }) },
  body: JSON.stringify(data),
});
const request = <T>(route: string, max: number) => async (data: unknown, key?: string) => {
  const response = await post(route, data, key);
  const raw = await response.text();
  assert.equal(response.status, 200, raw);
  assert.equal(response.headers.get('x-upstream-cost-usd'), '0.000000');
  assert.ok(Buffer.byteLength(raw) <= max);
  assert.doesNotMatch(raw, /PRIVATE-BID/);
  return JSON.parse(raw) as T;
};
const forward = request<CnUsLandedCostOutput>(landed.routePath, 3072);
// R01 invokes these two calculations internally. Neither has a separate debit.
const fobExample = {
  retail_price_usd: 44.99,
  target_net_margin_pct: 22,
  hts_code: '9503.00.0073',
  origin_country: 'CN',
  quantity: 1000,
  shipping_mode: 'ocean_lcl',
  freight_per_unit_usd: 0.95,
  platform_referral_fee_pct: 15,
  target_acos_pct: 15,
  returns_allowance_pct: 3,
  package_dims: {
    length_cm: 44.5,
    width_cm: 34.0,
    height_cm: 20.8,
    unit_weight_kg: 1.4,
  },
  supplier_quotes: [
    { label: 'MOQ 500', moq: 500, quoted_fob_usd: 7.5 },
    { label: 'MOQ 1000', moq: 1000, quoted_fob_usd: 6.15 },
    { label: 'MOQ 3000', moq: 3000, quoted_fob_usd: 5.5 },
  ],
};
function internalResult<T>(result: { output: T; upstreamCostUsd: number; responseBytes: number }, cap: number) {
  assert.equal(result.upstreamCostUsd, 0);
  const raw = JSON.stringify(result.output);
  assert.equal(result.responseBytes, Buffer.byteLength(raw));
  assert.ok(result.responseBytes <= cap);
  assert.doesNotMatch(raw, /PRIVATE-BID/);
  return result.output;
}
const boxes = (data: unknown) => internalResult(rt.packagingCliffService.evaluate(PackagingFeeCliffInputSchema.parse(data)), 3072);
const reverse = (data: unknown) => internalResult(rt.maxFobReverseCalcService.evaluate(MaxFobReverseCalcInputSchema.parse(data)), 4096);
const account = (runtime: AppRuntime) => {
  assert.equal(runtime.config.ledgerDbPath, ':memory:');
  const { rawKey } = runtime.creditLedger.createAccount({ label: 'g03-offline', initialCredits: 100 });
  return { rawKey, balance: () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining };
};
async function invalid(path: string | typeof boxes | typeof reverse, payloads: object[]) {
  const { rawKey, balance } = account(rt);
  for (const [index, payload] of payloads.entries()) {
    if (typeof path === 'function') {
      assert.throws(() => path(payload), { name: 'ZodError' }, 'case ' + (index + 1));
      assert.equal(balance(), 100);
      continue;
    }
    const r = await post(path, payload, rawKey);
    const body = await r.text();
    assert.equal(r.status, 400, 'case ' + (index + 1) + ': ' + body);
    assert.match(body, /VALIDATION_ERROR/);
    assert.doesNotMatch(body, /PRIVATE-BID/);
    assert.equal(balance(), 100);
  }
}
before(() => {
  const dbPath = join(dir, 'extract.sqlite');
  const { rows, snapshot } = loadSeedRows(join(PROJECT_ROOT, 'tests/fixtures/hts-rev24.json'));
  buildHtsSqlite({ dbPath, rows: [...loadSeedRows().rows, ...rows], releaseName: snapshot.release_name,
    releaseDate: snapshot.release_date, sourceLabel: snapshot.source });
  rt = createAppRuntime({ configOverrides: { ...local, htsDbPath: dbPath }, recallFetcher: async () => null });
  app = createHttpApp(rt);
});
after(() => { rt?.close(); rmSync(dir, { recursive: true, force: true }); });

// Synthetic buyer documents. The tariff and physical checks use the project's
// dated rule tables. No purchase, live provider or external receipt.
const scope = { sku: 'CARD-1', lane: 'CNSHA-USLAX', as_of: '2026-11-27' };
const etd_date = '2026-11-28';
const header = 'quote,sku,lane,qty,mode,terms,currency,basis,valid_from,valid_to,entry,base,fuel,local';
const bid = (id: string, qty: number, mode: string, entry: string, charges: string) =>
  [id, scope.sku, scope.lane, qty, mode, 'FOB,USD,shipment,2026-11-20,2026-11-30', entry, charges].join(',');
const forwardBook = [
  header + ',minimum,total,note',
  bid('A', 500, 'air_freight', '2026-12-09', '600,25,15,580,640,"PRIVATE-BID, eligible"'),
  bid('B', 500, 'ocean_lcl', '2026-12-19', '450,20,19,600,639,freight'),
].join('\r\n');
const order = (quotes_csv = forwardBook, patch = {}) => ({
  ...landed.inputExample, shipping_mode: 'air_freight', etd_date,
  freight_usd: { ...scope, quotes_csv, ...patch }, compare_shipping: undefined,
});

describe('#1 freight and entry evidence', () => {
  it('extends the freight minimum, computes the strict winning bid and respects the arrival deadline', async () => {
    const original = await forward(order());
    assert.deepEqual(original.shipping_comparison?.landed_usd, { air_freight: 2174.58, ocean_lcl: 2175.08 });
    assert.equal(original.booking?.action, 'SELECT');
    assert.equal(original.booking?.row, 2);
    assert.equal(original.booking?.cut_usd, 0.51);
    assert.equal(original.booking?.undercut_usd, 638.49);
    assert.equal(original.booking?.challenger_row, 3);
    assert.equal(original.booking?.cap_before_fees_usd, 599.49);
    assert.deepEqual(original.booking?.renegotiate, ['minimum']);
    assert.equal((await forward(order(forwardBook.replace('450,20', '10,20')))).booking?.candidate, 'air_freight');
    const floor = forwardBook.replace('19,600,639', '19,599.49,638.49');
    assert.equal((await forward(order(floor))).booking?.candidate, 'ocean_lcl');
    assert.equal(original.booking?.max_freight_usd, 694.78);
    const cheaper = forwardBook.replace('19,600,639', '18.49,600,638.49');
    assert.equal((await forward(order(cheaper))).booking?.candidate, 'ocean_lcl');
    assert.equal((await forward(order(cheaper.replace('18.49,600,638.49', '18.50,600,638.50')))).booking?.candidate, 'air_freight');
    const late = await forward({ ...order(cheaper, { enter_by: '2026-12-18' }), shipping_mode: 'ocean_lcl' });
    assert.equal(late.booking?.candidate, 'air_freight');
    assert.equal(late.shipping_comparison?.lowest_mode, 'air_freight');
    assert.equal(late.shipping_comparison?.saving_usd, -.01);
    assert.equal(late.pricing?.meets_target, undefined);
    assert.deepEqual((await forward(order(cheaper, { enter_by: '2026-12-08' }))).booking,
      { action: 'HOLD_DATES', late_rows: [2, 3] });
    assert.deepEqual((await forward(order(forwardBook.replace('eligible', 'other')))).booking, original.booking);
  });

  it('holds a single stale alternative and replays expired 301 without claiming a future rate', async () => {
    const stale = await forward(order(forwardBook.replace('2026-12-19', '2026-12-20')));
    assert.equal(stale.booking?.action, 'VERIFY');
    assert.deepEqual(stale.booking?.unpriced_dates, [3]);
    assert.equal(stale.shipping_comparison?.lowest_meets_target, undefined);
    const expired = await forward({ ...order(forwardBook.replaceAll(/2026-12-(09|19)/g, '2027-01-10')), hts_code: '3923210095' });
    assert.ok(expired.meta.warnings.includes('301_CLAIM_EXPIRED'));
    assert.equal(expired.booking?.action, 'VERIFY');
    assert.equal(expired.pricing?.meets_target, undefined);
    assert.equal(expired.booking?.landed_usd, 2210.58);
    assert.deepEqual(expired.booking?.without_claim, { landed_usd: 2510.58, max_freight_usd: 358.78, meets_target: false });
    const fallback = await forward({ ...order(), freight_usd: undefined, compare_shipping: true });
    assert.equal(fallback.booking, undefined);
    assert.equal(fallback.logistics.freight_source, 'estimated_benchmark');
  });

  it('rejects duplicates, stale, partial, inconsistent or mismatched quotes before a debit', async () => {
    await invalid(landed.routePath, [
      order(forwardBook.replace('B,CARD-1', 'A,CARD-1')), order(forwardBook.replace('B,CARD-1', 'B,OTHER')),
      order(forwardBook.replace('11-30', '11-27')), order(forwardBook.replace('USD', 'EUR')),
      order(forwardBook.replace('CNSHA-USLAX', 'CNSHA-USSEA')), order(forwardBook.replace('500', '501')),
      order(forwardBook.replace('20,19', '20,')), order(forwardBook.replace('639,', '638,')),
      order(forwardBook.split('\r\n').slice(0, 2).join('\n')), order(forwardBook + '\n' + 'q'.repeat(8200)),
      order(forwardBook.replace('fuel', 'local')), order(forwardBook.replace('FOB', 'DDP')),
      { ...order(), entry_date: '2026-12-10' }, { ...order(), freight_quotes_usd: { air_freight: 1, ocean_lcl: 2 } },
    ]);
  });

  it('does not accept missing schedule dates for landed cost or R01', async () => {
    const { rawKey, balance } = account(rt);
    const date = rt.htsStore.meta.releaseDate;
    try {
      rt.htsStore.meta.releaseDate = '';
      const r = await post(landed.routePath, landed.inputExample, rawKey);
      assert.equal(r.status, 503);
      assert.match(await r.text(), /TARIFF_VERSION_MISMATCH/);
      assert.throws(() => reverse(fobExample), { httpStatus: 503, code: 'TARIFF_VERSION_MISMATCH' });
      assert.equal(balance(), 100);
    } finally { rt.htsStore.meta.releaseDate = date; }
  });

  it('refuses unmetered, over-budget or over-limit model output without caching or billing, local FTS stays usable', async t => {
    const paid = createAppRuntime({ configOverrides: { ...local, llm: { ...local.llm, apiKey: 'test',
      inputCostPer1M: 0.15, outputCostPer1M: 0.6, apiBaseUrl: 'https://example.invalid' } } });
    t.after(() => paid.close());
    const client = createHttpApp(paid);
    const { rawKey, balance } = account(paid);
    const args = { product_description: '毛绒玩具', unit_fob_usd: 2, quantity: 100, freight_usd: 100, include_cpsc_recalls: false };
    const choices = [{ message: { content: JSON.stringify({ primary_digits: '9503000090' }) } }];
    const cases = [undefined, { prompt_tokens: 40_000, completion_tokens: 3 }, { prompt_tokens: 180, completion_tokens: 181 }];
    const fetch = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
      assert.equal(init.redirect, 'error');
      return Response.json({ choices, usage: cases.shift() });
    });
    for (let i = 0; i < 3; i++) {
      const r = await post(landed.routePath, args, rawKey, client);
      assert.equal(r.status, 503);
      if (i === 1) assert.match(await r.text(), /BUDGET_GUARD_TRIPPED/);
      assert.equal(balance(), 100);
    }
    assert.equal((await forward(args)).meta.execution_mode, 'fts_deterministic_classified');
    const attached = await post(landed.routePath, { ...order(), hts_code: undefined, product_description: '毛绒玩具' }, undefined, client);
    assert.equal(attached.status, 200);
    const localOnly = await attached.json() as CnUsLandedCostOutput;
    assert.equal(localOnly.meta.execution_mode, 'fts_deterministic_classified');
    assert.equal(localOnly.booking?.action, 'VERIFY');
    assert.equal(fetch.mock.callCount(), 3);
  });
});

const dims = { length_cm: 44.5, width_cm: 34, height_cm: 20.8, unit_weight_kg: 1.4, tolerance_mm: 2,
  min_inner_mm: { length: 430, width: 320, height: 190 }, wall_thickness_mm: 2 };
const tooling = 'sku,box,outer_mm,change_usd,tooling_usd,valid_from,valid_to';
const design = 'CARD-1,A,445x340x201.2,0.45,320,2026-10-01,2026-12-31';
const card = 'sku,box,channel,lane,period,ship_date,units,currency,basis,current_mm,max_mm,weight,current,target,valid_from,valid_to';
function cartonBook(units: number, alsoB = false) {
  const designs_csv = [tooling, design];
  const rates_csv = [card];
  function add(box: string, price: number, ground: number) {
    for (const [ch, lane, label, n, current, target] of [
      ['amazon_fba_us', 'US', 'regular', units, 12.93, price],
      ['ups_ground', 'C5', 'peak', 1000 - units, 25, ground],
    ]) {
      rates_csv.push(['CARD-1', box, ch, lane, label, '2026-12-19', n, 'USD,unit,445x340x208,447x342x203.2,1.4kg',
        current, target, '2026-10-01,2027-01-09'].join(','));
    }
  }
  add('A', 10.38, 25.2);
  if (alsoB) {
    designs_csv.push(design.replace(',A,445x340x201.2', ',B,444x339x195'));
    add('B', 10.13, 25);
  }
  return { sku: scope.sku, as_of: scope.as_of, designs_csv: designs_csv.join('\n'), rates_csv: rates_csv.join('\n') };
}
const parcel = (merchant_quotes: object) => ({ ...dims, annual_units: 1000, ground_zone: 5,
  channels: ['amazon_fba_us', 'ups_ground'], merchant_quotes });

describe('R01 factory and matched rate evidence', () => {
  it('keeps fractional payback on a scoped UPS bid with measured walls, never by guessing the wall', async () => {
    const base = { length_in: 48.1, width_in: 8.4, height_in: 4.5, unit_weight_lb: 7, ground_zone: 5, ground_residential: true,
      min_inner_mm: { length: 1180, width: 195, height: 90 }, channels: ['ups_ground'], wall_thickness_mm: 2,
      merchant_quotes: [{ channel: 'ups_ground', current_fee_usd: 42.50, target_fee_usd: 42.20,
        target_outer_mm: { length: 1200, width: 210, height: 100 } }], carton_change_usd_per_unit: .29, tooling_cost_usd: 10 };
    for (const annual_units of [999, 1000, 1001]) {
      const { best_action: a } = await boxes({ ...base, annual_units });
      assert.equal(a.break_even_units, 1000);
      assert.equal(a.first_year_net_usd, (annual_units - 1000) / 100);
      assert.equal(a.decision, annual_units > 1000 ? 'PILOT' : 'SKIP');
    }
    const fit = async (wall_thickness_mm?: number) => (await boxes({ ...base, annual_units: 1001, wall_thickness_mm })).best_action;
    assert.equal((await fit()).decision, 'CHECK_FIT');
    assert.equal((await fit()).max_wall_thickness_mm, 5);
    assert.equal((await fit(5)).decision, 'PILOT');
    assert.equal((await fit(5.001)).decision, 'NO_DROP');
    const preview = (await boxes({ ...base, annual_units: 1001, channels: undefined, wall_thickness_mm: undefined })).best_action;
    assert.equal(preview.decision, 'PILOT');
    assert.equal(preview.projection_only, 'ups_ground');
    assert.equal(preview.pilot_gate, 'CHECK_FIT');
    assert.equal(preview.pilot_allowed, false);
    assert.equal(preview.has_achievable_savings, false);
    assert.equal(preview.factory_outer_mm, null);
    assert.equal(preview.recommended_outer_mm, null);
    assert.equal(preview.max_wall_thickness_mm, 5);
    assert.equal(preview.first_year_net_usd, .01);
    assert.equal((await fit(5)).pilot_allowed, true);
    const multi = (await boxes({ ...base, annual_units: 1001, channels: ['ups_ground', 'fedex_ground'] })).best_action;
    assert.equal(multi.pilot_gate, 'CHECK_MIX');
    assert.equal(multi.pilot_allowed, false);
    const blocked = (await boxes({ ...base, annual_units: 1001, channels: undefined, wall_thickness_mm: 6 })).best_action;
    assert.equal(blocked.decision, 'NO_DROP');
    assert.equal(blocked.pilot_allowed, false);
  });

  it('joins factory price and fulfillment exports without manually pivoting old/new carton charges', async () => {
    const designs_csv = [
      '报价编号,货号,箱号,方案,外箱尺寸(cm),包材费(USD/件),模具费(USD),生效日,失效日',
      'PRIVATE-BID,CARD-1,X,现箱,44.5x34x20.8,0.35,0,2026/11/01,2026/11/30',
      'PRIVATE-BID,CARD-1,A,改箱,44.5x34x20.12,0.80,320,2026/11/01,2026/11/30',
    ].join('\n');
    const sheet = (units: number) => {
      const rows = ['仓配报价号,工厂报价号,货号,箱号,仓配服务,分区,费期,出库日,订单数,外箱尺寸(cm),最大计费尺寸(cm),毛重(kg),配送费(USD/件),运费合计(USD),生效日,失效日'];
      for (const [box, route, qty, fee] of [
        ['A', 'FBA US', units, 10.38], ['X', 'UPS Ground', 1000 - units, 25],
        ['X', 'FBA US', units, 12.93], ['A', 'UPS Ground', 1000 - units, 25.2],
      ] as const) {
        const fba = route === 'FBA US';
        rows.push([fba ? 'F' : 'U', 'PRIVATE-BID', 'CARD-1', box, route, fba ? 'US,常规' : 'C5,旺季', '2026/12/19', qty,
          box === 'A' ? '44.5x34x20.12,44.7x34.2x20.32' : '44.5x34x20.8,44.7x34.2x21', '1.4', fee, (fee * qty).toFixed(2),
          '2026/11/01,2027/01/09'].join(','));
      }
      return { designs_csv, as_of: scope.as_of, sku: scope.sku, rates_csv: rows.join('\n').replaceAll(',', '\t') };
    };
    const full = sheet(400);
    const loss = (await boxes(parcel(sheet(100)))).best_action;
    assert.equal(loss.decision, 'SKIP');
    assert.equal(loss.first_year_net_usd, -695);
    const gain = (await boxes(parcel(full))).best_action;
    assert.equal(gain.decision, 'PILOT');
    assert.equal(gain.first_year_net_usd, 130);
    assert.equal(gain.break_even_units, 715);
    assert.equal(gain.current_design_row, 2);
    assert.equal(gain.design_row, 3);
    assert.deepEqual(gain.rate_rows, [4, 2, 3, 5]);
    const wrong = (find: string, replacement: string) => parcel({ ...full, rates_csv: full.rates_csv.replace(find, replacement) });
    await invalid(boxes, [
      wrong('PRIVATE-BID', 'OTHER'), wrong('4152.00', '4152.01'), wrong('20.12', '20.11'),
      wrong('C5', 'C6'), wrong('UPS Ground', 'FedEx Ground'), wrong('2027/01/09', '2026/12/18'),
      wrong('1.4', '1.41'), wrong('旺季', '常规'), wrong('20.32', '20.31'),
      parcel({ ...full, rates_csv: full.rates_csv.split('\n').slice(0, -1).join('\n') }),
      parcel({ ...full, designs_csv: designs_csv.replace('0.35', '') }),
    ]);
  });

  it('V0267 cannot turn a losing mix into a pilot by dropping one of the two quote rows', async () => {
    const q = { channel: 'amazon_fba_us', current_fee_usd: 12.93, target_fee_usd: 10.38,
      target_outer_mm: { length: 445, width: 340, height: 201.2 } };
    const other = { ...q, channel: 'ups_ground', current_fee_usd: 25, target_fee_usd: 25.20 };
    const mixed = parcel(cartonBook(100));
    const loss = (await boxes(mixed)).best_action;
    assert.equal(loss.first_year_net_usd, -695);
    assert.equal(loss.decision, 'SKIP');
    const prices = { ...mixed, carton_change_usd_per_unit: .45, tooling_cost_usd: 320, merchant_quotes: [q] };
    for (const merchant_quotes of [[q], [other, q]]) {
      const preview = (await boxes({ ...prices, merchant_quotes })).best_action;
      assert.equal(preview.decision, 'CHECK_MIX');
      assert.equal(preview.projection_only, 'amazon_fba_us');
      assert.equal(preview.has_achievable_savings, false);
      assert.equal(preview.factory_outer_mm, null);
      assert.deepEqual(preview.missing, merchant_quotes.length === 1
        ? ['merchant_quotes.ups_ground', 'units_by_channel'] : ['units_by_channel']);
    }
    const one = (await boxes({ ...prices, channels: ['amazon_fba_us'] })).best_action;
    assert.equal(one.decision, 'PILOT');
    assert.equal(one.first_year_net_usd, 1780);
    const droppedGain = (await boxes({ ...prices, merchant_quotes: [other] })).best_action;
    assert.equal(droppedGain.decision, 'CHECK_MIX');
    assert.deepEqual(droppedGain.missing, ['merchant_quotes.amazon_fba_us', 'units_by_channel']);
    assert.equal(droppedGain.annual_savings_usd, -200);
    assert.equal(droppedGain.first_year_net_usd, -970);
    const missingBoth = (await boxes({ ...prices, merchant_quotes: [other], wall_thickness_mm: undefined })).best_action;
    assert.equal(missingBoth.pilot_gate, 'CHECK_MIX');
    assert.deepEqual(missingBoth.missing, ['merchant_quotes.amazon_fba_us', 'units_by_channel', 'wall_thickness_mm']);
    assert.equal(missingBoth.pilot_allowed, false);
    assert.equal(missingBoth.factory_outer_mm, null);
    assert.equal((await boxes(parcel(cartonBook(400)))).best_action.first_year_net_usd, 130);
  });

  it('V0259 distinguishes an unmeasured wall from a confirmed zero and a blocked fit', async () => {
    const item = { ...dims, min_inner_mm: { length: 435, width: 339, height: 199 }, channels: ['amazon_fba_us'],
      annual_units: 1000, carton_change_usd_per_unit: 2.20, tooling_cost_usd: 0 };
    const trial = async (wall_thickness_mm?: number) => (await boxes({ ...item, wall_thickness_mm })).best_action;
    const unknown = await trial();
    assert.equal(unknown.decision, 'CHECK_FIT');
    assert.equal(unknown.has_achievable_savings, false);
    assert.deepEqual(unknown.missing, ['wall_thickness_mm']);
    assert.equal(unknown.max_tooling_for_gain_usd, undefined);
    assert.equal(unknown.max_wall_thickness_mm, .1);
    assert.equal((await trial(0)).decision, 'PILOT');
    assert.equal((await trial(.1)).first_year_net_usd, 40);
    assert.equal((await trial(2)).decision, 'NO_DROP');
    const noFit = (await boxes({ ...item, wall_thickness_mm: undefined, min_inner_mm: undefined })).best_action;
    assert.equal(noFit.decision, 'CHECK_FIT');
    assert.equal(noFit.has_achievable_savings, false);
    assert.equal(noFit.first_year_net_usd, 40);
    assert.deepEqual(noFit.factory_outer_mm, [445, 339.9, 199.2]);
    assert.deepEqual(noFit.missing, ['min_inner_mm', 'wall_thickness_mm']);
  });

  it('finds a profitable DIM step after the size-only trim loses $40 and replays 0.1 mm less trim', async () => {
    const item = { ...dims, annual_units: 1000, channels: ['amazon_fba_us'], carton_change_usd_per_unit: 2.20,
      tooling_cost_usd: 0, min_inner_mm: { length: 435, width: 330, height: 165 } };
    const action = (await boxes(item)).best_action;
    assert.equal(action.decision, 'PILOT');
    assert.deepEqual(action.factory_outer_mm, [445, 339.9, 199.2]);
    assert.equal(action.first_year_net_usd, 40);
    assert.equal(action.max_tooling_for_gain_usd, 39.99);
    const replay = async (width_cm: number, height_cm: number) =>
      (await boxes({ length_cm: 44.7, width_cm, height_cm, unit_weight_kg: 1.4, channels: item.channels })).channels[0]!.current_fee_usd;
    assert.equal(await replay(34.19, 20.12), 10.69);
    assert.equal(await replay(34.20, 20.12), 10.77);
    assert.equal(await replay(34.20, 20.32), 10.77);
    assert.equal((await boxes({ ...item, ground_zone: 8 })).best_action.first_year_net_usd, 40);
    const missing = await boxes({ ...item, carton_change_usd_per_unit: undefined });
    assert.equal(missing.best_action.decision, 'CHECK_COSTS');
    assert.equal(missing.best_action.has_achievable_savings, false);
    assert.deepEqual((await boxes({ ...item, annual_units: undefined })).best_action.missing, ['annual_units']);
    assert.equal((await boxes({ ...item, channels: ['amazon_fba_us', 'ups_ground'] })).best_action.decision, 'CHECK_MIX');
  });

  it('charges one mold, weights both gains and losses, and takes the least trim that repays', async () => {
    const negative = (await boxes(parcel(cartonBook(100)))).best_action;
    assert.equal(negative.decision, 'SKIP');
    assert.equal(negative.first_year_net_usd, -695);
    assert.equal(negative.min_extra_savings_usd, 695.01);
    const book = cartonBook(400, true);
    const sale = await boxes(parcel(book));
    assert.equal(sale.meta.rate_period, 'CONTRACT');
    assert.equal(sale.best_action.decision, 'PILOT');
    assert.equal(sale.best_action.design_row, 2);
    assert.deepEqual(sale.best_action.rate_rows, [2, 3]);
    assert.deepEqual(sale.best_action.alternatives, [{ row: 2, net_usd: 130 }, { row: 3, net_usd: 350 }]);
    assert.equal(sale.best_action.break_even_units, 715);
    assert.equal(sale.best_action.max_tooling_for_gain_usd, 449.99);
    assert.deepEqual(sale.channels.map(c => c.annual_savings_usd), [1020, -120]);
    assert.deepEqual(sale.best_action.max_packed_mm, [447, 342, 203.2]);
    const gain = async (setup: string) => (await boxes(parcel({ ...book, designs_csv: book.designs_csv.replace(',320,', ',' + setup + ',') }))).best_action;
    assert.equal((await gain('449.99')).first_year_net_usd, .01);
    assert.equal((await gain('450')).design_row, 3);
    const blocked = await boxes({ ...parcel(book), min_inner_mm: { ...dims.min_inner_mm, height: 197.3 } });
    assert.equal(blocked.best_action.decision, 'NO_DROP');
    assert.equal(blocked.best_action.factory_outer_mm, null);
  });

  it('holds missing costs, per-period coverage, wrong weight, zone, measurements, scope or validity without billing', async () => {
    const b = cartonBook(400, true);
    const bad = (find: string, replacement: string) => parcel({ ...b, rates_csv: b.rates_csv.replace(find, replacement) });
    await invalid(boxes, [
      bad('1.4kg', '1.4lb'), bad('447x342x203.2', '447x342x203.1'), bad('C5', 'R5'), bad('208,', '208.1,'),
      bad(',400,', ',401,'), bad('2027-01-09', '2026-12-18'), bad('CARD-1,A', 'CARD-1,Z'), bad('USD', 'EUR'),
      parcel({ ...b, rates_csv: b.rates_csv.split('\n').slice(0, -1).join('\n') }),
      parcel({ ...b, rates_csv: b.rates_csv + '\n' + b.rates_csv.split('\n')[1] }),
      parcel({ ...b, designs_csv: b.designs_csv.replace('0.45', '') }),
      { ...parcel(b), min_inner_mm: undefined }, { ...parcel(b), tooling_cost_usd: 0 },
    ]);
  });
});

const offers_csv = [
  'quote,sku,port,moq,terms,currency,unit,fob,valid_from,valid_to',
  'PRIVATE-BID,CARD-1,CNSHA,1000,FOB,USD,pcs,6.15,2026-11-21,2026-12-01',
  'BIG,CARD-1,CNSHA,3000,FOB,USD,pcs,5.50,2026-11-21,2026-12-01',
].join('\n').replaceAll(',', '\t');
const quotes_csv = [
  header + ',box,resized_total',
  bid('S', 1000, 'ocean_lcl', '2026-12-19', '850,20,80,A,950'),
  bid('A', 1000, 'air_freight', '2026-12-09', '600,20,30,A,650'),
  bid('BIG', 3000, 'ocean_lcl', '2026-12-19', '2100,100,200,A,2400'),
].join('\n');
const resize_csv = [
  'sku,box,channel,currency,basis,current_mm,outer_mm,max_mm,weight,retail,current,target,change_usd,tooling_usd,ship_date,valid_from,valid_to',
  'CARD-1,A,amazon_fba_us,USD,unit,445x340x208,445x340x201.2,447x342x203.2,1.4kg,44.99,12.93,10.77,1.50,200,2026-12-28,2026-10-01,2026-12-31',
].join('\n');
const offer = (patch = {}) => ({
  ...fobExample, package_dims: dims, sellable_units: 1000, freight_per_unit_usd: undefined,
  supplier_quotes: { ...scope, etd_date, offers_csv, quotes_csv, resize_csv, ...patch },
});

describe('R01 FOB combined bid frontier', () => {
  it('finds a joint switch that neither change buys alone, verifies the two cents through #1 and caps demand across MOQs', async () => {
    const result = await reverse(offer());
    const { plan } = result.decision;
    assert.equal(result.decision.action, 'CHECK_FREIGHT');
    assert.equal(result.max_fob_result.max_unit_fob_usd, 5.62);
    assert.equal(result.quote_tier_comparisons[1]?.verdict, 'REJECT');
    assert.equal(result.quote_tier_comparisons[1]?.min_units_to_sell! > 1000, true);
    assert.equal(result.decision.quote_index, 0);
    assert.deepEqual(plan, { mode: 'air_freight', resized: true, offer_row: 2, freight_row: 3, freight_usd: 650,
      sellable: 1000, min_sales: 982, max_fob_usd: 6.3, at_max_left_usd: 3.42, next_cent_over_usd: 7.83,
      at_offer_left_usd: 172.17, max_tooling_usd: 372.17, switch_only_left_usd: -287.83, resize_only_left_usd: -135.52 });
    assert.equal(result.decision.max_freight_usd, 822.17);
    for (const [price, meets] of [[6.30, true], [6.31, false]] as const) {
      const direct = await forward({ hts_code: fobExample.hts_code, quantity: 1000, unit_fob_usd: price,
        shipping_mode: 'air_freight', freight_usd: 650, other_costs_usd: 1700, entry_date: '2026-12-09', include_cpsc_recalls: false,
        pricing: { sale_price_usd: 44.99, target_margin_pct: 22, selling_fee_pct: 33, fulfillment_per_unit_usd: 10.77 } });
      assert.equal(direct.pricing?.meets_target, meets);
    }
    for (const [fee, cap] of [['372.17', 6.15], ['372.18', 6.14]] as const) {
      const output = await reverse(offer({ resize_csv: resize_csv.replace(',200,', ',' + fee + ',') }));
      assert.equal(output.decision.plan?.max_fob_usd, cap);
      assert.equal(output.decision.action, cap === 6.15 ? 'CHECK_FREIGHT' : 'COUNTER');
    }
    const bigger = await reverse(offer({ quotes_csv: quotes_csv.replace('2100,100,200,A,2400', '2200,100,200,A,2500') }));
    assert.deepEqual(bigger.decision.plan, plan);
    const higher = await reverse(offer({ quotes_csv: quotes_csv.replace(',A,650', ',A,822.18') }));
    assert.equal(higher.decision.counter_fob_usd, 6.14);
    const unfit = await reverse({ ...offer(), package_dims: { ...dims, min_inner_mm: { ...dims.min_inner_mm, height: 197.3 } } });
    assert.equal(unfit.decision.plan?.resized, false);
    assert.equal(unfit.decision.plan?.max_fob_usd, 5.89);
    assert.equal(unfit.decision.action, 'COUNTER');
  });

  it('finds the joint modeled option on existing JSON without treating missing fit as verified', async () => {
    const legacy = { ...fobExample, freight_per_unit_usd: undefined, supplier_quotes: [fobExample.supplier_quotes[1]],
      freight_quotes_usd: { ocean_lcl: 950, air_freight: 650 },
      package_dims: { ...dims, carton_change_usd_per_unit: 1.5, tooling_cost_usd: 200 } };
    const combined = await reverse(legacy);
    assert.equal(combined.decision.plan?.max_fob_usd, 6.3);
    assert.ok(combined.meta.warnings.includes('FBA_MODELED'));
    const noFit = await reverse({ ...legacy, package_dims: { ...legacy.package_dims, min_inner_mm: undefined, wall_thickness_mm: undefined } });
    assert.equal(noFit.decision.plan, undefined);
    const dated = await reverse({ ...legacy, hts_code: '3923210095', entry_date: '2027-01-10' });
    assert.deepEqual(dated.decision, { action: 'VERIFY_INPUTS' });
    assert.ok(dated.meta.warnings.includes('301_CLAIM_EXPIRED'));
    assert.ok(dated.duty_and_clearance_basis.section_301_exclusion!.max_fob_without_exclusion_usd < dated.max_fob_result.max_unit_fob_usd);
    const stale = await reverse(offer({ quotes_csv: quotes_csv.replace('2026-12-09', '2026-12-20') }));
    assert.deepEqual(stale.decision, { action: 'VERIFY_INPUTS' });
  });

  it('rejects missing, conflicting, expired, over-limit and mismatched source rows without charging', async () => {
    const bad = (find: string, replacement: string) => offer({ offers_csv: offers_csv.replace(find, replacement) });
    await invalid(reverse, [
      bad('FOB', 'EXW'), bad('USD', 'CNY'), bad('PRIVATE-BID', 'BIG'), bad('CNSHA', 'CNNGB'), bad('pcs', 'ctn'),
      bad('6.15', ''), bad('CARD-1', 'CARD-2'), bad('2026-12-01', '2026-11-26'),
      offer({ quotes_csv: quotes_csv.split('\n').slice(0, -1).join('\n') }),
      offer({ resize_csv: undefined }), offer({ resize_csv: resize_csv.replace('44.99', '45.00') }),
      offer({ quotes_csv: quotes_csv.replace('A,650', 'C,650') }), offer({ quotes_csv: quotes_csv.replace('A,650', 'A,') }),
      offer({ offers_csv: [offers_csv, ...Array(5).fill(offers_csv.split('\n')[1])].join('\n') }),
      { ...offer(), sellable_units: undefined }, { ...offer(), fulfillment_fee_usd: 4.5 },
      { ...offer(), freight_usd: 0 }, { ...offer(), package_dims: undefined },
    ]);
  });

  it('charges only the landed-cost request and never bills individual R01 calculations', async () => {
    const { rawKey, balance } = account(rt);
    await forward(order(), rawKey);
    assert.equal(balance(), 88);
    await boxes(parcel(cartonBook(400)));
    await reverse(offer());
    assert.equal(balance(), 88);
  });
});

// Copied quotation body, and tab-separated cells from a factory and a 3PL.
// Freight charges can arrive out of order. Row numbers point to each bid.
const dispatch = [
  '货号：CARD-1；FOB 上海 → 洛杉矶；整票 USD（不含关税及CBP费用）',
  '有效期：2026/11/20 至 2026/11/30；ETD：2026/11/28',
  '报价号：A-01；空运；500件；工厂报价号：PRIVATE-BID；箱号：A；预计入境日：2026/12/09',
  '报价号：S-08；海运拼箱；500件；工厂报价号：PRIVATE-BID；箱号：A；预计入境日：2026/12/19',
  '[S-08] 海运费：USD 90/CBM × 5 CBM；最低收费：600；燃油：20',
  '[A-01] 空运费：USD 12/kg × 50 kg；燃油附加费：$25；本地费：$15；合计：$640',
  '[S-08] 目的港费：9；文件费：10；总计：639',
].join('\n');
const invoice = [
  '报价编号,货号,FOB港口,数量(件),FOB单价(美元/件),总金额(美元),箱型编号,报价日期,有效期至',
  'PRIVATE-BID,CARD-1,上海,500,2.40,"1,200.00",A,2026/11/21,2026/12/01',
].join('\n');
const factory = [
  'Quotation No.\tSKU\tIncoterms\tQuantity (PCS)\tUnit Price (USD/pc)\tAmount (USD)\tQuote Date\tValid Until',
  'PRIVATE-BID\tCARD-1\tFOB Shanghai\t1,000\t$6.15\t$6,150.00\t2026/11/21\t2026/12/01',
].join('\n');
const warehouse = [
  '仓配报价号,工厂报价号,货号,启运港,数量(件),箱号,方案,仓配服务,外箱尺寸(cm),最大计费尺寸(cm),毛重(kg),售价(USD),配送费(USD/件),包材费(USD/件),模具费(USD),出库日,生效日,失效日,最小内径(mm),单壁厚(mm),公差(mm)',
  'W-7,PRIVATE-BID,CARD-1,上海,1000,B,改箱,FBA US,44.5×34×20.12,44.7×34.2×20.32,1.4,44.99,10.77,1.85,200,2026/12/28,2026/10/01,2026/12/31,430x320x190,2,2',
  'W-7,PRIVATE-BID,CARD-1,上海,1000,A,现箱,FBA US,44.5×34×20.8,44.7×34.2×21,1.4,44.99,12.93,0.35,0,2026/12/28,2026/10/01,2026/12/31,430x320x190,2,2',
].join('\n');
const logistics = [
  'SKU: CARD-1 | FOB Shanghai -> Los Angeles | USD / shipment excl. duty & CBP | ETD: 2026/11/28',
  'Valid: 2026/11/20 to 2026/11/30 | Supplier Ref: PRIVATE-BID | 1,000 pcs',
  'Quote #F-8 | Box: B | Air | CBP Entry: 2026/12/09',
  'Freight: USD 600 | Fuel: 20 | Local: 30 | Total: $650',
  'Quote #L-1 | Box: A | LCL | CBP Entry: 2026/12/19',
  'Ocean Freight: USD 17/cbm x 50 cbm | Fuel: 20 | Local: 80 | Total: $950',
  'Quote #L-2 | Box: B | LCL | CBP Entry: 2026/12/19',
  'Freight: USD 850 | Fuel: 20 | Local: 80 | Total: $950',
  'Quote #F-7 | Box: A | Air | CBP Entry: 2026/12/09',
  'Freight: USD 600 | Fuel: 20 | Local: 30 | Total: $650',
].join('\n');
const originalDispatch = (quotes = dispatch, receipt = invoice) => ({ ...order(quotes), unit_fob_usd: receipt });
const originalOffer = (quotes = logistics, rates = warehouse, offers = factory) => ({
  ...offer({ offers_csv: offers, quotes_csv: quotes, resize_csv: rates }), package_dims: undefined,
});

describe('original freight, factory and warehouse documents', () => {
  it('reads multiline POL/POD carrier terms and reconciles stated extensions in both unit orders', async () => {
    const body = [
      'SKU: CARD-1', 'POL: Shanghai', 'POD: Los Angeles', 'Incoterms: FOB', 'Currency: USD',
      'Basis: per shipment', 'Excludes: Duty and CBP fees', 'Quantity: 500 pcs', 'ETD: 2026/11/28',
      'Valid from: 2026/11/20', 'Valid through: 2026/11/30',
      'Quote No.: FWD-A', 'Mode: Air Freight', 'CBP Entry: 2026/12/09',
      'Freight: 50 kg x USD 12/kg = $600.00', 'Fuel: $25', 'Local: $15', 'Total: USD 640',
      'Quote No.: FWD-B', 'Mode: LCL', 'CBP Entry: 2026/12/19',
      'Freight: USD 90/cbm x 5 cbm = $450', 'Minimum: $600', 'Fuel: $20', 'Local: $19', 'Total: USD 639',
    ].join('\n');
    const selected = await forward(order(body));
    assert.equal(selected.booking?.row, 12);
    assert.equal(selected.booking?.challenger_row, 19);
    assert.equal(selected.booking?.cap_before_fees_usd, 599.49);
    await invalid(landed.routePath, [order(body.replace('= $450', '= $450.01')),
      order(body.replace('Duty and CBP fees', 'Duty only')), order(body.replace('per shipment', 'per carton')),
      order(body.replace('Shanghai', 'Ningbo')), order(body.replace('FOB', 'DDP'))]);
  });

  it('takes the shared ETD from source text and never treats a port ETA as CBP entry', async () => {
    assert.equal((await forward({ ...originalDispatch(), etd_date: undefined })).booking?.candidate, 'air_freight');
    const merged = originalOffer();
    assert.equal((await reverse({ ...merged, supplier_quotes: { ...merged.supplier_quotes, etd_date: undefined } }))
      .decision.plan?.max_fob_usd, 6.30);
    await invalid(landed.routePath, [
      originalDispatch(dispatch.replace('预计入境日', '预计到港日')),
      originalDispatch(dispatch.replace('ETD：2026/11/28', 'ETD：2026/11/29')),
      originalDispatch(dispatch.replace('预计入境日', 'ETA: 2026/12/10；预计入境日')),
    ]);
  });

  it('#1 reads unpivoted charges and a Chinese invoice, then prices an executable minimum', async () => {
    const quoted = await forward(originalDispatch());
    assert.equal(quoted.booking?.action, 'SELECT');
    assert.equal(quoted.booking?.row, 3);
    assert.equal(quoted.booking?.challenger_row, 4);
    assert.equal(quoted.booking?.offer_row, 2);
    assert.equal(quoted.booking?.landed_usd, 2174.58);
    const direct = dispatch.replaceAll('工厂报价号：PRIVATE-BID；箱号：A；', '');
    assert.equal((await forward(order(direct))).booking?.landed_usd, 2174.58);
    assert.deepEqual(quoted.booking?.renegotiate, ['minimum']);
    assert.equal(quoted.booking?.cap_before_fees_usd, 599.49);
    const lower = dispatch.replace('收费：600', '收费：599.49').replace('总计：639', '总计：638.49');
    assert.equal((await forward(originalDispatch(lower))).booking?.candidate, 'ocean_lcl');
    const shuffled = dispatch.split('\n');
    shuffled.push(shuffled.splice(4, 1)[0]!);
    assert.deepEqual((await forward(originalDispatch(shuffled.join('\n')))).booking, quoted.booking);
    const after = await forward(originalDispatch(dispatch.replace('2026/12/19', '2026/12/20')));
    assert.equal(after.booking?.action, 'VERIFY');
    assert.deepEqual(after.booking?.unpriced_dates, [4]);
  });

  it('R01 FOB joins separate old/new carton quotes by factory reference and box, and reconstructs the pack', async () => {
    const value = await reverse(originalOffer());
    assert.equal(value.decision.action, 'CHECK_FREIGHT');
    assert.equal(value.decision.plan?.freight_row, 3);
    assert.equal(value.decision.plan?.original_freight_row, 9);
    assert.deepEqual(value.decision.plan?.fulfillment_rows, [3, 2]);
    assert.equal(value.decision.plan?.max_fob_usd, 6.3);
    assert.equal(value.decision.plan?.at_offer_left_usd, 172.17);
    assert.equal(value.decision.plan?.max_tooling_usd, 372.17);
    assert.deepEqual(value.packaging_headroom_opportunity.factory_outer_mm, [445, 340, 201.2]);
    const more = logistics.replace('Local: 30 | Total: $650', 'Local: 202.18 | Total: $822.18');
    const changed = await reverse(originalOffer(more));
    assert.equal(changed.decision.action, 'COUNTER');
    assert.equal(changed.decision.counter_fob_usd, 6.14);
    const reverseRows = warehouse.split('\n');
    const shuffled = await reverse(originalOffer(logistics, [reverseRows[0], reverseRows[2], reverseRows[1]].join('\n')));
    assert.equal(shuffled.decision.plan?.at_offer_left_usd, 172.17);
    assert.deepEqual(shuffled.decision.plan?.fulfillment_rows, [2, 3]);
    const stale = await reverse(originalOffer(logistics.replaceAll('2026/12/19', '2026/12/20')));
    assert.deepEqual(stale.decision, { action: 'VERIFY_INPUTS' });
    assert.deepEqual(stale.meta.unpriced_freight_rows, [5, 7]);
  });

  it('keeps natural shipment and warehouse rows on their original MOQ even in different file orders', async () => {
    const suppliers = factory + '\nVOLUME\tCARD-1\tFOB Shanghai\t3,000\t$5.50\t$16,500\t2026/11/21\t2026/12/01';
    const other = warehouse.split('\n').slice(1).join('\n').replaceAll('W-7,PRIVATE-BID', 'W-8,VOLUME').replaceAll(',1000,', ',3000,');
    const merged = warehouse.replace('\n', '\n' + other + '\n');
    const lines = logistics.replace(' | Supplier Ref: PRIVATE-BID | 1,000 pcs', '')
      .replaceAll(' | Box:', ' | Supplier Ref: PRIVATE-BID | 1,000 pcs | Box:');
    const extra = ['A', 'B'].map(box => 'Quote #XL-' + box + ' | Supplier Ref: VOLUME | 3,000 pcs | Box: ' + box +
      ' | LCL | CBP entry: 2026/12/19\nFreight: $2,100 | Fuel: $100 | Local: $200 | Total: $2,400').join('\n');
    const quotes = lines + '\n' + extra;
    const res = await reverse(originalOffer(quotes, merged, suppliers));
    assert.equal(res.quote_tier_comparisons[1]?.verdict, 'REJECT');
    assert.equal(res.decision.plan?.offer_row, 2);
    assert.deepEqual(res.decision.plan?.fulfillment_rows, [5, 4]);
    assert.equal(res.decision.plan?.at_offer_left_usd, 172.17);
    await invalid(reverse, [
      originalOffer(quotes.replace('Ref: VOLUME', 'Ref: PRIVATE-BID'), merged, suppliers),
      originalOffer(quotes, merged.replace('VOLUME', 'PRIVATE-BID'), suppliers),
      originalOffer(quotes, warehouse, suppliers),
    ]);
  });

  it('refuses unmatched references, orphan charges, unit errors and unbalanced totals before billing #1', async () => {
    const bad = (find: string, replacement: string) => originalDispatch(dispatch.replace(find, replacement));
    const price = (find: string, replacement: string) => originalDispatch(dispatch, invoice.replace(find, replacement));
    await invalid(landed.routePath, [
      bad('A-01；', 'S-08；'), bad('[S-08]', '[Q-00]'), bad('报价号：PRIVATE-BID', '报价号：Q-3'),
      bad('箱号：A', '箱号：C'), bad('上海', '宁波'), bad('洛杉矶', '长滩'), bad('500件', '499件'),
      bad('2026/11/30', '2026/11/27'), bad('500件', '500箱'), bad('整票 USD', '整票 HKD'),
      bad('最低收费：600；', ''), bad('本地费：$15；', ''), bad('文件费：10', '文件费：9.99'), bad('总计：639', ''),
      bad('50 kg', '50 cbm'), bad('12/kg × 50 kg', '120/kg × 5 kg'), bad('90/CBM × 5 CBM', '9000/CBM × 0.05 CBM'),
      bad('90/CBM', '89/CBM；海运费：90/CBM'), bad('12/kg', '12.001/kg'), bad('空运费', '海运费'),
      bad('燃油：20', '燃油：20；保险费：9'), bad('燃油：20', '燃油：20；燃油：20'),
      price('上海', '宁波'), price('1,200.00', '1,200.01'), price('美元/件', '美元/箱'),
      price('1,200.00', '1,20.00'), price('2026/12/01', '2026/11/21'), price('CARD-1', 'CARD-2'),
      originalDispatch(dispatch + '\n'.repeat(160)), originalDispatch(dispatch + '\n' + '字'.repeat(3000)),
      { ...originalDispatch(), freight_usd: 640 },
    ]);
  });

  it('stops missing, duplicated, expired or conflicting warehouse and inbound evidence before R01 can use a supplier quote', async () => {
    const rate = (find: string, replacement: string) => originalOffer(logistics, warehouse.replace(find, replacement));
    const bad = (find: string, replacement: string) => originalOffer(logistics.replace(find, replacement));
    const supplier = (find: string, replacement: string) => originalOffer(logistics, warehouse, factory.replace(find, replacement));
    await invalid(reverse, [
      rate('W-7', 'W-8'), rate('PRIVATE-BID', 'UNKNOWN'), rate('CARD-1', 'OTHER'), rate('1000', '3000'),
      rate('上海', '宁波'), rate('FBA US', 'FBA CA'), rate('1.4,', '1.5,'), rate('44.99', '45.00'),
      rate('改箱', '现箱'), rate('B,改箱', 'A,改箱'), rate('20.32', '20.31'),
      rate('430x320x190', '430x320x192'), rate('190,2,2', '190,,2'), rate('12/31', '12/27'),
      rate('12/28', '12/27'), rate('包材费(USD/件)', '包材费(CNY/件)'), rate('配送费(USD/件)', 'fee'),
      originalOffer(logistics, warehouse.split('\n').slice(0, -1).join('\n')),
      originalOffer(logistics.split('\n').slice(0, -2).join('\n')), bad('1,000 pcs', '1000 boxes'),
      bad('Box: B', 'Box: A'), bad('PRIVATE-BID', 'UNKNOWN'), bad('F-7', 'F-8'), bad('2026/12/09', '2026/12/10'),
      bad('17/cbm x 50 cbm', '170/cbm x 5 cbm'), bad('Local: 30', 'Local: 29.99'),
      supplier('Shanghai', 'Ningbo'), supplier('6,150.00', '6,150.01'), supplier('FOB', 'EXW'),
      supplier('USD/pc', 'USD/ctn'), supplier('1,000', '1,001'), supplier('2026/12/01', '2026/11/26'),
      { ...originalOffer(), package_dims: { ...dims, width_cm: 35 } },
      { ...originalOffer(), package_dims: { ...dims, wall_thickness_mm: .1 } },
    ]);
  });

  it('holds manual CBP pricing outside the coverage of its own dated fee table', async () => {
    const manual = { ...fobExample, hts_code: undefined, duty_rate_pct: 12.5, chapter99_applies: true };
    const last = await reverse({ ...manual, entry_date: '2027-09-30' });
    assert.equal(last.meta.warnings.includes('CBP_OUTSIDE_ENTRY_DATE'), false);
    for (const entry_date of ['2026-09-30', '2027-10-01']) {
      const held = await reverse({ ...manual, entry_date });
      assert.deepEqual(held.decision, { action: 'VERIFY_INPUTS' });
      assert.ok(held.meta.warnings.includes('CBP_OUTSIDE_ENTRY_DATE'));
    }
  });

  it('refuses contradictory or incomplete CBP metadata even when duty is supplied manually', async () => {
    // Simulate a broken runtime snapshot in this isolated test process.
    const fees = rt.maxFobReverseCalcService['deps'].cbpRules;
    const saved = { ...fees };
    const { rawKey, balance } = account(rt);
    const manual = { ...fobExample, hts_code: undefined, duty_rate_pct: 12.5, entry_date: '2026-12-09' };
    try {
      for (const bad of [{ fiscal_year: 'FY2028' }, { effective_to: '2027-02-31' }, { authority: '' }]) {
        Object.assign(fees, saved, bad);
        const response = await post(landed.routePath, originalDispatch(), rawKey);
        assert.equal(response.status, 503);
        assert.match(await response.text(), /TARIFF_VERSION_MISMATCH/);
        for (const input of [originalOffer(), manual]) {
          assert.throws(() => reverse(input), { httpStatus: 503, code: 'TARIFF_VERSION_MISMATCH' });
        }
      }
      assert.equal(balance(), 100);
    } finally { Object.assign(fees, saved); }
  });
});

const redate = (s: string) => s.replaceAll('2026/11/28', '2026/12/21')
  .replaceAll('2026/11/30', '2026/12/31').replaceAll('2026/12/01', '2026/12/31')
  .replaceAll('2026/12/09', '2026/12/24').replaceAll('2026/12/19', '2026/12/27');
const currentScope = { as_of: '2026-12-20', etd_date: '2026-12-21' };
const todayForward = (extra = {}) => {
  const item = originalDispatch(redate(dispatch), redate(invoice));
  return { ...item, etd_date: currentScope.etd_date, freight_usd: { ...item.freight_usd, as_of: currentScope.as_of, ...extra } };
};
const todayReverse = (extra = {}) => {
  const item = originalOffer(redate(logistics), warehouse, redate(factory));
  return { ...item, supplier_quotes: { ...item.supplier_quotes, ...currentScope, ...extra } };
};

// Synthetic all-in government charge ceilings at these exact invoices.
// These are private quote examples, not published or verified tax rates.
const capHeader = 'issuer,ref,freight,sku,hts,origin,lane,qty,mode,box,entry,valid_from,valid_to,fob_usd,duty_usd,mpf_usd,hmf_usd,other_usd,total_cap_usd';
const brokerCaps = (qty: number, rows: [string, string, string, string][]) => {
  const reverse = qty === 1000;
  return [capHeader, ...rows.map(([id, box, duty, total], i) => {
    const air = id.startsWith('A') || id.startsWith('F');
    return ['PRIVATE-BID', 'R-' + i, id, scope.sku, reverse ? '9503000073' : '9504400000', 'CN', scope.lane,
      qty, air ? 'air_freight' : 'ocean_lcl', box, air ? '2026-12-24' : '2026-12-27', '2026-12-20', '2026-12-31',
      reverse ? '6150' : '1200', duty, '34.58', air ? '0' : reverse ? '7.69' : '1.50', '0', total].join(',');
  })].join('\n');
};
const forwardCaps = brokerCaps(500, [['S-08', 'A', '204.27', '240.35'], ['A-01', 'A', '204.78', '239.36']]);
const reverseCaps = brokerCaps(1000, [['L-2', 'B', '940.92', '983.19'], ['F-7', 'A', '940.92', '975.50'],
  ['L-1', 'A', '940.92', '983.19'], ['F-8', 'B', '940.92', '975.50']]);

describe('future entries under dated quotes, without extrapolating tariffs', () => {
  it('joins a broker export with separate POL and POD, preserving the named cap, currency and exact HTS', async () => {
    const raw = [
      'Broker ID\tBroker Quote No.\tFreight Quote No.\tSKU\tHTSUS\tCountry of Origin\tPOL\tPOD\tQuantity (PCS)\tMode\tCarton ID\tCBP Entry\tValid From\tValid Until\tFOB Value (USD)\tDuty (USD)\tMPF (USD)\tHMF (USD)\tOther Gov Fees (USD)\tGovernment Cap (USD)',
      'PRIVATE-BID\tR-0\tS-08\tCARD-1\t9504.40.0000\tCN\tShanghai\tLos Angeles\t500\tLCL\tA\t2026/12/27\t2026/12/20\t2026/12/31\t$1,200.00\t$204.27\t34.58\t1.50\t0\t$240.35',
      'PRIVATE-BID\tR-1\tA-01\tCARD-1\t9504.40.0000\tCN\tShanghai\tLos Angeles\t500\tAir Freight\tA\t2026/12/24\t2026/12/20\t2026/12/31\t$1,200.00\t204.78\t34.58\t0\t0\t239.36',
    ].join('\n');
    const read = (broker_csv: string) => todayForward({ broker_csv });
    assert.deepEqual((await forward(read(raw))).booking, (await forward(read(forwardCaps))).booking);
    const chinese = reverseCaps.replace(capHeader,
      '报关行编号,报关报价号,货代报价号,货号,美国税号,原产地,启运港,目的港,数量(件),运输方式,箱号,预计入境日,生效日,有效期至,FOB总额(USD),关税(USD),MPF(USD),HMF(USD),其他政府费用(USD),政府税费上限(USD)')
      .replaceAll(scope.lane, '上海,洛杉矶').replaceAll('air_freight', '空运').replaceAll('ocean_lcl', '海运拼箱');
    assert.deepEqual((await reverse(todayReverse({ broker_csv: chinese }))).customs_limit,
      (await reverse(todayReverse({ broker_csv: reverseCaps }))).customs_limit);
    await invalid(landed.routePath, [read(raw.replace('Government Cap', 'Estimated Tax')),
      read(raw.replace('Los Angeles', 'Long Beach')), read(raw.replace('POD', 'lane')),
      read(raw.replace('Duty (USD)', 'Duty (CNY)')), read(raw.replace('9504.40.0000', '950.440.0000'))]);
  });

  it('#1 never mixes a historical target flag with a private ceiling for the same entry', async () => {
    const broker_csv = forwardCaps.replaceAll('2026-12-20', '2026-11-27')
      .replace('12-24', '12-09').replace('12-27', '12-19').replace('204.78', '304.78')
      .replace('239.36', '339.36').replace('204.27', '304.27').replace('240.35', '340.35');
    const item = originalDispatch();
    const linked = { ...item, freight_usd: { ...item.freight_usd, broker_csv } };
    const result = await forward(linked);
    assert.equal(result.booking?.action, 'VERIFY');
    assert.equal(result.booking?.customs_limits?.at_caps?.margin_room_usd, -99.99);
    assert.equal(result.pricing?.meets_target, undefined);
    assert.equal(result.shipping_comparison?.lowest_meets_target, undefined);
    const { rawKey, balance } = account(rt);
    const belowDuty = broker_csv.replace('304.27', '149.99').replace('340.35', '186.07');
    const mismatch = await post(landed.routePath, { ...item, freight_usd: { ...item.freight_usd, broker_csv: belowDuty } }, rawKey);
    assert.equal(mismatch.status, 400);
    assert.match(await mismatch.text(), /BROKER_FEE_MISMATCH/);
    assert.equal(balance(), 100);
  });

  it('#1 retains all four dated customs comparisons and source rows under the response cap', async () => {
    const [header, sea, air] = forwardCaps.split('\n');
    const broker_csv = [header, sea, air, sea!.replace('R-0,S-08', 'R-2,S-09').replace('ocean_lcl', 'ocean_fcl'),
      air!.replace('R-1,A-01', 'R-3,A-02').replace('air_freight', 'express_air')].join('\n');
    const quotes_csv = redate(dispatch + '\n' + dispatch.split('\n').slice(2).join('\n')
      .replaceAll('A-01', 'A-02').replaceAll('S-08', 'S-09').replace('空运；', '快递；').replace('海运拼箱', '海运整柜'));
    const result = await forward(todayForward({ broker_csv, quotes_csv }));
    assert.equal(result.booking?.action, 'VERIFY');
    assert.equal(result.booking?.offer_row, 2);
    assert.deepEqual(result.booking?.unpriced_dates, [3, 4, 8, 9]);
    assert.deepEqual(result.booking?.customs_limits?.max_delta_to_win_usd,
      { express_air: -.01, ocean_lcl: .99, ocean_fcl: .99 });
    assert.equal(result.booking?.customs_limits?.at_caps?.freight_row, 9);
    assert.equal(result.booking?.customs_limits?.at_caps?.broker_row, 4);
  });

  it('#1 compares same-invoice broker caps at the one-cent crossover while keeping VERIFY', async () => {
    const first = await forward(todayForward({ broker_csv: forwardCaps }));
    assert.equal(first.booking?.action, 'VERIFY');
    assert.deepEqual(first.booking?.customs_limits?.at_caps, { mode: 'ocean_lcl', freight_row: 4, broker_row: 2,
      cap_usd: 240.35, landed_usd: 2229.35, margin_room_usd: .01 });
    assert.equal(first.pricing?.meets_target, undefined);
    const tie = forwardCaps.replace('204.27', '204.28').replace('240.35', '240.36');
    const second = await forward(todayForward({ broker_csv: tie }));
    assert.equal(second.booking?.customs_limits?.at_caps?.mode, 'air_freight');
    assert.equal(second.booking?.customs_limits?.at_caps?.margin_room_usd, 0);
    const late = await forward(todayForward({ broker_csv: forwardCaps, enter_by: '2026-12-26' }));
    assert.equal(late.booking?.customs_limits?.at_caps?.mode, 'air_freight');
    assert.equal((await forward(todayForward())).booking?.customs_limits?.at_caps, undefined);
  });

  it('R01 FOB binds broker ceilings to the actual box and invoice, never to a revised FOB', async () => {
    const first = await reverse(todayReverse({ broker_csv: reverseCaps }));
    assert.deepEqual(first.decision, { action: 'VERIFY_INPUTS' });
    assert.deepEqual(first.customs_limit?.at_cap, { broker_row: 5, cap_usd: 975.5, margin_room_usd: 0 });
    const higher = reverseCaps.replaceAll('940.92', '940.93').replaceAll('975.50', '975.51').replaceAll('983.19', '983.20');
    const slight = await reverse(todayReverse({ broker_csv: higher }));
    assert.equal(slight.customs_limit?.at_cap?.margin_room_usd, -.01);
    assert.deepEqual(slight.decision, { action: 'VERIFY_INPUTS' });
    const cheaperSea = reverseCaps.replace('940.92', '600.92').replace('983.19', '643.19');
    const alternative = await reverse(todayReverse({ broker_csv: cheaperSea }));
    assert.equal(alternative.customs_limit?.mode, 'ocean_lcl');
    assert.equal(alternative.customs_limit?.max_total_usd, 675.50);
    assert.equal(alternative.customs_limit?.at_cap?.margin_room_usd, 32.31);
    const offers_csv = redate(factory).replace('6.15', '6.16').replace('6,150.00', '6,160.00');
    await invalid(reverse, [todayReverse({ broker_csv: reverseCaps, offers_csv }),
      todayReverse({ broker_csv: reverseCaps.replace('L-2', 'L-1') }),
      todayReverse({ broker_csv: reverseCaps.replace('lcl,B', 'lcl,A') })]);
  });

  it('rejects unidentified, expired, duplicated or misapplied caps and unbalanced components before charging', async () => {
    const bad = (term: string, value: string) => todayForward({ broker_csv: forwardCaps.replace(term, value) });
    await invalid(landed.routePath, [
      bad('PRIVATE-BID', ''), bad('R-0', 'R-1'), bad('S-08', 'A-01'), bad('9504400000', '9503000073'),
      bad('CARD-1', 'CARD-2'), bad('CNSHA-USLAX', 'CNNGB-USLAX'), bad('12-31', '12-26'), bad('12-20', '12-21'),
      bad('12-27', '12-26'), bad('1200', '1199.99'), bad('500,', '501,'), bad('240.35', '240.34'),
      bad('ocean_lcl', 'air_freight'), bad('34.58', ''), bad('1.50,0,', '1.50,,'),
      todayForward({ broker_csv: forwardCaps.split('\n').slice(0, 2).join('\n') }),
      { ...todayForward({ broker_csv: forwardCaps }), hts_code: '950440' },
    ]);
    const { balance } = account(rt);
    const badFees = reverseCaps.replace('7.69,0,983.19', '0,0,975.50');
    assert.throws(() => reverse(todayReverse({ broker_csv: badFees })), { httpStatus: 400, code: 'BROKER_FEE_MISMATCH' });
    assert.equal(balance(), 100);
  });

  it('#1 removes identical invoice costs and solves a signed strict customs spread and independent margin ceilings', async () => {
    const x = await forward(todayForward());
    assert.equal(x.booking?.action, 'VERIFY');
    assert.equal(x.pricing?.meets_target, undefined);
    const caps = x.booking?.customs_limits;
    assert.equal(caps?.reference, 'air_freight');
    assert.deepEqual(caps?.max_delta_to_win_usd, { ocean_lcl: .99 });
    assert.deepEqual(caps?.max_total_usd, { air_freight: 239.36, ocean_lcl: 240.36 });
    const changed = await forward({ ...todayForward(), other_costs_usd: 160, shipping_mode: 'ocean_lcl' });
    assert.deepEqual(changed.booking?.customs_limits?.max_delta_to_win_usd, { air_freight: -1.01 });
    assert.equal(changed.booking?.customs_limits?.max_total_usd?.air_freight, 229.36);
    const late = await forward(todayForward({ enter_by: '2026-12-26' }));
    assert.deepEqual(late.booking?.customs_limits?.max_total_usd, { air_freight: 239.36 });
    assert.equal((await forward(todayForward({ enter_by: '2026-12-23' }))).booking?.customs_limits, undefined);
    const noSale = await forward({ ...todayForward(), pricing: undefined });
    assert.equal(noSale.booking?.customs_limits?.max_total_usd, undefined);
    assert.equal(noSale.booking?.customs_limits?.max_delta_to_win_usd.ocean_lcl, .99);
  });

  it('R01 FOB solves the total government charge room at the offered FOB, not a future tariff', async () => {
    const original = await reverse(todayReverse());
    assert.deepEqual(original.decision, { action: 'VERIFY_INPUTS' });
    assert.deepEqual(original.customs_limit, { offer_row: 2, freight_row: 3, mode: 'air_freight', resized: true,
      invoice_usd: 6150, entry: '2026-12-24', max_total_usd: 975.5 });
    // Independent invoice extension. 44,990 × .45 - 10,770 - 1,700 - 6,150 - 650.
    for (const [price, total, room] of [['6.30', '6,300.00', 825.50], ['6.31', '6,310.00', 815.50]] as const) {
      const offers_csv = redate(factory).replace('6.15', price).replace('6,150.00', total);
      assert.equal((await reverse(todayReverse({ offers_csv }))).customs_limit?.max_total_usd, room);
    }
    const lostFit = await reverse(todayReverse({ resize_csv: warehouse.replaceAll('430x320x190', '430x320x199') }));
    assert.equal(lostFit.customs_limit?.resized, false);
    assert.equal(lostFit.customs_limit?.max_total_usd, 515.50);
    const loss = await reverse({ ...todayReverse(), other_costs_usd: 975.51 });
    assert.equal(loss.customs_limit?.max_total_usd, null);
    assert.equal(loss.customs_limit?.gap_before_customs_usd, .01);
    assert.equal((await reverse(originalOffer())).customs_limit, undefined);
  });
});

describe('bounded quote exports', () => {
  it('prices all three channels and both periods for four cartons or stops before a debit on overflow', async () => {
    const designs = [tooling], rates = [card];
    for (const [i, box] of ['A', 'B', 'C', 'D'].entries()) {
      designs.push(design.replace(',A,', ',' + box + ',').replace('201.2', String(201 - i)));
      for (const channel of ['amazon_fba_us', 'ups_ground', 'fedex_ground']) {
        for (const period of ['regular', 'peak']) {
          rates.push(['CARD-1', box, channel, channel === 'amazon_fba_us' ? 'US' : 'C5', period,
            '2026-12-19,500,USD,unit,445x340x208,447x342x203.2,1.4kg,20,17,2026-10-01,2027-01-09'].join(','));
        }
      }
    }
    const full = { sku: scope.sku, as_of: scope.as_of, designs_csv: designs.join('\n'), rates_csv: rates.join('\n') };
    const all = { ...parcel(full), annual_units: 3000, channels: ['amazon_fba_us', 'ups_ground', 'fedex_ground'] };
    const out = await boxes(all);
    assert.equal(out.channels.length, 3);
    assert.equal(out.best_action.alternatives?.length, 4);
    assert.equal(out.best_action.first_year_net_usd, 7330);
    assert.equal(out.best_action.rate_rows?.length, 6);
    await invalid(boxes, [{ ...all, merchant_quotes: { ...full, rates_csv: full.rates_csv + '\n' + rates[1] } }]);
  });

  it('bounds a six-tier four-mode two-box comparison and refuses a seventh supplier tier', async () => {
    const suppliers = [offers_csv.split('\n')[0]!];
    const quotes = [quotes_csv.split('\n')[0]!];
    for (let q = 1000; q <= 1005; q++) {
      suppliers.push(offers_csv.split('\n')[1]!.replace('PRIVATE-BID', 'Q' + q).replace('1000', String(q)));
      for (const [i, mode] of ['air_freight', 'ocean_lcl', 'ocean_fcl', 'express_air'].entries()) {
        quotes.push(bid(q + '-' + i, q, mode, '2026-12-19', (600 + i * 300) + ',20,30,A,' + (650 + i * 300)));
      }
    }
    const full = { offers_csv: suppliers.join('\n'), quotes_csv: quotes.join('\n') };
    const out = await reverse(offer(full));
    assert.equal(out.quote_tier_comparisons.length, 6);
    assert.equal(out.decision.plan?.max_fob_usd, 6.3);
    await invalid(reverse, [offer({ ...full, offers_csv: full.offers_csv + '\n' + suppliers[1] })]);
  });
});

// A synthetic private schedule for a single planned order. The rates below
// are fixture terms only. Re-price CBP charges from the covered fiscal year.
const rateHeader = 'Broker ID\tBroker Quote No.\tFreight Quote No.\tSKU\tHTSUS\tCountry of Origin\tPOL\tPOD\tQuantity (PCS)\tMode\tCarton ID\tCBP Entry\tValid From\tValid Until\tMin FOB (USD)\tMax FOB (USD)\tTotal Duty Rate (%)\tSpecific Duty (USD)\tOther Gov Fees (USD)\tFee Basis\tChapter 99';
const brokerRates = [
  rateHeader,
  'PRIVATE-BID\tQ-1\tL-2\tCARD-1\t9503.00.0073\tCN\tShanghai\tLos Angeles\t1,000\tLCL\tB\t2026/12/27\t2026/12/20\t2026/12/31\t$5,800.00\t$7,000.00\t14%\t8\t5\tCBP FY2027\tYes',
  'PRIVATE-BID\tQ-2\tF-7\tCARD-1\t9503.00.0073\tCN\tShanghai\tLos Angeles\t1,000\tAir\tA\t2026/12/24\t2026/12/20\t2026/12/31\t$5,800.00\t$7,000.00\t14%\t8\t5\tCBP FY2027\tYes',
  'PRIVATE-BID\tQ-3\tL-1\tCARD-1\t9503.00.0073\tCN\tShanghai\tLos Angeles\t1,000\tLCL\tA\t2026/12/27\t2026/12/20\t2026/12/31\t$5,800.00\t$7,000.00\t14%\t8\t5\tCBP FY2027\tYes',
  'PRIVATE-BID\tQ-4\tF-8\tCARD-1\t9503.00.0073\tCN\tShanghai\tLos Angeles\t1,000\tAir\tB\t2026/12/24\t2026/12/20\t2026/12/31\t$5,800.00\t$7,000.00\t14%\t8\t5\tCBP FY2027\tYes',
].join('\n');
const requote = (price: string, total: string) => redate(factory).replace('6.15', price).replace('6,150.00', total);

describe('R01 FOB dated broker ranges', () => {
  it('solves the highest in-range whole cent and independently replays both invoices with the same broker terms', async () => {
    const { balance } = account(rt);
    const x = await reverse(todayReverse({ broker_csv: brokerRates }));
    assert.equal(balance(), 100);
    assert.deepEqual(x.decision, { action: 'VERIFY_INPUTS' });
    assert.ok(x.meta.warnings.includes('BROKER_RATE_SCENARIO'));
    assert.ok(x.meta.warnings.includes('SNAPSHOT_NOT_ENTRY_DATE'));
    assert.equal(x.customs_limit?.freight_row, 3);
    assert.equal(x.customs_limit?.resized, true);
    assert.equal(x.customs_limit?.at_cap, undefined);
    const terms = x.customs_limit?.at_rate;
    assert.equal(terms?.broker_row, 5);
    assert.deepEqual(terms?.invoice_range_usd, [5800, 7000]);
    assert.equal(terms?.valid_to, '2026-12-31');
    assert.equal(terms?.boundary, 'BUDGET');
    // Budget 7125.50 after freight, fulfillment and packaging. CBP MPF
    // 34.58, fixed charges 8+5, private duty 14% of the extended FOB.
    assert.equal(terms?.at_offer_left_usd, 66.92);
    assert.equal(terms?.max_fob_usd, 6.20);
    assert.equal(terms?.at_max_left_usd, 9.92);
    assert.equal(terms?.next_cent_over_usd, 1.48);
    assert.equal(terms?.at_max_customs_usd, 915.58);
    assert.equal(terms?.next_cent_customs_usd, 916.98);
    assert.deepEqual(terms?.fulfillment_rows, [3, 2]);
    const cn = brokerRates.replace(rateHeader,
      '报关行编号\t报关报价号\t货代报价号\t货号\t美国税号\t原产地\t启运港\t目的港\t数量(件)\t运输方式\t箱号\t预计入境日\t生效日\t有效期至\t最低FOB总额(USD)\t最高FOB总额(USD)\t总从价税率(%)\t整票从量税(USD)\t其他政府费用(USD)\t计费依据\t适用第99章')
      .replaceAll('Yes', '是').replaceAll('Air', '空运').replaceAll('LCL', '拼箱');
    assert.deepEqual((await reverse(todayReverse({ broker_csv: cn }))).customs_limit, x.customs_limit);
    const exactFit = await reverse({ ...todayReverse({ broker_csv: brokerRates }), other_costs_usd: 9.92 });
    assert.equal(exactFit.customs_limit?.at_rate?.max_fob_usd, 6.2);
    assert.equal(exactFit.customs_limit?.at_rate?.at_max_left_usd, 0);
    const over = await reverse({ ...todayReverse({ broker_csv: brokerRates }), other_costs_usd: 9.93 });
    assert.equal(over.customs_limit?.at_rate?.max_fob_usd, 6.19);
    assert.equal(over.customs_limit?.at_rate?.next_cent_over_usd, .01);
    for (const [price, total, slack] of [['6.20', '6,200.00', 9.92], ['6.21', '6,210.00', -1.48]] as const) {
      const rerun = await reverse(todayReverse({ broker_csv: brokerRates, offers_csv: requote(price, total) }));
      assert.equal(rerun.customs_limit?.at_rate?.at_offer_left_usd, slack);
      assert.equal(rerun.customs_limit?.at_rate?.max_fob_usd, 6.2);
    }
    const exact = await reverse(todayReverse({ broker_csv: reverseCaps }));
    assert.equal(exact.customs_limit?.at_rate, undefined);
    const absent = await reverse(todayReverse());
    assert.equal(absent.customs_limit?.at_rate, undefined);
    assert.deepEqual(absent.decision, { action: 'VERIFY_INPUTS' });
  });

  it('moves the ceiling with the dated ocean rate or a failed fit, and never prices beyond the written interval', async () => {
    const priced = async (broker_csv: string, extra = {}) =>
      (await reverse(todayReverse({ broker_csv, ...extra }))).customs_limit!;
    const sea = await priced(brokerRates.split('\n').map(row => row.includes('LCL') ? row.replace('14%', '8%') : row).join('\n'));
    assert.equal(sea.mode, 'ocean_lcl');
    assert.equal(sea.at_rate?.max_fob_usd, 6.26);
    assert.equal(sea.at_rate?.at_max_left_usd, 9.29);
    assert.equal(sea.at_rate?.next_cent_over_usd, 1.52);
    const blocked = await priced(brokerRates, { resize_csv: warehouse.replaceAll('430x320x190', '430x320x199') });
    assert.equal(blocked.resized, false);
    assert.equal(blocked.at_rate?.max_fob_usd, 5.8);
    assert.equal(blocked.at_rate?.at_max_left_usd, 5.92);
    const edge = await priced(brokerRates.replaceAll('7,000.00', '6,209.99'));
    assert.equal(edge.at_rate?.boundary, 'QUOTE_RANGE');
    assert.equal(edge.at_rate?.max_fob_usd, 6.2);
    assert.equal(edge.at_rate?.next_cent_over_usd, null);
    assert.equal(edge.at_rate?.next_cent_customs_usd, null);
    const none = await priced(brokerRates.replaceAll('5,800.00', '6,100.00').replaceAll('14%', '20%'));
    assert.equal(none.at_rate?.boundary, 'NO_FEASIBLE_CENT');
    assert.equal(none.at_rate?.max_fob_usd, null);
    assert.equal(none.at_rate?.next_cent_over_usd, null);
    // Air has more room at the original invoice, but no authority above
    // 6.16. The ocean terms still support a higher offer on the same MOQ.
    const limitedAir = await priced(brokerRates.split('\n').map(row => row.includes('LCL')
      ? row.replace('14%', '9.5%') : row.replace('7,000.00', '6,160.00')).join('\n'));
    assert.equal(limitedAir.mode, 'ocean_lcl');
    assert.equal(limitedAir.at_rate?.at_offer_left_usd, 35.98);
    assert.equal(limitedAir.at_rate?.max_fob_usd, 6.18);
  });

  it('recalculates the formal entry jump at the next invoice instead of freezing the original MPF', async () => {
    const broker_csv = brokerRates.replaceAll('5,800.00', '200.00').replaceAll('7,000.00', '700.00');
    const price = async (terms: string) => (await reverse({ ...todayReverse({
      broker_csv: terms, offers_csv: requote('0.25', '250.00'),
    }), other_costs_usd: 6810.50 })).customs_limit!.at_rate;
    const a = await price(broker_csv);
    assert.equal(a?.max_fob_usd, .25);
    assert.equal(a?.at_max_left_usd, 14.23);
    assert.equal(a?.next_cent_over_usd, 28.98);
    assert.equal(a?.at_max_customs_usd, 50.77);
    assert.equal(a?.next_cent_customs_usd, 83.98);
    const b = await price(broker_csv.replaceAll('Yes', 'No'));
    assert.equal(b?.max_fob_usd, .26);
    assert.equal(b?.next_cent_over_usd, 8.57);
  });

  it('keeps the planned invoice distinct in a six-tier book and refuses a missing fulfillment quote', async () => {
    const offers = [offers_csv.split('\n')[0]!], bids = [header + ',supplier'];
    const rates = ['issuer,ref,freight,sku,hts,origin,lane,qty,mode,entry,valid_from,valid_to,min_fob_usd,max_fob_usd,total_duty_pct,specific_usd,other_usd,fee_basis,chapter99'];
    for (let n = 1000; n <= 1005; n++) {
      offers.splice(1, 0, ['Q' + n, scope.sku, 'CNSHA', n, 'FOB', 'USD', 'pcs', 6.15, '2026-12-01', '2026-12-31'].join('\t'));
      bids.push(bid('A' + n, n, 'ocean_lcl', '2026-12-27', '850,20,80,Q' + n).replace('2026-11-30', '2026-12-31'));
      rates.splice(1, 0, ['PRIVATE-BID', 'C' + n, 'A' + n, scope.sku, '9503000073', 'CN', scope.lane, n,
        'ocean_lcl', '2026-12-27,2026-12-20,2026-12-31,5800,8000,14,8,5,CBP FY2027,yes'].join(','));
    }
    const input = { ...todayReverse({ offers_csv: offers.join('\n'), quotes_csv: bids.join('\n'),
      broker_csv: rates.join('\n'), resize_csv: undefined }), fulfillment_fee_usd: 10.77 };
    assert.ok(Buffer.byteLength(JSON.stringify(input)) <= 4096);
    const result = await reverse(input);
    assert.equal(result.quote_tier_comparisons.length, 6);
    assert.equal(result.customs_limit?.offer_row, 7);
    assert.equal(result.customs_limit?.freight_row, 2);
    assert.equal(result.customs_limit?.at_rate?.broker_row, 7);
    assert.equal(result.customs_limit?.at_rate?.max_fob_usd, 7.42);
    assert.equal(result.customs_limit?.at_rate?.at_max_left_usd, 9.84);
    assert.equal(result.customs_limit?.at_rate?.next_cent_over_usd, 1.57);
    await invalid(reverse, [{ ...input, fulfillment_fee_usd: undefined }]);
  });

  it('binds the CBP fee window and checks dated rates against published duties only where covered', async () => {
    const { balance } = account(rt);
    const historical = originalOffer();
    const within = brokerRates.replaceAll('2026/12/20', '2026/11/27').replaceAll('2026/12/27', '2026/12/19')
      .replaceAll('2026/12/24', '2026/12/09').replaceAll('14%\t8\t5', '12.5%\t0\t0');
    const covered = (broker_csv: string) => ({ ...historical, supplier_quotes: { ...historical.supplier_quotes, broker_csv } });
    const matched = await reverse(covered(within));
    assert.deepEqual(matched.decision, { action: 'VERIFY_INPUTS' });
    assert.equal(matched.customs_limit?.at_rate?.max_fob_usd, 6.30);
    assert.equal(matched.customs_limit?.at_rate?.next_cent_over_usd, 7.83);
    const future = todayReverse({ broker_csv: brokerRates });
    const nextFiscalYear = JSON.parse(JSON.stringify(future).replaceAll('2026/12/', '2027/10/')
      .replaceAll('2026-12-', '2027-10-'));
    for (const payload of [nextFiscalYear, covered(within.replaceAll('12.5%', '12.49%')),
      covered(within.replaceAll('Yes', 'No')), covered(within.replaceAll('12.5%\t0', '12.5%\t1'))]) {
      assert.throws(() => reverse(payload), { httpStatus: 400, code: 'BROKER_FEE_MISMATCH' });
      assert.equal(balance(), 100);
    }
  });

  it('rejects an expired, incomplete, conflicting, mixed-basis or mismatched broker tariff before charging', async () => {
    const input = (broker_csv: string) => todayReverse({ broker_csv });
    await invalid(reverse, [
      ...[['5,800.00', '6,150.01'], ['7,000.00', '6,149.99'], ['12/31', '12/26'], ['Q-1', 'Q-2'],
        ['L-2', 'F-8'], ['12/27', '12/26'], ['Yes', ''], ['Yes', 'No'], ['14%', ''], ['14%', '13%'],
        ['14%', '14.00001%'], ['CBP FY2027', 'all-in'], ['Total Duty Rate', 'MFN Rate'],
        ['9503.00.0073', '9504.40.0000'], ['5,800.00', '8,000.00']].map(([a, b]) => input(brokerRates.replace(a!, b!))),
      input(brokerRates.split('\n').map((s, i) => s + '\t' + (i ? '6150' : 'fob_usd')).join('\n')),
      input(brokerRates.split('\n').slice(0, -1).join('\n')),
      todayReverse({ broker_csv: brokerRates, offers_csv: requote('7.01', '7,010.00') }),
    ]);
    const { balance } = account(rt);
    assert.throws(() => reverse(input(brokerRates.replaceAll('CBP FY2027', 'CBP FY2028'))),
      { httpStatus: 400, code: 'BROKER_FEE_MISMATCH' });
    assert.equal(balance(), 100);
  });
});
