# #5 Cert & Lab

[Catalog](../tools/) · [Home](../../README.md)

Use before buying electronics, batteries, medical devices, or kids goods to audit UL cell-vs-product scope, FCC Covered List labs, live openFDA 510(k)/recalls, and CPSC labs. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). Returns risk level, scope/holder conflicts, lab restrictions, and verification checklists. $0.24/call ($0 on errors). Records alone do not authenticate PDFs; confirm marks on official portals.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/cert-lab-verify`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/cert-lab-verify) · `verify_product_cert_and_lab`
- [OpenAPI](https://api.unitcostlab.com/openapi/cert-lab-verify.json) · [MCP setup](../../mcp-servers/cert-lab-verify/README.md) · [Agent skill](../../skills/unitcostlab-cert-lab-verify/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/cert-lab-verify.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `mark_documents` | object | conditional or optional | — | Compare US finished-product marks from authorized redacted fields, copied headings, CSV/TSV, Markdown or one HTML table with a definition list. Keep As Of, Retrieved On and Source URL if present. Dates YYYY-MM-DD. No live portal authentication. |
| `device_record` | object | conditional or optional | — | Caller-supplied 510(k) comparison record. A matching model is not independent FDA verification. |
| `product_type` | string | yes | minLength 2, maxLength 200 | Product description/category (e.g. 10000mAh portable lithium power bank with Bluetooth tracker). |
| `product_model` | string | conditional or optional | minLength 2, maxLength 80 | Exact label model for UL, FCC or FDA. Preserve leading zeroes and suffixes. |
| `fda_udi_di` | string | conditional or optional | — | Primary GS1 UDI-DI from the base package. Exclude serial, lot, date and barcode application identifiers. |
| `fda_lot` | string | conditional or optional | — | Lot on this device. Compared locally with explicit lots in an open FDA recall notice. |
| `include_udi_lookup` | boolean | conditional or optional | — | Check public UDI and open recall records when given a model or primary DI. Defaults on with live FDA lookup. |
| `fda_product_code` | string | conditional or optional | — | Three-letter FDA medical device product code (e.g., QKO) for live openFDA lookup. |
| `product_scope` | string | conditional or optional | default "end_product", enum ["end_product", "battery_cell_only", "power_adapter_only", "component_subassembly"] | What the certificate actually covers: end_product, battery_cell_only, power_adapter_only, or component_subassembly. |
| `has_wireless_rf` | boolean | conditional or optional | default false | Set true if the product contains Bluetooth, Wi-Fi, cellular, or other intentional RF emitters. |
| `claim_type` | string | conditional or optional | default "unknown", enum ["test_report_only", "certification_mark_listing", "unknown"] | Evidence format presented: test_report_only, certification_mark_listing, or unknown. |
| `fcc_id` | string | conditional or optional | minLength 3, maxLength 40 | FCC ID (3 or 5-char Grantee Code + Product Code). |
| `fcc_authorization_type` | string | conditional or optional | default "unknown", enum ["fcc_id", "fcc_sdoc", "unknown"] | Claimed FCC authorization path: fcc_id, fcc_sdoc, or unknown. |
| `ul_file_number` | string | conditional or optional | minLength 3, maxLength 30 | UL File Number (e.g. E123456). |
| `ul_standard` | string | conditional or optional | minLength 2, maxLength 40 | Claimed UL standard (e.g. UL 2056, UL 1642, UL 2849). |
| `fda_registration_number` | string | conditional or optional | — | 7-12 digit FDA Establishment Registration or FEI number (queried live against official openFDA API). |
| `fda_510k_number` | string | conditional or optional | — | 510(k), De Novo or original PMA number. BK requires manual CBER review. |
| `cpsc_lab_id` | string | conditional or optional | — | 4-5 digit official CPSC Accepted Testing Lab ID. |
| `cpsc_scopes` | array | conditional or optional | minItems 1, maxItems 8 | Exact rules or test clauses for cpsc_lab_id, such as 16 CFR 1501. Returns zero-based indices. |
| `lab_name` | string | conditional or optional | minLength 2, maxLength 160 | Testing laboratory name to check against FCC Covered List and CPSC accreditation. |
| `lab_country` | string | conditional or optional | — | Two-letter ISO country code where the test lab is located. |
| `lab_accreditations` | array | conditional or optional | maxItems 8, default [] | Claimed lab accreditations (e.g., ISO/IEC 17025, NVLAP, A2LA, CNAS). |
| `certificate_holder_name` | string | conditional or optional | minLength 2, maxLength 200 | Entity named as holder on the certificate or test report. |
| `listing_manufacturer_name` | string | conditional or optional | minLength 2, maxLength 200 | Manufacturer or brand entity listed on the product/marketplace. |
| `target_marketplace` | string | conditional or optional | default "amazon_us", enum ["amazon_us", "amazon_uk", "tiktok_shop_us", "us_customs_cbp"] | Target marketplace or authority: amazon_us, amazon_uk, tiktok_shop_us, or us_customs_cbp. |
| `include_live_fda_lookup` | boolean | conditional or optional | default true | Set true to query live openFDA registration, 510(k), UDI, and recall endpoints. |

## Example request body

```json
{
  "product_type": "10000mAh portable lithium power bank with Bluetooth tracker",
  "product_scope": "end_product",
  "has_wireless_rf": true,
  "claim_type": "certification_mark_listing",
  "fcc_authorization_type": "fcc_sdoc",
  "ul_standard": "UL 1642",
  "lab_name": "Shenzhen Huatongwei Testing Lab",
  "lab_country": "CN",
  "lab_accreditations": [
    "CNAS"
  ],
  "certificate_holder_name": "Dongguan Xinyuan Energy Co., Ltd.",
  "listing_manufacturer_name": "ApexVolt USA Brand LLC",
  "target_marketplace": "amazon_us",
  "include_live_fda_lookup": false
}
```
