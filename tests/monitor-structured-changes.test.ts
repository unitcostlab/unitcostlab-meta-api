import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';
import { CreditLedger } from '../src/core/credits.js';
import { jobSchema, productBySlug } from '../src/monitors/contracts.js';
import { reportChanges } from '../src/monitors/insights.js';
import { monitors } from '../src/monitors/registry.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore, type Delivery } from '../src/monitors/store.js';

process.env.LOG_SILENT = '1';
process.env.MONITOR_WEBHOOKS_JSON = '';

function makeStoreFixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ucl-mon-struct-'));
  const file = join(dir, 'test.sqlite');
  const ledger = new CreditLedger(file);
  const { keyHash: owner } = ledger.createAccount({ label: 'owner', initialCredits: 200 });
  const now = Date.now();
  t.after(() => {
    ledger.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { owner, now, store: ledger.getMonitorStore(MonitorStore) };
}

describe('Async Monitor Structured ChangeSummary (all 6 monitors + recipes)', () => {
  it('classifies UNCHANGED vs FACT_CHANGE (judgment flip and steady judgment) across all 6 monitor schemas', () => {
    // 1. Visibility monitor (release_decision.action)
    const visPrev = JSON.stringify({
      as_of: '2026-12-19T00:00:00Z',
      release_decision: { action: 'HOLD_AND_FIX' },
      citation_rate_pct: 12.5,
      organic_rank: 4,
      coverage_complete: true,
    });
    const visSameClockOnly = JSON.stringify({
      as_of: '2026-12-20T00:00:00Z',
      release_decision: { action: 'HOLD_AND_FIX' },
      citation_rate_pct: 12.5,
      organic_rank: 4,
      coverage_complete: true,
    });
    const visUnchanged = reportChanges(visPrev, visSameClockOnly);
    assert.equal(visUnchanged.change_category, 'UNCHANGED');
    assert.equal(visUnchanged.previous_judgment, 'HOLD_AND_FIX');
    assert.equal(visUnchanged.current_judgment, 'HOLD_AND_FIX');
    assert.equal(visUnchanged.judgment_changed, false);
    assert.deepEqual(visUnchanged.changed_facts, []);
    assert.match(visUnchanged.next_verification_action, /keep current monitoring cadence/i);

    const visImproved = JSON.stringify({
      as_of: '2026-12-20T00:00:00Z',
      release_decision: { action: 'SHIP_WITH_MONITORING' },
      citation_rate_pct: 37.5,
      organic_rank: 2,
      coverage_complete: true,
    });
    const visFact = reportChanges(visPrev, visImproved);
    assert.equal(visFact.change_category, 'FACT_CHANGE');
    assert.equal(visFact.previous_judgment, 'HOLD_AND_FIX');
    assert.equal(visFact.current_judgment, 'SHIP_WITH_MONITORING');
    assert.equal(visFact.judgment_changed, true);
    assert.equal(visFact.numeric_deltas.citation_rate_pct, 25);
    assert.equal(visFact.numeric_deltas.organic_rank, -2);
    assert.ok(visFact.changed_facts.some((f) => f.kind === 'judgment' && f.detail === 'HOLD_AND_FIX -> SHIP_WITH_MONITORING'));
    assert.ok(visFact.changed_facts.some((f) => f.field === 'citation_rate_pct' && f.kind === 'fact' && f.delta === 25));
    assert.match(visFact.next_verification_action, /HOLD_AND_FIX -> SHIP_WITH_MONITORING/);

    // 2. Hiring monitor (M08: status + action)
    const hirePrev = JSON.stringify({
      status: 'TRACKING',
      action: 'MONITOR',
      net_new_roles: 2,
      coverage_complete: true,
    });
    const hireNext = JSON.stringify({
      status: 'SURGE',
      action: 'OUTREACH_NOW',
      net_new_roles: 9,
      coverage_complete: true,
    });
    const hireDiff = reportChanges(hirePrev, hireNext);
    assert.equal(hireDiff.change_category, 'FACT_CHANGE');
    assert.equal(hireDiff.previous_judgment, 'TRACKING:MONITOR');
    assert.equal(hireDiff.current_judgment, 'SURGE:OUTREACH_NOW');
    assert.equal(hireDiff.judgment_changed, true);
    assert.equal(hireDiff.numeric_deltas.net_new_roles, 7);

    // 3. Filings monitor (wire_purchase.action) — steady judgment with numeric fact delta
    const filPrev = JSON.stringify({
      wire_purchase: { action: 'WAIT_FOR_8K' },
      filing_count: 1,
      coverage_gap: false,
    });
    const filNext = JSON.stringify({
      wire_purchase: { action: 'WAIT_FOR_8K' },
      filing_count: 3,
      coverage_gap: false,
    });
    const filDiff = reportChanges(filPrev, filNext);
    assert.equal(filDiff.change_category, 'FACT_CHANGE');
    assert.equal(filDiff.previous_judgment, 'WAIT_FOR_8K');
    assert.equal(filDiff.current_judgment, 'WAIT_FOR_8K');
    assert.equal(filDiff.judgment_changed, false);
    assert.equal(filDiff.numeric_deltas.filing_count, 2);
    assert.match(filDiff.next_verification_action, /judgment stayed steady/i);

    // 4. Ads monitor (M03/M04: status + action)
    const adsPrev = JSON.stringify({
      status: 'STABLE',
      action: 'HOLD_BUDGET',
      active_creatives: 4,
    });
    const adsNext = JSON.stringify({
      status: 'SCALING',
      action: 'COUNTER_BID',
      active_creatives: 14,
    });
    const adsDiff = reportChanges(adsPrev, adsNext);
    assert.equal(adsDiff.change_category, 'FACT_CHANGE');
    assert.equal(adsDiff.previous_judgment, 'STABLE:HOLD_BUDGET');
    assert.equal(adsDiff.current_judgment, 'SCALING:COUNTER_BID');
    assert.equal(adsDiff.judgment_changed, true);

    // 5. Churn monitor (status + reported_switches)
    const churnPrev = JSON.stringify({
      status: 'QUIET',
      reported_switches: 1,
    });
    const churnNext = JSON.stringify({
      status: 'ELEVATED_CHURN',
      reported_switches: 5,
    });
    const churnDiff = reportChanges(churnPrev, churnNext);
    assert.equal(churnDiff.change_category, 'FACT_CHANGE');
    assert.equal(churnDiff.previous_judgment, 'QUIET');
    assert.equal(churnDiff.current_judgment, 'ELEVATED_CHURN');
    assert.equal(churnDiff.numeric_deltas.reported_switches, 4);

    // 6. Patents monitor (filing_review)
    const patPrev = JSON.stringify({
      filing_review: 'CLEAR_TO_PROCEED',
      blocking_citations: 0,
    });
    const patNext = JSON.stringify({
      filing_review: 'REVIEW_PRIOR_ART',
      blocking_citations: 2,
    });
    const patDiff = reportChanges(patPrev, patNext);
    assert.equal(patDiff.change_category, 'FACT_CHANGE');
    assert.equal(patDiff.previous_judgment, 'CLEAR_TO_PROCEED');
    assert.equal(patDiff.current_judgment, 'REVIEW_PRIOR_ART');
    assert.equal(patDiff.judgment_changed, true);
  });

  it('distinguishes COLLECTION_FAILURE, COVERAGE_RESTORED, SAMPLE_COMPOSITION_SHIFT and MIXED cleanly', () => {
    // Pure collection failure (no underlying business fact changed)
    const cleanSnapshot = JSON.stringify({
      status: 'READY',
      action: 'MONITOR',
      active_creatives: 6,
      coverage_complete: true,
      unavailable_sources: [],
    });
    const failedSnapshot = JSON.stringify({
      status: 'LAST_COMPLETE_ONLY',
      action: 'RECAPTURE',
      active_creatives: 6,
      coverage_complete: false,
      unavailable_sources: ['meta_ad_library'],
    });
    const failure = reportChanges(cleanSnapshot, failedSnapshot);
    assert.equal(failure.change_category, 'COLLECTION_FAILURE');
    assert.ok(failure.changed_facts.some((f) => f.kind === 'collection_coverage'));
    assert.match(failure.next_verification_action, /Re-run capture|unavailable upstream/i);

    // Pure coverage restoration
    const restored = reportChanges(failedSnapshot, cleanSnapshot);
    assert.equal(restored.change_category, 'COVERAGE_RESTORED');
    assert.match(restored.next_verification_action, /Coverage was restored/i);

    // Pure sample composition shift (exclusion / cohort mix changed, facts identical)
    const compPrev = JSON.stringify({
      status: 'STABLE',
      reported_switches: 3,
      excluded: { other_employer: false, reviews_without_pair: 1 },
    });
    const compNext = JSON.stringify({
      status: 'STABLE',
      reported_switches: 3,
      excluded: { other_employer: true, reviews_without_pair: 4 },
    });
    const compDiff = reportChanges(compPrev, compNext);
    assert.equal(compDiff.change_category, 'SAMPLE_COMPOSITION_SHIFT');
    assert.equal(compDiff.judgment_changed, false);
    assert.ok(compDiff.changed_facts.every((f) => f.kind === 'sample_composition'));
    assert.match(compDiff.next_verification_action, /cohort comparability/i);

    // MIXED: both a business fact AND collection coverage changed
    const mixedNext = JSON.stringify({
      status: 'LAST_COMPLETE_ONLY',
      action: 'RECAPTURE',
      active_creatives: 12,
      coverage_complete: false,
      unavailable_sources: ['meta_ad_library'],
    });
    const mixed = reportChanges(cleanSnapshot, mixedNext);
    assert.equal(mixed.change_category, 'MIXED');
    assert.match(mixed.next_verification_action, /Both underlying facts and collection\/sample coverage changed/i);
  });

  it('handles recipe monitor outputs (meta/sources stripping) and never leaks raw exception text', () => {
    const recipePrev = JSON.stringify({
      verdict: 'NORMAL_CORRIDOR_OPERATIONS',
      disruption_risk_0_to_100: 22,
      sources: [
        { source: 'crawl4ai:/open-meteo/forecast', status: 'OK', cost_usd: 0.00095 },
        { source: 'accuweather:/get_weather', status: 'OK', cost_usd: 0.05 },
      ],
      meta: { latency_ms: 1200, generated_at: '2026-12-19T00:00:00Z' },
    });
    const recipeOutage = JSON.stringify({
      verdict: 'NORMAL_CORRIDOR_OPERATIONS',
      disruption_risk_0_to_100: 22,
      sources: [
        { source: 'crawl4ai:/open-meteo/forecast', status: 'OK', cost_usd: 0.00095 },
        { source: 'accuweather:/get_weather', status: 'UNAVAILABLE', cost_usd: 0, note: 'Error: ECONNRESET secret_token=abc123' },
      ],
      meta: { latency_ms: 4800, generated_at: '2026-12-20T00:00:00Z' },
    });
    const recipeDiff = reportChanges(recipePrev, recipeOutage, true);
    assert.equal(recipeDiff.change_category, 'COLLECTION_FAILURE');
    assert.equal(recipeDiff.previous_judgment, 'NORMAL_CORRIDOR_OPERATIONS');
    assert.equal(recipeDiff.current_judgment, 'NORMAL_CORRIDOR_OPERATIONS');
    assert.equal(recipeDiff.judgment_changed, false);
    const serialized = JSON.stringify(recipeDiff);
    assert.ok(!serialized.includes('ECONNRESET'));
    assert.ok(!serialized.includes('secret_token=abc123'));

    // Untrusted free-text / exception strings in status must be rejected by SAFE_JUDGMENT_CODE
    const noisyPrev = JSON.stringify({
      status: 'TypeError: Cannot read properties of undefined (reading foo) at /internal/app.js:42',
      count: 1,
    });
    const noisyNext = JSON.stringify({
      status: 'Error: upstream 502 Bad Gateway bearer sk_live_secret_999',
      count: 2,
    });
    const noisyDiff = reportChanges(noisyPrev, noisyNext);
    assert.equal(noisyDiff.previous_judgment, null);
    assert.equal(noisyDiff.current_judgment, null);
    assert.ok(!JSON.stringify(noisyDiff).includes('sk_live_secret_999'));
    assert.ok(!JSON.stringify(noisyDiff).includes('/internal/app.js'));
  });

  it('delivers structured change comparison end-to-end through MonitorStore changes_only lifecycle', async (t) => {
    const { store, owner, now } = makeStoreFixture(t);
    const churn = productBySlug(monitors, 'saas-churn-trigger-digest');
    const hour = 3_600_000;
    const baseSample = {
      observed_at: '2026-12-01T00:00:00Z',
      reports: [{ case_id: 'c1', status: 'switched', from: 'legacy', to: 'modern', source: 'reddit', triggers: ['export'] }],
    };
    const { job_id } = store.create(
      owner,
      churn,
      jobSchema.parse({
        product: churn.slug,
        input: { products: ['legacy', 'modern'], samples: [baseSample] },
        interval_hours: 1,
        max_credits: churn.credits * 3,
        retention_days: 3,
        report_mode: 'changes_only',
      }),
      now,
    );

    assert.equal((await runDue(store, now)).reported, 1);
    store.append(
      owner,
      job_id,
      [
        {
          observed_at: '2026-12-02T00:00:00Z',
          reports: [
            { case_id: 'c2', status: 'switched', from: 'legacy', to: 'modern', source: 'reddit', triggers: ['export'] },
          ],
        },
      ],
      monitors,
      now + hour,
    );
    assert.equal((await runDue(store, now + hour)).reported, 1);

    // Claim baseline (v1) then v2 so comparison is unlocked
    const v1 = (await store.claim(owner, job_id, 1, Response.json, now + hour).json()) as Delivery;
    assert.equal(v1.change?.kind, 'BASELINE');
    const v2 = (await store.claim(owner, job_id, 2, Response.json, now + hour).json()) as Delivery;
    assert.equal(v2.change?.kind, 'CHANGED');
    assert.ok(v2.change?.comparison, 'expected structured comparison after both baseline and update are claimed');
    assert.equal(v2.change.comparison.change_category, 'FACT_CHANGE');
    assert.equal(v2.change.comparison.numeric_deltas.reported_switches, 1);
    assert.ok(Array.isArray(v2.change.comparison.changed_facts) && v2.change.comparison.changed_facts.length > 0);
    assert.ok(v2.change.comparison.next_verification_action.length > 10);
  });
});
