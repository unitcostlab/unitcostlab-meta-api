# R53: Point-in-Time Equity Disclosure vs Wall Street Expectation Divergence Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/equity-disclosure-expectation-divergence` · MCP `audit_equity_disclosure_expectation_divergence` · **99 credits (`$0.99`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing US stock SEC Form 4, Schedule 13D activist, and Congress disclosures vs Street consensus under strict point-in-time cutoffs. Requires ticker (optional as_of_date YYYY-MM-DD, issuer_cik, lookback_days). Returns PIT-filtered Form 4 flows, separate 13D holdings, Congress trades, excluded post-cutoff samples, and divergence verdict. $0.99/call ($0 on errors). Never counts 13D holdings as Form 4 buys or backfills current ratings onto historical dates.

- **Domain**: US Public Equities Disclosure & Quantitative Research
- **Built For**: Equity analysts, quant researchers, and investment committees auditing Form 4/13D/Congress flows vs Street expectations without look-ahead bias
- **Latency Target**: 4–18s live SEC EDGAR × Form 4 × 13D × Congress × analyst expectations
- **Portal Page**: https://api.unitcostlab.com/recipes/equity-disclosure-expectation-divergence
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/equity-disclosure-expectation-divergence`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/equity-disclosure-expectation-divergence.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US listed equity ticker symbol (e.g. "AAPL", "NVDA", "MSFT"). |
| `issuer_cik` | string | no | Optional numeric SEC EDGAR CIK override if ticker resolution is ambiguous. |
| `as_of_date` | string | no | Optional strict point-in-time cutoff date (YYYY-MM-DD). Filings first disclosed after as_of_date are excluded even if event_date is earlier. |
| `lookback_days` | integer | no | Disclosure lookback window in calendar days ending on as_of_date (default 90). |
| `include_congress` | boolean | no | Include US Congressional STOCK Act disclosures in the point-in-time audit (default true). |
| `include_financials` | boolean | no | Include recent Nasdaq financial snapshot alongside analyst consensus (default true). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- SEC Form 4 Insider Filings
- MarketBeat Analyst Consensus
- SEC Schedule 13D/13G Activist Filings
- U.S. Congressional Stock Trade Disclosures
- Nasdaq Financial Statements

### Official, Public & Analytical Sources

- SEC EDGAR Submissions & Company Tickers

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/equity-disclosure-expectation-divergence \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"NVDA","lookback_days":90,"include_congress":true,"include_financials":true}'
```

## Example Input

```json
{
  "ticker": "NVDA",
  "lookback_days": 90,
  "include_congress": true,
  "include_financials": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/equity-disclosure-expectation-divergence/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "THREE_WAY_BULLISH_CONVERGENCE",
  "ticker": "NVDA",
  "summary": "Illustrative sanitized R53 (PIT Disclosure vs Expectations) sample report. Call /v1/recipes/equity-disclosure-expectation-divergence for live data.",
  "point_in_time_audit": {
    "as_of_date": "2026-12-20",
    "is_historical_cutoff": false,
    "window_start_date": "2026-12-20",
    "excluded_post_cutoff_count": 12,
    "excluded_undated_count": 12,
    "duplicates_dropped_count": 12,
    "excluded_records_sample": [
      {
        "channel": "form4",
        "event_date": "2026-12-20",
        "first_public_date": "2026-12-20",
        "reason": "sample_reason"
      }
    ]
  },
  "form4_insiders": {
    "state": "NET_BUYING",
    "buys": 12,
    "sells": 12,
    "net_usd": 49.99,
    "edgar_form4_filings_matched": 12,
    "latest_event_date": "2026-12-20",
    "latest_first_public_date": "2026-12-20"
  },
  "activist_13d_holdings": {
    "note": "sample_note",
    "matched_filings": 12,
    "recent_filers": [
      "sample_recent_filers_0"
    ],
    "latest_event_date": "2026-12-20",
    "latest_first_public_date": "2026-12-20"
  },
  "congress_disclosures": {
    "state": "NET_BUYING",
    "purchases": 12,
    "sales": 12,
    "latest_event_date": "2026-12-20",
    "latest_first_public_date": "2026-12-20"
  },
  "expectation_snapshot": {
    "point_in_time_valid": false,
    "status": "LIVE_SNAPSHOT",
    "wall_street_consensus": "sample_wall_street_consensus",
    "consensus_target_price_usd": 49.99,
    "latest_revenue_usd": 49.99
  },
  "divergence_signals": [
    "sample_divergence_signals_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "SEC Form 4 Insider Filings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "MarketBeat Analyst Consensus",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR Submissions & Company Tickers",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R53",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R53-sample-001"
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
    "name": "audit_equity_disclosure_expectation_divergence",
    "arguments": {
      "ticker": "NVDA",
      "lookback_days": 90,
      "include_congress": true,
      "include_financials": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **99 credits** (`$0.99` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
