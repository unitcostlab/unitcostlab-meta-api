import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type RecipeIngredientId } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { r07 } from '../src/recipes/r07-saas-renewal-churn-intel.js';

process.env.LOG_SILENT = '1';
const input = { domain: 'acme.test' };
const g2 = { slug: 'acme', name: 'Acme', vendor_name: 'Acme Inc.', rating: 8.8, rating_scale: 10, review_count: 26 };
const job = { company: 'ACME Inc.', job_id: 'j1', title: 'Buyer' };
const now = new Date();
const month = (offset: number) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1) / 1000;
const post = { title: 'Switching from acme.test', id: 'ab', createdUtc: Math.floor(now.getTime() / 1000) - 120 };
const defaultPage = '<h2>Pro</h2><p>$29 per seat per month</p>' +
  '<script src="https://cdn.jsdelivr.net/npm/acme-library@1.0.0/main.js"></script>';
type Sources = Partial<Record<RecipeIngredientId, unknown>>;

function fixture(t: TestContext, sources: Sources, html = defaultPage, redirect = false, statusDescription?: string) {
  const urls: string[] = [], packages: string[] = [];
  const rt = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
    recipeRunner: async id => {
      const spec = RECIPE_INGREDIENTS[id];
      if (!(id in sources)) throw Error('secret upstream exception');
      return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
        value: sources[id], cached: false, fetchedAt: now.toISOString() };
    },
    recipePublicFetcher: async url => {
      urls.push(url);
      const status = url === 'https://status.acme.test/api/v2/status.json';
      if (!status && url !== 'https://acme.test/pricing') throw Error('unexpected target');
      return { ok: true, status: 200, contentType: status ? 'application/json' : 'text/html', truncated: false,
        finalUrl: redirect ? 'https://other.test/pricing' : url,
        bodyText: status ? JSON.stringify({ page: { url: 'https://status.acme.test' },
          status: { indicator: statusDescription ? 'none' : 'major', description: statusDescription } }) : html };
    },
    ossRegistryFetcher: async (_ecosystem, name, version) => {
      packages.push(name + '@' + version);
      return { status: 'FOUND', resolvedVersion: version, latestVersion: version!, license: 'MIT',
        lastPublishedDate: '2025-10-20', deprecated: false, maintainerCount: 4, openssfScore: null };
    },
    osvBatchFetcher: async () => ({ status: 'CHECKED', vulnsByIndex: [[{ id: 'TEST-123', severity: 'HIGH' }]] }),
  });
  t.after(() => rt.close());
  return { urls, packages, run: async (query = input) => {
    rt.recipeCache.clear();
    const result = await r07.execute(rt, r07.inputSchema.parse(query));
    assert.ok(result.responseBytes <= r07.maxPayloadBytes);
    return r07.outputSchema.parse(result.output);
  } };
}

// G2 fields from the observed response. LinkedIn and public pages are offline fixtures.
const slack = {
  slug: 'slack', name: 'Slack', url: 'https://www.g2.com/products/slack',
  reviews_url: 'https://www.g2.com/products/slack/reviews',
  alternatives_url: 'https://www.g2.com/products/slack/competitors/alternatives',
  vendor_name: 'Salesforce', vendor_url: 'https://www.g2.com/sellers/salesforce',
  rating: 4.5, review_count: 40060,
};

test('R07 decodes G2 results and independently verifies a differently named seller through the product company', async t => {
  const sources: Sources = { g2_profile: { results: slack },
    linkedin_company: { name: 'Slack', website: 'https://www.slack.com/' } };
  const { run } = fixture(t, sources);
  const result = await run({ domain: 'slack.com' });
  assert.deepEqual(result.g2, { product: 'Slack', slug: 'slack', rating_5: 4.5, reviews: 40060 });
  assert.ok(result.team);
  sources.g2_profile = { results: g2 };
  sources.linkedin_company = { name: 'Acme', website: 'acme.test' };
  assert.equal((await run()).g2.rating_5, 4.4);
});

