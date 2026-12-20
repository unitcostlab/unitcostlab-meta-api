---
name: unitcostlab-music-catalog-split-audit
description: "Music recording identity and artist page audit — Use before redelivering a track or Spotify/Apple Music artist remapping to reconcile ISRCs, track versions, DDEX receipts, and artist IDs. Supply release master metadata (ISRC, title, artist IDs) and platform listings or Spotify JSON. Returns artist-page mix-ups, split releases, and duplicate-delivery flags to protect streams and royalties. $0.05/call ($0 on errors). No audio fingerprinting or live DSP writes; metadata reconciliation only."
homepage: https://api.unitcostlab.com/tools/music-catalog-split-audit
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: ecommerce-intel
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/music-catalog-split-audit
  openapi_url: https://api.unitcostlab.com/openapi/music-catalog-split-audit.json
---

# Music recording identity and artist page audit

Use before redelivering a track or Spotify/Apple Music artist remapping to reconcile ISRCs, track versions, DDEX receipts, and artist IDs. Supply release master metadata (ISRC, title, artist IDs) and platform listings or Spotify JSON. Returns artist-page mix-ups, split releases, and duplicate-delivery flags to protect streams and royalties. $0.05/call ($0 on errors). No audio fingerprinting or live DSP writes; metadata reconciliation only.

- **Audience**: Record labels and digital distributors
- **Domain**: Music distribution
- **Pricing**: 5 credits (`$0.05` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/music-catalog-split-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/music-catalog-split-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-music-catalog-split-audit": {
      "url": "https://api.unitcostlab.com/mcp/music-catalog-split-audit",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `music_catalog_split_audit`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/music-catalog-split-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/music-catalog-split-audit" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"release":{"isrc":"USABC2600001","title":"River","version":"Studio","artists":[{"platform":"Stream A","artist_id":"A1"},{"platform":"Stream B","artist_id":"B2"}]},"listings":[{"platform":"Stream A","track_id":"t1","title":"River","version":"Studio","artist_id":"A1","isrc":"USABC2600001"},{"platform":"Stream B","track_id":"t2","title":"River","version":"Live","artist_id":"B4","isrc":"USABC2600001"},{"platform":"Stream B","track_id":"t3","title":"River","version":"Studio","artist_id":"B2"}]}'
```

### Example Input JSON

```json
{
  "release": {
    "isrc": "USABC2600001",
    "title": "River",
    "version": "Studio",
    "artists": [
      {
        "platform": "Stream A",
        "artist_id": "A1"
      },
      {
        "platform": "Stream B",
        "artist_id": "B2"
      }
    ]
  },
  "listings": [
    {
      "platform": "Stream A",
      "track_id": "t1",
      "title": "River",
      "version": "Studio",
      "artist_id": "A1",
      "isrc": "USABC2600001"
    },
    {
      "platform": "Stream B",
      "track_id": "t2",
      "title": "River",
      "version": "Live",
      "artist_id": "B4",
      "isrc": "USABC2600001"
    },
    {
      "platform": "Stream B",
      "track_id": "t3",
      "title": "River",
      "version": "Studio",
      "artist_id": "B2"
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
