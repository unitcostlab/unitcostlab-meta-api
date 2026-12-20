# R29: Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/ipo-s1-market-readiness-brief` · MCP `audit_ipo_s1_market_readiness` · **85 credits (`$0.85`)** · Upstream Cost Cap `$0.1800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before investing in an upcoming IPO or pre-IPO shares to verify IPO calendar and S-1 status vs live demand. Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). Fuses StockAnalysis IPO pricing, SEC S-1 dates, SimilarWeb visits, G2/App Store and Indeed into a readiness verdict. $0.85/call ($0 on errors). Not for post-IPO earnings models, prospectus drafting, or investment advice.

- **Domain**: Capital Markets & Pre-IPO Diligence
- **Built For**: IPO syndicate investors, crossover funds, equity research analysts, and late-stage employees
- **Latency Target**: 5–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/ipo-s1-market-readiness-brief
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/ipo-s1-market-readiness-brief`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/ipo-s1-market-readiness-brief.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_name` | string | yes | Pre-IPO or newly filing company name (e.g. "CoreWeave", "Klarna", "Chime"). |
| `domain` | string | yes | Issuer primary domain for live web demand and customer corroboration (e.g. "klarna.com"). |
| `ticker` | string | no | Optional proposed IPO ticker symbol to match inside the StockAnalysis IPO calendar. |
| `sec_cik` | string | no | Optional SEC CIK number to verify live EDGAR S-1 / S-1/A registration filings. |
| `g2_url` | string | no | Optional G2 product URL to verify enterprise customer satisfaction against S-1 growth claims. |
| `app_store_id` | string | no | Optional Apple App Store numeric app ID to sample recent consumer complaints. |
| `glassdoor_url` | string | no | Optional Glassdoor company Overview/Reviews URL for employer profile corroboration. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `stockanalysis_ipo_calendar` | `stockanalysis:/get_ipo_calendar` | Required | `$0.01` | `default` | StockAnalysis upcoming IPO calendar: ticker, IPO date, exchange, price range, shares and valuation |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `indeed_company_reviews` | `everyinfra:/indeed/company_reviews` | Required | `$0.001389` | `default` | Indeed employee reviews capped to 20 rows: pay, culture, job security, management & work-life sub-ratings |
| `g2_profile` | `everyinfra:/g2/profile` | Optional | `$0.001389` | `default` | G2 SaaS product rating, review count & category positioning |
| `app_store_reviews` | `litescrape:/app-store/reviews` | Optional | `$0.00015` | `default` | Recent App Store reviews for one storefront and app ID |
| `glassdoor_profile` | `everyinfra:/glassdoor/profile` | Optional | `$0.001389` | `default` | Glassdoor employer overview, headcount/revenue band, awards and competitor benchmarks |

## Free Official Feeds & Local Engines

- SEC EDGAR official S-1 submissions API
- IPO narrative vs ground-truth divergence checker

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/ipo-s1-market-readiness-brief \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_name":"Klarna","domain":"klarna.com","ticker":"KLAR"}'
```

## Example Input

```json
{
  "company_name": "Klarna",
  "domain": "klarna.com",
  "ticker": "KLAR"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_ipo_s1_market_readiness",
    "arguments": {
      "company_name": "Klarna",
      "domain": "klarna.com",
      "ticker": "KLAR"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
