---
name: unitcostlab-shopify-catalog-diff
description: "Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs. Supply baseline_products and current_products arrays (or authorized store_domain). Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot. $0.05/call ($0 on errors). Single market/currency; partial pages suppress unconfirmed removals."
homepage: https://api.unitcostlab.com/tools/shopify-catalog-diff
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/shopify-catalog-diff
  openapi_url: https://api.unitcostlab.com/openapi/shopify-catalog-diff.json
---

# Shopify Diff

Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs. Supply baseline_products and current_products arrays (or authorized store_domain). Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot. $0.05/call ($0 on errors). Single market/currency; partial pages suppress unconfirmed removals.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `diff_shopify_catalog` with [Streamable HTTP](https://api.unitcostlab.com/mcp/shopify-catalog-diff) or send `POST https://api.unitcostlab.com/v1/shopify-catalog-diff`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/shopify-catalog-diff.md) · [OpenAPI](https://api.unitcostlab.com/openapi/shopify-catalog-diff.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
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
```
