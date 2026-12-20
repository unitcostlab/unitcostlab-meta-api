---
name: unitcostlab-collectible-live-market-bid
description: "Collectible Live eBay Accepted-Offer Comps & Max Safe Bid — Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Bids require matching sales and current listings."
homepage: https://api.unitcostlab.com/recipes/collectible-live-market-bid
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.15"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid
  openapi_url: https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json
---

# Collectible Live eBay Accepted-Offer Comps & Max Safe Bid

Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Bids require matching sales and current listings.

- **Audience**: Card dealers, consignment shops, sneaker/watch flippers & acquisition bots
- **Domain**: Collectibles, Trading Cards & Resale Pricing Intelligence
- **Pricing**: 15 credits (`$0.15` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 2–5s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/collectible-live-market-bid
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-collectible-live-market-bid": {
      "url": "https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `price_collectible_live_market_bid`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/collectible-live-market-bid`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/collectible-live-market-bid" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"item_query":"1999 Pokemon Base Set Charizard Holo","grade":"PSA 8","asking_price_usd":540,"platform_fee_pct":13.25,"shipping_usd":12,"safety_margin_pct":15}'
```

### Example Input JSON

```json
{
  "item_query": "1999 Pokemon Base Set Charizard Holo",
  "grade": "PSA 8",
  "asking_price_usd": 540,
  "platform_fee_pct": 13.25,
  "shipping_usd": 12,
  "safety_margin_pct": 15
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
