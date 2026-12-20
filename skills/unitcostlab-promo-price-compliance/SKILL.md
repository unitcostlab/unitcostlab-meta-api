---
name: unitcostlab-promo-price-compliance
description: "EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor — Use before launching strikethrough discounts or progressive markdowns to check EU Omnibus Art. 6a (30-day low, C-330/23), UK DMCC, US FTC, and CA § 17501. Supply 30-day price history, promo price, jurisdiction, and optional ad/landing snapshot. Returns BLOCK/REVIEW/PASS gate, legal reference price, max compliant discount, and display patches. $0.12/call ($0 on errors). Deterministic legal screening; confirm local exemptions separately."
homepage: https://api.unitcostlab.com/tools/promo-price-compliance
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: compliance-legal
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/promo-price-compliance
  openapi_url: https://api.unitcostlab.com/openapi/promo-price-compliance.json
---

# EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor

Use before launching strikethrough discounts or progressive markdowns to check EU Omnibus Art. 6a (30-day low, C-330/23), UK DMCC, US FTC, and CA § 17501. Supply 30-day price history, promo price, jurisdiction, and optional ad/landing snapshot. Returns BLOCK/REVIEW/PASS gate, legal reference price, max compliant discount, and display patches. $0.12/call ($0 on errors). Deterministic legal screening; confirm local exemptions separately.

- **Audience**: DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents
- **Domain**: E-Commerce Pricing & Consumer Law
- **Pricing**: 12 credits (`$0.12` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <25ms deterministic
- **Live Tool Page**: https://api.unitcostlab.com/tools/promo-price-compliance
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/promo-price-compliance.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-promo-price-compliance": {
      "url": "https://api.unitcostlab.com/mcp/promo-price-compliance",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_promo_price_compliance`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/promo-price-compliance`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/promo-price-compliance" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"jurisdiction":"EU_DE","channel_id":"de_webshop","product_type":"tangible_goods","offer_type":"standard_discount","currency":"EUR","promo_start_date":"2026-12-20","promo_price":72,"history_mode":"complete_changes","claimed_reference_price":100,"claimed_discount_pct":28,"price_history":[{"date":"2026-11-20","price":100,"channel_id":"de_webshop"},{"date":"2026-11-25","price":100,"channel_id":"de_webshop"},{"date":"2026-12-02","price":80,"channel_id":"de_webshop","is_promo":true},{"date":"2026-12-10","price":100,"channel_id":"de_webshop"},{"date":"2026-12-04","price":65,"channel_id":"fr_webshop"}]}'
```

### Example Input JSON

```json
{
  "jurisdiction": "EU_DE",
  "channel_id": "de_webshop",
  "product_type": "tangible_goods",
  "offer_type": "standard_discount",
  "currency": "EUR",
  "promo_start_date": "2026-12-20",
  "promo_price": 72,
  "history_mode": "complete_changes",
  "claimed_reference_price": 100,
  "claimed_discount_pct": 28,
  "price_history": [
    {
      "date": "2026-11-20",
      "price": 100,
      "channel_id": "de_webshop"
    },
    {
      "date": "2026-11-25",
      "price": 100,
      "channel_id": "de_webshop"
    },
    {
      "date": "2026-12-02",
      "price": 80,
      "channel_id": "de_webshop",
      "is_promo": true
    },
    {
      "date": "2026-12-10",
      "price": 100,
      "channel_id": "de_webshop"
    },
    {
      "date": "2026-12-04",
      "price": 65,
      "channel_id": "fr_webshop"
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
