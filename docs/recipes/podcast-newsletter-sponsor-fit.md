# R49: Podcast, Long-Form Video & Newsletter Sponsor Fit Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/podcast-newsletter-sponsor-fit` · MCP `audit_creator_newsletter_sponsor_fit` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before booking podcast, newsletter or long-form video sponsorships to audit reach, ad density and brand safety. Requires creator_name and handle. Add sample_youtube_url and sponsor_category for fit. Returns cross-channel reach, transcript ad density, press safety checks, fair-CPM band and sponsor-fit verdict. $0.40/call ($0 on errors). Not for TikTok Shop live sellers or broad category-wide YouTube search saturation.

- **Domain**: Creator Media Buying & Sponsorship Diligence
- **Built For**: Growth marketers, podcast media buyers, and B2B newsletter sponsors
- **Latency Target**: 4–16s live Creator Profiles × YouTube Transcript × Exa × SimilarWeb
- **Portal Page**: https://api.unitcostlab.com/recipes/podcast-newsletter-sponsor-fit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/podcast-newsletter-sponsor-fit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/podcast-newsletter-sponsor-fit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `creator_name` | string | yes | Podcast host, newsletter author or long-form YouTube creator name (e.g. "Lenny Rachitsky", "Lex Fridman"). |
| `handle` | string | yes | Primary social handle (without @) for creator audience profile lookup (e.g. "lennysan", "lexfridman"). |
| `platform` | string | no | Social platform for creator audience profile check (default "youtube"). |
| `newsletter_or_site_domain` | string | no | Optional newsletter or podcast website root domain (e.g. "lennysnewsletter.com") for SimilarWeb readership volume. |
| `sample_youtube_url` | string | no | Optional long-form YouTube episode URL to measure real ad-read density inside the transcript. |
| `sponsor_category` | string | no | Optional advertiser category (e.g. "B2B SaaS", "fintech") to check historical sponsor overlap. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Cross-Platform Creator Profiles
- Semantic Web Research Index
- YouTube Video Transcripts
- Similarweb Web Traffic

### Official, Public & Analytical Sources

- Deterministic transcript sponsor-density & brand-safety classifier

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/podcast-newsletter-sponsor-fit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"creator_name":"Lenny Rachitsky","handle":"lennyspodcast","platform":"youtube","newsletter_or_site_domain":"lennysnewsletter.com","sponsor_category":"B2B SaaS"}'
```

## Example Input

```json
{
  "creator_name": "Lenny Rachitsky",
  "handle": "lennyspodcast",
  "platform": "youtube",
  "newsletter_or_site_domain": "lennysnewsletter.com",
  "sponsor_category": "B2B SaaS"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/podcast-newsletter-sponsor-fit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STRONG_SPONSOR_FIT",
  "creator_name": "Lenny Rachitsky",
  "fit_score_0_to_100": 72,
  "summary": "Illustrative sanitized R49 (Podcast/Newsletter Sponsor Fit) sample report. Call /v1/recipes/podcast-newsletter-sponsor-fit for live data.",
  "reach_and_sponsorship": {
    "social_followers": 12,
    "newsletter_monthly_visits": 12,
    "transcript_word_count": 12,
    "transcript_sponsor_mentions": 12,
    "episode_views": 12,
    "audience_category_match": false,
    "transcript_density_per_1k_words": 15,
    "exa_sponsor_and_press_hits": 12,
    "brand_safety_flags_count": 12
  },
  "decision_boundaries": {
    "estimated_effective_reach": 12,
    "benchmark_cpm_usd": 49.99,
    "max_recommended_sponsorship_usd": 49.99
  },
  "stress_scenarios": [
    {
      "scenario": "ctr_minus_30pct",
      "est_clicks": 12,
      "effective_cpc_usd": 49.99,
      "max_fair_fee_usd": 49.99
    }
  ],
  "sponsor_signals": [
    "sample_sponsor_signals_0"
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
      "source": "Semantic Web Research Index",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic transcript sponsor-density & brand-safety classifier",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R49",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R49-sample-001"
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
    "name": "audit_creator_newsletter_sponsor_fit",
    "arguments": {
      "creator_name": "Lenny Rachitsky",
      "handle": "lennyspodcast",
      "platform": "youtube",
      "newsletter_or_site_domain": "lennysnewsletter.com",
      "sponsor_category": "B2B SaaS"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
