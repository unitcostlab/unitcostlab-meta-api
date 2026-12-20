import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { BodyDiscoveryExtension } from '@x402/extensions/bazaar';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import type { UsComplianceGuardOutput } from '../src/tools/us-compliance-guard/schema.js';
import type { ChinaSupplierAuditOutput } from '../src/tools/china-supplier-audit/schema.js';
import type { CertLabVerifyOutput } from '../src/tools/cert-lab-verify/schema.js';

const asOf = Date.parse('2026-12-20T12:00:00Z');
const rt = createAppRuntime({
  configOverrides: {
    ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    auth: { required: true, stripeWebhookSecret: 'local', adminApiToken: 'local' },
    rateLimit: { windowMs: 60_000, maxHits: 200, maxBuckets: 100 },
  },
  precisionRecallFetcher: async ({ query }) => query === 'RECALL-2'
    ? { count: 1, basis: 'BRAND_MODEL', numbers: ['27139'], topHazards: [] } : null,
  tradeSignalFetcher: async () => { throw new Error('Trade lookup not expected'); },
});
after(() => rt.close());
assert.equal(rt.config.ledgerDbPath, ':memory:');
assert.equal(rt.config.htsDbPath, ':memory:');
let account: ReturnType<typeof rt.creditLedger.createAccount>;
beforeEach(t => {
  assert.ok('mock' in t);
  assert.equal(rt.config.ledgerDbPath, ':memory:');
  assert.equal(rt.config.htsDbPath, ':memory:');
  account = rt.creditLedger.createAccount({ label: 'g04-fixtures', initialCredits: 1200 });
  t.mock.method(Date, 'now', () => asOf);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });
});
const app = createHttpApp(rt);

async function call<T>(route: string, price: number, body: object, expected = 200): Promise<T> {
  const balance = () => rt.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining;
  const before = balance();
  const payload = JSON.stringify(body);
  if (expected === 200) assert.ok(Buffer.byteLength(payload) <= 3072);
  const res = await app.request('/v1/' + route, { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + account.rawKey,
  }, body: payload });
  const text = await res.text();
  assert.equal(res.status, expected, route + ' ' + text.slice(0, 500));
  assert.ok(Buffer.byteLength(text) <= 3072);
  assert.equal(before - balance(), expected === 200 ? price : 0);
  return JSON.parse(text) as T;
}

// Synthetic excerpts with the real CPSC branch and clause index, no live lookup.
const prior = 'CPC No: CPC-01\nModel: RB-012\nManufacturer: Old Toy Ltd\nRules: ASTM F963-23 4.27; 16 CFR 1501\nVersion ID: V01';
const lot = 'Model: RB-012\nManufacturer: New Toy Ltd\nLot: B-003';
const order = lot + '\nManufacture Date: 2026-12-10';
const reportFields = 'Report No: RE-5\nTest Date: 2026-12-12\nCPSC Lab ID: 1653\nRules: ASTM F963-23 4.27; 16 CFR 1501';
const report = lot + '\n' + reportFields + '\nSample: Finished product\nResult: PASS\nLab: A&F (Shanghai) Testing Technology Co., Ltd.\nLab country: CN';
const cpc = order + '\n' + reportFields + '\nCertificate Number: CPC-02\nIssue Date: 2026-12-13\nProduct ID: TOY-3\nCertifier ID: US-2';
const registry = 'Certificate Number: CPC-02\nStatus: Active\nAs of: 2026-12-19\nProduct ID: TOY-3\nCertifier ID: US-2\nVersion ID: V02';
const packet = { previous_cpc: prior, order, report, cpc, registry };
const goods = { product_description: 'Painted wooden toy car', target_audience: 'children_under_12',
  entry_date: '2027-01-08', entry_route: 'ftz_withdrawal', pga_mode: 'reference', include_cpsc_recalls: false };
const guard = (docs: object, extra = {}, status = 200) =>
  call<UsComplianceGuardOutput>('us-compliance-guard', 12, { ...goods, change_documents: docs, ...extra }, status);

describe('#3 lot, CPC, accredited clauses and current Registry reference', () => {
  it('infers the plant change from excerpts, holds the prior version and isolates the minimum replacement', async () => {
    const aligned = await guard(packet);
    assert.equal(aligned.decision.action, 'REVIEW');
    assert.equal(aligned.material_change_review?.documents?.status, 'ALIGNED_FOR_REVIEW', JSON.stringify(aligned.material_change_review));
    assert.equal(aligned.material_change_review?.documents?.lab, 'SCOPES_LISTED');
    assert.deepEqual(aligned.cpsc_efiling.missing_fields, []);
    const claim = { pga_fields: ['certifier_id', 'product_id', 'version_id'],
      change_evidence: ['scope_review', 'accepted_lab_retest', 'replacement_cpc', 'current_registry_version'] };
    const old = await guard({ ...packet, registry: registry.replace('V02', 'V01') }, claim);
    assert.equal(old.decision.action, 'HOLD_CERTIFICATE');
    assert.deepEqual(old.material_change_review?.missing, ['current_registry_version']);
    assert.deepEqual(old.cpsc_efiling.missing_fields, ['version_id']);
    assert.deepEqual(old.material_change_review?.documents?.gaps, ['registry.prior_version']);
    const restored = await guard(packet, { ...claim, sales_channel: 'shopify_us' });
    assert.equal(restored.decision.action, aligned.decision.action);
    const pre = await guard({ ...packet, registry: undefined }, { entry_date: '2027-01-07' });
    assert.equal(pre.cpsc_efiling.status, 'BEFORE_EFFECTIVE_DATE');
    assert.equal(pre.decision.action, 'REVIEW');
  });
  it('holds missing evidence, wrong lot, duplicate model, stale branch, omitted rule and unsupported test edition', async t => {
    for (const key of Object.keys(packet)) {
      const r = await guard({ ...packet, [key]: undefined });
      assert.equal(r.decision.action, 'HOLD_CERTIFICATE', key);
      assert.ok(r.material_change_review?.documents?.gaps.includes(key + '.missing'));
    }
    for (const [delta, reason] of [
      [{ report: report.replace('B-003', 'B-004') }, 'report.lot.conflict'],
      [{ report: report + '\nModel No: RB-012' }, 'report.model.duplicate'],
      [{ report: report.replace('Shanghai', 'Beijing') }, 'report.lab.IDENTITY_CONFLICT'],
      [{ report: report.replace('1501', '1263') }, 'report.clause_gap_1'],
      [{ report: report.replace('F963-23', 'F963-99') }, 'report.unknown_clause_0'],
      [{ report: report.replace('2026-12-12', '2026-12-09') }, 'report.test_date.outside_lot_window'],
      [{ report: report.replace('PASS', 'FAIL') }, 'report.no_pass'],
      [{ cpc: cpc.replace('RE-5', 'RE-4') }, 'cpc.report.conflict'],
      [{ registry: registry.replace('2026-12-19', '2026-12-11') }, 'registry.refresh_after_issue'],
      [{ registry: registry.replace('TOY-3', 'TOY-4') }, 'registry.product_id.conflict'],
    ] as const) {
      const out = await guard({ ...packet, ...delta });
      assert.equal(out.decision.action, 'HOLD_CERTIFICATE', reason);
      assert.ok(out.material_change_review?.documents?.gaps.includes(reason), JSON.stringify(out.material_change_review));
    }
    t.mock.method(Date, 'now', () => asOf + 32 * 86400_000);
    assert.ok((await guard(packet)).material_change_review?.documents?.gaps.includes('refresh_cpsc_lab_directory'));
  });
  it('keeps confirmed recall priority and charges neither a failed lookup nor malformed excerpts', async () => {
    const data = await guard({ ...packet, cpc: undefined }, { include_cpsc_recalls: true, model: 'RECALL-2', brand: 'Example' });
    assert.equal(data.decision.action, 'HOLD_RECALL');
    assert.equal(data.material_change_review?.documents?.status, 'HOLD');
    await guard(packet, { include_cpsc_recalls: true }, 503);
    await guard({ ...packet, cpc: 'Contact: demo@example.org' }, {}, 400);
    await guard({ ...packet, report: 'x'.repeat(1801) }, {}, 400);
    await guard({ ...packet, report: 'x'.repeat(3100) }, {}, 400);
    await guard({ ...packet, report: 'x'.repeat(32 * 1024) }, {}, 413);
  });
});

const vendor = 'Arcadia Gear Ltd';
const agent = 'Blue Collection Ltd';
const vendorCode = '91441900MA51ABCD10';
const agentCode = '91441900MA51ABCD23';
const invoice = 'Invoice No: PI-0081\nDate: 2026-12-04\nSeller: ' + vendor + '\nUSCC: ' + vendorCode +
  '\nBeneficiary: ' + agent + '\nTotal: USD 10,000.00\nDeposit: 20%';
const registration = 'Legal Name: ' + vendor + '\nUSCC: ' + vendorCode + '\nStatus: Active\nAs of: 2026-12-15';
const bank = 'Holder: ' + agent + '\nUSCC: ' + agentCode + '\nBIC: DEMOCNBJ\nBeneficiary Ref: RED-A1\nIssued: 2026-12-14';
const wire = 'Beneficiary: ' + agent + '\nBIC: DEMOCNBJ\nBeneficiary Ref: RED-A1\nInvoice No: PI-0081\nAmount: USD 2000\nDate: 2026-12-20';
const mandate = 'Invoice No: PI-0081\nPrincipal: ' + vendor + '\nPrincipal USCC: ' + vendorCode +
  '\nAgent: ' + agent + '\nAgent USCC: ' + agentCode + '\nBeneficiary Ref: RED-A1\nScope: Deposit collection\nLimit: USD 2,000.00\nValid from: 2026-12-05\nValid until: 2026-12-20';
const papers = { invoice, registration, bank, wire, mandate };
const audit = (docs?: object, extra = {}, status = 200) => call<ChinaSupplierAuditOutput>('china-supplier-audit', 24,
  { supplier_name: vendor, provided_bol_count: 200, payment_documents: docs, ...extra }, status);

