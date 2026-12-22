# R78: Corporate Low-Coupon Debt Maturity Wall & Refinancing Cliff Stress Test

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/debt-maturity-refinancing-rate-cliff-audit` · MCP `audit_corporate_debt_maturity_rate_cliff` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when evaluating a leveraged US company to stress-test whether upcoming low-coupon debt maturities trigger an interest-coverage cliff below 1.0x. Requires ticker (US public stock symbol). Returns unrestricted cash vs 12m maturing debt, legacy coupon vs FRED repriced yield, pro-forma coverage cliff, and insolvency veto. $0.50/call ($0 on errors). Corporate debt maturity wall and interest-rate cliff stress test only; not credit rating agency advice.

- **Domain**: Corporate Credit Solvency, Refinancing Wall & Equity Dilution Risk
- **Built For**: Credit analysts, distressed-debt investors, and equity buyers stress-testing legacy low-coupon debt repricing into current corporate bond yields
- **Latency Target**: 4–18s balance sheet debt × FRED corporate yield × SEC filings × short interest
- **Portal Page**: https://api.unitcostlab.com/recipes/debt-maturity-refinancing-rate-cliff-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/debt-maturity-refinancing-rate-cliff-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US public equity ticker symbol (e.g. "AMC", "PARA", "WBA"). |
| `maturing_12m_debt_share_pct` | number | no | Optional override for % of total debt maturing within 12–24 months when footnote schedule is known (e.g. 80). |
| `credit_spread_bps` | integer | no | Assumed distressed/high-yield spread above FRED Moody BAA benchmark in basis points (default 250 bps). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Nasdaq Financial Statements
- StockAnalysis Equity Fundamentals
- Nasdaq SEC Filings Stream
- Nasdaq Bi-Monthly Short Interest
- MarketBeat Multi-Period Financial Statements

### Official, Public & Analytical Sources

- Federal Reserve FRED Moody Seasoned BAA Corporate Bond Yield
- Deterministic Worst-Case Interest Coverage Cliff & Liquidity Gap Solver

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/debt-maturity-refinancing-rate-cliff-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"AMC"}'
```

## Example Input

```json
{
  "ticker": "AMC"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/debt-maturity-refinancing-rate-cliff-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "REFINANCING_WALL_INSOLVENCY_VETO",
  "ticker": "AMC",
  "summary": "Illustrative sanitized R78 (Debt Refi Rate-Cliff Audit) sample report. Call /v1/recipes/debt-maturity-refinancing-rate-cliff-audit for live data.",
  "balance_sheet_and_liquidity": {
    "total_debt_usd": 49.99,
    "short_term_maturing_debt_usd": 49.99,
    "unrestricted_cash_usd": 49.99,
    "annual_fcf_usd": 49.99,
    "cash_only_minus_12m_maturity_usd": 49.99,
    "liquidity_minus_12m_maturity_usd": 49.99,
    "liquidity_model_basis": "CASH_PLUS_FCF_SCENARIO",
    "ebit_or_ebitda_usd": 49.99
  },
  "refinancing_rate_cliff": {
    "trailing_interest_expense_usd": 49.99,
    "implied_legacy_coupon_pct": 24.5,
    "fred_baa_benchmark_yield_pct": 24.5,
    "pro_forma_refi_rate_pct": 24.5,
    "trailing_interest_coverage_x": 15,
    "pro_forma_repriced_interest_usd": 49.99,
    "pro_forma_interest_coverage_x": 15,
    "worst_case_coverage_after_tolerance_x": 15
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
      "source": "StockAnalysis Equity Fundamentals",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Federal Reserve FRED Moody Seasoned BAA Corporate Bond Yield",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R78",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R78-sample-001"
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
    "name": "audit_corporate_debt_maturity_rate_cliff",
    "arguments": {
      "ticker": "AMC"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
