import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { CertLabVerifyInputSchema as inputSchema, CERT_LAB_VERIFY_SEO_METADATA } from '../src/tools/cert-lab-verify/schema.js';
import { validateFccIdStructure } from '../src/tools/cert-lab-verify/engine.js';

const base = { product_type: 'Medical device', fda_510k_number: 'K170854', product_model: '0009800127',
  fda_udi_di: '08426951126545', fda_lot: 'B40005' };
const ok = (rows: object[], total = rows.length) => Response.json({
  meta: { last_updated: '2026-12-01', results: { total } }, results: rows,
});
const absent = () => Response.json({ error: { code: 'NOT_FOUND', message: 'No matches found!' } }, { status: 404 });
const pre = { k_number: base.fda_510k_number, applicant: 'Test Device Inc.', device_name: 'Test Device',
  decision_code: 'SESE', product_code: 'LCO' };
const device = {
  identifiers: [{ id: base.fda_udi_di, type: 'Primary', issuing_agency: 'GS1' }],
  premarket_submissions: [{ submission_number: base.fda_510k_number }],
  record_status: 'Published', version_or_model_number: base.product_model,
  commercial_distribution_status: 'In Commercial Distribution',
  customer_contacts: [{ email: 'should-never-be-returned@example.org' }],
};
const notice = {
  k_numbers: [base.fda_510k_number], recall_status: 'Open, Classified', product_res_number: 'Z-0001-2027',
  code_info: 'Part Number: 0009800127. UDI-DI: 08426951126545. Lot Number (Expiration Date): B40005 (01/16/2027), B38062 (11/01/2026).',
};

function setup(t: TestContext, responder: (path: string, query: string) => Response) {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
  t.after(() => runtime.close());
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const parsed = new URL(url);
    calls.push(decodeURIComponent(url));
    return responder(parsed.pathname.slice('/device/'.length, -'.json'.length), parsed.searchParams.get('search')!);
  });
  const verify = async (input: object) => {
    const { output, responseBytes, upstreamCostUsd } = await runtime.certLabVerifyService.verify(inputSchema.parse(input));
    assert.equal(upstreamCostUsd, 0);
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
    assert.ok(responseBytes <= 3072, String(responseBytes));
    return output;
  };
  return { verify, calls };
}

