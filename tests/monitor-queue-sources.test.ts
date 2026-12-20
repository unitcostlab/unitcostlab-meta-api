import assert from 'node:assert/strict';
import { it } from 'node:test';
import { productBySlug, snapshot } from '../src/monitors/contracts.js';
import { prepareMonitor } from '../src/monitors/prepare.js';
import { monitors } from '../src/monitors/registry.js';
import { projectCapture } from '../src/monitors/source-projections.js';

const observed_at = '2026-06-01T12:00:00Z';
const privateText = 'RAW_MUST_STAY_LOCAL';
function check(raw: unknown) {
  const { product, input } = projectCapture(raw);
  const definition = productBySlug(monitors, product);
  const data = snapshot(definition, input);
  assert.ok(!data.json.includes(privateText));
  return { sample: input.samples[0]!, complete: data.complete, result: definition.analyze(definition.schema.parse(input)) };
}
const event = {
  kind: 'funding', company_id: 'employer', employer_domain: 'example.org', region: 'US-CA',
  occurred_at: '2026-05-19T00:00:00Z', funding_id: 'round1',
};
const board = { source: 'greenhouse', board: 'example', company_name: 'Test', locations: ['San Francisco, CA'], event };
const listing = {
  id: 1, internal_job_id: 2, title: privateText, company_name: 'Test', location: { name: 'San Francisco, CA' },
};
const jobs = [listing, { ...listing, id: 2, location: { name: 'San Francisco, CA; Dublin' } }];
const greenhouse = { ...board, observed_at, response: { jobs, meta: { total: 2 } } };
const accession = '0000123456-26-000123';
const sec = {
  source: 'sec', cik: '345', time_zone: 'UTC',
  matches: [{ accessionNumber: accession, subject: { fiscal_quarter: '2026-Q2' } }],
};
const recent = {
  accessionNumber: ['0000000345-26-000222', accession],
  acceptanceDateTime: ['2026-05-13T10:20:33Z', '2026-05-10T10:20:33Z'],
  reportDate: ['', '2026-03-31'], form: ['4', '10-Q'], items: ['', ''], primaryDocument: [privateText, privateText],
};
const submissions = { cik: '0000000345', filings: { recent }, phone: privateText };

it('filters only after validating the entire board, freezes the employer and location set and never imports raw descriptions', () => {
  const { sample, result, complete } = check(greenhouse);
  const selected = sample.board as { total: number; jobs: unknown[]; board_id: string };
  assert.equal(complete, true);
  assert.equal(selected.total, 1);
  assert.equal(selected.jobs.length, 1);
  assert.equal(result.net_postings, null);
  const changed = check({ ...greenhouse, locations: ['Dublin'] }).sample.board as typeof selected;
  assert.notEqual(changed.board_id, selected.board_id);
  assert.equal(changed.jobs.length, 0);
  for (const rows of [[listing], [listing, listing]]) {
    assert.equal(check({ ...greenhouse, response: { jobs: rows, meta: { total: 2 } } }).complete, false);
  }
  assert.throws(() => check({ ...greenhouse, company_name: 'Other' }), /EMPLOYER_MISMATCH/);
});

it('matches SEC parallel arrays by exact accession under the verified issuer, without inferring fiscal quarters', () => {
  const payload = { ...sec, observed_at, response: submissions };
  const { sample } = check(payload);
  const [file] = sample.filings as Record<string, unknown>[];
  assert.deepEqual(file, {
    accessionNumber: accession, form: '10-Q', items: '', reportDate: '2026-03-31', cik: '0000000345',
    acceptanceDateTime: recent.acceptanceDateTime[1], subject: { fiscal_quarter: '2026-Q2' },
  });
  assert.throws(() => check({ ...payload, cik: '123456' }), /ISSUER_MISMATCH/);
  for (const invalid of [{ form: ['4'] }, { accessionNumber: [accession, accession] }]) {
    assert.throws(() => check({ ...payload, response: { ...submissions, filings: { recent: { ...recent, ...invalid } } } }),
      /AMBIGUOUS_SEC_ROWS/);
  }
  assert.throws(() => check({ ...payload, matches: [sec.matches[0], sec.matches[0]] }), /DUPLICATE_SEC_MATCH/);
  assert.throws(() => check({ ...payload, matches: [{ ...sec.matches[0], accessionNumber: '0000000345-26-000012' }] }),
    /ACCESSION_NOT_IN_RECENT/);
  const news = [{ cik: '345', subject: sec.matches[0]!.subject, article_id: 'n', origin_id: 'n',
    published_at: '2026-05-18T03:00:00Z' }];
  const stories = check({ ...payload, news }).result.stories as Record<string, unknown>[];
  assert.equal(stories[0]?.action, 'SUPPRESS_STALE_ALERT');
  assert.throws(() => check({ ...payload, news: [{ ...news[0], cik: '346' }] }), /ISSUER_MISMATCH/);
});

