For multi-source checks, see [UnitCostLab Live-Data Recipes](https://apify.com/unitcostlab/unitcostlab-live-data-recipes).

# UnitCostLab Trade, Tariffs & Sourcing $0.12–$0.24

Connect to `/mcp` for all 3 tools. In Standby, authenticate with an Apify token. Call `tools/list` to check required fields or read `GET /openapi.json`. For REST, send just the payload object to the chosen endpoint.

## Dataset Run example

Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.

```json
{
  "tool": "calculate_cn_us_landed_cost",
  "payload": {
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
}
```

A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.

## Choose a tool

| ID | MCP tool | REST route | PPE units | Task and input |
| --- | --- | --- | --- | --- |
| #1 | `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 credits (`$0.12`) | China/HK -> US landed cost, HTSUS 2026 tariffs, Sec 301/232, CBP fees, AD/CVD or carrier comparison. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. |
| #4 | `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 credits (`$0.24`) | Screen Chinese suppliers, payees, owners or 18-digit USCCs against DHS UFLPA, OFAC SDN & BIS. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). |
| #5 | `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 credits (`$0.24`) | Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs & CPSC test-lab accreditation. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). |

## Billing

One `unitcost-credit` costs $0.01. Each successful tool call costs $0.12–$0.24, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.
