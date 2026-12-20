# R08: SEC Insider Trading, Filings & Sentiment Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/sec-insider-filings-audit` · MCP `sec_insider_filings_audit` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when checking US executives or directors Form 4 buying and selling against SEC EDGAR 8-K, 10-Q and 10-K filings. Supply one ticker or SEC CIK. Returns 90-day net buying/selling USD, insider clusters, EDGAR filing links and Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification.

- **Domain**: US public company disclosures
- **Built For**: Equity research analysts and disclosure monitoring teams
- **Latency Target**: 3–20s live SEC and trade lookup
- **Portal Page**: https://api.unitcostlab.com/recipes/sec-insider-filings-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | no | US ticker, e.g. AAPL or BRK-B. Give exactly one of ticker or cik. |
| `cik` | string | no | Issuer SEC CIK, 1–10 decimal digits, with or without leading zeros. Omit when using ticker. |
| `as_of_date` | string | no | Optional YYYY-MM-DD point-in-time cutoff; excludes SEC filings, Form 4 trades and posts published after this date. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- SEC Form 4 Insider Filings
- Reddit Discussions

### Official, Public & Analytical Sources

- SEC EDGAR company tickers
- SEC EDGAR submissions

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/sec-insider-filings-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"AAPL"}'
```

## Example Input

```json
{
  "ticker": "AAPL"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/sec-insider-filings-audit/sample`). Run a live call for real-time market values.

```json
{
  "issuer": {
    "cik": "sample_cik",
    "ticker": "AAPL",
    "name": "sample_name"
  },
  "summary": "Illustrative sanitized R08 (R08 SEC Insider Filings) sample report. Call /v1/recipes/sec-insider-filings-audit for live data.",
  "data_freshness": {
    "from": "sample_from",
    "through": "sample_through",
    "trades_fetched_at": "2026-12-20T12:00:00.000Z"
  },
  "insider_activity": {
    "purchases": 15,
    "sales": 15,
    "purchased_usd": 49.99,
    "sold_usd": 49.99,
    "net_usd": 49.99,
    "amendments_excluded": 15,
    "edgar_matches": 15,
    "verified_net_usd": 49.99,
    "unlinked_net_usd": 49.99,
    "unlinked_trades_count": 12,
    "excluded_post_cutoff": 12,
    "clusters": [
      {
        "day": "sample_day",
        "side": "Purchase",
        "insiders": 15,
        "total_usd": 49.99
      }
    ],
    "largest_trades": [
      {
        "day": "sample_day",
        "side": "Purchase",
        "insider": "sample_insider",
        "total_usd": 49.99,
        "accession": "sample_accession"
      }
    ]
  },
  "filings": [
    {
      "form": "sample_form",
      "filed": "sample_filed",
      "accession": "sample_accession",
      "url": "https://example.com/public-evidence"
    }
  ],
  "sentiment": {
    "matched_posts": 15,
    "bullish": 15,
    "bearish": 15,
    "divergence": "OPPOSED"
  },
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
      "source": "Reddit Discussions",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR company tickers",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R08",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R08-sample-001"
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
    "name": "sec_insider_filings_audit",
    "arguments": {
      "ticker": "AAPL"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
