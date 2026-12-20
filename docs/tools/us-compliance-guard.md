# #3 US Product Compliance, CPSC eFiling & Listing Copy Linter

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/us-compliance-guard) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/us-compliance-guard.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fus-compliance-guard/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/us-compliance-guard`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/us-compliance-guard` (`check_us_product_compliance`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/us-compliance-guard` (`v1.6.1`, `status: active`)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** Product Safety & Marketplace Compliance  
> **Target Audience:** Catalog QA pipelines, compliance teams & listing agents  
> **Latency Target:** <50ms local / <3s live CPSC recall · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, mandatory certificate triggers, risky claim flags, and live CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication.

**Tags:** `us-compliance` `cpsc-efiling` `amazon-compliance` `marketplace-compliance` `listing-linter` `epa-fifra` `fda-claims` `ftc-made-in-usa` `prop-65` `cpc-certificate` `cpsc-recalls` `ecommerce-sourcing`

## Supported Scenarios (3 Built-In Presets)

- **2026 CPSC eFiling & ACE PGA Field Readiness Audit** — Check entry date, route and missing fields. A new manufacturer can require a new CPC and registry version even when all three IDs are present.
- **Amazon Listing Copy Linter (EPA FIFRA, FDA, FTC & CA Prop 65)** — Pre-publish deterministic lint catching pesticide, disease, UL, Made-in-USA, and Prop 65 copy traps.
- **Screen active listings against a recalled model and lot** — Separate a matching lot from a replacement lot and unidentified listings. Verify the original notice before acting.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `change_documents` | object ({ previous_cpc, order, report, lab_accreditation, cpc, ... }) | No | — | Compare a children’s product factory change from redacted fields, CSV/TSV or one table. Dates YYYY-MM-DD, clauses separated by semicolons. Include Product ID and Certifier ID on the new CPC for reference filing. Directory scope is dated, not historical approval. No personal data. |
| `recall_watch` | object ({ notice_ref, listings }) | No | — | Compare seller listings to the caller-provided recall brand, model and lot_code on this request. Does not verify the notice. |
| `product_description` | string | **Yes** | minLen: `5`, maxLen: `400` | Product title, description, or US listing copy to screen for safety rules and restricted claims. |
| `hts_code` | string | No | — | Optional 6/8/10-digit USITC HTSUS code. |
| `upc` | string | No | — | 8-14 digit GTIN/UPC string preserving leading zeros. |
| `brand` | string | No | minLen: `1`, maxLen: `80` | Brand name used for CPSC SaferProducts recall matching. |
| `model` | string | No | minLen: `1`, maxLen: `80` | Product model or SKU identifier for targeted recall matching. |
| `lot_code` | string | No | minLen: `2`, maxLen: `60` | Product lot or batch. Compared locally only. Never supply customer or contact data. |
| `material_change` | enum (`component_only`, `component_scope_unknown`, `product_design`, `production_process`, `manufacturer`) | No | — | Change after certification that may affect compliance. component_only requires evidence that the effect is isolated. |
| `change_evidence` | array<enum (`scope_review`, `prior_reports`, `accepted_lab_retest`, `replacement_cpc`, `current_registry_version`)> | No | default: `[]`, maxItems: `5` | Names of evidence held for the current revision. No files or personal details. |
| `target_audience` | enum (`general`, `children_under_12`, `adult_collectible_14plus`) | No | default: `"general"` | Intended buyer segment: general, children_under_12 (triggers CPSC CPC), or adult_collectible_14plus. |
| `material_flags` | array<enum (`steel`, `aluminum`, `lithium_battery`, `button_battery`, `wireless_rf`, `food_contact`, ...)> | No | default: `[]`, maxItems: `9` | Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood). |
| `sales_channel` | enum (`amazon_us`, `shopify_us`, `tiktok_shop_us`, `general_import`) | No | default: `"amazon_us"` | Target US channel: amazon_us, shopify_us, tiktok_shop_us, or general_import. |
| `include_cpsc_recalls` | boolean | No | default: `true` | Set true to query live CPSC SaferProducts recalls alongside deterministic rule screening. |
| `entry_date` | string | No | format: `date` | US consumption entry or withdrawal date. Defaults to current UTC date. |
| `entry_route` | enum (`standard`, `ftz_withdrawal`, `international_mail`, `domestic`) | No | — | US customs entry pathway controlling CPSC eFiling effective dates: standard, ftz_withdrawal, international_mail, or domestic. |
| `pga_mode` | enum (`full`, `reference`) | No | default: `"full"` | CPSC ACE PGA message set mode: full or reference. |
| `pga_fields` | array<enum (`product_id`, `citation_codes`, `manufacture_date`, `manufacture_place`, `test_date`, `testing_lab`, ...)> | No | default: `[]`, maxItems: `7` | Field names already prepared. Do not submit actual contact information. |
| `listing_title` | string | No | minLen: `1`, maxLen: `300` | Optional Amazon/TikTok/Shopify listing title to lint for EPA FIFRA, FDA disease/approved, UL/FCC/Made-in-USA claim violations. |
| `bullet_points` | array<string> | No | maxItems: `10` | Optional listing bullet points to scan for prohibited claims & adult-collectible toy-keyword leaks. |
| `a_plus_text` | string | No | minLen: `1`, maxLen: `3000` | Optional A+ / PDP description text for deterministic copy-compliance linting. |
| `bom_materials` | array<string> | No | maxItems: `15` | Optional BOM materials (e.g. PVC, brass, polyurethane foam) for California Prop 65 2025-2028 named-chemical short-form warning checks. |
| `origin_country` | string | No | default: `"CN"` | 2-letter ISO manufacturing origin (triggers FTC Made in USA conflict if non-US origin claims Made in USA). |
| `target_states` | array<string> | No | default: `["CA"]`, maxItems: `10` | Target US destination states (defaults to ["CA"] for Prop 65 enforcement coverage). |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/us-compliance-guard" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
  "hts_code": "9504.40.0000",
  "upc": "019621412345",
  "target_audience": "adult_collectible_14plus",
  "material_flags": [
    "magnets"
  ],
  "sales_channel": "amazon_us",
  "include_cpsc_recalls": true
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/us-compliance-guard` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/us-compliance-guard` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_us_product_compliance`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_us_product_compliance",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/us-compliance-guard` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Amazon Listing Copy Linter (EPA FIFRA, FDA, FTC & CA Prop 65)](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/amazon-listing-copy-linter-epa-fifra-fda-ftc-ca-prop-65) (`unitcostlab-compliance-legal-mcp`)
- [Screen active listings against a recalled model and lot](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/screen-active-listings-against-a-recalled-model-and-lot) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
