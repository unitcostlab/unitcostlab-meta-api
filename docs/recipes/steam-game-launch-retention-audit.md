# R58: Steam Game Live CCU, Boxleiter Gross Revenue & Twitch Hype-to-Retention Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/steam-game-launch-retention-audit` · MCP `audit_steam_game_launch_retention` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing a PC Steam game launch, live concurrent players, Boxleiter paid revenue band, or Twitch streamer hype retention. Requires steam_app_id or game_name (optional country). Returns live Steam CCU, review ratio, paid Boxleiter gross revenue band (null for F2P), Twitch viewer/CCU ratio, and hype alert. $0.45/call ($0 on errors). Boxleiter revenue applies strictly to paid titles (price > $0); F2P games score CCU and buzz only.

- **Domain**: PC Gaming Intelligence, Publishing & Gaming Equity Research
- **Built For**: Game publishers, indie studios, gaming VCs, and equity analysts tracking Steam launch sales, live CCU, and sponsored Twitch hype conversion
- **Latency Target**: 4–22s live Steam Web API × Steam Store × Twitch live streams × YouTube × Reddit
- **Portal Page**: https://api.unitcostlab.com/recipes/steam-game-launch-retention-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/steam-game-launch-retention-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/steam-game-launch-retention-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `steam_app_id` | integer | no | Exact Steam numeric App ID (e.g. 1245620 for Elden Ring, 2358720 for Black Myth: Wukong). |
| `game_name` | string | no | Game title for Twitch/YouTube/Reddit lookup (and Steam App ID resolution when steam_app_id is omitted). |
| `country` | string | no | 2-letter Steam storefront country code for pricing (default "us"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Steam Store App Details & Pricing
- Twitch Live Stream Viewership
- Steam Store Catalog Search
- YouTube Channel & Video Search
- Reddit Discussions

### Official, Public & Analytical Sources

- Steam Web API GetNumberOfCurrentPlayers
- Steam Store AppDetails API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/steam-game-launch-retention-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"steam_app_id":1245620,"game_name":"ELDEN RING","country":"us"}'
```

## Example Input

```json
{
  "steam_app_id": 1245620,
  "game_name": "ELDEN RING",
  "country": "us"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/steam-game-launch-retention-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ORGANIC_RETENTION_HIT",
  "steam_app_id": 12,
  "game_name": "ELDEN RING",
  "summary": "Illustrative sanitized R58 (Steam Launch & Retention Audit) sample report. Call /v1/recipes/steam-game-launch-retention-audit for live data.",
  "steam_telemetry": {
    "live_concurrent_players": 12,
    "is_free_to_play": false,
    "price_usd": 49.99,
    "total_reviews": 12,
    "positive_review_pct": 24.5,
    "release_date": "2026-12-20",
    "boxleiter_gross_revenue_low_usd": 49.99,
    "boxleiter_gross_revenue_high_usd": 49.99,
    "boxleiter_note": "sample_boxleiter_note"
  },
  "creator_and_community_funnel": {
    "twitch_live_viewers_top_streams": 12,
    "twitch_streams_sampled": 12,
    "twitch_to_ccu_ratio": 15,
    "youtube_videos_found": 12,
    "reddit_discussions_30d": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Steam Store App Details & Pricing",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Twitch Live Stream Viewership",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Steam Web API GetNumberOfCurrentPlayers",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R58",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R58-sample-001"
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
    "name": "audit_steam_game_launch_retention",
    "arguments": {
      "steam_app_id": 1245620,
      "game_name": "ELDEN RING",
      "country": "us"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
