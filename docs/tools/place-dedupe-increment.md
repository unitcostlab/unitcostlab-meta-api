# #30 Incremental place enrichment and duplicate review

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/place-dedupe-increment) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/place-dedupe-increment.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fplace-dedupe-increment/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/place-dedupe-increment`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/place-dedupe-increment` (`place_dedupe_increment`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/place-dedupe-increment` (`v1.6.1`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Local business data  
> **Target Audience:** Map data teams and lead researchers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before paying for Google Places, Foursquare, or POI detail enrichment when comparing existing database records against up to 2,000 incoming store/place IDs. Supply baseline and incoming place lists plus detail_cost_usd (and optional procurement budget/quota). Returns duplicate IDs, moved branches, avoided API spend, net savings, and break-even skips. $0.04/call ($0 on errors). No live place lookup or scraping; caller-supplied records only.

**Tags:** `places` `dedupe` `enrichment`

## Supported Scenarios (3 Built-In Presets)

- **Skip already enriched map IDs** — Deduct the API call price from the caller’s avoided detail fees.
- **Review cross-map branch duplicates** — Compare address, phone and coordinates. Flag a move separately.
- **Hold unidentified branches during a directory import** — Keep a new directory ID even when another source uses the same value. Set aside missing IDs and count only the repeated row toward savings.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `baseline` | array<object ({ source, place_id, title, address, verified_on, ... })> \| object ({ captured_on, places, nextPageToken }) | **Yes** | — | Existing place records array (or compact pack) already stored in your database with source and place ID. |
| `incoming` | array<object ({ source, place_id, title, address, verified_on, ... })> \| object ({ captured_on, places, nextPageToken }) | **Yes** | — | Incoming candidate place records array (up to 2,000 rows) to deduplicate before paying for detail lookups. |
| `detail_cost_usd` | number | **Yes** | min: `0`, max: `100` | Downstream per-place detail/enrichment API lookup cost in USD (e.g., 0.017 for Google Places). |
| `refresh_before` | string | No | format: `date` | ISO-8601 date cutoff; baseline records older than this date are treated as stale and eligible for refresh. |
| `existing_dedupe` | enum (`none`, `source_id`) | No | — | Deduplication already performed upstream: none or source_id (prevents double-counting savings). |
| `procurement` | object ({ as_of, source, quote_as_of, valid_through, fields, ... }) | No | — | One source and one per-request USD rate for the requested fields. Supply remaining free detail calls. Budget includes this API check. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/place-dedupe-increment" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "baseline": [
    {
      "source": "maps",
      "place_id": "p1",
      "title": "Bean",
      "address": "Suite 2, Pine",
      "phone": "+1 555 000 0001",
      "lat": 30.25,
      "lon": -97.7
    }
  ],
  "incoming": [
    {
      "source": "maps",
      "place_id": "p1",
      "title": "Bean",
      "address": "Suite 2, Pine",
      "phone": "+1 555 000 0001",
      "lat": 30.25,
      "lon": -97.7
    },
    {
      "source": "maps",
      "place_id": "p2"
    }
  ],
  "detail_cost_usd": 0.09
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/place-dedupe-increment` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/place-dedupe-increment` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `place_dedupe_increment`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "place_dedupe_increment",
    "arguments": {
      "baseline": [
        {
          "source": "maps",
          "place_id": "p1",
          "title": "Bean",
          "address": "Suite 2, Pine",
          "phone": "+1 555 000 0001",
          "lat": 30.25,
          "lon": -97.7
        }
      ],
      "incoming": [
        {
          "source": "maps",
          "place_id": "p1",
          "title": "Bean",
          "address": "Suite 2, Pine",
          "phone": "+1 555 000 0001",
          "lat": 30.25,
          "lon": -97.7
        },
        {
          "source": "maps",
          "place_id": "p2"
        }
      ],
      "detail_cost_usd": 0.09
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/place-dedupe-increment` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Place Deduplication & Enrichment Budget Audit ($0.04)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/place-deduplication-enrichment-budget-audit) (`unitcostlab-meta-api`)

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
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
