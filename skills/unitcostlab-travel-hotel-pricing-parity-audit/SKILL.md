---
name: unitcostlab-travel-hotel-pricing-parity-audit
description: "Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit — Use when comparing live hotel/STR nightly rates across Google Hotels, Booking and Airbnb plus guest complaint risks. Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). Fuses live Google Hotels, Booking, Airbnb and Google Maps reviews into cheapest channel, OTA spread % and complaint risk. $0.35/call ($0 on errors). Not for US residential real-estate STR vs LTR investment underwriting."
homepage: https://api.unitcostlab.com/recipes/travel-hotel-pricing-parity-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.35"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/travel-hotel-pricing-parity-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/travel-hotel-pricing-parity-audit.json
---

# Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit

Use when comparing live hotel/STR nightly rates across Google Hotels, Booking and Airbnb plus guest complaint risks. Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). Fuses live Google Hotels, Booking, Airbnb and Google Maps reviews into cheapest channel, OTA spread % and complaint risk. $0.35/call ($0 on errors). Not for US residential real-estate STR vs LTR investment underwriting.

- **Audience**: Corporate travel managers, hospitality revenue teams, and AI booking agents
- **Domain**: Travel & Hospitality Revenue Intel
- **Pricing**: 35 credits (`$0.35` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–18s live Google Hotels × Booking × Airbnb parity audit
- **Live Tool Page**: https://api.unitcostlab.com/recipes/travel-hotel-pricing-parity-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/travel-hotel-pricing-parity-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-travel-hotel-pricing-parity-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/travel-hotel-pricing-parity-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_hotel_ota_pricing_and_risks`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/travel-hotel-pricing-parity-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/travel-hotel-pricing-parity-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"destination_or_hotel":"Downtown Austin TX","check_in":"2027-02-10","check_out":"2027-02-13","adults":2}'
```

### Example Input JSON

```json
{
  "destination_or_hotel": "Downtown Austin TX",
  "check_in": "2027-02-10",
  "check_out": "2027-02-13",
  "adults": 2
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
