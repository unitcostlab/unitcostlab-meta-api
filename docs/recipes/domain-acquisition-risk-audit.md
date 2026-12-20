# R19: Domain Acquisition, SEO Penalty & PBN Risk Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/domain-acquisition-risk-audit` · MCP `audit_domain_acquisition_risk` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before buying an expired, auction or brand domain to detect SEO penalties, PBN link decay, spam anchors and Wayback history gaps. Requires target domain (optional asking_price_usd and include_anchors). Fuses Ahrefs DR, live-vs-all-time backlinks, top-5 anchors, Google indexation, Similarweb traffic and Wayback history into a risk verdict. $0.50/call ($0 on errors). Not for brand AI search citation audits or company KYB checks.

- **Domain**: Domain Investing, SEO Due Diligence & M&A
- **Built For**: Domain investors, SEO agencies, niche-site acquirers, and brand M&A diligence agents
- **Latency Target**: 4–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/domain-acquisition-risk-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/domain-acquisition-risk-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/domain-acquisition-risk-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target domain being evaluated for acquisition, expired-domain auction or brand transfer (e.g. "cloudflare.com"). |
| `asking_price_usd` | number | no | Optional seller asking price or auction bid in USD to benchmark price per referring domain and authority. |
| `include_anchors` | boolean | no | Set true to inspect top-5 Ahrefs backlink anchor texts (hard-capped at limit=5) for PBN/casino/pharma spam. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `ahrefs_domain_rating` | `ahrefs:/site-explorer/domain-rating` | Required | `$0.00129` | `default` | Ahrefs Domain Rating (0-100) and global link-authority rank for a target domain |
| `ahrefs_backlinks_stats` | `ahrefs:/site-explorer/backlinks-stats` | Required | `$0.00774` | `default` | Ahrefs live vs all-time backlinks and referring-domain totals for link-decay detection |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `google_search` | `litescrape:/google/search` | Optional | `$0.00015` | `default` | Google organic SERP top results & rank positions |
| `ahrefs_anchors` | `ahrefs:/site-explorer/anchors` | Optional | `$0.005805` | `default` | Ahrefs top-5 backlink anchor texts (hard-capped at limit<=5) for spam/PBN risk checks |
| `dataforseo_domain_tech` | `dataforseo:/domain/domain-technologies` | Optional | `$0.012` | `default` | DataForSEO detected domain technology stack tree (CMS, analytics, CRM, CDN, ecommerce, ads) |
| `google_ai_overview` | `litescrape:/google/ai-overview` | Optional | `$0.00015` | `default` | Google AI Overview synthesized answer text & cited sources |

## Free Official Feeds & Local Engines

- Wayback Machine CDX archive history API
- Deterministic PBN / link-decay / de-indexation risk model

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/domain-acquisition-risk-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com","asking_price_usd":15000,"include_anchors":true}'
```

## Example Input

```json
{
  "domain": "cloudflare.com",
  "asking_price_usd": 15000,
  "include_anchors": true
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_domain_acquisition_risk",
    "arguments": {
      "domain": "cloudflare.com",
      "asking_price_usd": 15000,
      "include_anchors": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
