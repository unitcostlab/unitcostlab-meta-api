import assert from 'node:assert/strict';
import { it } from 'node:test';
import { prepareMonitor } from '../src/monitors/prepare.js';
import { filings } from '../src/monitors/filings.js';
import { planIntake } from '../src/monitors/intake-plan.js';

const issuer = '0001000001', ref = '0000999999-26-000021';
const root = 'https://www.sec.gov/Archives/edgar/data/1000001/000099999926000021/';
const contact = 'Fixture notices@example.org';
const citation = root + 'news.htm';
const story = { identifier: 'UNPUBLISHED_STORY_ID', datePublished: '2026-04-06T19:05:00Z', citation };
const onReceipt = '2026-04-06T21:00:00.000Z';
const input = { source: 'edgar-news', cik: issuer, time_zone: 'America/New_York',
  coverage_complete: true, articles: [story], issuer_path: '/news/contract' };
const recent = { accessionNumber: [ref], form: ['8-K'], reportDate: ['2026-04-06'],
  acceptanceDateTime: ['2026-04-06T19:00:00Z'], items: ['1.01,9.01'] };
const entity = { cik: issuer, filings: { recent }, investorWebsite: 'https://ir.issuer.example/archive' };
const article = 'The company announced a five-year agreement to supply replacement parts for one customer. No annual minimum applies.';
const text = ['<SEC-DOCUMENT>' + ref + '.txt : 20260406', '<SEC-HEADER>' + ref + '.hdr.sgml : 20260406',
  '<ACCEPTANCE-DATETIME>20260406150000', 'ACCESSION NUMBER: ' + ref, 'CONFORMED SUBMISSION TYPE: 8-K',
  'CONFORMED PERIOD OF REPORT: 20260406', 'FILER:', '    COMPANY DATA:', '       CENTRAL INDEX KEY: ' + issuer,
  '</SEC-HEADER>', '<DOCUMENT>', '<TYPE>EX-99.1', '<SEQUENCE>2', '<FILENAME>release.htm', '<TEXT>',
  '<html><body><p>' + article + '</p></body></html>', '</TEXT>', '</DOCUMENT>', '</SEC-DOCUMENT>'].join('\n');
const page = { '@type': 'NewsArticle', url: 'https://ir.issuer.example/news/contract', datePublished: '2026-04-06T17:55:00Z' };
const html = '<script type="application/ld+json">' + JSON.stringify(page) + '</script><article>' + article + '</article>';
function deliver(args: unknown = input, payload = [JSON.stringify(entity), text, html], agent = contact) {
  const calls: string[] = [];
  return {
    calls, task: prepareMonitor(JSON.stringify(args), { fetchOfficial: true, secUserAgent: agent, network: {
      lookupFn: async () => [{ address: '93.184.216.34' }],
      fetchImpl: async (url, init) => {
        assert.equal(init.redirect, 'manual');
        const i = calls.push(url) - 1;
        assert.equal((init.headers as Record<string, string>)['User-Agent'] === contact, i < 2);
        if (i >= payload.length) return new Response('not found', { status: 404 });
        return new Response(payload[i]);
      },
    } }),
  };
}

it('41 | fetches the single cited SEC submission and issuer exhibit, never sends a news identifier or contact to the IR site', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(onReceipt) });
  const online = deliver();
  const result = await online.task;
  assert.deepEqual(online.calls, ['https://data.sec.gov/submissions/CIK' + issuer + '.json', root + ref + '.txt', page.url]);
  const { issuer_path, ...fields } = input;
  const offline = await prepareMonitor(JSON.stringify({ ...fields, observed_at: onReceipt, response: entity,
    sec_submission: text, issuer_page: { observed_at: onReceipt, url: page.url, status: 200, html } }));
  assert.deepEqual(result, offline);
  assert.doesNotMatch(JSON.stringify(result), /five-year|UNPUBLISHED_STORY_ID|notices@example/);
  const doc = filings.analyze(filings.schema.parse(result.input));
  assert.match(JSON.stringify(doc), /2026-04-06T17:55:00/);
  const withoutPage = deliver(fields);
  await withoutPage.task;
  assert.equal(withoutPage.calls.length, 2);
});

