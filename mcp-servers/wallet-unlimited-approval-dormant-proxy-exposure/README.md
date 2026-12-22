# UnitCostLab — Treasury Wallet Dormant Unlimited-Approval & Abandoned-Proxy Blast-Radius Audit (Remote MCP Server)

Use when sweeping a DeFi wallet for dormant unlimited ERC-20 approvals to upgradeable proxies, unverified routers, or hacked spenders. Requires wallet_address (optional chain and dormancy_days_threshold). Returns USD blast radius, proxy/unverified/hacked spender flags, prioritized Revoke queue, and drain veto. $0.45/call ($0 on errors). Read-only approval blast-radius audit; never signs or broadcasts transactions.

Wallet balances × ERC-20 approvals × proxy & hack cross-check + Revoke queue — $0.45/call.

- **MCP Tool Name**: `audit_wallet_dormant_unlimited_approval_blast_radius`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/wallet-unlimited-approval-dormant-proxy-exposure`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/wallet-unlimited-approval-dormant-proxy-exposure.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure`
- **Category**: Software, Mobile & Research (`DeFi Treasury Wallet Security, ERC-20 Unlimited Approval Hygiene & Revoke Prioritization`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-wallet-unlimited-approval-dormant-proxy-exposure": {
      "url": "https://api.unitcostlab.com/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `wallet_address` *(required)* — EVM institutional or treasury wallet address to sweep for dormant unlimited token approvals.
- `chain` — Target EVM chain for ERC-20 approval security sweep (default ethereum).
- `dormancy_days_threshold` — Days since approval grant after which an unused unlimited spender is classified as dormant (default 180).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/wallet-unlimited-approval-dormant-proxy-exposure \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"wallet_address":"0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503","chain":"ethereum","dormancy_days_threshold":180}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/wallet-unlimited-approval-dormant-proxy-exposure
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/wallet-unlimited-approval-dormant-proxy-exposure.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-wallet-unlimited-approval-dormant-proxy-exposure
