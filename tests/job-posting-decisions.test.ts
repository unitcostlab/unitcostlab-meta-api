import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { UsPayTransparencyRules } from '../src/tools/us-job-posting-compliance/engine.js';
import { UsJobPostingComplianceService } from '../src/tools/us-job-posting-compliance/service.js';
import {
  UsJobPostingComplianceInputSchema as schema, US_JOB_POSTING_SEO_METADATA,
} from '../src/tools/us-job-posting-compliance/schema.js';

const rules: UsPayTransparencyRules = JSON.parse(
  readFileSync(new URL('../rules/us_pay_transparency_2026.json', import.meta.url), 'utf8'),
);
const service = new UsJobPostingComplianceService(rules);
const base = { pay_min: 130000, pay_max: 160000 };
const absent = { pay_min: null, pay_max: null };
const full = { ...base, has_benefits_summary: true, has_application_deadline: true, has_job_description: true };
const gh = { min_cents: 13000000, max_cents: 16000000, currency_type: 'USD', title: 'Base Salary' };
const salary = { compensationType: 'Salary', minValue: 130000, maxValue: 160000, interval: '1 YEAR', currencyCode: 'USD' };
const company = { as_of_date: '2026-12-19', job_title: 'Infrastructure Engineer', target_jurisdictions: ['CA'],
  employer_headcount_total: 50, employer_headcount_by_state: { CA: 3, WA: 1, CO: 1, DC: 2 }, source_job: base };
type Fields = Record<string, unknown>;

function run(target: string | string[], source: Fields = base, extra: Fields = {}, board?: Fields) {
  const input = schema.parse({ ...company, target_jurisdictions: Array.isArray(target) ? target : [target], source_job: source,
    ...extra, ...(board ? { published_variants: [{ channel: 'job-board', ...board }] } : {}) });
  return service.evaluate(input).output;
}

