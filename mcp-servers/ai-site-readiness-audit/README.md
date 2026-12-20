# UnitCostLab — AI crawler and structured data readiness (Remote MCP Server)

Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD. Supply domain (plus live=true for public probes or an offline snapshot object). Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes. $0.05/call ($0 on errors). Crawlability audit only; no indexing or ranking guarantee.

Audit GPTBot/ClaudeBot robots.txt, llms.txt, redirects, canonicals, sitemap & JSON-LD ($0.05/call).

- **MCP Tool Name**: `ai_site_readiness_audit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/ai-site-readiness-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/ai-site-readiness-audit`
- **Category**: Software, Mobile & Research (`Public website publishing`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `domain` *(required)* — Public HTTPS domain or host to audit (e.g., docs.example.com).
- `live` — Set true to perform live public HTTP/DNS checks; false evaluates supplied offline snapshots only.
- `snapshot` — Caller-supplied offline snapshot object to audit deterministically without live network requests.
- `publish` — One public HTTPS path. Check the access bot and any bots that must remain excluded at every hop. Attach same-host responses in snapshot.pages.
- `bots` — Optional list of AI crawler user-agents to evaluate against robots.txt (e.g., GPTBot, ClaudeBot, PerplexityBot).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/ai-site-readiness-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ai-site-readiness-audit
