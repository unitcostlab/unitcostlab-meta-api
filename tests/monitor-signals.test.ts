import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { z } from 'zod';
import { filings } from '../src/monitors/filings.js';
import { hiring } from '../src/monitors/hiring.js';
import type { MonitorDefinition } from '../src/monitors/types.js';

const hiringInput = (id = 'B009') => hiring.schema.parse(hiring.scenarios.find(s => s.id === id)!.input);
const filingInput = (id: string) => filings.schema.parse(filings.scenarios.find(s => s.id === id)!.input);
function hiringReport(input: unknown) {
  const result = hiring.analyze(hiring.schema.parse(input));
  return {
    result, additions: result.additions as Record<string, number>, trend: result.trend as Record<string, unknown>,
    after: result.after as Record<string, unknown> | null,
  };
}
function clock(input: unknown) {
  const result = filings.analyze(filings.schema.parse(input));
  return {
    result, stories: result.stories as Record<string, unknown>[],
    calendar: result.calendar as Record<string, unknown>,
  };
}

describe('Monitor snapshot contracts', () => {
  const products = [hiring, filings];
  function verifyScenarios<I extends z.ZodTypeAny>(p: MonitorDefinition<I>) {
    for (const scenario of p.scenarios) {
      const input = p.schema.parse(scenario.input);
      const before = structuredClone(input);
      const result = p.analyze(input);
      assert.deepEqual(input, before);
      assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
      const samples = [...input.samples].reverse();
      assert.deepEqual(p.analyze(p.schema.parse({ ...scenario.input, samples })), result);
    }
  }

  it('runs all five offline scenarios deterministically and leaves snapshots unchanged', () => {
    assert.deepEqual(products.map(p => [p.slug, p.credits, p.scenarios.map(s => s.id)]), [
      ['funded-hiring-velocity-monitor', 8, ['B009', 'B010']],
      ['sec-rumor-earnings-clock', 6, ['B067', 'B046', 'B098']],
    ]);
    verifyScenarios(hiring);
    verifyScenarios(filings);
  });

  it('requires 1–64 strict, timezone-aware snapshots, including strict nested evidence', () => {
    for (const p of products) {
      const input = p.scenarios[0]!.input;
      const row = (input.samples as Record<string, unknown>[])[0]!;
      assert.ok(p.schema.safeParse({ ...input, samples: Array(64).fill(row) }).success);
      assert.equal(p.schema.safeParse({ ...input, unexpected: true }).success, false);
      for (const samples of [[], Array(65).fill(row), [{ ...row, unexpected: true }],
        [{ ...row, observed_at: '2026-05-03T16:00:00' }], [{ ...row, observed_at: '2026-05-03T16:00:00+99:99' }]]) {
        assert.equal(p.schema.safeParse({ ...input, samples }).success, false);
      }
    }
    const job = hiringInput();
    assert.equal(hiring.schema.safeParse({ ...job, event: { ...job.event, person: 'omitted' } }).success, false);
    const sec = filingInput('B067');
    assert.equal(filings.schema.safeParse({ ...sec, samples: [{ ...sec.samples[0],
      news: [{ ...sec.samples[0]!.news[0], raw_body: 'omitted' }] }] }).success, false);
  });
});

