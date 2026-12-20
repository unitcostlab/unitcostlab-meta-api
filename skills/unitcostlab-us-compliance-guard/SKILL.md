---
name: unitcostlab-us-compliance-guard
description: "Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication."
homepage: https://api.unitcostlab.com/tools/us-compliance-guard
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/us-compliance-guard
  openapi_url: https://api.unitcostlab.com/openapi/us-compliance-guard.json
---

# Compliance Guard

Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `check_us_product_compliance` with [Streamable HTTP](https://api.unitcostlab.com/mcp/us-compliance-guard) or send `POST https://api.unitcostlab.com/v1/us-compliance-guard`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/us-compliance-guard.md) · [OpenAPI](https://api.unitcostlab.com/openapi/us-compliance-guard.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
  "hts_code": "9504.40.0000",
  "upc": "019621412345",
  "target_audience": "adult_collectible_14plus",
  "material_flags": [
    "magnets"
  ],
  "sales_channel": "amazon_us",
  "include_cpsc_recalls": true
}
```
