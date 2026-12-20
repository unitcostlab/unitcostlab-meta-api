# UnitCostLab — Multi-Pack, Weight, Volume & FX Unit-Price Comparator (Remote MCP Server)

Compare 2–30 offers. Set purchase_target for whole packs with quantity breaks, order multiples, stock, surplus and free shipping. Missing freight produces provisional lower bounds only. Tax defaults to zero. Use your FX or opt in to ECB rates. European Central Bank reference rates are free at https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml. UnitCostLab calculates conversions for comparison only.

- **MCP Tool Name**: `normalize_unit_prices`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/unit-price-normalize`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/unit-price-normalize`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/unit-price-normalize.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/unit-price-normalize`
- **Category**: Trade, Tariffs & Sourcing (`E-Commerce Comparison & Procurement Math`)
- **Pricing**: $0.03 / call (3 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-unit-price-normalize": {
      "url": "https://api.unitcostlab.com/mcp/unit-price-normalize",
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
curl -X POST https://api.unitcostlab.com/v1/unit-price-normalize \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"target_currency":"USD","target_unit":"100g","purchase_target":{"quantity":300,"unit":"g"},"items":[{"id":"sku-small-bag","title":"Arabica Whole Bean Coffee 12 oz Bag","merchant":"QuickMart","price":11.99,"shipping_cost":4.99},{"id":"sku-twin-pack","title":"Arabica Whole Bean Coffee 2 x 500g Twin Pack","merchant":"RoastDirect","price":24.5,"shipping_cost":0},{"id":"sku-bulk-2lb","title":"Arabica Whole Bean Coffee 2 lb Value Bag","merchant":"WarehouseClub","price":27.99,"shipping_cost":0}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/unit-price-normalize
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-unit-price-normalize
