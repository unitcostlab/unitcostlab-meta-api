# R77: SEC Late-Filing (NT 10-K/Q), Restatement & Right-Censoring Risk Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/right-censored-filing-amendment-pit-audit` · MCP `audit_sec_late_filing_and_restatement_pit` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before trusting low multiples on a US stock to verify delayed NT 10-K/Q filings, 10-K/A restatements, or auditor exits. Requires ticker_or_cik (US ticker or SEC CIK). Returns NT late filings, /A amendments, Item 4.02 non-reliance, auditor turnover, delisting alerts, and accounting veto. $0.50/call ($0 on errors). SEC filing timeliness and restatement audit only; not legal or trading advice.

- **Domain**: Point-in-Time Financial Integrity & Accounting Governance Risk
- **Built For**: Quant screens, fundamental equity investors, and credit teams preventing right-censored stale valuation traps on companies delaying 10-K/Q filings or restating prior accounts
- **Latency Target**: 3–16s SEC EDGAR filing stream × Nasdaq filings × accounting headlines × sentiment/short
- **Portal Page**: https://api.unitcostlab.com/recipes/right-censored-filing-amendment-pit-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/right-censored-filing-amendment-pit-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/right-censored-filing-amendment-pit-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker_or_cik` | string | yes | US public company ticker symbol or 10-digit SEC CIK (e.g. "CELH", "SMCI", "0001341766"). |
| `lookback_years` | integer | no | Trailing window in years for scanning NT 10-K/Q, /A amendments, and Item 4.01/4.02 events (default 3). |
| `as_of_date` | string | no | Optional point-in-time cutoff date (YYYY-MM-DD); defaults to current UTC date. Filings dated after as_of_date or undated are excluded. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Nasdaq SEC Filings Stream
- MarketBeat Corporate Filings & News Headlines
- Finviz News & Sentiment
- Nasdaq Bi-Monthly Short Interest

### Official, Public & Analytical Sources

- SEC EDGAR Submissions Full Filing-Timestamp & Form-Type Stream
- Deterministic Right-Censoring & Item 4.01/4.02 Accounting Non-Reliance Rules

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/right-censored-filing-amendment-pit-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker_or_cik":"CELH"}'
```

## Example Input

```json
{
  "ticker_or_cik": "CELH"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/right-censored-filing-amendment-pit-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ACCOUNTING_NON_RELIANCE_VETO",
  "ticker_or_cik": "CELH",
  "summary": "Illustrative sanitized R77 (Late Filing & Restatement) sample report. Call /v1/recipes/right-censored-filing-amendment-pit-audit for live data.",
  "filing_timeliness_and_restatements": {
    "as_of_date": "2026-12-20",
    "total_filings_scanned": 12,
    "excluded_future_or_undated_filings_count": 12,
    "nt_late_filings_count": 12,
    "latest_nt_filing_date": "2026-12-20",
    "amendment_filings_count": 12,
    "item_402_non_reliance_detected": false,
    "item_401_auditor_change_detected": false,
    "delisting_or_grace_period_signal": false,
    "material_weakness_signal": false,
    "flagged_filings": [
      {
        "form": "sample_form",
        "filing_date": "2026-12-20",
        "category": "sample_category"
      }
    ]
  },
  "market_risk_signals": {
    "adverse_accounting_headlines": 12,
    "finviz_sentiment_score": 15,
    "short_interest_days_to_cover": 15
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Nasdaq SEC Filings Stream",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "MarketBeat Corporate Filings & News Headlines",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR Submissions Full Filing-Timestamp & Form-Type Stream",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R77",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R77-sample-001"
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
    "name": "audit_sec_late_filing_and_restatement_pit",
    "arguments": {
      "ticker_or_cik": "CELH"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
