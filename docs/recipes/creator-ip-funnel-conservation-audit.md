# R73: Creator Economy IP Monetization Funnel Conservation & Multi-Platform Moat Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/creator-ip-funnel-conservation-audit` · MCP `audit_creator_ip_funnel_conservation` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when valuing a creator media IP to measure single-platform deplatforming risk, owned-IP moats, and Patreon/Substack conversion. Requires creator_name and handle (optional patreon_username, substack_publication, domain). Returns Hill effective platform count (1D), single-platform risk, funnel conservation, and Manski bounds for hidden paid counts. $0.50/call ($0 on errors). Creator IP durability and funnel audit only; not legal valuation or ad placement.

- **Domain**: Creator M&A, Sponsorship Diligence & Platform Deplatforming Risk
- **Built For**: Media investors, creator M&A buyers, and brand partners auditing cross-platform IP durability and paid-funnel conversion
- **Latency Target**: 5–20s live cross-platform profiles × Patreon × Substack × YouTube × Spotify/web
- **Portal Page**: https://api.unitcostlab.com/recipes/creator-ip-funnel-conservation-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/creator-ip-funnel-conservation-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/creator-ip-funnel-conservation-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `creator_name` | string | yes | Creator, podcaster, writer, or media brand name (e.g. "MKBHD", "Stratechery", "Lex Fridman"). |
| `handle` | string | yes | Primary social handle without URL (e.g. "mkbhd", "lexfridman"). |
| `primary_platform` | string | no | Primary social platform for cross-platform profile resolution (default "youtube"). |
| `patreon_username` | string | no | Optional Patreon creator slug to inspect public paid patron count and membership funnel. |
| `substack_publication` | string | no | Optional Substack publication subdomain or URL to inspect newsletter cadence and owned-IP publishing. |
| `domain` | string | no | Optional owned web domain (e.g. "stratechery.com") for monthly web-traffic verification. |
| `include_spotify_audio` | boolean | no | Optional flag to query live Spotify audio/artist audience presence. |
| `expected_paid_conversion_pct` | number | no | Benchmark free-to-paid conversion percentage used in funnel conservation audit (default 2.0%). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Cross-Platform Creator Profiles
- YouTube Channel & Video Search
- Patreon Public Creator Membership Tiers
- Substack Publication Post & Paywall Feed
- Similarweb Web Traffic
- Spotify Creator Audio Catalog Search
- Spotify Artist Listeners & Popularity

### Official, Public & Analytical Sources

- Deterministic Hill Effective Platform Diversity (B11), Funnel Conservation (M04), and Manski Partial-ID Bounds (F18) kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/creator-ip-funnel-conservation-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"creator_name":"Kurzgesagt","handle":"kurzgesagt","primary_platform":"youtube","patreon_username":"kurzgesagt"}'
```

## Example Input

```json
{
  "creator_name": "Kurzgesagt",
  "handle": "kurzgesagt",
  "primary_platform": "youtube",
  "patreon_username": "kurzgesagt"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/creator-ip-funnel-conservation-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "DIVERSIFIED_OWNED_IP_MOAT",
  "creator_name": "Kurzgesagt",
  "summary": "Illustrative sanitized R73 (Creator IP Funnel Audit) sample report. Call /v1/recipes/creator-ip-funnel-conservation-audit for live data.",
  "platform_diversity_and_moat": {
    "total_observed_audience": 12,
    "active_platforms_d0": 12,
    "effective_platforms_d1": 15,
    "hhi_0_to_1": 15,
    "top_platform_name": "sample_top_platform_name",
    "top_platform_share_pct": 24.5,
    "concentration_band": "CRITICAL_SINGLE_POINT",
    "owned_ip_channels_detected": [
      "sample_owned_ip_channels_detect"
    ]
  },
  "funnel_conservation_and_bounds": {
    "observed_paid_members": 12,
    "paid_members_hidden_or_unavailable": false,
    "benchmark_expected_paid_members": 12,
    "realized_conversion_pct": 24.5,
    "funnel_conservation_violated": false,
    "manski_conversion_lower_pct": 24.5,
    "manski_conversion_upper_pct": 24.5,
    "highest_voi_missing_variable": "sample_highest_voi_missing_vari"
  },
  "publishing_cadence": {
    "youtube_videos_found": 12,
    "substack_posts_found": 12,
    "spotify_monthly_listeners": 12,
    "owned_web_monthly_visits": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Cross-Platform Creator Profiles",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "YouTube Channel & Video Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic Hill Effective Platform Diversity (B11), Funnel Conservation (M04), and Manski Partial-ID Bounds (F18) kernels",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R73",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R73-sample-001"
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
    "name": "audit_creator_ip_funnel_conservation",
    "arguments": {
      "creator_name": "Kurzgesagt",
      "handle": "kurzgesagt",
      "primary_platform": "youtube",
      "patreon_username": "kurzgesagt"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
