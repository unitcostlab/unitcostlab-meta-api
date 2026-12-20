# UnitCostLab — DeFi Protocol Real Yield vs Token Emission & Mindshare Audit (Remote MCP Server)

Use before allocating to a DeFi protocol or governance token to audit real protocol revenue vs FDV unlock dilution and social mindshare. Requires protocol slug/name (optional token_symbol, x_handle, chain). Fuses Surf TVL/revenue/tokenomics, DefiLlama emissions and TwitterData mindshare into real-yield %, FDV overhang and a dilution verdict. $0.45/call ($0 on errors). Not for wallet custody, DEX swap routing, or smart-contract bytecode verification.

Surf × DefiLlama × X mindshare DeFi real yield & FDV unlock audit — $0.45/call ($0 on err).

- **MCP Tool Name**: `audit_defi_protocol_real_yield`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/defi-protocol-real-yield-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/defi-protocol-real-yield-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/defi-protocol-real-yield-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/defi-protocol-real-yield-audit`
- **Category**: Software, Mobile & Research (`DeFi Fundamental Research & Tokenomics`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-defi-protocol-real-yield-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/defi-protocol-real-yield-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `protocol` *(required)* — DeFi protocol slug or name (e.g. "aave", "uniswap", "lido", "pendle").
- `token_symbol` — Optional governance token ticker for Surf token-unlock schedule lookup (e.g. "AAVE", "UNI", "ARB").
- `x_handle` — Optional protocol X (Twitter) handle without @ for TwitterData 30-day crypto mindshare lookup.
- `chain` — Optional blockchain network filter for Surf DeFi TVL and revenue time-series.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/defi-protocol-real-yield-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"protocol":"aave","token_symbol":"AAVE","x_handle":"aave"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/defi-protocol-real-yield-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/defi-protocol-real-yield-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-defi-protocol-real-yield-audit
