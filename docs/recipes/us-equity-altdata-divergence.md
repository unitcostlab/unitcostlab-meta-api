# R14: US Equity Wall Street vs Alt-Data Divergence Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-equity-altdata-divergence` · MCP `audit_us_equity_altdata_divergence` · **99 credits (`$0.99`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before earnings or equity trades to measure divergence between Wall Street ratings and live insider, traffic, hiring and social alt-data. Requires US stock ticker (plus optional domain, company_name and exchange). Fuses StockAnalysis, Nasdaq, MarketBeat, Finviz, SEC Form 4, Similarweb, LinkedIn and Reddit/X into a divergence score. $0.99/call ($0 on errors). Not investment advice or real-time tick quotes; built for Wall Street consensus vs multi-source alt-data.

- **Domain**: Public Equities & Alternative Data Research
- **Built For**: Equity research analysts, hedge funds, earnings traders, and investment agents
- **Latency Target**: 5–15s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/us-equity-altdata-divergence
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-equity-altdata-divergence`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-equity-altdata-divergence.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US listed stock ticker symbol (e.g. "DUOL", "SHOP", "NVDA"). |
| `company_domain` | string | no | Optional public company domain (e.g. "duolingo.com") for live Similarweb traffic momentum. |
| `company_name` | string | no | Optional company or brand name (e.g. "Duolingo") for LinkedIn hiring, Reddit and X sentiment sampling. |
| `exchange` | string | no | Optional primary exchange (NASDAQ/NYSE/AMEX) for MarketBeat analyst ratings lookup. |
| `cik` | string | no | Optional SEC CIK (1-10 digits) to bypass ticker-to-CIK resolution for SEC Form 4 insider lookup. |
| `as_of_date` | string | no | Optional YYYY-MM-DD point-in-time cutoff; excludes Form 4 filings published after this date. |
| `previous_report_id` | string | no | Optional prior R14 report_id to compute delta changes in Wall Street vs alt-data divergence. |
| `compare_previous` | boolean | no | When true, automatically compares against the latest cached R14 snapshot for this ticker. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- StockAnalysis Equity Fundamentals
- SEC Form 4 Insider Filings
- MarketBeat Analyst Consensus
- Finviz News & Sentiment
- Nasdaq Financial Statements
- Similarweb Web Traffic
- LinkedIn Job Postings
- Reddit Discussions
- X (Twitter) Public Posts

### Official, Public & Analytical Sources

- SEC EDGAR company tickers (CIK resolution)
- Cross-dimensional Wall Street vs Alt-Data divergence scoring engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-equity-altdata-divergence \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"DUOL","company_domain":"duolingo.com","company_name":"Duolingo","exchange":"NASDAQ"}'
```

## Example Input

```json
{
  "ticker": "DUOL",
  "company_domain": "duolingo.com",
  "company_name": "Duolingo",
  "exchange": "NASDAQ"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-equity-altdata-divergence/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "BEARISH_DIVERGENCE",
  "ticker": "DUOL",
  "summary": "Sanitized illustrative sample: Wall Street consensus remains bullish (14 Buy / 3 Hold) while 90-day Form 4 insider selling (6 sells vs 0 buys) and flat web visits flag bearish divergence.",
  "wall_street": {
    "consensus_score": 78,
    "buy_ratings": 14,
    "hold_ratings": 3,
    "sell_ratings": 1,
    "pe_ratio": "68.4",
    "revenue_growth": "+36.2%",
    "profit_margin": "14.1%",
    "financial_periods_found": 8
  },
  "alt_data_reality": {
    "reality_score": 44,
    "divergence_gap": -34,
    "insider_buys": 0,
    "insider_sells": 6,
    "finviz_positive_news": 4,
    "finviz_negative_news": 7,
    "monthly_web_visits": 62400000,
    "linkedin_job_sample": 38,
    "social_bearish_mentions": 19,
    "social_bullish_mentions": 9
  },
  "signals": [
    "6 Form 4 executive sales clustered inside 45 days prior to earnings window",
    "Negative news tone outpaces bullish sell-side notes across recent coverage"
  ],
  "point_in_time": {
    "as_of_date": "2026-12-20",
    "excluded_post_cutoff_count": 0
  },
  "limitations": [
    "Illustrative sanitized sample output. Run a live call for real-time filings and alt-data."
  ],
  "sources": [
    {
      "source": "StockAnalysis Equity Fundamentals",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC Form 4 Insider Filings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Similarweb Traffic Estimates",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR company tickers (CIK resolution)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R14",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R14-sample-001"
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
    "name": "audit_us_equity_altdata_divergence",
    "arguments": {
      "ticker": "DUOL",
      "company_domain": "duolingo.com",
      "company_name": "Duolingo",
      "exchange": "NASDAQ"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **99 credits** (`$0.99` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