describe('#4 agency collection, payment identity and deposit amount', () => {
  it('binds a mandate to one invoice and one payee, including the last cent and expiry day', async () => {
    const ok = await audit(papers);
    assert.equal(ok.payment_review.action, 'VERIFY_BEFORE_PAYMENT', JSON.stringify(ok.payment_review));
    assert.deepEqual(ok.payment_review.documents, {
      status: 'ALIGNED_FOR_CALLBACK', mode: 'AGENT', currency: 'USD',
      due_minor: 200000, wire_minor: 200000, limit_minor: 200000, gaps: [],
    });
    assert.deepEqual(ok.payment_review.different_names, ['beneficiary']);
    assert.ok(!JSON.stringify(ok).includes('RED-A1'));
    const short = await audit({ ...papers, mandate: mandate.replace('2,000.00', '1,999.99') }, { include_trade_signals: true });
    assert.equal(short.payment_review.action, 'HOLD');
    assert.deepEqual(short.payment_review.documents?.gaps, ['mandate.limit_below_deposit']);
    assert.equal(short.payment_review.documents?.excess_minor, 1);
    assert.equal(short.export_verification.trade_signals, undefined);
    const low = await audit({ ...papers, wire: wire.replace('2000', '1999.99') });
    assert.deepEqual(low.payment_review.documents?.gaps, ['wire.deposit.conflict']);
    assert.equal(low.payment_review.action, 'HOLD');
    const direct = await audit({ invoice: invoice.replace(agent, vendor), registration,
      wire: wire.replace(agent, vendor), bank: bank.replace(agent, vendor).replace(agentCode, vendorCode) });
    assert.equal(direct.payment_review.documents?.mode, 'DIRECT');
    assert.equal(direct.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
  });
  it('keeps the original hold on missing, stale, duplicate or misbound evidence regardless of B/L volume', async () => {
    for (const key of Object.keys(papers)) {
      const result = await audit({ ...papers, [key]: undefined });
      assert.equal(result.payment_review.action, 'HOLD', key);
      assert.ok(result.payment_review.documents?.gaps.includes(key + '.missing'), key);
    }
    for (const [delta, reason] of [
      [{ wire: wire.replace('RED-A1', 'RED-A2') }, 'wire.beneficiary_ref.conflict'],
      [{ bank: bank.replace('DEMOCNBJ', 'DEMOCNSH') }, 'wire.bic.conflict'],
      [{ bank: bank.replace('12-14', '09-01') }, 'bank.refresh'],
      [{ wire: wire.replace('USD', 'EUR') }, 'payment.currency.conflict'],
      [{ registration: registration.replace('Active', 'Deregistered') }, 'registration.not_active'],
      [{ invoice: invoice.replace('10,000.00', '10,000.01') }, 'invoice.confirm_exact_deposit'],
      [{ mandate: mandate.replace('PI-0081', 'PI-081') }, 'mandate.invoice.conflict'],
      [{ mandate: mandate.replace('12-20', '12-19') }, 'mandate.outside_validity'],
      [{ mandate: mandate.replace('Deposit collection', 'Export only') }, 'mandate.collection_authority'],
      [{ mandate: mandate + '\nAgent: ' + agent }, 'mandate.agent.duplicate'],
    ] as const) {
      const result = await audit({ ...papers, ...delta });
      assert.equal(result.payment_review.action, 'HOLD', reason);
      assert.ok(result.payment_review.documents?.gaps.includes(reason), JSON.stringify(result.payment_review));
    }
    const other = await audit(papers, { provided_bol_count: 1, product_category: 'toy' });
    assert.equal(other.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
    await audit({ ...papers, bank: bank + '\nAccount number: 123456789' }, {}, 400);
  });
  it('catches a conflicting second role ID without a seller ID and screens every conflicting original', async () => {
    const mixed = await audit(undefined, { beneficiary_name: vendor, beneficiary_uscc: vendorCode,
      manufacturer_name: vendor, manufacturer_uscc: agentCode });
    assert.deepEqual(mixed.payment_review.conflicting_ids, ['beneficiary', 'manufacturer']);
    assert.equal(mixed.payment_review.action, 'HOLD');
    const stopped = await audit({ ...papers, bank: bank + '\nUSCC: 9113100033607322XK' }, { include_trade_signals: true });
    assert.equal(stopped.payment_review.action, 'STOP');
    assert.equal(stopped.sanctions_screening.hits[0]?.id, 'OFAC-22685');
    assert.deepEqual(stopped.sanctions_screening.exact_parties, ['beneficiary']);
    assert.equal(stopped.export_verification.status, 'sanctioned_block');
    const alias = await audit({ ...papers, mandate: mandate.replace(agent, '三河市戎邦光电设备股份有限公司') });
    assert.equal(alias.payment_review.action, 'STOP');
    const bis = await audit({ ...papers, invoice: invoice + '\nExporter: SZ DJI Technology Co., Ltd.' });
    assert.ok(bis.trade_controls.review?.includes('exporter:EL'));
    assert.equal(bis.payment_review.action, 'HOLD');
  });
});

// Illustration only. These excerpts do not assert any real UL/FCC grant.
const label = 'Model: PB-002\nManufacturer: Example Energy Ltd\nUL File: E123456';
const certificate = 'Certificate Number: CO-02\nIssue Date: 2026-10-02\nIssued to: Example Energy Ltd\n' +
  'Report Reference: E123456-A1\nModel(s): PB-001, PB-002\nStandards for Safety: UL 2056:2020';
const iq = 'File Number: E123456\nCompany: Example Energy Ltd\nModels: PB-002; PB-003\n' +
  'Mark: UL Listed\nMarkets: US, CA\nStandard: UL 2056:2020\nStatus: Active\nAs of: 2026-12-19';
const marks = { label, certificate, product_iq: iq };
const grant = 'FCC ID: 2ABCD-PB2\nGrantee: Example Energy Ltd\nGrant Date: 2026-12-01\n' +
  'Status: Granted\nAs of: 2026-12-19\nModular Type: Does not apply\nModel: PB-002';
const radioMarks = { ...marks, label: label + '\nFCC ID: 2ABCD-PB2', fcc_grant: grant };
const verify = (docs?: object, extra = {}, status = 200) => call<CertLabVerifyOutput>('cert-lab-verify', 24,
  { product_type: 'Portable power bank', mark_documents: docs, ...extra }, status);

describe('#5 finished mark, model and issuer scope', () => {
  it('compares the nameplate and two UL records without FDA, never treats a portal excerpt as authentication', async () => {
    const ok = await verify(marks);
    assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(ok.mark_review));
    assert.equal(ok.ul_verification.status, 'SUPPLIED_SCOPE_ALIGNED_MANUAL_VERIFY');
    assert.equal(ok.verdict, 'MANUAL_VERIFY_REQUIRED');
    assert.equal(ok.fda_verification.queried, false);
    const other = await verify({ ...marks, product_iq: iq.replace('PB-002', 'PB-002X') }, { product_model: 'PB-002' });
    assert.equal(other.verdict, 'HIGH_RISK_SCOPE_OR_MISMATCH');
    assert.equal(other.ul_verification.status, 'SUPPLIED_RECORD_HOLD');
    assert.deepEqual(other.mark_review?.gaps, ['product_iq.model_not_listed']);
    const control = await verify(marks, { product_model: 'PB-002', lab_accreditations: ['ISO 9001'] });
    assert.deepEqual(control.mark_review, ok.mark_review);
    const legacy = await verify(undefined, { ul_file_number: 'E123456', product_model: 'PB-002', ul_standard: 'UL 2056' });
    assert.equal(legacy.ul_verification.status, 'FORMAT_AND_SCOPE_OK_PORTAL_MANUAL_VERIFY');
    await verify(marks, { fda_product_code: 'DRF' }, 400);
  });
  it('does not pool other models, revisions, mark types, firms or expired records', async () => {
    for (const key of Object.keys(marks)) {
      const result = await verify({ ...marks, [key]: undefined });
      assert.equal(result.mark_review?.status, 'HOLD', key);
      assert.ok(result.mark_review?.gaps.includes(key + '.missing'));
    }
    for (const [delta, reason] of [
      [{ label: label.replace('002', '02') }, 'certificate.model_not_listed'],
      [{ certificate: certificate.replace('E123456', 'E123457') }, 'ul.file.conflict'],
      [{ certificate: certificate.replace('2056', '1642') }, 'certificate.finished_standard_required'],
      [{ certificate: certificate + '\nExpires: 2026-12-19' }, 'certificate.expired'],
      [{ product_iq: iq.replace('2020', '2021') }, 'ul.edition.conflict'],
      [{ product_iq: iq.replace('UL Listed', 'UL Recognized Component') }, 'product_iq.finished_mark_required'],
      [{ product_iq: iq.replace('US, CA', 'CA') }, 'product_iq.us_scope_missing'],
      [{ product_iq: iq.replace('Active', 'Withdrawn') }, 'product_iq.not_active'],
      [{ product_iq: iq.replace('12-19', '10-19') }, 'product_iq.refresh_after_issue'],
      [{ product_iq: iq.replace('Example Energy', 'Example Energy North') }, 'ul.holder.conflict'],
      [{ product_iq: iq + '\nStatus: Revoked' }, 'product_iq.status.duplicate'],
    ] as const) {
      const result = await verify({ ...marks, ...delta });
      assert.equal(result.mark_review?.status, 'HOLD', reason);
      assert.ok(result.mark_review?.gaps.includes(reason), JSON.stringify(result.mark_review));
      assert.notEqual(result.verdict, 'VERIFIED_LOW_RISK');
    }
    const other = await verify({ ...marks, product_iq: iq + '\nHolder: RAYBEAM OPTRONICS CO. LTD.' });
    assert.equal(other.lab_and_entity_audit.sanctions_cross_check.status, 'SANCTIONED_MATCH_FOUND');
    assert.equal(other.risk_level, 'CRITICAL');
  });
  it('requires specific private-label authority and a host grant for a radio claim', async () => {
    const privateLabel = { ...marks, label: label.replace('Example Energy', 'Example Power') };
    const authorization = 'Holder: Example Energy Ltd\nManufacturer: Example Power Ltd\nModel: PB-002\n' +
      'UL File: E123456\nScope: UL mark use\nValid from: 2026-10-03\nValid until: 2026-12-20';
    assert.deepEqual((await verify(privateLabel)).mark_review?.gaps, ['authorization.missing']);
    assert.equal((await verify({ ...privateLabel, authorization })).mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
    const radio = { has_wireless_rf: true };
    assert.ok((await verify(marks, radio)).mark_review?.gaps.includes('fcc_grant.missing'));
    const supplied = await verify(radioMarks, radio);
    assert.equal(supplied.fcc_verification.status, 'SUPPLIED_GRANT_ALIGNED_MANUAL_VERIFY');
    assert.equal(supplied.fcc_verification.official_lookup, 'MANUAL_REQUIRED');
    assert.equal(supplied.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
    for (const [copy, reason] of [
      [grant.replace('PB-002', 'PB-002X'), 'fcc_grant.model_not_listed'],
      [grant.replace('2ABCD-PB2', '2ABCDPB2'), 'fcc.id.conflict'],
      [grant.replace('Does not apply', 'Single modular'), 'fcc_grant.verify_host_integration'],
      [grant.replace('Granted', 'Dismissed'), 'fcc_grant.not_active'],
    ]) {
      const held = await verify({ ...radioMarks, fcc_grant: copy }, radio);
      assert.equal(held.fcc_verification.status, 'SUPPLIED_GRANT_HOLD');
      assert.deepEqual(held.mark_review?.gaps, [reason]);
      assert.equal(held.ul_verification.status, 'SUPPLIED_SCOPE_ALIGNED_MANUAL_VERIFY');
    }
  });
});

describe('Issuer versions, contrary status fields and replay', () => {
  it('does not promote a model prefix, wrong revision or stale decision date to a verified low-risk model', async t => {
    const base = { product_type: 'Digital thermometer', fda_510k_number: 'K120001',
      fda_product_code: 'FLL', certificate_holder_name: 'FT Device Inc.', include_udi_lookup: false };
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      const code = new URL(url).searchParams.get('search')!.match(/K\d{6}/)![0];
      return Response.json({ meta: { last_updated: code === 'K120002' ? '2025-12-20' : '2026-12-18' },
        results: [{ k_number: code, decision_code: 'SESE', product_code: 'FLL', applicant: 'FT Device Inc.',
          device_name: 'Thermometer FT-02-X' }] });
    });
    for (const product_model of ['FT-02', 'FT 02 X', '02-X']) {
      const out = await verify(undefined, { ...base, product_model });
      assert.equal(out.fda_verification.model_check, 'UNCONFIRMED');
      assert.equal(out.verdict, 'MANUAL_VERIFY_REQUIRED');
    }
    const exact = await verify(undefined, { ...base, product_model: 'FT-02-X' });
    assert.equal(exact.fda_verification.model_check, 'IN_DEVICE_NAME');
    assert.equal(exact.meta.live_fda_cache_hit, true);
    const old = await verify(undefined, { ...base, product_model: 'FT-02-X', fda_510k_number: 'K120002' });
    assert.equal(old.verdict, 'MANUAL_VERIFY_REQUIRED');
  });
  it('holds a revoked CPC despite three current Registry IDs', async () => {
    const result = await guard({ ...packet, cpc: cpc + '\nStatus: Revoked' });
    assert.equal(result.decision.action, 'HOLD_CERTIFICATE');
    assert.ok(result.material_change_review?.documents?.gaps.includes('cpc.not_current'));
  });
  it('rejects a revoked mandate and a second draft for an already paid deposit', async () => {
    const revoked = await audit({ ...papers, mandate: mandate + '\nStatus: Revoked' });
    assert.equal(revoked.payment_review.action, 'HOLD');
    const paid = await audit({ ...papers, invoice: invoice + '\nDeposit paid: USD 2,000.00' });
    assert.equal(paid.payment_review.action, 'HOLD');
    assert.equal(paid.payment_review.documents?.due_minor, 0);
    assert.equal(paid.payment_review.documents?.excess_minor, 200000);
    const partial = await audit({ ...papers, invoice: invoice + '\nDeposit paid: USD 200.01',
      wire: wire.replace('2000', '1799.99') });
    assert.equal(partial.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
    assert.equal(partial.payment_review.documents?.due_minor, 179999);
  });
  it('stops a withdrawn certificate despite a matching file in an active directory', async () => {
    const r = await verify({ ...marks, certificate: certificate + '\nStatus: Withdrawn' });
    assert.equal(r.mark_review?.status, 'HOLD');
    assert.ok(r.mark_review?.gaps.includes('certificate.not_current'));
  });
});

describe('Version binding and compact decisions on the registered routes', () => {
  it('ties the changed product revision and lab snapshot to the physical lot', async () => {
    const current = { ...packet, order: order + '\nProduct revision: R02',
      cpc: cpc + '\nProduct revision: R02', report: report + '\nProduct revision: R02' };
    assert.equal((await guard(current)).decision.action, 'REVIEW');
    const previous = await guard({ ...current, report: current.report.replace('R02', 'R01') });
    assert.equal(previous.decision.action, 'HOLD_CERTIFICATE');
    assert.ok(previous.material_change_review?.documents?.gaps.includes('product_revision.conflict'));
    const tooNew = await guard({ ...packet, report: report.replace('12-12', '12-20'),
      cpc: cpc.replace('12-12', '12-20').replace('12-13', '12-20'), registry: registry.replace('12-19', '12-20') });
    assert.ok(tooNew.material_change_review?.documents?.gaps.includes('report.lab_directory_predates_test'));
  });
  it('binds the deposit to the invoice revision and retains name vs. government identifier conflicts', async () => {
    const revised = { ...papers, invoice: invoice + '\nInvoice revision: 03', wire: wire + '\nInvoice revision: 03',
      mandate: mandate + '\nInvoice revision: 02' };
    const bad = await audit(revised);
    assert.equal(bad.payment_review.action, 'HOLD');
    assert.ok(bad.payment_review.documents?.gaps.includes('invoice_revision.conflict'));
    const fixed = await audit({ ...revised, mandate: mandate + '\nInvoice revision: 03' });
    assert.equal(fixed.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
    const stale = await audit({ ...papers, invoice: invoice + '\nValid until: 2026-12-19' });
    assert.equal(stale.payment_review.action, 'HOLD');
    const homonym = await audit(undefined, { supplier_name: 'RAYBEAM OPTRONICS CO. LTD.', uscc: vendorCode });
    assert.equal(homonym.payment_review.action, 'STOP');
    assert.deepEqual(homonym.payment_review.list_id_conflicts, ['supplier']);
  });
  it('checks editions and hardware revisions separately, and never substitutes an unrelated FCC report', async () => {
    const versioned = { ...marks, label: label + '\nHardware revision: V3',
      certificate: certificate + '\nHardware revision: V3', product_iq: iq + '\nHardware revision: V2' };
    assert.deepEqual((await verify(versioned)).mark_review?.gaps, ['product_revision.conflict']);
    const reissued = { ...versioned, product_iq: iq + '\nHardware revision: V3' };
    assert.equal((await verify(reissued)).mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
    const noModel = grant.replace('Model: PB-002', 'Report No: RF-77');
    const fcc_report = 'FCC ID: 2ABCD-PB2\nApplicant: Example Energy Ltd\nModel: PB-002\n' +
      'Report No: RF-77\nLab: Example Radio Laboratory\nTest date: 2026-11-09\nResult: Pass';
    const original = { ...radioMarks, fcc_grant: noModel, fcc_report };
    assert.equal((await verify(original)).mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
    const swapped = await verify({ ...original, fcc_report: fcc_report.replace('RF-77', 'RF-78') });
    assert.deepEqual(swapped.mark_review?.gaps, ['fcc_report.report.conflict']);
  });
  it('retains independent holds when the input combines high-risk parties, owners and a disputed wire', async () => {
    const names = ['SZ DJI Technology Co., Ltd.', 'Huawei Technologies Co., Ltd.', 'RAYBEAM OPTRONICS CO. LTD.',
      'Baoding LYSZD Trade and Business Co., Ltd.', 'SUNWAY TECH CO., LTD', 'ANGLO-CARIBBEAN CO., LTD.',
      'YANBIAN SILVERSTAR NETWORK TECHNOLOGY CO., LTD.', 'ZHIHANG SHIP MANAGEMENT SHANGHAI CO LTD'];
    const out = await audit({ ...papers, wire: wire.replace('2000', '2000.01') }, {
      supplier_name: names[5], supplier_name_en: names[2], beneficiary_name: names[0], exporter_name: names[1], manufacturer_name: names[3],
      beneficiary_uscc: '9113100033607322XK', manufacturer_uscc: '91110117663725176G', exporter_uscc: '91222401MA0Y31E659',
      uscc: '914403001922038216', owners: names.map(name => ({ name, share_pct: 12.5 })), verify_registration: true,
    });
    assert.equal(out.payment_review.action, 'STOP');
    assert.equal(out.sanctions_screening.exact_parties.length, 4);
    assert.equal(out.payment_review.documents?.status, 'HOLD');
    assert.equal(out.payment_review.documents?.excess_minor, 1);
    assert.ok(out.trade_controls.review?.includes('exporter:EL'));
    assert.equal(out.registration_check?.status, 'SKIPPED_STOP');
  });
  it('retains a recall, certificate gaps, listing results and UL/FCC evidence under the response cap', async () => {
    const out = await guard({ ...packet, cpc: undefined, report: undefined }, {
      include_cpsc_recalls: true, brand: 'Example', model: 'RECALL-2', lot_code: 'A23',
      material_flags: ['button_battery', 'lithium_battery', 'wireless_rf', 'cosmetic_skin', 'food_contact', 'steel', 'aluminum', 'wood_plant', 'magnets'],
      listing_title: 'Anti-microbial FDA Approved Kills germs. Made in USA. UL listed. Repels mice. FCC approved.',
      recall_watch: { notice_ref: '字'.repeat(64), listings: Array.from({ length: 8 }, (_, i) => ({ listing_id: 'item' + i, active: true })) },
    });
    assert.equal(out.decision.action, 'HOLD_RECALL');
    assert.equal(out.material_change_review?.documents?.status, 'HOLD');
    assert.equal(out.caller_notice_check?.listings.length, 8);
    const mixed = await verify({ ...radioMarks, certificate: certificate.replace('2056', '1642'),
      fcc_grant: grant.replace('PB-002', 'PB-002X') }, { lab_name: 'CAICT Wireless Laboratory',
      cpsc_lab_id: '1653', cpsc_scopes: ['16 CFR 1263', 'ASTM F963'], certificate_holder_name: 'RAYBEAM OPTRONICS CO. LTD.' });
    assert.equal(mixed.mark_review?.status, 'HOLD');
    assert.equal(mixed.ul_verification.status, 'SCOPE_MISMATCH_DETECTED');
    assert.equal(mixed.fcc_verification.watch_name_match, true);
    assert.equal(mixed.lab_and_entity_audit.sanctions_cross_check.status, 'SANCTIONED_MATCH_FOUND');
  });
});

describe('Conflicting source data must not yield a positive identity', () => {
  it('keeps a role with only an identifier on hold, still stops a listed ID', async () => {
    const missing = await audit({ ...papers, invoice: invoice + '\nExporter USCC: ' + vendorCode });
    assert.equal(missing.payment_review.action, 'HOLD');
    assert.ok(missing.payment_review.documents?.gaps.includes('exporter.name.missing'));
    const listed = await audit({ ...papers, invoice: invoice + '\nExporter USCC: 9113100033607322XK' });
    assert.equal(listed.payment_review.action, 'STOP');
    assert.deepEqual(listed.sanctions_screening.exact_parties, ['exporter']);
  });
  it('rejects a cross-version FDA pairing without billing, retries against one publication', async t => {
    let conflict = true;
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      const q = new URL(url);
      if (q.pathname.endsWith('/510k.json')) return Response.json({ results: [{
        k_number: 'K120003', device_name: 'Example Device', decision_code: 'SESE', applicant: 'FT Device Inc.',
      }] });
      const pair = q.searchParams.get('search')?.includes(' AND ');
      return Response.json({ meta: { last_updated: pair && conflict ? '2026-10-19' : '2026-12-19' },
        results: [{ k_number: 'K120003', registration: {
          registration_number: '3010000001', name: 'FT Device Inc.', status_code: '1',
          reg_expiry_date_year: pair && conflict ? '2025' : '2027', iso_country_code: 'US',
        } }] });
    });
    const request = { product_type: 'Medical device', fda_510k_number: 'K120003', fda_registration_number: '3010000001',
      certificate_holder_name: 'FT Device Inc.' };
    await verify(undefined, request, 503);
    conflict = false;
    const ok = await verify(undefined, request);
    assert.equal(ok.fda_verification.registration_link, 'LINKED');
    assert.equal(ok.fda_verification.reg_expiry_year, '2027');
    assert.equal(ok.meta.live_fda_cache_hit, false);
  });
});

describe('Independent document fields and source completeness', () => {
  it('derives locally evidenced Full PGA fields but never infers contact data or hides filing gaps', async () => {
    const noCodes = await guard({ ...packet, registry: undefined }, { pga_mode: 'full' });
    assert.deepEqual(noCodes.cpsc_efiling.missing_fields, ['citation_codes', 'manufacture_place', 'contact']);
    const supplied = { ...packet, registry: undefined, cpc: cpc + '\nCitation codes: 16 CFR 1501, 16 CFR 1250' };
    const full = await guard(supplied, { pga_mode: 'full' });
    assert.equal(full.decision.action, 'PREPARE_FILING');
    assert.deepEqual(full.cpsc_efiling.missing_fields, ['manufacture_place', 'contact']);
    const held = await guard({ ...packet, registry: undefined, report: report.replace('PASS', 'FAIL') }, { pga_mode: 'full' });
    assert.equal(held.decision.action, 'HOLD_CERTIFICATE');
    assert.ok(held.cpsc_efiling.missing_fields.includes('test_date'));
    const prepared = await guard(supplied, { pga_mode: 'full', pga_fields: ['manufacture_place', 'contact'] });
    assert.equal(prepared.decision.action, 'REVIEW');
    assert.deepEqual(prepared.cpsc_efiling.missing_fields, []);
  });
  it('requires one primary DI and cross-checks the caller record against the official decision code', async t => {
    let duplicate = true;
    const number = 'K120004', model = 'Thermo-001', di = '08426951126545';
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      const path = new URL(url).pathname;
      if (path.endsWith('/recall.json')) return Response.json({ error: { code: 'NOT_FOUND', message: 'No matches found!' } }, { status: 404 });
      if (path.endsWith('/udi.json')) return Response.json({
        meta: { last_updated: '2025-01-01' },
        results: [{ identifiers: (duplicate ? [di, '08426951126538'] : [di]).map(id => ({ type: 'Primary', id, issuing_agency: 'GS1' })),
          premarket_submissions: [{ submission_number: number }], record_status: 'Published', version_or_model_number: model,
          commercial_distribution_status: 'In Commercial Distribution' }],
      });
      return Response.json({ results: [{ k_number: number, device_name: model, decision_code: 'SESE',
        product_code: 'FLL', applicant: 'FT Device Inc.' }] });
    });
    const input = { product_type: 'Thermometer', fda_510k_number: number, product_model: model, fda_udi_di: di,
      device_record: { status: 'CLEARED', number, product_code: 'ABC', models: [model] } };
    await verify(undefined, input, 503);
    duplicate = false;
    const restored = await verify(undefined, input);
    assert.equal(restored.caller_device_check, 'PRODUCT_CODE_CONFLICT');
    assert.equal(restored.fda_verification.udi?.partial, true);
    assert.equal(restored.verdict, 'HIGH_RISK_SCOPE_OR_MISMATCH');
  });
});

it('a compatible UL standard cannot override an explicit component, category or ratings limitation', async () => {
  for (const [field, reason] of [
    ['Scope: Battery cell only', 'product_iq.not_finished_product'],
    ['Product type: Wall charger', 'product_iq.product_type.conflict'],
    ['Conditions of acceptability: For installation in enclosure ABC only', 'product_iq.verify_limitations'],
  ] as const) {
    const result = await verify({ ...marks, product_iq: iq + '\n' + field });
    assert.equal(result.mark_review?.status, 'HOLD');
    assert.ok(result.mark_review?.gaps.includes(reason), JSON.stringify(result.mark_review));
    assert.equal(result.ul_verification.status, 'SUPPLIED_RECORD_HOLD');
  }
  const reportOnly = await verify({ ...marks, certificate: 'TEST REPORT\n' + certificate });
  assert.equal(reportOnly.mark_review?.status, 'HOLD');
});

// Synthetic, redacted business exports. Directory IDs/clauses are looked up
// locally. No fixture is presented as a real certificate or portal response.
describe('#3 clause rows, dated directory and independent product triggers', () => {
  const columns = 'Report No,Model,Manufacturer,Lot,Test Date,CPSC Lab ID,Sample,Clause,Result';
  const row = 'RE-5,RB-012,New Toy Ltd,B-003,20261212,1653,Finished product,';
  const table = [columns, row + '4.27 (ASTM F963-23),PASS', row + '16 CFR 1501,PASS'].join('\r\n');
  it('looks up the branch by ID, preserving scope positions and the historical limit of a current snapshot', async () => {
    const data = await guard({ ...packet, report: table });
    const doc = data.material_change_review!.documents!;
    assert.equal(doc.status, 'ALIGNED_FOR_REVIEW', JSON.stringify(doc));
    assert.equal(doc.lab_id, '1653');
    assert.deepEqual(doc.listed_indices, [0, 1]);
    assert.equal(doc.test_date_basis, 'HISTORICAL_UNCONFIRMED');
    const onDay = await guard({ ...packet, report: table.replaceAll('20261212', '20261219'),
      cpc: cpc.replace('12-12', '12-19').replace('12-13', '12-19') });
    assert.equal(onDay.material_change_review?.documents?.test_date_basis, 'SNAPSHOT_DAY');
    const byName = await guard({ ...packet, report: table,
      cpc: cpc.replace('CPSC Lab ID: 1653', 'Lab: A&F (Shanghai) Testing Technology Co., Ltd.\nLab country: China') });
    assert.equal(byName.decision.action, 'REVIEW');
    const otherBranch = await guard({ ...packet, cpc: cpc + '\nLab name: Other lab' });
    assert.equal(otherBranch.decision.action, 'HOLD_CERTIFICATE');
    assert.ok(otherBranch.material_change_review?.documents?.gaps.includes('cpc.lab.IDENTITY_CONFLICT'));
  });
  it('rejects mixed reports, revoked rows, missed tests and wrong time windows even when the old certificate agrees', async () => {
    for (const [copy, gap] of [
      [table.replace('RE-5', 'RE-4'), 'report.mixed_rows'],
      [table.replace('B-003', 'B-004'), 'report.mixed_rows'],
      [table.replace('PASS', 'FAIL'), 'report.no_pass'],
      [table.replace('1501', '1263'), 'report.clause_gap_1'],
      [report + '\nAccreditation valid until: 2026-12-11', 'report.lab_validity_excludes_test'],
    ]) {
      const out = await guard({ ...packet, report: copy });
      assert.equal(out.decision.action, 'HOLD_CERTIFICATE');
      assert.ok(out.material_change_review?.documents?.gaps.includes(gap!), JSON.stringify(out.material_change_review));
    }
  });
  it('flags a battery-powered toy scope absent on all supplied records and tracks the exact added clause', async () => {
    const toy = { product_description: 'CR2032 battery powered stuffed toy bear' };
    const missing = await guard(packet, toy);
    assert.equal(missing.decision.action, 'HOLD_CERTIFICATE');
    const doc = missing.material_change_review!.documents!;
    assert.ok(doc.gaps.includes('report.check_F963-23_4.25'), JSON.stringify(doc));
    assert.ok(doc.prior_scope_gaps?.includes('F963-23 4.25'));
    const updated = await guard({ ...packet, report: table + '\r\n' + row + 'ASTM F963-23 4.25,PASS',
      cpc: cpc.replace('1501', '1501; ASTM F963-23 4.25') }, toy);
    assert.equal(updated.decision.action, 'REVIEW', JSON.stringify(updated.material_change_review));
    assert.ok(updated.material_change_review?.documents?.scope_review?.includes('1250_TOY_EXCEPTION'));
    assert.equal((await guard(packet, { product_description: 'Stuffed toy bear without button battery' })).decision.action, 'REVIEW');
    const nonToy = await guard(packet, { product_description: 'Children watch with CR2032' });
    assert.ok(nonToy.material_change_review?.documents?.gaps.includes('report.check_16_CFR_1263'));
  });
});

describe('#4 redacted bank exports and open deposit reconciliation', () => {
  const naturalBank = '开户名称,统一社会信用代码,收款行SWIFT代码,收款人编号,出具日期\n' +
    '"' + agent + '",' + agentCode + ',DEMOCNBJ,RED-A1,2026年12月14日';
  const draft = 'Beneficiary Name\tSWIFT/BIC\tBeneficiary ID\tInvoice Number\tPayment Amount\tValue Date\n' +
    agent + '\tDEMOCNBJ\tRED-A1\tPI-0081\tUSD 2,000.00\t20 Dec 2026';
  const authority = vendor + '（统一社会信用代码：' + vendorCode + '）兹委托' + agent +
    '（统一社会信用代码：' + agentCode + '）代收形式发票 PI-0081 项下定金，收款人编号 RED-A1，' +
    '代收上限 USD 2,000.00，有效期自2026年12月5日至2026年12月20日。';
  const docs = { ...papers, bank: naturalBank, wire: draft, mandate: authority,
    invoice: invoice.replace('Deposit: 20%', 'Payment Terms: 20% deposit, 80% balance before shipment') };
  it('reads a Chinese mandate, CSV and TSV without accepting account details or repeated records', async () => {
    const out = await audit(docs);
    assert.equal(out.payment_review.action, 'VERIFY_BEFORE_PAYMENT', JSON.stringify(out.payment_review));
    assert.equal(out.payment_review.documents?.due_minor, 200000);
    for (const delta of [
      { bank: naturalBank.replace(agentCode, vendorCode) },
      { mandate: authority.replace('代收形式发票', '出口形式发票') },
      { mandate: authority.replace('2,000.00', '1,999.99') },
      { wire: draft.replace('RED-A1', 'RED-A2') },
      { invoice: docs.invoice + '\nDeposit: 30%' },
      { bank: naturalBank + '\n' + naturalBank.split('\n')[1] },
      { bank: naturalBank.replace('开户名称', '开户名称,开户名称') },
      { bank: naturalBank.replace('2026年12月14日', '12/14/2026') },
    ]) assert.equal((await audit({ ...docs, ...delta })).payment_review.action, 'HOLD');
    const second = naturalBank.split('\n')[1]!.replace(agentCode, '9113100033607322XK');
    assert.equal((await audit({ ...docs, bank: naturalBank + '\n' + second })).payment_review.action, 'STOP');
    await audit({ ...docs, bank: naturalBank.replace('收款人编号', '银行账号').replace('RED-A1', '123456789') }, {}, 400);
    await audit({ ...docs, wire: draft.replace('Beneficiary ID', 'Account Number') }, {}, 400);
  });
  const exportRows = [
    'Transaction ID,Invoice No,Invoice Revision,Beneficiary ID,BIC,Value Date,Amount,Status,As Of',
    'P-001,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-15,USD 200.01,Settled,2026-12-20',
    'P-002,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-19,USD 300.02,In transit,2026-12-20',
    'P-003,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-19,USD 500,Cancelled,2026-12-20',
  ].join('\n');
  const rev = '\nInvoice Revision: 03';
  const paying = { ...papers, invoice: invoice + rev + '\nDeposit paid: USD 200.01',
    wire: wire.replace('2000', '1499.97') + rev, mandate: mandate + rev, payables: exportRows };
  it('nets one posted receipt only once and reserves pending money against the same authority', async () => {
    const ok = await audit(paying);
    const doc = ok.payment_review.documents!;
    assert.equal(ok.payment_review.action, 'VERIFY_BEFORE_PAYMENT', JSON.stringify(ok.payment_review));
    assert.equal(doc.settled_minor, 20001);
    assert.equal(doc.in_flight_minor, 30002);
    assert.equal(doc.payable_minor, 149997);
    assert.equal(doc.due_minor, 149997);
    const withoutInvoicePaid = await audit({ ...paying, invoice: invoice + rev });
    assert.equal(withoutInvoicePaid.payment_review.documents?.payable_minor, 149997);
    const staleDraft = await audit({ ...paying, wire: wire.replace('2000', '1799.99') + rev });
    assert.equal(staleDraft.payment_review.action, 'HOLD');
    assert.equal(staleDraft.payment_review.documents?.excess_minor, 30002);
    const short = await audit({ ...paying, mandate: paying.mandate.replace('2,000.00', '1,999.99') });
    assert.equal(short.payment_review.action, 'HOLD');
    assert.equal(short.payment_review.documents?.payable_minor, 149996);
    assert.equal(short.payment_review.documents?.excess_minor, 1);
    const canceled = await audit({ ...paying, payables: exportRows.replace('In transit', 'Cancelled') });
    assert.equal(canceled.payment_review.documents?.shortfall_minor, 30002);
  });
  it('withholds any payable ceiling for stale, misbound, duplicate or ambiguous history', async () => {
    for (const [from, to] of [
      ['200.01', '200.02'], ['P-002', 'P-001'], ['PI-0081', 'PI-0082'], [',03,', ',02,'],
      ['RED-A1', 'RED-A2'], ['DEMOCNBJ', 'DEMOCNSH'], ['In transit', 'Reversed'], ['In transit', ''],
      ['2026-12-20', '2026-12-19'], ['2026-12-15', '2026-12-01'], ['USD', 'EUR'],
    ] as const) {
      const out = await audit({ ...paying, payables: exportRows.replace(from, to) });
      assert.equal(out.payment_review.action, 'HOLD', from);
      assert.equal(out.payment_review.documents?.payable_minor, undefined, from);
    }
    const duplicated = await audit({ ...paying, wire: paying.wire + '\nTransaction ID: P-002' });
    assert.ok(duplicated.payment_review.documents?.gaps.includes('payables.draft_already_recorded'));
    const noLedger = await audit({ ...paying, payables: undefined });
    assert.equal(noLedger.payment_review.action, 'HOLD');
    assert.equal(noLedger.payment_review.documents?.payable_minor, undefined);
  });
});

it('#4 compares every disclosed bank instruction, expiry and partial-payment status (V0345)', async () => {
  for (const [delta, reason] of [
    [{ invoice: invoice + '\nBeneficiary Ref: RED-B2' }, 'invoice.beneficiary_ref.conflict'],
    [{ invoice: invoice + '\nSWIFT/BIC: ABCDCNBJ' }, 'invoice.bic.conflict'],
    [{ mandate: mandate + '\nBIC: ABCDCNBJ' }, 'mandate.bic.conflict'],
    [{ mandate: mandate + '\nExpiration Date: 2026-12-19' }, 'mandate.valid until.duplicate'],
    [{ invoice: invoice + '\nStatus: Partially paid' }, 'invoice.paid_amount_required'],
    [{ invoice: invoice + '\nStatus: Unpaid\nDeposit paid: USD 250' }, 'invoice.status_paid.conflict'],
  ] as const) {
    const out = await audit({ ...papers, ...delta });
    assert.equal(out.payment_review.action, 'HOLD', reason);
    assert.ok(out.payment_review.documents?.gaps.includes(reason), JSON.stringify(out.payment_review));
    assert.equal(out.payment_review.documents?.payable_minor, undefined);
    if (reason === 'invoice.paid_amount_required') assert.equal(out.payment_review.documents?.due_minor, undefined);
  }
});

describe('#5 original copy layout, exact issuer rows and conditions', () => {
  const print = 'CERTIFICATE OF COMPLIANCE\nCertificate Number\nCO-02\nIssue Date\nOctober 2, 2026\n' +
    'Issued to\nExample Energy Ltd\nReport Reference\nE123456-A1\nModel(s)\nPB-001, PB-002\n' +
    'Standards for Safety\nUL 2056:2020\nCertificate Revision\n03\nCCN\nABCD';
  const tableHead = 'File Number,Company Name,Models,Mark,Markets,Standard,Status,As Of,Certificate Number,Certificate Revision,CCN';
  const target = 'E123456,Example Energy Ltd,"PB-002, PB-003",UL Listed,"US, CA",UL 2056:2020,Active,20261219,CO-02,03,ABCD';
  const other = 'E123456,Example Energy Ltd,PB-002X,UL Recognized,CA,UL 1642:2020,Withdrawn,20261219,CO-01,02,ABCE';
  const directory = [tableHead, other, target].join('\n');
  const copies = { label, certificate: print, product_iq: directory };
  it('selects a unique file/model row and version without borrowing a mark from a neighboring row', async () => {
    const ok = await verify(copies);
    assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(ok.mark_review));
    assert.equal(ok.mark_review?.ul_source_row, 3);
    for (const [copy, gap] of [
      [directory.replace('CO-02', 'CO-03'), 'ul.certificate.conflict'],
      [directory.replace('03,ABCD', '04,ABCD'), 'certificate_revision.conflict'],
      [directory.replace('03,ABCD', '03,ABCE'), 'ccn.conflict'],
      [directory + '\n' + target.replace('Active', 'Withdrawn'), 'product_iq.ambiguous_rows'],
      [directory.replace('PB-002, PB-003', 'PB-002Y, PB-003'), 'product_iq.no_matching_row'],
      [directory.replace('03,ABCD', ',ABCD'), 'product_iq.certificate_revision.missing'],
      [directory.replace('03,ABCD', '03'), 'product_iq.invalid_table'],
    ] as const) {
      const held = await verify({ ...copies, product_iq: copy });
      assert.equal(held.mark_review?.status, 'HOLD');
      assert.ok(held.mark_review?.gaps.includes(gap), JSON.stringify(held.mark_review));
    }
  });
  it('blocks a newer certificate revision, restricted use or a mismatched named report despite a matching standard', async () => {
    for (const [change, gap] of [
      [{ certificate: certificate + '\nCertificate revision: R1', product_iq: iq + '\nCertificate Revision: R2' },
        'certificate_revision.conflict'],
      [{ certificate: certificate + '\nCCN: ABCD', product_iq: iq + '\nCCN: ABCE' }, 'ccn.conflict'],
      [{ certificate: certificate + '\nReport Revision: 02', product_iq: iq + '\nReport Revision: 01' }, 'report_revision.conflict'],
      [{ product_iq: iq + '\nConditions of Use: Enclosure only' }, 'product_iq.verify_limitations'],
      [{ product_iq: iq + '\nCertificate Number: CO-02\nCertificate Issue Date: 2026-11-01' }, 'ul.issue_date.conflict'],
    ] as const) {
      const out = await verify({ ...marks, ...change });
      assert.equal(out.mark_review?.status, 'HOLD', gap);
      assert.ok(out.mark_review?.gaps.includes(gap), JSON.stringify(out.mark_review));
    }
  });
  const html = '<table><tbody>' + [
    ['FCC IDENTIFIER', '2ABCD-PB2'], ['Grantee Name', 'Example Energy Ltd'], ['Date of Grant', 'Dec 1, 2026'],
    ['Grant Status', 'Granted'], ['Retrieved On', '2026-12-19'], ['Modular Type', 'Does not apply'],
    ['Model Number', 'PB-002'], ['Grant Notes', 'None'],
  ].map(([k, v]) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>').join('') + '</tbody></table>';
  it('recognizes an authorized single grant table and never clears unreviewed conditions or module restrictions', async () => {
    const htmlGrant = { ...radioMarks, fcc_grant: html };
    const ok = await verify(htmlGrant);
    assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(ok.mark_review));
    for (const change of [
      html.replace('None', 'Installation with antenna XYZ only'), html.replace('Does not apply', 'Limited single modular'),
      html.replace('2ABCD-PB2', '2ABCD-PB22'), html.replace('<td>', '<td colspan="2">'), html + html,
      html.replace('None', '<script>bad()</script>None'), grant + '\nGrant Conditions: Subject to installation restrictions',
    ]) {
      const held = await verify({ ...htmlGrant, fcc_grant: change });
      assert.equal(held.mark_review?.status, 'HOLD');
      assert.equal(held.fcc_verification.status, 'SUPPLIED_GRANT_HOLD');
    }
  });
});

