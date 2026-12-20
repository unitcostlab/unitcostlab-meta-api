import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { after, describe, it } from 'node:test';
import { parseControls, selectControl } from '../scripts/sync-trade-controls.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { RegistrationLookup } from '../src/tools/china-supplier-audit/registration.js';
import { ChinaSupplierAuditInputSchema as Input } from '../src/tools/china-supplier-audit/schema.js';
import { loadControls, TradeControlIndex, validControls } from '../src/tools/china-supplier-audit/trade-controls.js';

const code = '914403001922038216';
const name = '华为技术有限公司';
const official = 'Huawei Technologies Co., Ltd.';
const day = (offset = 0) => new Date(Date.now() + offset * 86400_000).toISOString();
const row = () => ({
  id: '300300G4NLFHF8PDPY52',
  attributes: {
    entity: {
      legalName: { name }, registeredAt: { id: 'RA000092' }, registeredAs: code, jurisdiction: 'CN', status: 'ACTIVE',
      otherNames: [
        { name: official, type: 'ALTERNATIVE_LANGUAGE_LEGAL_NAME' },
        { name: 'Historical name', type: 'PREVIOUS_LEGAL_NAME' },
      ],
    },
    registration: { status: 'ISSUED', corroborationLevel: 'FULLY_CORROBORATED', validatedAs: code, nextRenewalDate: day(180) },
  },
});
const data = (rows = [row()], total = rows.length, published = day()) => JSON.stringify({
  data: rows, meta: { pagination: { currentPage: 1, total }, goldenCopy: { publishDate: published } },
});

