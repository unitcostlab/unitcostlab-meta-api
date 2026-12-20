---
name: unitcostlab-hiring-funding-velocity
description: "Hiring Velocity and SEC Form D Funding Signals — Use when qualifying B2B leads before outreach by hiring velocity, new job openings month over month, or recent US funding. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round."
homepage: https://api.unitcostlab.com/recipes/hiring-funding-velocity
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity
  openapi_url: https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json
---

# Hiring Velocity and SEC Form D Funding Signals

Use when qualifying B2B leads before outreach by hiring velocity, new job openings month over month, or recent US funding. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round.

- **Audience**: Sales, recruiting and investment research teams
- **Domain**: B2B account research
- **Pricing**: 20 credits (`$0.20` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–15s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/hiring-funding-velocity
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-hiring-funding-velocity": {
      "url": "https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `hiring_funding_velocity`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/hiring-funding-velocity`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/hiring-funding-velocity" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"cloudflare.com"}'
```

### Example Input JSON

```json
{
  "domain": "cloudflare.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
