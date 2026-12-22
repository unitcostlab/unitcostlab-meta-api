# UnitCostLab — Flight True All-In Fare (Bag-Safe), Calendar Price Advice & FAA Disruption Audit (Remote MCP Server)

Use before booking a flight to verify bag-inclusive true fares, nearby cheaper calendar dates, buy-vs-wait advice, and live FAA airport delays. Requires 3-letter IATA origin, destination, and departure_date (YYYY-MM-DD). Returns dual-source lowest fare, bag-safe all-in total, calendar savings, buy/wait advice, FAA delay alerts, and destination weather. $0.35/call ($0 on errors). Live fare and disruption audit only; does not book tickets or lock airline inventory.

Dual-source airfare, bag-safe total, calendar savings, buy/wait & FAA delays — $0.35/call.

- **MCP Tool Name**: `audit_flight_fare_true_cost_disruption`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/flight-fare-true-cost-disruption-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/flight-fare-true-cost-disruption-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/flight-fare-true-cost-disruption-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/flight-fare-true-cost-disruption-audit`
- **Category**: Market, Pricing & Business Identity (`Travel Booking Intelligence & Corporate Airfare Auditing`)
- **Pricing**: $0.35 / call (35 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-flight-fare-true-cost-disruption-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/flight-fare-true-cost-disruption-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `origin` *(required)* — 3-letter IATA departure airport code (e.g. "JFK", "SFO", "LAX").
- `destination` *(required)* — 3-letter IATA arrival airport code (e.g. "LAX", "ORD", "LHR").
- `departure_date` *(required)* — Outbound departure date in YYYY-MM-DD format.
- `return_date` — Optional return date in YYYY-MM-DD format (required when trip_type="roundtrip").
- `trip_type` — Flight trip type: "oneway" or "roundtrip" (default "oneway").
- `cabin_class` — Cabin class (default "economy").
- `checked_bags` — Number of checked bags the traveler needs per leg (default 1).
- `checked_bag_fee_usd` — Assumed airline per-bag fee per direction in USD when bags are NOT included in the fare (default 35).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/flight-fare-true-cost-disruption-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"origin":"JFK","destination":"LAX","departure_date":"2027-01-15","trip_type":"oneway","cabin_class":"economy","checked_bags":1}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/flight-fare-true-cost-disruption-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/flight-fare-true-cost-disruption-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-flight-fare-true-cost-disruption-audit
