---
name: unitcostlab-retail-channel-arbitrage
description: "Use when comparing US retail arbitrage across Amazon and other retailers, including Walmart when available, before sourcing. Supply one UPC or exact model number. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer. Walmart offers are optional. An independent retailer match is still required."
homepage: https://api.unitcostlab.com/recipes/retail-channel-arbitrage
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage
  openapi_url: https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json
---

# US Retail Arbitrage

Use when comparing US retail arbitrage across Amazon and other retailers, including Walmart when available, before sourcing. Supply one UPC or exact model number. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer.

**Verified call**. Walmart offers are optional. An independent retailer match is still required. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `retail_channel_arbitrage` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage) or send `POST https://api.unitcostlab.com/v1/recipes/retail-channel-arbitrage`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/retail-channel-arbitrage.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "upc_or_model": "fx-991CW"
}
```
