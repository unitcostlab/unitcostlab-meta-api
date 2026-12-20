import assert from 'node:assert/strict';
import { after, describe, it, type TestContext } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { UsComplianceGuardInputSchema as Input } from '../src/tools/us-compliance-guard/schema.js';
import { gtin, noticeKeys } from '../src/tools/us-compliance-guard/recall-index.js';

const base = {
  product_description: 'Painted wooden toy car',
  target_audience: 'children_under_12',
  entry_date: '2026-12-01',
  pga_mode: 'reference',
  pga_fields: ['certifier_id', 'product_id', 'version_id'],
  include_cpsc_recalls: false,
};
const fixture = [
  { RecallNumber: '08243', Title: 'Plush Insect Toys', ProductUPCs: [{ UPC: '639277039958' }] },
  { RecallNumber: '27139', Description: 'This recall involves Bayue Roll-Up Bamboo Blinds, model ZL-26721-12.' },
  { RecallNumber: '27147', Description: 'Preppy Goose-branded pajama sets. LOT # FW25PJ' },
  { RecallNumber: '27104', Description: 'HOMEAL-branded adult portable bed rails. “Model 317” and “Batch No. BG-202501129-001”.' },
].map(data => ({ ...data, Products: [], Hazards: [] }));

function officialByNumber(t: TestContext) {
  const urls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (uri: string) => {
    const url = new URL(uri);
    urls.push(url);
    return Response.json(fixture.filter(row => row.RecallNumber === url.searchParams.get('RecallNumber')));
  });
  return urls;
}

