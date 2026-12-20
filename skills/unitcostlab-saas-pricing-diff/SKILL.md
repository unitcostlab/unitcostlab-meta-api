---
name: unitcostlab-saas-pricing-diff
description: "SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector — Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately."
homepage: https://api.unitcostlab.com/tools/saas-pricing-diff
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-intel
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/saas-pricing-diff
  openapi_url: https://api.unitcostlab.com/openapi/saas-pricing-diff.json
---

# SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector

Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately.

- **Audience**: FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents
- **Domain**: SaaS FinOps & Competitive Pricing Intelligence
- **Pricing**: 5 credits (`$0.05` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <25ms snapshot / <4s live pricing URL
- **Live Tool Page**: https://api.unitcostlab.com/tools/saas-pricing-diff
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/saas-pricing-diff.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-saas-pricing-diff": {
      "url": "https://api.unitcostlab.com/mcp/saas-pricing-diff",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `diff_saas_pricing`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/saas-pricing-diff`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/saas-pricing-diff" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"vendor_name":"CloudMetrics AI","workload_benchmark":{"seats":4,"billing_cycle":"monthly","target_plan_name":"Starter"},"baseline":{"captured_at":"2026-09-01","plans":[{"name":"Free","monthly_price_usd":0,"billing_unit":"free","included_usage_limit":5000,"usage_metric_label":"events/mo"},{"name":"Starter","monthly_price_usd":29,"annual_price_usd":24,"billing_unit":"flat_workspace","included_seats":5,"included_usage_limit":100000,"usage_metric_label":"events/mo"},{"name":"Pro","monthly_price_usd":99,"annual_price_usd":82,"billing_unit":"flat_workspace","included_usage_limit":500000,"usage_metric_label":"events/mo"}]},"current":{"captured_at":"2026-12-18","plans":[{"name":"Starter","monthly_price_usd":25,"annual_price_usd":21,"billing_unit":"per_seat","included_seats":1,"included_usage_limit":50000,"usage_metric_label":"events/mo"},{"name":"Pro","monthly_price_usd":129,"annual_price_usd":115,"billing_unit":"flat_workspace","included_usage_limit":400000,"usage_metric_label":"events/mo"},{"name":"Enterprise","monthly_price_usd":null,"billing_unit":"custom_sales","contact_sales_only":true}]},"include_compact_snapshot":true}'
```

### Example Input JSON

```json
{
  "vendor_name": "CloudMetrics AI",
  "workload_benchmark": {
    "seats": 4,
    "billing_cycle": "monthly",
    "target_plan_name": "Starter"
  },
  "baseline": {
    "captured_at": "2026-09-01",
    "plans": [
      {
        "name": "Free",
        "monthly_price_usd": 0,
        "billing_unit": "free",
        "included_usage_limit": 5000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Starter",
        "monthly_price_usd": 29,
        "annual_price_usd": 24,
        "billing_unit": "flat_workspace",
        "included_seats": 5,
        "included_usage_limit": 100000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Pro",
        "monthly_price_usd": 99,
        "annual_price_usd": 82,
        "billing_unit": "flat_workspace",
        "included_usage_limit": 500000,
        "usage_metric_label": "events/mo"
      }
    ]
  },
  "current": {
    "captured_at": "2026-12-18",
    "plans": [
      {
        "name": "Starter",
        "monthly_price_usd": 25,
        "annual_price_usd": 21,
        "billing_unit": "per_seat",
        "included_seats": 1,
        "included_usage_limit": 50000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Pro",
        "monthly_price_usd": 129,
        "annual_price_usd": 115,
        "billing_unit": "flat_workspace",
        "included_usage_limit": 400000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Enterprise",
        "monthly_price_usd": null,
        "billing_unit": "custom_sales",
        "contact_sales_only": true
      }
    ]
  },
  "include_compact_snapshot": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
