# R14: US Equity Wall Street vs Alt-Data Divergence Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-equity-altdata-divergence` · MCP `audit_us_equity_altdata_divergence` · **99 credits (`$0.99`)** · Upstream Cost Cap `$0.2000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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
| `cik` | string | no | Optional SEC CIK (1-10 digits) to bypass ticker-to-CIK resolution for SECForm4 insider lookup. |
| `as_of_date` | string | no | Optional YYYY-MM-DD point-in-time cutoff; excludes Form 4 filings published after this date. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `stockanalysis_stats` | `stockanalysis:/get_stock_statistics` | Required | `$0.01` | `default` | StockAnalysis valuation multiples, margins, cash flow, short interest and analyst forecasts |
| `sec_insider_trading` | `secform4:/get_company_insider_trading` | Required | `$0.01` | `default` | Company insider purchases and sales by SEC CIK |
| `marketbeat_analyst_ratings` | `marketbeat:/get_analyst_ratings` | Required | `$0.02` | `default` | MarketBeat Wall Street analyst buy/hold/sell consensus counts and 3-year trend |
| `finviz_news_sentiment` | `finviz:/get_stock_news_sentiment` | Required | `$0.01` | `default` | Finviz ticker news headlines tagged with positive, negative or neutral sentiment |
| `nasdaq_financials` | `nasdaq:/get_stock_financials` | Optional | `$0.01` | `default` | Nasdaq 4-period annual or quarterly income statement, balance sheet and cash flow ratios |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Optional | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Optional | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |
| `reddit_search` | `anyapi:/reddit.search` | Optional | `$0.0003` | `backchannel` | Reddit live thread search (locked route: backchannel) |
| `x_search_posts` | `scrapecreators:/twitter/search-posts` | Optional | `$0.00188` | `default` | Public X (Twitter) post search with text, views, likes and retweets for live sentiment |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.2000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
