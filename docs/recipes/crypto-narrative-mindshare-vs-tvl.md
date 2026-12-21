# R47: Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/crypto-narrative-mindshare-vs-tvl` · MCP `detect_crypto_mindshare_tvl_bubble` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when testing whether a crypto token surge is backed by real on-chain TVL and fees or driven by an unsustainable X narrative bubble. Requires protocol slug and x_handle (optional DeFi category). Fuses X mindshare, X sentiment, DefiLlama category & live TVL/fees, and Surf valuation into a 0-100 bubble risk score. $0.50/call ($0 on errors). Not for token unlock cliff schedules, wallet tracing, or smart-contract security audits.

- **Domain**: Crypto Market Structure & Sentiment Divergence
- **Built For**: Crypto hedge funds, token analysts, and digital-asset risk desks
- **Latency Target**: 3–12s live X Mindshare/Sentiment × DefiLlama × Surf
- **Portal Page**: https://api.unitcostlab.com/recipes/crypto-narrative-mindshare-vs-tvl
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/crypto-narrative-mindshare-vs-tvl`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/crypto-narrative-mindshare-vs-tvl.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `protocol` | string | yes | Crypto/DeFi protocol slug or name (e.g. "aave", "hyperliquid", "pendle", "ethena"). |
| `x_handle` | string | yes | Protocol or founder X (Twitter) handle for live mindshare and sentiment telemetry (e.g. "aave", "pendle_fi"). |
| `category` | string | no | Optional DeFi sector name (e.g. "Lending", "Derivatives", "Yield", "Liquid Staking") for DefiLlama category share. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- X (Twitter) Topic Mindshare
- X (Twitter) Account Sentiment
- DefiLlama DeFi Category TVL
- Web3 Protocol Overview
- DeFi Protocol Revenue & TVL Metrics

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/crypto-narrative-mindshare-vs-tvl/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "NARRATIVE_BUBBLE_WARNING",
  "protocol": "aave",
  "x_handle": "aave",
  "bubble_risk_score_0_to_100": 72,
  "summary": "Illustrative sanitized R47 (Crypto Hype vs TVL) sample report. Call /v1/recipes/crypto-narrative-mindshare-vs-tvl for live data.",
  "narrative_signals": {
    "mindshare_latest_pct": 24.5,
    "mindshare_30d_change_pct": 24.5,
    "mindshare_7d_change_pct": 24.5,
    "bullish_sentiment_pct": 24.5,
    "bearish_sentiment_pct": 24.5,
    "net_sentiment_score": 15
  },
  "onchain_fundamentals": {
    "tvl_usd": 49.99,
    "tvl_7d_change_pct": 24.5,
    "fees_24h_usd": 49.99,
    "fees_7d_usd": 49.99,
    "market_cap_usd": 49.99,
    "mcap_to_tvl_ratio": 15,
    "category_matched": "sample_category_matched",
    "category_protocol_count": 12
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "X (Twitter) Topic Mindshare",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "X (Twitter) Account Sentiment",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "DefiLlama Public Protocol TVL & 24h Fees API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R47",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R47-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
