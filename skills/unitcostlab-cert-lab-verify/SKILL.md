---
name: unitcostlab-cert-lab-verify
description: "Use before buying electronics, batteries, medical devices, or kids goods to audit UL cell-vs-product scope, FCC Covered List labs, live openFDA 510(k)/recalls, and CPSC labs. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). Returns risk level, scope/holder conflicts, lab restrictions, and verification checklists. $0.24/call ($0 on errors). Records alone do not authenticate PDFs; confirm marks on official portals."
homepage: https://api.unitcostlab.com/tools/cert-lab-verify
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.24"
  mcp_url: https://api.unitcostlab.com/mcp/cert-lab-verify
  openapi_url: https://api.unitcostlab.com/openapi/cert-lab-verify.json
---

# Cert & Lab

Use before buying electronics, batteries, medical devices, or kids goods to audit UL cell-vs-product scope, FCC Covered List labs, live openFDA 510(k)/recalls, and CPSC labs. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). Returns risk level, scope/holder conflicts, lab restrictions, and verification checklists. $0.24/call ($0 on errors). Records alone do not authenticate PDFs; confirm marks on official portals.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `verify_product_cert_and_lab` with [Streamable HTTP](https://api.unitcostlab.com/mcp/cert-lab-verify) or send `POST https://api.unitcostlab.com/v1/cert-lab-verify`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/cert-lab-verify.md) · [OpenAPI](https://api.unitcostlab.com/openapi/cert-lab-verify.json) · [Pricing](https://api.unitcostlab.com/pricing)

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