it('41 | stops before the next dispatch on wrong issuer, missing archive, stale evidence, mismatch or destination conflict', async () => {
  for (const [args, data, reason, n] of [
    [{ ...input, issuer_path: '//other.example' }, [], /VALIDATION_ERROR/, 0],
    [{ ...input, articles: [{ ...story, citation: citation.replace('1000001/', '1000002/') }] }, [], /ISSUER_MISMATCH/, 0],
    [{ ...input, articles: [story, { ...story, citation: citation.replace('26000021', '26000022') }] }, [], /AMBIGUOUS_NEWS_TARGET/, 0],
    [input, [JSON.stringify({ ...entity, investorWebsite: 'https://localhost/' })], /NO_VERIFIED_INVESTOR_HOST/, 1],
    [input, [JSON.stringify(entity).replace(ref, '0000999999-26-000022')], /ACCESSION_NOT_IN_RECENT/, 1],
    [input, [JSON.stringify(entity)], /SOURCE_HTTP_404/, 2],
    [input, [JSON.stringify(entity), text.slice(0, -1)], /INCOMPLETE_SUBMISSION/, 2],
    [input, [JSON.stringify(entity), text.replace(issuer, '0001000002')], /SEC_HEADER_MISMATCH|VALIDATION_ERROR/, 2],
    [input, [JSON.stringify(entity), text, html.replace('five-year', 'eight-year')], /EXHIBIT_BODY_MISMATCH/, 3],
  ] as const) {
    const entry = deliver(args, [...data]);
    await assert.rejects(entry.task, reason);
    assert.equal(entry.calls.length, n);
  }
  const invalid = deliver(input, [], 'no');
  await assert.rejects(invalid.task, /SEC_CONTACT_REQUIRED/);
  assert.equal(invalid.calls.length, 0);
});

it('41 | discovers at most three same-origin candidates and never infers absence of a release from a search miss', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(onReceipt) });
  const { issuer_path, ...query } = input;
  const directory = ['<a href="https://another.example/news/unrelated">link</a>',
    '<script><a href="/news/trap"></a></script>', '<a href="/news/old">earlier</a>',
    '<a href="/news/contract">announcement</a>', '<a href="/news/contract">same</a>',
    '<a href="/news/later">other</a>', '<a href="/news/overflow">stop</a>'].join('');
  const discover = { ...query, discover_release: true };
  const archive = [JSON.stringify(entity), text, directory, '<h1>previous</h1>', html, '<h1>next</h1>'];
  const good = deliver(discover, archive);
  assert.match(JSON.stringify(await good.task), /release.htm/);
  assert.deepEqual(good.calls.slice(2), [entity.investorWebsite, 'https://ir.issuer.example/news/old',
    page.url, 'https://ir.issuer.example/news/later']);
  await assert.rejects(deliver(discover, archive.map(s => s === html ? '<h1>other</h1>' : s)).task,
    /VERIFY_ISSUER_RELEASE/);
  archive[5] = html.replace(page.url, 'https://ir.issuer.example/news/later');
  await assert.rejects(deliver(discover, archive).task, /AMBIGUOUS_ISSUER_RELEASE/);
  const unknown = deliver({ ...query, articles: [{ ...story, citation: undefined,
    headline: 'Example Holdings may sign a supply agreement' }] }, [JSON.stringify({ ...entity, name: 'Example Holdings' })]);
  const result = await unknown.task;
  const report = filings.analyze(filings.schema.parse(result.input));
  assert.equal(unknown.calls.length, 1);
  assert.match(JSON.stringify(report.event_candidates), /VERIFY_DIRECT_REFERENCE/);
  assert.deepEqual(report.stories, []);
});

