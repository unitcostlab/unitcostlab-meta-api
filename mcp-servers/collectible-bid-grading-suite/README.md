# UnitCostLab — Collectible net bids, grading hurdles and box recovery (Remote MCP Server)

Use before bidding on trading cards (Pokemon/TCG/sports), blind boxes, or collectibles to cap dealer offers after fees, PSA/BGS grading hurdles, returns, and reprint risk. Supply analysis object with realized sales comps, active listings, fees, and optional grading odds. Returns max dealer bid cap, PSA grading EV hurdle, blind-box recovery, and reissue flags. $0.08/call ($0 on errors). Deterministic math on supplied comps; no live eBay/TCG scraping.

- **MCP Tool Name**: `collectible_bid_grading_suite`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/collectible-bid-grading-suite`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/collectible-bid-grading-suite`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/collectible-bid-grading-suite.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/collectible-bid-grading-suite`
- **Category**: Trade, Tariffs & Sourcing (`Collectibles and resale`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-collectible-bid-grading-suite": {
      "url": "https://api.unitcostlab.com/mcp/collectible-bid-grading-suite",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `analysis` *(required)* — Structured analysis payload selecting mode (bid cap, grading hurdle, blind-box recovery, or refurb) with matched sales comps and active listings.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/collectible-bid-grading-suite \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"analysis":{"type":"card","tcgdex_card_id":"demo-215","name":"Aurora","local_id":"215","usd_cny":7.25,"selling_fee_pct":13.25,"shipping_cost_usd":9,"return_loss_pct":2,"safety_haircut_pct":12,"sold_comps":[{"item_id":"0","title":"Aurora 215/300 PSA 10","price_usd":1180},{"item_id":"1","title":"Aurora 215/300 PSA 10","price_usd":1210},{"item_id":"2","title":"Aurora 215/300 PSA 10","price_usd":1250},{"item_id":"3","title":"Aurora 215/300 PSA 10","price_usd":1150},{"item_id":"4","title":"Aurora 215/300 PSA 10","price_usd":1290}],"ask_comps":[{"title":"Aurora 215/300 PSA 10","price_usd":1380},{"title":"Aurora 215/300 PSA 10","price_usd":1450},{"title":"Aurora 215/300 PSA 10","price_usd":1599}],"grading_scenario":{"raw_card_cost_usd":820,"grading_and_shipping_fee_usd":75,"psa9_expected_sale_usd":890}}}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/collectible-bid-grading-suite
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/collectible-bid-grading-suite.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-collectible-bid-grading-suite
