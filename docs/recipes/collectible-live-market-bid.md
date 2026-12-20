# R05: Collectible Live eBay Accepted-Offer Comps & Max Safe Bid Recipe

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/collectible-live-market-bid` · MCP `price_collectible_live_market_bid` · **15 credits (`$0.15`)** · Upstream Cost Cap `$0.0100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Bids require matching sales and current listings.

- **Domain**: Collectibles, Trading Cards & Resale Pricing Intelligence
- **Built For**: Card dealers, consignment shops, sneaker/watch flippers & acquisition bots
- **Latency Target**: 2–5s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/collectible-live-market-bid
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `item_query` | string | yes | Exact collectible, trading card, sneaker, watch, or vintage SKU query (e.g. "1999 Pokemon Base Set Charizard Holo"). |
| `grade` | string | no | Optional grading requirement to filter comps strictly (e.g. "PSA 9", "BGS 9.5", "CGC 9.8", "raw"). |
| `exclude_terms` | array | no | Optional additional keywords to reject from comparable sales (e.g. ["japanese", "shadowless", "celebrations"]). |
| `asking_price_usd` | number | no | Optional seller asking price in USD to evaluate against max safe buy and compute counter-offer delta. |
| `platform_fee_pct` | number | no | Resale marketplace final-value fee percentage (default: 13.25 for eBay standard collectibles). |
| `shipping_usd` | number | no | Estimated insured outbound shipping + grading/packaging cost per unit in USD (default: 12). |
| `return_loss_pct` | number | no | Expected return/chargeback/damage reserve percentage (default: 2). |
| `safety_margin_pct` | number | no | Required net profit safety margin percentage below expected net resale proceeds (default: 15). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `ebay_accepted_offers` | `anyapi:/ebay.accepted_offers` | Required | `$0.003` | `compsapi` | Verified eBay real sold & best-offer accepted comps (locked route: compsapi, 100% uptime) |
| `ebay_search` | `litescrape:/ebay/search` | Required | `$0.00015` | `default` | Live eBay active listings & asking-price distribution |

## Free Official Feeds & Local Engines

- Deterministic Noise/Proxy/Grade Filter & IQR Outlier Stripper
- Net Resale Max-Safe-Buy Calculator

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/collectible-live-market-bid \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"item_query":"1999 Pokemon Base Set Charizard Holo","grade":"PSA 8","asking_price_usd":540,"platform_fee_pct":13.25,"shipping_usd":12,"safety_margin_pct":15}'
```

## Example Input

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

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "price_collectible_live_market_bid",
    "arguments": {
      "item_query": "1999 Pokemon Base Set Charizard Holo",
      "grade": "PSA 8",
      "asking_price_usd": 540,
      "platform_fee_pct": 13.25,
      "shipping_usd": 12,
      "safety_margin_pct": 15
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **15 credits** (`$0.15` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
