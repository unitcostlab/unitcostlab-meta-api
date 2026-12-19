import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { UsComplianceGuardInputSchema as Input } from '../src/tools/us-compliance-guard/schema.js';

const parse = (input: Record<string, unknown>) => Input.parse({
  product_description: 'Battery operated keychain with button cell',
  entry_date: '2026-07-08',
  include_cpsc_recalls: false,
  ...input,
});

describe('#3 US entry decisions, claim context and CPSC recall identity', () => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
  after(() => runtime.close());
  const service = runtime.complianceGuardService;
  const check = async (input: Record<string, unknown>) => {
    const { output, responseBytes, upstreamCostUsd } = await service.checkForBilling(parse(input));
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
    assert.ok(responseBytes <= 3072);
    assert.equal(upstreamCostUsd, 0);
    return output;
  };

  it('rejects a one-word FTS match without erasing actual material and audience requirements', async () => {
    const toy = await check({ product_description: 'Electric ride on toy for young children', target_audience: 'children_under_12' });
    assert.equal(toy.resolved_hts.source, 'unmatched');
    assert.ok(!toy.pga_agencies.includes('FDA'));
    assert.ok(toy.mandatory_documents.some(d => d.code === 'CPSC_CPC'));
    const watch = await check({ product_description: 'Digital watch with a button cell' });
    assert.equal(watch.resolved_hts.source, 'unmatched');
    assert.ok(watch.mandatory_documents.some(d => d.code === 'CPSC_REESES_LAW_16CFR1263'));
    const flask = await check({ product_description: 'Stainless steel vacuum flask for hot drinks' });
    assert.equal(flask.resolved_hts.source, 'fts_inferred');
    assert.ok(flask.resolved_hts.hts_code?.startsWith('9617'));
  });

  it('cuts over standard and FTZ entries on different days and never drops the certificate', async () => {
    for (const [entry_route, before, cutover] of [
      ['standard', '2026-07-07', '2026-07-08'],
      ['ftz_withdrawal', '2027-01-07', '2027-01-08'],
    ]) {
      const old = await check({ entry_route, entry_date: before });
      assert.equal(old.cpsc_efiling.status, 'BEFORE_EFFECTIVE_DATE');
      assert.ok(old.mandatory_documents.some(d => d.code === 'CPSC_GCC'));
      assert.ok(old.mandatory_documents.every(d => !d.efiling_required && d.code !== 'CPSC_EFILING_PGA_2026'));
      const now = await check({ entry_route, entry_date: cutover });
      assert.equal(now.cpsc_efiling.mandatory_effective_date, cutover);
      assert.equal(now.cpsc_efiling.cbp_pga_message_set_required, true);
      assert.equal(now.cpsc_efiling.missing_fields.length, 7);
      assert.equal(now.decision.action, 'PREPARE_FILING');
    }
    assert.throws(() => parse({ entry_date: '2027-02-29' }));
    assert.throws(() => parse({ pga_fields: ['test@example.com'] }));
  });

  it('checks Reference identifiers, distinguishes mail and US manufacture, does not double issue CPC/GCC', async () => {
    const common = { target_audience: 'children_under_12', pga_mode: 'reference', pga_fields: ['certifier_id', 'product_id'] };
    const reference = await check(common);
    assert.deepEqual(reference.cpsc_efiling.missing_fields, ['version_id']);
    assert.ok(reference.mandatory_documents.some(d => d.code === 'CPSC_CPC'));
    assert.ok(!reference.mandatory_documents.some(d => d.code === 'CPSC_GCC'));
    const mail = await check({ ...common, entry_route: 'international_mail' });
    assert.equal(mail.cpsc_efiling.filing_method, 'registry');
    assert.equal(mail.cpsc_efiling.cbp_pga_message_set_required, false);
    assert.equal(mail.cpsc_efiling.missing_fields.length, 6);
    const domestic = await check({ ...common, origin_country: 'US' });
    assert.equal(domestic.cpsc_efiling.status, 'DOMESTIC_NO_ENTRY');
    assert.equal(domestic.cpsc_efiling.filing_method, null);
    assert.ok(domestic.mandatory_documents.every(d => !d.efiling_required));
  });

  it('does not infer a certificate from HTS, a magnetic clasp or an adult collectible age claim alone', async () => {
    const result = await check({
      product_description: '14+ collectible doll in a box with magnetic closure, not for children',
      target_audience: 'adult_collectible_14plus', hts_code: '9503.00.0073',
    });
    assert.equal(result.cpsc_efiling.status, 'LIKELY_REQUIRED_VERIFY_AGE');
    assert.equal(result.decision.action, 'REVIEW');
    assert.ok(!result.mandatory_documents.some(d => ['CPSC_GCC', 'CPSC_CPC'].includes(d.code)));
  });

  it('keeps local negation local, normalizes punctuation and checks A+ exposure only for CA', async () => {
    const claim = {
      product_description: 'PVC-free case for display only',
      listing_title: 'Not FDA approved. Does not kill germs. Not made in the USA.',
    };
    const clean = await check(claim);
    assert.equal(clean.listing_copy_audit.verdict, 'PASS');
    assert.equal(clean.listing_copy_audit.prop65_exposure.risk_level, 'LOW');
    const risk = await check({ ...claim, listing_title: claim.listing_title + ' FDA‑approved', a_plus_text: 'PVC cable' });
    assert.equal(risk.listing_copy_audit.violation_count, 1);
    assert.equal(risk.listing_copy_audit.violations[0]?.code, 'FDA_APPROVED_MISUSE');
    assert.ok(risk.listing_copy_audit.prop65_exposure.named_chemicals.some(k => k.includes('DEHP')));
    assert.equal(risk.decision.action, 'FIX_LISTING');
    const tx = await check({ product_description: 'PVC desk mat', target_states: ['TX'] });
    assert.ok(!tx.mandatory_documents.some(d => d.code === 'CA_PROP65_WARNING'));
  });

  it('preserves unique late high-risk findings, counts and omitted codes within 3 KiB', async () => {
    const out = await check({
      product_description: 'Baby toy trading card doll magnetic button cell bluetooth lithium wireless lotion food-contact kitchen bottle brass PVC',
      target_audience: 'adult_collectible_14plus',
      listing_title: 'Anti-Microbial FDA Approved Mat Made in USA. UL listed. Gift for kids.',
      bullet_points: Array(10).fill('Kills 99.9% of germs on contact. Cures cancer. Repels mice. FCC approved.'),
      a_plus_text: 'Removes viruses. 100% eco-friendly. Relieves chronic pain.',
      bom_materials: ['flexible PVC vinyl', 'brass', 'cadmium', 'thermal paper'],
    });
    const codes = [...out.listing_copy_audit.violations.map(v => v.code), ...(out.omitted?.claims ?? [])];
    assert.equal(out.listing_copy_audit.violation_count, 12);
    assert.equal(new Set(codes).size, 12);
    assert.ok(codes.includes('FTC_GREEN_GUIDES_UNQUALIFIED'));
    assert.equal(out.listing_copy_audit.verdict, 'BLOCK_HIGH_RISK_CLAIMS');
  });

  // Compact records from CPSC public notices 08243 and 25027. Never use external data in CI.
  const plush = { RecallNumber: '08243', Products: [{ Name: 'Plush Insect Toys' }], Hazards: [{ Name: 'Choking' }], ProductUPCs: [{ UPC: '639277039958' }] };
  const sprayer = { RecallNumber: '25027', Products: [{ Name: 'Bauer Sprayer' }], Hazards: [{ Name: 'Burns' }], Description: 'Item number: 58671 UPC: 193175443663' };
  it('refuses a partial negative even when another provider reports zero results', async t => {
    const app = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:' },
      precisionRecallFetcher: async () => ({ count: 0, topHazards: [], partial: true }),
    });
    t.after(() => app.close());
    await assert.rejects(app.complianceGuardService.checkForBilling(parse({ include_cpsc_recalls: true })), /No charge/);
  });

  it('finds structured UPCs even if the UPC API is empty, deduplicates and rejects wrong-brand or partial model matches', async t => {
    const urls: URL[] = [];
    t.mock.method(globalThis, 'fetch', async (uri: string) => {
      const url = new URL(uri);
      urls.push(url);
      return Response.json(url.searchParams.has('UPC') ? [] : [plush, sprayer]);
    });
    const live = { include_cpsc_recalls: true, product_description: 'Plush toy' };
    const exact = await check({ ...live, upc: '639277039958' });
    assert.deepEqual(exact.recall_screening.recall_numbers, ['08243']);
    assert.equal(exact.decision.action, 'HOLD_RECALL');
    const model = await check({ ...live, brand: 'Bauer', model: '58671' });
    assert.equal(model.recall_screening.matches_count, 1);
    assert.equal(model.recall_screening.match_basis, 'BRAND_MODEL');
    assert.ok(urls.some(url => url.searchParams.get('ProductModel') === '58671'));
    for (const pair of [{ brand: 'Other', model: '58671' }, { brand: 'Bauer', model: '5867' }]) {
      const mismatch = await check({ ...live, ...pair });
      assert.equal(mismatch.recall_screening.status, 'NO_MATCHES');
    }
    const category = await check({ ...live, upc: '019621412340' });
    assert.equal(category.recall_screening.match_basis, 'CATEGORY_ONLY');
    assert.equal(category.recall_screening.query_mode, 'category_keyword');
    assert.notEqual(category.decision.action, 'HOLD_RECALL');
  });

  it('prevents billing on failed/oversize searches, preserves partial verified positives and negative-caches outages', async t => {
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async (uri: string) => {
      calls++;
      const url = new URL(uri);
      if (url.searchParams.has('UPC')) return new Response(null, { status: 503 });
      if (url.searchParams.has('RecallDescription')) return Response.json([]);
      if (url.searchParams.get('ProductName') === 'charger') return new Response(' '.repeat(1_048_577) + '[]');
      return Response.json([sprayer]);
    });
    const failure = parse({ product_description: 'Travel charger', upc: '019621412345', include_cpsc_recalls: true });
    await assert.rejects(service.checkForBilling(failure), /No charge/);
    const retry = await service.check(failure);
    assert.equal(retry.output.recall_screening.status, 'UNAVAILABLE_TIMEOUT_FALLBACK');
    assert.equal(calls, 3);
    const hit = await check({ product_description: 'Bauer sprayer', upc: '193175443663', include_cpsc_recalls: true });
    assert.equal(hit.recall_screening.partial, true);
    assert.equal(hit.decision.action, 'HOLD_RECALL');
  });
});
