import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AdLandingDriftInputSchema } from '../src/tools/ad-landing-drift/schema.js';
import { AdLandingDriftService } from '../src/tools/ad-landing-drift/service.js';
import { CitationFreshnessInputSchema } from '../src/tools/citation-freshness-check/schema.js';
import { CitationFreshnessService } from '../src/tools/citation-freshness-check/service.js';

const noNetwork = async () => { assert.fail('An offline check must not request a URL.'); };
async function ad(ad_headline: string, details: Record<string, unknown>) {
  const input = AdLandingDriftInputSchema.parse({ ad_headline, as_of_date: '2026-12-19', ...details });
  const { output, upstreamCostUsd, responseBytes } = await new AdLandingDriftService({ fetcher: noNetwork }).check(input);
  assert.equal(upstreamCostUsd, 0);
  assert.ok(responseBytes <= 3072);
  return output;
}

const graph = (nodes: object[], copy = '') =>
  '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }) + '</script>' + copy;
const ref = (id: string) => ({ '@id': id });
const spec = (price: number) => ({ '@type': 'UnitPriceSpecification', priceCurrency: 'USD', price });
const offer = { '@type': 'Offer', availability: 'https://schema.org/InStock' };

describe('Advertising claims against a public, payable offer', () => {
  it('links local variants, offers and active unit prices independent of graph order, without borrowing stock or copy', async () => {
    const nodes = [
      { '@type': 'ProductGroup', hasVariant: [ref('#blue'), ref('#red')] },
      { ...ref('#blue'), '@type': 'Product', sku: 'BLUE', offers: ref('#offer') },
      { ...ref('#offer'), ...offer, priceSpecification: [
        { ...spec(69), priceType: 'https://schema.org/StrikethroughPrice' },
        { ...spec(19), validForMemberTier: ref('#vip') }, ref('#public'),
      ] },
      { ...ref('#public'), ...spec(29) },
      { ...ref('#red'), '@type': 'Product', sku: 'RED', offers: { ...offer, price: 81, priceCurrency: 'USD', availability: 'OutOfStock' } },
    ];
    for (const data of [nodes, nodes.toReversed()]) {
      const landing_html = graph(data, '<p>Red $81 sold out.</p>');
      const blue = await ad('$29 in stock', { landing_html, target_sku: 'BLUE' });
      assert.equal(blue.decision.action, 'KEEP_RUNNING');
      assert.deepEqual(blue.decision.matched_claims, ['STOCK', 'PRICE']);
      assert.equal(blue.observed_landing.price, 29);
      const red = await ad('$29 in stock', { landing_html, target_sku: 'RED' });
      assert.equal(red.decision.priority_code, 'OUT_OF_STOCK_CONFLICT');
      assert.equal(red.summary.price_gap, 52);
      assert.equal((await ad('$29', { landing_html })).decision.offer_match, 'AMBIGUOUS');
    }
  });

  it('accepts a single object variant and counts an offer referenced by both sides only once', async () => {
    const product = { ...ref('#product'), '@type': 'Product', sku: 'BLUE', offers: ref('#price') };
    const price = { ...ref('#price'), ...offer, itemOffered: ref('#product'), price: 49, priceCurrency: 'USD' };
    for (const nodes of [[{ '@type': 'ProductGroup', hasVariant: product }, price], [product, price]]) {
      const landing_html = graph(nodes);
      const scoped = await ad('$29', { target_sku: 'BLUE', landing_html });
      assert.equal(scoped.decision.priority_code, 'PRICE_HIGHER_ON_LANDING');
      assert.equal(scoped.summary.price_gap, 20);
      assert.equal((await ad('$49', { landing_html })).decision.offer_match, 'SINGLE');
    }
  });

  it('abstains for conflicting IDs, ambiguous sellers, unresolved references and unpriced variants', async () => {
    const product = { '@type': 'Product', sku: 'BLUE', offers: ref('#price') };
    const price = { ...ref('#price'), ...offer, priceCurrency: 'USD', price: 29 };
    for (const nodes of [
      [product, price, { ...price, price: 89 }],
      [{ ...product, offers: [price, { ...price, '@id': '#other', price: 31 }] }],
      [{ ...product, offers: ref('https://example.org/private-price') }],
      [{ ...product, ...ref('#price') }],
      [product, { ...price, sku: 'RED' }],
      [product, price, { '@type': 'Product', sku: 'RED', offers: ref('#price') }],
    ]) {
      const out = await ad('$29', { target_sku: 'BLUE', landing_html: graph(nodes, '<p>Only $29!</p>') });
      assert.equal(out.decision.action, 'VERIFY_LANDING');
      assert.equal(out.summary.price_gap, null);
    }
  });

  it('does not use a gated, old, not-yet-valid or nonunique price as the public amount', async () => {
    for (const priceSpecification of [
      { ...spec(29), priceType: 'https://schema.org/StrikethroughPrice' },
      { ...spec(29), validForMemberTier: ref('#gold') },
      { ...spec(29), eligibleQuantity: { minValue: 5 } },
      { ...spec(29), billingDuration: 'P12M' },
      { ...spec(29), validFrom: '2027-01-01' },
      [spec(29), spec(39)],
    ]) {
      const out = await ad('$29', { landing_html: graph([{ ...offer, priceSpecification }], '<p>Only $29!</p>') });
      assert.equal(out.decision.action, 'VERIFY_LANDING');
      assert.equal(out.observed_landing.price, null);
      assert.equal(out.summary.price_gap, null);
    }
    const active = await ad('$29', { landing_html: graph([{ ...offer, priceSpecification: [
      { ...spec(39), validThrough: '2026-12-18' }, { ...spec(29), validFrom: '2026-12-19', validThrough: '2026-12-19' },
    ] }]) });
    assert.equal(active.decision.action, 'KEEP_RUNNING');
    assert.equal(active.observed_landing.promo_end_date, '2026-12-19');
  });

  it('separates conditional, ranged and localized prices from a single checkout amount', async () => {
    const member = await ad('$29', { landing_text: 'Only $29 for members only.' });
    assert.equal(member.decision.priority_code, 'MEMBER_PRICE_ELIGIBILITY_OMITTED');
    assert.equal(member.summary.price_gap, null);
    const range = await ad('$29', { landing_text: 'Price $29 – 49 depending on size.' });
    assert.equal(range.decision.action, 'VERIFY_LANDING');
    assert.equal(range.summary.price_gap, null);
    const euro = await ad('Only 29,99 €', { landing_text: 'Price is 30,00 €.' });
    assert.equal(euro.summary.price_gap, 0.01);
    assert.equal(euro.summary.price_gap_currency, 'EUR');
    assert.equal(euro.summary.price_gap_usd, null);
    for (const adPrice of ['1 299,00 €', '€1 299,00', '1.299,00 EUR']) {
      const grouped = await ad(adPrice, { landing_text: 'Price 299,00 €.' });
      assert.equal(grouped.summary.price_gap, -1000);
    }
    const exact = await ad('$29', { landing_html: graph([{ ...offer, price: 29, priceCurrency: 'USD' }], '<p>From $29</p>') });
    assert.equal(exact.decision.priority_code, 'VERIFY_EXACT_VARIANT_PRICE');
  });

  it('requires a comparable coupon and billing period before using the landing price', async () => {
    for (const landing_text of ['Price $29. Use code SAVE20.', 'Price $79 with code SAMPLE.']) {
      const result = await ad('$29 with code SAVE20', { landing_text });
      assert.equal(result.decision.priority_code, 'VERIFY_DISCOUNTED_CHECKOUT_PRICE');
      assert.equal(result.summary.price_gap, null);
    }
    const confirmed = await ad('$29 with code SAVE20', { landing_text: 'Price $29 with code SAVE20.' });
    assert.equal(confirmed.decision.action, 'KEEP_RUNNING');
    const unknown = await ad('$29/mo', { landing_text: 'Price $348.' });
    assert.equal(unknown.decision.priority_code, 'VERIFY_BILLING_PERIOD');
    assert.equal(unknown.summary.price_gap, null);
    const same = await ad('$29/mo', { landing_text: 'Price $29/month.' });
    assert.equal(same.decision.action, 'KEEP_RUNNING');
    const member = await ad('Member price $29', { landing_text: 'Regular price $49.' });
    assert.equal(member.decision.priority_code, 'VERIFY_MEMBER_PRICE');
    assert.equal(member.summary.price_gap, null);
    const sold = await ad('$29', {
      landing_html: graph([{ ...offer, price: 29, priceCurrency: 'USD', availability: ref('https://schema.org/OutOfStock') }]),
    });
    assert.equal(sold.decision.priority_code, 'OUT_OF_STOCK_CONFLICT');
  });
});

