import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type RecipeIngredientRunner } from '../src/core/monid-recipes.js';
import type { AppRuntime } from '../src/core/runtime.js';
import type { safePublicFetch } from '../src/core/safe-http.js';
import { r08 } from '../src/recipes/r08-sec-insider-filings-audit.js';

const day = (age = 1) => new Date(Date.now() - age * 86400000).toISOString().slice(0, 10);
const acc = '0001140361-26-048649';
const filing = 'https://www.sec.gov/Archives/edgar/data/320193/000114036126048649/xslF345X06/form4.xml';
const recent = {
  form: ['4', '10-K', '10-Q', '8-K', '144', '4'],
  accessionNumber: [acc, ...[2, 3, 4, 5, 6].map(i => '0001140361-26-00000' + i)],
  filingDate: [1, 9, 18, 33, 40, 92].map(day),
  primaryDocument: ['xslF345X06/form4.xml', 'a.htm', 'b.htm', 'c.htm', 'd.xml', 'old.xml'],
};
const company = { cik: '0000320193', name: 'Example Inc.', tickers: ['AAPL'], filings: { recent } };
const trade = { transaction_date: day() + ' Sale', insider: 'Director A', role: 'Director',
  shares: '1,000', total: '$10,000.50', filing_url: filing };
const mapping = { 0: { cik_str: 320193, ticker: 'AAPL' } };
const createdUtc = Math.floor(Date.now() / 1000) - 100;
const posts = { data: { posts: [
  { id: 'ok', title: '$AAPL bullish earnings', createdUtc },
  { id: 'duplicate', title: '$AAPL bullish earnings', createdUtc },
  { id: 'ok', title: 'AAPL bearish earnings', createdUtc },
  { id: 'off', title: 'AAPLE bearish', createdUtc },
  { id: 'stale', title: '$AAPL bearish', createdUtc: 1599000000 },
  { id: 'future', title: '$AAPL buying', createdUtc: createdUtc + 86400 },
] } };

function fixture(rows: unknown, filingResponse: unknown = company, reddit: unknown = posts) {
  const requests: string[] = [], calls: string[] = [];
  const fetcher: typeof safePublicFetch = async (url, opts) => {
    requests.push(url);
    assert.equal(opts?.maxRedirects, 0);
    assert.match(opts?.headers?.['User-Agent'] ?? '', /@unitcostlab.com/);
    const body = url.endsWith('/company_tickers.json') ? mapping : filingResponse;
    return { ok: true, status: 200, truncated: false, finalUrl: url, contentType: 'application/json', bodyText: JSON.stringify(body) };
  };
  const runner: RecipeIngredientRunner = async (id, params) => {
    calls.push(id);
    const spec = RECIPE_INGREDIENTS[id];
    const value = id === 'sec_insider_trading' ? rows : reddit;
    if (value === null) throw new Error('fixture private diagnostic');
    if (id === 'sec_insider_trading') assert.deepEqual(params, { cik: '320193' });
    return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
      cached: false, value, fetchedAt: new Date().toISOString() };
  };
  const runtime = { recipeRunner: runner, recipePublicFetcher: fetcher } as AppRuntime;
  return { requests, calls, run: async (payload: unknown = { ticker: 'aapl' }) => {
    const response = await r08.execute(runtime, r08.inputSchema.parse(payload));
    assert.equal(response.responseBytes, Buffer.byteLength(JSON.stringify(response.output)));
    assert.ok(response.responseBytes <= 4096);
    return r08.outputSchema.parse(response.output);
  } };
}

