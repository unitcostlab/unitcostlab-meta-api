---
name: unitcostlab-china-supplier-audit
description: "Use before wiring a deposit to a China/HK factory or trader to check 18-digit GB 32100 USCC, proxy-export risk, and DHS UFLPA/OFAC/BIS/CMIC sanctions. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps. $0.24/call ($0 on errors). Screening only; not legal clearance or on-site audit."
homepage: https://api.unitcostlab.com/tools/china-supplier-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.24"
  mcp_url: https://api.unitcostlab.com/mcp/china-supplier-audit
  openapi_url: https://api.unitcostlab.com/openapi/china-supplier-audit.json
---

# Supplier Audit

Use before wiring a deposit to a China/HK factory or trader to check 18-digit GB 32100 USCC, proxy-export risk, and DHS UFLPA/OFAC/BIS/CMIC sanctions. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps. $0.24/call ($0 on errors). Screening only; not legal clearance or on-site audit.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `audit_china_supplier` with [Streamable HTTP](https://api.unitcostlab.com/mcp/china-supplier-audit) or send `POST https://api.unitcostlab.com/v1/china-supplier-audit`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/china-supplier-audit.md) · [OpenAPI](https://api.unitcostlab.com/openapi/china-supplier-audit.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "supplier_name": "东莞市华创精密模塑制造有限公司",
  "supplier_name_en": "Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.",
  "uscc": "91441900MA51ABCD10",
  "city_or_address": "Dongguan, Guangdong",
  "business_scope": "塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001",
  "product_category": "molding",
  "claimed_certifications": [
    "ISO 9001",
    "BSCI"
  ],
  "claimed_direct_us_exports": false,
  "provided_bol_count": 0
}
```
