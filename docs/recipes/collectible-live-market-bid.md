# R05 Collectible Live Comps & Bid

[Catalog](../tools/) · [Home](../../README.md)

Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Does not guess comps or grade items; $0 HTTP 503 on outage.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/collectible-live-market-bid`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid) · `price_collectible_live_market_bid`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json) · [MCP setup](../../mcp-servers/collectible-live-market-bid/README.md) · [Agent skill](../../skills/unitcostlab-collectible-live-market-bid/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `item_query` | string | yes | minLength 3, maxLength 160 | Exact collectible, trading card, sneaker, watch, or vintage SKU query (e.g. "1999 Pokemon Base Set Charizard Holo"). |
| `grade` | string | conditional or optional | maxLength 40 | Optional grading requirement to filter comps strictly (e.g. "PSA 9", "BGS 9.5", "CGC 9.8", "raw"). |
| `exclude_terms` | array | conditional or optional | maxItems 8 | Optional additional keywords to reject from comparable sales (e.g. ["japanese", "shadowless", "celebrations"]). |
| `asking_price_usd` | number | conditional or optional | maximum 500000, exclusiveMinimum 0 | Optional seller asking price in USD to evaluate against max safe buy and compute counter-offer delta. |
| `platform_fee_pct` | number | conditional or optional | minimum 0, maximum 40, default 13.25 | Resale marketplace final-value fee percentage (default: 13.25 for eBay standard collectibles). |
| `shipping_usd` | number | conditional or optional | minimum 0, maximum 500, default 12 | Estimated insured outbound shipping + grading/packaging cost per unit in USD (default: 12). |
| `return_loss_pct` | number | conditional or optional | minimum 0, maximum 25, default 2 | Expected return/chargeback/damage reserve percentage (default: 2). |
| `safety_margin_pct` | number | conditional or optional | minimum 0, maximum 60, default 15 | Required net profit safety margin percentage below expected net resale proceeds (default: 15). |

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
