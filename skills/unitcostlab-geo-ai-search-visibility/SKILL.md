---
name: unitcostlab-geo-ai-search-visibility
description: "Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Runs live Google SERP, AI Overview & ChatGPT Search probes plus robots.txt/llms.txt checks into a 0–100 GEO score. $0.25/call ($0 on errors). Does not guess citations; $0 HTTP 503 if all probes fail."
homepage: https://api.unitcostlab.com/recipes/geo-ai-search-visibility
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility
  openapi_url: https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json
---

# GEO & AI Search Visibility

Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Runs live Google SERP, AI Overview & ChatGPT Search probes plus robots.txt/llms.txt checks into a 0–100 GEO score. $0.25/call ($0 on errors). Does not guess citations; $0 HTTP 503 if all probes fail.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `measure_geo_ai_search_visibility` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility) or send `POST https://api.unitcostlab.com/v1/recipes/geo-ai-search-visibility`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/geo-ai-search-visibility.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "brand_domain": "linear.app",
  "queries": [
    "best issue tracker for software teams",
    "jira alternatives for startups"
  ],
  "brand_aliases": [
    "Linear"
  ],
  "country": "US",
  "check_site_crawler_access": true
}
```
