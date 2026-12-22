# UnitCostLab — Pre-Wire Ocean Container Live Milestone vs Fake/Unloaded B/L Shield (Remote MCP Server)

Use before wiring a balance payment on a Bill of Lading to verify the container actually loaded on the vessel and departed. Requires container_number, origin_port, and destination_port. Runs ISO 6346 check-digit math, live carrier container milestones, origin-port match, and port disruption risk. $0.50/call ($0 on errors). Container milestone and B/L fraud verification only; not customs clearance.

ISO 6346 check-digit × live carrier milestones × port disruption pre-wire gate — $0.50/call.

- **MCP Tool Name**: `verify_container_live_milestone_vs_bl`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/container-vessel-milestone-vs-paper-bl-fraud`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/container-vessel-milestone-vs-paper-bl-fraud.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud`
- **Category**: Compliance, Identity & Public Alerts (`Trade Finance Pre-Wire Verification & Ocean Freight Fraud Prevention`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-container-vessel-milestone-vs-paper-bl-fraud": {
      "url": "https://api.unitcostlab.com/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `container_number` *(required)* — 11-character ISO 6346 ocean container number printed on the B/L (e.g. "MSCU1234566").
- `origin_port` *(required)* — Claimed UN/LOCODE or port of loading on the B/L (e.g. "CNYTN", "CNSHA", "Yantian").
- `destination_port` *(required)* — Destination port UN/LOCODE or city (e.g. "USLAX", "USNYC", "NLRTM").
- `carrier` — Optional ocean carrier name or SCAC code (e.g. "MSC", "Maersk", "COSCO").
- `claimed_on_board_status` — Whether the counterparty claims the container is already Loaded on Vessel / Shipped on Board to trigger balance wire (default true).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/container-vessel-milestone-vs-paper-bl-fraud \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"container_number":"MSCU1234566","origin_port":"CNYTN","destination_port":"USLAX"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/container-vessel-milestone-vs-paper-bl-fraud
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/container-vessel-milestone-vs-paper-bl-fraud.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-container-vessel-milestone-vs-paper-bl-fraud
