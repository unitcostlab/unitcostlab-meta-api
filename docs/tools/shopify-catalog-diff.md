# #12 Shopify Store Catalog Price, Promo & Stockout Diff API

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/shopify-catalog-diff) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/shopify-catalog-diff.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fshopify-catalog-diff/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/shopify-catalog-diff`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/shopify-catalog-diff` (`diff_shopify_catalog`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/shopify-catalog-diff` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** E-Commerce Competitive Intelligence & Catalog Monitoring  
> **Target Audience:** DTC brands, pricing agents, merchandising analysts & automated store trackers  
> **Latency Target:** <25ms snapshot / <3s live /products.json · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs. Supply baseline_products and current_products arrays (or authorized store_domain). Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot. $0.05/call ($0 on errors). Single market/currency; partial pages suppress unconfirmed removals.

**Tags:** `shopify-diff` `shopify-products-json` `competitor-monitoring` `price-tracking` `price-drop-detector` `variant-tracking` `stockout-alerts` `restock-monitor` `ecommerce-intelligence` `catalog-snapshot` `dtc-analytics`

## Supported Scenarios (2 Built-In Presets)

- **Shopify Competitor Price Drop, Promo & Stockout Diff ($0.05)** — Separate in-stock price cuts from reference-only promotions. Compare the same variants across complete snapshots.
- **Shopify Storefront API Baseline for the Next Catalog Diff** — Normalize a Storefront API export for replay. For a public page, replace current_products with store_domain.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `verify_missing` | const (`true`) | No | — | Authorize one direct GET for the first missing numeric variant in two supplied snapshots. Supply store_domain, market, currency and captured_at on both. Never establishes permanent removal. |
| `merchant_check` | object | No | — | Own store only. {captured_at,market,fee_bps,minimum_margin_bps,fixed_cost_minor,data:{shop:{primaryDomain:{host},currencyCode},nodes:[{id,price,inventoryQuantity,inventoryItem:{unitCost:{amount,currencyCode}},product:{id,status,publishedOnPublication}}]}}. Up to six Admin variants, 24h max age. For a single Admin capture supply store_domain, omit both catalogs, request availableForSale or sellableOnlineQuantity and contextualPricing(context:{country:market}){price{amount currencyCode}}. Optional single offer {store_domain,market,captured_at,product_id,variant_id,price,currency} with matching GIDs within 1h. |
| `store_domain` | string | No | minLen: `3`, maxLen: `253` | For a store you may check. Without current_products or merchant_check, fetch one public /products.json page. |
| `baseline_products` | array<object ({ id, handle, title, vendor, product_type, ... })> \| object ({ __typename, pageInfo, nodes, edges }) \| object ({ pages }) \| string | No | — | Prior Shopify products array (or Storefront API data.products / compact snapshot) used as the diff baseline. |
| `baseline_context` | object ({ store_domain, market, currency, captured_at, complete, ... }) | No | — | Copy current_context together with the previous compact_current_snapshot. |
| `current_products` | array<object ({ id, handle, title, vendor, product_type, ... })> \| object ({ __typename, pageInfo, nodes, edges }) \| object ({ pages }) | No | — | Array, Storefront data.products, or {pages:[{captured_at,after,data:{shop:{primaryDomain:{host}},localization:{country:{isoCode}},products}}]}. Use the same query, pass the actual after cursor, and request pageInfo on both levels. |
| `current_context` | object ({ store_domain, market, currency, captured_at, complete, ... }) | No | — | Caller-declared scope. For live reads, capture time and coverage are determined by the service. |
| `limit` | integer | No | default: `50`, min: `1`, max: `100` | Live product limit, a single bounded page. |
| `price_change_threshold_pct` | number | No | default: `0.5`, min: `0`, max: `100` | Minimum percentage price delta required before reporting a variant price change (default 0). |
| `include_compact_snapshot` | boolean | No | default: `false` | Return whole products with their coverage context. Use true for the first caller-provided capture. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/shopify-catalog-diff" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "price_change_threshold_pct": 1,
  "baseline_context": {
    "currency": "USD",
    "market": "US",
    "complete": true
  },
  "current_context": {
    "currency": "USD",
    "market": "US",
    "complete": true
  },
  "baseline_products": [
    {
      "id": "p-1",
      "handle": "merino-runner-black",
      "title": "Merino Runner — Obsidian Black",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-9",
          "title": "US 9",
          "price": "110.00",
          "compare_at_price": null,
          "available": true
        },
        {
          "id": "v-10",
          "title": "US 10",
          "price": "110.00",
          "compare_at_price": null,
          "available": true
        }
      ]
    },
    {
      "id": "p-2",
      "handle": "canvas-slip-sand",
      "title": "Canvas Slip-On — Sand",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-s9",
          "title": "US 9",
          "price": "88.00",
          "compare_at_price": null,
          "available": false
        }
      ]
    }
  ],
  "current_products": [
    {
      "id": "p-1",
      "handle": "merino-runner-black",
      "title": "Merino Runner — Obsidian Black",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-9",
          "title": "US 9",
          "price": "95.00",
          "compare_at_price": "110.00",
          "available": true
        },
        {
          "id": "v-10",
          "title": "US 10",
          "price": "110.00",
          "compare_at_price": null,
          "available": false
        }
      ]
    },
    {
      "id": "p-2",
      "handle": "canvas-slip-sand",
      "title": "Canvas Slip-On — Sand",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-s9",
          "title": "US 9",
          "price": "92.00",
          "compare_at_price": null,
          "available": true
        }
      ]
    },
    {
      "id": "p-3",
      "handle": "trail-knit-olive",
      "title": "Trail Knit Waterproof — Olive",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-t10",
          "title": "US 10",
          "price": "138.00",
          "compare_at_price": null,
          "available": true
        }
      ]
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/shopify-catalog-diff` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/shopify-catalog-diff` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `diff_shopify_catalog`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "diff_shopify_catalog",
    "arguments": {
      "price_change_threshold_pct": 1,
      "baseline_context": {
        "currency": "USD",
        "market": "US",
        "complete": true
      },
      "current_context": {
        "currency": "USD",
        "market": "US",
        "complete": true
      },
      "baseline_products": [
        {
          "id": "p-1",
          "handle": "merino-runner-black",
          "title": "Merino Runner — Obsidian Black",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-9",
              "title": "US 9",
              "price": "110.00",
              "compare_at_price": null,
              "available": true
            },
            {
              "id": "v-10",
              "title": "US 10",
              "price": "110.00",
              "compare_at_price": null,
              "available": true
            }
          ]
        },
        {
          "id": "p-2",
          "handle": "canvas-slip-sand",
          "title": "Canvas Slip-On — Sand",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-s9",
              "title": "US 9",
              "price": "88.00",
              "compare_at_price": null,
              "available": false
            }
          ]
        }
      ],
      "current_products": [
        {
          "id": "p-1",
          "handle": "merino-runner-black",
          "title": "Merino Runner — Obsidian Black",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-9",
              "title": "US 9",
              "price": "95.00",
              "compare_at_price": "110.00",
              "available": true
            },
            {
              "id": "v-10",
              "title": "US 10",
              "price": "110.00",
              "compare_at_price": null,
              "available": false
            }
          ]
        },
        {
          "id": "p-2",
          "handle": "canvas-slip-sand",
          "title": "Canvas Slip-On — Sand",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-s9",
              "title": "US 9",
              "price": "92.00",
              "compare_at_price": null,
              "available": true
            }
          ]
        },
        {
          "id": "p-3",
          "handle": "trail-knit-olive",
          "title": "Trail Knit Waterproof — Olive",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-t10",
              "title": "US 10",
              "price": "138.00",
              "compare_at_price": null,
              "available": true
            }
          ]
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/shopify-catalog-diff` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Shopify Competitor Price Drop, Promo & Stockout Diff ($0.05)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/shopify-competitor-price-drop-promo-stockout-diff-0-05) (`unitcostlab-meta-api`)
- [Shopify Storefront API Baseline for the Next Catalog Diff](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/shopify-storefront-api-baseline-for-the-next-catalog-diff) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
