# UnitCostLab — LEI, EU VAT & Corporate Lineage Screening (Remote MCP Server)

Check a payee and claimed direct parent against LEIs, VAT holder, UK history, domain and local sanctions data. Read decision.action for the next verification. A name alone cannot confirm identity. Stale or incomplete sanctions data stops the check.

- **MCP Tool Name**: `eu_global_entity_kyb_graph`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/eu-global-entity-kyb-graph`
- **Category**: Compliance, HR & Ad QA (`Business identity and compliance`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-eu-global-entity-kyb-graph": {
      "url": "https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph",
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
curl -X POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"payee_name":"Harbor Paper GmbH","lei":"5493001KJTIIGC8Y1R12","gleif_records":[{"lei":"5493001KJTIIGC8Y1R12","legal_name":"Harbor Paper GmbH","status":"ACTIVE","registration_status":"ISSUED","former_names":["Harbor Stationery GmbH"],"parent":{"lei":"549300PARENT00000001","legal_name":"Harbor Office Group AG"}}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-eu-global-entity-kyb-graph
