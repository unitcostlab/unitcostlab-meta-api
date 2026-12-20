# UnitCostLab — Multi-Pack, Weight, Volume & FX Unit-Price Comparator (Remote MCP Server)

Use when comparing 2–30 multi-pack or bulk offers across mixed weights, volumes, counts, currencies, and shipping to find the lowest landed unit price. Supply items (2–30 offers with price, pack size/unit, currency, optional purchase_target). Returns unit-price rankings and cheapest whole-pack order mix. $0.03/call ($0 on errors). Missing freight gives provisional lower bounds; uses European Central Bank FX (free at ecb.europa.eu).

- **MCP Tool Name**: `normalize_unit_prices`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/unit-price-normalize`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/unit-price-normalize`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/unit-price-normalize.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/unit-price-normalize`
- **Category**: Trade, Tariffs & Sourcing (`E-Commerce Comparison & Procurement Math`)
- **Pricing**: $0.03 / call (3 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `as_of_at` — UTC instant for offline quote replay.
- `fx_date` — Caller FX publication day. Required on dated cross-currency quotes.
- `checkout_filter` — Match destination. Include country_code for orders.
- `pack_history` — Compare the shelf unit price of two time-ordered offers. The earlier ID is historical evidence and cannot fill a purchase_target.
- `price_match` — Requires checkout_filter. Compare one identical pack at both stores. Seller and elapsed days only. The receipt cannot fill a purchase_target.
- `response_detail` — Auto keeps all ranks, order amounts and decisions within 12 KiB. Full includes every input label and diagnostic even for large batches.
- `target_currency` — Three-letter ISO currency code for normalized output comparisons (e.g., USD, EUR, GBP).
- `target_unit` — Target comparison unit: auto, 100g, kg, oz, lb, 100ml, l, fl_oz, count, m, or ft.
- `purchase_target` — Minimum needed. Compare whole-pack orders from each offer separately, including a cheaper free-shipping order where available. US fl oz and US gallons.
- `fx_rates_to_target` — Optional FX table mapping source ISO currency -> multiplier to target_currency (e.g. {"EUR": 1.08}).
- `use_live_fx` — Fill missing rates from one ECB daily table. On a network outage, use Frankfurter v2 with provider ECB only. European Central Bank reference rates are free at https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml. UnitCostLab calculates conversions for comparison only.
- `items` *(required)* — Array of 2–30 offer objects containing label, price, currency, pack quantity/unit, and optional shipping/tax/stock.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/unit-price-normalize.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-unit-price-normalize
