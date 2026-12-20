# UnitCostLab — Hiring Velocity and SEC Form D Funding Signals (Remote MCP Server)

Use when qualifying B2B leads before outreach by hiring velocity, new job openings month over month, or recent US funding. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round.

Check LinkedIn jobs, official hiring boards and SEC Form D sales by domain ($0.20/call).

- **MCP Tool Name**: `hiring_funding_velocity`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/hiring-funding-velocity`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/hiring-funding-velocity`
- **Category**: Trade, Tariffs & Sourcing (`B2B account research`)
- **Pricing**: $0.20 / call (20 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-hiring-funding-velocity": {
      "url": "https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Company website domain only, e.g. cloudflare.com. Used to verify the LinkedIn employer and locate its careers page.
- `linkedin_slug` — Optional public LinkedIn company slug if it differs from the first domain label. The website must match.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/hiring-funding-velocity \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"cloudflare.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/hiring-funding-velocity
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/hiring-funding-velocity.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-hiring-funding-velocity
