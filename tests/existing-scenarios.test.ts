import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { existingScenarios } from '../src/products/existing.js';
import { CnUsLandedCostInputSchema } from '../src/tools/cn-us-landed-cost/schema.js';
import { UsComplianceGuardInputSchema } from '../src/tools/us-compliance-guard/schema.js';
import { CertLabVerifyInputSchema } from '../src/tools/cert-lab-verify/schema.js';
import { EntityDomainConsistencyInputSchema } from '../src/tools/entity-domain-consistency/schema.js';
import { OssPackageHealthInputSchema } from '../src/tools/oss-package-health-audit/schema.js';
import { SaasPricingDiffInputSchema } from '../src/tools/saas-pricing-diff/schema.js';
import { JobBoardVerifyInputSchema } from '../src/tools/job-board-verify/schema.js';
import { AdLandingDriftInputSchema } from '../src/tools/ad-landing-drift/schema.js';
import { UnitPriceNormalizeInputSchema } from '../src/tools/unit-price-normalize/schema.js';
import { CitationFreshnessInputSchema } from '../src/tools/citation-freshness-check/schema.js';
import { LocalHoursHolidayInputSchema } from '../src/tools/local-hours-holiday-check/schema.js';
import { SerpIntentOverlapInputSchema } from '../src/tools/serp-intent-overlap/schema.js';
import { CrossPlatformTopicEchoInputSchema } from '../src/tools/cross-platform-topic-echo/schema.js';

const presets = Object.values(existingScenarios).flat();
function payload(id: string) {
  const preset = presets.find(p => p.id === id);
  assert.ok(preset, id);
  return structuredClone(preset.payload);
}

