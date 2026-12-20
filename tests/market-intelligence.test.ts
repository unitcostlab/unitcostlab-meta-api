import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canonicalizeComparisonUrl, extractPageEvidence } from '../src/core/text-extract.js';

describe('Page evidence and URL identity', () => {
  it('separates the title, hidden and struck prices, stale templates and malformed JSON-LD', () => {
    const p = extractPageEvidence('<head><title>A&amp;B $4</title><link rel="canonical" href="/p">' +
      '<script type="application/ld+json">{"@graph":[{"price":19}]}</script></head>' +
      '<body><nav>$20</nav><template><script type="application/ld+json">{"price":6}</script></template>' +
      '<!--<script type="application/ld+json">{"price":9}</script>-->' +
      '<div hidden><span>sale $12</span></div><s>$7</s><del>$8</del>' +
      '<span style="color:red; DISPLAY : none!important">old $1</span>' +
      '<p>Price <b>&#36;</b>19</p><footer>contact</footer>' +
      '<script type="application/ld+json">bad</script><script type="application/ld+json">{"price":5}',
      { stripChrome: true, baseUrl: 'https://store.example.org/' });
    assert.equal(p.title, 'A&B $4');
    assert.equal(p.canonicalUrl, 'https://store.example.org/p');
    assert.equal(p.text, 'Price $19');
    assert.deepEqual(p.jsonLd.map(o => o.price).filter(Boolean), [19]);
  });

  it('normalizes share links but preserves business parameters, repeated-key order and non-default ports', () => {
    const canonical = (url: string) => canonicalizeComparisonUrl(url)?.canonicalUrl;
    assert.equal(canonical('https://youtu.be/abc?si=src&t=32'), canonical('https://youtube.com/shorts/abc'));
    assert.equal(canonical('https://twitter.com/alice/status/72?s=1'), canonical('https://x.com/i/status/72'));
    assert.equal(canonical('http://www.example.com/p/?utm_x=foo&gclid=abc#s'), 'https://example.com/p');
    for (const q of ['?s=a', '?ref=a', '?size=a&size=b']) {
      assert.notEqual(canonical('https://example.org/' + q), canonical('https://example.org/' + q.replace('=a', '=b')));
    }
    assert.notEqual(canonical('https://example.org/?size=a&size=b'), canonical('https://example.org/?size=b&size=a'));
    assert.notEqual(canonical('https://example.org:9443'), canonical('https://example.org'));
    assert.equal(canonical('https://secret@example.org/'), undefined);
    assert.equal(canonical('file:///abc'), undefined);
  });
});
