# UnitCostLab — China to US Landed Cost, Tariff, Freight & Margin Calculator (Remote MCP Server)

Calculate exact China/HK-to-US import landed cost, stacked tariffs, freight, and profit margin from unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Use when quoting US import duties (HTSUS MFN, Section 301 including 9903.05.31, Section 232, exclusions), CBP MPF/HMF fees, express/air/ocean shipping comparisons, or AD/CVD and UFLPA warnings. Returns itemized per-unit landed cost, duty stack, freight_quotes_usd comparison, margin/max-FOB math, and meta.quote_status. For target-margin reverse FOB negotiation across MOQ tiers use calculate_max_fob_reverse; for FBA/UPS/FedEx carton resize cliffs use check_packaging_fee_cliff. Dated USITC estimate; confirm with a licensed customs broker.

- **MCP Tool Name**: `calculate_cn_us_landed_cost`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/cn-us-landed-cost`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/cn-us-landed-cost`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/cn-us-landed-cost.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cn-us-landed-cost`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border Trade & Customs`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cn-us-landed-cost": {
      "url": "https://api.unitcostlab.com/mcp/cn-us-landed-cost",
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
curl -X POST https://api.unitcostlab.com/v1/cn-us-landed-cost \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"hts_code":"9504.40.0000","origin_country":"CN","destination_country":"US","unit_fob_usd":2.4,"quantity":500,"shipping_mode":"express_air","unit_weight_kg":0.08,"carton_cm":{"length":50,"width":40,"height":30},"units_per_carton":100,"target_audience":"adult_collectible_14plus","include_cpsc_recalls":false,"compare_shipping":true,"other_costs_usd":150,"pricing":{"sale_price_usd":12.99,"selling_fee_pct":15,"fulfillment_per_unit_usd":2.5,"sellable_units":480,"target_margin_pct":30}}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/cn-us-landed-cost
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cn-us-landed-cost
