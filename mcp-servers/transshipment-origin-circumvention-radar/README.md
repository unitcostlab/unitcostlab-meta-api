# UnitCostLab — Third-Country Transshipment & US AD/CVD Anti-Circumvention Radar (Remote MCP Server)

Use before clearing a Vietnam, ASEAN, or Mexico supplier shipment to detect China transshipment and US AD/CVD anti-circumvention risk. Requires exporter_name, claimed_origin_country (ISO-2), and hs_code_6 (6 digits). Compares inbound China HS6 customs flows vs outbound US exports, local workforce size, and US AD/CVD circumvention orders. $0.85/call ($0 on errors). Customs transshipment and AD/CVD screening only; not formal CBP binding ruling counsel.

Dual-side customs HS6 tariff-shift × China origin share × US AD/CVD audit — $0.85/call.

- **MCP Tool Name**: `audit_transshipment_adcvd_circumvention`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/transshipment-origin-circumvention-radar`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/transshipment-origin-circumvention-radar`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/transshipment-origin-circumvention-radar.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/transshipment-origin-circumvention-radar`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border Customs Compliance, Tariff Shift & AD/CVD Anti-Circumvention`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-transshipment-origin-circumvention-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/transshipment-origin-circumvention-radar",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `exporter_name` *(required)* — Legal or trading name of the third-country exporter/supplier (e.g. "Viet Star Solar Aluminum Co Ltd").
- `claimed_origin_country` *(required)* — ISO-2 country code claimed as country of origin on the invoice/CO (e.g. "VN", "MX", "MY", "TH").
- `hs_code_6` *(required)* — 6-digit Harmonized System (HS6) commodity code exported to the US (e.g. "760421", "854143").
- `destination_country` — ISO-2 destination market country code (default "US").
- `lookback_months` — Customs shipment lookback window in months for inbound vs outbound comparison (default 12).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/transshipment-origin-circumvention-radar \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"exporter_name":"Viet Star Solar Aluminum Co Ltd","claimed_origin_country":"VN","hs_code_6":"760421"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/transshipment-origin-circumvention-radar
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/transshipment-origin-circumvention-radar.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-transshipment-origin-circumvention-radar
