# R60: Flight True All-In Fare (Bag-Safe), Calendar Price Advice & FAA Disruption Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/flight-fare-true-cost-disruption-audit` · MCP `audit_flight_fare_true_cost_disruption` · **35 credits (`$0.35`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before booking a flight to verify bag-inclusive true fares, nearby cheaper calendar dates, buy-vs-wait advice, and live FAA airport delays. Requires 3-letter IATA origin, destination, and departure_date (YYYY-MM-DD). Returns dual-source lowest fare, bag-safe all-in total, calendar savings, buy/wait advice, FAA delay alerts, and destination weather. $0.35/call ($0 on errors). Live fare and disruption audit only; does not book tickets or lock airline inventory.

- **Domain**: Travel Booking Intelligence & Corporate Airfare Auditing
- **Built For**: Travel agents, corporate travel desks, and AI travel assistants auditing true bag-inclusive airfares, buy/wait timing, and FAA ground-stop risks
- **Latency Target**: 4–20s live dual-source flight search × fare calendar × buy/wait advice × FAA NAS × weather
- **Portal Page**: https://api.unitcostlab.com/recipes/flight-fare-true-cost-disruption-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/flight-fare-true-cost-disruption-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/flight-fare-true-cost-disruption-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `origin` | string | yes | 3-letter IATA departure airport code (e.g. "JFK", "SFO", "LAX"). |
| `destination` | string | yes | 3-letter IATA arrival airport code (e.g. "LAX", "ORD", "LHR"). |
| `departure_date` | string | yes | Outbound departure date in YYYY-MM-DD format. |
| `return_date` | string | no | Optional return date in YYYY-MM-DD format (required when trip_type="roundtrip"). |
| `trip_type` | string | no | Flight trip type: "oneway" or "roundtrip" (default "oneway"). |
| `cabin_class` | string | no | Cabin class (default "economy"). |
| `checked_bags` | integer | no | Number of checked bags the traveler needs per leg (default 1). |
| `checked_bag_fee_usd` | number | no | Assumed airline per-bag fee per direction in USD when bags are NOT included in the fare (default 35). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Live Airline Itinerary & Fare Search
- Google Flights Live Fares
- Multi-Date Airfare Calendar
- Historical Airfare Price Advice
- Open-Meteo Weather Forecast

### Official, Public & Analytical Sources

- FAA NAS Live Airport Status XML
- Open-Meteo Direct Weather API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/flight-fare-true-cost-disruption-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"origin":"JFK","destination":"LAX","departure_date":"2027-01-15","trip_type":"oneway","cabin_class":"economy","checked_bags":1}'
```

## Example Input

```json
{
  "origin": "JFK",
  "destination": "LAX",
  "departure_date": "2027-01-15",
  "trip_type": "oneway",
  "cabin_class": "economy",
  "checked_bags": 1
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/flight-fare-true-cost-disruption-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "BOOK_NOW_FAIR_ALL_IN_PRICE",
  "route": "sample_route",
  "summary": "Illustrative sanitized R60 (Flight True Cost & FAA Risk) sample report. Call /v1/recipes/flight-fare-true-cost-disruption-audit for live data.",
  "true_all_in_fare": {
    "lowest_base_fare_usd": 49.99,
    "google_flights_lowest_usd": 49.99,
    "checked_bags_requested": 12,
    "included_checked_bags": 12,
    "bag_fee_double_count_prevented": false,
    "incremental_bag_fees_usd": 49.99,
    "true_all_in_fare_usd": 49.99,
    "lowest_stops": 12,
    "itineraries_sampled": 12
  },
  "calendar_and_price_advice": {
    "cheapest_nearby_date": "2026-12-20",
    "cheapest_nearby_fare_usd": 49.99,
    "potential_date_shift_savings_usd": 49.99,
    "price_advice_action": "sample_price_advice_action",
    "price_advice_confidence": "sample_price_advice_confidence"
  },
  "disruption_and_weather": {
    "faa_origin_delay": "sample_faa_origin_delay",
    "faa_destination_delay": "sample_faa_destination_delay",
    "faa_disruption_detected": false,
    "destination_max_wind_kmh": 15,
    "destination_precip_mm": 15,
    "destination_condition": "sample_destination_condition"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Live Airline Itinerary & Fare Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google Flights Live Fares",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "FAA NAS Live Airport Status XML",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R60",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R60-sample-001"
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
    "name": "audit_flight_fare_true_cost_disruption",
    "arguments": {
      "origin": "JFK",
      "destination": "LAX",
      "departure_date": "2027-01-15",
      "trip_type": "oneway",
      "cabin_class": "economy",
      "checked_bags": 1
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **35 credits** (`$0.35` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
