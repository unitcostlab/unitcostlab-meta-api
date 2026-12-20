# #12 Shopify Diff

[Catalog](../tools/) · [Home](../../README.md)

Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs. Supply baseline_products and current_products arrays (or authorized store_domain). Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot. $0.05/call ($0 on errors). Single market/currency; partial pages suppress unconfirmed removals.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/shopify-catalog-diff`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/shopify-catalog-diff) · `diff_shopify_catalog`
- [OpenAPI](https://api.unitcostlab.com/openapi/shopify-catalog-diff.json) · [MCP setup](../../mcp-servers/shopify-catalog-diff/README.md) · [Agent skill](../../skills/unitcostlab-shopify-catalog-diff/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/shopify-catalog-diff.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `verify_missing` | boolean | conditional or optional | — | Authorize one direct GET for the first missing numeric variant. Supply comparable dated captures, or a single-line prior order and matching store_domain to check its product link without a current catalog. Never establishes permanent removal. |
| `merchant_check` | object | conditional or optional | — | Own store only. {captured_at,market,fee_bps,minimum_margin_bps,fixed_cost_minor,data:{shop:{primaryDomain:{host},currencyCode},nodes:[{id,price,inventoryQuantity,inventoryItem:{unitCost:{amount,currencyCode}},product:{id,status,publishedOnPublication}}]}}. Up to six Admin variants, 24h max age. For a single Admin capture supply store_domain, omit both catalogs, request availableForSale or sellableOnlineQuantity and contextualPricing(context:{country:market}){price{amount currencyCode}}. Optional single offer {store_domain,market,captured_at,product_id,variant_id,price,currency} with matching GIDs within 1h. |
| `store_domain` | string | conditional or optional | minLength 3, maxLength 253 | For a store you may check. Without a current capture, fetch one public /products.json page, or one authorized product page for a single-line order. An Admin-only margin check stays offline. |
| `baseline_products` | union | conditional or optional | — | Prior Shopify products array (or Storefront API data.products / compact snapshot) used as the diff baseline. |
| `baseline_context` | object | conditional or optional | — | Copy current_context together with the previous compact_current_snapshot. |
| `current_products` | union | conditional or optional | — | Structured object input for current products. |
| `current_context` | object | conditional or optional | — | Caller-declared scope. For live reads, capture time and coverage are determined by the service. |
| `limit` | integer | conditional or optional | minimum 1, maximum 100, default 50 | Live product limit, a single bounded page. |
| `price_change_threshold_pct` | number | conditional or optional | minimum 0, maximum 100, default 0.5 | Minimum percentage price delta required before reporting a variant price change (default 0). |
| `include_compact_snapshot` | boolean | conditional or optional | default false | Return whole products with their coverage context. Use true for the first caller-provided capture. |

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
