---
name: unitcostlab-enterprise-cyber-supplychain-exposure
description: "Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit — Use when auditing third-party vendor external tech stacks, TLS certificate expiry, DNS SPF/DMARC and OSV.dev CVEs. Requires enterprise domain (optional up to 3 npm_packages). Fuses live tech-stack detection, TLS/DNS security checks and OSV.dev advisories into a 0-100 exposure score. $0.55/call ($0 on errors). Not for active penetration testing, port scanning, or private-repo SBOM audits."
homepage: https://api.unitcostlab.com/recipes/enterprise-cyber-supplychain-exposure
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/enterprise-cyber-supplychain-exposure
  openapi_url: https://api.unitcostlab.com/openapi/recipes/enterprise-cyber-supplychain-exposure.json
---

# Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit

Use when auditing third-party vendor external tech stacks, TLS certificate expiry, DNS SPF/DMARC and OSV.dev CVEs. Requires enterprise domain (optional up to 3 npm_packages). Fuses live tech-stack detection, TLS/DNS security checks and OSV.dev advisories into a 0-100 exposure score. $0.55/call ($0 on errors). Not for active penetration testing, port scanning, or private-repo SBOM audits.

- **Audience**: CISOs, TPRM vendor-security analysts, and cyber insurance underwriters
- **Domain**: Third-Party Cyber Risk & Vendor Security
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–18s live Tech Stack × TLS/DNS Security × OSV.dev
- **Live Tool Page**: https://api.unitcostlab.com/recipes/enterprise-cyber-supplychain-exposure
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/enterprise-cyber-supplychain-exposure.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-enterprise-cyber-supplychain-exposure": {
      "url": "https://api.unitcostlab.com/mcp/recipes/enterprise-cyber-supplychain-exposure",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_enterprise_techstack_cve_exposure`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/enterprise-cyber-supplychain-exposure`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/enterprise-cyber-supplychain-exposure" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"cloudflare.com","npm_packages":["react@18.3.1"]}'
```

### Example Input JSON

```json
{
  "domain": "cloudflare.com",
  "npm_packages": [
    "react@18.3.1"
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
