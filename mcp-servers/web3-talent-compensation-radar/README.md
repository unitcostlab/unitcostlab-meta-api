# UnitCostLab — Web3 & AI Engineering Compensation & Hiring Health Radar (Remote MCP Server)

Use when benchmarking Web3 or AI engineering salary bands, remote mix and hiring velocity for a specific startup or protocol. Requires company_slug and role_query (optional github_org, location). Fuses Web3.career, Wellfound, Built In salary bands, Surf funding and GitHub repos into P25/median/P75 pay and hiring verdict. $0.45/call ($0 on errors). Not for broad general-enterprise Glassdoor culture reviews or executive background checks.

Web3.career × Wellfound × Built In × Surf × GitHub engineering comp radar — $0.45/call.

- **MCP Tool Name**: `scan_web3_talent_comp_radar`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/web3-talent-compensation-radar`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/web3-talent-compensation-radar`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/web3-talent-compensation-radar.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/web3-talent-compensation-radar`
- **Category**: Software, Mobile & Research (`Web3 & AI Technical Talent Intelligence`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-web3-talent-compensation-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/web3-talent-compensation-radar",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `company_slug` *(required)* — Company URL slug for Web3.career and Wellfound job boards (e.g. "coinbase", "uniswap", "anthropic").
- `role_query` *(required)* — Target engineering or protocol role keyword for Built In US salary benchmarking (e.g. "Solidity Engineer", "Rust Systems Engineer").
- `github_org` — Optional public GitHub organization slug to cross-check live open-source repository velocity.
- `location` — Optional US city filter for Built In job search (e.g. "New York", "San Francisco").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/web3-talent-compensation-radar \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"company_slug":"coinbase","role_query":"Rust Engineer","github_org":"coinbase"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/web3-talent-compensation-radar
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/web3-talent-compensation-radar.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-web3-talent-compensation-radar