test('R07 rejects seller exceptions without matching LinkedIn name, domain and canonical G2 links', async t => {
  const company = { name: 'Slack', website: 'https://slack.com' };
  const sources: Sources = { g2_profile: { results: slack },
    similarweb_overview: { data: { domain: 'slack.com', monthlyVisits: 90000 } } };
  const { run, urls } = fixture(t, sources);
  const reject = () => assert.rejects(run({ domain: 'slack.com' }), RecipeUpstreamError);
  for (const linkedin of [null, { ...company, name: 'Slack Consulting' }, { ...company, website: 'slack.com.evil.test' },
    { ...company, found: false }, { company: { ...company, success: false } }]) {
    sources.linkedin_company = linkedin;
    await reject();
  }
  sources.linkedin_company = company;
  for (const patch of [{ name: 'Slack Plus' }, { slug: 'slack-plus' }, { website: 'other.test' },
    { url: 'https://www.g2.com/products/different' }, { url: 'https://www.g2.com.evil.test/products/slack' },
    { reviews_url: 'https://www.g2.com/products/other/reviews' },
    { alternatives_url: 'https://www.g2.com/products/other/competitors/alternatives' },
    { vendor_url: 'https://www.g2.com/sellers/unrelated' }, { found: false }, { review_count: 0 }]) {
    sources.g2_profile = { results: { ...slack, ...patch } };
    await reject();
  }
  for (const invalid of [{ success: false, results: slack }, { results: [slack] }, { results: null }]) {
    sources.g2_profile = invalid;
    await reject();
  }
  assert.deepEqual(urls, []);
});

test('R07 joins vendor pricing, OSV, scoped discussion, adjacent visits and matched hiring without inventing churn', async t => {
  const { run, urls, packages } = fixture(t, {
    g2_profile: g2,
    similarweb_overview: { data: { ...input, monthlyVisits: 8500, snapshotUtc: month(1), visitsHistory: [
      { monthUtc: month(1), visits: 8500 }, { monthUtc: month(2), visits: 10000 },
    ] } },
    linkedin_company: { company: { name: 'Acme', website: 'https://www.acme.test', employee_count: 108,
      employee_history: [{ monthUtc: month(2), employee_count: 100 }, { monthUtc: month(1), employee_count: 108 }] } },
    linkedin_jobs: { jobs: [job, job, { ...job, job_id: 2, company: 'Acme Consulting' }, { ...job, job_id: 3, company_domain: 'other.test' }] },
    reddit_search: { data: { posts: [post, { ...post, id: 'bc' }, { ...post, title: 'cancel acme.test plans' },
      { ...post, id: 'cd', title: 'switching from notacme.test' }, { ...post, id: 'de', title: 'cancel acme.test.evil.example' },
      { ...post, id: 'ef', title: 'cancel acme.test', createdUtc: post.createdUtc - 35 * 86400 },
      { ...post, id: 'fg', title: 'using acme.test' }] } },
  });
  const out = await run();
  assert.equal(out.verdict, 'REVIEW_BEFORE_RENEWAL');
  assert.equal(out.g2.rating_5, 4.4);
  assert.equal(out.traffic?.change_pct, -15);
  assert.deepEqual(out.team, { employees: 108, change_pct: 8, linkedin_job_sample: 1 });
  assert.deepEqual(out.reddit, { matched_posts: 2, switching_mentions: 1 });
  assert.deepEqual(out.public_pricing, [{ plan: 'Pro', monthly_usd: 29, annual_usd: null, unit: 'per_seat' }]);
  assert.equal(out.status_indicator, 'major');
  assert.deepEqual(out.pricing_page_osv, { npm_release: 'acme-library@1.0.0', advisories: 1 });
  assert.deepEqual(packages, ['acme-library@1.0.0']);
  assert.deepEqual(urls.sort(), ['https://acme.test/pricing', 'https://status.acme.test/api/v2/status.json']);
  assert.ok(out.renewal_leverage.some(term => term.includes('SLA')));
  assert.equal(out.meta.sources_succeeded, 8);
  assert.ok(out.data_freshness.oldest_fetch);
  assert.match(out.limitations.join(' '), /cannot measure customer churn/);
});

