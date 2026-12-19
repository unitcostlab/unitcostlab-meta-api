import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { CertLabVerifyInputSchema as schema, CERT_LAB_VERIFY_SEO_METADATA } from '../src/tools/cert-lab-verify/schema.js';

describe('Certificate evidence decisions', () => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
  after(() => runtime.close());
  const verify = async (input: object) => {
    const res = await runtime.certLabVerifyService.verify(schema.parse({ product_type: 'Toy', ...input }));
    assert.equal(res.responseBytes, Buffer.byteLength(JSON.stringify(res.output)));
    assert.ok(res.responseBytes <= 3072, String(res.responseBytes));
    assert.equal(res.upstreamCostUsd, 0);
    return res.output;
  };

  it('uses the CPSC directory by branch and exact scope, preserving unknowns and original indices', async () => {
    const request = { cpsc_lab_id: '1653', lab_name: 'A&F (Shanghai) Testing Technology Co., Ltd.', lab_country: 'CN',
      cpsc_scopes: ['ASTM F963-23 4.27', '16 CFR Part 1501', '16 CFR 1263', 'ASTM F963', 'ASTM F963-99 4.27'] };
    const out = await verify(request);
    const result = out.lab_and_entity_audit.cpsc!;
    assert.equal(result.status, 'SCOPE_GAP');
    assert.equal(result.name_check, 'MATCH');
    assert.deepEqual(result.listed_indices, [0, 1]);
    assert.deepEqual(result.missing_indices, [2]);
    assert.deepEqual(result.unknown_indices, [3, 4]);
    assert.equal(out.risk_level, 'HIGH');
    const other = await verify({ ...request, lab_country: 'US', lab_name: 'SGS Inc.' });
    assert.equal(other.lab_and_entity_audit.cpsc?.status, 'IDENTITY_CONFLICT');
    assert.equal(other.lab_and_entity_audit.cpsc?.country_match, false);
    const ok = await verify({ ...request, cpsc_scopes: request.cpsc_scopes.slice(0, 2) });
    assert.equal(ok.lab_and_entity_audit.cpsc?.status, 'SCOPES_LISTED');
    assert.equal(ok.verdict, 'MANUAL_VERIFY_REQUIRED');
    const absent = await verify({ cpsc_lab_id: '99999' });
    assert.equal(absent.lab_and_entity_audit.cpsc?.status, 'NOT_IN_SNAPSHOT');
    assert.equal(absent.verdict, 'MANUAL_VERIFY_REQUIRED');
    assert.equal(schema.safeParse({product_type:'Toy', lab_name:'Lab', cpsc_scopes: ['16 CFR 1501']}).success, false);
  });

  it('does not treat isolated brand tokens, name substrings or component-only reports as authentication or fraud', async () => {
    const text = await verify({ lab_name: 'Practice Testing Ltd.' });
    assert.equal(text.lab_and_entity_audit.recognized_global_tic_lab, false);
    assert.equal(text.verdict, 'MANUAL_VERIFY_REQUIRED');
    const fcc = await verify({ fcc_id: '2ABCD-CAM1', certificate_holder_name: 'Aztec Industries' });
    assert.equal(fcc.fcc_verification.covered_list_hit, false);
    const cell = await verify({ product_type: 'power bank', product_scope: 'battery_cell_only', claim_type: 'test_report_only', ul_standard: 'UL 1642' });
    assert.equal(cell.ul_verification.scope_mismatch_code, null);
    assert.equal(cell.verdict, 'MANUAL_VERIFY_REQUIRED');
    const complete = await verify({ product_type: 'power bank', ul_standard: 'UL 2056' });
    assert.equal(complete.ul_verification.scope_mismatch_code, null);
    const dated = await verify({ product_type: 'power bank', ul_standard: 'ANSI/UL 1642:2020' });
    assert.equal(dated.ul_verification.scope_mismatch_code, 'UL_POWER_BANK_CELL_VS_END_PRODUCT');
    assert.equal((await verify(CERT_LAB_VERIFY_SEO_METADATA.inputExample)).risk_level, 'CRITICAL');
  });

  it('requires the exact device and establishment pairing, independently checks applicant, code, model and issuer', async (t) => {
    // Keep testing the original three-request registration/decision path. UDI is covered independently.
    const request = { include_udi_lookup: false, fda_registration_number: '3013300026', fda_510k_number: 'K193632',
      fda_product_code: 'DRF', product_model: 'LassoStar', certificate_holder_name: 'Biosense Webster, Inc.' };
    const calls: string[] = [];
    t.mock.method(globalThis, 'fetch', async (raw: string) => {
      const url = new URL(raw), q = url.searchParams.get('search')!;
      calls.push(q);
      if (url.pathname.endsWith('/510k.json')) {
        return Response.json({ results: [{ k_number: 'K193632', applicant: 'Biosense Webster, Inc.', decision_code: 'SESE',
          device_name: 'LassoStar Circular Mapping Catheter', product_code: 'DRF' }] });
      }
      const id = q.match(/registration_number:"(\d+)"/)![1];
      if (id !== request.fda_registration_number && q.includes(' AND ')) {
        return Response.json({ error: { code: 'NOT_FOUND', message: 'No matches found!' } }, { status: 404 });
      }
      return Response.json({ results: [{ registration: { name: id === request.fda_registration_number ? 'Biosense Webster Inc' : 'OtherCo',
        registration_number: id, status_code: '1', reg_expiry_date_year: String(new Date().getUTCFullYear()), iso_country_code: 'US' },
        k_number: q.includes(' AND ') ? 'K193632' : 'K123456' }] });
    });
    const valid = await verify(request);
    assert.equal(valid.fda_verification.registration_link, 'LINKED');
    assert.equal(valid.fda_verification.model_check, 'IN_DEVICE_NAME');
    assert.equal(valid.fda_verification.product_code_check, 'MATCH');
    assert.equal(valid.verdict, 'VERIFIED_LOW_RISK');
    assert.equal(calls.length, 3);
    const mixed = await verify({ ...request, ul_file_number: 'E123456' });
    assert.equal(mixed.meta.live_fda_cache_hit, true);
    assert.equal(mixed.verdict, 'MANUAL_VERIFY_REQUIRED');
    assert.equal(calls.length, 3);
    const mismatch = await verify({ ...request, fda_registration_number: '3012896103', fda_product_code: 'ABC',
      certificate_holder_name: 'OtherCo', product_model: 'Lasso' });
    assert.equal(mismatch.fda_verification.registration_link, 'NOT_LISTED');
    assert.equal(mismatch.fda_verification.product_code_check, 'MISMATCH');
    assert.equal(mismatch.fda_verification.model_check, 'UNCONFIRMED');
    assert.equal(mismatch.lab_and_entity_audit.manufacturer_mismatch.mismatch_detected, true);
    assert.equal(mismatch.risk_level, 'HIGH');
    assert.equal(calls.length, 5);
  });

  it('distinguishes PMA originals from supplements and De Novo grants from 510(k) clearance', async (t) => {
    t.mock.method(globalThis, 'fetch', async (raw: string) => {
      const url = new URL(raw);
      const pma = url.pathname.endsWith('/pma.json');
      if (pma) assert.equal(url.searchParams.get('sort'), 'decision_date:asc');
      const base = { pma_number: 'P160029', applicant: 'Philips Medical Systems', trade_name: 'HeartStart (Model M5066A)' };
      return Response.json({ results: pma ? [{ ...base, supplement_number: 'S029', decision_code: 'OK30' },
        { ...base, supplement_number: '', decision_code: 'APPR' }] :
        [{ k_number: 'DEN170047', applicant: 'Curetis GmbH', decision_code: 'DENG', device_name: 'Unyvero LRT' }] });
    });
    const pma = await verify({ fda_510k_number: 'P160029', product_model: 'M5066A', include_udi_lookup: false });
    assert.equal(pma.fda_verification.k510_status, 'PMA_APPROVED');
    assert.equal(pma.fda_verification.model_check, 'IN_DEVICE_NAME');
    const de = await verify({ fda_510k_number: 'DEN170047' });
    assert.equal(de.fda_verification.k510_status, 'DE_NOVO_GRANTED');
  });

  it('fails mixed requests without caching malformed, mismatched or unavailable evidence', async (t) => {
    const request = { fda_510k_number: 'K260001', ul_file_number: 'E123456', certificate_holder_name: 'Example' };
    const results = [new Response('Bad gateway', { status: 404 }), Response.json({results: []}),
      Response.json({results:[{k_number:'K123456', applicant:'Example', device_name:'Device', decision_code:'SESE'}]}),
      Response.json({error:{code:'NOT_FOUND', message:'No matches found!'}}, { status:404 })];
    t.mock.method(globalThis, 'fetch', async () => results.shift()!);
    await assert.rejects(() => verify(request), /openFDA API temporarily unavailable/i);
    await assert.rejects(() => verify(request), /openFDA API temporarily unavailable/i);
    await assert.rejects(() => verify(request), /openFDA API temporarily unavailable/i);
    const final = await verify(request);
    assert.equal(final.meta.live_fda_cache_hit, false);
    assert.equal(final.fda_verification.k510_status, 'NOT_FOUND_IN_OPENFDA');
    assert.notEqual(final.verdict, 'CRITICAL_FRAUD_OR_RESTRICTED_ENTITY');
  });

  it('keeps status and scope conflicts under 3072 UTF-8 bytes for simultaneous high-risk evidence', async (t) => {
    const longText = '检验机构'.repeat(120);
    t.mock.method(globalThis, 'fetch', async (raw: string) => {
      if (new URL(raw).pathname.endsWith('/510k.json')) return Response.json({results:[{k_number:'K260002', applicant:longText,
        device_name:longText, decision_code:'NSE', product_code:'DRF'}]});
      if (new URL(raw).searchParams.get('search')!.includes(' AND ')) {
        return Response.json({error:{code:'NOT_FOUND',message:'No matches found!'}},{status:404});
      }
      return Response.json({results:[{registration:{registration_number:'3012222222',name:longText,status_code:'0',
        reg_expiry_date_year:'2020',iso_country_code:'CN'},establishment_type:['Repackager']}]});
    });
    const out = await verify({ ...CERT_LAB_VERIFY_SEO_METADATA.inputExample, cpsc_lab_id: '1653',
      cpsc_scopes: ['16 CFR 1263','ASTM F963'], fda_registration_number:'3012222222', fda_510k_number:'K260002',
      lab_name: 'CAICT Wireless Laboratory', certificate_holder_name: 'Baoding LYSZD Trade and Business Co., Ltd.',
      fda_product_code: 'XXX', product_model: 'QZ-11', include_live_fda_lookup:true, include_udi_lookup: false });
    assert.equal(out.meta.compacted,true);
    assert.equal(out.lab_and_entity_audit.sanctions_cross_check.status,'SANCTIONED_MATCH_FOUND');
    assert.equal(out.fda_verification.registration_link,'NOT_LISTED');
    assert.deepEqual(out.lab_and_entity_audit.cpsc?.missing_indices,[0]);
    assert.equal(out.fda_verification.product_code_check,'MISMATCH');
  });
});
