import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type RecipeIngredientRunner } from '../src/core/monid-recipes.js';
import type { AppRuntime } from '../src/core/runtime.js';
import type { safePublicFetch } from '../src/core/safe-http.js';
import { r11 } from '../src/recipes/r11-patent-prior-art-landscape.js';

const query = 'wireless charging', id = 'US11303135B2';
const lite = { publication_number: id, title: 'Wireless charging pad', priority_date: '2020-01-15',
  link: 'https://patents.google.com/patent/' + id + '/en', assignee: 'ACME Systems' };
const serper = { publicationNumber: id, title: lite.title, priorityUtc: Date.parse(lite.priority_date) / 1000,
  publishedUtc: Date.parse('2022-05-03') / 1000, link: lite.link, assignee: 'Acme Systems' };
const page = (number: string) => '<dl><dd itemprop="publicationNumber">' + number + '</dd></dl>' +
  '<span itemprop="Code">H01M 4/13</span><p>wireless charging pad</p>' +
  '<li itemprop="classifications"><span itemprop="Code">H02J 50/10</span></li>' +
  '<section itemprop="claims"><div class="claim">1. A wireless device</div>' +
  '<div class="claim">2. A charging port</div></section>';
const title = 'Wireless charging study';
const registries: Record<string, object> = {
  'api.crossref.org': { message: { items: [
    { DOI: '10.1234/Example', title: [title] }, { DOI: '10.1234/different', title: ['Wireless communication'] },
  ] } },
  'api.openalex.org': { results: [{ doi: 'https://doi.org/10.1234/example', title }, { title, doi: 'invalid' }] },
  'www.ebi.ac.uk': { resultList: { result: [{ doi: '10.1234/example', title }] } },
};

function fixture(primary: unknown, secondary: unknown, html: string | null = page(id), library = registries) {
  const requests: string[] = [];
  const fetcher: typeof safePublicFetch = async (url, options) => {
    requests.push(url);
    const host = new URL(url).hostname;
    const data = host === 'patents.google.com' ? html : library[host];
    if (!data || options?.maxRedirects !== 0 || !options.maxBytes || !options.timeoutMs) throw Error('invalid fetch');
    const text = typeof data === 'string';
    return { finalUrl: url, status: 200, ok: true, contentType: text ? 'text/html' : 'application/json',
      truncated: false, bodyText: text ? data : JSON.stringify(data) };
  };
  const runner: RecipeIngredientRunner = async ingredientId => {
    const spec = RECIPE_INGREDIENTS[ingredientId];
    const value = ingredientId === 'google_patents' ? primary : secondary;
    if (!value) throw Error('fixture private upstream diagnostic');
    return { ingredientId, provider: spec.provider, endpoint: spec.endpoint, value, cached: false,
      usd: spec.unitUsd, fetchedAt: new Date().toISOString() };
  };
  const runtime = { recipeRunner: runner, recipePublicFetcher: fetcher } as AppRuntime;
  return { requests, run: async (input: unknown = { query }) => {
    const result = await r11.execute(runtime, r11.inputSchema.parse(input));
    assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
    assert.ok(result.responseBytes <= 4096);
    return r11.outputSchema.parse(result.output);
  } };
}

test('R11 joins publication numbers and dates across both wire formats, counts CPC and deduplicates academic DOIs', async () => {
  const second = { publication_number: 'US1234567A1', title: 'Charging wireless devices', assignee: 'Acme Systems',
    priority_date: '2019-10-12', cpc: ['H02J50/10', 'H02J50/10'] };
  const f = fixture({ patents: [lite, lite, second, { ...second, publication_number: 'EP1234567B1' }] },
    { data: { query, results: [serper, serper] } });
  const report = await f.run({ query, country: 'us' });
  assert.equal(report.publications_found, 2);
  assert.equal(report.earliest_priority, '2019-10-12');
  assert.equal(report.cross_checked, 1);
  assert.equal(report.publications[0]?.published_on, '2022-05-03');
  assert.equal(report.publications[0]?.url, lite.link);
  assert.deepEqual(report.publications[0]?.best_claim, { number: 1, terms: ['wireless'] });
  assert.equal(report.publications[1]?.best_claim, null, 'do not borrow another publication’s claims');
  assert.equal(report.publications[1]?.published_on, null);
  assert.deepEqual(report.clusters.cpc, [{ key: 'H02J50/10', count: 2 }]);
  assert.deepEqual(report.clusters.assignee, [{ key: 'acme systems', count: 2 }]);
  assert.deepEqual(report.clusters.priority_year.map(g => g.key), ['2019', '2020']);
  assert.deepEqual(report.academic_overlap, [{ title, doi: '10.1234/example', sources: ['Crossref', 'OpenAlex', 'Europe PMC'],
    shared_terms: ['wireless', 'charging'], publication_number: id }]);
  assert.equal(report.meta.upstream_cost_usd, 0.00114);
  assert.equal(report.meta.upstream_cost_cap_usd, 0.01);
  assert.equal(f.requests.length, 5);
  assert.ok(f.requests.includes(lite.link));
});

