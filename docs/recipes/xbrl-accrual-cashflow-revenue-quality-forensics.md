# R76: SEC XBRL Earnings Accrual Bloat vs Operating Cash-Flow Forensics

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/xbrl-accrual-cashflow-revenue-quality-forensics` · MCP `audit_sec_xbrl_cashflow_accrual_divergence` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing a US stock whose EPS beats estimates to check whether operating cash flow and receivables DSO diverge from paper net income. Requires ticker_or_cik (US ticker or SEC CIK). Returns GAAP net income vs operating cash flow gap, Sloan accrual ratio, DSO spike, SBC revenue share, and earnings-quality verdict. $0.55/call ($0 on errors). Forensic accounting accrual and cash-flow quality audit only; not buy/sell investment advice.

- **Domain**: Public Equity Forensic Accounting & Earnings Quality
- **Built For**: Equity analysts, long/short funds, and investors catching channel-stuffing, receivable bloat, and paper EPS beating consensus while operating cash flow turns negative
- **Latency Target**: 4–18s SEC XBRL × Nasdaq financials × multi-period statements × short interest
- **Portal Page**: https://api.unitcostlab.com/recipes/xbrl-accrual-cashflow-revenue-quality-forensics
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/xbrl-accrual-cashflow-revenue-quality-forensics.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker_or_cik` | string | yes | US public company ticker symbol or 10-digit SEC CIK (e.g. "SMCI", "NVDA", "0001375365"). |
| `exchange` | string | no | Optional exchange hint for multi-period statement lookup (default "AUTO"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Nasdaq Financial Statements
- MarketBeat Multi-Period Financial Statements
- StockAnalysis Equity Fundamentals
- Nasdaq Bi-Monthly Short Interest

### Official, Public & Analytical Sources

- SEC EDGAR XBRL CompanyFacts Official GAAP Taxonomy API
- Deterministic Sloan Accrual Ratio & Cash-Flow Conservation Kernel

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/xbrl-accrual-cashflow-revenue-quality-forensics \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker_or_cik":"SMCI"}'
```

## Example Input

```json
{
  "ticker_or_cik": "SMCI"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/xbrl-accrual-cashflow-revenue-quality-forensics/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "AGGRESSIVE_ACCRUAL_DIVERGENCE_WARNING",
  "ticker_or_cik": "SMCI",
  "summary": "Illustrative sanitized R76 (XBRL Accrual Forensics) sample report. Call /v1/recipes/xbrl-accrual-cashflow-revenue-quality-forensics for live data.",
  "accrual_and_cashflow_forensics": {
    "comparison_period_basis": "ANNUAL_10K",
    "dso_period_days": 12,
    "revenue_current_usd": 49.99,
    "revenue_prior_usd": 49.99,
    "revenue_growth_pct": 24.5,
    "net_income_current_usd": 49.99,
    "net_income_prior_usd": 49.99,
    "net_income_growth_pct": 24.5,
    "operating_cash_flow_current_usd": 4.4,
    "ocf_to_net_income_ratio": 15,
    "sloan_accrual_ratio_pct": 24.5,
    "cashflow_conservation_violated": false
  },
  "working_capital_and_sbc_signals": {
    "accounts_receivable_current_usd": 49.99,
    "accounts_receivable_growth_pct": 24.5,
    "dso_current_days": 15,
    "dso_prior_days": 15,
    "dso_jump_days": 15,
    "sbc_pct_of_revenue": 24.5,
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
      "source": "Nasdaq Financial Statements",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "MarketBeat Multi-Period Financial Statements",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR XBRL CompanyFacts Official GAAP Taxonomy API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R76",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R76-sample-001"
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
    "name": "audit_sec_xbrl_cashflow_accrual_divergence",
    "arguments": {
      "ticker_or_cik": "SMCI"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
