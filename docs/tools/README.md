# UnitCostLab v2.0.0 tool catalog

[Home](../../README.md) · [MCP](../../mcp-servers/) · [Skills](../../skills/)

All 12 recipes returned a result during release checks. R11 succeeded on retry after HTTP 503. Optional evidence can be missing, including Reddit for R07 and R08, Walmart for R09 and SEC Form D for R12. Check coverage and dates in each response.

## Recipes

- [R01 ASIN Profit & Compliance](../../docs/recipes/amazon-asin-profit-compliance.md) · $0.20 · Verified call
- [R02 Company Due Diligence](../../docs/recipes/company-live-due-diligence.md) · $0.25 · Verified call
- [R03 Competitor Ads & Landing Audit](../../docs/recipes/competitor-ad-and-landing-intel.md) · $0.20 · Verified call
- [R04 GEO & AI Search Visibility](../../docs/recipes/geo-ai-search-visibility.md) · $0.25 · Verified call
- [R05 Collectible Live Comps & Bid](../../docs/recipes/collectible-live-market-bid.md) · $0.15 · Verified call
- [R06 App Release Review Triage](../../docs/recipes/app-release-review-triage.md) · $0.15 · Verified call
- [R07 SaaS Renewal](../../docs/recipes/saas-renewal-churn-intel.md) · $0.25 · Verified call
- [R08 SEC Insider Filings](../../docs/recipes/sec-insider-filings-audit.md) · $0.25 · Verified call
- [R09 US Retail Arbitrage](../../docs/recipes/retail-channel-arbitrage.md) · $0.20 · Verified call
- [R10 Local Storefront Reputation](../../docs/recipes/local-storefront-reputation.md) · $0.15 · Verified call
- [R11 Patent Prior Art](../../docs/recipes/patent-prior-art-landscape.md) · $0.20 · Verified call
- [R12 Hiring & Funding](../../docs/recipes/hiring-funding-velocity.md) · $0.20 · Verified call

## Official and reference data APIs

- [#1 Landed Cost](../../docs/tools/cn-us-landed-cost.md) · $0.12
- [#3 Compliance Guard](../../docs/tools/us-compliance-guard.md) · $0.12
- [#4 Supplier Audit](../../docs/tools/china-supplier-audit.md) · $0.24
- [#5 Cert & Lab](../../docs/tools/cert-lab-verify.md) · $0.24
- [#10 Entity Domain](../../docs/tools/entity-domain-consistency.md) · $0.08
- [#11 OSS Health](../../docs/tools/oss-package-health-audit.md) · $0.04
- [#12 Shopify Diff](../../docs/tools/shopify-catalog-diff.md) · $0.05
- [#13 SaaS Pricing](../../docs/tools/saas-pricing-diff.md) · $0.05
- [#14 Job ATS Verify](../../docs/tools/job-board-verify.md) · $0.06
- [#17 Citation Check](../../docs/tools/citation-freshness-check.md) · $0.05
- [#18 Store Hours](../../docs/tools/local-hours-holiday-check.md) · $0.03
- [#23 Citation Integrity](../../docs/tools/academic-citation-integrity.md) · $0.05
- [#25 Entity KYB](../../docs/tools/eu-global-entity-kyb-graph.md) · $0.08
- [#26 App Reviews](../../docs/tools/app-market-review-triage.md) · $0.05
- [#32 AI Site Audit](../../docs/tools/ai-site-readiness-audit.md) · $0.05
- [#38 Event Weather](../../docs/tools/outdoor-event-weather-guard.md) · $0.04

## Asynchronous monitors

Authorize recurring charges only after reviewing the source and the credit limits. Scheduled source availability follows the linked recipe.

- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md)
- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md)
- [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md)
- [Public disclosure timeline](./patent-prior-art-timeline.md)
- [SaaS switch triggers](./saas-churn-trigger-digest.md)
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md)
