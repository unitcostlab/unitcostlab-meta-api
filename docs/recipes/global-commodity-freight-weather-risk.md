# R50: Global Freight Hub Weather, Fuel & Tariff Disruption Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/global-commodity-freight-weather-risk` · MCP `assess_freight_hub_weather_tariff_risk` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Open-Meteo Weather Forecast
- AccuWeather Local Conditions
- AAA State Fuel Price Averages

### Official, Public & Analytical Sources

- Open-Meteo Direct Geocoding & Forecast API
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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/global-commodity-freight-weather-risk/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_DISRUPTION_REROUTE_ALERT",
  "hub_city": "Savannah",
  "disruption_risk_0_to_100": 12,
  "summary": "Illustrative sanitized R50 (Freight Weather & Tariff Radar) sample report. Call /v1/recipes/global-commodity-freight-weather-risk for live data.",
  "weather_and_alerts": {
    "open_meteo_max_wind_kmh": 15,
    "open_meteo_precip_sum_mm": 15,
    "accuweather_condition": "sample_accuweather_condition",
    "accuweather_temp_c": 15,
    "nws_active_alerts_count": 12,
    "top_nws_alert": "sample_top_nws_alert"
  },
  "fuel_tariff_and_news": {
    "aaa_state_diesel_usd_gal": 49.99,
    "aaa_national_or_state_regular_usd_gal": 49.99,
    "hts_matched_code": "sample_hts_matched_code",
    "hts_general_rate": "sample_hts_general_rate",
    "gdelt_disruption_articles": 12,
    "top_disruption_headlines": [
      "sample_top_disruption_headlines"
    ]
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Open-Meteo Weather Forecast",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "AccuWeather Local Conditions",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Open-Meteo Direct Geocoding & Forecast API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R50",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R50-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
