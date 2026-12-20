# R24: Activist 13D/13F, Congressional Trades & Insider Convergence Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/hedge-fund-activist-13d-radar` · MCP `scan_activist_13d_and_congress_flow` · **75 credits (`$0.75`)** · Upstream Cost Cap `$0.1500` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `sec_13d_filings` | `secform4:/get_13d_filings` | Required | `$0.01` | `default` | Recent SEC Schedule 13D activist investor filings (>5% stakes) with filer, issuer and stake details |
| `sec_insider_trading` | `secform4:/get_company_insider_trading` | Required | `$0.01` | `default` | Company insider purchases and sales by SEC CIK |
| `congress_trades` | `api.kadec0.xyz:/v1/congress-trades` | Required | `$0.05` | `default` | US Congressional STOCK Act trades (House & Senate) filtered by ticker, chamber, politician or date range |
| `sec_hedge_fund_portfolio` | `secform4:/get_hedge_fund_portfolio` | Optional | `$0.01` | `default` | Institutional / hedge-fund 13F portfolio holdings, quarterly money flow and S&P 500 comparison by CIK |
| `marketbeat_analyst_ratings` | `marketbeat:/get_analyst_ratings` | Optional | `$0.02` | `default` | MarketBeat Wall Street analyst buy/hold/sell consensus counts and 3-year trend |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1500`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