describe('#3 US recall archive evidence and material-change decisions', () => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
  after(() => runtime.close());
  const check = async (item: Record<string, unknown>) => {
    const { output, responseBytes } = await runtime.complianceGuardService.checkForBilling(Input.parse(item));
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
    assert.ok(responseBytes <= 3072);
    return output;
  };

  it('recovers an equivalent GTIN-14, a punctuated model and a labelled batch through official notice numbers', async t => {
    const urls = officialByNumber(t);
    const baseline = { product_description: 'Gift package' };
    const gtinHit = await check({ ...baseline, upc: '00639277039958' });
    assert.deepEqual(gtinHit.recall_screening.recall_numbers, ['08243']);
    assert.equal(gtinHit.recall_screening.match_basis, 'UPC');
    assert.ok(gtinHit.recall_screening.index_as_of);
    const model = await check({ ...baseline, brand: 'Bayue', model: 'ZL2672112' });
    assert.deepEqual(model.recall_screening.recall_numbers, ['27139']);
    assert.equal(model.decision.action, 'HOLD_RECALL');
    const mismatch = await check({ ...baseline, brand: 'Other', model: 'ZL2672112' });
    assert.equal(mismatch.recall_screening.status, 'NO_MATCHES');
    assert.equal(mismatch.decision.action, 'REVIEW');
    const lot = await check({ ...baseline, brand: 'Preppy Goose', lot_code: 'FW25PJ' });
    assert.deepEqual(lot.recall_screening.recall_numbers, ['27147']);
    assert.equal(lot.recall_screening.match_basis, 'BRAND_LOT');
    assert.equal(lot.decision.action, 'HOLD_RECALL');
    assert.ok(!urls.some(url => url.href.includes('FW25PJ')));
    assert.ok(urls.length <= 16);
  });

  it('keeps lot evidence out of the URL and out of other lots’ cache entries, never clears another lot automatically', async t => {
    const urls = officialByNumber(t);
    const query = { product_description: 'Bed rails', brand: 'HOMEAL', model: '317' };
    const hit = await check({ ...query, lot_code: 'BG-202501129-001' });
    const other = await check({ ...query, lot_code: 'OTHER123' });
    assert.equal(hit.recall_screening.lot_status, 'LISTED');
    assert.equal(other.recall_screening.lot_status, 'OTHER_LOT_LISTED');
    assert.equal(other.recall_screening.match_basis, 'BRAND_MODEL');
    assert.equal(other.decision.action, 'HOLD_RECALL');
    assert.ok(urls.every(url => !/202501129|OTHER123/.test(url.href)));
  });

  it('never treats an empty/deleted cached candidate as live verification', async t => {
    t.mock.method(globalThis, 'fetch', async () => Response.json([]));
    await assert.rejects(check({ product_description: 'Different product', upc: '00639277039958' }), /No charge/);
  });

  it('resolves a short model shared by six brands even when both keyword searches miss', async t => {
    let active = 0, peak = 0;
    const ids: string[] = [];
    t.mock.method(globalThis, 'fetch', async (uri: string) => {
      const id = new URL(uri).searchParams.get('RecallNumber');
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      --active;
      if (!id) return Response.json([]);
      ids.push(id);
      return Response.json([{
        RecallNumber: id, Products: [], Hazards: [], Description: 'Model 200',
        Title: id === '86042' ? 'Jo Gunn Enterprises recalls antennas' : 'Other brand',
      }]);
    });
    const out = await check({ product_description: 'Omnidirectional antenna', brand: 'Jo Gunn', model: '200' });
    assert.equal(out.decision.action, 'HOLD_RECALL');
    assert.deepEqual(out.recall_screening.recall_numbers, ['86042']);
    assert.ok(ids.length >= 6);
    assert.ok(peak <= 4);
  });

  it('supports legacy CPSC number suffixes and rejects voltage or date as sufficient model evidence', async t => {
    const row = { RecallNumber: '01160b', Products: [], Hazards: [], Description: 'Acme, 20V. Released in 2025. Model X-350.' };
    assert.equal(gtin('193175443663'), '00193175443663');
    assert.equal(gtin('000000000000'), undefined);
    assert.deepEqual([...noticeKeys(row)], ['m:X350']);
    t.mock.method(globalThis, 'fetch', async () => Response.json([row]));
    const volts = await check({ product_description: 'Acme power tool', brand: 'Acme', model: '20V' });
    assert.equal(volts.recall_screening.matches_count, 0);
    const model = await check({ product_description: 'Acme power tool', brand: 'Acme', model: 'X-350' });
    assert.equal(model.recall_screening.match_basis, 'BRAND_MODEL');
    assert.deepEqual(model.recall_screening.recall_numbers, ['01160b']);
  });

  it('prevents three old Registry identifiers from clearing a newly manufactured children’s product', async () => {
    const out = await check({ ...base, material_change: 'manufacturer' });
    assert.equal(out.decision.action, 'HOLD_CERTIFICATE');
    assert.equal(out.material_change_review?.test_scope, 'FINISHED_PRODUCT');
    assert.deepEqual(out.material_change_review?.missing, [
      'scope_review', 'accepted_lab_retest', 'replacement_cpc', 'current_registry_version',
    ]);
    assert.deepEqual(out.cpsc_efiling.missing_fields, ['version_id']);
    const full = await check({ ...base, pga_mode: 'full', material_change: 'production_process' });
    assert.ok(!full.material_change_review?.missing.includes('current_registry_version'));
  });

  it('distinguishes isolated component evidence, uncertain scope and general-use certification', async () => {
    const revised = { ...base, material_change: 'component_only' };
    const missing = await check(revised);
    assert.equal(missing.material_change_review?.test_scope, 'ASSESS_AFFECTED_RULES');
    const completed = await check({
      ...revised, change_evidence: ['scope_review', 'accepted_lab_retest', 'replacement_cpc', 'current_registry_version', 'prior_reports'],
    });
    assert.equal(completed.material_change_review?.test_scope, 'AFFECTED_COMPONENT');
    assert.equal(completed.material_change_review?.status, 'EVIDENCE_DECLARED');
    assert.deepEqual(completed.cpsc_efiling.missing_fields, []);
    assert.equal(completed.decision.action, 'REVIEW');
    const general = await check({
      ...revised, target_audience: 'general', product_description: 'Remote with a button cell', material_change: 'manufacturer',
    });
    assert.equal(general.material_change_review?.status, 'VERIFY_SCOPE');
    assert.ok(!general.material_change_review?.missing.includes('replacement_cpc'));
    assert.throws(() => Input.parse({ ...base, lot_code: 'x'.repeat(61) }));
    assert.throws(() => Input.parse({ ...base, change_evidence: ['approved'] }));
  });

  it('retains the recall, all claim codes and change gaps even with every material and long hazard text', async t => {
    const app = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:' },
      precisionRecallFetcher: async () => ({
        count: 7, basis: 'UPC', numbers: ['06567b', '12675', '12345'], indexAsOf: '2026-12-17',
        lotStatus: 'OTHER_LOT_LISTED', topHazards: ['危'.repeat(220), 'A'.repeat(220)],
      }),
    });
    t.after(() => app.close());
    const { output, responseBytes } = await app.complianceGuardService.checkForBilling(Input.parse({
      product_description: 'Baby toy trading card doll magnetic button cell bluetooth lithium wireless lotion food-contact kitchen bottle brass PVC',
      target_audience: 'adult_collectible_14plus',
      listing_title: 'Anti-Microbial FDA Approved Mat Made in USA. UL listed. Gift for kids.',
      bullet_points: Array(10).fill('Kills 99.9% of germs on contact. Cures cancer. Repels mice. FCC approved.'),
      a_plus_text: 'Removes viruses. 100% eco-friendly. Relieves chronic pain.',
      bom_materials: ['flexible PVC vinyl', 'brass', 'cadmium', 'thermal paper', 'neoprene'],
      material_flags: ['button_battery', 'lithium_battery', 'wireless_rf', 'food_contact', 'cosmetic_skin', 'steel', 'aluminum', 'wood_plant', 'magnets'],
      upc: '193175443663', lot_code: 'abc345', material_change: 'component_only',
      pga_mode: 'full', entry_route: 'ftz_withdrawal', entry_date: '2027-12-01',
    }));
    assert.ok(responseBytes <= 3072);
    assert.equal(output.decision.action, 'HOLD_RECALL');
    assert.equal(output.recall_screening.recall_numbers.length, 3);
    assert.equal(output.material_change_review?.status, 'RETEST_OR_RECERTIFY');
    assert.equal(output.listing_copy_audit.violations.length + output.omitted!.claims.length, 12);
    assert.equal(output.listing_copy_audit.prop65_exposure.named_chemicals.length, 5);
  });
});
