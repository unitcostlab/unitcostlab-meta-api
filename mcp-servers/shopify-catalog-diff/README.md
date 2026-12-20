# UnitCostLab — Shopify Store Catalog Price, Promo & Stockout Diff API (Remote MCP Server)

Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs. Supply baseline_products and current_products arrays (or authorized store_domain). Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot. $0.05/call ($0 on errors). Single market/currency; partial pages suppress unconfirmed removals.

Diff Shopify /products.json snapshots for variant price cuts, promos, stockouts & SKUs ($0.05/call).

- **MCP Tool Name**: `diff_shopify_catalog`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/shopify-catalog-diff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/shopify-catalog-diff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/shopify-catalog-diff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/shopify-catalog-diff`
- **Category**: Market, Pricing & Business Identity (`E-Commerce Competitive Intelligence & Catalog Monitoring`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-shopify-catalog-diff": {
      "url": "https://api.unitcostlab.com/mcp/shopify-catalog-diff",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `verify_missing` — Authorize one direct GET for the first missing numeric variant. Supply comparable dated captures, or a single-line prior order and matching store_domain to check its product link without a current catalog. Never establishes permanent removal.
- `merchant_check` — Own store only. {captured_at,market,fee_bps,minimum_margin_bps,fixed_cost_minor,data:{shop:{primaryDomain:{host},currencyCode},nodes:[{id,price,inventoryQuantity,inventoryItem:{unitCost:{amount,currencyCode}},product:{id,status,publishedOnPublication}}]}}. Up to six Admin variants, 24h max age. For a single Admin capture supply store_domain, omit both catalogs, request availableForSale or sellableOnlineQuantity and contextualPricing(context:{country:market}){price{amount currencyCode}}. Optional single offer {store_domain,market,captured_at,product_id,variant_id,price,currency} with matching GIDs within 1h.
- `store_domain` — For a store you may check. Without a current capture, fetch one public /products.json page, or one authorized product page for a single-line order. An Admin-only margin check stays offline.
- `baseline_products` — Prior Shopify products array (or Storefront API data.products / compact snapshot) used as the diff baseline.
- `baseline_context` — Copy current_context together with the previous compact_current_snapshot.
- `current_products` — Current Shopify products array (or Storefront API data.products) to compare against baseline_products.
- `current_context` — Caller-declared scope. For live reads, capture time and coverage are determined by the service.
- `limit` — Live product limit, a single bounded page.
- `price_change_threshold_pct` — Minimum percentage price delta required before reporting a variant price change (default 0).
- `include_compact_snapshot` — Return whole products with their coverage context. Use true for the first caller-provided capture.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/shopify-catalog-diff \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"price_change_threshold_pct":1,"baseline_context":{"currency":"USD","market":"US","complete":true},"current_context":{"currency":"USD","market":"US","complete":true},"baseline_products":[{"id":"p-1","handle":"merino-runner-black","title":"Merino Runner — Obsidian Black","vendor":"StrideLab","variants":[{"id":"v-9","title":"US 9","price":"110.00","compare_at_price":null,"available":true},{"id":"v-10","title":"US 10","price":"110.00","compare_at_price":null,"available":true}]},{"id":"p-2","handle":"canvas-slip-sand","title":"Canvas Slip-On — Sand","vendor":"StrideLab","variants":[{"id":"v-s9","title":"US 9","price":"88.00","compare_at_price":null,"available":false}]}],"current_products":[{"id":"p-1","handle":"merino-runner-black","title":"Merino Runner — Obsidian Black","vendor":"StrideLab","variants":[{"id":"v-9","title":"US 9","price":"95.00","compare_at_price":"110.00","available":true},{"id":"v-10","title":"US 10","price":"110.00","compare_at_price":null,"available":false}]},{"id":"p-2","handle":"canvas-slip-sand","title":"Canvas Slip-On — Sand","vendor":"StrideLab","variants":[{"id":"v-s9","title":"US 9","price":"92.00","compare_at_price":null,"available":true}]},{"id":"p-3","handle":"trail-knit-olive","title":"Trail Knit Waterproof — Olive","vendor":"StrideLab","variants":[{"id":"v-t10","title":"US 10","price":"138.00","compare_at_price":null,"available":true}]}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/shopify-catalog-diff
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/shopify-catalog-diff.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-shopify-catalog-diff
