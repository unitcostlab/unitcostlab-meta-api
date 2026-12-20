# UnitCostLab — SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector (Remote MCP Server)

Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately.

Compute SaaS renewal cost delta, seat/quota shifts & target budget discount ($0.05/call).

- **MCP Tool Name**: `diff_saas_pricing`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/saas-pricing-diff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/saas-pricing-diff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/saas-pricing-diff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/saas-pricing-diff`
- **Category**: Market, Pricing & Business Identity (`SaaS FinOps & Competitive Pricing Intelligence`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-saas-pricing-diff": {
      "url": "https://api.unitcostlab.com/mcp/saas-pricing-diff",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `seat_review` — Optional inactive seat review. Supply both plan snapshots, the purchased count, contract minimum, cutoff and anonymous candidates. Benchmark seats must equal purchased.
- `as_of_at` — Replay instant for invoice verification.
- `response_detail` — Auto keeps decisions and workload amounts within 12 KiB. For very large caller snapshots meta.snapshot_ref points back to current.plans. Full includes every field.
- `vendor_name` — Optional SaaS vendor name for report clarity.
- `baseline` — Earlier pricing snapshot. Supply the last compact_current_snapshot as baseline.plans. Omit for an initial page extraction.
- `current` *(required)* — Current pricing state: pass structured plans, page_text/page_html, or a public pricing_url for live SSRF-guarded extraction.
- `workload_benchmark` — Benchmark the same seats, billing cycle and optional monthly usage. Without usage, costs cover the base subscription only.
- `include_compact_snapshot` — Return normalized current plans array so stateless callers can store and diff next period.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/saas-pricing-diff \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"vendor_name":"CloudMetrics AI","workload_benchmark":{"seats":4,"billing_cycle":"monthly","target_plan_name":"Starter"},"baseline":{"captured_at":"2026-09-01","plans":[{"name":"Free","monthly_price_usd":0,"billing_unit":"free","included_usage_limit":5000,"usage_metric_label":"events/mo"},{"name":"Starter","monthly_price_usd":29,"annual_price_usd":24,"billing_unit":"flat_workspace","included_seats":5,"included_usage_limit":100000,"usage_metric_label":"events/mo"},{"name":"Pro","monthly_price_usd":99,"annual_price_usd":82,"billing_unit":"flat_workspace","included_usage_limit":500000,"usage_metric_label":"events/mo"}]},"current":{"captured_at":"2026-12-18","plans":[{"name":"Starter","monthly_price_usd":25,"annual_price_usd":21,"billing_unit":"per_seat","included_seats":1,"included_usage_limit":50000,"usage_metric_label":"events/mo"},{"name":"Pro","monthly_price_usd":129,"annual_price_usd":115,"billing_unit":"flat_workspace","included_usage_limit":400000,"usage_metric_label":"events/mo"},{"name":"Enterprise","monthly_price_usd":null,"billing_unit":"custom_sales","contact_sales_only":true}]},"include_compact_snapshot":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/saas-pricing-diff
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/saas-pricing-diff.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-saas-pricing-diff
