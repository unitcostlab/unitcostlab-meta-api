# #4 Supplier Audit

[Catalog](../tools/) · [Home](../../README.md)

Use before wiring a deposit to a China/HK factory or trader to check 18-digit GB 32100 USCC, proxy-export risk, and DHS UFLPA/OFAC/BIS/CMIC sanctions. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps. $0.24/call ($0 on errors). Screening only; not legal clearance or on-site audit.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/china-supplier-audit`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/china-supplier-audit) · `audit_china_supplier`
- [OpenAPI](https://api.unitcostlab.com/openapi/china-supplier-audit.json) · [MCP setup](../../mcp-servers/china-supplier-audit/README.md) · [Agent skill](../../skills/unitcostlab-china-supplier-audit/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/china-supplier-audit.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `supplier_name` | string | yes | minLength 2, maxLength 200 | Primary Chinese or English legal name of the supplier/seller being audited. |
| `payment_documents` | object | conditional or optional | — | Compare mainland corporate deposits locally. Redacted English/Chinese fields, one-record CSV/TSV or a single table. Use YYYY-MM-DD, USD/EUR/CNY/HKD and opaque beneficiary refs only. No account numbers, people or contact details. |
| `supplier_name_en` | string | conditional or optional | minLength 2, maxLength 200 | Optional English trade or legal name of the supplier for sanctions matching. |
| `beneficiary_name` | string | conditional or optional | minLength 2, maxLength 200 | Corporate payee only. No bank numbers. |
| `exporter_name` | string | conditional or optional | minLength 2, maxLength 200 | Named exporter of record if different from the seller (screens R13 proxy-export gaps). |
| `manufacturer_name` | string | conditional or optional | minLength 2, maxLength 200 | Actual manufacturing factory name if different from the trading company. |
| `beneficiary_uscc` | string | conditional or optional | — | 18-digit China Unified Social Credit Code (GB 32100) of the payment beneficiary. |
| `exporter_uscc` | string | conditional or optional | — | 18-digit China USCC of the exporter of record. |
| `manufacturer_uscc` | string | conditional or optional | — | 18-digit China USCC of the manufacturing factory. |
| `verify_registration` | boolean | conditional or optional | default false | Send only the seller USCC to GLEIF. Compare current LEI legal names. Limited coverage, not GSXT. |
| `owners` | array | conditional or optional | minItems 1, maxItems 8 | Direct corporate owners of the supplier, one row per owner. No individuals or indirect shares. Local screening only. |
| `include_trade_signals` | boolean | conditional or optional | default false | Opt in to send only the supplier name to Monid/Tendata for candidate and prior-year import-line counts. Requires configured gateway. |
| `uscc` | string | conditional or optional | — | 18-character China Unified Social Credit Code (GB 32100-2015). |
| `city_or_address` | string | conditional or optional | minLength 2, maxLength 240 | Registered city, province, or factory address (screens high-risk regions). |
| `business_scope` | string | conditional or optional | minLength 2, maxLength 800 | Registered Chinese/English business scope text to distinguish factory vs trading company. |
| `product_category` | string | conditional or optional | minLength 2, maxLength 80 | Product category being sourced (flags high-scrutiny UFLPA/export-control sectors). |
| `claimed_certifications` | array | conditional or optional | maxItems 12, default [] | List of certifications claimed by the supplier (e.g., ISO 9001, BSCI, UL). |
| `claimed_direct_us_exports` | boolean | conditional or optional | default false | Set true if the supplier claims direct US export history under its own license. |
| `provided_bol_count` | ['integer', 'null'] | conditional or optional | minimum 0, maximum 100000 | Caller assertion only. Never verifies direct exporting. |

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
