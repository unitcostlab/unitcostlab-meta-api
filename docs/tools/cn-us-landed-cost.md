# #1 Landed Cost

[Catalog](../tools/) · [Home](../../README.md)

Use when quoting China/HK-to-US landed cost, 2026 HTSUS MFN + Sec. 301 (9903.05.31)/232 duties, CBP MPF/HMF, or air/ocean freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/cn-us-landed-cost`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/cn-us-landed-cost) · `calculate_cn_us_landed_cost`
- [OpenAPI](https://api.unitcostlab.com/openapi/cn-us-landed-cost.json) · [MCP setup](../../mcp-servers/cn-us-landed-cost/README.md) · [Agent skill](../../skills/unitcostlab-cn-us-landed-cost/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/cn-us-landed-cost.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `hts_code` | string | conditional or optional | minLength 6, maxLength 16 | Use an exact 10-digit HTSUS code when possible. Supply hts_code or product_description. |
| `product_description` | string | conditional or optional | minLength 2, maxLength 400 | Product, material and use in English (5+ characters) or common Chinese sourcing terms (2+). |
| `origin_country` | string | conditional or optional | default "CN", enum ["CN", "HK"] | Export origin country code: CN (China) or HK (Hong Kong). |
| `destination_country` | string | conditional or optional | default "US", enum ["US"] | Import destination country code (US). |
| `unit_fob_usd` | union | yes | — | USD per imported unit or factory CSV/TSV with freight bids. |
| `quantity` | integer | yes | minimum 1, maximum 10000000 | Imported units. Use pairs for a rate per pair. |
| `shipping_mode` | string | conditional or optional | default "express_air", enum ["express_air", "air_freight", "ocean_lcl", "ocean_fcl"] | Primary shipping mode: express_air, air_freight, ocean_lcl, or ocean_fcl. |
| `freight_usd` | union | conditional or optional | — | USD total (zero explicit) or 2–4 FOB freight bids. With a sheet supply etd_date, omit freight_quotes_usd and compare_shipping. |
| `freight_quotes_usd` | object | conditional or optional | — | Compare 2–4 carrier totals for the same shipment, including shipping_mode. Exclude duties and CBP fees. No benchmarks or freight_usd. |
| `unit_weight_kg` | number | conditional or optional | maximum 10000, exclusiveMinimum 0 | Packed gross kg per imported unit. |
| `net_weight_kg` | number | conditional or optional | maximum 100000000000, exclusiveMinimum 0 | Shipment net kg, required for per-kg duties. Exclude packaging. |
| `metal_weight_pct` | number | conditional or optional | minimum 0, maximum 100 | Aggregate applicable metal weight % per article for US note 16(c). |
| `informational_material` | boolean | conditional or optional | — | Chapter 49 only. Confirm eligibility for 9903.05.92 (publications, photographs or other informational materials). Defaults to true for 4901–4905 only. |
| `other_costs_usd` | number | conditional or optional | minimum 0, maximum 5000000 | Shipment non-dutiable insurance, broker, inland delivery and other costs outside freight. |
| `compare_shipping` | boolean | conditional or optional | — | Compare all four modes with weight and packing, or only the modes included in freight_quotes_usd. Ocean HMF is recalculated. |
| `pricing` | object | conditional or optional | — | Set target_margin_pct for required price. Add sale_price_usd for contribution and separate FOB and freight ceilings. Fees plus margin must be below 100%. |
| `carton_cm` | object | conditional or optional | — | Outer dimensions in cm of one packed carton. |
| `units_per_carton` | integer | conditional or optional | minimum 1, maximum 100000 | Units per carton. Omission with dimensions assumes a single carton. |
| `target_audience` | string | conditional or optional | default "general", enum ["general", "children_under_12", "adult_collectible_14plus"] | Buyer age group: general, children_under_12, or adult_collectible_14plus (controls CPSC flags). |
| `material_flags` | array | conditional or optional | maxItems 8, default [] | Optional material flags affecting Section 232/301 or safety rules (e.g., steel, aluminum, lithium_battery). |
| `include_cpsc_recalls` | boolean | conditional or optional | default true | Set true to include live CPSC recall screening alongside tariff calculation. |
| `etd_date` | string | conditional or optional | — | Departure date YYYY-MM-DD for transit alerts only. |
| `entry_date` | string | conditional or optional | — | Expected CBP entry date YYYY-MM-DD. Rates remain on the stated snapshot. |
| `transshipment_country` | string | conditional or optional | — | Transit country for anti-circumvention screening. Does not change origin. |
| `supplier_name` | string | conditional or optional | minLength 2, maxLength 200 | Factory or supplier for local DHS UFLPA and OFAC SDN snapshot checks. |
| `include_trade_remedy_radar` | boolean | conditional or optional | default true | Check AD/CVD order scope, transshipment and UFLPA sector risk. No AD/CVD duty is included. |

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