const figures = (context: string, ...values: string[]) => values.map(value => ({ context, value }));
const citations = async (rows: object[]) => (await new CitationFreshnessService({ fetcher: noNetwork }).check(
  CitationFreshnessInputSchema.parse({ include_live_fetch: false, citations: rows.map(row => ({ url: 'https://example.org/source', ...row })) }),
)).output.results;

describe('Claim-level citation decisions', () => {
  it('distinguishes old and current amounts from one explicit change, including a negative statement', async () => {
    const rows = await citations([
      'Starter plan: $29 → $49.',
      'Starter plan increased from $29 to $49.',
      'Starter plan has increased from $29 to $49.',
      'Starter plan was $29, now $49.',
      'Starter plan is $49, not $29.',
    ].map(current_text => ({ current_text, expected_figures: figures('Starter plan', '$29', '$49') })));
    for (const row of rows) {
      assert.deepEqual(row.failed_figure_indexes, [0]);
      assert.equal(row.action, 'RECHECK_CLAIM');
    }
  });

  it('never accepts denied, historical, ranged or conditional figures as an exact current figure', async () => {
    const rows = await citations([
      'Starter plan is no longer $29.', 'Starter plan does not cost $29.', 'Starter plan was previously $29.',
      'Starter plan: $29–$49.', 'Starter plan starts at $29.', 'Starter plan costs up to $29.',
      'Starter plan: not $29.', 'Starter plan ≠ $29.', 'Starter plan under $29.', 'Starter plan: $29 is incorrect.',
    ].map(current_text => ({ current_text, expected_figures: figures('Starter plan', '$29') })));
    for (const row of rows) assert.deepEqual(row.failed_figure_indexes, [0], row.id);
  });

  it('does not cross rows or assign a value to the label after it, but accepts one table row and reverse-order copy', async () => {
    const rows = await citations([
      { current_text: 'Starter plan\nEnterprise plan $29', expected_figures: figures('Starter plan', '$29') },
      { current_html: '<p>Starter plan</p><p>Enterprise plan $29</p>', expected_figures: figures('Starter plan', '$29') },
      { current_html: '<table><tr><th>Starter plan</th>\n <td>$29</td></tr>\n<tr><th>Enterprise plan</th>\n<td>$49</td></tr></table>',
        expected_figures: [...figures('Starter plan', '$29', '$49'), ...figures('Enterprise plan', '$29', '$49')] },
      { current_text: '$29 for the Starter plan.', expected_figures: figures('Starter plan', '$29') },
      { current_text: 'Starter plan $29 Enterprise plan $49.', expected_figures: figures('Enterprise plan', '$29', '$49') },
    ]);
    assert.deepEqual(rows.map(row => row.failed_figure_indexes), [[0], [0], [1, 2], [], [0]]);
  });

  it('respects currency and unit boundaries and recognizes negation and change in Chinese', async () => {
    const rows = await citations([
      { current_text: 'Starter plan: CA$29.', expected_figures: figures('Starter plan', '$29', '29', 'CA$29') },
      { current_text: 'Capacity: 50 GB.', expected_figures: figures('Capacity', '50', '50 GB') },
      { current_text: '入门套餐并非29元。', expected_figures: figures('入门套餐', '29元') },
      { current_text: '入门套餐从29元涨至49元。', expected_figures: figures('入门套餐', '29元', '49元') },
      { current_text: '净利润率为１２．５０％。', expected_figures: figures('净利润率', '12.5%') },
    ]);
    assert.deepEqual(rows.map(row => row.failed_figure_indexes), [[0, 1], [0], [0], [0], []]);
    assert.ok(rows[1]!.flags.includes('FIGURE_UNIT_MISMATCH'));
    assert.ok(rows[2]!.flags.includes('FIGURE_NEGATED'));
    assert.ok(rows[3]!.flags.includes('FIGURE_SUPERSEDED'));
  });

  it('keeps page-wide occurrence checks independent of more restrictive scoped checks', async () => {
    const claim = { current_text: 'Capacity: 50\nGB. Intro price: up to $20.', expected_numbers: ['50 GB'] };
    const rows = await citations([claim, { ...claim, expected_figures: figures('Intro price', '$20') }]);
    assert.deepEqual(rows[0]!.missing_numbers, []);
    assert.deepEqual(rows[1]!.missing_numbers, []);
    assert.deepEqual(rows[1]!.failed_figure_indexes, [0]);
    assert.ok(rows[1]!.flags.includes('FIGURE_QUALIFIED'));
  });
});

