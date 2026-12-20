---
name: unitcostlab-tiktok-viral-sound-product-velocity
description: "TikTok Viral Hashtag & Product Inflection Velocity Tracker — Use when checking if a TikTok product hashtag is accelerating into search demand or plateauing. Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). Fuses TikTok hashtag posts, trending-board rank, Google Trends spillover and creator milestones into a velocity verdict. $0.40/call ($0 on errors). Not for single-creator fake-follower CPM audits or China 1688 factory cost sourcing."
homepage: https://api.unitcostlab.com/recipes/tiktok-viral-sound-product-velocity
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/tiktok-viral-sound-product-velocity
  openapi_url: https://api.unitcostlab.com/openapi/recipes/tiktok-viral-sound-product-velocity.json
---

# TikTok Viral Hashtag & Product Inflection Velocity Tracker

Use when checking if a TikTok product hashtag is accelerating into search demand or plateauing. Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). Fuses TikTok hashtag posts, trending-board rank, Google Trends spillover and creator milestones into a velocity verdict. $0.40/call ($0 on errors). Not for single-creator fake-follower CPM audits or China 1688 factory cost sourcing.

- **Audience**: DTC founders, TikTok Shop merchandisers, and consumer trend analysts
- **Domain**: Social Commerce & Trend Intelligence
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–22s live TikTok hashtag + Trends velocity
- **Live Tool Page**: https://api.unitcostlab.com/recipes/tiktok-viral-sound-product-velocity
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/tiktok-viral-sound-product-velocity.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-tiktok-viral-sound-product-velocity": {
      "url": "https://api.unitcostlab.com/mcp/recipes/tiktok-viral-sound-product-velocity",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `track_tiktok_viral_product_velocity`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/tiktok-viral-sound-product-velocity`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/tiktok-viral-sound-product-velocity" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"hashtag":"ledfacemask","product_keyword":"led face mask","country":"US","time_window":"30d"}'
```

### Example Input JSON

```json
{
  "hashtag": "ledfacemask",
  "product_keyword": "led face mask",
  "country": "US",
  "time_window": "30d"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
