# #13 SaaS Pricing

[Catalog](../tools/) · [Home](../../README.md)

Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/saas-pricing-diff`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/saas-pricing-diff) · `diff_saas_pricing`
- [OpenAPI](https://api.unitcostlab.com/openapi/saas-pricing-diff.json) · [MCP setup](../../mcp-servers/saas-pricing-diff/README.md) · [Agent skill](../../skills/unitcostlab-saas-pricing-diff/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/saas-pricing-diff.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `seat_review` | object | conditional or optional | — | Optional inactive seat review. Supply both plan snapshots, the purchased count, contract minimum, cutoff and anonymous candidates. Benchmark seats must equal purchased. |
| `as_of_at` | string | conditional or optional | format "date-time" | Replay instant for invoice verification. |
| `response_detail` | string | conditional or optional | default "auto", enum ["auto", "full"] | Auto keeps decisions and workload amounts within 12 KiB. For very large caller snapshots meta.snapshot_ref points back to current.plans. Full includes every field. |
| `vendor_name` | string | conditional or optional | minLength 1, maxLength 120 | Optional SaaS vendor name for report clarity. |
| `baseline` | object | conditional or optional | — | Earlier pricing snapshot. Supply the last compact_current_snapshot as baseline.plans. Omit for an initial page extraction. |
| `current` | object | yes | — | Current pricing state: pass structured plans, page_text/page_html, or a public pricing_url for live SSRF-guarded extraction. |
| `workload_benchmark` | object | conditional or optional | — | Benchmark the same seats, billing cycle and optional monthly usage. Without usage, costs cover the base subscription only. |
| `include_compact_snapshot` | boolean | conditional or optional | default true | Return normalized current plans array so stateless callers can store and diff next period. |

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
