import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { JobBoardVerifyDecisionSchema, LocalHoursHolidayDecisionSchema } from '../src/core/decision-schemas.js';
import { JobBoardVerifyInputSchema } from '../src/tools/job-board-verify/schema.js';
import { JobBoardVerifyService, type AtsBoardFetcher } from '../src/tools/job-board-verify/service.js';
import { LocalHoursHolidayInputSchema } from '../src/tools/local-hours-holiday-check/schema.js';
import { LocalHoursHolidayService } from '../src/tools/local-hours-holiday-check/service.js';

const ld = (data: unknown) => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
const offline: AtsBoardFetcher = async () => { throw new Error('Unexpected live request'); };
const json = (url: string, payload: unknown, status = 200) => ({
  ok: status === 200, status, finalUrl: url, contentType: 'application/json', bodyText: JSON.stringify(payload), truncated: false,
});
const role = { company_name: 'Acme', claimed_title: 'Platform Engineer' };
const posting = { id: 123, title: role.claimed_title, absolute_url: 'https://boards.greenhouse.io/acme/jobs/123' };
const store = { business_name: 'Museum', target_date: '2026-12-18' };
async function verify(data: Record<string, unknown>, fetcher = offline) {
  const input = JobBoardVerifyInputSchema.parse({ ...role, ...data });
  const { output, upstreamCostUsd, responseBytes } = await new JobBoardVerifyService({ fetcher }).verify(input);
  JobBoardVerifyDecisionSchema.parse(output);
  assert.equal(upstreamCostUsd, 0);
  assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
  assert.ok(responseBytes <= 3072);
  return output;
}
async function visit(data: Record<string, unknown>) {
  const input = LocalHoursHolidayInputSchema.parse({ ...store, ...data });
  const { output, upstreamCostUsd, responseBytes } = await new LocalHoursHolidayService({ fetcher: offline }).check(input);
  LocalHoursHolidayDecisionSchema.parse(output);
  assert.equal(upstreamCostUsd, 0);
  assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
  assert.ok(responseBytes <= 3072);
  return output;
}

