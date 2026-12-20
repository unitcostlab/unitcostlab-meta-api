# UnitCostLab — Overseas buyer feedback to sample requirement (Remote MCP Server)

Use before paying a factory sample fee to turn overseas buyer complaints into measurable QC specs, pocket/sleeve fit checks, order-vs-quote reconciliation, and IP/artwork screens. Supply product, target_market, requirement, title, and detail (plus optional sample_check/artwork). Returns factory sample check brief, dimensional tolerances, and IP/restock holds before funding samples. $0.06/call ($0 on errors). Preliminary brief & rights screen; not trademark legal clearance.

- **MCP Tool Name**: `overseas_pain_to_sourcing_brief`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/overseas-pain-to-sourcing-brief.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/overseas-pain-to-sourcing-brief`
- **Category**: Trade, Tariffs & Sourcing (`Product sourcing`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-overseas-pain-to-sourcing-brief": {
      "url": "https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `product` *(required)* — Product category or SKU concept being developed for factory sampling.
- `target_market` *(required)* — Destination retail country/market code (e.g., US, DE, JP).
- `requirement` *(required)* — Core functional or dimensional buyer requirement extracted from feedback.
- `aliases` — Alternate names, synonyms, SKUs, or regional spellings to check during matching.
- `evidence` *(required)* — De-identified rows or CSV/TSV id,author,source,market,quote. For fit add sku,date or use Ticket ID,Order ID or Order Number,Body,Created At linked to fit.orders. Include SKU on multi-item orders.
- `title` *(required)* — Short title summarizing the buyer complaint cluster or sample change request.
- `detail` *(required)* — Detailed buyer feedback notes, failure symptoms, or usage context.
- `fit` — Sleeve-to-pocket test. Match SKU with feedback up to 90 days old and readings and paid orders up to 30 days old on as_of. Sample spend only, never production.
- `sample_check` — Optional dimensional fit and quote-verification parameters (e.g., pocket vs sleeve widths, paid order comparison).
- `artwork` — Optional artwork, brand, or character-reference metadata for IP/trademark risk screening.
- `release` — Optional restock or release-schedule constraints governing sample approval timing.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product":"9-slot binder","target_market":"US","requirement":"wider pockets","aliases":["sleeve clearance"],"evidence":[{"id":"01","source":"clip-A","market":"US","quote":"Want wider pockets","author":"A"},{"id":"02","source":"clip-B","market":"US","quote":"Need more sleeve clearance","author":"B"}],"title":"Collector binder","detail":"Nine pockets per page","sample_check":{"metric":"净开口宽度","unit":"mm","minimum":68,"observed":65,"procedure":"装入双层卡套，量取每列净开口，满载倒置检查滑落。"}}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/overseas-pain-to-sourcing-brief.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-overseas-pain-to-sourcing-brief
