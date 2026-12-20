---
name: unitcostlab-web3-talent-compensation-radar
description: "Web3 & AI Engineering Compensation & Hiring Health Radar — Use when benchmarking Web3 or AI engineering salary bands, remote mix and hiring velocity for a specific startup or protocol. Requires company_slug and role_query (optional github_org, location). Reports Web3.career and Wellfound employer pay separately from Built In market benchmarks. $0.45/call ($0 on errors). Not for broad general-enterprise Glassdoor culture reviews or executive background checks."
homepage: https://api.unitcostlab.com/recipes/web3-talent-compensation-radar
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/web3-talent-compensation-radar
  openapi_url: https://api.unitcostlab.com/openapi/recipes/web3-talent-compensation-radar.json
---

# Web3 & AI Engineering Compensation & Hiring Health Radar

Use when benchmarking Web3 or AI engineering salary bands, remote mix and hiring velocity for a specific startup or protocol. Requires company_slug and role_query (optional github_org, location). Reports Web3.career and Wellfound employer pay separately from Built In market benchmarks. $0.45/call ($0 on errors). Not for broad general-enterprise Glassdoor culture reviews or executive background checks.

- **Audience**: Engineering leaders, technical recruiters, and senior Web3/AI job candidates
- **Domain**: Web3 & AI Technical Talent Intelligence
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–16s live Web3.career × Wellfound × Built In × Surf × GitHub
- **Live Tool Page**: https://api.unitcostlab.com/recipes/web3-talent-compensation-radar
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/web3-talent-compensation-radar.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-web3-talent-compensation-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/web3-talent-compensation-radar",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `scan_web3_talent_comp_radar`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/web3-talent-compensation-radar`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/web3-talent-compensation-radar" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"company_slug":"coinbase","role_query":"Rust Engineer","github_org":"coinbase"}'
```

### Example Input JSON

```json
{
  "company_slug": "coinbase",
  "role_query": "Rust Engineer",
  "github_org": "coinbase"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
