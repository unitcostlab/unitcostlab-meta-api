# UnitCostLab — Bill of lading search scope and cost preview (Remote MCP Server)

Use before spending paid credits on Tendata or bill-of-lading (BOL) trade databases to match local HTS filters and size a fixed-page export budget. Supply product description plus saved count requests or broad/narrow totals and fee schedule. Returns candidate HTS filters, subset vs peak page credit holds, and safe query budget. $0.04/call ($0 on errors). Never buys or fetches live BOL rows; manual totals are estimates only.

- **MCP Tool Name**: `customs_bol_budget_probe`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/customs-bol-budget-probe`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/customs-bol-budget-probe`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/customs-bol-budget-probe.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/customs-bol-budget-probe`
- **Category**: Trade, Tariffs & Sourcing (`Trade data procurement`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-customs-bol-budget-probe": {
      "url": "https://api.unitcostlab.com/mcp/customs-bol-budget-probe",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `description` *(required)* — Product description used to resolve candidate USITC HTS codes and narrow BOL query scope.
- `broad_total` — Estimated total row count returned by the broad unfiltered BOL search query.
- `narrow_total` — Estimated total row count returned after applying HTS or counterparty filters.
- `budget_usd` *(required)* — Available downstream funds, excluding this API call.
- `fee` — Optional trade-data provider pricing schedule (credits/USD per page, rows per page, budget cap).
- `tendata` — Tendata per-source quote. Units are by source dataset, not origin or destination. Omit unknown splits to use the highest rate.
- `probes` — Two saved zero-cost row-count runs in either order. Same completed window and HS6, captured within 15 minutes of each other and within 24 hours of as_of. Supply a dated detail tariff. No network requests.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/customs-bol-budget-probe \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"description":"playing cards","broad_total":2300,"narrow_total":73,"budget_usd":2,"fee":{"unit_usd":0.5,"rows_per_unit":25}}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/customs-bol-budget-probe
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/customs-bol-budget-probe.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-customs-bol-budget-probe
