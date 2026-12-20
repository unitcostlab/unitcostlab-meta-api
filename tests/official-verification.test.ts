import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoundedTtlCache } from '../src/core/cache.js';
import { JobBoardVerifyDecisionSchema, LocalHoursHolidayDecisionSchema } from '../src/core/decision-schemas.js';
import { JobBoardVerifyService, type AtsBoardFetcher, type CachedAtsBoard } from '../src/tools/job-board-verify/service.js';
import { BoardChangesSchema, JobBoardVerifyInputSchema, JOB_BOARD_VERIFY_SEO_METADATA } from '../src/tools/job-board-verify/schema.js';
import { LocalHoursHolidayService } from '../src/tools/local-hours-holiday-check/service.js';
import { BranchChecksSchema, DispatchCheckSchema, LocalHoursHolidayInputSchema, LOCAL_HOURS_HOLIDAY_SEO_METADATA } from '../src/tools/local-hours-holiday-check/schema.js';
import { lookupBuiltinHoliday, normalizeHoursWindow } from '../src/tools/local-hours-holiday-check/engine.js';

const failNetwork: AtsBoardFetcher = async () => { throw new Error('Unexpected live request'); };
const job = { company_name: 'Acme', claimed_title: 'Platform Engineer' };
const role = { job_id: '123', title: job.claimed_title, apply_url: 'https://boards.greenhouse.io/acme/jobs/123' };
const day = { business_name: 'Central Pharmacy', target_date: '2026-12-18' };
const ld = (data: unknown) => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
const response = (url: string, payload: unknown, status = 200) => ({
  ok: status === 200, status, finalUrl: url, contentType: 'application/json', bodyText: JSON.stringify(payload), truncated: false,
});

async function verify(data: Record<string, unknown>, service = new JobBoardVerifyService({ fetcher: failNetwork })) {
  const result = await service.verify(JobBoardVerifyInputSchema.parse({ ...job, ...data }));
  JobBoardVerifyDecisionSchema.parse(result.output);
  assert.equal(result.upstreamCostUsd, 0);
  assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
  return result.output;
}

async function visit(data: Record<string, unknown>, service = new LocalHoursHolidayService({ fetcher: failNetwork })) {
  const result = await service.check(LocalHoursHolidayInputSchema.parse({ ...day, ...data }));
  LocalHoursHolidayDecisionSchema.parse(result.output);
  assert.equal(result.upstreamCostUsd, 0);
  assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
  return result.output;
}

