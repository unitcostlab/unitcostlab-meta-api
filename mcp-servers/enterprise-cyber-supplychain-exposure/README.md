# UnitCostLab — Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit (Remote MCP Server)

Use when auditing third-party vendor external tech stacks, TLS certificate expiry, DNS SPF/DMARC and OSV.dev CVEs. Requires enterprise domain (optional up to 3 npm_packages). Fuses live tech-stack detection, TLS/DNS security checks and OSV.dev advisories into a 0-100 exposure score. $0.55/call ($0 on errors). Not for active penetration testing, port scanning, or private-repo SBOM audits.

Tech stack × TLS/DNS security × OSV.dev enterprise cyber exposure audit — $0.55/call.

- **MCP Tool Name**: `audit_enterprise_techstack_cve_exposure`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/enterprise-cyber-supplychain-exposure`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/enterprise-cyber-supplychain-exposure`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/enterprise-cyber-supplychain-exposure.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/enterprise-cyber-supplychain-exposure`
- **Category**: Software, Mobile & Research (`Third-Party Cyber Risk & Vendor Security`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-enterprise-cyber-supplychain-exposure": {
      "url": "https://api.unitcostlab.com/mcp/recipes/enterprise-cyber-supplychain-exposure",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Target enterprise external web domain to scan for tech stack, TLS/SSL posture and DNS security records (e.g. "okta.com", "cloudflare.com").
- `npm_packages` — Optional list of up to 3 public npm dependencies (e.g. ["lodash", "next"]) to cross-check live OSV.dev advisories.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/enterprise-cyber-supplychain-exposure \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"cloudflare.com","npm_packages":["react@18.3.1"]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/enterprise-cyber-supplychain-exposure
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/enterprise-cyber-supplychain-exposure.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-enterprise-cyber-supplychain-exposure
