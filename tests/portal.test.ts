import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { CHECKOUT_JS, PORTAL_JS } from '../src/portal/assets.js';
import { computePortalPresets } from '../src/portal/presets.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

describe('UnitCostLab Meta-API Studio Portal (SSR, Content Negotiation, SEO/GEO/WebMCP, Strict CSP)', () => {
  let runtime: AppRuntime;

  before(() => {
    runtime = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        publicBaseUrl: 'https://api.unitcostlab.com',
        stripeLinks: {
          starter_85: 'https://buy.stripe.com/aFa3cvdQTds82YY7wSdnW00',
          growth_460: 'https://buy.stripe.com/28E4gz003ewc0QQ8AWdnW01',
          scale_2100: 'https://buy.stripe.com/5kQ9AT1471JqfLK9F0dnW02',
        },
      },
    });
  });

  after(() => {
    runtime.close();
  });

  it('Computes all 3 deterministic golden presets live from landedCostService with zero external calls', async () => {
    const presets = await computePortalPresets(runtime);
    assert.equal(presets.length, 3);

    const plush = presets.find((p) => p.id === 'plush-toy');
    const carton = presets.find((p) => p.id === 'carton-r01');
    const lithium = presets.find((p) => p.id === 'lithium-bank');

    assert.ok(plush);
    assert.equal(plush.output.duty_stack.effective_total_duty_pct, 12.5);
    assert.equal(plush.output.landed_cost_summary.landed_cost_per_unit_usd, 3.84);

    assert.ok(carton);
    assert.equal(carton.output.logistics.freight_usd, 96);
    assert.ok(carton.output.logistics.packaging_optimization_hint?.includes('$96.00 -> $74.75'));
    assert.ok(carton.output.logistics.packaging_optimization_hint?.includes('22.14%'));

    assert.ok(lithium);
    assert.equal(lithium.output.duty_stack.effective_total_duty_pct, 40.9);
    assert.equal(lithium.output.customs_clearance.hmf_usd, 4.9);
    assert.ok(lithium.output.compliance_red_flags.flags.some((f) => f.code === 'DOT_PHMSA_UN38_3'));
  });

  it('GET / supports three-way content negotiation: JSON default, HTML browser, and Markdown for AI agents', async () => {
    const app = createHttpApp(runtime);

    // 1. Machine default (no Accept: text/html) -> preserves exact JSON service discovery
    const jsonRes = await app.request('/');
    assert.equal(jsonRes.status, 200);
    assert.match(jsonRes.headers.get('content-type') || '', /application\/json/i);
    const rootJson = (await jsonRes.json()) as { endpoints: Array<{ path: string }> };
    assert.equal(rootJson.endpoints[0]?.path, '/v1/cn-us-landed-cost');

    // 2. Explicit ?format=json overrides Accept: text/html
    const forcedJson = await app.request('/?format=json', {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    assert.equal(forcedJson.status, 200);
    assert.match(forcedJson.headers.get('content-type') || '', /application\/json/i);

    // 3. Browser Accept: text/html -> full SSR portal with strict CSP, zero inline style, live presets & Stripe links
    const htmlRes = await app.request('/', {
      headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    });
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /^text\/html/i);
    assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');
    assert.match(htmlRes.headers.get('vary') || '', /Accept/i);

    const csp = htmlRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("style-src 'self'"));
    assert.ok(!csp.includes('unsafe-inline'));

    const html = await htmlRes.text();
    assert.ok(!/\sstyle="/i.test(html), 'HTML must contain zero inline style attributes');
    assert.ok(html.includes('data-subject'));
    assert.ok(html.includes('id="preset-plush-toy"'));
    assert.ok(html.includes('id="preset-carton-r01"'));
    assert.ok(html.includes('id="preset-lithium-bank"'));
    assert.ok(html.includes('id="inspector-panel"'));
    assert.ok(html.includes('id="tab-curl"'));
    assert.ok(html.includes('id="tab-mcp"'));
    assert.ok(html.includes('id="tab-ts"'));
    assert.ok(html.includes('id="tab-monid"'));
    assert.ok(html.includes('id="snippet-panel"'));
    assert.ok(html.includes('https://buy.stripe.com/aFa3cvdQTds82YY7wSdnW00'));
    assert.ok(html.includes('$96.00 -\\u003e $74.75') && html.includes('22.14%'));
    assert.ok(html.includes('application/ld+json'));
    assert.ok(html.includes('/v1/packaging-fee-cliff'));
    assert.ok(html.includes('/v1/us-compliance-guard'));
    assert.ok(html.includes('/v1/china-supplier-audit'));
    assert.ok(!html.includes('>PLANNED<'));

    // 4. AI Agent Accept: text/markdown -> @website/markdown negotiation
    const mdRes = await app.request('/', {
      headers: { Accept: 'text/markdown' },
    });
    assert.equal(mdRes.status, 200);
    assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
    assert.ok(mdRes.headers.get('content-signal'));
    assert.ok(mdRes.headers.get('x-markdown-tokens'));
    const md = await mdRes.text();
    assert.ok(md.includes('# UnitCostLab Meta-API Studio'));
    assert.ok(md.includes('POST /v1/cn-us-landed-cost'));
  });

  it('GET /docs and GET /pricing serve strict-CSP HTML and @website/markdown negotiation', async () => {
    const app = createHttpApp(runtime);

    for (const route of ['/docs', '/pricing']) {
      const htmlRes = await app.request(route, { headers: { Accept: 'text/html' } });
      assert.equal(htmlRes.status, 200);
      assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');
      const html = await htmlRes.text();
      assert.ok(!/\sstyle="/i.test(html), `${route} must contain zero inline style attributes`);
      assert.ok(html.includes('data-subject'), `${route} must mark data-subject`);
      assert.ok(html.includes('application/ld+json'), `${route} must include JSON-LD`);
      if (route === '/pricing') {
        assert.ok(html.includes('FAQPage'), '/pricing must include FAQPage JSON-LD');
      }

      const mdRes = await app.request(route, { headers: { Accept: 'text/markdown' } });
      assert.equal(mdRes.status, 200);
      assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
      const md = await mdRes.text();
      assert.ok(md.startsWith('# UnitCostLab Meta-API'));
    }
  });

  it('GET /checkout/success keeps no-store, strict CSP without unsafe-inline, and data-claim-url', async () => {
    const app = createHttpApp(runtime);
    const res = await app.request('/checkout/success?session_id=cs_test_1234567890');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("style-src 'self'"));
    assert.ok(!csp.includes('unsafe-inline'));

    const html = await res.text();
    assert.ok(!/\sstyle="/i.test(html), '/checkout/success must contain zero inline style attributes');
    assert.ok(html.includes('data-claim-url="/v1/checkout/claim"'));
    assert.ok(html.includes('/assets/portal.css'));
    assert.ok(html.includes('/assets/checkout.js'));
  });

  it('Serves real @website/seo, @website/geo discovery endpoints and immutable compiled static assets', async () => {
    const app = createHttpApp(runtime);

    const robots = await app.request('/robots.txt');
    assert.equal(robots.status, 200);
    const robotsTxt = await robots.text();
    assert.ok(robotsTxt.includes('Allow: /openapi.json'));
    assert.ok(robotsTxt.includes('Allow: /monid-connector.json'));
    assert.ok(robotsTxt.includes('Sitemap: https://api.unitcostlab.com/sitemap.xml'));

    const sitemap = await app.request('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get('content-type') || '', /application\/xml/i);
    const sitemapXml = await sitemap.text();
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/docs</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/pricing</loc>'));

    const llms = await app.request('/llms.txt');
    assert.equal(llms.status, 200);
    const llmsTxt = await llms.text();
    assert.ok(llmsTxt.includes('# UnitCostLab Meta-API Studio'));
    assert.ok(llmsTxt.includes('https://api.unitcostlab.com/openapi.json'));

    const webmcp = await app.request('/.well-known/webmcp.json');
    assert.equal(webmcp.status, 200);
    const webmcpJson = (await webmcp.json()) as {
      schemaVersion: string;
      tools: Array<{ name: string; endpoint: string }>;
    };
    assert.equal(webmcpJson.schemaVersion, '1.0');
    assert.ok(webmcpJson.tools.some((t) => t.name === 'calculate_cn_us_landed_cost'));
    assert.ok(webmcpJson.tools.some((t) => t.name === 'check_packaging_fee_cliff'));
    assert.ok(webmcpJson.tools.some((t) => t.name === 'check_us_product_compliance'));
    assert.ok(webmcpJson.tools.some((t) => t.name === 'audit_china_supplier'));

    for (const asset of ['/assets/portal.css', '/assets/portal.js', '/assets/checkout.js', '/favicon.ico']) {
      const aRes = await app.request(asset);
      assert.equal(aRes.status, 200, `Expected 200 for ${asset}`);
      assert.equal(aRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
      assert.equal(aRes.headers.get('x-content-type-options'), 'nosniff');
    }

    // Verify client JS bundles parse cleanly with zero SyntaxError
    assert.doesNotThrow(() => new Function(PORTAL_JS));
    assert.doesNotThrow(() => new Function(CHECKOUT_JS));
  });
});
