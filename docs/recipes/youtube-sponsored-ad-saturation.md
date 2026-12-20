# R32: YouTube Category Sponsor Ad Saturation & Audience Conversion Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/youtube-sponsored-ad-saturation` · MCP `audit_youtube_sponsor_saturation` · **45 credits (`$0.45`)** · Upstream Cost Cap `$0.0900` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when evaluating YouTube category sponsor saturation, transcript ad reads and viewer purchase intent before buying sponsorships. Requires category_query (optional brand_name, video_url, country). Fuses live YouTube search, captions and top comments into sponsor-read counts, buyer-intent rate and fatigue verdict. $0.45/call ($0 on errors). Not for TikTok creator CPM audits or Meta/Google display ad libraries.

- **Domain**: Creator Marketing & Media Buying
- **Built For**: Influencer media buyers, performance marketers, and sponsorship agencies
- **Latency Target**: 6–20s live YouTube search, caption & comment audit
- **Portal Page**: https://api.unitcostlab.com/recipes/youtube-sponsored-ad-saturation
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/youtube-sponsored-ad-saturation`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/youtube-sponsored-ad-saturation.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `category_query` | string | yes | YouTube category or review search phrase to audit sponsor density (e.g. "best VPN review 2026"). |
| `brand_name` | string | no | Optional brand name to detect direct mentions inside video transcripts and audience comments. |
| `video_url` | string | no | Optional specific YouTube video URL (https://www.youtube.com/watch?v=...) to inspect directly. |
| `country` | string | no | Two-letter ISO country code for YouTube search ranking (default "US"). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `youtube_search` | `litescrape:/youtube/search` | Required | `$0.00015` | `default` | YouTube video search returning ranked video_id, title, channel, link and publish metadata |
| `youtube_transcript` | `scrapecreators:/youtube/video-transcript` | Required | `$0.00188` | `default` | YouTube timed captions and plain-text transcript by video URL for sponsor-read extraction |
| `youtube_comments` | `scrapecreators:/youtube/video-comments` | Required | `$0.00188` | `default` | YouTube top or newest viewer comments with likes and reply counts by video URL |
| `dataforseo_youtube_comments` | `dataforseo:/serp/youtube-comments` | Optional | `$0.002` | `default` | DataForSEO YouTube SERP comments by video_id (depth 20) with pinned/hearted and author signals |

## Free Official Feeds & Local Engines

- Deterministic sponsor-read parser & viewer intent/fatigue classifier

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/youtube-sponsored-ad-saturation \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"category_query":"best standing desk review 2026","brand_name":"FlexiSpot","country":"US"}'
```

## Example Input

```json
{
  "category_query": "best standing desk review 2026",
  "brand_name": "FlexiSpot",
  "country": "US"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_youtube_sponsor_saturation",
    "arguments": {
      "category_query": "best standing desk review 2026",
      "brand_name": "FlexiSpot",
      "country": "US"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0900`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
