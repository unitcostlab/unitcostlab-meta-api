---
name: unitcostlab-youtube-sponsored-ad-saturation
description: "YouTube Category Sponsor Ad Saturation & Audience Conversion Audit — Use when evaluating YouTube category sponsor saturation, transcript ad reads and viewer purchase intent before buying sponsorships. Requires category_query (optional brand_name, video_url, country). Fuses live YouTube search, captions and top comments into sponsor-read counts, buyer-intent rate and fatigue verdict. $0.45/call ($0 on errors). Not for TikTok creator CPM audits or Meta/Google display ad libraries."
homepage: https://api.unitcostlab.com/recipes/youtube-sponsored-ad-saturation
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/youtube-sponsored-ad-saturation
  openapi_url: https://api.unitcostlab.com/openapi/recipes/youtube-sponsored-ad-saturation.json
---

# YouTube Category Sponsor Ad Saturation & Audience Conversion Audit

Use when evaluating YouTube category sponsor saturation, transcript ad reads and viewer purchase intent before buying sponsorships. Requires category_query (optional brand_name, video_url, country). Fuses live YouTube search, captions and top comments into sponsor-read counts, buyer-intent rate and fatigue verdict. $0.45/call ($0 on errors). Not for TikTok creator CPM audits or Meta/Google display ad libraries.

- **Audience**: Influencer media buyers, performance marketers, and sponsorship agencies
- **Domain**: Creator Marketing & Media Buying
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–20s live YouTube search, caption & comment audit
- **Live Tool Page**: https://api.unitcostlab.com/recipes/youtube-sponsored-ad-saturation
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/youtube-sponsored-ad-saturation.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-youtube-sponsored-ad-saturation": {
      "url": "https://api.unitcostlab.com/mcp/recipes/youtube-sponsored-ad-saturation",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_youtube_sponsor_saturation`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/youtube-sponsored-ad-saturation`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/youtube-sponsored-ad-saturation" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"category_query":"best standing desk review 2026","brand_name":"FlexiSpot","country":"US"}'
```

### Example Input JSON

```json
{
  "category_query": "best standing desk review 2026",
  "brand_name": "FlexiSpot",
  "country": "US"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
