---
name: unitcostlab-saas-pricing-diff
description: "Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately."
homepage: https://api.unitcostlab.com/tools/saas-pricing-diff
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/saas-pricing-diff
  openapi_url: https://api.unitcostlab.com/openapi/saas-pricing-diff.json
---

# SaaS Pricing

Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `diff_saas_pricing` with [Streamable HTTP](https://api.unitcostlab.com/mcp/saas-pricing-diff) or send `POST https://api.unitcostlab.com/v1/saas-pricing-diff`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/saas-pricing-diff.md) · [OpenAPI](https://api.unitcostlab.com/openapi/saas-pricing-diff.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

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
