# UnitCostLab — Global Freight Hub Weather, Fuel & Tariff Disruption Radar (Remote MCP Server)

Use when monitoring a port or freight hub for severe weather delays, US diesel spikes, GDELT news and HTS tariffs. Requires hub_city (optional us_state_code, hs_code, commodity_keyword). Fuses Open-Meteo, AccuWeather, AAA diesel, NWS alerts, GDELT news and USITC HTS into a 0-100 risk score. $0.50/call ($0 on errors). Not for live vessel AIS tracking, parcel quotes, or full CN-US Section 301 landed cost.

Open-Meteo × AccuWeather × AAA diesel × NWS × GDELT × USITC freight risk radar — $0.50/call.

- **MCP Tool Name**: `assess_freight_hub_weather_tariff_risk`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/global-commodity-freight-weather-risk`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/global-commodity-freight-weather-risk`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/global-commodity-freight-weather-risk.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/global-commodity-freight-weather-risk`
- **Category**: Trade, Tariffs & Sourcing (`Supply Chain & Logistics Disruption Intelligence`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-global-commodity-freight-weather-risk": {
      "url": "https://api.unitcostlab.com/mcp/recipes/global-commodity-freight-weather-risk",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `hub_city` *(required)* — Port, airport or logistics hub city name for Open-Meteo and AccuWeather forecasts (e.g. "Savannah", "Los Angeles", "Rotterdam").
- `us_state_code` — Optional two-letter US state code (e.g. "GA", "CA", "TX") for live US NWS severe weather alerts and AAA state diesel pricing.
- `hs_code` — Optional 6–10 digit USITC HTS/HS commodity code (e.g. "8507.60.0020") to attach baseline US general tariff rate.
- `commodity_keyword` — Optional commodity or port name for GDELT live disruption news lookup (e.g. "container port strike").
- `forecast_days` — Number of forecast days for Open-Meteo precipitation and wind-gust outlook (1–10, default 5).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/global-commodity-freight-weather-risk \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"hub_city":"Savannah","us_state_code":"GA","hs_code":"8504.40","commodity_keyword":"Savannah port freight delay"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/global-commodity-freight-weather-risk
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/global-commodity-freight-weather-risk.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-global-commodity-freight-weather-risk
