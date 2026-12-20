import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { RECIPE_INGREDIENTS, RecipeUpstreamError } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { r12 } from '../src/recipes/r12-hiring-funding-velocity.js';

process.env.LOG_SILENT = '1';
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const input = { domain: 'acme.test' };
const company = { name: 'Acme Inc.', website: 'https://acme.test/', employee_count: 150 };
const posting = { job_id: '123', title: 'Designer', company: 'Acme' };
const atsJobs = [8, 24, 44].map((days, i) => ({ id: 'job-' + i, title: 'Engineer', publishedAt: ago(days) }));
const filing = {
  ciks: ['0000000123'], display_names: ['ACME, INC.  (CIK 0000000123)'],
  file_date: ago(10).slice(0, 10), form: 'D', adsh: '0000000123-26-000004',
};
const archive = 'https://www.sec.gov/Archives/edgar/data/123/000000012326000004/primary_doc.xml';
const xml = '<edgarSubmission><submissionType>D</submissionType><testOrLive>LIVE</testOrLive>' +
  '<primaryIssuer><cik>0000000123</cik><entityName>ACME, INC.</entityName></primaryIssuer>' +
  '<offeringData><typeOfFiling><dateOfFirstSale><value>' + ago(15).slice(0, 10) +
  '</value></dateOfFirstSale></typeOfFiling><offeringSalesAmounts>' +
  '<totalOfferingAmount>5000000</totalOfferingAmount><totalAmountSold>450000</totalAmountSold>' +
  '</offeringSalesAmounts></offeringData></edgarSubmission>';

function fixture(t: TestContext) {
  const sources: { profile: unknown; jobs: unknown; board: unknown; careers: string; filings: unknown[]; detail: string } = {
    profile: company,
    jobs: { jobs: [posting, posting, { ...posting, job_id: '456', company: 'Acme Partners' },
      { ...posting, job_id: '789', company_domain: 'other.test' }] },
    careers: '<a href="https://jobs.ashbyhq.com/acme">Open positions</a>',
    board: { jobs: atsJobs }, filings: [filing], detail: xml,
  };
  const urls: string[] = [], contacts: string[] = [];
  const rt = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
    recipeRunner: async id => {
      const value = id === 'linkedin_company' ? sources.profile : id === 'linkedin_jobs' ? sources.jobs : undefined;
      if (!value) throw Error('timeout');
      const spec = RECIPE_INGREDIENTS[id];
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint,
        value, usd: spec.unitUsd, cached: false, fetchedAt: ago(0) };
    },
    recipePublicFetcher: async (url, opts) => {
      urls.push(url);
      const u = new URL(url);
      if (opts?.headers?.['User-Agent']) contacts.push(u.hostname);
      let body: string;
      if (u.hostname === 'efts.sec.gov' && u.searchParams.get('forms') === 'D' &&
          u.searchParams.get('entityName') === 'Acme Inc.') {
        body = JSON.stringify({ hits: { total: { value: sources.filings.length, relation: 'eq' },
          hits: sources.filings.map(_source => ({ _source })) } });
      } else if (url === archive) body = sources.detail;
      else if (url === 'https://acme.test/careers') body = sources.careers;
      else if (url === 'https://api.ashbyhq.com/posting-api/job-board/acme' ||
          url === 'https://boards-api.greenhouse.io/v1/boards/acme/jobs') body = JSON.stringify(sources.board);
      else throw Error('unexpected target');
      return { ok: true, finalUrl: url, status: 200, contentType: 'text/plain', truncated: false, bodyText: body };
    },
  });
  t.after(() => rt.close());
  return { sources, urls, contacts, run: async () => {
    rt.recipeCache.clear();
    const result = await r12.execute(rt, r12.inputSchema.parse(input));
    assert.ok(result.responseBytes <= r12.maxPayloadBytes);
    return r12.outputSchema.parse(result.output);
  } };
}

test('R12 isolates employer and ATS counts, compares dated windows and reports the exact Form D sale', async t => {
  const { run, urls, contacts } = fixture(t);
  const out = await run();
  assert.equal(out.employee_count, 150);
  assert.equal(out.linkedin_job_sample, 1);
  assert.equal(out.official_board?.open_postings, 3);
  assert.deepEqual(out.posting_velocity, { recent_30d: 2, prior_30d: 1, change_pct: 100 });
  assert.equal(out.verdict, 'ACCELERATING');
  assert.equal(out.form_d?.source_url, archive);
  assert.equal(out.form_d?.amount_sold_usd, 450000);
  assert.equal(out.form_d?.accession, filing.adsh);
  assert.equal(out.form_d?.filed_on, filing.file_date);
  assert.equal(urls.length, 4);
  assert.deepEqual(contacts, ['efts.sec.gov', 'www.sec.gov']);
  assert.equal(out.meta.sources_succeeded, 4);
  assert.match(out.data_freshness, /365 days/);
  assert.ok(out.sources.every(s => s.fetched_at && s.status === 'OK'));
});

