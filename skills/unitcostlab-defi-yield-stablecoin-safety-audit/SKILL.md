---
name: unitcostlab-defi-yield-stablecoin-safety-audit
description: "DeFi Yield Decomposition, Stablecoin Depeg, Exploit & Exit-Liquidity Audit — Use before depositing into a DeFi stablecoin or lending pool to split base vs reward APY and enforce depeg, exploit, and exit-liquidity vetoes. Requires protocol_slug (optional stablecoin_symbol, chain, target_allocation_usd). Returns base vs reward APY split, stablecoin peg drift veto, exploit history, RWA backing, and TVL exit-liquidity test. $0.50/call ($0 on errors). On-chain pool underwriting only; vetoes >0.5% depeg, uncompensated hacks, or >5% pool TVL size."
homepage: https://api.unitcostlab.com/recipes/defi-yield-stablecoin-safety-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/defi-yield-stablecoin-safety-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/defi-yield-stablecoin-safety-audit.json
---

# DeFi Yield Decomposition, Stablecoin Depeg, Exploit & Exit-Liquidity Audit

Use before depositing into a DeFi stablecoin or lending pool to split base vs reward APY and enforce depeg, exploit, and exit-liquidity vetoes. Requires protocol_slug (optional stablecoin_symbol, chain, target_allocation_usd). Returns base vs reward APY split, stablecoin peg drift veto, exploit history, RWA backing, and TVL exit-liquidity test. $0.50/call ($0 on errors). On-chain pool underwriting only; vetoes >0.5% depeg, uncompensated hacks, or >5% pool TVL size.

- **Audience**: Crypto treasuries, DAO stewards, and yield funds auditing pool APY quality, peg stability, hack history, and exit liquidity
- **Domain**: DeFi Treasury Risk & On-Chain Yield Underwriting
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–20s live DeFi pools × borrow markets × stablecoin peg × hack ledger × RWA backing
- **Live Tool Page**: https://api.unitcostlab.com/recipes/defi-yield-stablecoin-safety-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/defi-yield-stablecoin-safety-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-defi-yield-stablecoin-safety-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/defi-yield-stablecoin-safety-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_defi_yield_stablecoin_safety`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/defi-yield-stablecoin-safety-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/defi-yield-stablecoin-safety-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"protocol_slug":"aave-v3","stablecoin_symbol":"USDC","chain":"Ethereum","target_allocation_usd":250000}'
```

### Example Input JSON

```json
{
  "protocol_slug": "aave-v3",
  "stablecoin_symbol": "USDC",
  "chain": "Ethereum",
  "target_allocation_usd": 250000
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
