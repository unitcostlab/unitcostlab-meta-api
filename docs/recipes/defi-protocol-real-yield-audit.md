# R25: DeFi Protocol Real Yield vs Token Emission & Mindshare Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/defi-protocol-real-yield-audit` · MCP `audit_defi_protocol_real_yield` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before allocating to a DeFi protocol or governance token to audit real protocol revenue vs FDV unlock dilution and social mindshare. Requires protocol slug/name (optional token_symbol, x_handle, chain). Fuses Surf TVL/revenue/tokenomics, DefiLlama emissions and X mindshare into real-yield %, FDV overhang and a dilution verdict. $0.45/call ($0 on errors). Not for wallet custody, DEX swap routing, or smart-contract bytecode verification.

- **Domain**: DeFi Fundamental Research & Tokenomics
- **Built For**: Crypto funds, DAO treasuries, DeFi yield allocators, and on-chain analysts
- **Latency Target**: 3–10s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/defi-protocol-real-yield-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/defi-protocol-real-yield-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/defi-protocol-real-yield-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `protocol` | string | yes | DeFi protocol slug or name (e.g. "aave", "uniswap", "lido", "pendle"). |
| `token_symbol` | string | no | Optional governance token ticker for Surf token-unlock schedule lookup (e.g. "AAVE", "UNI", "ARB"). |
| `x_handle` | string | no | Optional protocol X (Twitter) handle without @ for 30-day crypto mindshare lookup. |
| `chain` | string | no | Optional blockchain network filter for Surf DeFi TVL and revenue time-series. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Web3 Protocol Overview
- DeFi Protocol Revenue & TVL Metrics
- DefiLlama Token Unlock & Emissions
- Token Supply & Distribution Metrics
- X (Twitter) Topic Mindshare

### Official, Public & Analytical Sources

- DefiLlama public TVL & protocol fees API
- Deterministic real-yield vs FDV overhang engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/defi-protocol-real-yield-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"protocol":"aave","token_symbol":"AAVE","x_handle":"aave"}'
```

## Example Input

```json
{
  "protocol": "aave",
  "token_symbol": "AAVE",
  "x_handle": "aave"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/defi-protocol-real-yield-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "SUSTAINABLE_REAL_YIELD",
  "protocol": "aave",
  "summary": "Illustrative sanitized R25 (DeFi Real Yield Audit) sample report. Call /v1/recipes/defi-protocol-real-yield-audit for live data.",
  "fundamentals": {
    "tvl_usd": 49.99,
    "annualized_revenue_usd": 49.99,
    "market_cap_usd": 49.99,
    "fdv_usd": 49.99,
    "fdv_to_mcap_ratio": 15,
    "real_yield_revenue_to_mcap_pct": 24.5,
    "revenue_to_tvl_pct": 24.5
  },
  "tokenomics_and_mindshare": {
    "unlocked_supply_pct": 24.5,
    "emissions_tracked": false,
    "mindshare_latest_pct": 24.5,
    "mindshare_30d_change_pct": 24.5
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Web3 Protocol Overview",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "DeFi Protocol Revenue & TVL Metrics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "DefiLlama public TVL & protocol fees API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R25",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R25-sample-001"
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
    "name": "audit_defi_protocol_real_yield",
    "arguments": {
      "protocol": "aave",
      "token_symbol": "AAVE",
      "x_handle": "aave"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
