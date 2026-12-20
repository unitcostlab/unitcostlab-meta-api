# UnitCostLab — Incremental place enrichment and duplicate review (Remote MCP Server)

Use before paying for Google Places, Foursquare, or POI detail enrichment when comparing existing database records against up to 2,000 incoming store/place IDs. Supply baseline and incoming place lists plus detail_cost_usd (and optional procurement budget/quota). Returns duplicate IDs, moved branches, avoided API spend, net savings, and break-even skips. $0.04/call ($0 on errors). No live place lookup or scraping; caller-supplied records only.

- **MCP Tool Name**: `place_dedupe_increment`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/place-dedupe-increment`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/place-dedupe-increment`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/place-dedupe-increment.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/place-dedupe-increment`
- **Category**: Market, Pricing & Content Intel (`Local business data`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `baseline` *(required)* — Existing place records array (or compact pack) already stored in your database with source and place ID.
- `incoming` *(required)* — Incoming candidate place records array (up to 2,000 rows) to deduplicate before paying for detail lookups.
- `detail_cost_usd` *(required)* — Downstream per-place detail/enrichment API lookup cost in USD (e.g., 0.017 for Google Places).
- `refresh_before` — ISO-8601 date cutoff; baseline records older than this date are treated as stale and eligible for refresh.
- `existing_dedupe` — Deduplication already performed upstream: none or source_id (prevents double-counting savings).
- `procurement` — One source and one per-request USD rate for the requested fields. Supply remaining free detail calls. Budget includes this API check.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/place-dedupe-increment.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-place-dedupe-increment
