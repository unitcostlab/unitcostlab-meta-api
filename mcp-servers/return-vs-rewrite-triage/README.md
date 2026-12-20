# UnitCostLab — Return Ticket, Listing Copy & Batch Inspection Triage (Remote MCP Server)

Use when e-commerce returns spike to separate misleading listing copy/sizing from defective factory batches by matching tickets to the listing version live at purchase. Supply de-identified return reports and dated listing version snapshots. Returns decision.action and ticket routing (batch QA inspection vs copy rewrite) to avoid costly wrong fixes. $0.06/call ($0 on errors). De-identified records only; counts one defect per order; no live scraping.

- **MCP Tool Name**: `return_vs_rewrite_triage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/return-vs-rewrite-triage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/return-vs-rewrite-triage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/return-vs-rewrite-triage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/return-vs-rewrite-triage`
- **Category**: Market, Pricing & Content Intel (`Retail operations`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `listings` — Array of dated listing snapshots (version ID, effective date, sizing/spec copy) used to match each order.
- `reports` — Array of de-identified return tickets or defect reports (order ID, purchase date, reason, evidence).
- `case_files` — Use authorized opaque order/fulfillment IDs only. Supply in place of annotated listings and reports.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/return-vs-rewrite-triage.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-return-vs-rewrite-triage
