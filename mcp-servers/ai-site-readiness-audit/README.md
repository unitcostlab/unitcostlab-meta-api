# UnitCostLab — AI crawler and structured data readiness (Remote MCP Server)

Audit root access and gate one HTTPS publication path across redirects, robots, headers, canonical, sitemap and optional rendered HTML. No indexing guarantee.

- **MCP Tool Name**: `ai_site_readiness_audit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/ai-site-readiness-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/ai-site-readiness-audit`
- **Category**: DevSecOps, Mobile & RAG (`Public website publishing`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-ai-site-readiness-audit": {
      "url": "https://api.unitcostlab.com/mcp/ai-site-readiness-audit",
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
curl -X POST https://api.unitcostlab.com/v1/ai-site-readiness-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"example.com","snapshot":{"dns_public":true,"rdap":"OK","robots":{"status":200,"body":"User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /"},"llms":{"status":200,"body":"# Example\n## Docs\n- [Help](https://example.com/help)"},"home":{"status":200,"body":"<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Organization\"}</script>"},"sitemap":{"status":404,"body":""}}}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/ai-site-readiness-audit
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ai-site-readiness-audit
