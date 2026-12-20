# UnitCostLab — Incremental place enrichment and duplicate review (Remote MCP Server)

Check up to 2,000 places by source and ID. Gross estimates assume every row would incur a detail fee. Use procurement for up to 1,000 incoming rows to compare actual field coverage, existing skips, free quota and cash before buying.

- **MCP Tool Name**: `place_dedupe_increment`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/place-dedupe-increment`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/place-dedupe-increment`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/place-dedupe-increment.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/place-dedupe-increment`
- **Category**: Market, Pricing & Content Intel (`Local business data`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-place-dedupe-increment": {
      "url": "https://api.unitcostlab.com/mcp/place-dedupe-increment",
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
curl -X POST https://api.unitcostlab.com/v1/place-dedupe-increment \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"baseline":[{"source":"maps","place_id":"p1","title":"Bean","address":"Suite 2, Pine","phone":"+1 555 000 0001","lat":30.25,"lon":-97.7}],"incoming":[{"source":"maps","place_id":"p1","title":"Bean","address":"Suite 2, Pine","phone":"+1 555 000 0001","lat":30.25,"lon":-97.7},{"source":"maps","place_id":"p2"}],"detail_cost_usd":0.09}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/place-dedupe-increment
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-place-dedupe-increment
