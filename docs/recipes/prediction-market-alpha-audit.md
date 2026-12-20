# R15: Prediction Market Cross-Venue Arbitrage & Rule Risk Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/prediction-market-alpha-audit` · MCP `audit_prediction_market_alpha` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before Polymarket or Kalshi trades to check cross-venue spread, smart-wallet flow and UMA rule traps. Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. Fuses Surf pair spreads, smart money wallets, UMA oracle disputes, Gamma rule text and X chatter into an edge and risk verdict. $0.50/call ($0 on errors). Not for crypto spot token prices, sports betting lines, or trade execution.

- **Domain**: Prediction Markets & Event Trading
- **Built For**: Event traders, market makers, x402 trading agents, and quantitative analysts
- **Latency Target**: 3–10s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/prediction-market-alpha-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/prediction-market-alpha-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/prediction-market-alpha-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `market_slug` | string | no | Optional Polymarket market slug (e.g. "fed-rate-cut-in-march-2026") for exact market & resolution rule lookup. |
| `polymarket_condition_id` | string | no | Optional Polymarket condition_id for exact Polymarket-Kalshi pair and smart-wallet positioning lookup. |
| `kalshi_market_ticker` | string | no | Optional Kalshi market ticker for cross-venue spread matching. |
| `category` | string | no | Optional prediction market category to scan highest-spread active cross-venue pairs. |
| `query` | string | no | Optional event keyword for live X (Twitter) ground-truth chatter and UMA dispute matching. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Polymarket–Kalshi Market Pairs
- UMA Oracle Resolution Markets
- Polymarket On-Chain Wallet Activity
- Polymarket Orderbook & Markets
- X (Twitter) Public Posts

### Official, Public & Analytical Sources

- Polymarket Gamma public API (resolution criteria text)
- Deterministic resolution-trap rule linter

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/prediction-market-alpha-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"category":"economics","query":"Fed interest rate cut"}'
```

## Example Input

```json
{
  "category": "economics",
  "query": "Fed interest rate cut"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/prediction-market-alpha-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ARBITRAGE_AND_SMART_ALIGNED",
  "subject": "Fed Rate Cut Next FOMC Meeting",
  "summary": "Sanitized illustrative sample: Polymarket ($0.58) vs Kalshi ($0.64) shows 6.0% gross / 4.0% net spread after 2% fees with smart-money net buying and zero active UMA disputes.",
  "cross_venue_arbitrage": {
    "matched_pairs_count": 3,
    "best_spread_pct": 6,
    "net_spread_after_2pct_fee_pct": 4,
    "top_pair_title": "Federal Reserve cuts rates by 25 bps at next FOMC meeting",
    "polymarket_price": 0.58,
    "kalshi_price": 0.64
  },
  "smart_money": {
    "markets_tracked": 5,
    "net_direction": "BULLISH_YES",
    "smart_wallets_involved": 18,
    "smart_buy_usd": 284500,
    "smart_sell_usd": 61200
  },
  "resolution_audit": {
    "uma_disputes_matched": 0,
    "rule_risk_flags": [],
    "x_posts_sampled": 24
  },
  "limitations": [
    "Illustrative sanitized sample output. Run a live call for real-time order-book spreads."
  ],
  "sources": [
    {
      "source": "Polymarket–Kalshi Market Pairs",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "UMA Oracle Resolution Markets",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Polymarket Gamma public API (resolution criteria text)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R15",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 3,
    "sources_total": 3,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R15-sample-001"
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
    "name": "audit_prediction_market_alpha",
    "arguments": {
      "category": "economics",
      "query": "Fed interest rate cut"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
