import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { kyb, fetchKybEvidence } from '../src/products/wave1/kyb.js';
import { apps } from '../src/products/wave23/research.js';
import { SanctionsStore } from '../src/tools/china-supplier-audit/sanctions-store.js';
import { checkRelease, ReleaseChecksSchema } from '../src/tools/oss-package-health-audit/release.js';
import { JobBoardVerifyInputSchema } from '../src/tools/job-board-verify/schema.js';
import { JobBoardVerifyService } from '../src/tools/job-board-verify/service.js';
import { LocalHoursHolidayInputSchema } from '../src/tools/local-hours-holiday-check/schema.js';
import { LocalHoursHolidayService } from '../src/tools/local-hours-holiday-check/service.js';

// All replays pass through the actual product parser and use local evidence only.
const offline = async (): Promise<never> => { throw new Error('Unexpected network request'); };
const runtime = { sanctionsStore: new SanctionsStore({
  version: 'fixture', synced_at: new Date().toISOString(),
  sources: [{ name: 'OFAC', url: 'https://example.com', count: 1 }, { name: 'DHS', url: 'https://example.org', count: 1 }],
  entries: (['OFAC_SDN', 'DHS_UFLPA'] as const).map(list => ({
    id: list, name: 'Example Unrelated Limited', aliases: [], list, program: 'TEST', effective_date: null, remarks_short: '',
  })),
}) } as AppRuntime;
const orders = <T>(items: T[]) => [items, [...items].reverse()];

test('C01 a second Europe PMC record with the exact DOI can overturn a no-flag signal', async () => {
  const doi = '10.1234/example';
  const clean = { doi, pubTypeList: { pubType: ['Journal Article'] } };
  const risk = { doi, pubTypeList: { pubType: ['Retracted Publication'] } };
  for (const result of orders([clean, risk, { ...risk, doi: '10.1234/other' }])) {
    const registry_records = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
      data: url.includes('europepmc') ? { resultList: { result } } :
        url.includes('openalex') ? { doi, is_retracted: false } : { message: { DOI: doi } },
    }));
    const input = citation.inputSchema.parse({ works: [{ doi }], registry_records });
    assert.equal((await citation.execute(runtime, input)).output.citations[0]!.verdict, 'CONFLICT_REVIEW');
  }
});

test('C01 a notice DOI and its target have different meanings', async () => {
  const doi = '10.1234/notice';
  const results = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
    data: url.includes('europepmc') ? { resultList: { result: [{ doi, pubTypeList: { pubType: ['Retraction of Publication'] } }] } } :
      url.includes('openalex') ? { doi, is_retracted: false } : { message: { DOI: doi, 'update-to': [{ type: 'retraction' }] } },
  }));
  assert.deepEqual(results.map(r => r.signal), ['CORRECTION_OR_UPDATE', 'NO_FLAG', 'RETRACTION_NOTICE']);
});

test('C01 direct checks preserve a linked retraction notice and single-field Europe PMC warnings', async () => {
  const doi = '10.1234/notice';
  const result = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
    data: url.includes('crossref') ? { message: { DOI: doi, 'update-to': [{ type: 'retraction', DOI: '10.1234/study' }] } }
      : url.includes('europepmc') ? { resultList: { result: [{ doi, pubType: 'Retraction of Publication' }] } } : { doi, is_retracted: false },
  }));
  assert.deepEqual(result.map(r => r.signal), ['RETRACTION_NOTICE', 'NO_FLAG', 'RETRACTION_NOTICE']);
  const report = await citation.execute(runtime, citation.inputSchema.parse({ works: [{ doi }], registry_records: result }));
  assert.equal(report.output.decision.action, 'CHECK_NOTICE');
});

test('C01 damaged Crossref metadata must not erase an independent withdrawal signal', async () => {
  const doi = '10.1234/study';
  const result = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
    data: url.includes('crossref') ? { message: { DOI: doi, 'updated-by': [null] } }
      : url.includes('europepmc') ? { resultList: { result: [{ doi, pubType: 'Retracted Publication' }] } } : { doi, is_retracted: true },
  }));
  assert.deepEqual(result.map(r => r.signal), ['UNAVAILABLE', 'RETRACTED', 'RETRACTED']);
});

test('C02 storefront mirrors cannot lend the same review to two independent regional samples', async () => {
  const data = apps.inputSchema.parse(apps.inputExample);
  const [a, b] = data.stores;
  b!.reviews[0] = { ...a!.reviews[0]! };
  for (const stores of orders(data.stores)) {
    const { output } = await apps.execute(runtime, { ...data, stores });
    assert.deepEqual(output.stores.map((s: { same_version: number }) => s.same_version), [4, 4]);
    assert.deepEqual(output.stores.map((s: { conflicting_ids: number }) => s.conflicting_ids), [1, 1]);
    assert.equal(output.comparison, 'INSUFFICIENT_REVIEWS');
    assert.equal(output.gap_pp, null);
  }
  const mapped = apps.inputSchema.parse(apps.scenarios.find(s => s.id === 'B031')!.payload);
  mapped.stores[1]!.reviews[0]!.id = mapped.stores[0]!.reviews[0]!.id;
  assert.equal((await apps.execute(runtime, mapped)).output.comparison, 'COMPARABLE');
});

