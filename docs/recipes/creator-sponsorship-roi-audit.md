# R17: Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/creator-sponsorship-roi-audit` · MCP `audit_creator_sponsorship_roi` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting a TikTok creator before a paid brand sponsorship or affiliate deal for real views, engagement fraud and fair CPM. Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). Fuses TikTok profile stats, video view dispersion, cross-platform reach and TikTok Shop sales into a fair-rate band and fraud flags. $0.40/call ($0 on errors). Not for paid ad libraries or B2B company due diligence.

- **Domain**: Influencer Marketing & Creator Commerce Diligence
- **Built For**: DTC brand marketers, talent agencies, TikTok Shop operators, and sponsorship-buying agents
- **Latency Target**: 4–12s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/creator-sponsorship-roi-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/creator-sponsorship-roi-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/creator-sponsorship-roi-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `handle` | string | yes | Creator TikTok username or handle (with or without leading "@", e.g. "mkbhd" or "@charlidamelio"). |
| `quoted_fee_usd` | number | no | Optional creator quoted sponsorship fee in USD to compute effective CPM and fair-rate savings. |
| `country` | string | no | Two-letter ISO country code for TikTok Shop creator commerce lookup (default "US"). |
| `benchmark_cpm_usd` | number | no | Target fair CPM benchmark in USD per 1,000 median views used to anchor fair sponsorship fee (default 22). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- TikTok Creator Video Metrics
- TikTok Creator Profile
- Cross-Platform Creator Profiles
- TikTok Shop Creator Sales

### Official, Public & Analytical Sources

- Deterministic median-view dispersion, engagement-skew and fair-CPM valuation engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/creator-sponsorship-roi-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"handle":"mkbhd","quoted_fee_usd":8500,"country":"US","benchmark_cpm_usd":22}'
```

## Example Input

```json
{
  "handle": "mkbhd",
  "quoted_fee_usd": 8500,
  "country": "US",
  "benchmark_cpm_usd": 22
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/creator-sponsorship-roi-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "FAIR_PRICE_HIGH_AUTHENTICITY",
  "handle": "mkbhd",
  "summary": "Illustrative sanitized R17 (Creator Sponsorship ROI) sample report. Call /v1/recipes/creator-sponsorship-roi-audit for live data.",
  "audience_and_reach": {
    "followers": 12,
    "total_likes": 12,
    "verified": false,
    "sampled_videos": 12,
    "median_views": 12,
    "mean_views": 12,
    "viral_skew_ratio": 15,
    "views_to_followers_pct": 24.5,
    "median_engagement_rate_pct": 24.5,
    "comment_to_like_ratio_pct": 24.5,
    "cross_platform_profiles": [
      "sample_cross_platform_profiles_"
    ]
  },
  "commerce_and_pricing": {
    "tiktok_shop_active": false,
    "tiktok_shop_units_sold": 12,
    "tiktok_shop_products": 12,
    "fair_fee_low_usd": 49.99,
    "fair_fee_mid_usd": 49.99,
    "fair_fee_high_usd": 49.99,
    "quoted_fee_usd": 49.99,
    "quoted_effective_cpm_usd": 49.99,
    "quoted_vs_fair_mid_pct": 24.5
  },
  "decision_boundaries": {
    "max_fair_sponsorship_fee_usd": 49.99,
    "breakeven_orders_needed": 12,
    "min_median_views_for_quote": 12
  },
  "stress_scenarios": [
    {
      "scenario": "sample_scenario",
      "effective_cpm_usd": 49.99,
      "breakeven_orders": 12,
      "roi_viable": false
    }
  ],
  "authenticity_flags": [
    "sample_authenticity_flags_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "TikTok Creator Video Metrics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "TikTok Creator Profile",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic median-view dispersion, engagement-skew and fair-CPM valuation engine",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R17",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R17-sample-001"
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
    "name": "audit_creator_sponsorship_roi",
    "arguments": {
      "handle": "mkbhd",
      "quoted_fee_usd": 8500,
      "country": "US",
      "benchmark_cpm_usd": 22
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
