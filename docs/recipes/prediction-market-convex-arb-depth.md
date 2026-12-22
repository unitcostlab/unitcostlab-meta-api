# R66: Prediction Market Cross-Venue No-Arbitrage Convex Hull & CLOB Depth Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/prediction-market-convex-arb-depth` · MCP `audit_prediction_market_convex_arb` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before executing Polymarket–Kalshi arbitrage to walk live CLOB depth, check UMA disputes, and hard-veto resolution traps. Requires query (optional target_stake_usd, kalshi_market_ticker, category). Returns executable net edge in bps, max fill depth, resolution equivalence veto, and tolerance-stack drag. $0.75/call ($0 on errors). Cross-venue arbitrage execution audit only; not forecasting or investment advice.

- **Domain**: Prediction Markets Microstructure & Cross-Venue Arbitrage Verification
- **Built For**: Event-driven quant traders and prediction-market desks auditing Polymarket–Kalshi spreads for real net depth and resolution traps
- **Latency Target**: 4–18s live Polymarket CLOB × Kalshi markets × cross-venue pairs × UMA disputes
- **Portal Page**: https://api.unitcostlab.com/recipes/prediction-market-convex-arb-depth
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/prediction-market-convex-arb-depth`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/prediction-market-convex-arb-depth.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `query` | string | yes | Prediction-market event topic or title keywords to match across Polymarket and Kalshi (e.g. "Fed rate cut", "Bitcoin 100k"). |
| `target_stake_usd` | number | no | Intended capital stake per arbitrage package in USD used to walk live orderbook depth and estimate slippage (default 2500). |
| `polymarket_condition_id` | string | no | Optional exact Polymarket condition_id to pin a specific binary contract. |
| `kalshi_market_ticker` | string | no | Optional exact Kalshi market ticker (e.g. "KXFED-26JUN") to pin the cross-venue leg. |
| `category` | string | no | Optional category filter (e.g. "macro", "crypto", "politics", "sports"). |
| `polymarket_fee_bps` | number | no | Polymarket all-in taker/settlement fee assumption in bps (default 200). |
| `kalshi_fee_bps` | number | no | Kalshi all-in taker/settlement fee assumption in bps (default 150). |
| `include_x_catalyst` | boolean | no | Optional flag to query live X/Twitter chatter around the event for late-breaking settlement risk. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Polymarket–Kalshi Market Pairs
- Polymarket Live CLOB Orderbooks
- Kalshi Regulated Event Markets
- UMA Oracle Resolution Markets
- Polymarket Orderbook & Markets
- X (Twitter) Public Posts

### Official, Public & Analytical Sources

- Deterministic No-Arbitrage Convex Hull (Dutch-Book), CLOB book-walk, and Tolerance Stack kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/prediction-market-convex-arb-depth \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"query":"Fed rate cut","target_stake_usd":2500,"category":"macro"}'
```

## Example Input

```json
{
  "query": "Fed rate cut",
  "target_stake_usd": 2500,
  "category": "macro"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/prediction-market-convex-arb-depth/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "EXECUTABLE_NET_ARBITRAGE",
  "query": "Fed rate cut",
  "target_stake_usd": 49.99,
  "summary": "Illustrative sanitized R66 (Prediction Convex Arb) sample report. Call /v1/recipes/prediction-market-convex-arb-depth for live data.",
  "matched_pair": {
    "polymarket_title": "sample_polymarket_title",
    "kalshi_title": "sample_kalshi_title",
    "kalshi_ticker": "sample_kalshi_ticker",
    "polymarket_yes_ask": 15,
    "kalshi_yes_ask": 15,
    "best_dutch_book_bundle": "sample_best_dutch_book_bundle"
  },
  "resolution_equivalence_gate": {
    "resolution_aligned": false,
    "deadline_diff_days": 15,
    "uma_dispute_active": false,
    "mismatch_reasons": [
      "sample_mismatch_reasons_0"
    ]
  },
  "no_arb_convex_hull": {
    "gross_cost_sum": 15,
    "effective_cost_sum": 15,
    "gross_edge_bps": 15,
    "net_edge_bps": 15,
    "max_executable_stake_usd": 49.99,
    "stake_fill_ratio": 15,
    "executable_arbitrage": false,
    "veto_reasons": [
      "sample_veto_reasons_0"
    ]
  },
  "execution_tolerance_stack": {
    "nominal_edge_bps": 15,
    "worst_case_edge_bps": 15,
    "rss_edge_bps": 15,
    "dominant_drag": "sample_dominant_drag"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Polymarket–Kalshi Market Pairs",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Polymarket Live CLOB Orderbooks",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic No-Arbitrage Convex Hull (Dutch-Book), CLOB book-walk, and Tolerance Stack kernels",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R66",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R66-sample-001"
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
    "name": "audit_prediction_market_convex_arb",
    "arguments": {
      "query": "Fed rate cut",
      "target_stake_usd": 2500,
      "category": "macro"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