describe('#14 Official role identity and applicant routing', () => {
  it('routes by official ID, independent of feed order, and distinguishes duplicate locations', async () => {
    const a = { ...role, location: 'Berlin' };
    const b = { ...role, job_id: '124', apply_url: 'https://boards.greenhouse.io/acme/jobs/124', location: 'London' };
    for (const snapshot of [[a, b], [b, a]]) {
      const base = { official_jobs_snapshot: snapshot, official_board_complete: true };
      const unclear = await verify(base);
      assert.equal(unclear.verdict, 'UNCONFIRMED_SOURCE');
      assert.equal(unclear.decision.match_basis, 'AMBIGUOUS');
      assert.equal(unclear.matched_official_job, null);
      const id = await verify({ ...base, claimed_job_id: '124' });
      assert.equal(id.matched_official_job?.location, 'London');
      assert.equal(id.decision.match_basis, 'JOB_ID');
      const where = await verify({ ...base, claimed_location: 'Berlin' });
      assert.equal(where.decision.match_basis, 'TITLE_AND_LOCATION');
      assert.equal(where.matched_official_job?.job_id, '123');
    }
  });

  it('never upgrades a stale link, inconsistent ID, seniority mismatch or different employer', async () => {
    for (const data of [
      { claimed_apply_url: 'https://boards.greenhouse.io/acme/jobs/999' },
      { claimed_apply_url: 'https://job-boards.greenhouse.io/other-company/jobs/123' },
      { claimed_job_id: '123', claimed_apply_url: 'https://boards.greenhouse.io/acme/jobs/222' },
      { claimed_title: 'Senior Platform Engineer' },
      { official_jobs_snapshot: [{ ...role, employer_name: 'Other Corp' }] },
    ]) {
      const out = await verify({ official_jobs_snapshot: [role], official_board_complete: true, ...data });
      assert.equal(out.listing_status, 'UNCONFIRMED');
      assert.equal(out.decision.action, 'VERIFY_ROLE');
      assert.equal(out.matched_official_job, null);
    }
    const match = await verify({ official_jobs_snapshot: [role], claimed_apply_url: role.apply_url + '?utm_source=feed' });
    assert.equal(match.decision.action, 'USE_OFFICIAL_LINK');
    assert.deepEqual(match.drift_flags, []);
  });

  it('accepts non-Latin titles and does not route to credential-bearing links or API metadata', async () => {
    for (const apply_url of ['https://jobs.example.org/apply?token=secret', 'javascript:alert(1)',
      'https://api.smartrecruiters.com/v1/companies/acme/postings/123']) {
      const out = await verify({ claimed_title: '产品经理', official_jobs_snapshot: [{ title: '产品经理', apply_url }] });
      assert.equal(out.decision.match_basis, 'UNIQUE_TITLE');
      assert.equal(out.matched_official_job?.canonical_apply_url, null);
      assert.equal(out.decision.action, 'VERIFY_ROLE');
    }
  });

  it('requires affirmative board completeness, including explicitly empty snapshots', async () => {
    const other = { title: 'Designer' };
    for (const data of [
      { official_jobs_snapshot: [other] },
      { official_page_html: ld({ '@type': 'JobPosting', ...other }), official_board_complete: true },
      { listing_excerpt: 'Remote worldwide' },
    ]) {
      const out = await verify(data);
      assert.equal(out.meta.board_complete, false);
      assert.equal(out.verdict, 'UNCONFIRMED_SOURCE');
    }
    const empty = await verify({ official_jobs_snapshot: [], official_board_complete: true });
    assert.equal(empty.verdict, 'NOT_FOUND_ON_VERIFIED_BOARD');
    assert.equal(empty.decision.action, 'CHECK_REMOVAL');
    assert.equal(JobBoardVerifyInputSchema.safeParse({ ...job, official_jobs_snapshot: [] }).success, false);
    assert.equal(JobBoardVerifyInputSchema.safeParse({ ...job, applicant_country: 'CA', applicant_us_state: 'CA', listing_excerpt: 'test' }).success, false);
  });

  it('reads JobPosting IDs, date cutoffs and employer names without assuming a timestamp zone', async () => {
    const html = (validThrough: string) => ld({ '@graph': [{ '@type': 'JobPosting', title: role.title,
      identifier: { value: 123 }, hiringOrganization: { name: 'Acme Inc.' }, validThrough, url: '/apply/123',
      jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: 'Canada' } }] });
    const base = { company_careers_url: 'https://jobs.example.org/careers', as_of_date: '2026-12-18',
      claimed_job_id: '123', applicant_country: 'US' };
    const expired = await verify({ ...base, official_page_html: html('2026-12-17') });
    assert.equal(expired.decision.action, 'SKIP_EXPIRED');
    assert.equal(expired.matched_official_job, null);
    assert.deepEqual(expired.closest_open_roles, []);
    const exact = await verify({ ...base, official_page_html: html('2026-12-18') });
    assert.equal(exact.decision.action, 'SKIP_LOCATION');
    assert.equal(exact.matched_official_job?.canonical_apply_url, 'https://jobs.example.org/apply/123');
    const sameDay = await verify({ ...base, official_page_html: html('2026-12-17T20:00:00-08:00') });
    assert.equal(sameDay.decision.action, 'VERIFY_ROLE');
    assert.ok(sameDay.drift_flags.includes('APPLICATION_DEADLINE_UNCERTAIN'));
  });

  it('keeps generic Remote, international customers and workweek lengths out of eligibility rules', async () => {
    const out = await verify({ applicant_country: 'US', claimed_remote_scope: 'remote_worldwide',
      official_jobs_snapshot: [{ ...role, location: 'Remote', description_text: 'We have clients in Canada and India. Work 4 days per week.' }] });
    assert.equal(out.remote_boundaries.work_mode, 'UNSPECIFIED');
    assert.equal(out.remote_boundaries.hybrid_days_per_week, null);
    assert.deepEqual(out.remote_boundaries.allowed_countries, []);
    assert.equal(out.decision.action, 'VERIFY_ELIGIBILITY');
    assert.equal(out.decision.location_fit, 'UNKNOWN');
    const excluded = await verify({ applicant_us_state: 'co', official_jobs_snapshot: [{
      ...role, location: 'Remote - US', description_text: 'Eligible states: California, Washington. Excluding Colorado and NY. Overlap UTC+05:30.',
    }] });
    assert.deepEqual(excluded.remote_boundaries.allowed_us_states, ['CA', 'WA']);
    assert.deepEqual(excluded.remote_boundaries.excluded_us_states, ['CO', 'NY']);
    assert.deepEqual(excluded.remote_boundaries.timezone_constraints, ['UTC+05:30']);
    assert.equal(excluded.decision.action, 'SKIP_LOCATION');
  });

  it('treats posting presence and work eligibility as different questions', async () => {
    const out = await verify(JOB_BOARD_VERIFY_SEO_METADATA.inputExample);
    assert.equal(out.decision.as_of_date, '2026-12-19');
    assert.equal(out.listing_status, 'ACTIVE_CONFIRMED');
    assert.equal(out.verdict, 'ACTIVE_WITH_SCOPE_DRIFT');
    assert.equal(out.decision.location_fit, 'OUTSIDE_LISTED_AREA');
    assert.equal(out.decision.action, 'SKIP_LOCATION');
    assert.ok(Buffer.byteLength(JSON.stringify(out)) <= 3072);
    const within = await verify({ ...JOB_BOARD_VERIFY_SEO_METADATA.inputExample, applicant_us_state: 'NY' });
    assert.equal(within.decision.location_fit, 'WITHIN_LISTED_AREA');
    assert.equal(within.decision.action, 'VERIFY_ELIGIBILITY');
  });

  it('distinguishes a country code from a state and recognizes explicit hiring exclusions', async () => {
    const country = await verify({ applicant_country: 'US', official_page_html: ld({
      '@type': 'JobPosting', title: role.title, jobLocationType: 'TELECOMMUTE',
      applicantLocationRequirements: { '@type': 'Country', name: 'CA' },
    }) });
    assert.deepEqual(country.remote_boundaries.allowed_countries, ['CA']);
    assert.deepEqual(country.remote_boundaries.allowed_us_states, []);
    assert.equal(country.decision.action, 'SKIP_LOCATION');
    const state = await verify({ applicant_us_state: 'TX', official_page_html: ld({
      '@type': 'JobPosting', title: role.title, jobLocationType: 'TELECOMMUTE',
      applicantLocationRequirements: { '@type': 'State', name: 'California' },
    }) });
    assert.deepEqual(state.remote_boundaries.allowed_us_states, ['CA']);
    assert.equal(state.decision.action, 'SKIP_LOCATION');
    const exclusions = await verify({ applicant_us_state: 'TX', official_jobs_snapshot: [{
      ...role, location: 'Remote - US', description_text: 'We do not hire in Texas or California.',
    }] });
    assert.deepEqual(exclusions.remote_boundaries.excluded_us_states, ['TX', 'CA']);
    const international = await verify({ applicant_country: 'PT', official_jobs_snapshot: [{
      ...role, location: 'Remote', description_text: 'Remote applicants can join us from Taiwan or Portugal.',
    }] });
    assert.deepEqual(international.remote_boundaries.allowed_countries, ['PT', 'TW']);
    assert.equal(international.decision.location_fit, 'WITHIN_LISTED_AREA');
  });

  it('does not claim absence on paginated, clipped or malformed ATS responses', async () => {
    for (const [provider, payload] of [
      ['smartrecruiters', { totalFound: 101, content: [{ name: 'Designer', id: '3' }] }],
      ['greenhouse', { jobs: [{ title: 'Designer' }], meta: { total: 2 } }],
      ['lever', []],
      ['lever', Array.from({ length: 201 }, (_, i) => ({ text: i === 200 ? role.title : 'Designer' }))],
    ] as const) {
      const service = new JobBoardVerifyService({ fetcher: async url => response(url, payload) });
      const out = await verify({ ats_board_token: 'acme', ats_provider: provider }, service);
      assert.equal(out.meta.board_complete, false);
      assert.equal(out.decision.action, 'CHECK_SOURCE');
    }
    for (const payload of [{ error: 'bad' }, { jobs: [null] }]) {
      const service = new JobBoardVerifyService({ fetcher: async url => response(url, payload) });
      await assert.rejects(verify({ ats_provider: 'greenhouse', ats_board_token: 'acme' }, service), { httpStatus: 503 });
    }
  });

  it('retains every changed posting by complete row or input indexes under the 12 KiB response limit', async () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ title: 'Engineer', job_id: 'old-' + i, location: '旧'.repeat(240) }));
    const next = rows.map((r, i) => ({ ...r, job_id: 'new-' + i, location: '新'.repeat(240) })).reverse();
    const input = { official_board_complete: true, official_jobs_snapshot: next,
      previous_board: { same_employer_and_scope: true, complete: true, jobs: rows,
        reissued: rows.map((r, i) => ({ previous_id: r.job_id, current_id: 'new-' + i })) } };
    assert.ok(Buffer.byteLength(JSON.stringify(input)) <= 192 * 1024);
    const out = await verify(input);
    const changes = BoardChangesSchema.parse(out.board_changes);
    assert.equal(changes.status, 'COMPARABLE');
    assert.equal(changes.net_postings, 0);
    assert.ok(changes.omitted_location_changes);
    assert.equal(changes.omitted_location_changes, changes.omitted_location_change_indexes?.length);
    assert.equal(changes.location_changes.length + changes.omitted_location_changes, rows.length);
    for (const [before, after] of changes.omitted_location_change_indexes!) {
      assert.equal(next[after]!.job_id, 'new-' + before);
    }
    assert.ok(Buffer.byteLength(JSON.stringify(out)) <= 12 * 1024);
  });

  it('enriches only the selected Greenhouse posting and caches public evidence separately from applicant fit', async () => {
    const cache = new BoundedTtlCache<CachedAtsBoard>({ maxEntries: 4, defaultTtlMs: 60_000 });
    const calls: string[] = [];
    const service = new JobBoardVerifyService({ cache, fetcher: async url => {
      calls.push(url);
      const base = { id: 123, title: role.title, location: { name: 'Remote - US' }, absolute_url: role.apply_url };
      return response(url, url.endsWith('/123') ? { ...base, content: '&lt;p&gt;Eligible states: CA, NY. Excluding CO.&lt;/p&gt;' }
        : { jobs: [base, { title: 'Design Manager', id: 2 }], meta: { total: 2 } });
    } });
    const query = { ats_provider: 'greenhouse', ats_board_token: 'acme' };
    const a = await verify({ ...query, applicant_us_state: 'CO' }, service);
    const b = await verify({ ...query, applicant_us_state: 'NY' }, service);
    assert.equal(a.decision.action, 'SKIP_LOCATION');
    assert.equal(b.decision.location_fit, 'WITHIN_LISTED_AREA');
    assert.equal(b.meta.cache_hit, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[1], 'https://boards-api.greenhouse.io/v1/boards/acme/jobs/123');
  });

  it('ignores a SmartRecruiters ref URL and only uses the public official detail link', async () => {
    const calls: string[] = [];
    const service = new JobBoardVerifyService({ fetcher: async url => {
      calls.push(url);
      const row = { id: '123', name: role.title, location: { remote: true, country: 'pl' }, visibility: 'PUBLIC' };
      return response(url, url.endsWith('/123') ? { ...row, active: true, applyUrl: 'https://jobs.smartrecruiters.com/acme/123-role' }
        : { totalFound: 1, offset: 0, content: [{ ...row, ref: 'https://attacker.example/redirect' }] });
    } });
    const out = await verify({ ats_provider: 'smartrecruiters', ats_board_token: 'acme', applicant_country: 'US' }, service);
    assert.equal(out.decision.action, 'SKIP_LOCATION');
    assert.equal(out.matched_official_job?.canonical_apply_url, 'https://jobs.smartrecruiters.com/acme/123-role');
    assert.deepEqual(calls, ['https://api.smartrecruiters.com/v1/companies/acme/postings?limit=100',
      'https://api.smartrecruiters.com/v1/companies/acme/postings/123']);
  });

  it('recovers an identified posting beyond the first page with one detail lookup', async () => {
    const calls: string[] = [];
    const service = new JobBoardVerifyService({ fetcher: async url => {
      calls.push(url);
      return response(url, url.endsWith('/123') ?
        { id: '123', name: role.title, active: true, visibility: 'PUBLIC', applyUrl: 'https://jobs.smartrecruiters.com/acme/123-role' } :
        { totalFound: 210, offset: 0, content: [{ id: '321', name: 'Designer' }] });
    } });
    const out = await verify({ ats_provider: 'smartrecruiters', ats_board_token: 'acme', claimed_job_id: '123' }, service);
    assert.equal(out.meta.board_complete, false);
    assert.equal(out.decision.match_basis, 'JOB_ID');
    assert.equal(out.decision.action, 'USE_OFFICIAL_LINK');
    assert.equal(calls.length, 2);
  });

  it('uses the actual matched ATS in auto mode, and abstains on conflicting boards or partial failure', async () => {
    const run = (multiple: boolean) => new JobBoardVerifyService({ fetcher: async url => {
      if (url.includes('lever.co')) return response(url, [{ text: role.title, workplaceType: 'hybrid',
        categories: { location: 'London' }, applyUrl: 'https://jobs.lever.co/acme/123/apply', additionalPlain: '3 days/week' }]);
      if (url.includes('ashbyhq')) return response(url, { jobs: [{ title: role.title, isListed: multiple, workplaceType: 'Remote' }] });
      return response(url, {}, 404);
    } });
    const out = await verify({ ats_board_token: 'acme', claimed_remote_scope: 'remote_country' }, run(false));
    assert.equal(out.meta.verification_source, 'lever_api');
    assert.equal(out.remote_boundaries.work_mode, 'HYBRID');
    assert.equal(out.remote_boundaries.hybrid_days_per_week, 3);
    assert.equal(out.verdict, 'ACTIVE_WITH_SCOPE_DRIFT');
    const ambiguous = await verify({ ats_board_token: 'acme' }, run(true));
    assert.equal(ambiguous.listing_status, 'UNCONFIRMED');
    assert.ok(ambiguous.drift_flags.includes('MULTIPLE_ATS_BOARDS'));
    const broken = new JobBoardVerifyService({ fetcher: async url => response(url, {}, url.includes('lever.co') ? 503 : 404) });
    await assert.rejects(verify({ ats_board_token: 'acme' }, broken), { httpStatus: 503 });
  });
});