it('#3 checks expiry synonyms and all optional Registry qualifiers (V0320)', async () => {
  for (const [docs, reason] of [
    [{ report: report + '\nExpiration date: 2026-12-19' }, 'report.expired_at_entry'],
    [{ cpc: cpc + '\n有效期至：2026年12月19日' }, 'cpc.expired_at_entry'],
    [{ registry: registry + '\nExpiration date: 2026-12-19' }, 'registry.expired_at_entry'],
    [{ registry: registry + '\nModel: RB-013' }, 'registry.model.conflict'],
    [{ registry: registry + '\nLot: B-004' }, 'registry.lot.conflict'],
    [{ registry: registry + '\nManufacturer: Old Toy Ltd' }, 'registry.manufacturer.conflict'],
    [{ registry: registry + '\nReport No: RE-4' }, 'registry.report.conflict'],
    [{ registry: registry + '\nLab ID: 1654' }, 'registry.lab_id.conflict'],
  ] as const) {
    const out = await guard({ ...packet, ...docs });
    assert.equal(out.decision.action, 'HOLD_CERTIFICATE', reason);
    assert.ok(out.material_change_review?.documents?.gaps.includes(reason), JSON.stringify(out.material_change_review));
    assert.deepEqual(out.cpsc_efiling.missing_fields, ['version_id']);
  }
});

