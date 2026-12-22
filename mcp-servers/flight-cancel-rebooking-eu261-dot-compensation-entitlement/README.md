# UnitCostLab — Flight Delay/Cancellation Root-Cause Verification & EU261/DOT Entitlement Checker (Remote MCP Server)

Use when a flight is delayed or canceled to verify METAR weather excuses, calculate EU261/UK261/US DOT cash rights, and find reroutes. Requires flight_number, flight_date, origin_airport_iata, and destination_airport_iata. Returns METAR weather verification, excuse-falsification flag, statutory cash/care entitlement, and reroute flights. $0.45/call ($0 on errors). Compensation & reroute rights verification only; does not file claims or book.

Airport METAR weather proof × EU261/UK261/DOT statutory solver × reroute options — $0.45/call.

- **MCP Tool Name**: `audit_flight_disruption_eu261_dot_compensation_reroute`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement`
- **Category**: Trade, Tariffs & Sourcing (`Air Passenger Rights Verification, Airport METAR Weather Proof & Statutory Claim Sizing`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-flight-cancel-rebooking-eu261-dot-compensation-entitlement": {
      "url": "https://api.unitcostlab.com/mcp/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `flight_number` *(required)* — Airline IATA flight designator (e.g. "BA283", "LH400", "UA901").
- `flight_date` *(required)* — Scheduled departure date in YYYY-MM-DD format (e.g. "2026-12-20").
- `origin_airport_iata` *(required)* — 3-letter IATA origin airport code (e.g. "LHR", "FRA", "JFK").
- `destination_airport_iata` *(required)* — 3-letter IATA destination airport code (e.g. "LAX", "JFK", "CDG").
- `route_jurisdiction` — Applicable passenger rights regime (default AUTO inferred from origin/destination & carrier).
- `actual_arrival_delay_hours` — Optional observed or projected final-destination arrival delay in hours. When omitted, inferred strictly from live schedule/status telemetry (never assumed delayed).
- `flight_cancelled` — Whether the carrier cancelled the flight with <14 days notice (default false).
- `airline_stated_reason` — Optional reason stated by airline gate/email (e.g. "Extraordinary weather conditions").
- `route_distance_km` — Optional great-circle route distance in km (auto-computed for major hubs when omitted).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"flight_number":"BA283","flight_date":"2026-12-20","origin_airport_iata":"LHR","destination_airport_iata":"LAX","route_jurisdiction":"UK261","actual_arrival_delay_hours":4.25,"flight_cancelled":false,"airline_stated_reason":"Extraordinary weather conditions"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-flight-cancel-rebooking-eu261-dot-compensation-entitlement
