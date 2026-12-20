# UnitCostLab — Local Storefront Reputation, Hours & Review Inflection (Remote MCP Server)

Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id (or store_name + city) and optionally yelp_place_id or official_url + business_name + target_date. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting.

Check low-star review spikes, owner replies and optional holiday hours ($0.15/call).

- **MCP Tool Name**: `local_storefront_reputation`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/local-storefront-reputation`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/local-storefront-reputation`
- **Category**: Market, Pricing & Business Identity (`Local business operations`)
- **Pricing**: $0.15 / call (15 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-local-storefront-reputation": {
      "url": "https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `place_id` — Exact Google Maps place ID for one branch, e.g. ChIJN1t_tDeuEmsRUsoyG83frY4. Supply place_id or store_name + city.
- `store_name` — Storefront or venue name (e.g. "Blue Bottle Coffee") paired with city when Google Maps place_id is unknown.
- `city` — City and optional state/country (e.g. "San Francisco, CA") required when using store_name instead of place_id.
- `yelp_place_id` — Encoded Yelp business ID for the same branch. Supply this or the official website, venue name and visit date for a second source.
- `official_url` — Optional official HTTPS page with JSON-LD hours. Requires business_name and target_date.
- `business_name` — Exact venue name on the official page. Required with official_url.
- `branch_id` — Optional branchCode or JSON-LD identifier to distinguish branches on official_url.
- `target_date` — Local visit date in YYYY-MM-DD format. Required with official_url.
- `country_code` — Two-letter ISO venue country for the holiday check. Defaults to US.
- `subdivision_code` — Optional matching ISO region such as GB-ENG for a regional holiday calendar.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/local-storefront-reputation \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"place_id":"ChIJaXQRs6lZwokRY6EFpJnhNNE","business_name":"Empire State Building","official_url":"https://www.esbnyc.com/visit","target_date":"2027-01-01","country_code":"US"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/local-storefront-reputation
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/local-storefront-reputation.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-local-storefront-reputation
