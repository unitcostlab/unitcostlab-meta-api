# UnitCostLab — Return Ticket, Listing Copy & Batch Inspection Triage (Remote MCP Server)

Route de-identified returns to inspection, listing edits or review. Match the version at purchase, count one defect per linked order and keep verified evidence ahead of reposts. Read decision.action and tickets.

- **MCP Tool Name**: `return_vs_rewrite_triage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/return-vs-rewrite-triage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/return-vs-rewrite-triage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/return-vs-rewrite-triage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/return-vs-rewrite-triage`
- **Category**: Market, Pricing & Content Intel (`Retail operations`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-return-vs-rewrite-triage": {
      "url": "https://api.unitcostlab.com/mcp/return-vs-rewrite-triage",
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
curl -X POST https://api.unitcostlab.com/v1/return-vs-rewrite-triage \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"listings":[{"sku":"folio","version":"v2","claims":[{"issue":"material","value":"linen"}]}],"reports":[{"id":"r1","source":"return","sku":"folio","batch":"lot1","listing_version":"v2","verified_order":true,"issue":"fit","reason":"Too small for A4.","expected":"A4","observed":"A5"},{"id":"r2","source":"return","sku":"folio","batch":"lot1","listing_version":"v2","verified_order":true,"issue":"breakage","reason":"The ring snapped during opening.","inspection_confirmed":true},{"id":"r3","source":"shop","issue":"delivery","reason":"Arrived late."}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/return-vs-rewrite-triage
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-return-vs-rewrite-triage
