# UnitCostLab — DeFi Yield Decomposition, Stablecoin Depeg, Exploit & Exit-Liquidity Audit (Remote MCP Server)

Use before depositing into a DeFi stablecoin or lending pool to split base vs reward APY and enforce depeg, exploit, and exit-liquidity vetoes. Requires protocol_slug (optional stablecoin_symbol, chain, target_allocation_usd). Returns base vs reward APY split, stablecoin peg drift veto, exploit history, RWA backing, and TVL exit-liquidity test. $0.50/call ($0 on errors). On-chain pool underwriting only; vetoes >0.5% depeg, uncompensated hacks, or >5% pool TVL size.

Base vs reward APY, stablecoin depeg veto, exploit ledger & exit liquidity — $0.50/call.

- **MCP Tool Name**: `audit_defi_yield_stablecoin_safety`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/defi-yield-stablecoin-safety-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/defi-yield-stablecoin-safety-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/defi-yield-stablecoin-safety-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/defi-yield-stablecoin-safety-audit`
- **Category**: Software, Mobile & Research (`DeFi Treasury Risk & On-Chain Yield Underwriting`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-defi-yield-stablecoin-safety-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/defi-yield-stablecoin-safety-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `protocol_slug` *(required)* — DeFi protocol slug or name (e.g. "aave-v3", "morpho", "ethena", "spark", "pendle").
- `stablecoin_symbol` — Target deposit or collateral stablecoin symbol to check peg health (default "USDC").
- `chain` — Optional blockchain filter for pool matching (e.g. "Ethereum", "Arbitrum", "Base").
- `target_allocation_usd` — Planned deposit allocation in USD to test exit-liquidity concentration against pool TVL (default 100000).
- `twitter_handle` — Optional official protocol X/Twitter handle (without @) to check recent exploit/depeg sentiment.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/defi-yield-stablecoin-safety-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"protocol_slug":"aave-v3","stablecoin_symbol":"USDC","chain":"Ethereum","target_allocation_usd":250000}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/defi-yield-stablecoin-safety-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/defi-yield-stablecoin-safety-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-defi-yield-stablecoin-safety-audit
