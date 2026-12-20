---
name: unitcostlab-collectible-bid-grading-suite
description: "Collectible net bids, grading hurdles and box recovery — Use before bidding on trading cards (Pokemon/TCG/sports), blind boxes, or collectibles to cap dealer offers after fees, PSA/BGS grading hurdles, returns, and reprint risk. Supply analysis object with realized sales comps, active listings, fees, and optional grading odds. Returns max dealer bid cap, PSA grading EV hurdle, blind-box recovery, and reissue flags. $0.08/call ($0 on errors). Deterministic math on supplied comps; no live eBay/TCG scraping."
homepage: https://api.unitcostlab.com/tools/collectible-bid-grading-suite
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: trade-sourcing
  pricing_usd: "0.08"
  mcp_url: https://api.unitcostlab.com/mcp/collectible-bid-grading-suite
  openapi_url: https://api.unitcostlab.com/openapi/collectible-bid-grading-suite.json
---

# Collectible net bids, grading hurdles and box recovery

Use before bidding on trading cards (Pokemon/TCG/sports), blind boxes, or collectibles to cap dealer offers after fees, PSA/BGS grading hurdles, returns, and reprint risk. Supply analysis object with realized sales comps, active listings, fees, and optional grading odds. Returns max dealer bid cap, PSA grading EV hurdle, blind-box recovery, and reissue flags. $0.08/call ($0 on errors). Deterministic math on supplied comps; no live eBay/TCG scraping.

- **Audience**: Card dealers, blind-box retailers and used merchandise buyers
- **Domain**: Collectibles and resale
- **Pricing**: 8 credits (`$0.08` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/collectible-bid-grading-suite
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/collectible-bid-grading-suite.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-collectible-bid-grading-suite": {
      "url": "https://api.unitcostlab.com/mcp/collectible-bid-grading-suite",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `collectible_bid_grading_suite`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/collectible-bid-grading-suite`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/collectible-bid-grading-suite" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"analysis":{"type":"card","tcgdex_card_id":"demo-215","name":"Aurora","local_id":"215","usd_cny":7.25,"selling_fee_pct":13.25,"shipping_cost_usd":9,"return_loss_pct":2,"safety_haircut_pct":12,"sold_comps":[{"item_id":"0","title":"Aurora 215/300 PSA 10","price_usd":1180},{"item_id":"1","title":"Aurora 215/300 PSA 10","price_usd":1210},{"item_id":"2","title":"Aurora 215/300 PSA 10","price_usd":1250},{"item_id":"3","title":"Aurora 215/300 PSA 10","price_usd":1150},{"item_id":"4","title":"Aurora 215/300 PSA 10","price_usd":1290}],"ask_comps":[{"title":"Aurora 215/300 PSA 10","price_usd":1380},{"title":"Aurora 215/300 PSA 10","price_usd":1450},{"title":"Aurora 215/300 PSA 10","price_usd":1599}],"grading_scenario":{"raw_card_cost_usd":820,"grading_and_shipping_fee_usd":75,"psa9_expected_sale_usd":890}}}'
```

### Example Input JSON

```json
{
  "analysis": {
    "type": "card",
    "tcgdex_card_id": "demo-215",
    "name": "Aurora",
    "local_id": "215",
    "usd_cny": 7.25,
    "selling_fee_pct": 13.25,
    "shipping_cost_usd": 9,
    "return_loss_pct": 2,
    "safety_haircut_pct": 12,
    "sold_comps": [
      {
        "item_id": "0",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1180
      },
      {
        "item_id": "1",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1210
      },
      {
        "item_id": "2",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1250
      },
      {
        "item_id": "3",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1150
      },
      {
        "item_id": "4",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1290
      }
    ],
    "ask_comps": [
      {
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1380
      },
      {
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1450
      },
      {
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1599
      }
    ],
    "grading_scenario": {
      "raw_card_cost_usd": 820,
      "grading_and_shipping_fee_usd": 75,
      "psa9_expected_sale_usd": 890
    }
  }
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
