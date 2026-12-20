import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoundedTtlCache } from '../src/core/cache.js';
import { createAppRuntime } from '../src/core/runtime.js';
import type { SafeFetchResult } from '../src/core/safe-http.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { AdLandingDriftInputSchema, AdDecisionSchema } from '../src/tools/internal/landing/schema.js';
import { AdLandingDriftService } from '../src/tools/internal/landing/service.js';
import { CitationFreshnessInputSchema, CITATION_FRESHNESS_SEO_METADATA, CitationDecisionSchema } from '../src/tools/citation-freshness-check/schema.js';
import { CitationFreshnessService } from '../src/tools/citation-freshness-check/service.js';

process.env.LOG_SILENT = '1';
const url = 'https://store.example.org/lamp';
const page = (url: string, bodyText: string, status = 200): SafeFetchResult => ({
  ok: status === 200, status, finalUrl: url, bodyText, truncated: false, contentType: 'text/html',
});
const cache = () => new BoundedTtlCache<SafeFetchResult>({ maxEntries: 8, defaultTtlMs: 60000 });
const ld = (offers: unknown, text = '') =>
  '<script type="application/ld+json">' + JSON.stringify({ '@type': 'Product', offers }) + '</script>' + text;
const blue = { '@type': 'Offer', sku: 'BLUE', price: '29', priceCurrency: 'USD', availability: 'https://schema.org/InStock' };
const red = { ...blue, sku: 'RED', price: '42', availability: 'https://schema.org/OutOfStock' };
async function ad(ad_headline: string, details: Record<string, unknown>) {
  const input = AdLandingDriftInputSchema.parse({ ad_headline, as_of_date: '2026-12-19', ...details });
  const result = await new AdLandingDriftService().check(input);
  assert.equal(result.upstreamCostUsd, 0);
  assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
  assert.deepEqual(AdDecisionSchema.parse(result.output.decision).action, result.output.recommended_action);
  return result.output;
}

