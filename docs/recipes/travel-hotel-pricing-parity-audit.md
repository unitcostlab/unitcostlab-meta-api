# R39: Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/travel-hotel-pricing-parity-audit` · MCP `audit_hotel_ota_pricing_and_risks` · **35 credits (`$0.35`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when comparing live hotel/STR nightly rates across Google Hotels, Booking and Airbnb plus guest complaint risks. Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). Fuses live Google Hotels, Booking, Airbnb and Google Maps reviews into cheapest channel, OTA spread % and complaint risk. $0.35/call ($0 on errors). Not for US residential real-estate STR vs LTR investment underwriting.

- **Domain**: Travel & Hospitality Revenue Intel
- **Built For**: Corporate travel managers, hospitality revenue teams, and AI booking agents
- **Latency Target**: 6–18s live Google Hotels × Booking × Airbnb parity audit
- **Portal Page**: https://api.unitcostlab.com/recipes/travel-hotel-pricing-parity-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/travel-hotel-pricing-parity-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/travel-hotel-pricing-parity-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `destination_or_hotel` | string | yes | Destination city or hotel name to compare across Booking, Airbnb and Google Hotels (e.g. "Downtown Austin TX" or "Hilton Miami Downtown"). |
| `check_in` | string | yes | Check-in date in YYYY-MM-DD format (e.g. "2027-02-10"). |
| `check_out` | string | yes | Check-out date in YYYY-MM-DD format (e.g. "2027-02-13"). |
| `adults` | integer | no | Number of adult guests for nightly pricing parity (default 2). |
| `google_maps_place_id` | string | no | Optional Google Maps place ID or URL to scan recent guest reviews for hidden fees, noise or cleanliness complaints. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Booking.com Hotel & Lodging Rates
- Airbnb Short-Term Rental Listings
- Google Hotels Rate Comparison
- Google Maps Business Reviews

### Official, Public & Analytical Sources

- Fee-adjusted nightly cross-OTA parity spread & complaint risk analyzer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/travel-hotel-pricing-parity-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"destination_or_hotel":"Downtown Austin TX","check_in":"2027-02-10","check_out":"2027-02-13","adults":2}'
```

## Example Input

```json
{
  "destination_or_hotel": "Downtown Austin TX",
  "check_in": "2027-02-10",
  "check_out": "2027-02-13",
  "adults": 2
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/travel-hotel-pricing-parity-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STRONG_ARBITRAGE_OR_PARITY_GAP",
  "destination_or_hotel": "Downtown Austin TX",
  "nights": 12,
  "summary": "Illustrative sanitized R39 (Hotel OTA Parity Audit) sample report. Call /v1/recipes/travel-hotel-pricing-parity-audit for live data.",
  "ota_parity": {
    "google_hotels_median_nightly_usd": 49.99,
    "booking_median_nightly_usd": 49.99,
    "airbnb_median_nightly_usd": 49.99,
    "cheapest_channel": "google_hotels",
    "max_channel_spread_pct": 24.5,
    "total_properties_compared": 12
  },
  "guest_risk_audit": {
    "reviews_scanned": 12,
    "hidden_complaint_hits": 12,
    "complaint_rate_pct": 24.5
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Booking.com Hotel & Lodging Rates",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Airbnb Short-Term Rental Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Fee-adjusted nightly cross-OTA parity spread & complaint risk analyzer",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R39",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R39-sample-001"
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
    "name": "audit_hotel_ota_pricing_and_risks",
    "arguments": {
      "destination_or_hotel": "Downtown Austin TX",
      "check_in": "2027-02-10",
      "check_out": "2027-02-13",
      "adults": 2
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **35 credits** (`$0.35` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
