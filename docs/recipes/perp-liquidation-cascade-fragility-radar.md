# R64: Perpetual Futures Liquidation Cascade & Market Fragility Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/perp-liquidation-cascade-fragility-radar` · MCP `audit_perp_liquidation_cascade_fragility` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before sizing perpetual futures leverage to detect funding CUSUM drift, critical slowing down, thin orderbooks, and venue fragility. Requires symbol (optional quote_asset, primary_exchange, time_range). Returns fragility state, orderbook depth vs liquidations, funding CUSUM/AR(1) drift, and venue Hill diversity. $0.85/call ($0 on errors). Structural leverage fragility only; never issues directional calls or trade advice.

- **Domain**: Crypto Derivatives Market Microstructure & Structural Risk
- **Built For**: Crypto risk desks, perp traders, and DeFi treasury managers auditing liquidation cascade fragility before adding leverage
- **Latency Target**: 4–18s live exchange orderbook × funding history × liquidation venues × DeFi derivatives
- **Portal Page**: https://api.unitcostlab.com/recipes/perp-liquidation-cascade-fragility-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/perp-liquidation-cascade-fragility-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/perp-liquidation-cascade-fragility-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `symbol` | string | yes | Base crypto asset symbol for perpetual futures audit (e.g. "BTC", "ETH", "SOL", "HYPE"). |
| `quote_asset` | string | no | Quote asset for the perpetual pair (default "USDT"). |
| `primary_exchange` | string | no | Primary derivatives exchange to query for orderbook depth, funding history, and liquidation series. |
| `time_range` | string | no | Lookback window for cross-exchange liquidation breakdown (default "24h"). |
| `token_contract_address` | string | no | Optional EVM 0x or Solana base58 token contract address to inspect top-holder concentration. |
| `token_chain` | string | no | Optional blockchain network paired with token_contract_address for holder concentration. |
| `x_handle` | string | no | Optional project X/Twitter handle to cross-check social mindshare crowding. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Perpetual & Spot Exchange Orderbook Depth
- Perpetual Exchange Funding Rate History
- Cross-Exchange Futures Liquidation Feed
- Time-Series Futures Liquidation Feed
- DefiLlama Perpetual Funding Rates
- DefiLlama Derivatives Volume Overview
- On-Chain Token Holder Concentration
- X (Twitter) Topic Mindshare

### Official, Public & Analytical Sources

- Deterministic CUSUM drift, Critical Slowing Down AR(1)/variance, and Hill venue diversity kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/perp-liquidation-cascade-fragility-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"symbol":"BTC","quote_asset":"USDT","primary_exchange":"binance","time_range":"24h"}'
```

## Example Input

```json
{
  "symbol": "BTC",
  "quote_asset": "USDT",
  "primary_exchange": "binance",
  "time_range": "24h"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/perp-liquidation-cascade-fragility-radar/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "CASCADE_CRITICAL_FRAGILITY",
  "symbol": "BTC",
  "pair": "sample_pair",
  "primary_exchange": "binance",
  "summary": "Illustrative sanitized R64 (Perp Cascade Fragility) sample report. Call /v1/recipes/perp-liquidation-cascade-fragility-radar for live data.",
  "orderbook_liquidity": {
    "mid_price_usd": 49.99,
    "bid_depth_top20_usd": 49.99,
    "ask_depth_top20_usd": 49.99,
    "min_side_depth_usd": 49.99,
    "book_imbalance_ratio": 15,
    "liquidation_to_depth_ratio": 15
  },
  "drift_and_phase_transition": {
    "latest_funding_rate_bps": 24.5,
    "funding_samples": 12,
    "funding_cusum_triggered": false,
    "funding_cusum_direction": "UPWARD",
    "funding_cusum_normalized_peak": 15,
    "slowing_down_detected": false,
    "recent_ar1": 15,
    "variance_ratio": 15,
    "recovery_slowdown_ratio": 15
  },
  "liquidation_and_venue_concentration": {
    "total_liquidations_window_usd": 49.99,
    "long_liquidations_usd": 49.99,
    "short_liquidations_usd": 49.99,
    "dominant_side": "LONGS",
    "venues_observed": 12,
    "effective_venues_d1": 15,
    "hhi_0_to_1": 15,
    "top_venue_name": "sample_top_venue_name",
    "top_venue_share_pct": 24.5,
    "concentration_band": "CRITICAL_SINGLE_POINT"
  },
  "onchain_and_defi_context": {
    "defi_perp_median_funding_bps": 15,
    "defi_derivatives_24h_vol_usd": 49.99,
    "top10_holder_share_pct": 24.5,
    "social_mindshare_pct": 24.5
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Perpetual & Spot Exchange Orderbook Depth",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Perpetual Exchange Funding Rate History",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic CUSUM drift, Critical Slowing Down AR(1)/variance, and Hill venue diversity kernels",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R64",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R64-sample-001"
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
    "name": "audit_perp_liquidation_cascade_fragility",
    "arguments": {
      "symbol": "BTC",
      "quote_asset": "USDT",
      "primary_exchange": "binance",
      "time_range": "24h"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
