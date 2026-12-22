# R61: Winning Competitor Video Ad Library & Spoken 3-Second Hook Teardown

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/winning-video-ad-hook-teardown` · MCP `teardown_winning_video_ad_hooks` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when tearing down competitor winning video ads across Meta Ad Library, TikTok, Reels, and YouTube to inspect 30d+ longevity and real spoken hooks. Requires brand_or_keyword (optional country and up to 3 video URLs/ad IDs). Returns active Meta/TikTok ad counts, 30d+ winner longevity, capped real spoken transcripts, 3-second hook patterns, and CTAs. $0.50/call ($0 on errors). Caps transcript extraction at <=3 per call and never fabricates scripts when captions are empty.

- **Domain**: Performance Marketing & Paid Social Creative Intelligence
- **Built For**: DTC media buyers, creative strategists, and growth agencies decoding longest-running competitor video ads across Meta, TikTok, Reels, and YouTube
- **Latency Target**: 6–28s live Meta/TikTok ad libraries × capped spoken video transcript teardown
- **Portal Page**: https://api.unitcostlab.com/recipes/winning-video-ad-hook-teardown
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/winning-video-ad-hook-teardown`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/winning-video-ad-hook-teardown.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_or_keyword` | string | yes | Competitor brand name or product keyword to pull active Meta & TikTok ads (e.g. "AG1", "Ridge Wallet", "Oura Ring"). |
| `country` | string | no | 2-letter target ad market country code (default "US"). |
| `facebook_ad_id` | string | no | Optional specific Meta Ad Library ID to inspect details and extract spoken video transcript. |
| `tiktok_video_url` | string | no | Optional TikTok ad/video URL for spoken transcript hook teardown. |
| `instagram_reel_url` | string | no | Optional Instagram Reel URL for spoken transcript hook teardown. |
| `youtube_video_url` | string | no | Optional YouTube Shorts/video ad URL for spoken selling-points transcript extraction. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Meta Ad Library
- TikTok Ad Library
- YouTube Channel & Video Search
- Semantic Web Research Index
- Meta Ad Library Creative Details
- Meta Video Ad Transcripts
- TikTok Video Transcripts
- Instagram Reels Transcripts
- YouTube Video Transcripts

### Official, Public & Analytical Sources

- Rule-Based 3-Second Hook Pattern & CTA Classifier

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/winning-video-ad-hook-teardown \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_or_keyword":"Ridge Wallet","country":"US"}'
```

## Example Input

```json
{
  "brand_or_keyword": "Ridge Wallet",
  "country": "US"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/winning-video-ad-hook-teardown/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "PROVEN_SCALING_CREATIVES_DECODED",
  "brand_or_keyword": "Ridge Wallet",
  "summary": "Illustrative sanitized R61 (Winning Video Ad Hook Teardown) sample report. Call /v1/recipes/winning-video-ad-hook-teardown for live data.",
  "ad_library_telemetry": {
    "meta_active_ads_found": 12,
    "tiktok_ads_found": 12,
    "proven_winners_30d_plus": 12,
    "longest_active_ad_days": 12,
    "longest_active_ad_id": "sample_longest_active_ad_id",
    "creative_fatigue_risk": "HIGH"
  },
  "transcript_teardown": {
    "transcript_extractions_attempted": 3,
    "transcript_extractions_succeeded": 3,
    "extracted_hooks": [
      {
        "platform": "meta",
        "transcript_extracted": false,
        "opening_3s_hook_text": "sample_opening_3s_hook_text",
        "hook_pattern": "PAIN_PROBLEM_CALLOUT",
        "detected_cta": "sample_detected_cta"
      }
    ]
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Meta Ad Library",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "TikTok Ad Library",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Rule-Based 3-Second Hook Pattern & CTA Classifier",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R61",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R61-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "teardown_winning_video_ad_hooks",
    "arguments": {
      "brand_or_keyword": "Ridge Wallet",
      "country": "US"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
