# R15: Prediction Market Cross-Venue Arbitrage & Rule Risk Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/prediction-market-alpha-audit` · MCP `audit_prediction_market_alpha` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before placing Polymarket or Kalshi prediction market trades to check cross-venue arbitrage spread, smart-wallet positioning and UMA rule traps. Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. Fuses Surf pair spreads, smart money wallets, BlockRun UMA disputes, Gamma rule text and X chatter into an edge and risk verdict. $0.50/call ($0 on errors). Not for crypto spot token prices, sports betting lines, or trade execution.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `surf_pm_pairs` | `surf:/prediction-market/matching/pairs` | Required | `$0.024` | `default` | Surf cross-venue Polymarket vs Kalshi matched event pairs with live price spread |
| `blockrun_uma_markets` | `blockrun.ai:/api/v1/pm/polymarket/uma/markets` | Required | `$0.0085` | `default` | BlockRun Polymarket UMA optimistic-oracle proposed and disputed resolution queue |
| `surf_polymarket_smart_money` | `surf:/prediction-market/polymarket/smart-money` | Optional | `$0.024` | `default` | Surf Polymarket smart-wallet positioning and conviction direction per market |
| `surf_polymarket_markets` | `surf:/prediction-market/polymarket/markets` | Optional | `$0.024` | `default` | Surf Polymarket outcome details and condition_id lookup by market_slug |
| `x_search_posts` | `scrapecreators:/twitter/search-posts` | Optional | `$0.00188` | `default` | Public X (Twitter) post search with text, views, likes and retweets for live sentiment |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