describe('Prepayment identity and ownership decisions', () => {
  const sent: string[] = [];
  let trade = 0;
  const rt = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:' },
    registrationFetcher: async url => { sent.push(url.href); return new Response(data()); },
    tradeSignalFetcher: async () => { trade++; throw new Error('Expected hold'); },
  });
  after(() => rt.close());
  const audit = async (payload: object) => {
    const r = await rt.supplierAuditService.audit(Input.parse({ supplier_name: 'Example Packing Services', ...payload }));
    assert.ok(r.responseBytes <= 3072);
    assert.equal(Buffer.byteLength(JSON.stringify(r.output)), r.responseBytes);
    assert.equal(r.upstreamCostUsd, 0);
    return r.output;
  };

  it('never sends a seller, payee, owner or address to GLEIF and never caches the submitted identity decision', async () => {
    const dry = await audit({ supplier_name: name, uscc: code });
    assert.equal(dry.registration_check, undefined);
    assert.deepEqual(sent, []);
    const base = { verify_registration: true, uscc: code, include_trade_signals: true };
    const [real, mismatch] = await Promise.all([
      audit({ ...base, supplier_name: name, city_or_address: 'Example industrial park' }),
      audit({ ...base, supplier_name: 'Different Company', beneficiary_name: 'Unrelated Bank', owners: [{ name: 'Parent Company', share_pct: 100 }] }),
    ]);
    assert.equal(sent.length, 1);
    const url = new URL(sent[0]!);
    assert.equal(url.origin + url.pathname, 'https://api.gleif.org/api/v1/lei-records');
    assert.deepEqual([...url.searchParams], [['filter[entity.registeredAs]', code], ['page[size]', '2']]);
    assert.equal(real.registration_check?.status, 'MATCHED');
    assert.equal(real.registration_check?.lei, '300300G4NLFHF8PDPY52');
    assert.equal(real.sanctions_screening.status, 'CLEAR_IN_SNAPSHOT');
    assert.ok(real.trade_controls.review?.includes('supplier:EL'));
    assert.equal(real.payment_review.action, 'HOLD');
    assert.equal(mismatch.registration_check?.status, 'NAME_MISMATCH');
    assert.equal(mismatch.payment_review.action, 'HOLD');
    const other = await audit({ ...base, supplier_name: name, supplier_name_en: 'Historical name' });
    assert.equal(other.registration_check?.status, 'NAME_UNCONFIRMED');
    assert.equal(sent.length, 1);
    assert.equal(trade, 0);
  });

  it('does not clear missing, ambiguous, lapsed or cross-jurisdiction LEIs', async () => {
    const lapsed = row(), wrong = row(), partial = row(), expired = row();
    lapsed.attributes.registration.status = 'LAPSED';
    wrong.attributes.entity.jurisdiction = 'HK';
    partial.attributes.registration.corroborationLevel = 'PARTIALLY_CORROBORATED';
    expired.attributes.registration.nextRenewalDate = day(-1);
    for (const [body, expected] of [
      [data([]), 'NO_RECORD'], [data([row(), row()]), 'AMBIGUOUS'], [data([lapsed]), 'NOT_CURRENT'],
      [data([wrong]), 'LIMITED'], [data([partial]), 'LIMITED'], [data([expired]), 'NOT_CURRENT'],
    ] as const) {
      const check = await new RegistrationLookup(async () => new Response(body)).check(code, [official]);
      assert.equal(check.result.status, expected);
      if (body.includes('"jurisdiction":"HK"')) assert.deepEqual(check.names, []);
    }
  });

  it('refuses HTTP errors, truncated feeds, stale golden copies or incomplete pages and retries after failure', async () => {
    const invalid = [new Response('busy', { status: 429 }), new Response(data().slice(0, -2)),
      new Response(' '.repeat(128 * 1024) + data()), new Response(data([row()], 2)), new Response(data([row()], 1, day(-9)))];
    const lookup = new RegistrationLookup(async () => invalid.shift() ?? new Response(data()));
    for (let i = 0; i < 5; i++) await assert.rejects(lookup.check(code, [name]), /unavailable.*No charge/);
    assert.equal((await lookup.check(code, [name])).result.status, 'MATCHED');
  });

  it('holds an exact BIS alias or address, but not city-only or address-label matches', async () => {
    const r = await audit({ supplier_name: 'SZ DJI Technology Co., Ltd.' });
    assert.equal(r.payment_review.action, 'HOLD');
    assert.equal(r.sanctions_screening.ofac_sdn_hit, false);
    assert.ok(r.trade_controls.hits.some(h => h.list === 'EL' && h.match === 'ALIAS' && h.ref === '85 FR 83420'));
    assert.ok(r.trade_controls.hits.some(h => h.list === 'CMIC' && h.match === 'NAME'));
    const addr = await audit({ city_or_address: 'Unit D, 16/F One Capital Place, 18 Luard Road, Wan Chai, Hong Kong' });
    assert.equal(addr.trade_controls.hits[0]?.match, 'ADDRESS');
    assert.equal(addr.payment_review.action, 'HOLD');
    const city = await audit({ supplier_name: 'Address 01', city_or_address: 'Wan Chai, Hong Kong' });
    assert.equal(city.trade_controls.total_hits, 0);
    assert.equal(city.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
  });

  it('checks named role IDs even when the seller and payee names agree', async () => {
    for (const role of ['beneficiary', 'exporter', 'manufacturer']) {
      const r = await audit({ [role + '_name']: 'Example Packing Services', [role + '_uscc']: '9113100033607322XK' });
      assert.deepEqual(r.sanctions_screening.exact_parties, [role]);
      assert.equal(r.sanctions_screening.hits[0]?.match_type, 'EXACT_USCC');
      assert.equal(r.payment_review.action, 'STOP');
    }
    const conflict = await audit({ uscc: '91441900MA51ABCD10', beneficiary_name: 'Example Packing Services',
      beneficiary_uscc: '91370600MAD8HR9F43' });
    assert.deepEqual(conflict.payment_review.conflicting_ids, ['beneficiary']);
    assert.equal(conflict.payment_review.action, 'HOLD');
  });

  it('enforces the published $0.04 budget even when a configured adapter permits more', async t => {
    const runtime = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:' },
      externalTradeFetcher: async ({ costGuard }) => {
        costGuard.assertCanSpend(0.041, 'company detail');
        throw new Error('Over-budget call should not start');
      },
    });
    t.after(() => runtime.close());
    await assert.rejects(runtime.supplierAuditService.audit(Input.parse({ supplier_name: 'Example Packing Services' })),
      /exceeds cap \$0\.040000/);
  });

  it('checks combined direct OFAC ownership at the exact boundary, without double counting alternative names', async () => {
    const a = { name: 'RAYBEAM OPTRONICS CO. LTD.', share_pct: 26.01 };
    const b = { name: 'SUNWAY TECH CO., LTD', share_pct: 23.99 };
    const at = await audit({ owners: [a, b], include_trade_signals: true });
    assert.equal(at.ownership_review?.potential_sdn_pct, 50);
    assert.equal(at.ownership_review?.status, 'POTENTIAL_50_PERCENT');
    assert.equal(at.payment_review.action, 'HOLD');
    assert.equal(at.sanctions_screening.ofac_sdn_hit, false);
    const below = await audit({ owners: [a, { ...b, share_pct: 23.98 }] });
    assert.equal(below.ownership_review?.potential_sdn_pct, 49.99);
    assert.equal(below.ownership_review?.status, 'REVIEW');
    const duplicate = await audit({ owners: [a, { name: '三河市戎邦光电设备股份有限公司', share_pct: 24 }] });
    assert.equal(duplicate.ownership_review?.potential_sdn_pct, null);
    assert.equal(duplicate.ownership_review?.status, 'REVIEW');
    const others = await audit({ owners: [
      { name: 'SZ DJI Technology Co., Ltd.', share_pct: 30 }, { name: 'Baoding LYSZD Trade and Business Co., Ltd.', share_pct: 60 },
      { name: 'Baoding LYSZD Mold Co. Ltd.', share_pct: 10 },
    ] });
    assert.equal(others.ownership_review?.potential_sdn_pct, 0);
    assert.equal(others.payment_review.action, 'HOLD');
    assert.equal(trade, 0);
  });

  it('retains affected parties and decisions at the payload limit with all eight owner slots', async () => {
    const names = ['SZ DJI Technology Co., Ltd.', official, 'RAYBEAM OPTRONICS CO. LTD.', 'Baoding LYSZD Trade and Business Co., Ltd.',
      'SUNWAY TECH CO., LTD', 'ANGLO-CARIBBEAN CO., LTD.', 'YANBIAN SILVERSTAR NETWORK TECHNOLOGY CO., LTD.', 'ZHIHANG SHIP MANAGEMENT SHANGHAI CO LTD'];
    const r = await audit({
      supplier_name: names[5], supplier_name_en: names[2], beneficiary_name: names[0], exporter_name: names[1], manufacturer_name: names[3],
      beneficiary_uscc: '9113100033607322XK', manufacturer_uscc: '91110117663725176G', exporter_uscc: '91222401MA0Y31E659',
      city_or_address: 'Unit D, 16/F One Capital Place, 18 Luard Rd, Wan Chai, Hong Kong', uscc: code, verify_registration: true,
      owners: names.map(name => ({ name, share_pct: 12.5 })), claimed_direct_us_exports: true, provided_bol_count: 0,
    });
    assert.equal(r.meta.compacted, true);
    assert.equal(r.payment_review.action, 'STOP');
    assert.equal(r.sanctions_screening.exact_parties.length, 4);
    assert.ok(r.trade_controls.review?.includes('exporter:EL'));
    assert.equal(r.registration_check?.status, 'SKIPPED_STOP');
    assert.equal(r.ownership_review?.potential_sdn_pct, 62.5);
    assert.ok(r.ownership_review?.candidate_refs?.length);
  });
});

