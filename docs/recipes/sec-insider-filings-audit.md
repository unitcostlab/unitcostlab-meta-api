# R08: SEC Insider Trading, Filings & Sentiment Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/sec-insider-filings-audit` · MCP `sec_insider_filings_audit` · **25 credits (`$0.25`)** · Upstream Cost Cap `$0.0200` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `sec_insider_trading` | `secform4:/get_company_insider_trading` | Required | `$0.01` | `default` | Company insider purchases and sales by SEC CIK |
| `reddit_search` | `anyapi:/reddit.search` | Optional | `$0.0003` | `backchannel` | Reddit live thread search (locked route: backchannel) |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0200`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
