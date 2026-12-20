# UnitCostLab — China to US Landed Cost, Tariff, Freight & Margin Calculator (Remote MCP Server)

Use when quoting China/HK-to-US landed cost (中国出口美国/关税), 2026 HTSUS MFN + Sec. 301/232 & 9903.05.31 duties, CBP MPF/HMF, or freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker.

Calculate CN/HK-to-US HTSUS 2026 tariffs, Sec 301/232, CBP fees, freight & margin ($0.12/call).

- **MCP Tool Name**: `calculate_cn_us_landed_cost`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/cn-us-landed-cost`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/cn-us-landed-cost`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/cn-us-landed-cost.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cn-us-landed-cost`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border Trade & Customs`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `hts_code` — Use an exact 10-digit HTSUS code when possible. Supply hts_code or product_description.
- `product_description` — Product, material and use in English (5+ characters) or common Chinese sourcing terms (2+).
- `origin_country` — Export origin country code: CN (China) or HK (Hong Kong).
- `destination_country` — Import destination country code (US).
- `unit_fob_usd` *(required)* — USD per imported unit or factory CSV/TSV with freight bids.
- `quantity` *(required)* — Imported units. Use pairs for a rate per pair.
- `shipping_mode` — Primary shipping mode: express_air, air_freight, ocean_lcl, or ocean_fcl.
- `freight_usd` — USD total (zero explicit) or 2–4 FOB freight bids. With a sheet supply etd_date, omit freight_quotes_usd and compare_shipping.
- `freight_quotes_usd` — Compare 2–4 carrier totals for the same shipment, including shipping_mode. Exclude duties and CBP fees. No benchmarks or freight_usd.
- `unit_weight_kg` — Packed gross kg per imported unit.
- `net_weight_kg` — Shipment net kg, required for per-kg duties. Exclude packaging.
- `metal_weight_pct` — Aggregate applicable metal weight % per article for US note 16(c).
- `informational_material` — Chapter 49 only. Confirm eligibility for 9903.05.92 (publications, photographs or other informational materials). Defaults to true for 4901–4905 only.
- `other_costs_usd` — Shipment non-dutiable insurance, broker, inland delivery and other costs outside freight.
- `compare_shipping` — Compare all four modes with weight and packing, or only the modes included in freight_quotes_usd. Ocean HMF is recalculated.
- `pricing` — Set target_margin_pct for required price. Add sale_price_usd for contribution and separate FOB and freight ceilings. Fees plus margin must be below 100%.
- `carton_cm` — Outer dimensions in cm of one packed carton.
- `units_per_carton` — Units per carton. Omission with dimensions assumes a single carton.
- `target_audience` — Buyer age group: general, children_under_12, or adult_collectible_14plus (controls CPSC flags).
- `material_flags` — Optional material flags affecting Section 232/301 or safety rules (e.g., steel, aluminum, lithium_battery).
- `include_cpsc_recalls` — Set true to include live CPSC recall screening alongside tariff calculation.
- `etd_date` — Departure date YYYY-MM-DD for transit alerts only.
- `entry_date` — Expected CBP entry date YYYY-MM-DD. Rates remain on the stated snapshot.
- `transshipment_country` — Transit country for anti-circumvention screening. Does not change origin.
- `supplier_name` — Factory or supplier for local DHS UFLPA and OFAC SDN snapshot checks.
- `include_trade_remedy_radar` — Check AD/CVD order scope, transshipment and UFLPA sector risk. No AD/CVD duty is included.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/cn-us-landed-cost.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cn-us-landed-cost
