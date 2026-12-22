---
name: unitcostlab-smart-contract-honeypot-bytecode-arms-race-shield
description: "Token Bytecode Proxy-Trap, Dynamic Tax & Honeypot Arms-Race Shield — Use before swapping into an EVM token to catch honeypots, fake renounced-owner tax controllers, proxy traps, and blocked sells. Requires chain and token_contract_address. Returns bytecode privilege audit, buy/sell tax simulation, non-insider DEX sell ratio, and honeypot veto. $0.45/call ($0 on errors). Smart-contract sell-trap preflight only; not a formal manual code audit."
homepage: https://api.unitcostlab.com/recipes/smart-contract-honeypot-bytecode-arms-race-shield
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield
  openapi_url: https://api.unitcostlab.com/openapi/recipes/smart-contract-honeypot-bytecode-arms-race-shield.json
---

# Token Bytecode Proxy-Trap, Dynamic Tax & Honeypot Arms-Race Shield

Use before swapping into an EVM token to catch honeypots, fake renounced-owner tax controllers, proxy traps, and blocked sells. Requires chain and token_contract_address. Returns bytecode privilege audit, buy/sell tax simulation, non-insider DEX sell ratio, and honeypot veto. $0.45/call ($0 on errors). Smart-contract sell-trap preflight only; not a formal manual code audit.

- **Audience**: On-chain traders, DeFi trading bots, and security teams screening new tokens for honeypots, external tax controllers, proxy backdoors, and zero retail sell rates
- **Domain**: On-Chain Token Security, Honeypot Detection & Fake Renouncement Forensics
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–14s live DEX retail sell ratio × GoPlus bytecode security × Sourcify × Honeypot sell sim
- **Live Tool Page**: https://api.unitcostlab.com/recipes/smart-contract-honeypot-bytecode-arms-race-shield
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/smart-contract-honeypot-bytecode-arms-race-shield.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-smart-contract-honeypot-bytecode-arms-race-shield": {
      "url": "https://api.unitcostlab.com/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_token_honeypot_tax_upgrade_trap`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/smart-contract-honeypot-bytecode-arms-race-shield" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"chain":"base","token_contract_address":"0xabcdef1234567890abcdef1234567890abcdef12"}'
```

### Example Input JSON

```json
{
  "chain": "base",
  "token_contract_address": "0xabcdef1234567890abcdef1234567890abcdef12"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
