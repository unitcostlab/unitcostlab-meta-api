---
name: unitcostlab-defi-protocol-real-yield-audit
description: "DeFi Protocol Real Yield vs Token Emission & Mindshare Audit — Use before allocating to a DeFi protocol or governance token to audit real protocol revenue vs FDV unlock dilution and social mindshare. Requires protocol slug/name (optional token_symbol, x_handle, chain). Fuses Surf TVL/revenue/tokenomics, DefiLlama emissions and X mindshare into real-yield %, FDV overhang and a dilution verdict. $0.45/call ($0 on errors). Not for wallet custody, DEX swap routing, or smart-contract bytecode verification."
homepage: https://api.unitcostlab.com/recipes/defi-protocol-real-yield-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/defi-protocol-real-yield-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/defi-protocol-real-yield-audit.json
---

# DeFi Protocol Real Yield vs Token Emission & Mindshare Audit

Use before allocating to a DeFi protocol or governance token to audit real protocol revenue vs FDV unlock dilution and social mindshare. Requires protocol slug/name (optional token_symbol, x_handle, chain). Fuses Surf TVL/revenue/tokenomics, DefiLlama emissions and X mindshare into real-yield %, FDV overhang and a dilution verdict. $0.45/call ($0 on errors). Not for wallet custody, DEX swap routing, or smart-contract bytecode verification.

- **Audience**: Crypto funds, DAO treasuries, DeFi yield allocators, and on-chain analysts
- **Domain**: DeFi Fundamental Research & Tokenomics
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–10s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/defi-protocol-real-yield-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/defi-protocol-real-yield-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-defi-protocol-real-yield-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/defi-protocol-real-yield-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_defi_protocol_real_yield`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/defi-protocol-real-yield-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/defi-protocol-real-yield-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"protocol":"aave","token_symbol":"AAVE","x_handle":"aave"}'
```

### Example Input JSON

```json
{
  "protocol": "aave",
  "token_symbol": "AAVE",
  "x_handle": "aave"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
