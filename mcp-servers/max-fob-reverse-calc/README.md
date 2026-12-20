# UnitCostLab — Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver (Remote MCP Server)

Use before negotiating CN/HK factory bids when working backward from US retail price and target margin to solve max whole-cent FOB across MOQ tiers. Supply US retail price, target margin %, product/HTS info, and optional supplier MOQ quotes. Returns max_unit_fob_usd ceiling, ranked supplier bids, and break-even units so quotes protect margin. $0.03/call ($0 on errors). Dated USITC/carrier estimate; confirm final duties with broker.

- **MCP Tool Name**: `calculate_max_fob_reverse`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/max-fob-reverse-calc`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/max-fob-reverse-calc`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/max-fob-reverse-calc.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/max-fob-reverse-calc`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border Pricing & Sourcing Economics`)
- **Pricing**: $0.03 / call (3 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `retail_price_usd` *(required)* — USD per sellable unit, before selling fees. Use whole cents.
- `target_net_margin_pct` — Target contribution as % of sales after all supplied costs. Rates allow up to four decimals.
- `hts_code` — 6, 8 or 10 digit HTSUS. Use instead of duty_rate_pct.
- `duty_rate_pct` — Total ad valorem rate for a manual scenario. Omit with HTS.
- `chapter99_applies` — Chapter 99 entry threshold for a manual duty rate. Defaults to true for a positive rate.
- `origin_country` — Two-letter ISO origin country code for export tariff treatment (e.g., CN or HK).
- `entry_date` — Expected CBP entry date YYYY-MM-DD. Rates remain on the stated snapshot.
- `material_flags` — Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood).
- `metal_weight_pct` — Aggregate applicable metal weight % per article for US note 16(c).
- `informational_material` — Chapter 49 only. Confirm eligibility for 9903.05.92 (publications, photographs or other informational materials). Defaults to true for 4901–4905 only.
- `net_weight_kg` — Net shipment kg excluding packaging. Scaled by quantity for identical MOQ units.
- `quantity` — Imported units. Use pairs for a rate per pair.
- `sellable_units` — Units sold from this shipment. Defaults to quantity.
- `shipping_mode` — Freight mode for cost modeling: express_air, air_freight, ocean_lcl, or ocean_fcl.
- `freight_per_unit_usd` — Freight per imported unit across MOQs. With no freight or packing data the illustrative fallback is $0.85.
- `freight_usd` — Total freight for quantity and shipping_mode, excluding duty. Mutually exclusive with per-unit freight and carrier comparisons.
- `freight_quotes_usd` — Compare 2–4 carrier totals for the same shipment, including shipping_mode. Exclude duties and CBP fees. No benchmarks or freight_usd.
- `unit_weight_kg` — Packed gross kg per imported unit.
- `units_per_carton` — Units per carton. Omission with dimensions assumes a single carton.
- `carton_cm` — Master carton for benchmark freight. Supply units_per_carton and gross unit_weight_kg too.
- `compare_shipping` — Compare all four modes with weight and packing, or only the modes included in freight_quotes_usd. Ocean HMF is recalculated.
- `other_costs_usd` — Fixed non-dutiable costs per shipment, also applied once at each MOQ.
- `platform_referral_fee_pct` — Marketplace referral/commission fee percentage (e.g., 15 for standard Amazon referral fee).
- `fulfillment_fee_usd` — Per sellable unit. Overrides the modeled FBA fee and disables modeled trim savings.
- `package_dims` — FBA retail unit. Optional resize costs are non-dutiable buyer expenses for one order.
- `target_acos_pct` — Ad spend as a percentage of total revenue.
- `returns_allowance_pct` — Expected customer return/refund rate percentage deducted from net margin.
- `other_variable_cost_usd` — Other cost per sellable unit.
- `supplier_quotes` — Optional array of up to 6 supplier MOQ quotes (unit_fob_usd, moq_units, lead_time_days) to rank against the ceiling.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/max-fob-reverse-calc.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-max-fob-reverse-calc
