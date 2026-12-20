# R10 Local Storefront Reputation

[Catalog](../tools/) · [Home](../../README.md)

Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id. Add yelp_place_id or the branch URL, name and date for hours. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/local-storefront-reputation`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation) · `local_storefront_reputation`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json) · [MCP setup](../../mcp-servers/local-storefront-reputation/README.md) · [Agent skill](../../skills/unitcostlab-local-storefront-reputation/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `place_id` | string | yes | maxLength 180 | Exact Google Maps place ID for one branch, e.g. ChIJN1t_tDeuEmsRUsoyG83frY4. Do not send URLs or names. |
| `yelp_place_id` | string | conditional or optional | — | Optional encoded Yelp business ID for that same location. Omit to check Google Maps only. |
| `official_url` | string | conditional or optional | format "uri", maxLength 500 | Optional official HTTPS page with JSON-LD hours. Requires business_name and target_date. |
| `business_name` | string | conditional or optional | minLength 1, maxLength 160 | Exact venue name on the official page. Required with official_url. |
| `branch_id` | string | conditional or optional | minLength 1, maxLength 120 | Optional branchCode or JSON-LD identifier to distinguish branches on official_url. |
| `target_date` | string | conditional or optional | — | Local visit date in YYYY-MM-DD format. Required with official_url. |
| `country_code` | string | conditional or optional | default "US" | Two-letter ISO venue country for the holiday check. Defaults to US. |
| `subdivision_code` | string | conditional or optional | — | Optional matching ISO region such as GB-ENG for a regional holiday calendar. |

## Example request body

```json
{
  "place_id": "ChIJN1t_tDeuEmsRUsoyG83frY4"
}
```