describe('#18 Venue date, time, calendar and schedule evidence', () => {
  it('rejects nonexistent dates, zones, durations without arrival and conflicting notices', () => {
    for (const data of [{ target_date: '2026-02-30' }, { target_time: '24:00' }, { time_zone: 'Area/Fake' },
      { visit_minutes: 30 }, { subdivision_code: 'GB-ENG' }, { known_holidays: [{ date: '2025-02-29', name: 'No' }] },
      { official_special_hours: '10:00-16:00', holiday_override_status: 'confirmed_closed' }]) {
      assert.equal(LocalHoursHolidayInputSchema.safeParse({ ...day, official_hours: { fri: 'closed' }, ...data }).success, false);
    }
    assert.equal(normalizeHoursWindow('13 PM - 17 PM'), null);
    assert.equal(normalizeHoursWindow('9 am – 12 pm; 1pm - 5pm'), '09:00-12:00,13:00-17:00');
    assert.equal(normalizeHoursWindow('00:00-00:00'), 'closed');
    assert.equal(normalizeHoursWindow('24/7'), '00:00-24:00');
  });

  it('abstains on missing weekdays, unknown hours, map-only closures and conflicting sources', async () => {
    for (const data of [{ official_hours: { wed: '09:00-18:00' } }, { map_hours: { fri: 'closed' } },
      { official_hours: { fri: 'By appointment' } }, { country_code: 'BR', official_hours: { fri: '10:00-18:00' } }]) {
      const out = await visit(data);
      assert.equal(out.verdict, 'INSUFFICIENT_EVIDENCE');
      assert.equal(out.decision.status, 'UNKNOWN');
      assert.equal(out.decision.windows, null);
    }
    const conflict = await visit({ official_hours: { fri: '10:00-17:00' }, map_hours: { fri: 'closed' }, target_time: '13:00' });
    assert.equal(conflict.verdict, 'SCHEDULE_CONFLICT_DETECTED');
    assert.equal(conflict.decision.action, 'CALL_FIRST');
  });

  it('requires a continuous window and offers a later same-day opening after lunch', async () => {
    const base = { official_hours: { fri: '09:00-12:00,13:00-18:00' }, visit_minutes: 30 };
    const short = await visit({ ...base, target_time: '11:45' });
    assert.equal(short.decision.status, 'TOO_SHORT');
    assert.equal(short.decision.action, 'CHANGE_TIME');
    assert.equal(short.decision.remaining_minutes, 15);
    assert.equal(short.decision.next_window, '13:00-18:00');
    assert.equal((await visit({ ...base, target_time: '12:00' })).decision.status, 'OUTSIDE_WINDOW');
    assert.equal((await visit({ ...base, target_time: '13:00' })).decision.status, 'IN_WINDOW');
    assert.equal((await visit({ ...base, target_time: '17:30' })).decision.action, 'PLAN_VISIT');
    assert.equal((await visit({ ...base, target_time: '17:31' })).decision.action, 'DO_NOT_VISIT');
  });

  it('carries prior overnight shifts into a closed weekday, with a date-specific closure taking precedence', async () => {
    const base = { official_hours: { thu: '20:00-02:00', fri: 'closed' }, target_time: '01:15', visit_minutes: 45 };
    const overnight = await visit(base);
    assert.deepEqual(overnight.decision.windows, ['00:00-02:00']);
    assert.equal(overnight.decision.remaining_minutes, 45);
    assert.equal(overnight.decision.action, 'PLAN_VISIT');
    assert.equal((await visit({ ...base, target_time: '02:00' })).decision.action, 'DO_NOT_VISIT');
    const closure = await visit({ ...base, official_special_hours: 'closed' });
    assert.equal(closure.verdict, 'CLOSED_ON_TARGET_DATE');
    assert.deepEqual(closure.decision.windows, []);
    const unknownTomorrow = await visit({ official_hours: { fri: '22:00-04:00' }, target_time: '23:40', visit_minutes: 60 });
    assert.ok(unknownTomorrow.decision.reasons.includes('CHECK_NEXT_DATE'));
    assert.equal(unknownTomorrow.decision.action, 'CALL_FIRST');
    const december26 = await visit({ target_date: '2026-12-26', target_time: '01:00',
      official_hours: { fri: '21:00-03:00', sat: 'closed' } });
    assert.equal(december26.decision.action, 'CALL_FIRST');
    assert.ok(december26.flags.includes('PREVIOUS_HOLIDAY_CARRY_UNCONFIRMED'));
  });

  it('recognizes DST gaps, folds and elapsed time across a transition', async () => {
    const base = { time_zone: 'America/New_York', target_date: '2026-03-08', official_hours: { sun: '00:00-03:30' } };
    const skipped = await visit({ ...base, target_time: '02:15' });
    assert.ok(skipped.decision.reasons.includes('NONEXISTENT_LOCAL_TIME'));
    const repeated = await visit({ ...base, target_date: '2026-11-01', target_time: '01:30' });
    assert.ok(repeated.decision.reasons.includes('AMBIGUOUS_LOCAL_TIME'));
    const shorter = await visit({ ...base, target_time: '01:30', visit_minutes: 61 });
    assert.equal(shorter.decision.remaining_minutes, 60);
    assert.equal(shorter.decision.status, 'TOO_SHORT');
  });

  it('preserves split JSON-LD hours, respects exception dates and avoids combining different branches', async () => {
    const store = { '@type': 'Pharmacy', name: day.business_name, openingHoursSpecification: [
      { dayOfWeek: 'https://schema.org/Friday', opens: '09:00:00', closes: '12:00:00' },
      { dayOfWeek: ['Friday'], opens: '13:00', closes: '17:00' }],
      specialOpeningHoursSpecification: [{ validFrom: '2026-12-25', validThrough: '2026-12-25', opens: '00:00', closes: '00:00' }] };
    const html = ld({ '@graph': [store, { name: 'Downtown', openingHours: 'Mo-Fr 10:00-20:00' }] });
    const normal = await visit({ official_page_html: html, target_time: '10:00' });
    assert.deepEqual(normal.decision.windows, ['09:00-12:00', '13:00-17:00']);
    const special = await visit({ official_page_html: html, target_date: '2026-12-25' });
    assert.equal(special.target_date_check.holiday_override_status, 'confirmed_closed');
    assert.equal(special.decision.action, 'DO_NOT_VISIT');
    const ambiguous = await visit({ official_page_html: html, business_name: 'Unspecified' });
    assert.equal(ambiguous.decision.status, 'UNKNOWN');
    assert.ok(ambiguous.flags.includes('AMBIGUOUS_BRANCH'));
    const shorthand = await visit({ official_page_html: ld({ openingHours: ['Mo-Fr 09:00-17:00', 'Sa 10:00-16:00'] }) });
    assert.equal(shorthand.target_date_check.official_window, '09:00-17:00');
  });

  it('keeps regular holiday closures uncertain and applies only explicit merchant hours', async () => {
    const base = { target_date: '2026-12-25', official_hours: { fri: 'closed' }, target_time: '12:00' };
    const regular = await visit(base);
    assert.equal(regular.verdict, 'HOLIDAY_VERIFICATION_REQUIRED');
    assert.equal(regular.decision.action, 'CALL_FIRST');
    const notice = await visit({ ...base, holiday_override_status: 'confirmed_open_special' });
    assert.equal(notice.decision.windows, null);
    const special = await visit({ ...base, official_special_hours: '10:00-13:00' });
    assert.equal(special.decision.status, 'IN_WINDOW');
    assert.equal(special.summary.holiday_risk, false);
    assert.match(lookupBuiltinHoliday('US', '2026-07-03') ?? '', /Independence Day/);
    assert.match(lookupBuiltinHoliday('US', '2021-12-31') ?? '', /New Year/);
    const example = await visit(LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample);
    assert.equal(example.decision.action, 'CALL_FIRST');
    assert.ok(Buffer.byteLength(JSON.stringify(example)) <= 3072);
  });

  it('separates regional public holidays, optional dates and missing regions across shared calendar cache hits', async () => {
    let calls = 0;
    const holidayCache = new BoundedTtlCache<Record<string, string>>({ maxEntries: 4, defaultTtlMs: 60_000 });
    const service = new LocalHoursHolidayService({ holidayCache, fetcher: async url => {
      calls++;
      return response(url, [
        { date: '2026-04-03', name: 'Good Friday', countryCode: 'US', global: false, counties: ['US-CT'], types: ['Public'] },
        { date: '2026-04-03', name: 'Good Friday', countryCode: 'US', global: false, counties: ['US-TX'], types: ['Optional'] },
      ]);
    } });
    const base = { target_date: '2026-04-03', use_live_holiday_api: true, official_hours: { fri: '09:00-17:00' } };
    const ct = await visit({ ...base, subdivision_code: 'US-CT' }, service);
    const tx = await visit({ ...base, subdivision_code: 'US-TX' }, service);
    const unknown = await visit(base, service);
    assert.equal(calls, 1);
    assert.equal(ct.target_date_check.is_public_holiday, true);
    assert.equal(tx.meta.cache_hit, true);
    assert.equal(tx.target_date_check.is_public_holiday, false);
    assert.equal(unknown.decision.calendar_coverage, 'REGION_REQUIRED');
    assert.equal(unknown.decision.action, 'CALL_FIRST');
  });

  it('rejects unreadable, partial, wrong-country and malformed live data before issuing a chargeable verdict', async () => {
    for (const payload of [[], {}, [{ date: '2026-02-30', name: 'Invalid' }], [{ date: '2026-12-18', countryCode: 'DK', name: 'Wrong' }]]) {
      const service = new LocalHoursHolidayService({ fetcher: async url => response(url, payload) });
      await assert.rejects(visit({ official_hours: { fri: 'closed' }, use_live_holiday_api: true }, service), { httpStatus: 503 });
    }
    const partial = new LocalHoursHolidayService({ fetcher: async url => ({ ...response(url, {}), truncated: true }) });
    await assert.rejects(visit({ official_url: 'https://venue.example.org' }, partial), { httpStatus: 503 });
    await assert.rejects(visit({ official_url: 'http://localhost:8080' }), { httpStatus: 400 });
  });

  it('retains all branch actions and resolvable alert references within the 8 KiB output limit', async () => {
    const week = (hours: string) => Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(k => [k, hours]));
    const official = '0-1,2-3,4-5,6-7,8-9,10-11,12-13,14-15';
    const map = '1-2,3-4,5-6,7-8,9-10,11-12,13-14,15-16';
    for (const char of ['中', String.fromCharCode(1)]) {
      const input = {
        official_hours: week(official), map_hours: week(map), official_special_hours: official,
        target_time: '08:00', visit_minutes: 30, time_zone: 'America/Argentina/ComodRivadavia',
        known_holidays: [{ date: day.target_date, name: char.repeat(120) }],
        branches: Array.from({ length: 8 }, (_, i) => ({ branch_id: String(i) + char.repeat(47),
          official_hours: week(official), map_hours: week(map) })),
        dispatch: { carrier_status: 'RUNNING', ready_at: '2026-12-18T10:00:00Z', cutoff_local: '21:00',
          nws_alerts: Array.from({ length: 10 }, (_, i) => ({ event: String(i) + char.repeat(99),
            effective: '2026-12-17T00:00:00Z', ends: '2026-12-21T00:00:00Z', covers_warehouse: i !== 1 })) },
      };
      const out = await visit(input);
      assert.ok(Buffer.byteLength(JSON.stringify(out)) <= 8192);
      const branches = BranchChecksSchema.parse(out.branch_checks);
      const dispatch = DispatchCheckSchema.parse(out.dispatch_check);
      assert.equal(branches.length, 8);
      assert.ok(branches.every(b => b.action === 'REVIEW_MAP' && (b.windows_omitted || (b.map && b.official))));
      assert.equal(dispatch.action, 'REVIEW_WEATHER');
      const extra = dispatch.omitted_alert_indexes?.map(index => input.dispatch.nws_alerts[index]!.event) ?? [];
      assert.deepEqual([...dispatch.alerts, ...extra], input.dispatch.nws_alerts.filter(a => a.covers_warehouse).map(a => a.event));
    }
  });
});

