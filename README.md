# UnitCostLab v2.0.0

Start with an ASIN, a company domain or a research query. UnitCostLab combines available records and returns a structured assessment through REST or MCP.

```sh
claude mcp add --transport http unitcostlab https://api.unitcostlab.com/mcp/recipes
```

[Get a key](https://api.unitcostlab.com/pricing) · [All 34 guides](docs/tools/) · [MCP servers](mcp-servers/) · [Agent skills](skills/) · [OpenAPI](https://api.unitcostlab.com/openapi/live-data.json)

## 12 decision recipes

All 12 recipes returned a result during release checks. R11 succeeded on retry after HTTP 503. Optional evidence can be missing, including Reddit for R07 and R08, Walmart for R09 and SEC Form D for R12. Check coverage and dates in each response.

| ID | Decision | Starting input | USD per success | Release status |
| --- | --- | --- | ---: | --- |
| R01 | [ASIN Profit & Compliance](docs/recipes/amazon-asin-profit-compliance.md) | `asin` | $0.20 | Verified call |
| R02 | [Company Due Diligence](docs/recipes/company-live-due-diligence.md) | `domain or company_name` | $0.25 | Verified call |
| R03 | [Competitor Ads & Landing Audit](docs/recipes/competitor-ad-and-landing-intel.md) | `brand_or_domain` | $0.20 | Verified call |
| R04 | [GEO & AI Search Visibility](docs/recipes/geo-ai-search-visibility.md) | `brand_domain, queries` | $0.25 | Verified call |
| R05 | [Collectible Live Comps & Bid](docs/recipes/collectible-live-market-bid.md) | `item_query` | $0.15 | Verified call |
| R06 | [App Release Review Triage](docs/recipes/app-release-review-triage.md) | `app_id` | $0.15 | Verified call |
| R07 | [SaaS Renewal](docs/recipes/saas-renewal-churn-intel.md) | `domain` | $0.25 | Verified call |
| R08 | [SEC Insider Filings](docs/recipes/sec-insider-filings-audit.md) | `ticker or cik` | $0.25 | Verified call |
| R09 | [US Retail Arbitrage](docs/recipes/retail-channel-arbitrage.md) | `upc_or_model` | $0.20 | Verified call |
| R10 | [Local Storefront Reputation](docs/recipes/local-storefront-reputation.md) | `place_id` | $0.15 | Verified call |
| R11 | [Patent Prior Art](docs/recipes/patent-prior-art-landscape.md) | `query` | $0.20 | Verified call |
| R12 | [Hiring & Funding](docs/recipes/hiring-funding-velocity.md) | `domain` | $0.20 | Verified call |

Use your client's secure authentication settings to supply a UnitCostLab prepaid key as a Bearer token. Connecting and listing tools are separate from invoking them. Check the tool name, price and example before authorizing a call. Service errors cost $0.

## Choose an entry point

- **Recipes** — [input examples and source limits](docs/recipes/), [recipe manifest](ops/distribution/recipes/manifest.json), [recipe OpenAPI](https://api.unitcostlab.com/openapi/recipes.json).
- **16 official and reference data APIs** — [tool catalog](docs/tools/), [remote MCP](https://api.unitcostlab.com/mcp/pack/data). Use these for a narrower task such as [estimating import duties](docs/tools/cn-us-landed-cost.md) or [checking a package](docs/tools/oss-package-health-audit.md).
- **6 monitors** — [monitor catalog](https://api.unitcostlab.com/v1/monitors). Review the schedule, source and maximum credits before creating a job. A successful scheduled recipe run can incur a charge even when nothing changes.

## Migrating from v1

Use the [v2 input schemas](ops/distribution/manifest.json) and update saved tool names before sending requests. The catalog now includes 12 recipes and 16 narrower APIs. Retired tools and experimental prototypes are excluded from this catalog. The 6 asynchronous monitors are listed separately.

This release documents the hosted service. Earlier server code and integration packages in this repository are historical. Running the v1 application locally does not reproduce the hosted v2 service.

[Service documentation](https://api.unitcostlab.com/docs) · [Provider proposal](https://github.com/monid-ai/monid/pull/433) · [Releases](https://github.com/unitcostlab/unitcostlab-meta-api/releases)
