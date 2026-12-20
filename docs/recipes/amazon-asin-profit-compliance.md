# R01: Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Recipe

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/amazon-asin-profit-compliance` · MCP `analyze_amazon_asin_profit_compliance` · **20 credits (`$0.20`)** · Upstream Cost Cap `$0.0150` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Returns max FOB. Test orders need package data, confirmed FOB, 10-digit HTS and target margins under stress. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage.

- **Domain**: E-Commerce Product Sourcing & Margin Intelligence
- **Built For**: Amazon FBA buyers, sourcing agents, brand aggregators & product research bots
- **Latency Target**: 2–6s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `asin` | string | yes | 10-character Amazon ASIN to evaluate (e.g. B0F3PQHWTZ). |
| `amazon_domain` | string | no | Target Amazon marketplace domain (default: amazon.com). |
| `origin_country` | string | no | Manufacturing/export origin country for 2026 US tariff stacking (CN or HK). |
| `unit_fob_usd` | number | no | Confirmed factory FOB cost per unit in USD. Omit for a conditional ceiling. A 1688 listing alone cannot qualify a test order. |
| `alibaba_1688_url` | string | no | Optional 1688.com product URL to fetch live Chinese factory tier pricing via Monid. |
| `hts_code` | string | no | Optional 6/8/10-digit USITC HTSUS tariff code. If omitted, inferred from live Amazon product title. |
| `quantity` | integer | no | Planned purchase order quantity for landed duty and CBP MPF/HMF modeling (default: 500). |
| `target_margin_pct` | number | no | Target net contribution margin percentage used to reverse-solve max allowable FOB (default: 25). |
| `referral_fee_pct` | number | no | Amazon marketplace referral fee percentage (default: 15). |
| `include_reviews` | boolean | no | Set true to also fetch live Amazon customer reviews via Monid and cluster return/defect pain points. |
| `pack_units` | integer | no | Optional number of identical units per retail pack (default 1) to normalize per-unit retail price and max FOB. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `amazon_product` | `litescrape:/amazon/product` | Required | `$0.00015` | `default` | Amazon product details, price, rating, category, dimensions & weight by ASIN |
| `amazon_offers` | `anyapi:/amazon.offers` | Required | `$0.00085` | `badger` | Amazon live seller offers, BuyBox winner & FBA/FBM seller count (locked route: badger) |
| `amazon_reviews` | `crawl4ai:/amazon/reviews` | Optional | `$0.00138` | `default` | Recent Amazon customer reviews for defect & return-risk clustering (bounded limit) |
| `alibaba1688_detail` | `everyinfra:/alibaba1688/product_detail` | Optional | `$0.002444` | `default` | 1688 supplier product tier pricing, MOQ & specs by product URL |

## Free Official Feeds & Local Engines

- USITC HTSUS 2026 + Ch.99
- 2026 FBA Fee-Cliff Engine
- CPSC Recall Index & US Listing Linter
- Max-FOB Reverse Solver

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"asin":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25,"include_reviews":false}'
```

## Example Input

```json
{
  "asin": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25,
  "include_reviews": false
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "analyze_amazon_asin_profit_compliance",
    "arguments": {
      "asin": "B0F3PQHWTZ",
      "amazon_domain": "amazon.com",
      "origin_country": "CN",
      "quantity": 500,
      "target_margin_pct": 25,
      "include_reviews": false
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **20 credits** (`$0.20` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0150`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