it('allows one bounded official read only on explicit opt-in and never calls an arbitrary or paid endpoint', async () => {
  const calls: string[] = [];
  const options = {
    fetchOfficial: true, secUserAgent: 'Test integration contact@example.org',
    network: {
      lookupFn: async () => [{ address: '1.1.1.1' }],
      fetchImpl: async (url: string) => {
        calls.push(url);
        return Response.json(url.includes('sec.gov') ? submissions : greenhouse.response);
      },
    },
  };
  await prepareMonitor(JSON.stringify(greenhouse), { network: options.network });
  for (const bad of [{ ...board, board: '../secret' }, { ...board, url: 'https://example.org' },
    { source: 'cloro' }, { ...board, observed_at }]) {
    await assert.rejects(prepareMonitor(JSON.stringify(bad), options), /VALIDATION_ERROR/);
  }
  await assert.rejects(prepareMonitor(JSON.stringify(sec), { ...options, secUserAgent: undefined }), /SEC_CONTACT_REQUIRED/);
  await assert.rejects(prepareMonitor(' '.repeat(2 * 1024 * 1024 + 1)), /SOURCE_TOO_LARGE/);
  assert.equal(calls.length, 0);
  await prepareMonitor(JSON.stringify(sec), options);
  await prepareMonitor(JSON.stringify(board), options);
  assert.deepEqual(calls, ['https://data.sec.gov/submissions/CIK0000000345.json', 'https://boards-api.greenhouse.io/v1/boards/example/jobs']);
  const attempts: string[] = [];
  await assert.rejects(prepareMonitor(JSON.stringify(board), {
    ...options, network: { ...options.network, fetchImpl: async url => {
      attempts.push(url);
      return Response.redirect('https://example.org', 302);
    } },
  }), /SOURCE_HTTP_302/);
  assert.deepEqual(attempts, ['https://boards-api.greenhouse.io/v1/boards/example/jobs']);
});

it('pairs Cloro retrieval flags with intact organic positions and does not confuse missing coverage with measured zeros', () => {
  const site = 'https://example.org/page';
  const cited = 'https://reference.org/guide';
  const answer = { sources: [{ url: site + '?utm_source=chatgpt.com', footnote: true }, { url: cited, footnote: false }],
    citationPills: [{ url: site }], markdown: privateText };
  const capture = {
    source: 'cloro', site_domain: 'example.org', rank_source: 'litescrape', observed_at, model: 'm1', query_id: 'q1',
    market: 'US-en', ranking: { organic_results: [{ link: cited, position: 2 }, { link: site, position: 1 }] },
    response: { result: answer },
  };
  const { sample, complete } = check(capture);
  assert.throws(() => check({ ...capture, response: { success: false, result: answer } }), /VALIDATION_ERROR/);
  assert.throws(() => check({ ...capture, ranking: { error: privateText, organic_results: [] } }), /VALIDATION_ERROR/);
  assert.equal(complete, true);
  assert.deepEqual(sample.organic_urls, [site, cited]);
  assert.deepEqual(sample.visible_citations, [cited]);
  assert.deepEqual(sample.background_links, [site]);
  const gap = check({ ...capture, ranking: { organic_results: [{ position: 2, link: site }] } });
  assert.equal(gap.complete, false);
  assert.equal(gap.sample.organic_urls, null);
  const empty = check({ ...capture, response: { result: { sources: [] } } });
  assert.equal(empty.sample.visible_citations, null);
  assert.equal(empty.sample.unavailable, 'SEARCH_NOT_CONFIRMED');
  const search = check({ ...capture, response: { result: { sources: [], searchQueries: [privateText] } } });
  assert.deepEqual(search.sample.visible_citations, []);
  const conflicting = [...answer.sources, { url: site, footnote: false }];
  assert.throws(() => check({ ...capture, response: { result: { sources: conflicting } } }), /CONFLICTING_CITATION/);
  assert.throws(() => check({ ...capture, ranking: { organic_results: [{ position: 1, link: site + '?token=secret' }] } }),
    /UNSAFE_PAGE/);
});

it('checks Meta advertiser and active status, requires contiguous cursors and merges overlap without inferring stop dates', () => {
  const ad = { id: 'a', active: true, pageId: '55', title: privateText, endDate: 123 };
  function page(cursor: string | null, nextCursor: string | null, ads: typeof ad[]) {
    return { cursor, response: { data: { nextCursor, totalResults: 2, ads } } };
  }
  const first = page(null, 'next', [ad]);
  const last = page('next', null, [ad, { ...ad, id: 'b' }]);
  const payload = {
    source: 'anyapi-meta', page_id: '55', route: 'albatross', region: 'US', status: 'ACTIVE', scope_id: 'us1',
    observed_at, labels: [{ ad_id: 'a', angles: ['speed'] }, { ad_id: 'b', angles: [] }], pages: [first, last],
  };
  const { complete, sample } = check(payload);
  assert.equal(complete, true);
  assert.equal((sample.ads as unknown[]).length, 2);
  assert.equal(check({ ...payload, pages: [first], labels: payload.labels.slice(0, 1) }).complete, false);
  assert.throws(() => check({ ...payload, pages: [last] }), /BROKEN_PAGE_CHAIN/);
  for (const bad of [{ pageId: '56' }, { active: false }]) {
    assert.throws(() => check({ ...payload, pages: [page(null, 'next', [{ ...ad, ...bad }]), last] }), /AD_SCOPE_MISMATCH/);
  }
});

