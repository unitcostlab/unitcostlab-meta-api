# #24 Branch Review Drop & Menu Price Check

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/local-review-inflection) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/local-review-inflection.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Flocal-review-inflection/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/local-review-inflection`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/local-review-inflection` (`local_review_inflection`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/local-review-inflection` (`v1.6.0`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Local operations  
> **Target Audience:** Franchise operators and review managers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Prioritize branch visits and chain issues using time-stamped reviews against lifetime and prior-window ratings. Check dated receipts against the applicable menu. Read decision.action and affected branch indexes.

**Tags:** `ratings` `branches` `reviews` `menu` `reputation`

## Supported Scenarios (5 Built-In Presets)

- **Identify a branch rating drop** — Filter by publication time before checking the sample against lifetime rating.
- **Isolate a recurring chain complaint** — Compare two branches with repeated delays against a stable third branch.
- **Reconcile a menu price complaint** — Check a dated receipt for the same serving, item, channel and currency.
- **Check branch identity before escalating a chain complaint** — Two laundries report cold dryers. Check which branches warrant a visit while a third review feed still points to the old location.
- **Check receipts on either side of a seasonal menu change** — Both reviews arrived after the soup left the menu. Use purchase times to verify the earlier receipt and investigate the later sale.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `brand` | string | **Yes** | minLen: `1`, maxLen: `80` | — |
| `format` | string | **Yes** | minLen: `1`, maxLen: `80` | One comparable operating format per batch. |
| `as_of` | string | **Yes** | maxLen: `36`, format: `date-time` | — |
| `window_days` | integer | No | default: `30`, min: `1`, max: `365` | — |
| `min_reviews` | integer | No | default: `8`, min: `5`, max: `50` | — |
| `drop_threshold` | number | No | default: `0.7`, min: `0.3`, max: `3` | — |
| `branches` | array<object ({ place_id, source_place_id, lifetime_rating, lifetime_review_count, reviews, ... })> | No | minItems: `1`, maxItems: `12` | List of items containing: `place_id`, `source_place_id`, `lifetime_rating`, `lifetime_review_count`, `reviews`, `menu`. |
| `audit_files` | object ({ locations, currency, budget_minor, source, stars_csv, ... }) | No | — | Authorized de-identified exports for two equal complete windows [from,until), ending at as_of. Per-location unfiltered star histograms and review text. All fulfilled kitchen tickets and separate POS counts are required for field spending. Currency in minor units. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/local-review-inflection" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "brand": "Harbor",
  "format": "cafes",
  "as_of": "2026-12-20T00:00:00Z",
  "branches": [
    {
      "place_id": "east",
      "source_place_id": "east",
      "lifetime_rating": 4.6,
      "lifetime_review_count": 1200,
      "reviews": [
        {
          "review_id": "east0",
          "rating": 1,
          "published_at": "2026-12-10T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east1",
          "rating": 2,
          "published_at": "2026-12-11T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east2",
          "rating": 3,
          "published_at": "2026-12-12T12:00:00Z"
        },
        {
          "review_id": "east3",
          "rating": 2,
          "published_at": "2026-12-13T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east4",
          "rating": 5,
          "published_at": "2026-12-14T12:00:00Z"
        },
        {
          "review_id": "east5",
          "rating": 3,
          "published_at": "2026-12-15T12:00:00Z"
        },
        {
          "review_id": "east6",
          "rating": 2,
          "published_at": "2026-12-16T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east7",
          "rating": 1,
          "published_at": "2026-12-17T12:00:00Z",
          "issue": "late_service"
        }
      ]
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/local-review-inflection` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/local-review-inflection` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `local_review_inflection`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "local_review_inflection",
    "arguments": {
      "brand": "Harbor",
      "format": "cafes",
      "as_of": "2026-12-20T00:00:00Z",
      "branches": [
        {
          "place_id": "east",
          "source_place_id": "east",
          "lifetime_rating": 4.6,
          "lifetime_review_count": 1200,
          "reviews": [
            {
              "review_id": "east0",
              "rating": 1,
              "published_at": "2026-12-10T12:00:00Z",
              "issue": "late_service"
            },
            {
              "review_id": "east1",
              "rating": 2,
              "published_at": "2026-12-11T12:00:00Z",
              "issue": "late_service"
            },
            {
              "review_id": "east2",
              "rating": 3,
              "published_at": "2026-12-12T12:00:00Z"
            },
            {
              "review_id": "east3",
              "rating": 2,
              "published_at": "2026-12-13T12:00:00Z",
              "issue": "late_service"
            },
            {
              "review_id": "east4",
              "rating": 5,
              "published_at": "2026-12-14T12:00:00Z"
            },
            {
              "review_id": "east5",
              "rating": 3,
              "published_at": "2026-12-15T12:00:00Z"
            },
            {
              "review_id": "east6",
              "rating": 2,
              "published_at": "2026-12-16T12:00:00Z",
              "issue": "late_service"
            },
            {
              "review_id": "east7",
              "rating": 1,
              "published_at": "2026-12-17T12:00:00Z",
              "issue": "late_service"
            }
          ]
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/local-review-inflection` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Identify a branch rating drop](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/identify-a-branch-rating-drop) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
