#!/usr/bin/env node
import readline from 'node:readline';

const args = process.argv.slice(2);
let toolSlug = process.env.UNITCOSTLAB_TOOL || '';
for (let i = 0; i < args.length; i++) {
  if ((args[i] === '--tool' || args[i] === '-t') && args[i + 1]) {
    toolSlug = args[i + 1].trim();
    i += 1;
  }
}

const baseUrl = (process.env.UNITCOSTLAB_BASE_URL || 'https://api.unitcostlab.com').replace(/\/+$/, '');
const routes = new Map([
  [
    "amazon-asin-profit-compliance",
    "/mcp/recipes/amazon-asin-profit-compliance"
  ],
  [
    "company-live-due-diligence",
    "/mcp/recipes/company-live-due-diligence"
  ],
  [
    "competitor-ad-and-landing-intel",
    "/mcp/recipes/competitor-ad-and-landing-intel"
  ],
  [
    "geo-ai-search-visibility",
    "/mcp/recipes/geo-ai-search-visibility"
  ],
  [
    "collectible-live-market-bid",
    "/mcp/recipes/collectible-live-market-bid"
  ],
  [
    "app-release-review-triage",
    "/mcp/recipes/app-release-review-triage"
  ],
  [
    "saas-renewal-churn-intel",
    "/mcp/recipes/saas-renewal-churn-intel"
  ],
  [
    "sec-insider-filings-audit",
    "/mcp/recipes/sec-insider-filings-audit"
  ],
  [
    "retail-channel-arbitrage",
    "/mcp/recipes/retail-channel-arbitrage"
  ],
  [
    "local-storefront-reputation",
    "/mcp/recipes/local-storefront-reputation"
  ],
  [
    "patent-prior-art-landscape",
    "/mcp/recipes/patent-prior-art-landscape"
  ],
  [
    "hiring-funding-velocity",
    "/mcp/recipes/hiring-funding-velocity"
  ],
  [
    "us-str-vs-ltr-property-underwrite",
    "/mcp/recipes/us-str-vs-ltr-property-underwrite"
  ],
  [
    "us-equity-altdata-divergence",
    "/mcp/recipes/us-equity-altdata-divergence"
  ],
  [
    "prediction-market-alpha-audit",
    "/mcp/recipes/prediction-market-alpha-audit"
  ],
  [
    "cn-to-global-product-arbitrage",
    "/mcp/recipes/cn-to-global-product-arbitrage"
  ],
  [
    "creator-sponsorship-roi-audit",
    "/mcp/recipes/creator-sponsorship-roi-audit"
  ],
  [
    "b2b-account-attack-brief",
    "/mcp/recipes/b2b-account-attack-brief"
  ],
  [
    "domain-acquisition-risk-audit",
    "/mcp/recipes/domain-acquisition-risk-audit"
  ],
  [
    "used-car-true-value-recall-audit",
    "/mcp/recipes/used-car-true-value-recall-audit"
  ],
  [
    "cre-retail-site-selection-score",
    "/mcp/recipes/cre-retail-site-selection-score"
  ],
  [
    "employer-offer-truth-audit",
    "/mcp/recipes/employer-offer-truth-audit"
  ],
  [
    "llm-model-cost-quality-router",
    "/mcp/recipes/llm-model-cost-quality-router"
  ],
  [
    "hedge-fund-activist-13d-radar",
    "/mcp/recipes/hedge-fund-activist-13d-radar"
  ],
  [
    "defi-protocol-real-yield-audit",
    "/mcp/recipes/defi-protocol-real-yield-audit"
  ],
  [
    "agency-vendor-credibility-audit",
    "/mcp/recipes/agency-vendor-credibility-audit"
  ],
  [
    "multi-model-brand-share-of-voice",
    "/mcp/recipes/multi-model-brand-share-of-voice"
  ],
  [
    "startup-breakout-vc-diligence",
    "/mcp/recipes/startup-breakout-vc-diligence"
  ],
  [
    "ipo-s1-market-readiness-brief",
    "/mcp/recipes/ipo-s1-market-readiness-brief"
  ],
  [
    "us-neighborhood-relocation-cost-index",
    "/mcp/recipes/us-neighborhood-relocation-cost-index"
  ],
  [
    "douyin-live-trend-to-tiktok-shop",
    "/mcp/recipes/douyin-live-trend-to-tiktok-shop"
  ],
  [
    "youtube-sponsored-ad-saturation",
    "/mcp/recipes/youtube-sponsored-ad-saturation"
  ],
  [
    "brand-counterfeit-channel-leak",
    "/mcp/recipes/brand-counterfeit-channel-leak"
  ],
  [
    "tiktok-viral-sound-product-velocity",
    "/mcp/recipes/tiktok-viral-sound-product-velocity"
  ],
  [
    "xiaohongshu-seeding-roi-audit",
    "/mcp/recipes/xiaohongshu-seeding-roi-audit"
  ],
  [
    "shopify-dtc-brand-xray",
    "/mcp/recipes/shopify-dtc-brand-xray"
  ],
  [
    "saas-category-switching-matrix",
    "/mcp/recipes/saas-category-switching-matrix"
  ],
  [
    "china-factory-export-truth-deep",
    "/mcp/recipes/china-factory-export-truth-deep"
  ],
  [
    "travel-hotel-pricing-parity-audit",
    "/mcp/recipes/travel-hotel-pricing-parity-audit"
  ],
  [
    "seo-content-moat-keyword-gap",
    "/mcp/recipes/seo-content-moat-keyword-gap"
  ],
  [
    "b2b-decision-maker-verify-pack",
    "/mcp/recipes/b2b-decision-maker-verify-pack"
  ],
  [
    "us-statute-industry-compliance-brief",
    "/mcp/recipes/us-statute-industry-compliance-brief"
  ],
  [
    "us-address-business-fraud-shield",
    "/mcp/recipes/us-address-business-fraud-shield"
  ],
  [
    "web3-talent-compensation-radar",
    "/mcp/recipes/web3-talent-compensation-radar"
  ],
  [
    "vc-fund-dry-powder-thesis-radar",
    "/mcp/recipes/vc-fund-dry-powder-thesis-radar"
  ],
  [
    "auto-fleet-lease-vs-buy-tco",
    "/mcp/recipes/auto-fleet-lease-vs-buy-tco"
  ],
  [
    "crypto-narrative-mindshare-vs-tvl",
    "/mcp/recipes/crypto-narrative-mindshare-vs-tvl"
  ],
  [
    "enterprise-cyber-supplychain-exposure",
    "/mcp/recipes/enterprise-cyber-supplychain-exposure"
  ],
  [
    "podcast-newsletter-sponsor-fit",
    "/mcp/recipes/podcast-newsletter-sponsor-fit"
  ],
  [
    "global-commodity-freight-weather-risk",
    "/mcp/recipes/global-commodity-freight-weather-risk"
  ],
  [
    "cn-us-landed-cost",
    "/mcp/cn-us-landed-cost"
  ],
  [
    "us-compliance-guard",
    "/mcp/us-compliance-guard"
  ],
  [
    "china-supplier-audit",
    "/mcp/china-supplier-audit"
  ],
  [
    "cert-lab-verify",
    "/mcp/cert-lab-verify"
  ],
  [
    "entity-domain-consistency",
    "/mcp/entity-domain-consistency"
  ],
  [
    "oss-package-health-audit",
    "/mcp/oss-package-health-audit"
  ],
  [
    "shopify-catalog-diff",
    "/mcp/shopify-catalog-diff"
  ],
  [
    "saas-pricing-diff",
    "/mcp/saas-pricing-diff"
  ],
  [
    "job-board-verify",
    "/mcp/job-board-verify"
  ],
  [
    "citation-freshness-check",
    "/mcp/citation-freshness-check"
  ],
  [
    "local-hours-holiday-check",
    "/mcp/local-hours-holiday-check"
  ],
  [
    "academic-citation-integrity",
    "/mcp/academic-citation-integrity"
  ],
  [
    "eu-global-entity-kyb-graph",
    "/mcp/eu-global-entity-kyb-graph"
  ],
  [
    "app-market-review-triage",
    "/mcp/app-market-review-triage"
  ],
  [
    "ai-site-readiness-audit",
    "/mcp/ai-site-readiness-audit"
  ],
  [
    "outdoor-event-weather-guard",
    "/mcp/outdoor-event-weather-guard"
  ]
]);
routes.set('recipes', '/mcp/recipes');
routes.set('router', '/mcp/router');
for (const [slug, p] of [["pack/ecommerce-sourcing","/mcp/recipes/pack/ecommerce-sourcing"],["pack/equities-defi","/mcp/recipes/pack/equities-defi"],["pack/b2b-revops","/mcp/recipes/pack/b2b-revops"],["pack/seo-geo-creator","/mcp/recipes/pack/seo-geo-creator"],["pack/realestate-local","/mcp/recipes/pack/realestate-local"],["pack/tech-talent-ip","/mcp/recipes/pack/tech-talent-ip"]]) routes.set(slug, p);
if (toolSlug && !routes.has(toolSlug)) throw new Error('Unknown UnitCostLab tool: ' + toolSlug);
const targetUrl = baseUrl + (routes.get(toolSlug) || '/mcp');
const apiKey = (process.env.UNITCOSTLAB_API_KEY || '').trim();

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const headers = {
      'Content-Type': 'application/json',
      'X-UnitCostLab-Source': 'npm',
      Accept: 'application/json, text/event-stream',
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(targetUrl, { method: 'POST', headers, body: trimmed, signal: AbortSignal.timeout(60000) });
    const text = await res.text();
    if (text.trim()) process.stdout.write(`${text.trim()}\n`);
  } catch (err) {
    const payload = { jsonrpc: '2.0', id: null, error: { code: -32603, message: String(err) } };
    process.stdout.write(`${JSON.stringify(payload)}\n`);
  }
});
