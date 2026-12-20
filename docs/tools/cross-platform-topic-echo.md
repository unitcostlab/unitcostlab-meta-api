# #20 Cross-Platform Topic Echo & Independent Signal Check

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/cross-platform-topic-echo) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/cross-platform-topic-echo.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcross-platform-topic-echo/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/cross-platform-topic-echo`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/cross-platform-topic-echo` (`analyze_cross_platform_topics`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/cross-platform-topic-echo` (`v1.6.1`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Content Research & Social Listening  
> **Target Audience:** Creator workflows, product research teams, social listening & editorial agents  
> **Latency Target:** <20ms offline / optional social samples subject to provider latency · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when checking if a trend is genuinely echoing across Reddit, YouTube, TikTok, or X instead of duplicate reposts by the same author/affiliate. Supply multi-platform post items (platform, author, timestamp, text) or optional live query. Returns deduplicated topic groups, independent UTC-day echo counts, and needed observations. $0.04/call ($0 on errors). Mentions do not prove sentiment or sales; offline by default.

**Tags:** `content-research` `social-listening` `trend-validation` `audience-research` `pain-point-discovery` `deduplication` `social-signals` `reddit` `youtube` `tiktok` `topic-clustering`

## Supported Scenarios (5 Built-In Presets)

- **Reddit, YouTube and TikTok Topic Repetition Check ($0.04)** — Remove duplicate threads and check how many platforms have more than one independent mention per topic.
- **Auto-Discover Recurring Multi-Platform Terms Without Predefined Topics** — Pass raw cross-platform titles without predefined topic aliases to surface recurring themes appearing on 2+ platforms.
- **Avoid counting paginated results as independent platforms** — Merge repeated platform IDs and count only independent sources.
- **Exclude a renamed short-video repost** — Carry the same origin ID across differently titled clips while retaining independent videos on the same topic.
- **Compare independent Chinese-language discussions** — Use four platform snapshots, deduplicate reposts and separate known author counts from unknown authors.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `research_plan` | object ({ as_of, country_code, currency, require_linked_authors, quote_receipt, ... }) | No | — | Offline allocation for a next research batch. Requires an authorized 2–31 day UTC window, opaque author and source identifiers. Rates and budget in the same currency minor units. |
| `response_detail` | enum (`auto`, `full`) | No | default: `"auto"` | Auto keeps large batches under 12 KiB using sample indexes and, if needed, compact_topics. Full retains the expanded topics array. |
| `anchor_terms` | array<string> | No | maxItems: `10` | Optional product/category anchor terms; when provided, only items mentioning at least one anchor count. |
| `topics` | array<object ({ topic_id, label, aliases })> | No | minItems: `1`, maxItems: `20` | Candidate topics with alias/synonym arrays. If omitted, recurring multi-platform keywords are auto-discovered. |
| `min_platforms_for_echo` | integer | No | default: `2`, min: `2`, max: `5` | Minimum number of distinct platforms required to classify a topic as a confirmed cross-platform echo. |
| `min_items_per_platform` | integer | No | default: `1`, min: `1`, max: `20` | Required independent matches on each qualifying platform. Set to 2 or more to require repetition. |
| `require_known_authors` | boolean | No | — | Count only records with an author key after deduplication. Use anonymous keys, never personal details. |
| `min_distinct_days_per_platform` | integer | No | min: `2`, max: `20` | Distinct UTC dates per platform. One vote per author. Research plans match authors to shared days. Other checks use first matching dates. |
| `window` | object ({ from, to }) | No | — | Inclusive UTC publication dates. Missing or ambiguous timestamps are excluded and counted separately. |
| `items` | array<object ({ country_code, media_sha256, original_url, platform, id, ... })> \| string | No | — | Post array or authorized de-identified CSV/TSV. Author ID is platform-local. Author Key links sources across platforms. Supports Network, Post ID, Date or created_utc, Country, Title or Text, Original ID or Media SHA256. Indexes start at the first data record. |
| `live_social_query` | string | No | minLen: `2`, maxLen: `120` | Opt in to the configured sample, e.g. Monid SFT Reddit, YouTube and TikTok or up to three host-authorized sources. Only this query is sent. Up to 10 posts per source. |
| `live_reddit_query` | string | No | minLen: `2`, maxLen: `120` | Reddit-only search. Requires host-authorized access. No automatic fallback to other sources. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/cross-platform-topic-echo" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "anchor_terms": [
    "standing desk",
    "desk"
  ],
  "min_platforms_for_echo": 2,
  "topics": [
    {
      "topic_id": "wobble-stability",
      "label": "High-height wobble & stability complaints",
      "aliases": [
        "wobble",
        "shaky",
        "stability",
        "dual motor wobble"
      ]
    },
    {
      "topic_id": "cable-management",
      "label": "Under-desk cable management pain",
      "aliases": [
        "cable tray",
        "cable management",
        "wire clutter"
      ]
    },
    {
      "topic_id": "rgb-led-strip",
      "label": "RGB desk lighting aesthetic",
      "aliases": [
        "rgb strip",
        "led backlight",
        "neon desk"
      ]
    }
  ],
  "items": [
    {
      "platform": "reddit",
      "id": "rd-101",
      "title": "Why does every 2-leg standing desk wobble at 45 inches?",
      "url": "https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/?utm_source=share",
      "engagement": 420
    },
    {
      "platform": "reddit",
      "id": "rd-101-dup",
      "title": "Why does every 2-leg standing desk wobble at 45 inches?",
      "url": "https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/",
      "engagement": 420
    },
    {
      "platform": "youtube",
      "id": "yt-202",
      "title": "4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements",
      "engagement": 18500
    },
    {
      "platform": "tiktok",
      "id": "tt-303",
      "title": "Fixing shaky standing desk monitor wobble in 60 seconds",
      "engagement": 9400
    },
    {
      "platform": "reddit",
      "id": "rd-104",
      "title": "Best under-desk cable tray for standing desk wire clutter",
      "engagement": 195
    },
    {
      "platform": "youtube",
      "id": "yt-205",
      "title": "Clean Standing Desk Cable Management Guide (2026)",
      "engagement": 12000
    },
    {
      "platform": "tiktok",
      "id": "tt-306",
      "title": "Cozy RGB strip desk setup glow-up",
      "engagement": 45000
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/cross-platform-topic-echo` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/cross-platform-topic-echo` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `analyze_cross_platform_topics`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "analyze_cross_platform_topics",
    "arguments": {
      "anchor_terms": [
        "standing desk",
        "desk"
      ],
      "min_platforms_for_echo": 2,
      "topics": [
        {
          "topic_id": "wobble-stability",
          "label": "High-height wobble & stability complaints",
          "aliases": [
            "wobble",
            "shaky",
            "stability",
            "dual motor wobble"
          ]
        },
        {
          "topic_id": "cable-management",
          "label": "Under-desk cable management pain",
          "aliases": [
            "cable tray",
            "cable management",
            "wire clutter"
          ]
        },
        {
          "topic_id": "rgb-led-strip",
          "label": "RGB desk lighting aesthetic",
          "aliases": [
            "rgb strip",
            "led backlight",
            "neon desk"
          ]
        }
      ],
      "items": [
        {
          "platform": "reddit",
          "id": "rd-101",
          "title": "Why does every 2-leg standing desk wobble at 45 inches?",
          "url": "https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/?utm_source=share",
          "engagement": 420
        },
        {
          "platform": "reddit",
          "id": "rd-101-dup",
          "title": "Why does every 2-leg standing desk wobble at 45 inches?",
          "url": "https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/",
          "engagement": 420
        },
        {
          "platform": "youtube",
          "id": "yt-202",
          "title": "4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements",
          "engagement": 18500
        },
        {
          "platform": "tiktok",
          "id": "tt-303",
          "title": "Fixing shaky standing desk monitor wobble in 60 seconds",
          "engagement": 9400
        },
        {
          "platform": "reddit",
          "id": "rd-104",
          "title": "Best under-desk cable tray for standing desk wire clutter",
          "engagement": 195
        },
        {
          "platform": "youtube",
          "id": "yt-205",
          "title": "Clean Standing Desk Cable Management Guide (2026)",
          "engagement": 12000
        },
        {
          "platform": "tiktok",
          "id": "tt-306",
          "title": "Cozy RGB strip desk setup glow-up",
          "engagement": 45000
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/cross-platform-topic-echo` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Reddit, YouTube and TikTok Topic Repetition Check ($0.04)](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/reddit-youtube-and-tiktok-topic-repetition-check-0-04) (`unitcostlab-ecommerce-intel-mcp`)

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
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
