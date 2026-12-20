---
name: unitcostlab-b2b-account-attack-brief
description: "B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2) — Use before outbound enterprise sales or ABM pitches to map a target company tech stack, funding runway, hiring focus and buyer pain. Requires company domain (optional company_name and product_pitch_category). Fuses domain tech-stack detection, Fundable funding, LinkedIn headcount/jobs, G2 reviews and Ahrefs DR into a targeted attack brief. $0.60/call ($0 on errors). Not for KYB supplier sanctions screening or personal lead emails."
homepage: https://api.unitcostlab.com/recipes/b2b-account-attack-brief
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.60"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/b2b-account-attack-brief
  openapi_url: https://api.unitcostlab.com/openapi/recipes/b2b-account-attack-brief.json
---

# B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)

Use before outbound enterprise sales or ABM pitches to map a target company tech stack, funding runway, hiring focus and buyer pain. Requires company domain (optional company_name and product_pitch_category). Fuses domain tech-stack detection, Fundable funding, LinkedIn headcount/jobs, G2 reviews and Ahrefs DR into a targeted attack brief. $0.60/call ($0 on errors). Not for KYB supplier sanctions screening or personal lead emails.

- **Audience**: Enterprise AEs, RevOps teams, B2B growth marketers, and autonomous outbound sales agents
- **Domain**: B2B Revenue Intelligence & ABM Research
- **Pricing**: 60 credits (`$0.60` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–14s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/b2b-account-attack-brief
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/b2b-account-attack-brief.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-b2b-account-attack-brief": {
      "url": "https://api.unitcostlab.com/mcp/recipes/b2b-account-attack-brief",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `build_b2b_account_attack_brief`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/b2b-account-attack-brief`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/b2b-account-attack-brief" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"cloudflare.com","company_name":"Cloudflare","product_pitch_category":"observability"}'
```

### Example Input JSON

```json
{
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "product_pitch_category": "observability"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
