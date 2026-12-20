# #5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/cert-lab-verify) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/cert-lab-verify.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcert-lab-verify/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/cert-lab-verify`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/cert-lab-verify` (`verify_product_cert_and_lab`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/cert-lab-verify` (`v1.6.0`, `status: active`)  
> **Price:** `24 credits` (`$0.24` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Quality Assurance & Lab Forensics  
> **Target Audience:** Marketplace gatekeepers, hardware importers & QA auditors  
> **Latency Target:** <50ms local / <1.5s live openFDA · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Verify supplier safety certificates and test lab credentials before purchasing electronics, medical devices, batteries, or children’s products. Use when auditing UL component-vs-end-product scope (e.g., UL 1642 cell vs. UL 2056 power bank), FCC grants/SDoC and FCC Covered List labs, live openFDA registration/510(k)/De Novo/PMA/UDI/recalls, CPSC accredited lab clauses, or holder-vs-manufacturer mismatches. Returns risk level, scope conflicts, and official verification checklists. For pre-publish product/listing rules and CPSC eFiling dates, use check_us_product_compliance. UL/FCC/BK require manual portal confirmation; records alone do not authenticate PDFs.

**Tags:** `certificate-verification` `fake-certificate` `fda-510k` `fda-udi` `openfda` `fcc-id` `sdoc` `fcc-covered-list` `ul-2056` `cpsc-lab` `testing-lab-audit` `amazon-compliance` `supply-chain-fraud`

## Supported Scenarios (3 Built-In Presets)

- **UL 1642 vs. UL 2056 & FCC Lab Scope Mismatch Detector** — Check the UL scope for the finished product. Review FCC grants and the specific test site in the official directories.
- **Live openFDA 510(k) & Establishment Registration Cross-Check** — Compare establishment and authorization, then verify the exact primary DI, current distribution status and open recall notices.
- **Check an FDA 510(k) claim against a device record** — Flag a borrowed clearance number when the label model conflicts with the supplied record. Keep FDA verification separate.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mark_documents` | object ({ label, certificate, product_iq, authorization, fcc_grant, ... }) | No | — | Compare US finished-product marks using authorized redacted text excerpts, one Label: value per line, dates YYYY-MM-DD. Directory copies are not live portal authentication. |
| `device_record` | object ({ number, product_code, models, status }) | No | — | Caller-supplied 510(k) comparison record. A matching model is not independent FDA verification. |
| `product_type` | string | **Yes** | minLen: `2`, maxLen: `200` | Product description/category (e.g. 10000mAh portable lithium power bank with Bluetooth tracker). |
| `product_model` | string | No | minLen: `2`, maxLen: `80` | Exact label model for UL, FCC or FDA. Preserve leading zeroes and suffixes. |
| `fda_udi_di` | string | No | — | Primary GS1 UDI-DI from the base package. Exclude serial, lot, date and barcode application identifiers. |
| `fda_lot` | string | No | — | Lot on this device. Compared locally with explicit lots in an open FDA recall notice. |
| `include_udi_lookup` | boolean | No | — | Check public UDI and open recall records when given a model or primary DI. Defaults on with live FDA lookup. |
| `fda_product_code` | string | No | — | — |
| `product_scope` | enum (`end_product`, `battery_cell_only`, `power_adapter_only`, `component_subassembly`) | No | default: `"end_product"` | — |
| `has_wireless_rf` | boolean | No | default: `false` | — |
| `claim_type` | enum (`test_report_only`, `certification_mark_listing`, `unknown`) | No | default: `"unknown"` | — |
| `fcc_id` | string | No | minLen: `3`, maxLen: `40` | FCC ID (3 or 5-char Grantee Code + Product Code). |
| `fcc_authorization_type` | enum (`fcc_id`, `fcc_sdoc`, `unknown`) | No | default: `"unknown"` | — |
| `ul_file_number` | string | No | minLen: `3`, maxLen: `30` | UL File Number (e.g. E123456). |
| `ul_standard` | string | No | minLen: `2`, maxLen: `40` | Claimed UL standard (e.g. UL 2056, UL 1642, UL 2849). |
| `fda_registration_number` | string | No | — | 7-12 digit FDA Establishment Registration or FEI number (queried live against official openFDA API). |
| `fda_510k_number` | string | No | — | 510(k), De Novo or original PMA number. BK requires manual CBER review. |
| `cpsc_lab_id` | string | No | — | 4-5 digit official CPSC Accepted Testing Lab ID. |
| `cpsc_scopes` | array<string> | No | minItems: `1`, maxItems: `8` | Exact rules or test clauses for cpsc_lab_id, such as 16 CFR 1501. Returns zero-based indices. |
| `lab_name` | string | No | minLen: `2`, maxLen: `160` | — |
| `lab_country` | string | No | — | — |
| `lab_accreditations` | array<string> | No | default: `[]`, maxItems: `8` | — |
| `certificate_holder_name` | string | No | minLen: `2`, maxLen: `200` | — |
| `listing_manufacturer_name` | string | No | minLen: `2`, maxLen: `200` | — |
| `target_marketplace` | enum (`amazon_us`, `amazon_uk`, `tiktok_shop_us`, `us_customs_cbp`) | No | default: `"amazon_us"` | — |
| `include_live_fda_lookup` | boolean | No | default: `true` | — |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/cert-lab-verify" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/cert-lab-verify` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/cert-lab-verify` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `verify_product_cert_and_lab`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "verify_product_cert_and_lab",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/cert-lab-verify` request without an API key to receive an `HTTP 402` quote for **$0.24 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Live openFDA 510(k) & Establishment Registration Cross-Check](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/live-openfda-510-k-establishment-registration-cross-check) (`unitcostlab-meta-api`)
- [UL 1642 vs. UL 2056 & FCC Lab Scope Mismatch Detector](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/ul-1642-vs-ul-2056-fcc-lab-scope-mismatch-detector) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `24 credits` (`$0.24`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
