---
name: unitcostlab-restaurant-foot-traffic-acquisition-audit
description: "Restaurant & SMB Foot-Traffic, Menu Pricing & Claimed Revenue Acquisition Audit — Use when vetting a restaurant for acquisition or lease underwriting via Google Maps popular times, Yelp menu prices, and OpenTable demand. Requires restaurant_name and city_state (optional seats, claimed_annual_revenue_usd). Returns hourly traffic occupancy, observed menu price, implied revenue band, inflation veto, Yelp alerts, and area income. $0.55/call ($0 on errors). OSINT sanity check only; returns null revenue if traffic/menu missing."
homepage: https://api.unitcostlab.com/recipes/restaurant-foot-traffic-acquisition-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/restaurant-foot-traffic-acquisition-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/restaurant-foot-traffic-acquisition-audit.json
---

# Restaurant & SMB Foot-Traffic, Menu Pricing & Claimed Revenue Acquisition Audit

Use when vetting a restaurant for acquisition or lease underwriting via Google Maps popular times, Yelp menu prices, and OpenTable demand. Requires restaurant_name and city_state (optional seats, claimed_annual_revenue_usd). Returns hourly traffic occupancy, observed menu price, implied revenue band, inflation veto, Yelp alerts, and area income. $0.55/call ($0 on errors). OSINT sanity check only; returns null revenue if traffic/menu missing.

- **Audience**: SMB buyers, search funds, franchise investors, and retail landlords auditing restaurant foot traffic and broker-claimed revenue
- **Domain**: Local SMB Acquisition Due Diligence & Hospitality Real Estate
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–26s live Google Maps Popular Times × Menu × Yelp alerts × Reviews × Census income
- **Live Tool Page**: https://api.unitcostlab.com/recipes/restaurant-foot-traffic-acquisition-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/restaurant-foot-traffic-acquisition-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-restaurant-foot-traffic-acquisition-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/restaurant-foot-traffic-acquisition-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_restaurant_foot_traffic_acquisition`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/restaurant-foot-traffic-acquisition-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/restaurant-foot-traffic-acquisition-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"restaurant_name":"Balthazar","city_state":"New York, NY","estimated_seats":120}'
```

### Example Input JSON

```json
{
  "restaurant_name": "Balthazar",
  "city_state": "New York, NY",
  "estimated_seats": 120
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
