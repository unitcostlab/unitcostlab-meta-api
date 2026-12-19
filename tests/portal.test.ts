import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { CHECKOUT_JS, PORTAL_CSS, PORTAL_JS } from '../src/portal/assets.js';
import { computePortalPresets, computePortalShowcase } from '../src/portal/presets.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

function extractTagContent(html: string, pattern: RegExp): string {
  const match = html.match(pattern);
  assert.ok(match && match[1], `Expected match for ${pattern}`);
  return match[1];
}

function assertNoLegacyCreditOrBrandDrift(text: string, label: string): void {
  assert.ok(!/85\s+credits/i.test(text), `${label} must not reference legacy 85 credits pack`);
  assert.ok(!/\$0\.12\/CR/i.test(text), `${label} must not reference legacy $0.12/CR seal`);
  assert.ok(!/>PLANNED</i.test(text), `${label} must not render fake >PLANNED< labels`);
  assert.ok(!/API-7501/i.test(text), `${label} must not reference customs-only API-7501`);
  assert.ok(!/Not a binding CBP ruling\./i.test(text), `${label} must use domain-agnostic footer disclaimer`);
}

function assertLookIgnoreOnlyOnSvg(html: string, label: string): void {
  const tags = [...html.matchAll(/<([a-z0-9-]+)[^>]*\bdata-look-ignore\b/gi)].map((m) => m[1]!.toLowerCase());
  assert.ok(tags.length >= 1, `${label} must include seal svg with data-look-ignore`);
  for (const tag of tags) {
    assert.equal(tag, 'svg', `${label} must apply data-look-ignore only to atomic <svg>, found <${tag}>`);
  }
}

function assertGeoSummaryWords(html: string, label: string): void {
  const raw = extractTagContent(html, /<p class="geo-summary">([\s\S]*?)<\/p>/i);
  const words = raw.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  assert.ok(words >= 120 && words <= 160, `${label} geo-summary word count ${words} outside 120..160`);
}

const ALL_TWELVE_ENDPOINTS = [
  '/v1/cn-us-landed-cost',
  '/v1/packaging-fee-cliff',
  '/v1/us-compliance-guard',
  '/v1/china-supplier-audit',
  '/v1/cert-lab-verify',
  '/v1/us-job-posting-compliance',
  '/v1/promo-price-compliance',
  '/v1/app-sdk-privacy-diff',
  '/v1/max-fob-reverse-calc',
  '/v1/entity-domain-consistency',
  '/v1/oss-package-health-audit',
  '/v1/shopify-catalog-diff',
] as const;

const ALL_FOURTEEN_PRESET_BUTTONS = [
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
  'preset-max-fob',
  'preset-entity-domain',
  'preset-oss-health',
  'preset-shopify-diff',
] as const;

