# R75: Pre-Wire Ocean Container Live Milestone vs Fake/Unloaded B/L Shield

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/container-vessel-milestone-vs-paper-bl-fraud` · MCP `verify_container_live_milestone_vs_bl` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before wiring a balance payment on a Bill of Lading to verify the container actually loaded on the vessel and departed. Requires container_number, origin_port, and destination_port. Runs ISO 6346 check-digit math, live carrier container milestones, origin-port match, and port disruption risk. $0.50/call ($0 on errors). Container milestone and B/L fraud verification only; not customs clearance.

- **Domain**: Trade Finance Pre-Wire Verification & Ocean Freight Fraud Prevention
- **Built For**: Importers, freight forwarders, and trade-finance teams verifying live carrier milestones before releasing 60% balance payments against a scanned Bill of Lading
- **Latency Target**: 3–18s ISO 6346 check-digit × live carrier milestone tracking × destination port weather/disruption
- **Portal Page**: https://api.unitcostlab.com/recipes/container-vessel-milestone-vs-paper-bl-fraud
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/container-vessel-milestone-vs-paper-bl-fraud.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `container_number` | string | yes | 11-character ISO 6346 ocean container number printed on the B/L (e.g. "MSCU1234566"). |
| `origin_port` | string | yes | Claimed UN/LOCODE or port of loading on the B/L (e.g. "CNYTN", "CNSHA", "Yantian"). |
| `destination_port` | string | yes | Destination port UN/LOCODE or city (e.g. "USLAX", "USNYC", "NLRTM"). |
| `carrier` | string | no | Optional ocean carrier name or SCAC code (e.g. "MSC", "Maersk", "COSCO"). |
| `claimed_on_board_status` | boolean | no | Whether the counterparty claims the container is already Loaded on Vessel / Shipped on Board to trigger balance wire (default true). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Ocean Carrier Container Milestone Tracking
- Open-Meteo Weather Forecast
- Semantic Web Research Index

### Official, Public & Analytical Sources

- Deterministic ISO 6346 Check-Digit Mathematical Validator
- Open-Meteo Direct Destination Port Severe Weather API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/container-vessel-milestone-vs-paper-bl-fraud \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"container_number":"MSCU1234566","origin_port":"CNYTN","destination_port":"USLAX"}'
```

## Example Input

```json
{
  "container_number": "MSCU1234566",
  "origin_port": "CNYTN",
  "destination_port": "USLAX"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/container-vessel-milestone-vs-paper-bl-fraud/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "WIRE_RELEASE_HOLD_UNLOADED_BL",
  "container_number": "MSCU1234566",
  "summary": "Illustrative sanitized R75 (Container B/L Fraud Shield) sample report. Call /v1/recipes/container-vessel-milestone-vs-paper-bl-fraud for live data.",
  "iso6346_math_validation": {
    "normalized_number": "sample_normalized_number",
    "format_valid": false,
    "owner_code": "sample_owner_code",
    "expected_check_digit": 12,
    "actual_check_digit": 12,
    "check_digit_valid": false
  },
  "physical_milestone_verification": {
    "detected_carrier": "sample_detected_carrier",
    "returned_container_matched": false,
    "latest_milestone": "sample_latest_milestone",
    "latest_location": "sample_latest_location",
    "vessel_name": "sample_vessel_name",
    "milestones_count": 12,
    "gate_in_observed": false,
    "loaded_on_vessel_observed": false,
    "vessel_departed_observed": false,
    "origin_port_consistent": false,
    "safe_to_release_onboard_wire": false
  },
  "destination_port_risk": {
    "destination_city": "sample_destination_city",
    "max_wind_kmh": 15,
    "precip_mm": 15,
    "weather_condition": "sample_weather_condition",
    "disruption_headlines_found": 12,
    "severe_port_congestion_or_weather_risk": false
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Ocean Carrier Container Milestone Tracking",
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
      "source": "Deterministic ISO 6346 Check-Digit Mathematical Validator",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R75",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R75-sample-001"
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
    "name": "verify_container_live_milestone_vs_bl",
    "arguments": {
      "container_number": "MSCU1234566",
      "origin_port": "CNYTN",
      "destination_port": "USLAX"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
