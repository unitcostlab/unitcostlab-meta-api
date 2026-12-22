# R63: Restaurant & SMB Foot-Traffic, Menu Pricing & Claimed Revenue Acquisition Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/restaurant-foot-traffic-acquisition-audit` · MCP `audit_restaurant_foot_traffic_acquisition` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting a restaurant for acquisition or lease underwriting via Google Maps popular times, Yelp menu prices, and OpenTable demand. Requires restaurant_name and city_state (optional seats, claimed_annual_revenue_usd). Returns hourly traffic occupancy, observed menu price, implied revenue band, inflation veto, Yelp alerts, and area income. $0.55/call ($0 on errors). OSINT sanity check only; returns null revenue if traffic/menu missing.

- **Domain**: Local SMB Acquisition Due Diligence & Hospitality Real Estate
- **Built For**: SMB buyers, search funds, franchise investors, and retail landlords auditing restaurant foot traffic and broker-claimed revenue
- **Latency Target**: 5–26s live Google Maps Popular Times × Menu × Yelp alerts × Reviews × Census income
- **Portal Page**: https://api.unitcostlab.com/recipes/restaurant-foot-traffic-acquisition-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/restaurant-foot-traffic-acquisition-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/restaurant-foot-traffic-acquisition-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `restaurant_name` | string | yes | Target restaurant or hospitality venue name (e.g. "Balthazar", "Joe's Pizza"). |
| `city_state` | string | yes | US city and state (e.g. "New York, NY", "Austin, TX"). |
| `google_maps_place_id` | string | no | Optional Google Maps place_id (e.g. "ChIJ...") to directly pull hourly popular times and menu prices. |
| `yelp_place_id` | string | no | Optional Yelp business alias/place_id to cross-check full menu and business/health alerts. |
| `opentable_rid` | string | no | Optional OpenTable numeric restaurant ID (rid) to sample diner sentiment. |
| `estimated_seats` | integer | no | Estimated dining room seat capacity for revenue triangulation (default 60). |
| `claimed_annual_revenue_usd` | number | no | Optional broker/seller-claimed annual gross revenue in USD to audit for inflation. |
| `observed_avg_check_usd` | number | no | Optional verified average diner check in USD override when menu prices are missing. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Maps Local Business Directory
- Google Maps Hourly Foot Traffic
- Google Maps Restaurant Menu Prices
- Yelp Restaurant Profile & Alerts
- Google Maps Business Reviews
- OpenTable Verified Diner Reviews
- U.S. Census Bureau ACS Demographics

### Official, Public & Analytical Sources

- Seat-Turnover & Occupancy Revenue Triangulation Model

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/restaurant-foot-traffic-acquisition-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"restaurant_name":"Balthazar","city_state":"New York, NY","estimated_seats":120}'
```

## Example Input

```json
{
  "restaurant_name": "Balthazar",
  "city_state": "New York, NY",
  "estimated_seats": 120
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/restaurant-foot-traffic-acquisition-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "PLAUSIBLE_FOOT_TRAFFIC_AND_REVENUE",
  "restaurant_name": "Balthazar",
  "summary": "Illustrative sanitized R63 (Restaurant Foot-Traffic Audit) sample report. Call /v1/recipes/restaurant-foot-traffic-acquisition-audit for live data.",
  "foot_traffic_and_menu": {
    "resolved_place_id": "sample_resolved_place_id",
    "google_rating": 4.4,
    "google_reviews_count": 12,
    "active_busy_hours_per_week": 12,
    "avg_hourly_occupancy_pct": 24.5,
    "peak_occupancy_pct": 24.5,
    "menu_items_sampled": 12,
    "observed_median_menu_price_usd": 49.99,
    "estimated_avg_check_usd": 49.99
  },
  "revenue_triangulation": {
    "estimated_seats": 12,
    "claimed_annual_revenue_usd": 49.99,
    "implied_annual_revenue_low_usd": 49.99,
    "implied_annual_revenue_high_usd": 49.99,
    "claim_to_implied_high_ratio": 15,
    "revenue_claim_inflated": false
  },
  "reputation_and_trade_area": {
    "yelp_rating": 4.4,
    "yelp_business_alert": "sample_yelp_business_alert",
    "opentable_reviews_sampled": 12,
    "recent_reviews_avg_rating": 4.4,
    "area_median_household_income_usd": 49.99
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Google Maps Local Business Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google Maps Hourly Foot Traffic",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Seat-Turnover & Occupancy Revenue Triangulation Model",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R63",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R63-sample-001"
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
    "name": "audit_restaurant_foot_traffic_acquisition",
    "arguments": {
      "restaurant_name": "Balthazar",
      "city_state": "New York, NY",
      "estimated_seats": 120
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
