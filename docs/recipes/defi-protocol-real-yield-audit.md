# R25: DeFi Protocol Real Yield vs Token Emission & Mindshare Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/defi-protocol-real-yield-audit` · MCP `audit_defi_protocol_real_yield` · **45 credits (`$0.45`)** · Upstream Cost Cap `$0.0800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before allocating to a DeFi protocol or governance token to audit real protocol revenue vs FDV unlock dilution and social mindshare. Requires protocol slug/name (optional token_symbol, x_handle, chain). Fuses Surf TVL/revenue/tokenomics, DefiLlama emissions and TwitterData mindshare into real-yield %, FDV overhang and a dilution verdict. $0.45/call ($0 on errors). Not for wallet custody, DEX swap routing, or smart-contract bytecode verification.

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
| `x_handle` | string | no | Optional protocol X (Twitter) handle without @ for TwitterData 30-day crypto mindshare lookup. |
| `chain` | string | no | Optional blockchain network filter for Surf DeFi TVL and revenue time-series. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `surf_project_detail` | `surf:/project/detail` | Required | `$0.012` | `default` | Surf crypto/DeFi project profile: token price, market cap, FDV, circulating supply, chains and funding |
| `surf_defi_metrics` | `surf:/project/defi/metrics` | Required | `$0.012` | `default` | Surf historical DeFi protocol time-series (TVL, fees, revenue, volume, active users) by protocol and chain |
| `defillama_emissions` | `defillama:/api/emissions` | Required | `$0.0006` | `default` | DefiLlama protocol token emissions & unlock metadata catalog across DeFi protocols |
| `surf_tokenomics` | `surf:/token/tokenomics` | Optional | `$0.012` | `default` | Surf token unlock schedule time-series with allocation breakdowns and unlocked-supply percentage |
| `twitter_mindshare` | `twitterdata.io:/analytics/users/mindshare` | Optional | `$0.00025` | `default` | TwitterData crypto project social mindshare time-series and category rank share ratio |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
