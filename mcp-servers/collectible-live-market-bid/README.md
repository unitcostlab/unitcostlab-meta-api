# UnitCostLab — Collectible Live eBay Accepted-Offer Comps & Max Safe Bid Recipe (Remote MCP Server)

Use when pricing a graded trading card, sneaker, watch, or vintage collectible from live eBay accepted offers to accept, counter-offer, or pass. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). Strips proxies, lots, wrong grades & outliers from live eBay accepted offers into P25/P50/P75 comps & max safe buy. $0.15/call ($0 on errors). Does not guess comps or grade items; $0 HTTP 503 on outage.

Filter live eBay accepted-offer comps by grade/noise & compute max safe bid ($0.15/call).

- **MCP Tool Name**: `price_collectible_live_market_bid`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/collectible-live-market-bid`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/collectible-live-market-bid.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/collectible-live-market-bid`
- **Category**: Market, Pricing & Business Identity (`Collectibles, Trading Cards & Resale Pricing Intelligence`)
- **Pricing**: $0.15 / call (15 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-collectible-live-market-bid": {
      "url": "https://api.unitcostlab.com/mcp/recipes/collectible-live-market-bid",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `item_query` *(required)* — Exact collectible, trading card, sneaker, watch, or vintage SKU query (e.g. "1999 Pokemon Base Set Charizard Holo").
- `grade` — Optional grading requirement to filter comps strictly (e.g. "PSA 9", "BGS 9.5", "CGC 9.8", "raw").
- `exclude_terms` — Optional additional keywords to reject from comparable sales (e.g. ["japanese", "shadowless", "celebrations"]).
- `asking_price_usd` — Optional seller asking price in USD to evaluate against max safe buy and compute counter-offer delta.
- `platform_fee_pct` — Resale marketplace final-value fee percentage (default: 13.25 for eBay standard collectibles).
- `shipping_usd` — Estimated insured outbound shipping + grading/packaging cost per unit in USD (default: 12).
- `return_loss_pct` — Expected return/chargeback/damage reserve percentage (default: 2).
- `safety_margin_pct` — Required net profit safety margin percentage below expected net resale proceeds (default: 15).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/collectible-live-market-bid \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"item_query":"1999 Pokemon Base Set Charizard Holo","grade":"PSA 8","asking_price_usd":540,"platform_fee_pct":13.25,"shipping_usd":12,"safety_margin_pct":15}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/collectible-live-market-bid
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/collectible-live-market-bid.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-collectible-live-market-bid