describe('Ad preflight decisions', () => {
  it('distinguishes missing evidence from real conflicts and never approves an unchecked claim', async () => {
    const out = await ad('$29, 40% off, Free shipping. Use code SAVE40. In stock!', { landing_snapshot: {} });
    assert.equal(out.verdict, 'INSUFFICIENT_EVIDENCE');
    assert.equal(out.decision.action, 'VERIFY_LANDING');
    assert.equal(out.conflicts.length, 0);
    assert.deepEqual(out.decision.missing_evidence.sort(), [
      'VERIFY_PRICE', 'VERIFY_STOCK', 'VERIFY_DISCOUNT', 'VERIFY_FREE_SHIPPING', 'PROMO_CODE_NOT_VISIBLE_ON_LANDING',
    ].sort());
    const noClaim = await ad('Our best launch yet', { landing_text: 'Shop our collection.' });
    assert.equal(noClaim.decision.priority_code, 'NO_TESTABLE_CLAIM');
  });

  it('isolates one matching SKU regardless of order and rejects mixed variant signals', async () => {
    for (const offers of [[red, blue], [blue, red]]) {
      const landing_html = ld(offers, '<p>Red: $42. Sold out.</p>');
      const selected = await ad('$29 in stock', { landing_html, target_sku: 'BLUE' });
      assert.equal(selected.decision.offer_match, 'SKU_MATCH');
      assert.equal(selected.verdict, 'ALIGNED');
      assert.equal(selected.observed_landing.price, 29);
      const stopped = await ad('$29 in stock', { landing_html, target_sku: 'RED' });
      assert.equal(stopped.decision.action, 'PAUSE_AD_IMMEDIATELY');
      assert.equal(stopped.decision.priority_code, 'OUT_OF_STOCK_CONFLICT');
      assert.equal(stopped.summary.price_gap_usd, 13);
      const unknown = await ad('$29', { landing_html });
      assert.equal(unknown.decision.action, 'VERIFY_LANDING');
      assert.equal(unknown.decision.offer_match, 'AMBIGUOUS');
      assert.equal(unknown.observed_landing.price, null);
      const missing = await ad('$29', { landing_html, target_sku: 'BLACK' });
      assert.equal(missing.decision.offer_match, 'SKU_NOT_FOUND');
      assert.equal(missing.decision.action, 'VERIFY_LANDING');
    }
    const snap = await ad('$19', { target_sku: 'BLUE', landing_snapshot: { sku: 'RED', actual_price: 90, currency: 'USD', availability: 'out_of_stock' } });
    assert.equal(snap.decision.action, 'VERIFY_LANDING');
    assert.equal(snap.summary.price_gap, null);
  });

  it('surfaces conflicting structured and visible evidence without pausing on either in isolation', async () => {
    const out = await ad('$29 in stock', { landing_html: ld(blue, '<p>Now $79, sold out.</p>') });
    assert.equal(out.decision.action, 'VERIFY_LANDING');
    assert.deepEqual(out.decision.source_conflicts, ['PRICE_SOURCE_DISAGREEMENT', 'STOCK_SOURCE_DISAGREEMENT']);
    assert.equal(out.summary.price_gap_usd, null);
    assert.equal(out.observed_landing.availability, 'unknown');
    assert.equal(out.observed_landing.sources?.json_ld.price, 29);
    assert.equal(out.observed_landing.sources?.visible.price, 79);
    const clean = await ad('$29', { landing_html: ld(blue, '<title>$80</title><del>$74</del><p hidden>Sold out</p><p>Now $29</p>') });
    assert.equal(clean.decision.action, 'KEEP_RUNNING');
  });

  it('does not compare unrelated SKUs, other markets, access challenges or malformed prices', async () => {
    const wrongSku = await ad('$29 free shipping', { landing_html: ld(red, 'Free shipping over $99.'), target_sku: 'BLUE' });
    assert.equal(wrongSku.decision.priority_code, 'SKU_NOT_FOUND');
    assert.equal(wrongSku.conflicts.length, 0);
    const otherMarket = await ad('$29 free shipping', { landing_html: ld(red), target_market: 'US', landing_market: 'CA' });
    assert.equal(otherMarket.decision.priority_code, 'MARKET_MISMATCH');
    assert.equal(otherMarket.conflicts.length, 0);
    const gate = await ad('$29', { landing_html: '<title>Access denied</title><p>Try our $60 subscription.</p>' });
    assert.equal(gate.decision.priority_code, 'ACCESS_CHALLENGE');
    const multiple = await ad('$29', { landing_html: ld({ ...blue, price: 59 }, 'Basic $29, premium $59.') });
    assert.equal(multiple.decision.priority_code, 'MULTIPLE_VISIBLE_PRICES');
    const malformed = await ad('$29', { landing_html: ld({ ...blue, price: { toString: 4 } }) });
    assert.equal(malformed.decision.action, 'VERIFY_LANDING');
    assert.equal(malformed.summary.price_gap, null);
  });

  it('compares only a payable price and keeps shipping, savings and list amounts separate', async () => {
    const out = await ad('Free shipping over $45', { landing_text: 'Free shipping on orders over $65' });
    assert.equal(out.decision.priority_code, 'FREE_SHIPPING_MINIMUM_HIGHER');
    assert.equal(out.extracted_ad_claims.price, null);
    assert.equal(out.observed_landing.price, null);
    assert.equal(out.summary.price_gap_usd, null);
    const list = await ad('Save $20 today, now $29', { landing_text: 'Was $49. Sale price $29.00' });
    assert.equal(list.decision.action, 'KEEP_RUNNING');
    const tax = await ad('£51.77 in stock', { landing_html: '<h1>Item</h1><p>£51.77</p><p>In stock</p><table><tr><th>Tax</th><td>£0.00</td></tr></table>' });
    assert.equal(tax.decision.action, 'KEEP_RUNNING');
    assert.equal(tax.observed_landing.price, 51.77);
    const noShip = await ad('Free shipping', { landing_text: 'No free shipping on this item.' });
    assert.equal(noShip.decision.priority_code, 'FREE_SHIPPING_UNAVAILABLE');
    const minimum = await ad('Free shipping', { landing_text: 'Free shipping on orders of $99 or more.' });
    assert.equal(minimum.decision.priority_code, 'FREE_SHIPPING_THRESHOLD_OMITTED_IN_AD');
  });

  it('separates eligibility restrictions, coupon rejection and unobserved checkout amounts', async () => {
    for (const landing_text of ['Free shipping to members only', 'Free shipping within the US only']) {
      assert.equal((await ad('Free shipping', { landing_text })).decision.priority_code, 'FREE_SHIPPING_ELIGIBILITY_OMITTED');
    }
    for (const landing_text of ['Free shipping on $60+ orders', 'Free shipping, $60 minimum']) {
      const out = await ad('Free shipping', { landing_text });
      assert.equal(out.decision.priority_code, 'FREE_SHIPPING_THRESHOLD_OMITTED_IN_AD');
      assert.equal(out.observed_landing.price, null);
    }
    const noCurrency = await ad('Free shipping', { landing_text: 'Free shipping on orders over 60' });
    assert.equal(noCurrency.decision.priority_code, 'AMBIGUOUS_SHIPPING_MINIMUM');
    const rejected = await ad('Use code BLUE', { landing_text: 'Code BLUE has expired.' });
    assert.equal(rejected.decision.priority_code, 'PROMO_CODE_REJECTED');
    const pending = await ad('$29 with code SAVE20', { landing_text: 'Price $36.25, use code SAVE20.' });
    assert.equal(pending.decision.priority_code, 'VERIFY_DISCOUNTED_CHECKOUT_PRICE');
    assert.equal(pending.summary.price_gap, null);
    const confirmed = await ad('$29 with code SAVE20', {
      landing_snapshot: { actual_price: 36.25, currency: 'USD', visible_promo_codes: ['SAVE20'], price_after_code: true },
    });
    assert.equal(confirmed.decision.priority_code, 'PRICE_HIGHER_ON_LANDING');
    assert.equal((await ad('$29 offer', { landing_text: 'Only $29 per month.' })).decision.priority_code, 'UNDISCLOSED_SUBSCRIPTION_OR_ANNUAL_TERM');
    const annual = await ad('$29/month', { landing_text: '$29 per month billed annually.' });
    assert.equal(annual.decision.priority_code, 'UNDISCLOSED_ANNUAL_COMMITMENT');
    const period = await ad('$29 per year', { landing_text: '$29 per month.' });
    assert.equal(period.decision.priority_code, 'BILLING_PERIOD_MISMATCH');
    assert.equal(period.summary.price_gap, null);
    assert.equal((await ad('$29', { landing_text: 'Only $29. No subscription required.' })).decision.action, 'KEEP_RUNNING');
  });

  it('preserves currency and compares one minor unit without inventing USD or FX amounts', async () => {
    const mismatch = await ad('€29 lamp', { landing_text: 'Regular price $29.00' });
    assert.equal(mismatch.decision.priority_code, 'CURRENCY_MISMATCH');
    assert.equal(mismatch.summary.price_gap_usd, null);
    assert.equal(mismatch.summary.price_gap, null);
    const euros = await ad('€29 lamp', { landing_text: 'Price €29.01 only' });
    assert.equal(euros.decision.priority_code, 'PRICE_HIGHER_ON_LANDING');
    assert.equal(euros.summary.price_gap, 0.01);
    assert.equal(euros.summary.price_gap_currency, 'EUR');
    assert.equal(euros.summary.price_gap_usd, null);
    const missing = await ad('$29 lamp', { landing_snapshot: { actual_price: 49 } });
    assert.equal(missing.decision.priority_code, 'VERIFY_PRICE_CURRENCY');
    assert.equal(missing.summary.price_gap, null);
    const ca = { ...blue, priceCurrency: 'CAD' };
    assert.equal((await ad('C$29 lamp', { landing_html: ld(ca, 'Now $29') })).decision.action, 'KEEP_RUNNING');
    assert.equal((await ad('C$29 lamp', { landing_html: ld(ca, 'Now US$29') })).decision.priority_code, 'PRICE_SOURCE_DISAGREEMENT');
  });

  it('does not treat a maximum discount or aggregate entry price as an unconditional offer', async () => {
    const exact = await ad('40% off', { landing_text: 'Up to 40% off today only' });
    assert.equal(exact.decision.priority_code, 'DISCOUNT_QUALIFIER_OMITTED');
    const range = await ad('Up to 40% off', { landing_text: 'This pair is 20% off.' });
    assert.equal(range.decision.priority_code, 'VERIFY_MAX_DISCOUNT');
    const floor = await ad('$29 lamp', { landing_html: ld({ '@type': 'AggregateOffer', lowPrice: 29, highPrice: 62, priceCurrency: 'USD' }) });
    assert.equal(floor.decision.priority_code, 'VERIFY_EXACT_VARIANT_PRICE');
    const threshold = await ad('30% off', { landing_text: 'Shop 29% off now' });
    assert.equal(threshold.decision.priority_code, 'DISCOUNT_MISMATCH');
    const future = await ad('In stock', { landing_text: 'Pre-order today' });
    assert.equal(future.decision.priority_code, 'PREORDER_NOT_IN_STOCK');
  });

  it('uses real deadline evidence, compares calendar dates, and surfaces hidden introductory terms', async () => {
    const start = await ad('Starts 2026-12-01. $29 today', { landing_text: 'Price is $29.' });
    assert.equal(start.decision.action, 'KEEP_RUNNING');
    const ended = await ad('$29', { landing_html: ld({ ...blue, priceValidUntil: '2026-12-18' }) });
    assert.equal(ended.decision.priority_code, 'LANDING_PROMO_EXPIRED');
    const valid = await ad('$29 through 2026-12-19', { landing_html: ld({ ...blue, priceValidUntil: '2026-12-19' }) });
    assert.equal(valid.decision.action, 'KEEP_RUNNING');
    const before = await ad('$29 before 2026-12-19', { landing_html: ld({ ...blue, priceValidUntil: '2026-12-19' }) });
    assert.equal(before.decision.priority_code, 'PROMO_DATE_EXPIRED');
    const different = await ad('$29 through 2026-12-31', { landing_text: '$29 offer ends 2026-12-24.' });
    assert.equal(different.decision.priority_code, 'PROMO_DEADLINE_MISMATCH');
    const intro = await ad('$29 lamp', { landing_text: 'Price: $29. New customers only.' });
    assert.equal(intro.decision.priority_code, 'UNDISCLOSED_INTRODUCTORY_TERM');
    assert.equal(AdLandingDriftInputSchema.safeParse({ ad_headline: 'Test', landing_snapshot: {}, as_of_date: '2026-02-29' }).success, false);
  });

  it('separates access blocks from a broken destination and never caches transient failures', async () => {
    let status = 403;
    const service = new AdLandingDriftService({ fetcher: async uri => page(uri, 'Out of stock', status), cache: cache() });
    const run = () => service.check(AdLandingDriftInputSchema.parse({ ad_headline: '$29', landing_url: url }));
    assert.equal((await run()).output.decision.action, 'VERIFY_LANDING');
    status = 404;
    assert.equal((await run()).output.decision.priority_code, 'LANDING_HTTP_ERROR');
    status = 429;
    await assert.rejects(run, { httpStatus: 503 });
  });
  it('abstains on truncated content, even when a partial page appears sold out', async () => {
    const service = new AdLandingDriftService({ fetcher: async uri => ({ ...page(uri, '$100. Sold out.'), truncated: true }) });
    const result = await service.check(AdLandingDriftInputSchema.parse({ ad_headline: '$29 lamp', landing_url: url }));
    assert.equal(result.output.decision.priority_code, 'INCOMPLETE_BODY');
    assert.equal(result.output.decision.action, 'VERIFY_LANDING');
    assert.equal(result.output.conflicts.length, 0);
  });
});

