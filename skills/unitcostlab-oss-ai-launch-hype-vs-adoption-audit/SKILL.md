---
name: unitcostlab-oss-ai-launch-hype-vs-adoption-audit
description: "Open-Source & AI DevTool Launch Hype vs Real Adoption & Bus-Factor Audit — Use when vetting an open-source AI or devtool launch to compare GitHub stars and HN buzz against real npm/PyPI downloads, bus factor, and OSV CVEs. Requires github_owner and github_repo (optional npm_package, pypi_package). Returns GitHub releases, top-contributor bus-factor %, monthly npm/PyPI downloads, OSV CVEs, HN/SO hits, and star-farm veto. $0.45/call ($0 on errors). Open-source adoption and engineering risk audit only; does not replace code penetration testing."
homepage: https://api.unitcostlab.com/recipes/oss-ai-launch-hype-vs-adoption-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/oss-ai-launch-hype-vs-adoption-audit.json
---

# Open-Source & AI DevTool Launch Hype vs Real Adoption & Bus-Factor Audit

Use when vetting an open-source AI or devtool launch to compare GitHub stars and HN buzz against real npm/PyPI downloads, bus factor, and OSV CVEs. Requires github_owner and github_repo (optional npm_package, pypi_package). Returns GitHub releases, top-contributor bus-factor %, monthly npm/PyPI downloads, OSV CVEs, HN/SO hits, and star-farm veto. $0.45/call ($0 on errors). Open-source adoption and engineering risk audit only; does not replace code penetration testing.

- **Audience**: DevTools VCs, CTOs, and engineering leads vetting open-source AI/infra launches for star-farming, bus-factor risk, and CVE exposure
- **Domain**: Developer Tools Due Diligence & Open-Source VC Research
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–10s live GitHub releases/contributors × npm/PyPI downloads × OSV CVEs × HN × SO
- **Live Tool Page**: https://api.unitcostlab.com/recipes/oss-ai-launch-hype-vs-adoption-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/oss-ai-launch-hype-vs-adoption-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-oss-ai-launch-hype-vs-adoption-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_oss_ai_launch_hype_vs_adoption`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/oss-ai-launch-hype-vs-adoption-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"github_owner":"colinhacks","github_repo":"zod","npm_package":"zod"}'
```

### Example Input JSON

```json
{
  "github_owner": "colinhacks",
  "github_repo": "zod",
  "npm_package": "zod"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
