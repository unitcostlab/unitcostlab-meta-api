---
name: unitcostlab-wallet-unlimited-approval-dormant-proxy-exposure
description: "Treasury Wallet Dormant Unlimited-Approval & Abandoned-Proxy Blast-Radius Audit — Use when sweeping a DeFi wallet for dormant unlimited ERC-20 approvals to upgradeable proxies, unverified routers, or hacked spenders. Requires wallet_address (optional chain and dormancy_days_threshold). Returns USD blast radius, proxy/unverified/hacked spender flags, prioritized Revoke queue, and drain veto. $0.45/call ($0 on errors). Read-only approval blast-radius audit; never signs or broadcasts transactions."
homepage: https://api.unitcostlab.com/recipes/wallet-unlimited-approval-dormant-proxy-exposure
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure
  openapi_url: https://api.unitcostlab.com/openapi/recipes/wallet-unlimited-approval-dormant-proxy-exposure.json
---

# Treasury Wallet Dormant Unlimited-Approval & Abandoned-Proxy Blast-Radius Audit

Use when sweeping a DeFi wallet for dormant unlimited ERC-20 approvals to upgradeable proxies, unverified routers, or hacked spenders. Requires wallet_address (optional chain and dormancy_days_threshold). Returns USD blast radius, proxy/unverified/hacked spender flags, prioritized Revoke queue, and drain veto. $0.45/call ($0 on errors). Read-only approval blast-radius audit; never signs or broadcasts transactions.

- **Audience**: Crypto treasuries, DAO multisig signers, and DeFi funds auditing dormant unlimited approvals to upgradeable proxies, unverified contracts, and hacked protocols
- **Domain**: DeFi Treasury Wallet Security, ERC-20 Unlimited Approval Hygiene & Revoke Prioritization
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–15s live wallet balances × protocol positions × GoPlus ERC-20 approvals × DeFi hacks
- **Live Tool Page**: https://api.unitcostlab.com/recipes/wallet-unlimited-approval-dormant-proxy-exposure
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/wallet-unlimited-approval-dormant-proxy-exposure.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-wallet-unlimited-approval-dormant-proxy-exposure": {
      "url": "https://api.unitcostlab.com/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_wallet_dormant_unlimited_approval_blast_radius`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/wallet-unlimited-approval-dormant-proxy-exposure" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"wallet_address":"0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503","chain":"ethereum","dormancy_days_threshold":180}'
```

### Example Input JSON

```json
{
  "wallet_address": "0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503",
  "chain": "ethereum",
  "dormancy_days_threshold": 180
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