describe('FDA device and lot evidence', () => {
  it('checks DI and lot in a single notice without sending private model or lot text, and reuses the public lookup', async t => {
    const { verify, calls } = setup(t, path => ok([path === 'udi' ? device : path === 'recall' ? notice : pre]));
    const hit = await verify(base);
    assert.equal(hit.fda_verification.udi?.status, 'LINKED');
    assert.equal(hit.fda_verification.udi?.distribution, 'IN');
    assert.equal(hit.fda_verification.model_check, 'UDI_MATCH');
    assert.equal(hit.fda_verification.recall?.status, 'DI_AND_LOT_IN_NOTICE');
    assert.equal(hit.fda_verification.recall?.notice, 'Z-0001-2027');
    assert.match(hit.manual_verification_links.fda_recall!, /api\.fda\.gov.+Z-0001-2027/);
    assert.equal(hit.risk_level, 'CRITICAL');
    assert.match(hit.actionable_checklist[0]!, /Hold lot/);
    assert.doesNotMatch(JSON.stringify(hit), /B40005|B38062|@example.org/);
    const other = await verify({ ...base, fda_lot: 'B400050', product_model: '9800127' });
    assert.equal(other.meta.live_fda_cache_hit, true);
    assert.equal(other.fda_verification.recall?.status, 'DI_IN_NOTICE');
    assert.equal(other.fda_verification.model_check, 'UDI_CONFLICT');
    assert.equal(calls.length, 3);
    assert.doesNotMatch(calls.join(' '), /0009800127|B40005|B38062/);
    assert.equal((await verify({ ...base, fda_lot: 'b38062' })).fda_verification.recall?.status, 'DI_AND_LOT_IN_NOTICE');
  });

  it('keeps a submission-level notice separate from the other device and refuses to attach distribution status to a brand', async t => {
    const { verify } = setup(t, path => {
      if (path === 'udi') return ok([{ ...device, commercial_distribution_status: 'Not in Commercial Distribution',
        commercial_distribution_end_date: '2025-09-18' }]);
      if (path === 'recall') return ok([{ ...notice, code_info: 'UDI-DI: 08426951126538. Lot Number: B40005.' }]);
      return ok([{ ...pre, device_name: 'BrandOnly Device' }]);
    });
    const exact = await verify(base);
    assert.deepEqual(exact.fda_verification.udi, { status: 'LINKED', distribution: 'ENDED', ended: '2025-09-18' });
    assert.equal(exact.fda_verification.recall?.status, 'SUBMISSION_ONLY');
    assert.equal(exact.verdict, 'MANUAL_VERIFY_REQUIRED');
    const brand = await verify({ product_type: 'Device', product_model: 'BrandOnly', fda_510k_number: base.fda_510k_number });
    assert.equal(brand.fda_verification.model_check, 'IN_DEVICE_NAME');
    assert.deepEqual(brand.fda_verification.udi, { status: 'MODEL_UNRESOLVED' });
    assert.equal(brand.verdict, 'MANUAL_VERIFY_REQUIRED');
  });

  it('does not derive individual lots from ranges, arbitrary nearby text or a multi-DI notice', async t => {
    const { verify } = setup(t, path => {
      if (path === 'udi') return ok([device]);
      if (path === 'recall') return ok([
        { ...notice, code_info: 'UDI-DI 08426951126545 and 08426951126538. Lot no: B40005' },
        { ...notice, code_info: 'UDI-DI 08426951126545. Lot Numbers: B40001 through B40009.' },
        { ...notice, code_info: 'Part B40005. UDI-DI 08426951126545.' },
        { ...notice, code_info: 'Serial: 08426951126545. Lot Number: B40005.' },
      ]);
      return ok([pre]);
    });
    assert.equal((await verify(base)).fda_verification.recall?.status, 'DI_IN_NOTICE');
  });

  it('distinguishes primary and package identifiers, incomplete samples, and wrong submission references', async t => {
    const { verify } = setup(t, (path, search) => {
      if (path === 'recall') return absent();
      if (path === 'udi') {
        if (search.includes('08426951126538')) return ok([{ ...device,
          identifiers: [...device.identifiers, { id: '08426951126538', type: 'Package', issuing_agency: 'GS1' }] }]);
        if (search.includes(base.fda_udi_di)) return ok([{ ...device, premarket_submissions: [{ submission_number:'K000001' }] }]);
        return ok([device], 44);
      }
      return ok([pre]);
    });
    assert.equal((await verify(base)).fda_verification.udi?.status, 'SUBMISSION_UNCONFIRMED');
    const pack = await verify({ ...base, fda_udi_di: '08426951126538' });
    assert.equal(pack.fda_verification.udi?.status, 'NON_PRIMARY_DI');
    assert.equal(pack.fda_verification.udi?.distribution, undefined);
    const partial = await verify({ product_type:'Test device', fda_510k_number: base.fda_510k_number, product_model: 'Other' });
    assert.equal(partial.fda_verification.udi?.partial, true);
    assert.equal(partial.verdict, 'MANUAL_VERIFY_REQUIRED');
  });

  it('returns an upstream error on a malformed UDI or failed recall query, allowing an immediate retry', async t => {
    let phase = 0;
    const { verify } = setup(t, path => {
      if (path === 'udi') return phase === 0 ? ok([{record_status:'Published'}]) : ok([device]);
      if (path === 'recall') return phase === 1 ? new Response('Busy',{status:503}) : absent();
      return ok([pre]);
    });
    await assert.rejects(() => verify(base), /openFDA API temporarily unavailable/);
    phase++;
    await assert.rejects(() => verify(base), /openFDA API temporarily unavailable/);
    phase++;
    const recovered = await verify(base);
    assert.equal(recovered.meta.live_fda_cache_hit, false);
    assert.equal(recovered.fda_verification.recall?.status, 'NO_OPEN_RECORD');
  });

  it('validates DI and lot dependencies and honors opt-out before network calls', async t => {
    const { verify, calls } = setup(t, () => { throw new Error('Unexpected fetch'); });
    for (const invalid of [
      { fda_udi_di: '08426951126540' }, { fda_udi_di: '00000000000000' }, { fda_udi_di: undefined },
      { include_udi_lookup: false }, { include_live_fda_lookup: false }, { fda_510k_number: 'BK000001' },
      { fda_lot: 'a@example.org' },
    ]) assert.equal(inputSchema.safeParse({ ...base, ...invalid }).success, false);
    const offline = await verify({ product_type:'Device', product_model:'XYZ', fda_510k_number:base.fda_510k_number, include_live_fda_lookup:false });
    assert.equal(offline.fda_verification.queried, false);
    assert.equal(calls.length, 0);
  });

  it('does not debit a mixed request on malformed DI or failed recall lookup, then bills exactly once on recovery', async t => {
    const runtime = createAppRuntime({ configOverrides: {
      ledgerDbPath: ':memory:', auth: {required:true, stripeWebhookSecret:'local', adminApiToken:'local'},
    } });
    t.after(() => runtime.close());
    const app = createHttpApp(runtime);
    let fail = true;
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      const path = new URL(url).pathname;
      if (path.endsWith('/udi.json')) return ok([device]);
      if (path.endsWith('/recall.json')) return fail ? new Response('Busy', {status:429}) : ok([notice]);
      return ok([pre]);
    });
    const account = runtime.creditLedger.createAccount({ label:'cert-udi-local', initialCredits:48 });
    const credits = () => runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining;
    const request = (di: string) => app.request('/v1/cert-lab-verify', {
      method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer ' + account.rawKey},
      body:JSON.stringify({ ...base, fda_udi_di: di, ul_file_number:'E123456' }),
    });
    assert.equal((await request('08426951126540')).status, 400);
    assert.equal(credits(), 48);
    assert.equal((await request(base.fda_udi_di)).status, 503);
    assert.equal(credits(), 48);
    fail = false;
    const response = await request(base.fda_udi_di);
    assert.equal(response.status, 200);
    assert.equal(credits(), 48 - CERT_LAB_VERIFY_SEO_METADATA.creditsPerCall);
    assert.ok(Buffer.byteLength(await response.text()) <= 3072);
  });

  it('checks withdrawal, restricted indications, expiry year and active pending assignment without disclosing personal names', async t => {
    const { verify } = setup(t, (path, q) => {
      if (path === 'pma') return ok([{ pma_number:'P940004', supplement_number:'', trade_name:'Device', decision_code:'APWD', applicant:'Alex Candidate' }]);
      if (path === '510k') return ok([{ ...pre, k_number:'K940694', decision_code:'SN', decision_description:'Substantially Equivalent for Some Indications' }]);
      const reg = q.includes('3010000001') ? '3010000001' : '3010000002';
      return ok([{ registration: { name:'Alex Candidate', status_code: reg.endsWith('1') ? '1' : '5', fei_number: reg,
        reg_expiry_date_year: String(new Date().getUTCFullYear() - (reg.endsWith('1') ? 1 : 0)), iso_country_code:'US' } }]);
    });
    const pma = await verify({ product_type:'Device', fda_510k_number:'P940004' });
    assert.equal(pma.fda_verification.k510_status,'PMA_WITHDRAWN');
    assert.equal(pma.fda_verification.k510_applicant, null);
    const k = await verify({ product_type:'Device', fda_510k_number:'K940694' });
    assert.equal(k.fda_verification.k510_status,'LIMITED_INDICATIONS');
    const expired = await verify({ product_type:'Device', fda_registration_number:'3010000001' });
    assert.equal(expired.fda_verification.registration_status,'VERIFIED_INACTIVE_OR_EXPIRED');
    const pending = await verify({ product_type:'Device', fda_registration_number:'3010000002' });
    assert.equal(pending.fda_verification.registration_status,'ACTIVE_NUMBER_PENDING');
    assert.doesNotMatch(JSON.stringify(pending), /Alex Candidate/);
  });

  it('preserves lot and certificate conflicts when all evidence sections are present', async t => {
    const { verify } = setup(t, path => {
      if (path === 'udi') return ok([device]);
      if (path === 'recall') return ok([notice]);
      if (path === 'registrationlisting') return ok([{ k_number:base.fda_510k_number,
        registration: { name:'Other Device Labs Inc.', registration_number:'3010000001', status_code:'1', reg_expiry_date_year:'2021', iso_country_code:'CN' } }]);
      return ok([{ ...pre, device_name: 'Long text '.repeat(150) }]);
    });
    const out = await verify({ ...CERT_LAB_VERIFY_SEO_METADATA.inputExample, ...base, product_type:'Power bank',
      fda_registration_number:'3010000001', include_live_fda_lookup:true, fda_product_code:'ABC',
      cpsc_lab_id:'1653', cpsc_scopes:['16 CFR 1263','ASTM F963'], lab_name:'CAICT Wireless Lab' });
    assert.equal(out.meta.compacted, true);
    assert.equal(out.fda_verification.recall?.notice, 'Z-0001-2027');
    assert.equal(out.fda_verification.model_check,'UDI_MATCH');
    assert.equal(out.fda_verification.product_code_check,'MISMATCH');
    assert.equal(out.ul_verification.status,'SCOPE_MISMATCH_DETECTED');
    assert.equal(out.fcc_verification.status,'WATCH_NAME_REVIEW');
    assert.equal(out.fcc_verification.covered_list_hit,false);
    assert.deepEqual(out.lab_and_entity_audit.cpsc?.missing_indices,[0]);
  });
});

