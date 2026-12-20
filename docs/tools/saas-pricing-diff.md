# #13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/saas-pricing-diff) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/saas-pricing-diff.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fsaas-pricing-diff/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/saas-pricing-diff`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/saas-pricing-diff` (`diff_saas_pricing`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/saas-pricing-diff` (`v1.6.0`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** SaaS FinOps & Competitive Pricing Intelligence  
> **Target Audience:** FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents  
> **Latency Target:** <25ms snapshot / <4s live pricing URL · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Check SaaS renewals at the same seats, cycle and monthly usage. Compare USD plans, HTML/text or pricing pages for rate changes, flat-to-seat shifts, quota cuts, paywalls and removed tiers. Confirm graduated, per-block or prorated overages to reconcile an invoice. Get the annual delta, discount or seat and usage limits to keep the budget. Reuse compact_current_snapshot as baseline.plans. For Shopify catalogs use diff_shopify_catalog. For physical packs use normalize_unit_prices.

**Tags:** `saas-pricing` `pricing-diff` `saas-renewal` `seat-pricing` `pricing-monitor` `b2b-software` `procurement` `finops` `competitive-intelligence` `shrinkflation`

## Supported Scenarios (3 Built-In Presets)

- **SaaS Flat-to-Seat Pricing Shift & Quota Shrinkflation Diff ($0.05)** — Detect a hidden flat-workspace to per-seat shift, removed Free tier, and 50% event quota cut for a 4-seat team.
- **Extract Structured SaaS Pricing Tiers from HTML/Text Snapshot** — Normalize raw pricing HTML into a structured compact snapshot ready for recurring weekly or monthly diffs.
- **Reconcile a SaaS renewal against a graduated invoice** — Track a renamed plan, recompute the same usage at both rates and isolate offsetting errors on invoice lines.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `as_of_at` | string | No | format: `date-time` | Replay instant for invoice verification. |
| `response_detail` | enum (`auto`, `full`) | No | default: `"auto"` | Auto keeps decisions and workload amounts within 12 KiB. For very large caller snapshots meta.snapshot_ref points back to current.plans. Full includes every field. |
| `vendor_name` | string | No | minLen: `1`, maxLen: `120` | Optional SaaS vendor name for report clarity. |
| `baseline` | object ({ captured_at, stripe_invoice_json, pricing_url, page_html, page_text, ... }) | No | — | Earlier pricing snapshot. Supply the last compact_current_snapshot as baseline.plans. Omit for an initial page extraction. |
| `current` | object ({ captured_at, stripe_invoice_json, pricing_url, page_html, page_text, ... }) | **Yes** | — | Current pricing state: pass structured plans, page_text/page_html, or a public pricing_url for live SSRF-guarded extraction. |
| `workload_benchmark` | object ({ seats, billing_cycle, target_plan_name, target_plan_id, monthly_usage, ... }) | No | — | Benchmark the same seats, billing cycle and optional monthly usage. Without usage, costs cover the base subscription only. |
| `include_compact_snapshot` | boolean | No | default: `true` | Return normalized current plans array so stateless callers can store and diff next period. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/saas-pricing-diff" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/saas-pricing-diff` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/saas-pricing-diff` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `diff_saas_pricing`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "diff_saas_pricing",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/saas-pricing-diff` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [SaaS Flat-to-Seat Pricing Shift & Quota Shrinkflation Diff](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/saas-flat-to-seat-pricing-shift-quota-shrinkflation-diff) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
