# R28: Early-Stage Startup Breakout & VC Diligence Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/startup-breakout-vc-diligence` · MCP `audit_startup_breakout_diligence` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when screening early-stage startups for VC diligence to fuse breakout growth signals, YC/Wellfound and traffic. Requires domain and company_name (optional yc_slug, wellfound_slug). Joins startup breakout percentiles, YC/Wellfound metadata, Fundable funding and SimilarWeb traffic into a 0-100 score. $0.75/call ($0 on errors). Not for public-equity SEC filings, cap-table audits, or background checks.

- **Domain**: Venture Capital & Private Startup Diligence
- **Built For**: VC associates, angel syndicates, corp-dev M&A scouts, and enterprise buyers
- **Latency Target**: 5–15s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/startup-breakout-vc-diligence
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/startup-breakout-vc-diligence`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/startup-breakout-vc-diligence.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Startup primary web domain for breakout growth signals, SimilarWeb and Fundable lookup (e.g. "supabase.com"). |
| `company_name` | string | yes | Startup display name for LinkedIn job velocity and cross-source matching (e.g. "Supabase"). |
| `yc_slug` | string | no | Optional Y Combinator directory slug (e.g. "supabase", "posthog") to pull batch, founders & team size. |
| `wellfound_slug` | string | no | Optional Wellfound company slug (e.g. "supabase") for startup stage & hiring badges. |
| `include_funding` | boolean | no | When true (default), also queries Fundable for total raised, investors and latest valuation. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Startup Growth & Traction Signals
- Similarweb Web Traffic
- LinkedIn Job Postings
- Y Combinator Company Directory
- Wellfound Startup Profiles
- Fundable Startup Profiles

### Official, Public & Analytical Sources

- Deterministic product-led breakout vs capital-efficiency scorer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/startup-breakout-vc-diligence \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"supabase.com","company_name":"Supabase","yc_slug":"supabase"}'
```

## Example Input

```json
{
  "domain": "supabase.com",
  "company_name": "Supabase",
  "yc_slug": "supabase"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/startup-breakout-vc-diligence/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "CONFIRMED_BREAKOUT_MOMENTUM",
  "company": "sample_company",
  "domain": "supabase.com",
  "breakout_score_0_to_100": 72,
  "summary": "Illustrative sanitized R28 (Startup Breakout VC Pack) sample report. Call /v1/recipes/startup-breakout-vc-diligence for live data.",
  "traction_and_growth": {
    "vela_summary": "sample_vela_summary",
    "vela_signals_count": 12,
    "vela_rising_signals": 12,
    "similarweb_monthly_visits": 15,
    "linkedin_open_roles": 12
  },
  "venture_profile": {
    "yc_batch": "sample_yc_batch",
    "yc_team_size": 12,
    "wellfound_size": "sample_wellfound_size",
    "total_funding_usd": 49.99,
    "latest_stage": "sample_latest_stage"
  },
  "highlights": [
    "sample_highlights_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Startup Growth & Traction Signals",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Similarweb Web Traffic",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic product-led breakout vs capital-efficiency scorer",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R28",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R28-sample-001"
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
    "name": "audit_startup_breakout_diligence",
    "arguments": {
      "domain": "supabase.com",
      "company_name": "Supabase",
      "yc_slug": "supabase"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
