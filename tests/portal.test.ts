import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { CHECKOUT_JS, PORTAL_JS } from '../src/portal/assets.js';
import { computePortalPresets, computePortalShowcase } from '../src/portal/presets.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

function extractTagContent(html: string, pattern: RegExp): string {
  const match = html.match(pattern);
  assert.ok(match && match[1], `Expected match for ${pattern}`);
  return match[1];
}

const ALL_EIGHT_ENDPOINTS = [
  '/v1/cn-us-landed-cost',
  '/v1/packaging-fee-cliff',
  '/v1/us-compliance-guard',
  '/v1/china-supplier-audit',
  '/v1/cert-lab-verify',
  '/v1/us-job-posting-compliance',
  '/v1/promo-price-compliance',
  '/v1/app-sdk-privacy-diff',
] as const;

const ALL_TEN_PRESET_BUTTONS = [
  'preset-plush-toy',
  'preset-carton-r01',
  'preset-lithium-bank',
  'preset-packaging-cliff',
  'preset-compliance-guard',
  'preset-supplier-audit',
  'preset-cert-lab-verify',
  'preset-job-posting',
  'preset-promo-price',
  'preset-app-sdk-privacy',
] as const;

describe('UnitCostLab Meta-API Studio Portal (v1.3 8-API SSR, Content Negotiation, SEO/GEO/WebMCP, Strict CSP)', () => {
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

  it('Computes all 3 #1 golden presets and all 10 multi-API workbench samples live with zero external calls', async () => {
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

    const showcase = await computePortalShowcase(runtime);
    assert.equal(showcase.workbenchPresets.length, 10);
    assert.deepEqual(
      showcase.workbenchPresets.map((p) => p.buttonId),
      [...ALL_TEN_PRESET_BUTTONS],
    );

    // Every workbench preset ruler sums strictly to 100%
    for (const wp of showcase.workbenchPresets) {
      const pctSum = wp.rulerSegments.reduce((acc, s) => acc + s.pct, 0);
      assert.ok(Math.abs(pctSum - 100) <= 0.2, `Expected ~100% ruler for ${wp.id}, got ${pctSum}`);
    }

    // Verify #3 live showcase triggers v1.1 listing_copy_audit + CPSC eFiling
    assert.equal(showcase.matrix.compliance.output.listing_copy_audit.audited, true);
    assert.ok(showcase.matrix.compliance.output.listing_copy_audit.violation_count >= 1);
    assert.equal(showcase.matrix.compliance.output.listing_copy_audit.prop65_exposure.risk_level, 'HIGH');
    assert.equal(showcase.matrix.compliance.output.cpsc_efiling.status, 'REQUIRED_SINCE_2026_07_08');

    // Verify #6, #7, #8 cross-industry deterministic evaluations
    assert.equal(showcase.matrix.jobPosting.output.verdict, 'HIGH_RISK_OMISSION');
    assert.equal(showcase.matrix.promoPrice.output.verdict, 'NON_COMPLIANT');
    assert.equal(showcase.matrix.promoPrice.output.price_math.statutory_prior_lowest_price, 80);
    assert.equal(showcase.matrix.promoPrice.output.price_math.max_legal_discount_pct, 10);
    assert.equal(showcase.matrix.appSdkPrivacy.output.verdict, 'APPLE_MANIFEST_OR_STORE_BLOCKER');
    assert.ok(showcase.matrix.appSdkPrivacy.output.apple_manifest_audit.missing_required_reason_apis.length >= 1);
  });

  it('GET / supports three-way content negotiation across all 8 live APIs and 10 workbench presets', async () => {
    const app = createHttpApp(runtime);

    // 1. Machine default (no Accept: text/html) -> preserves JSON service discovery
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

    // 3. Browser Accept: text/html -> full SSR portal with strict CSP, zero inline style, 10 presets & 8 APIs
    const htmlRes = await app.request('/', {
      headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    });
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /^text\/html/i);
    assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');
    assert.match(htmlRes.headers.get('vary') || '', /Accept/i);
    assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(htmlRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');

    const csp = htmlRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("style-src 'self'"));
    assert.ok(!csp.includes('unsafe-inline'));

    const html = await htmlRes.text();
    assert.ok(!/\sstyle="/i.test(html), 'HTML must contain zero inline style attributes');
    assert.ok(html.includes('data-subject'));
    assert.ok(html.includes('<h1 id="page-h1">UnitCostLab Meta-API Studio</h1>'));
    assert.ok(html.includes('UCL-SPEC · 8 LIVE APIS · 400/503=$0'));
    assert.ok(!html.includes('API-7501'), 'Must remove customs-only API-7501 label');
    assert.ok(!html.includes('Not a binding CBP ruling.'), 'Footer must use domain-agnostic disclaimer');

    // All 10 workbench preset buttons + preserved legacy IDs
    for (const btnId of ALL_TEN_PRESET_BUTTONS) {
      assert.ok(html.includes(`id="${btnId}"`), `Expected preset button #${btnId}`);
    }
    assert.ok(html.includes('id="inspector-panel"'));
    assert.ok(html.includes('id="tab-curl"'));
    assert.ok(html.includes('id="tab-mcp"'));
    assert.ok(html.includes('id="tab-ts"'));
    assert.ok(html.includes('id="tab-monid"'));
    assert.ok(html.includes('id="snippet-panel"'));
    assert.ok(html.includes('id="live-endpoint"'));
    assert.ok(html.includes('id="live-payload"'));
    assert.ok(html.includes('https://buy.stripe.com/aFa3cvdQTds82YY7wSdnW00'));
    assert.ok(html.includes('$96.00 -\\u003e $74.75') && html.includes('22.14%'));
    assert.ok(html.includes('application/ld+json'));
    assert.ok(html.includes('endpoint-lead'));
    assert.ok(html.includes('scope-strip'));
    assert.ok(html.includes('Cross-Border Trade, Logistics &amp; Supply Chain (5 Live APIs)'));
    assert.ok(html.includes('Cross-Industry Compliance: HR, Retail Pricing &amp; Mobile Privacy (3 Live APIs)'));
    for (const ep of ALL_EIGHT_ENDPOINTS) {
      assert.ok(html.includes(ep), `Home HTML must include ${ep}`);
    }
    assert.ok(!html.includes('>PLANNED<'));

    // SEO / OG / Twitter / Markdown alternate checks
    const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
    assert.ok(title.length >= 30 && title.length <= 60, `Home title length ${title.length} outside 30..60`);
    const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
    assert.ok(desc.length >= 120 && desc.length <= 160, `Home description length ${desc.length} outside 120..160`);
    assert.ok(html.includes('property="og:title"'));
    assert.ok(html.includes('property="og:image" content="https://api.unitcostlab.com/assets/og-card.svg"'));
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
    assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="https://api.unitcostlab.com/">'));

    // 4. AI Agent Accept: text/markdown -> @website/markdown negotiation covering all 8 endpoints
    const mdRes = await app.request('/', {
      headers: { Accept: 'text/markdown' },
    });
    assert.equal(mdRes.status, 200);
    assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
    assert.ok(mdRes.headers.get('content-signal'));
    assert.ok(mdRes.headers.get('x-markdown-tokens'));
    const md = await mdRes.text();
    assert.ok(md.includes('# UnitCostLab Meta-API Studio'));
    for (const ep of ALL_EIGHT_ENDPOINTS) {
      assert.ok(md.includes(`POST ${ep}`), `Home Markdown must include POST ${ep}`);
    }
  });

  it('GET /docs and GET /pricing cover all 8 live APIs with strict CSP, valid SEO metadata, and Markdown negotiation', async () => {
    const app = createHttpApp(runtime);

    for (const route of ['/docs', '/pricing']) {
      const htmlRes = await app.request(route, { headers: { Accept: 'text/html' } });
      assert.equal(htmlRes.status, 200);
      assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');
      assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
      assert.equal(htmlRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');

      const html = await htmlRes.text();
      assert.ok(!/\sstyle="/i.test(html), `${route} must contain zero inline style attributes`);
      assert.ok(html.includes('data-subject'), `${route} must mark data-subject`);
      assert.ok(html.includes('application/ld+json'), `${route} must include JSON-LD`);
      assert.ok(html.includes('UCL-SPEC'), `${route} must use UCL-SPEC seal`);
      assert.ok(!html.includes('API-7501'), `${route} must not contain API-7501`);
      assert.ok(html.includes('property="og:title"'), `${route} must include og:title`);
      assert.ok(html.includes('/assets/og-card.svg'), `${route} must include og:image`);
      assert.ok(
        html.includes(`<link rel="alternate" type="text/markdown" href="https://api.unitcostlab.com${route}">`),
        `${route} must declare markdown alternate`,
      );

      for (const ep of ALL_EIGHT_ENDPOINTS) {
        assert.ok(html.includes(ep), `${route} HTML must cover ${ep}`);
      }

      const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
      assert.ok(title.length >= 30 && title.length <= 60, `${route} title length ${title.length} outside 30..60`);
      const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
      assert.ok(desc.length >= 120 && desc.length <= 160, `${route} desc length ${desc.length} outside 120..160`);

      if (route === '/docs') {
        assert.ok(html.includes('UCL-SPEC · 8-API REF · v1.3'));
      }
      if (route === '/pricing') {
        assert.ok(html.includes('FAQPage'), '/pricing must include FAQPage JSON-LD');
      }

      const mdRes = await app.request(route, { headers: { Accept: 'text/markdown' } });
      assert.equal(mdRes.status, 200);
      assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
      const md = await mdRes.text();
      assert.ok(md.startsWith('# UnitCostLab Meta-API'));
      for (const ep of ALL_EIGHT_ENDPOINTS) {
        assert.ok(md.includes(ep), `${route} Markdown must cover ${ep}`);
      }
    }
  });

  it('GET /checkout/success keeps no-store, X-Robots-Tag noindex, strict CSP without unsafe-inline, and 8-API scope', async () => {
    const app = createHttpApp(runtime);
    const res = await app.request('/checkout/success?session_id=cs_test_1234567890');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');

    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("style-src 'self'"));
    assert.ok(!csp.includes('unsafe-inline'));

    const html = await res.text();
    assert.ok(!/\sstyle="/i.test(html), '/checkout/success must contain zero inline style attributes');
    assert.ok(html.includes('UCL-SPEC · RECEIPT · NO-STORE'));
    assert.ok(!html.includes('API-7501'));
    assert.ok(html.includes('all 8 live cross-industry REST endpoints'));
    assert.ok(html.includes('data-claim-url="/v1/checkout/claim"'));
    assert.ok(html.includes('/assets/portal.css'));
    assert.ok(html.includes('/assets/checkout.js'));

    const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
    assert.ok(title.length >= 30 && title.length <= 60, `Checkout title length ${title.length} outside 30..60`);
    const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
    assert.ok(desc.length >= 120 && desc.length <= 160, `Checkout desc length ${desc.length} outside 120..160`);
  });

  it('Serves clean single-group robots.txt, 8-API llms.txt, 10-tool webmcp.json, and immutable static assets including 8-API og-card.svg', async () => {
    const app = createHttpApp(runtime);

    const robots = await app.request('/robots.txt');
    assert.equal(robots.status, 200);
    const robotsTxt = await robots.text();
    const uaGroups = robotsTxt.match(/^User-agent:/gm) || [];
    assert.equal(uaGroups.length, 1, 'robots.txt must have exactly one User-agent group');
    assert.ok(robotsTxt.includes('Allow: /'));
    assert.ok(robotsTxt.includes('Allow: /openapi.json'));
    assert.ok(robotsTxt.includes('Allow: /monid-connector.json'));
    assert.ok(robotsTxt.includes('Allow: /llms.txt'));
    assert.ok(robotsTxt.includes('Allow: /.well-known/webmcp.json'));
    assert.ok(robotsTxt.includes('Content-Signal: search=yes, ai-input=yes, ai-train=no'));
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
    assert.ok(llmsTxt.includes('domain-agnostic'));
    assert.ok(llmsTxt.includes('https://api.unitcostlab.com/openapi.json'));
    for (const ep of ALL_EIGHT_ENDPOINTS) {
      assert.ok(llmsTxt.includes(ep), `/llms.txt must include ${ep}`);
    }

    const webmcp = await app.request('/.well-known/webmcp.json');
    assert.equal(webmcp.status, 200);
    const webmcpJson = (await webmcp.json()) as {
      schemaVersion: string;
      tools: Array<{ name: string; endpoint: string }>;
    };
    assert.equal(webmcpJson.schemaVersion, '1.0');
    assert.equal(webmcpJson.tools.length, 10, 'WebMCP manifest must declare 8 paid tools + balance + health');
    for (const toolName of [
      'calculate_cn_us_landed_cost',
      'check_packaging_fee_cliff',
      'check_us_product_compliance',
      'audit_china_supplier',
      'verify_product_cert_and_lab',
      'check_us_job_posting_compliance',
      'check_promo_price_compliance',
      'check_app_sdk_privacy_diff',
      'check_account_balance',
      'check_service_health',
    ]) {
      assert.ok(webmcpJson.tools.some((t) => t.name === toolName), `Expected WebMCP tool ${toolName}`);
    }

    for (const asset of [
      '/assets/portal.css',
      '/assets/portal.js',
      '/assets/checkout.js',
      '/assets/og-card.svg',
      '/favicon.ico',
    ]) {
      const aRes = await app.request(asset);
      assert.equal(aRes.status, 200, `Expected 200 for ${asset}`);
      assert.equal(aRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
      assert.equal(aRes.headers.get('x-content-type-options'), 'nosniff');
      if (asset === '/assets/og-card.svg') {
        assert.match(aRes.headers.get('content-type') || '', /image\/svg\+xml/i);
        const svg = await aRes.text();
        assert.ok(svg.includes('UCL-SPEC · 8 LIVE APIS · 400/503=$0'));
        assert.ok(svg.includes('/v1/us-job-posting-compliance'));
        assert.ok(svg.includes('/v1/promo-price-compliance'));
        assert.ok(svg.includes('/v1/app-sdk-privacy-diff'));
      }
    }

    // Verify client JS bundles parse cleanly with zero SyntaxError
    assert.doesNotThrow(() => new Function(PORTAL_JS));
    assert.doesNotThrow(() => new Function(CHECKOUT_JS));
  });
});