describe('US job posting — trustworthy evidence and actionable fixes', () => {
  it('round-trips the official ATS shapes and isolates one board mapping error without leaking raw copy', () => {
    const source = { pay_input_ranges: [{ ...gh, blurb: '<em>do-not-echo</em>' }] };
    const out = run('CA', source, {}, { pay_text: '$130k–$190k/year' });
    assert.equal(out.release_gate.decision, 'BLOCK');
    assert.deepEqual(out.release_gate.reason_codes, ['CHANNEL_PAY_VALUE_DRIFT']);
    assert.equal(out.normalized_source_pay?.pay_max, 160000);
    assert.equal(out.channel_diffs[0]?.drifts[0]?.path, '/published_variants/0/pay_text');
    assert.equal(out.channel_diffs[0]?.suggested_pay?.pay_max, 160000);
    assert.equal(out.channel_diffs[0]?.normalized_pay?.pay_max, 190000);
    assert.equal(JSON.stringify(out).includes('do-not-echo'), false);
    const repaired = run('CA', source, {}, { pay_text: '$130k–$160k/year' });
    assert.deepEqual(repaired.release_gate, { decision: 'PASS', reason_codes: [] });
    assert.equal(repaired.channel_diffs[0]?.status, 'ALIGNED');
  });

  it('reads Ashby Salary only, without adding Commission, Bonus or Equity, or inferring that benefits are displayed', () => {
    const components = [
      { compensationType: 'Bonus', minValue: 5000, maxValue: 10000, summary: 'private' },
      { compensationType: 'EquityPercentage', interval: 'NONE', currencyCode: null, minValue: null, maxValue: null },
      { compensationType: 'Commission', interval: '1 YEAR', minValue: null, maxValue: null },
      { ...salary, id: 'external-id', summary: 'private' },
    ];
    const out = run('CA', { ashby_components: components }, {}, { pay_text: 'USD 130,000 to USD 160,000 a year' });
    assert.equal(out.release_gate.decision, 'PASS');
    assert.equal(out.normalized_source_pay?.pay_min, 130000);
    assert.doesNotMatch(JSON.stringify(out), /private|external-id/);
    assert.notEqual(run('WA', { ashby_components: components }).release_gate.decision, 'PASS');
    assert.equal(run('CA', { ashby_components: [salary, salary] }).release_gate.decision, 'REVIEW');
    assert.equal(run('CA', { ashby_components: components.slice(0, 3) }).release_gate.decision, 'REVIEW');
  });

  it('separates Greenhouse OTE, base and multi-tier ambiguity', () => {
    const ote = { ...gh, title: 'On Target Earnings', max_cents: 19500000 };
    const only = run('CA', { pay_input_ranges: [ote] });
    assert.ok(only.release_gate.reason_codes.includes('OTE_WITHOUT_BASE_SEPARATION'));
    assert.equal(only.release_gate.decision, 'BLOCK');
    const both = run('CA', { pay_input_ranges: [ote, gh] });
    assert.equal(both.release_gate.decision, 'PASS');
    assert.equal(both.normalized_source_pay?.pay_max, 160000);
    assert.equal(run('CA', { pay_input_ranges: [gh, gh] }).release_gate.decision, 'REVIEW');
  });

  it('preserves high nominal JPY/KRW salary tiers and reviews non-USD markets without converting them', () => {
    for (const [currencyCode, minValue, maxValue] of [
      ['JPY', 12120000, 17196000], ['KRW', 122500000, 172720000], ['EUR', 130000, 150000],
    ] as const) {
      const out = run('CA', { ashby_components: [{ ...salary, currencyCode, minValue, maxValue }] });
      assert.equal(out.normalized_source_pay?.currency, currencyCode);
      assert.equal(out.normalized_source_pay?.pay_min, minValue);
      assert.equal(out.normalized_source_pay?.pay_max, maxValue);
      assert.deepEqual(out.release_gate, { decision: 'REVIEW', reason_codes: ['PAY_CURRENCY_REVIEW'] });
    }
    for (const source_job of [{ currency: 'JPY', pay_min: 10.5 }, { currency: 'XYZ', pay_min: 10 },
      { currency: 'KRW', pay_max: 1_000_000_001 }, { currency: 'USD', pay_max: 10_000_001 },
      { ashby_components: [{ ...salary, maxValue: 10_000_001 }] }]) {
      assert.equal(schema.safeParse({ ...company, source_job }).success, false);
    }
  });

  it('distinguishes empty APIs or incomplete snapshots from confirmed loss, including when a rendered fragment is available', () => {
    for (const board of [{ pay_input_ranges: [] }, { ashby_components: [] }, {}]) {
      const out = run('CA', base, {}, board);
      assert.equal(out.release_gate.decision, 'REVIEW');
      assert.equal(out.channel_diffs[0]?.drifts[0]?.code, 'PAY_NOT_OBSERVED');
    }
    assert.equal(run('CA', { pay_input_ranges: [] }).release_gate.decision, 'REVIEW');
    assert.equal(run('CA', base, {}, { ...absent, pay_input_ranges: [] }).release_gate.decision, 'BLOCK');
    assert.equal(run('CA', base, {}, { pay_input_ranges: [], pay_text: '$130k to $160k/year' }).release_gate.decision, 'PASS');
  });

  it('does not infer fixed wages, currencies or mixed tiers from ambiguous salary copy', () => {
    for (const pay_text of ['$125k', '$95–150k', '$30/hour – $60k/year', '€90,000–$110,000', '40k + $5k bonus',
      '$90,000–$100,000 / $120k–$150k', 'pay negotiable', '2026', 'USD 60.000-USD 80.000']) {
      assert.equal(run('CA', { pay_text }).release_gate.decision, 'REVIEW', pay_text);
    }
    assert.equal(run('CA', { pay_text: 'up to $90k' }).release_gate.decision, 'BLOCK');
    assert.equal(run('CA', { pay_text: 'from $110k' }).release_gate.decision, 'BLOCK');
    assert.equal(run('CA', { pay_text: 'OTE: $130,000 to $160,000' }).release_gate.decision, 'BLOCK');
    assert.equal(run('CA', { ...base, pay_text: '$130k–$190k/year' }).release_gate.decision, 'REVIEW');
  });

  it('normalizes single-end fixed rates, exact cents and Unicode separators before comparison', () => {
    const source = { pay_min: 24.55, pay_period: 'hourly', is_fixed_pay: true, has_benefits_summary: true };
    const out = run('WA', source, {}, { pay_text: 'Fixed: $24.55/hour', has_benefits_summary: true });
    assert.equal(out.release_gate.decision, 'PASS');
    assert.equal(run('WA', source, {}, { ...source, pay_max: 24.55 }).channel_diffs[0]?.status, 'ALIGNED');
    assert.equal(run('CA', { pay_text: '$130.01k—$160k/year' }).normalized_source_pay?.pay_min, 130010);
    assert.equal(run('CA', { pay_text: 'USD 25.65/hr - USD 30.01/hr' }).normalized_source_pay?.pay_max, 30.01);
  });

  it('blocks currency or period corruption even with unchanged nominal amounts and avoids a false statutory claim', () => {
    const fx = run('CA', base, {}, { ...base, currency: 'EUR' });
    assert.equal(fx.release_gate.decision, 'BLOCK');
    assert.deepEqual(fx.release_gate.reason_codes, ['CHANNEL_CURRENCY_DRIFT']);
    assert.equal(fx.verdict, 'DRIFT_OR_GAP_DETECTED');
    const period = run('CA', base, {}, { ...base, pay_period: 'hourly' });
    assert.deepEqual(period.release_gate.reason_codes, ['CHANNEL_PAY_PERIOD_DRIFT']);
  });

  it('treats authorization, URL paths and private query parameters separately', () => {
    const source = run('WA', absent, { is_authorized_posting: false });
    assert.equal(source.release_gate.decision, 'REVIEW');
    assert.ok(!source.source_findings.some(f => f.code === 'SOURCE_PAY_RANGE_MISSING'));
    const scraped = run('WA', full, {}, { ...absent, is_authorized_by_employer: false });
    assert.equal(scraped.channel_diffs[0]?.status, 'UNAUTHORIZED_REPOST_NOTE');
    assert.equal(scraped.release_gate.decision, 'REVIEW');
    assert.ok(scraped.release_gate.reason_codes.includes('UNAUTHORIZED_THIRD_PARTY_REPOST'));
    const generic = run('CA', base, {}, { ...base, url: 'https://example.org/careers/search?token=do-not-echo' });
    assert.equal(generic.release_gate.decision, 'REVIEW');
    assert.doesNotMatch(JSON.stringify(generic), /token=|do-not-echo/);
    assert.equal(run('CA', base, {}, { ...base, url: 'https://example.org/jobs/123?return=/jobs/search' }).release_gate.decision, 'PASS');
  });

  it('requires attested one-click links in IL and constrained ads in NY, bans link-only CA pay and WA benefits', () => {
    const linked = { has_pay_link: true, has_benefits_link: true, links_verified_for_role: true };
    assert.equal(run('IL', full, {}, linked).release_gate.decision, 'PASS');
    assert.equal(run('IL', full, {}, { ...linked, links_verified_for_role: undefined }).release_gate.decision, 'REVIEW');
    assert.equal(run('NY', full, {}, { ...linked, is_space_limited_ad: true, has_job_description: true }).release_gate.decision, 'PASS');
    const split = run(['IL', 'CA'], full, {}, linked);
    assert.deepEqual(split.channel_diffs[0]?.drifts[0]?.jurisdictions, ['CA']);
    assert.equal(split.release_gate.decision, 'BLOCK');
    assert.equal(run('WA', { ...base, has_benefits_link: true }).release_gate.decision, 'BLOCK');
    assert.equal(run('WA', full, {}, { ...base, has_benefits_link: true, has_benefits_summary: false }).release_gate.decision, 'BLOCK');
  });

  it('rejects contradictory numbers and unknown fields but accepts extra provider metadata', () => {
    for (const source_job of [{ ...base, is_fixed_pay: true }, { pay_mn: 95000 },
      { pay_input_ranges: [{ ...gh, min_cents: 99900000 }] },
      { ashby_components: [{ ...salary, maxValue: 1 }] }, { pay_text: 'x'.repeat(401) },
      { pay_input_ranges: Array.from({ length: 31 }, () => gh) }]) {
      assert.equal(schema.safeParse({ ...company, source_job }).success, false);
    }
    assert.equal(schema.safeParse({ ...company, employer_headcount_total: 1 }).success, false);
    assert.equal(schema.safeParse({ ...company, invalid_field: true }).success, false);
    assert.equal(schema.safeParse({ ...company, published_variants: [{ channel: 'board', pay_mn: 200 }] }).success, false);
    assert.equal(schema.safeParse({ ...company, source_job: { pay_input_ranges: [{ ...gh, extra: 'valid' }] } }).success, true);
  });
});

