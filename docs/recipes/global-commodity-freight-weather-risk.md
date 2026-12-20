# R50: Global Freight Hub Weather, Fuel & Tariff Disruption Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/global-commodity-freight-weather-risk` · MCP `assess_freight_hub_weather_tariff_risk` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when monitoring a port or freight hub for severe weather delays, US diesel spikes, GDELT news and HTS tariffs. Requires hub_city (optional us_state_code, hs_code, commodity_keyword). Fuses Open-Meteo, AccuWeather, AAA diesel, NWS alerts, GDELT news and USITC HTS into a 0-100 risk score. $0.50/call ($0 on errors). Not for live vessel AIS tracking, parcel quotes, or full CN-US Section 301 landed cost.

- **Domain**: Supply Chain & Logistics Disruption Intelligence
- **Built For**: Supply-chain planners, freight forwarders, and commodity procurement desks
- **Latency Target**: 4–18s live Open-Meteo × AccuWeather × AAA Diesel × NWS × GDELT × USITC
- **Portal Page**: https://api.unitcostlab.com/recipes/global-commodity-freight-weather-risk
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/global-commodity-freight-weather-risk`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/global-commodity-freight-weather-risk.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `hub_city` | string | yes | Port, airport or logistics hub city name for Open-Meteo and AccuWeather forecasts (e.g. "Savannah", "Los Angeles", "Rotterdam"). |
| `us_state_code` | string | no | Optional two-letter US state code (e.g. "GA", "CA", "TX") for live US NWS severe weather alerts and AAA state diesel pricing. |
| `hs_code` | string | no | Optional 6–10 digit USITC HTS/HS commodity code (e.g. "8507.60.0020") to attach baseline US general tariff rate. |
| `commodity_keyword` | string | no | Optional commodity or port name for GDELT live disruption news lookup (e.g. "container port strike"). |
| `forecast_days` | integer | no | Number of forecast days for Open-Meteo precipitation and wind-gust outlook (1–10, default 5). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `open_meteo_forecast` | `crawl4ai:/open-meteo/forecast` | Required | `$0.00095` | `default` | Open-Meteo multi-day wind, precipitation and severe weather forecast for freight hubs |
| `accuweather_get_weather` | `accuweather:/get_weather` | Required | `$0.05` | `default` | AccuWeather city current conditions and severe weather alerts for logistics hub cross-check |
| `aaa_state_gas_prices` | `aaa-gas-prices:/get_state_gas_prices` | Required | `$0.01` | `default` | AAA all-states fuel and diesel averages for regional US freight lane cost benchmarking |

## Free Official Feeds & Local Engines

- US NWS Active Weather Alerts API
- GDELT Port/Freight News API
- USITC HTSUS Tariff Store

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/global-commodity-freight-weather-risk \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"hub_city":"Savannah","us_state_code":"GA","hs_code":"8504.40","commodity_keyword":"Savannah port freight delay"}'
```

## Example Input

```json
{
  "hub_city": "Savannah",
  "us_state_code": "GA",
  "hs_code": "8504.40",
  "commodity_keyword": "Savannah port freight delay"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "assess_freight_hub_weather_tariff_risk",
    "arguments": {
      "hub_city": "Savannah",
      "us_state_code": "GA",
      "hs_code": "8504.40",
      "commodity_keyword": "Savannah port freight delay"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
