# UnitCostLab — Open-Source & AI DevTool Launch Hype vs Real Adoption & Bus-Factor Audit (Remote MCP Server)

Use when vetting an open-source AI or devtool launch to compare GitHub stars and HN buzz against real npm/PyPI downloads, bus factor, and OSV CVEs. Requires github_owner and github_repo (optional npm_package, pypi_package). Returns GitHub releases, top-contributor bus-factor %, monthly npm/PyPI downloads, OSV CVEs, HN/SO hits, and star-farm veto. $0.45/call ($0 on errors). Open-source adoption and engineering risk audit only; does not replace code penetration testing.

GitHub releases & bus factor × npm/PyPI downloads × OSV CVEs × HN/SO — $0.45/call.

- **MCP Tool Name**: `audit_oss_ai_launch_hype_vs_adoption`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/oss-ai-launch-hype-vs-adoption-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/oss-ai-launch-hype-vs-adoption-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit`
- **Category**: Software, Mobile & Research (`Developer Tools Due Diligence & Open-Source VC Research`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-oss-ai-launch-hype-vs-adoption-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `github_owner` *(required)* — GitHub repository owner or organization (e.g. "vercel", "langchain-ai", "ollama").
- `github_repo` *(required)* — GitHub repository name (e.g. "ai", "langchain", "ollama").
- `npm_package` — Optional npm package name (e.g. "ai", "zod") to measure real monthly downloads and OSV vulnerabilities.
- `pypi_package` — Optional PyPI package name (e.g. "langchain", "fastapi") to measure real monthly downloads and OSV vulnerabilities.
- `producthunt_url` — Optional Product Hunt launch/profile URL to compare launch hype against package adoption.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/oss-ai-launch-hype-vs-adoption-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"github_owner":"colinhacks","github_repo":"zod","npm_package":"zod"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/oss-ai-launch-hype-vs-adoption-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/oss-ai-launch-hype-vs-adoption-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-oss-ai-launch-hype-vs-adoption-audit