it('#5 cross-checks the printed safety standard and edition (V0370)', async () => {
  const normal = await verify({ ...marks, label: label + '\nStandard: UL 2056:2020' });
  assert.equal(normal.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
  for (const std of ['UL 2054:2020', 'UL 2056:2021']) {
    const out = await verify({ ...marks, label: label + '\nStandard: ' + std });
    assert.equal(out.mark_review?.status, 'HOLD');
    assert.equal(out.ul_verification.status, 'SUPPLIED_RECORD_HOLD');
  }
});

it('#5 compares an explicit printed holder against the certificate, including screened aliases (V0370)', async () => {
  const changed = await verify({ ...marks, label: label + '\nIssued to: Another company' });
  assert.equal(changed.ul_verification.status, 'SUPPLIED_RECORD_HOLD');
  assert.ok(changed.mark_review?.gaps.includes('ul.holder.conflict'));
  const normal = await verify({ ...marks, label: label + '\nCertificate holder: Example Energy Ltd' });
  assert.equal(normal.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
  const listed = await verify({ ...marks, label: label + '\nIssued to: RAYBEAM OPTRONICS CO. LTD.' });
  assert.equal(listed.lab_and_entity_audit.sanctions_cross_check.status, 'SANCTIONED_MATCH_FOUND');
  const mismatch = await verify({ ...marks, certificate: certificate + '\nManufacturer: Different Works Ltd' });
  assert.equal(mismatch.mark_review?.status, 'HOLD');
});

it('#4 reserves disclosed receipts against an invoice-wide mandate and requires a positive partial amount', async () => {
  const partial = await audit({ ...papers, invoice: invoice + '\nStatus: PARTIALLY PAID\nDeposit paid: USD 0' });
  assert.equal(partial.payment_review.action, 'HOLD');
  const used = await audit({ ...papers, invoice: invoice + '\nDeposit paid: USD 1500',
    mandate: mandate.replace('2,000.00', '1,500.00'), wire: wire.replace('USD 2000', 'USD 500') });
  assert.equal(used.payment_review.action, 'HOLD');
  assert.equal(used.payment_review.documents?.excess_minor, 50000);
  const disclosed = await audit({ ...papers, invoice: invoice + '\nPayment status: Partially paid' });
  assert.equal(disclosed.payment_review.action, 'HOLD');
});

it('#3 binds report and certificate revisions, issue dates, expiry aliases and prior withdrawal', async () => {
  const revised = { ...packet, report: report + '\nReport Revision: 02\nIssue Date: 2026-12-12',
    cpc: cpc + '\nReport Revision: 02\nCertificate Revision: 03', registry: registry + '\nCertificate Revision: 03' };
  assert.equal((await guard(revised)).decision.action, 'REVIEW');
  for (const delta of [
    { report: revised.report.replace('Revision: 02', 'Revision: 01') },
    { report: revised.report.replace('Issue Date: 2026-12-12', 'Issue Date: 2026-12-14') },
    { registry: revised.registry.replace('Revision: 03', 'Revision: 01') },
    { previous_cpc: prior + '\nStatus: Withdrawn' },
    { registry: revised.registry + '\nExpires on: 2026-12-19' },
  ]) assert.equal((await guard({ ...revised, ...delta })).decision.action, 'HOLD_CERTIFICATE', JSON.stringify(delta));
});

it('#3 applies the production date even when both toy editions are listed on the same lab ID', async () => {
  const toy = { product_description: 'Stuffed toy bear' };
  const oldEdition = 'F963-16/F963-17';
  const oldReport = report.split('\nLab:')[0]!.replace('1653', '1002').replace('ASTM F963-23', oldEdition);
  const oldCertificate = cpc.replace('1653', '1002').replace('ASTM F963-23', oldEdition);
  const dated = (when: string) => ({ ...packet, previous_cpc: prior.replace('ASTM F963-23', oldEdition),
    report: oldReport, order: order.replace('2026-12-10', when), cpc: oldCertificate.replace('2026-12-10', when) });
  const earlier = await guard(dated('2024-04-19'), toy);
  assert.equal(earlier.material_change_review?.documents?.lab, 'SCOPES_LISTED');
  assert.ok(earlier.material_change_review?.documents?.scope_review?.includes('CONFIRM_PRIOR_EDITION'));
  const boundary = dated('2024-04-20');
  const held = await guard(boundary, toy);
  assert.equal(held.material_change_review?.documents?.lab, 'SCOPES_LISTED');
  assert.equal(held.decision.action, 'HOLD_CERTIFICATE');
  assert.ok(held.material_change_review?.documents?.gaps.includes('report.check_F963-23_edition'));
  const retested = await guard({ ...boundary, report: oldReport.replace(oldEdition, 'ASTM F963-23'),
    cpc: boundary.cpc.replace(oldEdition, 'ASTM F963-23') }, toy);
  assert.equal(retested.decision.action, 'REVIEW', JSON.stringify(retested.material_change_review));
  assert.ok(retested.material_change_review?.documents?.scope_review?.includes('PRIOR_EDITION_CHANGED'));
});

it('#5 distinguishes a file/model link from a revision-specific match and stops a lone label revision', async () => {
  assert.equal((await verify(marks)).mark_review?.ul_link_basis, 'FILE_MODEL_EDITION');
  const onlyLabel = await verify({ ...marks, label: label + '\nCertificate revision: 03' });
  assert.equal(onlyLabel.mark_review?.status, 'HOLD');
  const rev = '\nCertificate revision: 03';
  const same = await verify({ label: label + rev, certificate: certificate + rev,
    product_iq: iq + '\nCertificate Number: CO-02' + rev });
  assert.equal(same.mark_review?.ul_link_basis, 'CERTIFICATE_REVISION');
  const restricted = await verify({ ...radioMarks, fcc_grant: grant + '\nGrant Conditions: ' });
  assert.equal(restricted.mark_review?.status, 'HOLD');
});

it('publishes the original-field contracts through the dynamic OpenAPI, Monid and MCP routes', async () => {
  type Shape = { properties: Record<string, { properties: Record<string, unknown> }> };
  const api = await (await app.request('/openapi.json')).json() as {
    paths: Record<string, { post: { requestBody: { content: Record<string, { schema: Shape }> } } }>;
  };
  const monid = await (await app.request('/monid-connector.json')).json() as {
    endpoints: { path: string; input_schema: Shape }[];
  };
  const res = await app.request('/mcp', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) });
  assert.equal(res.status, 200);
  const list = (await res.json() as { result: { tools: { name: string; inputSchema: Shape }[] } }).result;
  for (const [path, name, group, keys] of [
    ['/v1/us-compliance-guard', 'check_us_product_compliance', 'change_documents', [...Object.keys(packet), 'lab_accreditation']],
    ['/v1/china-supplier-audit', 'audit_china_supplier', 'payment_documents', [...Object.keys(papers), 'payables']],
    ['/v1/cert-lab-verify', 'verify_product_cert_and_lab', 'mark_documents', [...Object.keys(radioMarks), 'authorization', 'fcc_report']],
  ] as const) {
    for (const shape of [
      api.paths[path]!.post.requestBody.content['application/json']!.schema,
      monid.endpoints.find(e => e.path === path)!.input_schema,
      list.tools.find(t => t.name === name)!.inputSchema,
    ]) assert.deepEqual(Object.keys(shape.properties[group]!.properties).sort(), keys.slice().sort());
  }
});

