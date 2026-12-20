---
name: unitcostlab-cn-us-landed-cost
description: "Use when quoting China/HK-to-US landed cost, 2026 HTSUS MFN + Sec. 301 (9903.05.31)/232 duties, CBP MPF/HMF, or air/ocean freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker."
homepage: https://api.unitcostlab.com/tools/cn-us-landed-cost
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/cn-us-landed-cost
  openapi_url: https://api.unitcostlab.com/openapi/cn-us-landed-cost.json
---

# Landed Cost

Use when quoting China/HK-to-US landed cost, 2026 HTSUS MFN + Sec. 301 (9903.05.31)/232 duties, CBP MPF/HMF, or air/ocean freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `calculate_cn_us_landed_cost` with [Streamable HTTP](https://api.unitcostlab.com/mcp/cn-us-landed-cost) or send `POST https://api.unitcostlab.com/v1/cn-us-landed-cost`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/cn-us-landed-cost.md) · [OpenAPI](https://api.unitcostlab.com/openapi/cn-us-landed-cost.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "hts_code": "9504.40.0000",
  "origin_country": "CN",
  "destination_country": "US",
  "unit_fob_usd": 2.4,
  "quantity": 500,
  "shipping_mode": "express_air",
  "unit_weight_kg": 0.08,
  "carton_cm": {
    "length": 50,
    "width": 40,
    "height": 30
  },
  "units_per_carton": 100,
  "target_audience": "adult_collectible_14plus",
  "include_cpsc_recalls": false,
  "compare_shipping": true,
  "other_costs_usd": 150,
  "pricing": {
    "sale_price_usd": 12.99,
    "selling_fee_pct": 15,
    "fulfillment_per_unit_usd": 2.5,
    "sellable_units": 480,
    "target_margin_pct": 30
  }
}
```
