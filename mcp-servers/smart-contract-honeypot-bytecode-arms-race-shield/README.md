# UnitCostLab — Token Bytecode Proxy-Trap, Dynamic Tax & Honeypot Arms-Race Shield (Remote MCP Server)

Use before swapping into an EVM token to catch honeypots, fake renounced-owner tax controllers, proxy traps, and blocked sells. Requires chain and token_contract_address. Returns bytecode privilege audit, buy/sell tax simulation, non-insider DEX sell ratio, and honeypot veto. $0.45/call ($0 on errors). Smart-contract sell-trap preflight only; not a formal manual code audit.

DEX non-insider sell ratio × bytecode security × live sell simulation veto — $0.45/call.

- **MCP Tool Name**: `audit_token_honeypot_tax_upgrade_trap`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/smart-contract-honeypot-bytecode-arms-race-shield`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/smart-contract-honeypot-bytecode-arms-race-shield.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield`
- **Category**: Software, Mobile & Research (`On-Chain Token Security, Honeypot Detection & Fake Renouncement Forensics`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-smart-contract-honeypot-bytecode-arms-race-shield": {
      "url": "https://api.unitcostlab.com/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `chain` *(required)* — Target blockchain network (ethereum, base, bsc, arbitrum, or tron).
- `token_contract_address` *(required)* — Token smart-contract address (0x EVM address or TRON T-address).
- `deployer_or_insider_addresses` — Optional known deployer/insider wallet addresses to exclude when measuring true retail sell success rate.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/smart-contract-honeypot-bytecode-arms-race-shield \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"chain":"base","token_contract_address":"0xabcdef1234567890abcdef1234567890abcdef12"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/smart-contract-honeypot-bytecode-arms-race-shield
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/smart-contract-honeypot-bytecode-arms-race-shield.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-smart-contract-honeypot-bytecode-arms-race-shield
