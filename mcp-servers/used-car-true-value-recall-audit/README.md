# UnitCostLab — Used Car True Value, Dealer Markup & NHTSA Recall Audit (Remote MCP Server)

Use before buying or negotiating a used US vehicle by VIN to verify CARFAX fair value, accident history, Edmunds comps and open NHTSA recalls. Requires a 17-character vin (optional asking_price_usd and 5-digit zip). Fuses CARFAX valuation/history, Edmunds market comps and NHTSA federal recalls into dealer markup %, hazard flags and a target offer. $0.40/call ($0 on errors). Not for auto insurance quotes, financing approval, or non-US vehicle registrations.

CARFAX × Edmunds × NHTSA VIN valuation, history & safety recall audit — $0.40/call ($0 on errors).

- **MCP Tool Name**: `audit_used_car_value_and_recalls`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/used-car-true-value-recall-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/used-car-true-value-recall-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/used-car-true-value-recall-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/used-car-true-value-recall-audit`
- **Category**: Compliance, Identity & Public Alerts (`Automotive Valuation & Consumer Protection`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-used-car-true-value-recall-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/used-car-true-value-recall-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `vin` *(required)* — 17-character Vehicle Identification Number (VIN), e.g. "5YJ3E1EA5PF512345".
- `asking_price_usd` — Optional dealer asking price in USD to calculate markup vs CARFAX & Edmunds fair value.
- `zip` — Optional 5-digit US ZIP code to pull nearby Edmunds comparable listings and dealer distance.
- `make` — Optional vehicle make slug (e.g. "toyota", "honda", "tesla") when overriding VIN decode.
- `model` — Optional vehicle model slug (e.g. "camry", "civic", "model-3") for comparable search.
- `year` — Optional model year (e.g. 2023) to narrow Edmunds inventory comps and NHTSA recall checks.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/used-car-true-value-recall-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"vin":"5YJ3E1EA5PF512345","asking_price_usd":29900,"zip":"94107"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/used-car-true-value-recall-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/used-car-true-value-recall-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-used-car-true-value-recall-audit
