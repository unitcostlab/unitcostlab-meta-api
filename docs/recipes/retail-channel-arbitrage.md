# R09 US Retail Arbitrage

[Catalog](../tools/) · [Home](../../README.md)

Use when comparing US retail arbitrage across Amazon and other retailers, including Walmart when available, before sourcing. Supply one UPC or exact model number. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer.

**Verified call**. Walmart offers are optional. An independent retailer match is still required. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/retail-channel-arbitrage`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage) · `retail_channel_arbitrage`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json) · [MCP setup](../../mcp-servers/retail-channel-arbitrage/README.md) · [Agent skill](../../skills/unitcostlab-retail-channel-arbitrage/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `upc_or_model` | string | yes | minLength 4, maxLength 64 | One UPC/GTIN including check digit or exact alphanumeric model, e.g. fx-991CW. US retail only. |
| `hts_code` | string | conditional or optional | — | Optional 10-digit US HTS for a China-origin scenario. Otherwise only unique local product hints qualify. |
| `quantity` | integer | conditional or optional | minimum 1, maximum 100000, default 500 | Number of individual items to import for 1688 tiers and US customs fees. Defaults to 500. |
| `freight_usd` | number | conditional or optional | minimum 0, maximum 5000000 | Total ocean LCL freight in USD for the order. Required for a conditional FOB ceiling. |
| `target_margin_pct` | number | conditional or optional | minimum 0, maximum 65, default 25 | Target contribution as a percentage of the lowest matched unit ask. Defaults to 25%. |
| `selling_fee_pct` | number | conditional or optional | minimum 0, maximum 34, default 15 | Selling and payment fees as a percentage of revenue. Defaults to 15%. |
| `fulfillment_per_unit_usd` | number | conditional or optional | minimum 0, maximum 100000, default 0 | USD fulfillment and other non-import costs per unit. Defaults to zero, so omitted costs reduce headroom. |
| `alibaba_1688_url` | string | conditional or optional | maxLength 80 | Optional canonical https://detail.1688.com/offer/123456789.html product URL without query or fragment. |

## Example request body

```json
{
  "upc_or_model": "fx-991CW"
}
```