it('does not rely on an active status after revocation or before an explicit effective date', async () => {
  const priorToGrant = await verify({ ...radioMarks, fcc_grant: grant + '\nEffective date: 2026-12-21' });
  assert.equal(priorToGrant.fcc_verification.status, 'SUPPLIED_GRANT_HOLD');
  const revoked = await audit({ ...papers, bank: bank + '\nStatus: Active\nRevoked on: 2026-12-19' });
  assert.equal(revoked.payment_review.action, 'HOLD');
  const withdrawn = await guard({ ...packet, registry: registry + '\nWithdrawal date: 2027-01-05' });
  assert.equal(withdrawn.decision.action, 'HOLD_CERTIFICATE');
  const todayOnly = await audit({ ...papers, bank: bank + '\nValid from: 2026-12-20\nExpires: 2026-12-20' });
  assert.equal(todayOnly.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
});

it('does not collapse malformed test identifiers into exact CPSC approvals', async () => {
  const out = await verify(undefined, { product_type: 'Plush toy', cpsc_lab_id: '1653',
    cpsc_scopes: ['F963-234.27', '16 CFR 150 1', '4.27 (ASTM F963-23)', '16 CFR Part 1501'] });
  const match = out.lab_and_entity_audit.cpsc!;
  assert.deepEqual(match.listed_indices, [2, 3]);
  assert.deepEqual(match.unknown_indices, [0, 1]);
});

// Evidence fixtures are synthetic, including the laboratory accreditation.
// The ID and accepted scopes come only from the project's dated CPSC directory.
const scopeExport = [
  'Accreditation No: AC-0041', 'Issuer: Example Accreditation Board', 'Scope Revision: 03',
  'Lab Name: A&F (Shanghai) Testing Technology Co., Ltd.', 'CPSC Lab ID: 1653', 'Lab Country: CN',
  'Issue Date: 2026-08-15', 'As Of: 2026-12-12',
  'Approved Testing Scope,Valid From,Valid Until,Status',
  '4.27 (ASTM F963-23),2026-09-01,2026-12-12,Active',
  '16 CFR 1501,2026-12-12,2027-08-31,Active',
].join('\n');
const evidence = { ...packet, report: report + '\nAccreditation No: AC-0041\nScope Revision: 03',
  lab_accreditation: scopeExport };

it('#3 records dated scope evidence per test without upgrading a directory to historical approval', async () => {
  const baseline = await guard(packet);
  assert.equal(baseline.material_change_review?.documents?.lab_evidence, 'DIRECTORY_ONLY');
  const ok = await guard(evidence);
  const doc = ok.material_change_review!.documents!;
  assert.equal(ok.decision.action, 'REVIEW', JSON.stringify(doc));
  assert.equal(doc.lab_evidence, 'CALLER_INTERVAL_MATCH');
  assert.equal(doc.accreditation_as_of, '2026-12-12');
  assert.deepEqual(doc.accreditation_rows, [10, 11]);
  assert.equal(doc.test_date_basis, 'HISTORICAL_UNCONFIRMED');
  const reordered = await guard({ ...evidence, lab_accreditation: scopeExport.split('\n').slice(0, 9)
    .concat(scopeExport.split('\n').slice(9).reverse()).join('\n') });
  assert.deepEqual(reordered.material_change_review?.documents?.accreditation_rows, [11, 10]);
  const omitted = await guard({ ...evidence, lab_accreditation: undefined });
  assert.equal(omitted.decision.action, 'HOLD_CERTIFICATE');
  assert.ok(omitted.material_change_review?.documents?.gaps.includes('lab_accreditation.missing'));
});

it('#3 holds wrong sites, missing or expired scope rows, cross-version and suspended evidence', async () => {
  for (const copy of [
    scopeExport.replace('1653', '1002'), scopeExport.replace('Shanghai', 'Beijing'), scopeExport.replace('CN', 'US'),
    scopeExport.replace('AC-0041', 'AC-0042'), scopeExport.replace('Revision: 03', 'Revision: 02'),
    scopeExport.replace('2026-12-12,Active', '2026-12-11,Active'),
    scopeExport.replace('1501,2026-12-12', '1501,2026-12-13'),
    scopeExport.replace('1501', '1263'), scopeExport.replace('Active', 'Suspended'),
    scopeExport.replace('2026-08-15', '2026-12-14'), scopeExport.replace('As Of: 2026-12-12', 'As Of: 2026-12-11'),
    scopeExport.replace('Issuer: Example Accreditation Board\n', ''),
    scopeExport.replace('4.27 (ASTM F963-23)', 'ASTM F963-23'),
    scopeExport.split('\n').slice(0, -1).join('\n'), scopeExport + '\n' + scopeExport.split('\n').at(-1),
  ]) {
    const held = await guard({ ...evidence, lab_accreditation: copy });
    assert.equal(held.decision.action, 'HOLD_CERTIFICATE', copy);
    assert.equal(held.material_change_review?.documents?.lab_evidence, 'CALLER_RECORD_HOLD');
    assert.ok(held.material_change_review?.missing.includes('accepted_lab_retest'));
  }
  const mismatch = await guard({ ...evidence, report: evidence.report.replace('1501', '1263'),
    lab_accreditation: scopeExport.replace('1501', '1263'), cpc: cpc.replace('1501', '1263'),
    previous_cpc: prior.replace('1501', '1263') });
  assert.ok(mismatch.material_change_review?.documents?.gaps.includes('report.clause_gap_1'));
  assert.equal(mismatch.material_change_review?.documents?.lab_evidence, 'CALLER_RECORD_HOLD');
});

const iqCopy = [
  '# UL Product iQ', 'Source URL: https://productiq.ulprospector.com/', 'Retrieved on: 2026-12-20',
  'As of: 2026-12-19', 'Company Name: Example Energy Ltd', 'File Number: E123456',
  '| Model | Certificate Number | Certificate Revision | Standard | Certification Type | Market | Status | Conditions of Use |',
  '|---|---|---|---|---|---|---|---|',
  '| PB-002X | CO-01 | 02 | UL 1642:2020 | UL Recognized | CA | Withdrawn | Enclosure only |',
  '| PB-002 | CO-02 | 03 | UL 2056:2020 | UL Listed | US | Active | None |',
].join('\n');
const grantCopy = '<section><h2>FCC Equipment Authorization</h2><dl>' +
  '<dt>Retrieved on</dt><dd>2026-12-20</dd><dt>As of</dt><dd>2026-12-19</dd>' +
  '<dt>Source URL</dt><dd>https://apps.fcc.gov/oetcf/eas/reports/GenericSearch.cfm</dd>' +
  '<dt>Grantee Name</dt><dd>Example Energy Ltd</dd><dt>Application Purpose</dt><dd>Original Equipment</dd>' +
  '<dt>Grant Notes</dt><dd>None</dd></dl><table><tr><th>FCC IDENTIFIER</th><th>Grant Revision</th>' +
  '<th>Model</th><th>Date of Grant</th><th>Modular Type</th><th>Grant Status</th></tr>' +
  '<tr><td>2ABCD-PB2X</td><td>01</td><td>PB-002X</td><td>Dec 1, 2026</td><td>Single Modular</td><td>Granted</td></tr>' +
  '<tr><td>2ABCD-PB2</td><td>02</td><td>PB-002</td><td>Dec 1, 2026</td><td>Non-Modular</td><td>Granted</td></tr></table></section>';
const markCopies = { ...radioMarks, label: radioMarks.label + '\nGrant Revision: 02',
  certificate: certificate + '\nCertificate Revision: 03', product_iq: iqCopy, fcc_grant: grantCopy };

it('#5 reads contextual issuer tables and keeps the source date separate from collection', async () => {
  const ok = await verify(markCopies);
  const rec = ok.mark_review!;
  assert.equal(rec.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(rec));
  assert.equal(rec.ul_source_row, 10);
  assert.equal(rec.fcc_source_row, 3);
  assert.equal(rec.ul_as_of, '2026-12-19');
  assert.equal(rec.fcc_as_of, '2026-12-19');
  assert.equal(rec.ul_retrieved_on, '2026-12-20');
  assert.equal(rec.fcc_retrieved_on, '2026-12-20');
  assert.equal(rec.ul_link_basis, 'CERTIFICATE_REVISION');
  assert.equal(ok.fcc_verification.official_lookup, 'MANUAL_REQUIRED');
  assert.equal(ok.verdict, 'MANUAL_VERIFY_REQUIRED');
  for (const [from, to] of [
    ['2026-12-19', '2026-10-19'], ['2026-12-20', '2026-12-18'], ['CO-02 | 03', 'CO-02 | 02'],
    ['productiq.ulprospector.com', 'productiq.ulprospector.com.example.org'], ['PB-002 |', 'PB-002A |'],
    ['Active | None', 'Active | In enclosure ABC only'], ['# UL Product iQ', '# FCC Equipment Authorization'],
  ] as const) {
    const held = await verify({ ...markCopies, product_iq: iqCopy.replace(from, to) });
    assert.equal(held.ul_verification.status, 'SUPPLIED_RECORD_HOLD', from);
    assert.equal(held.fcc_verification.status, 'SUPPLIED_GRANT_ALIGNED_MANUAL_VERIFY', from);
  }
});

it('#5 enforces the exact FCC grant version and application conditions across the header and table', async () => {
  for (const [from, to] of [
    ['Original Equipment', 'Class II Permissive Change'], ['None', 'Fixed installation only'],
    ['>02<', '>01<'], ['Non-Modular', 'Limited modular'], ['2026-12-19', '2026-12-21'],
    ['apps.fcc.gov', 'apps.fcc.gov.invalid'], ['2ABCD-PB2X', '2ABCD-PB2'],
    ['<dt>Grant Notes', '<dt>Grant Status</dt><dd>Withdrawn</dd><dt>Grant Notes'],
  ] as const) {
    const held = await verify({ ...markCopies, fcc_grant: grantCopy.replace(from, to) });
    assert.equal(held.fcc_verification.status, 'SUPPLIED_GRANT_HOLD', from);
    assert.equal(held.ul_verification.status, 'SUPPLIED_SCOPE_ALIGNED_MANUAL_VERIFY', from);
  }
});

const apCopy = [
  'Invoice No: PI-0081', 'Invoice Revision: 03', 'Beneficiary ID: RED-A1', 'BIC: DEMOCNBJ',
  'As Of: 2026-12-20', 'Currency: USD', 'Transaction Count: 3', 'Settled Total: 200.01', 'Pending Total: 300.02',
  'Transaction ID\tValue Date\tAmount\tStatus',
  'P-001\t2026-12-15\t200.01\tSettled', 'P-002\t2026-12-19\t300.02\tIn transit', 'P-003\t2026-12-19\t500\tCancelled',
].join('\n');
const controlAP = { ...papers, invoice: invoice + '\nInvoice Revision: 03', mandate: mandate + '\nInvoice Revision: 03',
  wire: wire.replace('USD 2000', 'USD 1499.97') + '\nInvoice Revision: 03', payables: apCopy };

it('#4 reconciles statement controls before computing any ceiling for a pasted AP table', async () => {
  const data = await audit(controlAP);
  assert.equal(data.payment_review.action, 'VERIFY_BEFORE_PAYMENT', JSON.stringify(data.payment_review));
  assert.equal(data.payment_review.documents?.payable_minor, 149997);
  assert.equal(data.payment_review.documents?.statement_check, 'TOTALS_MATCH');
  for (const [from, to] of [
    ['Transaction Count: 3', 'Transaction Count: 4'], ['Settled Total: 200.01', 'Settled Total: 200'],
    ['Pending Total: 300.02', 'Pending Total: 300.01'], ['Pending Total: 300.02\n', ''],
    ['P-002\t2026-12-19\t300.02\tIn transit\n', ''], ['RED-A1', 'RED-A2'], ['Cancelled', 'Settled'],
  ] as const) {
    const held = await audit({ ...controlAP, payables: apCopy.replace(from, to) });
    assert.equal(held.payment_review.action, 'HOLD', from);
    assert.equal(held.payment_review.documents?.payable_minor, undefined);
  }
});

it('x402 quotes the three original-document paths and rejects malformed inputs without verification or settlement', async t => {
  const config = loadConfig();
  const network = 'eip155:8453' as const;
  const payTo = '0x2222222222222222222222222222222222222222';
  const runtime = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', htsDbPath: ':memory:', publicBaseUrl: 'https://api.unitcostlab.com',
    x402: { ...config.x402, enabled: true, network, payTo }, auth: { ...config.auth, required: true },
  } });
  t.after(() => runtime.close());
  assert.equal(runtime.config.ledgerDbPath, ':memory:');
  assert.equal(runtime.config.htsDbPath, ':memory:');
  let attempts = 0;
  const priced = createHttpApp(runtime, { x402FacilitatorClient: {
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
    },
    async verify() { attempts++; throw new Error('Unexpected verification'); },
    async settle() { attempts++; throw new Error('Unexpected settlement'); },
  } });
  const validator = new AjvJsonSchemaValidator();
  for (const [slug, cost, body, group] of [
    ['us-compliance-guard', '120000', { ...goods, change_documents: evidence }, 'change_documents'],
    ['china-supplier-audit', '240000', { supplier_name: vendor, payment_documents: controlAP }, 'payment_documents'],
    ['cert-lab-verify', '240000', { product_type: 'Portable power bank', mark_documents: markCopies }, 'mark_documents'],
    ['cert-lab-verify', '240000', { product_type: 'Stuffed toy bear', mark_documents: { certificate: toyPack } }, 'mark_documents'],
  ] as const) {
    const request = (input: object) => priced.request('https://api.unitcostlab.com/v1/' + slug,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    const quote = await request(body);
    assert.equal(quote.status, 402, slug + ' ' + (await quote.text()).slice(0, 120));
    const encoded = quote.headers.get('payment-required')!;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64').toString());
    assert.equal(parsed.accepts[0].amount, cost);
    assert.equal(parsed.accepts[0].network, network);
    const { info, schema } = parsed.extensions.bazaar as BodyDiscoveryExtension;
    const validate = validator.getValidator(schema as JsonSchemaType);
    const valid = (payload: object) => validate({ ...info, input: { ...info.input, body: payload } }).valid;
    assert.equal(valid(body), true, slug);
    const invalid = { ...body, [group]: { unsupported_field: 'ambiguous' } };
    assert.equal(valid(invalid), false);
    assert.equal((await request(invalid)).status, 400);
    const block = ['HTTP/1.1 402 Payment Required', ...Array.from(quote.headers, ([k, v]) => k + ': ' + v),
      'x-simulated-proxy: ' + 'x'.repeat(512), '', ''].join('\r\n');
    const bytes = Buffer.byteLength(encoded);
    t.diagnostic('x402 ' + slug + ' payment-required=' + bytes + ', simulated headers=' + Buffer.byteLength(block));
    assert.ok(bytes <= 15500 && Buffer.byteLength(block) < 16384);
  }
  assert.equal(attempts, 0);
});