const row = (fields: Record<string, unknown>) => ({ url, ...fields });
const runBatch = async (citations: unknown[]) => (await new CitationFreshnessService().check(
  CitationFreshnessInputSchema.parse({ include_live_fetch: false, citations }),
)).output;

describe('Citation evidence and repair queues', () => {
  it('checks signed numeric boundaries, decimals, grouped amounts, quotes and units', async () => {
    const out = await runBatch([
      row({ current_text: '$290, 15%, 130 kg, 20260. Rate is -3.5%.', expected_numbers: ['$29', '5%', '30 kg', '2026', '3.5%'] }),
      row({ current_text: 'Tickets cost $29.95', expected_quote: 'Tickets cost $29', expected_numbers: ['$29'] }),
      row({ current_text: 'Starter plan $ 1,200.00. Growth is 12.50 % this year.', expected_numbers: ['$1200', '12.5%'] }),
      row({ current_text: 'The dosage is 40 mg.', expected_numbers: ['40 g'] }),
      row({ current_html: '<title>统计报告</title><p>销售额增长了１２．５％。</p>', claimed_title: '统计报告', expected_numbers: ['12.5%'] }),
      row({ current_text: 'Total 1,200, including 900. Margin - 29%.', expected_numbers: ['1200', '200', '29%'] }),
      row({ current_text: 'Version 1.10 launched. Now v1.10 is available.', expected_quote: 'Now v1.1 is available', expected_numbers: ['1.1'] }),
      row({ current_text: 'Shipping 12kg. Growth 30%.', expected_numbers: ['12 kg', '30'] }),
    ]);
    assert.equal(out.results[0]!.missing_numbers.length, 5);
    assert.equal(out.results[1]!.quote_match, 'MISSING');
    assert.deepEqual(out.results[1]!.missing_numbers, ['$29']);
    assert.equal(out.results[2]!.status, 'VERIFIED_FRESH');
    assert.deepEqual(out.results[3]!.missing_numbers, ['40 g']);
    assert.equal(out.results[4]!.title_similarity, 1);
    assert.equal(out.results[4]!.status, 'VERIFIED_FRESH');
    assert.deepEqual(out.results[5]!.missing_numbers, ['200', '29%']);
    assert.deepEqual(out.results[6]!.missing_numbers, ['1.1']);
    assert.equal(out.results[6]!.quote_match, 'MISSING');
    assert.deepEqual(out.results[7]!.missing_numbers, ['30']);
  });

  it('rejects a number found under the wrong metric even when it is present elsewhere', async () => {
    const out = await runBatch([row({
      current_text: 'Net margin: 5% while conversion reached 12%. Revenue growth 6%, profit 8%.',
      expected_numbers: ['12%'],
      expected_figures: [
        { value: '12%', context: 'Net margin' }, { value: '5%', context: 'Net margin' },
        { value: '12%', context: 'conversion' }, { value: '6%', context: 'Net margin' },
        { value: '6%', context: 'profit' },
      ],
    })]);
    assert.deepEqual(out.results[0]!.failed_figure_indexes, [0, 3, 4]);
    assert.deepEqual(out.results[0]!.missing_numbers, []);
    assert.equal(out.decision.action, 'RECHECK_CLAIM');
  });

  it('prioritizes repairs without changing row order or treating missing bodies, paywalls or HTTP 429 as fresh', async () => {
    const out = await runBatch([
      row({ current_http_status: 200 }),
      row({ current_text: 'Subscribe to read the full article.', expected_quote: 'Hidden text' }),
      row({ current_html: '<title>404 Page not found</title><p>Please return home.</p>' }),
      row({ current_http_status: 429 }),
      row({ current_text: 'This paper has been retracted.' }),
      row({ current_text: 'How to migrate deprecated APIs and avoid a paywall.' }),
      row({ current_html: '<title>2026 Research</title><script>load()</script><nav>2026</nav>', expected_numbers: ['2026'] }),
      row({ current_html: '<link rel="canonical" href="https://other.example.org/"><p>Some content</p>' }),
      row({ current_text: 'New body', current_http_status: 206, expected_numbers: ['1000'] }),
    ]);
    assert.deepEqual(out.results.map(r => r.action), [
      'PROVIDE_EVIDENCE', 'GET_ACCESS', 'REPLACE_SOURCE', 'RETRY_FETCH', 'RECHECK_CLAIM',
      'KEEP', 'PROVIDE_EVIDENCE', 'VERIFY_DESTINATION', 'PROVIDE_EVIDENCE',
    ]);
    assert.equal(out.results[1]!.quote_match, 'NOT_CHECKED');
    assert.equal(out.results[1]!.status, 'ACCESS_BLOCKED');
    assert.deepEqual(out.results[8]!.missing_numbers, []);
    assert.deepEqual(out.decision.priority_order, [2, 4, 7, 1, 3, 0, 6, 8]);
    assert.equal(out.summary.verified_fresh, 1);
  });

  it('deduplicates live requests across URL fragments but checks each claim independently', async () => {
    const requests: string[] = [];
    const service = new CitationFreshnessService({ cache: cache(), fetcher: async uri => {
      requests.push(uri);
      if (uri.endsWith('/fail')) throw new Error('private error');
      if (uri.endsWith('/busy')) return page(uri, '', 503);
      if (uri.endsWith('/cut')) return { ...page(uri, 'Part of a document'), truncated: true };
      if (uri.endsWith('/pdf')) return { ...page(uri, '%PDF-1.2'), contentType: 'application/pdf' };
      return page(uri, '<p>Capacity is 12 GB.</p>');
    } });
    const input = CitationFreshnessInputSchema.parse({ citations: [
      { url: url + '#one', expected_numbers: ['12 GB'] }, { url: url + '#two', expected_numbers: ['13 GB'] },
      { url: url + '/fail' }, { url: url + '/busy' }, { url: url + '/cut', expected_quote: 'a new quote' }, { url: url + '/pdf' },
    ] });
    const result = await service.check(input);
    assert.equal(requests.length, 5);
    assert.equal(result.output.meta.live_fetches_executed, 5);
    assert.equal(result.output.results[4]!.quote_match, 'NOT_CHECKED');
    assert.deepEqual(result.output.results.map(r => r.action), ['KEEP', 'RECHECK_CLAIM', 'RETRY_FETCH', 'RETRY_FETCH', 'PROVIDE_EVIDENCE', 'PROVIDE_EVIDENCE']);
    assert.equal(JSON.stringify(result.output).includes('private error'), false);
    const retry = await service.check(input);
    assert.equal(retry.output.meta.cache_hits, 1);
    assert.equal(retry.output.meta.live_fetches_executed, 4);
    assert.equal(requests.filter(uri => uri.endsWith('/pdf')).length, 2);
    assert.equal(requests.filter(uri => uri === url).length, 1);
  });
});

