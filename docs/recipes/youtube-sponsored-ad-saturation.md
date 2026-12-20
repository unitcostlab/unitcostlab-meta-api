# R32: YouTube Category Sponsor Ad Saturation & Audience Conversion Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/youtube-sponsored-ad-saturation` · MCP `audit_youtube_sponsor_saturation` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- YouTube Channel & Video Search
- YouTube Video Transcripts
- YouTube Video Comments

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/youtube-sponsored-ad-saturation/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "GREENFIELD_HIGH_INTENT",
  "category_query": "best standing desk review 2026",
  "summary": "Illustrative sanitized R32 (YouTube Sponsor Audit) sample report. Call /v1/recipes/youtube-sponsored-ad-saturation for live data.",
  "sponsor_saturation": {
    "videos_discovered": 12,
    "transcripts_parsed": 12,
    "sponsor_read_hits": 12,
    "brand_mentioned_in_transcript": false,
    "inspected_video_id": "sample_inspected_video_id",
    "inspected_video_title": "sample_inspected_video_title"
  },
  "audience_response": {
    "comments_analyzed": 12,
    "buyer_intent_comments": 12,
    "ad_fatigue_comments": 12,
    "buyer_intent_rate_pct": 24.5,
    "ad_fatigue_rate_pct": 24.5,
    "brand_comment_mentions": 12
  },
  "sponsor_excerpts": [
    "sample_sponsor_excerpts_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "YouTube Channel & Video Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "YouTube Video Transcripts",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic sponsor-read parser & viewer intent/fatigue classifier",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R32",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R32-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
