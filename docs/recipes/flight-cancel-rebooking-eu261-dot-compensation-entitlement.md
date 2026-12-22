# R90: Flight Delay/Cancellation Root-Cause Verification & EU261/DOT Entitlement Checker

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement` · MCP `audit_flight_disruption_eu261_dot_compensation_reroute` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when a flight is delayed or canceled to verify METAR weather excuses, calculate EU261/UK261/US DOT cash rights, and find reroutes. Requires flight_number, flight_date, origin_airport_iata, and destination_airport_iata. Returns METAR weather verification, excuse-falsification flag, statutory cash/care entitlement, and reroute flights. $0.45/call ($0 on errors). Compensation & reroute rights verification only; does not file claims or book.

- **Domain**: Air Passenger Rights Verification, Airport METAR Weather Proof & Statutory Claim Sizing
- **Built For**: Travelers, corporate travel ops, and travel agents verifying airline weather excuses against airport METAR telemetry to claim EU261/UK261/US DOT rights and reroutes
- **Latency Target**: 3–14s live airline route schedule × NOAA Aviation METAR × Open-Meteo × EU261/DOT solver
- **Portal Page**: https://api.unitcostlab.com/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `flight_number` | string | yes | Airline IATA flight designator (e.g. "BA283", "LH400", "UA901"). |
| `flight_date` | string | yes | Scheduled departure date in YYYY-MM-DD format (e.g. "2026-12-20"). |
| `origin_airport_iata` | string | yes | 3-letter IATA origin airport code (e.g. "LHR", "FRA", "JFK"). |
| `destination_airport_iata` | string | yes | 3-letter IATA destination airport code (e.g. "LAX", "JFK", "CDG"). |
| `route_jurisdiction` | string | no | Applicable passenger rights regime (default AUTO inferred from origin/destination & carrier). |
| `actual_arrival_delay_hours` | number | no | Optional observed or projected final-destination arrival delay in hours. When omitted, inferred strictly from live schedule/status telemetry (never assumed delayed). |
| `flight_cancelled` | boolean | no | Whether the carrier cancelled the flight with <14 days notice (default false). |
| `airline_stated_reason` | string | no | Optional reason stated by airline gate/email (e.g. "Extraordinary weather conditions"). |
| `route_distance_km` | integer | no | Optional great-circle route distance in km (auto-computed for major hubs when omitted). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Live Airline Route Flight Schedule
- Open-Meteo Weather Forecast
- Live Airline Itinerary & Fare Search

### Official, Public & Analytical Sources

- NOAA Aviation Weather Center METAR API
- Open-Meteo Direct Weather API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"flight_number":"BA283","flight_date":"2026-12-20","origin_airport_iata":"LHR","destination_airport_iata":"LAX","route_jurisdiction":"UK261","actual_arrival_delay_hours":4.25,"flight_cancelled":false,"airline_stated_reason":"Extraordinary weather conditions"}'
```

## Example Input

```json
{
  "flight_number": "BA283",
  "flight_date": "2026-12-20",
  "origin_airport_iata": "LHR",
  "destination_airport_iata": "LAX",
  "route_jurisdiction": "UK261",
  "actual_arrival_delay_hours": 4.25,
  "flight_cancelled": false,
  "airline_stated_reason": "Extraordinary weather conditions"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement/sample`). Run a live call for real-time market values.

```json
{
  "flight_number": "BA283",
  "flight_date": "2026-12-20",
  "route": "sample_route",
  "applicable_jurisdiction": "EU261",
  "verdict": "CARRIER_CONTROLLABLE_COMPENSATION_DUE",
  "hard_veto_triggered": false,
  "hard_veto_code": "EXTRAORDINARY_WEATHER_EXEMPT_CARE_ONLY",
  "weather_truth_verification": {
    "origin_metar_raw": "sample_origin_metar_raw",
    "destination_metar_raw": "sample_destination_metar_raw",
    "weather_time_aligned_to_flight_date": false,
    "origin_severe_weather_confirmed": false,
    "destination_severe_weather_confirmed": false,
    "airline_claimed_weather_excuse": false,
    "weather_excuse_falsified": false,
    "origin_max_wind_kmh": 15,
    "origin_precip_mm": 15
  },
  "statutory_entitlement": {
    "route_distance_km": 12,
    "arrival_delay_hours": 15,
    "observed_flight_status": "sample_observed_flight_status",
    "flight_cancelled": false,
    "cash_compensation_eligible": false,
    "statutory_cash_amount": 15,
    "statutory_currency": "EUR",
    "duty_of_care_hotel_meals_mandatory": false,
    "automatic_cash_refund_right_if_declining_travel": false,
    "legal_basis_citation": "sample_legal_basis_citation"
  },
  "same_day_reroute_candidates": [
    {
      "flight_number": "BA283",
      "carrier": "sample_carrier",
      "departure_time": "sample_departure_time",
      "estimated_fare_usd": 49.99
    }
  ],
  "claim_evidence_checklist": [
    "sample_claim_evidence_checklist"
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "sources": [
    {
      "source": "Live Airline Route Flight Schedule",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Open-Meteo Weather Forecast",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "NOAA Aviation Weather Center METAR API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R90",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R90-sample-001"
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
    "name": "audit_flight_disruption_eu261_dot_compensation_reroute",
    "arguments": {
      "flight_number": "BA283",
      "flight_date": "2026-12-20",
      "origin_airport_iata": "LHR",
      "destination_airport_iata": "LAX",
      "route_jurisdiction": "UK261",
      "actual_arrival_delay_hours": 4.25,
      "flight_cancelled": false,
      "airline_stated_reason": "Extraordinary weather conditions"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
