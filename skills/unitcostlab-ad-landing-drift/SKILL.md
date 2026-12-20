---
name: unitcostlab-ad-landing-drift
description: "Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor — Decide whether to pause a paid ad, fix a claim, or verify missing evidence. Compare price and currency, discount conditions, coupon visibility, free-shipping minimums, expiry and stock against a public landing page or snapshot. Set target_sku for variants. Distinguishes JSON-LD vs visible copy conflicts and missing evidence from confirmed ad drift. Returns decision.action, priority_code and ranked fixes. A visible coupon is not a checkout test. For historical reference prices use check_promo_price_compliance. ($0.06/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/ad-landing-drift
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: compliance-legal
  pricing_usd: "0.06"
  mcp_url: https://api.unitcostlab.com/mcp/ad-landing-drift
  openapi_url: https://api.unitcostlab.com/openapi/ad-landing-drift.json
---

# Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor

Decide whether to pause a paid ad, fix a claim, or verify missing evidence. Compare price and currency, discount conditions, coupon visibility, free-shipping minimums, expiry and stock against a public landing page or snapshot. Set target_sku for variants. Distinguishes JSON-LD vs visible copy conflicts and missing evidence from confirmed ad drift. Returns decision.action, priority_code and ranked fixes. A visible coupon is not a checkout test. For historical reference prices use check_promo_price_compliance.

- **Audience**: Performance marketing agencies, DTC growth teams & ad-monitoring agents
- **Domain**: Paid Media QA & Ad-Policy Compliance
- **Pricing**: 6 credits (`$0.06` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <25ms snapshot / <4s live landing URL
- **Live Tool Page**: https://api.unitcostlab.com/tools/ad-landing-drift
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/ad-landing-drift.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-ad-landing-drift": {
      "url": "https://api.unitcostlab.com/mcp/ad-landing-drift",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_ad_landing_drift`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/ad-landing-drift`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/ad-landing-drift" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"ad_platform":"meta","as_of_date":"2026-12-20","ad_headline":"$39 Flash Sale — 40% Off + Free Shipping","ad_body":"Use code FLASH40 before 2026-12-15. In stock and ready to ship today!","landing_html":"<html><head><title>AeroDesk Lamp</title><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Product\",\"name\":\"AeroDesk Lamp\",\"offers\":{\"@type\":\"Offer\",\"price\":\"64.00\",\"priceCurrency\":\"USD\",\"availability\":\"https://schema.org/OutOfStock\"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>"}'
```

### Example Input JSON

```json
{
  "ad_platform": "meta",
  "as_of_date": "2026-12-20",
  "ad_headline": "$39 Flash Sale — 40% Off + Free Shipping",
  "ad_body": "Use code FLASH40 before 2026-12-15. In stock and ready to ship today!",
  "landing_html": "<html><head><title>AeroDesk Lamp</title><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Product\",\"name\":\"AeroDesk Lamp\",\"offers\":{\"@type\":\"Offer\",\"price\":\"64.00\",\"priceCurrency\":\"USD\",\"availability\":\"https://schema.org/OutOfStock\"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
