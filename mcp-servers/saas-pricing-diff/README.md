# UnitCostLab — SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector (Remote MCP Server)

Check SaaS renewals at the same seats, cycle and monthly usage. Compare USD plans, HTML/text or pricing pages for rate changes, flat-to-seat shifts, quota cuts, paywalls and removed tiers. Confirm graduated, per-block or prorated overages to reconcile an invoice. Get the annual delta, discount or seat and usage limits to keep the budget. Reuse compact_current_snapshot as baseline.plans. For Shopify catalogs use diff_shopify_catalog. For physical packs use normalize_unit_prices.

- **MCP Tool Name**: `diff_saas_pricing`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/saas-pricing-diff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/saas-pricing-diff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/saas-pricing-diff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/saas-pricing-diff`
- **Category**: Market, Pricing & Content Intel (`SaaS FinOps & Competitive Pricing Intelligence`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-saas-pricing-diff