describe('Trade.gov evidence import and effective dates', () => {
  it('excludes expired denial orders, screens exact affiliations and rejects partial downloads', async () => {
    const denied = { source: 'Denied Persons List (DPL) - Bureau of Industry and Security', id: 'abc', name: 'Test Company',
      start_date: ' 8/11/2015', end_date: '2025-08-11' };
    assert.equal(selectControl(denied, '2025-08-12'), undefined);
    assert.equal(selectControl(denied, '2025-08-11')?.start, '2015-08-11');
    const affiliate = selectControl({ source: 'Entity List (EL) - Bureau of Industry and Security', id: '123',
      name: 'Apex Company (Apex). Affiliated Entity: Unit Example Ltd.' }, '2026-01-01');
    assert.deepEqual(affiliate?.aliases, ['Unit Example Ltd.']);
    const head = '{"results":[' + JSON.stringify(denied);
    await assert.rejects(parseControls(Readable.from([Buffer.from(head)])), /Truncated/);
    await assert.rejects(parseControls(Readable.from([Buffer.from(head + '],"offset":0,"total":2}')])), /Incomplete/);
  });

  it('does not ignore start dates or silently accept a regressed source or stale feed', () => {
    const snapshot = loadControls('rules', '');
    assert.equal(validControls(snapshot), true);
    assert.equal(validControls({ ...snapshot, entries: snapshot.entries.slice(0, 100) }, snapshot), false);
    assert.equal(validControls({ ...snapshot, updated: { ...snapshot.updated, EL: '2001-01-01' } }, snapshot), false);
    const test = new TradeControlIndex({ ...snapshot, synced_at: day(-8), entries: [
      { list: 'DPL', name: 'Example Packing Services', id: 'abc', start: day(1).slice(0, 10) },
      { list: 'DPL', name: 'Example Packing Services', id: 'def', end: day(-1).slice(0, 10) },
    ] });
    const check = test.screen([{ role: 'supplier', names: ['Example Packing Services'] }]);
    assert.equal(check.total_hits, 0);
    assert.equal(check.refresh_required, true);
    assert.equal(check.status, 'LIMITED_COVERAGE');
  });
});
