import { RECIPES } from '../src/recipes/index.js';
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
  assert.ok(!/(?:\$10[^<\n]{0,24}85\s+credits|85\s+credits\s*(?:pack|starter|\(\s*\$10))/i.test(text), `${label} must not reference legacy $10 = 85 credits pack`);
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

const OFFICIAL_ENDPOINTS = [
  '/v1/cn-us-landed-cost',
  '/v1/us-compliance-guard',
  '/v1/china-supplier-audit',
  '/v1/cert-lab-verify',
  '/v1/entity-domain-consistency',
  '/v1/oss-package-health-audit',
  '/v1/shopify-catalog-diff',
  '/v1/saas-pricing-diff',
  '/v1/job-board-verify',
  '/v1/citation-freshness-check',
  '/v1/local-hours-holiday-check',
  '/v1/academic-citation-integrity',
  '/v1/eu-global-entity-kyb-graph',
  '/v1/app-market-review-triage',
  '/v1/ai-site-readiness-audit',
  '/v1/outdoor-event-weather-guard',
] as const;

const RECIPE_ENDPOINTS = [
  '/v1/recipes/amazon-asin-profit-compliance',
  '/v1/recipes/company-live-due-diligence',
  '/v1/recipes/competitor-ad-and-landing-intel',
  '/v1/recipes/geo-ai-search-visibility',
  '/v1/recipes/collectible-live-market-bid',
  '/v1/recipes/app-release-review-triage',
  '/v1/recipes/saas-renewal-churn-intel',
  '/v1/recipes/sec-insider-filings-audit',
  '/v1/recipes/retail-channel-arbitrage',
  '/v1/recipes/local-storefront-reputation',
  '/v1/recipes/patent-prior-art-landscape',
  '/v1/recipes/hiring-funding-velocity',
  '/v1/recipes/us-str-vs-ltr-property-underwrite',
  '/v1/recipes/us-equity-altdata-divergence',
  '/v1/recipes/prediction-market-alpha-audit',
  '/v1/recipes/cn-to-global-product-arbitrage',
  '/v1/recipes/creator-sponsorship-roi-audit',
  '/v1/recipes/b2b-account-attack-brief',
  '/v1/recipes/domain-acquisition-risk-audit',
  '/v1/recipes/used-car-true-value-recall-audit',
  '/v1/recipes/cre-retail-site-selection-score',
  '/v1/recipes/employer-offer-truth-audit',
  '/v1/recipes/llm-model-cost-quality-router',
  '/v1/recipes/hedge-fund-activist-13d-radar',
  '/v1/recipes/defi-protocol-real-yield-audit',
  '/v1/recipes/agency-vendor-credibility-audit',
  '/v1/recipes/multi-model-brand-share-of-voice',
  '/v1/recipes/startup-breakout-vc-diligence',
  '/v1/recipes/ipo-s1-market-readiness-brief',
  '/v1/recipes/us-neighborhood-relocation-cost-index',
  '/v1/recipes/douyin-live-trend-to-tiktok-shop',
  '/v1/recipes/youtube-sponsored-ad-saturation',
  '/v1/recipes/brand-counterfeit-channel-leak',
  '/v1/recipes/tiktok-viral-sound-product-velocity',
  '/v1/recipes/xiaohongshu-seeding-roi-audit',
  '/v1/recipes/shopify-dtc-brand-xray',
  '/v1/recipes/saas-category-switching-matrix',
  '/v1/recipes/china-factory-export-truth-deep',
  '/v1/recipes/travel-hotel-pricing-parity-audit',
  '/v1/recipes/seo-content-moat-keyword-gap',
  '/v1/recipes/b2b-decision-maker-verify-pack',
  '/v1/recipes/us-statute-industry-compliance-brief',
  '/v1/recipes/us-address-business-fraud-shield',
  '/v1/recipes/web3-talent-compensation-radar',
  '/v1/recipes/vc-fund-dry-powder-thesis-radar',
  '/v1/recipes/auto-fleet-lease-vs-buy-tco',
  '/v1/recipes/crypto-narrative-mindshare-vs-tvl',
  '/v1/recipes/enterprise-cyber-supplychain-exposure',
  '/v1/recipes/podcast-newsletter-sponsor-fit',
  '/v1/recipes/global-commodity-freight-weather-risk',
] as const;
const ALL_SYNC_ENDPOINTS = [...RECIPE_ENDPOINTS, ...OFFICIAL_ENDPOINTS];

const OFFICIAL_PRESET_BUTTONS = [
  'preset-plush-toy',
  'preset-carton-r01',
  'preset-lithium-bank',
  'preset-compliance-guard',
  'preset-supplier-audit',
  'preset-cert-lab-verify',
  'preset-entity-domain',
  'preset-oss-health',
  'preset-shopify-diff',
  'preset-saas-pricing',
  'preset-job-board',
  'preset-citation-check',
  'preset-local-hours',
] as const;

describe('UnitCostLab Meta-API Studio Portal (v2.0.0 28-API SSR, /tools/:slug Landing Pages, SEO/GEO/WebMCP, Strict CSP)', () => {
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

  it('Computes all 3 #1 golden presets and all 13 multi-API workbench samples live with zero external calls', async () => {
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
    assert.equal(showcase.workbenchPresets.length, 13);
    assert.deepEqual(
      showcase.workbenchPresets.map((p) => p.buttonId),
      [...OFFICIAL_PRESET_BUTTONS],
    );

    // Every workbench preset ruler sums strictly to 100%
    for (const wp of showcase.workbenchPresets) {
      const pctSum = wp.rulerSegments.reduce((acc, s) => acc + s.pct, 0);
      assert.ok(Math.abs(pctSum - 100) <= 0.2, `Expected ~100% ruler for ${wp.id}, got ${pctSum}`);
    }

    // Verify #10, #11, #12 offline/stateless deterministic showcase outputs
    assert.equal(showcase.matrix.entityDomain.output.meta.live_checks_status, 'DISABLED');
    assert.ok(showcase.matrix.entityDomain.output.findings.length >= 2);
    assert.equal(showcase.matrix.ossHealth.output.overall_verdict, 'BLOCK_RECOMMENDED');
    assert.equal(showcase.matrix.ossHealth.output.summary.copyleft_violations, 1);
    assert.equal(showcase.matrix.shopifyDiff.output.meta.mode, 'SNAPSHOT_DIFF');
    assert.equal(showcase.matrix.shopifyDiff.output.summary.new_products_count, 1);
    assert.equal(showcase.matrix.shopifyDiff.output.summary.price_cuts_count, 1);
  });

  it('serves the public HTML homepage to the x402scan metadata fetcher with wildcard Accept', async () => {
    const app = createHttpApp(runtime);
    const agent = 'Mozilla/5.0 (compatible; x402scan/1.0; +https://x402.org)';
    const fetchRoot = (accept: string, path = '/', ua = agent) =>
      app.request(path, { headers: { accept, 'user-agent': ua } });
    const preview = await fetchRoot('*/*');
    assert.match(preview.headers.get('content-type') ?? '', /^text\/html/);
    assert.match(preview.headers.get('vary') ?? '', /user-agent/i);
    const html = await preview.text();
    assert.equal(html, await (await fetchRoot('text/html', '/', 'browser')).text());
    assert.match(html, /<title>[^<]*Recipes[^<]*UnitCostLab<\/title>/);
    for (const result of [await fetchRoot('application/json'), await fetchRoot('*/*', '/?format=json'),
      await fetchRoot('*/*', '/', 'node')]) {
      assert.match(result.headers.get('content-type') ?? '', /^application\/json/);
      assert.match(result.headers.get('vary') ?? '', /user-agent/i);
    }
    assert.match((await fetchRoot('text/markdown')).headers.get('content-type') ?? '', /^text\/markdown/);
  });

  it('GET / supports three-way content negotiation across all 28 APIs and 13 workbench presets', async () => {
    const app = createHttpApp(runtime);

    // 1. Machine default (no Accept: text/html) -> preserves JSON service discovery
    const jsonRes = await app.request('/');
    assert.equal(jsonRes.status, 200);
    assert.match(jsonRes.headers.get('content-type') || '', /application\/json/i);
    const rootJson = (await jsonRes.json()) as { version: string; recipes: Array<{ path: string }>; endpoints: Array<{ path: string }> };
    assert.equal(rootJson.version, '2.0.0');
    assert.equal(rootJson.endpoints.length, 16);
    assert.deepEqual(rootJson.recipes.map(t => t.path), RECIPE_ENDPOINTS);
    assert.deepEqual(rootJson.endpoints.map(t => t.path), OFFICIAL_ENDPOINTS);

    // 2. Explicit ?format=json overrides Accept: text/html
    const forcedJson = await app.request('/?format=json', {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    assert.equal(forcedJson.status, 200);
    assert.match(forcedJson.headers.get('content-type') || '', /application\/json/i);

    // 3. Browser Accept: text/html -> full SSR portal with strict CSP, zero inline style, 13 computed presets & 28 APIs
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
    assert.ok(html.includes('<h1 id="page-h1">Flagship Live-Data Recipes</h1>'));
    assert.ok(html.includes('UCL-SPEC · 66 APIS · 400/503=$0'));

    for (const btnId of ['preset-R01', 'preset-R02', 'preset-R03']) {
      assert.ok(html.includes(`id="${btnId}"`), `Expected quick preset button #${btnId}`);
    }
    assert.ok(html.includes('<select id="preset-select"'), 'Expected grouped preset selector dropdown');
    for (const recipe of RECIPES) {
      assert.ok(html.includes(`value="${recipe.id}"`));
      assert.ok(html.includes(`href="/recipes/${recipe.slug}"`));
    }
    for (const btnId of OFFICIAL_PRESET_BUTTONS) {
      const presetId = btnId.replace(/^preset-/, '');
      assert.ok(html.includes(`value="${presetId}"`), `Expected preset option value="${presetId}" in #preset-select`);
    }
    assert.ok(html.includes('href="/tools"'));
    assert.ok(html.includes('https://buy.stripe.com/aFa3cvdQTds82YY7wSdnW00'));
    assert.ok(html.includes('$96.00 -\\u003e $74.75') && html.includes('22.14%'));
    assert.ok(html.includes('application/ld+json'));
    assert.ok(html.includes('Trade &amp; Sourcing (3 APIs)'));
    assert.ok(html.includes('Cross-Domain Compliance (4 APIs)'));
    assert.ok(html.includes('DevSecOps &amp; Mobile CI (5 APIs)'));
    assert.ok(html.includes('E-Commerce &amp; Risk Intel (4 APIs)'));
    for (const ep of ALL_SYNC_ENDPOINTS) {
      assert.ok(html.includes(ep), `Home HTML must include ${ep}`);
    }

    const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
    assert.ok(title.length >= 30 && title.length <= 60, `Home title length ${title.length} outside 30..60`);
    const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
    assert.ok(desc.length >= 120 && desc.length <= 160, `Home description length ${desc.length} outside 120..160`);
    assert.ok(html.includes('property="og:title"'));
    assert.ok(html.includes('property="og:image" content="https://api.unitcostlab.com/assets/og-card.svg?v=2.0.0"'));
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
    assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="https://api.unitcostlab.com/">'));

    // 4. AI Agent Accept: text/markdown -> covers all 28 endpoints
    const mdRes = await app.request('/', {
      headers: { Accept: 'text/markdown' },
    });
    assert.equal(mdRes.status, 200);
    assert.match(mdRes.headers.get('content-type') || '', /^text\/markdown/i);
    const md = await mdRes.text();
    assertNoLegacyCreditOrBrandDrift(md, 'Home Markdown');
    assert.ok(md.includes('# UnitCostLab Meta-API Studio'));
    for (const ep of ALL_SYNC_ENDPOINTS) {
      assert.ok(md.includes(`POST ${ep}`), `Home Markdown must include POST ${ep}`);
    }
  });

  it('GET /tools and all 16 /tools/:slug landing pages pass strict CSP, WebAPI JSON-LD, SEO bounds, and Markdown negotiation', async () => {
    const app = createHttpApp(runtime);
    const catalog = getStudioToolCatalog(runtime.config);
    assert.equal(catalog.length, 16);

    // /tools directory
    const dirRes = await app.request('/tools', { headers: { Accept: 'text/html' } });
    assert.equal(dirRes.status, 200);
    const dirHtml = await dirRes.text();
    assert.ok(!/\sstyle="/i.test(dirHtml), '/tools must contain zero inline style attributes');
    assertNoLegacyCreditOrBrandDrift(dirHtml, '/tools HTML');
    assertLookIgnoreOnlyOnSvg(dirHtml, '/tools HTML');
    assert.ok(dirHtml.includes('UCL-SPEC · 72-TOOL MATRIX'));
    assert.ok((await (await app.request('/tools?kind=sync', { headers:{Accept:'text/html'} })).text()).includes('UCL-SPEC · 16-TOOL MATRIX'));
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

    // All 16 individual /tools/:slug landing pages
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

  it('GET /docs and GET /pricing cover all 28 APIs with strict CSP, valid SEO metadata, and Markdown negotiation', async () => {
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

      for (const ep of ALL_SYNC_ENDPOINTS) {
        assert.ok(html.includes(ep), `${route} HTML must cover ${ep}`);
      }

      const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
      assert.ok(title.length >= 30 && title.length <= 60, `${route} title length ${title.length} outside 30..60`);
      const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
      assert.ok(desc.length >= 120 && desc.length <= 160, `${route} desc length ${desc.length} outside 120..160`);

      if (route === '/docs') {
        assert.ok(html.includes('UCL-SPEC · 66-API REF · v2.0.0'));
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
      for (const ep of ALL_SYNC_ENDPOINTS) {
        assert.ok(md.includes(ep), `${route} Markdown must cover ${ep}`);
      }
    }
  });

  it('GET /checkout/success keeps no-store, X-Robots-Tag noindex, strict CSP without unsafe-inline, and 28-API scope', async () => {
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
    assert.ok(html.includes('all 66 cross-industry REST endpoints'));
    assert.ok(html.includes('data-claim-url="/v1/checkout/claim"'));
    assert.match(html, /id="claim-curl">[^<]*\/v1\/account\/balance[^<]*\$UNITCOSTLAB_API_KEY/);
    assert.doesNotMatch(CHECKOUT_JS, /\/v1\/cn-us-landed-cost|Bearer ['"] \+ data\.api_key/);
    assert.ok(html.includes('/assets/portal.css'));
    assert.ok(html.includes('/assets/checkout.js'));

    const title = extractTagContent(html, /<title>([^<]+)<\/title>/i);
    assert.ok(title.length >= 30 && title.length <= 60, `Checkout title length ${title.length} outside 30..60`);
    const desc = extractTagContent(html, /<meta name="description" content="([^"]+)"/i);
    assert.ok(desc.length >= 120 && desc.length <= 160, `Checkout desc length ${desc.length} outside 120..160`);
  });

  it('Serves clean single-group robots.txt, 40-URL sitemap.xml, 16-API + 6-monitor + 12-recipe llms.txt, 36-tool webmcp.json, and immutable static assets', async () => {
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
    assert.equal(locMatches.length, 78, 'sitemap.xml must declare 4 core pages, 51 flagship recipe pages, 16 official API pages, the monitor directory and six monitors');
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/recipes</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools/cn-us-landed-cost</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools/shopify-catalog-diff</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools/saas-pricing-diff</loc>'));
    assert.ok(sitemapXml.includes('<loc>https://api.unitcostlab.com/tools/outdoor-event-weather-guard</loc>'));

    const llms = await app.request('/llms.txt');
    assert.equal(llms.status, 200);
    const llmsTxt = await llms.text();
    assertNoLegacyCreditOrBrandDrift(llmsTxt, '/llms.txt');
    assert.ok(llmsTxt.includes('# UnitCostLab Meta-API Studio'));
    assert.ok(llmsTxt.includes('When to Call Which Tool'));
    assert.ok(llmsTxt.includes('domain-agnostic'));
    assert.ok(llmsTxt.includes('https://api.unitcostlab.com/openapi.json'));
    for (const ep of ALL_SYNC_ENDPOINTS) {
      assert.ok(llmsTxt.includes(ep), `/llms.txt must include ${ep}`);
    }

    const webmcp = await app.request('/.well-known/webmcp.json');
    assert.equal(webmcp.status, 200);
    const webmcpJson = (await webmcp.json()) as {
      schemaVersion: string;
      tools: Array<{ name: string; endpoint: string }>;
    };
    assert.equal(webmcpJson.schemaVersion, '1.0');
    assert.equal(webmcpJson.tools.length, 74, 'WebMCP manifest must declare 50 flagship recipes + 16 APIs + 6 monitors + balance + health');
    for (const recipeTool of [
      'analyze_amazon_asin_profit_compliance',
      'audit_company_live_due_diligence',
      'audit_competitor_ads_and_landing',
      'measure_geo_ai_search_visibility',
      'price_collectible_live_market_bid',
      'app_release_review_triage',
      'saas_renewal_churn_intel',
      'sec_insider_filings_audit',
      'retail_channel_arbitrage',
      'local_storefront_reputation',
      'patent_prior_art_landscape',
      'hiring_funding_velocity',
    ]) {
      assert.ok(webmcpJson.tools.some((t) => t.name === recipeTool), `Expected WebMCP flagship recipe ${recipeTool}`);
    }
    for (const toolName of [
      'calculate_cn_us_landed_cost',
      'check_us_product_compliance',
      'audit_china_supplier',
      'verify_product_cert_and_lab',
      'check_entity_domain_consistency',
      'audit_oss_package_health',
      'diff_shopify_catalog',
      'diff_saas_pricing',
      'verify_job_board_listing',
      'check_citation_freshness',
      'check_local_hours_holiday',
      ...OFFICIAL_ENDPOINTS.slice(11).map(path => path.slice('/v1/'.length).replaceAll('-', '_')),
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
        for (const r of RECIPES.slice(0, 12)) assert.ok(svg.includes(`${r.id} · ${r.creditsPerCall} CR ($${r.priceUsd.toFixed(2)})`));
        assert.ok(svg.includes('50 multi-source recipes · 16 official data APIs'));
        assert.ok(svg.includes('UCL-SPEC · 66 APIS · 400/503=$0'));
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

  it('reuses the workbench retry key until the gateway confirms the previous debit', async () => {
    const path = '/v1/entity-domain-consistency';
    const decision = { textContent: '' };
    const status = { textContent: '' };
    const noop = () => {};
    const control = { addEventListener: noop };
    const wrap = { classList: { toggle: noop, add: noop, remove: noop } };
    let submit!: (event: { preventDefault: () => void }) => Promise<void>;
    const nodes: Record<string, unknown> = {
      'portal-presets-data': { textContent: JSON.stringify({ liveDefaults: { [path]: { credits: 8 } } }) },
      'live-try-form': {
        elements: Object.assign([], { namedItem: () => control }),
        addEventListener(type: string, handler: typeof submit) { if (type === 'submit') submit = handler; },
      },
      'live-payload': { ...control, value: '{}' }, 'live-endpoint': { ...control, value: path },
      'live-api-key': { value: 'test' }, 'live-payload-wrap': wrap, 'live-try-output-wrap': wrap,
      'live-try-status': status, 'live-decision': decision, 'live-limit': {}, 'live-run': {},
    };
    const doc = { getElementById: (id: string) => nodes[id], querySelectorAll: () => [], addEventListener: noop };
    const keys: string[] = [];
    const send = async (_url: string, init: RequestInit) => {
      keys.push(new Headers(init.headers).get('Idempotency-Key')!);
      if (keys.length === 1) throw new Error('Lost response');
      if (keys.length === 3) return new Response('', { status: 409 });
      if (keys.length === 4) return Response.json({
        error: 'DUPLICATE_IDEMPOTENCY_KEY', charged: false,
      }, { status: 409 });
      return Response.json({
        error: 'DUPLICATE_IDEMPOTENCY_KEY', charged: false, in_progress: keys.length === 2,
      }, { status: 409 });
    };
    new Function('window', 'document', 'location', 'fetch', PORTAL_JS)(control, doc, { hash: '' }, send);
    const run = () => submit({ preventDefault: noop });
    await run();
    await run();
    assert.match(decision.textContent, /still in progress/i);
    assert.doesNotMatch(decision.textContent, /was charged/);
    assert.match(status.textContent, /no new debit/);
    await run();
    assert.doesNotMatch(status.textContent, /Already processed/);
    await run();
    assert.match(status.textContent, /no new debit/);
    assert.match(decision.textContent, /earlier request is unconfirmed/);
    assert.doesNotMatch(decision.textContent, /was charged/);
    await run();
    assert.match(decision.textContent, /was charged/);
    assert.ok(keys[0]);
    assert.deepEqual(keys, Array(5).fill(keys[0]));
    await run();
    assert.notEqual(keys[5], keys[0]);
  });
});
