# UnitCostLab — Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver (Remote MCP Server)

Find the highest whole-cent China/HK FOB bid that meets a US retail margin after fees, ads, freight, duties and losses. Compare up to six MOQ quotes, minimum sales, required shelf price, carrier alternatives and FBA resize costs. Read decision.action, max_fob_result.max_unit_fob_usd and meta.status before bidding. Use calculate_cn_us_landed_cost for a forward landed cost breakdown or check_packaging_fee_cliff for standalone FBA/UPS/FedEx optimization.

- **MCP Tool Name**: `calculate_max_fob_reverse`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/max-fob-reverse-calc`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/max-fob-reverse-calc`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/max-fob-reverse-calc.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/max-fob-reverse-calc`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border Pricing & Sourcing Economics`)
- **Pricing**: $0.03 / call (3 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-max-fob-reverse-calc": {
      "url": "https://api.unitcostlab.com/mcp/max-fob-reverse-calc",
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
curl -X POST https://api.unitcostlab.com/v1/max-fob-reverse-calc \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"retail_price_usd":44.99,"target_net_margin_pct":22,"hts_code":"9503.00.0073","origin_country":"CN","quantity":1000,"shipping_mode":"ocean_lcl","freight_per_unit_usd":0.95,"platform_referral_fee_pct":15,"target_acos_pct":15,"returns_allowance_pct":3,"package_dims":{"length_cm":44.5,"width_cm":34,"height_cm":20.8,"unit_weight_kg":1.4},"supplier_quotes":[{"label":"MOQ 500","moq":500,"quoted_fob_usd":7.5},{"label":"MOQ 1000","moq":1000,"quoted_fob_usd":6.15},{"label":"MOQ 3000","moq":3000,"quoted_fob_usd":5.5}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/max-fob-reverse-calc
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-max-fob-reverse-calc
