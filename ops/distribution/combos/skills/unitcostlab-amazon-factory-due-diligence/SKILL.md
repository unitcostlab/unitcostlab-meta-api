---
name: unitcostlab-amazon-factory-due-diligence
description: "Amazon ASIN + China Factory Wire-Safety Combo Workflow ($1.05 total) — Chain R01 (Amazon ASIN Profit, FBA Cliff & Compliance, $0.20) with R38 (China Factory Customs, 1688 & UFLPA/OFAC/BIS Sanctions Truth Pack, $0.85) and free $0.00 outcome calibration before wiring a PO deposit. Stops early on unprofitable or compliance-blocked ASINs so you never waste factory diligence spend, and halts wires on sanctions hits, payee mismatches, or product-capability conflicts."
homepage: https://api.unitcostlab.com/recipes/china-factory-export-truth-deep
metadata:
  author: UnitCostLab
  version: "2.1.0"
  category: ecommerce-sourcing
  pricing_usd: "1.05"
  mcp_urls:
    - https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance
    - https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep
  openapi_url: https://api.unitcostlab.com/openapi/recipes.json
---

# Amazon ASIN + China Factory Wire-Safety Due-Diligence Combo

Use this 3-step decision workflow whenever a buyer, sourcing agent, or procurement automation evaluates a new Amazon US SKU and plans to wire a deposit to a Chinese supplier.

- **Combined Cost**: `$1.05` total when both stages pass (`$0.20` for Step 1 + `$0.85` for Step 2; `$0.00` for Step 3 feedback; strictly `$0.00` on any `400/401/402/409/429/503` error).
- **Early-Exit Savings**: If Step 1 flags `COMPLIANCE_HOLD` or `AVOID_THIN_OR_NEGATIVE_MARGIN`, stop immediately and save the `$0.85` factory check.
- **Public Data Sources Combined**: Amazon Product Catalog, Amazon Marketplace Offers, Amazon Customer Reviews (optional), 1688 Wholesale Search & Catalog, Tendata Global Trade Directory & Customs Shipment Records, LinkedIn Company Profiles, U.S. CPSC SaferProducts Recall Database, USITC 2026 HTS Tariff Schedule, GB 32100-2015 USCC Verifier, DHS UFLPA, OFAC SDN, and U.S. Commerce BIS Consolidated Screening List (EL/UVL/MEU/DPL/CMIC).

---

## Step 1 — Audit the Amazon ASIN Margin & Compliance Ceiling (`R01`, `$0.20`)

Call `analyze_amazon_asin_profit_compliance` (`POST /v1/recipes/amazon-asin-profit-compliance`) with the target 10-character Amazon ASIN (or official Amazon product URL), order quantity, target net margin, and optional quoted FOB or 1688 URL.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills-combo" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: r01-$(uuidgen)" \
  -d '{
    "asin": "B00004OCNS",
    "amazon_domain": "amazon.com",
    "origin_country": "CN",
    "quantity": 1000,
    "target_margin_pct": 25,
    "include_reviews": false
  }'
```

### Decision Gate 1 (Evaluate Before Spending `$0.85` on Step 2)

1. If `verdict === "COMPLIANCE_HOLD"`: **STOP.** Resolve mandatory U.S. compliance documents, safety certifications, listing violations, or CPSC recall flags before sourcing.
2. If `verdict === "AVOID_THIN_OR_NEGATIVE_MARGIN"` or `economics.max_allowable_fob_usd <= 0.50`: **STOP.** Live retail price, 2026 FBA size-tier fee, referral/ACOS/return deductions, and U.S. tariff stack leave insufficient room for your target margin.
3. If `verdict === "NEGOTIATE_FOB_OR_TRIM_BOX"`: Inspect `economics.max_allowable_fob_usd`, `economics.fba_trim_savings_per_unit_usd`, and `coverage_gaps` (e.g., unconfirmed multi-pack count). Proceed to Step 2 only if the supplier can plausibly hit `max_allowable_fob_usd`.
4. If `verdict === "BUY_TEST_VIABLE"`: Proceed immediately to Step 2.
5. Check `meta.entity_history` (automatically returned on repeat observations within 90 days): if `status === "PRIOR_VETO_FLAGGED"` or `"VERDICT_FLIPPED"`, review why this ASIN previously tripped a hold.

---

## Step 2 — Penetrate the China Factory, Customs & Wire Beneficiary (`R38`, `$0.85`)

Call `audit_china_factory_export_truth_deep` (`POST /v1/recipes/china-factory-export-truth-deep`) with the exact contracting supplier name, Chinese product keyword (`product_keyword_cn`), optional 18-character USCC (`uscc`), and the **bank beneficiary name printed on the Proforma Invoice (`declared_payee_name`)**.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/china-factory-export-truth-deep" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills-combo" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: r38-$(uuidgen)" \
  -d '{
    "supplier_name": "Anker Innovations Technology Co., Ltd.",
    "product_keyword_cn": "氮化镓充电器",
    "declared_payee_name": "Anker Innovations Technology Co., Ltd."
  }'
```

