# R33: Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/brand-counterfeit-channel-leak` · MCP `detect_brand_channel_price_leak` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing a brand SKU for MAP violations, unauthorized third-party sellers, gray-market undercutting and 1688 wholesale leaks. Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). Reports SKU-matched undercuts across Amazon, Walmart, eBay and Google Shopping with seller evidence where available. $0.50/call ($0 on errors). For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings.

- **Domain**: Brand Protection & Channel Compliance
- **Built For**: DTC brand operators, MAP enforcement leads, and IP counsel
- **Latency Target**: 6–22s 6-channel MAP & wholesale leak scan
- **Portal Page**: https://api.unitcostlab.com/recipes/brand-counterfeit-channel-leak
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/brand-counterfeit-channel-leak`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/brand-counterfeit-channel-leak.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_name` | string | yes | Official brand name to audit for MAP policy enforcement and unauthorized sellers (e.g. "Stanley"). |
| `product_query` | string | yes | Specific SKU name or model string to scan for MAP violations (e.g. "Stanley Quencher 40oz"). |
| `map_price_usd` | number | yes | Authorized Minimum Advertised Price (MAP) in USD used to compute channel undercut severity. |
| `asin` | string | no | Optional 10-character Amazon US ASIN to pull live BuyBox and third-party seller offer counts. |
| `cn_wholesale_query` | string | no | Optional Chinese 1688 search keyword to check for unauthorized factory overruns or knockoffs. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `channel3_brands_search` | `channel3:/v1/brands/search` | Required | `$0` | `default` | Channel3 canonical brand catalog lookup returning verified brand IDs, names and descriptions |
| `walmart_search` | `litescrape:/walmart/search` | Required | `$0.00015` | `default` | Walmart US search listings for retail channel price comparison |
| `ebay_search` | `litescrape:/ebay/search` | Required | `$0.00015` | `default` | Live eBay active listings & asking-price distribution |
| `google_shopping` | `litescrape:/google/shopping` | Required | `$0.00015` | `default` | Google Shopping retail offer price bands |
| `alibaba1688_search` | `everyinfra:/alibaba1688/search` | Required | `$0.002778` | `default` | 1688 wholesale offers search capped to 1 block (20 rows) for factory price bands and MOQs |
| `amazon_offers` | `anyapi:/amazon.offers` | Optional | `$0.00085` | `badger` | Amazon live seller offers, BuyBox winner & FBA/FBM seller count (locked route: badger) |
| `amazon_search` | `litescrape:/amazon/search` | Optional | `$0.00015` | `default` | Amazon search result page for keyword competition & price bands |

## Free Official Feeds & Local Engines

- Deterministic MAP undercut deviation & gray-market leakage scorer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/brand-counterfeit-channel-leak \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_name":"Stanley","product_query":"Stanley Quencher H2.0 40oz","map_price_usd":45,"cn_wholesale_query":"史丹利 保温杯 40oz"}'
```

## Example Input

```json
{
  "brand_name": "Stanley",
  "product_query": "Stanley Quencher H2.0 40oz",
  "map_price_usd": 45,
  "cn_wholesale_query": "史丹利 保温杯 40oz"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "detect_brand_channel_price_leak",
    "arguments": {
      "brand_name": "Stanley",
      "product_query": "Stanley Quencher H2.0 40oz",
      "map_price_usd": 45,
      "cn_wholesale_query": "史丹利 保温杯 40oz"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
