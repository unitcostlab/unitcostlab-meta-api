# UnitCostLab — US Auto Lease vs Buy 36-Month Total Cost Underwriter (Remote MCP Server)

Use when comparing 36-month US auto lease vs buy TCO including state gas or EV charging costs. Requires 17-char vin, US state_code and 5-digit zip (optional make, model, powertrain). Fuses CARFAX payment/value, Edmunds, Cars.com comps, AAA fuel/EV rates and NHTSA recalls into a 36m verdict. $0.40/call ($0 on errors). Not for auto insurance quotes, standalone accident title checks, or non-US vehicles.

CARFAX × Edmunds × Cars.com × AAA fuel/EV × NHTSA 36-month lease vs buy TCO — $0.40/call.

- **MCP Tool Name**: `underwrite_auto_lease_vs_buy_tco`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/auto-fleet-lease-vs-buy-tco`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/auto-fleet-lease-vs-buy-tco`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/auto-fleet-lease-vs-buy-tco.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/auto-fleet-lease-vs-buy-tco`
- **Category**: Market, Pricing & Business Identity (`Automotive Finance & Fleet TCO Underwriting`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-auto-fleet-lease-vs-buy-tco": {
      "url": "https://api.unitcostlab.com/mcp/recipes/auto-fleet-lease-vs-buy-tco",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `vin` *(required)* — 17-character US vehicle VIN for CARFAX payment/value and Edmunds pricing lookup (e.g. "5YJ3E1EA5PF512345").
- `state_code` *(required)* — Two-letter US state code for AAA live gasoline & EV public charging rates (e.g. "CA", "TX", "NY").
- `zip` *(required)* — 5-digit US ZIP code for Cars.com dealership comparable listings (e.g. "94107").
- `make` — Optional vehicle make slug for Cars.com comps (e.g. "tesla", "toyota", "ford").
- `model` — Optional vehicle model slug for Cars.com comps (e.g. "model-3", "camry", "f-150").
- `powertrain` — Vehicle powertrain type to select AAA state gas vs public EV kWh energy pricing (default "gas").
- `annual_miles` — Expected annual mileage for 36-month fuel/charging cost projection (default 12000).
- `monthly_lease_quote_usd` — Optional dealer monthly lease quote in USD (excluding down payment) to benchmark against buy-and-resell TCO.
- `lease_due_at_signing_usd` — Upfront cash due at lease signing in USD (default 3000).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/auto-fleet-lease-vs-buy-tco \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"vin":"5YJ3E1EA5PF512345","state_code":"CA","zip":"94107","make":"tesla","model":"model-3","powertrain":"ev","monthly_lease_quote_usd":449}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/auto-fleet-lease-vs-buy-tco
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/auto-fleet-lease-vs-buy-tco.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-auto-fleet-lease-vs-buy-tco