it('#3 never treats a restricted or non-testing accreditation as unrestricted dated lab coverage', async () => {
  for (const header of ['Conditions of use: Internal checks only', 'Accreditation Standard: ISO 9001']) {
    const held = await guard({ ...evidence, lab_accreditation: header + '\n' + scopeExport });
    assert.equal(held.decision.action, 'HOLD_CERTIFICATE', header);
    assert.equal(held.material_change_review?.documents?.lab_evidence, 'CALLER_RECORD_HOLD');
  }
  const ok = await guard({ ...evidence, lab_accreditation: 'Accreditation Standard: ISO/IEC 17025:2017\n' + scopeExport });
  assert.equal(ok.material_change_review?.documents?.lab_evidence, 'CALLER_INTERVAL_MATCH');
});

it('#4 refuses a contrary statement count or a pending total repeated in a CSV column', async () => {
  const titles = 'Transaction ID,Invoice No,Invoice Revision,Beneficiary ID,BIC,Value Date,Amount,Status,As Of,Transaction Count,Settled Total,Pending Total';
  const data = [titles, 'P-001,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-15,USD 200.01,Settled,2026-12-20,2,USD 200.01,USD 300.02',
    'P-002,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-19,USD 300.02,In transit,2026-12-20,2,USD 200.01,USD 300.02'].join('\n');
  for (const rows of [data.replace(',2,USD', ',4,USD'), data.slice(0, -1) + '1']) {
    const held = await audit({ ...controlAP, payables: rows });
    assert.equal(held.payment_review.action, 'HOLD');
    assert.equal(held.payment_review.documents?.statement_check, 'RECONCILE');
  }
  const ok = await audit({ ...controlAP, payables: data });
  assert.equal(ok.payment_review.documents?.statement_check, 'TOTALS_MATCH');
  assert.equal(ok.payment_review.documents?.payable_minor, 149997);
});

it('#5 keeps a copied PDF list of three models separate from an export header and validates a named source', async () => {
  const moreModels = certificate.replace('Model(s): PB-001, PB-002', 'Model(s)\nPB-001, PB-002, PB-003');
  const ok = await verify({ ...marks, certificate: moreModels });
  assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(ok.mark_review));
  const bad = await verify({ ...marks, product_iq: 'Source: https://productiq.ulprospector.com.invalid/\n' + iq });
  assert.equal(bad.mark_review?.status, 'HOLD');
});

// Sections are synthetic text copies of business records, not live grants.
// No hand-mapped portal fields or separate scope array accompany the packet.
const toyLabel = 'PRODUCT LABEL\n' + lot;
const toyCert = 'CHILDREN’S PRODUCT CERTIFICATE\n' + cpc;
const toyReport = 'TEST REPORT\n' + report;
const toyPack = [toyLabel, toyCert, toyReport].join('\n\n');
const toyCheck = (text: string, extra = {}) => verify({ certificate: text }, { product_type: 'Stuffed toy bear', ...extra });
const energyPack = ['PRODUCT NAMEPLATE', radioMarks.label, 'UL CERTIFICATE OF COMPLIANCE', certificate,
  'UL Product iQ', iq, 'GRANT OF EQUIPMENT AUTHORIZATION', grant].join('\n');