### Decision Gate 2 (Pre-Wire Hold Rules)

- **IMMEDIATE WIRE HOLD** if ANY of the following is true:
  - `verdict === "SANCTIONS_OR_UFLPA_HOLD"` (`compliance_screening.sanctions_hit === true` or `uflpa_region_flag === true` — covers DHS UFLPA, OFAC SDN, and U.S. BIS Entity List / UVL / MEU / DPL / CMIC).
  - `counterparty_roles.conflict_veto === true` (e.g. `payee_matches_supplier === false` offshore/shell beneficiary mismatch, or `product_capability_mismatch === true` where supplier's manufacturing records cover unrelated goods).
  - `customs_and_identity.uscc_valid_checksum === false` (invalid GB 32100-2015 Unified Social Credit Code).
- **RENEGOTIATE / REQUEST ORIGINAL BL & FACTORY AUDIT** if:
  - `verdict === "LIKELY_TRADING_MIDDLEMAN"` (legal name signals trading intermediary rather than direct manufacturer).
  - `verdict === "UNVERIFIED_THIN_FOOTPRINT"` (factory may export via third-party agent or Hong Kong trading arm; request original export Bills of Lading, business license, and factory walkthrough before wiring >`$25k`).
- **PROCEED TO SAMPLE / DEPOSIT TERMS** only when `verdict === "VERIFIED_EXPORT_FACTORY"` and `counterparty_roles.conflict_veto === false`, using `factory_1688_footprint.median_1688_price_cny` alongside Step 1's `economics.max_allowable_fob_usd` to anchor FOB negotiation.

---

## Step 3 — Close the Outcome Loop (`POST /v1/recipes/feedback`, `$0.00` Free)

Once your team confirms the real-world outcome (e.g., avoided a bad deposit wire, verified factory quality, or discovered an edge case), report it back using the `meta.report_id` returned in Step 1 or Step 2 (`$0.00`, authenticated prepaid key, idempotent per `report_id`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/feedback" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -d '{
    "recipe_id": "R38",
    "report_id": "rep_replace_with_meta_report_id",
    "outcome_status": "PREVENTED_BAD_DEAL",
    "estimated_loss_avoided_usd": 25000,
    "note": "Held deposit wire after payee mismatch veto."
  }'
```

Allowed `outcome_status` values:
- `PREVENTED_BAD_DEAL` — audit veto or risk flag saved you from a bad order/wire
- `CONFIRMED_ACCURATE` — live post-order reality matched the audit verdict
- `FALSE_POSITIVE_VETO` — audit warned or vetoed a deal that proved healthy
- `FALSE_NEGATIVE_MISS` — audit passed a deal that later failed

---

## Remote MCP Configuration (Claude / Cursor / Windsurf / Cline)

```json
{
  "mcpServers": {
    "unitcostlab-r01-asin-profit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance",
      "headers": {
        "X-UnitCostLab-Source": "skills-combo",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    },
    "unitcostlab-r38-factory-truth": {
      "url": "https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep",
      "headers": {
        "X-UnitCostLab-Source": "skills-combo",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- **Prepaid API Key (`ama_live_...`)**: https://api.unitcostlab.com/pricing
- **Autonomous x402 Base Mainnet USDC**: Supported natively on both `POST /v1/recipes/...` endpoints (`HTTP 402` quote → signed `PAYMENT-SIGNATURE` retry).
- **Fail-Closed Billing**: `400`, `401`, `402`, `409`, `429`, and `503` responses are strictly `$0.00` charged.
