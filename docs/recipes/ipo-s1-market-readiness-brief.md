# R29: Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/ipo-s1-market-readiness-brief` · MCP `audit_ipo_s1_market_readiness` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before investing in an upcoming IPO or pre-IPO shares to verify IPO calendar and S-1 status vs live demand. Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). Fuses StockAnalysis IPO pricing, SEC S-1 dates, SimilarWeb visits, G2/App Store and Indeed into a readiness verdict. $0.85/call ($0 on errors). Not for post-IPO earnings models, prospectus drafting, or investment advice.

- **Domain**: Capital Markets & Pre-IPO Diligence
- **Built For**: IPO syndicate investors, crossover funds, equity research analysts, and late-stage employees
- **Latency Target**: 5–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/ipo-s1-market-readiness-brief
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/ipo-s1-market-readiness-brief`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/ipo-s1-market-readiness-brief.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_name` | string | yes | Pre-IPO or newly filing company name (e.g. "CoreWeave", "Klarna", "Chime"). |
| `domain` | string | yes | Issuer primary domain for live web demand and customer corroboration (e.g. "klarna.com"). |
| `ticker` | string | no | Optional proposed IPO ticker symbol to match inside the StockAnalysis IPO calendar. |
| `sec_cik` | string | no | Optional SEC CIK number to verify live EDGAR S-1 / S-1/A registration filings. |
| `g2_url` | string | no | Optional G2 product URL to verify enterprise customer satisfaction against S-1 growth claims. |
| `app_store_id` | string | no | Optional Apple App Store numeric app ID to sample recent consumer complaints. |
| `glassdoor_url` | string | no | Optional Glassdoor company Overview/Reviews URL for employer profile corroboration. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- StockAnalysis IPO Calendar
- Similarweb Web Traffic
- Indeed Employee Reviews
- G2 Software Profile
- Apple App Store Reviews
- Glassdoor Employer Profiles

### Official, Public & Analytical Sources

- SEC EDGAR official S-1 submissions API
- IPO narrative vs ground-truth divergence checker

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/ipo-s1-market-readiness-brief \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_name":"Klarna","domain":"klarna.com","ticker":"KLAR"}'
```

## Example Input

```json
{
  "company_name": "Klarna",
  "domain": "klarna.com",
  "ticker": "KLAR"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/ipo-s1-market-readiness-brief/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STRONG_MARKET_READINESS",
  "company": "sample_company",
  "summary": "Illustrative sanitized R29 (IPO S-1 Reality Audit) sample report. Call /v1/recipes/ipo-s1-market-readiness-brief for live data.",
  "ipo_filing_status": {
    "calendar_matched": false,
    "proposed_ticker": "sample_proposed_ticker",
    "ipo_date": "2026-12-20",
    "exchange": "sample_exchange",
    "price_range": "sample_price_range",
    "est_market_cap_usd": 49.99,
    "edgar_s1_filings_count": 12,
    "latest_s1_date": "2026-12-20"
  },
  "live_reality_check": {
    "similarweb_monthly_visits": 15,
    "g2_rating": 4.4,
    "app_store_avg_rating": 4.4,
    "indeed_morale_rating": 4.4,
    "indeed_reviews_sampled": 12,
    "glassdoor_size_band": "sample_glassdoor_size_band"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "StockAnalysis IPO Calendar",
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
      "source": "SEC EDGAR official S-1 submissions API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R29",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R29-sample-001"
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
    "name": "audit_ipo_s1_market_readiness",
    "arguments": {
      "company_name": "Klarna",
      "domain": "klarna.com",
      "ticker": "KLAR"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
