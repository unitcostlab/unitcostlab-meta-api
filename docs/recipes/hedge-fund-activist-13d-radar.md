# R24: Activist 13D/13F, Congressional Trades & Insider Convergence Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/hedge-fund-activist-13d-radar` · MCP `scan_activist_13d_and_congress_flow` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when detecting activist 13D stakes, US Congressional STOCK Act trades and Form 4 insider convergence on a US stock ticker. Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range). Fuses SEC 13D activist filings, Congress trades, Form 4 insider flow and MarketBeat ratings into a smart-money convergence verdict. $0.75/call ($0 on errors). Not for investment advice, trade execution, or non-US exchange disclosures.

- **Domain**: Public Equities & Smart-Money Flow Intelligence
- **Built For**: Event-driven funds, equity analysts, quantitative traders, and family offices
- **Latency Target**: 4–12s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/hedge-fund-activist-13d-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/hedge-fund-activist-13d-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/hedge-fund-activist-13d-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US public equity ticker symbol (e.g. "NVDA", "MSFT", "DIS"). |
| `issuer_cik` | string | no | Optional issuer SEC CIK number (e.g. "1045810" for NVDA) to bypass live ticker-to-CIK lookup for Form 4 insider filings. |
| `hedge_fund_cik` | string | no | Optional institutional/activist hedge fund SEC CIK (e.g. "1067983") to check 13F position alignment. |
| `chamber` | string | no | Optional US Congressional chamber filter for STOCK Act filings ("house" or "senate"). |
| `date_range` | string | no | Optional transaction window in YYYY-MM-DD..YYYY-MM-DD format for Congressional disclosures. |
| `as_of_date` | string | no | Optional YYYY-MM-DD point-in-time cutoff; excludes 13D, Congress and Form 4 disclosures published after this date. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- SEC Schedule 13D/13G Activist Filings
- SEC Form 4 Insider Filings
- U.S. Congressional Stock Trade Disclosures
- SEC Form 13F Institutional Holdings
- MarketBeat Analyst Consensus

### Official, Public & Analytical Sources

- SEC EDGAR official company_tickers.json CIK resolver
- Deterministic smart-money convergence vs distribution divergence engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/hedge-fund-activist-13d-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"NVDA","chamber":"house"}'
```

## Example Input

```json
{
  "ticker": "NVDA",
  "chamber": "house"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/hedge-fund-activist-13d-radar/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "TRIPLE_SMART_MONEY_CONVERGENCE",
  "ticker": "NVDA",
  "summary": "Illustrative sanitized R24 (13D & Congress Flow) sample report. Call /v1/recipes/hedge-fund-activist-13d-radar for live data.",
  "activist_13d": {
    "matched_filings": 12,
    "recent_filers": [
      "sample_recent_filers_0"
    ],
    "latest_filing_date": "2026-12-20",
    "latest_event_date": "2026-12-20"
  },
  "congress_flow": {
    "trades_sampled": 12,
    "purchases": 12,
    "sales": 12,
    "notable_politicians": [
      "sample_notable_politicians_0"
    ]
  },
  "insider_and_institution": {
    "insider_buys": 12,
    "insider_sells": 12,
    "net_insider_usd": 49.99,
    "hedge_fund_holds_ticker": false,
    "wall_street_consensus": "sample_wall_street_consensus"
  },
  "convergence_signals": [
    "sample_convergence_signals_0"
  ],
  "point_in_time": {
    "as_of_date": "2026-12-20",
    "excluded_post_cutoff_count": 12
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "SEC Schedule 13D/13G Activist Filings",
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
      "source": "SEC EDGAR official company_tickers.json CIK resolver",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R24",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R24-sample-001"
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
    "name": "scan_activist_13d_and_congress_flow",
    "arguments": {
      "ticker": "NVDA",
      "chamber": "house"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
