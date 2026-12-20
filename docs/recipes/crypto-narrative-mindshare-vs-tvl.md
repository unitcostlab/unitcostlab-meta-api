# R47: Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/crypto-narrative-mindshare-vs-tvl` · MCP `detect_crypto_mindshare_tvl_bubble` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when testing whether a crypto token surge is backed by real on-chain TVL and fees or driven by an unsustainable X narrative bubble. Requires protocol slug and x_handle (optional DeFi category). Fuses X mindshare, X sentiment, DefiLlama category & live TVL/fees, and Surf valuation into a 0-100 bubble risk score. $0.50/call ($0 on errors). Not for token unlock cliff schedules, wallet tracing, or smart-contract security audits.

- **Domain**: Crypto Market Structure & Sentiment Divergence
- **Built For**: Crypto hedge funds, token analysts, and digital-asset risk desks
- **Latency Target**: 3–12s live TwitterData Mindshare/Sentiment × DefiLlama × Surf
- **Portal Page**: https://api.unitcostlab.com/recipes/crypto-narrative-mindshare-vs-tvl
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/crypto-narrative-mindshare-vs-tvl`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/crypto-narrative-mindshare-vs-tvl.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `protocol` | string | yes | Crypto/DeFi protocol slug or name (e.g. "aave", "hyperliquid", "pendle", "ethena"). |
| `x_handle` | string | yes | Protocol or founder X (Twitter) handle for TwitterData mindshare and sentiment telemetry (e.g. "aave", "pendle_fi"). |
| `category` | string | no | Optional DeFi sector name (e.g. "Lending", "Derivatives", "Yield", "Liquid Staking") for DefiLlama category share. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `twitter_mindshare` | `twitterdata.io:/analytics/users/mindshare` | Required | `$0.00025` | `default` | TwitterData crypto project social mindshare time-series and category rank share ratio |
| `twitter_user_sentiment` | `twitterdata.io:/analytics/users/sentiment` | Required | `$0.00025` | `default` | TwitterData X/Twitter user bullish/bearish/neutral sentiment distribution by username |
| `defillama_categories` | `defillama:/api/categories` | Required | `$0.0006` | `default` | DefiLlama protocol sector taxonomy and category-level aggregate TVL benchmarks |
| `surf_project_detail` | `surf:/project/detail` | Required | `$0.012` | `default` | Surf crypto/DeFi project profile: token price, market cap, FDV, circulating supply, chains and funding |

## Free Official Feeds & Local Engines

- DefiLlama Public Protocol TVL & 24h Fees API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/crypto-narrative-mindshare-vs-tvl \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"protocol":"aave","x_handle":"aave","category":"Lending"}'
```

## Example Input

```json
{
  "protocol": "aave",
  "x_handle": "aave",
  "category": "Lending"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "detect_crypto_mindshare_tvl_bubble",
    "arguments": {
      "protocol": "aave",
      "x_handle": "aave",
      "category": "Lending"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
