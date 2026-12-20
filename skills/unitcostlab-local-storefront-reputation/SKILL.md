---
name: unitcostlab-local-storefront-reputation
description: "Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id. Add yelp_place_id or the branch URL, name and date for hours. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting."
homepage: https://api.unitcostlab.com/recipes/local-storefront-reputation
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.15"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation
  openapi_url: https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json
---

# Local Storefront Reputation

Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id. Add yelp_place_id or the branch URL, name and date for hours. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `local_storefront_reputation` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation) or send `POST https://api.unitcostlab.com/v1/recipes/local-storefront-reputation`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/local-storefront-reputation.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "place_id": "ChIJN1t_tDeuEmsRUsoyG83frY4"
}
```
