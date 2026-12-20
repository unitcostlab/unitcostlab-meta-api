---
name: unitcostlab-collectible-live-market-bid
description: "Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Does not guess comps or grade items; $0 HTTP 503 on outage."
homepage: https://api.unitcostlab.com/recipes/collectible-live-market-bid
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.15"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid
  openapi_url: https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json
---

# Collectible Live Comps & Bid

Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Does not guess comps or grade items; $0 HTTP 503 on outage.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `price_collectible_live_market_bid` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid) or send `POST https://api.unitcostlab.com/v1/recipes/collectible-live-market-bid`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/collectible-live-market-bid.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "item_query": "1999 Pokemon Base Set Charizard Holo",
  "grade": "PSA 8",
  "asking_price_usd": 540,
  "platform_fee_pct": 13.25,
  "shipping_usd": 12,
  "safety_margin_pct": 15
}
```