describe('US job posting — jurisdiction, effective date and hiring milestone', () => {
  it('applies reporting nexus only to NY and IL, and includes city parent state without borrowing city headcount', () => {
    const il = run('IL', full, { reports_to_office_state: 'CA' });
    assert.deepEqual(il.jurisdiction_matrix.map(row => row.code), ['IL']);
    const ca = run('CA', full, { reports_to_office_state: 'IL' });
    assert.deepEqual(ca.jurisdiction_matrix.map(row => row.code), ['CA', 'IL']);
    const local = run('NYC', full, { employer_headcount_by_state: { NY: 8 } });
    assert.equal(local.release_gate.decision, 'REVIEW');
    assert.deepEqual(local.jurisdiction_matrix.map(row => row.coverage_status), ['THRESHOLD_UNVERIFIED', 'COVERED']);
    assert.ok(local.missing_facts.some(f => f.includes('employer_headcount_by_state.NYC')));
  });

  it('screens Jersey City benefits independently of the statewide NJ 20-week test', () => {
    const city = run('NJ_JERSEY_CITY', base, { employer_headcount_total: 5, jersey_city_principal_place: true,
      employer_headcount_by_state: { NJ: 5 }, nj_weeks_with_10_employees: 0 });
    assert.equal(city.release_gate.decision, 'BLOCK');
    assert.deepEqual(city.source_findings.find(f => f.code === 'BENEFITS_SUMMARY_MISSING')?.jurisdictions, ['NJ_JERSEY_CITY']);
    const state = { nj_weeks_with_10_employees: 19, nj_employer_nexus: true };
    assert.equal(run('NJ', base, state).jurisdiction_matrix[0]?.coverage_status, 'BELOW_THRESHOLD');
    assert.equal(run('NJ', base, { ...state, nj_weeks_with_10_employees: 20 }).release_gate.decision, 'BLOCK');
    assert.equal(run('NJ', base).release_gate.decision, 'REVIEW');
  });

  it('does not borrow CA coverage to accuse a missing WA benefits statement, including across boards', () => {
    const out = run(['CA', 'WA'], base, { employer_headcount_by_state: { CA: 3 } }, { ...base, has_benefits_summary: false });
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.ok(![...out.source_findings, ...out.channel_diffs[0]!.drifts].some(f => f.severity === 'HIGH'));
    assert.equal(run('WA', base, { employer_headcount_by_state: { WA: 0 }, wa_does_business: true }).release_gate.decision, 'BLOCK');
    assert.equal(run('CA', { pay_min: 1 }, { employer_headcount_total: undefined }).release_gate.decision, 'REVIEW');
  });

  it('keeps unknown jurisdictions and nationwide scope out of automatic approval', () => {
    const out = run('OH');
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.equal(out.jurisdiction_matrix[0]?.coverage_status, 'UNTRACKED');
    assert.ok(out.release_gate.reason_codes.includes('UNTRACKED_JURISDICTION'));
    const all = run(['CA', 'US_ALL', 'ALL', 'NYC'], full);
    assert.equal(all.compact?.totals.jurisdictions, 17);
    const grouped = Object.values(all.compact!.coverage).flat();
    assert.equal(grouped.length, 17);
    assert.equal(new Set(grouped).size, 17);
    assert.ok(grouped.includes('NYC') && grouped.includes('DE'));
    for (const row of all.jurisdiction_matrix)
      assert.ok(all.compact!.coverage[`${row.temporal_status}.${row.coverage_status}`]?.includes(row.code));
    assert.notEqual(all.release_gate.decision, 'PASS');
  });

  it('reports every board status and reason when high-risk copies exceed the response budget', () => {
    const variant = {
      pay_min: 150, pay_max: 1100, pay_period: 'hourly', currency: 'EUR', pay_basis: 'ote_combined',
      has_benefits_summary: false, has_application_deadline: false, has_job_description: false,
      url: 'https://example.org/jobs/search',
    };
    const published_variants = Array.from({ length: 20 }, (_, i) => ({ ...variant, channel: '测'.repeat(55) + i }));
    const request = schema.parse({
      ...company, employer_headcount_total: 500, target_jurisdictions: ['US_ALL', 'NYC', 'NJ_JERSEY_CITY'],
      employer_headcount_by_state: { CA: 3, CO: 1, MA: 25, WA: 1, MN: 30, NJ: 5, NYC: 1, DC: 1, NY: 1 },
      nj_weeks_with_10_employees: 20, jersey_city_principal_place: true, source_job: full, published_variants,
    });
    const { output, responseBytes } = service.evaluate(request);
    assert.ok(responseBytes <= 4096, String(responseBytes));
    assert.equal(Buffer.byteLength(JSON.stringify(output)), responseBytes);
    assert.equal(output.release_gate.decision, 'BLOCK');
    const folded = output.compact!;
    assert.equal(folded.details_folded, true);
    assert.equal(folded.totals.jurisdictions, 18);
    assert.equal(folded.totals.channels, 20);
    assert.equal(folded.totals.channel_findings, 160);
    assert.equal(folded.totals.high, 100);
    assert.deepEqual(folded.channels.COMPLIANCE_GAP, published_variants.map((_, i) => i));
    assert.equal(folded.channel_reason_indices.length, 20);
    for (const indices of folded.channel_reason_indices) {
      const reasons = indices.map(i => output.release_gate.reason_codes[i]);
      assert.equal(reasons.length, 8);
      assert.ok(reasons.includes('CHANNEL_CURRENCY_DRIFT') && reasons.includes('CHANNEL_BENEFITS_DROPPED'));
    }
    for (const detail of output.channel_diffs) assert.equal(detail.channel, published_variants[detail.input_index!]!.channel);
    assert.ok(output.channel_diffs.some(c => c.drifts.some(f => f.severity === 'HIGH')));
  });

  it('keeps untracked scope references and pending facts even for the largest custom region lists', () => {
    const cities = Array.from({ length: 79 }, (_, i) => 'XZ_' + String.fromCharCode(65 + Math.floor(i / 26))
      + String.fromCharCode(65 + i % 26) + 'A'.repeat(18));
    const out = run(['US_ALL', ...cities.slice(0, 24)], full, {
      remote_eligible_states: cities.slice(24), published_variants: Array.from({ length: 20 }, (_, i) => ({ channel: 'x' + i })),
    });
    assert.ok(Buffer.byteLength(JSON.stringify(out)) <= 4096);
    assert.equal(out.compact?.untracked_input_indices?.target_jurisdictions.length, 24);
    assert.equal(out.compact?.untracked_input_indices?.remote_eligible_states.length, 55);
    assert.equal(out.compact?.channels.REVIEW_REQUIRED?.length, 20);
    assert.equal(out.release_gate.decision, 'REVIEW');
  });

  it('checks internal-only HI exemptions and remote VT / DE work-location constraints', () => {
    assert.equal(run('HI', absent, { is_internal_promotion: true }).jurisdiction_matrix[0]?.coverage_status, 'OUT_OF_SCOPE');
    assert.equal(run('HI', absent).release_gate.decision, 'BLOCK');
    const remote = { is_remote: true, remote_eligible_states: ['VT'], reports_to_office_state: 'CA' };
    assert.equal(run('VT', absent, remote).release_gate.decision, 'REVIEW');
    assert.equal(run('VT', absent, { ...remote, vt_predominant_remote_work: false }).release_gate.decision, 'PASS');
    const de = { ...remote, remote_eligible_states: ['DE'], as_of_date: '2027-09-26' };
    assert.equal(run('DE', full, de).release_gate.decision, 'REVIEW');
    assert.equal(run('DE', full, { ...de, de_remote_qualifies: true }).release_gate.decision, 'PASS');
  });

  it('separates staffing assignments, agency recruitment and government exceptions from ordinary hiring', () => {
    const small = { employer_headcount_total: 2, employer_headcount_by_state: { NYC: 1 } };
    assert.equal(run('NY', absent, small).release_gate.decision, 'PASS');
    assert.equal(run('NY', absent, { ...small, recruiting_context: 'employment_agency' }).release_gate.decision, 'BLOCK');
    assert.equal(run('NYC', absent, { ...small, nyc_domestic_worker: true }).release_gate.decision, 'BLOCK');
    assert.equal(run('NYC', absent, { recruiting_context: 'temp_client_assignment' }).release_gate.decision, 'PASS');
    assert.equal(run('DC', absent, { dc_or_federal_government: true }).release_gate.decision, 'PASS');
    assert.equal(run('HI', absent, { hi_public_collective_bargaining: true }).release_gate.decision, 'PASS');
    assert.equal(run('MA', absent, { ma_prior_year_average: 24.99 }).release_gate.decision, 'PASS');
    const nj = { nj_weeks_with_10_employees: 25, nj_employer_nexus: true };
    const pool = run('NJ', absent, { ...nj, nj_staffing_context: 'registered_future_pool' });
    assert.equal(pool.jurisdiction_matrix[0]?.coverage_status, 'STAGE_TRIGGER_ONLY');
    const vacancy = { ...nj, nj_staffing_context: 'specific_temp_opening' };
    assert.equal(run('NJ', absent, vacancy).release_gate.decision, 'REVIEW');
    const late = run('NJ', absent, { ...vacancy, hiring_stage: 'interview_completed', nj_direct_package_disclosed: false });
    assert.ok(late.release_gate.reason_codes.includes('NJ_STAFFING_PACKAGE_DUE'));
    assert.equal(late.release_gate.decision, 'BLOCK');
  });

  it('respects the NY sole-commission statement and existing-description rules without granting a CA exception', () => {
    const commission = { pay_basis: 'commission_only', commission_disclosed: true };
    assert.equal(run('NY', commission).release_gate.decision, 'PASS');
    assert.equal(run('NY', { ...commission, commission_disclosed: false }).release_gate.decision, 'BLOCK');
    assert.equal(run('NY', { pay_basis: 'commission_only' }).release_gate.decision, 'REVIEW');
    const mixed = run(['CA', 'NY'], commission);
    assert.deepEqual(mixed.source_findings.find(f => f.code === 'SOURCE_PAY_RANGE_MISSING')?.jurisdictions, ['CA']);
    assert.equal(run('NY', { ...base, has_job_description: false }, { ny_job_description_exists: false }).release_gate.decision, 'PASS');
    assert.equal(run('NY', { ...base, has_job_description: false }, { ny_job_description_exists: true }).release_gate.decision, 'BLOCK');
  });

  it('checks the CO deadline amendment and DE effective day, with direct official links', () => {
    const pay = { ...base, has_benefits_summary: true };
    assert.equal(run('CO', pay, { as_of_date: '2023-12-31' }).release_gate.decision, 'PASS');
    assert.ok(run('CO', pay, { as_of_date: '2024-01-01' }).release_gate.reason_codes.includes('CO_APPLICATION_DEADLINE_MISSING'));
    const de = run('DE', absent, { as_of_date: '2027-09-25', include_source_links: true });
    assert.equal(de.jurisdiction_matrix[0]?.days_until_effective, 1);
    assert.match(de.jurisdiction_matrix[0]!.source_url!, /delcode\.delaware\.gov.+709C/);
    assert.equal(run('DE', absent, { as_of_date: '2027-09-26' }).release_gate.decision, 'BLOCK');
    assert.equal(run('MA', absent, { employer_headcount_by_state: { MA: 24 } }).release_gate.decision, 'PASS');
    assert.equal(run('MA', absent, { employer_headcount_by_state: { MA: 25 } }).release_gate.decision, 'BLOCK');
  });

  it('isolates future, expired and stage-only rules from active public-ad requirements', () => {
    const expired = new UsJobPostingComplianceService({ ...rules, jurisdictions: rules.jurisdictions
      .map(r => r.code === 'CA' ? { ...r, effective_until: '2025-12-31' } : r) });
    const out = expired.evaluate(schema.parse({ ...company, source_job: absent })).output;
    assert.equal(out.jurisdiction_matrix[0]?.temporal_status, 'EXPIRED');
    assert.equal(out.jurisdiction_matrix[0]?.required_in_posting.pay_range, false);
    assert.ok(!out.source_findings.some(f => f.code === 'SOURCE_PAY_RANGE_MISSING'));
    for (const code of ['CT', 'NV', 'RI']) assert.equal(run(code, absent).release_gate.decision, 'PASS');
  });

  it('turns CT request/offer, NV interview and RI request/hire into direct disclosure checks', () => {
    for (const [state, event] of [['CT', { hiring_stage: 'offer' }], ['CT', { wage_range_requested: true }],
      ['NV', { hiring_stage: 'interview_completed' }], ['RI', { wage_range_requested: true }],
      ['RI', { hiring_stage: 'hired' }]] as const) {
      const out = run(state, absent, { ...event, wage_range_disclosed: false });
      assert.equal(out.release_gate.decision, 'BLOCK', state);
      assert.equal(out.jurisdiction_matrix[0]?.required_in_posting.pay_range, false);
      assert.deepEqual(out.release_gate.reason_codes, ['STAGE_WAGE_RANGE_DUE']);
      assert.equal(run(state, absent, event).release_gate.decision, 'REVIEW');
      assert.equal(run(state, absent, { ...event, wage_range_disclosed: true }).release_gate.decision, 'PASS');
    }
    const internal = { is_internal_promotion: true, hiring_stage: 'interview_completed', wage_range_disclosed: false };
    assert.equal(run('NV', absent, { ...internal, wage_range_requested: false }).release_gate.decision, 'PASS');
    const requested = { ...internal, wage_range_requested: true };
    assert.equal(run('NV', absent, requested).release_gate.decision, 'REVIEW');
    assert.equal(run('NV', absent, { ...requested, internal_application_submitted: false }).release_gate.decision, 'PASS');
    assert.equal(run('NV', absent, { ...requested, internal_application_submitted: true }).release_gate.decision, 'BLOCK');
  });

  it('checks DC before interview and calculates IL notice deadlines across a leap day', () => {
    const dc = { hiring_stage: 'before_first_interview' };
    assert.equal(run('DC', base, dc).release_gate.decision, 'REVIEW');
    assert.equal(run('DC', base, { ...dc, healthcare_disclosed_before_interview: false }).release_gate.decision, 'BLOCK');
    assert.equal(run('DC', base, { ...dc, healthcare_disclosed_before_interview: true }).release_gate.decision, 'PASS');
    const il = { as_of_date: '2028-03-01', external_posting_date: '2028-02-15' };
    const overdue = run('IL', full, il);
    assert.deepEqual(overdue.il_notice, { due_date: '2028-02-29', status: 'VERIFY_OVERDUE' });
    assert.equal(overdue.release_gate.decision, 'REVIEW');
    assert.equal(run('IL', full, { ...il, internal_notice_date: '2028-02-29' }).il_notice?.status, 'ON_TIME');
    assert.equal(run('IL', full, { ...il, internal_notice_date: '2028-03-01' }).il_notice?.status, 'LATE');
    assert.equal(run('IL', full, { is_internal_promotion: true }).il_notice, undefined);
    assert.equal(schema.safeParse({ ...company, is_internal_promotion: true, external_posting_date: '2026-01-01' }).success, false);
  });

  it('has 18 unique rule references and returns all findings with zero upstream cost in the public example budget', () => {
    assert.equal(new Set(rules.jurisdictions.map(r => r.code)).size, 18);
    for (const rule of rules.jurisdictions) {
      assert.ok(rule.citation);
      assert.equal(new URL(rule.source_url).protocol, 'https:');
    }
    const sample = service.evaluate(schema.parse(US_JOB_POSTING_SEO_METADATA.inputExample));
    assert.equal(sample.upstreamCostUsd, 0);
    assert.ok(sample.responseBytes <= 4096, String(sample.responseBytes));
    assert.equal(sample.output.channel_diffs.length, 2);
    assert.equal(sample.output.jurisdiction_matrix.length, 5);
    assert.equal(sample.output.release_gate.decision, 'BLOCK');
    assert.ok(sample.output.release_gate.reason_codes.includes('CHANNEL_PAY_DROPPED'));
  });
});