it('41 and 44 | counts the filing, period and discovery separately from primary documents', () => {
  const p = { as_of: onReceipt, through: '2026-04-07T21:00:00Z', rounds: 2, budget_microusd: 0 };
  assert.deepEqual(planIntake({ ...p, source: 'edgar-news', with_submission: true, discover_release: true })
    .lines.map(l => l.units), [2, 2, 6, 2, 2]);
  assert.deepEqual(planIntake({ ...p, scenario: 'B046', source: 'edgar-news', with_submission: true }).missing,
    ['submissions', 'articles', 'issuer_release', 'filing_archive', 'fiscal_period']);
  assert.deepEqual(planIntake({ ...p, scenario: 'B046', source: 'sec' }).missing, ['submissions', 'articles', 'fiscal_period']);
  assert.throws(() => planIntake({ ...p, scenario: 'B098', source: 'edgar-news' }), /INVALID_PLAN_SCOPE/);
  for (const vendor of ['litescrape', 'serpapi', 'anyapi']) {
    const trial = { ...p, source: vendor + '-patents', originals_per_round: 3 };
    const a = planIntake(trial);
    assert.deepEqual(a.lines.map(l => l.units), [2, 6, 6]);
    const b = planIntake({ ...trial, evidence: [{ evidence: 'discovery', on_hand: 2 }] });
    assert.deepEqual([b.missing, b.max_collection_microusd], [['original', 'publication_history'], null]);
  }
});

function amendmentCase(count = 1) {
  const row = structuredClone(recent);
  const documents = [];
  const links = [];
  for (let j = 0; j < count; j++) {
    const n = '0000999999-26-0000' + String(22 + j);
    row.accessionNumber.push(n);
    row.form.push('8-K/A');
    row.items.push('1.01');
    row.reportDate.push('2026-04-06');
    row.acceptanceDateTime.push('2026-04-06T20:0' + j + ':00Z');
    documents.push(text.replaceAll(ref, n).replace('TYPE: 8-K', 'TYPE: 8-K/A')
      .replace('150000', '160' + j + '00').replace('TYPE>EX-99.1', 'TYPE>8-K/A').replace('SEQUENCE>2', 'SEQUENCE>1')
      .replace(article, 'This amendment corrects Form 8-K (SEC accession number ' + ref + ').'));
    links.push(root.replace('000099999926000021', n.replaceAll('-', '')) + n + '.txt');
  }
  return { data: { ...entity, filings: { recent: row } }, documents, links };
}

function readAmendment(args: object, payload: string[]) {
  const calls: string[] = [];
  return { calls, task: prepareMonitor(JSON.stringify(args), { fetchOfficial: true, secUserAgent: contact, network: {
    lookupFn: async () => [{ address: '93.184.216.34' }],
    fetchImpl: async (url, options) => {
      assert.equal(options.redirect, 'manual');
      assert.equal((options.headers as Record<string, string>)['User-Agent'] === contact, new URL(url).hostname.endsWith('.sec.gov'));
      const i = calls.push(url) - 1;
      return i < payload.length ? new Response(payload[i]) : new Response(null, { status: 404 });
    },
  } }) };
}

it('41 | a bounded amendment read proves the explicit correction without an analyst supplying the links', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(onReceipt) });
  const { data, documents, links } = amendmentCase(2);
  const { issuer_path, ...scope } = input;
  const response = JSON.stringify(data);
  const manual = await prepareMonitor(JSON.stringify({ ...scope, observed_at: onReceipt, response: data, sec_submission: text,
    amendment_submissions: documents, issuer_page: { status: 200, observed_at: onReceipt, url: page.url, html } }));
  const missed = await deliver(scope, [response, text]).task;
  const pending = filings.analyze(filings.schema.parse(missed.input));
  assert.ok(Array.isArray(pending.stories) && pending.stories.length === 1);
  assert.equal(pending.stories[0]!.publication.reason, 'RESOLVE_AMENDMENT_OR_FILING');
  const got = readAmendment({ ...input, max_amendments: 2 }, [response, text, ...documents, html]);
  const capture = await got.task;
  assert.deepEqual(capture, manual);
  assert.deepEqual(got.calls, ['https://data.sec.gov/submissions/CIK' + issuer + '.json', root + ref + '.txt', ...links, page.url]);
  const result = filings.analyze(filings.schema.parse(capture.input));
  assert.ok(Array.isArray(result.stories) && result.stories.length === 1);
  assert.equal(result.stories[0]!.disclosure, 'CORRECTED');
  assert.equal(result.stories[0]!.publication.reason, 'REVIEW_CORRECTION');
  assert.doesNotMatch(JSON.stringify(capture), /amendment corrects|notices@example|UNPUBLISHED_STORY_ID|five-year/);
  const clean = readAmendment({ ...scope, max_amendments: 1 }, [JSON.stringify(entity), text]);
  const known = await clean.task;
  assert.equal(clean.calls.length, 2);
  const cleanResult = filings.analyze(filings.schema.parse(known.input));
  assert.ok(Array.isArray(cleanResult.stories) && cleanResult.stories.length === 1);
  assert.equal(cleanResult.stories[0]!.publication.action, 'ALLOW_ATTRIBUTED_FILING_NOTICE');
});

