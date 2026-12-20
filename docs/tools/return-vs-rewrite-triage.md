# #22 Return Ticket, Listing Copy & Batch Inspection Triage

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/return-vs-rewrite-triage) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/return-vs-rewrite-triage.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Freturn-vs-rewrite-triage/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/return-vs-rewrite-triage`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/return-vs-rewrite-triage` (`return_vs_rewrite_triage`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/return-vs-rewrite-triage` (`v1.6.1`, `status: active`)  
> **Price:** `6 credits` (`$0.06` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Retail operations  
> **Target Audience:** After-sales managers and quality teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use when e-commerce returns spike to separate misleading listing copy/sizing from defective factory batches by matching tickets to the listing version live at purchase. Supply de-identified return reports and dated listing version snapshots. Returns decision.action and ticket routing (batch QA inspection vs copy rewrite) to avoid costly wrong fixes. $0.06/call ($0 on errors). De-identified records only; counts one defect per order; no live scraping.

**Tags:** `returns` `Etsy` `quality` `SKU` `claims`

## Supported Scenarios (6 Built-In Presets)

- **Sort returns by listing or batch** — Separate a missing fit claim, a confirmed fault and an unlinked delivery report.
- **Prioritize supplier and buyer defects** — Link the same lot across a supplier complaint and a verified return.
- **Deduplicate creator reposts** — Check whether influencer concerns recur on the same item in verified orders.
- **Separate Etsy delivery and SKU complaints** — Compare an unattributed shop review with an item-specific material mismatch.
- **Route two-piece returns by the pack size promised at sale** — Two buyers expected four inserts and received two. Use the listing each saw to separate a short shipment from a pack description that needs clarification.
- **Check whether flask leaks recur within a single lot** — Keep two production runs separate and exclude a reason tag with no supporting observation before sending a lot for inspection.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `listings` | array<object ({ sku, version, claims })> | No | maxItems: `50` | Array of dated listing snapshots (version ID, effective date, sizing/spec copy) used to match each order. |
| `reports` | array<object ({ id, source, original_id, order_ref, sku, ... })> | No | minItems: `1`, maxItems: `200` | Array of de-identified return tickets or defect reports (order ID, purchase date, reason, evidence). |
| `case_files` | object ({ as_of, return_lines, fulfillments_csv, shopify_fulfillments, dispatch_csv, ... }) | No | — | Use authorized opaque order/fulfillment IDs only. Supply in place of annotated listings and reports. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/return-vs-rewrite-triage" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "listings": [
    {
      "sku": "folio",
      "version": "v2",
      "claims": [
        {
          "issue": "material",
          "value": "linen"
        }
      ]
    }
  ],
  "reports": [
    {
      "id": "r1",
      "source": "return",
      "sku": "folio",
      "batch": "lot1",
      "listing_version": "v2",
      "verified_order": true,
      "issue": "fit",
      "reason": "Too small for A4.",
      "expected": "A4",
      "observed": "A5"
    },
    {
      "id": "r2",
      "source": "return",
      "sku": "folio",
      "batch": "lot1",
      "listing_version": "v2",
      "verified_order": true,
      "issue": "breakage",
      "reason": "The ring snapped during opening.",
      "inspection_confirmed": true
    },
    {
      "id": "r3",
      "source": "shop",
      "issue": "delivery",
      "reason": "Arrived late."
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/return-vs-rewrite-triage` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/return-vs-rewrite-triage` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `return_vs_rewrite_triage`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "return_vs_rewrite_triage",
    "arguments": {
      "listings": [
        {
          "sku": "folio",
          "version": "v2",
          "claims": [
            {
              "issue": "material",
              "value": "linen"
            }
          ]
        }
      ],
      "reports": [
        {
          "id": "r1",
          "source": "return",
          "sku": "folio",
          "batch": "lot1",
          "listing_version": "v2",
          "verified_order": true,
          "issue": "fit",
          "reason": "Too small for A4.",
          "expected": "A4",
          "observed": "A5"
        },
        {
          "id": "r2",
          "source": "return",
          "sku": "folio",
          "batch": "lot1",
          "listing_version": "v2",
          "verified_order": true,
          "issue": "breakage",
          "reason": "The ring snapped during opening.",
          "inspection_confirmed": true
        },
        {
          "id": "r3",
          "source": "shop",
          "issue": "delivery",
          "reason": "Arrived late."
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/return-vs-rewrite-triage` request without an API key to receive an `HTTP 402` quote for **$0.06 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Sort returns by listing or batch](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/sort-returns-by-listing-or-batch) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `6 credits` (`$0.06`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