test('R08 validates issuer, aggregates only recent SECForm4 purchases and sales and links SEC originals', async () => {
  const f = fixture({ cik: '320193', transactions: [
    trade, trade, { ...trade, insider: 'Director B', total: 2050 },
    { ...trade, transaction_date: day() + ' Purchase', total: 'USD 500.50' },
    { ...trade, transaction_date: day() + ' Sale (A)' },
    { ...trade, transaction_date: day(90) + ' Purchase' },
    { ...trade, transaction_date: day() + ' Grant' }, { ...trade, currency: 'CNY' },
    { ...trade, filing_url: 'https://www.sec.gov/Archives/edgar/data/1345/000114036126888888/form4.xml' },
  ] });
  const report = await f.run();
  assert.deepEqual(f.requests, ['https://www.sec.gov/files/company_tickers.json', 'https://data.sec.gov/submissions/CIK0000320193.json']);
  assert.deepEqual(f.calls, ['sec_insider_trading', 'reddit_search']);
  assert.equal(report.issuer.cik, '0000320193');
  assert.deepEqual(report.filings.map(x => x.form), ['4', '10-K', '10-Q', '8-K']);
  assert.equal(report.filings[0]?.url, filing);
  const a = report.insider_activity;
  assert.equal(a.purchases, 1);
  assert.equal(a.sales, 2);
  assert.equal(a.net_usd, -11550);
  assert.equal(a.edgar_matches, 3);
  assert.equal(a.amendments_excluded, 1);
  assert.deepEqual(a.clusters, [{ day: day(), side: 'Sale', insiders: 2, total_usd: 12050.5 }]);
  assert.deepEqual(report.sentiment, { matched_posts: 1, bullish: 1, bearish: 0, divergence: 'OPPOSED' });
  assert.match(report.limitations.join(' '), /RSU.*10b5-1/);
  assert.equal(report.meta.upstream_cost_usd, 0.0103);
  assert.equal(report.meta.upstream_cost_cap_usd, 0.02);
});

test('R08 rejects ticker and SEC column conflicts before paid fanout and refuses contradictory trade evidence', async () => {
  for (const input of [{}, { ticker: 'AAPL', cik: '123' }, { ticker: 'localhost:443' }, { cik: '0' }, { ticker: 'AAPL', url: 'https://evil.test' }]) {
    assert.equal(r08.inputSchema.safeParse(input).success, false);
  }
  for (const data of [{ ...company, cik: '789019' }, { ...company, tickers: ['MSFT'] },
    { ...company, filings: { recent: { ...recent, filingDate: [] } } },
    { ...company, filings: { recent: { ...recent, primaryDocument: recent.primaryDocument.map(() => '../injected') } } }]) {
    const f = fixture([trade], data);
    await assert.rejects(f.run(), RecipeUpstreamError);
    assert.equal(f.calls.length, 0);
  }
  for (const rows of [{ data: [trade], cik: '123' }, [{ ...trade, ticker: 'MSFT' }], { error: 'bad', data: [trade] },
    [], null, [{ ...trade, total: '-$42' }], [{ ...trade, transaction_date: day(1) + ' Sale (A)' }],
    [{ ...trade, transaction_date: day(100) + ' Sale' }], [{ ...trade, transaction_date: '2025-02-29 Sale' }]]) {
    await assert.rejects(fixture(rows).run(), RecipeUpstreamError);
  }
});

test('R08 CIK path skips the ticker table, bounds output and reports Reddit failure without leaking diagnostics', async () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ ...trade, insider: '甲'.repeat(52) + i, total: i + 1 }));
  const f = fixture({ data: rows }, company, null);
  const report = await f.run({ cik: '0000320193' });
  assert.equal(f.requests.length, 1);
  assert.equal(report.insider_activity.net_usd, -5050);
  assert.equal(report.sentiment, null);
  assert.equal(report.data_freshness.from, day(89));
  assert.equal(report.meta.upstream_cost_usd, 0.01);
  assert.ok(report.sources.some(s => s.status === 'UNAVAILABLE'));
  assert.match(report.limitations.join(' '), /Reddit/);
  assert.doesNotMatch(JSON.stringify(report), /private diagnostic/);
});

