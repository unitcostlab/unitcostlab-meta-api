---
name: unitcostlab-flight-cancel-rebooking-eu261-dot-compensation-entitlement
description: "Flight Delay/Cancellation Root-Cause Verification & EU261/DOT Entitlement Checker — Use when a flight is delayed or canceled to verify METAR weather excuses, calculate EU261/UK261/US DOT cash rights, and find reroutes. Requires flight_number, flight_date, origin_airport_iata, and destination_airport_iata. Returns METAR weather verification, excuse-falsification flag, statutory cash/care entitlement, and reroute flights. $0.45/call ($0 on errors). Compensation & reroute rights verification only; does not file claims or book."
homepage: https://api.unitcostlab.com/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement
  openapi_url: https://api.unitcostlab.com/openapi/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement.json
---

# Flight Delay/Cancellation Root-Cause Verification & EU261/DOT Entitlement Checker

Use when a flight is delayed or canceled to verify METAR weather excuses, calculate EU261/UK261/US DOT cash rights, and find reroutes. Requires flight_number, flight_date, origin_airport_iata, and destination_airport_iata. Returns METAR weather verification, excuse-falsification flag, statutory cash/care entitlement, and reroute flights. $0.45/call ($0 on errors). Compensation & reroute rights verification only; does not file claims or book.

- **Audience**: Travelers, corporate travel ops, and travel agents verifying airline weather excuses against airport METAR telemetry to claim EU261/UK261/US DOT rights and reroutes
- **Domain**: Air Passenger Rights Verification, Airport METAR Weather Proof & Statutory Claim Sizing
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–14s live airline route schedule × NOAA Aviation METAR × Open-Meteo × EU261/DOT solver
- **Live Tool Page**: https://api.unitcostlab.com/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-flight-cancel-rebooking-eu261-dot-compensation-entitlement": {
      "url": "https://api.unitcostlab.com/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_flight_disruption_eu261_dot_compensation_reroute`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"flight_number":"BA283","flight_date":"2026-12-20","origin_airport_iata":"LHR","destination_airport_iata":"LAX","route_jurisdiction":"UK261","actual_arrival_delay_hours":4.25,"flight_cancelled":false,"airline_stated_reason":"Extraordinary weather conditions"}'
```

### Example Input JSON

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

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
