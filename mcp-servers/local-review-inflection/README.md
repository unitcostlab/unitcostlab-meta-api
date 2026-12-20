# UnitCostLab — Branch Review Drop & Menu Price Check (Remote MCP Server)

Prioritize branch visits and chain issues using time-stamped reviews against lifetime and prior-window ratings. Check dated receipts against the applicable menu. Read decision.action and affected branch indexes.

- **MCP Tool Name**: `local_review_inflection`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/local-review-inflection`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/local-review-inflection`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/local-review-inflection.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/local-review-inflection`
- **Category**: Market, Pricing & Content Intel (`Local operations`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-local-review-inflection": {
      "url": "https://api.unitcostlab.com/mcp/local-review-inflection",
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
curl -X POST https://api.unitcostlab.com/v1/local-review-inflection \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand":"Harbor","format":"cafes","as_of":"2026-12-20T00:00:00Z","branches":[{"place_id":"east","source_place_id":"east","lifetime_rating":4.6,"lifetime_review_count":1200,"reviews":[{"review_id":"east0","rating":1,"published_at":"2026-12-10T12:00:00Z","issue":"late_service"},{"review_id":"east1","rating":2,"published_at":"2026-12-11T12:00:00Z","issue":"late_service"},{"review_id":"east2","rating":3,"published_at":"2026-12-12T12:00:00Z"},{"review_id":"east3","rating":2,"published_at":"2026-12-13T12:00:00Z","issue":"late_service"},{"review_id":"east4","rating":5,"published_at":"2026-12-14T12:00:00Z"},{"review_id":"east5","rating":3,"published_at":"2026-12-15T12:00:00Z"},{"review_id":"east6","rating":2,"published_at":"2026-12-16T12:00:00Z","issue":"late_service"},{"review_id":"east7","rating":1,"published_at":"2026-12-17T12:00:00Z","issue":"late_service"}]}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/local-review-inflection
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-local-review-inflection
