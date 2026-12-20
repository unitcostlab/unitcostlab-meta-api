---
name: unitcostlab-place-dedupe-increment
description: "Incremental place enrichment and duplicate review — Use before paying for Google Places, Foursquare, or POI detail enrichment when comparing existing database records against up to 2,000 incoming store/place IDs. Supply baseline and incoming place lists plus detail_cost_usd (and optional procurement budget/quota). Returns duplicate IDs, moved branches, avoided API spend, net savings, and break-even skips. $0.04/call ($0 on errors). No live place lookup or scraping; caller-supplied records only."
homepage: https://api.unitcostlab.com/tools/place-dedupe-increment
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: ecommerce-intel
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/place-dedupe-increment
  openapi_url: https://api.unitcostlab.com/openapi/place-dedupe-increment.json
---

# Incremental place enrichment and duplicate review

Use before paying for Google Places, Foursquare, or POI detail enrichment when comparing existing database records against up to 2,000 incoming store/place IDs. Supply baseline and incoming place lists plus detail_cost_usd (and optional procurement budget/quota). Returns duplicate IDs, moved branches, avoided API spend, net savings, and break-even skips. $0.04/call ($0 on errors). No live place lookup or scraping; caller-supplied records only.

- **Audience**: Map data teams and lead researchers
- **Domain**: Local business data
- **Pricing**: 4 credits (`$0.04` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/place-dedupe-increment
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/place-dedupe-increment.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-place-dedupe-increment": {
      "url": "https://api.unitcostlab.com/mcp/place-dedupe-increment",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `place_dedupe_increment`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/place-dedupe-increment`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/place-dedupe-increment" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"baseline":[{"source":"maps","place_id":"p1","title":"Bean","address":"Suite 2, Pine","phone":"+1 555 000 0001","lat":30.25,"lon":-97.7}],"incoming":[{"source":"maps","place_id":"p1","title":"Bean","address":"Suite 2, Pine","phone":"+1 555 000 0001","lat":30.25,"lon":-97.7},{"source":"maps","place_id":"p2"}],"detail_cost_usd":0.09}'
```

### Example Input JSON

```json
{
  "baseline": [
    {
      "source": "maps",
      "place_id": "p1",
      "title": "Bean",
      "address": "Suite 2, Pine",
      "phone": "+1 555 000 0001",
      "lat": 30.25,
      "lon": -97.7
    }
  ],
  "incoming": [
    {
      "source": "maps",
      "place_id": "p1",
      "title": "Bean",
      "address": "Suite 2, Pine",
      "phone": "+1 555 000 0001",
      "lat": 30.25,
      "lon": -97.7
    },
    {
      "source": "maps",
      "place_id": "p2"
    }
  ],
  "detail_cost_usd": 0.09
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