describe('UnitCostLab Meta-API Studio Portal (v1.4 12-API SSR, /tools/:slug Landing Pages, SEO/GEO/WebMCP, Strict CSP)', () => {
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

  it('Computes all 3 #1 golden presets and all 14 multi-API workbench samples live with zero external calls', async () => {
    const presets = await computePortalPresets(runtime);
    assert.equal(presets.length, 3);

    const plush = presets.find((p) => p.id === 'plush-toy');
    const carton = presets.find((p) => p.id === 'carton-r01');
    const lithium = presets.find((p) => p.id === 'lithium-bank');

    assert.ok(plush);
    assert.equal(plush.output.duty_stack.effective_total_duty_pct, 12.5);
    assert.equal(plush.output.landed_cost_summary.landed_cost_per_unit_usd, 3.84);
    assert.equal(plush.output.shipping_comparison?.saving_usd, 152.75);
    assert.equal(plush.output.pricing?.meets_target, true);
    assert.ok(plush.output.compliance_red_flags.flags.some(f => f.code === 'CPSC_PLUSH_AGE_DETERMINATION'));

    assert.ok(carton);
    assert.equal(carton.output.logistics.freight_usd, 96);
    assert.ok(carton.output.logistics.packaging_optimization_hint?.includes('$96.00 -> $74.75'));
    assert.ok(carton.output.logistics.packaging_optimization_hint?.includes('22.14%'));

    assert.ok(lithium);
    assert.equal(lithium.output.duty_stack.effective_total_duty_pct, 40.9);
    assert.equal(lithium.output.duty_stack.section_301_list_heading, '9903.91.06');
    assert.ok(lithium.output.logistics.freight_usd);
    assert.ok(lithium.output.meta.warnings.includes('CHECK_DG_ACCEPTANCE_FEES'));
    assert.equal(lithium.output.customs_clearance.hmf_usd, 4.9);
    assert.ok(lithium.output.compliance_red_flags.flags.some((f) => f.code === 'DOT_PHMSA_UN38_3'));

    const showcase = await computePortalShowcase(runtime);
    assert.equal(showcase.workbenchPresets.length, 14);
    assert.deepEqual(
      showcase.workbenchPresets.map((p) => p.buttonId),
      [...ALL_FOURTEEN_PRESET_BUTTONS],
    );

    // Every workbench preset ruler sums strictly to 100%
    for (const wp of showcase.workbenchPresets) {
      const pctSum = wp.rulerSegments.reduce((acc, s) => acc + s.pct, 0);
      assert.ok(Math.abs(pctSum - 100) <= 0.2, `Expected ~100% ruler for ${wp.id}, got ${pctSum}`);
    }

    // Verify #9, #10, #11, #12 offline/stateless deterministic showcase outputs
    assert.equal(showcase.matrix.maxFob.output.verdict, 'FEASIBLE');
    assert.ok(showcase.matrix.maxFob.output.max_fob_result.max_unit_fob_usd > 0);
    assert.equal(showcase.matrix.entityDomain.output.meta.live_checks_status, 'DISABLED');
    assert.ok(showcase.matrix.entityDomain.output.findings.length >= 2);
    assert.equal(showcase.matrix.ossHealth.output.overall_verdict, 'BLOCK_RECOMMENDED');
    assert.equal(showcase.matrix.ossHealth.output.summary.copyleft_violations, 1);
    assert.equal(showcase.matrix.shopifyDiff.output.meta.mode, 'SNAPSHOT_DIFF');
    assert.equal(showcase.matrix.shopifyDiff.output.summary.new_products_count, 1);
    assert.equal(showcase.matrix.shopifyDiff.output.summary.price_cuts_count, 1);
  });

  it('GET / supports three-way content negotiation across all 12 live APIs and 14 workbench presets', async () => {
    const app = createHttpApp(runtime);

    // 1. Machine default (no Accept: text/html) -> preserves JSON service discovery
    const jsonRes = await app.request('/');
    assert.equal(jsonRes.status, 200);
    assert.match(jsonRes.headers.get('content-type') || '', /application\/json/i);
    const rootJson = (await jsonRes.json()) as { endpoints: Array<{ path: string }> };
    assert.equal(rootJson.endpoints.length, 12);
    assert.equal(rootJson.endpoints[0]?.path, '/v1/cn-us-landed-cost');

    // 2. Explicit ?format=json overrides Accept: text/html
    const forcedJson = await app.request('/?format=json', {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    assert.equal(forcedJson.status, 200);
    assert.match(forcedJson.headers.get('content-type') || '', /application\/json/i);

    // 3. Browser Accept: text/html -> full SSR portal with strict CSP, zero inline style, 14 presets & 12 APIs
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
    assertNoLegacyCreditOrBrandDrift(html, 'Home HTML');
    assertLookIgnoreOnlyOnSvg(html, 'Home HTML');
    assertGeoSummaryWords(html, 'Home HTML');
    assert.ok(html.includes('data-subject'));
    assert.ok(html.includes('<h1 id="page-h1">UnitCostLab Meta-API Studio</h1>'));
    assert.ok(html.includes('UCL-SPEC · 12 LIVE APIS · 400/503=$0'));

    for (const btnId of ALL_FOURTEEN_PRESET_BUTTONS) {
      assert.ok(html.includes(`id="${btnId}"`), `Expected preset button #${btnId}`);
    }
    assert.ok(html.includes('href="/tools"'));
    assert.ok(html.includes('https://buy.stripe.com/aFa3cvdQTds82YY7wSdnW00'));
    assert.ok(html.includes('$96.00 -\\u003e $74.75') && html.includes('22.14%'));
    assert.ok(html.includes('application/ld+json'));
    assert.ok(html.includes('Trade &amp; Sourcing (5 APIs)'));
    assert.ok(html.includes('Cross-Domain Compliance (3 APIs)'));
    assert.ok(html.includes('DevSecOps &amp; Mobile CI (2 APIs)'));
    assert.ok(html.includes('E-Commerce &amp; Risk Intel (2 APIs)'));
    for (const ep of ALL_TWELVE_ENDPOINTS) {
      assert.ok(html.includes(ep), `Home HTML must include ${ep}`);
    }

    const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
    assert.ok(title.length >= 30 && title.length <= 60, `Home title length ${title.length} outside 30..60`);
    const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
    assert.ok(desc.length >= 120 && desc.length <= 160, `Home description length ${desc.length} outside 120..160`);
    assert.ok(html.includes('property="og:title"'));
    assert.ok(html.includes('property="og:image" content="https://api.unitcostlab.com/assets/og-card.svg"'));
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
    assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="https://api.unitcostlab.com/">'));

    // 4. AI Agent Accept: text/markdown -> covers all 12 endpoints
    const mdRes = await app.request('/', {
      headers: { Accept: 'text/markdown' },
    });
    assert.equal(mdRes.status, 200);
    assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
    const md = await mdRes.text();
    assertNoLegacyCreditOrBrandDrift(md, 'Home Markdown');
    assert.ok(md.includes('# UnitCostLab Meta-API Studio'));
    for (const ep of ALL_TWELVE_ENDPOINTS) {
      assert.ok(md.includes(`POST ${ep}`), `Home Markdown must include POST ${ep}`);
    }
  });

  it('GET /tools and all 12 /tools/:slug landing pages pass strict CSP, WebAPI JSON-LD, SEO bounds, and Markdown negotiation', async () => {
    const app = createHttpApp(runtime);
    const catalog = getStudioToolCatalog(runtime.config);
    assert.equal(catalog.length, 12);

    // /tools directory
    const dirRes = await app.request('/tools', { headers: { Accept: 'text/html' } });
    assert.equal(dirRes.status, 200);
    const dirHtml = await dirRes.text();
    assert.ok(!/\sstyle="/i.test(dirHtml), '/tools must contain zero inline style attributes');
    assertNoLegacyCreditOrBrandDrift(dirHtml, '/tools HTML');
    assertLookIgnoreOnlyOnSvg(dirHtml, '/tools HTML');
    assert.ok(dirHtml.includes('UCL-SPEC · 12-TOOL MATRIX'));
    assert.ok(dirHtml.includes('CollectionPage'));
    assert.ok(dirHtml.includes('ItemList'));
    assert.ok(dirHtml.includes('BreadcrumbList'));
    const dirTitle = extractTagContent(dirHtml, /<title>([^<]+)<\/title>/i);
    assert.ok(dirTitle.length >= 30 && dirTitle.length <= 60, `/tools title len ${dirTitle.length}`);
    const dirDesc = extractTagContent(dirHtml, /<meta name="description" content="([^"]+)"/i);
    assert.ok(dirDesc.length >= 120 && dirDesc.length <= 160, `/tools desc len ${dirDesc.length}`);

    const dirMdRes = await app.request('/tools', { headers: { Accept: 'text/markdown' } });
    assert.equal(dirMdRes.status, 200);
    const dirMd = await dirMdRes.text();
    assertNoLegacyCreditOrBrandDrift(dirMd, '/tools Markdown');
    assert.ok(dirMd.includes('# UnitCostLab Meta-API Matrix Directory'));

    // All 12 individual /tools/:slug landing pages
    for (const tool of catalog) {
      const route = `/tools/${tool.slug}`;
      const res = await app.request(route, { headers: { Accept: 'text/html' } });
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      const html = await res.text();
      assert.ok(!/\sstyle="/i.test(html), `${route} must contain zero inline style attributes`);
      assertNoLegacyCreditOrBrandDrift(html, `${route} HTML`);
      assertLookIgnoreOnlyOnSvg(html, `${route} HTML`);
      assert.ok(html.includes('data-subject'), `${route} must mark data-subject`);
      assert.ok(html.includes(`UCL-SPEC · #${tool.index} · ${tool.creditsPerCall} CR`), `${route} must match seal spec`);
      assert.ok(html.includes('"@type":"WebAPI"'), `${route} must include WebAPI JSON-LD`);
      assert.ok(html.includes('FAQPage'), `${route} must include FAQPage JSON-LD`);
      assert.ok(html.includes('BreadcrumbList'), `${route} must include BreadcrumbList JSON-LD`);
      assert.ok(html.includes('data-copy-target="tool-curl-code"'), `${route} must include cURL copy button`);
      assert.ok(html.includes('/assets/portal.js'), `${route} must load portal.js for copy controls`);
      assert.ok(html.includes(tool.routePath), `${route} must show ${tool.routePath}`);
      assert.ok(html.includes(tool.mcpName), `${route} must show ${tool.mcpName}`);
      assert.ok(
        html.includes(`<link rel="alternate" type="text/markdown" href="https://api.unitcostlab.com${route}">`),
        `${route} must declare markdown alternate`,
      );

      const h1Text = extractTagContent(html, /<h1[^>]*>([^<]+)<\/h1>/i).replace(/&amp;/g, '&');
      assert.ok(h1Text.length <= 28, `${route} H1 "${h1Text}" too long for 320px <=2 lines (${h1Text.length})`);

      const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
      assert.ok(
        title.length >= 30 && title.length <= 60,
        `${route} title "${title}" length ${title.length} outside 30..60`,
      );
      const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
      assert.ok(
        desc.length >= 120 && desc.length <= 160,
        `${route} description "${desc}" length ${desc.length} outside 120..160`,
      );

      const mdRes = await app.request(route, { headers: { Accept: 'text/markdown' } });
      assert.equal(mdRes.status, 200, `Expected 200 Markdown for ${route}`);
      assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
      const md = await mdRes.text();
      assertNoLegacyCreditOrBrandDrift(md, `${route} Markdown`);
      assert.ok(md.includes(`POST https://api.unitcostlab.com${tool.routePath}`));
      assert.ok(md.includes(tool.mcpName));
    }

    // Unknown slug returns 404
    const notFound = await app.request('/tools/does-not-exist', { headers: { Accept: 'text/html' } });
    assert.equal(notFound.status, 404);
  });

  it('GET /docs and GET /pricing cover all 12 live APIs with strict CSP, valid SEO metadata, and Markdown negotiation', async () => {
    const app = createHttpApp(runtime);

    for (const route of ['/docs', '/pricing']) {
      const htmlRes = await app.request(route, { headers: { Accept: 'text/html' } });
      assert.equal(htmlRes.status, 200);
      assert.equal(htmlRes.headers.get('cache-control'), 'no-cache');
      assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
      assert.equal(htmlRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');

      const html = await htmlRes.text();
      assert.ok(!/\sstyle="/i.test(html), `${route} must contain zero inline style attributes`);
      assertNoLegacyCreditOrBrandDrift(html, `${route} HTML`);
      assertLookIgnoreOnlyOnSvg(html, `${route} HTML`);
      assertGeoSummaryWords(html, `${route} HTML`);
      assert.ok(html.includes('data-subject'), `${route} must mark data-subject`);
      assert.ok(html.includes('application/ld+json'), `${route} must include JSON-LD`);
      assert.ok(html.includes('UCL-SPEC'), `${route} must use UCL-SPEC seal`);
      assert.ok(html.includes('property="og:title"'), `${route} must include og:title`);
      assert.ok(html.includes('/assets/og-card.svg'), `${route} must include og:image`);
      assert.ok(
        html.includes(`<link rel="alternate" type="text/markdown" href="https://api.unitcostlab.com${route}">`),
        `${route} must declare markdown alternate`,
      );

      for (const ep of ALL_TWELVE_ENDPOINTS) {
        assert.ok(html.includes(ep), `${route} HTML must cover ${ep}`);
      }

      const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
      assert.ok(title.length >= 30 && title.length <= 60, `${route} title length ${title.length} outside 30..60`);
      const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
      assert.ok(desc.length >= 120 && desc.length <= 160, `${route} desc length ${desc.length} outside 120..160`);

      if (route === '/docs') {
        assert.ok(html.includes('UCL-SPEC · 12-API REF · v1.4'));
      }
      if (route === '/pricing') {
        assert.ok(html.includes('UCL-SPEC · $0.01/CR · 400/503=$0'));
        assert.ok(html.includes('FAQPage'), '/pricing must include FAQPage JSON-LD');
      }

      const mdRes = await app.request(route, { headers: { Accept: 'text/markdown' } });
      assert.equal(mdRes.status, 200);
      assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
      const md = await mdRes.text();
      assertNoLegacyCreditOrBrandDrift(md, `${route} Markdown`);
      assert.ok(md.startsWith('# UnitCostLab Meta-API'));
      for (const ep of ALL_TWELVE_ENDPOINTS) {
        assert.ok(md.includes(ep), `${route} Markdown must cover ${ep}`);
      }
    }
  });

  it('GET /checkout/success keeps no-store, X-Robots-Tag noindex, strict CSP without unsafe-inline, and 12-API scope', async () => {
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
    assertNoLegacyCreditOrBrandDrift(html, '/checkout/success HTML');
    assertLookIgnoreOnlyOnSvg(html, '/checkout/success HTML');
    assert.ok(html.includes('UCL-SPEC · RECEIPT · NO-STORE'));
    assert.ok(html.includes('all 12 live cross-industry REST endpoints'));
    assert.ok(html.includes('data-claim-url="/v1/checkout/claim"'));
    assert.ok(html.includes('/assets/portal.css'));
    assert.ok(html.includes('/assets/checkout.js'));

    const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
    assert.ok(title.length >= 30 && title.length <= 60, `Checkout title length ${title.length} outside 30..60`);
    const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
    assert.ok(desc.length >= 120 && desc.length <= 160, `Checkout desc length ${desc.length} outside 120..160`);
  });

  it('Serves clean single-group robots.txt, 16-URL sitemap.xml, 12-API llms.txt, 14-tool webmcp.json, and immutable static assets', async () => {
    const app = createHttpApp(runtime);

    const robots = await app.request('/robots.txt');
    assert.equal(robots.status, 200);
    const robotsTxt = await robots.text();
    const uaGroups = robotsTxt.match(/^User-agent:/gm) || [];
    assert.equal(uaGroups.length, 1, 'robots.txt must have exactly one User-agent group');
    assert.ok(robotsTxt.includes('Allow: /tools'));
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
    const locMatches = sitemapXml.match(/<loc>/g) || [];
    assert.equal(locMatches.length, 16, 'sitemap.xml must declare 4 core pages + 12 /tools/:slug pages');
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools/max-fob-reverse-calc</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools/shopify-catalog-diff</loc>'));

    const llms = await app.request('/llms.txt');
    assert.equal(llms.status, 200);
    const llmsTxt = await llms.text();
    assertNoLegacyCreditOrBrandDrift(llmsTxt, '/llms.txt');
    assert.ok(llmsTxt.includes('# UnitCostLab Meta-API Studio'));
    assert.ok(llmsTxt.includes('domain-agnostic'));
    assert.ok(llmsTxt.includes('https://api.unitcostlab.com/openapi.json'));
    for (const ep of ALL_TWELVE_ENDPOINTS) {
      assert.ok(llmsTxt.includes(ep), `/llms.txt must include ${ep}`);
    }

    const webmcp = await app.request('/.well-known/webmcp.json');
    assert.equal(webmcp.status, 200);
    const webmcpJson = (await webmcp.json()) as {
      schemaVersion: string;
      tools: Array<{ name: string; endpoint: string }>;
    };
    assert.equal(webmcpJson.schemaVersion, '1.0');
    assert.equal(webmcpJson.tools.length, 14, 'WebMCP manifest must declare 12 paid tools + balance + health');
    for (const toolName of [
      'calculate_cn_us_landed_cost',
      'check_packaging_fee_cliff',
      'check_us_product_compliance',
      'audit_china_supplier',
      'verify_product_cert_and_lab',
      'check_us_job_posting_compliance',
      'check_promo_price_compliance',
      'check_app_sdk_privacy_diff',
      'calculate_max_fob_reverse',
      'check_entity_domain_consistency',
      'audit_oss_package_health',
      'diff_shopify_catalog',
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
        assert.ok(svg.includes('UCL-SPEC · 12 LIVE APIS · 400/503=$0'));
        assert.ok(svg.includes('/v1/max-fob-reverse-calc'));
        assert.ok(svg.includes('/v1/entity-domain-consistency'));
        assert.ok(svg.includes('/v1/oss-package-health-audit'));
        assert.ok(svg.includes('/v1/shopify-catalog-diff'));
      }
    }

    // Verify CSS strictly uses the 5-step typographic scale and zero forbidden surfaces
    const fontSizes = [...new Set([...PORTAL_CSS.matchAll(/font-size\s*:\s*([^;]+);/g)].map((m) => m[1]!.trim()))];
    assert.equal(fontSizes.length, 5, `Expected strictly 5 CSS font-size tokens, got: ${fontSizes.join(', ')}`);
    for (const forbidden of ['linear-gradient', 'radial-gradient', 'box-shadow', 'backdrop-filter', 'transition: all', 'overflow-x: hidden']) {
      assert.ok(!PORTAL_CSS.includes(forbidden), `PORTAL_CSS must not use ${forbidden}`);
    }

    // Verify client JS bundles parse cleanly with zero SyntaxError
    assert.doesNotThrow(() => new Function(PORTAL_JS));
    assert.doesNotThrow(() => new Function(CHECKOUT_JS));
  });
});
