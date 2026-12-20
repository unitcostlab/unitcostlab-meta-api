# UnitCostLab — Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer (Remote MCP Server)

Optimize box dimensions to escape 2026 US Amazon FBA size-tier jumps and UPS/FedEx Ground AHS, LPS, and DIM-weight surcharge cliffs. Use when checking whether trimming millimeters off length, width, or height cuts fulfillment fees, calculating bulge tolerance and carton fit, or comparing merchant contract quotes. Returns exact factory_outer_mm targets, acceptance limits, annual net savings, and tooling payback. For China-to-US customs duties and ocean/air freight use calculate_cn_us_landed_cost; for reverse FOB bidding use calculate_max_fob_reverse. Covers non-apparel US FBA and contiguous-US Ground.

- **MCP Tool Name**: `check_packaging_fee_cliff`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/packaging-fee-cliff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/packaging-fee-cliff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/packaging-fee-cliff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/packaging-fee-cliff`
- **Category**: Trade, Tariffs & Sourcing (`Parcel Logistics & Fulfillment`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-packaging-fee-cliff": {
      "url": "https://api.unitcostlab.com/mcp/packaging-fee-cliff",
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
curl -X POST https://api.unitcostlab.com/v1/packaging-fee-cliff \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"length_cm":44.5,"width_cm":34,"height_cm":20.8,"unit_weight_kg":1.4,"channels":["amazon_fba_us","ups_ground","fedex_ground"],"unit_price_usd":29.99,"zone":"5_6","annual_units":12000,"tolerance_mm":2}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/packaging-fee-cliff
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-packaging-fee-cliff
