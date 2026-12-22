# R70: High-Yield Equity Dividend Trap, Cash-Flow Conservation & Yield-Illusion Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/dividend-trap-cashflow-conservation-audit` · MCP `audit_dividend_trap_cashflow_conservation` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before buying a high-yield dividend stock to check whether cash dividends are covered by SEC XBRL FCF or funded by debt and price collapse. Requires ticker (optional issuer_cik, sector_type). Returns FCF conservation coverage, debt-funded dividend trap veto, Price yield decomposition, and short/institutional data. $0.75/call ($0 on errors). Dividend cash-flow conservation diagnostics only; not personalized investment advice.

- **Domain**: Income Equities Fundamental Solvency & Dividend Cut Risk
- **Built For**: Income investors, dividend ETF screens, and equity analysts catching debt-funded dividends and price-collapse yield traps
- **Latency Target**: 5–22s live SEC XBRL cash flows × dividend history × income statement × institutional/short
- **Portal Page**: https://api.unitcostlab.com/recipes/dividend-trap-cashflow-conservation-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/dividend-trap-cashflow-conservation-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/dividend-trap-cashflow-conservation-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US listed dividend-paying stock ticker symbol (e.g. "T", "VZ", "WBA", "JNJ", "MO"). |
| `issuer_cik` | string | no | Optional numeric SEC EDGAR CIK override for XBRL cash-flow extraction. |
| `sector_type` | string | no | Issuer accounting profile to calibrate free-cash-flow vs operating-cash-flow payout thresholds (default "corporate"). |
| `include_retail_flow` | boolean | no | Whether to include market-wide retail equity activity alongside institutional holdings (default true). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Nasdaq Historical Dividend Schedule
- Corporate Multi-Period Income Statements
- StockAnalysis Equity Fundamentals
- Nasdaq Financial Statements
- SEC 13F Institutional Ownership Registry
- Nasdaq Retail Trading Activity Feed
- MarketBeat Short Interest Metrics

### Official, Public & Analytical Sources

- SEC EDGAR XBRL CompanyFacts (Operating Cash Flow, CapEx, Cash Dividends Paid, Debt Issuance)
- Deterministic Cash-Flow Conservation (M04) & Price Equation Yield Decomposition (B14) kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/dividend-trap-cashflow-conservation-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"VZ","sector_type":"corporate"}'
```

## Example Input

```json
{
  "ticker": "VZ",
  "sector_type": "corporate"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/dividend-trap-cashflow-conservation-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "DEBT_FUNDED_DIVIDEND_TRAP_VETO",
  "ticker": "VZ",
  "summary": "Illustrative sanitized R70 (Dividend Trap Audit) sample report. Call /v1/recipes/dividend-trap-cashflow-conservation-audit for live data.",
  "cashflow_conservation": {
    "operating_cash_flow_usd": 4.4,
    "capex_usd": 49.99,
    "free_cash_flow_usd": 49.99,
    "cash_dividends_paid_usd": 49.99,
    "share_buybacks_usd": 49.99,
    "long_term_debt_issued_usd": 49.99,
    "fcf_dividend_coverage_ratio": 15,
    "fcf_payout_ratio_pct": 24.5,
    "conservation_violated": false,
    "debt_funded_payout_flag": false
  },
  "dividend_yield_price_decomposition": {
    "current_annualized_dps_usd": 49.99,
    "prior_annualized_dps_usd": 49.99,
    "dps_yoy_growth_pct": 24.5,
    "headline_dividend_yield_pct": 24.5,
    "yield_change_bps": 15,
    "price_collapse_selection_bps": 49.99,
    "genuine_dps_transmission_bps": 15,
    "dominant_yield_driver": "MIX_SELECTION_SHIFT"
  },
  "ownership_and_short_context": {
    "institutional_holders_observed": 12,
    "short_interest_pct_float": 24.5,
    "days_to_cover": 15,
    "retail_activity_ticker_present": false
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Nasdaq Historical Dividend Schedule",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Corporate Multi-Period Income Statements",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR XBRL CompanyFacts (Operating Cash Flow, CapEx, Cash Dividends Paid, Debt Issuance)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R70",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R70-sample-001"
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
    "name": "audit_dividend_trap_cashflow_conservation",
    "arguments": {
      "ticker": "VZ",
      "sector_type": "corporate"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
