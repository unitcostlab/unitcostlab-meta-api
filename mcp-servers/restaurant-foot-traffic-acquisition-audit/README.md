# UnitCostLab — Restaurant & SMB Foot-Traffic, Menu Pricing & Claimed Revenue Acquisition Audit (Remote MCP Server)

Use when vetting a restaurant for acquisition or lease underwriting via Google Maps popular times, Yelp menu prices, and OpenTable demand. Requires restaurant_name and city_state (optional seats, claimed_annual_revenue_usd). Returns hourly traffic occupancy, observed menu price, implied revenue band, inflation veto, Yelp alerts, and area income. $0.55/call ($0 on errors). OSINT sanity check only; returns null revenue if traffic/menu missing.

Google Maps Popular Times × menu pricing × Yelp alerts × revenue audit — $0.55/call.

- **MCP Tool Name**: `audit_restaurant_foot_traffic_acquisition`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/restaurant-foot-traffic-acquisition-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/restaurant-foot-traffic-acquisition-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/restaurant-foot-traffic-acquisition-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/restaurant-foot-traffic-acquisition-audit`
- **Category**: Market, Pricing & Business Identity (`Local SMB Acquisition Due Diligence & Hospitality Real Estate`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-restaurant-foot-traffic-acquisition-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/restaurant-foot-traffic-acquisition-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `restaurant_name` *(required)* — Target restaurant or hospitality venue name (e.g. "Balthazar", "Joe's Pizza").
- `city_state` *(required)* — US city and state (e.g. "New York, NY", "Austin, TX").
- `google_maps_place_id` — Optional Google Maps place_id (e.g. "ChIJ...") to directly pull hourly popular times and menu prices.
- `yelp_place_id` — Optional Yelp business alias/place_id to cross-check full menu and business/health alerts.
- `opentable_rid` — Optional OpenTable numeric restaurant ID (rid) to sample diner sentiment.
- `estimated_seats` — Estimated dining room seat capacity for revenue triangulation (default 60).
- `claimed_annual_revenue_usd` — Optional broker/seller-claimed annual gross revenue in USD to audit for inflation.
- `observed_avg_check_usd` — Optional verified average diner check in USD override when menu prices are missing.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/restaurant-foot-traffic-acquisition-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"restaurant_name":"Balthazar","city_state":"New York, NY","estimated_seats":120}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/restaurant-foot-traffic-acquisition-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/restaurant-foot-traffic-acquisition-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-restaurant-foot-traffic-acquisition-audit
