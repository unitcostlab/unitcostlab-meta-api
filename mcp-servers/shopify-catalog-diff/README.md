# UnitCostLab — Shopify Store Catalog Price, Promo & Stockout Diff API (Remote MCP Server)

Diff authorized Shopify snapshots by product and variant ID within one market and currency. Send arrays, Storefront API data.products or a permitted store_domain for one /products.json page. Compare matched prices with items in stock both times. Track price cuts, compare_at_price promotions, stockouts, restocks and renames. Partial pages suppress unconfirmed additions and removals. Set include_compact_snapshot=true to save the snapshot and context. Use diff_saas_pricing for subscriptions or check_promo_price_compliance for discount rules.

- **MCP Tool Name**: `diff_shopify_catalog`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/shopify-catalog-diff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/shopify-catalog-diff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/shopify-catalog-diff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/shopify-catalog-diff`
- **Category**: Market, Pricing & Content Intel (`E-Commerce Competitive Intelligence & Catalog Monitoring`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-shopify-catalog-diff
