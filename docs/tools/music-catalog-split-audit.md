# #37 Music recording identity and artist page audit

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/music-catalog-split-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/music-catalog-split-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fmusic-catalog-split-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/music-catalog-split-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/music-catalog-split-audit` (`music_catalog_split_audit`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/music-catalog-split-audit` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Music distribution  
> **Target Audience:** Record labels and digital distributors  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before redelivering a track or Spotify/Apple Music artist remapping to reconcile ISRCs, track versions, DDEX receipts, and artist IDs. Supply release master metadata (ISRC, title, artist IDs) and platform listings or Spotify JSON. Returns artist-page mix-ups, split releases, and duplicate-delivery flags to protect streams and royalties. $0.05/call ($0 on errors). No audio fingerprinting or live DSP writes; metadata reconciliation only.

**Tags:** `isrc` `artist` `metadata`

## Supported Scenarios (3 Built-In Presets)

- **Find misassigned artist pages and recording versions** — Check one recording against several streaming services using platform-specific identities.
- **Investigate duplicate track IDs after a recording is redelivered** — Flag both platform IDs for reconciliation even though the recording code, artist, title and version agree.
- **Confirm radio edit delivery separately from the album track** — Keep delivery unconfirmed where the album track has its own ISRC and the apparent radio edit has only a title match.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `release` | object ({ isrc, title, version, master_sha256, duration_ms, ... }) \| string | **Yes** | — | Canonical master release metadata object (UPC, artist IDs, tracks with ISRCs and version tags). |
| `listings` | array<object ({ platform, track_id, title, version, artist_id, ... })> \| object ({ observed_at, spotify }) \| string | **Yes** | — | Platform storefront listings (e.g., Spotify JSON or Apple Music rows) observed live across DSPs. |
| `delivery` | object ({ exported_at, master_manifest_csv, receipts_csv }) \| object ({ exported_at, master_manifest_csv, receipts_json }) | No | — | Optional distributor DDEX/delivery receipt records showing submitted ISRCs and target artist mappings. |
| `submission` | object ({ release_id, submit_by, lead_minutes, receipt_rows, listing_rows }) | No | — | Distributor cutoff and processing lead. Use the source export counts, excluding headers. Requires an approved release ID and the same album or UPC in all three sources. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/music-catalog-split-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "release": {
    "isrc": "USABC2600001",
    "title": "River",
    "version": "Studio",
    "artists": [
      {
        "platform": "Stream A",
        "artist_id": "A1"
      },
      {
        "platform": "Stream B",
        "artist_id": "B2"
      }
    ]
  },
  "listings": [
    {
      "platform": "Stream A",
      "track_id": "t1",
      "title": "River",
      "version": "Studio",
      "artist_id": "A1",
      "isrc": "USABC2600001"
    },
    {
      "platform": "Stream B",
      "track_id": "t2",
      "title": "River",
      "version": "Live",
      "artist_id": "B4",
      "isrc": "USABC2600001"
    },
    {
      "platform": "Stream B",
      "track_id": "t3",
      "title": "River",
      "version": "Studio",
      "artist_id": "B2"
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/music-catalog-split-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/music-catalog-split-audit` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `music_catalog_split_audit`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "music_catalog_split_audit",
    "arguments": {
      "release": {
        "isrc": "USABC2600001",
        "title": "River",
        "version": "Studio",
        "artists": [
          {
            "platform": "Stream A",
            "artist_id": "A1"
          },
          {
            "platform": "Stream B",
            "artist_id": "B2"
          }
        ]
      },
      "listings": [
        {
          "platform": "Stream A",
          "track_id": "t1",
          "title": "River",
          "version": "Studio",
          "artist_id": "A1",
          "isrc": "USABC2600001"
        },
        {
          "platform": "Stream B",
          "track_id": "t2",
          "title": "River",
          "version": "Live",
          "artist_id": "B4",
          "isrc": "USABC2600001"
        },
        {
          "platform": "Stream B",
          "track_id": "t3",
          "title": "River",
          "version": "Studio",
          "artist_id": "B2"
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/music-catalog-split-audit` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Music Recording ISRC & Artist Split Audit ($0.05)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/music-recording-isrc-artist-split-audit) (`unitcostlab-meta-api`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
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
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