it('41 | refuses over-budget, unbound, contradictory, hidden and truncated amendment originals', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(onReceipt) });
  const { data, documents } = amendmentCase(2);
  const form = { ...input, max_amendments: 2 };
  const header = JSON.stringify(data), doc = documents[0]!;
  for (const [args, supply, length, reason] of [
    [{ ...form, max_amendments: 5 }, [], 0, /VALIDATION_ERROR/],
    [{ ...form, amendments: [] }, [], 0, /AMBIGUOUS_AMENDMENT/],
    [{ ...form, amendment_submissions: [doc] }, [], 0, /AMBIGUOUS_AMENDMENT/],
    [{ ...form, max_amendments: 1 }, [header], 1, /AMENDMENT_LIMIT/],
    [form, [header, text], 3, /SOURCE_HTTP_404/],
    [form, [header, text, documents[1]!], 3, /AMENDMENT_HEADER_MISMATCH/],
    [form, [header, text, doc.replace('corrects', 'mentions')], 3, /AMBIGUOUS_AMENDMENT/],
    [form, [header, text, doc.replace('This amendment', '<!--This amendment').replace(').</p>', ').--></p>')], 3, /AMBIGUOUS_AMENDMENT/],
    [form, [header, text, doc.replace('160000', '160001')], 3, /AMENDMENT_HEADER_MISMATCH/],
    [form, [header, text, doc.slice(0, -1)], 3, /AMENDMENT_HEADER_MISMATCH/],
    [form, [header, text, 'A'.repeat(512001)], 3, /SOURCE_TOO_LARGE/],
  ] as const) {
    const item = readAmendment(args, [...supply]);
    await assert.rejects(item.task, reason);
    assert.equal(item.calls.length, length);
  }
});

it('41 | reserves every possible amendment for each cycle, with no free backfill or unquoted request', () => {
  const p = { source: 'edgar-news', as_of: onReceipt, through: onReceipt, rounds: 2, budget_microusd: 39,
    with_submission: true, discover_release: true, max_amendments: 4 };
  const plan = planIntake(p);
  assert.deepEqual(plan.lines.map(v => v.units), [2, 2, 6, 2, 2, 8]);
  assert.ok(plan.missing.includes('amendment_archive'));
  const evidence = plan.lines.map(({ evidence }) => ({ evidence, quotes: [{ valid_from: onReceipt, valid_until: onReceipt,
    max_microusd_per_attempt: 2, calls_per_unit: 1, retries: 0 }] }));
  const estimate = planIntake({ ...p, evidence });
  assert.deepEqual([estimate.max_calls, estimate.max_collection_microusd, estimate.action], [22, 44, 'OVER_BUDGET']);
  assert.throws(() => planIntake({ ...p, with_submission: undefined, discover_release: undefined }), /INVALID_PLAN_SCOPE/);
  assert.throws(() => planIntake({ ...p, evidence: [{ evidence: 'amendment_archive', on_hand: 2 }] }),
    /DIRECT_FETCH_REQUIRES_PER_REQUEST_QUOTE/);
});