describe('#14 Evidence for this posting and this work location', () => {
  const job = { '@type': 'JobPosting', title: role.claimed_title, url: posting.absolute_url,
    jobLocationType: 'TELECOMMUTE', jobLocation: { address: { addressCountry: 'US', addressLocality: 'Seattle' } } };
  it('uses explicit applicantLocationRequirements separately from the office address', async () => {
    const html = ld({ ...job, applicantLocationRequirements: [{ '@type': 'Country', name: 'CA' },
      { '@type': 'https://schema.org/Country', name: 'FI' }] });
    const us = await verify({ official_page_html: html, applicant_country: 'US' });
    assert.equal(us.decision.action, 'SKIP_LOCATION');
    assert.deepEqual(us.remote_boundaries.allowed_countries, ['CA', 'FI']);
    assert.deepEqual(us.remote_boundaries.allowed_us_states, []);
    assert.match(us.matched_official_job!.location!, /Seattle/);
    const fi = await verify({ official_page_html: html, applicant_country: 'FI' });
    assert.equal(fi.decision.location_fit, 'WITHIN_LISTED_AREA');
  });
  it('does not widen an incomplete, ambiguous or contradictory work-area list', async () => {
    const canada = { '@type': 'Country', name: 'Canada' };
    for (const extra of [
      { applicantLocationRequirements: [canada, { '@type': 'City', name: 'New York' }] },
      { applicantLocationRequirements: Array.from({ length: 16 }, () => canada) },
      { applicantLocationRequirements: canada, description: 'Must reside in the United States.' },
    ]) {
      const out = await verify({ official_page_html: ld({ ...job, ...extra }), applicant_country: 'US' });
      assert.equal(out.decision.action, 'VERIFY_ELIGIBILITY');
      assert.equal(out.decision.location_fit, 'UNKNOWN');
    }
  });
  it('a trusted posting URL and matching slug choose only that ATS and one public detail lookup', async () => {
    const urls: string[] = [];
    const out = await verify({ ats_board_token: 'acme', claimed_apply_url: posting.absolute_url + '?utm_source=feed' }, async url => {
      urls.push(url);
      if (url.endsWith('/123')) return json(url, { ...posting, content: 'Remote - US only' });
      if (url.includes('greenhouse')) return json(url, { jobs: [{ id: 999, title: 'Designer' }], meta: { total: 25 } });
      return json(url, {}, 404);
    });
    assert.deepEqual(urls, ['https://boards-api.greenhouse.io/v1/boards/acme/jobs',
      'https://boards-api.greenhouse.io/v1/boards/acme/jobs/123']);
    assert.equal(out.matched_official_job?.job_id, '123');
    assert.equal(out.meta.board_complete, false);
  });
  it('does not treat the same ID on two providers as proof of the same job', async () => {
    const out = await verify({ claimed_apply_url: posting.absolute_url, official_jobs_snapshot: [
      { job_id: '123', title: posting.title, apply_url: 'https://jobs.lever.co/acme/123/apply' },
    ] });
    assert.equal(out.listing_status, 'UNCONFIRMED');
    assert.equal(out.matched_official_job, null);
    assert.ok(out.drift_flags.includes('ATS_BOARD_MISMATCH'));
  });
  it('does not infer removal from continuation markers, offsets or repeated rows', async () => {
    const other = { id: 1, title: 'Designer' };
    for (const board of [
      { jobs: [other], meta: { has_more: true } }, { jobs: [other], next: 'p2' },
      { jobs: [other], pagination: { offset: 1 } }, { jobs: [other, other], meta: { total: 2 } },
    ]) {
      const out = await verify({ ats_provider: 'greenhouse', ats_board_token: 'acme' }, async url => json(url, board));
      assert.equal(out.meta.board_complete, false);
      assert.equal(out.decision.action, 'CHECK_SOURCE');
    }
  });
  it('does not silently substitute a different city on title alone', async () => {
    const input = { claimed_location: 'London', official_jobs_snapshot: [{ job_id: '123', title: posting.title,
      location: 'Berlin, Germany', apply_url: posting.absolute_url }] };
    const other = await verify(input);
    assert.equal(other.decision.action, 'VERIFY_ROLE');
    assert.equal(other.matched_official_job, null);
    assert.equal(other.closest_open_roles[0]?.location, 'Berlin, Germany');
    const same = await verify({ ...input, claimed_location: 'Berlin' });
    assert.equal(same.decision.action, 'USE_OFFICIAL_LINK');
  });
  it('does not report a unique title when other ATS reads fail, but accepts an explicit working provider', async () => {
    const fetcher: AtsBoardFetcher = async url => url.includes('lever.co')
      ? json(url, [{ id: '123', text: posting.title, applyUrl: 'https://jobs.lever.co/acme/123/apply' }])
      : json(url, {}, url.includes('greenhouse') ? 503 : 404);
    await assert.rejects(verify({ ats_board_token: 'acme' }, fetcher), { httpStatus: 503 });
    const known = await verify({ ats_provider: 'lever', ats_board_token: 'acme' }, fetcher);
    assert.equal(known.decision.action, 'USE_OFFICIAL_LINK');
  });
  it('does not overwrite a confirmed location with a conflicting detail record', async () => {
    const board = { jobs: [{ ...posting, location: { name: 'Remote - US' } }] };
    const detail = { ...posting, location: { name: 'Remote - Canada' }, content: 'Work remotely.' };
    const fetcher: AtsBoardFetcher = async url => json(url, url.endsWith('/123') ? detail : board);
    await assert.rejects(verify({ ats_provider: 'greenhouse', ats_board_token: 'acme', applicant_country: 'US' }, fetcher),
      { httpStatus: 503 });
  });
});