test('R11 rejects off-topic, wrong-office, spoofed and inconsistent primary evidence before any detail fetch', async () => {
  for (const input of [{}, { query: '    ' }, { query, country: '../' }, { query, route: 'prismcrawl' }]) {
    assert.equal(r11.inputSchema.safeParse(input).success, false);
  }
  for (const value of [null, { patents: [] }, { query: 'other', patents: [lite] }, { error: 'bad', patents: [lite] },
    { patents: [{ ...lite, title: 'Folding umbrella' }] }, { patents: [lite, { ...lite, priority_date: '2019-01-01' }] },
    { patents: [{ ...lite, link: 'http://127.0.0.1/admin' }] },
    { patents: [{ ...lite, link: 'https://patents.google.com/patent/US1111111B2' }] },
    { patents: [{ ...lite, link: null, publication_number: 'US123456B1/../../' }] },
    { patents: [{ ...lite, link: null, publication_number: 'EP1234567A1' }] }]) {
    const f = fixture(value, { data: { query, results: [serper] } });
    await assert.rejects(f.run({ query, country: 'US' }), RecipeUpstreamError);
    assert.deepEqual(f.requests, []);
  }
});

test('R11 declines conflicting Serper metadata and wrong or unavailable page claims without substituting snippets', async () => {
  const bad = fixture({ patents: [{ ...lite, snippet: 'claim 1 wireless charging' }] },
    { data: { query, results: [{ ...serper, priorityUtc: 1599200000 }] } }, page('EP1234567B1'));
  const report = await bad.run();
  assert.deepEqual(report.conflicts, [id]);
  assert.equal(report.cross_checked, 0);
  assert.equal(report.publications[0]?.published_on, null);
  assert.equal(report.publications[0]?.best_claim, null);
  assert.deepEqual(report.clusters.cpc, []);
  for (const source of [null, { data: { query: 'different', results: [serper] } }]) {
    await assert.rejects(fixture({ patents: [lite] }, source, null, {}).run(), /independent live external providers/);
    const gap = await fixture({ patents: [lite] }, source, null, { 'api.crossref.org': registries['api.crossref.org']! }).run();
    assert.equal(gap.cross_checked, 0);
    assert.equal(gap.data_freshness.cross_check_at, null);
    assert.ok(gap.sources.filter(s => s.status === 'UNAVAILABLE').length >= 4);
    assert.match(gap.limitations.join(' '), /Serper.*unavailable.*registries/);
    assert.equal(gap.academic_overlap.length, 1);
    assert.doesNotMatch(JSON.stringify(gap), /private upstream diagnostic/);
  }
});

test('R11 cutoff needs publication evidence and never backdates year-only or DOI creation dates', async () => {
  const input = { query, cutoff_date: '2020-06-15' };
  await assert.rejects(fixture({ patents: [lite] }, null).run(input), /Check publication dates for US11303135B2/);
  const pub = { ...lite, publication_number: 'US1234567A1', link: undefined, publication_date: '2020-06-01' };
  const data = { 'api.crossref.org': { message: { items: [
    { DOI: '10.1234/created', title: [title], created: { 'date-parts': [[2019, 1, 1]] } },
    { DOI: '10.1234/uncertain', title: [title], issued: { 'date-parts': [[2020]] } },
    { DOI: '10.1234/uncertain2', title: [title], issued: { 'date-parts': [[2020, 6]] } },
    { DOI: '10.1234/eligible', title: [title], issued: { 'date-parts': [[2019]] } },
  ] } } };
  const report = await fixture({ patents: [lite, pub] }, null, null, data).run(input);
  assert.deepEqual(report.publications.map(p => p.publication_number), [pub.publication_number]);
  assert.match(report.limitations.join(' '), /US11303135B2/);
  assert.deepEqual(report.academic_overlap.map(p => p.doi), ['10.1234/eligible']);
});

test('R11 limits primary hits, article probes and UTF-8 payload while preserving aggregates', async () => {
  const patents = Array.from({ length: 200 }, (_, i) => ({
    publication_number: 'US' + (1111100 + i) + 'A1', title: query + ' ' + '专利'.repeat(140),
    assignee: '实验室'.repeat(32) + i, priority_date: '2011-12-11', cpc: ['H01M 4/13'],
  }));
  const f = fixture({ patents }, null, null);
  const report = await f.run();
  assert.equal(report.publications_found, 10);
  assert.equal(report.meta.compacted, true);
  assert.equal(report.clusters.cpc[0]?.count, 10);
  assert.equal(report.meta.upstream_cost_usd, 0.00015);
  assert.equal(f.requests.length, 5);
});

test('R11 publication-number input requires the exact document and searches literature by its title', async () => {
  const f = fixture({ patents: [lite] }, { data: { query: id, results: [serper] } });
  assert.equal((await f.run({ query: id })).cross_checked, 1);
  assert.ok(f.requests.some(u => new URL(u).searchParams.get('query.title') === lite.title));
  await assert.rejects(f.run({ query: 'US1111111B1' }), RecipeUpstreamError);
});

test('R11 excludes one-word coincidences on multi-term searches and invalid optional route echoes', async () => {
  const unrelated = fixture({ patents: [{ ...lite, title: 'Wireless communication' }] }, null);
  await assert.rejects(unrelated.run(), RecipeUpstreamError);
  const drift = await fixture({ patents: [lite] }, { data: { query: 'other', results: [serper] } }).run();
  assert.equal(drift.sources.find(s => s.route === 'serper')?.status, 'UNAVAILABLE');
});
