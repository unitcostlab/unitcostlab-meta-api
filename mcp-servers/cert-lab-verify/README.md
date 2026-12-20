# UnitCostLab — UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier (Remote MCP Server)

Use before buying electronics, batteries, medical devices, or kids goods to audit UL cell-vs-product scope, FCC Covered List labs, live openFDA 510(k)/recalls, and CPSC labs. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). Returns risk level, scope/holder conflicts, lab restrictions, and verification checklists. $0.24/call ($0 on errors). Records alone do not authenticate PDFs; confirm marks on official portals.

Audit UL scope, FCC Covered List labs, live openFDA 510(k)/recalls & CPSC lab status ($0.24/call).

- **MCP Tool Name**: `verify_product_cert_and_lab`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/cert-lab-verify`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/cert-lab-verify`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/cert-lab-verify.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cert-lab-verify`
- **Category**: Trade, Tariffs & Sourcing (`Quality Assurance & Lab Forensics`)
- **Pricing**: $0.24 / call (24 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cert-lab-verify": {
      "url": "https://api.unitcostlab.com/mcp/cert-lab-verify",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `mark_documents` — Compare US finished-product marks from authorized redacted fields, copied headings, CSV/TSV, Markdown or one HTML table with a definition list. Keep As Of, Retrieved On and Source URL if present. Dates YYYY-MM-DD. No live portal authentication.
- `device_record` — Caller-supplied 510(k) comparison record. A matching model is not independent FDA verification.
- `product_type` *(required)* — Product description/category (e.g. 10000mAh portable lithium power bank with Bluetooth tracker).
- `product_model` — Exact label model for UL, FCC or FDA. Preserve leading zeroes and suffixes.
- `fda_udi_di` — Primary GS1 UDI-DI from the base package. Exclude serial, lot, date and barcode application identifiers.
- `fda_lot` — Lot on this device. Compared locally with explicit lots in an open FDA recall notice.
- `include_udi_lookup` — Check public UDI and open recall records when given a model or primary DI. Defaults on with live FDA lookup.
- `fda_product_code` — Three-letter FDA medical device product code (e.g., QKO) for live openFDA lookup.
- `product_scope` — What the certificate actually covers: end_product, battery_cell_only, power_adapter_only, or component_subassembly.
- `has_wireless_rf` — Set true if the product contains Bluetooth, Wi-Fi, cellular, or other intentional RF emitters.
- `claim_type` — Evidence format presented: test_report_only, certification_mark_listing, or unknown.
- `fcc_id` — FCC ID (3 or 5-char Grantee Code + Product Code).
- `fcc_authorization_type` — Claimed FCC authorization path: fcc_id, fcc_sdoc, or unknown.
- `ul_file_number` — UL File Number (e.g. E123456).
- `ul_standard` — Claimed UL standard (e.g. UL 2056, UL 1642, UL 2849).
- `fda_registration_number` — 7-12 digit FDA Establishment Registration or FEI number (queried live against official openFDA API).
- `fda_510k_number` — 510(k), De Novo or original PMA number. BK requires manual CBER review.
- `cpsc_lab_id` — 4-5 digit official CPSC Accepted Testing Lab ID.
- `cpsc_scopes` — Exact rules or test clauses for cpsc_lab_id, such as 16 CFR 1501. Returns zero-based indices.
- `lab_name` — Testing laboratory name to check against FCC Covered List and CPSC accreditation.
- `lab_country` — Two-letter ISO country code where the test lab is located.
- `lab_accreditations` — Claimed lab accreditations (e.g., ISO/IEC 17025, NVLAP, A2LA, CNAS).
- `certificate_holder_name` — Entity named as holder on the certificate or test report.
- `listing_manufacturer_name` — Manufacturer or brand entity listed on the product/marketplace.
- `target_marketplace` — Target marketplace or authority: amazon_us, amazon_uk, tiktok_shop_us, or us_customs_cbp.
- `include_live_fda_lookup` — Set true to query live openFDA registration, 510(k), UDI, and recall endpoints.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/cert-lab-verify \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_type":"10000mAh portable lithium power bank with Bluetooth tracker","product_scope":"end_product","has_wireless_rf":true,"claim_type":"certification_mark_listing","fcc_authorization_type":"fcc_sdoc","ul_standard":"UL 1642","lab_name":"Shenzhen Huatongwei Testing Lab","lab_country":"CN","lab_accreditations":["CNAS"],"certificate_holder_name":"Dongguan Xinyuan Energy Co., Ltd.","listing_manufacturer_name":"ApexVolt USA Brand LLC","target_marketplace":"amazon_us","include_live_fda_lookup":false}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/cert-lab-verify
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/cert-lab-verify.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cert-lab-verify
