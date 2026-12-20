# UnitCostLab — Music recording identity and artist page audit (Remote MCP Server)

Reconcile one master, distributor receipts, Spotify JSON or platform listings before artist remapping or redelivery. No audio or live platform verification.

- **MCP Tool Name**: `music_catalog_split_audit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/music-catalog-split-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/music-catalog-split-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/music-catalog-split-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/music-catalog-split-audit`
- **Category**: Market, Pricing & Content Intel (`Music distribution`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-music-catalog-split-audit": {
      "url": "https://api.unitcostlab.com/mcp/music-catalog-split-audit",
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
curl -X POST https://api.unitcostlab.com/v1/music-catalog-split-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"release":{"isrc":"USABC2600001","title":"River","version":"Studio","artists":[{"platform":"Stream A","artist_id":"A1"},{"platform":"Stream B","artist_id":"B2"}]},"listings":[{"platform":"Stream A","track_id":"t1","title":"River","version":"Studio","artist_id":"A1","isrc":"USABC2600001"},{"platform":"Stream B","track_id":"t2","title":"River","version":"Live","artist_id":"B4","isrc":"USABC2600001"},{"platform":"Stream B","track_id":"t3","title":"River","version":"Studio","artist_id":"B2"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/music-catalog-split-audit
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-music-catalog-split-audit
