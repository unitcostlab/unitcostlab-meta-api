# R45: VC Fund Dry Powder, Recent Deals & Thesis Fit Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/vc-fund-dry-powder-thesis-radar` · MCP `scan_vc_fund_dry_powder_thesis` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before pitching VCs to identify funds with freshly closed dry powder, verify lead-deal pace and check sector thesis alignment. Requires investor_name (optional stage, industry, country, closed_since). Returns fresh fund closes, SEC Form D filings, lead-deal pace, sector thesis fit and pitch-readiness verdict. $0.75/call ($0 on errors). Not for evaluating an individual startup target or auditing public-market hedge fund 13F/13D filings.

- **Domain**: Fundraising Intelligence & VC Investor Targeting
- **Built For**: Startup founders raising Seed–Series B, IR advisors, and placement agents
- **Latency Target**: 5–16s live VC Funds × Fundable × Surf × YC × SEC Form D
- **Portal Page**: https://api.unitcostlab.com/recipes/vc-fund-dry-powder-thesis-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/vc-fund-dry-powder-thesis-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/vc-fund-dry-powder-thesis-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `investor_name` | string | yes | Target VC firm or lead investor name to profile across Fundable, Surf portfolio and SEC Form D (e.g. "a16z", "Sequoia Capital", "Paradigm"). |
| `stage` | string | no | Startup fundraising stage filter for recently closed VC fund matching (default "seed"). |
| `industry` | string | no | Vertical thesis filter for recently closed VC funds (default "ai_ml"). |
| `country` | string | no | Optional full country name for VC fund filtering (e.g. "United States", "United Kingdom", NOT ISO codes). |
| `closed_since` | string | no | Optional YYYY-MM-DD floor for recently closed VC funds with fresh dry powder. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Venture Capital Fund Filings
- Fundable Investor Directory
- Venture Fund Portfolio Investments
- Y Combinator Partner Directory

### Official, Public & Analytical Sources

- SEC EDGAR EFTS Form D Private-Placement Search

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/vc-fund-dry-powder-thesis-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"investor_name":"a16z","stage":"seed","industry":"ai_ml","country":"United States"}'
```

## Example Input

```json
{
  "investor_name": "a16z",
  "stage": "seed",
  "industry": "ai_ml",
  "country": "United States"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/vc-fund-dry-powder-thesis-radar/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_DRY_POWDER_ACTIVE_LEAD",
  "investor_name": "a16z",
  "stage": "seed",
  "industry": "ai_ml",
  "summary": "Illustrative sanitized R45 (VC Dry Powder Radar) sample report. Call /v1/recipes/vc-fund-dry-powder-thesis-radar for live data.",
  "dry_powder_and_activity": {
    "recently_closed_sector_funds": 12,
    "matched_manager_funds": 12,
    "funds_with_disclosed_balance": 12,
    "remaining_capital_usd": 49.99,
    "fundable_investor_matches": 12,
    "surf_portfolio_deals_sampled": 12,
    "surf_lead_deals_count": 12,
    "yc_partners_indexed": 12,
    "sec_form_d_filings_matched": 12
  },
  "top_fresh_funds": [
    {
      "fund_name": "sample_fund_name",
      "close_date": "2026-12-20",
      "size_usd": 49.99,
      "stages": "sample_stages"
    }
  ],
  "recent_portfolio_names": [
    "sample_recent_portfolio_names_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Venture Capital Fund Filings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Fundable Investor Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR EFTS Form D Private-Placement Search",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R45",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R45-sample-001"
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
    "name": "scan_vc_fund_dry_powder_thesis",
    "arguments": {
      "investor_name": "a16z",
      "stage": "seed",
      "industry": "ai_ml",
      "country": "United States"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