describe('#18 Reliable visit windows and elapsed-time plans', () => {
  it('does not borrow a seasonal overnight shift before it begins or lose it on its final night', async () => {
    const hours = (validFrom: string, validThrough: string) => ld({ openingHoursSpecification: [
      { dayOfWeek: 'Thursday', opens: '19:00', closes: '02:00', validFrom, validThrough },
      { dayOfWeek: 'Friday', opens: '10:00', closes: '17:00' },
    ] });
    const input = { target_time: '01:00', visit_minutes: 45 };
    const first = await visit({ ...input, official_page_html: hours('2026-12-18', '2027-01-31') });
    assert.equal(first.decision.action, 'CHANGE_TIME');
    assert.equal(first.decision.next_window, '10:00-17:00');
    const last = await visit({ ...input, official_page_html: hours('2026-11-01', '2026-12-17') });
    assert.equal(last.decision.action, 'PLAN_VISIT');
    assert.equal(last.decision.remaining_minutes, 60);
  });
  it('does not infer closure or opening from contradictory overnight exceptions', async () => {
    const notice = { validFrom: '2026-12-17', validThrough: '2026-12-17' };
    const input = { official_page_html: ld({ openingHours: 'Fr 10:00-17:00', specialOpeningHoursSpecification: [
      { ...notice, opens: '00:00', closes: '00:00' }, { ...notice, opens: '20:00', closes: '04:00' },
    ] }) };
    const early = await visit({ ...input, target_time: '02:00' });
    assert.equal(early.decision.action, 'CALL_FIRST');
    assert.equal(early.decision.status, 'UNKNOWN');
    const confirmed = await visit({ ...input, target_time: '02:00', official_special_hours: 'closed' });
    assert.equal(confirmed.decision.action, 'DO_NOT_VISIT');
  });
  it('withholds a plan when opening or closing is a skipped or doubled local time', async () => {
    const query = { time_zone: 'America/New_York', visit_minutes: 20 };
    for (const [target_date, target_time, sun] of [
      ['2026-03-08', '03:10', '02:30-05:00'], ['2026-11-01', '02:15', '01:30-05:00'],
      ['2026-03-08', '00:30', '02:30-05:00'], ['2026-11-01', '00:30', '01:30-05:00'],
    ]) {
      const out = await visit({ ...query, target_date, target_time, official_hours: { sun } });
      assert.equal(out.decision.action, 'CALL_FIRST');
      assert.ok(out.decision.reasons.includes('UNCERTAIN_CLOCK_TRANSITION'));
      assert.equal(out.decision.visit_plan, undefined);
    }
  });
  it('gives an executable arrival range after a lunch gap, without joining shifts', async () => {
    const hours = { fri: '09:00-12:00,13:00-17:00' };
    const input = { official_hours: hours, visit_minutes: 40 };
    const delayed = await visit({ ...input, target_time: '11:45' });
    assert.equal(delayed.decision.action, 'CHANGE_TIME');
    assert.deepEqual(delayed.decision.visit_plan, {
      start_local: '13:00', finish_local: '13:40', latest_start_local: '16:20', wait_minutes: 75, spare_minutes: 200,
    });
    const last = await visit({ ...input, target_time: '16:20' });
    assert.equal(last.decision.visit_plan?.spare_minutes, 0);
    assert.equal(last.decision.visit_plan?.finish_local, '17:00');
    const late = await visit({ ...input, target_time: '16:21' });
    assert.equal(late.decision.visit_plan, undefined);
    const unknown = await visit({ ...input, target_time: '16:20', map_hours: { fri: 'closed' } });
    assert.equal(unknown.decision.visit_plan, undefined);
  });
  it('uses elapsed minutes across DST, with absolute instants for unambiguous scheduling', async () => {
    const out = await visit({ time_zone: 'America/New_York', target_date: '2026-03-08', target_time: '01:30',
      official_hours: { sun: '00:00-04:00' }, visit_minutes: 60 });
    assert.deepEqual(out.decision.visit_plan, {
      start_local: '01:30', finish_local: '03:30', latest_start_local: '03:00', wait_minutes: 0, spare_minutes: 30,
      start_utc: '2026-03-08T06:30:00.000Z', finish_utc: '2026-03-08T07:30:00.000Z', latest_start_utc: '2026-03-08T07:00:00.000Z',
    });
  });
  it('handles a repeated clock, half-hour changes and midnight without extending into an unverified date', async () => {
    const ny = await visit({ time_zone: 'America/New_York', target_date: '2026-11-01', target_time: '00:30',
      official_hours: { sun: '00:00-03:00' }, visit_minutes: 105 });
    assert.equal(ny.decision.visit_plan?.finish_local, '01:15');
    assert.equal(ny.decision.visit_plan?.finish_utc, '2026-11-01T06:15:00.000Z');
    assert.equal(ny.decision.visit_plan?.latest_start_utc, '2026-11-01T06:15:00.000Z');
    const lordHowe = await visit({ time_zone: 'Australia/Lord_Howe', target_date: '2026-10-04', target_time: '01:45',
      official_hours: { sun: '00:00-04:00' }, visit_minutes: 30 });
    assert.equal(lordHowe.decision.visit_plan?.finish_local, '02:45');
    const closing = { time_zone: 'UTC', target_time: '23:15', official_hours: { fri: '22:00-04:00' } };
    const exact = await visit({ ...closing, visit_minutes: 45 });
    assert.equal(exact.decision.visit_plan?.finish_local, '24:00');
    assert.equal(exact.decision.visit_plan?.finish_utc, '2026-12-19T00:00:00.000Z');
    const overrun = await visit({ ...closing, visit_minutes: 46 });
    assert.equal(overrun.decision.visit_plan, undefined);
    assert.ok(overrun.decision.reasons.includes('CHECK_NEXT_DATE'));
  });
});