test('R12 never interprets an edit, missing date, partial board, duplicate ID or one window as velocity', async t => {
  const { run, sources } = fixture(t);
  sources.filings = [];
  sources.jobs = null;
  for (const board of [
    { jobs: [atsJobs[0], atsJobs[1]] },
    { jobs: [...atsJobs, atsJobs[0]] },
    { jobs: [...atsJobs, { title: 'Buyer', id: 'a' }] },
    { jobs: [...atsJobs, { title: 'Buyer', id: 'b', publishedAt: ago(-4) }] },
    { jobs: atsJobs, has_more: true },
  ]) {
    sources.board = board;
    const result = await run();
    assert.ok(result.official_board);
    assert.equal(result.posting_velocity, null);
    assert.equal(result.verdict, 'INSUFFICIENT_HISTORY');
    assert.equal(result.form_d, null);
    assert.equal(result.linkedin_job_sample, null);
    assert.ok(result.limitations.some(v => v.includes('Funding unknown')));
  }
  sources.careers = '<iframe src="https://boards.greenhouse.io/embed/job_board?for=acme"></iframe>';
  sources.board = { jobs: atsJobs.map(j => ({ id: j.id, title: j.title, company_name: 'Acme', updated_at: j.publishedAt })) };
  const result = await run();
  assert.equal(result.official_board?.provider, 'greenhouse');
  assert.equal(result.official_board?.complete, true);
  assert.equal(result.posting_velocity, null);
});

test('R12 excludes ambiguous CIKs, amendments, unrelated funds, stale filings, future filings and mismatched originals', async t => {
  const { run, sources, urls } = fixture(t);
  sources.careers = '<a href="https://jobs.ashbyhq.com.evil.test/acme">jobs</a>';
  for (const index of [
    [{ ...filing, display_names: ['Acme Fund I (CIK 0000000123)'] }],
    [{ ...filing, display_names: ['Acme LLC (CIK 0000000123)'] }],
    [{ ...filing, form: 'D/A' }],
    [{ ...filing, file_date: ago(400).slice(0, 10) }],
    [{ ...filing, file_date: ago(-1).slice(0, 10) }],
    [filing, { ...filing, ciks: ['0000000456'], display_names: ['Acme Inc. (CIK 0000000456)'] }],
  ]) {
    sources.filings = index;
    await assert.rejects(run(), /independent live external providers/);
  }
  assert.ok(urls.every(url => ['acme.test', 'efts.sec.gov'].includes(new URL(url).hostname)));
  sources.careers = '<a href="https://jobs.ashbyhq.com/acme">Open positions</a>';
  const checked = await run();
  assert.equal(checked.form_d, null);
  assert.equal(checked.official_board?.open_postings, 3);
  sources.filings = [filing];
  for (const detail of [xml.replace('0000000123', '0000000987'), xml.replace('ACME, INC.', 'Other Inc.'),
    xml.replace('LIVE', 'TEST'), xml.replace('>D<', '>D/A<')]) {
    sources.detail = detail;
    assert.equal((await run()).form_d, null);
  }
  for (const detail of [xml.replace('<totalAmountSold>450000</totalAmountSold>', ''),
      xml.replace(/<dateOfFirstSale>.*?<\/dateOfFirstSale>/, '<dateOfFirstSale><yetToOccur>true</yetToOccur></dateOfFirstSale>')]) {
    sources.detail = detail;
    const result = await run();
    assert.ok(result.form_d);
    assert.equal(result.form_d.amount_sold_usd, null);
  }
});

test('R12 separates departments and teams, prioritizes requisitions and reports ambiguous repost bounds', async t => {
  const { sources, run } = fixture(t);
  const postings = ['Finance', 'Sales', 'Tech'].map((department, i) => ({
    ...atsJobs[i]!, department, location: 'Remote',
  }));
  sources.board = { jobs: [...postings, { ...postings[0], id: 'fourth', title: 'Designer' }] };
  const distinct = await run();
  assert.equal(distinct.official_board?.open_postings, 4);
  assert.deepEqual(distinct.posting_velocity, { recent_30d: 3, prior_30d: 1, change_pct: 200 });
  assert.equal(distinct.verdict, 'ACCELERATING');
  sources.board = { jobs: postings.map(p => ({ ...p, requisition_id: 99 })) };
  assert.equal((await run()).official_board?.open_postings, 1);
  sources.board = { jobs: postings.map(p => ({ ...p, department: 'Finance' })) };
  const uncertain = await run();
  assert.equal(uncertain.official_board?.open_postings, 1);
  assert.match(uncertain.limitations.join(' '), /1–3/);
});

test('R12 requires a verified company plus attributable hiring or filing evidence, never a keyword total', async t => {
  const { run, sources, urls } = fixture(t);
  for (const profile of [null, { ...company, website: 'different.test' }, { name: 'Acme' }, { ...company, found: false }]) {
    sources.profile = profile;
    await assert.rejects(run(), RecipeUpstreamError);
  }
  assert.deepEqual(urls, []);
  sources.profile = company;
  sources.careers = '<a href="https://jobs.ashbyhq.com/acme">one</a><a href="https://jobs.lever.co/acme">two</a>';
  sources.filings = [];
  for (const jobs of [{ total: 32 }, { jobs: [{ ...posting, company: 'Acme Partners' }] }, { found: false, jobs: [posting] }]) {
    sources.jobs = jobs;
    await assert.rejects(run(), RecipeUpstreamError);
  }
});

test('R12 ignores a careers link that points to another account and lacks employer evidence', async t => {
  const { run, sources, urls } = fixture(t);
  sources.careers = '<a href="https://jobs.ashbyhq.com/other">Affiliated company</a>';
  const out = await run();
  assert.equal(out.official_board, null);
  assert.ok(!urls.some(url => url.includes('/job-board/other')));
});
