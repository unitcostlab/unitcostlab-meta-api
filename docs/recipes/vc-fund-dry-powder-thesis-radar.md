# R45: VC Fund Dry Powder, Recent Deals & Thesis Fit Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/vc-fund-dry-powder-thesis-radar` · MCP `scan_vc_fund_dry_powder_thesis` · **75 credits (`$0.75`)** · Upstream Cost Cap `$0.1500` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before pitching VCs to identify funds with freshly closed dry powder, verify lead-deal pace and check sector thesis alignment. Requires investor_name (optional stage, industry, country, closed_since). Reports fundraising and lead deals. Remaining capital requires disclosed amounts raised and deployed. $0.75/call ($0 on errors). Not for evaluating an individual startup target or auditing public-market hedge fund 13F/13D filings.

- **Domain**: Fundraising Intelligence & VC Investor Targeting
- **Built For**: Startup founders raising Seed–Series B, IR advisors, and placement agents
- **Latency Target**: 5–16s live FundMomentum × Fundable × Surf × YC × SEC Form D
- **Portal Page**: https://api.unitcostlab.com/recipes/vc-fund-dry-powder-thesis-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/vc-fund-dry-powder-thesis-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/vc-fund-dry-powder-thesis-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `investor_name` | string | yes | Target VC firm or lead investor name to profile across Fundable, Surf portfolio and SEC Form D (e.g. "a16z", "Sequoia Capital", "Paradigm"). |
| `stage` | string | no | Startup fundraising stage filter for FundMomentum dry-powder matching (default "seed"). |
| `industry` | string | no | Vertical thesis filter for FundMomentum recently closed VC funds (default "ai_ml"). |
| `country` | string | no | Optional full country name for FundMomentum (e.g. "United States", "United Kingdom", NOT ISO codes). |
| `closed_since` | string | no | Optional YYYY-MM-DD floor for recently closed VC funds with fresh dry powder. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `fundmomentum_funds` | `fundmomentum:/funds` | Required | `$0.01` | `default` | FundMomentum recently closed VC funds (capped to 8 results) with close date, stage, industry and dry-powder size |
| `fundable_investor_search` | `fundable:/investor/search` | Required | `$0.01` | `default` | Fundable VC/angel investor search returning investment stage, check focus, deal count and portfolio links |
| `surf_fund_portfolio` | `surf:/fund/portfolio` | Required | `$0.006` | `default` | Surf VC fund recent portfolio investments with lead status, round sizes and timestamps |
| `yc_partners` | `ycombinator:/get_partners` | Required | `$0.01` | `default` | Y Combinator active partner directory with investment focus areas and partner roster |

## Free Official Feeds & Local Engines

- SEC EDGAR EFTS Form D Private-Placement Search

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/vc-fund-dry-powder-thesis-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"investor_name":"a16z","stage":"seed","industry":"ai_ml","country":"United States"}'
```

## Example Input

```json
{
  "investor_name": "a16z",
  "stage": "seed",
  "industry": "ai_ml",
  "country": "United States"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "scan_vc_fund_dry_powder_thesis",
    "arguments": {
      "investor_name": "a16z",
      "stage": "seed",
      "industry": "ai_ml",
      "country": "United States"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1500`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