describe('Optional DOI verification', () => {
  const work = '10.1016/s0140-6736(97)11096-0';
  const notice = '10.1016/s0140-6736(10)60175-4';
  const clean = '10.1038/nature14539';
  const workRow = { DOI: work.toUpperCase(), 'updated-by': [{ type: 'correction' }, { type: 'retraction', DOI: notice }] };
  const cr = { message: { items: [workRow,
    { DOI: notice, 'update-to': [{ DOI: work, type: 'retraction' }] },
    { DOI: clean, title: ['Deep learning'] },
  ] } };
  const pm = { resultList: { result: [
    { doi: work, pubType: 'retracted publication; journal article' },
    { doi: notice, pubType: 'retraction notice' },
    { doi: clean, pubType: 'review; journal article' },
  ] } };
  const input = CitationFreshnessInputSchema.parse({ include_doi_checks: true, citations: [work, notice, clean, clean].map(doi => ({
    url: 'https://doi.org/' + doi, current_text: 'private snapshot containing the expected quote', expected_quote: 'the expected quote',
  })) });
  it('sends only unique DOI identifiers to two fixed registries and distinguishes the notice from the work', async () => {
    const sent: URL[] = [];
    const service = new CitationFreshnessService({
      fetcher: async () => { throw Error('The caller supplied local body text.'); },
      registryFetcher: async uri => {
        const u = new URL(uri);
        sent.push(u);
        return page(uri, JSON.stringify(u.hostname === 'api.crossref.org' ? cr : pm));
      },
    });
    const { output } = await service.check(input);
    assert.equal(output.meta.live_fetches_executed, 0);
    assert.equal(output.meta.registry_requests, 2);
    assert.deepEqual(sent.map(u => u.hostname), ['api.crossref.org', 'www.ebi.ac.uk']);
    assert.equal(sent[0]!.searchParams.get('filter'), [work, notice, clean].map(id => 'doi:' + id).join(','));
    assert.equal(sent[1]!.searchParams.get('query'), [work, notice, clean].map(id => 'DOI:"' + id + '"').join(' OR '));
    assert.deepEqual(output.results.map(r => r.doi_check?.result), ['RETRACTED', 'NOTICE', 'NO_FLAG_SEEN', 'NO_FLAG_SEEN']);
    assert.equal(output.results[0]!.doi_check?.notice_doi, notice);
    assert.deepEqual(output.decision, { action: 'REPLACE_SOURCE', priority_order: [0] });
    await service.check({ ...input, include_doi_checks: false });
    assert.equal(sent.length, 2);
  });
  it('abstains on absent identifiers or a partial outage and routes corrections to review', async () => {
    const service = new CitationFreshnessService({ registryFetcher: async uri => {
      if (!uri.includes('api.crossref.org')) return page(uri, '', 503);
      return page(uri, JSON.stringify({ message: { items: [workRow, { DOI: clean, 'updated-by': [{ type: 'correction' }] }] } }));
    } });
    const { output } = await service.check(input);
    assert.deepEqual(output.results.map(r => r.doi_check?.result), ['VERIFY_RETRACTION', 'INCOMPLETE', 'REVIEW_UPDATE', 'REVIEW_UPDATE']);
    assert.equal(output.results[0]!.action, 'RECHECK_CLAIM');
    assert.equal(output.results[1]!.action, 'RETRY_FETCH');
    const unmatched = new CitationFreshnessService({ registryFetcher: async uri => page(uri, JSON.stringify(
      uri.includes('api.crossref.org') ? { message: { items: [workRow] } } : { resultList: { result: [pm.resultList.result[0]] } },
    )) });
    const result = await unmatched.check({ ...input, citations: [input.citations[2]!] });
    assert.equal(result.output.results[0]!.doi_check?.result, 'INCOMPLETE');
    assert.equal(result.output.results[0]!.action, 'PROVIDE_EVIDENCE');
    const failed = new CitationFreshnessService({ registryFetcher: async uri => page(uri, '{}') });
    await assert.rejects(() => failed.check(input), { httpStatus: 503 });
  });
  it('pre-validates all IDs and target URLs before any registry call', async () => {
    for (const invalid of [
      { ...input, include_live_fetch: false }, { include_doi_checks: true, citations: [{ url }] },
      { include_doi_checks: true, citations: [{ url: 'https://doi.org/' + clean, doi: notice }] },
      { include_doi_checks: true, citations: [{ url, doi: '10.1016/../oops' }] },
    ]) assert.equal(CitationFreshnessInputSchema.safeParse(invalid).success, false);
    let called = false;
    const service = new CitationFreshnessService({ fetcher: async uri => { called = true; return page(uri, ''); } });
    await assert.rejects(() => service.check({ ...input, citations: [...input.citations, { url: 'http://127.0.0.1/private' }] }), { httpStatus: 400 });
    assert.equal(called, false);
  });
});

