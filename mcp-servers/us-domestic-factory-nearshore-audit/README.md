# UnitCostLab — US Domestic Manufacturer & Nearshoring Anti-Reseller Verification Pack (Remote MCP Server)

Use when vetting a claimed Made-in-USA factory or US nearshoring supplier to separate real domestic plants from virtual mailboxes and import resellers. Requires company_name, product_or_capability, and single-line us_address. Returns Thomasnet match, USPS CMRA/vacancy check, 12m US import bills, USASpending federal awards, GLEIF LEI, and reseller veto. $0.85/call ($0 on errors). OSINT factory truth audit; pass imports_are_raw_materials=true when imports are raw inputs.

Thomasnet × USPS CMRA × US import bills × USASpending Made-in-USA audit — $0.85/call.

- **MCP Tool Name**: `audit_us_domestic_factory_nearshore`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-domestic-factory-nearshore-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-domestic-factory-nearshore-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-domestic-factory-nearshore-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-domestic-factory-nearshore-audit`
- **Category**: Trade, Tariffs & Sourcing (`US Reshoring, Industrial Sourcing & Buy-American Verification`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-domestic-factory-nearshore-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-domestic-factory-nearshore-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `company_name` *(required)* — Claimed US domestic manufacturer legal or DBA name (e.g. "Fastenal Company", "Protolabs").
- `product_or_capability` *(required)* — Manufacturing capability or product category to verify on Thomasnet (e.g. "CNC machining", "injection molding").
- `us_address` *(required)* — Single-line US plant street address (e.g. "5540 Pioneer Creek Dr, Maple Plain, MN 55359").
- `website_domain` — Optional supplier website domain for DNS/RDAP maturity verification.
- `linkedin_slug` — Optional LinkedIn company slug override.
- `imports_are_raw_materials` — Set true if caller confirmed inbound US customs imports are raw materials/sub-components rather than finished resale goods (default false).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-domestic-factory-nearshore-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"company_name":"Proto Labs","product_or_capability":"CNC machining","us_address":"5540 Pioneer Creek Dr, Maple Plain, MN 55359","website_domain":"protolabs.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-domestic-factory-nearshore-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-domestic-factory-nearshore-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-domestic-factory-nearshore-audit
