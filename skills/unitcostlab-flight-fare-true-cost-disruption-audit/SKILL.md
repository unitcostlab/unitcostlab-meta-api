---
name: unitcostlab-flight-fare-true-cost-disruption-audit
description: "Flight True All-In Fare (Bag-Safe), Calendar Price Advice & FAA Disruption Audit — Use before booking a flight to verify bag-inclusive true fares, nearby cheaper calendar dates, buy-vs-wait advice, and live FAA airport delays. Requires 3-letter IATA origin, destination, and departure_date (YYYY-MM-DD). Returns dual-source lowest fare, bag-safe all-in total, calendar savings, buy/wait advice, FAA delay alerts, and destination weather. $0.35/call ($0 on errors). Live fare and disruption audit only; does not book tickets or lock airline inventory."
homepage: https://api.unitcostlab.com/recipes/flight-fare-true-cost-disruption-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.35"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/flight-fare-true-cost-disruption-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/flight-fare-true-cost-disruption-audit.json
---

# Flight True All-In Fare (Bag-Safe), Calendar Price Advice & FAA Disruption Audit

Use before booking a flight to verify bag-inclusive true fares, nearby cheaper calendar dates, buy-vs-wait advice, and live FAA airport delays. Requires 3-letter IATA origin, destination, and departure_date (YYYY-MM-DD). Returns dual-source lowest fare, bag-safe all-in total, calendar savings, buy/wait advice, FAA delay alerts, and destination weather. $0.35/call ($0 on errors). Live fare and disruption audit only; does not book tickets or lock airline inventory.

- **Audience**: Travel agents, corporate travel desks, and AI travel assistants auditing true bag-inclusive airfares, buy/wait timing, and FAA ground-stop risks
- **Domain**: Travel Booking Intelligence & Corporate Airfare Auditing
- **Pricing**: 35 credits (`$0.35` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–20s live dual-source flight search × fare calendar × buy/wait advice × FAA NAS × weather
- **Live Tool Page**: https://api.unitcostlab.com/recipes/flight-fare-true-cost-disruption-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/flight-fare-true-cost-disruption-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-flight-fare-true-cost-disruption-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/flight-fare-true-cost-disruption-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_flight_fare_true_cost_disruption`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/flight-fare-true-cost-disruption-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/flight-fare-true-cost-disruption-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"origin":"JFK","destination":"LAX","departure_date":"2027-01-15","trip_type":"oneway","cabin_class":"economy","checked_bags":1}'
```

### Example Input JSON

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

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
