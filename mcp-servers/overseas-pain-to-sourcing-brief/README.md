# UnitCostLab — Overseas buyer feedback to sample requirement (Remote MCP Server)

Check measurable sample tolerances against independent local requests. Flag conflicting feedback, licensing restrictions and scheduled restocks before commissioning a run.

- **MCP Tool Name**: `overseas_pain_to_sourcing_brief`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/overseas-pain-to-sourcing-brief.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/overseas-pain-to-sourcing-brief`
- **Category**: Trade, Tariffs & Sourcing (`Product sourcing`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-overseas-pain-to-sourcing-brief": {
      "url": "https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief",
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
curl -X POST https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product":"9-slot binder","target_market":"US","requirement":"wider pockets","aliases":["sleeve clearance"],"evidence":[{"id":"01","source":"clip-A","market":"US","quote":"Want wider pockets","author":"A"},{"id":"02","source":"clip-B","market":"US","quote":"Need more sleeve clearance","author":"B"}],"title":"Collector binder","detail":"Nine pockets per page","sample_check":{"metric":"净开口宽度","unit":"mm","minimum":68,"observed":65,"procedure":"装入双层卡套，量取每列净开口，满载倒置检查滑落。"}}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-overseas-pain-to-sourcing-brief
