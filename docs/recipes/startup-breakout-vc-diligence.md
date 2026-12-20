# R28: Early-Stage Startup Breakout & VC Diligence Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/startup-breakout-vc-diligence` · MCP `audit_startup_breakout_diligence` · **75 credits (`$0.75`)** · Upstream Cost Cap `$0.1500` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when screening early-stage startups for VC diligence to fuse Vela Breakout growth signals, YC/Wellfound and traffic. Requires domain and company_name (optional yc_slug, wellfound_slug). Joins Vela Breakout percentiles, YC/Wellfound metadata, Fundable funding and SimilarWeb traffic into a 0-100 score. $0.75/call ($0 on errors). Not for public-equity SEC filings, cap-table audits, or background checks.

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
| `domain` | string | yes | Startup primary web domain for Vela Breakout, SimilarWeb and Fundable lookup (e.g. "supabase.com"). |
| `company_name` | string | yes | Startup display name for LinkedIn job velocity and cross-source matching (e.g. "Supabase"). |
| `yc_slug` | string | no | Optional Y Combinator directory slug (e.g. "supabase", "posthog") to pull batch, founders & team size. |
| `wellfound_slug` | string | no | Optional Wellfound company slug (e.g. "supabase") for startup stage & hiring badges. |
| `include_funding` | boolean | no | When true (default), also queries Fundable for total raised, investors and latest valuation. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `velabreakout_company` | `velabreakout:/company` | Required | `$0.01` | `default` | Vela Breakout measured startup growth signals: web rank, package/AI usage, open roles and peer percentiles |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Required | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |
| `yc_company` | `ycombinator:/get_company` | Optional | `$0.01` | `default` | Y Combinator company profile: batch, founders with bios, team size, status, tags and social links |
| `wellfound_company` | `wellfound:/get_company_profile` | Optional | `$0.02` | `default` | Wellfound (AngelList) startup profile: team size band, badges, stage and hiring metadata |
| `fundable_company` | `fundable:/company` | Optional | `$0.06` | `default` | Fundable company profile: funding rounds, total raised, latest valuation, investors and headcount |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1500`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
