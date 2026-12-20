# UnitCostLab — Vehicle campaigns, complaint timing and EV payback (Remote MCP Server)

Check model-year recalls and complaint timing. Reconcile supplied VIN and repair documents before estimating a conditional bid from independent quotes and ownership energy savings.

- **MCP Tool Name**: `vehicle_recall_complaint_roi`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/vehicle-recall-complaint-roi.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/vehicle-recall-complaint-roi`
- **Category**: Compliance, HR & Ad QA (`Fleet and used vehicle decisions`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-vehicle-recall-complaint-roi": {
      "url": "https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi",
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
curl -X POST https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"vehicle":{"make":"Example","model":"A","year":2024},"as_of":"2026-06-01","nhtsa_campaigns":[{"vehicle":{"make":"Example","model":"A","year":2024},"campaign_id":"Demo-26","component":"brakes","date":"2026-03-15","park_it":true,"park_outside":false}],"energy":[{"city":"Austin","annual_miles":12000,"premium_usd":4000,"gas_usd_per_gallon":3.5,"baseline_mpg":25,"kwh_per_mile":0.3,"home_usd_kwh":0.12,"fast_usd_kwh":0.47,"home_pct":80}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-vehicle-recall-complaint-roi