test('C04 block self-parent LEIs both in submitted records and the GLEIF response', async () => {
  const data = kyb.inputSchema.parse(kyb.inputExample);
  const company = data.gleif_records[0]!;
  company.parent!.lei = company.lei;
  assert.equal(kyb.inputSchema.safeParse(data).success, false);
  const live = kyb.inputSchema.parse({ payee_name: company.legal_name, lei: company.lei, live: true });
  await assert.rejects(fetchKybEvidence(live, async () => ({ status: 'FOUND', data: { data: {
    id: company.lei, attributes: { entity: { legalName: { name: company.legal_name }, status: 'ACTIVE' },
      registration: { status: 'ISSUED' } },
  } } })), /parent/i);
});

test('C04 show the most recent completed change for a recurring former name', async () => {
  const data = kyb.inputSchema.parse(kyb.scenarios.find(s => s.id === 'B043')!.payload);
  for (const previous_names of orders(['2020-01-01', '2022-05-03', '2099-01-01'].map(changed_on =>
    ({ name: data.payee_name, changed_on })))) {
    data.companies_house_record!.previous_names = previous_names;
    const { output } = await kyb.execute(runtime, data);
    assert.equal(output.uk_changed_on, '2022-05-03');
    assert.equal(output.uk_status, 'FORMER_NAME');
  }
});

test('C05 contradictory support schedules cannot authorize a deployment', () => {
  const as_of = '2026-04-01', row = { name: 'Node 20', eol: '2026-04-30' };
  for (const runtimes of orders([row, { name: 'NODE  20', eol: '2025-12-31', extended_through: '2027-01-01' }])) {
    assert.equal(ReleaseChecksSchema.safeParse({ as_of, runtimes }).success, false);
  }
  assert.equal(ReleaseChecksSchema.safeParse({ as_of, runtimes: [{ ...row, extended_through: '2025-12-31' }] }).success, false);
  const valid = ReleaseChecksSchema.parse({ as_of, runtimes: [row, { ...row, name: 'Node 22' }] });
  assert.equal(checkRelease(valid).review, false);
});

test('C07 an official row cannot direct applicants to another posting ID, even on a complete board', async () => {
  const role = { title: 'Platform Engineer', job_id: '123', apply_url: 'https://boards.greenhouse.io/acme/jobs/456' };
  const service = new JobBoardVerifyService({ fetcher: offline });
  for (const claimed_job_id of ['123', '456', undefined]) {
    const input = JobBoardVerifyInputSchema.parse({ company_name: 'Acme', claimed_title: role.title, claimed_job_id,
      official_jobs_snapshot: [role], official_board_complete: true });
    const { output } = await service.verify(input);
    assert.equal(output.decision.action, 'VERIFY_ROLE');
    assert.equal(output.matched_official_job, null);
    assert.equal(output.closest_open_roles.length, 0);
    assert.ok(output.drift_flags.includes('OFFICIAL_ID_URL_CONFLICT'));
  }
});

test('C07 namespace handling is limited to Greenhouse and must not hide an incomplete board during an outage', async () => {
  const claim = { company_name: 'Acme', claimed_title: 'Designer', claimed_job_id: 'gh-123' };
  const role = { title: claim.claimed_title, job_id: '123' };
  const apply_url = 'https://boards.greenhouse.io/acme/jobs/123';
  const match = async (link: string) => (await new JobBoardVerifyService({ fetcher: offline }).verify(JobBoardVerifyInputSchema.parse({
    ...claim, claimed_apply_url: link, official_jobs_snapshot: [{ ...role, apply_url: link }],
  }))).output;
  assert.equal((await match(apply_url)).decision.action, 'USE_OFFICIAL_LINK');
  assert.equal((await match('https://jobs.lever.co/acme/123')).decision.action, 'VERIFY_ROLE');
  const service = new JobBoardVerifyService({ fetcher: async url => {
    const status = url.includes('greenhouse') ? 200 : url.includes('lever') ? 503 : 404;
    return { status, ok: status === 200, finalUrl: url, contentType: 'application/json', truncated: false,
      bodyText: JSON.stringify({ meta: { total: 5 }, jobs: [{ title: role.title, id: 123, absolute_url: apply_url, content: 'Open' }] }) };
  } });
  await assert.rejects(service.verify(JobBoardVerifyInputSchema.parse({ ...claim, claimed_job_id: '123',
    include_live_lookup: true, ats_board_token: 'acme', ats_provider: 'auto' })), { httpStatus: 503 });
});

test('C08 a branch with contradictory dated notices must surface in the overall schedule audit', async () => {
  const date = '2026-12-18', schedule = { fri: '09:00-17:00' };
  for (const notices of orders([{ date, hours: 'closed' }, { date, hours: '10:00-11:00' }])) {
    const input = LocalHoursHolidayInputSchema.parse({ business_name: 'Cafe', target_date: date, target_time: '12:00',
      official_hours: schedule, map_hours: schedule, branches: [{ branch_id: 'second', official_hours: schedule, map_hours: schedule, notices }] });
    const { output } = await new LocalHoursHolidayService({ fetcher: offline }).check(input);
    assert.equal(output.branch_checks![0]!.action, 'VERIFY_NOTICE');
    assert.equal(output.verdict, 'SCHEDULE_CONFLICT_DETECTED');
    assert.ok(output.flags.includes('BRANCH_HOURS_CONFLICT'));
    assert.equal(output.decision.action, 'PLAN_VISIT');
  }
});
