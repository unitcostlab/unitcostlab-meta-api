# UnitCostLab — Visual Reverse-Search Same-Photo Reseller Collapse & True Mold-Owner Finder (Remote MCP Server)

Use when sourcing a product from a photo to strip cloned 1688 trading resellers and isolate true industrial-belt origin factories. Requires product_image_url and product_keyword_cn. Returns cloned-reseller collapse stats, ranked factories vs stripped brokers, markup spread, and private-mold veto. $0.45/call ($0 on errors). Visual sourcing & factory separation only; no factory visits or purchase orders.

Reverse visual search × 1688 factory/broker separation × customs cross-check — $0.45/call.

- **MCP Tool Name**: `trace_visual_1688_true_origin_factory`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/visual-image-reverse-factory-vs-reseller-cluster`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/visual-image-reverse-factory-vs-reseller-cluster.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster`
- **Category**: Market, Pricing & Business Identity (`Visual Product Sourcing, 1688 Clone-Reseller Stripping & Origin Factory Isolation`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-visual-image-reverse-factory-vs-reseller-cluster": {
      "url": "https://api.unitcostlab.com/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `product_image_url` *(required)* — Public HTTPS product image URL used for reverse visual matching across retail and wholesale sources.
- `product_keyword_cn` *(required)* — Chinese wholesale search keyword for the product (e.g. "双层旋转亚克力谷美展示架").
- `target_retail_price_usd` — Optional retail benchmark price in USD to compute factory-vs-reseller margin spread.
- `max_candidate_offers` — Maximum 1688 supplier offers to classify and rank (default 15).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/visual-image-reverse-factory-vs-reseller-cluster \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_image_url":"https://m.media-amazon.com/images/I/71example.jpg","product_keyword_cn":"双层旋转亚克力谷美展示架","target_retail_price_usd":29.99,"max_candidate_offers":15}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/visual-image-reverse-factory-vs-reseller-cluster
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/visual-image-reverse-factory-vs-reseller-cluster.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-visual-image-reverse-factory-vs-reseller-cluster