describe('Existing product snapshot scenarios', () => {
  let runtime: AppRuntime;
  before(() => {
    runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
  });
  after(() => runtime.close());

  it('B058 uses the local HTS record and separates the entry cutover from the rate', async () => {
    const out = (await runtime.landedCostService.calculate(CnUsLandedCostInputSchema.parse(payload('B058')))).output;
    assert.ok(out.transit_tariff_risk?.window_alerts.some(a => a.event_date === '2026-07-08'));
    assert.ok(out.meta.tariff_schedule_version);
  });

  it('B075 isolates changed lots and treats partial records as missing evidence', async () => {
    const input = UsComplianceGuardInputSchema.parse(payload('B075'));
    const check = async () => (await runtime.complianceGuardService.checkForBilling(input)).output;
    const out = await check();
    assert.deepEqual(out.caller_notice_check?.listings.map(l => l.action), ['VERIFY_NOTICE', 'OTHER_LOT']);
    assert.equal(out.recall_screening.queried, false);
    delete input.lot_code;
    assert.equal((await check()).caller_notice_check?.listings[0]?.action, 'CHECK_IDENTIFIERS');
  });

  it('B088 compares product codes, device models and exemptions without fabricating FDA confirmation', async () => {
    const input = CertLabVerifyInputSchema.parse(payload('B088'));
    const check = async () => (await runtime.certLabVerifyService.verify(input)).output;
    const result = await check();
    assert.equal(result.caller_device_check, 'MODEL_NOT_LISTED');
    assert.equal(result.fda_verification.queried, false);
    input.device_record!.models = ['FT-02'];
    assert.equal((await check()).caller_device_check, 'MATCH_ON_SUPPLIED_FIELDS');
    input.device_record!.status = 'EXEMPT';
    assert.equal((await check()).caller_device_check, 'REVIEW_EXEMPTION');
  });

  it('B061 bounds SPF terms at 10 including repeated and circular references', async () => {
    const input = EntityDomainConsistencyInputSchema.parse(payload('B061'));
    const check = async () => (await runtime.entityDomainConsistencyService.check(input)).output.spf_budget;
    assert.equal((await check())?.dns_terms, 3);
    for (const n of [9, 10, 11]) {
      input.spf_snapshot![0]!.record = 'v=spf1 ' + 'a '.repeat(n) + '-all';
      assert.deepEqual(await check(), { status: n > 10 ? 'LIMIT_EXCEEDED' : 'WITHIN_LIMIT', dns_terms: n });
    }
    input.spf_snapshot![0]!.record = 'v=spf1 include:fieldnote.com ~all';
    assert.equal((await check())?.status, 'CYCLE');
    input.spf_snapshot![0]!.record = 'v=spf1 include:unknown.example.com ~all';
    assert.equal((await check())?.status, 'INCOMPLETE');
  });

  it('B054 excludes own and allowed domains, leaving missing certificate evidence unknown', async () => {
    const input = EntityDomainConsistencyInputSchema.parse(payload('B054'));
    const out = (await runtime.entityDomainConsistencyService.check(input)).output;
    assert.deepEqual(out.brand_screen?.map(r => r.lookalike), [true, false, false]);
    assert.equal(out.brand_screen?.[0]?.certificate_observed, null);
  });

  it('C05 B055 B056 B072 distinguish expired support, SBOM licenses, yanked locks and migrations', async () => {
    const check = async (id: string) => (await runtime.ossPackageHealthAuditService.audit(OssPackageHealthInputSchema.parse(payload(id)))).output;
    const runtimeCheck = await check('C05');
    assert.deepEqual(runtimeCheck.release_checks?.runtimes?.map(r => r.status), ['END_OF_SUPPORT', 'EXTENDED']);
    assert.notEqual(runtimeCheck.overall_verdict, 'APPROVED');
    assert.equal((await check('B055')).summary.copyleft_violations, 1);
    assert.deepEqual((await check('B056')).release_checks?.cargo_locks?.map(r => r.status), ['YANKED', 'UNKNOWN']);
    assert.equal((await check('B072')).release_checks?.repositories?.[0]?.status, 'MIGRATED');
  });

  it('B085 B011 compare documented features and equal windows, withholding noisy signals', async () => {
    const input = OssPackageHealthInputSchema.parse(payload('B085'));
    const check = async () => (await runtime.ossPackageHealthAuditService.audit(input)).output.release_checks;
    assert.equal((await check())?.feature?.status, 'FEATURE_GAP');
    const secondSdk = input.release_checks?.sdk_feature?.languages[1];
    assert.ok(secondSdk, 'B085 requires a second SDK to compare feature availability');
    assert.equal(secondSdk.supported, false);
    secondSdk.supported = true;
    assert.equal((await check())?.feature?.status, 'ALIGNED');
    input.release_checks = OssPackageHealthInputSchema.parse(payload('B011')).release_checks;
    const attention = (await check())?.attention;
    assert.ok(attention && 'download_delta' in attention);
    assert.equal(attention.download_delta, 60);
    input.release_checks!.attention!.includes_mirrors = true;
    assert.equal((await check())?.attention?.status, 'INCOMPARABLE');
  });

  it('B063 reconciles each graduated band even when errors cancel and withholds increases for unknown prices', async () => {
    const input = SaasPricingDiffInputSchema.parse(payload('B063'));
    const check = async () => (await runtime.saasPricingDiffService.diff(input)).output;
    const out = await check();
    assert.equal(out.summary.benchmark_old_monthly_usd, 32);
    assert.equal(out.summary.benchmark_new_monthly_usd, 35);
    assert.deepEqual(out.invoice_check?.lines.map(line => line.variance_usd), [0, 0, 1, -1]);
    assert.equal(out.invoice_check?.status, 'MISMATCH');
    input.workload_benchmark!.invoice!.usage_usd = [12, 3];
    input.baseline!.plans![0]!.monthly_price_usd = null;
    const noPrice = await check();
    assert.equal(noPrice.summary.benchmark_delta_pct, null);
    assert.equal(noPrice.invoice_check?.status, 'MATCH');
    input.current.plans![0]!.usage_tiers![1]!.through = 150;
    assert.equal(SaasPricingDiffInputSchema.safeParse(input).success, false);
  });

  it('C07 B023 B094 select by ID, enforce work areas and suppress counts on partial boards', async () => {
    const verify = async (id: string, overrides = {}) =>
      (await runtime.jobBoardVerifyService.verify(JobBoardVerifyInputSchema.parse({ ...payload(id), ...overrides }))).output;
    assert.equal((await verify('C07')).matched_official_job?.location, 'Seattle');
    const remote = await verify('B023');
    assert.equal(remote.decision.location_fit, 'OUTSIDE_LISTED_AREA');
    assert.ok(remote.remote_boundaries.timezone_constraints.length);
    const moves = (await verify('B094')).board_changes;
    assert.equal(moves?.net_postings, 1);
    assert.deepEqual(moves?.location_changes, [{ job_id: 'N1', from: 'Boston', to: 'Seattle' }]);
    assert.equal((await verify('B094', { official_board_complete: false })).board_changes?.net_postings, null);
  });

  it('B015 B019 only apply a matched offer and return timestamped expired codes', async () => {
    const check = async (id: string, overrides = {}) =>
      (await runtime.adLandingDriftService.check(AdLandingDriftInputSchema.parse({ ...payload(id), ...overrides }))).output;
    assert.equal((await check('B015')).verdict, 'CRITICAL_AD_WASTE_STOP');
    for (const scope of [{ target_market: 'DE' }, { target_sku: 'RED' }]) {
      const other = await check('B015', scope);
      assert.equal(other.verdict, 'INSUFFICIENT_EVIDENCE');
      assert.equal(other.summary.price_gap, null);
    }
    assert.deepEqual((await check('B019')).spoken_checks?.map(s => [s.at_seconds, s.status]), [[7, 'EXPIRED'], [45, 'ACTIVE']]);
  });

  it('C14 B076 B086 B004 B100 rank only comparable offers and separate policy from arithmetic', async () => {
    const check = async (id: string) =>
      (await runtime.unitPriceNormalizeService.normalize(UnitPriceNormalizeInputSchema.parse(payload(id)))).output;
    const delivered = await check('C14');
    assert.equal(delivered.summary.comparable_items, 2);
    assert.equal(delivered.summary.rank_reversal_vs_sticker, true);
    assert.equal((await check('B076')).pack_change?.shelf_unit_change_pct, 11.11);
    assert.equal((await check('B086')).summary.comparable_items, 2);
    assert.equal((await check('B004')).summary.best_value_id, 'item-2');
    const input = UnitPriceNormalizeInputSchema.parse(payload('B100'));
    const compare = async () => (await runtime.unitPriceNormalizeService.normalize(input)).output.price_match_check;
    assert.deepEqual(await compare(), { gap_target: 15, status: 'REVIEW_CLAIM' });
    input.price_match!.policy!.window_days = 7;
    assert.equal((await compare())?.status, 'OUTSIDE_WINDOW');
    delete input.price_match!.policy;
    assert.equal((await compare())?.status, 'NEED_POLICY');
  });

  it('B064 retains editor references and distinguishes a changed amount, layout and outage', async () => {
    const result = await runtime.citationFreshnessService.check(CitationFreshnessInputSchema.parse(payload('B064')));
    assert.deepEqual(result.output.results.map(r => [r.sentence_ref, r.action]), [
      ['guide/p4/s1', 'RECHECK_CLAIM'], ['guide/p4/s2', 'KEEP'], ['guide/p4/s3', 'RETRY_FETCH'],
    ]);
  });

  it('B068 C08 B030 apply only matching dates and branches, including overnight carry', async () => {
    const check = async (id: string) =>
      (await runtime.localHoursHolidayService.check(LocalHoursHolidayInputSchema.parse(payload(id)))).output;
    assert.deepEqual((await check('B068')).branch_checks?.map(r => r.action), ['REVIEW_MAP', 'MATCH']);
    assert.deepEqual((await check('C08')).branch_checks?.map(r => r.official), ['closed', '09:00-17:00']);
    assert.equal((await check('B030')).branch_checks?.[0]?.official, '10:00-13:00');
  });

  it('B108 B103 convert warehouse cutoffs and distinguish weather from carrier suspensions', async () => {
    const check = async (id: string) =>
      (await runtime.localHoursHolidayService.check(LocalHoursHolidayInputSchema.parse(payload(id)))).output.dispatch_check;
    assert.equal((await check('B108'))?.action, 'PAST_CUTOFF');
    assert.equal((await check('B103'))?.action, 'REVIEW_WEATHER');
    const input = LocalHoursHolidayInputSchema.parse(payload('B103'));
    input.dispatch!.carrier_status = 'UNKNOWN';
    assert.equal((await runtime.localHoursHolidayService.check(input)).output.dispatch_check?.action, 'CHECK_CARRIER');
  });

  it('C09 C11 B066 B078 hold unstable SERPs and exclude syndication, repeated IDs and known cross-posting authors', async () => {
    const serp = await runtime.serpIntentOverlapService.analyze(SerpIntentOverlapInputSchema.parse(payload('C09')));
    assert.equal(serp.output.decision.unstable_pairs, 1);
    const echo = async (id: string) =>
      (await runtime.crossPlatformTopicEchoService.analyze(CrossPlatformTopicEchoInputSchema.parse(payload(id)))).output;
    assert.equal((await echo('C11')).summary.duplicates_removed, 1);
    assert.equal((await echo('B066')).summary.syndicated_groups_excluded, 1);
    const chinese = (await echo('B078')).topics[0]!;
    assert.equal(chinese.shared_author_items_excluded, 2);
    assert.equal(chinese.unknown_author_items, 1);
    assert.deepEqual(chinese.platforms, ['bilibili', 'zhihu']);
  });
});