describe('Async-2 hiring signals', () => {
  it('B009 compares the nearest complete baseline with the latest complete follow-up by stable ID', () => {
    const input = hiringInput();
    const first = input.samples[0]!;
    input.samples.push(
      { ...first, observed_at: '2026-05-01T18:00:00Z', job_ids: [] },
      { ...first, observed_at: '2026-05-03T16:00:00Z', job_ids: ['at-event'] },
      { ...first, observed_at: '2026-05-07T18:00:00Z', employer_domain: 'other.example', job_ids: [] },
    );
    const r = hiring.analyze(input);
    assert.equal(r.status, 'COMPARABLE');
    assert.deepEqual([r.added, r.removed, r.net_postings], [2, 1, 1]);
    assert.deepEqual(r.added_id_examples, ['R3', 'R4']);
    assert.deepEqual(r.removed_id_examples, ['R1']);
    assert.deepEqual(r.excluded, { other_employer: 2, other_region: 0, incomplete: 1, at_event: 1 });
    assert.equal(hiring.schema.safeParse({ ...input, samples: [{ ...first, job_ids: [''] }] }).success, false);
  });

  it('B010 requires the award UEI, contract number and performance region', () => {
    const input = hiringInput('B010');
    const result = hiring.analyze(input);
    assert.equal(result.net_postings, 1);
    assert.deepEqual(result.excluded, { other_employer: 1, other_region: 1, incomplete: 0, at_event: 0 });
    assert.equal(hiring.schema.safeParse({ ...input, event: { ...input.event, contract_id: '' } }).success, false);
    delete input.samples[1]!.uei;
    assert.equal(hiring.analyze(input).net_postings, null);
  });

  it('keeps an incomplete page distinct from a measured empty board or missing baseline', () => {
    const input = hiringInput();
    const base = input.samples[0]!, partial = input.samples[1]!, full = input.samples[2]!;
    for (const samples of [[base], [full], [base, partial], [{ ...base, complete: false }, full]]) {
      const r = hiring.analyze({ ...input, samples });
      assert.equal(r.status, 'INSUFFICIENT_EVIDENCE');
      assert.deepEqual([r.added, r.removed, r.net_postings], [null, null, null]);
    }
    const last = hiring.analyze({ ...input, samples: [base, full, { ...partial, observed_at: '2026-05-09T16:00:00Z' }] });
    assert.deepEqual([last.status, last.net_postings], ['LAST_COMPLETE_ONLY', 1]);
    const empty = hiring.analyze({ ...input, samples: [base, { ...partial, complete: true }] });
    assert.deepEqual([empty.removed, empty.net_postings], [2, -2]);
  });

  it('does not count a repost twice or choose between contradictory inventories at one instant', () => {
    const input = hiringInput();
    const current = { ...input.samples[2]!, job_ids: ['R1', 'R1', 'R2'] };
    input.samples = [input.samples[0]!, current];
    const unchanged = hiring.analyze(input);
    assert.deepEqual([unchanged.added, unchanged.removed, unchanged.net_postings], [0, 0, 0]);
    input.samples.push({ ...current, observed_at: '2026-05-05T11:00:00-07:00', job_ids: ['R9'] });
    const conflict = hiring.analyze(input);
    assert.deepEqual([conflict.status, conflict.net_postings], ['CONFLICTING_SNAPSHOTS', null]);
  });

  it('accepts a deduplicated resend at the same instant and preserves earliest observed growth', () => {
    const input = hiringInput();
    const original = hiring.analyze(input);
    input.samples.push({ ...input.samples[2]!, job_ids: ['R4', 'R2', 'R3'] });
    assert.deepEqual(hiring.analyze(input), original);
    assert.deepEqual(hiring.analyze({ ...input, samples: [...input.samples].reverse() }), original);
    assert.equal(hiringReport(input).trend.hours_to_first_observed_increase, 50);
    assert.equal(original.coverage_gap, true);
  });

  it('B010 uses the signing date in the performance zone, distinct internal jobs and full page totals', () => {
    const input = hiringInput('B010');
    const base = input.samples[0]!, follow = input.samples[1]!;
    assert.equal(input.event.occurred_on, '2026-06-12');
    assert.equal(input.event.region, 'US-VA');
    const sameDay = { ...follow, observed_at: '2026-06-13T03:59:59Z' };
    const excluded = hiringReport({ ...input, samples: [base, sameDay] });
    assert.equal(excluded.result.net_postings, null);
    assert.deepEqual(excluded.result.excluded, { other_employer: 0, other_region: 0, incomplete: 0, at_event: 1 });
    const r = hiringReport(input);
    assert.equal(r.after?.collapsed_posts, 1);
    assert.equal(r.additions.published_after_event, 1);
    assert.deepEqual(r.result.department_changes, [{ department: 'Operations', added: 1, removed: 0 }]);
    assert.equal(r.result.action, 'VERIFY_NEW_OPENINGS');
    assert.equal(follow.board?.provider, 'greenhouse');
    const missing = { ...follow, board: { ...follow.board, total: 4 } };
    assert.equal(hiringReport({ ...input, samples: [base, missing] }).result.net_postings, null);
    const replayed = { ...follow, board: { ...follow.board, total: 4, jobs: [...follow.board.jobs, follow.board.jobs[0]] } };
    assert.equal(hiringReport({ ...input, samples: [base, replayed] }).result.net_postings, null);
    const next = { ...follow, observed_at: '2026-06-14T18:00:00Z', board: {
      ...follow.board, total: 4, jobs: [...follow.board.jobs, { id: 120, internal_job_id: null }],
    } };
    const persisted = hiringReport({ ...input, samples: [base, follow, next] });
    assert.equal(persisted.after?.excluded_unlisted, 1);
    assert.equal(persisted.trend.sustained_published_after_event, 1);
    assert.equal(persisted.result.action, 'REVIEW_EXPANSION');
    assert.equal(hiringReport({ ...input, samples: [base, { ...next, board: { ...next.board, board_id: 'other' } }] })
      .result.status, 'BOARD_CHANGED');
  });

  it('B009 separates returning jobs, local moves and pre-event listings from newly dated posts', () => {
    const { event, samples } = hiringInput();
    const { job_ids, ...s } = samples[0]!;
    const job = (id: number, state = 'US-WA', publishedAt = '2026-04-22T10:00:00Z') =>
      ({ id, regions: [state], department: 'Sales', isListed: true, publishedAt });
    const board = (observed_at: string, jobs: ReturnType<typeof job>[]) =>
      ({ ...s, observed_at, board: { provider: 'ashby', board_id: 'orbit', jobs } });
    const rows = [
      board('2026-04-23T10:00:00Z', [job(1)]),
      board('2026-05-02T10:00:00Z', [job(2, 'US-OR'), job(3), job(4)]),
      board('2026-05-05T10:00:00Z', [job(1), job(2), job(3, 'US-OR'), job(4), job(5), { ...job(7), isListed: false }]),
    ];
    const before = hiringReport({ event, samples: rows });
    assert.deepEqual(before.additions, { returning: 1, region_entered: 1, published_after_event: 0, already_published: 1, undated: 0 });
    assert.equal(before.result.action, 'REVIEW_RELISTINGS');
    assert.equal(before.result.moved_out_of_region, 1);
    const original = job(6, 'US-WA', '2026-05-06T10:00:00Z');
    rows.push(board('2026-05-08T10:00:00Z', [job(1), job(4), original]));
    const latest = hiringReport({ event, samples: rows.reverse() });
    assert.equal(latest.result.action, 'VERIFY_NEW_OPENINGS');
    assert.equal(latest.trend.peak_net_postings, 2);
    assert.equal(latest.trend.sustained_additions_24h, 1);
    assert.equal(latest.trend.sustained_published_after_event, 0);
    assert.deepEqual(latest.result.department_changes, [{ department: 'Sales', added: 2, removed: 1 }]);
    assert.equal(hiring.schema.safeParse({ event, samples: [{ ...rows[0], job_ids }] }).success, false);
  });

  it('blocks mixed coverage, future publication, ambiguous dates and cross-board matching', () => {
    const input = hiringInput('B010');
    const [base, post] = input.samples;
    assert.equal(post?.board?.provider, 'greenhouse');
    const one = { ...post.board.jobs[0], regions: ['US-VA'] };
    const two = { ...post.board.jobs[1] };
    const rows = (jobs: unknown[]) => [base, { ...post, board: { ...post.board, jobs, total: jobs.length } }];
    assert.equal(hiringReport({ ...input, samples: rows([one, two]) }).result.net_postings, null);
    assert.equal(hiringReport({ ...input, samples: rows([{ ...one, first_published: '2026-06-21T09:00:00Z' }]) })
      .result.status, 'CONFLICTING_SNAPSHOTS');
    assert.equal(hiring.schema.safeParse({ ...input, event: { ...input.event, time_zone: undefined } }).success, false);
    assert.equal(hiring.schema.safeParse({ ...input, event: { ...input.event, occurred_at: '2026-06-12T18:00:00Z' } }).success, false);
  });

  it('B009 aligns Aviato epoch seconds and preserves a pre-event publication across later reposts', () => {
    const { samples } = hiringInput('B010');
    const { company_id, employer_domain, region } = samples[0]!;
    const aviato = { roundId: 526, announcedUtc: Date.parse('2026-06-12T16:00:00Z') / 1000 };
    const event = { kind: 'funding', company_id, employer_domain, region, aviato };
    const prior = structuredClone(samples[1]!);
    assert.equal(prior.board?.provider, 'greenhouse');
    prior.board.jobs[2]!.first_published = '2026-06-10T14:00:00Z';
    const input = { event, samples: [samples[0], prior, { ...samples[1], observed_at: '2026-06-16T14:00:00Z' }] };
    const parsed = hiring.schema.parse(input);
    assert.equal(parsed.event.occurred_at, '2026-06-12T16:00:00.000Z');
    const { result, additions } = hiringReport(input);
    assert.equal(result.action, 'REVIEW_RELISTINGS');
    assert.deepEqual([additions.already_published, additions.published_after_event], [1, 0]);
    const bad = { ...event, aviato: { ...aviato, announcedUtc: aviato.announcedUtc * 1000 } };
    assert.equal(hiring.schema.safeParse({ ...input, event: bad }).success, false);
  });
});