it('keeps only matching sponsored text slots and rejects duplicate positions or missing ad coverage', () => {
  const row = { type: 'RESULT', url: 'https://example.org/trial?utm_source=ad', domain: 'example.org',
    page: 1, position: 1, blockPosition: 'top', title: privateText };
  const config = { source: 'cloro-ads', observed_at, complete: true, scope_id: 'desk', region: 'US',
    keyword: 'product', owned_domains: ['owned.org'] };
  const response = { success: true, result: {
    ads: [row, { type: 'SHOPPING_CARD', url: privateText }], organicResults: [row],
  } };
  const sample = check({ ...config, response }).sample;
  assert.deepEqual(sample.results, [{ type: 'RESULT', url: 'https://example.org/trial', domain: 'example.org',
    page: 1, position: 1, blockPosition: 'top' }]);
  assert.throws(() => check({ ...config, response: { success: true, result: { ads: [row, row] } } }), /DUPLICATE_AD_SLOT/);
  assert.throws(() => check({ ...config, response: { success: true, result: {} } }), /VALIDATION_ERROR/);
  assert.throws(() => check({ ...config, response: { ...response, success: false } }), /VALIDATION_ERROR/);
});

it('binds review labels to the correct product pair and excludes authors, generic pros and alternatives', () => {
  const item = {
    id: '1111', productUrl: 'https://www.capterra.com/p/23/Tool-B/', author: privateText, incentivized: true,
    switchedFrom: [{ slug: 'tool-a' }], switchingReasons: privateText, pros: privateText,
  };
  const payload = {
    source: 'anyapi-capterra', products: ['tool-a', 'tool-b'], reviewed_id: '23', observed_at,
    labels: [{ review_id: '1111', triggers: ['price'] }],
    response: { data: { items: [item, { ...item, id: '1112', switchedFrom: null, alternativesConsidered: [{ slug: 'tool-a' }] }] } },
  };
  const { result, sample } = check(payload);
  assert.equal(result.reported_switches, 1);
  assert.equal(result.incentivized_switches, 1);
  assert.ok(!JSON.stringify(sample).includes('"1111"'));
  assert.throws(() => check({ ...payload, reviewed_id: '24' }), /PRODUCT_MISMATCH/);
  assert.throws(() => check({ ...payload, response: { data: { items: [{ ...item, switchingReasons: null }] } } }),
    /UNSUPPORTED_SWITCH_REASON/);
});

it('projects both patent index formats as unverified leads, preserving pre-1970 publication dates', () => {
  const common = { topic: 'filter', observed_at };
  const lead = { publication_number: 'US1234567A', publication_date: '1960-01-01', inventor: privateText };
  const lite = check({ ...common, source: 'litescrape-patents', response: {
    patents: [{ publication_number: lead.publication_number, priority_date: '1959-01-01', inventor: privateText }],
  } });
  assert.deepEqual(lite.sample.records, [{ kind: 'patent_index', publicationNumber: lead.publication_number }]);
  assert.equal(lite.result.earliest_public_on, null);
  for (const source of [
    { source: 'serpapi-patents', response: { organic_results: [lead] } },
    { source: 'anyapi-patents', response: { data: { results: [{
      publicationNumber: lead.publication_number, publishedUtc: -315619200, inventor: privateText,
    }] } } },
  ]) {
    const { result, sample } = check({ ...common, ...source });
    assert.deepEqual(sample.records, [{ kind: 'patent_index', publicationNumber: 'US1234567A', publishedUtc: -315619200 }]);
    assert.equal(result.earliest_public_on, null);
    assert.equal((result.index_check as { pending: number }).pending, 1);
  }
});

it('rejects provider failures even when an empty list would otherwise be a valid observation', () => {
  const request = { source: 'anyapi-patents', observed_at, topic: 'paper' };
  const data = { results: [] };
  assert.deepEqual(check({ ...request, response: { success: true, data } }).sample.records, []);
  for (const response of [{ success: false, data }, { error: { message: privateText }, data }]) {
    assert.throws(() => check({ ...request, response }), /VALIDATION_ERROR/);
  }
  assert.throws(() => check({ source: 'serpapi-patents', topic: 'paper', observed_at,
    response: { error: privateText, organic_results: [] } }), /VALIDATION_ERROR/);
});