describe('#18 Source-specific live calendars and makeup workdays', () => {
  const schedule = { mon: '09:00-18:00', tue: '09:00-18:00', wed: '09:00-18:00', thu: '09:00-18:00',
    fri: '09:00-18:00', sat: 'closed', sun: 'closed' };
  const live = { use_live_holiday_api: true, official_hours: schedule, target_time: '11:00' };
  const cnNotice = [
    '国务院办公厅关于2026年部分节假日安排的通知', '国办发明电〔2025〕7号',
    '一、元旦：1月1日（周四）至3日（周六）放假调休，共3天。1月4日（周日）上班。',
    '二、春节：2月15日（农历腊月二十八、周日）至23日（农历正月初七、周一）放假调休，共9天。2月14日（周六）、2月28日（周六）上班。',
    '三、清明节：4月4日（周六）至6日（周一）放假，共3天。',
    '四、劳动节：5月1日（周五）至5日（周二）放假调休，共5天。5月9日（周六）上班。',
    '五、端午节：6月19日（周五）至21日（周日）放假，共3天。',
    '六、中秋节：9月25日（周五）至27日（周日）放假，共3天。',
    '七、国庆节：10月1日（周四）至7日（周三）放假调休，共7天。9月20日（周日）、10月10日（周六）上班。',
    '鼓励单位和个人',
  ].map(text => '<p>' + text + '</p>').join('');
  const opmRows = [
    ['Thursday, January 01', 'New Year’s Day'], ['Monday, January 19', 'Birthday of Martin Luther King, Jr.'],
    ['Monday, February 16', 'Washington’s Birthday'], ['Monday, May 25', 'Memorial Day'],
    ['Friday, June 19', 'Juneteenth National Independence Day'], ['Friday, July 03 <span>**</span>', 'Independence Day'],
    ['Monday, September 07', 'Labor Day'], ['Monday, October 12', 'Columbus Day'],
    ['Wednesday, November 11', 'Veterans Day'], ['Thursday, November 26', 'Thanksgiving Day'], ['Friday, December 25', 'Christmas Day'],
  ];
  const usBody = '<table><caption>2026 Holiday Schedule</caption>' +
    opmRows.map(([when, label]) => '<tr><td>' + when + '</td><td>' + label + '</td></tr>').join('') + '</table>';
  const ukBody = () => {
    const common = [
      ['01-01', 'New Year’s Day'], ['04-03', 'Good Friday'], ['05-04', 'Early May bank holiday'],
      ['05-25', 'Spring bank holiday'], ['12-25', 'Christmas Day'], ['12-28', 'Boxing Day'],
    ];
    const summer = ['08-31', 'Summer bank holiday'];
    const easter = ['04-06', 'Easter Monday'];
    const events = (division: string, extra: string[][]) => ({
      division, events: [...common, ...extra].map(([date, title]) => ({ date: '2026-' + date, title })),
    });
    return {
      'england-and-wales': events('england-and-wales', [easter, summer]),
      scotland: events('scotland', [['01-02', '2nd January'], ['06-15', 'World Cup bank holiday'],
        ['08-03', 'Summer bank holiday'], ['11-30', 'St Andrew’s Day']]),
      'northern-ireland': events('northern-ireland', [easter, summer, ['03-17', 'St Patrick’s Day'], ['07-13', 'Battle of the Boyne']]),
    };
  };
  const htmlResponse = (url: string, bodyText: string) => ({ ...response(url, {}), bodyText, contentType: 'text/html' });

  it('carries both State Council notices offline, separating all off-day periods from makeup workdays', async () => {
    for (const [year, count, makeup] of [
      [2026, 33, ['01-04', '02-14', '02-28', '05-09', '09-20', '10-10']],
      [2027, 29, ['01-31', '02-14', '05-08', '09-26', '10-09']],
    ] as const) {
      let total = 0;
      for (let date = Date.UTC(year, 0, 1); date < Date.UTC(year + 1, 0, 1); date += 86_400_000) {
        if (lookupBuiltinHoliday('CN', new Date(date).toISOString().slice(0, 10))) total++;
      }
      assert.equal(total, count);
      for (const md of makeup) {
        const out = await visit({ country_code: 'CN', target_date: year + '-' + md, official_hours: schedule });
        assert.equal(out.meta.holiday_source, 'builtin_calendar');
        assert.match(out.meta.calendar_url!, /^https:\/\/www\.gov\.cn\//);
        assert.equal(out.decision.calendar_coverage, 'CN_NATIONAL_SCHEDULE');
        assert.equal(out.decision.action, 'CALL_FIRST');
        assert.equal(out.verdict, 'INSUFFICIENT_EVIDENCE');
        assert.equal(out.target_date_check.is_public_holiday, false);
        assert.equal(out.target_date_check.holiday_name, null);
        assert.equal(out.target_date_check.is_makeup_workday, true);
        assert.equal(out.summary.holiday_risk, false);
      }
    }
    assert.equal(lookupBuiltinHoliday('CN', '2027-02-13'), '春节');
    assert.equal(lookupBuiltinHoliday('CN', '2027-06-09'), '端午节');
    assert.equal(lookupBuiltinHoliday('CN', '2027-06-10'), null);
    const special = await visit({ country_code: 'CN', target_date: '2027-01-31', official_hours: schedule,
      official_special_hours: '10:00-16:00', target_time: '11:30' });
    assert.equal(special.decision.action, 'PLAN_VISIT');
    assert.equal(special.target_date_check.is_makeup_workday, true);
    const closure = await visit({ country_code: 'CN', target_date: '2027-01-31', holiday_override_status: 'confirmed_closed' });
    assert.equal(closure.decision.action, 'DO_NOT_VISIT');
    assert.equal(closure.target_date_check.is_public_holiday, false);
  });

  it('checks the annual Chinese notice live and refuses a revised, missing or partial year', async () => {
    const query = { ...live, country_code: 'CN', target_date: '2026-02-17' };
    const service = new LocalHoursHolidayService({ officialCalendarFetcher: async url => {
      assert.equal(url, 'https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm');
      return htmlResponse(url, cnNotice);
    } });
    const out = await visit(query, service);
    assert.equal(out.meta.holiday_source, 'live_cn_gov');
    assert.equal(out.target_date_check.holiday_name, '春节');
    assert.equal(out.decision.action, 'CALL_FIRST');
    const closed = await visit({ ...query, official_special_hours: 'closed' }, service);
    assert.equal(closed.decision.action, 'DO_NOT_VISIT');
    for (const invalid of [cnNotice.replace('至23日', '至22日'), cnNotice.replace('1月4日', '1月5日'), '<p>2026 假期</p>']) {
      const changed = new LocalHoursHolidayService({ officialCalendarFetcher: async url => htmlResponse(url, invalid) });
      await assert.rejects(visit(query, changed), { httpStatus: 503 });
    }
    await assert.rejects(visit({ ...query, target_date: '2029-02-18' }, service), { httpStatus: 503 });
  });

  it('selects the correct GOV.UK division and abstains on region-specific dates without a division', async () => {
    let calls = 0;
    const holidayCache = new BoundedTtlCache<Record<string, string>>({ maxEntries: 4, defaultTtlMs: 60_000 });
    const service = new LocalHoursHolidayService({ holidayCache, officialCalendarFetcher: async url => {
      calls++;
      assert.equal(url, 'https://www.gov.uk/bank-holidays.json');
      return response(url, ukBody());
    } });
    const query = { ...live, country_code: 'GB', target_date: '2026-06-15' };
    const scotland = await visit({ ...query, subdivision_code: 'GB-SCT' }, service);
    const wales = await visit({ ...query, subdivision_code: 'GB-WLS' }, service);
    const unknown = await visit(query, service);
    const shared = await visit({ ...query, target_date: '2026-12-25' }, service);
    assert.equal(calls, 1);
    assert.equal(scotland.meta.holiday_source, 'live_uk_gov');
    assert.equal(scotland.meta.calendar_attribution,
      'Contains public sector information licensed under the Open Government Licence v3.0. https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/');
    assert.equal(wales.meta.calendar_attribution, scotland.meta.calendar_attribution);
    assert.equal(scotland.target_date_check.holiday_name, 'World Cup bank holiday');
    assert.equal(scotland.decision.calendar_coverage, 'UK_BANK_DIVISION');
    assert.equal(wales.meta.cache_hit, true);
    assert.equal(wales.decision.action, 'PLAN_VISIT');
    assert.equal(unknown.decision.calendar_coverage, 'REGION_REQUIRED');
    assert.equal(unknown.decision.action, 'CALL_FIRST');
    assert.equal(shared.decision.calendar_coverage, 'UK_COMMON_DATES');
    assert.equal(shared.target_date_check.holiday_name, 'Christmas Day');
  });

  it('marks OPM dates as US federal only and never reuses a licensed regional source as a federal response', async () => {
    const holidayCache = new BoundedTtlCache<Record<string, string>>({ maxEntries: 4, defaultTtlMs: 60_000 });
    const query = { ...live, country_code: 'US', target_date: '2026-04-03', subdivision_code: 'US-CT' };
    const partner = new LocalHoursHolidayService({ holidayCache, fetcher: async url => response(url, [
      { date: '2026-04-03', name: 'Good Friday', nationalHoliday: false, subdivisionCodes: ['US-CT'], holidayTypes: ['Public'] },
      { date: '2026-04-03', name: 'Good Friday', nationalHoliday: false, subdivisionCodes: ['US-TX'], holidayTypes: ['Optional'] },
    ]) });
    assert.equal((await visit(query, partner)).target_date_check.holiday_name, 'Good Friday');
    assert.equal((await visit({ ...query, subdivision_code: 'US-TX' }, partner)).target_date_check.holiday_name, null);
    assert.equal((await visit({ ...query, subdivision_code: undefined }, partner)).decision.calendar_coverage, 'REGION_REQUIRED');
    const federal = new LocalHoursHolidayService({ holidayCache, officialCalendarFetcher: async url => {
      assert.equal(url, 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/');
      return htmlResponse(url, usBody);
    } });
    const state = await visit(query, federal);
    assert.equal(state.meta.holiday_source, 'live_us_opm');
    assert.equal(state.meta.calendar_attribution, undefined);
    assert.equal(state.meta.cache_hit, false);
    assert.equal(state.target_date_check.holiday_name, null);
    assert.equal(state.decision.calendar_coverage, 'US_FEDERAL_ONLY');
    assert.equal(state.decision.action, 'CALL_FIRST');
    assert.ok(state.flags.includes('STATE_AND_LOCAL_HOLIDAYS_NOT_CHECKED'));
    const observed = await visit({ ...query, target_date: '2026-07-03' }, federal);
    assert.equal(observed.target_date_check.holiday_name, 'Independence Day (observed)');
    const statutory = await visit({ ...query, target_date: '2026-07-04' }, federal);
    assert.equal(statutory.target_date_check.holiday_name, 'Independence Day');
  });

  it('rejects changed origins, partial federal schedules, missing divisions and truncated bulletins', async () => {
    const badUk = ukBody();
    badUk.scotland.events = [];
    for (const [country, result] of [
      ['US', htmlResponse('https://elsewhere.example/federal', usBody)],
      ['GB', response('https://elsewhere.example/calendar', ukBody())],
      ['US', htmlResponse('https://www.opm.gov/', usBody.replace('December 25', 'December 31'))],
      ['GB', response('https://www.gov.uk/', badUk)],
      ['CN', { ...htmlResponse('https://www.gov.cn/', cnNotice), truncated: true }],
    ] as const) {
      const service = new LocalHoursHolidayService({ officialCalendarFetcher: async () => result });
      await assert.rejects(visit({ ...live, country_code: country }, service), { httpStatus: 503 });
    }
  });

  it('checks commercial authorization before any lookup, including cached v4; explicit caller dates stay offline', async () => {
    const saved = process.env.INTEL_NAGER_SPONSORED;
    let calls = 0;
    const query = { ...live, country_code: 'CA', target_date: '2026-07-01' };
    const holidayCache = new BoundedTtlCache<Record<string, string>>({ maxEntries: 4, defaultTtlMs: 60_000 });
    const service = new LocalHoursHolidayService({ holidayCache, officialCalendarFetcher: async url => {
      calls++;
      assert.equal(url, 'https://nagerholidays.com/api/v4/Holidays/CA/2026');
      return response(url, [{ date: '2026-07-01', name: 'Canada Day', countryCode: 'CA', nationalHoliday: true,
        subdivisionCodes: null, holidayTypes: ['Public'] }]);
    } });
    try {
      delete process.env.INTEL_NAGER_SPONSORED;
      await assert.rejects(visit(query, service), { httpStatus: 503, message: /known_holidays/ });
      assert.equal(calls, 0);
      const explicit = await visit({ ...query, known_holidays: [{ date: '2026-07-01', name: 'Canada Day' }] }, service);
      assert.equal(explicit.meta.holiday_source, 'caller_list');
      process.env.INTEL_NAGER_SPONSORED = 'true';
      const active = await visit(query, service);
      assert.equal(active.meta.holiday_source, 'live_nager_api');
      assert.equal(active.target_date_check.holiday_name, 'Canada Day');
      delete process.env.INTEL_NAGER_SPONSORED;
      await assert.rejects(visit(query, service), { httpStatus: 503 });
      assert.equal(calls, 1);
    } finally {
      if (saved === undefined) delete process.env.INTEL_NAGER_SPONSORED;
      else process.env.INTEL_NAGER_SPONSORED = saved;
    }
  });
});
