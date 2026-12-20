# R05: Collectible Live eBay Accepted-Offer Comps & Max Safe Bid

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/collectible-live-market-bid` · MCP `price_collectible_live_market_bid` · **15 credits (`$0.15`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- eBay Completed & Accepted Sales
- eBay Active Listings

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/collectible-live-market-bid/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HOLD_THIN_COMPS",
  "summary": "Illustrative sanitized R05 (R05 Collectible Live Comps & Bid) sample report. Call /v1/recipes/collectible-live-market-bid for live data.",
  "query_context": {
    "item_query": "1999 Pokemon Base Set Charizard Holo",
    "grade_filter": "sample_grade_filter",
    "asking_price_usd": 49.99
  },
  "sold_comps": {
    "raw_records_fetched": 12,
    "clean_comps_count": 12,
    "p25_usd": 49.99,
    "median_p50_usd": 49.99,
    "p75_usd": 49.99,
    "min_usd": 49.99,
    "max_usd": 49.99,
    "excluded_breakdown": {
      "non_usd_or_invalid_price": 12,
      "noise_proxy_reprint_lot": 12,
      "wrong_grade": 12,
      "caller_excluded": 12,
      "iqr_outlier": 12
    },
    "sample_clean_comps": [
      {
        "title": "sample_title",
        "sold_price_usd": 49.99,
        "sold_date": "2026-12-20"
      }
    ]
  },
  "active_market": {
    "clean_listings_count": 12,
    "active_median_usd": 49.99,
    "active_lowest_usd": 49.99,
    "ask_vs_sold_premium_pct": 24.5
  },
  "bid_decision": {
    "expected_resale_usd": 49.99,
    "net_resale_after_fees_usd": 49.99,
    "max_safe_buy_usd": 49.99,
    "counter_offer_delta_usd": 49.99,
    "ask_discount_needed_pct": 24.5
  },
  "coverage_gaps": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "eBay Completed & Accepted Sales",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "eBay Active Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic Noise/Proxy/Grade Filter & IQR Outlier Stripper",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R05",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R05-sample-001"
  }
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
