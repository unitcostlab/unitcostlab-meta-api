# R55: US Earnings Options Implied vs Realized Move & Short Squeeze Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-earnings-options-squeeze-radar` · MCP `audit_us_earnings_options_squeeze` · **79 credits (`$0.79`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before US stock earnings to compare ATM options implied move against historical post-earnings swings and measure short-squeeze pressure. Requires ticker (optional include_reddit_sentiment). Returns ATM implied move, split-safe realized earnings moves, IV/realized ratio, EPS beat rate, short float %, and squeeze tier. $0.79/call ($0 on errors). Market positioning analytics only; rejects >25% illiquid ATM spreads and excludes split artifacts.

- **Domain**: US Equities Derivatives & Event-Driven Research
- **Built For**: Options traders, event-driven hedge funds, and equity analysts pricing earnings straddles and short-squeeze risk
- **Latency Target**: 4–15s live options chain × 2y OHLCV × earnings history × short interest × 13F ownership
- **Portal Page**: https://api.unitcostlab.com/recipes/us-earnings-options-squeeze-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-earnings-options-squeeze-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-earnings-options-squeeze-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US listed equity ticker symbol (e.g. "NVDA", "TSLA", "GME", "AMD"). |
| `include_reddit_sentiment` | boolean | no | Include recent Reddit retail-options chatter alongside institutional/short data (default true). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Nasdaq Live Option Chain
- MarketBeat Earnings & Consensus
- Yahoo Finance Historical Prices
- Yahoo Finance Options Chain
- Nasdaq Bi-Monthly Short Interest
- MarketBeat Short Interest Metrics
- Nasdaq Institutional Holdings
- Reddit Discussions

### Official, Public & Analytical Sources

- SEC EDGAR Submissions

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-earnings-options-squeeze-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"NVDA","include_reddit_sentiment":true}'
```

## Example Input

```json
{
  "ticker": "NVDA",
  "include_reddit_sentiment": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-earnings-options-squeeze-radar/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "IV_OVERPRICED_SELL_VOL_EDGE",
  "ticker": "NVDA",
  "summary": "Illustrative sanitized R55 (Earnings Options & Squeeze Radar) sample report. Call /v1/recipes/us-earnings-options-squeeze-radar for live data.",
  "implied_vs_realized_vol": {
    "spot_price_usd": 49.99,
    "selected_expiry_date": "2026-12-20",
    "atm_strike_usd": 49.99,
    "atm_bid_ask_spread_pct": 24.5,
    "implied_move_rejected_illiquid": false,
    "implied_move_pct": 24.5,
    "historical_avg_earnings_move_pct": 24.5,
    "historical_earnings_sampled": 12,
    "excluded_split_artifact_days": 12,
    "iv_to_realized_ratio": 15,
    "options_source_used": "primary_chain"
  },
  "earnings_track_record": {
    "quarters_sampled": 12,
    "eps_beat_rate_pct": 24.5,
    "avg_eps_surprise_pct": 24.5
  },
  "short_squeeze_and_ownership": {
    "short_interest_shares": 15,
    "short_percent_of_float": 15,
    "days_to_cover": 15,
    "institutional_ownership_pct": 24.5,
    "top_institutions_sampled": 12,
    "reddit_mentions_30d": 12,
    "squeeze_pressure_tier": "HIGH"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Nasdaq Live Option Chain",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "MarketBeat Earnings & Consensus",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR Submissions",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R55",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R55-sample-001"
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
    "name": "audit_us_earnings_options_squeeze",
    "arguments": {
      "ticker": "NVDA",
      "include_reddit_sentiment": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **79 credits** (`$0.79` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
