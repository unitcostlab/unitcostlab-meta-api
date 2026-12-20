# R17: Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/creator-sponsorship-roi-audit` · MCP `audit_creator_sponsorship_roi` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.0800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting a TikTok creator before a paid brand sponsorship or affiliate deal for real views, engagement fraud and fair CPM. Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). Fuses TikTok profile stats, video view dispersion, cross-platform reach and TikTok Shop sales into a fair-rate band and fraud flags. $0.40/call ($0 on errors). Not for paid ad libraries or B2B company due diligence.

- **Domain**: Influencer Marketing & Creator Commerce Diligence
- **Built For**: DTC brand marketers, talent agencies, TikTok Shop operators, and sponsorship-buying agents
- **Latency Target**: 4–12s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/creator-sponsorship-roi-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/creator-sponsorship-roi-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/creator-sponsorship-roi-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `handle` | string | yes | Creator TikTok username or handle (with or without leading "@", e.g. "mkbhd" or "@charlidamelio"). |
| `quoted_fee_usd` | number | no | Optional creator quoted sponsorship fee in USD to compute effective CPM and fair-rate savings. |
| `country` | string | no | Two-letter ISO country code for TikTok Shop creator commerce lookup (default "US"). |
| `benchmark_cpm_usd` | number | no | Target fair CPM benchmark in USD per 1,000 median views used to anchor fair sponsorship fee (default 22). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `scrapecreators_tiktok_videos` | `scrapecreators:/tiktok/profile-videos` | Required | `$0.00188` | `default` | TikTok creator video feed with play, like, comment, share and save dispersion metrics |
| `tiktok_profile` | `crawl4ai:/tiktok/profile` | Required | `$0.00025` | `default` | TikTok profile followers, total likes, video count, verified status and bio |
| `scrapecreators_social_profiles` | `scrapecreators:/creators/social-profiles` | Optional | `$0.0188` | `default` | Cross-platform creator identity resolution across TikTok, Instagram, YouTube, X and Facebook |
| `tiktok_shop_creator` | `everyinfra:/tiktok/shop_creator` | Optional | `$0.000556` | `default` | TikTok Shop creator commerce profile: promoted products, units sold, average views & categories |

## Free Official Feeds & Local Engines

- Deterministic median-view dispersion, engagement-skew and fair-CPM valuation engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/creator-sponsorship-roi-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"handle":"mkbhd","quoted_fee_usd":8500,"country":"US","benchmark_cpm_usd":22}'
```

## Example Input

```json
{
  "handle": "mkbhd",
  "quoted_fee_usd": 8500,
  "country": "US",
  "benchmark_cpm_usd": 22
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_creator_sponsorship_roi",
    "arguments": {
      "handle": "mkbhd",
      "quoted_fee_usd": 8500,
      "country": "US",
      "benchmark_cpm_usd": 22
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
