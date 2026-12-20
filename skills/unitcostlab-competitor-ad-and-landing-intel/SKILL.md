---
name: unitcostlab-competitor-ad-and-landing-intel
description: "Competitor Live Ad Library & Landing-Page Offer Drift Audit — Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking long-running creatives, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Returns the current ad inventory, creative age, common hooks and verified landing-page mismatches. $0.20/call ($0 on errors). One snapshot cannot prove spend growth. HTTP 503 costs $0."
homepage: https://api.unitcostlab.com/recipes/competitor-ad-and-landing-intel
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel
  openapi_url: https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json
---

# Competitor Live Ad Library & Landing-Page Offer Drift Audit

Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking long-running creatives, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Returns the current ad inventory, creative age, common hooks and verified landing-page mismatches. $0.20/call ($0 on errors). One snapshot cannot prove spend growth. HTTP 503 costs $0.

- **Audience**: Performance marketers, DTC founders, CRO agencies & competitive intel agents
- **Domain**: Paid Media Intelligence & Conversion QA
- **Pricing**: 20 credits (`$0.20` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–7s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/competitor-ad-and-landing-intel
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-competitor-ad-and-landing-intel": {
      "url": "https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_competitor_ads_and_landing`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/competitor-ad-and-landing-intel`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/competitor-ad-and-landing-intel" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"brand_or_domain":"ridge.com","country":"US","platforms":["meta","google"],"verify_landing_pages":true}'
```

### Example Input JSON

```json
{
  "brand_or_domain": "ridge.com",
  "country": "US",
  "platforms": [
    "meta",
    "google"
  ],
  "verify_landing_pages": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