describe('Component and grant screening', () => {
  it('requires the applicable finished system standard and never calls a scope mismatch fraud', async t => {
    const { verify } = setup(t, () => { throw new Error('Unexpected external lookup'); });
    for (const [product_type, ul_standard, target] of [
      ['electric bike','UL 2271','UL 2849'], ['e-scooter','UL/IEC 62133-2:2017','UL 2272'],
      ['Jump starter','UL 2056','UL 2743'], ['充电宝','UL 1642','UL 2056'],
    ]) {
      const out = await verify({ product_type, ul_standard });
      assert.deepEqual(out.ul_verification.required_end_product_standards,[target]);
      assert.equal(out.verdict,'HIGH_RISK_SCOPE_OR_MISMATCH');
      assert.ok(out.actionable_checklist.some(item => item.includes('Product iQ')));
    }
    const spare = await verify({ product_type: 'Replacement battery for e-bike', ul_standard: 'UL 2271' });
    assert.equal(spare.ul_verification.scope_mismatch_code, null);
  });

  it('counts all FCC equipment-code hyphens and limits watch names to manual review', async t => {
    assert.deepEqual(validateFccIdStructure('ABC1234-56'), { valid:true, granteeCode:'ABC' });
    assert.equal(validateFccIdStructure('ABC-12345678901234').valid, false);
    assert.equal(validateFccIdStructure('2ABCD-1234567890123').valid, true);
    const { verify } = setup(t, () => { throw new Error('Unexpected external lookup'); });
    const out = await verify({ product_type:'Wireless camera', fcc_id:'ABC1234-56', lab_name:'CAICT Wireless Lab' });
    assert.equal(out.fcc_verification.status,'WATCH_NAME_REVIEW');
    assert.equal(out.fcc_verification.watch_name_match,true);
    assert.equal(out.fcc_verification.covered_list_hit,false);
    assert.equal(out.verdict,'MANUAL_VERIFY_REQUIRED');
    const missing = await verify({ product_type:'Camera', fcc_authorization_type:'fcc_id' });
    assert.equal(missing.fcc_verification.status,'GRANT_EVIDENCE_MISSING');
    const separate = await verify({ product_type:'WiFi receiver', fcc_authorization_type:'fcc_sdoc', fcc_id:'ABC123', has_wireless_rf:true });
    assert.equal(separate.fcc_verification.status,'FORMAT_OK_EAS_MANUAL_VERIFY');
  });
});
