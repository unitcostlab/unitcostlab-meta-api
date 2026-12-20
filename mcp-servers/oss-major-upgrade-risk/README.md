# UnitCostLab — Major version upgrade and release evidence (Remote MCP Server)

Isolate new failures and select a compatible patch to retest or pilot from paired Jest, lockfile and npm artifacts. Alternatively screen issue reports against releases or verify on public npm.

- **MCP Tool Name**: `oss_major_upgrade_risk`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/oss-major-upgrade-risk`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/oss-major-upgrade-risk`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/oss-major-upgrade-risk.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/oss-major-upgrade-risk`
- **Category**: DevSecOps, Mobile & RAG (`Software migration`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-oss-major-upgrade-risk": {
      "url": "https://api.unitcostlab.com/mcp/oss-major-upgrade-risk",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/oss-major-upgrade-risk \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"package":"sample-ui","from":"2.1.0","target":"3.0.0","registry":["3.0.0"],"documented_signatures":["legacy store"],"reports":[{"source":"issue-12","signature":"legacy store","affected":">=3 <3.1","fixed":"3.0.1","state":"open","reproduced":true}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/oss-major-upgrade-risk
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-oss-major-upgrade-risk