describe('Async-3 disclosure clock', () => {
  it('B067 collapses syndicated and repeated articles while tracing the exact SEC correction', () => {
    const input = filingInput('B067');
    input.samples[1]!.news.push(input.samples[0]!.news[0]!, input.samples[1]!.news[0]!);
    const { result, stories } = clock(input);
    assert.deepEqual([result.unique_stories, result.reposts, result.unverified], [2, 1, 1]);
    const story = stories.find(s => s.origin_id === 'wire-1')!;
    assert.equal(story.disclosure, 'CORRECTED');
    assert.deepEqual([story.origin_timing, story.timing], ['BEFORE_FILING', 'FRESH_FILING']);
    assert.equal(story.accession, '0001000001-26-000021');
    assert.deepEqual(story.correction, { accession: '0001000001-26-000022', accepted_at: '2026-04-08T16:00:00Z' });
    const wrongDate = stories.find(s => s.origin_id === 'wire-2')!;
    assert.deepEqual([wrongDate.disclosure, wrongDate.timing, wrongDate.accession], ['UNVERIFIED', 'UNKNOWN', null]);
  });

  it('leaves the latest publication unknown when a syndicated copy has no timestamp', () => {
    const input = filingInput('B067');
    input.samples[1]!.news[0]!.published_at = null;
    const story = clock(input).stories[0]!;
    assert.deepEqual([story.origin_timing, story.timing, story.published_at], ['BEFORE_FILING', 'UNKNOWN', null]);
  });

  it('checks amendment chronology and measures an explicitly cited correction from its own SEC clock', () => {
    const input = filingInput('B067');
    const update = input.samples[1]!;
    const correction = update.filings[0]!;
    correction.accepted_at = '2026-04-06T09:00:00Z';
    const inconsistent = clock(input);
    assert.equal(inconsistent.result.unlinked_corrections, 1);
    assert.equal(inconsistent.stories[0]!.disclosure, 'MATCHED');
    correction.accepted_at = '2026-04-08T16:00:00Z';
    update.news[0]!.accession = correction.accession;
    update.news[0]!.published_at = '2026-04-08T17:00:00Z';
    const story = clock(input).stories[0]!;
    assert.deepEqual([story.disclosure, story.timing, story.timing_accession],
      ['CORRECTED', 'FRESH_FILING', correction.accession]);
    delete update.news[0]!.accession;
    assert.equal(clock(input).stories[0]!.timing, 'STALE_REHASH');
  });

  it('B067 never substitutes a different CIK, event or correction link for missing disclosure', () => {
    const input = filingInput('B067');
    const first = input.samples[0]!, second = input.samples[1]!;
    const original = first.filings[0]!;
    input.ciks.push('1000002');
    first.filings = [
      { ...original, cik: '1000002' },
      { ...original, subject: { event_date: '2026-04-06', event_id: 'unrelated' } },
    ];
    const noMatch = clock(input);
    assert.equal(noMatch.result.unverified, 2);
    assert.ok(noMatch.stories.every(s => s.disclosure === 'UNVERIFIED' && !s.correction));
    first.filings.push({ ...original, cik: '1000001' });
    second.filings[0]!.corrects_accession = '0001000001-26-000099';
    assert.equal(clock(input).stories[0]!.disclosure, 'MATCHED');
  });

  it('B046 compares instants across midnight, not date strings or media observation times', () => {
    const input = filingInput('B046');
    const { stories } = clock(input);
    assert.deepEqual(stories.map(s => [s.origin_id, s.timing]), [
      ['wire-1', 'FRESH_FILING'], ['recap', 'STALE_REHASH'], ['prior', 'UNKNOWN'],
    ]);
    const first = input.samples[0]!;
    first.news[0]!.published_at = '2026-04-22T20:04:59-04:00';
    assert.equal(clock(input).stories[0]!.timing, 'BEFORE_FILING');
    first.news[0]!.accession = '0001000001-26-000042';
    assert.equal(clock(input).stories[0]!.disclosure, 'UNVERIFIED');
  });

  it('B046 withholds freshness without a quarter, published time or acceptance time', () => {
    const input = filingInput('B046');
    const first = input.samples[0]!;
    const article = first.news[0]!, filing = first.filings[0]!;
    for (const row of [
      { ...first, news: [{ ...article, subject: { fiscal_quarter: null } }] },
      { ...first, news: [{ ...article, published_at: null }] },
      { ...first, filings: [{ ...filing, accepted_at: undefined }] },
    ]) {
      assert.equal(clock({ ...input, samples: [row] }).stories[0]!.timing, 'UNKNOWN');
    }
    for (const accepted_at of ['2026-04-22T20:05:00', '2026-05-01T12:00:00Z']) {
      const row = { ...first, filings: [{ ...filing, accepted_at }] };
      assert.equal(filings.schema.safeParse({ ...input, samples: [row] }).success, false);
    }
    assert.equal(filings.schema.safeParse({ ...input, time_zone: 'Bad/Zone' }).success, false);
  });

  it('B098 clusters distinct CIKs in local time and excludes amendments, repeats and later estimates', () => {
    const input = filingInput('B098');
    const final = input.samples[2]!, original = final.filings[0]!;
    final.filings.push(original, { ...original, cik: '0001000099' }, {
      ...original, corrects_accession: original.accession, accession: '0001000001-26-000024',
      accepted_at: '2026-04-23T14:00:00Z',
    });
    final.calendar.push({ ...input.samples[0]!.calendar[0]!, expected_date: '2026-04-25' });
    const { calendar } = clock(input);
    assert.deepEqual(calendar.actual_clusters, [
      { date: '2026-04-22', issuer_count: 2, ciks: ['0001000001', '0001000002'] },
    ]);
    assert.deepEqual([calendar.reported_quarters, calendar.compared, calendar.date_hits,
      calendar.rescheduled_quarters, calendar.elapsed_unverified], [2, 2, 2, 1, 1]);
    assert.deepEqual(calendar.estimated_clusters, []);
    assert.deepEqual(clock({ ...input, time_zone: 'UTC' }).calendar.actual_clusters, []);
  });

  it('B098 keeps forecasts provisional and replaces the old date on rescheduling', () => {
    const input = filingInput('B098');
    const first = input.samples[0]!;
    first.calendar.push(first.calendar[1]!);
    const initial = clock({ ...input, samples: [first] }).calendar;
    assert.deepEqual(initial.estimated_clusters, [
      { date: '2026-04-22', issuer_count: 2, ciks: ['0001000002', '0001000003'] },
    ]);
    input.samples.pop();
    const revised = clock(input).calendar;
    assert.deepEqual(revised.actual_clusters, []);
    assert.deepEqual(revised.estimated_clusters, [
      { date: '2026-04-22', issuer_count: 3, ciks: ['0001000001', '0001000002', '0001000003'] },
    ]);
    assert.equal(revised.compared, 0);
  });

  it('aligns EDGAR 8-K item 2.02 with a later 10-Q without treating other 8-Ks as results', () => {
    const subject = { fiscal_quarter: '2026-Q3' };
    const issuer = { cik: '320193', subject };
    const release = { ...issuer, form: '8-K', items: '2.02,9.01', reportDate: '2026-07-30',
      accessionNumber: '0000320193-26-000018', acceptanceDateTime: '2026-07-30T20:30:28Z' };
    const periodic = { ...issuer, form: '10-Q', reportDate: '2026-06-27',
      accessionNumber: '0000320193-26-000020', acceptanceDateTime: '2026-07-31T10:01:02Z' };
    const rows = [
      periodic, release, { ...release, items: '5.02,9.01', accessionNumber: '0000320193-26-000017',
        acceptanceDateTime: '2026-07-27T12:00:00Z' },
      { ...periodic, form: '10-Q/A', accessionNumber: '0000320193-26-000025' },
    ];
    const n = { ...issuer, article_id: 'story', origin_id: 'story', published_at: '2026-07-30T16:35:28-04:00' };
    const run = (news: unknown[], filings: unknown[]) => clock({
      ciks: ['0000320193'], time_zone: 'America/New_York',
      samples: [{ observed_at: '2026-08-02T04:00:00Z', news, filings }],
    });
    const result = run([n], rows);
    const story = result.stories[0]!;
    assert.deepEqual([story.form, story.accession, story.lag_seconds, story.action],
      ['8-K', release.accessionNumber, 300, 'REVIEW_ORIGINAL']);
    assert.deepEqual([result.result.excluded_filings, result.result.unlinked_corrections, result.calendar.reported_quarters],
      [1, 1, 1]);
    assert.deepEqual(result, run([n], [...rows].reverse()));
    const later = run([{ ...n, accession: periodic.accessionNumber, published_at: '2026-07-31T11:00:00Z' }], rows);
    assert.equal(later.stories[0]!.action, 'REVIEW_FOLLOW_UP');
    assert.equal(later.stories[0]!.first_earnings_accession, release.accessionNumber);
    assert.equal(run([n], rows.slice(2)).calendar.reported_quarters, 0);
  });

  it('withholds unsupported event dates, conflicted accession times and inconsistent article revisions', () => {
    const input = filingInput('B067');
    const first = input.samples[0]!;
    const original = first.filings[0]!, news = first.news[0]!;
    const run = (filings: unknown[], reports: unknown[] = [news]) => clock({
      ...input, samples: [{ ...first, coverage_complete: false, filings, news: reports }],
    });
    const mismatch = run([{ ...original, form: '8-K', report_date: '2026-04-05' }]);
    assert.equal(mismatch.stories[0]!.disclosure, 'UNVERIFIED');
    assert.equal(mismatch.result.coverage_gap, true);
    const contradictory = run([original, { ...original, accepted_at: '2026-04-06T19:30:00Z' }]);
    assert.equal(contradictory.result.conflicting_filings, 1);
    assert.equal(contradictory.stories[0]!.timing, 'UNKNOWN');
    const simultaneous = run([original, { ...original, accepted_at: '2026-04-06T15:00:00-04:00' }]);
    assert.equal(simultaneous.stories[0]!.action, 'REVIEW_LATER_DISCLOSURE');
    const conflictingNews = run([original], [news, { ...news, published_at: '2026-04-06T19:00:00Z' }]);
    assert.equal(conflictingNews.stories[0]!.action, 'CHECK_CONFLICT');
    assert.equal(conflictingNews.stories[0]!.timing, 'UNKNOWN');
  });

  it('never credits a single accession to two fiscal quarters of the same issuer', () => {
    const input = filingInput('B046');
    const rows = input.samples[0]!.filings;
    rows.push({ ...rows[0]!, subject: { fiscal_quarter: '2025-Q4' } });
    const { stories, result, calendar } = clock(input);
    assert.equal(result.conflicting_filings, 1);
    assert.equal(calendar.reported_quarters, 0);
    assert.ok(stories.every(s => s.disclosure === 'UNVERIFIED'));
  });

  it('preserves correction priority over later unrelated stories and does not alert on a fresh copy', () => {
    const input = filingInput('B067');
    const last = input.samples[1]!;
    const copy = last.news[0]!;
    for (let i = 0; i < 5; i++) last.news.push({ ...copy, origin_id: 'wire-' + (i + 3), article_id: 'n' + i });
    const reports = clock(input);
    assert.equal(reports.result.omitted_stories, 3);
    assert.equal(reports.stories[0]!.action, 'REVIEW_CORRECTION');
    last.news = [copy];
    last.filings = [];
    assert.equal(clock(input).stories[0]!.action, 'SUPPRESS_REPOST');
    assert.equal(clock(filingInput('B046')).stories[1]!.action, 'SUPPRESS_STALE_ALERT');
  });

  it('B098 resolves same-time conflicts independently of input order and prefers issuer guidance over model drift', () => {
    const input = filingInput('B098');
    const next = input.samples[1]!;
    const estimate = next.calendar[0]!;
    const competing = { ...estimate, expected_date: '2026-04-23' };
    next.calendar.push(competing);
    const conflict = clock(input).calendar;
    assert.deepEqual([conflict.conflicting_forecasts, conflict.compared, conflict.date_hits], [1, 1, 1]);
    next.calendar.reverse();
    assert.deepEqual(clock(input).calendar, conflict);
    next.calendar = [{ ...competing, source: 'model' }, { ...estimate, source: 'issuer' }];
    input.samples.push({
      observed_at: '2026-04-21T14:00:00Z', calendar: [{ ...competing, source: 'model' }], news: [], filings: [],
    });
    const revised = clock(input).calendar;
    assert.deepEqual([revised.initial_date_hits, revised.date_hits, revised.mean_absolute_error_days], [1, 2, 0]);
    assert.deepEqual(revised.changes, [{
      cik: estimate.cik, fiscal_quarter: '2026-Q1', from: '2026-04-21', to: '2026-04-22', actual: '2026-04-22',
    }]);
  });

  it('B098 accepts model date windows as estimates only and measures error against pre-acceptance observations', () => {
    const input = filingInput('B098');
    const row = { fiscal_quarter: '2026-Q1', report_date: '2026-04-21', date_status: 'estimated', max_drift_days: 3 };
    const plan = { observed_at: '2026-04-15T12:00:00Z', calendar: input.ciks.map(cik => ({ ...row, cik })) };
    const after = { ...input.samples[2]!, calendar: input.samples[0]!.calendar };
    const result = clock({ ...input, samples: [plan, after] }).calendar;
    assert.deepEqual([result.range_compared, result.within_range, result.mean_absolute_error_days, result.date_hits],
      [2, 2, 1, 0]);
    assert.equal(result.late_or_backdated_quarters, 3);
    assert.equal(result.elapsed_unverified, 0);
    assert.deepEqual(result.pending, [{
      cik: input.ciks[2], fiscal_quarter: '2026-Q1', source: 'model', expected_date: '2026-04-21',
      earliest: '2026-04-18', latest: '2026-04-24', status: 'WITHIN_DRIFT',
    }]);
    for (const status of ['reported', 'confirmed', 'inferred']) {
      const sample = { ...plan, calendar: [{ ...plan.calendar[0], date_status: status }] };
      assert.equal(filings.schema.safeParse({ ...input, samples: [sample] }).success, false);
    }
  });

  it('B098 separates overlapping model ranges from same-day forecasts and counts each CIK once', () => {
    const { ciks, time_zone } = filingInput('B098');
    const model = { cik: ciks[0], fiscal_quarter: '2026-Q1', date_status: 'estimated',
      report_date: '2026-04-21', max_drift_days: 3 };
    const sample = { observed_at: '2026-04-21T17:00:00Z', calendar: [
      model, { ...model, fiscal_quarter: '2026-Q2', report_date: '2026-05-03', max_drift_days: 16 },
      { ...model, cik: ciks[1], report_date: '2026-04-23', max_drift_days: 2 },
      { cik: ciks[2], fiscal_quarter: '2026-Q1', expected_date: '2026-04-22', source: 'issuer' },
    ] };
    const { calendar } = clock({ ciks, time_zone, samples: [sample] });
    assert.deepEqual(calendar.actual_clusters, []);
    assert.deepEqual(calendar.estimated_clusters, []);
    const windows = calendar.possible_windows as Record<string, unknown>[];
    assert.deepEqual(windows[0], { from: '2026-04-22', through: '2026-04-22', issuer_count: 3, ciks });
    assert.ok(windows.every(w => String(w.from) >= '2026-04-21'));
  });
});
