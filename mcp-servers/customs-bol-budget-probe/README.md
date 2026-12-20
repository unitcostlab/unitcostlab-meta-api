# UnitCostLab — Bill of lading search scope and cost preview (Remote MCP Server)

Check saved Tendata count requests against the local HTS candidate, compare subset settlement with peak page holds, and size a fixed-page plan. Manual totals are estimates only. Never buys trade rows.

- **MCP Tool Name**: `customs_bol_budget_probe`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/customs-bol-budget-probe`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/customs-bol-budget-probe`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/customs-bol-budget-probe.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/customs-bol-budget-probe`
- **Category**: Trade, Tariffs & Sourcing (`Trade data procurement`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-customs-bol-budget-probe