test('R07 missing secondary sources, unsafe redirects and conflicting employers do not imply zero risk', async t => {
  const { run, packages } = fixture(t, {
    g2_profile: { ...g2, website: 'https://acme.test' },
    reddit_search: { data: { posts: [{ ...post, title: 'Learning acme.test' }] } },
    linkedin_company: { name: 'Acme', website: 'https://notacme.test', employee_count: 999 },
    linkedin_jobs: { jobs: [job] }, similarweb_overview: { data: { domain: 'other.test', monthlyVisits: 7 } },
  }, defaultPage, true);
  const out = await run();
  assert.equal(out.verdict, 'LIMITED_EVIDENCE');
  assert.equal(out.team, null);
  assert.equal(out.traffic, null);
  assert.equal(out.reddit?.switching_mentions, 0);
  assert.equal(out.status_indicator, null);
  assert.deepEqual(out.public_pricing, []);
  assert.equal(out.pricing_page_osv, null);
  assert.deepEqual(packages, []);
  assert.ok(out.limitations.some(v => /unverified/i.test(v)));
  assert.ok(out.sources.some(s => s.status === 'UNAVAILABLE'));
  assert.ok(!JSON.stringify(out).includes('secret'));
});

test('R07 requires an affirmative, dated, product-specific sunset notice', async t => {
  const sources = { g2_profile: { ...g2, website: 'https://acme.test' } };
  for (const status of ['No service sunset is planned.', 'Our product will not be discontinued on June 30, 2027.',
    'If our service is sunsetting on June 30, 2027, customers will receive notice.',
    'OtherTool will be discontinued on June 30, 2027.', 'Our service sunset policy starts June 30, 2027.',
    'Acme will be discontinued on February 31, 2027.']) {
    const result = await fixture(t, sources, '<p>Acme</p>', false, status).run();
    assert.notEqual(result.verdict, 'REVIEW_BEFORE_RENEWAL');
    assert.doesNotMatch(result.renewal_leverage.join(' '), /sunset/i);
  }
  const result = await fixture(t, sources, '<p>Acme</p>', false, 'Acme will be discontinued on May 30, 2027.').run();
  assert.equal(result.verdict, 'REVIEW_BEFORE_RENEWAL');
  assert.match(result.renewal_leverage.join(' '), /sunset/i);
});

test('R07 rejects a slug-only G2 coincidence when no source confirms the requested domain', async t => {
  const { run } = fixture(t, { g2_profile: g2,
    linkedin_company: { name: 'Acme', website: 'https://notacme.test' },
    similarweb_overview: { data: { domain: 'other.test', monthlyVisits: 7 } },
  }, defaultPage, true);
  await assert.rejects(run(), RecipeUpstreamError);
});

test('R07 rejects wrong product, wrong vendor, unsupported rating scale and no reviews before free probes', async t => {
  const sources: Sources = {};
  const { run, urls } = fixture(t, sources);
  for (const patch of [{ slug: 'other' }, { vendor_name: 'Other' }, { website: 'other.test' },
    { url: 'https://g2.com/products/someone-else/reviews' }, { rating_scale: 0 }, { review_count: 0 }, { found: false }]) {
    sources.g2_profile = { ...g2, ...patch };
    await assert.rejects(run(), RecipeUpstreamError);
  }
  assert.deepEqual(urls, []);
});

test('R07 skips foreign prices, unpinned script guesses, LinkedIn totals and non-comparable traffic observations', async t => {
  const sources: Sources = { g2_profile: g2, linkedin_company: { name: 'Acme', website: 'acme.test', employees: '51-200' },
    linkedin_jobs: { total: 500 }, reddit_search: { data: { posts: [post] } } };
  const { run, packages } = fixture(t, sources, '<h2>Business</h2><p>€30/month</p><script src="https://unpkg.com/lib@latest"></script>');
  for (const prior of [month(3), month(1), month(-1)]) {
    sources.similarweb_overview = { data: { ...input, monthlyVisits: 9999,
      visitsHistory: [{ monthUtc: prior, visits: 77 }, { monthUtc: month(1), visits: 9999 }] } };
    const out = await run();
    assert.equal(out.traffic?.change_pct, null);
    assert.equal(out.team?.change_pct, null);
    assert.equal(out.team?.employees, null);
    assert.equal(out.team?.linkedin_job_sample, null);
    assert.deepEqual(out.public_pricing, []);
    assert.deepEqual(packages, []);
  }
});
