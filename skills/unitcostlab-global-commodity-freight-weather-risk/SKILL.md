---
name: unitcostlab-global-commodity-freight-weather-risk
description: "Global Freight Hub Weather, Fuel & Tariff Disruption Radar — Use when monitoring a port or freight hub for severe weather delays, US diesel spikes, GDELT news and HTS tariffs. Requires hub_city (optional us_state_code, hs_code, commodity_keyword). Fuses Open-Meteo, AccuWeather, AAA diesel, NWS alerts, GDELT news and USITC HTS into a 0-100 risk score. $0.50/call ($0 on errors). Not for live vessel AIS tracking, parcel quotes, or full CN-US Section 301 landed cost."
homepage: https://api.unitcostlab.com/recipes/global-commodity-freight-weather-risk
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/global-commodity-freight-weather-risk
  openapi_url: https://api.unitcostlab.com/openapi/recipes/global-commodity-freight-weather-risk.json
---

# Global Freight Hub Weather, Fuel & Tariff Disruption Radar

Use when monitoring a port or freight hub for severe weather delays, US diesel spikes, GDELT news and HTS tariffs. Requires hub_city (optional us_state_code, hs_code, commodity_keyword). Fuses Open-Meteo, AccuWeather, AAA diesel, NWS alerts, GDELT news and USITC HTS into a 0-100 risk score. $0.50/call ($0 on errors). Not for live vessel AIS tracking, parcel quotes, or full CN-US Section 301 landed cost.

- **Audience**: Supply-chain planners, freight forwarders, and commodity procurement desks
- **Domain**: Supply Chain & Logistics Disruption Intelligence
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s live Open-Meteo × AccuWeather × AAA Diesel × NWS × GDELT × USITC
- **Live Tool Page**: https://api.unitcostlab.com/recipes/global-commodity-freight-weather-risk
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/global-commodity-freight-weather-risk.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-global-commodity-freight-weather-risk": {
      "url": "https://api.unitcostlab.com/mcp/recipes/global-commodity-freight-weather-risk",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `assess_freight_hub_weather_tariff_risk`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/global-commodity-freight-weather-risk`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/global-commodity-freight-weather-risk" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"hub_city":"Savannah","us_state_code":"GA","hs_code":"8504.40","commodity_keyword":"Savannah port freight delay"}'
```

### Example Input JSON

```json
{
  "hub_city": "Savannah",
  "us_state_code": "GA",
  "hs_code": "8504.40",
  "commodity_keyword": "Savannah port freight delay"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
