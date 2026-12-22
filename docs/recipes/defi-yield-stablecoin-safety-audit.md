# R57: DeFi Yield Decomposition, Stablecoin Depeg, Exploit & Exit-Liquidity Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/defi-yield-stablecoin-safety-audit` · MCP `audit_defi_yield_stablecoin_safety` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before depositing into a DeFi stablecoin or lending pool to split base vs reward APY and enforce depeg, exploit, and exit-liquidity vetoes. Requires protocol_slug (optional stablecoin_symbol, chain, target_allocation_usd). Returns base vs reward APY split, stablecoin peg drift veto, exploit history, RWA backing, and TVL exit-liquidity test. $0.50/call ($0 on errors). On-chain pool underwriting only; vetoes >0.5% depeg, uncompensated hacks, or >5% pool TVL size.

- **Domain**: DeFi Treasury Risk & On-Chain Yield Underwriting
- **Built For**: Crypto treasuries, DAO stewards, and yield funds auditing pool APY quality, peg stability, hack history, and exit liquidity
- **Latency Target**: 4–20s live DeFi pools × borrow markets × stablecoin peg × hack ledger × RWA backing
- **Portal Page**: https://api.unitcostlab.com/recipes/defi-yield-stablecoin-safety-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/defi-yield-stablecoin-safety-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/defi-yield-stablecoin-safety-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `protocol_slug` | string | yes | DeFi protocol slug or name (e.g. "aave-v3", "morpho", "ethena", "spark", "pendle"). |
| `stablecoin_symbol` | string | no | Target deposit or collateral stablecoin symbol to check peg health (default "USDC"). |
| `chain` | string | no | Optional blockchain filter for pool matching (e.g. "Ethereum", "Arbitrum", "Base"). |
| `target_allocation_usd` | number | no | Planned deposit allocation in USD to test exit-liquidity concentration against pool TVL (default 100000). |
| `twitter_handle` | string | no | Optional official protocol X/Twitter handle (without @) to check recent exploit/depeg sentiment. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- DefiLlama DeFi Yield Pools
- DefiLlama Protocol Exploit Registry
- DefiLlama Stablecoin Peg Prices
- DefiLlama DeFi Borrow & Lending Markets
- DefiLlama Tokenized RWA Benchmarks
- Web3 Protocol Overview
- X (Twitter) Account Sentiment

### Official, Public & Analytical Sources

- DefiLlama Public Protocol & Stablecoins API
- Coinbase Public Spot Price API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/defi-yield-stablecoin-safety-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"protocol_slug":"aave-v3","stablecoin_symbol":"USDC","chain":"Ethereum","target_allocation_usd":250000}'
```

## Example Input

```json
{
  "protocol_slug": "aave-v3",
  "stablecoin_symbol": "USDC",
  "chain": "Ethereum",
  "target_allocation_usd": 250000
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/defi-yield-stablecoin-safety-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "INSTITUTIONAL_GRADE_YIELD",
  "protocol_slug": "aave-v3",
  "stablecoin_symbol": "USDC",
  "summary": "Illustrative sanitized R57 (DeFi Yield & Stablecoin Safety) sample report. Call /v1/recipes/defi-yield-stablecoin-safety-audit for live data.",
  "yield_decomposition": {
    "matched_pools_count": 12,
    "best_pool_symbol": "sample_best_pool_symbol",
    "best_pool_chain": "sample_best_pool_chain",
    "pool_tvl_usd": 49.99,
    "total_apy_pct": 24.5,
    "base_apy_pct": 24.5,
    "reward_apy_pct": 24.5,
    "reward_share_of_apy_pct": 24.5,
    "borrow_apy_pct": 24.5
  },
  "liquidity_and_peg_safety": {
    "target_allocation_usd": 49.99,
    "allocation_pct_of_pool_tvl": 24.5,
    "exit_liquidity_trap": false,
    "stablecoin_price_usd": 49.99,
    "stablecoin_depeg_bps": 15,
    "stablecoin_depeg_veto": false,
    "rwa_backing_tvl_usd": 49.99
  },
  "exploit_history_and_sentiment": {
    "matched_hacks_count": 12,
    "total_hacked_usd": 49.99,
    "uncompensated_exploit_detected": false,
    "latest_hack_date": "2026-12-20",
    "twitter_sentiment_label": "sample_twitter_sentiment_label"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "DefiLlama DeFi Yield Pools",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "DefiLlama Protocol Exploit Registry",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "DefiLlama Public Protocol & Stablecoins API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R57",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R57-sample-001"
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
    "name": "audit_defi_yield_stablecoin_safety",
    "arguments": {
      "protocol_slug": "aave-v3",
      "stablecoin_symbol": "USDC",
      "chain": "Ethereum",
      "target_allocation_usd": 250000
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