describe('Independent evidence for each DOI in one pair of registry requests', () => {
  const work = '10.1234/original';
  const notice = '10.1234/notice';
  const other = '10.1234/other';
  const retraction = { DOI: work, 'updated-by': [{ type: 'retraction', DOI: notice }] };
  const article = { DOI: work, title: ['Original article'] };
  const announcement = { DOI: notice, 'update-to': [{ type: 'retraction', DOI: work }] };
  const batch = async (cr: unknown[], pm: unknown[]) => {
    const service = new CitationFreshnessService({
      fetcher: noNetwork,
      registryFetcher: async url => ({
        ok: true, status: 200, finalUrl: url, truncated: false, contentType: 'application/json',
        bodyText: JSON.stringify(url.includes('api.crossref.org') ? { message: { items: cr } } : { resultList: { result: pm } }),
      }),
    });
    const input = CitationFreshnessInputSchema.parse({ include_doi_checks: true, citations: [work, notice, other].map(doi => ({
      url: 'https://doi.org/' + doi, current_text: 'This is the cited sentence.', expected_quote: 'the cited sentence',
    })) });
    const { output, upstreamCostUsd } = await service.check(input);
    assert.equal(upstreamCostUsd, 0);
    assert.equal(output.meta.registry_requests, 2);
    assert.equal(output.meta.live_fetches_executed, 0);
    return output.results;
  };
  it('keeps matching retractions when an unrelated registry row is malformed and recognizes the notice separately', async () => {
    const result = await batch([retraction, announcement, { DOI: other, 'updated-by': 5 }], [
      { doi: work, pubType: 'retracted publication' }, { doi: notice, pubType: 'retraction of publication' },
      { doi: other, pubType: 'journal article' },
    ]);
    assert.deepEqual(result.map(row => row.doi_check?.result), ['RETRACTED', 'NOTICE', 'INCOMPLETE']);
    assert.deepEqual(result.map(row => row.action), ['REPLACE_SOURCE', 'KEEP', 'RETRY_FETCH']);
    assert.equal(result[2]!.doi_check?.crossref, 'UNAVAILABLE');
  });
  it('uses every exact matching row independent of response order and never gives one registry two votes', async () => {
    for (const rows of [[article, retraction], [retraction, article]]) {
      const two = await batch(rows, [{ doi: work, pubType: 'journal article' }, { doi: work.toUpperCase(), isRetracted: 'Y' }]);
      assert.equal(two[0]!.doi_check?.result, 'RETRACTED');
      assert.equal(two[0]!.doi_check?.notice_doi, notice);
      const one = await batch(rows, [{ doi: other, pubType: 'retracted publication' }]);
      assert.equal(one[0]!.doi_check?.result, 'VERIFY_RETRACTION');
      assert.equal(one[0]!.action, 'RECHECK_CLAIM');
    }
  });
  it('does not treat a missing notice counterpart as a complete verification and keeps correction-only signals separate', async () => {
    const rows = await batch([article, announcement], [{ doi: work, pubTypeList: { pubType: ['Published Erratum'] } }]);
    assert.equal(rows[0]!.doi_check?.result, 'REVIEW_UPDATE');
    assert.equal(rows[0]!.action, 'RECHECK_CLAIM');
    assert.equal(rows[1]!.doi_check?.crossref, 'NOTICE');
    assert.equal(rows[1]!.doi_check?.result, 'INCOMPLETE');
    assert.equal(rows[1]!.action, 'PROVIDE_EVIDENCE');
    const partial = await batch([{ DOI: work, title: [' '] }, article, { DOI: other, title: [' '] }], [
      { doi: work, pubType: 'journal article' }, { doi: other, pubType: 'journal article' },
    ]);
    assert.deepEqual(partial.map(row => row.action), ['RETRY_FETCH', 'PROVIDE_EVIDENCE', 'RETRY_FETCH']);
  });
});