test('R08 excludes foreign CIK links and contradictory issuer fields and drops Reddit query drift', async () => {
  await assert.rejects(fixture([{ ...trade, filing_url: filing.replace('www.sec.gov', 'www.sec.gov.invalid') }]).run(), RecipeUpstreamError);
  await assert.rejects(fixture([{ ...trade, filing_url: filing.replace('/320193/', '/789019/') }]).run(), RecipeUpstreamError);
  await assert.rejects(fixture([{ ...trade, company_cik: '320193', issuer_cik: '789019' }]).run(), RecipeUpstreamError);
  const drift = await fixture([trade], company, { data: { query: 'MSFT', ...posts.data } }).run();
  assert.equal(drift.sentiment, null);
  assert.equal(drift.sources.find(s => s.source.includes('reddit'))?.status, 'UNAVAILABLE');
});

test('R08 an unmatched sale cannot reverse the EDGAR-linked direction in summary or sentiment', async () => {
  const sale = { transaction_date: day() + ' Sale', insider: 'Other Director', total: 250000 };
  const report = await fixture([{ ...trade, total: 100000, transaction_date: day() + ' Purchase' }, sale]).run();
  assert.equal(report.insider_activity.verified_net_usd, 100000);
  assert.equal(report.insider_activity.unlinked_net_usd, -250000);
  assert.equal(report.insider_activity.net_usd, -150000);
  assert.match(report.summary, /EDGAR-linked insider net USD 100000/);
  assert.equal(report.sentiment?.divergence, 'ALIGNED');
  assert.match(report.limitations.join(' '), /Direction changes/);
  const unknown = await fixture([sale]).run();
  assert.equal(unknown.insider_activity.verified_net_usd, null);
  assert.equal(unknown.sentiment?.divergence, 'INSUFFICIENT_EVIDENCE');
  assert.match(unknown.summary, /direction is unknown/);
});

// Reproduce the observed SECForm4 wire shape with relative dates and a synthetic insider.
const item = {
  transaction_date: day(2) + ' Sale', reported_datetime: day() + ' 6:33 pm',
  company: 'Apple Inc.', symbol: 'AAPL', symbol_url: 'https://www.secform4.com/#S1',
  insider_relationship: 'Example Officer\nDirector', insider_relationship_url: 'https://www.secform4.com/#I1',
  shares_traded: '114', average_price: '$326.64', total_amount: '$37,237', shares_owned: '39,725 (Direct)',
  filing: 'View', filing_url: 'https://www.secform4.com/filings/320193/0001140361-26-048649.htm',
};

test('R08 reads SECForm4 data.items, uses the reported total and resolves the accession to the SEC original', async () => {
  const items = [item, { ...item, shares_traded: '115' }, ...Array(38).fill(item)];
  const f = fixture({ status: 'success', data: { items } }, { ...company, name: item.company });
  const result = await f.run();
  assert.equal(result.insider_activity.sales, 2);
  assert.equal(result.insider_activity.net_usd, -74474);
  assert.equal(result.insider_activity.edgar_matches, 2);
  assert.deepEqual(result.insider_activity.largest_trades[0], {
    day: day(2), side: 'Sale', insider: 'Example Officer Director', total_usd: 37237, accession: acc,
  });
  assert.equal(result.filings[0]?.url, filing);
  assert.deepEqual(f.requests, ['https://www.sec.gov/files/company_tickers.json', 'https://data.sec.gov/submissions/CIK0000320193.json']);
  assert.doesNotMatch(JSON.stringify(result), /www\.secform4\.com/);
});

test('R08 rejects conflicting symbols, wrong SECForm4 filing paths and unsupported amounts in data.items', async () => {
  for (const patch of [
    { symbol: 'MSFT' }, { filing_url: item.filing_url.replace('/320193/', '/789019/') },
    { filing_url: item.filing_url.replace(acc, '0001140361-26-888888') },
    { filing_url: item.filing_url.replace(acc, 'not-an-accession') },
    { total_amount: 'EUR 37,237' }, { insider_relationship: '' },
  ]) {
    const response = { status: 'success', data: { items: [{ ...item, ...patch }] } };
    await assert.rejects(fixture(response, { ...company, name: item.company }).run(), RecipeUpstreamError);
  }
});