describe('#5 one-copy compliance pack on the registered route', () => {
  it('derives the exact CPSC branch and test clauses from a finished-product packet, without portal copies', async () => {
    const ok = await toyCheck(toyPack);
    const doc = ok.mark_review!;
    assert.equal(doc.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(doc));
    assert.equal(doc.package_sections, 3);
    assert.equal(doc.cpsc_check?.lab_id, '1653');
    assert.equal(doc.cpsc_check?.test_date_basis, 'HISTORICAL_UNCONFIRMED');
    assert.equal(doc.cpsc_check?.lab_evidence, 'DIRECTORY_ONLY');
    assert.deepEqual(doc.cpsc_check?.clauses, ['ASTM F963-23 4.27', '16 CFR 1501']);
    assert.deepEqual(ok.lab_and_entity_audit.cpsc?.listed_indices, [0, 1]);
    assert.equal(ok.lab_and_entity_audit.cpsc?.status, 'SCOPES_LISTED');
    assert.equal(ok.ul_verification.checked, false);
    assert.equal(ok.fcc_verification.checked, false);
    assert.equal(ok.verdict, 'MANUAL_VERIFY_REQUIRED');
    assert.equal(ok.fda_verification.queried, false);
    const lean = await toyCheck([toyCert, toyReport].join('\n'), { product_model: 'RB-012', listing_manufacturer_name: 'New Toy Ltd' });
    assert.equal(lean.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(lean.mark_review));
    const byName = await toyCheck(toyPack.replaceAll('CPSC Lab ID: 1653',
      'Lab: A&F (Shanghai) Testing Technology Co., Ltd.\nLab country: CN')
      .replace('\nLab: A&F (Shanghai) Testing Technology Co., Ltd.\nLab country: CN\nRules: ASTM F963-23 4.27; 16 CFR 1501\nSample',
        '\nRules: ASTM F963-23 4.27; 16 CFR 1501\nSample'));
    assert.equal(byName.mark_review?.cpsc_check?.lab_id, '1653');
    assert.equal(byName.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(byName.mark_review));
  });
  it('holds scope gaps even when the two documents match, and never borrows an unrelated site', async () => {
    const changed = toyPack.replaceAll('16 CFR 1501', '16 CFR 1263');
    const bad = await toyCheck(changed);
    assert.equal(bad.mark_review?.status, 'HOLD');
    assert.deepEqual(bad.lab_and_entity_audit.cpsc?.missing_indices, [1]);
    assert.equal(bad.verdict, 'HIGH_RISK_SCOPE_OR_MISMATCH');
    assert.equal((await toyCheck(changed, { cpsc_lab_id: '1002' })).mark_review?.status, 'HOLD');
    const moved = changed.replaceAll('1653', '1002').replace('A&F (Shanghai) Testing Technology Co., Ltd.', 'Centre Testing International Group Co., Ltd.');
    const restored = await toyCheck(moved);
    assert.equal(restored.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(restored.mark_review));
    assert.equal(restored.lab_and_entity_audit.cpsc?.as_of, '2026-12-19');
    const unrelated = await toyCheck(toyPack, { sales_channel: undefined, target_marketplace: 'tiktok_shop_us' });
    assert.equal(unrelated.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
  });
  it('preserves independent stops on missing pages, substitutions, revisions, stale records and test applicability', async t => {
    for (const copy of [
      [toyLabel, toyCert].join('\n'), [toyLabel, toyReport].join('\n'), [toyCert, toyReport].join('\n'),
      toyPack.replace('B-003', 'B-004'), toyPack.replace('New Toy Ltd', 'Other Ltd'), toyPack.replace('RB-012', 'RB-012X'),
      toyPack.replace('RE-5', 'RE-05'), toyPack.replace('PASS', 'FAIL'), toyPack.replace('Shanghai', 'Beijing'),
      toyPack.replace('Finished product', 'Cell only'), toyPack.replace('Issue Date: 2026-12-13', 'Issue Date: 2026-12-11'),
      toyPack.replace('CPC-02', 'CPC-02\nExpiration date: 2026-12-19'), toyPack + '\nScope revision: V2',
      toyPack + '\n' + toyReport.replace('PASS', 'FAIL'), toyPack.replaceAll('F963-23', 'F963-99'),
      toyPack.replaceAll('ASTM F963-23 4.27; ', ''), toyPack.replaceAll('4.27', '4.25'),
    ]) {
      const out = await toyCheck(copy);
      assert.equal(out.mark_review?.status, 'HOLD', copy);
      assert.notEqual(out.verdict, 'VERIFIED_LOW_RISK');
    }
    const other = await toyCheck(toyPack, { cpsc_lab_id: '1653', cpsc_scopes: ['16 CFR 1501'] });
    assert.ok(other.mark_review?.gaps.includes('report.declared_clauses.conflict'));
    t.mock.method(Date, 'now', () => asOf + 40 * 86400_000);
    const old = await toyCheck(toyPack);
    assert.equal(old.mark_review?.status, 'HOLD');
    assert.equal(old.lab_and_entity_audit.cpsc?.refresh_required, true);
  });
  it('isolates the laboratory schedule from a certificate and requires exact validity by test date', async () => {
    const dated = toyPack + '\nAccreditation No: AC-0041\nScope Revision: 03';
    assert.equal((await toyCheck(dated)).mark_review?.status, 'HOLD');
    const pack = dated + '\nSCOPE OF ACCREDITATION\n' + scopeExport;
    const aligned = await toyCheck(pack);
    assert.equal(aligned.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(aligned.mark_review));
    assert.equal(aligned.mark_review?.cpsc_check?.lab_evidence, 'CALLER_INTERVAL_MATCH');
    assert.equal(aligned.mark_review?.cpsc_check?.test_date_basis, 'HISTORICAL_UNCONFIRMED');
    const stale = await toyCheck(pack.replace('2026-12-12,Active', '2026-12-11,Active'));
    assert.equal(stale.mark_review?.status, 'HOLD');
    assert.equal(stale.mark_review?.cpsc_check?.lab_evidence, 'CALLER_RECORD_HOLD');
  });
  it('reads one UL/FCC file and returns just the unresolved issuer lookups when records are absent', async () => {
    const ok = await verify({ certificate: energyPack });
    assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(ok.mark_review));
    assert.equal(ok.mark_review?.package_sections, 4);
    assert.equal(ok.ul_verification.status, 'SUPPLIED_SCOPE_ALIGNED_MANUAL_VERIFY');
    assert.equal(ok.fcc_verification.status, 'SUPPLIED_GRANT_ALIGNED_MANUAL_VERIFY');
    assert.equal(ok.fcc_verification.official_lookup, 'MANUAL_REQUIRED');
    const noCopies = energyPack.split('\nUL Product iQ')[0]!;
    const req = await verify({ certificate: noCopies });
    assert.equal(req.mark_review?.status, 'HOLD');
    assert.deepEqual(req.mark_review?.issuer_lookup, { model: 'PB-002', ul_file: 'E123456', fcc_id: '2ABCD-PB2' });
    const onlyGrant = await verify({ certificate: noCopies + '\nGRANT OF EQUIPMENT AUTHORIZATION\n' + grant });
    assert.deepEqual(onlyGrant.mark_review?.issuer_lookup, { model: 'PB-002', ul_file: 'E123456' });
    const cell = await verify({ certificate: noCopies.replace('2056', '1642') });
    assert.equal(cell.ul_verification.status, 'SCOPE_MISMATCH_DETECTED');
    assert.equal(cell.verdict, 'HIGH_RISK_SCOPE_OR_MISMATCH');
    for (const record of [
      energyPack.replace('Does not apply', 'Single Modular'), energyPack.replace('PB-002;', 'PB-002X;'),
      energyPack.replace('UL Listed', 'UL Recognized'), energyPack.replace('Active', 'Revoked'),
      energyPack + '\nUL Product iQ\n' + iq.replace('Active', 'Revoked'),
      energyPack + '\nGrant Conditions: Limited to enclosure A',
    ]) assert.equal((await verify({ certificate: record })).mark_review?.status, 'HOLD');
    const secondCopy = await verify({ certificate: energyPack, product_iq: iq });
    assert.equal(secondCopy.mark_review?.status, 'HOLD');
    const offline = await verify({ certificate: ['PRODUCT LABEL', label, 'UL CERTIFICATE OF COMPLIANCE', certificate, 'UL Product iQ', iq].join('\n') });
    assert.equal(offline.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
    assert.equal(offline.fcc_verification.checked, false);
  });
});

describe('Local authorized export preparation before REST', () => {
  const localIQ = ['File Number,Company Name,Model,Mark,Market,Standard,Status,As Of,Email,Phone',
    ...Array.from({ length: 100 }, (_, i) => 'E123456,Example Energy Ltd,PB-X' + i + ',UL Listed,US,UL 2056:2020,Active,2026-12-19,omit@example.org,123'),
    'E123456,Example Energy Ltd,PB-002,UL Listed,US,UL 2056:2020,Active,2026-12-19,omit@example.org,123'].join('\n');
  const localFCC = ['FCC Identifier,Grantee Name,Model Number,Grant Status,Date of Grant,As Of,Modular Type,Contact',
    ...Array.from({ length: 50 }, (_, i) => '2ABCD-X' + i + ',Example Energy Ltd,PB-Y' + i + ',Withdrawn,2026-12-01,2026-12-19,Single Modular,omit'),
    '2ABCD-PB2,Example Energy Ltd,PB-002,Granted,2026-12-01,2026-12-19,Non-Modular,omit'].join('\n');
  const localMarks = { product_type: 'Portable power bank', mark_documents: { ...radioMarks, product_iq: localIQ, fcc_grant: localFCC } };
  it('reads an unindexed supplier folder and binds a saved FCC grant to a dated results page, never a file timestamp', async t => {
    const { prepareDocumentFile } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const dir = await mkdtemp(join(tmpdir(), 'g04-supplier-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const write = (name: string, copy: string) => writeFile(join(dir, name), copy);
    const lookup = () => prepareDocumentFile(dir);
    const title = 'PRODUCT NAMEPLATE\nProduct Name: Portable power bank\n' + radioMarks.label;
    const original = ['GRANT OF EQUIPMENT AUTHORIZATION', 'FCC IDENTIFIER: 2ABCD-PB2', 'Application ID: APP-002',
      'Name of Grantee: Example Energy Ltd', 'Date of Grant: 12/01/2026', 'Modular Type: Does not apply',
      'Model: PB-002', 'Grant Notes: None', 'Address: omit', 'Email: omit@example.org'].join('\n');
    const row = '<tr><td>2ABCD-PB2</td><td>APP-002</td><td>2026-12-01</td><td>Granted</td></tr>';
    const results = '<section><h2>FCC Equipment Authorization</h2><dl><dt>Data as of</dt><dd>2026-12-19</dd>' +
      '<dt>Retrieved On</dt><dd>2026-12-20</dd></dl><table><tr><th>FCC Identifier</th><th>Application ID</th>' +
      '<th>Date of Grant</th><th>Grant Status</th></tr>' + row.replace('PB2', 'PB2X').replace('Granted', 'Revoked') + row + '</table></section>';
    await Promise.all([write('02.txt', title), write('05.txt', 'UL CERTIFICATE OF COMPLIANCE\n' + certificate),
      write('09.csv', localIQ), write('01.txt', original.replace('PB2', 'PB2X').replace('PB-002', 'PB-002X')), write('11.txt', original)]);
    const request = async () => call<CertLabVerifyOutput>('cert-lab-verify', 24, await lookup());
    const missing = await request();
    assert.equal(missing.mark_review?.status, 'HOLD');
    assert.ok(missing.mark_review?.gaps.includes('fcc_grant.status.missing'), JSON.stringify(missing.mark_review));
    await write('03.html', results);
    const selected = await lookup();
    assert.doesNotMatch(JSON.stringify(selected), /PB2X|omit|PB-002X|PB-X|@|\.txt|\.csv|\.html/);
    const ok = await request();
    assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(ok.mark_review));
    assert.equal(ok.mark_review?.fcc_retrieved_on, '2026-12-20');
    assert.equal(ok.fcc_verification.official_lookup, 'MANUAL_REQUIRED');
    for (const raw of [results.replace('Granted', 'Revoked'), results.replace('2026-12-19', '2026-10-10')]) {
      await write('03.html', raw);
      assert.equal((await request()).mark_review?.status, 'HOLD');
    }
    await write('03.html', results.replace(row, row + row.replace('Granted', 'Revoked')));
    await assert.rejects(lookup(), /ambiguous/);
    await write('03.html', results);
    await write('11.txt', original.replace('APP-002', 'APP-102'));
    await assert.rejects(lookup(), /archive/);
    await write('11.txt', original + '\nExpiration Date: 2026-12-19');
    assert.equal((await request()).mark_review?.status, 'HOLD');
    await write('12.txt', original);
    await assert.rejects(lookup(), /ambiguous/);
    await write('12.txt', 'NOTICE OF REVOCATION\nFCC ID: 2ABCD-PB2\nDate: 2026-12-20');
    await assert.rejects(lookup(), /revocation|unclassified/);
  });
  it('prepares a single long supplier packet containing both unabridged directory tables', async () => {
    const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const bundle = energyPack.replace(iq, localIQ).replace(grant, localFCC) +
      '\nUL TEST REPORT\nReport No: E123456-A1\nModel: PB-002\nManufacturer: Example Energy Ltd\n' +
      'Standard: UL 2056:2020\nSample: Finished product\nResult: PASS\nTest Date: 2026-09-15';
    const select = (raw: string) => prepareDocuments({ product_type: 'Portable power bank', mark_documents: { certificate: raw } });
    const body = select(bundle);
    assert.doesNotMatch(JSON.stringify(body), /omit|PB-X|PB-Y|Phone|example.org/);
    const check = (text: string) => call<CertLabVerifyOutput>('cert-lab-verify', 24, select(text));
    const aligned = await check(bundle);
    assert.equal(aligned.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(aligned.mark_review));
    assert.equal((await check(bundle.replace('Finished product', 'Cell only'))).mark_review?.status, 'HOLD');
    assert.equal((await check(bundle.replace('Granted', 'Revoked'))).mark_review?.status, 'HOLD');
    assert.throws(() => select(bundle + '\nUL Product iQ\n' + iq), /ambiguous/);
    assert.throws(() => select(bundle.replace(localIQ, localIQ + '\n' + localIQ.split('\n').at(-1)!.replace('Active', 'Withdrawn'))), /ambiguous/);
  });
  it('retrieves one archived FCC grant by the printed ID and independently binds the exact UL model', async t => {
    const { prepareDocumentFile } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const dir = await mkdtemp(join(tmpdir(), 'g04-eas-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const request = join(dir, 'case.json'), archive = join(dir, 'eas.csv'), source = join(dir, 'page.txt');
    const input = { product_type: 'Portable power bank', mark_documents: {
      certificate: energyPack.split('\nUL Product iQ')[0], product_iq: { file: 'iq.csv' } } };
    const header = 'FCC Identifier,Application ID,Date of Grant,Grant Status,As Of,Retrieved On,Grant File,Contact';
    const entry = '2ABCD-PB2,APP-002,2026-12-01,Granted,2026-12-19,2026-12-20,page.txt,omit';
    const index = [header, ...Array.from({ length: 90 }, (_, i) =>
      '2ABCD-PB2X' + i + ',APP-Y' + i + ',2026-10-01,Withdrawn,2026-12-19,2026-12-20,other.txt,omit'), entry].join('\n');
    const original = ['GRANT OF EQUIPMENT AUTHORIZATION', 'FCC IDENTIFIER: 2ABCD-PB2', 'Application ID: APP-002',
      'Name of Grantee: Example Energy Ltd', 'Date of Grant: 12/01/2026', 'Modular Type: Does not apply',
      'Model: PB-002', 'Grant Notes: None', 'Address: omit', 'Contact: omit@example.org'].join('\n');
    const near = localIQ.split('\n').at(-1)!.replace('PB-002', 'PB-002X').replace('Active', 'Withdrawn');
    const lookup = () => prepareDocumentFile(request, archive);
    await Promise.all([writeFile(request, JSON.stringify(input)), writeFile(archive, index), writeFile(source, original),
      writeFile(join(dir, 'iq.csv'), localIQ + '\n' + near)]);
    const selected = await lookup();
    assert.doesNotMatch(JSON.stringify(selected), /omit|page\.txt|PB-002X|APP-Y|PB2X|Grant File/);
    const aligned = await call<CertLabVerifyOutput>('cert-lab-verify', 24, selected);
    assert.equal(aligned.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(aligned.mark_review));
    assert.equal(aligned.mark_review?.fcc_as_of, '2026-12-19');
    assert.equal(aligned.mark_review?.fcc_retrieved_on, '2026-12-20');
    assert.equal(aligned.fcc_verification.official_lookup, 'MANUAL_REQUIRED');
    for (const invalid of [
      original.replace('2ABCD-PB2', '2ABCD-PB2X'), original.replace('APP-002', 'APP-003'),
      original.replace('12/01/2026', '01/12/2026'), original + '\nGrant Status: Revoked',
      original + '\nSubject to further restrictions', original.replace('Name of Grantee', 'Contact'),
      original + '\nGrant Revision: 04',
    ]) {
      await writeFile(source, invalid);
      await assert.rejects(lookup(), /archive|ambiguous/);
    }
    for (const change of [original.replace('None', 'Indoor use only'), original.replace('Does not apply', 'Single Modular'),
      original.replace('PB-002', 'PB-002X'), original + '\nExpiration date: 2026-12-19',
      original + '\nRevocation Date: 2026-12-20']) {
      await writeFile(source, change);
      assert.equal((await call<CertLabVerifyOutput>('cert-lab-verify', 24, await lookup())).mark_review?.status, 'HOLD');
    }
    await writeFile(source, original);
    await writeFile(archive, index.replace('Grant File,Contact', 'Grant File,Model').replace('page.txt,omit', 'page.txt,PB-002'));
    await writeFile(source, original.replace('Model: PB-002\n', ''));
    await assert.rejects(lookup(), /archive/);
    await writeFile(source, original);
    for (const changed of [index.replace('Granted', 'Revoked'), index.replace('Granted,2026-12-19', 'Granted,2026-11-10')]) {
      await writeFile(archive, changed);
      assert.equal((await call<CertLabVerifyOutput>('cert-lab-verify', 24, await lookup())).mark_review?.status, 'HOLD');
    }
    for (const invalid of [index + '\n' + entry.replace('Granted', 'Revoked').replace('2ABCD-PB2', '2ABCD -PB2'),
      index.replace('page.txt', '../page.txt'), index.replace('2ABCD-PB2,', '2ABCD-PB2Y,')]) {
      await writeFile(archive, invalid);
      await assert.rejects(lookup(), /ambiguous|sibling|no_matching/);
    }
    await writeFile(archive, index);
    await writeFile(join(dir, 'iq.csv'), localIQ.replace('PB-002,', 'PB-002X,'));
    await assert.rejects(lookup(), /no_matching/);
  });
  const apHead = 'Transaction ID,Invoice No,Invoice Revision,Beneficiary ID,BIC,Value Date,Amount,Status,As Of,Account Number';
  const paid = 'P-001,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-15,USD 200.01,Settled,2026-12-20,123456789';
  const inflight = 'P-002,PI-0081,03,RED-A1,DEMOCNBJ,2026-12-19,USD 300.02,In transit,2026-12-20,123456789';
  const wholeAP = [apHead, paid, ...Array.from({ length: 100 }, (_, i) =>
    ['O-' + i, 'OTHER-' + i, '03,RED-A2,DEMOCNBJ,2026-12-12,USD 20,Settled,2026-12-20,987654321'].join(',')), inflight].join('\n');
  const apInput = (table: string) => ({ supplier_name: vendor, payment_documents: { ...controlAP, payables: table } });
  it('joins bank and AP account identities locally before projecting any column or unrelated invoice', async () => {
    const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const bankTable = 'Holder,USCC,BIC,Beneficiary Ref,Issued,Account Number\n' +
      'Blue Collection Ltd,91441900MA51ABCD23,DEMOCNBJ,RED-A1,2026-12-14,123 456-789';
    const pack = (statement: string, source = bankTable) => prepareDocuments({ supplier_name: vendor,
      payment_documents: { ...controlAP, payables: statement, bank: source } });
    const prepared = pack(wholeAP);
    assert.doesNotMatch(JSON.stringify(prepared), /123.?456.?789|987654321|Account Number/);
    const ok = await call<ChinaSupplierAuditOutput>('china-supplier-audit', 24, prepared);
    assert.equal(ok.payment_review.documents?.payable_minor, 149997);
    assert.equal(ok.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
    assert.throws(() => pack(wholeAP, bankTable.replace('123 456-789', '987654321')), /conflicting_destination/);
    assert.throws(() => pack(wholeAP.replaceAll('123456789', '0123456789')), /conflicting_destination/);
    assert.throws(() => pack(wholeAP.replaceAll('123456789', '*****6789')), /destination/);
    const otherInvoice = (holder: string, ref: string, no: string) => [
      apHead + ',Beneficiary Name', paid + ',BLUE Collection LTD.', inflight + ',Blue Collection Ltd',
      ['OTHER-1,PI-9900,03', ref, 'DEMOCNBJ,2026-12-01,USD 10,Settled,2026-12-20', no, holder].join(',')].join('\n');
    for (const [name, ref, no] of [
      ['New Collector', 'RED-B2', '123-456-789'], ['Other Ltd', 'RED-A1', '123456789'],
      ['ＢＬＵＥ   Collection LTD.', 'RED-A1', '223456789'], ['Blue Collection Ltd', 'RED-B2', '223456789'],
      ['Blue Collection Limited', 'RED-B2', '223456789'],
    ] as const) assert.throws(() => pack(otherInvoice(name, ref, no)), /destination/);
    const unrelated = pack(otherInvoice('New Collector', 'RED-B2', '223456789'));
    assert.doesNotMatch(JSON.stringify(unrelated), /New Collector|223456789|PI-9900/);
    assert.equal((await call<ChinaSupplierAuditOutput>('china-supplier-audit', 24, unrelated)).payment_review.documents?.payable_minor, 149997);
    assert.throws(() => pack(wholeAP, bankTable + '\nAnother Ltd,91441900MA51ABCD10,DEMOCNBJ,RED-B2,2026-12-14,123456789'), /destination/);
    assert.throws(() => pack(wholeAP, bankTable + '\nAnother Ltd,91441900MA51ABCD23,DEMOCNBJ,RED-B2,2026-12-14,223456789'), /destination/);
  });
  const reportHead = 'Report No,Model,Manufacturer,Lot,Test Date,CPSC Lab ID,Sample,Clause,Result,Contact Name';
  const first = 'RE-5,RB-012,New Toy Ltd,B-003,2026-12-12,1653,Finished product,ASTM F963-23 4.27,PASS,omit';
  const last = first.replace('ASTM F963-23 4.27', '16 CFR 1501');
  const wholeReport = [reportHead, first, ...Array.from({ length: 40 }, (_, i) =>
    ['OTHER-' + i, 'RB-X,New Toy Ltd,B-004,2026-12-12,1653,Finished product,16 CFR 1501,PASS,omit'].join(',')), last].join('\n');
  const lotInput = (table: string) => ({ ...goods, change_documents: { ...packet, report: table } });

  it('keeps the entire selected accreditation and the sole Registry revision in a long export', async () => {
    const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const site = 'AC-0041,Example Accreditation Board,03,"A&F (Shanghai) Testing Technology Co., Ltd.",1653,CN,2026-08-15,2026-12-12,';
    const source = ['Accreditation No,Issuer,Scope Revision,Lab Name,CPSC Lab ID,Lab Country,Issue Date,As Of,Approved Testing Scope,Valid From,Valid Until,Status',
      site + '4.27 (ASTM F963-23),2026-09-01,2026-12-12,Active',
      ...Array.from({ length: 20 }, (_, i) => 'A' + i + ',Other Board,01,Other Bank,' + (2000 + i) + ',CA,2026-09-01,2026-12-12,16 CFR 1501,2026-08-01,2027-01-01,Active'),
      site + '16 CFR 1501,2026-12-12,2027-08-31,Active'].join('\n');
    const current = 'CPC-02,Active,2026-12-19,TOY-3,US-2,V02,omit@example.org';
    const filings = ['Certificate Number,Status,As of,Product ID,Certifier ID,Version ID,Email',
      ...Array.from({ length: 40 }, (_, i) => 'Z-' + i + ',Withdrawn,2026-12-19,TOY-X' + i + ',US-2,V02,omit@example.org'), current].join('\n');
    const prepare = (a = source, r = filings) => prepareDocuments({ ...goods, change_documents: { ...evidence, lab_accreditation: a, registry: r } });
    const clean = prepare();
    assert.doesNotMatch(JSON.stringify(clean), /omit|Other Board|TOY-X/);
    const ok = await call<UsComplianceGuardOutput>('us-compliance-guard', 12, clean);
    assert.equal(ok.decision.action, 'REVIEW', JSON.stringify(ok.material_change_review));
    assert.equal(ok.material_change_review?.documents?.lab_evidence, 'CALLER_INTERVAL_MATCH');
    const held = await call<UsComplianceGuardOutput>('us-compliance-guard', 12,
      prepare(source.replace('2027-08-31,Active', '2027-08-31,Suspended')));
    assert.equal(held.decision.action, 'HOLD_CERTIFICATE');
    const otherBranch = source.split('\n').at(-1)!.replace('1653', '1002').replace('Active', 'Suspended');
    assert.throws(() => prepare(source + '\n' + otherBranch.replace('Shanghai', 'Beijing')), /ambiguous/);
    assert.throws(() => prepare(source.replace('\n' + site, '\n' + otherBranch.replace('AC-0041', 'AC-0042') + '\n' + site)), /ambiguous/);
    assert.throws(() => prepare(source, filings + '\n' + current.replace('CPC-02', 'CPC-03').replace('Active', 'Withdrawn')), /ambiguous/);
    assert.throws(() => prepare(source, filings + '\n' + current.replace('V02', 'V03')), /ambiguous/);
  });

  it('does not re-export a bank number disguised as a retained opaque ID or a second matching seller', async () => {
    const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const registry = 'Company Name,USCC,Status,Query Date,Phone\n' + vendor + ',' + vendorCode + ',Active,2026-12-15,5556600';
    const accounts = 'Holder,USCC,BIC,Beneficiary Ref,Issued,Account Number\n' + agent + ',' + agentCode +
      ',DEMOCNBJ,RED-A1,2026-12-14,123456789';
    const prepare = (list: string, docs = papers, file = accounts) => prepareDocuments({ supplier_name: vendor,
      payment_documents: { ...docs, bank: file, registration: list } });
    const safe = prepare(registry);
    assert.doesNotMatch(JSON.stringify(safe), /5556600|123456789/);
    assert.equal((await call<ChinaSupplierAuditOutput>('china-supplier-audit', 24, safe)).payment_review.action, 'VERIFY_BEFORE_PAYMENT');
    assert.throws(() => prepare(registry + '\nArcadia Gear LTD.,' + agentCode + ',Active,2026-12-15,5556611'), /ambiguous/);
    const leak = (s: string) => s.replace('RED-A1', 'RED-123456789');
    assert.throws(() => prepare(registry, { ...papers, wire: leak(wire), mandate: leak(mandate) }, leak(accounts)), /unredacted/);
  });

  it('prepares the matching certificates from sibling files without transmitting the raw directory', async t => {
    const { prepareDocumentFile } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const dir = await mkdtemp(join(tmpdir(), 'g04-redacted-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const input = { ...localMarks, mark_documents: { ...radioMarks, product_iq: { file: 'iq.csv' }, fcc_grant: { file: 'eas.csv' } } };
    await Promise.all([writeFile(join(dir, 'case.json'), JSON.stringify(input)),
      writeFile(join(dir, 'iq.csv'), localIQ), writeFile(join(dir, 'eas.csv'), localFCC)]);
    const body = await prepareDocumentFile(join(dir, 'case.json'));
    assert.doesNotMatch(JSON.stringify(body), /omit|Phone|PB-X|PB-Y|example.org/);
    const out = await call<CertLabVerifyOutput>('cert-lab-verify', 24, body);
    assert.equal(out.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(out.mark_review));
    await writeFile(join(dir, 'eas.csv'), localFCC + '\n' + localFCC.split('\n').at(-1)!.replace('Granted', 'Revoked'));
    await assert.rejects(prepareDocumentFile(join(dir, 'case.json')), /ambiguous/);
    input.mark_documents.fcc_grant.file = '../eas.csv';
    await writeFile(join(dir, 'case.json'), JSON.stringify(input));
    await assert.rejects(prepareDocumentFile(join(dir, 'case.json')), /sibling/);
  });
  it('keeps every relevant report and AP row, including the last one, ahead of normal charging', async () => {
    const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const ap = prepareDocuments(apInput(wholeAP));
    assert.doesNotMatch(JSON.stringify(ap), /123456789|987654321|OTHER-|Account Number/);
    const expected = await call<ChinaSupplierAuditOutput>('china-supplier-audit', 24, ap);
    assert.equal(expected.payment_review.documents?.payable_minor, 149997);
    const ok = await call<UsComplianceGuardOutput>('us-compliance-guard', 12, prepareDocuments(lotInput(wholeReport)));
    assert.equal(ok.decision.action, 'REVIEW');
    assert.deepEqual(ok.material_change_review?.documents?.listed_indices, [0, 1]);
    const failed = await call<UsComplianceGuardOutput>('us-compliance-guard', 12,
      prepareDocuments(lotInput(wholeReport.replace(last, last.replace('PASS', 'FAIL')))));
    assert.equal(failed.decision.action, 'HOLD_CERTIFICATE');
    const secondDestination = await call<ChinaSupplierAuditOutput>('china-supplier-audit', 24,
      prepareDocuments(apInput(wholeAP.replace(inflight, inflight.replace('RED-A1', 'RED-A2')))));
    assert.equal(secondDestination.payment_review.action, 'HOLD');
    assert.equal(secondDestination.payment_review.documents?.payable_minor, undefined);
  });
  it('stops uncertain selectors, wildcard overlaps, duplicate transactions and local size overflow without truncation', async () => {
    const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
    const lastIQ = localIQ.split('\n').at(-1)!;
    for (const extra of [lastIQ.replace('Active', 'Withdrawn'), lastIQ.replace('PB-002', 'PB-*'), lastIQ.replace('PB-002', ''),
      lastIQ.replace('E123456', 'E122222'), lastIQ.replace('PB-002', 'PB-002').replace('Active', 'Current')]) {
      assert.throws(() => prepareDocuments({ ...localMarks, mark_documents: { ...localMarks.mark_documents,
        product_iq: localIQ + '\n' + extra } }), /ambiguous|identifier/);
    }
    assert.throws(() => prepareDocuments(apInput(wholeAP + '\n' + inflight)), /duplicate/);
    assert.throws(() => prepareDocuments(apInput(wholeAP.replace(inflight, inflight.replace('123456789', '987654321')))), /destination/);
    assert.throws(() => prepareDocuments(apInput(wholeAP + '\n' +
      Array.from({ length: 16 }, (_, i) => inflight.replace('P-002', 'NEW-' + i)).join('\n'))), /too_many/);
    assert.throws(() => prepareDocuments(lotInput(wholeReport.replace(last, last.replace('RE-5', 'RE-6')))), /ambiguous/);
    assert.throws(() => prepareDocuments(apInput('x'.repeat(512 * 1024 + 1))), /too_large/);
  });
});

it('#5 cross-checks a finished UL report in the package before requesting issuer records', async () => {
  const testReport = ['UL TEST REPORT', 'Report Number: E123456-A1', 'Test Date: 2026-09-15', 'Result: PASS',
    'Sample: Finished product', 'Model: PB-002', 'Manufacturer: Example Energy Ltd', 'Standard: UL 2056:2020'].join('\n');
  const original = energyPack + '\n' + testReport;
  const out = await verify({ certificate: original });
  assert.equal(out.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK', JSON.stringify(out.mark_review));
  assert.equal(out.mark_review?.package_sections, 5);
  for (const [from, to] of [
    ['E123456-A1', 'E123456-A2'], ['Finished product', 'Cell only'], ['2056', '1642'], ['2020', '2021'],
    ['PASS', 'FAIL'], ['PB-002', 'PB-002X'], ['2026-09-15', '2026-10-03'], ['Energy Ltd', 'Energy North Ltd'],
  ] as const) {
    const bad = await verify({ certificate: energyPack + '\n' + testReport.replace(from, to) });
    assert.equal(bad.ul_verification.status, 'SUPPLIED_RECORD_HOLD', from);
    assert.equal(bad.mark_review?.status, 'HOLD', from);
  }
  const noRecords = energyPack.split('\nUL Product iQ')[0]! + '\n' + testReport.replace('Finished product', 'Cell only');
  const held = await verify({ certificate: noRecords });
  assert.ok(held.mark_review?.gaps.includes('ul_report.finished_product_required'));
  assert.equal(held.mark_review?.issuer_lookup, undefined);
});

it('#5 a printed ASTM clause is not a UL mark and must agree with the submitted CPC', async () => {
  const printed = (scope: string) => toyCheck(toyPack.replace('PRODUCT LABEL', 'PRODUCT LABEL\nStandard: ' + scope));
  const ok = await printed('ASTM F963-23 4.27');
  assert.equal(ok.ul_verification.checked, false);
  assert.equal(ok.mark_review?.status, 'ALIGNED_FOR_ISSUER_CHECK');
  const other = await printed('ASTM F963-23 4.25');
  assert.equal(other.mark_review?.status, 'HOLD');
  assert.ok(other.mark_review?.gaps.includes('label.citations.conflict'));
});

it('local preparation refuses unknown sensitive columns and alternate destinations for the same bank holder', async () => {
  const { prepareDocuments } = await import('../src/tools/cert-lab-verify/prepare-document-packet.js');
  const bankCSV = 'Holder,USCC,SWIFT/BIC,Beneficiary ID,Issued,Account Number\n' +
    agent + ',' + agentCode + ',DEMOCNBJ,RED-A1,2026-12-14,123456789';
  const submit = (file: string) => prepareDocuments({ supplier_name: vendor, payment_documents: { ...papers, bank: file } });
  assert.throws(() => submit(bankCSV.replace('Account Number', 'Confidential Notes')), /unsupported_column/);
  assert.throws(() => submit(bankCSV + '\n' + bankCSV.split('\n')[1]!.replace('RED-A1', 'RED-A2')), /ambiguous/);
  const body = submit(bankCSV);
  assert.doesNotMatch(JSON.stringify(body), /123456789/);
  const ok = await call<ChinaSupplierAuditOutput>('china-supplier-audit', 24, body);
  assert.equal(ok.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
});