describe('Decision contract and billing', () => {
  it('never caches or bills an all-empty live response and accepts a complete retry', async () => {
    let visible = false;
    const fetcher = async (uri: string) => page(uri, '<title>$29 lamp</title>' + (visible ? '<p>$29 lamp</p>' : ''));
    const adService = new AdLandingDriftService({ fetcher, cache: cache() });
    const citeService = new CitationFreshnessService({ fetcher, cache: cache() });
    const ads = () => adService.check(AdLandingDriftInputSchema.parse({ ad_headline: '$29 lamp', landing_url: url }));
    const cites = () => citeService.check(CitationFreshnessInputSchema.parse({ citations: [{ url, expected_numbers: ['$29'] }] }));
    await assert.rejects(ads, { httpStatus: 503 });
    await assert.rejects(cites, { httpStatus: 503 });
    visible = true;
    assert.equal((await ads()).output.decision.action, 'KEEP_RUNNING');
    assert.equal((await cites()).output.decision.action, 'KEEP');
  });
  it('bounds long batches and preserves each problem index even when input echoes cannot fit', async () => {
    const citations = Array.from({ length: 10 }, (_, index) => ({
      id: 'id-' + index, sentence_ref: 'doc:sec:' + index, url: url + '?' + 'x'.repeat(550),
      current_final_url: 'https://other.example.org/' + 'y'.repeat(540),
      current_html: '<title>' + '长'.repeat(200) + '</title><p>Source content</p>',
      expected_numbers: Array.from({ length: 10 }, (_, i) => 'n'.repeat(39) + i),
    }));
    const result = await new CitationFreshnessService().check(CitationFreshnessInputSchema.parse({ citations, include_live_fetch: false }));
    assert.ok(result.responseBytes <= 12_288);
    assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
    assert.equal(result.output.meta.compacted, true);
    assert.equal(result.output.meta.input_references, true);
    assert.equal(result.output.results.length, 10);
    result.output.results.forEach((entry, i) => {
      assert.equal(entry.id, 'id-' + i);
      assert.equal(entry.sentence_ref, 'doc:sec:' + i);
      assert.equal(entry.action, 'RECHECK_CLAIM');
      assert.equal(entry.url, '#/citations/' + i + '/url');
      assert.deepEqual(entry.missing_number_indexes, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      assert.ok(entry.flags.includes('EXPECTED_NUMBERS_CHANGED'));
    });
    const code = '码'.repeat(40);
    const adResult = await ad('$29 in stock', {
      spoken_promos: {
        mentions: Array.from({ length: 20 }, (_, at_seconds) => ({ at_seconds, code })),
        campaigns: [{ code, from: '2026-01-01', through: '2026-02-01' }],
      },
      landing_url: url + '字'.repeat(550),
      landing_snapshot: { actual_price: 90, currency: 'USD', availability: 'out_of_stock', visible_promo_codes: Array(10).fill(code) },
    });
    assert.ok(Buffer.byteLength(JSON.stringify(adResult)) <= 12_288);
    assert.equal(adResult.spoken_checks?.length, 20);
    assert.equal(adResult.decision.priority_code, 'OUT_OF_STOCK_CONFLICT');
  });

  it('keeps normal snapshots small and validates the routing fields', async () => {
    const adResult = await new AdLandingDriftService().check(AdLandingDriftInputSchema.parse({
    ad_platform: 'meta',
    as_of_date: '2026-12-20',
    ad_headline: '$39 Flash Sale — 40% Off + Free Shipping',
    ad_body: 'Use code FLASH40 before 2026-12-15. In stock and ready to ship today!',
    landing_html:
      '<html><head><title>AeroDesk Lamp</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"AeroDesk Lamp","offers":{"@type":"Offer","price":"64.00","priceCurrency":"USD","availability":"https://schema.org/OutOfStock"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>',
  }));
    const citation = await new CitationFreshnessService().check(CitationFreshnessInputSchema.parse(CITATION_FRESHNESS_SEO_METADATA.inputExample));
    assert.ok(adResult.responseBytes <= 3072);
    assert.ok(citation.responseBytes <= 3072);
    assert.equal(AdDecisionSchema.parse(adResult.output.decision).action, 'PAUSE_AD_IMMEDIATELY');
    assert.deepEqual(CitationDecisionSchema.parse(citation.output.decision), { action: 'REPLACE_SOURCE', priority_order: [2, 1] });
  });
  it('returns 503 without charging credits on all upstream failures and preserves evidence for mixed batches', async () => {
    const runtime = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
      adLandingPageFetcher: async uri => page(uri, '', 503),
      citationPageFetcher: async uri => page(uri, '', 503),
    });
    try {
      const app = createHttpApp(runtime);
      const acct = runtime.creditLedger.createAccount({ label: 'claims-upstream', initialCredits: 20 });
      const call = (path: string, body: unknown) => app.request('/v1/' + path, {
        method: 'POST', headers: { Authorization: 'Bearer ' + acct.rawKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const cites = await call('citation-freshness-check', { citations: [{ url }, { url: url + '/b' }] });
      assert.equal(cites.status, 503);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 20);
      const mixed = await call('citation-freshness-check', { citations: [{ url }, { url: url + '/b', current_http_status: 410 }] });
      assert.equal(mixed.status, 200);
      assert.deepEqual((await mixed.json() as { decision: unknown }).decision, { action: 'REPLACE_SOURCE', priority_order: [1, 0] });
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 15);
    } finally {
      runtime.close();
    }
  });
});
