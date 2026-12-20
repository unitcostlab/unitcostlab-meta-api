# #36 Food listing allergens and recall lot QA

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/food-allergen-recall-qa) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/food-allergen-recall-qa.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Ffood-allergen-recall-qa/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/food-allergen-recall-qa`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/food-allergen-recall-qa` (`food_allergen_recall_qa`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/food-allergen-recall-qa` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** Food catalog quality  
> **Target Audience:** Grocery catalog and store QA teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before shipping or listing packaged foods to catch missing allergen declarations (milk, soy, sesame, nuts), generate GTIN/lot queries, and reconcile openFDA food recalls. Supply listing/label text, allergens, or barcode/lot plus optional up to 5 openFDA pages. Returns missing allergen flags and separates matched recalled lots from uncertain warehouse stock. $0.05/call ($0 on errors). Reconciles supplied label/openFDA records; not FDA clearance or lab testing.

**Tags:** `gtin` `allergens` `openfda`

## Supported Scenarios (3 Built-In Presets)

- **Check allergen copy and a recall lot** — Compare one label snapshot, GTIN and lot against notice records.
- **Correct a sesame-free claim even when the notice lists another lot** — Route the allergen contradiction to the catalog editor and keep the other lot distinct in the notice review.
- **Keep the recall check open when the notice feed is missing** — The listing names soy and egg. Request the missing notices before making a lot decision even when the label check finds no gaps.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `barcode` | string | No | — | Packaged food GTIN / UPC / EAN barcode string for recall matching. |
| `lot` | string | No | minLen: `1`, maxLen: `128` | Warehouse batch or lot code printed on the food package. |
| `label_revision` | string | No | minLen: `1`, maxLen: `128` | Packaging label revision identifier used to reconcile formula/allergen updates. |
| `allergens` | array<string> | No | maxItems: `40` | Declared allergens present on the physical package label (e.g., milk, sesame, soy, peanuts). |
| `listing` | string | No | maxLen: `4000` | Online product listing copy or ingredient text audited against physical package allergens. |
| `lookup_only` | boolean | No | — | Generate a bounded official search offline from the barcode or package, without evaluating a listing or notices. |
| `package_label` | string | No | minLen: `1`, maxLen: `8000` | Current pack text. Separate lines for UPC, Lot, Revision and Contains. Compare any listing UPC and revision with this package. |
| `as_of` | string | No | format: `date` | Decision date. Raw openFDA coverage requires last_updated within the preceding seven days. |
| `openfda` | array<object ({ recall_number, barcodes, lots, status, reason_for_recall })> \| null | No | — | Optional openFDA food enforcement recall JSON/pages (up to 5 pages) for deterministic lot reconciliation. |
| `openfda_response` | object ({ error, errors, success, ok, complete, ... }) | No | — | Original food enforcement JSON for this product. Supply instead of openfda. |
| `openfda_pages` | array<object ({ error, errors, success, ok, complete, ... }) \| object ({ request_url, response })> | No | minItems: `1`, maxItems: `5` | Up to 5 original food/enforcement JSON pages, optionally paired with the generated public request_url. No credentials. Keep original page metadata. |
| `inventory` | array<object ({ stock_id, barcode, lot, label_revision, units })> | No | maxItems: `64` | Stock export. One stable stock_id per counted row. Indices refer to original rows. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/food-allergen-recall-qa" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "barcode": "3017620422003",
  "lot": "L-12",
  "label_revision": "2026-11",
  "allergens": [
    "en:milk",
    "en:soybeans",
    "en:nuts"
  ],
  "listing": "Contains hazelnuts and soy",
  "openfda": [
    {
      "recall_number": "EXAMPLE-1",
      "barcodes": [
        "3017620422003"
      ],
      "lots": [
        "L-12"
      ],
      "status": "Ongoing"
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/food-allergen-recall-qa` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/food-allergen-recall-qa` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `food_allergen_recall_qa`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "food_allergen_recall_qa",
    "arguments": {
      "barcode": "3017620422003",
      "lot": "L-12",
      "label_revision": "2026-11",
      "allergens": [
        "en:milk",
        "en:soybeans",
        "en:nuts"
      ],
      "listing": "Contains hazelnuts and soy",
      "openfda": [
        {
          "recall_number": "EXAMPLE-1",
          "barcodes": [
            "3017620422003"
          ],
          "lots": [
            "L-12"
          ],
          "status": "Ongoing"
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/food-allergen-recall-qa` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Check allergen copy and a recall lot](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/check-allergen-copy-and-a-recall-lot) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
