# R04 GEO & AI Search Visibility

[Catalog](../tools/) · [Home](../../README.md)

Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Runs live Google SERP, AI Overview & ChatGPT Search probes plus robots.txt/llms.txt checks into a 0–100 GEO score. $0.25/call ($0 on errors). Does not guess citations; $0 HTTP 503 if all probes fail.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/geo-ai-search-visibility`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility) · `measure_geo_ai_search_visibility`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json) · [MCP setup](../../mcp-servers/geo-ai-search-visibility/README.md) · [Agent skill](../../skills/unitcostlab-geo-ai-search-visibility/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `brand_domain` | string | yes | minLength 3, maxLength 120 | Target brand root domain to measure in Google organic, Google AI Overview, and ChatGPT Search (e.g. "linear.app"). |
| `queries` | array | yes | minItems 1, maxItems 3 | 1 to 3 high-intent buyer search queries to probe live across Google SERP, AI Overview, and ChatGPT. |
| `brand_aliases` | array | conditional or optional | maxItems 5 | Optional brand name aliases or product names (e.g. ["Linear", "Linear App"]) used for text mention matching. |
| `country` | string | conditional or optional | default "US" | Two-letter ISO country code for Google and ChatGPT localization (default: US). |
| `check_site_crawler_access` | boolean | conditional or optional | default true | Set true to fetch live https://&lt;brand_domain&gt;/robots.txt and /llms.txt and flag blocked AI crawlers. |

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
