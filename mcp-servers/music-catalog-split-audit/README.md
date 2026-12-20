# UnitCostLab — Music recording identity and artist page audit (Remote MCP Server)

Use before redelivering a track or Spotify/Apple Music artist remapping to reconcile ISRCs, track versions, DDEX receipts, and artist IDs. Supply release master metadata (ISRC, title, artist IDs) and platform listings or Spotify JSON. Returns artist-page mix-ups, split releases, and duplicate-delivery flags to protect streams and royalties. $0.05/call ($0 on errors). No audio fingerprinting or live DSP writes; metadata reconciliation only.

- **MCP Tool Name**: `music_catalog_split_audit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/music-catalog-split-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/music-catalog-split-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/music-catalog-split-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/music-catalog-split-audit`
- **Category**: Market, Pricing & Content Intel (`Music distribution`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `release` *(required)* — Canonical master release metadata object (UPC, artist IDs, tracks with ISRCs and version tags).
- `listings` *(required)* — Platform storefront listings (e.g., Spotify JSON or Apple Music rows) observed live across DSPs.
- `delivery` — Optional distributor DDEX/delivery receipt records showing submitted ISRCs and target artist mappings.
- `submission` — Distributor cutoff and processing lead. Use the source export counts, excluding headers. Requires an approved release ID and the same album or UPC in all three sources.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/music-catalog-split-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-music-catalog-split-audit
